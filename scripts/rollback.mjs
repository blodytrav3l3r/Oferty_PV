#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import core from './deploy-core.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_FILE = path.join(__dirname, '..', 'data', 'deploy-log.log');

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    try {
        fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
        fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
    } catch {
        // brak uprawnien do loga nie przerywa rollback
    }
}

function usage() {
    console.error(
        'Uzycie: node scripts/rollback.mjs <windows|linux|docker> <poprzedni_tag> [--dry-run]'
    );
    process.exit(1);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const positional = args.filter((a) => !a.startsWith('--'));
if (positional.length !== 2) {
    usage();
}
const [target, previousTag] = positional;

try {
    core.validateTag(previousTag);
    core.resolveTarget(target);

    if (dryRun) {
        log(
            '[dry-run] NO-GO: rollback jest zablokowany do czasu wdrożenia i weryfikacji odwróconej projekcji ID_PZK; zachowaj bazę i wykonaj naprawę do przodu.'
        );
        process.exit(0);
    }

    core.rollbackSteps(target, previousTag);
} catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`[BLAD] ${msg}`);
    log('=== ROLLBACK PRZERWANY - wykonaj kroki recznie wg docs/DEPLOY_UPDATE.md ===');
    process.exit(1);
}
