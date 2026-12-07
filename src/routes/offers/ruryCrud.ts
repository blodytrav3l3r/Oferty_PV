import express, { type RequestHandler } from 'express';
import prisma from '../../prismaClient';
import { logAudit } from '../../services/auditService';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import crypto from 'crypto';
import { normalizeDate } from '../../helpers';
import { searchCache } from '../../utils/searchCache';
import { buildRoleWhereClauseWithShares } from '../../utils/roleFilter';
import { logger } from '../../utils/logger';
import { validateData } from '../../validators/authSchema';
import { WRITE_LIMITER } from '../../middleware/rateLimiters';
import {
    canReadWithShare,
    canWriteDoc,
    resolveWriteUserId,
    resolveAssignUserId
} from '../../utils/ownership';
import { versionedWrite, mapVersionConflict } from '../../utils/versionWrite';
import { assertDocLockForWrite, mapDocLockConflict } from '../../utils/docLocks';
import { isUniqueConstraintError, mapPrismaError } from '../../utils/prismaErrors';
import {
    claimIdempotencyKey,
    completeIdempotencyKey,
    idempotencyKeyFrom
} from '../../utils/idempotency';
import { OfferMapped } from '../../types/models';
import {
    offersBatchSchema,
    paginationQuerySchema,
    idUuidParamSchema
} from '../../validators/offerSchemas';
import { recordDbBusy } from '../../utils/metrics';
import { HOT_TX_OPTS } from '../../utils/hotTx';
import { resolveActive, resolveActiveForStamp } from '../../services/pricelistVersionService';
import { lockFor } from '../../services/pricelist/validation';
import {
    decimalMoneyValueToNumber,
    decimalMoneyRowsToNumbers
} from '../../services/pricelist/moneySerialization';
import { roundMoney } from '../../utils/money';
import { validateLubricantOfferSnapshot } from '../../services/lubricant/offerSnapshot';
import { deriveRuryLubricantConnections } from '../../services/lubricant/connections';
import {
    allocateNextOfferNumber,
    getCurrentOfferNumberYear,
    isSameGeneratedOfferRetry,
    withOfferNumber
} from '../../services/offers/offerNumbering';

const router = express.Router();

function offerLubricantSnapshot(data: string | null | undefined): unknown {
    if (!data) return undefined;
    try {
        const parsed = JSON.parse(data) as Record<string, unknown>;
        return parsed.lubricant;
    } catch {
        return undefined;
    }
}

export function withRuryPricelistWriteLock(
    handler: (
        req: Parameters<RequestHandler>[0],
        res: Parameters<RequestHandler>[1]
    ) => Promise<unknown>
): RequestHandler {
    return (req, res, next) => {
        void lockFor('rury')
            .runWithLock(async () => {
                const nested = await lockFor('lubricant').runWithLock(() => handler(req, res));
                return nested.acquired;
            })
            .then((locked) => {
                if ((!locked.acquired || locked.value !== true) && !res.headersSent) {
                    res.status(503).json({
                        error: 'Zapis oferty chwilowo zablokowany',
                        code: 'LOCK_BUSY'
                    });
                }
            })
            .catch(next);
    };
}
const uuidv4 = crypto.randomUUID.bind(crypto);

const writeOffersLimiter = WRITE_LIMITER;

