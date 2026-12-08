import request from 'supertest';
import express from 'express';
import studnieOrdersRouter from '../../src/routes/orders/studnieOrders.crud';
import prisma from '../../src/prismaClient';
import { logAudit } from '../../src/services/auditService';
import { validateLubricantOfferSnapshot } from '../../src/services/lubricant/offerSnapshot';
import { deriveStudnieLubricantConnections } from '../../src/services/lubricant/connections';

const mockedLogAudit = logAudit as unknown as jest.Mock;
const mockedAllocateOrderPositionIds = jest.requireMock('../../src/services/idPzkAllocator')
    .allocateOrderPositionIds as jest.Mock;

const mockUser: any = { id: 'user-id', role: 'user', subUsers: [] };

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...mockUser };
        next();
    }
}));

jest.mock('../../src/middleware/rateLimiters', () => ({
    WRITE_LIMITER: (_req: any, _res: any, next: any) => next()
}));

jest.mock('../../src/services/auditService', () => ({
    logAudit: jest.fn()
}));

jest.mock('../../src/services/lubricant/offerSnapshot', () => ({
    isEnabledLubricantSnapshot: (value: any) => value?.enabled === true,
    lubricantEnabledInOfferData: (data: unknown) => {
        try {
            const parsed = typeof data === 'string' ? JSON.parse(data) : data;
            return typeof parsed?.lubricant?.enabled === 'boolean'
                ? parsed.lubricant.enabled
                : null;
        } catch {
            return null;
        }
    },
    validateLubricantOfferSnapshot: jest.fn(
        async (
            value: any,
            _role: unknown,
            _previous: unknown,
            _connections: unknown,
            expectedEnabled: boolean | null
        ) => {
            if (expectedEnabled === true && value?.enabled !== true) {
                return {
                    ok: false,
                    status: 400,
                    code: 'LUBRICANT_OFFER_STATE_MISMATCH',
                    error: 'state mismatch'
                };
            }
            if (
                value?.enabled !== undefined &&
                expectedEnabled != null &&
                value.enabled !== expectedEnabled
            ) {
                return {
                    ok: false,
                    status: 400,
                    code: 'LUBRICANT_OFFER_STATE_MISMATCH',
                    error: 'state mismatch'
                };
            }
            return {
                ok: true,
                versionId: value?.enabled ? 'l-active-test' : null,
                snapshot: value ?? null
            };
        }
    )
}));

jest.mock('../../src/services/lubricant/connections', () => ({
    deriveStudnieLubricantConnections: jest.fn(async () => [
        { dn: '1000', connections: 2, sealTypeId: 'GSG' }
    ]),
    LubricantConnectionSourceError: class LubricantConnectionSourceError extends Error {}
}));

jest.mock('../../src/services/idPzkAllocator', () => ({
    allocateOrderPositionIds: jest.fn(async (count: number) =>
        Array.from({ length: count }, (_value, index) => BigInt(index + 1))
    ),
    IdPzkAllocatorError: class IdPzkAllocatorError extends Error {}
}));

jest.mock('../../src/utils/logger', () => ({
    logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

jest.mock('../../src/utils/searchCache', () => ({
    searchCache: { invalidateAll: jest.fn(), invalidateNamespace: jest.fn() }
}));

jest.mock('../../src/utils/docLocks', () => ({
    assertDocLockForWrite: jest.fn().mockResolvedValue(undefined),
    mapDocLockConflict: jest.fn().mockReturnValue(false)
}));

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        orders_studnie_rel: {
            findUnique: jest.fn(),
            upsert: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
            updateMany: jest.fn()
        },
        pricelistVersion: { findFirst: jest.fn() },
        settings: { findUnique: jest.fn() },
        order_positions: {
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            deleteMany: jest.fn()
        },
        studnie_order_positions: { create: jest.fn(), update: jest.fn() },
        lubricant_order_positions: { create: jest.fn() },
        studnie_order_position_configs: { deleteMany: jest.fn(), createMany: jest.fn() },
        studnie_order_position_transitions: { deleteMany: jest.fn(), createMany: jest.fn() },
        offers_studnie_rel: {
            findUnique: jest.fn(),
            findMany: jest.fn()
        },
        document_shares: { findFirst: jest.fn() },
        $queryRaw: jest.fn(),
        // P0-C/D2: PUT batch działa w $transaction — tx deleguje do mocków.
        $transaction: jest.fn()
    },
    Prisma: {
        ...jest.requireActual('../../generated/prisma-postgres/client').Prisma,
        empty: '',
        sql: (strings: any, ...values: any[]): string => String.raw({ raw: strings }, ...values),
        join: (values: any[]): string => values.join(', ')
    }
}));

