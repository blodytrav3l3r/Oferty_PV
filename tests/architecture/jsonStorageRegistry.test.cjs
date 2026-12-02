const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');
const registryPath = path.join(root, 'docs', 'architecture', 'json-storage-registry.json');
const candidateName =
    /(?:data|history|payload|snapshot|configjson|config|metrics|features|weights|context|responsebody|subusers)$/i;
const allowedClassifications = new Set([
    'business-migration-pending-inventory',
    'business-snapshot-keep-pending-review',
    'current-plain-text',
    'existing-relational-keep',
    'inventory-pending',
    'technical-ai-payload',
    'technical-audit-snapshot',
    'technical-config-keep',
    'technical-idempotency-snapshot',
    'technical-ml-artifact',
    'technical-ml-snapshot',
    'technical-telemetry-snapshot',
    'technical-version-history'
]);

function readModels(schema) {
    return [...schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^}/gm)].map(([, modelName, body]) => ({
        modelName,
        fields: body.split(/\r?\n/).flatMap((line) => {
            const fieldMatch = line.match(/^\s*(\w+)\s+(\w+)(?:\?|\[\])?(?:\s|$)/);
            return fieldMatch ? [{ name: fieldMatch[1], type: fieldMatch[2], line }] : [];
        })
    }));
}

function readModelFields(schema) {
    return new Map(
        readModels(schema).flatMap(({ modelName, fields }) =>
            fields.map(({ name, type }) => [`${modelName}.${name}`, type])
        )
    );
}

function readBaseSchema() {
    const baseRef = process.env.GITHUB_ACTIONS === 'true' ? 'HEAD^1' : 'HEAD';
    return execFileSync('git', ['show', `${baseRef}:prisma/schema.prisma`], {
        cwd: root,
        encoding: 'utf8'
    });
}

function findUnregisteredStringFields(baseSchema, currentSchema, registry) {
    const baseFields = readModelFields(baseSchema);
    const currentFields = readModelFields(currentSchema);
    const addedStrings = [...currentFields.entries()]
        .filter(([id, type]) => type === 'String' && baseFields.get(id) !== 'String')
        .map(([id]) => id);
    const registered = new Set(registry.entries.map((entry) => `${entry.model}.${entry.field}`));

    return addedStrings.filter((id) => !registered.has(id));
}

function readSourceFiles(directory) {
    if (!fs.existsSync(directory)) return [];

    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const entryPath = path.join(directory, entry.name);
        if (entry.isDirectory()) return readSourceFiles(entryPath);
        return /\.(?:[cm]?js|tsx?)$/i.test(entry.name) ? [entryPath] : [];
    });
}

function containsJsonStringify(node) {
    if (ts.isCallExpression(node)) {
        const expression = node.expression;
        if (
            ts.isPropertyAccessExpression(expression) &&
            ts.isIdentifier(expression.expression) &&
            expression.expression.text === 'JSON' &&
            expression.name.text === 'stringify'
        ) {
            return true;
        }
    }

    return node.getChildren().some((child) => containsJsonStringify(child));
}

function containsResolvedJsonStringify(node, sourceFile, depth = 0) {
    if (!node || depth > 8) return false;
    if (containsJsonStringify(node)) return true;
    if (
        ts.isParenthesizedExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isSatisfiesExpression(node) ||
        ts.isNonNullExpression(node)
    ) {
        return containsResolvedJsonStringify(node.expression, sourceFile, depth + 1);
    }
    if (ts.isIdentifier(node)) {
        const initializer = findVisibleInitializer(node, sourceFile);
        return initializer
            ? containsResolvedJsonStringify(initializer, sourceFile, depth + 1)
            : false;
    }
    return false;
}

