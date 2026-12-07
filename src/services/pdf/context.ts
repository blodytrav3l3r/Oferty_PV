import prisma from '../../prismaClient';
import { logger } from '../../utils/logger';
import { getRuryCategoryMap } from '../pricelist/catalog';
import { canReadWithShare } from '../../utils/ownership';
import type { User } from '../../helpers';
import { mapWellsToItems } from './helpers';
import { getValidRuryTransportAllocationTotalCents } from '../ruryTransport';
import { lookupOfferUsers } from './offerUsers';
import type { RuryOfferData, StudnieOfferData } from './types';
import type {
    RuryOfferDataBlob,
    StudnieOfferDataBlob,
    RuryOrderDataBlob,
    StudnieOrderDataBlob
} from '../../types/offerData';
import {
    decimalMoneyRowsToNumbers,
    decimalMoneyValueToNumber
} from '../pricelist/moneySerialization';

const MAX_TRANSPORT_WEIGHT = 24000;

function normalizeInvestContacts(
    value: unknown
): Array<{ name?: string; phone?: string; email?: string }> {
    if (!Array.isArray(value)) return [];
    return value
        .filter(
            (contact): contact is Record<string, unknown> =>
                !!contact && typeof contact === 'object'
        )
        .map((contact) => ({
            name: typeof contact.name === 'string' ? contact.name : '',
            phone: typeof contact.phone === 'string' ? contact.phone : '',
            email: typeof contact.email === 'string' ? contact.email : ''
        }))
        .filter((contact) => contact.name || contact.phone || contact.email);
}

/**
 * D-010: odmowa dostępu przy re-checku własności w builderze kontekstu
 * (TOCTOU check→fetch w eksporcie łącznym). Route mapuje na 404
 * (kontrakt anti-oracle), nigdy 500.
 */
export class OfferAccessDeniedError extends Error {
    readonly status = 404;
    constructor(message = 'Not found') {
        super(message);
        this.name = 'OfferAccessDeniedError';
    }
}

/**
 * Uzupełnia pozycje rur o kategorię produktu (pobierana z ProductsRury),
 * jeśli pozycja jej nie ma — frontend nie zapisuje `category` w items.
 */
async function enrichRuryItemsWithCategories(items: unknown[]): Promise<unknown[]> {
    const missingCategories = items.filter((it) => {
        const item = it as Record<string, unknown>;
        return !item.category && item.productId;
    });
    if (missingCategories.length === 0) return items;

    const productIds = missingCategories.map((it) =>
        String((it as { productId?: string }).productId)
    );
    const categoryById = await getRuryCategoryMap(productIds);

    return items.map((it) => {
        const item = it as Record<string, unknown>;
        if (item.category) return item;
        const category = item.productId ? categoryById.get(String(item.productId)) : undefined;
        return category ? { ...item, category } : item;
    });
}

