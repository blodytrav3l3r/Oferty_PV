const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const process = require('node:process');
const { test } = require('node:test');
const {
    findInvalidNativeJsonRegistryEntries,
    findUnregisteredNativeJsonColumns,
    findNativeJsonColumns
} = require('../../scripts/json-migration-guard.cjs');

const root = process.cwd();
const migrationRoot = path.join(root, 'prisma', 'migrations-postgresql');
const registryPath = path.join(root, 'docs', 'architecture', 'json-storage-registry.json');

test('finds JSON and JSONB columns in CREATE TABLE and ALTER TABLE migrations', () => {
    const migrations = [
        {
            filePath: '001_create.sql',
            source: `CREATE TABLE "order_snapshot" (
                "id" TEXT PRIMARY KEY,
                "payload" JSONB NOT NULL,
                "metadata" json,
                CONSTRAINT "payload_object_check" CHECK (jsonb_typeof("payload") = 'object')
            );`
        },
        {
            filePath: '002_alter.sql',
            source: `ALTER TABLE public."order_snapshot" ADD COLUMN IF NOT EXISTS "history" JSONB;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), [
        'order_snapshot.history',
        'order_snapshot.metadata',
        'order_snapshot.payload'
    ]);
});

test('ignores commented-out DDL and detects ALTER COLUMN TYPE changes to JSONB', () => {
    const migrations = [
        {
            filePath: '003_convert.sql',
            source: `-- CREATE TABLE "ignored" ("payload" JSONB);
                CREATE TABLE "legacy_order" ("payload" TEXT);
                ALTER TABLE "legacy_order" ALTER COLUMN "payload" TYPE JSONB;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), ['legacy_order.payload']);
});

test('finds every JSON column added by a multi-action ALTER TABLE statement', () => {
    const migrations = [
        {
            filePath: '004_expand.sql',
            source: `ALTER TABLE "legacy_order"
                ADD COLUMN "history" JSONB,
                ADD COLUMN "metadata" JSON,
                ALTER COLUMN "payload" TYPE JSONB;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), [
        'legacy_order.history',
        'legacy_order.metadata',
        'legacy_order.payload'
    ]);
});

test('requires review for dynamic native JSON DDL inside procedural SQL', () => {
    const migrations = [
        {
            filePath: '005_dynamic.sql',
            source: `DO $$ BEGIN
                EXECUTE 'ALTER TABLE orders ADD COLUMN payload JSONB';
            END $$;`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic JSON DDL requires review/i);
});

test('requires review for dynamic JSON domain DDL inside procedural SQL', () => {
    const migrations = [
        {
            filePath: '005_dynamic_domain.sql',
            source: `DO $$ BEGIN
                EXECUTE 'CREATE DOMAIN order_payload AS JSONB';
            END $$;
                CREATE TABLE "order_snapshot" ("payload" order_payload);`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic JSON DDL requires review/i);
});

test('requires review for dynamic nested domains even when the body omits JSON names', () => {
    const migrations = [
        {
            filePath: '005_parent_domain.sql',
            source: `CREATE DOMAIN order_payload AS JSONB;`
        },
        {
            filePath: '005_dynamic_nested_domain.sql',
            source: `DO $$ BEGIN
                EXECUTE 'CREATE DOMAIN order_payload_copy AS order_payload';
            END $$;
                CREATE TABLE "order_snapshot" ("payload" order_payload_copy);`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic JSON DDL requires review/i);
});

test('requires review when dynamic table DDL uses a known JSON domain', () => {
    const migrations = [
        {
            filePath: '005_domain.sql',
            source: `CREATE DOMAIN "order_payload" AS JSONB;`
        },
        {
            filePath: '005_dynamic_domain_column.sql',
            source: `DO $$ BEGIN
                EXECUTE 'ALTER TABLE orders ADD COLUMN payload order_payload';
            END $$;`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic JSON DDL requires review/i);
});

test('requires review for dollar-quoted dynamic SQL using a known JSON domain', () => {
    const migrations = [
        {
            filePath: '005_domain.sql',
            source: `CREATE DOMAIN order_payload AS JSONB;`
        },
        {
            filePath: '005_dynamic_dollar_sql.sql',
            source: `DO $do$ BEGIN
                EXECUTE $sql$ALTER TABLE orders ADD COLUMN payload order_payload$sql$;
            END $do$;`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic JSON DDL requires review/i);
});

test('ignores a JSON domain name that appears only in a procedural SQL comment', () => {
    const migrations = [
        {
            filePath: '005_domain.sql',
            source: `CREATE DOMAIN order_payload AS JSONB;`
        },
        {
            filePath: '005_dynamic_plain_column.sql',
            source: `DO $$ BEGIN
                EXECUTE 'ALTER TABLE orders ADD COLUMN payload TEXT';
                -- order_payload is mentioned only in this comment
                RAISE NOTICE 'order_payload';
            END $$;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), []);
});

