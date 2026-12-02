import {
    assertTestDatabaseTarget,
    backfillOrderPositions,
    buildOrderPositionBackfillPlan
} from '../../scripts/backfill-order-position-ids';
import prisma from '../../src/prismaClient';

describe('ID_PZK order backfill preflight', () => {
    test('allows only local test databases', () => {
        expect(() =>
            assertTestDatabaseTarget('postgresql://tester:secret@127.0.0.1/sok_test')
        ).not.toThrow();
        expect(() =>
            assertTestDatabaseTarget(
                'postgresql://tester:secret@db.example.com/sok?sslmode=verify-full'
            )
        ).toThrow(/host must be a local test service/);
    });

    test('counts positions, null documents and missing source keys without changing source payload', () => {
        const pipes = [
            {
                id: 'rury-1',
                data: JSON.stringify({
                    items: [{ uid: 'pipe-1', productId: 'p-1' }, { productId: 'p-2' }],
                    customField: { keep: true }
                })
            },
            { id: 'rury-null', data: null }
        ];
        const wells = [{ id: 'studnie-1', data: JSON.stringify({ wells: [{ id: 'well-1' }] }) }];

        const plan = buildOrderPositionBackfillPlan(pipes, wells);

        expect(plan).toEqual({
            scanned: 3,
            positions: 3,
            missingSourceKeys: 1,
            nullDocuments: 1
        });
        expect(JSON.parse(pipes[0].data!).customField).toEqual({ keep: true });
    });

    test('fails preflight on malformed JSON, non-object roots and invalid position arrays', () => {
        expect(() => buildOrderPositionBackfillPlan([{ id: 'bad', data: '{' }], [])).toThrow(
            /Nieprawidłowy JSON/
        );
        expect(() => buildOrderPositionBackfillPlan([{ id: 'bad', data: '[]' }], [])).toThrow(
            /Nieprawidłowy dokument/
        );
        expect(() =>
            buildOrderPositionBackfillPlan([{ id: 'bad', data: JSON.stringify({ items: {} }) }], [])
        ).toThrow(/Nieprawidłowa tablica/);
    });

    test('fails preflight for duplicate stable keys instead of assigning ambiguous IDs', () => {
        const data = JSON.stringify({ items: [{ uid: 'duplicate' }, { uid: 'duplicate' }] });
        expect(() => buildOrderPositionBackfillPlan([{ id: 'duplicate-order', data }], [])).toThrow(
            /Powielony klucz/
        );
    });
});

describe('ID_PZK order backfill (PostgreSQL)', () => {
    const orderId = `backfill-pipe-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    beforeAll(async () => {
        await prisma.orders_rury_rel.create({
            data: {
                id: orderId,
                status: 'new',
                data: JSON.stringify({
                    items: [
                        { uid: 'pipe-backfill-1', ID_PZK: 9901, productId: 'p-1', oldField: 17 }
                    ],
                    topLevelField: { preserve: true }
                })
            }
        });
    });

    afterAll(async () => {
        await prisma.orders_rury_rel.deleteMany({ where: { id: orderId } });
    });

    test('preserves unknown fields, ignores imported IDs and is idempotent', async () => {
        const row = await prisma.orders_rury_rel.findUnique({
            where: { id: orderId },
            select: { id: true, data: true }
        });
        expect(row).not.toBeNull();
        await backfillOrderPositions(row!, 'rury');

        const saved = await prisma.orders_rury_rel.findUniqueOrThrow({ where: { id: orderId } });
        const data = JSON.parse(saved.data!) as Record<string, unknown>;
        const item = (data['items'] as Array<Record<string, unknown>>)[0];
        const firstId = item['ID_PZK'];
        expect(Number.isSafeInteger(firstId)).toBe(true);
        expect(firstId).not.toBe(9901);
        expect(item).toMatchObject({ uid: 'pipe-backfill-1', productId: 'p-1', oldField: 17 });
        expect(data['topLevelField']).toEqual({ preserve: true });

        await backfillOrderPositions({ id: orderId, data: saved.data }, 'rury');
        const repeated = await prisma.orders_rury_rel.findUniqueOrThrow({ where: { id: orderId } });
        const repeatedData = JSON.parse(repeated.data!) as Record<string, unknown>;
        expect((repeatedData['items'] as Array<Record<string, unknown>>)[0]['ID_PZK']).toBe(
            firstId
        );
    });
});
