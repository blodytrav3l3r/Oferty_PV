// @ts-ignore - script .cjs bez deklaracji typow
import { backfillStudnieListDisplayPrices } from '../../scripts/backfill-studnie-list-display-price.cjs';

interface BackfillTestRow {
    id: string;
    data: string;
    listDisplayPrice?: number | null;
}

interface FindManyQuery {
    where: { id?: { gt: string }; listDisplayPrice: null };
    take: number;
}

interface UpdateQuery {
    where: { id: string; data: string; listDisplayPrice: null };
    data: { listDisplayPrice: number };
}

function createDatabase(rows: BackfillTestRow[]) {
    const calls: {
        reads: FindManyQuery[];
        writes: UpdateQuery[];
    } = { reads: [], writes: [] };
    const database = {
        offers_studnie_rel: {
            async findMany(query: FindManyQuery) {
                calls.reads.push(query);
                const afterId = query.where.id?.gt ?? '';
                return rows
                    .filter((row) => row.id > afterId && row.listDisplayPrice == null)
                    .sort((left, right) => String(left.id).localeCompare(String(right.id)))
                    .slice(0, query.take);
            },
            async updateMany(query: UpdateQuery) {
                calls.writes.push(query);
                return { count: query.where.id === 'a-changed' ? 0 : 1 };
            }
        }
    };
    return { calls, database };
}

describe('Studnie list display price backfill', () => {
    test('dry run reports eligible legacy summaries without writing', async () => {
        const { calls, database } = createDatabase([
            { id: 'a', data: JSON.stringify({ wellsExport: [{ totalPrice: 225 }] }) },
            { id: 'b', data: JSON.stringify({ totalNetto: 500 }) }
        ]);

        const report = await backfillStudnieListDisplayPrices(database, {
            apply: false,
            batchSize: 1
        });

        expect(report).toEqual({
            scanned: 2,
            eligible: 1,
            updated: 0,
            skipped: 1,
            changedDuringScan: 0
        });
        expect(calls.writes).toHaveLength(0);
        expect(calls.reads).toHaveLength(3);
    });

    test('apply uses bounded batches and compare-and-set updates', async () => {
        const { calls, database } = createDatabase([
            { id: 'a-changed', data: JSON.stringify({ wellsExport: [{ totalPrice: 225 }] }) },
            {
                id: 'b',
                data: JSON.stringify({ wellsExport: [{ totalPrice: 1.005 }, { totalPrice: 2 }] })
            }
        ]);

        const report = await backfillStudnieListDisplayPrices(database, {
            apply: true,
            batchSize: 1
        });

        expect(report).toEqual({
            scanned: 2,
            eligible: 2,
            updated: 1,
            skipped: 0,
            changedDuringScan: 1
        });
        expect(calls.writes[0].where).toEqual({
            id: 'a-changed',
            data: JSON.stringify({ wellsExport: [{ totalPrice: 225 }] }),
            listDisplayPrice: null
        });
        expect(calls.writes[1].data).toEqual({ listDisplayPrice: 3.01 });
        expect(calls.reads[1].where).toMatchObject({ id: { gt: 'a-changed' } });
    });

    test('rejects unsafe batch sizes', async () => {
        await expect(
            backfillStudnieListDisplayPrices(createDatabase([]).database, { batchSize: 1001 })
        ).rejects.toThrow('batchSize must be an integer');
    });
});