function resolveWriteExpression(node, sourceFile, depth = 0) {
    if (!node || depth > 8) return [];
    if (
        ts.isParenthesizedExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isSatisfiesExpression(node) ||
        ts.isNonNullExpression(node)
    ) {
        return resolveWriteExpression(node.expression, sourceFile, depth + 1);
    }
    if (ts.isObjectLiteralExpression(node)) return [node];
    if (ts.isArrayLiteralExpression(node)) {
        return node.elements.flatMap((element) =>
            resolveWriteExpression(element, sourceFile, depth + 1)
        );
    }
    if (ts.isIdentifier(node)) {
        const initializer = findVisibleInitializer(node, sourceFile);
        return initializer ? resolveWriteExpression(initializer, sourceFile, depth + 1) : [];
    }
    return [];
}

function findVisibleInitializer(node, sourceFile) {
    const declarations = [];
    function findDeclaration(candidate) {
        if (
            ts.isVariableDeclaration(candidate) &&
            ts.isIdentifier(candidate.name) &&
            candidate.name.text === node.text &&
            candidate.initializer
        ) {
            declarations.push(candidate.initializer);
        }
        candidate.forEachChild(findDeclaration);
    }
    findDeclaration(sourceFile);
    const useFunctionScope = getFunctionScope(node);
    function findJsonReassignment(candidate) {
        const assignedIdentifier = ts.isBinaryExpression(candidate)
            ? getAssignedRootIdentifier(candidate.left)
            : null;
        if (
            ts.isBinaryExpression(candidate) &&
            candidate.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            assignedIdentifier?.text === node.text &&
            candidate.getStart(sourceFile) < node.getStart(sourceFile) &&
            getFunctionScope(candidate) === useFunctionScope &&
            containsResolvedJsonStringify(candidate.right, sourceFile)
        ) {
            throw new Error(`Reassigned JSON write payload alias '${node.text}' requires review.`);
        }
        candidate.forEachChild(findJsonReassignment);
    }
    findJsonReassignment(sourceFile);
    const visibleScopes = [];
    for (let scope = getLexicalScope(node); scope; scope = getParentLexicalScope(scope)) {
        visibleScopes.push(scope);
        if (ts.isSourceFile(scope)) break;
    }
    for (const scope of visibleScopes) {
        const scopedInitializers = declarations.filter(
            (initializer) => getDeclarationScope(initializer) === scope
        );
        if (scopedInitializers.length === 1) return scopedInitializers[0];
        if (scopedInitializers.length > 1) {
            if (scopedInitializers.some(containsJsonStringify)) {
                throw new Error(`Ambiguous JSON write payload alias '${node.text}'.`);
            }
            return null;
        }
    }
    return null;
}

function getAssignedRootIdentifier(node) {
    let current = node;
    while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
        current = current.expression;
    }
    return ts.isIdentifier(current) ? current : null;
}

function getLexicalScope(node) {
    for (let current = node; current; current = current.parent) {
        if (ts.isBlock(current) || ts.isFunctionLike(current) || ts.isSourceFile(current)) {
            return current;
        }
    }
    return null;
}

function getParentLexicalScope(scope) {
    for (let current = scope?.parent; current; current = current.parent) {
        if (ts.isBlock(current) || ts.isFunctionLike(current) || ts.isSourceFile(current)) {
            return current;
        }
    }
    return null;
}

function getDeclarationScope(initializer) {
    let declaration = initializer;
    while (declaration && !ts.isVariableDeclaration(declaration)) {
        declaration = declaration.parent;
    }
    const declarationList = declaration?.parent;
    if (
        declarationList &&
        ts.isVariableDeclarationList(declarationList) &&
        !(declarationList.flags & ts.NodeFlags.BlockScoped)
    ) {
        for (let current = declarationList.parent; current; current = current.parent) {
            if (ts.isFunctionLike(current) || ts.isSourceFile(current)) return current;
        }
    }
    return getLexicalScope(initializer);
}

function getFunctionScope(node) {
    for (let current = node; current; current = current.parent) {
        if (ts.isFunctionLike(current) || ts.isSourceFile(current)) return current;
    }
    return null;
}

function readPropertyName(name) {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name))
        return name.text;
    return null;
}

