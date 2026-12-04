// @ts-nocheck -- isolated temporary PostgreSQL database and child bootstrap process.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Client, Pool } from 'pg';
import { createRequire } from 'node:module';
import { allocateOrderPositionId, IdPzkAllocatorError } from '../../src/services/idPzkAllocator';

const ROOT = path.join(__dirname, '..', '..');
const CLEANUP_SYMBOL = Symbol.for('sok.jest.registerPrismaCleanup');
const BOOTSTRAP = path.join(ROOT, 'scripts', 'bootstrap-id-pzk-allocator.mjs');
const rollbackCore = createRequire(path.join(ROOT, 'package.json'))(
    path.join(ROOT, 'scripts', 'deploy-core.cjs')
);
let allocatorDatabase = '';
let sourceDatabase = '';
let allocatorUrl = '';
let sourceDatabaseUrl = '';
let adminUrl = '';
let allocatorPoolCleanup;
let previousCleanupRegistrar;

function runBootstrap(args = []) {
    return spawnSync(process.execPath, [BOOTSTRAP, ...args], {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 60_000,
        env: {
            ...process.env,
            NODE_ENV: 'test',
            DATABASE_URL: sourceDatabaseUrl,
            ID_PZK_ALLOCATOR_DATABASE_URL: allocatorUrl,
            ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL: adminUrl
        }
    });
}

describe('ID_PZK allocator — separate PostgreSQL 18 database', () => {
    beforeAll(async () => {
        if (process.env.NODE_ENV !== 'test' || !process.env.POSTGRES_TEST_URL) {
            throw new Error('Allocator integration test requires isolated PostgreSQL test URLs');
        }
        const testUrl = new URL(process.env.POSTGRES_TEST_URL);
        testUrl.searchParams.delete('schema');
        adminUrl = testUrl.toString();
        const suffix = randomUUID().replaceAll('-', '');
        sourceDatabase = `sok_idpzk_main_${suffix}_test`;
        allocatorDatabase = `sok_idpzk_allocator_${suffix}_test`;
        const sourceTargetUrl = new URL(testUrl);
        sourceTargetUrl.pathname = `/${sourceDatabase}`;
        sourceDatabaseUrl = sourceTargetUrl.toString();
        const targetUrl = new URL(testUrl);
        targetUrl.pathname = `/${allocatorDatabase}`;
        targetUrl.searchParams.set('schema', 'public');
        allocatorUrl = targetUrl.toString();

        const admin = new Client({ connectionString: adminUrl });
        await admin.connect();
        try {
            await admin.query(`CREATE DATABASE "${sourceDatabase}"`);
        } finally {
            await admin.end();
        }
        const source = new Client({ connectionString: sourceDatabaseUrl });
        await source.connect();
        try {
            await source.query(
                'CREATE SEQUENCE "order_positions_ID_PZK_seq" AS BIGINT START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9007199254740991 CACHE 1 NO CYCLE'
            );
            await source.query('CREATE TABLE "order_positions" ("ID_PZK" BIGINT PRIMARY KEY)');
        } finally {
            await source.end();
        }

        previousCleanupRegistrar = globalThis[CLEANUP_SYMBOL];
        globalThis[CLEANUP_SYMBOL] = (cleanup) => {
            allocatorPoolCleanup = cleanup;
        };

        const initialized = runBootstrap(['--initialize']);
        if (initialized.status !== 0) {
            throw new Error('Could not initialize isolated ID_PZK allocator database');
        }
        process.env.ID_PZK_ALLOCATOR_DATABASE_URL = allocatorUrl;
    }, 60_000);

    afterAll(async () => {
        try {
            await allocatorPoolCleanup?.();
            if (!adminUrl) return;
            const admin = new Client({ connectionString: adminUrl });
            await admin.connect();
            try {
                for (const database of [allocatorDatabase, sourceDatabase].filter(Boolean)) {
                    await admin.query(
                        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
                        [database]
                    );
                    await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
                }
            } finally {
                await admin.end();
            }
        } finally {
            globalThis[CLEANUP_SYMBOL] = previousCleanupRegistrar;
        }
    }, 60_000);

    it('allocates unique concurrent IDs, enforces the safe boundary, and rejects stale high-water', async () => {
        const firstInstanceIds = await Promise.all(
            Array.from({ length: 24 }, () => allocateOrderPositionId())
        );
        const secondInstance = new Pool({ connectionString: allocatorUrl, max: 8 });
        let secondInstanceIds: string[];
        try {
            const results = await Promise.all(
                Array.from({ length: 24 }, () =>
                    secondInstance.query<{ id: string }>(
                        `SELECT nextval('"order_positions_ID_PZK_seq"'::regclass)::text AS id`
                    )
                )
            );
            secondInstanceIds = results.map((result) => result.rows[0].id);
        } finally {
            await secondInstance.end();
        }

        const allocated = [...firstInstanceIds, ...secondInstanceIds].map(Number);
        expect(new Set(allocated).size).toBe(48);
        expect(allocated.every((id) => Number.isSafeInteger(id) && id > 0)).toBe(true);
        const ordered = [...allocated].sort((left, right) => left - right);
        expect(ordered.slice(1).every((id, index) => id === ordered[index] + 1)).toBe(true);

        const allocator = new Client({ connectionString: allocatorUrl });
        const source = new Client({ connectionString: sourceDatabaseUrl });
        try {
            await allocator.connect();
            await allocator.query(
                'ALTER SEQUENCE "order_positions_ID_PZK_seq" RESTART WITH 9007199254740991'
            );
        } finally {
            await allocator.end();
        }
        await expect(allocateOrderPositionId()).resolves.toBe(BigInt(Number.MAX_SAFE_INTEGER));
        await expect(allocateOrderPositionId()).rejects.toBeInstanceOf(IdPzkAllocatorError);

        await source.connect();
        try {
            await source.query(`SELECT setval('"order_positions_ID_PZK_seq"', 1500, true)`);
            await source.query('INSERT INTO "order_positions" ("ID_PZK") VALUES (77)');
            expect(() => rollbackCore.rollbackSteps('linux', 'v1.68.0')).toThrow(
                /Rollback NO-GO.*naprawy do przodu/
            );
            const preserved = await source.query(
                'SELECT "ID_PZK"::text AS id FROM "order_positions" WHERE "ID_PZK" = 77'
            );
            expect(preserved.rows).toEqual([{ id: '77' }]);
        } finally {
            await source.end();
        }
        const staleAllocator = new Client({ connectionString: allocatorUrl });
        try {
            await staleAllocator.connect();
            await staleAllocator.query(
                'ALTER SEQUENCE "order_positions_ID_PZK_seq" RESTART WITH 1000'
            );
        } finally {
            await staleAllocator.end();
        }

        const verification = runBootstrap();
        expect(verification.status).not.toBe(0);
        expect(verification.stderr).toContain('Allocator high-water is below the main database');
    }, 60_000);
});
