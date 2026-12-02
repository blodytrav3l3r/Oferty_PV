const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
    collectFieldPaths,
    collectFieldTypes,
    collectVersionValues,
    createColumnInventory,
    getRootType,
    quoteIdentifier,
    recordValue,
    summarizeManifest
} = require('../../scripts/inventory-json-storage.cjs');

test('JSON inventory distinguishes null, empty, valid and malformed text values', () => {
    const inventory = createColumnInventory();
    recordValue(inventory, null, true);
    recordValue(inventory, '  ');
    recordValue(inventory, 'null');
    recordValue(inventory, '{"a":[{"b":2}]}');
    recordValue(inventory, '{malformed');

    assert.equal(inventory.rows, 5);
    assert.equal(inventory.sqlNull, 1);
    assert.equal(inventory.empty, 1);
    assert.equal(inventory.validJson, 2);
    assert.equal(inventory.invalidNonempty, 1);
    assert.equal(inventory.jsonNull, 1);
    assert.deepEqual(inventory.rootTypes, { null: 1, object: 1 });
    assert.deepEqual([...inventory.fieldPaths].sort(), ['/a', '/a/*', '/a/*/b']);
    assert.equal(JSON.stringify(inventory).includes('malformed'), false);
});

test('native JSON values and escaped RFC 6901 paths are inventoried', () => {
    assert.equal(getRootType([1, 2]), 'array');
    assert.equal(getRootType({}), 'object');
    assert.equal(getRootType(false), 'boolean');
    assert.deepEqual([...collectFieldPaths({ 'a/b': { '~key': 1 } })], ['/a~1b', '/a~1b/~0key']);
    const inventory = createColumnInventory();
    recordValue(inventory, null, false, true);
    assert.equal(inventory.sqlNull, 0);
    assert.equal(inventory.jsonNull, 1);

    const scalarInventory = createColumnInventory();
    recordValue(scalarInventory, 'hello', false, true);
    recordValue(scalarInventory, ' ', false, true);
    assert.equal(scalarInventory.validJson, 2);
    assert.equal(scalarInventory.invalidNonempty, 0);
    assert.equal(scalarInventory.rootTypes.string, 2);
});

test('JSON structure variants and schema version values remain distinguishable', () => {
    const inventory = createColumnInventory();
    recordValue(inventory, '{"schemaVersion":1,"oldField":"x"}');
    recordValue(inventory, '{"schemaVersion":2,"newField":"x"}');
    recordValue(inventory, '{"x":{}}');
    recordValue(inventory, '{"x":"text"}');

    assert.equal(inventory.shapeVariants.size, 4);
    assert.deepEqual([...collectFieldTypes({ x: {} })], [['/x', new Set(['object'])]]);
    assert.deepEqual([...collectFieldTypes({ x: 'text' })], [['/x', new Set(['string'])]]);
    assert.deepEqual(
        [...collectFieldTypes([{ x: null }, { x: 1 }])].map(([path, types]) => [path, [...types]]),
        [
            ['/*', ['object']],
            ['/*/x', ['null', 'number']]
        ]
    );
    assert.deepEqual(collectVersionValues({ nested: [{ payload_version: 'v3' }] }), [
        { path: '/nested/*/payload_version', value: 'string:v3' }
    ]);
    assert.deepEqual(
        [...inventory.versionValues].map(([key, count]) => ({ ...JSON.parse(key), count })),
        [
            { path: '/schemaVersion', value: 'number:1', count: 1 },
            { path: '/schemaVersion', value: 'number:2', count: 1 }
        ]
    );
});

test('database identifiers are quoted safely', () => {
    assert.equal(quoteIdentifier('table"name'), '"table""name"');
});

test('inventory summary exposes counts and source classification only', () => {
    const summary = summarizeManifest({
        source: {
            classification: 'isolated_postgres_test_restore',
            database: 'sok_test',
            schema: 'public',
            postgresVersion: 'PostgreSQL 18.7'
        },
        columnsScanned: 2,
        columns: [
            {
                rows: 4,
                sqlNull: 1,
                empty: 0,
                validJson: 2,
                invalidNonempty: 1,
                jsonNull: 1,
                rootTypes: { object: 1, number: 1 }
            },
            {
                rows: 3,
                sqlNull: 0,
                empty: 1,
                validJson: 2,
                invalidNonempty: 0,
                jsonNull: 0,
                rootTypes: { array: 1, string: 1 }
            }
        ]
    });

    assert.deepEqual(summary, {
        source: 'isolated_postgres_test_restore',
        database: 'sok_test',
        schema: 'public',
        postgresVersion: 'PostgreSQL 18.7',
        columnsScanned: 2,
        structuredJsonColumns: 2,
        scalarJsonColumns: 2,
        columnsWithMalformedText: 1,
        rows: 7,
        sqlNull: 1,
        empty: 1,
        validJson: 4,
        invalidNonempty: 1,
        jsonNull: 1
    });
});
