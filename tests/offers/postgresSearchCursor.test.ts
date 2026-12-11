import express from 'express';
import request from 'supertest';
import prisma from '../../src/prismaClient';
import searchRoutes from '../../src/routes/offers/search';

jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: import('express').Request, _res: unknown, next: () => void) => {
        Object.assign(req, { user: { id: 'cursor-test-user', role: 'admin' } });
        next();
    }
}));

const app = express();
app.use('/api/offers/search', searchRoutes);
const marker = 'cursorregression';
const summaryMarker = 'list-summary-regression';
const heavyMarker = 'large-item-count-regression';

beforeAll(async () => {
    await prisma.offers_rel.createMany({
        data: [
            { id: 'cursor-a', createdAt: '2026-11-03T00:00:00Z', offer_number: 'A' },
            { id: 'cursor-b', createdAt: '1793491200000', offer_number: 'B' },
            { id: 'cursor-tie', createdAt: '2026-11-02T00:00:00Z', offer_number: 'C' },
            { id: 'cursor-empty', createdAt: '2026-02-31', offer_number: null }
        ].map((row) => ({ ...row, clientName: marker, data: '{}' }))
    });
    await prisma.offers_studnie_rel.create({
        data: {
            id: 'cursor-tie',
            createdAt: '2026-11-02T00:00:00Z',
            offer_number: 'C',
            clientName: marker,
            data: '{}'
        }
    });
    await prisma.offers_rel.create({
        data: {
            id: 'cursor-heavy-offer',
            createdAt: '2026-11-04T00:00:00Z',
            offer_number: 'HEAVY',
            clientName: heavyMarker,
            data: JSON.stringify({ items: [{ productId: 'legacy-fallback' }] })
        }
    });
    await prisma.offer_items_rel.createMany({
        data: Array.from({ length: 1038 }, (_, index) => ({
            id: `cursor-heavy-item-${index}`,
            offerId: 'cursor-heavy-offer',
            productId: 'product',
            quantity: 1
        }))
    });
    await prisma.offers_rel.create({
        data: {
            id: 'cursor-legacy-offer',
            createdAt: '2026-11-06T00:00:00Z',
            offer_number: 'LEGACY',
            clientName: summaryMarker,
            data: JSON.stringify({
                items: [{ productId: 'legacy-a' }, { productId: 'legacy-b' }]
            })
        }
    });
    await prisma.offers_studnie_rel.create({
        data: {
            id: 'cursor-list-price',
            createdAt: '2026-11-05T00:00:00Z',
            offer_number: 'LIST-PRICE',
            clientName: summaryMarker,
            listDisplayPrice: 225.25,
            data: JSON.stringify({ wellsExport: [{ totalPrice: 999 }] })
        }
    });
});

afterAll(async () => {
    await prisma.offer_items_rel.deleteMany({ where: { offerId: 'cursor-heavy-offer' } });
    await prisma.offers_rel.deleteMany({ where: { clientName: marker } });
    await prisma.offers_rel.deleteMany({ where: { clientName: summaryMarker } });
    await prisma.offers_rel.deleteMany({ where: { clientName: heavyMarker } });
    await prisma.offers_studnie_rel.deleteMany({ where: { clientName: marker } });
    await prisma.offers_studnie_rel.deleteMany({ where: { clientName: summaryMarker } });
    await prisma.$disconnect();
});

async function walkPages(sort: string, order: string): Promise<string[]> {
    const result: string[] = [];
    let cursor = {};
    for (let page = 0; page < 6; page++) {
        const response = await request(app)
            .get('/api/offers/search')
            .query({
                q: marker,
                sort,
                order,
                limit: 1,
                ...cursor
            });
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        result.push(`${response.body.nextCursorType ?? 'last'}/${response.body.data[0].id}`);
        if (!response.body.hasMore) return result;
        cursor = {
            cursor: response.body.nextCursor,
            cursorId: response.body.nextCursorId,
            cursorType: response.body.nextCursorType
        };
    }
    throw new Error('Search did not reach the end of its cursor pages');
}

test('paginates PostgreSQL by offer number, including null and identical cross-table keys', async () => {
    expect(await walkPages('offer_number', 'asc')).toEqual([
        'rury/cursor-empty',
        'rury/cursor-a',
        'rury/cursor-b',
        'rury/cursor-tie',
        'last/cursor-tie'
    ]);
    expect(await walkPages('offer_number', 'desc')).toEqual([
        'studnie/cursor-tie',
        'rury/cursor-tie',
        'rury/cursor-b',
        'rury/cursor-a',
        'last/cursor-empty'
    ]);
});

test('normalizes epoch dates and keeps malformed historical dates out of date filters', async () => {
    expect(await walkPages('createdAt', 'desc')).toEqual([
        'rury/cursor-a',
        'studnie/cursor-tie',
        'rury/cursor-tie',
        'rury/cursor-b',
        'last/cursor-empty'
    ]);
    const response = await request(app).get('/api/offers/search').query({
        q: marker,
        dateFrom: '2026-01-01'
    });
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(4);
});

test('projects large Rury item counts after pagination without returning item details', async () => {
    const response = await request(app)
        .get('/api/offers/search')
        .query({ q: heavyMarker, type: 'offer', limit: 1 });

    expect(response.status).toBe(200);
    expect(response.body.data[0].id).toBe('cursor-heavy-offer');
    expect(response.body.data[0].data.itemsCount).toBe(1038);
    expect(response.body.data[0].data.items).toBeUndefined();
    expect(JSON.stringify(response.body.data)).not.toContain('legacy-fallback');
});

test('uses the paged JSON fallback when a legacy Rury offer has no relational items', async () => {
    const response = await request(app)
        .get('/api/offers/search')
        .query({ q: summaryMarker, type: 'offer', limit: 5 });

    expect(response.status).toBe(200);
    const legacy = response.body.data.find(
        (offer: { id: string }) => offer.id === 'cursor-legacy-offer'
    );
    expect(legacy?.data.itemsCount).toBe(2);
    expect(legacy?.data.items).toBeUndefined();
});

test('uses the persisted Studnie price projection in the slim search response', async () => {
    const response = await request(app)
        .get('/api/offers/search')
        .query({ q: summaryMarker, type: 'studnia_oferta', limit: 1 });

    expect(response.status).toBe(200);
    expect(response.body.data[0].data.wellsExportTotal).toBe(225.25);
    expect(response.body.data[0].data.wellsExport).toBeUndefined();
});
