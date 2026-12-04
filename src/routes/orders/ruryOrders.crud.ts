import express from 'express';
import prisma, { Prisma } from '../../prismaClient';
import { logAudit } from '../../services/auditService';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import { parseJsonField, normalizeDate } from '../../helpers';
import { validateData } from '../../validators/authSchema';
import { WRITE_LIMITER } from '../../middleware/rateLimiters';
import { searchCache } from '../../utils/searchCache';
import { ruryOrdersBatchSchema, ruryOrderUpdateSchema } from '../../validators/offerSchemas';
import { logger } from '../../utils/logger';
import {
    canWriteDoc,
    canClaimNumber,
    resolveWriteUserId,
    resolveAssignUserId,
    canReadOrderWithOfferShare,
    assertOrderOfferLinkAccess,
    OrderOfferLinkError
} from '../../utils/ownership';
import { buildOrderListWhereWithOfferShare } from '../../utils/roleFilter';
import { versionedWrite, mapVersionConflict } from '../../utils/versionWrite';
import { normalizedDateTimeSql } from '../../utils/productionSearchUtils';
import { assertDocLockForWrite, mapDocLockConflict } from '../../utils/docLocks';
import { mapPrismaError } from '../../utils/prismaErrors';
import {
    claimIdempotencyKey,
    completeIdempotencyKey,
    idempotencyKeyFrom
} from '../../utils/idempotency';
import { HOT_TX_OPTS } from '../../utils/hotTx';
import { loadOrderStamps, stampForOrder } from '../../utils/orderStamp';
import { getNumberingYear } from '../../utils/numberingYear';
import crypto from 'crypto';
import {
    OrderPositionIdentityError,
    projectOrderPositionIds,
    projectOrderPositionIdsForOrders,
    syncOrderPositionIds
} from '../../services/orderPositionIds';
import { IdPzkAllocatorError } from '../../services/idPzkAllocator';

const router = express.Router();

const writeOrdersLimiter = WRITE_LIMITER;
/** Moduł numeracji zamówień rur w globalnej puli rocznej. */
const RURY_ORDER_KIND = 'ZK';
const ORDER_NUMBER_DIGITS = 5;

function serializeOrderDataWithoutPositionIds(data: Record<string, unknown>): string {
    const items = data.items;
    if (!Array.isArray(items)) return JSON.stringify(data);
    return JSON.stringify({
        ...data,
        items: items.map((item) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
            const { ID_PZK: _idPzk, ...storedItem } = item as Record<string, unknown>;
            return storedItem;
        })
    });
}

function formatRuryOrderNumber(seq: number, year: number): string {
    return `${RURY_ORDER_KIND}/${String(seq).padStart(ORDER_NUMBER_DIGITS, '0')}/${year}`;
}

