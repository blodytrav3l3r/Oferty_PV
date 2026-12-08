/**
 * Pieczątka cennika w odpowiedziach zamówień (kolumna, nie blob — P0-D2).
 * GET detail + GET lista: rury i studnie. Wzorzec mocków:
 * tests/orders/ruryOrders.crud.test.ts (inline, bez referencji zewnętrznych).
 */
import request from 'supertest';
import express from 'express';
import ruryOrdersRouter from '../../src/routes/orders/ruryOrders.crud';
import studnieOrdersRouter from '../../src/routes/orders/studnieOrders.crud';
import prisma from '../../src/prismaClient';

const mockUser: any = { id: 'user-id', role: 'user', subUsers: [] };

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { id: 'user-id', role: 'user', subUsers: [] };
        next();
    }
}));

jest.mock('../../src/services/auditService', () => ({
    logAudit: jest.fn()
}));

jest.mock('../../src/utils/logger', () => ({
    logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

jest.mock('../../src/utils/docLocks', () => ({
    assertDocLockForWrite: jest.fn().mockResolvedValue(undefined),
    mapDocLockConflict: jest.fn().mockReturnValue(false)
}));

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        users: { findUnique: jest.fn() },
        orders_rury_rel: {
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn()
        },
        orders_studnie_rel: {
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn()
        },
        offers_rel: {
            findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
                id: where.id,
                userId: 'user-id',
                pricelistVersionId: 'v-offer'
            })),
            findMany: jest.fn(async () => [])
        },
        offers_studnie_rel: {
            findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
                id: where.id,
                userId: 'user-id',
                pricelistVersionId: 'v-s'
            })),
            findMany: jest.fn(async () => [])
        },
        document_shares: {
            findFirst: jest.fn(async () => null),
            deleteMany: jest.fn(async () => ({ count: 0 }))
        },
        // resolveActive (pin + data) dla zamówień bez powiązanej oferty.
        pricelistVersion: { findFirst: jest.fn(async () => null) },
        settings: { findUnique: jest.fn(async () => null) },
        order_positions: { findMany: jest.fn(async () => []) },
        $queryRaw: jest.fn(),
        $transaction: jest.fn()
    },
    Prisma: {
        empty: '',
        sql: (strings: any, ...values: any[]): string => String.raw({ raw: strings }, ...values),
        join: (values: any[]): string => values.join(', ')
    }
}));

function createApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/orders-rury', ruryOrdersRouter);
    app.use('/api/orders-studnie', studnieOrdersRouter);
    return app;
}

beforeEach(() => {
    jest.resetAllMocks();
    (prisma.order_positions.findMany as jest.Mock).mockResolvedValue([]);
    mockUser.id = 'user-id';
    mockUser.role = 'user';
    mockUser.subUsers = [];
    (prisma.offers_rel.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.offers_rel.findUnique as jest.Mock).mockImplementation(async ({ where }: any) => ({
        id: where.id,
        userId: mockUser.id,
        pricelistVersionId: 'v-offer'
    }));
    (prisma.offers_studnie_rel.findUnique as jest.Mock).mockImplementation(
        async ({ where }: any) => ({
            id: where.id,
            userId: mockUser.id,
            pricelistVersionId: 'v-s'
        })
    );
    (prisma.document_shares.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.pricelistVersion.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.settings.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.orders_rury_rel.create as jest.Mock).mockResolvedValue({});
    (prisma.orders_studnie_rel.create as jest.Mock).mockResolvedValue({});
});

/** Tx delegujący do mocków modelu — create/updateMany przez versionedWrite. */
function txDelegating(model: 'orders_rury_rel' | 'orders_studnie_rel') {
    return async (fn: any) =>
        fn({
            [model]: {
                findUnique: (prisma as any)[model].findUnique,
                create: (prisma as any)[model].create,
                update: (prisma as any)[model].update,
                updateMany: (prisma as any)[model].updateMany
            },
            offers_rel: (prisma as any).offers_rel,
            offers_studnie_rel: (prisma as any).offers_studnie_rel,
            document_shares: (prisma as any).document_shares,
            order_positions: (prisma as any).order_positions
        });
}

const RURY_ROW = {
    id: 'or-1',
    userId: 'user-id',
    offerId: 'off-1',
    status: 'new',
    createdAt: '2026-10-01',
    version: 1,
    pricelistVersionId: 'v9',
    data: JSON.stringify({ clientName: 'T' })
};

const STUDNIE_ROW = {
    id: 'os-1',
    userId: 'user-id',
    offerStudnieId: 'off-1',
    status: 'new',
    createdAt: '2026-10-01',
    version: 1,
    pricelistVersionId: 'v8',
    data: JSON.stringify({ clientName: 'T' })
};