test('ignores EXECUTE text inside a procedural diagnostic string', () => {
    const migrations = [
        {
            filePath: '005_domain.sql',
            source: `CREATE DOMAIN order_payload AS JSONB;`
        },
        {
            filePath: '005_diagnostic_string.sql',
            source: `DO $$ BEGIN
                RAISE NOTICE 'EXECUTE ALTER TABLE orders ADD COLUMN payload order_payload';
            END $$;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), []);
});

test('requires review for variable-backed dynamic JSON DDL', () => {
    const migrations = [
        {
            filePath: '005_variable_dynamic_sql.sql',
            source: `DO $$ DECLARE ddl text := 'ALTER TABLE orders ADD COLUMN payload JSONB';
                BEGIN EXECUTE ddl; END $$;`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /dynamic SQL requires review/i);
});

test('finds idempotent ALTER TABLE IF EXISTS statements', () => {
    const migrations = [
        {
            filePath: '006_idempotent.sql',
            source: `ALTER TABLE IF EXISTS public.orders ADD COLUMN payload JSONB;`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), ['orders.payload']);
});

test('finds JSON output columns in CREATE UNLOGGED TABLE AS SELECT', () => {
    const migrations = [
        {
            filePath: '007_snapshot.sql',
            source: `CREATE UNLOGGED TABLE "order_snapshot" AS
                SELECT '{}'::jsonb AS "payload",
                       jsonb_build_object('source', 'order') AS "metadata";`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), [
        'order_snapshot.metadata',
        'order_snapshot.payload'
    ]);
});

test('finds schema-qualified JSON casts with quoted PostgreSQL identifiers', () => {
    const migrations = [
        {
            filePath: '007_quoted_casts.sql',
            source: `CREATE TABLE "order_snapshot" AS
                SELECT '{}'::"pg_catalog"."jsonb" AS "payload",
                       CAST('{}' AS "pg_catalog"."json") AS "metadata";`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), [
        'order_snapshot.metadata',
        'order_snapshot.payload'
    ]);
});

test('tracks domains over JSON types across migrations and through nested domains', () => {
    const migrations = [
        {
            filePath: '008_domain.sql',
            source: `CREATE DOMAIN order_payload AS jsonb;
                CREATE DOMAIN order_payload_copy AS order_payload;`
        },
        {
            filePath: '009_domain_users.sql',
            source: `CREATE TABLE "order_snapshot" (
                    "payload" order_payload_copy
                );
                ALTER TABLE "order_snapshot" ADD COLUMN "history" order_payload;
                CREATE TABLE "order_clone" AS
                    SELECT '{}'::order_payload AS "payload";`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), [
        'order_clone.payload',
        'order_snapshot.history',
        'order_snapshot.payload'
    ]);
});

test('requires review when CREATE TABLE LIKE copies unknown column types', () => {
    const migrations = [
        {
            filePath: '008_copy.sql',
            source: `CREATE TABLE "order_snapshot" (LIKE "orders" INCLUDING ALL);`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /CREATE TABLE LIKE requires review/i);
});

test('requires review when CTAS output types cannot be inferred safely', () => {
    const migrations = [
        {
            filePath: '010_copy.sql',
            source: `CREATE TABLE "order_copy" AS SELECT payload AS copied_payload FROM "orders";`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /CTAS output types require review/i);
});

test('requires review for CREATE TABLE LIKE after other column declarations', () => {
    const migrations = [
        {
            filePath: '011_copy.sql',
            source: `CREATE TABLE "order_copy" (
                "id" TEXT,
                LIKE "orders" INCLUDING ALL
            );`
        }
    ];

    assert.throws(() => findNativeJsonColumns(migrations), /CREATE TABLE LIKE requires review/i);
});

test('finds JSONB columns in CREATE UNLOGGED TABLE with an explicit definition', () => {
    const migrations = [
        {
            filePath: '009_unlogged.sql',
            source: `CREATE UNLOGGED TABLE "order_stage" ("payload" JSONB NOT NULL);`
        }
    ];

    assert.deepEqual(findNativeJsonColumns(migrations), ['order_stage.payload']);
});

test('requires a documented registry decision for every native JSON migration column', () => {
    const columns = ['order_snapshot.payload'];
    const registry = {
        sqlEntries: [
            {
                table: 'order_snapshot',
                field: 'payload',
                classification: 'technical-version-history',
                reason: 'Snapshot needed to restore the prior order state.'
            }
        ]
    };

    assert.deepEqual(findUnregisteredNativeJsonColumns(columns, registry), []);
    assert.deepEqual(
        findUnregisteredNativeJsonColumns(columns, {
            sqlEntries: [
                {
                    table: 'order_snapshot',
                    field: 'payload',
                    classification: 'technical-version-history',
                    reason: 'x'
                }
            ]
        }),
        ['order_snapshot.payload']
    );
    assert.deepEqual(findUnregisteredNativeJsonColumns(columns, { sqlEntries: [] }), [
        'order_snapshot.payload'
    ]);
    assert.deepEqual(
        findUnregisteredNativeJsonColumns(columns, {
            sqlEntries: [
                {
                    table: 'order_snapshot',
                    field: 'payload',
                    classification: 'technical-version-history'
                }
            ]
        }),
        ['order_snapshot.payload']
    );
    assert.deepEqual(
        findInvalidNativeJsonRegistryEntries(columns, {
            sqlEntries: [
                {
                    table: 'order_snapshot',
                    field: 'payload',
                    classification: 'technical-version-history',
                    reason: 'Snapshot needed to restore the prior order state.'
                },
                {
                    table: 'old_snapshot',
                    field: 'payload',
                    classification: 'technical-version-history',
                    reason: 'Removed exception must not remain in the registry.'
                }
            ]
        }),
        ['old_snapshot.payload']
    );
});

test('active PostgreSQL migrations register every native JSON and JSONB column', () => {
    const migrations = fs
        .readdirSync(migrationRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .flatMap((entry) => {
            const directory = path.join(migrationRoot, entry.name);
            return fs
                .readdirSync(directory, { withFileTypes: true })
                .filter((file) => file.isFile() && file.name.endsWith('.sql'))
                .map((file) => {
                    const filePath = path.join(directory, file.name);
                    return { filePath, source: fs.readFileSync(filePath, 'utf8') };
                });
        });
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const columns = findNativeJsonColumns(migrations);

    assert.deepEqual(findUnregisteredNativeJsonColumns(columns, registry), []);
    assert.deepEqual(findInvalidNativeJsonRegistryEntries(columns, registry), []);
});
