const SQL_IDENT = '[A-Za-z_][A-Za-z0-9_$]*|"(?:""|[^"])+"';
const CONSTRAINT_STARTERS = new Set([
    'constraint',
    'primary',
    'foreign',
    'check',
    'unique',
    'exclude'
]);
const allowedClassifications = new Set([
    'business-migration-pending-inventory',
    'business-snapshot-keep-pending-review',
    'existing-relational-keep',
    'technical-ai-payload',
    'technical-audit-snapshot',
    'technical-config-keep',
    'technical-idempotency-snapshot',
    'technical-ml-artifact',
    'technical-ml-snapshot',
    'technical-telemetry-snapshot',
    'technical-version-history'
]);
const nativeJsonFunctions = new Set([
    'array_to_json',
    'json_agg',
    'json_array',
    'json_array_elements',
    'json_arrayagg',
    'json_build_array',
    'json_build_object',
    'json_extract_path',
    'json_insert',
    'json_object',
    'json_object_agg',
    'json_objectagg',
    'json_path_query',
    'json_path_query_first',
    'json_set',
    'json_strip_nulls',
    'jsonb_agg',
    'jsonb_array',
    'jsonb_array_elements',
    'jsonb_arrayagg',
    'jsonb_build_array',
    'jsonb_build_object',
    'jsonb_extract_path',
    'jsonb_insert',
    'jsonb_object',
    'jsonb_object_agg',
    'jsonb_objectagg',
    'jsonb_path_query',
    'jsonb_path_query_first',
    'jsonb_set',
    'jsonb_set_lax',
    'jsonb_strip_nulls',
    'row_to_json',
    'to_json',
    'to_jsonb'
]);

function unquoteIdentifier(identifier) {
    return identifier.startsWith('"') ? identifier.slice(1, -1).replaceAll('""', '"') : identifier;
}

function readIdentifier(source, start) {
    const remaining = source.slice(start);
    const match = remaining.match(new RegExp(`^\\s*(${SQL_IDENT})`));
    if (!match) return null;
    return {
        value: unquoteIdentifier(match[1]),
        end: start + match[0].length
    };
}

function readQualifiedIdentifier(source, start) {
    const first = readIdentifier(source, start);
    if (!first) return null;
    let value = first.value;
    let end = first.end;
    while (source.slice(end).match(/^\s*\./)) {
        const dot = source.slice(end).match(/^\s*\./)[0];
        const next = readIdentifier(source, end + dot.length);
        if (!next) break;
        value = next.value;
        end = next.end;
    }
    return { value, end };
}

function stripSqlComments(source, dollarBodies = []) {
    let output = '';
    for (let index = 0; index < source.length;) {
        const character = source[index];
        if (character === "'" || character === '"') {
            const quote = character;
            output += character;
            index += 1;
            while (index < source.length) {
                output += source[index];
                if (source[index] === quote && source[index + 1] === quote) {
                    output += source[index + 1];
                    index += 2;
                } else if (source[index] === quote) {
                    index += 1;
                    break;
                } else index += 1;
            }
            continue;
        }
        if (character === '$') {
            const delimiter = source.slice(index).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/)?.[0];
            if (delimiter) {
                const end = source.indexOf(delimiter, index + delimiter.length);
                if (end >= 0) {
                    const block = source.slice(index, end + delimiter.length);
                    dollarBodies.push(source.slice(index + delimiter.length, end));
                    output += block.replace(/[^\n\r]/g, ' ');
                    index = end + delimiter.length;
                    continue;
                }
            }
        }
        if (character === '-' && source[index + 1] === '-') {
            while (index < source.length && source[index] !== '\n' && source[index] !== '\r') {
                output += ' ';
                index += 1;
            }
            continue;
        }
        if (character === '/' && source[index + 1] === '*') {
            output += '  ';
            index += 2;
            while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) {
                output += source[index] === '\n' || source[index] === '\r' ? source[index] : ' ';
                index += 1;
            }
            if (index < source.length) {
                output += '  ';
                index += 2;
            }
            continue;
        }
        output += character;
        index += 1;
    }
    return output;
}

function findClosingParenthesis(source, openIndex) {
    let depth = 1;
    let quote = null;
    for (let index = openIndex + 1; index < source.length; index += 1) {
        const character = source[index];
        if (quote) {
            if (character === quote && source[index + 1] === quote) index += 1;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }
        if (character === '(') depth += 1;
        if (character === ')' && --depth === 0) return index;
    }
    return -1;
}

