'use strict';

const fs = require('fs');
const path = require('path');

const TAG_RE = /^v\d+\.\d+\.\d+$/;
const TARGETS = ['windows', 'linux', 'docker'];
const BACKUP_DIR = path.resolve(__dirname, '..', 'data', 'backups');
const BACKUP_FILE_RE = /^backup_\d{4}-\d{2}-\d{2}_\d+\.dump$/;

function validateTag(tag) {
    if (typeof tag !== 'string' || !TAG_RE.test(tag)) {
        throw new Error(
            `Niepoprawny tag: "${String(tag)}". Oczekiwano formatu vX.Y.Z (np. v1.16.0).`
        );
    }
    return tag;
}

function resolveTarget(target) {
    if (!TARGETS.includes(target)) {
        throw new Error(`Nieznany target: "${target}". Dozwolone: ${TARGETS.join(', ')}.`);
    }
    return target;
}

function linuxStartCmd() {
    // P0.2: jawny check istnienia procesu — restart gdy istnieje, start ze
    // swiezego profilu gdy nie (pierwszy deploy). Konstrukcja if/fi zamiast
    // slepego `restart || start`: blad restartu nie moze odpalic startu, a blad
    // galezi przerywa deploy (fail-fast) zanim `pm2 save` zamaskuje exit code.
    // C2: start przez ecosystem.config.cjs (limity crash loop + memory + logi),
    // restart zostawia dotychczasowy profil (reload konfiguracji przy redeploy
    // robi `pm2 restart --update-env` ręcznie, nie tutaj).
    return (
        'if pm2 describe sok-oferty > /dev/null 2>&1; ' +
        'then pm2 restart sok-oferty; ' +
        'else pm2 start ecosystem.config.cjs; ' +
        'fi && pm2 save'
    );
}

function startCmd(target) {
    switch (target) {
        case 'windows':
            // start.bat uruchamia serwer w nowym oknie konsoli i zwraca sterowanie -
            // dzieki temu nastepny krok (health check) moze zostac wykonany.
            return 'start "" start.bat --prod';
        case 'linux':
            return linuxStartCmd();
        case 'docker':
            // The migration-only Compose job has completed before app start.
            return 'docker compose up -d --no-deps app';
        default:
            throw new Error(`Brak komendy start dla targetu: ${target}`);
    }
}

function resolveSteps(target, tag) {
    validateTag(tag);
    resolveTarget(target);
    const isDocker = target === 'docker';
    const steps = [
        ...(isDocker
            ? [
                  {
                      name: 'Sprawdzenie PostgreSQL Compose',
                      cmd: 'docker compose up -d --wait postgres'
                  }
              ]
            : []),
        {
            name: 'Backup bazy danych',
            cmd: isDocker ? 'docker compose exec -T app npm run backup' : 'npm run backup'
        },
        ...(isDocker
            ? [
                  {
                      name: 'Weryfikacja backupu',
                      cmd: 'docker compose exec -T app npm run backup:check'
                  }
              ]
            : []),
        { name: `Pobranie wydania ${tag}`, cmd: `git fetch origin tag ${tag} --no-tags` },
        { name: `Przejscie na ${tag}`, cmd: `git checkout ${tag}` },
        ...(isDocker
            ? []
            : [
                  { name: 'Instalacja zaleznosci', cmd: 'npm ci' },
                  { name: 'Generacja klienta Prisma', cmd: 'npx prisma generate' },
                  { name: 'Budowa projektu', cmd: 'npm run build' }
              ]),
        ...(isDocker
            ? []
            : [{ name: 'Migracja schematu (addytywna)', cmd: 'npx prisma migrate deploy' }])
    ];
    if (target === 'linux') {
        steps.push({
            name: 'Kopiowanie klienta Prisma do dist',
            cmd: 'mkdir -p dist/generated && cp -r generated/prisma-postgres dist/generated/'
        });
    }
    steps.push({
        name: 'Kontrola spojnosci wersji',
        cmd: isDocker ? 'node scripts/check-version.mjs' : 'npm run version:check'
    });
    if (isDocker) {
        steps.push({
            name: 'Walidacja konfiguracji Docker PostgreSQL',
            cmd: 'bash scripts/docker-preflight.sh'
        });
        steps.push({
            name: 'Budowa obrazu aplikacji',
            cmd: 'docker compose build app',
            captureGitMetadata: true
        });
        steps.push({
            name: 'Zatrzymanie aplikacji przed migracjami',
            cmd: 'docker compose stop app'
        });
        steps.push({
            name: 'Migracja schematu (addytywna)',
            cmd: 'docker compose run --rm db-migrate'
        });
    }
    steps.push(
        { name: 'Uruchomienie aplikacji', cmd: startCmd(target) },
        {
            name: 'Weryfikacja po starcie (health)',
            cmd: isDocker
                ? 'docker compose exec -T -e APP_URL=http://127.0.0.1:10000 app npm run deploy:check'
                : 'npm run deploy:check'
        }
    );
    if (isDocker) {
        steps.push({
            name: 'Weryfikacja aktywnego cennika',
            cmd: 'docker compose exec -T app npm run prices:verify'
        });
        // Chromium w kontenerze (cache USER node, /dev/shm) — regresja = wszystkie PDF 500.
        steps.push({
            name: 'Weryfikacja PDF (chromium+shm+smoke)',
            cmd: 'docker compose exec -T -e APP_URL=http://127.0.0.1:10000 app npm run deploy:check:pdf'
        });
    }
    return steps;
}

