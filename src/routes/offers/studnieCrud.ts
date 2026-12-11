import express from 'express';
import prisma, { Prisma } from '../../prismaClient';
import { logAudit } from '../../services/auditService';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import crypto from 'crypto';
import { normalizeDate } from '../../helpers';
import { searchCache } from '../../utils/searchCache';
import { logger } from '../../utils/logger';
import { validateData } from '../../validators/authSchema';
import { WRITE_LIMITER } from '../../middleware/rateLimiters';
import { buildRoleWhereConditionWithShares } from '../../utils/roleFilter';
import { resolveWriteUserId, resolveAssignUserId, canReadWithShare } from '../../utils/ownership';
import { versionedWrite, mapVersionConflict } from '../../utils/versionWrite';
import { assertDocLockForWrite, mapDocLockConflict } from '../../utils/docLocks';
import { isUniqueConstraintError, mapPrismaError } from '../../utils/prismaErrors';
import { HOT_TX_OPTS } from '../../utils/hotTx';
import { roundMoney } from '../../utils/money';
import { deriveStudnieListDisplayPrice } from '../../utils/studnieListDisplayPrice';
import {
    isEnabledLubricantSnapshot,
    validateLubricantOfferSnapshot,
    type LubricantSnapshotValidation
} from '../../services/lubricant/offerSnapshot';
import {
    deriveStudnieLubricantConnections,
    LubricantConnectionSourceError
} from '../../services/lubricant/connections';
import {
    claimIdempotencyKey,
    completeIdempotencyKey,
    idempotencyKeyFrom
} from '../../utils/idempotency';
import { offersStudnieBatchSchema, paginationQuerySchema } from '../../validators/offerSchemas';
import { hasProductionOrdersForOffer } from '../../utils/productionOrderGuard';
import { resolveActive, resolveActiveForStamp } from '../../services/pricelistVersionService';
import { shadowStudnieTotal } from '../../services/pricelist/shadowSum';
import {
    decimalMoneyValueToNumber,
    decimalMoneyRowsToNumbers
} from '../../services/pricelist/moneySerialization';
import {
    allocateNextOfferNumber,
    getCurrentOfferNumberYear,
    isSameGeneratedOfferRetry,
    withOfferNumber
} from '../../services/offers/offerNumbering';

const router = express.Router();
const uuidv4 = crypto.randomUUID.bind(crypto);

function offerLubricantSnapshot(data: string | null | undefined): unknown {
    if (!data) return undefined;
    try {
        return (JSON.parse(data) as Record<string, unknown>).lubricant;
    } catch {
        return undefined;
    }
}

async function validateStudnieLubricantForWells(
    value: unknown,
    role: string | null,
    previousValue: unknown,
    wells: unknown,
    pricelistVersionId: string | null | undefined
): Promise<LubricantSnapshotValidation> {
    if (!isEnabledLubricantSnapshot(value)) {
        return validateLubricantOfferSnapshot(value, role, previousValue);
    }
    if (!pricelistVersionId) {
        return {
            ok: false,
            status: 409,
            code: 'LUBRICANT_PRODUCT_VERSION_UNAVAILABLE',
            error: 'Nie można zweryfikować uszczelek bez przypiętej wersji cennika studni',
            versionId: null,
            snapshot: null
        };
    }
    try {
        const expectedConnections = await deriveStudnieLubricantConnections(
            wells,
            pricelistVersionId
        );
        return validateLubricantOfferSnapshot(value, role, previousValue, expectedConnections);
    } catch (error) {
        if (!(error instanceof LubricantConnectionSourceError)) throw error;
        return {
            ok: false,
            status: 400,
            code: error.code,
            error: error.message,
            versionId: null,
            snapshot: null
        };
    }
}

const ORDERED_WELL_WHITELIST = new Set<string>([]);

// Pola lotne / techniczne — nie wyzwalają 403 (header oferty edytowalny, auto-recalc nie blokuje)
const IGNORED_WELL_FIELDS = new Set<string>([
    'name',
    'configSource',
    'autoSelect',
    'autoLocked',
    'configStatus',
    'configErrors',
    'price',
    'weight',
    'height',
    'totalPrice',
    'updatedAt'
]);

// Well-level lock: Konfiguracja + Parametry + config/przejscia. Header oferty (clientName itp.) poza guardem.
const LOCKED_WELL_FIELDS = new Set<string>([
    // Konfiguracja studni
    'numer',
    'dn',
    'rzednaWlazu',
    'rzednaDna',
    'doplata',
    'redukcjaDN1000',
    'redukcjaTargetDN',
    'redukcjaMinH',
    'redukcjaZakonczenie',
    'redukcjaZakonczenieByDn',
    'zakonczenie',
    'zakonczenieByDn',
    'stycznaNadbudowa1200',
    'psiaBuda',
    '_psiaBudaBackup',
    'uwagi',
    'config',
    'przejscia',
    // Parametry tej studni (WELL_PARAM_DEFS)
    'nadbudowa',
    'dennicaMaterial',
    'wkladkaDennica',
    'wkladkaNadbudowa',
    'wkladkaZwienczenie',
    'klasaBetonu',
    'agresjaChemiczna',
    'agresjaMrozowa',
    'klasaNosnosci_korpus',
    'klasaNosnosci_zwienczenie',
    'malowanieW',
    'malowanieZ',
    'powlokaNameW',
    'powlokaNameZ',
    'malowanieWewCena',
    'malowanieZewCena',
    'kineta',
    'precoFullHeight',
    'spocznik',
    'redukcjaKinety',
    'stopnie',
    'spocznikH',
    'usytuowanie',
    'uszczelka',
    'magazyn',
    'magazynDennica',
    'magazynNadbudowa',
    'wkladkaOsadnikPreco',
    'wkladkaOsadnikH'
]);

function normalizeValue(v: unknown): unknown {
    if (v === undefined) return null;
    if (v === '') return null;
    return v;
}

function stableStringify(v: unknown): string {
    if (v === null || v === undefined) return 'null';
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (typeof v === 'object') {
        const obj = v as Record<string, unknown>;
        const keys = Object.keys(obj).sort();
        return (
            '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(obj[k])).join(',') + '}'
        );
    }
    return JSON.stringify(v);
}

function stripAutoConfig(config: unknown): unknown {
    if (!Array.isArray(config)) return config;
    return (config as Array<Record<string, unknown>>)
        .filter((item) => !item.autoAdded)
        .map((item) => {
            const copy: Record<string, unknown> = {};
            for (const k of Object.keys(item)) {
                if (
                    [
                        'frozenPrice',
                        'frozenPriceBase',
                        'frozenStandalonePrice',
                        'frozenName',
                        '_osadnikCost'
                    ].includes(k)
                )
                    continue;
                copy[k] = normalizeValue(item[k]);
            }
            return copy;
        })
        .sort((a, b) => stableStringify(a).localeCompare(stableStringify(b)));
}

function stripAutoPrzejscia(przejscia: unknown): unknown {
    if (!Array.isArray(przejscia)) return przejscia;
    return (przejscia as Array<Record<string, unknown>>).map((p) => {
        const copy: Record<string, unknown> = {};
        for (const k of Object.keys(p)) {
            if (
                [
                    'frozenPrice',
                    'frozenPriceBase',
                    'frozenName',
                    'frozenTransitionPrice',
                    'frozenDrillingPrice',
                    'frozenDrillingName',
                    'frozenDrillingDn'
                ].includes(k)
            )
                continue;
            copy[k] = normalizeValue(p[k]);
        }
        return copy;
    });
}

function canonicalWell(well: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(well)) {
        if (IGNORED_WELL_FIELDS.has(k)) continue;
        if (!LOCKED_WELL_FIELDS.has(k)) continue;
        let v = normalizeValue(well[k]);
        if (k === 'config') v = stripAutoConfig(v);
        else if (k === 'przejscia') v = stripAutoPrzejscia(v);
        out[k] = v;
    }
    // also normalize arrays order for determinism
    if (Array.isArray(out.config))
        out.config = (out.config as unknown[])
            .slice()
            .sort((a, b) => stableStringify(a).localeCompare(stableStringify(b)));
    if (Array.isArray(out.przejscia))
        out.przejscia = (out.przejscia as unknown[])
            .slice()
            .sort((a, b) => stableStringify(a).localeCompare(stableStringify(b)));
    return out;
}

