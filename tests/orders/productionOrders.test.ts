import request from 'supertest';
import express from 'express';
import productionRouter from '../../src/routes/orders/production';
import prisma from '../../src/prismaClient';

const mockUser: any = { id: 'user-id', role: 'user', subUsers: [] };
const TEST_PRODUCTION_NUMBER = `A/00001/${String(new Date().getFullYear()).slice(-2)}`;

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...mockUser };
        next();
    }
}));

jest.mock('../../src/middleware/rateLimiters', () => ({
    WRITE_LIMITER: (_req: any, _res: any, next: any) => next(),
    EXPORT_LIMITER: (_req: any, _res: any, next: any) => next(),
    LOGIN_LIMITER: (_req: any, _res: any, next: any) => next(),
    Cennik_LIMITER: (_req: any, _res: any, next: any) => next()
}));

jest.mock('../../src/db', () => ({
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

jest.mock('../../src/utils/searchCache', () => ({
    searchCache: {
        invalidateAll: jest.fn(),
        invalidateNamespace: jest.fn()
    }
}));

jest.mock('../../src/utils/productionSearchUtils', () => ({
    mapProductionOrderRow: (o: any) => o,
    toSafeNumericPzk: (value: unknown) =>
        typeof value === 'bigint' && Number.isSafeInteger(Number(value)) ? Number(value) : undefined
}));

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        production_orders_rel: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            upsert: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn(),
            deleteMany: jest.fn()
        },
        order_positions: { findFirst: jest.fn() },
        orders_studnie_rel: { findUnique: jest.fn() },
        offers_studnie_rel: { findUnique: jest.fn() },
        document_shares: { findFirst: jest.fn() },
        // P1-A: Idempotency-Key.
        idempotency_keys: {
            create: jest.fn(),
            findUnique: jest.fn(),
            updateMany: jest.fn(),
            deleteMany: jest.fn()
        },
        // Twarda blokada PZ: domyślnie brak wiersza = zapis przepuszczony.
        doc_locks: {
            findUnique: jest.fn(async () => null)
        },
        $queryRaw: jest.fn(),
        $executeRaw: jest.fn().mockResolvedValue(1),
        $executeRawUnsafe: jest.fn().mockResolvedValue(1),
        // P0-C: PUT batch działa w $transaction — tx deleguje do tych samych mocków.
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
    app.use('/api/orders/production', productionRouter);
    return app;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockUser.id = 'user-id';
    mockUser.role = 'user';
    mockUser.subUsers = [];
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: any) => fn(prisma));
    (prisma as any).users = { findMany: jest.fn().mockResolvedValue([]) };
    (prisma as any).order_positions.findFirst.mockResolvedValue({ idPzk: 71n });
    (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
        userId: 'user-id',
        offerStudnieId: null
    });
    (prisma as any).document_shares.findFirst.mockResolvedValue(null);
});

