import fs from 'node:fs';
import path from 'node:path';
import { createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');

function postgresMigrations(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .filter((entry) => fs.existsSync(path.join(MIGRATIONS_DIR, entry, 'migration.sql')))
        .sort();
}

describe('shared relational order position identity', () => {
    it('enforces one typed, complete position and does not reuse sequence values', () => {
        const project = createIsolatedProject('order-positions', postgresMigrations());

        try {
            project.runPrisma(['migrate', 'deploy']);
            const schemaDiff = project.runPrisma([
                'migrate',
                'diff',
                '--from-config-datasource',
                '--to-schema',
                project.schemaPath
            ]);
            expect(schemaDiff).not.toMatch(/order_positions/i);

            const subitemTables = project.query<{ table_name: string }>(
                `SELECT table_name FROM information_schema.tables
                 WHERE table_schema = current_schema()
                   AND table_name IN (
                     'studnie_order_position_configs',
                     'studnie_order_position_transitions'
                   )
                 ORDER BY table_name`
            );
            expect(subitemTables).toEqual([
                { table_name: 'studnie_order_position_configs' },
                { table_name: 'studnie_order_position_transitions' }
            ]);

            const childConstraints = project.query<{ table_name: string; constraint_name: string }>(
                `SELECT tc.table_name, tc.constraint_name
                 FROM information_schema.table_constraints tc
                 WHERE tc.table_schema = current_schema()
                   AND tc.constraint_type = 'FOREIGN KEY'
                   AND tc.table_name IN (
                     'studnie_order_position_configs',
                     'studnie_order_position_transitions'
                   )
                 ORDER BY tc.table_name`
            );
            expect(childConstraints).toEqual([
                {
                    table_name: 'studnie_order_position_configs',
                    constraint_name: 'studnie_order_position_configs_ID_PZK_fkey'
                },
                {
                    table_name: 'studnie_order_position_transitions',
                    constraint_name: 'studnie_order_position_transitions_ID_PZK_fkey'
                }
            ]);

            const positionPresenceColumns = project.query<{ column_name: string }>(
                `SELECT column_name FROM information_schema.columns
                 WHERE table_schema = current_schema()
                   AND table_name = 'studnie_order_positions'
                   AND column_name IN ('configState', 'transitionsState')
                 ORDER BY column_name`
            );
            expect(positionPresenceColumns).toEqual([
                { column_name: 'configState' },
                { column_name: 'transitionsState' }
            ]);

            const sequence = project.query<{ cycle: boolean; max_value: string }>(
                `SELECT max_value::text AS max_value, cycle FROM pg_sequences
                 WHERE schemaname = current_schema() AND sequencename = 'order_positions_ID_PZK_seq'`
            );
            expect(sequence).toEqual([{ max_value: '9007199254740991', cycle: false }]);
            expect(
                project.query<{ column_default: string | null }>(
                    `SELECT column_default FROM information_schema.columns
                     WHERE table_schema = current_schema()
                       AND table_name = 'order_positions' AND column_name = 'ID_PZK'`
                )
            ).toEqual([{ column_default: null }]);

            project.query('INSERT INTO "orders_rury_rel" ("id") VALUES ($1)', ['rury-order-1']);
            const parent = project.query<{ ID_PZK: string }>(
                `WITH new_position AS (
                    INSERT INTO "order_positions" ("ID_PZK", "kind", "ruryOrderId")
                    VALUES (nextval('"order_positions_ID_PZK_seq"'), 'rury', 'rury-order-1')
                    RETURNING "ID_PZK"
                 )
                 INSERT INTO "rury_order_positions" ("ID_PZK")
                 SELECT "ID_PZK" FROM new_position
                 RETURNING "ID_PZK"`
            )[0];
            expect(parent.ID_PZK).toBe('1');

            const allocatedAfterDelete = project.query<{ ID_PZK: string }>(
                `DELETE FROM "order_positions" WHERE "ID_PZK" = $1::bigint
                 RETURNING "ID_PZK"`,
                [parent.ID_PZK]
            )[0].ID_PZK;
            const nextId = project.query<{ id: string }>(
                `SELECT nextval('"order_positions_ID_PZK_seq"')::text AS id`
            )[0].id;
            expect(BigInt(nextId)).toBeGreaterThan(BigInt(allocatedAfterDelete));

            project.query(`
                DO $$
                DECLARE
                    rolled_back_id BIGINT;
                    next_id BIGINT;
                BEGIN
                    BEGIN
                        rolled_back_id := nextval('"order_positions_ID_PZK_seq"');
                        RAISE EXCEPTION 'rollback allocation test';
                    EXCEPTION WHEN raise_exception THEN
                        next_id := nextval('"order_positions_ID_PZK_seq"');
                    END;

                    IF next_id <= rolled_back_id THEN
                        RAISE EXCEPTION 'Sequence reused an ID after rollback';
                    END IF;
                END;
                $$;
            `);

            project.query('INSERT INTO "orders_rury_rel" ("id") VALUES ($1)', ['rury-order-2']);
            project.query('INSERT INTO "orders_studnie_rel" ("id") VALUES ($1)', [
                'studnie-order-1'
            ]);
            const secondPosition = project.query<{ ID_PZK: string }>(
                `WITH new_position AS (
                    INSERT INTO "order_positions" ("ID_PZK", "kind", "ruryOrderId")
                    VALUES (9001, 'rury', 'rury-order-2')
                    RETURNING "ID_PZK"
                 )
                 INSERT INTO "rury_order_positions" ("ID_PZK")
                 SELECT "ID_PZK" FROM new_position
                 RETURNING "ID_PZK"`
            )[0];
            expect(secondPosition.ID_PZK).toBe('9001');

            expect(() =>
                project.query(
                    'UPDATE "order_positions" SET "ID_PZK" = $1::bigint WHERE "ID_PZK" = $2::bigint',
                    [allocatedAfterDelete, secondPosition.ID_PZK]
                )
            ).toThrow();
            expect(() =>
                project.query(
                    `UPDATE "order_positions" SET "kind" = 'studnie'
                     WHERE "ID_PZK" = $1::bigint`,
                    [secondPosition.ID_PZK]
                )
            ).toThrow();

            expect(() =>
                project.query(
                    `INSERT INTO "order_positions" ("ID_PZK", "kind", "studnieOrderId")
                     VALUES ($1::bigint, 'studnie', 'studnie-order-1')`,
                    [secondPosition.ID_PZK]
                )
            ).toThrow();

            expect(() =>
                project.query('DELETE FROM "rury_order_positions" WHERE "ID_PZK" = $1::bigint', [
                    secondPosition.ID_PZK
                ])
            ).toThrow();

            expect(() =>
                project.query(
                    `BEGIN;
                     INSERT INTO "orders_rury_rel" ("id") VALUES ('incomplete-order');
                     INSERT INTO "order_positions" ("kind", "ruryOrderId")
                     VALUES ('rury', 'incomplete-order');
                     COMMIT;`
                )
            ).toThrow();

            expect(() =>
                project.query(
                    `BEGIN;
                     INSERT INTO "orders_studnie_rel" ("id") VALUES ('wrong-header-order');
                     INSERT INTO "order_positions" ("kind", "studnieOrderId")
                     VALUES ('rury', 'wrong-header-order');
                     COMMIT;`
                )
            ).toThrow();

            expect(() =>
                project.query(
                    `BEGIN;
                     INSERT INTO "orders_rury_rel" ("id") VALUES ('wrong-detail-order');
                     INSERT INTO "order_positions" ("kind", "ruryOrderId")
                     VALUES ('rury', 'wrong-detail-order');
                     INSERT INTO "studnie_order_positions" ("ID_PZK")
                     SELECT "ID_PZK" FROM "order_positions"
                     WHERE "ruryOrderId" = 'wrong-detail-order';
                     COMMIT;`
                )
            ).toThrow();

            expect(() =>
                project.query(
                    `INSERT INTO "order_positions" ("kind", "studnieOrderId")
                     VALUES ('rury', 'wrong-header-order')`
                )
            ).toThrow();

            project.query('INSERT INTO "orders_studnie_rel" ("id") VALUES ($1)', [
                'studnie-order-2'
            ]);
            const studniePosition = project.query<{ ID_PZK: string }>(
                `WITH new_position AS (
                    INSERT INTO "order_positions" ("ID_PZK", "kind", "studnieOrderId")
                    VALUES (9002, 'studnie', 'studnie-order-2')
                    RETURNING "ID_PZK"
                 )
                 INSERT INTO "studnie_order_positions" ("ID_PZK")
                 SELECT "ID_PZK" FROM new_position
                 RETURNING "ID_PZK"`
            )[0];
            expect(studniePosition.ID_PZK).toBe('9002');

            project.query('DELETE FROM "orders_studnie_rel" WHERE "id" = $1', ['studnie-order-2']);
            expect(
                project.query<{ count: string }>(
                    `SELECT count(*)::text AS count FROM "order_positions" WHERE "ID_PZK" = $1::bigint`,
                    [studniePosition.ID_PZK]
                )
            ).toEqual([{ count: '0' }]);

            project.query(`SELECT setval('"order_positions_ID_PZK_seq"', 9007199254740991, true)`);
            expect(() =>
                project.query(
                    `INSERT INTO "order_positions" ("ID_PZK", "kind", "studnieOrderId")
                     VALUES (nextval('"order_positions_ID_PZK_seq"'), 'studnie', 'studnie-order-1')`
                )
            ).toThrow();
        } finally {
            project.cleanup();
        }
    }, 180_000);
});