router.get('/', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const idsParam = req.query.ids;
        const offerIds =
            typeof idsParam === 'string' && idsParam
                ? idsParam
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 200)
                : [];
        let whereCondition = authReq.user
            ? buildOrderListWhereWithOfferShare(authReq.user, 'order_rury', {
                  alias: 'o',
                  fkCol: '"offerId"',
                  offerDocType: 'offer'
              })
            : Prisma.empty;
        if (offerIds.length > 0) {
            const idCond = Prisma.sql`"offerId" IN (${Prisma.join(offerIds)})`;
            whereCondition =
                whereCondition !== Prisma.empty
                    ? Prisma.sql`${whereCondition} AND ${idCond}`
                    : Prisma.sql`WHERE ${idCond}`;
        }
        const orders = await prisma.$queryRaw<
            Array<{
                id: string;
                userId: string | null;
                offerId: string | null;
                status: string | null;
                createdAt: string | null;
                version: number | null;
                pricelistVersionId: string | null;
                data: string | null;
            }>
        >`SELECT id, "userId", "offerId", status, data, version, "pricelistVersionId",
            ${normalizedDateTimeSql(Prisma.sql`"createdAt"`)} as "createdAt"
         FROM orders_rury_rel o ${whereCondition}`;

        const projectedItems = await projectOrderPositionIdsForOrders(prisma, {
            kind: 'rury',
            identityField: 'uid',
            orders: orders.map((order) => ({
                orderId: order.id,
                positions: parseJsonField<Record<string, unknown>>(order.data, {})['items']
            }))
        });
        const mapped = orders.map((o) => {
            const parsedData = parseJsonField<Record<string, unknown>>(o.data, {});
            // Kolumna offerId to SSoT powiązania z ofertą. Stare klucze FK
            // w blobie (offerId/offerStudnieId/offer_id) potrafiły wskazywać inną
            // ofertę niż kolumna i rozjeżdżały grupowanie zamówień w kartotece
            // (COUNT po kolumnie = 1, ordersMap pusta) — stąd fallback, nie nadpisanie.
            const fkFromBlob =
                parsedData['offerId'] ?? parsedData['offerStudnieId'] ?? parsedData['offer_id'];
            delete parsedData['offerId'];
            delete parsedData['offerStudnieId'];
            delete parsedData['offer_id'];
            if (Array.isArray(parsedData['items'])) {
                parsedData['items'] = projectedItems.get(o.id) ?? [];
            }
            return {
                ...parsedData,
                id: o.id,
                type: 'order',
                userId: o.userId,
                offerId: o.offerId ?? fkFromBlob ?? null,
                status: o.status,
                createdAt: o.createdAt,
                // P0-D2: kolumna wygrywa z blobem.
                version: o.version ?? 1,
                pricelistVersionId: o.pricelistVersionId ?? null
            };
        });

        res.json({ data: mapped });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.post('/claim-rury-number/:userId', requireAuth, writeOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const userId = req.params.userId;
        if (!userId) return res.status(400).json({ error: 'Brak userId' });
        // P0.2: claim numeru rur tylko własny / podwładny / admin.
        if (!canClaimNumber(authReq.user, userId)) {
            return res.status(403).json({ error: 'Brak uprawnień do numeru tego użytkownika' });
        }
        // Idempotency-Key (opcjonalny): retry nie robi luki w numeracji.
        const idemEndpoint = 'POST /api/orders-rury/rury/claim-rury-number';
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

        const year = getNumberingYear();

        const user = await prisma.users.findUnique({
            where: { id: userId },
            select: { id: true }
        });
        // P2: domknij klucz wynikiem — retry replayuje 404 zamiast wisieć PENDING.
        if (!user) {
            const notFound = { error: 'Użytkownik nie znaleziony' };
            if (idemKey)
                await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 404, notFound);
            return res.status(404).json(notFound);
        }

        const counter = await prisma.order_global_counters.upsert({
            where: { year_kind: { year, kind: RURY_ORDER_KIND } },
            create: { year, kind: RURY_ORDER_KIND, lastNumber: 1 },
            update: { lastNumber: { increment: 1 } }
        });
        const nextNumber = counter.lastNumber;

        const payload = {
            number: formatRuryOrderNumber(nextNumber, year),
            nextSeq: nextNumber,
            year
        };
        if (idemKey) await completeIdempotencyKey(idemUser, idemEndpoint, idemKey, 200, payload);
        res.json(payload);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.put(
    '/',
    requireAuth,
    writeOrdersLimiter,
    validateData(ruryOrdersBatchSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const incoming = req.body.data || [];
            const positionIdsByOrder: Array<{
                id: string;
                positions: Array<{ key: string; ID_PZK: number }>;
            }> = [];

            // Pieczątka cennika: z oferty, inaczej aktywny cennik (body ignorujemy).
            const stamps = await loadOrderStamps(
                'rury',
                incoming.map((o: { offerId?: unknown }) =>
                    typeof o.offerId === 'string' ? o.offerId : ''
                )
            );

            // P0-C/D2: cały batch w jednej transakcji + predykat wersji.
            await prisma.$transaction(async (tx) => {
                for (const o of incoming) {
                    let docId = o.id;
                    if (!docId) {
                        docId = crypto.randomUUID();
                    }

                    const {
                        id: _id,
                        type: _type,
                        userId: incomingUserId,
                        offerId,
                        createdAt: createdAtRaw,
                        status,
                        version: clientVersionRaw,
                        // Pieczątka nie wchodzi do bloba — kolumna jest źródłem prawdy.
                        pricelistVersionId: _stampIn,
                        ...rest
                    } = o;
                    // P0-D2: baza optimistic lockingu — nie trafia do bloba JSON.
                    const clientVersion =
                        typeof clientVersionRaw === 'number' ? clientVersionRaw : null;
                    const newData = { ...rest };
                    const dataStr = JSON.stringify(newData);

                    const createdAt = normalizeDate(createdAtRaw);

                    const old = await tx.orders_rury_rel.findUnique({
                        where: { id: docId },
                        select: { data: true, userId: true, version: true, offerId: true }
                    });

                    // P0.1: zapis wymaga prawa względem STAREGO właściciela,
                    // zmiana opiekuna — dodatkowo względem NOWEGO.
                    // Create (brak old): tylko dla siebie / subUsera / admin.
                    const reqUser = typeof incomingUserId === 'string' ? incomingUserId : undefined;
                    let targetUserId: string;
                    if (old) {
                        const assigned = resolveAssignUserId(authReq.user, old.userId, reqUser);
                        if (!assigned.allowed) {
                            throw { status: 403, message: 'Brak uprawnień do tego zamówienia' };
                        }
                        targetUserId = assigned.effectiveUserId;
                    } else {
                        const created = resolveWriteUserId(authReq.user, reqUser);
                        if (!created.allowed) {
                            throw { status: 403, message: 'Brak uprawnień do tego zamówienia' };
                        }
                        targetUserId = created.effectiveUserId;
                    }
                    const nextOfferId = offerId || '';
                    if (!old || nextOfferId !== (old.offerId || '')) {
                        await assertOrderOfferLinkAccess(tx, authReq.user, nextOfferId, 'rury');
                    }
                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'order_rury',
                        docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    await versionedWrite(tx.orders_rury_rel, {
                        id: docId,
                        exists: !!old,
                        serverVersion: old?.version ?? null,
                        clientVersion,
                        createData: {
                            userId: targetUserId,
                            offerId: nextOfferId,
                            createdAt: createdAt,
                            status: status || 'new',
                            data: dataStr,
                            pricelistVersionId: stampForOrder(stamps, nextOfferId)
                        },
                        updateData: {
                            userId: targetUserId,
                            offerId: nextOfferId,
                            createdAt: createdAt,
                            status: status || 'new',
                            data: dataStr
                        },
                        conflictMessage: 'Zamówienie zmieniono w międzyczasie'
                    });
                    if (Array.isArray(newData['items']) || old) {
                        const savedItems = await syncOrderPositionIds(tx, {
                            kind: 'rury',
                            orderId: docId,
                            positions: newData['items'] ?? [],
                            identityField: 'uid'
                        });
                        if (Array.isArray(newData['items'])) {
                            newData['items'] = savedItems;
                            await tx.orders_rury_rel.update({
                                where: { id: docId },
                                data: { data: serializeOrderDataWithoutPositionIds(newData) }
                            });
                        }
                    }
                    const savedItems = Array.isArray(newData['items'])
                        ? (newData['items'] as Array<Record<string, unknown>>)
                        : [];
                    positionIdsByOrder.push({
                        id: docId,
                        positions: savedItems.map((item) => ({
                            key: String(item['uid'] ?? ''),
                            ID_PZK: Number(item['ID_PZK'])
                        }))
                    });
                    if (old) {
                        logAudit(
                            'order',
                            docId,
                            authReq.user?.id || '',
                            'update',
                            newData,
                            parseJsonField<Record<string, unknown>>(old.data, {})
                        );
                    } else {
                        logAudit('order', docId, authReq.user?.id || '', 'create', newData);
                    }
                }
            }, HOT_TX_OPTS);

            searchCache.invalidateAll();
            res.json({ ok: true, positionIdsByOrder });
        } catch (e: unknown) {
            if (mapDocLockConflict(res, e)) return;
            if (mapVersionConflict(res, e)) return;
            if (mapPrismaError(res, e)) return;
            if (e instanceof OrderOfferLinkError) {
                return res.status(e.status).json({ error: e.message, code: e.code });
            }
            if (e instanceof IdPzkAllocatorError) {
                return res
                    .status(503)
                    .json({ error: e.message, code: 'ID_PZK_ALLOCATOR_UNAVAILABLE' });
            }
            if (e instanceof OrderPositionIdentityError) {
                return res.status(409).json({ error: e.message, code: 'ORDER_POSITION_IDENTITY' });
            }
            const accessError = e as { status?: number; message?: string; code?: string };
            if (accessError.status === 403 || accessError.status === 404) {
                return res.status(accessError.status).json({
                    error: accessError.message || 'Brak uprawnień',
                    ...(accessError.code ? { code: accessError.code } : {})
                });
            }
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('Orders', 'Błąd PUT orders-rury', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

router.get('/:id', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;

        const o = await prisma.orders_rury_rel.findUnique({
            where: { id: docId }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_rury', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie nie znalezione' });
        }

        const parsedData = parseJsonField<Record<string, unknown>>(o.data, {});
        const projectedItems = await projectOrderPositionIds(prisma, {
            kind: 'rury',
            orderId: docId,
            positions: parsedData['items'],
            identityField: 'uid'
        });
        if (Array.isArray(parsedData['items'])) parsedData['items'] = projectedItems;

        res.json({
            data: {
                id: o.id,
                type: 'order',
                userId: o.userId,
                offerId: o.offerId,
                status: o.status,
                createdAt: o.createdAt,
                ...parsedData,
                // P0-D2: kolumna wygrywa z blobem.
                version: o.version ?? 1,
                pricelistVersionId: o.pricelistVersionId ?? null
            }
        });
    } catch (e: unknown) {
        if (e instanceof OrderPositionIdentityError) {
            return res.status(409).json({ error: e.message, code: 'ORDER_POSITION_IDENTITY' });
        }
        res.status(404).json({ error: 'Zamówienie nie znalezione' });
    }
});

