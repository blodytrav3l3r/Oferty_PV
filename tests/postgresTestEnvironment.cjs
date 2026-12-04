const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { TestEnvironment } = require('jest-environment-node');
const { Client } = require('pg');
const { parsePostgresTestUrl, readPostgresTestUrl } = require('../scripts/postgres-test-url.cjs');

const projectRoot = path.resolve(__dirname, '..');
const registerCleanup = Symbol.for('sok.jest.registerPrismaCleanup');
let workerDatabaseUrl;
let highWaterStore;
let highWaterServer;

function getPostgresUrl() {
    if (process.env.NODE_ENV !== 'test') {
        throw new Error('PostgreSQL schema isolation is permitted only with NODE_ENV=test');
    }
    const rawUrl = readPostgresTestUrl();
    const url = parsePostgresTestUrl(rawUrl);
    process.env.POSTGRES_TEST_URL = rawUrl;
    return url;
}

async function startTestHighWater(databaseUrl) {
    const schema = new URL(databaseUrl).searchParams.get('schema');
    if (!schema || !/^[a-z_][a-z0-9_]*$/.test(schema)) {
        throw new Error('Invalid isolated PostgreSQL test schema');
    }
    const client = new Client({ connectionString: databaseUrl });
    try {
        await client.connect();
        const { rows } = await client.query(
            `SELECT CASE WHEN is_called THEN last_value ELSE last_value - 1 END AS high_water FROM "${schema}"."order_positions_ID_PZK_seq"`
        );
        require('ts-node/register/transpile-only');
        const { createS3CompatibleTestServer } = require('./orders/s3CompatibleTestServer.ts');
        const { IdPzkHighWaterStore } = require('../src/services/idPzkHighWater');
        highWaterServer = await createS3CompatibleTestServer();
        highWaterStore = new IdPzkHighWaterStore({
            endpoint: highWaterServer.endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: `id-pzk/${schema}.json`,
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });
        await highWaterStore.initialize(BigInt(rows[0].high_water));
        Object.assign(process.env, {
            ID_PZK_HIGH_WATER_S3_BUCKET: 'sok-test',
            ID_PZK_HIGH_WATER_S3_KEY: `id-pzk/${schema}.json`,
            ID_PZK_HIGH_WATER_S3_REGION: 'us-east-1',
            ID_PZK_HIGH_WATER_S3_ENDPOINT: highWaterServer.endpoint,
            ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE: 'true',
            ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID: 'test',
            ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY: 'test-secret'
        });
    } finally {
        await client.end();
    }
}

