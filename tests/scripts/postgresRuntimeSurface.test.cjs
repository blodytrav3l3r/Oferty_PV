const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');

function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

const prismaSchema = read('prisma/schema.prisma');
const prismaClient = read('src/prismaClient.ts');
const prismaConfig = read('prisma.config.ts');
const packageJson = JSON.parse(read('package.json'));

assert.match(prismaSchema, /datasource\s+db\s*\{[^}]*provider\s*=\s*"postgresql"/s);
assert.match(prismaClient, /import\s+\{\s*PrismaPg\s*\}\s+from\s+'@prisma\/adapter-pg'/);
assert.match(prismaClient, /requirePostgresDatabaseUrl\(rawUrl\)/);
assert.match(prismaConfig, /path:\s*'prisma\/migrations-postgresql'/);
assert.equal(packageJson.dependencies['@prisma/adapter-pg'] !== undefined, true);
assert.equal(packageJson.dependencies.pg !== undefined, true);
assert.equal(fs.existsSync(path.join(root, 'prisma/migrations-postgresql')), true);
assert.equal(fs.existsSync(path.join(root, 'prisma/migrations')), false);

process.stdout.write('PostgreSQL runtime contract passed.\n');
