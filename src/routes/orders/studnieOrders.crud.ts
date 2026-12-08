import express from 'express';
import prisma, { Prisma } from '../../prismaClient';
import { logAudit } from '../../services/auditService';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import { parseJsonField, normalizeDate } from '../../helpers';
import { validateData } from '../../validators/authSchema';
import { WRITE_LIMITER } from '../../middleware/rateLimiters';
import { searchCache } from '../../utils/searchCache';
import { studnieOrdersBatchSchema, studnieOrderUpdateSchema } from '../../validators/offerSchemas';
import { observeStudnieOrderDto } from '../../validators/orderSchemas';
import {
    canWriteDoc,
    resolveWriteUserId,
    resolveAssignUserId,
    canDeleteDoc,
    canReadOrderWithOfferShare,
    assertOrderOfferLinkAccess,
    OrderOfferLinkError
} from '../../utils/ownership';
import { buildOrderListWhereWithOfferShare } from '../../utils/roleFilter';
import { countProductionOrdersForOrder } from '../../utils/productionOrderGuard';
import { versionedWrite, mapVersionConflict } from '../../utils/versionWrite';
import { normalizedDateTimeSql } from '../../utils/productionSearchUtils';
import { assertDocLockForWrite, mapDocLockConflict } from '../../utils/docLocks';
import { mapPrismaError } from '../../utils/prismaErrors';
import { HOT_TX_OPTS } from '../../utils/hotTx';
import { loadOrderStamps, stampForOrder } from '../../utils/orderStamp';
import crypto from 'crypto';
import { logger } from '../../utils/logger';
import {
    OrderPositionIdentityError,
    projectOrderPositionIds,
    projectOrderPositionIdsForOrders,
    projectLubricantOrderPositionId,
    projectLubricantOrderPositionIdsForOrders,
    projectLubricantSnapshotWithPositionId,
    syncLubricantOrderPositionId,
    syncOrderPositionIds
} from '../../services/orderPositionIds';
import { IdPzkAllocatorError } from '../../services/idPzkAllocator';
import {
    OrderPositionSubitemError,
    stripRelationalStudnieFields
} from '../../services/orderPositionSubitems';
import {
    lubricantEnabledInOfferData,
    isEnabledLubricantSnapshot,
    validateLubricantOfferSnapshot,
    type LubricantSnapshotValidation
} from '../../services/lubricant/offerSnapshot';
import {
    deriveStudnieLubricantConnections,
    LubricantConnectionSourceError
} from '../../services/lubricant/connections';

const router = express.Router();

// Rate limiter dla operacji na zamówieniach (60 zapytań na minutę)
const writeOrdersLimiter = WRITE_LIMITER;