router.patch(
    '/:id',
    requireAuth,
    writeOrdersLimiter,
    validateData(ruryOrderUpdateSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const docId = req.params.id;

            const o = await prisma.orders_rury_rel.findUnique({
                where: { id: docId },
                select: { id: true, userId: true, status: true, data: true, version: true }
            });
            // P0.1: PATCH wymaga prawa względem właściciela (404 aby nie zdradzać istnienia).
            const isEditAllowed = canWriteDoc(authReq.user, o?.userId);
            if (!o || !isEditAllowed) {
                return res.status(404).json({ error: 'Zamówienie nie znalezione' });
            }

            // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
            await assertDocLockForWrite(prisma, {
                docType: 'order_rury',
                docId,
                user: { id: authReq.user?.id || '' }
            });

            const oldData = parseJsonField<Record<string, unknown>>(o.data, {});
            const updatedData = { ...oldData, ...req.body };
            delete updatedData.id;
            delete updatedData.type;
            delete updatedData.userId;
            delete updatedData.offerId;
            delete updatedData.status;
            delete updatedData.createdAt;
            // P0-D2: version to kolumna, nie blob.
            const patchVersion = typeof req.body.version === 'number' ? req.body.version : null;
            delete updatedData.version;

            const newStatus = req.body.status || o.status;
            // P0.1: zmiana opiekuna wymaga prawa względem NOWEGO userId.
            let newUserId = o.userId;
            if (req.body.userId && req.body.userId !== o.userId) {
                if (!canWriteDoc(authReq.user, req.body.userId)) {
                    return res
                        .status(403)
                        .json({ error: 'Brak uprawnień do zmiany opiekuna zamówienia' });
                }
                newUserId = req.body.userId;
            }

            await prisma.$transaction(async (tx) => {
                const dataStr = JSON.stringify(updatedData);
                if (patchVersion != null) {
                    // P0-D2: predykat wersji i pozycje są zapisywane atomowo.
                    const upd = await tx.orders_rury_rel.updateMany({
                        where: { id: docId, version: patchVersion },
                        data: {
                            status: newStatus,
                            userId: newUserId,
                            data: dataStr,
                            version: { increment: 1 }
                        }
                    });
                    if (upd.count === 0) {
                        throw {
                            status: 409,
                            code: 'VERSION_CONFLICT',
                            message: 'Zamówienie zmieniono w międzyczasie',
                            serverVersion: o.version ?? 1
                        };
                    }
                } else {
                    await tx.orders_rury_rel.update({
                        where: { id: docId },
                        data: {
                            status: newStatus,
                            userId: newUserId,
                            data: dataStr,
                            version: { increment: 1 }
                        }
                    });
                }
                if (Array.isArray(updatedData['items'])) {
                    updatedData['items'] = await syncOrderPositionIds(tx, {
                        kind: 'rury',
                        orderId: docId,
                        positions: updatedData['items'],
                        identityField: 'uid'
                    });
                    await tx.orders_rury_rel.update({
                        where: { id: docId },
                        data: { data: serializeOrderDataWithoutPositionIds(updatedData) }
                    });
                }
            });

            logAudit('order', docId, authReq.user?.id || '', 'update', updatedData, oldData);

            searchCache.invalidateAll();
            res.json({ ok: true });
        } catch (e: unknown) {
            if (e instanceof OrderPositionIdentityError) {
                return res.status(409).json({ error: e.message, code: 'ORDER_POSITION_IDENTITY' });
            }
            if ((e as { code?: string }).code === 'VERSION_CONFLICT') {
                return res.status(409).json({
                    error: 'Zamówienie zmieniono w międzyczasie',
                    code: 'VERSION_CONFLICT',
                    serverVersion: (e as { serverVersion?: number }).serverVersion
                });
            }
            if (mapDocLockConflict(res, e)) return;
            if (mapPrismaError(res, e)) return;
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('RuryOrders', 'Błąd zapisu zamówień rury', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

router.delete('/:id', requireAuth, writeOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;

        const existing = await prisma.orders_rury_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true, data: true }
        });
        if (!existing) return res.json({ ok: true });

        const oldData = parseJsonField<Record<string, unknown>>(existing.data, {});

        logAudit('order', docId, authReq.user?.id || '', 'delete', null, oldData);

        // P0-E: kasowanie w transakcji (predykat własności w samym DELETE).
        await prisma.$transaction(async (tx) => {
            if (authReq.user?.role === 'admin') {
                await tx.$executeRaw`DELETE FROM orders_rury_rel WHERE id = ${docId}`;
            } else {
                await tx.orders_rury_rel.deleteMany({
                    where: { id: docId, userId: authReq.user?.id }
                });
            }
            // P1-E: shares w tej samej tx (koniec okna crash→sierota).
            try {
                await tx.document_shares.deleteMany({
                    where: { documentType: 'order_rury', documentId: docId }
                });
            } catch (e: unknown) {
                logger.warn(
                    'Offers',
                    'Pomijam czyszczenie shares (legacy?)',
                    e instanceof Error ? e.message : String(e)
                );
            }
        }, HOT_TX_OPTS);
        searchCache.invalidateAll();
        res.json({ ok: true });
    } catch (e: unknown) {
        if (mapPrismaError(res, e)) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Offers', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

export default router;
