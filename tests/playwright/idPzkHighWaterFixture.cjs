/* global process, URL */

const { Client } = require('pg');

async function startIdPzkHighWaterFixture(databaseUrl) {
    const schema = new URL(databaseUrl).searchParams.get('schema');
    if (!schema || !/^[a-z_][a-z0-9_]*$/.test(schema)) {
        throw new Error('Invalid isolated PostgreSQL test schema');
    }

    const client = new Client({ connectionString: databaseUrl });
    let highWaterServer;
    let highWaterStore;
    try {
        await client.connect();
        await client.query(`CREATE OR REPLACE FUNCTION "${schema}".allocate_order_position_id(p_high_water BIGINT)
            RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER
            SET search_path = pg_catalog, "${schema}" AS $function$
            DECLARE sequence_value BIGINT; sequence_called BOOLEAN;
            BEGIN
                IF p_high_water < 0 OR p_high_water > 9007199254740991 THEN
                    RAISE EXCEPTION 'Invalid ID_PZK high-water';
                END IF;
                SELECT last_value, is_called INTO sequence_value, sequence_called
                    FROM "${schema}"."order_positions_ID_PZK_seq";
                IF (CASE WHEN sequence_called THEN sequence_value ELSE sequence_value - 1 END) < p_high_water THEN
                    PERFORM setval('"${schema}"."order_positions_ID_PZK_seq"'::regclass, p_high_water, true);
                END IF;
                RETURN nextval('"${schema}"."order_positions_ID_PZK_seq"'::regclass);
            END; $function$`);
        const { rows } = await client.query(
            `SELECT CASE WHEN is_called THEN last_value ELSE last_value - 1 END AS high_water FROM "${schema}"."order_positions_ID_PZK_seq"`
        );

        require('ts-node/register/transpile-only');
        const { createS3CompatibleTestServer } = require('../orders/s3CompatibleTestServer.ts');
        const { IdPzkHighWaterStore } = require('../../src/services/idPzkHighWater');
        highWaterServer = await createS3CompatibleTestServer();
        const key = `id-pzk/${schema}.json`;
        highWaterStore = new IdPzkHighWaterStore({
            endpoint: highWaterServer.endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key,
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });
        const initialized = await highWaterStore.initialize(BigInt(rows[0].high_water));
        if (!initialized) throw new Error('ID_PZK test high-water object already exists');

        return {
            env: {
                ID_PZK_HIGH_WATER_S3_BUCKET: 'sok-test',
                ID_PZK_HIGH_WATER_S3_KEY: key,
                ID_PZK_HIGH_WATER_S3_REGION: 'us-east-1',
                ID_PZK_HIGH_WATER_S3_ENDPOINT: highWaterServer.endpoint,
                ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE: 'true',
                ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID: 'test',
                ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY: 'test-secret'
            },
            close: async () => {
                highWaterStore.close();
                await highWaterServer.close();
            }
        };
    } catch (error) {
        highWaterStore?.close();
        await highWaterServer?.close();
        throw error;
    } finally {
        await client.end();
    }
}

module.exports = { startIdPzkHighWaterFixture };