function splitTopLevelColumns(body) {
    const columns = [];
    let start = 0;
    let depth = 0;
    let quote = null;
    for (let index = 0; index < body.length; index += 1) {
        const character = body[index];
        if (quote) {
            if (character === quote && body[index + 1] === quote) index += 1;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }
        if (character === '(') depth += 1;
        if (character === ')') depth -= 1;
        if (character === ',' && depth === 0) {
            columns.push(body.slice(start, index));
            start = index + 1;
        }
    }
    columns.push(body.slice(start));
    return columns;
}

function findStatementEnd(source, start) {
    let depth = 0;
    let quote = null;
    for (let index = start; index < source.length; index += 1) {
        const character = source[index];
        if (quote) {
            if (character === quote && source[index + 1] === quote) index += 1;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }
        if (character === '(') depth += 1;
        if (character === ')') depth -= 1;
        if (character === ';' && depth === 0) return index;
    }
    return source.length;
}

function isJsonTypeName(typeName) {
    const name = unquoteIdentifier(typeName.split('.').at(-1).trim());
    return /^jsonb?$/i.test(name);
}

function parseJsonTypeColumn(table, declaration, jsonDomains) {
    const column = readIdentifier(declaration, 0);
    if (!column || CONSTRAINT_STARTERS.has(column.value.toLowerCase())) return null;
    const type = readQualifiedIdentifier(declaration, column.end);
    if (!type || (!/^jsonb?$/i.test(type.value) && !jsonDomains.has(type.value.toLowerCase())))
        return null;
    return `${table}.${column.value}`;
}

function createTablePattern() {
    return /\bCREATE\s+(?:(?:UNLOGGED|TEMP|TEMPORARY)\s+)*TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?/gi;
}

