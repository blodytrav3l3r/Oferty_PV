const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');

const bootstrapSource = fs.readFileSync(
    path.join(__dirname, '..', '..', 'scripts', 'bootstrap-id-pzk-allocator.mjs'),
    'utf8'
);

describe('ID_PZK allocator bootstrap', () => {
    it('looks up the case-sensitive PostgreSQL sequence as a quoted regclass', () => {
        assert.match(
            bootstrapSource,
            /to_regclass\(\$1\)[\s\S]{0,80}\[\s*`"\$\{SEQUENCE\}"`\s*\]/
        );
    });
});
