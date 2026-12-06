/*
 * tests/ci/workflowStatus.test.ts
 * P1.1: semantyka statusow load/deploy w workflowach (PASS/FAIL/SKIPPED/BLOCKED).
 * Zakaz maskowania: brak serwera / brak konfiguracji NIE moze konczyc sie
 * cichym SUCCESS udajacym wykonany test lub wdrozenie.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const CI = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
const NIGHTLY = fs.readFileSync(
    path.join(ROOT, '.github', 'workflows', 'load-nightly.yml'),
    'utf8'
);
const POSTGRES_DOCKER = fs.readFileSync(
    path.join(ROOT, '.github', 'workflows', 'postgres-docker.yml'),
    'utf8'
);
const ORDER_WRITING_E2E_HARNESSES = [
    'draftLoopProof.cjs',
    'orderTabAutosave.cjs',
    'qeQuickEditSwitch.cjs'
].map((filename) => fs.readFileSync(path.join(ROOT, 'tests', 'playwright', filename), 'utf8'));

describe('P1.1 load status semantics', () => {
    it('ci.yml: brak maskujacego LOAD_SKIP=true', () => {
        expect(CI).not.toMatch(/LOAD_SKIP=true/);
        expect(CI).not.toMatch(/LOAD_SKIP !=/);
    });

    it('ci.yml: brak serwera to FAIL (exit 1 + BLOCKED), nie SKIP', () => {
        expect(CI).toMatch(/brak serwera = FAIL/);
        expect(CI).toMatch(/LOAD_STATUS=BLOCKED/);
        expect(CI).toMatch(/GITHUB_STEP_SUMMARY/);
        // Sekcja load-quick musi zawierac jawny exit 1 po BLOCKED.
        const idx = CI.indexOf('load-quick');
        const section = CI.slice(idx, idx + 6000);
        expect(section).toMatch(/exit 1/);
        expect(section).not.toMatch(/pomijam load-quick \(nie FAIL\)/);
    });

    it('ci.yml: krok Load quick jest bezwarunkowy (brak if LOAD_SKIP)', () => {
        const idx = CI.indexOf('Load quick (self-cleaning');
        expect(idx).toBeGreaterThan(-1);
        const window = CI.slice(Math.max(0, idx - 200), idx + 200);
        expect(window).not.toMatch(/if:\s*env\.LOAD_SKIP/);
    });

    it('load-nightly.yml: swiadome pominiecie tylko przez jawny input skip', () => {
        expect(NIGHTLY).toMatch(/skip:/);
        expect(NIGHTLY).toMatch(/LOAD_SKIP_CONSCIOUS=true/);
        expect(NIGHTLY).toMatch(/SKIPPED \(swiadome pominiecie/);
        expect(NIGHTLY).not.toMatch(/LOAD_SKIP=true/);
    });

    it('load-nightly.yml: brak serwera to FAIL (exit 1 + BLOCKED)', () => {
        expect(NIGHTLY).toMatch(/brak serwera = FAIL/);
        expect(NIGHTLY).toMatch(/LOAD_STATUS=BLOCKED/);
        const idx = NIGHTLY.indexOf('Czekaj na /health');
        const section = NIGHTLY.slice(idx, idx + 3000);
        expect(section).toMatch(/exit 1/);
    });
});

describe('P1.2 deploy status semantics', () => {
    it('hook produkcyjny raportuje DEPLOYED dopiero po readiness i zgodnej wersji', () => {
        const idx = CI.indexOf('deploy-production');
        const section = CI.slice(idx);
        expect(section).toMatch(/DEPLOY_STATUS=DEPLOYED/);
        expect(section).not.toMatch(/readiness not verified/);
        expect(section).toMatch(/npm run deploy:check/);
        expect(section).toMatch(/APP_URL: \$\{\{ vars\.RENDER_PROD_BASE_URL \}\}/);
        expect(section).toMatch(/GITHUB_STEP_SUMMARY/);
    });

    it('waliduje URL produkcji przed wywołaniem hooka i nie pokazuje jego wartości', () => {
        const idx = CI.indexOf('    deploy-production:');
        const section = CI.slice(idx);
        const validation = section.indexOf('Validate production deploy target');
        const hook = section.indexOf('curl -sSf -o /dev/null -X POST "$RENDER_PROD_DEPLOY_HOOK"');
        expect(validation).toBeGreaterThan(-1);
        expect(hook).toBeGreaterThan(validation);
        expect(section).toMatch(/RENDER_PROD_BASE_URL/);
        expect(section).toMatch(/DEPLOY_STATUS=NOT_CONFIGURED/);
        const echoLines = section.match(/^\s*echo\b[^\r\n]*$/gm) ?? [];
        expect(
            echoLines.some((line) =>
                /\$RENDER_PROD_DEPLOY_HOOK|\$\{\{\s*secrets\.RENDER_PROD_DEPLOY_HOOK\s*\}\}/.test(
                    line
                )
            )
        ).toBe(false);
    });

    it('brak hooka to jawne NOT_CONFIGURED, nie DEPLOYED', () => {
        const idx = CI.indexOf('deploy-production');
        const section = CI.slice(idx);
        expect(section).toMatch(/NOT_CONFIGURED/);
        expect(section).toMatch(/nie DEPLOYED/);
        expect(section).not.toMatch(/Pomijam deploy produkcyjny — ustaw/);
    });

    it('curl hooka z flaga -f: blad hooka to FAILED joba (nie silent success)', () => {
        const idx = CI.indexOf('Deploy to Render');
        const section = CI.slice(idx, idx + 1500);
        expect(section).toMatch(/curl -sSf -o \/dev\/null -X POST "\$RENDER_PROD_DEPLOY_HOOK"/);
        expect(section).toMatch(/pipefail/);
    });
});

describe('P2.3 e2e classification', () => {
    function jobSection(name: string): string {
        const idx = CI.indexOf(`    ${name}:`);
        expect(idx).toBeGreaterThan(-1);
        return CI.slice(idx, idx + 800);
    }

    it('tylko e2e-extended ma continue-on-error (jawne advisory)', () => {
        expect(jobSection('e2e-extended')).toMatch(/continue-on-error:\s*true/);
        for (const j of ['e2e-smoke', 'e2e-appname', 'axe-a11y', 'load-quick']) {
            expect(jobSection(j)).not.toMatch(/continue-on-error:\s*true/);
        }
    });

    it('AI dashboard smoke jest blokującym gate, nie testem advisory', () => {
        const smokeStart = CI.indexOf('    e2e-smoke:');
        const extendedStart = CI.indexOf('    e2e-extended:', smokeStart);
        const blockingSection = CI.slice(smokeStart, extendedStart);
        expect(blockingSection).toMatch(/aiDashboardSmoke\.spec\.ts/);
        expect(CI.slice(extendedStart)).not.toMatch(/aiDashboardSmoke\.spec\.ts/);
    });

    it('brak pr-gate: pokrycie version/prisma/prices jest w jobach push-only', () => {
        expect(CI).not.toMatch(/^\s{4}pr-gate:/m);
        const versionCheck = CI.slice(
            CI.indexOf('    version-check:'),
            CI.indexOf('    drift-check:')
        );
        expect(versionCheck).toMatch(/version:check/);
        expect(versionCheck).toMatch(/prices:verify/);
        const driftCheck = CI.slice(
            CI.indexOf('    drift-check:'),
            CI.indexOf('    deploy-production:')
        );
        expect(driftCheck).toMatch(/prisma validate/);
    });

    it('deploy wymaga blocking jobow, w tym axe (bez extended)', () => {
        const idx = CI.indexOf('deploy-production');
        const section = CI.slice(idx, idx + 1200);
        expect(section).toMatch(/e2e-smoke/);
        expect(section).toMatch(/axe-a11y/);
        expect(section).not.toMatch(/e2e-extended/);
    });

    it('deploy wylaczony domyslnie: brama vars.RENDER_DEPLOY_ENABLED', () => {
        const idx = CI.indexOf('    deploy-production:');
        expect(idx).toBeGreaterThan(-1);
        const section = CI.slice(idx, idx + 1200);
        expect(section).toMatch(/vars\.RENDER_DEPLOY_ENABLED == 'true'/);
    });
});

describe('PostgreSQL test toolchain', () => {
    it('blocking Jest and flaky-detect use PostgreSQL 18 client tools', () => {
        const jestJob = CI.slice(CI.indexOf('    test:'), CI.indexOf('    flaky-detect:'));
        const flakyDetect = CI.slice(
            CI.indexOf('    flaky-detect:'),
            CI.indexOf('    docker-build:')
        );
        for (const section of [jestJob, flakyDetect]) {
            expect(section).toMatch(/Install PostgreSQL 18 client tools/);
            expect(section).toMatch(/apt-get install -y postgresql-client-18/);
            expect(section).toMatch(/export PATH="\/usr\/lib\/postgresql\/18\/bin:\$PATH"/);
            expect(section).toMatch(/\/usr\/lib\/postgresql\/18\/bin.*GITHUB_PATH/);
            expect(section).toMatch(/pg_dump --version \| grep -E ' 18/);
            expect(section).toMatch(/pg_restore --version \| grep -E ' 18/);
        }
    });

    it('PostgreSQL Docker smoke uses psql inside the service container', () => {
        expect(POSTGRES_DOCKER).toMatch(/docker ps .*ancestor=postgres:18-alpine/);
        expect(POSTGRES_DOCKER).toMatch(/docker exec .*psql/);
        expect(POSTGRES_DOCKER).toMatch(/ON_ERROR_STOP=1/);
        expect(POSTGRES_DOCKER).not.toMatch(/require\(['"]pg['"]\)/);
    });

    it('PostgreSQL Docker smoke initializes and injects the isolated ID_PZK allocator', () => {
        expect(POSTGRES_DOCKER).toMatch(/initialize-id-pzk/);
        expect(POSTGRES_DOCKER).toMatch(/-e ID_PZK_ALLOCATOR_DATABASE_URL=/);
        expect(POSTGRES_DOCKER).toMatch(/-e ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL=/);
        expect(POSTGRES_DOCKER).not.toMatch(/ID_PZK_HIGH_WATER_S3_BUCKET/);
        expect(POSTGRES_DOCKER).not.toMatch(/ci-id-pzk-s3-server\.cjs/);
        const appStart = POSTGRES_DOCKER.slice(POSTGRES_DOCKER.indexOf('Start application'));
        expect(appStart).toMatch(/-e ID_PZK_ALLOCATOR_DATABASE_URL=/);
        expect(appStart).not.toMatch(/ID_PZK_HIGH_WATER_S3_BUCKET/);
    });

    it('main CI bootstrap provides and initializes the isolated ID_PZK allocator', () => {
        const dockerBuild = CI.slice(
            CI.indexOf('    docker-build:'),
            CI.indexOf('\n    e2e-appname:')
        );
        expect(dockerBuild).toMatch(/initialize-id-pzk/);
        expect(dockerBuild).toMatch(/-e ID_PZK_ALLOCATOR_DATABASE_URL=/);
        expect(dockerBuild).toMatch(/-e ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL=/);
        expect(dockerBuild).not.toMatch(/ID_PZK_HIGH_WATER_S3_BUCKET/);
        expect(dockerBuild).not.toMatch(/ci-id-pzk-s3-server\.cjs/);
        expect(dockerBuild).toMatch(/-e ID_PZK_ALLOCATOR_DATABASE_URL=[^\n]*sok_id_allocator/);
    });

    it('order-writing E2E harnesses inject the isolated PostgreSQL schema as ID_PZK allocator', () => {
        for (const harness of ORDER_WRITING_E2E_HARNESSES) {
            expect(harness).toMatch(/ID_PZK_ALLOCATOR_DATABASE_URL:\s*dbUrl/);
        }

        const extended = CI.slice(CI.indexOf('    e2e-extended:'));
        expect(extended).toMatch(
            /ID_PZK_ALLOCATOR_DATABASE_URL='postgresql:\/\/sok_test:ci-only-sok-test@localhost:5432\/sok_test\?schema=public'/
        );
    });

    it('docker-build provisions PostgreSQL roles without nested shell quoting', () => {
        const start = CI.indexOf('    docker-build:');
        const end = CI.indexOf('\n    e2e-appname:', start);
        const section = CI.slice(start, end);

        expect(start).toBeGreaterThan(-1);
        expect(section).toMatch(/--entrypoint node[^\n]*- <<'NODE'/);
        expect(section).toMatch(/format\('CREATE ROLE %I LOGIN PASSWORD %L'/);
        expect(section).toMatch(/\$1::text,\s*\$2::text/);
        expect(section).not.toMatch(/--entrypoint node[^\n]*-e '/);
    });
});