function extractWellsFromOfferData(dataStr: string | null): Array<Record<string, unknown>> {
    if (!dataStr) return [];
    try {
        const parsed = JSON.parse(dataStr);
        const wells =
            (parsed.wells as Array<Record<string, unknown>>) ||
            ((parsed.data as Record<string, unknown>)?.wells as Array<Record<string, unknown>>) ||
            (((parsed.data as Record<string, unknown>)?.data as Record<string, unknown>)
                ?.wells as Array<Record<string, unknown>>) ||
            [];
        return Array.isArray(wells) ? wells : [];
    } catch {
        return [];
    }
}

function extractWellsFromIncoming(o: Record<string, unknown>): Array<Record<string, unknown>> {
    const fromTop = o.wells as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(fromTop)) return fromTop;
    const d = o.data as Record<string, unknown> | undefined;
    if (d) {
        if (Array.isArray(d.wells)) return d.wells as Array<Record<string, unknown>>;
        const nested = (d.data as Record<string, unknown>)?.wells;
        if (Array.isArray(nested)) return nested as Array<Record<string, unknown>>;
    }
    return [];
}

function getIncomingWellsIfProvided(
    offer: Record<string, unknown>
): Array<Record<string, unknown>> | null {
    if (Array.isArray(offer.wells)) return offer.wells as Array<Record<string, unknown>>;
    const data = offer.data as Record<string, unknown> | undefined;
    if (data && Array.isArray(data.wells)) return data.wells as Array<Record<string, unknown>>;
    const nested = data?.data as Record<string, unknown> | undefined;
    return nested && Array.isArray(nested.wells)
        ? (nested.wells as Array<Record<string, unknown>>)
        : null;
}

function hasWellConfiguration(well: Record<string, unknown>): boolean {
    const config = Array.isArray(well.config)
        ? well.config
        : Array.isArray(well.components)
          ? well.components
          : [];
    return config.some((item) => {
        if (!item || typeof item !== 'object') return false;
        const component = item as Record<string, unknown>;
        if (typeof component.productId !== 'string' || !component.productId.trim()) return false;
        const quantity = component.quantity;
        return quantity === undefined || !Number.isFinite(Number(quantity)) || Number(quantity) > 0;
    });
}

function hasUnpermittedEmptyWell(
    incomingWells: Array<Record<string, unknown>>,
    existingWells: Array<Record<string, unknown>>,
    orderedWellIds: Set<string>
): boolean {
    return incomingWells.some((incomingWell) => {
        if (hasWellConfiguration(incomingWell)) return false;
        const wellId = typeof incomingWell.id === 'string' ? incomingWell.id : '';
        if (!wellId || !orderedWellIds.has(wellId)) return true;

        const existingWell = existingWells.find((well) => well.id === wellId);
        if (!existingWell || hasWellConfiguration(existingWell)) return true;

        // Legacy PZ snapshots may already reference an empty well. Permit only
        // an unchanged empty configuration; the normal order lock below still
        // rejects edits to its protected fields.
        const normalizedExisting = {
            ...existingWell,
            config: Array.isArray(existingWell.config) ? existingWell.config : [],
            przejscia: Array.isArray(existingWell.przejscia) ? existingWell.przejscia : []
        };
        const normalizedIncoming = {
            ...incomingWell,
            config: Array.isArray(incomingWell.config) ? incomingWell.config : [],
            przejscia: Array.isArray(incomingWell.przejscia) ? incomingWell.przejscia : []
        };
        return !isWellDiffWhitelisted(normalizedExisting, normalizedIncoming);
    });
}

function emptyWellPositionError() {
    return {
        error: 'Każda zapisywana pozycja studni musi zawierać co najmniej jeden element.',
        code: 'EMPTY_WELL_POSITION'
    };
}

/**
 * Kolumna totalPrice z kształtu incoming (create i PUT współdzielą).
 * FE (offerSave) niesie totalBrutto/totalNetto bez totalPrice — bez tego
 * gałąź kolumna lądowała na 0 mimo żywych danych (kolejka opieki: 0,00 PLN).
 * Kolejność: jawny totalPrice/price > totalBrutto (top/data) > data.totalPrice.
 * Zawsze zaokrąglone do 2 miejsc (SSoT: src/utils/money.ts).
 */
export function deriveStudnieTotalPrice(o: Record<string, unknown>): number {
    const d =
        o.data && typeof o.data === 'object' && !Array.isArray(o.data)
            ? (o.data as Record<string, unknown>)
            : undefined;
    const raw = o.totalPrice ?? o.price ?? o.totalBrutto ?? d?.totalBrutto ?? d?.totalPrice ?? 0;
    return roundMoney(raw);
}

/**
 * Batch wariant guard ordered-well (P4-P0): jedno zapytanie zamiast
 * N× query+parse w pętlach batch POST/PUT. Semantyka potrójnego OR identyczna.
 */
async function getOrderedWellIdsForOffers(offerIds: string[]): Promise<Map<string, Set<string>>> {
    const out = new Map<string, Set<string>>();
    const ids = [...new Set(offerIds.filter(Boolean))];
    if (ids.length === 0) return out;
    for (const id of ids) out.set(id, new Set());
    const rows =
        (await prisma.$queryRaw<Array<{ offerStudnieId: string | null; data: string | null }>>`
        SELECT "offerStudnieId", data FROM orders_studnie_rel
        WHERE "offerStudnieId" IN (${Prisma.join(ids)})
           OR CASE WHEN pg_input_is_valid(data, 'jsonb')
                THEN data::jsonb ->> 'offerId' END IN (${Prisma.join(ids)})
           OR CASE WHEN pg_input_is_valid(data, 'jsonb')
                THEN data::jsonb ->> 'offerStudnieId' END IN (${Prisma.join(ids)})
    `) || [];
    for (const r of rows) {
        if (!r.data) continue;
        let d: Record<string, unknown>;
        try {
            d = JSON.parse(r.data) as Record<string, unknown>;
        } catch {
            continue;
        }
        // Których ofert dotyczy ten wiersz (jak w wersji pojedynczej).
        const matched = new Set<string>();
        if (r.offerStudnieId && out.has(r.offerStudnieId)) matched.add(r.offerStudnieId);
        const nested = d.data as Record<string, unknown> | undefined;
        for (const cand of [
            d.offerId,
            d.offerStudnieId,
            nested?.offerId,
            nested?.offerStudnieId,
            (nested?.data as Record<string, unknown> | undefined)?.offerStudnieId
        ]) {
            if (typeof cand === 'string' && out.has(cand)) matched.add(cand);
        }
        if (matched.size === 0) continue;
        const ids2 = new Set<string>();
        const wells =
            (d.wells as Array<{ id?: string }>) ||
            ((d.data as Record<string, unknown>)?.wells as Array<{ id?: string }>) ||
            (((d.data as Record<string, unknown>)?.data as Record<string, unknown>)
                ?.wells as Array<{
                id?: string;
            }>) ||
            [];
        for (const w of wells) if (w?.id) ids2.add(w.id);
        if (Array.isArray(d))
            for (const w of d)
                if ((w as Record<string, unknown>)?.id)
                    ids2.add((w as Record<string, unknown>).id as string);
        const altWells = extractWellsFromOfferData(r.data);
        for (const w of altWells)
            if ((w as Record<string, unknown>).id)
                ids2.add((w as Record<string, unknown>).id as string);
        for (const m of matched) {
            const s = out.get(m);
            if (s) for (const id of ids2) s.add(id);
        }
    }
    return out;
}

function isWellDiffWhitelisted(
    oldWell: Record<string, unknown>,
    newWell: Record<string, unknown>
): boolean {
    // ORDERED_WELL_WHITELIST empty → pełny lock, ale ignoruj lotne pola i znormalizuj
    const a = canonicalWell(oldWell);
    const b = canonicalWell(newWell);
    const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of allKeys) {
        if (ORDERED_WELL_WHITELIST.has(k)) continue;
        if (stableStringify(a[k]) !== stableStringify(b[k])) return false;
    }
    return true;
}

