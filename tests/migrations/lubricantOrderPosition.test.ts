import fs from 'node:fs';
import path from 'node:path';
import { addMigration, createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');
const TARGET_MIGRATION = '20261208110000_lubricant_order_position_id';

function migrationsBeforeTarget(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name < TARGET_MIGRATION)
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('lubricant order position migration', () => {
    it('adds a dedicated order identity with a required subtype and no offer identity', () => {
        const project = createIsolatedProject('lubricant-order-position', migrationsBeforeTarget());

        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query('INSERT INTO "orders_rury_rel" ("id") VALUES ($1)', ['order-rury']);
            project.query('INSERT INTO "orders_studnie_rel" ("id") VALUES ($1)', ['order-studnie']);
            addMigration(
                project,
                TARGET_MIGRATION,
                fs.readFileSync(
                    path.join(MIGRATIONS_DIR, TARGET_MIGRATION, 'migration.sql'),
                    'utf8'
                )
            );
            project.runPrisma(['migrate', 'deploy']);

            project.query(`
                WITH new_position AS (
                    INSERT INTO "order_positions" ("ID_PZK", "kind", "ruryOrderId", "sourceKey", "ordinal")
                    VALUES (901, 'lubricant', 'order-rury', NULL, 2147483647)
                    RETURNING "ID_PZK"
                )
                INSERT INTO "lubricant_order_positions" ("ID_PZK")
                SELECT "ID_PZK" FROM new_position
            `);
            project.query(`
                WITH new_position AS (
                    INSERT INTO "order_positions" ("ID_PZK", "kind", "studnieOrderId", "sourceKey", "ordinal")
                    VALUES (902, 'lubricant', 'order-studnie', NULL, 2147483647)
                    RETURNING "ID_PZK"
                )
                INSERT INTO "lubricant_order_positions" ("ID_PZK")
                SELECT "ID_PZK" FROM new_position
            `);

            expect(
                project.query<{ ID_PZK: string; kind: string; ruryOrderId: string | null }>(
                    `SELECT p."ID_PZK"::text AS "ID_PZK", p.kind, p."ruryOrderId"
                     FROM "order_positions" p
                     JOIN "lubricant_order_positions" l USING ("ID_PZK")
                     ORDER BY p."ID_PZK"`
                )
            ).toEqual([
                { ID_PZK: '901', kind: 'lubricant', ruryOrderId: 'order-rury' },
                { ID_PZK: '902', kind: 'lubricant', ruryOrderId: null }
            ]);
            expect(() =>
                project.query(`
                    WITH new_position AS (
                        INSERT INTO "order_positions" ("ID_PZK", "kind", "ruryOrderId", "sourceKey", "ordinal")
                        VALUES (903, 'lubricant', 'order-rury', NULL, 2147483647)
                        RETURNING "ID_PZK"
                    )
                    INSERT INTO "lubricant_order_positions" ("ID_PZK")
                    SELECT "ID_PZK" FROM new_position
                `)
            ).toThrow();

            expect(() =>
                project.query(
                    `INSERT INTO "order_positions" ("ID_PZK", "kind", "ruryOrderId")
                     VALUES (903, 'lubricant', 'order-rury')`
                )
            ).toThrow();
            const schemaDiff = project.runPrisma([
                'migrate',
                'diff',
                '--from-config-datasource',
                '--to-schema',
                project.schemaPath
            ]);
            expect(
                project.query<{ indexname: string }>(`
                    SELECT indexname
                    FROM pg_indexes
                    WHERE schemaname = current_schema()
                      AND indexname IN (
                          'uq_order_positions_rury_lubricant',
                          'uq_order_positions_studnie_lubricant'
                      )
                    ORDER BY indexname
                `)
            ).toEqual([
                { indexname: 'uq_order_positions_rury_lubricant' },
                { indexname: 'uq_order_positions_studnie_lubricant' }
            ]);
            expect(schemaDiff).not.toMatch(
                /lubricant_order_positions|order_positions_kind_header_check/i
            );
        } finally {
            project.cleanup();
        }
    });
});