function findPrismaJsonWriteFields(sourceFiles, modelFields) {
    return findPrismaJsonWriteFieldsFromSources(
        sourceFiles.map((filePath) => ({
            filePath,
            source: fs.readFileSync(filePath, 'utf8')
        })),
        modelFields
    );
}

function findPrismaJsonWriteFieldsFromSources(sourceFiles, modelFields) {
    const modelNames = new Set([...modelFields.keys()].map((id) => id.split('.')[0]));
    const models = new Map(
        [...modelNames].flatMap((name) => [
            [name, name],
            [name[0].toLowerCase() + name.slice(1), name]
        ])
    );
    const found = new Set();
    const writeMethods = new Set([
        'create',
        'createMany',
        'createManyAndReturn',
        'update',
        'updateMany',
        'updateManyAndReturn',
        'upsert'
    ]);

    for (const { filePath, source } of sourceFiles) {
        scanPrismaJsonWriteSource(
            filePath,
            source,
            modelFields,
            models,
            modelNames,
            writeMethods,
            found
        );
    }

    return [...found].sort();
}

function scanPrismaJsonWriteSource(
    filePath,
    source,
    modelFields,
    models,
    modelNames,
    writeMethods,
    found
) {
    const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true);

    function visit(node) {
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
            const methodName = node.expression.name.text;
            const delegate = node.expression.expression;
            const modelName = ts.isPropertyAccessExpression(delegate)
                ? models.get(delegate.name.text)
                : null;

            if (writeMethods.has(methodName) && modelName) {
                const argument = resolveWriteExpression(node.arguments[0], sourceFile);
                if (argument.length) {
                    const roots = argument.flatMap((argumentObject) =>
                        argumentObject.properties.flatMap((property) => {
                            const key = readPropertyName(property.name);
                            const value = ts.isPropertyAssignment(property)
                                ? property.initializer
                                : ts.isShorthandPropertyAssignment(property)
                                  ? property.name
                                  : null;
                            return ['data', 'create', 'update'].includes(key) && value
                                ? [value]
                                : [];
                        })
                    );

                    for (const rootNode of roots) {
                        scanWritePayload(
                            rootNode,
                            modelName,
                            sourceFile,
                            modelFields,
                            modelNames,
                            found
                        );
                    }
                }
            }
        }

        node.forEachChild(visit);
    }

    visit(sourceFile);
}

function scanWritePayload(node, modelName, sourceFile, modelFields, modelNames, found, depth = 0) {
    if (depth > 8) return;
    for (const objectNode of resolveWriteExpression(node, sourceFile, depth)) {
        for (const property of objectNode.properties) {
            if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
                continue;
            }

            const fieldName = readPropertyName(property.name);
            if (!fieldName) continue;
            const value = ts.isPropertyAssignment(property) ? property.initializer : property.name;
            if (['create', 'createMany', 'update', 'upsert'].includes(fieldName)) {
                scanWritePayload(
                    value,
                    modelName,
                    sourceFile,
                    modelFields,
                    modelNames,
                    found,
                    depth + 1
                );
                continue;
            }
            const fieldType = modelFields.get(`${modelName}.${fieldName}`);
            if (
                containsResolvedJsonStringify(value, sourceFile) &&
                (fieldType === 'String' || fieldType === 'Json')
            ) {
                found.add(`${modelName}.${fieldName}`);
            }

            if (modelNames.has(fieldType)) {
                scanWritePayload(
                    value,
                    fieldType,
                    sourceFile,
                    modelFields,
                    modelNames,
                    found,
                    depth + 1
                );
            }
        }
    }
}