function findCreateTableJsonColumns(source, jsonDomains) {
    const tables = [];
    for (const match of source.matchAll(createTablePattern())) {
        const table = readQualifiedIdentifier(source, match.index + match[0].length);
        if (!table) continue;
        const opening = source.slice(table.end).match(/^\s*\(/);
        if (!opening) continue;
        const open = table.end + opening[0].lastIndexOf('(');
        const close = findClosingParenthesis(source, open);
        if (close < 0) continue;
        const body = source.slice(open + 1, close);
        tables.push(
            ...splitTopLevelColumns(body).map((line) =>
                parseJsonTypeColumn(table.value, line, jsonDomains)
            )
        );
    }
    return tables.filter(Boolean);
}

function findTopLevelKeyword(source, keyword, start, end) {
    let depth = 0;
    let quote = null;
    const upperKeyword = keyword.toUpperCase();
    for (let index = start; index < end; index += 1) {
        const character = source[index];
        if (quote) {
            if (character === quote && source[index + 1] === quote) index += 1;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }
        if (character === '(') depth += 1;
        if (character === ')') depth -= 1;
        if (
            depth !== 0 ||
            source.slice(index, index + keyword.length).toUpperCase() !== upperKeyword
        ) {
            continue;
        }
        const before = source[index - 1] || ' ';
        const after = source[index + keyword.length] || ' ';
        if (!/[A-Za-z0-9_$]/.test(before) && !/[A-Za-z0-9_$]/.test(after)) return index;
    }
    return -1;
}

function isNativeJsonExpression(expression, jsonDomains) {
    const callsNativeJsonFunction = [
        ...expression.matchAll(/\b([A-Za-z_][A-Za-z0-9_$]*)\s*\(/g)
    ].some(([, name]) => nativeJsonFunctions.has(name.toLowerCase()));
    const castTypes = [...expression.matchAll(/::\s*/g)].map(
        (match) => readQualifiedIdentifier(expression, match.index + match[0].length)?.value
    );
    for (const match of expression.matchAll(/\bCAST\s*\(/gi)) {
        const openIndex = expression.indexOf('(', match.index);
        const closeIndex = findClosingParenthesis(expression, openIndex);
        if (closeIndex < 0) continue;
        const asIndex = findTopLevelKeyword(expression, 'AS', openIndex + 1, closeIndex);
        if (asIndex < 0) continue;
        castTypes.push(readQualifiedIdentifier(expression, asIndex + 2)?.value);
    }
    return (
        callsNativeJsonFunction ||
        castTypes.some(
            (type) => /^(?:json|jsonb)$/i.test(type ?? '') || jsonDomains.has(type?.toLowerCase())
        )
    );
}

function findCreateTableAsJsonColumns(source, jsonDomains) {
    const found = [];
    for (const match of source.matchAll(createTablePattern())) {
        const table = readQualifiedIdentifier(source, match.index + match[0].length);
        if (!table) continue;
        if (source.slice(table.end).match(/^\s*\(/)) continue;
        const statementEnd = findStatementEnd(source, table.end);
        const asIndex = findTopLevelKeyword(source, 'AS', table.end, statementEnd);
        if (asIndex < 0) continue;
        const selectIndex = findTopLevelKeyword(source, 'SELECT', asIndex + 2, statementEnd);
        if (selectIndex < 0) {
            throw new Error(
                'CTAS output types require review because they cannot be inferred safely.'
            );
        }
        const fromIndex = findTopLevelKeyword(source, 'FROM', selectIndex + 6, statementEnd);
        const projection = source.slice(selectIndex + 6, fromIndex < 0 ? statementEnd : fromIndex);
        const expressions = splitTopLevelColumns(projection).filter((expression) =>
            expression.trim()
        );
        for (const expression of expressions) {
            if (!isNativeJsonExpression(expression, jsonDomains)) continue;
            const alias = expression.match(new RegExp(`\\bAS\\s+(${SQL_IDENT})\\s*$`, 'i'));
            if (!alias)
                throw new Error('CREATE TABLE AS JSON expression requires an explicit alias.');
            found.push(`${table.value}.${unquoteIdentifier(alias[1])}`);
        }
        const unknownType = expressions.some((expression) => {
            if (isNativeJsonExpression(expression, jsonDomains)) return false;
            if (
                /::\s*(?:[A-Za-z_][\w$]*\s*\.\s*)?(?:"(?:""|[^"])+"|[A-Za-z_][\w$]*)/i.test(
                    expression
                ) ||
                /\bCAST\s*\([\s\S]*?\s+AS\s+(?:[A-Za-z_][\w$]*\s*\.\s*)?(?:"(?:""|[^"])+"|[A-Za-z_][\w$]*)\s*\)/i.test(
                    expression
                ) ||
                /^\s*(?:TRUE|FALSE|-?\d+(?:\.\d+)?|'.*(?:''.*)*')\s*(?:AS\s+.+)?$/i.test(expression)
            ) {
                return false;
            }
            return true;
        });
        if (unknownType) {
            throw new Error(
                'CTAS output types require review because they cannot be inferred safely.'
            );
        }
    }
    return found;
}

function assertNoCreateTableLike(source) {
    for (const match of source.matchAll(createTablePattern())) {
        const table = readQualifiedIdentifier(source, match.index + match[0].length);
        if (!table) continue;
        const opening = source.slice(table.end).match(/^\s*\(/);
        if (!opening) continue;
        const open = table.end + opening[0].lastIndexOf('(');
        const close = findClosingParenthesis(source, open);
        if (close < 0) continue;
        const hasLike = splitTopLevelColumns(source.slice(open + 1, close)).some((element) =>
            /^\s*LIKE\b/i.test(element)
        );
        if (hasLike) {
            throw new Error(
                'CREATE TABLE LIKE requires review because it copies unknown column types.'
            );
        }
    }
}

function findAlterTableJsonColumns(source, jsonDomains) {
    const found = [];
    const alterPattern = /\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?/gi;
    for (const match of source.matchAll(alterPattern)) {
        const table = readQualifiedIdentifier(source, match.index + match[0].length);
        if (!table) continue;
        const statementEnd = findStatementEnd(source, table.end);
        const actions = splitTopLevelColumns(source.slice(table.end, statementEnd));
        for (const action of actions) {
            const add = action.match(
                new RegExp(
                    `^\\s+ADD\\s+(?:COLUMN\\s+)?(?:IF\\s+NOT\\s+EXISTS\\s+)?(${SQL_IDENT})\\s+((?:${SQL_IDENT}\\s*\\.\\s*)?${SQL_IDENT})`,
                    'i'
                )
            );
            if (
                add &&
                (isJsonTypeName(add[2]) ||
                    jsonDomains.has(readQualifiedIdentifier(add[2], 0)?.value.toLowerCase()))
            ) {
                found.push(`${table.value}.${unquoteIdentifier(add[1])}`);
                continue;
            }
            const typeChange = action.match(
                new RegExp(
                    `^\\s+ALTER\\s+(?:COLUMN\\s+)?(${SQL_IDENT})\\s+(?:SET\\s+DATA\\s+)?TYPE\\s+((?:${SQL_IDENT}\\s*\\.\\s*)?${SQL_IDENT})`,
                    'i'
                )
            );
            if (
                typeChange &&
                (isJsonTypeName(typeChange[2]) ||
                    jsonDomains.has(readQualifiedIdentifier(typeChange[2], 0)?.value.toLowerCase()))
            ) {
                found.push(`${table.value}.${unquoteIdentifier(typeChange[1])}`);
            }
        }
    }
    return found;
}

function findJsonDomains(sources) {
    const definitions = [];
    for (const source of sources) {
        const pattern = /\bCREATE\s+DOMAIN\s+/gi;
        for (const match of source.matchAll(pattern)) {
            const name = readQualifiedIdentifier(source, match.index + match[0].length);
            if (!name) continue;
            const asIndex = findTopLevelKeyword(
                source,
                'AS',
                name.end,
                findStatementEnd(source, name.end)
            );
            const baseType = asIndex < 0 ? null : readQualifiedIdentifier(source, asIndex + 2);
            if (baseType)
                definitions.push({
                    name: name.value.toLowerCase(),
                    base: baseType.value.toLowerCase()
                });
        }
    }
    const domains = new Set();
    let hasChanges = true;
    while (hasChanges) {
        hasChanges = false;
        for (const definition of definitions) {
            if (
                !domains.has(definition.name) &&
                (/^jsonb?$/.test(definition.base) || domains.has(definition.base))
            ) {
                domains.add(definition.name);
                hasChanges = true;
            }
        }
    }
    return domains;
}

function referencesJsonDomain(source, jsonDomains) {
    return [...source.matchAll(/"(?:""|[^"])*"|[A-Za-z_][A-Za-z0-9_$]*/g)].some(([identifier]) =>
        jsonDomains.has(unquoteIdentifier(identifier).toLowerCase())
    );
}

function findExecuteKeywords(source) {
    const matches = [];
    for (let index = 0; index < source.length;) {
        if (source[index] === '-' && source[index + 1] === '-') {
            while (index < source.length && source[index] !== '\n' && source[index] !== '\r')
                index += 1;
            continue;
        }
        if (source[index] === '/' && source[index + 1] === '*') {
            let depth = 1;
            index += 2;
            while (index < source.length && depth > 0) {
                if (source[index] === '/' && source[index + 1] === '*') {
                    depth += 1;
                    index += 2;
                } else if (source[index] === '*' && source[index + 1] === '/') {
                    depth -= 1;
                    index += 2;
                } else index += 1;
            }
            continue;
        }
        if (source[index] === "'" || source[index] === '"') {
            const quote = source[index];
            const isEscapeString =
                quote === "'" &&
                /[Ee]/.test(source[index - 1] || '') &&
                !/[A-Za-z0-9_$]/.test(source[index - 2] || '');
            index += 1;
            while (index < source.length) {
                if (isEscapeString && source[index] === '\\') {
                    index += 2;
                } else if (source[index] === quote && source[index + 1] === quote) {
                    index += 2;
                } else if (source[index] === quote) {
                    index += 1;
                    break;
                } else index += 1;
            }
            continue;
        }
        if (source[index] === '$') {
            const delimiter = source.slice(index).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/)?.[0];
            const close = delimiter && source.indexOf(delimiter, index + delimiter.length);
            if (delimiter && close >= 0) {
                index = close + delimiter.length;
                continue;
            }
        }
        if (/[A-Za-z_]/.test(source[index])) {
            const match = source.slice(index).match(/^[A-Za-z_][A-Za-z0-9_$]*/)[0];
            if (match.toUpperCase() === 'EXECUTE') matches.push({ index, 0: match });
            index += match.length;
            continue;
        }
        index += 1;
    }
    return matches;
}

