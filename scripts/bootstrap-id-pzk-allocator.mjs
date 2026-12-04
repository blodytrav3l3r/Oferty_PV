import { Client } from 'pg';

const MAX_ID = 9007199254740991n;
const SEQUENCE = 'order_positions_ID_PZK_seq';

function parseDatabaseUrl(rawUrl, label) {
    if (!rawUrl) throw new Error(`${label} is required`);
    const url = new URL(rawUrl);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
        throw new Error(`${label} must use PostgreSQL`);
    }
    const database = decodeURIComponent(url.pathname.slice(1));
    if (!url.hostname || !database || !url.username) throw new Error(`${label} is incomplete`);
    const schema = url.searchParams.get('schema') || 'public';
    if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`${label} schema is invalid`);
    url.searchParams.delete('schema');
    return { url, database, schema };
}

function connection(parsed) {
    return new Client({
        connectionString: parsed.url.toString(),
        options: `-c search_path=${parsed.schema}`,
        connectionTimeoutMillis: 5_000
    });
}

async function sequenceState(client) {
    const exists = await client.query('SELECT to_regclass($1) IS NOT NULL AS exists', [
        `"${SEQUENCE}"`
    ]);
    if (!exists.rows[0].exists) return null;
    const state = await client.query(
        `SELECT last_value::text AS value, is_called FROM "${SEQUENCE}"`
    );
    const lastValue = BigInt(state.rows[0].value);
    return state.rows[0].is_called ? lastValue : lastValue - 1n;
}

