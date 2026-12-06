/* global URL */

const { Client } = require('pg');

async function startIdPzkAllocatorFixture(databaseUrl) {
    const schema = new URL(databaseUrl).searchParams.get('schema');
    if (!schema || !/^[a-z_][a-z0-9_]*$/.test(schema)) {
        throw new Error('Invalid isolated PostgreSQL test schema');
    }
    const client = new Client({ connectionString: databaseUrl });
    try {
        await client.connect();
        await client.query(`CREATE OR REPLACE FUNCTION "${schema}".allocate_order_position_ids(p_count INTEGER)
            RETURNS SETOF BIGINT LANGUAGE plpgsql SECURITY DEFINER
            SET search_path = pg_catalog, "${schema}" AS $function$
            BEGIN
                IF p_count < 1 OR p_count > 100000 THEN
                    RAISE EXCEPTION 'Invalid ID_PZK reservation size';
                END IF;
                RETURN QUERY SELECT nextval('"${schema}"."order_positions_ID_PZK_seq"'::regclass)
                    FROM generate_series(1, p_count);
            END; $function$`);
    } finally {
        await client.end();
    }
    return { env: {}, close: async () => {} };
}

module.exports = { startIdPzkAllocatorFixture };