function isSingleSqlLiteral(expression) {
    let start = 0;
    while (/\s/.test(expression[start] || '')) start += 1;
    if (/[Ee]/.test(expression[start] || '') && expression[start + 1] === "'") start += 1;

    let end = -1;
    if (expression[start] === "'") {
        const isEscapeString = start > 0 && /[Ee]/.test(expression[start - 1]);
        for (let index = start + 1; index < expression.length; index += 1) {
            if (isEscapeString && expression[index] === '\\') {
                index += 1;
            } else if (expression[index] === "'" && expression[index + 1] === "'") {
                index += 1;
            } else if (expression[index] === "'") {
                end = index + 1;
                break;
            }
        }
    } else if (expression[start] === '$') {
        const delimiter = expression.slice(start).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/)?.[0];
        const close = delimiter && expression.indexOf(delimiter, start + delimiter.length);
        if (delimiter && close >= 0) end = close + delimiter.length;
    }

    return end >= 0 && expression.slice(end).trim() === '';
}

function getExecutedSql(source) {
    return findExecuteKeywords(source).map((match) => {
        const sql = [];
        let depth = 0;
        let statementEnd = source.length;
        for (let index = match.index + match[0].length; index < source.length; index += 1) {
            const character = source[index];
            if (character === '-' && source[index + 1] === '-') {
                while (index < source.length && source[index] !== '\n' && source[index] !== '\r')
                    index += 1;
                continue;
            }
            if (character === '/' && source[index + 1] === '*') {
                const commentEnd = source.indexOf('*/', index + 2);
                index = commentEnd < 0 ? source.length : commentEnd + 1;
                continue;
            }
            if (character === "'") {
                let literal = '';
                index += 1;
                while (index < source.length) {
                    if (source[index] === "'" && source[index + 1] === "'") {
                        literal += "'";
                        index += 2;
                    } else if (source[index] === "'") break;
                    else literal += source[index++];
                }
                sql.push(literal);
                continue;
            }
            if (character === '$') {
                const delimiter = source
                    .slice(index)
                    .match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/)?.[0];
                const close = delimiter && source.indexOf(delimiter, index + delimiter.length);
                if (delimiter && close >= 0) {
                    sql.push(source.slice(index + delimiter.length, close));
                    index = close + delimiter.length - 1;
                    continue;
                }
            }
            if (character === '"') {
                const identifier = readIdentifier(source, index);
                if (identifier) {
                    sql.push(source.slice(index, identifier.end));
                    index = identifier.end - 1;
                    continue;
                }
            }
            if (character === '(') depth += 1;
            if (character === ')') depth -= 1;
            if (character === ';' && depth <= 0) {
                statementEnd = index;
                break;
            }
            sql.push(character);
        }
        const expression = source.slice(match.index + match[0].length, statementEnd);
        return { sql: sql.join(''), isLiteral: isSingleSqlLiteral(expression) };
    });
}

