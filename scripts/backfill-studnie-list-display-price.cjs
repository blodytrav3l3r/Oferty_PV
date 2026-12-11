#!/usr/bin/env node
require('dotenv/config');
require('ts-node/register');
const { deriveStudnieListDisplayPrice } = require('../src/utils/studnieListDisplayPrice.ts');

const DEFAULT_BATCH_SIZE = 200;

async function backfillStudnieListDisplayPrices(
    database,
    { apply = false, batchSize = DEFAULT_BATCH_SIZE } = {}
) {
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
        throw new Error('batchSize must be an integer between 1 and 1000');
    }

    const report = { scanned: 0, eligible: 0, updated: 0, skipped: 0, changedDuringScan: 0 };
    let afterId;

    while (true) {
        const rows = await database.offers_studnie_rel.findMany({
            where: {
                listDisplayPrice: null,
                ...(afterId ? { id: { gt: afterId } } : {})
            },
            orderBy: { id: 'asc' },
            take: batchSize,
            select: { id: true, data: true }
        });
        if (rows.length === 0) break;

        report.scanned += rows.length;
        afterId = rows[rows.length - 1].id;
        for (const row of rows) {
            const price = deriveStudnieListDisplayPrice(row.data);
            if (price === null) {
                report.skipped++;
                continue;
            }
            report.eligible++;
            if (!apply) continue;

            const result = await database.offers_studnie_rel.updateMany({
                where: { id: row.id, data: row.data, listDisplayPrice: null },
                data: { listDisplayPrice: price }
            });
            if (result.count === 1) report.updated++;
            else report.changedDuringScan++;
        }
    }

    return report;
}

async function main() {
    const { default: prisma } = require('../src/prismaClient.ts');
    try {
        const apply = process.argv.includes('--apply');
        const report = await backfillStudnieListDisplayPrices(prisma, { apply });
        console.log(
            apply ? '[APPLY] Studnie list price backfill' : '[DRY RUN] Studnie list price backfill'
        );
        console.log(`Scanned: ${report.scanned}`);
        console.log(`Eligible: ${report.eligible}`);
        console.log(`Updated: ${report.updated}`);
        console.log(`Skipped (missing/invalid wellsExport): ${report.skipped}`);
        console.log(`Changed during scan: ${report.changedDuringScan}`);
        if (!apply) console.log('Rerun with --apply to write eligible values.');
    } finally {
        await prisma.$disconnect();
    }
}

if (require.main === module) {
    main().catch((error) => {
        console.error(
            'Studnie list price backfill failed:',
            error instanceof Error ? error.message : String(error)
        );
        process.exitCode = 1;
    });
}

module.exports = { backfillStudnieListDisplayPrices };