function findBackups(dir = BACKUP_DIR) {
    if (!fs.existsSync(dir)) {
        return [];
    }
    return fs
        .readdirSync(dir)
        .filter((f) => BACKUP_FILE_RE.test(f))
        .sort();
}

function planRollback(dir = BACKUP_DIR) {
    const list = findBackups(dir);
    if (list.length === 0) {
        throw new Error(`Brak backupów w katalogu: ${dir}`);
    }
    return path.join(dir, list[list.length - 1]);
}

function restoreCmd(target, backupPath) {
    // P0.3: restore/rollback to operacja uprzywilejowana — DB jest wlasnoscia
    // uzytkownika kontenera (linux/docker), wiec zwykly host user dostaje
    // EACCES. Warstwa wywolujaca zapewnia uprawnienia (sudo); sam restore-db.js
    // bez zmian. Windows: brak sudo, natywny model bez kontenera.
    const base = `npm run restore "${backupPath}" -- --yes`;
    return target === 'windows' ? base : `sudo -E ${base}`;
}

function rollbackSteps(target, previousTag, backupPath) {
    validateTag(previousTag);
    resolveTarget(target);
    const steps = [
        {
            name: `Przywrocenie bazy z backupu: ${backupPath}`,
            cmd: restoreCmd(target, backupPath)
        },
        { name: `Powrot na tag ${previousTag}`, cmd: `git checkout ${previousTag}` },
        { name: 'Budowa projektu', cmd: 'npm run build' },
        { name: 'Uruchomienie aplikacji', cmd: startCmd(target) },
        { name: 'Weryfikacja po starcie (health)', cmd: 'npm run deploy:check' }
    ];
    if (target === 'docker') {
        steps.push({
            name: 'Weryfikacja PDF (chromium+shm+smoke)',
            cmd: 'npm run deploy:check:pdf'
        });
    }
    return steps;
}

async function runSequential(steps, runFn, onFailure) {
    let appStartAttempted = false;
    for (const step of steps) {
        if (step.name === 'Uruchomienie aplikacji') appStartAttempted = true;
        try {
            const ok = await runFn(step);
            if (ok === false) throw new Error(`Krok nieudany: ${step.name}`);
        } catch (error) {
            if (onFailure) await onFailure({ step, appStartAttempted, error });
            throw error;
        }
    }
}

async function checkHealth(url, opts) {
    const {
        fetchFn = globalThis.fetch,
        retries = 12,
        intervalMs = 5000,
        timeoutMs = 1500
    } = opts || {};
    for (let i = 0; i < retries; i++) {
        let timer;
        try {
            const timeoutPromise = new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
            });
            const res = await Promise.race([fetchFn(url), timeoutPromise]);
            clearTimeout(timer);
            if (res && res.status === 200) {
                return true;
            }
        } catch {
            clearTimeout(timer);
            // ponowienie do wyczerpania prob
        }
        await new Promise((r) => setTimeout(r, intervalMs));
    }
    return false;
}

async function fetchWithTimeout(fetchFn, url, timeoutMs) {
    const controller = new AbortController();
    let timer;
    try {
        const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => {
                controller.abort();
                reject(new Error('timeout'));
            }, timeoutMs);
        });
        const requestPromise = (async () => {
            const response = await fetchFn(url, { signal: controller.signal });
            const body =
                response?.status === 200 && typeof response.json === 'function'
                    ? await response.json()
                    : undefined;
            return { status: response?.status, body };
        })();
        return await Promise.race([requestPromise, timeoutPromise]);
    } finally {
        clearTimeout(timer);
    }
}

async function checkDeployment(baseUrl, expectedVersion, opts) {
    const {
        fetchFn = globalThis.fetch,
        retries = 12,
        intervalMs = 5000,
        timeoutMs = 1500
    } = opts || {};
    if (typeof baseUrl !== 'string' || typeof expectedVersion !== 'string' || !expectedVersion) {
        return false;
    }

    let base;
    try {
        base = new URL(baseUrl).toString().replace(/\/$/, '');
    } catch {
        return false;
    }

    for (let attempt = 0; attempt < retries; attempt++) {
        try {
            const health = await fetchWithTimeout(fetchFn, `${base}/health/ready`, timeoutMs);
            if (health?.status === 200) {
                const versionResponse = await fetchWithTimeout(
                    fetchFn,
                    `${base}/api/version`,
                    timeoutMs
                );
                if (
                    versionResponse?.status === 200 &&
                    versionResponse.body?.version === expectedVersion
                )
                    return true;
            }
        } catch {
            // Odpowiedź przejściowa, brak JSON lub timeout: retry do limitu prób.
        }
        if (attempt + 1 < retries) {
            await new Promise((resolve) => setTimeout(resolve, intervalMs));
        }
    }
    return false;
}

module.exports = {
    TAG_RE,
    TARGETS,
    BACKUP_DIR,
    validateTag,
    resolveTarget,
    linuxStartCmd,
    restoreCmd,
    startCmd,
    resolveSteps,
    findBackups,
    planRollback,
    rollbackSteps,
    runSequential,
    checkHealth,
    checkDeployment
};
