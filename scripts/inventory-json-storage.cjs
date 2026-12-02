const { Client } = require('pg');
const { getPostgresTestConfig } = require('./postgres-test-url.cjs');

const FETCH_SIZE = 500;
const CURSOR_NAME = 'json_storage_inventory';

function quoteIdentifier(identifier) {
    return `"${String(identifier).replaceAll('"', '""')}"`;
}

function getRootType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';
    return typeof value;
}

function collectFieldPaths(value, prefix = '', paths = new Set()) {
    if (Array.isArray(value)) {
        value.forEach((entry) => {
            const arrayPath = `${prefix}/*`;
            paths.add(arrayPath);
            collectFieldPaths(entry, arrayPath, paths);
        });
        return paths;
    }
    if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) {
            const escapedKey = key.replaceAll('~', '~0').replaceAll('/', '~1');
            const fieldPath = `${prefix}/${escapedKey}`;
            paths.add(fieldPath);
            collectFieldPaths(entry, fieldPath, paths);
        }
    }
    return paths;
}

function collectVersionValues(value, prefix = '', versions = []) {
    if (Array.isArray(value)) {
        value.forEach((entry) => collectVersionValues(entry, `${prefix}/*`, versions));
        return versions;
    }
    if (!value || typeof value !== 'object') return versions;

    for (const [key, entry] of Object.entries(value)) {
        const escapedKey = key.replaceAll('~', '~0').replaceAll('/', '~1');
        const fieldPath = `${prefix}/${escapedKey}`;
        if (/^(?:schema|payload|format)[_-]?version$/i.test(key)) {
            if (['string', 'number', 'boolean'].includes(typeof entry)) {
                versions.push({ path: fieldPath, value: `${typeof entry}:${entry}` });
            }
            continue;
        }
        collectVersionValues(entry, fieldPath, versions);
    }
    return versions;
}

function collectFieldTypes(value, prefix = '', fieldTypes = new Map()) {
    if (Array.isArray(value)) {
        value.forEach((entry) => {
            const arrayPath = `${prefix}/*`;
            addFieldType(fieldTypes, arrayPath, getRootType(entry));
            collectFieldTypes(entry, arrayPath, fieldTypes);
        });
        return fieldTypes;
    }
    if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) {
            const escapedKey = key.replaceAll('~', '~0').replaceAll('/', '~1');
            const fieldPath = `${prefix}/${escapedKey}`;
            addFieldType(fieldTypes, fieldPath, getRootType(entry));
            collectFieldTypes(entry, fieldPath, fieldTypes);
        }
    }
    return fieldTypes;
}

function addFieldType(fieldTypes, path, type) {
    const types = fieldTypes.get(path) || new Set();
    types.add(type);
    fieldTypes.set(path, types);
}

function createColumnInventory() {
    return {
        rows: 0,
        sqlNull: 0,
        empty: 0,
        validJson: 0,
        invalidNonempty: 0,
        jsonNull: 0,
        rootTypes: {},
        fieldPaths: new Set(),
        shapeVariants: new Map(),
        versionValues: new Map()
    };
}

function recordValue(inventory, rawValue, isSqlNull = false, isNativeJson = false) {
    inventory.rows += 1;
    if (isSqlNull) {
        inventory.sqlNull += 1;
        return;
    }

    if (!isNativeJson && typeof rawValue === 'string' && rawValue.trim() === '') {
        inventory.empty += 1;
        return;
    }

    let value = rawValue;
    if (typeof rawValue === 'string' && !isNativeJson) {
        try {
            value = JSON.parse(rawValue);
        } catch {
            inventory.invalidNonempty += 1;
            return;
        }
    }

    inventory.validJson += 1;
    const rootType = getRootType(value);
    inventory.rootTypes[rootType] = (inventory.rootTypes[rootType] || 0) + 1;
    if (rootType === 'null') inventory.jsonNull += 1;
    const fieldPaths = [...collectFieldPaths(value)].sort();
    const fieldTypes = [...collectFieldTypes(value)]
        .map(([path, types]) => ({ path, types: [...types].sort() }))
        .sort((left, right) => left.path.localeCompare(right.path));
    for (const fieldPath of fieldPaths) inventory.fieldPaths.add(fieldPath);

    const shapeKey = JSON.stringify({ rootType, fieldPaths, fieldTypes });
    const existingShape = inventory.shapeVariants.get(shapeKey);
    inventory.shapeVariants.set(shapeKey, {
        rootType,
        fieldPaths,
        fieldTypes,
        count: (existingShape?.count || 0) + 1
    });
    for (const version of collectVersionValues(value)) {
        const versionKey = JSON.stringify(version);
        const count = inventory.versionValues.get(versionKey) || 0;
        inventory.versionValues.set(versionKey, count + 1);
    }
}

function toManifestColumn(column, inventory) {
    return {
        schema: column.table_schema,
        table: column.table_name,
        column: column.column_name,
        postgresType: column.data_type,
        ...inventory,
        fieldPaths: [...inventory.fieldPaths].sort(),
        shapeVariants: [...inventory.shapeVariants.values()].sort((left, right) =>
            JSON.stringify(left).localeCompare(JSON.stringify(right))
        ),
        versionValues: [...inventory.versionValues].map(([versionKey, count]) => ({
            ...JSON.parse(versionKey),
            count
        }))
    };
}