function findRawJsonWriteSources(sourceFiles) {
    const found = [];
    const sources = sourceFiles.map((entry) =>
        typeof entry === 'string'
            ? { filePath: entry, source: fs.readFileSync(entry, 'utf8') }
            : entry
    );
    for (const { filePath, source } of sources) {
        const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true);
        function visit(node) {
            const expression = ts.isCallExpression(node)
                ? node.expression
                : ts.isTaggedTemplateExpression(node)
                  ? node.tag
                  : null;
            if (expression && ts.isPropertyAccessExpression(expression)) {
                const methodName = expression.name.text;
                if (
                    ['$executeRaw', '$executeRawUnsafe', '$queryRaw', '$queryRawUnsafe'].includes(
                        methodName
                    ) &&
                    containsJsonStringify(node) &&
                    /\b(?:INSERT|UPDATE)\b/i.test(node.getText(sourceFile))
                ) {
                    const { line } = sourceFile.getLineAndCharacterOfPosition(
                        node.getStart(sourceFile)
                    );
                    found.push(`${path.relative(root, filePath)}:${line + 1}`);
                }
            }
            node.forEachChild(visit);
        }
        visit(sourceFile);
    }
    return found.sort();
}

function findInvalidJsonWriteRegistryEntries(jsonWriteFields, registry) {
    const entries = new Map(
        registry.entries.map((entry) => [`${entry.model}.${entry.field}`, entry])
    );

    return jsonWriteFields.filter((field) => {
        const entry = entries.get(field);
        return !entry || entry.classification === 'current-plain-text';
    });
}

function findJsonStorageCandidates(schema) {
    const fields = readModelFields(schema);
    const candidates = readModels(schema).flatMap(({ modelName, fields: modelFields }) =>
        modelFields.flatMap(({ name, type, line }) => {
            const hasJsonComment = /\/\/.*\bJSON\s*:/i.test(line);
            const hasPlainTextComment = /\/\/.*\bPlain\s+text\s*:/i.test(line);
            const isCandidate =
                type === 'Json' ||
                (type === 'String' &&
                    (candidateName.test(name) ||
                        /^value$/i.test(name) ||
                        hasJsonComment ||
                        hasPlainTextComment));
            return isCandidate ? [`${modelName}.${name}`] : [];
        })
    );

    return { candidates: [...new Set(candidates)].sort(), fields };
}

function readRegistry() {
    return JSON.parse(fs.readFileSync(registryPath, 'utf8'));
}

test('all Prisma JSON and JSON-like String fields have a registry decision', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    const { candidates } = findJsonStorageCandidates(schema);
    const registry = readRegistry();
    const registered = new Set(registry.entries.map((entry) => `${entry.model}.${entry.field}`));

    assert.deepEqual(
        candidates.filter((field) => !registered.has(field)),
        []
    );
});

test('registry entries point to real Prisma String or Json fields and are unique', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    const { fields } = findJsonStorageCandidates(schema);
    const registry = readRegistry();
    const ids = registry.entries.map((entry) => `${entry.model}.${entry.field}`);

    assert.equal(new Set(ids).size, ids.length);
    for (const entry of registry.entries) {
        assert.ok(
            fields.has(`${entry.model}.${entry.field}`),
            `${entry.model}.${entry.field} is absent from Prisma`
        );
        assert.ok(['String', 'Json'].includes(fields.get(`${entry.model}.${entry.field}`)));
        assert.ok(
            allowedClassifications.has(entry.classification),
            `${entry.model}.${entry.field} has an unknown classification`
        );
        assert.ok(
            typeof entry.reason === 'string' && entry.reason.trim().length >= 25,
            `${entry.model}.${entry.field} needs a specific reason`
        );
    }
});

test('new String fields require an explicit registry decision, regardless of field name', () => {
    const baseSchema = `
model Example {
  id String @id
}
`;
    const schema = `
model Example {
  id String @id
  encodedState String
}
`;
    const registry = { entries: [] };

    assert.deepEqual(findUnregisteredStringFields(baseSchema, schema, registry), [
        'Example.encodedState'
    ]);
    assert.deepEqual(
        findUnregisteredStringFields(baseSchema, schema, {
            ...registry,
            entries: [
                {
                    model: 'Example',
                    field: 'encodedState',
                    classification: 'current-plain-text',
                    reason: 'Opaque field is explicitly reviewed as plain text.'
                }
            ]
        }),
        []
    );
});

