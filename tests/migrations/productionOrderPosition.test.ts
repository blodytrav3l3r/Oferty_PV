import fs from 'node:fs';
import path from 'node:path';
import { addMigration, createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');
const TARGET_MIGRATION = '20261203180000_production_order_position_identity';

function migrationsBeforeTarget(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name < TARGET_MIGRATION)
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('production order position identity migration', () => {
    it('backfills exact order/well matches and restricts deleting referenced positions', () => {
        const project = createIsolatedProject('production-position', migrationsBeforeTarget());

        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query('INSERT INTO "orders_studnie_rel" ("id") VALUES ($1)', ['order-1']);
            project.query(
                `WITH position AS (
                    INSERT INTO "order_positions" ("kind", "studnieOrderId", "sourceKey")
                    VALUES ('studnie', 'order-1', 'well-1') RETURNING "ID_PZK"
                 )
                 INSERT INTO "studnie_order_positions" ("ID_PZK")
                 SELECT "ID_PZK" FROM position`
            );
            project.query(
                `INSERT INTO "production_orders_rel" ("id", "orderId", "wellId")
                 VALUES ('pz-order', 'order-1', 'well-1'), ('pz-offer', '', 'well-1')`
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
            const schemaDiff = project.runPrisma([
                'migrate',
                'diff',
                '--from-config-datasource',
                '--to-schema',
                project.schemaPath
            ]);
            expect(schemaDiff).not.toMatch(
                /production_orders_rel_ID_PZK|uq_order_positions_studnie_identity/i
            );

            const fkIndex = project.query<{ indexname: string }>(
                `SELECT index_class.relname AS indexname
                 FROM pg_index AS index_metadata
                 JOIN pg_class AS table_class ON table_class.oid = index_metadata.indrelid
                 JOIN pg_namespace AS table_namespace ON table_namespace.oid = table_class.relnamespace
                 JOIN pg_class AS index_class ON index_class.oid = index_metadata.indexrelid
                 WHERE table_namespace.nspname = current_schema()
                   AND table_class.relname = 'production_orders_rel'
                   AND index_class.relname = 'idx_production_orders_rel_position_fk'
                   AND index_metadata.indisvalid
                   AND index_metadata.indisready
                   AND NOT index_metadata.indisunique
                   AND index_metadata.indpred IS NULL
                   AND index_metadata.indexprs IS NULL
                   AND index_metadata.indnkeyatts = 3
                   AND index_metadata.indnatts = 3
                   AND (
                       SELECT array_agg(attribute.attname::text ORDER BY indexed_column.ordinality)
                       FROM unnest(index_metadata.indkey) WITH ORDINALITY AS indexed_column(attnum, ordinality)
                       JOIN pg_attribute AS attribute
                         ON attribute.attrelid = table_class.oid
                        AND attribute.attnum = indexed_column.attnum
                   ) = ARRAY['ID_PZK', 'orderId', 'wellId']::text[]`
            );
            expect(fkIndex).toHaveLength(1);

            const links = project.query<{ id: string; ID_PZK: string | null }>(
                `SELECT id, "ID_PZK"::text AS "ID_PZK"
                 FROM "production_orders_rel" ORDER BY id`
            );
            expect(links).toEqual([
                { id: 'pz-offer', ID_PZK: null },
                { id: 'pz-order', ID_PZK: expect.any(String) }
            ]);
            const positionId = links.find((link) => link.id === 'pz-order')?.ID_PZK;
            expect(positionId).toBeDefined();
            expect(() =>
                project.query(
                    'UPDATE "production_orders_rel" SET "ID_PZK" = $1::bigint WHERE id = $2',
                    ['999999', 'pz-order']
                )
            ).toThrow();
            expect(() =>
                project.query('UPDATE "production_orders_rel" SET "ID_PZK" = NULL WHERE id = $1', [
                    'pz-order'
                ])
            ).toThrow();
            expect(() =>
                project.query('DELETE FROM "orders_studnie_rel" WHERE id = $1', ['order-1'])
            ).toThrow();
        } finally {
            project.cleanup();
        }
    });

    it('aborts instead of guessing when an order-linked PZ has no exact well match', () => {
        const project = createIsolatedProject(
            'production-position-unmatched',
            migrationsBeforeTarget()
        );

        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query('INSERT INTO "orders_studnie_rel" ("id") VALUES ($1)', ['order-1']);
            project.query(
                `INSERT INTO "production_orders_rel" ("id", "orderId", "wellId")
                 VALUES ('pz-unmatched', 'order-1', 'missing-well')`
            );
            addMigration(
                project,
                TARGET_MIGRATION,
                fs.readFileSync(
                    path.join(MIGRATIONS_DIR, TARGET_MIGRATION, 'migration.sql'),
                    'utf8'
                )
            );

            expect(() => project.runPrisma(['migrate', 'deploy'])).toThrow();
        } finally {
            project.cleanup();
        }
    });
});
