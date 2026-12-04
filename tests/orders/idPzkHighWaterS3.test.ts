import { spawn } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';
import { IdPzkHighWaterStore } from '../../src/services/idPzkHighWater';
import { createS3CompatibleTestServer, S3CompatibleTestServer } from './s3CompatibleTestServer';

describe('S3 ID_PZK high-water store', () => {
    let server: S3CompatibleTestServer;
    let endpoint: string;

    beforeAll(async () => {
        server = await createS3CompatibleTestServer();
        endpoint = server.endpoint;
    });

    afterAll(async () => {
        await server.close();
    });

    beforeEach(() => server.reset());

    function runInitializer(script: string, env: NodeJS.ProcessEnv) {
        return new Promise<{ status: number | null; output: string }>((resolve, reject) => {
            const child = spawn(process.execPath, [script], {
                env,
                stdio: ['ignore', 'pipe', 'pipe']
            });
            let output = '';
            const timeout = setTimeout(() => child.kill('SIGKILL'), 10_000);
            child.stdout.on('data', (chunk) => {
                output += chunk.toString();
            });
            child.stderr.on('data', (chunk) => {
                output += chunk.toString();
            });
            child.once('error', reject);
            child.once('close', (status) => {
                clearTimeout(timeout);
                resolve({ status, output });
            });
        });
    }

    it('creates the initial high-water only when the object does not exist', async () => {
        const store = new IdPzkHighWaterStore({
            endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: 'id-pzk/high-water.json',
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });

        try {
            await expect(store.initialize(1000n)).resolves.toBe(true);
            await expect(store.initialize(1000n)).resolves.toBe(false);
            await expect(store.load()).resolves.toMatchObject({ highWater: 1000n });
        } finally {
            store.close();
        }
    });

    it('allows one compare-and-set writer and rejects a stale ETag', async () => {
        const store = new IdPzkHighWaterStore({
            endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: 'id-pzk/high-water.json',
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });

        try {
            await store.initialize(1000n);
            const previous = await store.load();
            expect(previous).not.toBeNull();
            if (!previous) throw new Error('Expected initialized high-water');

            await expect(store.compareAndSet(previous, 1001n)).resolves.toBe(true);
            await expect(store.compareAndSet(previous, 1002n)).resolves.toBe(false);
            await expect(store.load()).resolves.toMatchObject({ highWater: 1001n });
        } finally {
            store.close();
        }
    });

    it('lets exactly one concurrent writer update the same ETag', async () => {
        const store = new IdPzkHighWaterStore({
            endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: 'id-pzk/high-water.json',
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });

        try {
            await store.initialize(1000n);
            const previous = await store.load();
            expect(previous).not.toBeNull();
            if (!previous) throw new Error('Expected initialized high-water');

            const results = await Promise.all([
                store.compareAndSet(previous, 1001n),
                store.compareAndSet(previous, 1002n)
            ]);
            expect(results.filter(Boolean)).toHaveLength(1);
        } finally {
            store.close();
        }
    });

    it('keeps the increment when a successful conditional write response is lost', async () => {
        const store = new IdPzkHighWaterStore({
            endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key: 'id-pzk/high-water.json',
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });

        try {
            await store.initialize(1000n);
            const previous = await store.load();
            expect(previous).not.toBeNull();
            if (!previous) throw new Error('Expected initialized high-water');

            server.dropNextSuccessfulPutResponse();
            await expect(store.compareAndSet(previous, 1001n)).rejects.toThrow();
            await expect(store.load()).resolves.toMatchObject({ highWater: 1001n });
            await expect(store.compareAndSet(previous, 1002n)).resolves.toBe(false);
        } finally {
            store.close();
        }
    });

    it('initializes the durable object from PostgreSQL once and never overwrites it', async () => {
        const key = 'id-pzk/init-' + Date.now() + '.json';
        const databaseUrl = process.env.DATABASE_URL;
        if (!databaseUrl) throw new Error('Expected isolated PostgreSQL URL');
        const schema = new URL(databaseUrl).searchParams.get('schema') || 'public';
        if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Invalid PostgreSQL schema');
        const database = new Client({ connectionString: databaseUrl });
        await database.connect();
        let expectedHighWater: bigint;
        try {
            const result = await database.query(
                `SELECT GREATEST(CASE WHEN is_called THEN last_value ELSE last_value - 1 END,
                    (SELECT COALESCE(MAX("ID_PZK"), 0) FROM "${schema}"."order_positions"))::text AS high_water
                 FROM "${schema}"."order_positions_ID_PZK_seq"`
            );
            expectedHighWater = BigInt(result.rows[0].high_water);
        } finally {
            await database.end();
        }
        const script = path.join(
            __dirname,
            '..',
            '..',
            'scripts',
            'initialize-id-pzk-highwater.mjs'
        );
        const env = {
            ...process.env,
            NODE_ENV: 'test',
            ID_PZK_HIGH_WATER_S3_BUCKET: 'sok-test',
            ID_PZK_HIGH_WATER_S3_KEY: key,
            ID_PZK_HIGH_WATER_S3_REGION: 'us-east-1',
            ID_PZK_HIGH_WATER_S3_ENDPOINT: endpoint,
            ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE: 'true',
            ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID: 'test',
            ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY: 'test-secret'
        };
        const first = await runInitializer(script, env);
        expect(first.status).toBe(0);

        const second = await runInitializer(script, env);
        expect(second.status).not.toBe(0);

        const store = new IdPzkHighWaterStore({
            endpoint,
            region: 'us-east-1',
            bucket: 'sok-test',
            key,
            forcePathStyle: true,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test-secret' }
        });
        try {
            const snapshot = await store.load();
            expect(snapshot?.highWater).toBe(expectedHighWater);
        } finally {
            store.close();
        }
    });
});
