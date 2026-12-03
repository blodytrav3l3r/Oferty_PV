import request from 'supertest';
import express from 'express';
import ruryOrdersRouter from '../../src/routes/orders/ruryOrders.crud';
import studnieOrdersRouter from '../../src/routes/orders/studnieOrders.crud';
import prisma from '../../src/prismaClient';
import { assertOrderOfferLinkAccess, OrderOfferLinkError } from '../../src/utils/ownership';

type Domain = 'rury' | 'studnie';
type TestUser = { id: string; role: 'user'; subUsers: string[] };

let mockUser: TestUser = { id: 'link-owner', role: 'user', subUsers: [] };
const suffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const createdOrders: Record<Domain, string[]> = { rury: [], studnie: [] };
const createdOffers: Record<Domain, string[]> = { rury: [], studnie: [] };
const createdShareIds: string[] = [];

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...mockUser };
        next();
    }
}));

jest.mock('../../src/services/auditService', () => ({ logAudit: jest.fn() }));

function createApp(domain: Domain): express.Application {
    const app = express();
    app.use(express.json());
    app.use(
        domain === 'rury' ? '/api/orders-rury' : '/api/orders-studnie',
        domain === 'rury' ? ruryOrdersRouter : studnieOrdersRouter
    );
    return app;
}

function offerId(domain: Domain, key: string): string {
    return `offer_link_${domain}_${key}_${suffix}`;
}

function orderId(domain: Domain, key: string): string {
    return `order_link_${domain}_${key}_${suffix}`;
}

async function createOffer(domain: Domain, id: string, ownerId: string): Promise<void> {
    if (domain === 'rury') {
        await prisma.offers_rel.create({ data: { id, userId: ownerId } });
    } else {
        await prisma.offers_studnie_rel.create({ data: { id, userId: ownerId } });
    }
    createdOffers[domain].push(id);
}

async function grantOfferShare(
    domain: Domain,
    id: string,
    ownerId: string,
    recipientId: string
): Promise<void> {
    const shareId = `share_${id}_${recipientId}`;
    await prisma.document_shares.create({
        data: {
            id: shareId,
            documentType: domain === 'rury' ? 'offer' : 'offer_studnie',
            documentId: id,
            ownerId,
            sharedWithUserId: recipientId,
            permission: 'read',
            createdAt: new Date().toISOString(),
            createdBy: ownerId
        }
    });
    createdShareIds.push(shareId);
}

async function saveOrder(
    domain: Domain,
    id: string,
    relatedOfferId: string
): Promise<request.Response> {
    const item =
        domain === 'rury'
            ? { id, offerId: relatedOfferId, status: 'new' }
            : { id, offerStudnieId: relatedOfferId, status: 'new', wells: [] };
    return request(createApp(domain))
        .put(domain === 'rury' ? '/api/orders-rury' : '/api/orders-studnie')
        .send({ data: [item] });
}

async function readOrders(domain: Domain): Promise<request.Response> {
    return request(createApp(domain)).get(
        domain === 'rury' ? '/api/orders-rury' : '/api/orders-studnie'
    );
}

async function readOrderOfferId(domain: Domain, id: string) {
    if (domain === 'rury') {
        return (
            await prisma.orders_rury_rel.findUnique({
                where: { id },
                select: { offerId: true }
            })
        )?.offerId;
    }
    return (
        await prisma.orders_studnie_rel.findUnique({
            where: { id },
            select: { offerStudnieId: true }
        })
    )?.offerStudnieId;
}