describe('Production Orders (PZ) routes', () => {
    let app: express.Application;

    beforeEach(() => {
        app = createApp();
    });

    describe('POST / (create)', () => {
        it('tworzy nowe PZ i zwraca id', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ userId: 'user-id' }]);

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    wellId: 'w-1',
                    orderId: 'o-1',
                    elementIndex: 2,
                    productionOrderNumber: TEST_PRODUCTION_NUMBER
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
            expect(typeof res.body.id).toBe('string');
            expect(res.body.id.length).toBeGreaterThan(0);
            expect(prisma.production_orders_rel.create).toHaveBeenCalled();
        });

        it('wyznacza ID_PZK po stronie serwera i nie zapisuje ID z payloadu', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-new', orderId: 'o-1', wellId: 'w-1', ID_PZK: 999 });

            expect(res.statusCode).toBe(200);
            expect(res.body.ID_PZK).toBe(71);
            expect(
                (prisma.production_orders_rel.create as jest.Mock).mock.calls[0][0].data.idPzk
            ).toBe(71n);
            expect(
                JSON.parse(
                    (prisma.production_orders_rel.create as jest.Mock).mock.calls[0][0].data.data
                )
            ).not.toHaveProperty('ID_PZK');
        });

        it('blokuje powiązanie PZ z zamówieniem klienta bez prawa odczytu', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: null
            });

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-foreign-order', orderId: 'foreign-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(404);
            expect(res.body.error).toBe('Zamówienie klienta nie zostało znalezione');
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('zwraca ten sam 404 dla nieistniejącego i nieczytelnego zamówienia źródłowego', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue(null);

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-missing-order', orderId: 'missing-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(404);
            expect(res.body.error).toBe('Zamówienie klienta nie zostało znalezione');
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('P1-A: powtarza odpowiedź 404 dla tego samego Idempotency-Key', async () => {
            const keys: Record<string, any> = {};
            (prisma.idempotency_keys.create as jest.Mock).mockImplementation(
                async ({ data }: any) => {
                    const key = `${data.userId}|${data.endpoint}|${data.key}`;
                    if (keys[key]) {
                        const error: any = new Error('Unique constraint failed');
                        error.code = 'P2002';
                        throw error;
                    }
                    keys[key] = { ...data };
                    return keys[key];
                }
            );
            (prisma.idempotency_keys.findUnique as jest.Mock).mockImplementation(
                async ({ where }: any) => {
                    const key = where.userId_endpoint_key;
                    return keys[`${key.userId}|${key.endpoint}|${key.key}`] || null;
                }
            );
            (prisma.idempotency_keys.updateMany as jest.Mock).mockImplementation(
                async ({ where, data }: any) => {
                    const key = `${where.userId}|${where.endpoint}|${where.key}`;
                    if (!keys[key] || keys[key].status !== where.status) return { count: 0 };
                    Object.assign(keys[key], data);
                    return { count: 1 };
                }
            );
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: null
            });

            const send = () =>
                request(app)
                    .post('/api/orders/production')
                    .set('x-user-id', 'user-id')
                    .set('Idempotency-Key', 'key-404')
                    .send({ id: 'pz-foreign-order', orderId: 'foreign-order', wellId: 'w-1' });
            const first = await send();
            const second = await send();

            expect(first.statusCode).toBe(404);
            expect(second.statusCode).toBe(404);
            expect(second.body).toEqual(first.body);
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('pozwala administratorowi odczytać historyczne zamówienie bez właściciela', async () => {
            mockUser.role = 'admin';
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: null,
                offerStudnieId: null
            });

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-legacy-order', orderId: 'legacy-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(200);
            expect(prisma.production_orders_rel.create).toHaveBeenCalled();
        });

        it('pozwala podwładnemu pro odczytać zamówienie nadrzędnego', async () => {
            mockUser.role = 'pro';
            mockUser.subUsers = ['other-user'];
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: null
            });

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-pro-order', orderId: 'pro-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(200);
            expect(prisma.production_orders_rel.create).toHaveBeenCalled();
        });

        it('pozwala powiązać PZ, gdy zamówienie źródłowe jest jawnie udostępnione', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: null
            });
            (prisma as any).document_shares.findFirst.mockResolvedValue({ id: 'share-1' });

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-shared-order', orderId: 'shared-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(200);
            expect(prisma.production_orders_rel.create).toHaveBeenCalled();
        });

        it('pozwala użyć zamówienia przez udostępnioną ofertę źródłową', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: 'shared-offer'
            });
            (prisma as any).document_shares.findFirst.mockImplementation(async ({ where }: any) =>
                where.documentType === 'offer_studnie' && where.documentId === 'shared-offer'
                    ? { id: 'offer-share-1' }
                    : null
            );

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-inherited-order', orderId: 'inherited-order', wellId: 'w-1' });

            expect(res.statusCode).toBe(200);
            expect(prisma.production_orders_rel.create).toHaveBeenCalled();
        });

        it('odrzuca PZ z orderId, gdy pozycja studni nie ma jednoznacznego dopasowania', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma as any).order_positions.findFirst.mockResolvedValue(null);

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-unmatched', orderId: 'o-1', wellId: 'w-unknown' });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('POSITION_LINK_CONFLICT');
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('odrzuca aktualizację istniejącego PZ bez version', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'user-id',
                version: 4,
                data: '{}'
            });

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ id: 'pz-1', wellId: 'w-1', status: 'draft' });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(4);
            expect(prisma.production_orders_rel.update).not.toHaveBeenCalled();
            expect(prisma.production_orders_rel.updateMany).not.toHaveBeenCalled();
        });

        it('zwraca 400 przy braku wellId (walidacja productionOrderCreateSchema)', async () => {
            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ orderId: 'o-1' });

            expect(res.statusCode).toBe(400);
        });

        it('blokuje zapis PZ dla innego użytkownika (P0.1)', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ wellId: 'w-1', userId: 'other-user' });

            expect(res.statusCode).toBe(403);
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('P1-A: retry z tym samym Idempotency-Key → ta sama odpowiedź, 1 dokument', async () => {
            const keys: Record<string, any> = {};
            (prisma.idempotency_keys.create as jest.Mock).mockImplementation(
                async ({ data }: any) => {
                    const k = `${data.userId}|${data.endpoint}|${data.key}`;
                    if (keys[k]) {
                        const e: any = new Error('Unique constraint failed');
                        e.code = 'P2002';
                        throw e;
                    }
                    keys[k] = { ...data };
                    return keys[k];
                }
            );
            (prisma.idempotency_keys.findUnique as jest.Mock).mockImplementation(
                async ({ where }: any) => {
                    const w = where.userId_endpoint_key;
                    return keys[`${w.userId}|${w.endpoint}|${w.key}`] || null;
                }
            );
            (prisma.idempotency_keys.updateMany as jest.Mock).mockImplementation(
                async ({ where, data }: any) => {
                    // P1-A: updateMany bierze skalary (compound-unique tylko w findUnique).
                    const k = `${where.userId}|${where.endpoint}|${where.key}`;
                    if (!keys[k]) return { count: 0 };
                    if (where.status && keys[k].status !== where.status) return { count: 0 };
                    Object.assign(keys[k], data);
                    return { count: 1 };
                }
            );
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue(null);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ userId: 'user-id' }]);

            const send = () =>
                request(app)
                    .post('/api/orders/production')
                    .set('x-user-id', 'user-id')
                    .set('Idempotency-Key', 'key-123')
                    .send({ wellId: 'w-1', productionOrderNumber: TEST_PRODUCTION_NUMBER });
            const first = await send();
            const second = await send();
            expect(first.statusCode).toBe(200);
            expect(second.statusCode).toBe(200);
            expect(second.body).toEqual(first.body);
            expect(prisma.production_orders_rel.create).toHaveBeenCalledTimes(1);
        });

        it('P1-A: ten sam klucz + inny payload → 409 IDEMPOTENCY_KEY_REUSE', async () => {
            const keys: Record<string, any> = {
                'user-id|POST /api/orders-studnie/production|key-abc': {
                    status: 'DONE',
                    requestHash: 'other-hash',
                    responseStatus: 200,
                    responseBody: JSON.stringify({ ok: true })
                }
            };
            (prisma.idempotency_keys.create as jest.Mock).mockImplementation(async () => {
                const e: any = new Error('Unique constraint failed');
                e.code = 'P2002';
                throw e;
            });
            (prisma.idempotency_keys.findUnique as jest.Mock).mockImplementation(
                async ({ where }: any) => {
                    const w = where.userId_endpoint_key;
                    return keys[`${w.userId}|${w.endpoint}|${w.key}`] || null;
                }
            );

            const res = await request(app)
                .post('/api/orders/production')
                .set('x-user-id', 'user-id')
                .set('Idempotency-Key', 'key-abc')
                .send({ wellId: 'w-9' });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSE');
        });
    });

    describe('PUT / (batch)', () => {
        it('tworzy/aktualizuje batch PZ', async () => {
            // P0.3: batch-read jednym findMany (brak rekordów → same create).
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [
                        { id: 'pz-1', wellId: 'w-1', elementIndex: 0, status: 'draft' },
                        { wellId: 'w-2', elementIndex: 1, status: 'draft' }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
            expect(prisma.production_orders_rel.create).toHaveBeenCalledTimes(2);
        });

        it('blokuje batch PZ powiązany z nieczytelnym zamówieniem klienta', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});
            (prisma as any).orders_studnie_rel.findUnique.mockResolvedValue({
                userId: 'other-user',
                offerStudnieId: null
            });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [{ id: 'pz-batch-foreign', orderId: 'foreign-order', wellId: 'w-1' }]
                });

            expect(res.statusCode).toBe(404);
            expect(res.body.error).toBe('Zamówienie klienta nie zostało znalezione');
            expect(res.body.saved).toEqual([]);
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('cudzy świeży lock PZ → 423 z holderem, batch cofnięty', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 1,
                    data: '{}'
                }
            ]);
            (prisma.doc_locks.findUnique as jest.Mock).mockResolvedValue({
                docType: 'production',
                docId: 'pz-1',
                userId: 'other-user',
                userName: 'Obcy',
                lockedAt: new Date().toISOString(),
                heartbeatAt: new Date().toISOString()
            });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', status: 'draft' }] });

            expect(res.statusCode).toBe(423);
            expect(res.body.code).toBe('DOC_LOCKED');
            expect(res.body.holder.userId).toBe('other-user');
            expect(res.body.saved).toEqual([]);
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('blokuje edycję cudzego PZ (P0.1)', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'other-user',
                    data: '{}'
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({
                count: 1
            });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', status: 'draft' }] });

            expect(res.statusCode).toBe(403);
            expect(res.body.saved).toEqual([]);
            expect(prisma.production_orders_rel.updateMany).not.toHaveBeenCalled();
            expect(prisma.production_orders_rel.create).not.toHaveBeenCalled();
        });

        it('blokuje zmianę opiekuna cudzego PZ (P0.1)', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'other-user',
                    data: '{}'
                }
            ]);
            (prisma.production_orders_rel.update as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [{ id: 'pz-1', wellId: 'w-1', userId: 'third-user', status: 'draft' }]
                });

            expect(res.statusCode).toBe(403);
            expect(res.body.saved).toEqual([]);
            expect(prisma.production_orders_rel.update).not.toHaveBeenCalled();
        });

        it('błąd #48: chudy PUT z `/index` nie wycina wellName/productName (merge)', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 1,
                    idPzk: 71n,
                    orderId: 'o-1',
                    wellId: 'w-1',
                    data: JSON.stringify({
                        status: 'draft',
                        productionOrderNumber: 'SA/N/00001/26',
                        wellName: 'S1',
                        productName: 'Dennica DN1000 H=650/500',
                        productId: 'DDD-10-065'
                    })
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [
                        {
                            id: 'pz-1',
                            wellId: 'w-1',
                            version: 1,
                            status: 'accepted',
                            productionOrderNumber: 'SA/N/00001/26'
                        }
                    ]
                });

            expect(res.statusCode).toBe(200);
            const savedData = JSON.parse(
                (prisma.production_orders_rel.updateMany as jest.Mock).mock.calls[0][0].data
                    .data as string
            );
            expect(savedData.status).toBe('accepted');
            expect(savedData.wellName).toBe('S1');
            expect(savedData.productName).toBe('Dennica DN1000 H=650/500');
            expect(savedData.productId).toBe('DDD-10-065');
            expect(
                (prisma.production_orders_rel.updateMany as jest.Mock).mock.calls[0][0].data
            ).toMatchObject({ idPzk: 71n, orderId: 'o-1', wellId: 'w-1' });
        });

        it('P0-V: create zwraca version=1', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.production_orders_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ wellId: 'w-1', elementIndex: 0, status: 'draft' }] });

            expect(res.statusCode).toBe(200);
            expect(res.body.saved).toEqual([{ id: expect.any(String), version: 1, ID_PZK: null }]);
        });

        it('P0-V: update v6 → sukces z version=7 (echo serwera)', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 6,
                    data: '{}'
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({
                count: 1
            });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [
                        {
                            id: 'pz-1',
                            wellId: 'w-1',
                            version: 6,
                            status: 'draft',
                            productionOrderPrintNumber: 'SA/00001/26'
                        }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.saved).toEqual([{ id: 'pz-1', version: 7, ID_PZK: null }]);
            const savedData = JSON.parse(
                (prisma.production_orders_rel.updateMany as jest.Mock).mock.calls[0][0].data.data
            );
            expect(savedData).not.toHaveProperty('productionOrderPrintNumber');
            expect(
                (prisma.production_orders_rel.updateMany as jest.Mock).mock.calls[0][0].where
            ).toEqual({ id: 'pz-1', version: 6 });
        });

        it('zapis nie zwraca starego numeru wydrukowego opiekuna', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 6,
                    data: JSON.stringify({
                        productionOrderNumber: TEST_PRODUCTION_NUMBER,
                        productionOrderPrintNumber: 'LK/00001/26'
                    })
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
            (prisma as any).users.findMany.mockResolvedValue([{ id: 'user-id', symbol: 'SA' }]);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ userId: 'user-id' }]);

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', version: 6, status: 'draft' }] });

            expect(res.statusCode).toBe(200);
            expect(res.body.saved).toEqual([{ id: 'pz-1', version: 7, ID_PZK: null }]);
            const savedData = JSON.parse(
                (prisma.production_orders_rel.updateMany as jest.Mock).mock.calls[0][0].data.data
            );
            expect(savedData.productionOrderNumber).toBe(TEST_PRODUCTION_NUMBER);
            expect(savedData).not.toHaveProperty('productionOrderPrintNumber');
        });

        it('P0-V: łańcuch save→save bez fałszywego 409 (scenariusz zgłoszenia)', async () => {
            // Serwer na v6. Klient zapisuje z v6 → dostaje v7 → zapisuje z v7 → v8.
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 6,
                    data: '{}'
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({
                count: 1
            });

            const first = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', version: 6, status: 'draft' }] });
            expect(first.statusCode).toBe(200);
            const echoed = first.body.saved[0].version;

            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: echoed,
                    data: '{}'
                }
            ]);
            const second = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({
                    data: [{ id: 'pz-1', wellId: 'w-1', version: echoed, status: 'draft' }]
                });
            expect(second.statusCode).toBe(200);
            expect(second.body.saved).toEqual([{ id: 'pz-1', version: echoed + 1, ID_PZK: null }]);
        });

        it('P0-V: zapis ze starą wersją → prawdziwy 409 (ochrona działa)', async () => {
            // Serwer na v7, klient wysyła v6 → 409 z serverVersion.
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 7,
                    data: '{}'
                }
            ]);
            (prisma.production_orders_rel.updateMany as jest.Mock).mockResolvedValue({
                count: 0
            });

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', version: 6, status: 'draft' }] });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(7);
            expect(res.body.saved).toEqual([]);
        });

        it('P0-V: batch odrzuca aktualizację istniejącego PZ bez version', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'user-id',
                    version: 4,
                    data: '{}'
                }
            ]);

            const res = await request(app)
                .put('/api/orders/production')
                .set('x-user-id', 'user-id')
                .send({ data: [{ id: 'pz-1', wellId: 'w-1', status: 'draft' }] });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(4);
            expect(res.body.saved).toEqual([]);
            expect(prisma.production_orders_rel.update).not.toHaveBeenCalled();
            expect(prisma.production_orders_rel.updateMany).not.toHaveBeenCalled();
        });
    });

    describe('GET /:id', () => {
        it('zwraca 200 dla właściciela', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'user-id',
                orderId: 'o-1',
                wellId: 'w-1',
                idPzk: 45n,
                elementIndex: 0,
                data: JSON.stringify({
                    status: 'draft',
                    productionOrderNumber: 'AB/PZ/1/26',
                    ID_PZK: 999
                })
            });
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app).get('/api/orders/production/pz-1');
            expect(res.statusCode).toBe(200);
            expect(res.body.data.id).toBe('pz-1');
            expect(res.body.data.productionOrderNumber).toBe('AB/PZ/1/26');
            expect(res.body.data.ID_PZK).toBe(45);
        });

        it('zwraca numery powiązanych PZ tylko dla rekordów czytelnych przez użytkownika', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-dennica',
                userId: 'user-id',
                wellId: 'well-1',
                elementIndex: 5,
                data: JSON.stringify({
                    status: 'draft',
                    componentType: 'dennica',
                    productionOrderNumber: 'D/00001/26'
                })
            });
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-ring',
                    userId: 'user-id',
                    elementIndex: 2,
                    productionNumber: null,
                    data: JSON.stringify({
                        componentType: 'krag_ot',
                        productionOrderNumber: 'K/00003/26'
                    })
                },
                {
                    id: 'pz-private-ring',
                    userId: 'other-user',
                    elementIndex: 1,
                    productionNumber: null,
                    data: JSON.stringify({
                        componentType: 'krag',
                        productionOrderNumber: 'K/00002/26'
                    })
                }
            ]);

            const res = await request(app).get('/api/orders/production/pz-dennica');

            expect(res.statusCode).toBe(200);
            expect(res.body.data.siblingCrossReferences).toBe('Kręgi: K/00003/26');
        });

        it('nie zwraca historycznego numeru wydrukowego z symbolem opiekuna', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'user-id',
                productionNumber: TEST_PRODUCTION_NUMBER,
                data: JSON.stringify({
                    productionOrderNumber: TEST_PRODUCTION_NUMBER,
                    productionOrderPrintNumber: 'LK/00001/26'
                })
            });
            const res = await request(app).get('/api/orders/production/pz-1');

            expect(res.statusCode).toBe(200);
            expect(res.body.data.productionOrderNumber).toBe(TEST_PRODUCTION_NUMBER);
            expect(res.body.data).not.toHaveProperty('productionOrderPrintNumber');
        });

        it('zwraca 404 dla cudzego PZ', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'other-user',
                data: '{}'
            });

            const res = await request(app).get('/api/orders/production/pz-1');
            expect(res.statusCode).toBe(404);
        });
    });

    describe('POST /batch-delete', () => {
        it('odrzuca brak ids (400)', async () => {
            const res = await request(app).post('/api/orders/production/batch-delete').send({});
            expect(res.statusCode).toBe(400);
        });

        it('odrzuca >200 ids (400)', async () => {
            const res = await request(app)
                .post('/api/orders/production/batch-delete')
                .send({ ids: Array.from({ length: 201 }, (_, i) => `pz-${i}`) });
            expect(res.statusCode).toBe(400);
        });

        it('usuwa drafty i pomija accepted', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-draft',
                    userId: 'user-id',
                    data: JSON.stringify({ status: 'draft', productionOrderNumber: 'AB/PZ/1/26' })
                },
                {
                    id: 'pz-accepted',
                    userId: 'user-id',
                    data: JSON.stringify({
                        status: 'accepted',
                        productionOrderNumber: 'AB/PZ/2/26'
                    })
                }
            ]);
            (prisma.production_orders_rel.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .post('/api/orders/production/batch-delete')
                .set('x-user-id', 'user-id')
                .send({ ids: ['pz-draft', 'pz-accepted'] });

            expect(res.statusCode).toBe(200);
            expect(res.body).toEqual({ deleted: 1, skipped: 1 });
        });

        it('zwraca 403 gdy jeden z PZ należy do kogoś innego', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 'pz-1',
                    userId: 'other-user',
                    data: JSON.stringify({ status: 'draft' })
                }
            ]);

            const res = await request(app)
                .post('/api/orders/production/batch-delete')
                .set('x-user-id', 'user-id')
                .send({ ids: ['pz-1'] });

            expect(res.statusCode).toBe(403);
        });

        it('accepted między check a tx → skipped, nic nie usunięte (P0-E)', async () => {
            (prisma.production_orders_rel.findMany as jest.Mock)
                .mockResolvedValueOnce([
                    {
                        id: 'pz-race',
                        userId: 'user-id',
                        data: JSON.stringify({ status: 'draft' })
                    }
                ])
                .mockResolvedValue([
                    {
                        id: 'pz-race',
                        userId: 'user-id',
                        data: JSON.stringify({ status: 'accepted' })
                    }
                ]);
            (prisma.production_orders_rel.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });

            const res = await request(app)
                .post('/api/orders/production/batch-delete')
                .set('x-user-id', 'user-id')
                .send({ ids: ['pz-race'] });

            expect(res.statusCode).toBe(200);
            expect(res.body).toEqual({ deleted: 0, skipped: 1 });
            expect(prisma.production_orders_rel.deleteMany).not.toHaveBeenCalled();
        });
    });

    describe('DELETE /:id', () => {
        it('usuwa draft PZ przez właściciela', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'user-id',
                data: JSON.stringify({ status: 'draft' })
            });
            (prisma.production_orders_rel.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .delete('/api/orders/production/pz-1')
                .set('x-user-id', 'user-id');

            expect(res.statusCode).toBe(200);
            expect(prisma.production_orders_rel.deleteMany).toHaveBeenCalled();
        });

        it('blokuje usunięcie zatwierdzonego PZ (accepted → 403)', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'user-id',
                data: JSON.stringify({ status: 'accepted' })
            });

            const res = await request(app)
                .delete('/api/orders/production/pz-1')
                .set('x-user-id', 'user-id');

            expect(res.statusCode).toBe(403);
            expect(res.body.error).toMatch(/zatwierdzonego zlecenia/);
            expect(prisma.production_orders_rel.deleteMany).not.toHaveBeenCalled();
        });

        it('zwraca 403 przy usuwaniu cudzego PZ', async () => {
            (prisma.production_orders_rel.findUnique as jest.Mock).mockResolvedValue({
                id: 'pz-1',
                userId: 'other-user',
                data: JSON.stringify({ status: 'draft' })
            });

            const res = await request(app)
                .delete('/api/orders/production/pz-1')
                .set('x-user-id', 'user-id');

            expect(res.statusCode).toBe(403);
        });
    });
});