async function inventoryColumn(client, column) {
    const table = `${quoteIdentifier(column.table_schema)}.${quoteIdentifier(column.table_name)}`;
    const field = quoteIdentifier(column.column_name);
    await client.query(
        `DECLARE ${CURSOR_NAME} NO SCROLL CURSOR FOR SELECT ${field}, ${field} IS NULL AS is_sql_null FROM ${table}`
    );

    const inventory = createColumnInventory();
    try {
        while (true) {
            const batch = await client.query(`FETCH FORWARD ${FETCH_SIZE} FROM ${CURSOR_NAME}`);
            if (batch.rows.length === 0) break;
            for (const row of batch.rows) {
                recordValue(
                    inventory,
                    row[column.column_name],
                    row.is_sql_null,
                    ['json', 'jsonb'].includes(column.data_type)
                );
            }
        }
    } finally {
        await client.query(`CLOSE ${CURSOR_NAME}`);
    }
    return toManifestColumn(column, inventory);
}

async function createInventoryManifest() {
    const { url } = getPostgresTestConfig();
    const database = decodeURIComponent(url.pathname.slice(1));
    const client = new Client({ connectionString: url.toString() });
    await client.connect();
    let transactionOpen = false;

    try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        transactionOpen = true;
        const {
            rows: [source]
        } = await client.query(`
            SELECT current_database() AS database,
                   current_schema() AS schema,
                   current_setting('server_version_num')::integer AS server_version_num,
                   version() AS server_version
        `);
        if (source.database !== database)
            throw new Error('Connected database does not match POSTGRES_TEST_URL');
        if (source.server_version_num < 180000 || source.server_version_num >= 190000) {
            throw new Error('JSON inventory requires PostgreSQL 18');
        }

        const { rows: columns } = await client.query(
            `SELECT columns.table_schema, columns.table_name, columns.column_name,
                    columns.data_type
             FROM information_schema.columns AS columns
             JOIN information_schema.tables AS tables
               ON tables.table_schema = columns.table_schema
              AND tables.table_name = columns.table_name
              AND tables.table_type = 'BASE TABLE'
             WHERE columns.table_schema = current_schema()
               AND (columns.data_type IN ('text', 'character varying', 'character')
                    OR columns.udt_name IN ('json', 'jsonb'))
             ORDER BY columns.table_name, columns.ordinal_position`
        );
        const inventory = [];
        for (const column of columns) inventory.push(await inventoryColumn(client, column));

        return {
            generatedAt: new Date().toISOString(),
            source: {
                classification: 'isolated_postgres_test_restore',
                database: source.database,
                schema: source.schema,
                postgresVersion: source.server_version,
                serverVersionNum: source.server_version_num,
                valuesIncluded: false
            },
            method: 'Read-only repeatable-read scan of all text and native JSON/JSONB columns. Output contains counts, JSON root types, field paths, structure variants, and version-key distributions; no source cell values are stored.',
            columnsScanned: columns.length,
            columns: inventory
        };
    } finally {
        if (transactionOpen) await client.query('ROLLBACK');
        await client.end();
    }
}

function summarizeManifest(manifest) {
    return manifest.columns.reduce(
        (summary, column) => ({
            ...summary,
            rows: summary.rows + column.rows,
            sqlNull: summary.sqlNull + column.sqlNull,
            empty: summary.empty + column.empty,
            validJson: summary.validJson + column.validJson,
            invalidNonempty: summary.invalidNonempty + column.invalidNonempty,
            jsonNull: summary.jsonNull + column.jsonNull
        }),
        {
            source: manifest.source.classification,
            database: manifest.source.database,
            schema: manifest.source.schema,
            postgresVersion: manifest.source.postgresVersion,
            columnsScanned: manifest.columnsScanned,
            structuredJsonColumns: manifest.columns.filter(
                (column) =>
                    column.rootTypes.object > 0 || column.rootTypes.array > 0 || column.jsonNull > 0
            ).length,
            scalarJsonColumns: manifest.columns.filter(
                (column) =>
                    column.rootTypes.string > 0 ||
                    column.rootTypes.number > 0 ||
                    column.rootTypes.boolean > 0
            ).length,
            columnsWithMalformedText: manifest.columns.filter(
                (column) => column.invalidNonempty > 0
            ).length,
            rows: 0,
            sqlNull: 0,
            empty: 0,
            validJson: 0,
            invalidNonempty: 0,
            jsonNull: 0
        }
    );
}

if (require.main === module) {
    createInventoryManifest()
        .then((manifest) => {
            const output = process.argv.includes('--summary')
                ? summarizeManifest(manifest)
                : manifest;
            process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
        })
        .catch((error) => {
            process.stderr.write(`JSON inventory failed: ${error.message}\n`);
            process.exitCode = 1;
        });
}

module.exports = {
    collectFieldPaths,
    collectFieldTypes,
    collectVersionValues,
    createColumnInventory,
    getRootType,
    quoteIdentifier,
    recordValue,
    summarizeManifest
};