describe.each<Domain>(['rury', 'studnie'])('API link ofert — %s — PostgreSQL', (domain) => {
    beforeEach(() => {
        mockUser = { id: 'link-owner', role: 'user', subUsers: [] };
    });

    test('brakująca oferta daje typowany błąd domenowy', async () => {
        const error = await assertOrderOfferLinkAccess(
            prisma,
            { ...mockUser, username: 'link-owner' },
            offerId(domain, 'typed-error'),
            domain
        ).catch((reason: unknown) => reason);

        expect(error).toBeInstanceOf(OrderOfferLinkError);
        expect(error).toMatchObject({
            name: 'OrderOfferLinkError',
            status: 404,
            code: 'OFFER_NOT_FOUND',
            message: 'Powiązana oferta nie istnieje'
        });
    });

    test('pozwala połączyć ofertę własną', async () => {
        const id = offerId(domain, 'own');
        const linkedOrderId = orderId(domain, 'own');
        await createOffer(domain, id, mockUser.id);

        const response = await saveOrder(domain, linkedOrderId, id);

        expect(response.status).toBe(200);
        createdOrders[domain].push(linkedOrderId);
    });

    test('ten sam klucz źródłowy w dwóch zamówieniach otrzymuje różne ID_PZK', async () => {
        const relatedOfferId = offerId(domain, 'shared-position-key');
        const firstOrderId = orderId(domain, 'shared-position-first');
        const secondOrderId = orderId(domain, 'shared-position-second');
        const position =
            domain === 'rury'
                ? { uid: 'shared-source-key', productId: 'p-1' }
                : {
                      id: 'shared-source-key',
                      config: [{ productId: 'k-1', quantity: 1 }],
                      przejscia: []
                  };
        await createOffer(domain, relatedOfferId, mockUser.id);
        createdOrders[domain].push(firstOrderId, secondOrderId);

        const response = await request(createApp(domain))
            .put(domain === 'rury' ? '/api/orders-rury' : '/api/orders-studnie')
            .send({
                data: [
                    {
                        id: firstOrderId,
                        offerId: domain === 'rury' ? relatedOfferId : undefined,
                        offerStudnieId: domain === 'studnie' ? relatedOfferId : undefined,
                        status: 'new',
                        ...(domain === 'rury' ? { items: [position] } : { wells: [position] })
                    },
                    {
                        id: secondOrderId,
                        offerId: domain === 'rury' ? relatedOfferId : undefined,
                        offerStudnieId: domain === 'studnie' ? relatedOfferId : undefined,
                        status: 'new',
                        ...(domain === 'rury' ? { items: [position] } : { wells: [position] })
                    }
                ]
            });

        expect(response.status).toBe(200);

        const readPositionId = async (id: string): Promise<number> => {
            const result = await request(createApp(domain)).get(
                `${domain === 'rury' ? '/api/orders-rury' : '/api/orders-studnie'}/${id}`
            );
            expect(result.status).toBe(200);
            const body = result.body?.data ?? result.body;
            const savedPosition = domain === 'rury' ? body.items[0] : body.wells[0];
            expect(Number.isSafeInteger(savedPosition.ID_PZK)).toBe(true);
            return savedPosition.ID_PZK;
        };

        const firstPositionId = await readPositionId(firstOrderId);
        const secondPositionId = await readPositionId(secondOrderId);
        expect(firstPositionId).not.toBe(secondPositionId);
    });

    if (domain === 'rury') {
        test('nadaje i zachowuje numery ID_PZK pozycji rur z PostgreSQL', async () => {
            const relatedOfferId = offerId(domain, 'position-id');
            const linkedOrderId = orderId(domain, 'position-id');
            await createOffer(domain, relatedOfferId, mockUser.id);
            createdOrders.rury.push(linkedOrderId);
            const app = createApp('rury');
            const first = {
                id: linkedOrderId,
                offerId: relatedOfferId,
                status: 'new',
                items: [{ uid: 'pipe-1', ID_PZK: 9001, productId: 'p-1' }]
            };

            expect(
                (
                    await request(app)
                        .put('/api/orders-rury')
                        .send({ data: [first] })
                ).status
            ).toBe(200);
            const created = await request(app).get(`/api/orders-rury/${linkedOrderId}`);
            const firstId = created.body.data.items[0].ID_PZK;
            expect(Number.isSafeInteger(firstId)).toBe(true);
            expect(firstId).not.toBe(9001);
            const createdStored = await prisma.orders_rury_rel.findUniqueOrThrow({
                where: { id: linkedOrderId },
                select: { data: true }
            });
            const createdStoredData = JSON.parse(String(createdStored.data));
            expect(createdStoredData.items[0]).not.toHaveProperty('ID_PZK');

            const patched = await request(app)
                .patch(`/api/orders-rury/${linkedOrderId}`)
                .send({
                    version: 1,
                    items: [{ uid: 'pipe-1', ID_PZK: 9901, productId: 'p-1', quantity: 3 }]
                });
            expect(patched.status).toBe(200);
            const afterPatch = await request(app).get(`/api/orders-rury/${linkedOrderId}`);
            expect(afterPatch.body.data.items[0].ID_PZK).toBe(firstId);
            const patchedStored = await prisma.orders_rury_rel.findUniqueOrThrow({
                where: { id: linkedOrderId },
                select: { data: true }
            });
            const patchedStoredData = JSON.parse(String(patchedStored.data));
            expect(patchedStoredData.items[0]).not.toHaveProperty('ID_PZK');

            const updated = await request(app)
                .put('/api/orders-rury')
                .send({
                    data: [
                        {
                            ...first,
                            items: [
                                { uid: 'pipe-2', ID_PZK: firstId, productId: 'p-2' },
                                { ...first.items[0], ID_PZK: 9002 }
                            ]
                        }
                    ]
                });
            expect(updated.status).toBe(200);
            const afterUpdate = await request(app).get(`/api/orders-rury/${linkedOrderId}`);
            const positions = afterUpdate.body.data.items;
            expect(positions.map((item: { uid: string }) => item.uid)).toEqual([
                'pipe-2',
                'pipe-1'
            ]);
            expect(positions[1].ID_PZK).toBe(firstId);
            expect(positions[0].ID_PZK).not.toBe(firstId);
            expect(positions[0].ID_PZK).not.toBe(9001);
            expect(positions[0].ID_PZK).not.toBe(9002);

            const removed = await request(app)
                .put('/api/orders-rury')
                .send({ data: [{ id: linkedOrderId, offerId: relatedOfferId, status: 'new' }] });
            expect(removed.status).toBe(200);
            const readded = await request(app)
                .put('/api/orders-rury')
                .send({
                    data: [
                        {
                            id: linkedOrderId,
                            offerId: relatedOfferId,
                            status: 'new',
                            items: [{ uid: 'pipe-1', ID_PZK: firstId, productId: 'p-1' }]
                        }
                    ]
                });
            expect(readded.status).toBe(200);
            const afterReadd = await request(app).get(`/api/orders-rury/${linkedOrderId}`);
            expect(afterReadd.body.data.items[0].ID_PZK).not.toBe(firstId);
        });
    }

    test('pozwala połączyć ofertę udostępnioną, a odbiorca share widzi zamówienie', async () => {
        const ownerId = 'link-offer-owner';
        const recipientId = 'link-recipient';
        const viewerId = 'link-viewer';
        const id = offerId(domain, 'shared');
        const linkedOrderId = orderId(domain, 'shared');
        await createOffer(domain, id, ownerId);
        await grantOfferShare(domain, id, ownerId, recipientId);
        await grantOfferShare(domain, id, ownerId, viewerId);
        mockUser = { id: recipientId, role: 'user', subUsers: [] };

        const response = await saveOrder(domain, linkedOrderId, id);
        expect(response.status).toBe(200);

        mockUser = { id: viewerId, role: 'user', subUsers: [] };
        const listResponse = await readOrders(domain);
        expect(listResponse.status).toBe(200);
        expect(listResponse.body.data.map((order: { id: string }) => order.id)).toContain(
            linkedOrderId
        );
        createdOrders[domain].push(linkedOrderId);
    });

    test('odrzuca ofertę obcą bez share oraz nieistniejącą, a brak oferty pozostaje dozwolony', async () => {
        const foreignId = offerId(domain, 'foreign');
        await createOffer(domain, foreignId, 'link-foreign-owner');

        const foreignOrderId = orderId(domain, 'foreign');
        const foreignResponse = await saveOrder(domain, foreignOrderId, foreignId);
        expect(foreignResponse.status).toBe(403);
        expect(foreignResponse.body).toEqual({
            error: 'Brak dostępu do powiązanej oferty',
            code: 'OFFER_ACCESS_DENIED'
        });
        expect(await readOrderOfferId(domain, foreignOrderId)).toBeUndefined();

        const missingOrderId = orderId(domain, 'missing');
        const missingResponse = await saveOrder(domain, missingOrderId, offerId(domain, 'missing'));
        expect(missingResponse.status).toBe(404);
        expect(missingResponse.body).toEqual({
            error: 'Powiązana oferta nie istnieje',
            code: 'OFFER_NOT_FOUND'
        });
        expect(await readOrderOfferId(domain, missingOrderId)).toBeUndefined();

        const unlinkedOrderId = orderId(domain, 'unlinked');
        const unlinkedResponse = await saveOrder(domain, unlinkedOrderId, '');
        expect(unlinkedResponse.status).toBe(200);
        createdOrders[domain].push(unlinkedOrderId);
    });

    test('odrzuca zmianę istniejącego powiązania na cudzą ofertę', async () => {
        const ownOfferId = offerId(domain, 'change-own');
        const foreignOfferId = offerId(domain, 'change-foreign');
        const linkedOrderId = orderId(domain, 'change');
        await createOffer(domain, ownOfferId, mockUser.id);
        await createOffer(domain, foreignOfferId, 'link-other-owner');
        const created = await saveOrder(domain, linkedOrderId, ownOfferId);
        expect(created.status).toBe(200);
        createdOrders[domain].push(linkedOrderId);

        const changed = await saveOrder(domain, linkedOrderId, foreignOfferId);
        expect(changed.status).toBe(403);
        expect(await readOrderOfferId(domain, linkedOrderId)).toBe(ownOfferId);
    });
});

