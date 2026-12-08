import request from 'supertest';
import express from 'express';
import ruryOrdersRouter from '../../src/routes/orders/ruryOrders.crud';
import prisma from '../../src/prismaClient';
import { allocateOrderPositionIds, IdPzkAllocatorError } from '../../src/services/idPzkAllocator';
import { getNumberingYear } from '../../src/utils/numberingYear';

const mockUser: any = { id: 'user-id', role: 'user', subUsers: [] };

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...mockUser };
        next();
    }
}));

jest.mock('../../src/services/auditService', () => ({
    logAudit: jest.fn()
}));

jest.mock('../../src/utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

jest.mock('../../src/services/idPzkAllocator', () => ({
    allocateOrderPositionIds: jest.fn(async (count: number) =>
        Array.from({ length: count }, (_value, index) => BigInt(123 + index))
    ),
    IdPzkAllocatorError: class IdPzkAllocatorError extends Error {}
}));

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        users: {
            findUnique: jest.fn()
        },
        order_global_counters: {
            findUnique: jest.fn(),
            upsert: jest.fn()
        },
        orders_rury_rel: {
            findUnique: jest.fn(),
            upsert: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
            updateMany: jest.fn(),
            deleteMany: jest.fn(),
            findMany: jest.fn()
        },
        pricelistItemRury: { findMany: jest.fn() },
        order_positions: {
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            deleteMany: jest.fn()
        },
        rury_order_positions: { create: jest.fn() },
        studnie_order_positions: { create: jest.fn() },
        lubricant_order_positions: { create: jest.fn() },
        offers_rel: {
            findUnique: jest.fn(),
            findMany: jest.fn()
        },
        document_shares: { findFirst: jest.fn() },
        $queryRaw: jest.fn(),
        $executeRaw: jest.fn().mockResolvedValue(1),
        $executeRawUnsafe: jest.fn().mockResolvedValue(1),
        // P0-C/D2: PUT batch działa w $transaction — tx deleguje do mocków.
        $transaction: jest.fn()
    },
    Prisma: {
        empty: '',
        sql: (strings: any, ...values: any[]): string => String.raw({ raw: strings }, ...values),
        join: (values: any[]): string => values.join(', ')
    }
}));

const mockOrder = {
    id: 'or-1',
    userId: 'user-id',
    offerId: 'off-1',
    status: 'new',
    createdAt: new Date().toISOString(),
    data: JSON.stringify({ clientName: 'Testowy klient', totalPrice: 250 })
};

function mockPositionDelegates(): void {
    (prisma.order_positions.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.order_positions.create as jest.Mock).mockResolvedValue({ idPzk: 123n });
    (prisma.order_positions.update as jest.Mock).mockResolvedValue({});
    (prisma.order_positions.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.rury_order_positions.create as jest.Mock).mockResolvedValue({});
    (prisma.studnie_order_positions.create as jest.Mock).mockResolvedValue({});
    (prisma.lubricant_order_positions.create as jest.Mock).mockResolvedValue({});
}

function mockPositionIdAllocator(): void {
    let nextId = 123n;
    (allocateOrderPositionIds as jest.Mock).mockImplementation(async (count: number) => {
        const ids = Array.from({ length: count }, () => nextId++);
        return ids;
    });
}

function createApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/orders-rury', ruryOrdersRouter);
    return app;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockUser.id = 'user-id';
    mockUser.role = 'user';
    mockUser.subUsers = [];
    // P1.2: wierny domyśl Prisma po resecie (updateMany zawsze zwraca {count}).
    (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.offers_rel.findUnique as jest.Mock).mockResolvedValue({
        id: 'off-1',
        userId: 'user-id'
    });
    (prisma.offers_rel.findMany as jest.Mock).mockResolvedValue([
        { id: 'off-1', pricelistVersionId: null }
    ]);
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: any) => fn(prisma));
    mockPositionDelegates();
    mockPositionIdAllocator();
});