export async function buildRuryOfferContextFromOfferId(
    offerId: string,
    authUser?: User
): Promise<RuryOfferData> {
    const offer = await prisma.offers_rel.findUnique({
        where: { id: offerId }
    });

    if (!offer) {
        throw new Error('Oferta nie znaleziona');
    }

    // D-010: re-check własności na ŚWIEŻYM wierszu (koniec TOCTOU
    // check→fetch: revoke/delete między autoryzacją w route a pobraniem
    // danych). Bez authUser (pojedyncze eksporty) zachowanie bez zmian.
    // A-02: share-aware (jak single eksporty) — współdzielona oferta legalna.
    if (authUser && !(await canReadWithShare(authUser, offer.userId, 'offer', offerId))) {
        throw new OfferAccessDeniedError();
    }

    let offerData: RuryOfferDataBlob = {};
    let dataCorrupted = false;
    try {
        if (offer.data) offerData = JSON.parse(offer.data) as RuryOfferDataBlob;
    } catch (e) {
        logger.warn('PdfRury', 'Nie udało się sparsować danych oferty', e);
        // D-014: best-effort render (kontrakt z testów) + jawna flaga do stempla w PDF.
        dataCorrupted = true;
    }

    const items = decimalMoneyRowsToNumbers(
        await prisma.offer_items_rel.findMany({
            where: { offerId }
        }),
        ['price']
    );

    const enhancedItems: unknown[] = Array.isArray(offerData.items) ? offerData.items : items;
    const withCategories = await enrichRuryItemsWithCategories(enhancedItems);

    const client = offer.clientId
        ? await prisma.clients_rel.findUnique({ where: { id: offer.clientId } })
        : null;

    const { authorUser, guardianUser } = await lookupOfferUsers(offerData, offer.userId);

    return {
        offerNumber: offer.offer_number || 'N/A',
        clientName: String(client?.name ?? offerData.clientName ?? 'Klient niezidentyfikowany'),
        clientNip: String(client?.nip ?? offerData.clientNip ?? ''),
        clientAddress: String(client?.address ?? offerData.clientAddress ?? ''),
        clientPhone: String(offerData.clientContact ?? client?.contact ?? client?.phone ?? ''),
        investName: String(offerData.investName ?? ''),
        investAddress: String(offerData.investAddress ?? ''),
        investContractor: String(offerData.investContractor ?? ''),
        investLocationDescription: String(offerData.investLocationDescription ?? ''),
        investContacts: normalizeInvestContacts(offerData.investContacts),
        items: withCategories,
        lubricant:
            offerData.lubricant && typeof offerData.lubricant === 'object'
                ? (offerData.lubricant as RuryOfferData['lubricant'])
                : null,
        transportSeparate: !!offerData.transportSeparate,
        transportMode: String(offerData.transportMode ?? 'full'),
        transportKm: Number(offerData.transportKm ?? 0),
        transportRate: Number(offerData.transportRate ?? 0),
        transportCount: Number(offerData.transportCount ?? 0),
        transportCostPerTrip: Number(offerData.transportCostPerTrip ?? 0),
        transportCost: Number(
            offerData.transportCost ?? decimalMoneyValueToNumber(offer.transportCost) ?? 0
        ),
        transportAllocation: offerData.transportAllocation as RuryOfferData['transportAllocation'],
        createdAt: String(offerData.date ?? offer.createdAt ?? new Date().toISOString()),
        validityDays: Number(offerData.validityDays ?? 30),
        notes: String(offerData.notes ?? ''),
        paymentTerms: String(offerData.paymentTerms ?? ''),
        validity: String(offerData.validity ?? ''),
        authorUser,
        guardianUser,
        ...(dataCorrupted ? { dataCorrupted: true as const } : {})
    };
}