test('String fields added to the current Prisma schema have registry decisions', () => {
    const baseSchema = readBaseSchema();
    const currentSchema = fs.readFileSync(schemaPath, 'utf8');
    const registry = readRegistry();

    assert.deepEqual(findUnregisteredStringFields(baseSchema, currentSchema, registry), []);
});

test('JSON.stringify writes to Prisma fields are classified as JSON, not plain text', () => {
    const schema = `
model Example {
  id String @id
  encodedState String
}
`;
    const modelFields = readModelFields(schema);
    const source = `prisma.example.create({ data: { encodedState: JSON.stringify(value) } });`;
    const writes = findPrismaJsonWriteFieldsFromSources(
        [{ filePath: 'fixture.ts', source }],
        modelFields
    );
    const plainTextRegistry = {
        entries: [
            {
                model: 'Example',
                field: 'encodedState',
                classification: 'current-plain-text',
                reason: 'Reviewed existing column contract as a plain string.'
            }
        ]
    };
    const jsonRegistry = {
        entries: [
            {
                model: 'Example',
                field: 'encodedState',
                classification: 'technical-config-keep',
                reason: 'Stored JSON payload is a documented configuration contract.'
            }
        ]
    };

    assert.deepEqual(writes, ['Example.encodedState']);
    assert.deepEqual(findInvalidJsonWriteRegistryEntries(writes, { entries: [] }), [
        'Example.encodedState'
    ]);
    assert.deepEqual(findInvalidJsonWriteRegistryEntries(writes, plainTextRegistry), [
        'Example.encodedState'
    ]);
    assert.deepEqual(findInvalidJsonWriteRegistryEntries(writes, jsonRegistry), []);
});

test('JSON writes through aliased, nested, and newer Prisma payloads are detected', () => {
    const schema = `
model Example {
  id String @id
  encodedState String
  child Child?
}
model Child {
  id String @id
  exampleId String
  payload String
}
`;
    const modelFields = readModelFields(schema);
    const source = `
const childData = { payload: JSON.stringify(value) };
const data = { encodedState: JSON.stringify(value), child: { create: childData } };
prisma.example.createManyAndReturn({ data });
prisma.example.updateManyAndReturn({ data });
function separateScope() {
  const data = { encodedState: JSON.stringify(value) };
  prisma.example.create({ data });
}
function anotherScope() {
  const data = { encodedState: value };
  prisma.example.create({ data });
}
function varScope(condition) {
  if (condition) { var payload = { encodedState: JSON.stringify(value) }; }
  prisma.example.create({ data: payload });
}
prisma.example.create(({ data: { encodedState: JSON.stringify(value) } } satisfies { data: unknown }));
const nullablePayload = { encodedState: JSON.stringify(value) };
prisma.example.create({ data: nullablePayload! });
const encodedState = JSON.stringify(value);
const shorthandPayload = { encodedState };
prisma.example.create({ data: shorthandPayload });
`;

    const shorthandOnly = `
const encodedState = JSON.stringify(value);
const payload = { encodedState };
prisma.example.create({ data: payload });
`;

    assert.deepEqual(
        findPrismaJsonWriteFieldsFromSources([{ filePath: 'fixture.ts', source }], modelFields),
        ['Child.payload', 'Example.encodedState']
    );
    assert.deepEqual(
        findPrismaJsonWriteFieldsFromSources(
            [{ filePath: 'shorthand.ts', source: shorthandOnly }],
            modelFields
        ),
        ['Example.encodedState']
    );

    const isolatedFixtures = [
        `function save(condition) { if (condition) { var payload = { encodedState: JSON.stringify(value) }; } prisma.example.create({ data: payload }); }`,
        `prisma.example.create(({ data: { encodedState: JSON.stringify(value) } } satisfies { data: unknown }));`,
        `const payload = { encodedState: JSON.stringify(value) }; prisma.example.create({ data: payload! });`,
        `function first() { const data = { encodedState: JSON.stringify(value) }; prisma.example.create({ data }); } function second() { const data = { encodedState: value }; prisma.example.create({ data }); }`
    ];
    for (const [index, fixture] of isolatedFixtures.entries()) {
        assert.deepEqual(
            findPrismaJsonWriteFieldsFromSources(
                [{ filePath: `isolated-${index}.ts`, source: fixture }],
                modelFields
            ),
            ['Example.encodedState']
        );
    }
    assert.throws(
        () =>
            findPrismaJsonWriteFieldsFromSources(
                [
                    {
                        filePath: 'reassigned.ts',
                        source: `let payload = { encodedState: value }; payload = { encodedState: JSON.stringify(value) }; prisma.example.create({ data: payload });`
                    }
                ],
                modelFields
            ),
        /Reassigned JSON write payload alias 'payload' requires review/
    );
    assert.throws(
        () =>
            findPrismaJsonWriteFieldsFromSources(
                [
                    {
                        filePath: 'mutated.ts',
                        source: `const payload = { encodedState: value }; payload.encodedState = JSON.stringify(value); prisma.example.create({ data: payload });`
                    }
                ],
                modelFields
            ),
        /Reassigned JSON write payload alias 'payload' requires review/
    );
    assert.throws(
        () =>
            findPrismaJsonWriteFieldsFromSources(
                [
                    {
                        filePath: 'mutated-alias.ts',
                        source: `const encoded = JSON.stringify(value); const payload = { encodedState: value }; payload.encodedState = encoded; prisma.example.create({ data: payload });`
                    }
                ],
                modelFields
            ),
        /Reassigned JSON write payload alias 'payload' requires review/
    );
});

