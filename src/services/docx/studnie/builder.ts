/**
 * StudnieDocx — Budowniczy dokumentów (Document Builder)
 *
 * Składa kompletny obiekt Document DOCX z poszczególnych sekcji.
 */

import { Document, ISectionOptions, Paragraph, Table } from 'docx';
import { UserContactInfo } from '../../pdfGenerator';
import { fmtDate, buildCorruptedBanner } from '../helpers';
import { buildImageHeader, buildImageFooter } from '../headerFooter';
import {
    buildTitleParagraph,
    buildDateParagraphs,
    buildClientInvestTable,
    buildNotesParagraph,
    buildWellUwagiParagraph,
    buildPaymentTermsParagraph,
    buildSummarySection,
    buildContactSection
} from './sections';
import { buildWellTables } from './tables';
import { buildStaticTerms } from './content';

/**
 * Buduje kompletny obiekt Document oferty studni na podstawie sparsowanych danych
 *
 * @param documentType 'offer' (domyślnie) — klasyczna oferta z terminem ważności;
 *                    'order' — zamówienie (wariant oferty) — bez terminu ważności,
 *                    tytuł zmieniony na "ZAMÓWIENIE {numer}", numer z orderNumber.
 */
export function buildStudnieDocument(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    wells: unknown[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    // A-01: stempel uszkodzonych danych (best-effort render z corrupt bloba).
    dataCorrupted = false
): Document {
    return new Document({
        sections: [
            buildStudnieSection(
                offer,
                offerData,
                client,
                wells,
                authorUser,
                guardianUser,
                documentType,
                dataCorrupted
            )
        ]
    });
}

/**
 * Buduje pojedynczą sekcję dokumentu studni (children + marginesy + nagłówek/stopka).
 * Wydzielona, aby można było łączyć sekcje rur i studni w jednym dokumencie
 * (wydruk łączny).
 */
export function buildStudnieSection(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    wells: unknown[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    dataCorrupted = false
): ISectionOptions {
    const children = buildStudnieSectionChildren(
        offer,
        offerData,
        client,
        wells,
        authorUser,
        guardianUser,
        documentType,
        dataCorrupted
    );

    return {
        properties: {
            page: {
                margin: {
                    top: 60,
                    bottom: 280,
                    right: 570,
                    left: 570,
                    header: 60,
                    footer: 280
                }
            }
        },
        headers: { default: buildImageHeader() },
        footers: { default: buildImageFooter() },
        children
    };
}

/**
 * Buduje listę elementów (akapity + tabele) dokumentu studni — sekcję treści.
 * Współdzielona przez buildStudnieDocument oraz wydruk łączny (rury + studnie).
 */
export function buildStudnieSectionChildren(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    wells: unknown[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    // A-01: stempel uszkodzonych danych (best-effort render z corrupt bloba).
    dataCorrupted = false
): (Paragraph | Table)[] {
    const isOrder = documentType === 'order';
    const rawNumber =
        isOrder && offerData.orderNumber
            ? String(offerData.orderNumber)
            : String(offer.offer_number ?? 'N/A');
    const offerNumber = rawNumber;
    const offerDate = fmtDate(
        String(offerData.date ?? offer.createdAt ?? new Date().toISOString())
    );
    const validity = String(offerData.validity ?? '30 dni');

    const clientName = String(client?.name ?? offerData.clientName ?? 'Klient niezidentyfikowany');
    const clientNip = String(client?.nip ?? offerData.clientNip ?? '');
    const clientAddress = String(client?.address ?? offerData.clientAddress ?? '');
    const clientContact = String(offerData.clientContact ?? client?.contact ?? client?.phone ?? '');
    const investName = String(offerData.investName ?? '');
    const investAddress = String(offerData.investAddress ?? '');
    const investContractor = String(offerData.investContractor ?? '');
    const investLocationDescription = String(offerData.investLocationDescription ?? '');
    const investContacts = Array.isArray(offerData.investContacts) ? offerData.investContacts : [];
    const notes = String(offerData.notes ?? '');
    const paymentTerms = String(
        offerData.paymentTerms ?? 'Do uzgodnienia lub według indywidualnych warunków handlowych.'
    );

    const children: (Paragraph | Table)[] = [];

    // A-01: stempel na początku dokumentu.
    if (dataCorrupted) children.push(buildCorruptedBanner());

    // 1. Tytuł
    children.push(buildTitleParagraph(offerNumber, documentType));

    // 2. Daty
    children.push(...buildDateParagraphs(offerDate, validity, documentType));

    // 3. Info grid: Klient + Inwestycja
    children.push(
        buildClientInvestTable(
            clientName,
            clientNip,
            clientAddress,
            clientContact,
            investName,
            investAddress,
            investContractor,
            investLocationDescription,
            investContacts
        )
    );

    // 4. Tabele studni per DN
    const separateTransport =
        offerData.transportSeparate === true ||
        offerData.transportSeparate === 1 ||
        offerData.transportSeparate === '1';
    const lubricant =
        offerData.lubricant && typeof offerData.lubricant === 'object'
            ? (offerData.lubricant as {
                  enabled?: unknown;
                  quantityKg?: unknown;
                  priceNetto?: unknown;
              })
            : null;
    const savedTotal = Number(offerData.totalNetto);
    const savedWellsTotal = Number.isFinite(savedTotal)
        ? savedTotal - (lubricant?.enabled ? Number(lubricant.priceNetto ?? 0) : 0)
        : undefined;
    const {
        paragraphs: dnParagraphs,
        summaries,
        grandTotal,
        transportTotal
    } = buildWellTables(wells, separateTransport, isOrder ? undefined : savedWellsTotal);
    children.push(...dnParagraphs);

    // 4b. Osobna pozycja transportu (TR-STUDNIE) przed podsumowaniem
    let grand = grandTotal;
    if (separateTransport && transportTotal > 0) {
        const km = Number(offerData.transportKm) || 0;
        const rate = Number(offerData.transportRate) || 0;
        const perTrip = km * rate;
        const trips = perTrip > 0 ? Math.round((transportTotal / perTrip) * 100) / 100 : 0;
        summaries.push({
            label: 'Transport bez rozładunku',
            count: trips,
            totalPrice: transportTotal
        });
        grand += transportTotal;
    }
    const lubricantSummary =
        lubricant?.enabled && Number(lubricant.priceNetto) > 0
            ? {
                  quantityKg: Number(lubricant.quantityKg) || 0,
                  priceNetto: Number(lubricant.priceNetto) || 0
              }
            : undefined;
    if (lubricantSummary) grand += lubricantSummary.priceNetto;

    // 5. Podsumowanie
    children.push(...buildSummarySection(summaries, grand, lubricantSummary));

    // 6. Uwagi
    if (notes) {
        children.push(buildNotesParagraph(notes));
    }

    // 6b. Uwagi per-studnia
    const wellUwagi = (wells as Array<Record<string, unknown>>)
        .filter((w) => w.uwagi && String(w.uwagi).trim())
        .map((w) => ({
            name: String(w.name ?? '—'),
            dn: String(w.dn ?? ''),
            uwagi: String(w.uwagi)
        }));
    if (wellUwagi.length > 0) {
        children.push(...buildWellUwagiParagraph(wellUwagi));
    }

    // 7. Warunki płatności
    children.push(buildPaymentTermsParagraph(paymentTerms));

    // 8. Statyczne warunki handlowe
    children.push(...buildStaticTerms());

    // 9. Dane kontaktowe
    children.push(...buildContactSection(authorUser, guardianUser));

    return children;
}
