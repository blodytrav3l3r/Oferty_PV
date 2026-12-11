import request from 'supertest';
import express from 'express';
import studnieRoutes from '../../src/routes/offers/index';
import prisma from '../../src/prismaClient';
import { logAudit } from '../../src/services/auditService';
import { validateLubricantOfferSnapshot } from '../../src/services/lubricant/offerSnapshot';
import { deriveStudnieLubricantConnections } from '../../src/services/lubricant/connections';

const mockUser: any = { id: 'user-id', role: 'user', subUsers: [] };

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...mockUser };
        next();
    }
}));

jest.mock('../../src/middleware/rateLimiters', () => ({
    WRITE_LIMITER: (_req: any, _res: any, next: any) => next(),
    READ_LIMITER: (_req: any, _res: any, next: any) => next(),
    EXPORT_LIMITER: (_req: any, _res: any, next: any) => next(),
    LOGIN_LIMITER: (_req: any, _res: any, next: any) => next(),
    Cennik_LIMITER: (_req: any, _res: any, next: any) => next()
}));

jest.mock('../../src/services/auditService', () => ({
    logAudit: jest.fn()
}));

jest.mock('../../src/services/lubricant/offerSnapshot', () => ({
    isEnabledLubricantSnapshot: (value: any) => value?.enabled === true,
    validateLubricantOfferSnapshot: jest.fn(async (value: unknown) => ({
        ok: true,
        versionId:
            value && typeof value === 'object' && 'enabled' in value && value.enabled
                ? 'l-active-test'
                : null,
        snapshot: value ?? null
    }))
}));

jest.mock('../../src/services/lubricant/connections', () => ({
    deriveStudnieLubricantConnections: jest.fn(async () => [
        { dn: '1000', connections: 1, sealTypeId: 'GSG' }
    ]),
    LubricantConnectionSourceError: class LubricantConnectionSourceError extends Error {}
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
        invalidateAll: jest.fn()
    }
}));

jest.mock('../../src/utils/productionOrderGuard', () => ({
    hasProductionOrdersForOffer: jest.fn().mockResolvedValue(false)
}));

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        pricelistVersion: { findFirst: jest.fn(async () => ({ id: 'v-active-test' })) },
        settings: { findUnique: jest.fn(async () => null) },
        offers_studnie_rel: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            upsert: jest.fn(),
            create: jest.fn(),
            updateMany: jest.fn(),
            delete: jest.fn()
        },
        $queryRaw: jest.fn(),
        $queryRawUnsafe: jest.fn().mockResolvedValue([]),
        $executeRaw: jest.fn(),
        $executeRawUnsafe: jest.fn().mockResolvedValue(1),
        $transaction: jest.fn()
    },
    Prisma: {
        raw: (s: string): string => s,
        empty: '',
        sql: (strings: any, ...values: any[]): string => String.raw({ raw: strings }, ...values),
        join: (values: any[]): string => values.join(', ')
    }
}));

const mockOfferStudnie = {
    id: 's-1',
    userId: 'user-id',
    offer_number: 'S1',
    state: 'draft',
    clientName: 'ACME',
    investName: null,
    clientNip: null,
    clientNumber: null,
    history: '[]',
    data: JSON.stringify({ clientName: 'ACME' }),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
};
const validWellPayload = [{ id: 'w-valid', config: [{ productId: 'ring' }] }];

function createApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/offers', studnieRoutes);
    return app;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockUser.id = 'user-id';
    mockUser.role = 'user';
    mockUser.subUsers = [];
    (prisma.$transaction as jest.Mock).mockImplementation(async (arg: any) => {
        if (typeof arg === 'function') return arg(prisma);
        if (Array.isArray(arg)) return Promise.all(arg);
        return arg;
    });
    (prisma.pricelistVersion.findFirst as jest.Mock).mockResolvedValue({ id: 'v-active-test' });
    (prisma.settings.findUnique as jest.Mock).mockResolvedValue(null);
    (deriveStudnieLubricantConnections as jest.Mock).mockResolvedValue([
        { dn: '1000', connections: 1, sealTypeId: 'GSG' }
    ]);
    (validateLubricantOfferSnapshot as jest.Mock).mockImplementation(async (value: any) => ({
        ok: true,
        versionId: value?.enabled ? 'l-active-test' : null,
        snapshot: value ?? null
    }));
});