describe('Rury Orders CRUD', () => {
    let app: express.Application;

    beforeEach(() => {
        jest.resetAllMocks();
        mockUser.id = 'user-id';
        mockUser.role = 'user';
        mockUser.subUsers = [];
        // P1.2: wierny domyśl Prisma po resecie (updateMany zawsze zwraca {count}).
        (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
        (prisma.offers_rel.findUnique as jest.Mock).mockResolvedValue({
            id: 'off-1',
            userId: 'user-id'
        });
        (prisma.offers_rel.findMany as jest.Mock).mockResolvedValue([
            { id: 'off-1', pricelistVersionId: null }
        ]);
        (prisma.$transaction as jest.Mock).mockImplementation(async (fn: any) => fn(prisma));
        mockPositionDelegates();
        mockPositionIdAllocator();
        app = createApp();
    });

    describe('POST /claim-rury-number/:userId', () => {
        it('blokuje claim numeru cudzego użytkownika (P0.2)', async () => {
            (prisma.users.findUnique as jest.Mock).mockResolvedValue({
                id: 'other-user',
                symbol: 'CD'
            });
            (prisma.order_global_counters.upsert as jest.Mock).mockResolvedValue({
                lastNumber: 3
            });
            const res = await request(app)
                .post('/api/orders-rury/claim-rury-number/other-user')
                .set('x-user-id', 'user-id');
            expect(res.statusCode).toBe(403);
            expect(prisma.order_global_counters.upsert).not.toHaveBeenCalled();
        });

        it('zwraca 404 gdy użytkownik nie istnieje', async () => {
            mockUser.id = 'admin-id';
            mockUser.role = 'admin';
            const app2 = createApp();
            (prisma.users.findUnique as jest.Mock).mockResolvedValue(null);

            const res = await request(app2)
                .post('/api/orders-rury/claim-rury-number/nonexistent')
                .set('x-user-id', 'admin-id');
            expect(res.statusCode).toBe(404);
        });

        it('zwraca sformatowany numer i inkrementuje licznik', async () => {
            mockUser.id = 'admin-id';
            mockUser.role = 'admin';
            const app2 = createApp();
            (prisma.users.findUnique as jest.Mock).mockResolvedValue({
                id: 'user-id',
                symbol: 'AB'
            });
            (prisma.order_global_counters.upsert as jest.Mock).mockResolvedValue({
                lastNumber: 5
            });

            const res = await request(app2)
                .post('/api/orders-rury/claim-rury-number/user-id')
                .set('x-user-id', 'admin-id');

            expect(res.statusCode).toBe(200);
            const year = getNumberingYear();
            expect(res.body.number).toBe(`ZK/00005/${year}`);
            expect(res.body.nextSeq).toBe(5);
        });

        it('używa atomowego increment zamiast read-then-write (A-04)', async () => {
            mockUser.id = 'admin-id';
            mockUser.role = 'admin';
            const app2 = createApp();
            (prisma.users.findUnique as jest.Mock).mockResolvedValue({
                id: 'user-id',
                symbol: 'AB'
            });
            (prisma.order_global_counters.upsert as jest.Mock).mockResolvedValue({
                lastNumber: 7
            });

            await request(app2)
                .post('/api/orders-rury/claim-rury-number/user-id')
                .set('x-user-id', 'admin-id');

            const upsertCall = (prisma.order_global_counters.upsert as jest.Mock).mock.calls[0][0];
            expect(upsertCall.where.year_kind.kind).toBe('ZK');
            expect(upsertCall.create.lastNumber).toBe(1);
            expect(upsertCall.update.lastNumber).toEqual({ increment: 1 });
            /* A-04: brak osobnym findUnique (read-then-write) przy claim numeru */
            expect(prisma.order_global_counters.findUnique).not.toHaveBeenCalled();
        });
    });

    describe('GET /:id', () => {
        it('zwraca 200 i pełne zamówienie dla właściciela', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(mockOrder);

            const res = await request(app).get('/api/orders-rury/or-1');
            expect(res.statusCode).toBe(200);
            expect(res.body.data.id).toBe('or-1');
            expect(res.body.data.clientName).toBe('Testowy klient');
            expect(res.body.data.totalPrice).toBe(250);
        });

        it('zwraca 404 dla cudzego zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                ...mockOrder,
                userId: 'other-user'
            });

            const res = await request(app).get('/api/orders-rury/or-1');
            expect(res.statusCode).toBe(404);
        });

        it('zwraca 404 dla nieistniejącego zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(null);
            const res = await request(app).get('/api/orders-rury/nope');
            expect(res.statusCode).toBe(404);
        });
    });

    describe('PUT /', () => {
        it('tworzy nowe zamówienie (upsert create)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.orders_rury_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({
                    data: [
                        {
                            id: 'or-new',
                            offerId: 'off-1',
                            status: 'new',
                            clientName: 'Nowy klient'
                        }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
            expect(prisma.orders_rury_rel.create).toHaveBeenCalled();
        });

        it('zachowuje uid pozycji rur w zapisanym payloadzie zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.orders_rury_rel.create as jest.Mock).mockResolvedValue({});
            const items = [{ uid: 'rur-source-uid-1', productId: 'product-1', quantity: 3 }];

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'or-uid', offerId: 'off-1', items }] });

            expect(res.statusCode).toBe(200);
            expect(res.body.positionIdsByOrder).toEqual([
                { id: 'or-uid', positions: [{ key: 'rur-source-uid-1', ID_PZK: 123 }] }
            ]);
            expect(prisma.orders_rury_rel.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ data: JSON.stringify({ items }) })
                })
            );
        });

        it('fail-closed gdy alokator ID_PZK jest niedostępny', async () => {
            (allocateOrderPositionIds as jest.Mock).mockRejectedValue(
                new IdPzkAllocatorError('allocator unavailable')
            );

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({
                    data: [
                        {
                            id: 'or-no-allocator',
                            offerId: 'off-1',
                            items: [{ uid: 'pipe-1', productId: 'product-1' }]
                        }
                    ]
                });

            expect(res.statusCode).toBe(503);
            expect(res.body.code).toBe('ID_PZK_ALLOCATOR_UNAVAILABLE');
        });

        it('aktualizuje istniejące zamówienie właściciela', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                data: JSON.stringify({ clientName: 'Stary' })
            });
            (prisma.orders_rury_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'or-1', status: 'accepted', clientName: 'Nowy' }] });

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
        });

        it('zachowuje uid pozycji rur przy aktualizacji tego samego zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                data: JSON.stringify({ items: [{ uid: 'rur-stable-uid' }] })
            });
            const items = [{ uid: 'rur-stable-uid', productId: 'product-1', quantity: 4 }];

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'or-1', items }] });

            expect(res.statusCode).toBe(200);
            expect(prisma.orders_rury_rel.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ data: JSON.stringify({ items }) })
                })
            );
        });

        it('odrzuca powiązanie nowego zamówienia z cudzą nieudostępnioną ofertą', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.offers_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'offer-foreign',
                userId: 'other-user'
            });
            (prisma.offers_rel.findMany as jest.Mock).mockResolvedValue([
                { id: 'offer-foreign', pricelistVersionId: null }
            ]);
            (prisma.document_shares.findFirst as jest.Mock).mockResolvedValue(null);

            const res = await request(app)
                .put('/api/orders-rury')
                .send({ data: [{ id: 'order-foreign-link', offerId: 'offer-foreign' }] });

            expect(res.statusCode).toBe(403);
            expect(prisma.orders_rury_rel.create).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('blokuje edycję cudzego zamówienia (P0.1)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'other-user',
                data: '{}'
            });
            (prisma.orders_rury_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'or-1', status: 'accepted' }] });

            expect(res.statusCode).toBe(403);
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.create).not.toHaveBeenCalled();
        });

        it('blokuje zmianę opiekuna cudzego zamówienia (P0.1)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'other-user',
                data: '{}'
            });
            (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({
                    data: [{ id: 'or-1', userId: 'third-user', status: 'accepted', version: 1 }]
                });

            expect(res.statusCode).toBe(403);
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('stale version → 409 VERSION_CONFLICT (P0-D2)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                version: 2,
                data: '{}'
            });
            (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

            const res = await request(app)
                .put('/api/orders-rury')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'or-1', status: 'accepted', version: 1 }] });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(2);
        });
    });

    describe('GET /:id', () => {
        it('zwraca 404 dla cudzego zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'other-user',
                status: 'new',
                data: '{}'
            });

            const res = await request(app).get('/api/orders-rury/or-1');

            expect(res.statusCode).toBe(404);
        });

        it('zwraca 200 dla właściciela', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                data: JSON.stringify({ clientName: 'X' })
            });

            const res = await request(app).get('/api/orders-rury/or-1');

            expect(res.statusCode).toBe(200);
            expect(res.body.data.id).toBe('or-1');
        });

        it('pro może odczytać zamówienie sub-usera (200)', async () => {
            mockUser.id = 'pro-id';
            mockUser.role = 'pro';
            mockUser.subUsers = ['sub-user'];
            const app2 = createApp();
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'sub-user',
                status: 'new',
                data: JSON.stringify({ clientName: 'X' })
            });

            const res = await request(app2).get('/api/orders-rury/or-1');

            expect(res.statusCode).toBe(200);
        });

        it('pro NIE może odczytać zamówienia niepowiązanego użytkownika (404)', async () => {
            mockUser.id = 'pro-id';
            mockUser.role = 'pro';
            mockUser.subUsers = ['sub-user'];
            const app2 = createApp();
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'stranger',
                status: 'new',
                data: '{}'
            });

            const res = await request(app2).get('/api/orders-rury/or-1');

            expect(res.statusCode).toBe(404);
        });
    });

    describe('PATCH /:id', () => {
        it('odrzuca snapshot środka niezgodny z rurami zamówienia', async () => {
            const productId = 'RTB-0-10-25-K00';
            (prisma.offers_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'off-1',
                userId: 'user-id',
                data: JSON.stringify({ lubricant: { enabled: true } })
            });
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                offerId: 'off-1',
                pricelistVersionId: 'rury-v1',
                status: 'new',
                data: JSON.stringify({
                    items: [{ productId, quantity: 2, orderedQuantity: 2 }]
                })
            });
            (prisma.pricelistItemRury.findMany as jest.Mock).mockResolvedValue([
                { id: `rury-v1:${productId}`, category: 'Rury Betonowe' }
            ]);

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({
                    lubricant: {
                        enabled: true,
                        rawKg: 0,
                        packageKg: 5,
                        quantityKg: 0,
                        packageCount: 0,
                        priceNetto: 0,
                        manualOverride: false,
                        adminApproved: false,
                        connections: [],
                        rates: [],
                        version: {
                            id: 'lubricant-v1',
                            version: 'Lv1',
                            sha256: 'a'.repeat(64)
                        }
                    }
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('LUBRICANT_CONNECTIONS_MISMATCH');
            expect(prisma.orders_rury_rel.update).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('odrzuca wyłączenie środka aktywnego w powiązanej ofercie', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                offerId: 'off-1',
                status: 'new',
                data: JSON.stringify({ items: [] })
            });
            (prisma.offers_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'off-1',
                userId: 'user-id',
                data: JSON.stringify({ lubricant: { enabled: true } })
            });

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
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

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('LUBRICANT_OFFER_STATE_MISMATCH');
            expect(prisma.orders_rury_rel.update).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('aktualizuje status zamówienia', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                data: JSON.stringify({ clientName: 'X' })
            });
            (prisma.orders_rury_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ status: 'accepted' });

            expect(res.statusCode).toBe(200);
            expect(prisma.orders_rury_rel.update).toHaveBeenCalledWith({
                where: { id: 'or-1' },
                data: expect.objectContaining({ status: 'accepted' })
            });
            const persisted = JSON.parse(
                (prisma.orders_rury_rel.update as jest.Mock).mock.calls[0][0].data.data
            );
            expect(persisted).not.toHaveProperty('lubricant');
        });

        it('blokuje zmianę opiekuna na obcego bez prawa (P0.1)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                data: '{}'
            });
            (prisma.orders_rury_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ userId: 'someone-else' });

            expect(res.statusCode).toBe(403);
            expect(prisma.orders_rury_rel.update).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('blokuje zmianę opiekuna na obcego mimo starej wersji (P0.1 przed 409)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                version: 2,
                data: '{}'
            });
            (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ userId: 'someone-else', version: 1 });

            // P0.1: guard opiekuna przed predykatem wersji — brak prawa = 403.
            expect(res.statusCode).toBe(403);
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.update).not.toHaveBeenCalled();
        });

        it('blokuje PATCH na cudzym zamówieniu (P0.1)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'other-user',
                status: 'new',
                data: '{}'
            });
            (prisma.orders_rury_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ status: 'accepted' });

            // P0.1: PATCH maskuje brak prawa jako 404 (nie zdradza istnienia).
            expect(res.statusCode).toBe(404);
            expect(prisma.orders_rury_rel.update).not.toHaveBeenCalled();
            expect(prisma.orders_rury_rel.updateMany).not.toHaveBeenCalled();
        });

        it('stale version w PATCH → 409 VERSION_CONFLICT (P0-D2)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                version: 2,
                data: '{}'
            });
            (prisma.orders_rury_rel.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

            const res = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ status: 'accepted', version: 1 });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(2);
        });

        it('P1 lost-update: PATCH#1 v1 → 200, PATCH#2 v1 → 409, dane z #1 zachowane', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'or-1',
                userId: 'user-id',
                status: 'new',
                version: 1,
                data: JSON.stringify({ note: 'orig' })
            });
            let predicateCalls = 0;
            (prisma.orders_rury_rel.updateMany as jest.Mock).mockImplementation(
                async (args: any) => {
                    predicateCalls++;
                    return { count: predicateCalls === 1 && args.where.version === 1 ? 1 : 0 };
                }
            );

            const r1 = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ note: 'first', version: 1 });
            expect(r1.statusCode).toBe(200);
            const r2 = await request(app)
                .patch('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id')
                .send({ note: 'second', version: 1 });
            expect(r2.statusCode).toBe(409);
            expect(r2.body.code).toBe('VERSION_CONFLICT');
            const written = (prisma.orders_rury_rel.updateMany as jest.Mock).mock.calls;
            expect(written).toHaveLength(2);
            expect(JSON.parse(written[0][0].data.data).note).toBe('first');
            expect(prisma.orders_rury_rel.update).toHaveBeenCalledTimes(1);
        });
    });

    describe('DELETE /:id', () => {
        it('usuwa zamówienie przez admina (raw SQL)', async () => {
            mockUser.id = 'admin-id';
            mockUser.role = 'admin';
            const app2 = createApp();
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(mockOrder);

            const res = await request(app2)
                .delete('/api/orders-rury/or-1')
                .set('x-user-id', 'admin-id');

            expect(res.statusCode).toBe(200);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('usuwa własne zamówienie przez zwykłego użytkownika (deleteMany)', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(mockOrder);
            (prisma.orders_rury_rel.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .delete('/api/orders-rury/or-1')
                .set('x-user-id', 'user-id');

            expect(res.statusCode).toBe(200);
            expect(prisma.orders_rury_rel.deleteMany).toHaveBeenCalled();
            expect(prisma.$executeRaw).not.toHaveBeenCalled();
        });

        it('zwraca ok nawet gdy zamówienie nie istnieje', async () => {
            (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(null);

            const res = await request(app)
                .delete('/api/orders-rury/nope')
                .set('x-user-id', 'user-id');

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
        });
    });
});