router.get('/', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const pq = paginationQuerySchema.parse(req.query);
        const roleClause = authReq.user
            ? await buildRoleWhereClauseWithShares(authReq.user, 'offer')
            : undefined;
        const orderBy = pq.sort ? { [pq.sort]: pq.order } : { createdAt: 'desc' as const };
        const [offers, totalCount] = await Promise.all([
            prisma.offers_rel.findMany({
                where: roleClause,
                skip: pq.skip,
                take: pq.limit,
                orderBy,
                select: {
                    id: true,
                    userId: true,
                    offer_number: true,
                    state: true,
                    createdAt: true,
                    updatedAt: true,
                    transportCost: true,
                    clientName: true,
                    investName: true,
                    clientNumber: true,
                    version: true,
                    pricelistVersionId: true
                }
            }),
            prisma.offers_rel.count({ where: roleClause })
        ]);

        const offerIds = offers.map((o) => o.id);
        const allItemsRaw = decimalMoneyRowsToNumbers(
            await prisma.offer_items_rel.findMany({
                where: { offerId: { in: offerIds } }
            }),
            ['price']
        );
        const itemsByOffer = new Map<string, typeof allItemsRaw>();
        for (const item of allItemsRaw) {
            if (!item.offerId) continue;
            const arr = itemsByOffer.get(item.offerId) || [];
            arr.push(item);
            itemsByOffer.set(item.offerId, arr);
        }

        const mapped: OfferMapped[] = [];
        for (const offer of offers) {
            const itemsRaw = itemsByOffer.get(offer.id) || [];
            const items = itemsRaw.map((i) => ({
                id: i.id,
                productId: i.productId,
                quantity: i.quantity,
                discount: i.discount,
                price: i.price,
                unitPrice: i.price ?? 0
            }));

            mapped.push({
                id: offer.id,
                type: 'offer',
                userId: offer.userId,
                number: offer.offer_number,
                title: `Oferta ${offer.offer_number || offer.id}`,
                price: items.reduce((sum, i) => sum + (i.price ?? 0) * (i.quantity ?? 0), 0),
                status: offer.state === 'final' ? 'active' : 'draft',
                createdAt: offer.createdAt || null,
                updatedAt: offer.updatedAt || offer.createdAt || null,
                lastEditedBy: offer.userId,
                clientName: offer.clientName,
                investName: offer.investName,
                clientNumber: offer.clientNumber,
                items: items,
                transportCost: decimalMoneyValueToNumber(offer.transportCost) ?? 0,
                // F3 freeze: wersja cennika z chwili utworzenia (null = legacy).
                pricelistVersionId: offer.pricelistVersionId ?? null,
                // P0-D2: baza optimistic lockingu (round-trip bez zmian frontu).
                version: offer.version ?? 1
            });
        }

        res.json({ data: mapped, totalCount, skip: pq.skip, limit: pq.limit });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.post(
    '/',
    requireAuth,
    writeOffersLimiter,
    validateData(offersBatchSchema),
    withRuryPricelistWriteLock(async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        // P1-A: Idempotency-Key (opcjonalny) — retry nie tworzy duplikatu.
        const idemEndpoint = 'POST /api/offers-rury';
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
            const stampRury = await resolveActiveForStamp('rury');
            if (stampRury.failed) {
                const unavailable = {
                    error: 'Nie można odczytać aktywnego cennika — spróbuj ponownie',
                    code: 'PRICELIST_UNAVAILABLE'
                };
                if (idemKey)
                    await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 503, unavailable);
                return res.status(503).json(unavailable);
            }
            const frozenRuryVersionId = stampRury.id;

            // P4-P0: prefetch jednym findMany zamiast N+1 findUnique/findMany w pętli.
            const incomingIds: string[] = incoming
                .map((o: { id?: unknown }) => o.id)
                .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);
            const oldOffers =
                incomingIds.length > 0
                    ? (await prisma.offers_rel.findMany({ where: { id: { in: incomingIds } } })) ||
                      []
                    : [];
            const oldById = new Map(oldOffers.map((o) => [o.id, o]));
            const oldItemsRows =
                oldOffers.length > 0
                    ? (await prisma.offer_items_rel.findMany({
                          where: { offerId: { in: oldOffers.map((o) => o.id) } }
                      })) || []
                    : [];
            const oldItemsByOffer = new Map<string, typeof oldItemsRows>();
            for (const row of oldItemsRows) {
                if (!row.offerId) continue;
                const arr = oldItemsByOffer.get(row.offerId);
                if (arr) arr.push(row);
                else oldItemsByOffer.set(row.offerId, [row]);
            }
            // Pieczątka po „Przelicz do aktywnego": update może nieść żądane
            // o.pricelistVersionId — musi równać się bieżącej ACTIVE (1 odczyt
            // na batch; brak pola = pieczątka stoi jak dziś).
            const stampWanted = incoming.some(
                (o: { id?: unknown; pricelistVersionId?: unknown }) =>
                    typeof o.id === 'string' &&
                    oldById.has(o.id) &&
                    typeof o.pricelistVersionId === 'string' &&
                    o.pricelistVersionId
            );
            const activeRuryId = stampWanted ? ((await resolveActive('rury'))?.id ?? null) : null;

            const results: Record<string, unknown>[] = [];
            const pendingWrites: Array<{
                docId: string;
                effectiveUserId: string;
                offerNumber: string | null;
                state: string;
                clientName: string | null;
                investName: string | null;
                clientNip: string | null;
                clientNumber: string | null;
                created: string | null;
                updated: string;
                historyStr: string;
                dataStr: string;
                transportCost: number;
                // undefined = zapis slim (np. sama zmiana opiekuna) — relacji
                // offer_items_rel nie ruszac; [] = jawne wyczyszczenie pozycji.
                items?: unknown[];
                generateOfferNumber: boolean;
                organizationUnit: string | null;
                // P0-D2: optimistic locking.
                exists: boolean;
                serverVersion: number | null;
                clientVersion: number | null;
                // F3 freeze: tylko create dostaje wersję; update zachowuje starą.
                pricelistVersionId: string | null;
                lubricantVersionId: string | null;
                hasLubricantSnapshot: boolean;
                // Awans pieczątki po „Przelicz do aktywnego" (tylko update
                // ze zgodnym stampem — zweryfikowany wyżej przez resolveActive).
                advanceStamp: boolean;
                auditAction: 'create' | 'update';
                auditOld: Record<string, unknown> | null;
                auditNew: Record<string, unknown>;
            }> = [];

            // M3: jawny numer oferty musi być unikalny (I-004) — kolizja
            // (w batchu albo z cudzym dokumentem) to 409 zanim cokolwiek zapiszemy.
            // Puste numery pomijamy (drafty bez numeru); wyścig dwóch batchów
            // wymagałby UNIQUE w DB (follow-up migracyjny).
            const wantedNumbers = new Map<string, string>();
            for (const o of incoming) {
                if (o.generateOfferNumber) continue;
                const docId = typeof o.id === 'string' ? o.id : '';
                if (!oldById.has(docId)) continue;
                const num =
                    typeof o.offer_number === 'string' && o.offer_number
                        ? o.offer_number
                        : typeof o.number === 'string' && o.number
                          ? o.number
                          : '';
                if (!num) continue;
                const clash = wantedNumbers.get(num);
                // Pusty docId (create) nigdy nie „pasuje" — dwa create z tym
                // samym numerem to kolizja.
                if (clash !== undefined && (clash !== docId || docId === '')) {
                    const dup = { error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' };
                    if (idemKey)
                        await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 409, dup);
                    return res.status(409).json(dup);
                }
                wantedNumbers.set(num, docId);
            }
            if (wantedNumbers.size > 0) {
                const taken = await prisma.offers_rel.findMany({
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
                    const idemIdx = incoming.indexOf(o);
                    docId = idemKey
                        ? 'idem-' +
                          crypto
                              .createHash('sha256')
                              .update(`${idemUser}|${idemEndpoint}|${idemKey}|${idemIdx}`)
                              .digest('hex')
                              .slice(0, 16)
                        : uuidv4();
                }

                let newHistory: unknown[] = [];
                const old = oldById.get(docId);

                let effectiveUserId: string;
                if (old) {
                    // P0.1: zapis wymaga prawa względem STAREGO właściciela,
                    // zmiana opiekuna — dodatkowo względem NOWEGO.
                    const assigned = resolveAssignUserId(
                        authReq.user,
                        old.userId,
                        typeof o.userId === 'string' ? o.userId : undefined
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
                    results.push({ id: docId, ok: true, number: old.offer_number });
                    continue;
                }

                const hasLubricantSnapshot = Object.prototype.hasOwnProperty.call(o, 'lubricant');
                const lubricantEnabled =
                    !!o.lubricant &&
                    typeof o.lubricant === 'object' &&
                    o.lubricant.enabled === true;
                let expectedLubricantConnections;
                if (lubricantEnabled) {
                    const requestedVersionId =
                        typeof o.pricelistVersionId === 'string' ? o.pricelistVersionId : null;
                    const productVersionId = old
                        ? requestedVersionId && requestedVersionId === activeRuryId
                            ? requestedVersionId
                            : (old.pricelistVersionId ?? frozenRuryVersionId)
                        : frozenRuryVersionId;
                    if (!productVersionId) {
                        const issue = {
                            error: 'Brak przypiętej wersji cennika Rur do weryfikacji środka',
                            code: 'LUBRICANT_CATALOG_UNAVAILABLE'
                        };
                        return res.status(409).json(issue);
                    }
                    try {
                        expectedLubricantConnections = await deriveRuryLubricantConnections(
                            Array.isArray(o.items) ? o.items : oldItemsByOffer.get(docId) || [],
                            productVersionId
                        );
                    } catch (error) {
                        return res.status(400).json({
                            error:
                                error instanceof Error
                                    ? error.message
                                    : 'Nieprawidłowe pozycje Rur',
                            code:
                                error && typeof error === 'object' && 'code' in error
                                    ? String(error.code)
                                    : 'INVALID_LUBRICANT_CONNECTION_SOURCE'
                        });
                    }
                }
                const lubricantValidation = await validateLubricantOfferSnapshot(
                    o.lubricant,
                    authReq.user?.role ?? null,
                    offerLubricantSnapshot(old?.data),
                    expectedLubricantConnections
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

                if (!old && !frozenRuryVersionId) {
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

                let auditAction: 'create' | 'update' = 'create';
                let auditOld: Record<string, unknown> | null = null;
                if (old) {
                    try {
                        newHistory = JSON.parse(old.history || '[]');
                    } catch (_e) {
                        logger.warn(
                            'Offers',
                            'Uszkodzony JSON history podczas zapisu oferty rur',
                            docId
                        );
                    }
                    const oldItems = oldItemsByOffer.get(docId) || [];
                    const snapshot = {
                        updatedAt: old.updatedAt || old.createdAt,
                        state: old.state,
                        transportCost: decimalMoneyValueToNumber(old.transportCost),
                        items: oldItems.map((i) => ({
                            productId: i.productId,
                            quantity: i.quantity,
                            discount: i.discount,
                            price: decimalMoneyValueToNumber(i.price)
                        })),
                        lubricant: offerLubricantSnapshot(old.data)
                    };
                    newHistory.unshift(snapshot);
                    if (newHistory.length > 5) newHistory = newHistory.slice(0, 5);
                    auditAction = 'update';
                    auditOld = snapshot;
                }

                const state = o.status === 'active' ? 'final' : 'draft';
                const clientName = o.clientName || null;
                const investName = o.investName || null;
                const clientNip = o.clientNip || null;
                const clientNumber = o.clientNumber || null;
                const created = normalizeDate(o.createdAt, { exactMs: true });
                const updated = new Date().toISOString();
                const offerNumber = o.offer_number || o.number || null;
                // P0-D2: version to kolumna, nie blob. Pieczątka też poza blobem
                // (kolumna pricelistVersionId jest źródłem prawdy).
                const {
                    version: clientVersionRaw,
                    pricelistVersionId: stampReq,
                    generateOfferNumber: _generateNumber,
                    ...blobSrc
                } = o;
                const clientVersion =
                    typeof clientVersionRaw === 'number' ? clientVersionRaw : null;
                // Pieczątka: awans tylko dla update i tylko do bieżącej ACTIVE;
                // rozjazd = 409 (fail całego batcha jak 403 wyżej). Create
                // ignoruje pole (dostaje frozenRuryVersionId).
                const requestedStamp = old && typeof stampReq === 'string' ? stampReq : '';
                if (requestedStamp && requestedStamp !== activeRuryId) {
                    const stale = {
                        error: 'Oferta przeliczona do nieaktualnej wersji cennika — odśwież i przelicz ponownie',
                        code: 'STALE_PRICELIST'
                    };
                    if (idemKey)
                        await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 409, stale);
                    return res.status(409).json(stale);
                }
                const dataStr = JSON.stringify(blobSrc);

                pendingWrites.push({
                    docId,
                    effectiveUserId,
                    offerNumber,
                    generateOfferNumber: !old && (o.generateOfferNumber === true || !!offerNumber),
                    organizationUnit: o.organizationUnit || null,
                    state,
                    clientName,
                    investName,
                    clientNip,
                    clientNumber,
                    created,
                    updated,
                    historyStr: JSON.stringify(newHistory),
                    dataStr,
                    transportCost: o.transportCost || 0,
                    items: o.items,
                    exists: !!old,
                    serverVersion: (old?.version as number | null | undefined) ?? null,
                    clientVersion,
                    // F3 freeze: nowy dokument = aktywna wersja; update = stara
                    // (albo żądany stamp po „Przelicz do aktywnego").
                    pricelistVersionId: old
                        ? requestedStamp ||
                          ((old.pricelistVersionId as string | null | undefined) ?? null)
                        : frozenRuryVersionId,
                    advanceStamp: !!requestedStamp,
                    auditAction,
                    auditOld,
                    auditNew: {
                        state,
                        transportCost: o.transportCost,
                        items: o.items,
                        lubricant: o.lubricant
                    },
                    lubricantVersionId: hasLubricantSnapshot
                        ? lubricantValidation.versionId
                        : (old?.lubricantVersionId ?? null),
                    hasLubricantSnapshot
                });
            }

            const assignedNumbers = new Map<string, string>();
            await prisma.$transaction(async (tx) => {
                for (const w of pendingWrites) {
                    const generatedNumber = w.generateOfferNumber
                        ? await allocateNextOfferNumber(
                              tx,
                              'rury',
                              w.organizationUnit,
                              getCurrentOfferNumberYear()
                          )
                        : null;
                    const offerNumber = generatedNumber || w.offerNumber;
                    if (generatedNumber) assignedNumbers.set(w.docId, generatedNumber);
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'offer',
                        docId: w.docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    await versionedWrite(tx.offers_rel, {
                        id: w.docId,
                        exists: w.exists,
                        serverVersion: w.serverVersion,
                        clientVersion: w.clientVersion,
                        createData: {
                            userId: w.effectiveUserId,
                            offer_number: offerNumber,
                            state: w.state,
                            clientName: w.clientName,
                            investName: w.investName,
                            clientNip: w.clientNip,
                            clientNumber: w.clientNumber,
                            createdAt: w.created,
                            updatedAt: w.updated,
                            transportCost: w.transportCost,
                            history: w.historyStr,
                            data: generatedNumber
                                ? withOfferNumber(w.dataStr, generatedNumber)
                                : w.dataStr,
                            // F3 freeze (tylko create — updateData bez zmian).
                            pricelistVersionId: w.pricelistVersionId,
                            lubricantVersionId: w.lubricantVersionId
                        },
                        updateData: {
                            userId: w.effectiveUserId,
                            offer_number: offerNumber,
                            state: w.state,
                            clientName: w.clientName,
                            investName: w.investName,
                            clientNip: w.clientNip,
                            clientNumber: w.clientNumber,
                            updatedAt: w.updated,
                            transportCost: w.transportCost,
                            history: w.historyStr,
                            data: w.dataStr,
                            ...(w.hasLubricantSnapshot
                                ? { lubricantVersionId: w.lubricantVersionId }
                                : {}),
                            // Awans pieczątki po „Przelicz do aktywnego"
                            // (tylko update ze stampem == ACTIVE).
                            ...(w.advanceStamp && w.pricelistVersionId
                                ? { pricelistVersionId: w.pricelistVersionId }
                                : {})
                        },
                        conflictMessage: 'Oferta zmieniona przez innego użytkownika'
                    });

                    // Slim-write (items === undefined) nie rusza relacji — inaczej
                    // LIST liczylyby "0 poz." mimo pozycji w blobie/detailu.
                    if (w.items !== undefined) {
                        await tx.offer_items_rel.deleteMany({
                            where: { offerId: w.docId }
                        });
                        if (w.items.length > 0) {
                            await tx.offer_items_rel.createMany({
                                data: (
                                    w.items as Array<{
                                        id?: string;
                                        unitPrice?: number;
                                        price?: number;
                                        productId: string;
                                        quantity: number;
                                        discount: number;
                                    }>
                                ).map((item) => ({
                                    id: item.id || uuidv4(),
                                    offerId: w.docId,
                                    productId: item.productId,
                                    quantity: item.quantity || 0,
                                    discount: item.discount || 0,
                                    price: roundMoney(
                                        item.unitPrice !== undefined
                                            ? item.unitPrice
                                            : item.price || 0
                                    )
                                }))
                            });
                        }
                    }
                    // Audit w tej samej tx — rollback biznesu cofa wpis.
                    await logAudit(
                        'offer',
                        w.docId,
                        authReq.user?.id || '',
                        w.auditAction,
                        w.auditNew,
                        w.auditOld,
                        tx
                    );
                }
            }, HOT_TX_OPTS);

            for (const w of pendingWrites) {
                const number = assignedNumbers.get(w.docId);
                results.push({ id: w.docId, ok: true, ...(number ? { number } : {}) });
            }

            logger.info(
                'Offers',
                `Zapisano ${results.length} ofert rury przez ${authReq.user?.username}`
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
            if (/locked|busy|timeout|P2028|P2034/i.test(message)) recordDbBusy();
            logger.error('Offers', 'Błąd POST offers', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    })
);

router.put(
    '/',
    requireAuth,
    writeOffersLimiter,
    validateData(offersBatchSchema),
    withRuryPricelistWriteLock(async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const docId = req.body.id;
            if (docId) {
                const existing = await prisma.offers_rel.findUnique({
                    where: { id: docId },
                    select: { userId: true }
                });
                // P0.1: zapis wymaga prawa względem właściciela dokumentu.
                if (existing && !canWriteDoc(authReq.user, existing.userId)) {
                    return res.status(403).json({ error: 'Forbidden' });
                }
            }

            const incoming = req.body.data || [];

            const incomingIds: string[] = incoming
                .map((o: { id?: unknown }) => (typeof o.id === 'string' ? o.id : ''))
                .filter(Boolean);
            const putVersions = new Map<string, number>();
            const putUserIds = new Map<string, string>();
            // Snapshot historii/audytu jak w POST — PUT też jest mutacją dokumentu.
            const putOldDocs = new Map<
                string,
                {
                    history: string | null;
                    updatedAt: string | null;
                    createdAt: string | null;
                    state: string | null;
                    transportCost: number | null;
                    data: string | null;
                    lubricantVersionId: string | null;
                    pricelistVersionId: string | null;
                }
            >();
            const putOldItems = new Map<
                string,
                Array<{
                    productId: string | null;
                    quantity: number | null;
                    discount: number | null;
                    price: number | null;
                }>
            >();
            if (incomingIds.length > 0) {
                const existingDocs =
                    (await prisma.offers_rel.findMany({
                        where: { id: { in: incomingIds } },
                        select: {
                            id: true,
                            userId: true,
                            version: true,
                            history: true,
                            updatedAt: true,
                            createdAt: true,
                            state: true,
                            transportCost: true,
                            data: true,
                            lubricantVersionId: true,
                            pricelistVersionId: true
                        }
                    })) || [];
                for (const d of existingDocs) {
                    putVersions.set(d.id, d.version ?? 1);
                    putOldDocs.set(d.id, {
                        ...d,
                        transportCost: decimalMoneyValueToNumber(d.transportCost)
                    });
                }
                for (const d of existingDocs) {
                    if (d.userId) putUserIds.set(d.id, d.userId);
                }
                const oldItemRows =
                    (await prisma.offer_items_rel.findMany({
                        where: { offerId: { in: incomingIds } },
                        select: {
                            offerId: true,
                            productId: true,
                            quantity: true,
                            discount: true,
                            price: true
                        }
                    })) || [];
                for (const it of decimalMoneyRowsToNumbers(oldItemRows, ['price'])) {
                    if (!it.offerId) continue;
                    const list = putOldItems.get(it.offerId) || [];
                    list.push(it);
                    putOldItems.set(it.offerId, list);
                }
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
            }
            // Pieczątka po „Przelicz do aktywnego" (jak w POST): update może
            // nieść o.pricelistVersionId — tylko do bieżącej ACTIVE, inaczej
            // 409 (fail całego batcha). Brak pola = pieczątka stoi.
            const putStampWanted = incoming.some(
                (o: { id?: unknown; pricelistVersionId?: unknown }) =>
                    typeof o.id === 'string' &&
                    putVersions.has(o.id) &&
                    typeof o.pricelistVersionId === 'string' &&
                    o.pricelistVersionId
            );
            const putActiveRuryId = putStampWanted
                ? ((await resolveActive('rury'))?.id ?? null)
                : null;

            const pendingPut: Array<{
                docId: string;
                state: string;
                clientName: string | null;
                investName: string | null;
                clientNip: string | null;
                clientNumber: string | null;
                created: string | null;
                dataStr: string;
                transportCost: number;
                // undefined = zapis slim — relacji offer_items_rel nie ruszac.
                items?: unknown[];
                // Model współpracy: żądana zmiana opiekuna (puste = bez zmiany).
                requestedUserId: string;
                // P0.1: opiekun zwalidowany przed transakcją.
                effectiveUserId: string;
                // P0-D2: optimistic locking.
                exists: boolean;
                serverVersion: number | null;
                clientVersion: number | null;
                // Awans pieczątki po „Przelicz do aktywnego" (update + stamp
                // == ACTIVE; null = pieczątka stoi).
                stamp: string | null;
                lubricantVersionId: string | null;
                hasLubricantSnapshot: boolean;
                lubricant: unknown;
                historyStr: string;
                updatedAt: string;
                auditOld: Record<string, unknown> | null;
            }> = [];
            for (const o of incoming) {
                let docId = o.id;
                if (!docId) {
                    docId = crypto.randomUUID();
                }

                const state = o.status === 'active' ? 'final' : 'draft';
                const clientName = o.clientName || null;
                const investName = o.investName || null;
                const clientNip = o.clientNip || null;
                const clientNumber = o.clientNumber || null;
                const created = normalizeDate(o.createdAt, { exactMs: true });
                // P0-D2: version to kolumna, nie blob. Pieczątka też poza
                // blobem (kolumna pricelistVersionId jest źródłem prawdy).
                const { version: clientVersionRaw, pricelistVersionId: stampReq, ...blobSrc } = o;
                const clientVersion =
                    typeof clientVersionRaw === 'number' ? clientVersionRaw : null;
                const dataStr = JSON.stringify(blobSrc);
                const serverVersion = putVersions.get(docId) ?? null;
                const exists = serverVersion != null;
                // Pieczątka: awans tylko dla update i tylko do bieżącej ACTIVE;
                // rozjazd = 409 (fail całego batcha jak 403 wyżej).
                const requestedPutStamp = exists && typeof stampReq === 'string' ? stampReq : '';
                if (requestedPutStamp && requestedPutStamp !== putActiveRuryId) {
                    return res.status(409).json({
                        error: 'Oferta przeliczona do nieaktualnej wersji cennika — odśwież i przelicz ponownie',
                        code: 'STALE_PRICELIST'
                    });
                }
                // Historia jak w POST: snapshot poprzedniego stanu, max 5 wpisów.
                let historyArr: unknown[] = [];
                let auditOld: Record<string, unknown> | null = null;
                const oldDoc = putOldDocs.get(docId);
                const hasLubricantSnapshot = Object.prototype.hasOwnProperty.call(o, 'lubricant');
                const lubricantEnabled =
                    !!o.lubricant &&
                    typeof o.lubricant === 'object' &&
                    o.lubricant.enabled === true;
                let expectedLubricantConnections;
                if (lubricantEnabled) {
                    const productVersionId = requestedPutStamp
                        ? requestedPutStamp
                        : (oldDoc?.pricelistVersionId ?? null);
                    if (!productVersionId) {
                        return res.status(409).json({
                            error: 'Brak przypiętej wersji cennika Rur do weryfikacji środka',
                            code: 'LUBRICANT_CATALOG_UNAVAILABLE'
                        });
                    }
                    try {
                        expectedLubricantConnections = await deriveRuryLubricantConnections(
                            Array.isArray(o.items) ? o.items : putOldItems.get(docId) || [],
                            productVersionId
                        );
                    } catch (error) {
                        return res.status(400).json({
                            error:
                                error instanceof Error
                                    ? error.message
                                    : 'Nieprawidłowe pozycje Rur',
                            code:
                                error && typeof error === 'object' && 'code' in error
                                    ? String(error.code)
                                    : 'INVALID_LUBRICANT_CONNECTION_SOURCE'
                        });
                    }
                }
                const lubricantValidation = await validateLubricantOfferSnapshot(
                    o.lubricant,
                    authReq.user?.role ?? null,
                    offerLubricantSnapshot(oldDoc?.data),
                    expectedLubricantConnections
                );
                if (!lubricantValidation.ok) {
                    return res.status(lubricantValidation.status ?? 400).json({
                        error: lubricantValidation.error,
                        code: lubricantValidation.code
                    });
                }
                if (oldDoc) {
                    try {
                        historyArr = JSON.parse(oldDoc.history || '[]');
                        if (!Array.isArray(historyArr)) historyArr = [];
                    } catch {
                        logger.warn(
                            'Offers',
                            'Uszkodzony JSON history podczas PUT oferty rur',
                            docId
                        );
                    }
                    auditOld = {
                        updatedAt: oldDoc.updatedAt || oldDoc.createdAt,
                        state: oldDoc.state,
                        transportCost: oldDoc.transportCost,
                        items: (putOldItems.get(docId) || []).map((i) => ({
                            productId: i.productId,
                            quantity: i.quantity,
                            discount: i.discount,
                            price: decimalMoneyValueToNumber(i.price)
                        })),
                        lubricant: offerLubricantSnapshot(oldDoc.data)
                    };
                    historyArr.unshift(auditOld);
                    if (historyArr.length > 5) historyArr = historyArr.slice(0, 5);
                }
                const modifiedAt = new Date().toISOString();
                // P0.1: opiekun rozstrzygany PRZED transakcją (403 zamiast 500).
                const putRequested = typeof o.userId === 'string' ? o.userId : '';
                let effectiveUserId: string;
                if (exists) {
                    const assigned = resolveAssignUserId(
                        authReq.user,
                        putUserIds.get(docId),
                        putRequested || undefined
                    );
                    if (!assigned.allowed) {
                        return res.status(403).json({
                            error: 'Forbidden — nie masz uprawnień do modyfikacji jednej z ofert'
                        });
                    }
                    effectiveUserId = assigned.effectiveUserId;
                } else {
                    const created = resolveWriteUserId(authReq.user, putRequested || undefined);
                    if (!created.allowed) {
                        return res.status(403).json({
                            error: 'Forbidden — nie masz uprawnień do utworzenia oferty dla tego użytkownika'
                        });
                    }
                    effectiveUserId = created.effectiveUserId;
                }

                pendingPut.push({
                    docId,
                    state,
                    clientName,
                    investName,
                    clientNip,
                    clientNumber,
                    created,
                    dataStr,
                    transportCost: o.transportCost || 0,
                    items: o.items,
                    requestedUserId: putRequested,
                    exists,
                    effectiveUserId,
                    serverVersion,
                    clientVersion,
                    stamp: requestedPutStamp || null,
                    lubricantVersionId: hasLubricantSnapshot
                        ? lubricantValidation.versionId
                        : (oldDoc?.lubricantVersionId ?? null),
                    hasLubricantSnapshot,
                    lubricant: o.lubricant,
                    historyStr: JSON.stringify(historyArr),
                    updatedAt: modifiedAt,
                    auditOld
                });
            }

            await prisma.$transaction(async (tx) => {
                for (const w of pendingPut) {
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'offer',
                        docId: w.docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    // P0.1: opiekun zwalidowany przed transakcją (w.effectiveUserId).
                    const putUserId = w.effectiveUserId;
                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    await versionedWrite(tx.offers_rel, {
                        id: w.docId,
                        exists: w.exists,
                        serverVersion: w.serverVersion,
                        clientVersion: w.clientVersion,
                        createData: {
                            userId: putUserId,
                            state: w.state,
                            clientName: w.clientName,
                            investName: w.investName,
                            clientNip: w.clientNip,
                            clientNumber: w.clientNumber,
                            createdAt: w.created,
                            updatedAt: w.updatedAt,
                            transportCost: w.transportCost,
                            history: w.historyStr,
                            data: w.dataStr,
                            lubricantVersionId: w.lubricantVersionId
                        },
                        updateData: {
                            userId: putUserId,
                            state: w.state,
                            clientName: w.clientName,
                            investName: w.investName,
                            clientNip: w.clientNip,
                            clientNumber: w.clientNumber,
                            createdAt: w.created,
                            updatedAt: w.updatedAt,
                            transportCost: w.transportCost,
                            history: w.historyStr,
                            data: w.dataStr,
                            ...(w.hasLubricantSnapshot
                                ? { lubricantVersionId: w.lubricantVersionId }
                                : {}),
                            // Awans pieczątki po „Przelicz do aktywnego"
                            // (tylko update ze stampem == ACTIVE).
                            ...(w.stamp ? { pricelistVersionId: w.stamp } : {})
                        },
                        conflictMessage: 'Oferta zmieniona przez innego użytkownika'
                    });
                    // Audit w tej samej tx — rollback biznesu cofa wpis.
                    await logAudit(
                        'offer',
                        w.docId,
                        authReq.user?.id || '',
                        w.exists ? 'update' : 'create',
                        {
                            state: w.state,
                            transportCost: w.transportCost,
                            items: w.items,
                            lubricant: w.lubricant
                        },
                        w.auditOld,
                        tx
                    );

                    // Slim-write (items === undefined) nie rusza relacji (jak w POST).
                    if (w.items !== undefined) {
                        await tx.offer_items_rel.deleteMany({
                            where: { offerId: w.docId }
                        });
                        if (w.items.length > 0) {
                            await tx.offer_items_rel.createMany({
                                data: (
                                    w.items as Array<{
                                        id?: string;
                                        unitPrice?: number;
                                        price?: number;
                                        productId: string;
                                        quantity: number;
                                        discount: number;
                                    }>
                                ).map((item) => ({
                                    id: item.id || uuidv4(),
                                    offerId: w.docId,
                                    productId: item.productId,
                                    quantity: item.quantity || 0,
                                    discount: item.discount || 0,
                                    price: roundMoney(
                                        item.unitPrice !== undefined
                                            ? item.unitPrice
                                            : item.price || 0
                                    )
                                }))
                            });
                        }
                    }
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
            if (/locked|busy|timeout|P2028|P2034/i.test(message)) recordDbBusy();
            logger.error('Offers', 'Błąd PUT offers', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    })
);

router.post('/:id/duplicate', requireAuth, writeOffersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        // E3c: malformed :id → 400 przed bazą (bez 404-oracle).
        const parsed = idUuidParamSchema.safeParse(req.params);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Nieprawidłowy format ID' });
        }
        const { id } = parsed.data;

        // M3: Idempotency-Key — podwójny klik duplikuje raz (deterministyczne
        // newId, retry replayuje ten sam wynik zamiast drugiej -KOPIA).
        const idemEndpoint = `POST /api/offers-rury/${id}/duplicate`;
        const idemKey = idempotencyKeyFrom(req);
        const idemUser = authReq.user?.id || '';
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

        const source = await prisma.offers_rel.findUnique({ where: { id } });
        if (!source) {
            const notFound = { error: 'Oferta źródłowa nie istnieje' };
            if (idemKey)
                await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 404, notFound);
            return res.status(404).json(notFound);
        }
        if (!(await canReadWithShare(authReq.user, source.userId, 'offer', id))) {
            const forbidden = { error: 'Brak uprawnień do odczytu oferty źródłowej' };
            if (idemKey)
                await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 403, forbidden);
            return res.status(403).json(forbidden);
        }

        const sourceItems = await prisma.offer_items_rel.findMany({ where: { offerId: id } });

        const newId = idemKey
            ? 'idem-' +
              crypto
                  .createHash('sha256')
                  .update(`${idemUser}|${idemEndpoint}|${idemKey}`)
                  .digest('hex')
                  .slice(0, 16)
            : uuidv4();
        // P0.1: kopia zawsze na siebie (read-check źródła powyżej).
        const resolved = resolveWriteUserId(authReq.user, undefined);
        if (!resolved.allowed) {
            return res.status(403).json({ error: 'Brak uprawnień do utworzenia oferty' });
        }

        let dupClientName: string | null = null;
        let dupInvestName: string | null = null;
        let dupClientNumber: string | null = null;
        try {
            const srcData = JSON.parse(source.data || '{}');
            dupClientName = srcData.clientName || null;
            dupInvestName = srcData.investName || null;
            dupClientNumber = srcData.clientNumber || null;
        } catch {
            logger.warn('Offers', 'Uszkodzony JSON data przy kopiowaniu oferty rur', id);
        }

        // P0 atomowość: nagłówek + pozycje w jednej transakcji — pad createMany
        // po create nie zostawia sieroty (rollback całości).
        await prisma.$transaction(async (tx) => {
            await tx.offers_rel.create({
                data: {
                    id: newId,
                    userId: resolved.effectiveUserId,
                    offer_number: source.offer_number ? `${source.offer_number}-KOPIA` : null,
                    state: 'draft',
                    clientName: dupClientName,
                    investName: dupInvestName,
                    clientNumber: dupClientNumber,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    transportCost: roundMoney(source.transportCost),
                    history: '[]',
                    data: source.data || '{}',
                    // F3 freeze: duplikat dziedziczy wersję źródła (snapshot w JSON).
                    pricelistVersionId: source.pricelistVersionId ?? null,
                    lubricantVersionId: source.lubricantVersionId ?? null,
                    version: 1
                }
            });

            if (sourceItems.length > 0) {
                await tx.offer_items_rel.createMany({
                    data: sourceItems.map((item) => ({
                        id: uuidv4(),
                        offerId: newId,
                        productId: item.productId,
                        quantity: item.quantity,
                        discount: item.discount,
                        price: roundMoney(item.price)
                    }))
                });
            }
        });

        logAudit('offer', newId, authReq.user?.id || '', 'duplicate', null, { sourceId: id });

        logger.info(
            'Offers',
            `Oferta ${id} zduplikowana jako ${newId} przez ${authReq.user?.username}`
        );

        searchCache.invalidateAll();
        const dupPayload = { ok: true, data: { id: newId } };
        if (idemKey) await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 200, dupPayload);
        return res.json(dupPayload);
    } catch (e: unknown) {
        if (isUniqueConstraintError(e))
            return res
                .status(409)
                .json({ error: 'Numer oferty już istnieje', code: 'DUPLICATE_NUMBER' });
        if (mapPrismaError(res, e)) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd POST /:id/duplicate', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

export default router;
