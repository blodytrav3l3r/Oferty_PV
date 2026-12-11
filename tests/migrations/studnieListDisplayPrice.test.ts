import fs from 'node:fs';
import path from 'node:path';
import { addMigration, createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');
const TARGET_MIGRATION = '20261211120000_studnie_list_display_price';

function migrationsBeforeTarget(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name < TARGET_MIGRATION)
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('Studnie list display price migration', () => {
    it('adds a nullable decimal projection and preserves legacy offers', () => {
        const project = createIsolatedProject(
            'studnie-list-display-price',
            migrationsBeforeTarget()
        );
        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query('INSERT INTO "offers_studnie_rel" (id, data) VALUES ($1, $2)', [
                'legacy-list-price',
                JSON.stringify({ wellsExport: [{ totalPrice: 225 }] })
            ]);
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
                project.query<{ listDisplayPrice: string | null }>(
                    'SELECT "listDisplayPrice" FROM "offers_studnie_rel" WHERE id = $1',
                    ['legacy-list-price']
                )
            ).toEqual([{ listDisplayPrice: null }]);
        } finally {
            project.cleanup();
        }
    });
});