describe('order stamp (rury)', () => {
    it('GET /:id zwraca stamp z kolumny (blob bez stamp)', async () => {
        (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(RURY_ROW);
        const res = await request(createApp()).get('/api/orders-rury/or-1');
        expect(res.status).toBe(200);
        expect(res.body.data.pricelistVersionId).toBe('v9');
    });

    it('kolumna wygrywa z blobem przy rozjeździe', async () => {
        (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue({
            ...RURY_ROW,
            data: JSON.stringify({ pricelistVersionId: 'v1' })
        });
        const res = await request(createApp()).get('/api/orders-rury/or-1');
        expect(res.body.data.pricelistVersionId).toBe('v9');
    });

    it('GET / zwraca stamp na liście', async () => {
        (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ ...RURY_ROW, data: '{}' }]);
        const res = await request(createApp()).get('/api/orders-rury/');
        expect(res.status).toBe(200);
        expect(res.body.data[0].pricelistVersionId).toBe('v9');
    });

    it('PUT nie czyści stamp kolumny (update bez pricelistVersionId w danych)', async () => {
        (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(RURY_ROW);
        const updateMany = jest.fn(async () => ({ count: 1 }));
        (prisma.$transaction as jest.Mock).mockImplementation(async (fn: any) =>
            fn({
                orders_rury_rel: {
                    findUnique: prisma.orders_rury_rel.findUnique,
                    update: prisma.orders_rury_rel.update,
                    updateMany
                },
                offers_rel: prisma.offers_rel,
                offers_studnie_rel: prisma.offers_studnie_rel,
                order_positions: prisma.order_positions
            })
        );
        const res = await request(createApp())
            .put('/api/orders-rury')
            .send({ data: [{ id: 'or-1', version: 1, offerId: 'off-1', status: 'new' }] });
        expect(res.status).toBe(200);
        expect(updateMany).toHaveBeenCalledTimes(1);
        const written = ((updateMany.mock.calls[0] as any[])[0] as any).data;
        expect('pricelistVersionId' in written).toBe(false);
    });
});

describe('order stamp (zapis — dziedziczenie z oferty)', () => {
    it('create rury: pieczątka z oferty trafia do kolumny, nie do bloba', async () => {
        (prisma.offers_rel.findMany as jest.Mock).mockResolvedValue([
            { id: 'off-1', pricelistVersionId: 'v-offer' }
        ]);
        (prisma.$transaction as jest.Mock).mockImplementation(txDelegating('orders_rury_rel'));
        const res = await request(createApp())
            .put('/api/orders-rury')
            .send({
                data: [{ offerId: 'off-1', status: 'new', pricelistVersionId: 'v-injected' }]
            });
        expect(res.status).toBe(200);
        const written = (prisma.orders_rury_rel.create as jest.Mock).mock.calls[0][0].data;
        // Wartość z body zignorowana — liczy się pieczątka oferty.
        expect(written.pricelistVersionId).toBe('v-offer');
        expect(String(written.data)).not.toContain('pricelistVersionId');
    });

    it('create rury bez oferty: pieczątka = aktualnie obowiązujący cennik', async () => {
        (prisma.pricelistVersion.findFirst as jest.Mock).mockResolvedValue({ id: 'v-active' });
        (prisma.$transaction as jest.Mock).mockImplementation(txDelegating('orders_rury_rel'));
        const res = await request(createApp())
            .put('/api/orders-rury')
            .send({ data: [{ status: 'new' }] });
        expect(res.status).toBe(200);
        const written = (prisma.orders_rury_rel.create as jest.Mock).mock.calls[0][0].data;
        expect(written.pricelistVersionId).toBe('v-active');
    });

    it('create studnie: pieczątka z offers_studnie_rel', async () => {
        (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
            { id: 'off-s1', pricelistVersionId: 'v-s' }
        ]);
        (prisma.$transaction as jest.Mock).mockImplementation(txDelegating('orders_studnie_rel'));
        const res = await request(createApp())
            .put('/api/orders-studnie')
            .send({
                data: [
                    { offerStudnieId: 'off-s1', status: 'new', pricelistVersionId: 'v-injected' }
                ]
            });
        expect(res.status).toBe(200);
        const written = (prisma.orders_studnie_rel.create as jest.Mock).mock.calls[0][0].data;
        expect(written.pricelistVersionId).toBe('v-s');
    });

    it('update nie przyjmuje pieczątki z body (kolumną rządzi serwer)', async () => {
        (prisma.orders_rury_rel.findUnique as jest.Mock).mockResolvedValue(RURY_ROW);
        const updateMany = jest.fn(async () => ({ count: 1 }));
        (prisma.$transaction as jest.Mock).mockImplementation(async (fn: any) =>
            fn({
                orders_rury_rel: {
                    findUnique: prisma.orders_rury_rel.findUnique,
                    update: prisma.orders_rury_rel.update,
                    updateMany
                },
                offers_rel: prisma.offers_rel,
                offers_studnie_rel: prisma.offers_studnie_rel,
                order_positions: prisma.order_positions
            })
        );
        const res = await request(createApp())
            .put('/api/orders-rury')
            .send({
                data: [
                    {
                        id: 'or-1',
                        version: 1,
                        offerId: 'off-1',
                        status: 'new',
                        pricelistVersionId: 'v-x'
                    }
                ]
            });
        expect(res.status).toBe(200);
        const written = (updateMany.mock.calls[0] as any[])[0].data;
        expect('pricelistVersionId' in written).toBe(false);
        expect(String(written.data)).not.toContain('pricelistVersionId');
    });
});

describe('order stamp (studnie)', () => {
    it('GET /:id zwraca stamp z kolumny', async () => {
        (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue(STUDNIE_ROW);
        const res = await request(createApp()).get('/api/orders-studnie/os-1');
        expect(res.status).toBe(200);
        expect(res.body.data.pricelistVersionId).toBe('v8');
    });

    it('GET / zwraca stamp na liście', async () => {
        (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ ...STUDNIE_ROW, data: '{}' }]);
        const res = await request(createApp()).get('/api/orders-studnie/');
        expect(res.status).toBe(200);
        expect(res.body.data[0].pricelistVersionId).toBe('v8');
    });
});