export async function buildRuryOrderContextFromOrderId(orderId: string): Promise<RuryOfferData> {
    const order = await prisma.orders_rury_rel.findUnique({ where: { id: orderId } });
    if (!order) {
        throw new Error('Zamówienie rur nie znalezione');
    }

    let orderData: RuryOrderDataBlob = {};
    let dataCorrupted = false;
    try {
        if (order.data) orderData = JSON.parse(order.data) as RuryOrderDataBlob;
    } catch (e) {
        logger.warn('PdfRury', 'Błąd parsowania order.data', e);
        // D-014: best-effort render + jawna flaga do stempla w PDF.
        dataCorrupted = true;
    }

    let items: unknown[] = [];
    if (Array.isArray(orderData.items)) {
        items = orderData.items;
    } else if (order.offerId) {
        const offerItems = decimalMoneyRowsToNumbers(
            await prisma.offer_items_rel.findMany({
                where: { offerId: order.offerId }
            }),
            ['price']
        );
        items = offerItems;
        if (!Array.isArray(orderData.items) && orderData.wells) {
            items = orderData.wells as unknown[];
        }
    }

    const client = orderData.clientId
        ? await prisma.clients_rel.findUnique({ where: { id: String(orderData.clientId) } })
        : null;

    const { authorUser, guardianUser } = await lookupOfferUsers(orderData, order.userId);

    const orderNumber = String(orderData.orderNumber ?? orderId.substring(0, 8));
    // Transport zamówienia rur: fallback z wagi pozycji (zamówienia nie trzymają licznika).
    const orderKm = Number(orderData.transportKm ?? 0);
    const orderRate = Number(orderData.transportRate ?? 0);
    const orderMode = String(orderData.transportMode ?? 'full');
    const orderPerTrip = orderKm * orderRate;
    let orderWeight = 0;
    if (orderPerTrip > 0) {
        for (const it of items) {
            const r = it as Record<string, unknown>;
            if (r.autoAdded) continue;
            const w = Number(r.weight ?? 0);
            const q = Number(r.quantity ?? 0);
            if (w > 0 && q > 0) orderWeight += w * q;
        }
    }
    const importedTransport =
        orderData.transportSeparate && orderData.externalTransportCost != null
            ? Number(orderData.externalTransportCost)
            : null;
    const orderTrips =
        importedTransport != null
            ? Number(orderData.transportCount ?? 0)
            : orderPerTrip > 0 && orderWeight > 0
              ? orderMode === 'fractional'
                  ? orderWeight / MAX_TRANSPORT_WEIGHT
                  : Math.ceil(orderWeight / MAX_TRANSPORT_WEIGHT)
              : 0;
    const validAllocationCents = getValidRuryTransportAllocationTotalCents(
        items as Record<string, unknown>[],
        orderData.transportAllocation
    );
    const allocationTransportCost =
        validAllocationCents === null ? null : validAllocationCents / 100;
    const storedTransportCost = Number(orderData.transportCost);
    const hasStoredTransportCost =
        orderData.transportCost !== undefined &&
        orderData.transportCost !== null &&
        Number.isFinite(storedTransportCost) &&
        storedTransportCost >= 0;
    const orderTransportCost =
        importedTransport ??
        (hasStoredTransportCost
            ? storedTransportCost
            : (allocationTransportCost ?? orderTrips * orderPerTrip));
    return {
        documentType: 'order',
        offerNumber: orderNumber,
        orderNumber,
        productionOrderNumber: String(orderData.productionOrderNumber ?? ''),
        orderStatus: String(orderData.status ?? 'confirmed'),
        clientName: String(client?.name ?? orderData.clientName ?? 'Klient niezidentyfikowany'),
        clientNip: String(client?.nip ?? orderData.clientNip ?? ''),
        clientAddress: String(client?.address ?? orderData.clientAddress ?? ''),
        clientPhone: String(
            orderData.clientContact ??
                client?.contact ??
                client?.phone ??
                orderData.clientPhone ??
                ''
        ),
        investName: String(orderData.investName ?? orderData.budowa ?? ''),
        investAddress: String(orderData.investAddress ?? ''),
        investContractor: String(orderData.investContractor ?? ''),
        investLocationDescription: String(orderData.investLocationDescription ?? ''),
        investContacts: normalizeInvestContacts(orderData.investContacts),
        items,
        lubricant:
            orderData.lubricant && typeof orderData.lubricant === 'object'
                ? (orderData.lubricant as RuryOfferData['lubricant'])
                : null,
        transportSeparate: !!orderData.transportSeparate,
        transportMode: orderMode,
        transportKm: orderKm,
        transportRate: orderRate,
        transportCount: orderTrips,
        transportCostPerTrip: orderPerTrip,
        transportCost: orderTransportCost,
        transportAllocation: orderData.transportAllocation as RuryOfferData['transportAllocation'],
        createdAt: String(orderData.date ?? order.createdAt ?? new Date().toISOString()),
        validityDays: 0,
        notes: String(orderData.notes ?? ''),
        paymentTerms: String(orderData.paymentTerms ?? ''),
        validity: '',
        authorUser,
        guardianUser,
        ...(dataCorrupted ? { dataCorrupted: true as const } : {})
    };
}

