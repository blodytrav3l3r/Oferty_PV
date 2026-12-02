const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
    createInventory,
    getValueType,
    normalizePath,
    recordPath,
    visitValue
} = require('../../scripts/inventory-jsonl-archive.cjs');

test('JSONL inventory redacts dynamic path segments and stores no source values', () => {
    const inventory = createInventory();
    visitValue(
        { wells: { 'client@example.com': { name: 'sensitive-name' } }, list: [1, null] },
        inventory
    );

    assert.ok(inventory.pathCounts.has('/wells/<dynamic-key>'));
    assert.ok(![...inventory.pathCounts.keys()].some((fieldPath) => fieldPath.includes('@')));
    assert.ok(!JSON.stringify(inventory).includes('sensitive-name'));
    assert.equal(inventory.redactedPathSegments, 1);
    assert.equal(inventory.pathCounts.get('/list/*'), 2);
});

test('JSONL inventory redacts identifier-shaped and well-map keys', () => {
    const inventory = createInventory();
    visitValue(
        {
            map: { client123: { name: 'x' }, Alice: { role: 'y' } },
            wells: { ClientName: { name: 'z' } }
        },
        inventory
    );

    assert.ok(inventory.pathCounts.has('/map/<dynamic-key>/name'));
    assert.ok(inventory.pathCounts.has('/map/<dynamic-key>/role'));
    assert.ok(inventory.pathCounts.has('/wells/<dynamic-key>/name'));
    assert.ok(!JSON.stringify(inventory).includes('client123'));
    assert.ok(!JSON.stringify(inventory).includes('Alice'));
    assert.ok(!JSON.stringify(inventory).includes('ClientName'));
});

test('JSONL inventory recursively parses embedded JSON strings', () => {
    const inventory = createInventory();
    visitValue({ newData: '{"wells":{"id-1":{"name":"x"}}}' }, inventory);

    assert.equal(inventory.nestedJsonStrings, 1);
    assert.ok(inventory.pathCounts.has('/newData/wells/<dynamic-key>/name'));
    assert.ok(!JSON.stringify(inventory).includes('"x"'));
});

test('JSONL inventory tracks path types and bounded root kinds', () => {
    assert.equal(getValueType(null), 'null');
    assert.equal(getValueType([]), 'array');
    assert.equal(getValueType({}), 'object');
    const inventory = createInventory();
    assert.equal(recordPath(inventory, '/safe/name'), '/safe/name');
    visitValue([null, 'text'], inventory, '/items');
    assert.equal(inventory.valueTypesByPath.get('/items :: array'), 1);
    assert.equal(inventory.valueTypesByPath.get('/items/* :: null'), 1);
    assert.equal(inventory.valueTypesByPath.get('/items/* :: string'), 1);
});

test('JSONL inventory includes serialized JSON scalar values without reparsing decoded strings', () => {
    const inventory = createInventory();
    visitValue({ values: ['null', 'true', '42', '"hello"', 'not-json'] }, inventory);

    assert.equal(inventory.nestedJsonStrings, 4);
    assert.equal(inventory.invalidNestedJsonStrings, 0);
    assert.equal(inventory.valueTypesByPath.get('/values/* :: null'), 1);
    assert.equal(inventory.valueTypesByPath.get('/values/* :: boolean'), 1);
    assert.equal(inventory.valueTypesByPath.get('/values/* :: number'), 1);
    assert.equal(inventory.valueTypesByPath.get('/values/* :: string'), 6);
    assert.ok(!JSON.stringify(inventory).includes('hello'));
});
