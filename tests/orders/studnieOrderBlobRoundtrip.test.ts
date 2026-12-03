import request from 'supertest';
import express from 'express';
import studnieOrdersRouter from '../../src/routes/orders/studnieOrders.crud';
import prisma from '../../src/prismaClient';

const mockUser: any = { id: 'u-roundtrip', role: 'user', subUsers: [] };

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
    logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

/**
 * R-BLOB-3: prawdziwy round-trip zamówienia studni przez izolowany schemat
 * PostgreSQL workera (migracje wdrożone, BEZ mocków prismy).
 *
 * Dowodzi braku cichego gubienia pól na ścieżce:
 * REST PUT → serializer (destructure + rest→blob) → kolumny + JSON →
 * read-back (kolumny wygrywają) → GET.
 * Unikalne ID na run (plik DB współdzielony w ramach workera).
 */
function uid(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function createApp() {
    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.use('/api/orders-studnie', studnieOrdersRouter);
    return app;
}

function orderDoc(id: string, offerId: string) {
    return {
        id,
        offerStudnieId: offerId,
        status: 'new',
        updatedAt: '2026-10-02T10:00:00.000Z',
        wizardState: { step: 5 },
        wells: [
            {
                id: 'w1',
                ID_PZK: 9001,
                name: 'S1',
                dn: '1000',
                configSource: 'AUTO',
                config: [
                    {
                        productId: 'k-1',
                        quantity: 2,
                        frozenPrice: 12.34,
                        frozenPriceBase: null,
                        frozenName: 'Krąg 1000',
                        disablePehd: true,
                        autoAdded: false,
                        height: 1200,
                        _addedAt: 123,
                        _elemId: 'el-1'
                    },
                    { productId: 'k-2', quantity: 1, _elemId: 'el-2' }
                ],
                przejscia: [
                    {
                        productId: 'p-1',
                        dn: '160',
                        rzednaWlaczenia: 1.25,
                        angle: 90,
                        angleGony: '100',
                        flowType: 'WLOT',
                        frozenPrice: 20.5,
                        frozenPriceBase: null,
                        tempCategory: 'PVC SN8'
                    },
                    {
                        isCustom: true,
                        customName: 'Przejście własne',
                        customPrice: 31.5,
                        customWeight: 4.25,
                        customTypeId: 'custom-type-1',
                        displayIndex: 2,
                        spadekKineta: null
                    }
                ]
            }
        ]
    };
}

describe('R-BLOB-3 orders studnie blob round-trip (real PostgreSQL)', () => {
    let app: express.Application;
    let firstPositionId: number;
    const orderId = uid('ord-rt');
    const offerId = uid('offer-rt');

    beforeAll(() => {
        app = createApp();
        return prisma.offers_studnie_rel.create({ data: { id: offerId, userId: mockUser.id } });
    });

    afterAll(async () => {
        await prisma.orders_studnie_rel.deleteMany({ where: { id: orderId } });
        await prisma.offers_studnie_rel.deleteMany({ where: { id: offerId } });
        await prisma.$disconnect();
    });

    test('PUT create → GET: wells i klucze top-level bez utraty', async () => {
        const put = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [orderDoc(orderId, offerId)] });
        expect(put.status).toBe(200);

        const get = await request(app).get(`/api/orders-studnie/${orderId}`);
        expect(get.status).toBe(200);
        const body = get.body?.data ?? get.body;

        expect(body.wells).toHaveLength(1);
        expect(body.wells[0].id).toBe('w1');
        expect(body.wells[0].ID_PZK).toEqual(expect.any(Number));
        expect(Number.isSafeInteger(body.wells[0].ID_PZK)).toBe(true);
        expect(body.wells[0].ID_PZK).not.toBe(9001);
        firstPositionId = body.wells[0].ID_PZK;
        expect(body.wells[0].config[0]).toMatchObject({ productId: 'k-1', quantity: 2 });
        expect(body.wells[0].przejscia[0]).toMatchObject({ productId: 'p-1', angle: 90 });
        expect(body.wells[0].config).toHaveLength(2);
        expect(body.wells[0].config[0]).toMatchObject({
            frozenPrice: 12.34,
            frozenPriceBase: null,
            frozenName: 'Krąg 1000',
            disablePehd: true,
            autoAdded: false,
            height: 1200,
            _addedAt: 123,
            _elemId: 'el-1'
        });
        expect(body.wells[0].config[1]._elemId).toBe('el-2');
        expect(body.wells[0].przejscia).toHaveLength(2);
        expect(body.wells[0].przejscia[0]).toMatchObject({
            dn: '160',
            rzednaWlaczenia: 1.25,
            angleGony: '100',
            flowType: 'WLOT',
            frozenPriceBase: null,
            tempCategory: 'PVC SN8'
        });
        expect(body.wells[0].przejscia[1]).toMatchObject({
            isCustom: true,
            customName: 'Przejście własne',
            customPrice: 31.5,
            customWeight: 4.25,
            customTypeId: 'custom-type-1',
            displayIndex: 2,
            spadekKineta: null
        });

        const storedOrder = await prisma.orders_studnie_rel.findUniqueOrThrow({
            where: { id: orderId },
            select: { data: true }
        });
        const storedWell = JSON.parse(storedOrder.data ?? '{}').wells[0];
        expect(storedWell).not.toHaveProperty('ID_PZK');
        expect(storedWell).not.toHaveProperty('config');
        expect(storedWell).not.toHaveProperty('przejscia');

        const storedConfig = await prisma.$queryRaw<
            Array<{
                ordinal: number;
                productId: string;
                quantity: string;
                frozenPrice: string | null;
                frozenPriceBase: string | null;
                elementId: string | null;
            }>
        >`
            SELECT "ordinal", "productId", "quantity"::text AS "quantity",
                   "frozenPrice"::text AS "frozenPrice",
                   "frozenPriceBase"::text AS "frozenPriceBase",
                   "elementId"
            FROM "studnie_order_position_configs"
            WHERE "ID_PZK" = ${firstPositionId}
            ORDER BY "ordinal"
        `;
        expect(storedConfig).toEqual([
            {
                ordinal: 0,
                productId: 'k-1',
                quantity: '2.000000000000000000000000000000',
                frozenPrice: '12.34',
                frozenPriceBase: null,
                elementId: 'el-1'
            },
            {
                ordinal: 1,
                productId: 'k-2',
                quantity: '1.000000000000000000000000000000',
                frozenPrice: null,
                frozenPriceBase: null,
                elementId: 'el-2'
            }
        ]);

        const storedTransitions = await prisma.$queryRaw<
            Array<{ ordinal: number; isCustom: boolean | null }>
        >`
            SELECT "ordinal", "isCustom"
            FROM "studnie_order_position_transitions"
            WHERE "ID_PZK" = ${firstPositionId}
            ORDER BY "ordinal"
        `;
        expect(storedTransitions).toEqual([
            { ordinal: 0, isCustom: null },
            { ordinal: 1, isCustom: true }
        ]);
        // Top-level przez rest→blob wraca (passthrough wymagany — sim test).
        expect(body.offerStudnieId).toBe(offerId);
        expect(body.updatedAt).toBe('2026-10-02T10:00:00.000Z');
        expect(body.wizardState).toEqual({ step: 5 });
        // Wersja z kolumny (optimistic locking), start 1.
        expect(body.version).toBe(1);
    });

    test('PUT update: zmiana qty + version increment', async () => {
        const doc: any = orderDoc(orderId, offerId);
        doc.wells[0].config[0].quantity = 7;
        doc.wells.push({
            id: 'w2',
            ID_PZK: 9001,
            name: 'S2',
            config: [{ productId: 'k-2', quantity: 1 }],
            przejscia: []
        });
        doc.wells.reverse();
        const put = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [doc] });
        expect(put.status).toBe(200);

        const get = await request(app).get(`/api/orders-studnie/${orderId}`);
        const body = get.body?.data ?? get.body;
        expect(body.wells.map((well: { id: string }) => well.id)).toEqual(['w2', 'w1']);
        const existingWell = body.wells.find((well: { id: string }) => well.id === 'w1');
        expect(existingWell.config[0].quantity).toBe(7);
        expect(body.wells[0].ID_PZK).toEqual(expect.any(Number));
        expect(body.wells[0].ID_PZK).not.toBe(9001);
        expect(body.wells[0].ID_PZK).not.toBe(firstPositionId);
        expect(existingWell.ID_PZK).toBe(firstPositionId);
        expect(body.version).toBe(2);

        const patched = await request(app)
            .patch(`/api/orders-studnie/${orderId}`)
            .send({ version: 2, wells: [...body.wells].reverse() });
        expect(patched.status).toBe(200);
        const afterPatchGet = await request(app).get(`/api/orders-studnie/${orderId}`);
        const afterPatchBody = afterPatchGet.body?.data ?? afterPatchGet.body;
        expect(afterPatchBody.wells.map((well: { id: string }) => well.id)).toEqual(['w1', 'w2']);
        expect(afterPatchBody.wells.find((well: { id: string }) => well.id === 'w1').ID_PZK).toBe(
            firstPositionId
        );

        const statusPatch = await request(app)
            .patch(`/api/orders-studnie/${orderId}`)
            .send({ version: 3, status: 'confirmed' });
        expect(statusPatch.status).toBe(200);
        const afterStatusPatch = await request(app).get(`/api/orders-studnie/${orderId}`);
        const afterStatusPatchBody = afterStatusPatch.body?.data ?? afterStatusPatch.body;
        expect(
            afterStatusPatchBody.wells.find((well: { id: string }) => well.id === 'w1').config[0]
                .quantity
        ).toBe(7);
        expect(
            afterStatusPatchBody.wells.find((well: { id: string }) => well.id === 'w1').przejscia
        ).toHaveLength(2);
        expect(afterStatusPatchBody.version).toBe(4);

        const invalidWellsPatch = await request(app)
            .patch(`/api/orders-studnie/${orderId}`)
            .send({ version: 4, wells: null });
        expect(invalidWellsPatch.status).toBe(400);
        expect(invalidWellsPatch.body.code).toBe('ORDER_POSITION_SUBITEM_INVALID');
        const afterInvalidPatch = await request(app).get(`/api/orders-studnie/${orderId}`);
        const afterInvalidPatchBody = afterInvalidPatch.body?.data ?? afterInvalidPatch.body;
        expect(
            afterInvalidPatchBody.wells.find((well: { id: string }) => well.id === 'w1').config[0]
                .quantity
        ).toBe(7);

        doc.wells = [doc.wells[0]];
        const remove = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [doc] });
        expect(remove.status).toBe(200);

        doc.wells.push({
            id: 'w1',
            ID_PZK: firstPositionId,
            name: 'S1',
            config: [{ productId: 'k-1', quantity: 2 }],
            przejscia: []
        });
        const readd = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [doc] });
        expect(readd.status).toBe(200);
        const finalGet = await request(app).get(`/api/orders-studnie/${orderId}`);
        const finalBody = finalGet.body?.data ?? finalGet.body;
        const readdedWell = finalBody.wells.find((well: { id: string }) => well.id === 'w1');
        expect(readdedWell.ID_PZK).toEqual(expect.any(Number));
        expect(readdedWell.ID_PZK).not.toBe(firstPositionId);

        doc.wells = [
            { id: 'duplicate-well', config: [], przejscia: [] },
            { id: 'duplicate-well', config: [], przejscia: [] }
        ];
        const ambiguous = await request(app)
            .put('/api/orders-studnie')
            .send({ data: [doc] });
        expect(ambiguous.status).toBe(409);
        expect(ambiguous.body.code).toBe('ORDER_POSITION_IDENTITY');
        const afterRejectedUpdate = await request(app).get(`/api/orders-studnie/${orderId}`);
        const unchanged = afterRejectedUpdate.body?.data ?? afterRejectedUpdate.body;
        expect(unchanged.wells.map((well: { id: string }) => well.id)).toEqual(['w2', 'w1']);
    });
});