export async function buildStudnieOfferContextFromOfferId(
    offerId: string,
    authUser?: User
): Promise<StudnieOfferData> {
    const offer = await prisma.offers_studnie_rel.findUnique({
        where: { id: offerId }
    });

    if (!offer) {
        throw new Error('Oferta studni nie znaleziona');
    }

    // D-010: re-check własności na ŚWIEŻYM wierszu (jak wyżej).
    // A-02: share-aware (jak single eksporty).
    if (authUser && !(await canReadWithShare(authUser, offer.userId, 'offer_studnie', offerId))) {
        throw new OfferAccessDeniedError();
    }

    let offerData: StudnieOfferDataBlob = {};
    let dataCorrupted = false;
    try {
        if (offer.data) offerData = JSON.parse(offer.data) as StudnieOfferDataBlob;
    } catch (e) {
        logger.warn('PdfStudnie', 'Nie udało się sparsować danych oferty', e);
        // D-014: best-effort render + jawna flaga do stempla w PDF.
        dataCorrupted = true;
    }

    let wells: unknown[] = [];
    if (Array.isArray(offerData.wellsExport)) {
        wells = offerData.wellsExport;
    } else if (Array.isArray(offerData.wells)) {
        wells = offerData.wells;
    }

    logger.info('PdfStudnie', `Generowanie PDF dla oferty ${offerId}`);
    logger.debug('PdfStudnie', `Znaleziono ${wells.length} studni w offer.data`);
    logger.debug('PdfStudnie', `Offer data keys: ${Object.keys(offerData).join(', ')}`);
    if (wells.length > 0) {
        logger.debug('PdfStudnie', 'Przykładowa studnia', wells[0]);
    }

    const transportKm = Number(offerData.transportKm ?? 0);
    const transportRate = Number(offerData.transportRate ?? 0);
    const totalWeight = Number(offerData.totalWeight ?? 0);
    let totalTransportCost = 0;
    if (transportKm > 0 && transportRate > 0) {
        const totalTransports = Math.ceil(totalWeight / MAX_TRANSPORT_WEIGHT);
        totalTransportCost = totalTransports * transportKm * transportRate;
    }

    const separateTransport =
        offerData.transportSeparate === true ||
        offerData.transportSeparate === 1 ||
        offerData.transportSeparate === '1';
    const lubricant =
        offerData.lubricant && typeof offerData.lubricant === 'object'
            ? (offerData.lubricant as {
                  enabled?: unknown;
                  quantityKg?: unknown;
                  packageKg?: unknown;
                  priceNetto?: unknown;
              })
            : null;
    const savedTotal = Number(offerData.totalNetto);
    const savedWellsTotal = Number.isFinite(savedTotal)
        ? savedTotal - (lubricant?.enabled ? Number(lubricant.priceNetto ?? 0) : 0)
        : undefined;
    const { items, grandTotal } = mapWellsToItems(wells, separateTransport, savedWellsTotal);

    logger.debug('PdfStudnie', `Przygotowano ${items.length} items, grandTotal: ${grandTotal}`);

    const wellUwagi = (wells as Array<Record<string, unknown>>)
        .filter((w) => w.uwagi && String(w.uwagi).trim())
        .map((w) => ({
            name: String(w.name ?? '—'),
            dn: String(w.dn ?? ''),
            uwagi: String(w.uwagi)
        }));

    const client = offer.clientId
        ? await prisma.clients_rel.findUnique({ where: { id: offer.clientId } })
        : null;

    const { authorUser, guardianUser } = await lookupOfferUsers(offerData, offer.userId);

    return {
        offerNumber: offer.offer_number || 'N/A',
        clientName: String(client?.name ?? offerData.clientName ?? 'Klient niezidentyfikowany'),
        clientNip: String(client?.nip ?? offerData.clientNip ?? ''),
        clientAddress: String(client?.address ?? offerData.clientAddress ?? ''),
        clientPhone: String(
            offerData.clientContact ??
                client?.contact ??
                client?.phone ??
                offerData.clientPhone ??
                ''
        ),
        investName: String(offerData.investName ?? offerData.budowa ?? ''),
        investAddress: String(offerData.investAddress ?? ''),
        investContractor: String(offerData.investContractor ?? ''),
        investLocationDescription: String(offerData.investLocationDescription ?? ''),
        investContacts: normalizeInvestContacts(offerData.investContacts),
        items: items as StudnieOfferData['items'],
        lubricant:
            lubricant && typeof lubricant.enabled === 'boolean'
                ? {
                      enabled: lubricant.enabled,
                      quantityKg: Number(lubricant.quantityKg) || 0,
                      packageKg: Number(lubricant.packageKg) || 5,
                      priceNetto: Number(lubricant.priceNetto) || 0
                  }
                : null,
        transportCost: totalTransportCost,
        transportSeparate: separateTransport,
        transportKm,
        transportRate,
        createdAt: String(offerData.date ?? offer.createdAt ?? new Date().toISOString()),
        validityDays: Number(offerData.validityDays ?? 30),
        notes: String(offerData.notes ?? ''),
        paymentTerms: String(offerData.paymentTerms ?? ''),
        validity: String(offerData.validity ?? ''),
        wellUwagi,
        authorUser,
        guardianUser,
        ...(dataCorrupted ? { dataCorrupted: true as const } : {})
    };
}

