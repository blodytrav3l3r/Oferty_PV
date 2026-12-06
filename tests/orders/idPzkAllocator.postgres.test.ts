// @ts-nocheck -- isolated temporary PostgreSQL database and child bootstrap process.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Client, Pool } from 'pg';
import { createRequire } from 'node:module';
import {
    allocateOrderPositionIds,
    createOrderPositionIdAllocator,
    IdPzkAllocatorError
} from '../../src/services/idPzkAllocator';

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
let runtimeRole = '';
let allocatorAdminUrl = '';
let secondPool: Pool;
let secondAllocator;
const previousAllocatorUrl = process.env.ID_PZK_ALLOCATOR_DATABASE_URL;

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

describe('ID_PZK allocator — local PostgreSQL database', () => {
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
        runtimeRole = `sok_idpzk_app_${suffix}`;
        const runtimePassword = randomUUID().replaceAll('-', '');
        const sourceTargetUrl = new URL(testUrl);
        sourceTargetUrl.pathname = `/${sourceDatabase}`;
        sourceDatabaseUrl = sourceTargetUrl.toString();
        const targetUrl = new URL(testUrl);
        targetUrl.pathname = `/${allocatorDatabase}`;
        targetUrl.searchParams.set('schema', 'public');
        targetUrl.username = runtimeRole;
        targetUrl.password = runtimePassword;
        allocatorUrl = targetUrl.toString();
        const allocatorAdminTargetUrl = new URL(testUrl);
        allocatorAdminTargetUrl.pathname = `/${allocatorDatabase}`;
        allocatorAdminUrl = allocatorAdminTargetUrl.toString();

        const admin = new Client({ connectionString: adminUrl });
        await admin.connect();
        try {
            await admin.query(
                `CREATE ROLE "${runtimeRole}" LOGIN PASSWORD '${runtimePassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE`
            );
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
            await source.query(`SELECT setval('"order_positions_ID_PZK_seq"', 1500, true)`);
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
            throw new Error(
                `Could not initialize isolated ID_PZK allocator database: ${initialized.stderr}`
            );
        }
        process.env.ID_PZK_ALLOCATOR_DATABASE_URL = allocatorUrl;
        secondPool = new Pool({ connectionString: allocatorUrl, max: 8 });
        secondAllocator = createOrderPositionIdAllocator(secondPool);
    }, 60_000);

    afterAll(async () => {
        try {
            await allocatorPoolCleanup?.();
            await secondPool?.end();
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
                if (runtimeRole) {
                    await admin.query(`DROP OWNED BY "${runtimeRole}"`);
                    await admin.query(`DROP ROLE IF EXISTS "${runtimeRole}"`);
                }
            } finally {
                await admin.end();
            }
        } finally {
            globalThis[CLEANUP_SYMBOL] = previousCleanupRegistrar;
            if (previousAllocatorUrl === undefined)
                delete process.env.ID_PZK_ALLOCATOR_DATABASE_URL;
            else process.env.ID_PZK_ALLOCATOR_DATABASE_URL = previousAllocatorUrl;
        }
    }, 60_000);

    it('reserves large batches with one call, handles concurrency, enforces range, and detects stale restore', async () => {
        const firstInstanceIds = await Promise.all(
            Array.from({ length: 24 }, () => allocateOrderPositionIds(1))
        );
        const secondInstanceIds = await Promise.all(
            Array.from({ length: 24 }, () => secondAllocator.allocateMany(1))
        );
        const bulkIds = await allocateOrderPositionIds(1038);
        const allocated = [...firstInstanceIds.flat(), ...secondInstanceIds.flat(), ...bulkIds].map(
            Number
        );
        expect(new Set(allocated).size).toBe(1086);
        expect(bulkIds).toHaveLength(1038);
        expect(allocated.every((id) => Number.isSafeInteger(id) && id > 1500)).toBe(true);
        await expect(
            secondPool.query(`SELECT nextval('"order_positions_ID_PZK_seq"'::regclass)`)
        ).rejects.toThrow(/permission denied for sequence/);
        await expect(secondAllocator.allocateMany(100_001)).rejects.toBeInstanceOf(
            IdPzkAllocatorError
        );

        const source = new Client({ connectionString: sourceDatabaseUrl });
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

        const staleAllocator = new Client({ connectionString: allocatorAdminUrl });
        await staleAllocator.connect();
        try {
            await staleAllocator.query(
                'ALTER SEQUENCE "order_positions_ID_PZK_seq" RESTART WITH 1000'
            );
        } finally {
            await staleAllocator.end();
        }
        const verification = runBootstrap();
        expect(verification.status).not.toBe(0);
        expect(verification.stderr).toContain('Allocator high-water is below the main database');

        const boundaryAdmin = new Client({ connectionString: allocatorAdminUrl });
        await boundaryAdmin.connect();
        try {
            await boundaryAdmin.query(
                'ALTER SEQUENCE "order_positions_ID_PZK_seq" RESTART WITH 9007199254740991'
            );
        } finally {
            await boundaryAdmin.end();
        }
        await expect(allocateOrderPositionIds(1)).resolves.toEqual([
            BigInt(Number.MAX_SAFE_INTEGER)
        ]);
        await expect(allocateOrderPositionIds(1)).rejects.toBeInstanceOf(IdPzkAllocatorError);
    }, 60_000);
});
