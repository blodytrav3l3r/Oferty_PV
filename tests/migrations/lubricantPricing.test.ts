import fs from 'node:fs';
import path from 'node:path';
import { addMigration, createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');
const TARGET_MIGRATION = '20261207100000_lubricant_pricelist_catalog';

function migrationsBeforeTarget(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name < TARGET_MIGRATION)
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('lubricant pricing migration', () => {
    it('adds gasket metadata without mutating approved pricelist rows or checksums', () => {
        const project = createIsolatedProject('lubricant-pricing', migrationsBeforeTarget());

        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query(
                `INSERT INTO "PricelistVersion" (id, type, seq, version, status, "effectiveFrom", sha256)
                 VALUES ('studnie-v1', 'studnie', 1, 'Sv1-20261201', 'APPROVED', '2026-12-01T00:00:00.000Z', $1)`,
                ['a'.repeat(64)]
            );
            project.query(
                `INSERT INTO "PricelistItemStudnie" (id, "versionId", name, category, "componentType")
                 VALUES
                    ('gsg', 'studnie-v1', 'Uszczelka GSG DN1000', 'Uszczelki studni', 'uszczelka'),
                    ('nbr', 'studnie-v1', 'Uszczelka GSG DN1000 z NBR', 'Uszczelki studni', 'uszczelka'),
                    ('sdv', 'studnie-v1', 'Uszczelka SDV DN1000', 'Uszczelki studni', 'uszczelka'),
                    ('sdv-po', 'studnie-v1', 'Uszczelka SDV DN1000 z pierścieniem odciążającym', 'Uszczelki studni', 'uszczelka'),
                    ('krag', 'studnie-v1', 'Krąg DN1000', 'Kręgi', 'krag')`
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

            const rows = project.query<{ id: string; sealTypeId: string | null }>(
                `SELECT id, "sealTypeId" FROM "PricelistItemStudnie" ORDER BY id`
            );
            expect(rows).toEqual([
                { id: 'gsg', sealTypeId: null },
                { id: 'krag', sealTypeId: null },
                { id: 'nbr', sealTypeId: null },
                { id: 'sdv', sealTypeId: null },
                { id: 'sdv-po', sealTypeId: null }
            ]);
            expect(
                project.query<{ sha256: string }>(
                    'SELECT sha256 FROM "PricelistVersion" WHERE id = $1',
                    ['studnie-v1']
                )
            ).toEqual([{ sha256: 'a'.repeat(64) }]);
        } finally {
            project.cleanup();
        }
    });
});
