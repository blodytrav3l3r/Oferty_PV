const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const zlib = require('node:zlib');

const BACKUP_ROOT = path.resolve(__dirname, '..', 'data', 'backups');
const MAX_DEPTH = 20;

function normalizePath(sourcePath, { dynamicMapKey = false } = {}) {
    const segments = sourcePath.split('/');
    let redactedSegments = 0;
    const normalized = segments.map((segment, index) => {
        if (!segment) return segment;
        if (segment === '*') return segment;
        if (segment === '<dynamic-key>') return segment;
        if ((dynamicMapKey && index === segments.length - 1) || isIdentifierLike(segment)) {
            redactedSegments += 1;
            return '<dynamic-key>';
        }
        if (/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(segment)) return segment;
        redactedSegments += 1;
        return '<dynamic-key>';
    });
    return { path: normalized.join('/'), redactedSegments };
}

function isIdentifierLike(segment) {
    return (
        /^\d+$/.test(segment) ||
        /^[A-Fa-f0-9]{8}-[A-Fa-f0-9-]{27,}$/.test(segment) ||
        /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9_-]{2,}$/.test(segment) ||
        /^[A-Z][a-z]+(?:[A-Z][A-Za-z0-9]*)*$/.test(segment)
    );
}

function increment(map, key, amount = 1) {
    map.set(key, (map.get(key) || 0) + amount);
}

function getValueType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    return typeof value;
}

function createInventory() {
    return {
        invalidLines: 0,
        invalidNestedJsonStrings: 0,
        nestedJsonStrings: 0,
        depthLimitedValues: 0,
        rawPathEntries: 0,
        redactedPathEntries: 0,
        redactedPathSegments: 0,
        pathCounts: new Map(),
        valueTypesByPath: new Map()
    };
}

function recordPath(inventory, sourcePath, options) {
    const normalized = normalizePath(sourcePath, options);
    inventory.rawPathEntries += 1;
    if (normalized.redactedSegments > 0) {
        inventory.redactedPathEntries += 1;
        inventory.redactedPathSegments += normalized.redactedSegments;
    }
    increment(inventory.pathCounts, normalized.path);
    return normalized.path;
}

