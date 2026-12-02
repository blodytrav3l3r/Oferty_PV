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
        const wells = [
            {
                id: 'studnie-1',
                data: JSON.stringify({
                    wells: [
                        {
                            id: 'well-1',
                            config: [{ productId: 'ring-1', quantity: 2 }],
                            przejscia: [{ customName: 'przejscie', customPrice: 12.5 }]
                        }
                    ]
                })
            }
        ];

        const plan = buildOrderPositionBackfillPlan(pipes, wells);

        expect(plan).toEqual({
            scanned: 3,
            positions: 3,
            missingSourceKeys: 1,
            nullDocuments: 1,
            structuralIssues: { 'sql-null': 1, 'unclassified-object-keys': 1 },
            fieldInventory: expect.objectContaining({
                '$.items': { types: { array: 1 }, nulls: 0, documents: 1 },
                '$.items[]': { types: { object: 2 }, nulls: 0, documents: 1 },
                '$.items[].uid': { types: { string: 1 }, nulls: 0, documents: 1 },
                '$.items[].productId': { types: { string: 2 }, nulls: 0, documents: 1 },
                '$.customField.<dynamic-key>': {
                    types: { boolean: 1 },
                    nulls: 0,
                    documents: 1
                },
                '$.wells': { types: { array: 1 }, nulls: 0, documents: 1 },
                '$.wells[].id': { types: { string: 1 }, nulls: 0, documents: 1 },
                '$.wells[].config[].productId': {
                    types: { string: 1 },
                    nulls: 0,
                    documents: 1
                },
                '$.wells[].config[].quantity': {
                    types: { number: 1 },
                    nulls: 0,
                    documents: 1
                },
                '$.wells[].przejscia[].customName': {
                    types: { string: 1 },
                    nulls: 0,
                    documents: 1
                },
                '$.wells[].przejscia[].customPrice': {
                    types: { number: 1 },
                    nulls: 0,
                    documents: 1
                }
            })
        });
        expect(JSON.parse(pipes[0].data!).customField).toEqual({ keep: true });
        expect(plan.scanned - plan.fieldInventory['$.items[].productId'].documents).toBe(2);
    });

    test('inventories nulls and malformed structures without exposing document values', () => {
        const plan = buildOrderPositionBackfillPlan(
            [
                { id: 'bad-json', data: '{"customerSecret":' },
                { id: 'bad-root', data: '[]' },
                { id: 'bad-array', data: JSON.stringify({ items: {} }) },
                { id: 'missing-array', data: JSON.stringify({ legacyValue: 1 }) },
                { id: 'bad-position', data: JSON.stringify({ items: [null] }) },
                { id: 'unsafe-integer', data: '{"items":[],"legacyNumber":9007199254740993}' },
                { id: 'exact-large-integer', data: '{"items":[],"legacyNumber":9007199254740992}' },
                { id: 'unsafe-decimal', data: '{"items":[],"legacyDecimal":1.234567890123456789}' },
                { id: 'underflow-number', data: '{"items":[],"legacyTiny":1e-9999}' },
                {
                    id: 'long-underflow-exponent',
                    data: '{"items":[],"legacyTiny":1e-' + '9'.repeat(10_000) + '}'
                },
                {
                    id: 'null-field',
                    data: JSON.stringify({ items: [{ uid: 'pipe-null', legacyValue: null }] })
                }
            ],
            []
        );

        expect(plan.structuralIssues).toEqual({
            'invalid-json': 1,
            'invalid-root': 1,
            'invalid-position-collection': 1,
            'missing-position-collection': 1,
            'invalid-position': 1,
            'unsafe-number': 4
        });
        expect(plan.fieldInventory['$.items[].legacyValue']).toEqual({
            types: { null: 1 },
            nulls: 1,
            documents: 1
        });
        expect(JSON.stringify(plan)).not.toContain('customerSecret');
        expect(JSON.stringify(plan)).not.toContain('pipe-null');
    });

    test('reports duplicate stable keys instead of assigning ambiguous IDs', () => {
        const data = JSON.stringify({ items: [{ uid: 'duplicate' }, { uid: 'duplicate' }] });
        const plan = buildOrderPositionBackfillPlan([{ id: 'duplicate-order', data }], []);
        expect(plan.structuralIssues).toEqual({ 'duplicate-source-key': 1 });
    });

    test('redacts dynamic keys in legacy maps while inventorying legacy well object shapes', () => {
        const plan = buildOrderPositionBackfillPlan(
            [],
            [
                {
                    id: 'legacy-wells',
                    data: JSON.stringify({
                        wells: { 'private-well-id': { dn: 1200 } },
                        legacyMap: {
                            Alice: { value: 1 },
                            'person@example.com': { value: 2 },
                            customer123: { value: 3 },
                            externalIdA: { value: 4 }
                        }
                    })
                }
            ]
        );

        expect(plan.structuralIssues).toEqual({
            'legacy-wells-object': 1,
            'unclassified-object-keys': 1
        });
        expect(plan.fieldInventory['$.wells.<dynamic-key>.dn']).toEqual({
            types: { number: 1 },
            nulls: 0,
            documents: 1
        });
        expect(plan.fieldInventory['$.legacyMap.<dynamic-key>.<dynamic-key>']).toEqual({
            types: { number: 4 },
            nulls: 0,
            documents: 1
        });
        expect(JSON.stringify(plan)).not.toContain('private-well-id');
        expect(JSON.stringify(plan)).not.toContain('Alice');
        expect(JSON.stringify(plan)).not.toContain('person@example.com');
        expect(JSON.stringify(plan)).not.toContain('customer123');
        expect(JSON.stringify(plan)).not.toContain('externalIdA');
    });

    test('fails closed at inventory depth and document size limits', () => {
        const deep = Array.from({ length: 140 }).reduce<Record<string, unknown>>(
            (value) => ({ child: value }),
            {}
        );
        const plan = buildOrderPositionBackfillPlan(
            [
                { id: 'deep', data: JSON.stringify({ items: [], deep }) },
                {
                    id: 'oversized',
                    data: JSON.stringify({ items: [], value: 'x'.repeat(1_000_001) })
                }
            ],
            []
        );

        expect(plan.structuralIssues).toEqual({
            'inventory-depth-limit': 1,
            'document-size-limit': 1,
            'unclassified-object-keys': 1
        });
    });

    test('fails closed when the inventory node limit is reached', () => {
        const plan = buildOrderPositionBackfillPlan(
            [{ id: 'many-nodes', data: JSON.stringify({ items: Array(100_001).fill(null) }) }],
            []
        );

        expect(plan.structuralIssues['inventory-node-limit']).toBeGreaterThan(0);
        expect(plan.structuralIssues['invalid-position']).toBe(100_001);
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
