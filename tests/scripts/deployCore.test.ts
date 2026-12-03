/*
 * tests/scripts/deployCore.test.ts
 * Testy rdzenia deploy/rollback (scripts/deploy-core.cjs).
 *
 * Pokrycie: walidacja tagu, target, kolejność kroków per środowisko,
 * fail-fast, dobór backupu do rollback, health check, bind mount w
 * docker-compose.yml.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// @ts-expect-error js-yaml nie ma deklaracji typow w projekcie
import yaml from 'js-yaml';
// @ts-expect-error deploy-core.cjs nie ma deklaracji typow
import core from '../../scripts/deploy-core.cjs';

const ROOT = path.resolve(__dirname, '..', '..');

describe('deploy-core', () => {
    describe('validateTag', () => {
        it('przyjmuje poprawny tag vX.Y.Z', () => {
            expect(core.validateTag('v1.16.0')).toBe('v1.16.0');
            expect(core.validateTag('v10.0.1')).toBe('v10.0.1');
        });

        it('odrzuca niepoprawne tagi', () => {
            for (const bad of [
                '1.16.0',
                'v1.16',
                'main',
                'v1.16.0-beta',
                '',
                undefined,
                null,
                42
            ]) {
                expect(() => core.validateTag(bad)).toThrow(/Niepoprawny tag/);
            }
        });
    });

    describe('resolveTarget', () => {
        it('przyjmuje dozwolone targety', () => {
            for (const t of ['windows', 'linux', 'docker']) {
                expect(core.resolveTarget(t)).toBe(t);
            }
        });

        it('odrzuca nieznany target', () => {
            expect(() => core.resolveTarget('kubernetes')).toThrow(/Nieznany target/);
            expect(() => core.resolveTarget(undefined)).toThrow(/Nieznany target/);
        });
    });

    describe('resolveSteps', () => {
        it('kolejnosc krokow: backup -> checkout -> ci -> generate -> migrate -> build -> wersja -> start -> health', () => {
            for (const t of ['windows', 'linux']) {
                const names = core.resolveSteps(t, 'v1.16.0').map((s: any) => s.name);
                expect(names[0]).toMatch(/Backup/);
                expect(names).toContain('Migracja schematu (addytywna)');
                expect(names).toContain('Kontrola spojnosci wersji');
                expect(names[names.length - 1]).toMatch(/health/i);
            }
        });

        it('linux ma krok kopiowania klienta Prisma do dist', () => {
            const steps = core.resolveSteps('linux', 'v1.16.0');
            expect(steps.some((s: any) => /Kopiowanie klienta Prisma/.test(s.name))).toBe(true);
        });

        it('windows i docker NIE maja kroku kopiowania klienta Prisma', () => {
            for (const t of ['windows', 'docker']) {
                const steps = core.resolveSteps(t, 'v1.16.0');
                expect(steps.some((s: any) => /Kopiowanie klienta Prisma/.test(s.name))).toBe(
                    false
                );
            }
        });

        it('tag jest wstawiany do komend checkout', () => {
            for (const t of ['windows', 'linux', 'docker']) {
                const steps = core.resolveSteps(t, 'v1.16.0');
                expect(steps.some((s: any) => s.cmd.includes('git checkout v1.16.0'))).toBe(true);
            }
        });

        it('komenda start zalezy od targetu', () => {
            const startOf = (t: string) =>
                core.resolveSteps(t, 'v1.16.0').find((s: any) => /Uruchomienie/.test(s.name)).cmd;
            expect(startOf('windows')).toBe('start "" start.bat --prod');
            expect(startOf('linux')).toBe(core.linuxStartCmd());
            expect(startOf('docker')).toBe('docker compose up -d --no-deps app');
        });

        it('docker uses the migration-only service without seeding the existing database', () => {
            const steps = core.resolveSteps('docker', 'v1.16.0');
            const names = steps.map((s: any) => s.name);
            const migration = names.findIndex((name: string) => /Migracja schematu/.test(name));
            const start = names.findIndex((name: string) => /Uruchomienie/.test(name));
            const stop = names.findIndex((name: string) => /Zatrzymanie aplikacji/.test(name));

            expect(steps.some((step: any) => step.cmd === 'npx prisma migrate deploy')).toBe(false);
            expect(steps.some((step: any) => step.cmd === 'docker compose build app')).toBe(true);
            expect(
                steps.some((step: any) => step.cmd === 'docker compose run --rm db-bootstrap')
            ).toBe(false);
            expect(steps[migration].cmd).toBe('docker compose run --rm db-migrate');
            expect(stop).toBeLessThan(migration);
            expect(migration).toBeLessThan(start);
        });

        it('docker image build passes metadata from the checked out release tag', () => {
            const buildStep = core
                .resolveSteps('docker', 'v1.16.0')
                .find((step: any) => step.name === 'Budowa obrazu aplikacji');
            expect(buildStep?.captureGitMetadata).toBe(true);
        });

        it('docker waliduje konfigurację PostgreSQL Compose przed startem', () => {
            const steps = core.resolveSteps('docker', 'v1.16.0');
            const names = steps.map((s: any) => s.name);
            const prep = names.findIndex((n: string) =>
                /Walidacja konfiguracji Docker PostgreSQL/.test(n)
            );
            const start = names.findIndex((n: string) => /Uruchomienie/.test(n));
            expect(prep).toBeGreaterThanOrEqual(0);
            expect(prep).toBeLessThan(start);
            expect(steps[prep].cmd).toBe('bash scripts/docker-preflight.sh');
        });

        it('windows i linux NIE maja kroku Docker preflight', () => {
            for (const t of ['windows', 'linux']) {
                const steps = core.resolveSteps(t, 'v1.16.0');
                expect(
                    steps.some((s: any) => /Walidacja konfiguracji Docker PostgreSQL/.test(s.name))
                ).toBe(false);
            }
        });

        it('wszystkie targety koncza sie weryfikacja health', () => {
            for (const t of ['windows', 'linux']) {
                const steps = core.resolveSteps(t, 'v1.16.0');
                expect(steps[steps.length - 1].cmd).toMatch(/deploy:check/);
            }
        });

        it('docker po health weryfikuje jeszcze PDF (chromium+shm+smoke)', () => {
            const steps = core.resolveSteps('docker', 'v1.16.0');
            expect(
                steps.some((s: any) =>
                    s.cmd.includes('APP_URL=http://127.0.0.1:10000 app npm run deploy:check')
                )
            ).toBe(true);
            expect(
                steps.some((s: any) => s.cmd === 'docker compose exec -T app npm run prices:verify')
            ).toBe(true);
            expect(steps[steps.length - 1].cmd).toContain('npm run deploy:check:pdf');
        });
    });

    describe('C2 ecosystem.config.cjs (tylko Linux bare-metal)', () => {
        /* eslint-disable @typescript-eslint/no-require-imports -- moduł CJS */
        const eco = require('../../ecosystem.config.cjs') as {
            apps: Array<Record<string, unknown>>;
        };
        /* eslint-enable @typescript-eslint/no-require-imports */
        it('jeden proces fork', () => {
            expect(eco.apps).toHaveLength(1);
            expect(eco.apps[0].name).toBe('sok-oferty');
            expect(eco.apps[0].script).toBe('dist/server.js');
            expect(eco.apps[0].instances).toBe(1);
            expect(eco.apps[0].exec_mode).toBe('fork');
            expect((eco.apps[0].env as Record<string, unknown>).NODE_ENV).toBe('production');
        });
        it('crash loop staje (max_restarts), kill_timeout = graceful 10s', () => {
            expect(eco.apps[0].max_restarts).toBeGreaterThan(0);
            expect(eco.apps[0].min_uptime).toBeDefined();
            expect(eco.apps[0].kill_timeout).toBe(10000);
            expect(eco.apps[0].max_memory_restart).toBeDefined();
        });
    });

    describe('P0.2 linux PM2 start-or-restart', () => {
        it('jawny check: describe -> restart (istnieje) albo start (swiezy profil) -> save', () => {
            const cmd: string = core.linuxStartCmd();
            expect(cmd).toContain('pm2 describe sok-oferty');
            expect(cmd).toContain('pm2 restart sok-oferty');
            // C2: świeży start przez ecosystem (limity), nie ad-hoc CLI.
            expect(cmd).toContain('pm2 start ecosystem.config.cjs');
            expect(cmd).not.toContain('pm2 start dist/server.js');
            expect(cmd).toContain('pm2 save');
            // kolejnosc: najpierw check, save na samym koncu
            expect(cmd.indexOf('pm2 describe')).toBeLessThan(cmd.indexOf('pm2 restart'));
            expect(cmd.indexOf('pm2 restart')).toBeLessThan(cmd.indexOf('pm2 start ecosystem'));
            expect(cmd.lastIndexOf('pm2 save')).toBeGreaterThan(cmd.indexOf('pm2 start ecosystem'));
        });

        it('bez slepego fallbacku: blad restartu nie moze odpalic startu ani zamaskowac exit code', () => {
            const cmd: string = core.linuxStartCmd();
            expect(cmd).not.toMatch(/\|\|\s*pm2 start/);
            // blad galezi if/else przerywa przed save (fail-fast, brak maskowania kodu)
            expect(cmd).toMatch(/fi\s*&&\s*pm2 save/);
        });

        it('deploy i rollback linux uzywaja tej samej komendy start', () => {
            const deployStart = core
                .resolveSteps('linux', 'v1.16.0')
                .find((s: any) => /Uruchomienie/.test(s.name)).cmd;
            const rollbackStart = core
                .rollbackSteps('linux', 'v1.15.1', '/data/backups/x.dump')
                .find((s: any) => /Uruchomienie/.test(s.name)).cmd;
            expect(deployStart).toBe(core.linuxStartCmd());
            expect(rollbackStart).toBe(core.linuxStartCmd());
        });

        describe('scenariusze powloki (stub pm2, tylko gdy dostepny sh)', () => {
            function shAvailable(): boolean {
                try {
                    const r = spawnSync('sh', ['-c', 'exit 0'], { stdio: 'ignore' });
                    return !r.error && r.status === 0;
                } catch {
                    return false;
                }
            }

            // Stub pm2: zachowanie sterowane zmiennymi PM2STUB_DESCRIBE (0/1)
            // i PM2STUB_RESTART (0/1); kazde wywolanie dopisuje sie do CALLS_LOG.
            function runWithStub(describeCode: number, restartCode: number) {
                const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sok-pm2stub-'));
                try {
                    const log = path.join(dir, 'calls.log');
                    const stub =
                        `#!/bin/sh\n` +
                        `echo "$@" >> "${log}"\n` +
                        `case "$1" in\n` +
                        `  describe) exit ${describeCode};;\n` +
                        `  restart) exit ${restartCode};;\n` +
                        `  *) exit 0;;\n` +
                        `esac\n`;
                    const bin = path.join(dir, 'pm2');
                    fs.writeFileSync(bin, stub, 'utf8');
                    fs.chmodSync(bin, 0o755);
                    const env = { ...process.env, PATH: dir + path.delimiter + process.env.PATH };
                    let status: number | null = null;
                    try {
                        execFileSync('sh', ['-c', core.linuxStartCmd()], {
                            env,
                            stdio: 'pipe'
                        });
                        status = 0;
                    } catch (e: any) {
                        status = typeof e?.status === 'number' ? e.status : 1;
                    }
                    const calls = fs.existsSync(log)
                        ? fs.readFileSync(log, 'utf8').trim().split('\n')
                        : [];
                    return { status, calls };
                } finally {
                    fs.rmSync(dir, { recursive: true, force: true });
                }
            }

            it('proces NIE istnieje -> start + save, exit 0', () => {
                if (!shAvailable()) return;
                const { status, calls } = runWithStub(1, 0);
                expect(status).toBe(0);
                expect(calls.some((c: string) => c.includes('start'))).toBe(true);
                expect(calls.some((c: string) => c.includes('restart'))).toBe(false);
                expect(calls.some((c: string) => c === 'save')).toBe(true);
            });

            it('proces ISTNIEJE -> restart + save, exit 0', () => {
                if (!shAvailable()) return;
                const { status, calls } = runWithStub(0, 0);
                expect(status).toBe(0);
                expect(calls.some((c: string) => c.includes('restart'))).toBe(true);
                expect(calls.some((c: string) => c.includes('start dist'))).toBe(false);
                expect(calls.some((c: string) => c === 'save')).toBe(true);
            });

            it('blad restartu -> exit != 0 i BRAK save (fail-fast, bez maskowania)', () => {
                if (!shAvailable()) return;
                const { status, calls } = runWithStub(0, 1);
                expect(status).not.toBe(0);
                expect(calls.some((c: string) => c === 'save')).toBe(false);
                // start NIE moze odpalic po nieudanym restarcie
                expect(calls.some((c: string) => c.includes('start dist'))).toBe(false);
            });
        });
    });

    describe('rollbackSteps', () => {
        it('przywraca baze, wraca na poprzedni tag, buduje i startuje', () => {
            const steps = core.rollbackSteps(
                'linux',
                'v1.15.1',
                '/data/backups/backup_2026-08-01_1.dump'
            );
            const names = steps.map((s: any) => s.name);
            expect(names[0]).toMatch(/Przywrocenie bazy/);
            expect(names).toContain('Powrot na tag v1.15.1');
            expect(names[names.length - 1]).toMatch(/health/i);
        });

        it('restore uruchamia z flaga --yes', () => {
            const steps = core.rollbackSteps('windows', 'v1.15.1', '/data/backups/x.dump');
            expect(steps[0].cmd).toContain('npm run restore "/data/backups/x.dump" -- --yes');
        });

        it('P0.3: restore/rollback linux+docker przez sudo (DB wlasnoscia node)', () => {
            for (const t of ['linux', 'docker']) {
                const steps = core.rollbackSteps(t, 'v1.15.1', '/data/backups/x.dump');
                expect(steps[0].cmd).toBe(
                    'sudo -E npm run restore "/data/backups/x.dump" -- --yes'
                );
            }
        });

        it('P0.3: restore windows bez sudo (natywny model)', () => {
            const steps = core.rollbackSteps('windows', 'v1.15.1', '/data/backups/x.dump');
            expect(steps[0].cmd).toBe('npm run restore "/data/backups/x.dump" -- --yes');
        });

        it('waliduje poprzedni tag', () => {
            expect(() => core.rollbackSteps('linux', 'main', '/tmp/x.dump')).toThrow(
                /Niepoprawny tag/
            );
        });
    });

    describe('runSequential', () => {
        it('wykonuje wszystkie kroki po kolei', async () => {
            const steps = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
            const called: string[] = [];
            await core.runSequential(steps, (s: any) => {
                called.push(s.name);
                return true;
            });
            expect(called).toEqual(['a', 'b', 'c']);
        });

        it('fail-fast: nie wykonuje kolejnych krokow po nieudanym', async () => {
            const steps = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
            const called: string[] = [];
            const runFn = async (s: any) => {
                called.push(s.name);
                return s.name !== 'b';
            };
            await expect(core.runSequential(steps, runFn)).rejects.toThrow('Krok nieudany: b');
            expect(called).toEqual(['a', 'b']);
        });

        it('przekazuje do obslugi bledu informacje, czy start aplikacji zostal podjety', async () => {
            const beforeStart = [{ name: 'Migracja schematu' }];
            const afterStart = [
                { name: 'Uruchomienie aplikacji' },
                { name: 'Weryfikacja po starcie (health)' }
            ];
            const onFailure = jest.fn();

            await expect(
                core.runSequential(beforeStart, async () => false, onFailure)
            ).rejects.toThrow('Krok nieudany: Migracja schematu');
            expect(onFailure).toHaveBeenLastCalledWith(
                expect.objectContaining({ step: beforeStart[0], appStartAttempted: false })
            );

            await expect(
                core.runSequential(
                    afterStart,
                    async (step: any) => step.name !== 'Weryfikacja po starcie (health)',
                    onFailure
                )
            ).rejects.toThrow('Krok nieudany: Weryfikacja po starcie (health)');
            expect(onFailure).toHaveBeenLastCalledWith(
                expect.objectContaining({ step: afterStart[1], appStartAttempted: true })
            );
        });
    });

    describe('planRollback', () => {
        it('wybiera najnowszy backup', () => {
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sok-backup-'));
            try {
                for (const f of [
                    'backup_2026-08-01_1000.dump',
                    'backup_2026-08-10_2000.dump',
                    'not-a-backup.txt'
                ]) {
                    fs.writeFileSync(path.join(dir, f), 'x');
                }
                const picked = core.planRollback(dir);
                expect(path.basename(picked)).toBe('backup_2026-08-10_2000.dump');
            } finally {
                fs.rmSync(dir, { recursive: true, force: true });
            }
        });

        it('rzuca blad gdy brak backupow', () => {
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sok-nobackup-'));
            try {
                expect(() => core.planRollback(dir)).toThrow(/Brak backup/);
            } finally {
                fs.rmSync(dir, { recursive: true, force: true });
            }
        });
    });

    describe('checkHealth', () => {
        it('zwraca true gdy status 200', async () => {
            const fetchFn = async () => ({ status: 200 });
            expect(
                await core.checkHealth('http://x/health', { fetchFn, retries: 1, intervalMs: 1 })
            ).toBe(true);
        });

        it('zwraca false gdy ciagle 500', async () => {
            const fetchFn = async () => ({ status: 500 });
            expect(
                await core.checkHealth('http://x/health', { fetchFn, retries: 2, intervalMs: 1 })
            ).toBe(false);
        });

        it('zwraca false gdy fetch rzuca', async () => {
            const fetchFn = async () => {
                throw new Error('refused');
            };
            expect(
                await core.checkHealth('http://x/health', { fetchFn, retries: 2, intervalMs: 1 })
            ).toBe(false);
        });

        it('zwraca false gdy odpowiedz sie nie pojawia (timeout)', async () => {
            const fetchFn = () => new Promise(() => {});
            expect(
                await core.checkHealth('http://x/health', {
                    fetchFn,
                    retries: 1,
                    intervalMs: 1,
                    timeoutMs: 20
                })
            ).toBe(false);
        });
    });

    describe('checkDeployment', () => {
        it('wymaga gotowości i zgodnej wersji aplikacji', async () => {
            const fetchFn = jest
                .fn()
                .mockResolvedValueOnce({ status: 200 })
                .mockResolvedValueOnce({ status: 200, json: async () => ({ version: '1.58.0' }) });

            await expect(
                core.checkDeployment('https://sok.example', '1.58.0', {
                    fetchFn,
                    retries: 1,
                    intervalMs: 1
                })
            ).resolves.toBe(true);
            expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
                'https://sok.example/health/ready',
                'https://sok.example/api/version'
            ]);
        });

        it('ponawia polling, gdy serwer jest gotowy, ale nadal podaje starą wersję', async () => {
            const fetchFn = jest
                .fn()
                .mockResolvedValueOnce({ status: 200 })
                .mockResolvedValueOnce({ status: 200, json: async () => ({ version: '1.57.0' }) })
                .mockResolvedValueOnce({ status: 200 })
                .mockResolvedValueOnce({ status: 200, json: async () => ({ version: '1.58.0' }) });

            await expect(
                core.checkDeployment('https://sok.example/', '1.58.0', {
                    fetchFn,
                    retries: 2,
                    intervalMs: 1
                })
            ).resolves.toBe(true);
            expect(fetchFn).toHaveBeenCalledTimes(4);
        });

        it('zwraca false po wyczerpaniu prób bez potwierdzenia wersji', async () => {
            const fetchFn = jest
                .fn()
                .mockResolvedValueOnce({ status: 200 })
                .mockResolvedValueOnce({ status: 200, json: async () => ({ version: '1.57.0' }) });

            await expect(
                core.checkDeployment('https://sok.example', '1.58.0', {
                    fetchFn,
                    retries: 1,
                    intervalMs: 1
                })
            ).resolves.toBe(false);
        });
    });

    describe('docker-compose.yml (PostgreSQL)', () => {
        it('uses PostgreSQL 18, a persistent named volume, and explicit app DATABASE_URL', () => {
            const text = fs.readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8');
            const doc: any = yaml.load(text);
            const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
            expect(doc.services.postgres.image).toMatch(/^postgres:18-alpine@sha256:[a-f0-9]{64}$/);
            expect(doc.services.postgres.volumes).toContain('postgres-data:/var/lib/postgresql');
            expect(doc.services.postgres.healthcheck.test.join(' ')).toContain('pg_isready');
            expect(doc.services.app.depends_on.postgres.condition).toBe('service_healthy');
            expect(doc.services.app.build.args).toEqual({
                APP_VERSION: '${APP_VERSION:-unknown}',
                APP_COMMIT_SHA: '${APP_COMMIT_SHA:-}',
                APP_GIT_BRANCH: '${APP_GIT_BRANCH:-}',
                APP_WORKTREE_DIRTY: '${APP_WORKTREE_DIRTY:-unknown}'
            });
            expect(dockerfile).toContain('ARG APP_COMMIT_SHA=');
            expect(dockerfile).toContain('ENV APP_COMMIT_SHA=${APP_COMMIT_SHA}');
            expect(doc.services.app.environment.DATABASE_URL).toBe(
                '${DATABASE_URL:?Set DATABASE_URL in .env}'
            );
            expect(doc.services.app.volumes).toContain('sok-backups:/app/data/backups');
            expect(doc.volumes['postgres-data']).toBeDefined();
        });
    });
});