function visitValue(value, inventory, prefix = '', depth = 0, parseEmbeddedStrings = true) {
    if (depth > MAX_DEPTH) {
        inventory.depthLimitedValues += 1;
        return;
    }
    const type = getValueType(value);
    increment(inventory.valueTypesByPath, `${prefix || '/'} :: ${type}`);

    if (Array.isArray(value)) {
        for (const entry of value) {
            const arrayPath = recordPath(inventory, `${prefix}/*`);
            visitValue(entry, inventory, arrayPath, depth + 1);
        }
        return;
    }

    if (value && typeof value === 'object') {
        const dynamicMap = /(?:^|\/)(?:wells|orders|offers|productions)$/.test(prefix);
        for (const [key, entry] of Object.entries(value)) {
            const fieldPath = recordPath(
                inventory,
                `${prefix}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
                { dynamicMapKey: dynamicMap }
            );
            visitValue(entry, inventory, fieldPath, depth + 1);
        }
        return;
    }

    if (!parseEmbeddedStrings || typeof value !== 'string') return;
    const candidate = value.trimStart();
    const isJsonScalar =
        /^(?:null|true|false|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|"[\s\S]*")$/.test(
            candidate
        );
    const isJsonContainer = candidate.startsWith('{') || candidate.startsWith('[');
    if (!isJsonContainer && !isJsonScalar) return;
    try {
        inventory.nestedJsonStrings += 1;
        visitValue(JSON.parse(candidate), inventory, prefix, depth + 1, false);
    } catch {
        inventory.invalidNestedJsonStrings += 1;
    }
}

function toSortedEntries(map) {
    return [...map]
        .map(([key, count]) => ({ path: key, count }))
        .sort((left, right) => left.path.localeCompare(right.path));
}

async function assertArchiveManifest(archivePath) {
    const backupRoot = await fs.promises.realpath(BACKUP_ROOT);
    const actualPath = await fs.promises.realpath(archivePath);
    const relative = path.relative(backupRoot, actualPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
        throw new Error('Archive must be a file inside data/backups');
    }

    const stat = await fs.promises.stat(actualPath);
    if (!stat.isFile() || !actualPath.endsWith('.jsonl.gz')) {
        throw new Error('Archive must be a .jsonl.gz file');
    }
    const manifestCandidate = `${actualPath}.manifest.json`;
    const manifestPath = await fs.promises.realpath(manifestCandidate);
    const manifestRelative = path.relative(backupRoot, manifestPath);
    if (
        !manifestRelative ||
        manifestRelative.startsWith('..') ||
        path.isAbsolute(manifestRelative)
    ) {
        throw new Error('Archive manifest must be a file inside data/backups');
    }
    const manifestStat = await fs.promises.stat(manifestPath);
    if (!manifestStat.isFile()) throw new Error('Archive manifest must be a file');
    const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));
    if (manifest.archive !== path.basename(actualPath)) {
        throw new Error('Archive filename does not match its manifest');
    }
    return { archivePath: actualPath, manifest };
}

async function inventoryArchive(inputPath) {
    const { archivePath, manifest } = await assertArchiveManifest(inputPath);
    const inventory = createInventory();
    const checksum = crypto.createHash('sha256');
    const compressedStream = fs.createReadStream(archivePath);
    const checksumStream = new Transform({
        transform(chunk, encoding, callback) {
            checksum.update(chunk);
            callback(null, chunk);
        }
    });
    const jsonlStream = zlib.createGunzip();
    const transfer = pipeline(compressedStream, checksumStream, jsonlStream);
    const lines = readline.createInterface({ input: jsonlStream, crlfDelay: Infinity });
    let rows = 0;

    try {
        for await (const line of lines) {
            rows += 1;
            try {
                visitValue(JSON.parse(line), inventory);
            } catch {
                inventory.invalidLines += 1;
            }
        }
    } finally {
        await transfer;
    }

    const archiveSha256 = checksum.digest('hex');
    if (archiveSha256 !== manifest.archiveSha256) {
        throw new Error('Archive checksum does not match its manifest');
    }
    if (rows !== manifest.rows) throw new Error('JSONL row count does not match its manifest');

    return {
        generatedAt: new Date().toISOString(),
        source: {
            archive: path
                .relative(path.resolve(__dirname, '..'), archivePath)
                .replaceAll(path.sep, '/'),
            sourceDatabasePath: manifest.dbPath,
            sha256: archiveSha256,
            rows
        },
        method: 'Streaming gzip JSONL scan. Source values and dynamic key text are excluded; non-field-like path segments are replaced by <dynamic-key> and counted.',
        valuesIncluded: false,
        dynamicKeyTextIncluded: false,
        invalidLines: inventory.invalidLines,
        nestedJsonStrings: inventory.nestedJsonStrings,
        invalidNestedJsonStrings: inventory.invalidNestedJsonStrings,
        depthLimitedValues: inventory.depthLimitedValues,
        distinctFieldPaths: inventory.pathCounts.size,
        dynamicKeySummary: {
            pathEntriesWithRedactedSegments: inventory.redactedPathEntries,
            redactedPathSegments: inventory.redactedPathSegments
        },
        paths: toSortedEntries(inventory.pathCounts),
        valueTypesByPath: toSortedEntries(inventory.valueTypesByPath)
    };
}

if (require.main === module) {
    const inputPath = process.argv[2];
    if (!inputPath) {
        process.stderr.write(
            'Usage: node scripts/inventory-jsonl-archive.cjs data/backups/<archive>.jsonl.gz\n'
        );
        process.exitCode = 2;
    } else {
        inventoryArchive(inputPath)
            .then((manifest) => process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`))
            .catch((error) => {
                process.stderr.write(`Audit archive inventory failed: ${error.message}\n`);
                process.exitCode = 1;
            });
    }
}

module.exports = {
    createInventory,
    getValueType,
    normalizePath,
    recordPath,
    visitValue
};