function findNativeJsonColumns(migrations) {
    const parsedMigrations = migrations.map(({ filePath, source }) => {
        const dollarBodies = [];
        return { filePath, source: stripSqlComments(source, dollarBodies), dollarBodies };
    });
    const jsonDomains = findJsonDomains(parsedMigrations.map(({ source }) => source));
    return [
        ...new Set(
            parsedMigrations.flatMap(({ filePath, source: uncommented, dollarBodies }) => {
                const dynamicJsonDdl = dollarBodies.some((body) => {
                    const statements = getExecutedSql(body);
                    if (statements.some((statement) => !statement.isLiteral)) {
                        throw new Error(
                            `${filePath || '<migration>'}: dynamic SQL requires review.`
                        );
                    }
                    const executedSql = statements.map((statement) => statement.sql).join(' ');
                    return (
                        /\bCREATE\s+DOMAIN\b/i.test(executedSql) ||
                        (/\b(?:CREATE|ALTER)\s+TABLE\b/i.test(executedSql) &&
                            (/\bJSONB?\b/i.test(executedSql) ||
                                referencesJsonDomain(executedSql, jsonDomains)))
                    );
                });
                if (dynamicJsonDdl) {
                    throw new Error(
                        `${filePath || '<migration>'}: dynamic JSON DDL requires review.`
                    );
                }
                assertNoCreateTableLike(uncommented);
                return [
                    ...findCreateTableJsonColumns(uncommented, jsonDomains),
                    ...findCreateTableAsJsonColumns(uncommented, jsonDomains),
                    ...findAlterTableJsonColumns(uncommented, jsonDomains)
                ];
            })
        )
    ].sort();
}

function validSqlRegistryEntry(entry) {
    return (
        entry &&
        typeof entry.table === 'string' &&
        typeof entry.field === 'string' &&
        allowedClassifications.has(entry.classification) &&
        typeof entry.reason === 'string' &&
        entry.reason.trim().length >= 25
    );
}

function findUnregisteredNativeJsonColumns(columns, registry) {
    const validEntries = new Set(
        (Array.isArray(registry.sqlEntries) ? registry.sqlEntries : [])
            .filter(validSqlRegistryEntry)
            .map((entry) => `${entry.table}.${entry.field}`)
    );
    return columns.filter((column) => !validEntries.has(column));
}

function findInvalidNativeJsonRegistryEntries(columns, registry) {
    const nativeColumns = new Set(columns);
    return (Array.isArray(registry.sqlEntries) ? registry.sqlEntries : [])
        .filter(
            (entry) =>
                !validSqlRegistryEntry(entry) || !nativeColumns.has(`${entry.table}.${entry.field}`)
        )
        .map((entry) =>
            entry && typeof entry.table === 'string' && typeof entry.field === 'string'
                ? `${entry.table}.${entry.field}`
                : '<invalid entry>'
        );
}

module.exports = {
    findNativeJsonColumns,
    findInvalidNativeJsonRegistryEntries,
    findUnregisteredNativeJsonColumns
};
