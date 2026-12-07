import fs from 'node:fs';
import path from 'node:path';
import { addMigration, createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');
const TARGET_MIGRATION = '20261207120000_lubricant_product_index';

function migrationsBeforeTarget(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name < TARGET_MIGRATION)
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('lubricant product index migration', () => {
    it('sets the default index on existing versions without changing their version hash', () => {
        const project = createIsolatedProject('lubricant-product-index', migrationsBeforeTarget());

        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query(
                `INSERT INTO "PricelistVersion" (id, type, seq, version, status, "effectiveFrom", sha256)
                 VALUES ('lubricant-v1', 'lubricant', 1, 'Lv1-20261207', 'APPROVED', '2026-12-07T00:00:00.000Z', $1)`,
                ['a'.repeat(64)]
            );
            project.query(
                `INSERT INTO "pricelist_item_lubricant"
                    (id, "versionId", "pricePerKg", "packageKg", rates, "qualifyingSealTypes")
                 VALUES ('lubricant-v1:config', 'lubricant-v1', 45, 5,
                    '[{"dn":"200","kgPerConnection":0.07}]'::jsonb, '{"GSG":true}'::jsonb)`
            );
            addMigration(
                project,
                TARGET_MIGRATION,
                fs.readFileSync(
                    path.join(MIGRATIONS_DIR, TARGET_MIGRATION, 'migration.sql'),
                    'utf8'
                )
            );
            project.runPrisma(['migrate', 'deploy']);

            expect(
                project.query<{ productIndex: string }>(
                    'SELECT "productIndex" FROM "pricelist_item_lubricant" WHERE id = $1',
                    ['lubricant-v1:config']
                )
            ).toEqual([{ productIndex: 'Y-S-ADHP' }]);
            expect(
                project.query<{ sha256: string }>(
                    'SELECT sha256 FROM "PricelistVersion" WHERE id = $1',
                    ['lubricant-v1']
                )
            ).toEqual([{ sha256: 'a'.repeat(64) }]);
        } finally {
            project.cleanup();
        }
    });
});