async function main() {
    const initialize = process.argv.includes('--initialize');
    const source = parseDatabaseUrl(process.env.DATABASE_URL, 'DATABASE_URL');
    const runtime = parseDatabaseUrl(
        process.env.ID_PZK_ALLOCATOR_DATABASE_URL,
        'ID_PZK_ALLOCATOR_DATABASE_URL'
    );
    const admin = parseDatabaseUrl(
        process.env.ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL,
        'ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL'
    );
    if (
        source.url.hostname === runtime.url.hostname &&
        (source.url.port || '5432') === (runtime.url.port || '5432') &&
        source.database === runtime.database
    ) {
        throw new Error('ID_PZK allocator must use a separate database from DATABASE_URL');
    }
    if (admin.url.hostname !== runtime.url.hostname || admin.url.port !== runtime.url.port) {
        throw new Error('Allocator admin and runtime URLs must target the same PostgreSQL server');
    }

    const sourceClient = connection(source);
    const adminClient = connection(admin);
    try {
        await sourceClient.connect();
        const sourceSequenceHigh = await sequenceState(sourceClient);
        if (sourceSequenceHigh === null) throw new Error('Main ID_PZK sequence is missing');
        const sourceMaximum = await sourceClient.query(
            'SELECT COALESCE(MAX("ID_PZK"), 0)::text AS value FROM "order_positions"'
        );
        const sourceHigh = [sourceSequenceHigh, BigInt(sourceMaximum.rows[0].value)].reduce(
            (highest, value) => (value > highest ? value : highest),
            0n
        );
        if (sourceHigh >= MAX_ID) throw new Error('No safe ID_PZK values remain');

        await adminClient.connect();
        const dbExists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [
            runtime.database
        ]);
        if (!dbExists.rowCount && !initialize) {
            throw new Error(
                'Allocator database is missing; restore it or initialize it once on a fresh install'
            );
        }
        if (dbExists.rowCount && initialize) {
            throw new Error('Refusing to initialize an existing allocator database');
        }
        if (!dbExists.rowCount) {
            const escapedDatabase = runtime.database.replaceAll('"', '""');
            await adminClient.query(`CREATE DATABASE "${escapedDatabase}"`);
        }

        const allocatorAdmin = {
            url: new URL(admin.url),
            database: runtime.database,
            schema: runtime.schema
        };
        allocatorAdmin.url.pathname = `/${encodeURIComponent(runtime.database)}`;
        const allocatorClient = connection(allocatorAdmin);
        try {
            await allocatorClient.connect();
            await allocatorClient.query(`CREATE SCHEMA IF NOT EXISTS "${runtime.schema}"`);
            const runtimeRole = decodeURIComponent(runtime.url.username).replaceAll('"', '""');
            await allocatorClient.query(
                `GRANT CONNECT ON DATABASE "${runtime.database}" TO "${runtimeRole}"`
            );
            await allocatorClient.query(
                `GRANT USAGE ON SCHEMA "${runtime.schema}" TO "${runtimeRole}"`
            );

            const allocatorHigh = await sequenceState(allocatorClient);
            if (allocatorHigh === null) {
                if (!initialize || dbExists.rowCount) {
                    throw new Error(
                        'Allocator sequence is missing; refusing to recreate its high-water'
                    );
                }
                const start = sourceHigh + 1n;
                await allocatorClient.query(
                    `CREATE SEQUENCE "${SEQUENCE}" AS BIGINT START WITH ${start} INCREMENT BY 1 MINVALUE 1 MAXVALUE ${MAX_ID} CACHE 1 NO CYCLE`
                );
            } else if (initialize) {
                throw new Error('Refusing to reset an existing allocator sequence');
            } else if (allocatorHigh < sourceHigh) {
                throw new Error(
                    'Allocator high-water is below the main database; restore is NO-GO'
                );
            }
            await allocatorClient.query(
                `CREATE OR REPLACE FUNCTION "${runtime.schema}".allocate_order_position_id(p_high_water BIGINT)
                 RETURNS BIGINT
                 LANGUAGE plpgsql
                 SECURITY DEFINER
                 SET search_path = pg_catalog, "${runtime.schema}"
                 AS $function$
                 DECLARE
                    sequence_value BIGINT;
                    sequence_called BOOLEAN;
                 BEGIN
                    IF p_high_water < 0 OR p_high_water > ${MAX_ID} THEN
                        RAISE EXCEPTION 'Invalid ID_PZK high-water';
                    END IF;
                    SELECT last_value, is_called INTO sequence_value, sequence_called
                    FROM "${runtime.schema}"."${SEQUENCE}";
                    IF (CASE WHEN sequence_called THEN sequence_value ELSE sequence_value - 1 END) < p_high_water THEN
                        PERFORM setval('"${runtime.schema}"."${SEQUENCE}"'::regclass, p_high_water, true);
                    END IF;
                    RETURN nextval('"${runtime.schema}"."${SEQUENCE}"'::regclass);
                 END;
                 $function$`
            );
            await allocatorClient.query(
                `REVOKE ALL ON SEQUENCE "${runtime.schema}"."${SEQUENCE}" FROM PUBLIC, "${runtimeRole}"`
            );
            await allocatorClient.query(
                `REVOKE ALL ON FUNCTION "${runtime.schema}".allocate_order_position_id(BIGINT) FROM PUBLIC`
            );
            await allocatorClient.query(
                `GRANT EXECUTE ON FUNCTION "${runtime.schema}".allocate_order_position_id(BIGINT) TO "${runtimeRole}"`
            );
            const privileges = await allocatorClient.query(
                `SELECT has_sequence_privilege($1, $2, 'USAGE') AS can_use_sequence,
                        has_function_privilege($1, $3, 'EXECUTE') AS can_allocate`,
                [
                    runtimeRole,
                    `"${runtime.schema}"."${SEQUENCE}"`,
                    `${runtime.schema}.allocate_order_position_id(bigint)`
                ]
            );
            if (privileges.rows[0].can_use_sequence || !privileges.rows[0].can_allocate) {
                throw new Error('Runtime role is not fenced to the ID_PZK allocator function');
            }
        } finally {
            await allocatorClient.end();
        }
        console.log(`[ID_PZK] allocator ready; source high-water=${sourceHigh.toString()}`);
    } finally {
        await Promise.allSettled([sourceClient.end(), adminClient.end()]);
    }
}

main().catch((error) => {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error(`[ID_PZK] allocator bootstrap failed: ${message}`);
    process.exitCode = 1;
});
