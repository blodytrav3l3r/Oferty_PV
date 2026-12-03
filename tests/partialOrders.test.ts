import request from 'supertest';
import express from 'express';
import orderRoutes from '../src/routes/orders/studnieOrders.crud';
import prisma from '../src/prismaClient';

// Mock auth middleware
jest.mock('../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { id: 'test-user', role: 'admin' };
        next();
    }
}));

// Mock DB audit log
jest.mock('../src/db', () => ({
    logAudit: jest.fn()
}));

jest.mock('../src/prismaClient', () => {
    let nextIdPzk = 1n;
    return {
        __esModule: true,
        Prisma: jest.requireActual('../generated/prisma-postgres/client').Prisma,
        default: {
            orders_studnie_rel: {
                findMany: jest.fn(),
                findUnique: jest.fn(),
                upsert: jest.fn(),
                delete: jest.fn(),
                update: jest.fn(),
                create: jest.fn(),
                updateMany: jest.fn()
            },
            order_positions: {
                findMany: jest.fn(async () => []),
                create: jest.fn(async () => ({ idPzk: nextIdPzk++ })),
                update: jest.fn(async () => ({})),
                deleteMany: jest.fn(async () => ({ count: 0 }))
            },
            studnie_order_positions: {
                create: jest.fn(async () => ({})),
                update: jest.fn(async () => ({}))
            },
            studnie_order_position_configs: {
                deleteMany: jest.fn(async () => ({ count: 0 })),
                createMany: jest.fn(async () => ({ count: 0 }))
            },
            studnie_order_position_transitions: {
                deleteMany: jest.fn(async () => ({ count: 0 })),
                createMany: jest.fn(async () => ({ count: 0 }))
            },
            offers_studnie_rel: {
                findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
                    id: where.id,
                    userId: 'test-user',
                    pricelistVersionId: null
                })),
                findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
                    where.id.in.map((id) => ({ id, pricelistVersionId: null }))
                )
            },
            pricelistVersion: { findFirst: jest.fn(async () => null) },
            settings: { findUnique: jest.fn(async () => null) },
            document_shares: {
                findFirst: jest.fn(async () => null),
                deleteMany: jest.fn(async () => ({ count: 0 }))
            },
            production_orders_rel: {
                findMany: jest.fn()
            },
            // Raw SQL methods used in studnieOrders.ts
            $queryRaw: jest.fn(),
            $queryRawUnsafe: jest.fn(),
            $executeRawUnsafe: jest.fn(),
            $executeRaw: jest.fn(),
            // P0-C/D2: PUT/DELETE w $transaction — tx deleguje do mocków.
            $transaction: jest.fn(async (fn: any) => {
                const prismaMock = jest.requireMock('../src/prismaClient').default;
                return fn(prismaMock);
            })
        }
    };
});

describe('Partial Orders Backend Logic', () => {
    let app: express.Application;

    beforeEach(() => {
        jest.clearAllMocks();
        app = express();
        app.use(express.json());
        app.use('/api/orders-studnie', orderRoutes);
    });

    it('should support multiple orders for the same offerStudnieId', async () => {
        const offerId = 'offer-123';
        const order1 = {
            id: 'order-1',
            offerStudnieId: offerId,
            wells: [{ id: 'well-1', name: 'S1' }]
        };
        const order2 = {
            id: 'order-2',
            offerStudnieId: offerId,
            wells: [{ id: 'well-2', name: 'S2' }]
        };

        (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue(null);
        (prisma.orders_studnie_rel.create as jest.Mock).mockResolvedValue({});

        const res = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [order1, order2] });

        expect(res.statusCode).toBe(200);
        expect(res.body.ok).toBe(true);
        // Should execute 2 creates (one for each order, P0-D2: create+version)
        expect(prisma.orders_studnie_rel.create).toHaveBeenCalledTimes(2);
    });

    it('should correctly filter orders by user role', async () => {
        const mockOrders = [
            {
                id: 'o1',
                userId: 'test-user',
                offerStudnieId: 'off1',
                data: '{}',
                createdAt: new Date().toISOString()
            },
            {
                id: 'o2',
                userId: 'other-user',
                offerStudnieId: 'off1',
                data: '{}',
                createdAt: new Date().toISOString()
            }
        ];
        // Mock raw SQL for GET
        (prisma.$queryRaw as jest.Mock).mockResolvedValue(mockOrders);

        const res = await request(app).get('/api/orders-studnie');

        expect(res.statusCode).toBe(200);
        expect(res.body.data).toHaveLength(2);
        expect(res.body.data[0].id).toBe('o1');
    });

    describe('DELETE /api/orders-studnie/:id — blokada zleceń produkcyjnych', () => {
        const existingOrder = {
            id: 'order-1',
            userId: 'test-user',
            data: JSON.stringify({ offerId: 'offer-123' })
        };

        it('zwraca 403 gdy zamówienie ma PZ w statusie draft', async () => {
            (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue(existingOrder);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ cnt: 1 }]);

            const res = await request(app).delete('/api/orders-studnie/order-1');

            expect(res.statusCode).toBe(403);
        });

        it('zwraca 403 gdy zamówienie ma PZ w statusie accepted', async () => {
            (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue(existingOrder);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ cnt: 2 }]);

            const res = await request(app).delete('/api/orders-studnie/order-1');

            expect(res.statusCode).toBe(403);
        });

        it('zwraca 200 gdy zamówienie nie ma PZ', async () => {
            (prisma.orders_studnie_rel.findUnique as jest.Mock).mockResolvedValue(existingOrder);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ cnt: 0 }]);
            (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

            const res = await request(app).delete('/api/orders-studnie/order-1');

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
        });
    });
});