afterAll(async () => {
    await prisma.document_shares.deleteMany({ where: { id: { in: createdShareIds } } });
    await prisma.orders_rury_rel.deleteMany({ where: { id: { in: createdOrders.rury } } });
    await prisma.orders_studnie_rel.deleteMany({ where: { id: { in: createdOrders.studnie } } });
    await prisma.offers_rel.deleteMany({ where: { id: { in: createdOffers.rury } } });
    await prisma.offers_studnie_rel.deleteMany({ where: { id: { in: createdOffers.studnie } } });
    await prisma.$disconnect();
});

test('ID_PZK ma jedną pulę dla pozycji rur i studni', async () => {
    const ruryOfferId = offerId('rury', 'cross-module-position');
    const studnieOfferId = offerId('studnie', 'cross-module-position');
    const ruryOrderId = orderId('rury', 'cross-module-position');
    const studnieOrderId = orderId('studnie', 'cross-module-position');
    await createOffer('rury', ruryOfferId, mockUser.id);
    await createOffer('studnie', studnieOfferId, mockUser.id);
    createdOrders.rury.push(ruryOrderId);
    createdOrders.studnie.push(studnieOrderId);

    const ruryResponse = await request(createApp('rury'))
        .put('/api/orders-rury')
        .send({
            data: [
                {
                    id: ruryOrderId,
                    offerId: ruryOfferId,
                    status: 'new',
                    items: [
                        {
                            uid: 'cross-module-source',
                            ID_PZK: Number.MAX_SAFE_INTEGER,
                            productId: 'p-1'
                        }
                    ]
                }
            ]
        });
    expect(ruryResponse.status).toBe(200);

    const studnieResponse = await request(createApp('studnie'))
        .put('/api/orders-studnie')
        .send({
            data: [
                {
                    id: studnieOrderId,
                    offerStudnieId: studnieOfferId,
                    status: 'new',
                    wells: [
                        {
                            id: 'cross-module-source',
                            ID_PZK: Number.MAX_SAFE_INTEGER - 1,
                            config: [{ productId: 'k-1', quantity: 1 }],
                            przejscia: []
                        }
                    ]
                }
            ]
        });
    expect(studnieResponse.status).toBe(200);

    const [ruryGet, studnieGet] = await Promise.all([
        request(createApp('rury')).get(`/api/orders-rury/${ruryOrderId}`),
        request(createApp('studnie')).get(`/api/orders-studnie/${studnieOrderId}`)
    ]);
    expect(ruryGet.status).toBe(200);
    expect(studnieGet.status).toBe(200);
    const ruryPositionId = ruryGet.body.data.items[0].ID_PZK;
    const studniePositionId = studnieGet.body.data.wells[0].ID_PZK;
    expect(Number.isSafeInteger(ruryPositionId)).toBe(true);
    expect(Number.isSafeInteger(studniePositionId)).toBe(true);
    expect(ruryPositionId).not.toBe(Number.MAX_SAFE_INTEGER);
    expect(studniePositionId).not.toBe(Number.MAX_SAFE_INTEGER - 1);
    expect(ruryPositionId).not.toBe(studniePositionId);
});