const mockedPrisma = prisma as unknown as {
    orders_studnie_rel: {
        findUnique: jest.Mock;
        upsert: jest.Mock;
        update: jest.Mock;
        create: jest.Mock;
        updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
};

function createApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/orders-studnie', studnieOrdersRouter);
    return app;
}

beforeEach(() => {
    jest.resetAllMocks();
    let nextIdPzk = 1n;
    mockedAllocateOrderPositionIds.mockImplementation(async (count: number) =>
        Array.from({ length: count }, () => nextIdPzk++)
    );
    (prisma.pricelistVersion.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.settings.findUnique as jest.Mock).mockResolvedValue(null);
    (deriveStudnieLubricantConnections as jest.Mock).mockResolvedValue([
        { dn: '1000', connections: 2, sealTypeId: 'GSG' }
    ]);
    (prisma.order_positions.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.order_positions.create as jest.Mock).mockImplementation(async ({ data }: any) => ({
        idPzk: data.idPzk
    }));
    (prisma.order_positions.update as jest.Mock).mockResolvedValue({});
    (prisma.order_positions.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.studnie_order_positions.update as jest.Mock).mockResolvedValue({});
    (prisma.studnie_order_positions.create as jest.Mock).mockResolvedValue({});
    (prisma.lubricant_order_positions.create as jest.Mock).mockResolvedValue({});
    (prisma.studnie_order_position_configs.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.studnie_order_position_configs.createMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.studnie_order_position_transitions.deleteMany as jest.Mock).mockResolvedValue({
        count: 0
    });
    (prisma.studnie_order_position_transitions.createMany as jest.Mock).mockResolvedValue({
        count: 0
    });
    // P1.2: wierny domyśl Prisma po resecie (updateMany zawsze zwraca {count}).
    mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 1 });
    (prisma.offers_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
        id: 'offer-1',
        userId: 'user-id'
    });
    (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
        { id: 'offer-1', pricelistVersionId: 'v-offer-test' }
    ]);
    (validateLubricantOfferSnapshot as jest.Mock).mockImplementation(
        async (
            value: any,
            _role: unknown,
            _previous: unknown,
            _connections: unknown,
            expectedEnabled: boolean | null
        ) => {
            if (expectedEnabled === true && value?.enabled !== true) {
                return {
                    ok: false,
                    status: 400,
                    code: 'LUBRICANT_OFFER_STATE_MISMATCH',
                    error: 'state mismatch'
                };
            }
            if (
                value?.enabled !== undefined &&
                expectedEnabled != null &&
                value.enabled !== expectedEnabled
            ) {
                return {
                    ok: false,
                    status: 400,
                    code: 'LUBRICANT_OFFER_STATE_MISMATCH',
                    error: 'state mismatch'
                };
            }
            return {
                ok: true,
                versionId: value?.enabled ? 'l-active-test' : null,
                snapshot: value ?? null
            };
        }
    );
    mockedPrisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));
});