async function validateStudnieOrderLubricant(
    value: unknown,
    role: string | null,
    previousValue: unknown,
    wells: unknown,
    pricelistVersionId: string | null | undefined,
    expectedEnabled?: boolean | null
): Promise<LubricantSnapshotValidation> {
    if (!isEnabledLubricantSnapshot(value)) {
        return validateLubricantOfferSnapshot(
            value,
            role,
            previousValue,
            undefined,
            expectedEnabled
        );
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
        return validateLubricantOfferSnapshot(
            value,
            role,
            previousValue,
            expectedConnections,
            expectedEnabled
        );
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

/* ===== SLIM-AUDIT dla order/create =====
 * Pełne wells (megabajty przy tysiącach studni) żyją w orders_studnie_rel;
 * audit dostaje streszczenie z deterministycznym hashem kanonu wells-DTO
 * (weryfikacja „czy zapis odpowiada utworzeniu" bez 18 MB w audit_logs).
 * Restore z audytu jest wyłączone dla 'order' (kartotekaAudit canRestore),
 * podgląd i historia biorą orderNumber/totalNetto/clientName — wszystko w slim.
 * Skala wpisu: ~18 MB -> <1 KB.
 */
function stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`).join(',')}}`;
}

function buildOrderCreateAudit(
    newData: Record<string, unknown>,
    resolvedOfferId: string,
    docId: string
): Record<string, unknown> {
    const wells = Array.isArray(newData['wells']) ? (newData['wells'] as unknown[]) : [];
    const num = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? v : null;
    return {
        _slimAudit: true,
        id: docId,
        offerId: resolvedOfferId,
        offerNumber: (newData['offerNumber'] ?? newData['number'] ?? null) as unknown,
        orderNumber: (newData['orderNumber'] ?? null) as unknown,
        clientName: (newData['clientName'] ?? null) as unknown,
        wellsCount: wells.length,
        totalNetto: num(newData['totalNetto']),
        totalBrutto: num(newData['totalBrutto']),
        totalWeight: num(newData['totalWeight']),
        // flaga obecności (bez treści): podtrzymuje summary „zawiera kartę budowy"
        ...(newData['kartaBudowy'] ? { kartaBudowy: true } : {}),
        wellsHash: crypto.createHash('sha256').update(stableStringify(wells)).digest('hex')
    };
}

/* ===== ZAMÓWIENIA STUDNIE ===== */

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
            ? buildOrderListWhereWithOfferShare(authReq.user, 'order_studnie', {
                  alias: 'o',
                  fkCol: '"offerStudnieId"',
                  offerDocType: 'offer_studnie'
              })
            : Prisma.empty;
        if (offerIds.length > 0) {
            const idCond = Prisma.sql`"offerStudnieId" IN (${Prisma.join(offerIds)})`;
            whereCondition =
                whereCondition !== Prisma.empty
                    ? Prisma.sql`${whereCondition} AND ${idCond}`
                    : Prisma.sql`WHERE ${idCond}`;
        }
        const orders = await prisma.$queryRaw<
            Array<{
                id: string;
                userId: string | null;
                offerStudnieId: string | null;
                status: string | null;
                createdAt: string | null;
                version: number | null;
                pricelistVersionId: string | null;
                data: string | null;
            }>
        >`SELECT id, "userId", "offerStudnieId", status, data, version, "pricelistVersionId",
            ${normalizedDateTimeSql(Prisma.sql`"createdAt"`)} as "createdAt"
         FROM orders_studnie_rel o ${whereCondition}`;

        const projectedWells = await projectOrderPositionIdsForOrders(prisma, {
            kind: 'studnie',
            identityField: 'id',
            orders: orders.map((order) => ({
                orderId: order.id,
                positions: parseJsonField<Record<string, unknown>>(order.data, {})['wells']
            }))
        });
        const lubricantIds = await projectLubricantOrderPositionIdsForOrders(prisma, {
            kind: 'studnie',
            orderIds: orders.map((order) => order.id)
        });
        const mapped = orders.map((o) => {
            const parsedData = parseJsonField<Record<string, unknown>>(o.data, {});
            // Kolumna offerStudnieId to SSoT powiązania z ofertą. Stare klucze FK
            // w blobie (offerId/offerStudnieId/offer_id) potrafiły wskazywać inną
            // ofertę niż kolumna i rozjeżdżały grupowanie zamówień w kartotece
            // (COUNT po kolumnie = 1, ordersMap pusta) — stąd fallback, nie nadpisanie.
            const fkFromBlob =
                parsedData['offerStudnieId'] ?? parsedData['offerId'] ?? parsedData['offer_id'];
            delete parsedData['offerId'];
            delete parsedData['offerStudnieId'];
            delete parsedData['offer_id'];
            if (Array.isArray(parsedData['wells'])) {
                parsedData['wells'] = projectedWells.get(o.id) ?? [];
            }
            if (parsedData['lubricant'] && typeof parsedData['lubricant'] === 'object') {
                parsedData['lubricant'] = projectLubricantSnapshotWithPositionId(
                    parsedData['lubricant'],
                    lubricantIds.get(o.id)
                );
            }
            return {
                ...parsedData,
                id: o.id,
                type: 'order',
                userId: o.userId,
                offerStudnieId: o.offerStudnieId ?? fkFromBlob ?? null,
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
        logger.error('StudnieOrders', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.put(
    '/',
    requireAuth,
    writeOrdersLimiter,
    validateData(studnieOrdersBatchSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const incoming = req.body.data || [];

            // P0.3 observe (non-blocking): wykryj klucze spoza kontraktu DTO.
            // Request NIGDY nie jest odrzucany na tym etapie — tylko log.
            // Enforcement (.strict()) dopiero po audycie logów (P1).
            for (const o of incoming) {
                try {
                    const obs = observeStudnieOrderDto(o);
                    if (
                        obs.unknownWellKeys.length > 0 ||
                        obs.unknownConfigKeys.length > 0 ||
                        obs.unknownPrzejscieKeys.length > 0 ||
                        obs.runtimeLeaked.length > 0
                    ) {
                        logger.warn('StudnieOrders', '[DTO-observe] klucz spoza kontraktu', {
                            orderId: (o as { id?: unknown }).id,
                            wellsChecked: obs.wellsChecked,
                            unknownKeysTotal: obs.unknownKeysTotal,
                            unknownWellKeys: obs.unknownWellKeys,
                            unknownConfigKeys: obs.unknownConfigKeys,
                            unknownPrzejscieKeys: obs.unknownPrzejscieKeys,
                            runtimeLeaked: obs.runtimeLeaked
                        });
                    }
                } catch {
                    // obserwacja pasywna
                }
            }

            // Pieczątka cennika: z oferty, inaczej aktywny cennik (body ignorujemy).
            const stamps = await loadOrderStamps(
                'studnie',
                incoming.map((o: { offerStudnieId?: unknown; offerId?: unknown }) => {
                    const raw = o.offerStudnieId || o.offerId;
                    return typeof raw === 'string' ? raw : '';
                })
            );

            // P0-C/D2: cały batch w jednej transakcji + predykat wersji.
            // P2: dla single-save zapamiętaj nową wersję do odpowiedzi (serwer SSoT).
            let singleVersion: number | null = null;
            let singleUpdatedAt: string | undefined;
            const positionIdsByOrder: Array<{
                id: string;
                positions: Array<{ key: string; ID_PZK: number }>;
                lubricantID_PZK?: number;
            }> = [];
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
                        offerStudnieId,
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
                    if (Object.prototype.hasOwnProperty.call(newData, 'lubricant')) {
                        newData.lubricant = projectLubricantSnapshotWithPositionId(
                            newData.lubricant,
                            null
                        );
                    }

                    const createdAt = normalizeDate(createdAtRaw);

                    const old = await tx.orders_studnie_rel.findUnique({
                        where: { id: docId },
                        select: {
                            data: true,
                            userId: true,
                            version: true,
                            offerStudnieId: true,
                            pricelistVersionId: true
                        }
                    });
                    const oldData = old
                        ? parseJsonField<Record<string, unknown>>(old.data, {})
                        : {};
                    if (newData.lubricant === undefined && oldData.lubricant !== undefined) {
                        newData.lubricant = oldData.lubricant;
                    }

                    // P0.1: zapis wymaga prawa względem właściciela.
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
                    // P1 HIGH: optimistic concurrency dla single-save (data.length === 1).
                    // baseUpdatedAt == null (create) albo zgodny → zapis; rozjazd → 409.
                    const singleBase =
                        incoming.length === 1
                            ? (req.body.baseUpdatedAt as string | undefined)
                            : undefined;
                    if (old && singleBase != null) {
                        const serverUpdatedAt = oldData['updatedAt'];
                        if (
                            typeof serverUpdatedAt === 'string' &&
                            serverUpdatedAt !== '' &&
                            serverUpdatedAt !== singleBase
                        ) {
                            // P0-C: w tx nie ma return res — throw cofa batch.
                            // P1-409: serverOrder niesie version (kolumna, nie blob) + serverVersion,
                            // żeby retry klienta nie zapętlał VERSION_CONFLICT starą wersją.
                            throw {
                                status: 409,
                                message: 'Zamówienie zmieniono w międzyczasie',
                                code: 'BASE_CONFLICT',
                                serverVersion: old.version ?? 1,
                                serverOrder: {
                                    id: docId,
                                    type: 'order',
                                    userId: old.userId,
                                    version: old.version ?? 1,
                                    ...oldData
                                }
                            };
                        }
                    }
                    const resolvedOfferId =
                        offerStudnieId || (o.offerId as string | undefined) || '';
                    if (!old || resolvedOfferId !== (old.offerStudnieId || '')) {
                        await assertOrderOfferLinkAccess(
                            tx,
                            authReq.user,
                            resolvedOfferId,
                            'studnie'
                        );
                    }
                    const linkedOffer = resolvedOfferId
                        ? await tx.offers_studnie_rel.findUnique({
                              where: { id: resolvedOfferId },
                              select: { data: true }
                          })
                        : null;
                    const lubricantValidation = await validateStudnieOrderLubricant(
                        newData.lubricant,
                        authReq.user?.role ?? null,
                        oldData.lubricant,
                        newData.wells ?? oldData.wells,
                        stampForOrder(stamps, resolvedOfferId),
                        lubricantEnabledInOfferData(linkedOffer?.data) ?? false
                    );
                    if (!lubricantValidation.ok) {
                        throw {
                            status: lubricantValidation.status ?? 400,
                            code: lubricantValidation.code,
                            message: lubricantValidation.error
                        };
                    }
                    const dataStr = JSON.stringify(stripRelationalStudnieFields(newData));

                    // P0-D2: predykat wersji w zapisie (kolumna wygrywa z blobem).
                    // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
                    await assertDocLockForWrite(tx, {
                        docType: 'order_studnie',
                        docId,
                        user: { id: authReq.user?.id || '' }
                    });
                    await versionedWrite(tx.orders_studnie_rel, {
                        id: docId,
                        exists: !!old,
                        serverVersion: old?.version ?? null,
                        clientVersion,
                        createData: {
                            userId: targetUserId,
                            offerStudnieId: resolvedOfferId,
                            createdAt: createdAt,
                            status: status || 'new',
                            data: dataStr,
                            pricelistVersionId: stampForOrder(stamps, resolvedOfferId)
                        },
                        updateData: {
                            userId: targetUserId,
                            offerStudnieId: resolvedOfferId,
                            createdAt: createdAt,
                            status: status || 'new',
                            data: dataStr
                        },
                        conflictMessage: 'Zamówienie zmieniono w międzyczasie'
                    });
                    if (Array.isArray(newData['wells']) || old) {
                        const savedWells = await syncOrderPositionIds(tx, {
                            kind: 'studnie',
                            orderId: docId,
                            positions: newData['wells'] ?? [],
                            identityField: 'id'
                        });
                        if (Array.isArray(newData['wells'])) {
                            newData['wells'] = savedWells;
                            await tx.orders_studnie_rel.update({
                                where: { id: docId },
                                data: {
                                    data: JSON.stringify(stripRelationalStudnieFields(newData))
                                }
                            });
                        }
                    }
                    const lubricantId = await syncLubricantOrderPositionId(tx, {
                        kind: 'studnie',
                        orderId: docId,
                        enabled: isEnabledLubricantSnapshot(newData['lubricant'])
                    });
                    if (Object.prototype.hasOwnProperty.call(newData, 'lubricant')) {
                        newData['lubricant'] = projectLubricantSnapshotWithPositionId(
                            newData['lubricant'],
                            lubricantId
                        );
                    }
                    await tx.orders_studnie_rel.update({
                        where: { id: docId },
                        data: { data: JSON.stringify(stripRelationalStudnieFields(newData)) }
                    });
                    const savedWells = Array.isArray(newData['wells'])
                        ? (newData['wells'] as Array<Record<string, unknown>>)
                        : [];
                    positionIdsByOrder.push({
                        id: docId,
                        positions: savedWells.map((well) => ({
                            key: String(well['id'] ?? ''),
                            ID_PZK: Number(well['ID_PZK'])
                        })),
                        ...(lubricantId !== null ? { lubricantID_PZK: lubricantId } : {})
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
                        // create: slim (pełne wells zostają w orders_studnie_rel)
                        logAudit(
                            'order',
                            docId,
                            authReq.user?.id || '',
                            'create',
                            buildOrderCreateAudit(newData, resolvedOfferId, docId)
                        );
                    }
                    if (incoming.length === 1) {
                        singleVersion = old ? (old.version ?? 1) + 1 : 1;
                        const ru = (rest as Record<string, unknown>)['updatedAt'];
                        if (typeof ru === 'string') singleUpdatedAt = ru;
                    }
                }
            }, HOT_TX_OPTS);

            searchCache.invalidateAll();
            if (incoming.length === 1 && singleVersion != null) {
                res.json({
                    ok: true,
                    version: singleVersion,
                    updatedAt: singleUpdatedAt,
                    positionIdsByOrder
                });
            } else {
                res.json({ ok: true, positionIdsByOrder });
            }
        } catch (e: unknown) {
            // P0-C: baseUpdatedAt-throw niesie gotowy serverOrder (przed generyką).
            if (
                (e as { status?: number }).status === 409 &&
                (e as { serverOrder?: unknown }).serverOrder
            ) {
                return res.status(409).json({
                    error: (e as { message?: string }).message || 'Konflikt wersji',
                    code: (e as { code?: string }).code,
                    serverVersion: (e as { serverVersion?: number }).serverVersion,
                    serverOrder: (e as { serverOrder?: unknown }).serverOrder
                });
            }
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
            if (e instanceof OrderPositionSubitemError) {
                return res.status(400).json({
                    error: e.message,
                    code: 'ORDER_POSITION_SUBITEM_INVALID'
                });
            }
            const accessError = e as { status?: number; message?: string; code?: string };
            if (
                [400, 403, 409].includes(accessError.status ?? 0) &&
                (accessError.code?.includes('LUBRICANT') ||
                    accessError.code === 'ADMIN_APPROVAL_REQUIRED')
            ) {
                return res.status(accessError.status ?? 400).json({
                    error: accessError.message || 'Nieprawidłowy snapshot środka poślizgowego',
                    code: accessError.code
                });
            }
            if (accessError.status === 403 || accessError.status === 404) {
                return res.status(accessError.status).json({
                    error: accessError.message || 'Brak uprawnień',
                    ...(accessError.code ? { code: accessError.code } : {})
                });
            }
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('StudnieOrders', 'Błąd serwera', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

/* ===== ZAMÓWIENIE PO ID (ZAMÓWIENIE) ===== */

router.get('/:id', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;

        const o = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_studnie', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie nie znalezione' });
        }

        const parsedData = parseJsonField<Record<string, unknown>>(o.data, {});
        const projectedWells = await projectOrderPositionIds(prisma, {
            kind: 'studnie',
            orderId: docId,
            positions: parsedData['wells'],
            identityField: 'id'
        });
        if (Array.isArray(parsedData['wells'])) parsedData['wells'] = projectedWells;
        if (parsedData['lubricant'] && typeof parsedData['lubricant'] === 'object') {
            const lubricantId = await projectLubricantOrderPositionId(prisma, {
                kind: 'studnie',
                orderId: docId
            });
            parsedData['lubricant'] = projectLubricantSnapshotWithPositionId(
                parsedData['lubricant'],
                lubricantId
            );
        }

        res.json({
            data: {
                id: o.id,
                type: 'order',
                userId: o.userId,
                offerStudnieId: o.offerStudnieId,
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
        const message = e instanceof Error ? e.message : String(e);
        logger.error('StudnieOrdersV2', 'GET order error', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

router.patch(
    '/:id',
    requireAuth,
    writeOrdersLimiter,
    validateData(studnieOrderUpdateSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const docId = req.params.id;

            const o = await prisma.orders_studnie_rel.findUnique({
                where: { id: docId },
                select: {
                    id: true,
                    userId: true,
                    offerStudnieId: true,
                    status: true,
                    data: true,
                    version: true,
                    pricelistVersionId: true
                }
            });
            // P0.1: PATCH wymaga prawa względem właściciela (404 aby nie zdradzać istnienia).
            if (!o || !canWriteDoc(authReq.user, o.userId)) {
                return res.status(404).json({ error: 'Zamówienie nie znalezione' });
            }

            // Twarda blokada: brak wiersza = stara sesja = przepusc (chroni 409).
            await assertDocLockForWrite(prisma, {
                docType: 'order_studnie',
                docId,
                user: { id: authReq.user?.id || '' }
            });

            const oldData = parseJsonField<Record<string, unknown>>(o.data, {});
            // P1 HIGH: optimistic concurrency — baseUpdatedAt nie jest danymi.
            const baseUpdatedAt =
                typeof req.body.baseUpdatedAt === 'string' ? req.body.baseUpdatedAt : undefined;
            const serverUpdatedAt = oldData['updatedAt'];
            if (
                baseUpdatedAt != null &&
                typeof serverUpdatedAt === 'string' &&
                serverUpdatedAt !== '' &&
                serverUpdatedAt !== baseUpdatedAt
            ) {
                return res.status(409).json({
                    error: 'Zamówienie zmieniono w międzyczasie',
                    code: 'BASE_CONFLICT',
                    serverVersion: o.version ?? 1,
                    serverOrder: {
                        id: o.id,
                        type: 'order',
                        userId: o.userId,
                        offerStudnieId: o.offerStudnieId,
                        status: o.status,
                        version: o.version ?? 1,
                        ...oldData
                    }
                });
            }
            const updatedData = { ...oldData, ...req.body };
            if (Object.prototype.hasOwnProperty.call(updatedData, 'lubricant')) {
                updatedData.lubricant = projectLubricantSnapshotWithPositionId(
                    updatedData.lubricant,
                    null
                );
            }
            const hasWellsUpdate = Object.prototype.hasOwnProperty.call(req.body, 'wells');
            const hasLubricantUpdate = Object.prototype.hasOwnProperty.call(req.body, 'lubricant');
            if (hasWellsUpdate && !Array.isArray(req.body.wells)) {
                return res.status(400).json({
                    error: 'wells musi być tablicą',
                    code: 'ORDER_POSITION_SUBITEM_INVALID'
                });
            }
            delete updatedData.id;
            delete updatedData.type;
            delete updatedData.userId;
            delete updatedData.offerStudnieId;
            delete updatedData.status;
            delete updatedData.createdAt;
            delete updatedData.baseUpdatedAt;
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
                        .json({ error: 'Brak uprawnień do zapisu dla tego użytkownika' });
                }
                newUserId = req.body.userId;
            }
            let productVersionId = o.pricelistVersionId;
            const linkedOffer = o.offerStudnieId
                ? await prisma.offers_studnie_rel.findUnique({
                      where: { id: o.offerStudnieId },
                      select: { data: true }
                  })
                : null;
            if (isEnabledLubricantSnapshot(updatedData.lubricant)) {
                const stamps = await loadOrderStamps('studnie', [o.offerStudnieId || '']);
                productVersionId = stampForOrder(stamps, o.offerStudnieId || '');
            }
            const lubricantValidation = await validateStudnieOrderLubricant(
                updatedData.lubricant,
                authReq.user?.role ?? null,
                oldData.lubricant,
                updatedData.wells,
                productVersionId,
                lubricantEnabledInOfferData(linkedOffer?.data) ?? false
            );
            if (!lubricantValidation.ok) {
                return res.status(lubricantValidation.status ?? 400).json({
                    error: lubricantValidation.error,
                    code: lubricantValidation.code
                });
            }
            let lubricantId: number | null = null;
            await prisma.$transaction(async (tx) => {
                const dataStr = JSON.stringify(stripRelationalStudnieFields(updatedData));
                if (patchVersion != null) {
                    // P0-D2: predykat wersji i pozycje są zapisywane atomowo.
                    const upd = await tx.orders_studnie_rel.updateMany({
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
                            serverVersion: o.version ?? 1,
                            serverOrder: {
                                id: o.id,
                                type: 'order',
                                userId: o.userId,
                                offerStudnieId: o.offerStudnieId,
                                status: o.status,
                                version: o.version ?? 1,
                                ...oldData
                            }
                        };
                    }
                } else {
                    await tx.orders_studnie_rel.update({
                        where: { id: docId },
                        data: {
                            status: newStatus,
                            userId: newUserId,
                            data: dataStr,
                            version: { increment: 1 }
                        }
                    });
                }
                if (hasWellsUpdate && Array.isArray(updatedData['wells'])) {
                    updatedData['wells'] = await syncOrderPositionIds(tx, {
                        kind: 'studnie',
                        orderId: docId,
                        positions: updatedData['wells'],
                        identityField: 'id'
                    });
                }
                lubricantId = await syncLubricantOrderPositionId(tx, {
                    kind: 'studnie',
                    orderId: docId,
                    enabled: isEnabledLubricantSnapshot(updatedData['lubricant'])
                });
                if (Object.prototype.hasOwnProperty.call(updatedData, 'lubricant')) {
                    updatedData['lubricant'] = projectLubricantSnapshotWithPositionId(
                        updatedData['lubricant'],
                        lubricantId
                    );
                }
                await tx.orders_studnie_rel.update({
                    where: { id: docId },
                    data: { data: JSON.stringify(stripRelationalStudnieFields(updatedData)) }
                });
            });

            logAudit('order', docId, authReq.user?.id || '', 'update', updatedData, oldData);

            searchCache.invalidateAll();
            // P2: serwer źródłem prawdy dla version — klient przyjmuje zwróconą
            // wartość zamiast optymistycznego +1 (rozjazd przy retry/legacy).
            res.json({
                ok: true,
                version: (o.version ?? 1) + 1,
                updatedAt:
                    typeof updatedData['updatedAt'] === 'string'
                        ? (updatedData['updatedAt'] as string)
                        : undefined,
                positionIdsByOrder:
                    hasWellsUpdate || hasLubricantUpdate
                        ? [
                              {
                                  id: docId,
                                  positions:
                                      hasWellsUpdate && Array.isArray(updatedData['wells'])
                                          ? (
                                                updatedData['wells'] as Array<
                                                    Record<string, unknown>
                                                >
                                            ).map((well) => ({
                                                key: String(well['id'] ?? ''),
                                                ID_PZK: Number(well['ID_PZK'])
                                            }))
                                          : [],
                                  ...(lubricantId !== null ? { lubricantID_PZK: lubricantId } : {})
                              }
                          ]
                        : []
            });
        } catch (e: unknown) {
            if (e instanceof OrderPositionIdentityError) {
                return res.status(409).json({ error: e.message, code: 'ORDER_POSITION_IDENTITY' });
            }
            if (e instanceof OrderPositionSubitemError) {
                return res.status(400).json({
                    error: e.message,
                    code: 'ORDER_POSITION_SUBITEM_INVALID'
                });
            }
            if ((e as { code?: string }).code === 'VERSION_CONFLICT') {
                return res.status(409).json({
                    error: 'Zamówienie zmieniono w międzyczasie',
                    code: 'VERSION_CONFLICT',
                    serverVersion: (e as { serverVersion?: number }).serverVersion,
                    serverOrder: (e as { serverOrder?: unknown }).serverOrder
                });
            }
            if (mapDocLockConflict(res, e)) return;
            if (mapPrismaError(res, e)) return;
            const message = e instanceof Error ? e.message : 'Unknown error';
            logger.error('StudnieOrders', 'Błąd serwera', message);
            res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
        }
    }
);

router.delete('/:id', requireAuth, writeOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;

        const existing = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true, offerStudnieId: true, data: true }
        });
        if (!existing) return res.json({ ok: true });
        if (!canDeleteDoc(authReq.user, existing.userId)) {
            return res.status(403).json({ error: 'Brak uprawnień do usunięcia tego zamówienia' });
        }

        const oldData = parseJsonField<Record<string, unknown>>(existing.data, {});
        const offerId =
            existing.offerStudnieId || (typeof oldData.offerId === 'string' ? oldData.offerId : '');

        const poCount = await countProductionOrdersForOrder(docId, offerId);
        if (poCount > 0) {
            return res.status(403).json({
                error: 'Nie można usunąć zamówienia — ma przypisane zlecenia produkcyjne. Usuń najpierw zlecenia w zakładce „Zlecenia produkcyjne”.'
            });
        }

        logAudit('order', docId, authReq.user?.id || '', 'delete', null, oldData);

        // P0-E: guard + kasowanie w JEDNEJ transakcji (koniec TOCTOU guard-then-delete).
        try {
            await prisma.$transaction(async (tx) => {
                const poCount = await countProductionOrdersForOrder(docId, offerId, tx);
                if (poCount > 0) {
                    throw {
                        status: 403,
                        message:
                            'Nie można usunąć zamówienia — ma przypisane zlecenia produkcyjne. Usuń najpierw zlecenia w zakładce „Zlecenia produkcyjne”.'
                    };
                }
                if (authReq.user?.role === 'admin') {
                    await tx.$executeRaw`DELETE FROM orders_studnie_rel WHERE id = ${docId}`;
                } else {
                    await tx.orders_studnie_rel.deleteMany({
                        where: { id: docId, userId: authReq.user?.id }
                    });
                }
                // P1-E: shares w tej samej tx (koniec okna crash→sierota).
                try {
                    await tx.document_shares.deleteMany({
                        where: { documentType: 'order_studnie', documentId: docId }
                    });
                } catch (e: unknown) {
                    logger.warn(
                        'StudnieOrders',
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
        searchCache.invalidateAll();
        res.json({ ok: true });
    } catch (e: unknown) {
        if (mapPrismaError(res, e)) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('StudnieOrders', 'Błąd serwera', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

export default router;