async function initializeWorkerSchema() {
    const baseUrl = getPostgresUrl();
    const runId = process.env.SOK_POSTGRES_TEST_RUN_ID;
    if (!runId || !/^[a-f0-9]{16}$/.test(runId)) {
        throw new Error('SOK_POSTGRES_TEST_RUN_ID must be a 16-character lowercase hex id');
    }
    const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
    const schema = `sok_jest_${runId}_${process.pid}_${suffix}`;
    const client = new Client({
        connectionString: baseUrl.toString(),
        connectionTimeoutMillis: 5_000
    });
    try {
        await client.connect();
        await client.query(`CREATE SCHEMA "${schema}"`);
    } finally {
        await client.end();
    }

    const workerUrl = new URL(baseUrl);
    workerUrl.searchParams.set('schema', schema);
    const databaseUrl = workerUrl.toString();
    execFileSync(
        process.execPath,
        [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
        {
            cwd: projectRoot,
            env: {
                ...process.env,
                DATABASE_URL: databaseUrl,
                // Schemat jest świeży i należy wyłącznie do tego workera.
                PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: '1'
            },
            stdio: 'inherit',
            timeout: 120_000
        }
    );
    const schemaName = databaseUrl ? new URL(databaseUrl).searchParams.get('schema') : null;
    if (!schemaName || !/^[a-z_][a-z0-9_]*$/.test(schemaName)) {
        throw new Error('Invalid isolated PostgreSQL test schema');
    }
    const setupClient = new Client({ connectionString: databaseUrl });
    await setupClient.connect();
    try {
        await setupClient.query(`CREATE OR REPLACE FUNCTION "${schemaName}".allocate_order_position_id(p_high_water BIGINT)
            RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER
            SET search_path = pg_catalog, "${schemaName}" AS $function$
            DECLARE sequence_value BIGINT; sequence_called BOOLEAN;
            BEGIN
                IF p_high_water < 0 OR p_high_water > 9007199254740991 THEN
                    RAISE EXCEPTION 'Invalid ID_PZK high-water';
                END IF;
                SELECT last_value, is_called INTO sequence_value, sequence_called
                    FROM "${schemaName}"."order_positions_ID_PZK_seq";
                IF (CASE WHEN sequence_called THEN sequence_value ELSE sequence_value - 1 END) < p_high_water THEN
                    PERFORM setval('"${schemaName}"."order_positions_ID_PZK_seq"'::regclass, p_high_water, true);
                END IF;
                RETURN nextval('"${schemaName}"."order_positions_ID_PZK_seq"'::regclass);
            END; $function$`);
        const { rows } = await setupClient.query(
            `SELECT CASE WHEN is_called THEN last_value ELSE last_value - 1 END AS high_water FROM "${schemaName}"."order_positions_ID_PZK_seq"`
        );
        require('ts-node/register/transpile-only');
        const { createS3CompatibleTestServer } = require('./orders/s3CompatibleTestServer.ts');
        const { IdPzkHighWaterStore } = require('../src/services/idPzkHighWater');
        highWaterServer = await createS3CompatibleTestServer();
        highWaterStore = new IdPzkHighWaterStore({
            endpoint: highWaterServer.endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: `id-pzk/${schemaName}.json`,
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });
        await highWaterStore.initialize(BigInt(rows[0].high_water));
        process.env.ID_PZK_HIGH_WATER_S3_BUCKET = 'sok-test';
        process.env.ID_PZK_HIGH_WATER_S3_KEY = `id-pzk/${schemaName}.json`;
        process.env.ID_PZK_HIGH_WATER_S3_REGION = 'us-east-1';
        process.env.ID_PZK_HIGH_WATER_S3_ENDPOINT = highWaterServer.endpoint;
        process.env.ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE = 'true';
        process.env.ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID = 'test';
        process.env.ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY = 'test-secret';
    } finally {
        await setupClient.end();
    }
    return databaseUrl;
}

module.exports = class PostgresTestEnvironment extends TestEnvironment {
    prismaCleanup = [];

    async setup() {
        await super.setup();
        workerDatabaseUrl ??= initializeWorkerSchema();
        const databaseUrl = await workerDatabaseUrl;
        if (!highWaterStore) await startTestHighWater(databaseUrl);
        this.global.process.env.DATABASE_URL = databaseUrl;
        this.global.process.env.ID_PZK_ALLOCATOR_DATABASE_URL = databaseUrl;
        this.global.process.env.POSTGRES_TEST_URL = process.env.POSTGRES_TEST_URL;
        for (const key of [
            'ID_PZK_HIGH_WATER_S3_BUCKET',
            'ID_PZK_HIGH_WATER_S3_KEY',
            'ID_PZK_HIGH_WATER_S3_REGION',
            'ID_PZK_HIGH_WATER_S3_ENDPOINT',
            'ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE',
            'ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID',
            'ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY'
        ]) {
            this.global.process.env[key] = process.env[key];
        }
        this.global[registerCleanup] = (disconnect) => this.prismaCleanup.push(disconnect);
    }

    async teardown() {
        try {
            const results = await Promise.allSettled(
                this.prismaCleanup.map(async (disconnect) => disconnect())
            );
            const failures = results.filter((result) => result.status === 'rejected');
            if (failures.length > 0) {
                throw new AggregateError(
                    failures.map((failure) => failure.reason),
                    'Failed to disconnect PostgreSQL test clients'
                );
            }
            highWaterStore?.close();
            if (highWaterServer) await highWaterServer.close();
            highWaterStore = undefined;
            highWaterServer = undefined;
        } finally {
            await super.teardown();
        }
    }
};