test('JSON.stringify in raw SQL writes is surfaced for explicit review', () => {
    const source = `await prisma.$executeRaw\`UPDATE settings SET value = ${'${JSON.stringify(value)}'}\`;
await prisma.$queryRaw\`WITH changed AS (UPDATE settings SET value = ${'${JSON.stringify(value)}'} RETURNING value) SELECT value FROM changed\`;`;

    assert.deepEqual(
        findRawJsonWriteSources([{ filePath: path.join(root, 'fixture.ts'), source }]),
        ['fixture.ts:1', 'fixture.ts:2']
    );
});

test('Prisma JSON.stringify write paths have valid registry classifications', () => {
    const modelFields = readModelFields(fs.readFileSync(schemaPath, 'utf8'));
    const sourceFiles = [
        ...readSourceFiles(path.join(root, 'src')),
        ...readSourceFiles(path.join(root, 'scripts')),
        ...readSourceFiles(path.join(root, 'prisma'))
    ];
    const writes = findPrismaJsonWriteFields(sourceFiles, modelFields);
    const registry = readRegistry();

    assert.deepEqual(findInvalidJsonWriteRegistryEntries(writes, registry), []);
    assert.deepEqual(findRawJsonWriteSources(sourceFiles), []);
});

test('every registry entry is detectable from the Prisma schema', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    const { candidates } = findJsonStorageCandidates(schema);
    const detected = new Set(candidates);
    const registry = readRegistry();

    assert.deepEqual(
        registry.entries
            .map((entry) => `${entry.model}.${entry.field}`)
            .filter((id) => !detected.has(id)),
        []
    );
});

test('candidate detection catches new JSON types and named serialized payloads', () => {
    const { candidates } = findJsonStorageCandidates(`
model Example {
  id String @id
  payload String?
  preferences Json
  customState String? // JSON: structured state object
  title String
}
`);

    assert.deepEqual(candidates, ['Example.customState', 'Example.payload', 'Example.preferences']);
});

test('explicit plain-text annotations allow registry coverage without claiming JSON storage', () => {
    const schema = `
model Example {
  id String @id // Plain text: stable external key.
  kind String // Plain text: constrained relational discriminator.
}
`;

    assert.deepEqual(findJsonStorageCandidates(schema).candidates, ['Example.id', 'Example.kind']);
});