export async function buildStudnieOrderContextFromOrderId(
    orderId: string
): Promise<StudnieOfferData> {
    const order = await prisma.orders_studnie_rel.findUnique({ where: { id: orderId } });
    if (!order) {
        throw new Error('Zamówienie studni nie znalezione');
    }

    let orderData: StudnieOrderDataBlob = {};
    let dataCorrupted = false;
    try {
        if (order.data) orderData = JSON.parse(order.data) as StudnieOrderDataBlob;
    } catch (e) {
        logger.warn('PdfStudnie', 'Błąd parsowania order.data', e);
        // D-014: best-effort render + jawna flaga do stempla w PDF.
        dataCorrupted = true;
    }

    let wells: unknown[] = [];
    if (Array.isArray(orderData.wellsExport)) {
        wells = orderData.wellsExport;
    } else if (order.offerStudnieId) {
        const offer = await prisma.offers_studnie_rel.findUnique({
            where: { id: order.offerStudnieId }
        });
        if (offer?.data) {
            try {
                const parsed = JSON.parse(offer.data) as StudnieOfferDataBlob;
                if (Array.isArray(parsed.wellsExport)) wells = parsed.wellsExport;
            } catch (e) {
                logger.warn('PdfStudnie', 'Błąd parsowania offer.data (fallback)', e);
                dataCorrupted = true;
            }
        }
    }

    const transportKm = Number(orderData.transportKm ?? 0);
    const transportRate = Number(orderData.transportRate ?? 0);
    const totalWeight = Number(orderData.totalWeight ?? 0);
    const totalTransportCost =
        transportKm > 0 && transportRate > 0
            ? Math.ceil(totalWeight / MAX_TRANSPORT_WEIGHT) * transportKm * transportRate
            : 0;

    const separateTransport =
        orderData.transportSeparate === true ||
        orderData.transportSeparate === 1 ||
        orderData.transportSeparate === '1';
    const lubricant =
        orderData.lubricant && typeof orderData.lubricant === 'object'
            ? (orderData.lubricant as { enabled?: unknown; priceNetto?: unknown })
            : null;
    const savedWellsTotal = Number(orderData.totalNetto);
    const savedWellsOnlyTotal = Number.isFinite(savedWellsTotal)
        ? savedWellsTotal - (lubricant?.enabled ? Number(lubricant.priceNetto ?? 0) : 0)
        : undefined;
    const { items } = mapWellsToItems(
        wells,
        separateTransport,
        Array.isArray(orderData.wellsExport) ? savedWellsOnlyTotal : undefined
    );
    const wellUwagi = (wells as Array<Record<string, unknown>>)
        .filter((w) => w.uwagi && String(w.uwagi).trim())
        .map((w) => ({
            name: String(w.name ?? '—'),
            dn: String(w.dn ?? ''),
            uwagi: String(w.uwagi)
        }));

    const client = orderData.clientId
        ? await prisma.clients_rel.findUnique({ where: { id: String(orderData.clientId) } })
        : null;

    const { authorUser, guardianUser } = await lookupOfferUsers(orderData, order.userId);

    const orderNumber = String(orderData.orderNumber ?? orderId.substring(0, 8));
    return {
        documentType: 'order',
        offerNumber: orderNumber,
        orderNumber,
        productionOrderNumber: String(orderData.productionOrderNumber ?? ''),
        orderStatus: String(orderData.status ?? 'confirmed'),
        clientName: String(client?.name ?? orderData.clientName ?? 'Klient niezidentyfikowany'),
        clientNip: String(client?.nip ?? orderData.clientNip ?? ''),
        clientAddress: String(client?.address ?? orderData.clientAddress ?? ''),
        clientPhone: String(
            orderData.clientContact ??
                client?.contact ??
                client?.phone ??
                orderData.clientPhone ??
                ''
        ),
        investName: String(orderData.investName ?? orderData.budowa ?? ''),
        investAddress: String(orderData.investAddress ?? ''),
        investContractor: String(orderData.investContractor ?? ''),
        investLocationDescription: String(orderData.investLocationDescription ?? ''),
        investContacts: normalizeInvestContacts(orderData.investContacts),
        items: items as StudnieOfferData['items'],
        lubricant:
            orderData.lubricant && typeof orderData.lubricant === 'object'
                ? (orderData.lubricant as StudnieOfferData['lubricant'])
                : null,
        transportCost: totalTransportCost,
        transportSeparate: separateTransport,
        transportKm,
        transportRate,
        createdAt: String(orderData.date ?? order.createdAt ?? new Date().toISOString()),
        validityDays: 0,
        notes: String(orderData.notes ?? ''),
        paymentTerms: String(orderData.paymentTerms ?? ''),
        validity: '',
        wellUwagi,
        authorUser,
        guardianUser,
        ...(dataCorrupted ? { dataCorrupted: true as const } : {})
    };
}