describe('P1 HIGH — single-order save + optimistic concurrency', () => {
    test('PUT waliduje snapshot środka względem uszczelek z wells i pieczątki oferty', async () => {
        const wells = [{ id: 'well-1', dn: 1000, connections: 99 }];
        const lubricant = {
            enabled: true,
            ID_PZK: 999,
            connections: [{ dn: 1000, connections: 99 }]
        };
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        (prisma.offers_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'offer-1',
            userId: 'user-id',
            data: JSON.stringify({ lubricant: { enabled: true } })
        });

        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({
                data: [
                    {
                        id: 'o-lubricant',
                        offerStudnieId: 'offer-1',
                        wells,
                        lubricant
                    }
                ]
            });

        expect(res.status).toBe(200);
        expect(deriveStudnieLubricantConnections).toHaveBeenCalledWith(wells, 'v-offer-test');
        expect(validateLubricantOfferSnapshot).toHaveBeenCalledWith(
            expect.not.objectContaining({ ID_PZK: 999 }),
            'user',
            undefined,
            [{ dn: '1000', connections: 2, sealTypeId: 'GSG' }],
            true
        );
        expect(res.body.positionIdsByOrder[0].lubricantID_PZK).toBe(2);
        expect(prisma.lubricant_order_positions.create).toHaveBeenCalledWith({
            data: { idPzk: 2n, kind: 'lubricant' }
        });
        const createArgs = (prisma.orders_studnie_rel.create as jest.Mock).mock.calls[0][0];
        expect(JSON.parse(createArgs.data.data).lubricant).not.toHaveProperty('ID_PZK');
    });

    test('PATCH waliduje snapshot względem wells zamówienia i cennika powiązanej oferty', async () => {
        const wells = [{ id: 'well-existing', dn: 1000 }];
        const lubricant = { enabled: true, connections: [{ dn: 1000, connections: 99 }] };
        (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'o-patch-lubricant',
            userId: 'user-id',
            offerStudnieId: 'offer-1',
            status: 'new',
            version: 1,
            pricelistVersionId: 'v-stale-order-stamp',
            data: JSON.stringify({ wells })
        });
        (prisma.offers_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'offer-1',
            userId: 'user-id',
            data: JSON.stringify({ lubricant: { enabled: true } })
        });

        const res = await request(createApp())
            .patch('/api/orders-studnie/o-patch-lubricant')
            .send({ lubricant });

        expect(res.status).toBe(200);
        expect(deriveStudnieLubricantConnections).toHaveBeenCalledWith(wells, 'v-offer-test');
        expect(validateLubricantOfferSnapshot).toHaveBeenCalledWith(
            lubricant,
            'user',
            undefined,
            [{ dn: '1000', connections: 2, sealTypeId: 'GSG' }],
            true
        );
    });

    test('PATCH odrzuca wyłączenie środka aktywnego w powiązanej ofercie', async () => {
        (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'o-disable-lubricant',
            userId: 'user-id',
            offerStudnieId: 'offer-1',
            status: 'new',
            version: 1,
            data: JSON.stringify({ wells: [] })
        });
        (prisma.offers_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'offer-1',
            userId: 'user-id',
            data: JSON.stringify({ lubricant: { enabled: true } })
        });

        const res = await request(createApp())
            .patch('/api/orders-studnie/o-disable-lubricant')
            .send({
                lubricant: {
                    enabled: false,
                    rawKg: 0,
                    quantityKg: 0,
                    packageKg: 5,
                    packageCount: 0,
                    priceNetto: 0,
                    manualOverride: false,
                    adminApproved: false,
                    connections: [],
                    rates: [],
                    version: null
                }
            });

        expect(validateLubricantOfferSnapshot).toHaveBeenCalledWith(
            expect.objectContaining({ enabled: false }),
            'user',
            undefined,
            undefined,
            true
        );
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('LUBRICANT_OFFER_STATE_MISMATCH');
    });

    test('PUT create reserves IDs for a large well list in one batch', async () => {
        const wells = Array.from({ length: 1038 }, (_value, index) => ({
            id: `well-${index + 1}`
        }));
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o-bulk', wells, updatedAt: 't1' }] });

        expect(res.status).toBe(200);
        expect(mockedAllocateOrderPositionIds).toHaveBeenCalledTimes(1);
        expect(mockedAllocateOrderPositionIds).toHaveBeenCalledWith(1038);
        expect(res.body.positionIdsByOrder[0].positions).toHaveLength(1038);
    });

    test('PUT create (brak rekordu) przechodzi bez baseUpdatedAt', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o-new', wells: [{ id: 'well-1' }], updatedAt: 't1' }] });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, version: 1, updatedAt: 't1' });
        expect(res.body.positionIdsByOrder).toEqual([
            { id: 'o-new', positions: [{ key: 'well-1', ID_PZK: expect.any(Number) }] }
        ]);
        expect(Number.isSafeInteger(res.body.positionIdsByOrder[0].positions[0].ID_PZK)).toBe(true);
        expect(mockedPrisma.orders_studnie_rel.create).toHaveBeenCalledTimes(1);
    });

    test('PUT odrzuca powiązanie nowego zamówienia z cudzą nieudostępnioną ofertą', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        (prisma.offers_studnie_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'offer-foreign',
            userId: 'other-user'
        });
        (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
            { id: 'offer-foreign', pricelistVersionId: null }
        ]);
        (prisma.document_shares.findFirst as jest.Mock).mockResolvedValue(null);

        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({
                data: [{ id: 'order-foreign-link', offerStudnieId: 'offer-foreign', wells: [] }]
            });

        expect(res.statusCode).toBe(403);
        expect(mockedPrisma.orders_studnie_rel.create).not.toHaveBeenCalled();
        expect(mockedPrisma.orders_studnie_rel.updateMany).not.toHaveBeenCalled();
    });

    test('PUT single ze zgodnym baseUpdatedAt przechodzi', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t' }),
            userId: 'user-id'
        });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], updatedAt: 'srv-t' }], baseUpdatedAt: 'srv-t' });
        expect(res.status).toBe(200);
    });

    test('PUT single z niezgodnym baseUpdatedAt → 409 + serverOrder', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] }),
            userId: 'user-id'
        });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], updatedAt: 'old-t' }], baseUpdatedAt: 'old-t' });
        expect(res.status).toBe(409);
        expect(res.body.serverOrder.updatedAt).toBe('srv-t');
        expect(mockedPrisma.orders_studnie_rel.create).not.toHaveBeenCalled();
        expect(mockedPrisma.orders_studnie_rel.updateMany).not.toHaveBeenCalled();
    });

    test('PUT ze stalą version → 409 VERSION_CONFLICT (P0-D2)', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t' }),
            userId: 'user-id',
            version: 2
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 0 });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], version: 1 }] });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('VERSION_CONFLICT');
        expect(res.body.serverVersion).toBe(2);
    });

    test('PUT ze zgodną version → zapis + bump (P0-D2)', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t' }),
            userId: 'user-id',
            version: 1
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 1 });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], version: 1 }] });
        expect(res.status).toBe(200);
        expect(mockedPrisma.orders_studnie_rel.updateMany).toHaveBeenCalledWith({
            where: { id: 'o1', version: 1 },
            data: expect.objectContaining({ version: { increment: 1 } })
        });
    });

    test('blokuje PUT cudzego ze zmianą opiekuna (P0.1)', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t' }),
            userId: 'other-user',
            version: 1
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 1 });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', userId: 'third-user', wells: [], version: 1 }] });
        expect(res.status).toBe(403);
        expect(mockedPrisma.orders_studnie_rel.updateMany).not.toHaveBeenCalled();
        expect(mockedPrisma.orders_studnie_rel.create).not.toHaveBeenCalled();
    });

    test('blokuje PUT cudzego bez userId (P0.1)', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t' }),
            userId: 'other-user',
            version: 1
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 1 });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], version: 1 }] });
        expect(res.status).toBe(403);
        expect(mockedPrisma.orders_studnie_rel.updateMany).not.toHaveBeenCalled();
        expect(mockedPrisma.orders_studnie_rel.create).not.toHaveBeenCalled();
    });

    test('PATCH ze zgodnym baseUpdatedAt scala i NIE zapisuje baseUpdatedAt', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            version: 3,
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [] })
        });
        const res = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [{ id: 'w1' }], updatedAt: 'new-t', baseUpdatedAt: 'srv-t' });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, version: 4, updatedAt: 'new-t' });
        const savedData = JSON.parse(
            mockedPrisma.orders_studnie_rel.update.mock.calls[0][0].data.data
        );
        expect(savedData).not.toHaveProperty('baseUpdatedAt');
        expect(savedData.wells).toEqual([{ id: 'w1' }]);
    });

    test('PATCH z niezgodnym baseUpdatedAt → 409 + serverOrder', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] })
        });
        const res = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [], updatedAt: 'old-t', baseUpdatedAt: 'old-t' });
        expect(res.status).toBe(409);
        expect(res.body.serverOrder.wells).toEqual([{ id: 'w1' }]);
        expect(mockedPrisma.orders_studnie_rel.update).not.toHaveBeenCalled();
    });

    test('P1-409: PATCH base-mismatch niesie version w serverOrder', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            version: 5,
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] })
        });
        const res = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [], updatedAt: 'old-t', baseUpdatedAt: 'old-t' });
        expect(res.status).toBe(409);
        expect(res.body.serverOrder.version).toBe(5);
        expect(res.body.serverVersion).toBe(5);
    });

    test('P1-409: PATCH version-conflict niesie version w serverOrder', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            version: 7,
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] })
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 0 });
        const res = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [], updatedAt: 't2', version: 6, baseUpdatedAt: 'srv-t' });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('VERSION_CONFLICT');
        expect(res.body.serverOrder.version).toBe(7);
        expect(res.body.serverVersion).toBe(7);
    });

    test('P1-409: retry z version z serwera → 200 (brak pętli konfliktu)', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            version: 7,
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] })
        });
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 0 });
        const conflict = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [], updatedAt: 't2', version: 6, baseUpdatedAt: 'srv-t' });
        expect(conflict.status).toBe(409);
        const serverVersion = conflict.body.serverOrder.version;
        expect(serverVersion).toBe(7);
        mockedPrisma.orders_studnie_rel.updateMany.mockResolvedValue({ count: 1 });
        const retry = await request(createApp())
            .patch('/api/orders-studnie/o1')
            .send({ wells: [], updatedAt: 't3', version: serverVersion, baseUpdatedAt: 'srv-t' });
        expect(retry.status).toBe(200);
    });

    test('P1-409: PUT single base-mismatch niesie version w serverOrder', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w1' }] }),
            userId: 'user-id',
            version: 4
        });
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({ data: [{ id: 'o1', wells: [], updatedAt: 'old-t' }], baseUpdatedAt: 'old-t' });
        expect(res.status).toBe(409);
        expect(res.body.serverOrder.version).toBe(4);
        expect(res.body.serverVersion).toBe(4);
    });

    test('P1 lost-update: PATCH#1 v1 → 200, PATCH#2 v1 → 409, dane z #1 zachowane', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue({
            id: 'o1',
            userId: 'user-id',
            status: 'new',
            version: 1,
            data: JSON.stringify({ updatedAt: 'srv-t', wells: [{ id: 'w0' }] })
        });
        let predicateCalls = 0;
        mockedPrisma.orders_studnie_rel.updateMany.mockImplementation(async (args: any) => {
            predicateCalls++;
            // Serwerowy licznik: tylko pierwsze trafienie v1 przechodzi.
            return { count: predicateCalls === 1 && args.where.version === 1 ? 1 : 0 };
        });
        const body1 = {
            wells: [{ id: 'w1' }],
            updatedAt: 't1',
            version: 1,
            baseUpdatedAt: 'srv-t'
        };
        const r1 = await request(createApp()).patch('/api/orders-studnie/o1').send(body1);
        expect(r1.status).toBe(200);
        const body2 = {
            wells: [{ id: 'w2' }],
            updatedAt: 't2',
            version: 1,
            baseUpdatedAt: 'srv-t'
        };
        const r2 = await request(createApp()).patch('/api/orders-studnie/o1').send(body2);
        expect(r2.status).toBe(409);
        expect(r2.body.code).toBe('VERSION_CONFLICT');
        // Drugi zapis nie przeszedł: dane = po PATCH#1, ślepy update nie wołany.
        const written = mockedPrisma.orders_studnie_rel.updateMany.mock.calls;
        expect(written).toHaveLength(2);
        expect(JSON.parse(written[0][0].data.data).wells).toEqual([{ id: 'w1' }]);
        expect(mockedPrisma.orders_studnie_rel.update).toHaveBeenCalledTimes(1);
    });

    test('PUT create loguje SLIM audit (bez wells) a upsert zapisuje pełne dane', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        const wells = [
            { id: 'w1', config: [{ productId: 'p1', quantity: 2 }] },
            { id: 'w2', config: [{ productId: 'p2', quantity: 1 }] }
        ];
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({
                data: [
                    {
                        id: 'o-big',
                        offerId: 'offer-1',
                        offerNumber: 'OS/1',
                        orderNumber: 'SYM/ZS/1/2026',
                        clientName: 'Klient',
                        totalNetto: 100,
                        totalBrutto: 123,
                        totalWeight: 50,
                        kartaBudowy: { foo: 'bar' },
                        wells,
                        updatedAt: 't1'
                    }
                ]
            });
        expect(res.status).toBe(200);
        // Pozycje i ich konfiguracje są przechowywane relacyjnie, a JSON zachowuje identyfikatory.
        const savedData = JSON.parse(
            mockedPrisma.orders_studnie_rel.create.mock.calls[0][0].data.data
        );
        expect(savedData.wells).toEqual([{ id: 'w1' }, { id: 'w2' }]);
        const configWrites = (
            prisma.studnie_order_position_configs.createMany as jest.Mock
        ).mock.calls.map(([args]) => args.data[0]);
        expect(configWrites).toHaveLength(2);
        expect(configWrites[0]).toMatchObject({
            idPzk: 1n,
            ordinal: 0,
            productId: 'p1',
            fieldPresence: ['productId', 'quantity']
        });
        expect(configWrites[1]).toMatchObject({
            idPzk: 2n,
            ordinal: 0,
            productId: 'p2',
            fieldPresence: ['productId', 'quantity']
        });
        expect(configWrites[0].quantity.toString()).toBe('2');
        expect(configWrites[1].quantity.toString()).toBe('1');
        // audit slim: brak wells, metadane + hash
        expect(mockedLogAudit).toHaveBeenCalledTimes(1);
        const auditArgs = mockedLogAudit.mock.calls[0];
        expect(auditArgs[0]).toBe('order');
        expect(auditArgs[3]).toBe('create');
        const auditData = auditArgs[4];
        expect(auditData).not.toHaveProperty('wells');
        expect(auditData).toMatchObject({
            _slimAudit: true,
            id: 'o-big',
            offerId: 'offer-1',
            orderNumber: 'SYM/ZS/1/2026',
            clientName: 'Klient',
            wellsCount: 2,
            totalNetto: 100,
            totalBrutto: 123,
            totalWeight: 50,
            kartaBudowy: true
        });
        expect(auditData.wellsHash).toMatch(/^[0-9a-f]{64}$/);
        expect(JSON.stringify(auditData).length).toBeLessThan(2048);
    });

    test('wellsHash deterministyczny — niezależny od kolejności kluczy', async () => {
        mockedPrisma.orders_studnie_rel.findUnique.mockResolvedValue(null);
        const wells = (swap: boolean) => {
            const w = swap
                ? { config: [{ quantity: 2, productId: 'p1' }], id: 'w1' }
                : { id: 'w1', config: [{ productId: 'p1', quantity: 2 }] };
            return [w];
        };
        const send = (id: string, w: unknown[]) =>
            request(createApp())
                .put('/api/orders-studnie')
                .send({ data: [{ id, offerId: 'offer-1', wells: w, updatedAt: 't1' }] });
        await send('o-h1', wells(false));
        const hash1 = mockedLogAudit.mock.calls[0][3].wellsHash;
        mockedLogAudit.mockClear();
        await send('o-h2', wells(true));
        const hash2 = mockedLogAudit.mock.calls[0][3].wellsHash;
        expect(hash1).toBe(hash2);
    });
});