const writeOffersLimiter = WRITE_LIMITER;

router.get('/studnie', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const pq = paginationQuerySchema.parse(req.query);
        const whereCondition = authReq.user
            ? buildRoleWhereConditionWithShares(authReq.user, 'offer_studnie', 's')
            : Prisma.empty;

        logger.debug('Offers', 'GET /studnie', {
            userId: authReq.user?.id,
            role: authReq.user?.role
        });

        const validSortMap: Record<string, string> = {
            createdAt: '"createdAt"',
            updatedAt: '"updatedAt"',
            offer_number: '"offer_number"'
        };
        const sortCol = validSortMap[pq.sort || 'createdAt'] || '"createdAt"';
        const sortDir = pq.order === 'asc' ? 'ASC' : 'DESC';

        // P1-2 cursor keyset: when cursor+cursorId present and sort=createdAt/updatedAt, use keyset seek (O(log N)) vs OFFSET scan
        const cursorVal = (pq as unknown as { cursor?: string; cursorId?: string }).cursor;
        const cursorId = (pq as unknown as { cursor?: string; cursorId?: string }).cursorId;
        const canKeyset =
            !!cursorVal &&
            !!cursorId &&
            (pq.sort === 'createdAt' || pq.sort === 'updatedAt' || !pq.sort);
        let cursorWhere = Prisma.empty;
        if (canKeyset) {
            const cursorCol = sortCol;
            const cmp = sortDir === 'DESC' ? Prisma.sql`<` : Prisma.sql`>`;
            const eqCmp = sortDir === 'DESC' ? Prisma.sql`<` : Prisma.sql`>`;
            // WHERE (col < cursor) OR (col = cursor AND id < cursorId) for DESC; opposite for ASC
            cursorWhere = Prisma.sql`AND (${Prisma.raw(cursorCol)} ${cmp} ${cursorVal} OR (${Prisma.raw(cursorCol)} = ${cursorVal} AND id ${eqCmp} ${cursorId}))`;
        }

        const offers = canKeyset
            ? await prisma.$queryRaw<
                  Array<{
                      id: string;
                      userId: string | null;
                      offer_number: string | null;
                      state: string | null;
                      wellCount: number | null;
                      totalPrice: number | null;
                      createdAt: string | null;
                      updatedAt: string | null;
                      version: number | null;
                      pricelistVersionId: string | null;
                  }>
              >`SELECT id, "userId", "offer_number", state, "wellCount", "totalPrice", version,
                "pricelistVersionId",
                "createdAt",
                "updatedAt"
              FROM offers_studnie_rel s ${whereCondition} ${cursorWhere}
                ORDER BY ${Prisma.raw(sortCol + ' ' + sortDir)}, id ${Prisma.raw(sortDir)}
                LIMIT ${pq.limit + 1}`
            : await prisma.$queryRaw<
                  Array<{
                      id: string;
                      userId: string | null;
                      offer_number: string | null;
                      state: string | null;
                      wellCount: number | null;
                      totalPrice: number | null;
                      createdAt: string | null;
                      updatedAt: string | null;
                      version: number | null;
                      pricelistVersionId: string | null;
                  }>
              >`SELECT id, "userId", "offer_number", state, "wellCount", "totalPrice", version,
                "pricelistVersionId",
                "createdAt",
                "updatedAt"
              FROM offers_studnie_rel s ${whereCondition}
                 ORDER BY ${Prisma.raw(sortCol + ' ' + sortDir)}
                LIMIT ${pq.limit} OFFSET ${pq.skip}`;

        const countResult = canKeyset
            ? null
            : await prisma.$queryRaw<Array<{ cnt: number }>>`
            SELECT COUNT(*) as cnt FROM offers_studnie_rel s ${whereCondition}`;
        const totalCount = canKeyset ? null : Number(countResult?.[0]?.cnt ?? 0);

        // keyset: hasMore + nextCursor from extra row
        let hasMore = false;
        let rawOffers = offers;
        let nextCursor: string | null = null;
        let nextCursorId: string | null = null;
        if (canKeyset && offers.length > pq.limit) {
            hasMore = true;
            rawOffers = offers.slice(0, pq.limit);
            const last = rawOffers[rawOffers.length - 1];
            // cursor field matches sortCol
            const cursorField = pq.sort === 'updatedAt' ? last.updatedAt : last.createdAt;
            nextCursor = cursorField || last.createdAt || null;
            nextCursorId = last.id || null;
        }

        const mapped = rawOffers.map((offer) => {
            return {
                id: offer.id,
                type: 'studnia_oferta',
                userId: offer.userId,
                number: offer.offer_number,
                title: `Oferta Studnia ${offer.offer_number || offer.id}`,
                price: decimalMoneyValueToNumber(offer.totalPrice) ?? 0,
                status: offer.state === 'final' ? 'active' : 'draft',
                createdAt: offer.createdAt || new Date().toISOString(),
                updatedAt: offer.updatedAt || offer.createdAt || new Date().toISOString(),
                lastEditedBy: offer.userId,
                wellCount: typeof offer.wellCount === 'number' ? offer.wellCount : 0,
                totalPrice: decimalMoneyValueToNumber(offer.totalPrice) ?? 0,
                // F3 freeze: wersja cennika z chwili utworzenia (null = legacy).
                pricelistVersionId: offer.pricelistVersionId ?? null,
                // P0-D2: baza optimistic lockingu (round-trip bez zmian frontu).
                version: offer.version ?? 1
            };
        });

        logger.debug('Offers', 'GET /studnie wynik', {
            count: mapped.length,
            ids: mapped.map((o) => o.id)
        });
        if (canKeyset) {
            res.json({
                data: mapped,
                totalCount,
                hasMore,
                nextCursor,
                nextCursorId,
                skip: pq.skip,
                limit: pq.limit
            });
        } else {
            res.json({ data: mapped, totalCount, skip: pq.skip, limit: pq.limit });
        }
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd GET /studnie', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.get('/studnie/:id', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const { id } = req.params;

        const offer = await prisma.offers_studnie_rel.findUnique({
            where: { id }
        });
        if (!offer) return res.status(404).json({ error: 'Oferta studni nie istnieje' });

        if (!(await canReadWithShare(authReq.user, offer.userId, 'offer_studnie', id))) {
            return res.status(403).json({ error: 'Brak uprawnień do odczytu tej oferty' });
        }

        let parsedData: Record<string, unknown> = {};
        try {
            if (offer.data) parsedData = JSON.parse(offer.data);
        } catch (_e) {
            logger.warn('Offers', 'Uszkodzony JSON data w ofercie studni (GET)', id);
        }

        let studnieDetailHistory: unknown[] = [];
        try {
            studnieDetailHistory = JSON.parse(offer.history || '[]');
        } catch {
            studnieDetailHistory = [];
        }

        res.json({
            data: {
                id: offer.id,
                type: 'studnia_oferta',
                userId: offer.userId,
                title: `Oferta Studnia ${offer.offer_number || offer.id}`,
                price: (parsedData.totalPrice as number) || 0,
                status: offer.state === 'final' ? 'active' : 'draft',
                createdAt: offer.createdAt || new Date().toISOString(),
                updatedAt: offer.updatedAt || offer.createdAt || new Date().toISOString(),
                lastEditedBy: offer.userId,
                data: parsedData,
                history: studnieDetailHistory,
                // F3 freeze: wersja cennika z chwili utworzenia (null = legacy).
                pricelistVersionId: offer.pricelistVersionId ?? null
            }
        });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.post(
    '/studnie',
    requireAuth,
    writeOffersLimiter,
    validateData(offersStudnieBatchSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        // P1-A: Idempotency-Key (opcjonalny) — retry nie tworzy duplikatu.
        const idemEndpoint = 'POST /api/offers-studnie';
        const idemKey = idempotencyKeyFrom(req);
        const idemUser = authReq.user?.id || '';
        try {
            if (idemKey) {
                const claim = await claimIdempotencyKey(idemUser, idemEndpoint, idemKey, req.body);
                if (claim.action === 'replay') return res.status(claim.status).json(claim.body);
                if (claim.action === 'reuse')
                    return res.status(409).json({
                        error: 'Klucz idempotencji użyty z innym payloadem',
                        code: 'IDEMPOTENCY_KEY_REUSE'
                    });
                if (claim.action === 'in-progress')
                    return res.status(409).json({
                        error: 'Żądanie w trakcie przetwarzania — spróbuj ponownie',
                        code: 'IDEMPOTENCY_IN_PROGRESS'
                    });
            }
            const incoming = req.body.data || [req.body];
            // F3 freeze: jedna aktywna wersja cennika na cały batch. Brak ACTIVE
            // blokuje tworzenie nowej oferty (409), błąd odczytu to 503 — nigdy
            // cicha pieczątka `null` przy zapisie.
            const stampStudnie = await resolveActiveForStamp('studnie');
            if (stampStudnie.failed) {
                const unavailable = {
                    error: 'Nie można odczytać aktywnego cennika — spróbuj ponownie',
                    code: 'PRICELIST_UNAVAILABLE'
                };
                if (idemKey)
                    await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 503, unavailable);
                return res.status(503).json(unavailable);
            }
            const frozenStudnieVersionId = stampStudnie.id;

            // P1.3: batch preload olds — 1 query zamiast N×findUnique
            const incomingIds = incoming
                .map((o: { id?: unknown }) => (typeof o.id === 'string' ? (o.id as string) : ''))
                .filter(Boolean) as string[];
            const oldsList: Array<{
                id: string;
                history: string | null;
                data: string | null;
                state: string | null;
                userId: string | null;
                version: number | null;
                totalPrice: number | null;
                pricelistVersionId: string | null;
                lubricantVersionId: string | null;
                offer_number: string | null;
            }> =
                incomingIds.length > 0
                    ? decimalMoneyRowsToNumbers(
                          await prisma.offers_studnie_rel.findMany({
                              where: { id: { in: incomingIds } },
                              select: {
                                  id: true,
                                  history: true,
                                  data: true,
                                  state: true,
                                  userId: true,
                                  version: true,
                                  totalPrice: true,
                                  pricelistVersionId: true,
                                  lubricantVersionId: true,
                                  offer_number: true
                              }
                          }),
                          ['totalPrice']
                      )
                    : [];
            const oldMap = new Map(oldsList.map((r) => [r.id, r]));
            // P4-P0: ordered-well guard jednym zapytaniem (nie per oferta w pętli).
            const orderedGuardMap = await getOrderedWellIdsForOffers(incomingIds);
            // Pieczątka po „Przelicz do aktywnego": update może nieść żądane
            // o.pricelistVersionId — musi równać się bieżącej ACTIVE (1 odczyt
            // na batch; brak pola = pieczątka stoi jak dziś).
            const stampWanted = incoming.some(
                (o: { id?: unknown; pricelistVersionId?: unknown }) =>
                    typeof o.id === 'string' &&
                    oldMap.has(o.id) &&
                    typeof o.pricelistVersionId === 'string' &&
                    o.pricelistVersionId
            );
            const activeStudnieId = stampWanted
                ? ((await resolveActive('studnie'))?.id ?? null)
                : null;
            // P1.1: walidacja + kolekcja, potem atomowy zapis batch w jednej transakcji
            const pending: Array<{
                docId: string;
                create: Record<string, unknown>;
                update: Record<string, unknown>;
                // P0-D2: optimistic locking.
                exists: boolean;
                serverVersion: number | null;
                clientVersion: number | null;
                generateOfferNumber: boolean;
                organizationUnit: string | null;
                auditAction: 'create' | 'update';
                auditOld: Record<string, unknown> | null;
                auditNew: Record<string, unknown>;
            }> = [];
            // M3: jawny numer oferty musi być unikalny (I-004) — jak w ruryCrud.
            const wantedNumbers = new Map<string, string>();
            const retryGeneratedResults: Record<string, unknown>[] = [];
            for (const o of incoming) {
                if (o.generateOfferNumber) continue;
                const candidateId = typeof o.id === 'string' ? o.id : '';
                if (!oldMap.has(candidateId)) continue;
                const num =
                    typeof o.number === 'string' && o.number
                        ? o.number
                        : typeof o.offer_number === 'string' && o.offer_number
                          ? o.offer_number
                          : '';
                if (!num) continue;
                const numDocId = typeof o.id === 'string' ? o.id : '';
                const clash = wantedNumbers.get(num);
                if (clash !== undefined && (clash !== numDocId || numDocId === '')) {
                    const dup = { error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' };
                    if (idemKey)
                        await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 409, dup);
                    return res.status(409).json(dup);
                }
                wantedNumbers.set(num, numDocId);
            }
            if (wantedNumbers.size > 0) {
                const taken = await prisma.offers_studnie_rel.findMany({
                    where: { offer_number: { in: [...wantedNumbers.keys()] } },
                    select: { id: true, offer_number: true }
                });
                const conflict = taken.find(
                    (t) => t.offer_number && wantedNumbers.get(t.offer_number!) !== t.id
                );
                if (conflict) {
                    const dup = { error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' };
                    if (idemKey)
                        await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 409, dup);
                    return res.status(409).json(dup);
                }
            }
            for (const o of incoming) {
                let docId = o.id;
                if (!docId) {
                    // P1-A: deterministyczne id przy kluczu — retry trafia w ten sam rekord.
                    docId = idemKey
                        ? 'idem-' +
                          crypto
                              .createHash('sha256')
                              .update(
                                  `${idemUser}|${idemEndpoint}|${idemKey}|${incoming.indexOf(o)}`
                              )
                              .digest('hex')
                              .slice(0, 16)
                        : uuidv4();
                }

                let newHistory: unknown[] = [];
                let effectiveUserId: string;
                const old = oldMap.get(docId) || null;
                if (old) {
                    // P0.1: zapis wymaga prawa względem STAREGO właściciela,
                    // zmiana opiekuna — dodatkowo względem NOWEGO.
                    const requestedUserId =
                        typeof o.userId === 'string' && o.userId ? o.userId : '';
                    const assigned = resolveAssignUserId(
                        authReq.user,
                        old.userId,
                        requestedUserId || undefined
                    );
                    if (!assigned.allowed) {
                        // P2: domknij klucz wynikiem — retry replayuje 403
                        // zamiast wisieć PENDING (fałszywe in-progress 5 min).
                        const forbidden = { error: 'Brak uprawnień do modyfikacji tej oferty' };
                        if (idemKey)
                            await completeIdempotencyKey(
                                idemUser,
                                idemEndpoint,
                                idemKey,
                                403,
                                forbidden
                            );
                        return res.status(403).json(forbidden);
                    }
                    effectiveUserId = assigned.effectiveUserId;
                } else {
                    // P0.1: create tylko dla siebie / subUsera (pro) / dowolnie (admin).
                    const resolved = resolveWriteUserId(authReq.user, o.userId);
                    if (!resolved.allowed) {
                        const forbiddenCreate = {
                            error: 'Brak uprawnień do utworzenia oferty dla tego użytkownika'
                        };
                        if (idemKey)
                            await completeIdempotencyKey(
                                idemUser,
                                idemEndpoint,
                                idemKey,
                                403,
                                forbiddenCreate
                            );
                        return res.status(403).json(forbiddenCreate);
                    }
                    effectiveUserId = resolved.effectiveUserId;
                }
                if (old && o.generateOfferNumber === true && old.offer_number) {
                    if (!isSameGeneratedOfferRetry(old.data, o, old.offer_number)) {
                        return res.status(409).json({
                            error: 'Oferta została już zapisana; odśwież ją przed kolejną zmianą',
                            code: 'OFFER_CREATE_RETRY_CONFLICT'
                        });
                    }
                    retryGeneratedResults.push({ id: docId, ok: true, number: old.offer_number });
                    continue;
                }

                const nestedData =
                    o.data && typeof o.data === 'object' && !Array.isArray(o.data)
                        ? (o.data as Record<string, unknown>)
                        : null;
                const hasLubricantSnapshot =
                    Object.prototype.hasOwnProperty.call(o, 'lubricant') ||
                    Boolean(
                        nestedData && Object.prototype.hasOwnProperty.call(nestedData, 'lubricant')
                    );
                const previousLubricant = offerLubricantSnapshot(old?.data);
                const lubricantValue = hasLubricantSnapshot
                    ? Object.prototype.hasOwnProperty.call(o, 'lubricant')
                        ? o.lubricant
                        : nestedData?.lubricant
                    : previousLubricant;
                const requestedProductStamp =
                    old && typeof o.pricelistVersionId === 'string' ? o.pricelistVersionId : '';
                const productVersionId = old
                    ? requestedProductStamp && requestedProductStamp === activeStudnieId
                        ? requestedProductStamp
                        : (old.pricelistVersionId ?? frozenStudnieVersionId)
                    : frozenStudnieVersionId;
                const lubricantWells =
                    getIncomingWellsIfProvided(o as Record<string, unknown>) ??
                    extractWellsFromOfferData(old?.data ?? null);
                const lubricantValidation = await validateStudnieLubricantForWells(
                    lubricantValue,
                    authReq.user?.role ?? null,
                    previousLubricant,
                    lubricantWells,
                    productVersionId
                );
                if (!lubricantValidation.ok) {
                    const issue = {
                        error: lubricantValidation.error,
                        code: lubricantValidation.code
                    };
                    if (idemKey)
                        await completeIdempotencyKey(
                            idemUser,
                            idemEndpoint,
                            idemKey,
                            lubricantValidation.status ?? 400,
                            issue
                        );
                    return res.status(lubricantValidation.status ?? 400).json(issue);
                }
                if (!old && !frozenStudnieVersionId) {
                    // Etap 1: nowa oferta bez aktywnego cennika nie ma z czego
                    // wycenić — zamiast cichej pieczątki `null` blokujemy zapis.
                    const noActive = {
                        error: 'Brak aktywnego cennika — nie można wycenić nowej oferty',
                        code: 'NO_ACTIVE_VERSION'
                    };
                    if (idemKey)
                        await completeIdempotencyKey(
                            idemUser,
                            idemEndpoint,
                            idemKey,
                            409,
                            noActive
                        );
                    return res.status(409).json(noActive);
                }
                // Guard: pełna blokada studni na zamówieniu (tylko ordered, ignoruj lotne)
                if (old) {
                    try {
                        const orderedIds = orderedGuardMap.get(docId) || new Set<string>();
                        if (orderedIds.size > 0) {
                            const oldWells = extractWellsFromOfferData(old.data);
                            const newWells = extractWellsFromIncoming(o as Record<string, unknown>);
                            for (const oid of orderedIds) {
                                const oldWell = oldWells.find((w) => w.id === oid) as
                                    Record<string, unknown> | undefined;
                                const newWell = newWells.find((w) => w.id === oid) as
                                    Record<string, unknown> | undefined;
                                if (oldWell && !newWell) {
                                    const lockedGone = {
                                        error: 'Nie można usunąć studni na zamówieniu — usuń najpierw zamówienie.'
                                    };
                                    if (idemKey)
                                        await completeIdempotencyKey(
                                            idemUser,
                                            idemEndpoint,
                                            idemKey,
                                            403,
                                            lockedGone
                                        );
                                    return res.status(403).json(lockedGone);
                                }
                                if (
                                    oldWell &&
                                    newWell &&
                                    !isWellDiffWhitelisted(oldWell, newWell)
                                ) {
                                    const lockedEdit = {
                                        error: 'Studnia na zamówieniu — Konfiguracja i Parametry zablokowane. Edytuj przez zamówienie.'
                                    };
                                    if (idemKey)
                                        await completeIdempotencyKey(
                                            idemUser,
                                            idemEndpoint,
                                            idemKey,
                                            403,
                                            lockedEdit
                                        );
                                    return res.status(403).json(lockedEdit);
                                }
                            }
                        }
                    } catch (guardErr) {
                        if (
                            guardErr &&
                            typeof guardErr === 'object' &&
                            'status' in (guardErr as Record<string, unknown>)
                        )
                            throw guardErr;
                        logger.warn('Offers', 'Guard ordered well failed', String(guardErr));
                    }
                }

                const incomingWellRows = getIncomingWellsIfProvided(o as Record<string, unknown>);
                const rejectsMissingNewWells = !old && incomingWellRows === null;
                const rejectsEmptyWellList =
                    incomingWellRows !== null && incomingWellRows.length === 0;
                if (
                    rejectsMissingNewWells ||
                    rejectsEmptyWellList ||
                    (incomingWellRows !== null &&
                        hasUnpermittedEmptyWell(
                            incomingWellRows,
                            old ? extractWellsFromOfferData(old.data) : [],
                            orderedGuardMap.get(docId) || new Set<string>()
                        ))
                ) {
                    const emptyPosition = emptyWellPositionError();
                    if (idemKey)
                        await completeIdempotencyKey(
                            idemUser,
                            idemEndpoint,
                            idemKey,
                            400,
                            emptyPosition
                        );
                    return res.status(400).json(emptyPosition);
                }

                let auditAction: 'create' | 'update' = 'create';
                let auditOld: Record<string, unknown> | null = null;
                if (old) {
                    try {
                        newHistory = JSON.parse(old.history || '[]');
                    } catch (_e) {
                        logger.warn(
                            'Offers',
                            'Uszkodzony JSON history podczas zapisu oferty studni',
                            docId
                        );
                    }
                    // FINAL: snapshot slim jak rury (bez bloba data!) — pełne
                    // dane lądują w audit_logs (logAudit poniżej). Pełny snapshot
                    // 7 MB × 5 wpisów = 29 MB history paraliżowało każdy search
                    // (pełne JSON history w zapytaniach listy).
                    const oldWells = extractWellsFromOfferData(old.data);
                    const snapshot = {
                        updatedAt: new Date().toISOString(),
                        timestamp: new Date().toISOString(),
                        state: old.state,
                        totalPrice: old.totalPrice ?? 0,
                        totalBrutto: old.totalPrice ?? 0,
                        wellCount: Array.isArray(oldWells) ? oldWells.length : 0,
                        lastEditedBy: authReq.user?.username || authReq.user?.id || null
                    };
                    newHistory.unshift(snapshot);
                    if (newHistory.length > 5) newHistory = newHistory.slice(0, 5);

                    let auditData: Record<string, unknown> = {};
                    try {
                        auditData = JSON.parse(old.data || '{}');
                    } catch {
                        auditData = {};
                    }
                    auditAction = 'update';
                    auditOld = auditData;
                }

                const state = o.status === 'active' ? 'final' : 'draft';
                const clientName = o.clientName || null;
                const investName = o.investName || null;
                const clientNip = o.clientNip || null;
                const clientNumber = o.clientNumber || null;
                const created = normalizeDate(o.createdAt);
                const updated = new Date().toISOString();
                const offerNumber = o.number || o.offer_number || null;
                // P0-D2: version to kolumna (top-level o.version), nie blob o.
                // Pieczątka też poza blobem (kolumna pricelistVersionId).
                const {
                    version: _postVersion,
                    pricelistVersionId: stampReq,
                    generateOfferNumber: _generateNumber,
                    ...blobSrc
                } = o as Record<string, unknown>;
                if (hasLubricantSnapshot) {
                    blobSrc.lubricant = Object.prototype.hasOwnProperty.call(o, 'lubricant')
                        ? o.lubricant
                        : nestedData?.lubricant;
                } else if (old) {
                    const previousLubricant = offerLubricantSnapshot(old.data);
                    if (previousLubricant !== undefined) blobSrc.lubricant = previousLubricant;
                }
                const postClientVersion = typeof o.version === 'number' ? o.version : null;
                // Pieczątka: awans tylko dla update i tylko do bieżącej ACTIVE;
                // rozjazd = 409 (fail całego batcha jak 403 wyżej). Create
                // ignoruje pole (dostaje frozenStudnieVersionId).
                const requestedStamp = old && typeof stampReq === 'string' ? stampReq : '';
                if (requestedStamp && requestedStamp !== activeStudnieId) {
                    const stale = {
                        error: 'Oferta przeliczona do nieaktualnej wersji cennika — odśwież i przelicz ponownie',
                        code: 'STALE_PRICELIST'
                    };
                    if (idemKey)
                        await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 409, stale);
                    return res.status(409).json(stale);
                }
                const dataStr = JSON.stringify(blobSrc);
                const historyStr = JSON.stringify(newHistory);
                // Kolumna liczy to, co faktycznie lezy w blobie (nie ksztalt
                // incoming) — inaczej LIST pokazywal "0 studni" przy zywych danych.
                const wellCount = extractWellsFromOfferData(dataStr).length;
                const listDisplayPrice = deriveStudnieListDisplayPrice(dataStr);
                // E-2: derived persisted metadata — klient nie ustawia autorytatywnie
                const totalPrice = deriveStudnieTotalPrice(o as Record<string, unknown>);
                const shadow = shadowStudnieTotal(blobSrc, totalPrice);
                if (shadow) {
                    logger.warn('Offers', 'Shadow sum mismatch (POST oferty studni)', {
                        docId,
                        ...shadow
                    });
                }

                pending.push({
                    docId,
                    exists: !!old,
                    generateOfferNumber: !old && (o.generateOfferNumber === true || !!offerNumber),
                    organizationUnit: o.organizationUnit || null,
                    serverVersion: old?.version ?? null,
                    clientVersion: postClientVersion,
                    create: {
                        id: docId,
                        userId: effectiveUserId,
                        offer_number: offerNumber,
                        state: state,
                        clientName,
                        investName,
                        clientNip,
                        clientNumber,
                        createdAt: created,
                        updatedAt: updated,
                        data: dataStr,
                        history: historyStr,
                        wellCount,
                        totalPrice,
                        listDisplayPrice,
                        // F3 freeze: nowy dokument = aktywna wersja (null = legacy).
                        pricelistVersionId: frozenStudnieVersionId,
                        ...(hasLubricantSnapshot
                            ? { lubricantVersionId: lubricantValidation.versionId }
                            : {})
                    },
                    update: {
                        userId: effectiveUserId,
                        offer_number: offerNumber,
                        state: state,
                        clientName,
                        investName,
                        clientNip,
                        clientNumber,
                        updatedAt: updated,
                        data: dataStr,
                        history: historyStr,
                        wellCount,
                        totalPrice,
                        listDisplayPrice,
                        // Awans pieczątki po „Przelicz do aktywnego"
                        // (tylko update ze stampem == ACTIVE).
                        ...(requestedStamp ? { pricelistVersionId: requestedStamp } : {}),
                        ...(hasLubricantSnapshot
                            ? { lubricantVersionId: lubricantValidation.versionId }
                            : {})
                    },
                    auditAction,
                    auditOld,
                    auditNew: o as Record<string, unknown>
                });
            }
            // Atomowy zapis wszystkich ofert — all-or-nothing (P1.1 correctness).
            // Timeout 30 s: upsert oferty z ~3k studni (~10 MB JSON) może
            // przekroczyć domyślny limit transakcji przy wolniejszej bazie.
            const assignedNumbers = new Map<string, string>();
            await prisma.$transaction(async (tx) => {
                for (const w of pending) {
                    const generatedNumber = w.generateOfferNumber
                        ? await allocateNextOfferNumber(
                              tx,
                              'studnie',
                              w.organizationUnit,
                              getCurrentOfferNumberYear()
                          )
                        : null;
                    if (generatedNumber) assignedNumbers.set(w.docId, generatedNumber);
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'offer_studnie',
                        docId: w.docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    await versionedWrite(tx.offers_studnie_rel, {
                        id: w.docId,
                        exists: w.exists,
                        serverVersion: w.serverVersion,
                        clientVersion: w.clientVersion,
                        createData: generatedNumber
                            ? {
                                  ...w.create,
                                  offer_number: generatedNumber,
                                  data: withOfferNumber(String(w.create.data), generatedNumber)
                              }
                            : w.create,
                        updateData: generatedNumber
                            ? {
                                  ...w.update,
                                  offer_number: generatedNumber,
                                  data: withOfferNumber(String(w.update.data), generatedNumber)
                              }
                            : w.update,
                        conflictMessage: 'Oferta zmieniona przez innego użytkownika'
                    });
                    // Audit w tej samej tx — rollback biznesu cofa wpis.
                    await logAudit(
                        'studnia_oferta',
                        w.docId,
                        authReq.user?.id || '',
                        w.auditAction,
                        w.auditNew,
                        w.auditOld,
                        tx
                    );
                }
            }, HOT_TX_OPTS);
            const results: Record<string, unknown>[] = [...retryGeneratedResults];
            for (const w of pending) {
                const number = assignedNumbers.get(w.docId);
                results.push({ id: w.docId, ok: true, ...(number ? { number } : {}) });
            }

            logger.info(
                'Offers',
                `Zapisano ${results.length} ofert studnie przez ${authReq.user?.username}`
            );
            searchCache.invalidateAll();
            // P1-A: odpowiedź finałowa (< 500) ląduje pod kluczem do replay.
            if (idemKey)
                await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 200, {
                    ok: true,
                    results
                });
            res.json({ ok: true, results });
        } catch (e: unknown) {
            if (mapDocLockConflict(res, e)) return;
            if (mapVersionConflict(res, e)) return;
            if (isUniqueConstraintError(e))
                return res
                    .status(409)
                    .json({ error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' });
            if (mapPrismaError(res, e)) return;
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('Offers', 'Błąd POST offers/studnie', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

router.put(
    '/studnie',
    requireAuth,
    writeOffersLimiter,
    validateData(offersStudnieBatchSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const incoming: Array<Record<string, unknown>> = req.body.data || [];

            const incomingIds: string[] = incoming
                .map((o) => (typeof o.id === 'string' ? o.id : ''))
                .filter(Boolean);
            const existingDocs: Array<{
                id: string;
                userId: string | null;
                data: string | null;
                wellCount: number | null;
                totalPrice: number | null;
                version: number | null;
                history: string | null;
                lubricantVersionId: string | null;
                pricelistVersionId: string | null;
                state: string | null;
                createdAt: string | null;
                updatedAt: string | null;
            }> =
                incomingIds.length > 0
                    ? decimalMoneyRowsToNumbers(
                          await prisma.offers_studnie_rel.findMany({
                              where: { id: { in: incomingIds } },
                              select: {
                                  id: true,
                                  userId: true,
                                  data: true,
                                  wellCount: true,
                                  totalPrice: true,
                                  version: true,
                                  history: true,
                                  lubricantVersionId: true,
                                  pricelistVersionId: true,
                                  state: true,
                                  createdAt: true,
                                  updatedAt: true
                              }
                          }),
                          ['totalPrice']
                      )
                    : [];
            const existingById = new Map(existingDocs.map((d) => [d.id, d]));
            // P4-P0: guard + dane jednym zapytaniem (nie per oferta w pętli).
            const orderedGuardMapPut = await getOrderedWellIdsForOffers(incomingIds);
            // Pieczątka po „Przelicz do aktywnego" (jak w POST): update może
            // nieść o.pricelistVersionId — tylko do bieżącej ACTIVE, inaczej
            // 409 (fail całego batcha). Brak pola = pieczątka stoi.
            const putStampWanted = incoming.some(
                (o) =>
                    typeof o.id === 'string' &&
                    existingById.has(o.id) &&
                    typeof o.pricelistVersionId === 'string' &&
                    o.pricelistVersionId
            );
            const putActiveStudnieId = putStampWanted
                ? ((await resolveActive('studnie'))?.id ?? null)
                : null;
            // P0.1: każdy modyfikowany dokument musi spełniać
            // canWriteDoc względem właściciela (edycja + zmiana opiekuna).
            for (const d of existingDocs) {
                const reqUser = incoming.find((o: { id?: unknown }) => o.id === d.id)?.userId;
                const assigned = resolveAssignUserId(
                    authReq.user,
                    d.userId,
                    typeof reqUser === 'string' ? reqUser : undefined
                );
                if (!assigned.allowed) {
                    return res.status(403).json({
                        error: 'Forbidden — nie masz uprawnień do modyfikacji jednej z ofert'
                    });
                }
            }

            // P1.1: walidacja + kolekcja, potem atomowy zapis batch
            const pendingPut: Array<{
                docId: string;
                create: Record<string, unknown>;
                update: Record<string, unknown>;
                // P0-D2: optimistic locking.
                exists: boolean;
                serverVersion: number | null;
                clientVersion: number | null;
                historyStr: string;
                updatedAt: string;
                auditOld: Record<string, unknown> | null;
            }> = [];
            for (const o of incoming) {
                let docId = typeof o.id === 'string' ? o.id : '';
                if (!docId) {
                    docId = crypto.randomUUID();
                }

                // Guard PUT: pełna blokada studni na zamówieniu (tylko ordered)
                if (docId) {
                    const oldDoc = existingById.get(docId);
                    if (oldDoc?.data) {
                        const orderedIds = orderedGuardMapPut.get(docId) || new Set<string>();
                        if (orderedIds.size > 0) {
                            const oldWells = extractWellsFromOfferData(oldDoc.data);
                            const newWells = extractWellsFromIncoming(o as Record<string, unknown>);
                            for (const oid of orderedIds) {
                                const oldWell = oldWells.find((w) => w.id === oid) as
                                    Record<string, unknown> | undefined;
                                const newWell = newWells.find((w) => w.id === oid) as
                                    Record<string, unknown> | undefined;
                                if (oldWell && !newWell) {
                                    return res.status(403).json({
                                        error: 'Nie można usunąć studni na zamówieniu — usuń najpierw zamówienie.'
                                    });
                                }
                                if (
                                    oldWell &&
                                    newWell &&
                                    !isWellDiffWhitelisted(oldWell, newWell)
                                ) {
                                    return res.status(403).json({
                                        error: 'Studnia na zamówieniu — Konfiguracja i Parametry zablokowane. Edytuj przez zamówienie.'
                                    });
                                }
                            }
                        }
                    }
                }

                const putIncomingWellRows = getIncomingWellsIfProvided(o);
                const existingPutDoc = existingById.get(docId);
                const rejectsMissingNewWells = !existingPutDoc && putIncomingWellRows === null;
                const rejectsEmptyWellList =
                    putIncomingWellRows !== null && putIncomingWellRows.length === 0;
                if (
                    rejectsMissingNewWells ||
                    rejectsEmptyWellList ||
                    (putIncomingWellRows !== null &&
                        hasUnpermittedEmptyWell(
                            putIncomingWellRows,
                            existingPutDoc ? extractWellsFromOfferData(existingPutDoc.data) : [],
                            orderedGuardMapPut.get(docId) || new Set<string>()
                        ))
                ) {
                    return res.status(400).json(emptyWellPositionError());
                }

                const state = o.status === 'active' ? 'final' : 'draft';
                const dataPayload = (o.data as Record<string, unknown>) || {};
                const clientName =
                    (o.clientName as string) || (dataPayload.clientName as string) || null;
                const investName =
                    (o.investName as string) || (dataPayload.investName as string) || null;
                const clientNip =
                    (o.clientNip as string) || (dataPayload.clientNip as string) || null;
                const clientNumber =
                    (o.clientNumber as string) || (dataPayload.clientNumber as string) || null;
                const created = normalizeDate(o.createdAt, { exactMs: true });
                const totalPricePut = deriveStudnieTotalPrice(o as Record<string, unknown>);

                // P0-D2: version to kolumna (top-level o.version), nie blob o.data.
                const putClientVersion = typeof o.version === 'number' ? o.version : null;
                const putOld = existingById.get(docId);
                const nestedData =
                    o.data && typeof o.data === 'object' && !Array.isArray(o.data)
                        ? (o.data as Record<string, unknown>)
                        : null;
                const hasLubricantSnapshot =
                    Object.prototype.hasOwnProperty.call(o, 'lubricant') ||
                    Boolean(
                        nestedData && Object.prototype.hasOwnProperty.call(nestedData, 'lubricant')
                    );
                const previousLubricant = offerLubricantSnapshot(putOld?.data);
                const lubricantValue = hasLubricantSnapshot
                    ? Object.prototype.hasOwnProperty.call(o, 'lubricant')
                        ? o.lubricant
                        : nestedData?.lubricant
                    : previousLubricant;
                const requestedProductStamp =
                    putOld && typeof o.pricelistVersionId === 'string' ? o.pricelistVersionId : '';
                let productVersionId = putOld
                    ? requestedProductStamp && requestedProductStamp === putActiveStudnieId
                        ? requestedProductStamp
                        : putOld.pricelistVersionId
                    : putActiveStudnieId;
                if (!productVersionId && isEnabledLubricantSnapshot(lubricantValue)) {
                    productVersionId = (await resolveActive('studnie'))?.id ?? null;
                }
                const lubricantWells =
                    getIncomingWellsIfProvided(o) ??
                    extractWellsFromOfferData(putOld?.data ?? null);
                const lubricantValidation = await validateStudnieLubricantForWells(
                    lubricantValue,
                    authReq.user?.role ?? null,
                    previousLubricant,
                    lubricantWells,
                    productVersionId
                );
                if (!lubricantValidation.ok) {
                    return res.status(lubricantValidation.status ?? 400).json({
                        error: lubricantValidation.error,
                        code: lubricantValidation.code
                    });
                }
                // Pieczątka: awans tylko dla update i tylko do bieżącej ACTIVE;
                // rozjazd = 409 (fail całego batcha jak 403 wyżej).
                const requestedPutStamp =
                    putOld && typeof o.pricelistVersionId === 'string'
                        ? (o.pricelistVersionId as string)
                        : '';
                if (requestedPutStamp && requestedPutStamp !== putActiveStudnieId) {
                    return res.status(409).json({
                        error: 'Oferta przeliczona do nieaktualnej wersji cennika — odśwież i przelicz ponownie',
                        code: 'STALE_PRICELIST'
                    });
                }
                // Slim-PUT (np. sama zmiana opiekuna, bez wells i bez data)
                // nie może wycinać studni: chore dane ze starego wiersza.
                // Jawne wells (także puste []) lub jawne data = zamierzony zapis.
                let putDataStr = o.data ? JSON.stringify(o.data) : '{}';
                const hasPutData =
                    o.data !== null && typeof o.data === 'object' && !Array.isArray(o.data);
                if (
                    !hasPutData &&
                    (o as Record<string, unknown>).wells === undefined &&
                    putOld?.data
                ) {
                    putDataStr = putOld.data;
                } else if (hasLubricantSnapshot || putOld?.data) {
                    const putData = hasPutData
                        ? { ...(o.data as Record<string, unknown>) }
                        : (JSON.parse(putDataStr) as Record<string, unknown>);
                    const previousLubricant = offerLubricantSnapshot(putOld?.data);
                    if (hasLubricantSnapshot)
                        putData.lubricant = Object.prototype.hasOwnProperty.call(o, 'lubricant')
                            ? o.lubricant
                            : nestedData?.lubricant;
                    else if (previousLubricant !== undefined) putData.lubricant = previousLubricant;
                    putDataStr = JSON.stringify(putData);
                }
                let putTotalPrice = totalPricePut;
                if (
                    (o as Record<string, unknown>).wells === undefined &&
                    (o as Record<string, unknown>).data === undefined &&
                    putOld?.data
                ) {
                    const keepWells = extractWellsFromOfferData(putOld.data);
                    if (keepWells.length > 0) {
                        putDataStr = putOld.data;
                        if (typeof putOld.totalPrice === 'number')
                            putTotalPrice = putOld.totalPrice;
                    }
                }
                // Kolumna liczy finalny blob (po sciezce keep) — nigdy stale 0.
                const putWellCount = extractWellsFromOfferData(putDataStr).length;
                const putListDisplayPrice = deriveStudnieListDisplayPrice(putDataStr);
                try {
                    const shadow = shadowStudnieTotal(
                        JSON.parse(putDataStr) as Record<string, unknown>,
                        putTotalPrice
                    );
                    if (shadow) {
                        logger.warn('Offers', 'Shadow sum mismatch (PUT oferty studni)', {
                            docId,
                            ...shadow
                        });
                    }
                } catch {
                    // Uszkodzony blob starego wiersza — walidacja zapisu wyżej, tu tylko shadow.
                }
                // Historia jak w POST: slim snapshot poprzedniego stanu, max 5.
                let putHistory: unknown[] = [];
                let putAuditOld: Record<string, unknown> | null = null;
                if (putOld) {
                    try {
                        putHistory = JSON.parse(putOld.history || '[]');
                        if (!Array.isArray(putHistory)) putHistory = [];
                    } catch {
                        logger.warn(
                            'Offers',
                            'Uszkodzony JSON history podczas PUT oferty studni',
                            docId
                        );
                    }
                    putAuditOld = {
                        updatedAt: putOld.updatedAt || putOld.createdAt,
                        state: putOld.state,
                        totalPrice: putOld.totalPrice ?? 0,
                        wellCount: putOld.wellCount ?? 0,
                        data: putOld.data
                    };
                    putHistory.unshift({
                        updatedAt: new Date().toISOString(),
                        timestamp: new Date().toISOString(),
                        state: putOld.state,
                        totalPrice: putOld.totalPrice ?? 0,
                        totalBrutto: putOld.totalPrice ?? 0,
                        wellCount: extractWellsFromOfferData(putOld.data).length,
                        lastEditedBy: authReq.user?.username || authReq.user?.id || null
                    });
                    if (putHistory.length > 5) putHistory = putHistory.slice(0, 5);
                }
                const putModifiedAt = new Date().toISOString();
                // P0.1: opiekun rozstrzygany PRZED zapisem (403 zamiast cichego przejęcia).
                const putRequestedUserId = typeof o.userId === 'string' && o.userId ? o.userId : '';
                let putUserId: string;
                if (putOld) {
                    const assigned = resolveAssignUserId(
                        authReq.user,
                        putOld.userId,
                        putRequestedUserId || undefined
                    );
                    if (!assigned.allowed) {
                        return res.status(403).json({
                            error: 'Forbidden — nie masz uprawnień do modyfikacji jednej z ofert'
                        });
                    }
                    putUserId = assigned.effectiveUserId;
                } else {
                    const created = resolveWriteUserId(
                        authReq.user,
                        putRequestedUserId || undefined
                    );
                    if (!created.allowed) {
                        return res.status(403).json({
                            error: 'Forbidden — nie masz uprawnień do utworzenia oferty dla tego użytkownika'
                        });
                    }
                    putUserId = created.effectiveUserId;
                }
                pendingPut.push({
                    docId,
                    exists: !!putOld,
                    serverVersion: putOld?.version ?? null,
                    clientVersion: putClientVersion,
                    historyStr: JSON.stringify(putHistory),
                    updatedAt: putModifiedAt,
                    auditOld: putAuditOld,
                    create: {
                        id: docId,
                        userId: putUserId,
                        state: state,
                        clientName,
                        investName,
                        clientNip,
                        clientNumber,
                        createdAt: created,
                        updatedAt: putModifiedAt,
                        history: JSON.stringify(putHistory),
                        data: putDataStr,
                        wellCount: putWellCount,
                        totalPrice: putTotalPrice,
                        listDisplayPrice: putListDisplayPrice,
                        ...(hasLubricantSnapshot
                            ? { lubricantVersionId: lubricantValidation.versionId }
                            : {})
                    },
                    update: {
                        userId: putUserId,
                        state: state,
                        clientName,
                        investName,
                        clientNip,
                        clientNumber,
                        createdAt: created,
                        updatedAt: putModifiedAt,
                        history: JSON.stringify(putHistory),
                        data: putDataStr,
                        wellCount: putWellCount,
                        totalPrice: putTotalPrice,
                        listDisplayPrice: putListDisplayPrice,
                        ...(hasLubricantSnapshot
                            ? { lubricantVersionId: lubricantValidation.versionId }
                            : {}),
                        // Awans pieczątki po „Przelicz do aktywnego"
                        // (tylko update ze stampem == ACTIVE).
                        ...(requestedPutStamp ? { pricelistVersionId: requestedPutStamp } : {})
                    }
                });
            }
            await prisma.$transaction(async (tx) => {
                for (const w of pendingPut) {
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'offer_studnie',
                        docId: w.docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    await versionedWrite(tx.offers_studnie_rel, {
                        id: w.docId,
                        exists: w.exists,
                        serverVersion: w.serverVersion,
                        clientVersion: w.clientVersion,
                        createData: w.create,
                        updateData: w.update,
                        conflictMessage: 'Oferta zmieniona przez innego użytkownika'
                    });
                    // Audit w tej samej tx — rollback biznesu cofa wpis.
                    await logAudit(
                        'studnia_oferta',
                        w.docId,
                        authReq.user?.id || '',
                        w.exists ? 'update' : 'create',
                        w.exists ? (w.update as Record<string, unknown>) : w.create,
                        w.auditOld,
                        tx
                    );
                }
            }, HOT_TX_OPTS);

            searchCache.invalidateAll();
            res.json({ ok: true });
        } catch (e: unknown) {
            if (mapDocLockConflict(res, e)) return;
            if (mapVersionConflict(res, e)) return;
            if (isUniqueConstraintError(e))
                return res
                    .status(409)
                    .json({ error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' });
            if (mapPrismaError(res, e)) return;
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('Offers', 'Błąd serwera', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

router.delete('/studnie/:id', requireAuth, writeOffersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const { id } = req.params;
        logger.info('Offers', 'DELETE /studnie/:id start', { id, userId: authReq.user?.id });

        const offer = await prisma.offers_studnie_rel.findUnique({
            where: { id },
            select: { id: true, userId: true, data: true }
        });
        if (!offer) {
            logger.warn('Offers', 'Oferta studni nie istnieje', { id });
            return res.status(404).json({ error: 'Oferta studni nie istnieje' });
        }

        if (authReq.user?.role !== 'admin' && offer.userId !== authReq.user?.id) {
            return res.status(403).json({ error: 'Brak uprawnien do usuniecia tej oferty' });
        }

        let oldData: Record<string, unknown> = {};
        try {
            oldData = JSON.parse(offer.data || '{}');
        } catch (_e) {
            logger.warn('Offers', 'Uszkodzony JSON data podczas usuwania oferty studni', id);
        }
        // P0-E: guard + kasowanie biznesowe w JEDNEJ transakcji.
        // P1-E: także żywe zamówienia (nie tylko PZ) blokują kasowanie.
        try {
            await prisma.$transaction(async (tx) => {
                if (await hasProductionOrdersForOffer(id, tx)) {
                    throw {
                        status: 403,
                        message:
                            'Nie można usunąć oferty — ma przypisane zlecenia produkcyjne. Usuń najpierw zlecenia w zamówieniach tej oferty.'
                    };
                }
                const orderCount = await tx.orders_studnie_rel.count({
                    where: { offerStudnieId: id }
                });
                if (orderCount > 0) {
                    throw {
                        status: 403,
                        message:
                            'Nie można usunąć oferty — ma przypisane zamówienia. Usuń najpierw zamówienia tej oferty.'
                    };
                }
                await tx.offers_studnie_rel.delete({ where: { id } });
                await logAudit(
                    'studnia_oferta',
                    id,
                    authReq.user?.id || '',
                    'delete',
                    null,
                    oldData,
                    tx
                );
                // P1-E: shares w tej samej tx (koniec okna crash→sierota).
                try {
                    await tx.document_shares.deleteMany({
                        where: { documentType: 'offer_studnie', documentId: id }
                    });
                } catch (e: unknown) {
                    logger.warn(
                        'Offers',
                        'Pomijam czyszczenie shares (legacy?)',
                        e instanceof Error ? e.message : String(e)
                    );
                }
            }, HOT_TX_OPTS);
        } catch (e: unknown) {
            if ((e as { status?: number }).status === 403) {
                return res
                    .status(403)
                    .json({ error: (e as { message?: string }).message || 'Brak uprawnień' });
            }
            throw e;
        }
        logger.info(
            'Offers',
            `Oferta studnie ${req.params.id} usunięta przez ${authReq.user?.username}`
        );
        searchCache.invalidateAll();
        res.json({ ok: true });
    } catch (e: unknown) {
        if (mapPrismaError(res, e)) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', `Błąd DELETE /studnie/:id (${req.params.id})`, message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

export default router;