describe('Studnie Offers CRUD — autoryzacja (IDOR)', () => {
    let app: express.Application;

    beforeEach(() => {
        app = createApp();
    });

    describe('POST /api/offers/studnie (upsert studni)', () => {
        it('przydziela nowy numer WL dla studni po stronie serwera', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ maxNumber: 3n }]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-numbered',
                            organizationUnit: 'WL_WLOCLAWEK',
                            generateOfferNumber: true,
                            number: 'OS/000001/WL/2026',
                            status: 'draft',
                            wells: validWellPayload
                        }
                    ]
                });

            const created = (prisma.offers_studnie_rel.create as jest.Mock).mock.calls[0][0].data;
            expect(res.statusCode).toBe(200);
            expect(res.body.results[0].number).toBe(`OS/000004/WL/${new Date().getFullYear()}`);
            expect(created.offer_number).toBe(`OS/000004/WL/${new Date().getFullYear()}`);
            expect(JSON.parse(created.data).number).toBe(created.offer_number);
        });

        it('zastępuje powtórzony podgląd numerem serwerowym nawet bez markera klienta', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ maxNumber: 3n }]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-stale-preview',
                            organizationUnit: 'WL_WLOCLAWEK',
                            number: 'OS/999999/WL/1999',
                            status: 'draft',
                            wells: validWellPayload
                        }
                    ]
                });

            const created = (prisma.offers_studnie_rel.create as jest.Mock).mock.calls[0][0].data;
            expect(res.statusCode).toBe(200);
            expect(res.body.results[0].number).toBe(`OS/000004/WL/${new Date().getFullYear()}`);
            expect(created.offer_number).toBe(`OS/000004/WL/${new Date().getFullYear()}`);
            expect(created.offer_number).not.toBe('OS/999999/WL/1999');
        });

        it('tworzy nową ofertę studni i wywołuje create', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.offers_studnie_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-new',
                            clientName: 'ACME',
                            status: 'draft',
                            wells: validWellPayload,
                            wellsExport: [{ totalPrice: 10.25 }, { totalPrice: '20.50' }]
                        }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
            expect(prisma.offers_studnie_rel.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    userId: 'user-id',
                    state: 'draft',
                    version: 1,
                    listDisplayPrice: 30.75
                })
            });
            // audit create w tej samej tx (7. arg = tx)
            const auditCall = (logAudit as jest.Mock).mock.calls[0];
            expect(auditCall[3]).toBe('create');
            expect(auditCall[6]).toBeDefined();
        });

        it('waliduje i przypina snapshot środka poślizgowego do wersji oferty', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.offers_studnie_rel.create as jest.Mock).mockResolvedValue({});
            const lubricant = {
                enabled: true,
                rawKg: 0.1,
                quantityKg: 5,
                packageKg: 5,
                packageCount: 1,
                priceNetto: 225,
                manualOverride: false,
                adminApproved: false,
                connections: [{ dn: 1000, connections: 1, sealTypeId: 'GSG' }],
                rates: [],
                version: { id: 'l-active-test', version: 'L1', sha256: 'a'.repeat(64) }
            };

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-lubricant',
                            clientName: 'ACME',
                            status: 'draft',
                            wells: validWellPayload,
                            lubricant
                        }
                    ]
                });

            const created = (prisma.offers_studnie_rel.create as jest.Mock).mock.calls[0][0].data;
            expect(res.statusCode).toBe(200);
            expect(validateLubricantOfferSnapshot).toHaveBeenCalledWith(
                lubricant,
                'user',
                undefined,
                [{ dn: '1000', connections: 1, sealTypeId: 'GSG' }]
            );
            expect(deriveStudnieLubricantConnections).toHaveBeenCalledWith(
                validWellPayload,
                'v-active-test'
            );
            expect(created.lubricantVersionId).toBe('l-active-test');
            expect(JSON.parse(created.data).lubricant).toEqual(lubricant);
        });

        it('odrzuca snapshot wymagający zatwierdzenia administratora', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (validateLubricantOfferSnapshot as jest.Mock).mockResolvedValue({
                ok: false,
                status: 403,
                code: 'ADMIN_APPROVAL_REQUIRED',
                error: 'Wymagane zatwierdzenie administratora',
                versionId: null,
                snapshot: null
            });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-lubricant-unapproved',
                            status: 'draft',
                            wells: validWellPayload,
                            lubricant: { enabled: true }
                        }
                    ]
                });

            expect(res.statusCode).toBe(403);
            expect(res.body.code).toBe('ADMIN_APPROVAL_REQUIRED');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('odrzuca nową pozycję studni z pustą konfiguracją', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-empty',
                            clientId: 'client-1',
                            status: 'draft',
                            wells: [{ id: 'w-empty', config: [], przejscia: [] }]
                        }
                    ]
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('odrzuca konfigurację bez produktu o dodatniej ilości', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-zero-quantity',
                            clientId: 'client-1',
                            status: 'draft',
                            wells: [
                                {
                                    id: 'w-zero-quantity',
                                    config: [{ productId: 'ring', quantity: 0 }],
                                    przejscia: []
                                }
                            ]
                        }
                    ]
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('odrzuca nową ofertę bez pola wells', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-no-wells', clientId: 'client-1', status: 'draft' }] });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('odrzuca nową ofertę z pustą tablicą wells', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        { id: 's-empty-wells', clientId: 'client-1', status: 'draft', wells: [] }
                    ]
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('brak numeru → NULL w DB (nie pusty string)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.offers_studnie_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-no-number',
                            clientName: 'ACME',
                            status: 'draft',
                            wells: validWellPayload
                        }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(prisma.offers_studnie_rel.create).toHaveBeenCalledWith({
                data: expect.objectContaining({ offer_number: null })
            });
        });

        it('P2002 z DB (wyścig) → 409 DUPLICATE_NUMBER', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ maxNumber: 0n }]);
            (prisma.offers_studnie_rel.create as jest.Mock).mockRejectedValue(
                Object.assign(new Error('Unique constraint'), { code: 'P2002' })
            );

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-race',
                            number: 'S-RACE',
                            clientName: 'ACME',
                            status: 'draft',
                            wells: validWellPayload
                        }
                    ]
                });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('DUPLICATE_NUMBER');
        });

        it('stale version → 409 VERSION_CONFLICT (P0-D2)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                { ...mockOfferStudnie, version: 2 }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-1', clientName: 'ACME', status: 'draft', version: 1 }] });

            expect(res.statusCode).toBe(409);
            expect(res.body.code).toBe('VERSION_CONFLICT');
            expect(res.body.serverVersion).toBe(2);
        });

        it('blokuje edycję cudzej oferty studni (P0.1)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                { ...mockOfferStudnie, userId: 'other-user' }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-1', clientName: 'HACK', status: 'draft' }] });

            expect(res.statusCode).toBe(403);
            expect(prisma.offers_studnie_rel.updateMany).not.toHaveBeenCalled();
        });

        it('blokuje utworzenie oferty studni dla innego użytkownika (P0.1)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.offers_studnie_rel.create as jest.Mock).mockResolvedValue({});

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ userId: 'other-user', clientName: 'ACME', status: 'draft' }] });

            expect(res.statusCode).toBe(403);
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('pro może aktualizować ofertę swojego sub-usera', async () => {
            mockUser.role = 'pro';
            mockUser.subUsers = ['sub-user'];
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                { ...mockOfferStudnie, userId: 'sub-user' }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-1', clientName: 'ACME', status: 'draft' }] });

            expect(res.statusCode).toBe(200);
            const updateCall = (prisma.offers_studnie_rel.updateMany as jest.Mock).mock.calls[0][0];
            expect(updateCall.data.userId).toBe('sub-user');
        });

        it('POST blokuje zmianę opiekuna na obcego (P0.1)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                { ...mockOfferStudnie, userId: 'user-id' }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({
                    data: [{ id: 's-1', userId: 'other-user', clientName: 'ACME', status: 'draft' }]
                });

            expect(res.statusCode).toBe(403);
            expect(prisma.offers_studnie_rel.updateMany).not.toHaveBeenCalled();
        });

        it('POST update bez userId zostawia starą kolumnę', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                { ...mockOfferStudnie, userId: 'user-id' }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-1', clientName: 'ACME', status: 'draft' }] });

            expect(res.statusCode).toBe(200);
            const updateCall = (prisma.offers_studnie_rel.updateMany as jest.Mock).mock.calls[0][0];
            expect(updateCall.data.userId).toBe('user-id');
        });

        it('FINAL: snapshot historii slim (bez bloba data), max 5 wpisów', async () => {
            const fat = {
                ...mockOfferStudnie,
                version: 2,
                totalPrice: 100,
                data: JSON.stringify({ wells: [{ id: 'w1' }] }),
                history: JSON.stringify(
                    Array.from({ length: 5 }, (_, i) => ({
                        timestamp: `2026-01-0${i + 1}`,
                        state: 'draft',
                        data: { big: 'x'.repeat(1000) }
                    }))
                )
            };
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([fat]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .post('/api/offers/studnie')
                .send({ data: [{ id: 's-1', clientName: 'ACME', status: 'draft' }] });

            expect(res.statusCode).toBe(200);
            const updateCall = (prisma.offers_studnie_rel.updateMany as jest.Mock).mock.calls[0][0];
            const hist = JSON.parse(updateCall.data.history as string);
            expect(hist.length).toBeLessThanOrEqual(5);
            // Nowy snapshot slim (legacy tłuste wpisy wypadają w kolejnych zapisach).
            expect(hist[0]).not.toHaveProperty('data');
            expect(hist[0]).toEqual(
                expect.objectContaining({ state: 'draft', totalPrice: 100, wellCount: 1 })
            );
        });
    });

    describe('PUT /api/offers/studnie (batch)', () => {
        const oldBlob = JSON.stringify({
            wells: [{ id: 'w1' }, { id: 'w2' }],
            wellsExport: [{ totalPrice: 100.25 }, { totalPrice: '200.25' }]
        });

        it('slim-PUT bez wells/data nie wycina studni (chora dane ze starego)', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 's-1',
                    userId: 'user-id',
                    data: oldBlob,
                    wellCount: 2,
                    totalPrice: 500,
                    version: 1
                }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .put('/api/offers/studnie')
                .send({ data: [{ id: 's-1', state: 'draft' }] });

            expect(res.statusCode).toBe(200);
            const updateCall = (prisma.offers_studnie_rel.updateMany as jest.Mock).mock.calls[0][0];
            expect(JSON.parse(updateCall.data.data as string)).toEqual(JSON.parse(oldBlob));
            expect(updateCall.data.wellCount).toBe(2);
            expect(updateCall.data.totalPrice).toBe(500);
            expect(updateCall.data.listDisplayPrice).toBe(300.5);
        });

        it('odrzuca dodaną pustą pozycję w istniejącej ofercie', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 's-1',
                    userId: 'user-id',
                    data: JSON.stringify({
                        wells: [{ id: 'w-existing', config: [{ productId: 'ring' }] }]
                    }),
                    wellCount: 1,
                    totalPrice: 500,
                    version: 1,
                    history: '[]',
                    state: 'draft',
                    createdAt: '2026-01-01T00:00:00.000Z',
                    updatedAt: '2026-01-02T00:00:00.000Z'
                }
            ]);

            const res = await request(app)
                .put('/api/offers/studnie')
                .send({
                    data: [
                        {
                            id: 's-1',
                            state: 'draft',
                            wells: [
                                { id: 'w-existing', config: [{ productId: 'ring' }] },
                                { id: 'w-empty', config: [] }
                            ]
                        }
                    ]
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.updateMany).not.toHaveBeenCalled();
        });

        it('odrzuca jawne wells: [] w aktualizacji istniejącej oferty', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 's-1',
                    userId: 'user-id',
                    data: oldBlob,
                    wellCount: 2,
                    totalPrice: 500,
                    version: 1
                }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .put('/api/offers/studnie')
                .send({ data: [{ id: 's-1', state: 'draft', wells: [] }] });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.updateMany).not.toHaveBeenCalled();
        });

        it('odrzuca nowy dokument PUT bez pola wells', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([]);

            const res = await request(app)
                .put('/api/offers/studnie')
                .send({ data: [{ state: 'draft' }] });

            expect(res.statusCode).toBe(400);
            expect(res.body.code).toBe('EMPTY_WELL_POSITION');
            expect(prisma.offers_studnie_rel.create).not.toHaveBeenCalled();
        });

        it('PUT dopisuje history, updatedAt i audit w tx', async () => {
            (prisma.offers_studnie_rel.findMany as jest.Mock).mockResolvedValue([
                {
                    id: 's-1',
                    userId: 'user-id',
                    data: oldBlob,
                    wellCount: 2,
                    totalPrice: 500,
                    version: 1,
                    history: '[]',
                    state: 'draft',
                    createdAt: '2026-01-01T00:00:00.000Z',
                    updatedAt: '2026-01-02T00:00:00.000Z'
                }
            ]);
            (prisma.offers_studnie_rel.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

            const res = await request(app)
                .put('/api/offers/studnie')
                .send({ data: [{ id: 's-1', state: 'draft' }] });

            expect(res.statusCode).toBe(200);
            const updateCall = (prisma.offers_studnie_rel.updateMany as jest.Mock).mock.calls[0][0];
            const hist = JSON.parse(updateCall.data.history as string);
            expect(hist).toHaveLength(1);
            expect(hist[0]).toMatchObject({ state: 'draft', wellCount: 2, totalPrice: 500 });
            expect(typeof updateCall.data.updatedAt).toBe('string');
            const auditCall = (logAudit as jest.Mock).mock.calls[0];
            expect(auditCall[0]).toBe('studnia_oferta');
            expect(auditCall[3]).toBe('update');
            expect(auditCall[6]).toBeDefined();
        });
    });
});
