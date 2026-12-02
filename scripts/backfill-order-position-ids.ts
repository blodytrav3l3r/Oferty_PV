import 'dotenv/config';
import { parsePostgresTestUrl } from './postgres-test-url.cjs';
import prisma from '../src/prismaClient';
import {
    OrderPositionIdentityError,
    OrderPositionKind,
    PositionIdentityField,
    projectOrderPositionIds,
    syncOrderPositionIds
} from '../src/services/orderPositionIds';

interface OrderRow {
    id: string;
    data: string | null;
}

interface PlannedOrder extends OrderRow {
    kind: OrderPositionKind;
    identityField: PositionIdentityField;
    positions: Record<string, unknown>[] | null;
}

interface BackfillPlan {
    scanned: number;
    positions: number;
    missingSourceKeys: number;
    nullDocuments: number;
    structuralIssues: Record<string, number>;
    fieldInventory: Record<string, FieldStats>;
}

type JsonType = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object';

interface FieldStats {
    types: Partial<Record<JsonType, number>>;
    nulls: number;
    documents: number;
}

interface FieldInventoryResult {
    fieldInventory: Record<string, FieldStats>;
    structuralIssues: Record<string, number>;
}

const MAX_ORDER_JSON_CHARS = 1_000_000;
const MAX_INVENTORY_DEPTH = 128;
const MAX_INVENTORY_NODES = 100_000;
const KNOWN_MAP_PATHS = new Set(['$.wells']);
const KNOWN_RECORD_PATHS = new Set([
    '$.wells.<dynamic-key>',
    '$.items[]',
    '$.wells[]',
    '$.wells[].config[]',
    '$.wells[].przejscia[]'
]);

interface OrderInspection {
    order: PlannedOrder;
    structuralIssues: Record<string, number>;
    fieldInventory: Record<string, FieldStats>;
}

function addIssue(
    issues: Record<string, number>,
    issue: string,
    count = 1
): Record<string, number> {
    return { ...issues, [issue]: (issues[issue] ?? 0) + count };
}

function jsonType(value: unknown): JsonType {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'string') return 'string';
    return 'null';
}

function inventoryValue(value: unknown): FieldInventoryResult {
    const inventory = new Map<string, FieldStats>();
    const pending = [{ fieldPath: '$', value, depth: 0 }];
    let structuralIssues: Record<string, number> = {};
    let visited = 0;

    while (pending.length > 0 && visited < MAX_INVENTORY_NODES) {
        const current = pending.pop()!;
        visited += 1;
        const type = jsonType(current.value);
        const previous = inventory.get(current.fieldPath) ?? { types: {}, nulls: 0, documents: 0 };
        inventory.set(current.fieldPath, {
            types: { ...previous.types, [type]: (previous.types[type] ?? 0) + 1 },
            nulls: previous.nulls + (type === 'null' ? 1 : 0),
            documents: 1
        });

        const isArray = Array.isArray(current.value);
        const isObject = current.value !== null && typeof current.value === 'object' && !isArray;
        if (!isArray && !isObject) continue;
        if (current.depth >= MAX_INVENTORY_DEPTH) {
            structuralIssues = addIssue(structuralIssues, 'inventory-depth-limit');
            continue;
        }

        const entries = isArray
            ? (current.value as unknown[]).map((child) => ['', child] as const)
            : Object.entries(current.value as Record<string, unknown>);
        const isRecord =
            isArray || current.fieldPath === '$' || KNOWN_RECORD_PATHS.has(current.fieldPath);
        const isKnownMap = isObject && KNOWN_MAP_PATHS.has(current.fieldPath);
        if (
            entries.length > 0 &&
            !isRecord &&
            !isKnownMap &&
            !structuralIssues['unclassified-object-keys']
        ) {
            structuralIssues = addIssue(structuralIssues, 'unclassified-object-keys');
        }
        for (const [key, child] of entries.slice().reverse()) {
            pending.push({
                fieldPath: isArray
                    ? `${current.fieldPath}[]`
                    : isRecord
                      ? `${current.fieldPath}.${key}`
                      : `${current.fieldPath}.<dynamic-key>`,
                value: child,
                depth: current.depth + 1
            });
        }
    }
    if (pending.length > 0) {
        structuralIssues = addIssue(structuralIssues, 'inventory-node-limit', pending.length);
    }

    return {
        fieldInventory: Object.fromEntries(
            [...inventory.entries()].sort(([a], [b]) => a.localeCompare(b))
        ),
        structuralIssues
    };
}

function mergeInventory(
    target: Record<string, FieldStats>,
    source: Record<string, FieldStats>
): Record<string, FieldStats> {
    return Object.entries(source).reduce((result, [fieldPath, incoming]) => {
        const previous = result[fieldPath] ?? { types: {}, nulls: 0, documents: 0 };
        const types = Object.entries(incoming.types).reduce(
            (counts, [type, count]) => ({
                ...counts,
                [type]: (counts[type as JsonType] ?? 0) + (count ?? 0)
            }),
            { ...previous.types }
        );
        return {
            ...result,
            [fieldPath]: {
                types,
                nulls: previous.nulls + incoming.nulls,
                documents: previous.documents + incoming.documents
            }
        };
    }, target);
}

function normalizeJsonNumber(raw: string): string {
    const match = raw.match(/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
    if (!match) return raw;
    const [, sign, integer, fraction = '', exponent = '0'] = match;
    let digits = `${integer}${fraction}`.replace(/^0+/, '');
    if (!digits) return sign === '-' ? '-0' : '0';
    let normalizedExponent = BigInt(exponent) - BigInt(fraction.length);
    while (digits.endsWith('0')) {
        digits = digits.slice(0, -1);
        normalizedExponent += 1n;
    }
    return `${sign}${digits}e${normalizedExponent.toString()}`;
}

function containsUnsafeJsonNumber(json: string): boolean {
    let inString = false;
    let isEscaped = false;
    const numberPattern = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    for (let index = 0; index < json.length; index += 1) {
        const character = json[index];
        if (inString) {
            if (isEscaped) isEscaped = false;
            else if (character === '\\') isEscaped = true;
            else if (character === '"') inString = false;
            continue;
        }
        if (character === '"') {
            inString = true;
            continue;
        }
        if (character !== '-' && (character < '0' || character > '9')) continue;

        numberPattern.lastIndex = index;
        const match = numberPattern.exec(json);
        if (!match) continue;
        const value = Number(match[0]);
        const serialized = JSON.stringify(value);
        const significand = match[0].split(/[eE]/, 1)[0];
        if (
            !Number.isFinite(value) ||
            (value === 0 && /[1-9]/.test(significand)) ||
            serialized === undefined ||
            normalizeJsonNumber(match[0]) !== normalizeJsonNumber(serialized)
        ) {
            return true;
        }
        index += match[0].length - 1;
    }
    return false;
}

function inspectOrderData(row: OrderRow, kind: OrderPositionKind): OrderInspection {
    const identityField: PositionIdentityField = kind === 'rury' ? 'uid' : 'id';
    const emptyOrder: PlannedOrder = { ...row, kind, identityField, positions: null };
    if (row.data === null) {
        return {
            order: emptyOrder,
            structuralIssues: { 'sql-null': 1 },
            fieldInventory: {}
        };
    }
    if (row.data.length > MAX_ORDER_JSON_CHARS) {
        return {
            order: emptyOrder,
            structuralIssues: { 'document-size-limit': 1 },
            fieldInventory: {}
        };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(row.data);
    } catch {
        return {
            order: emptyOrder,
            structuralIssues: { 'invalid-json': 1 },
            fieldInventory: {}
        };
    }
    const inventory = inventoryValue(parsed);
    const fieldInventory = inventory.fieldInventory;
    let structuralIssues = inventory.structuralIssues;
    if (containsUnsafeJsonNumber(row.data)) {
        structuralIssues = addIssue(structuralIssues, 'unsafe-number');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {
            order: emptyOrder,
            structuralIssues: addIssue(structuralIssues, 'invalid-root'),
            fieldInventory
        };
    }

    const order = parsed as Record<string, unknown>;
    const key = kind === 'rury' ? 'items' : 'wells';
    if (order[key] === undefined) {
        return {
            order: emptyOrder,
            structuralIssues: addIssue(structuralIssues, 'missing-position-collection'),
            fieldInventory
        };
    }
    if (!Array.isArray(order[key])) {
        const issue =
            kind === 'studnie' && order[key] && typeof order[key] === 'object'
                ? 'legacy-wells-object'
                : 'invalid-position-collection';
        return {
            order: emptyOrder,
            structuralIssues: addIssue(structuralIssues, issue),
            fieldInventory
        };
    }

    const rawPositions = order[key];
    const positions = rawPositions.filter(
        (position): position is Record<string, unknown> =>
            Boolean(position) && typeof position === 'object' && !Array.isArray(position)
    );
    const invalidPositionCount = rawPositions.length - positions.length;
    if (invalidPositionCount > 0) {
        structuralIssues = addIssue(structuralIssues, 'invalid-position', invalidPositionCount);
    }
    const keys = positions
        .map((position) => position[identityField])
        .filter((value): value is string => typeof value === 'string' && value.length > 0);
    if (new Set(keys).size !== keys.length) {
        structuralIssues = addIssue(structuralIssues, 'duplicate-source-key');
    }
    return {
        order: { ...row, kind, identityField, positions },
        structuralIssues,
        fieldInventory
    };
}

function parseOrderData(row: OrderRow, kind: OrderPositionKind): PlannedOrder {
    const inspection = inspectOrderData(row, kind);
    const blockingIssue = Object.keys(inspection.structuralIssues)[0];
    if (blockingIssue) {
        throw new OrderPositionIdentityError(`Nieprawidłowa struktura zamówienia (${kind})`);
    }
    return inspection.order;
}

export function assertTestDatabaseTarget(rawUrl = process.env.DATABASE_URL): void {
    parsePostgresTestUrl(rawUrl);
}

export function buildOrderPositionBackfillPlan(
    ruryOrders: OrderRow[],
    studnieOrders: OrderRow[]
): BackfillPlan {
    const inspections = [
        ...ruryOrders.map((row) => inspectOrderData(row, 'rury')),
        ...studnieOrders.map((row) => inspectOrderData(row, 'studnie'))
    ];
    const orders = inspections.map((inspection) => inspection.order);
    const positions = orders.reduce((count, order) => count + (order.positions?.length ?? 0), 0);
    const missingSourceKeys = orders.reduce(
        (count, order) =>
            count +
            (order.positions?.filter((position) => {
                const key = position[order.identityField];
                return typeof key !== 'string' || key.length === 0;
            }).length ?? 0),
        0
    );
    const structuralIssues = inspections.reduce(
        (result, inspection) =>
            Object.entries(inspection.structuralIssues).reduce(
                (counts, [issue, count]) => ({ ...counts, [issue]: (counts[issue] ?? 0) + count }),
                result
            ),
        {} as Record<string, number>
    );
    const fieldInventory = inspections.reduce(
        (result, inspection) => mergeInventory(result, inspection.fieldInventory),
        {} as Record<string, FieldStats>
    );
    return {
        scanned: orders.length,
        positions,
        missingSourceKeys,
        nullDocuments: orders.filter((order) => order.data === null).length,
        structuralIssues,
        fieldInventory
    };
}

async function loadPage(kind: OrderPositionKind, afterId?: string): Promise<OrderRow[]> {
    const where = afterId ? { id: { gt: afterId } } : undefined;
    return kind === 'rury'
        ? prisma.orders_rury_rel.findMany({
              where,
              take: 100,
              select: { id: true, data: true },
              orderBy: { id: 'asc' }
          })
        : prisma.orders_studnie_rel.findMany({
              where,
              take: 100,
              select: { id: true, data: true },
              orderBy: { id: 'asc' }
          });
}

async function inspectDatabase(): Promise<BackfillPlan> {
    const summary: BackfillPlan = {
        scanned: 0,
        positions: 0,
        missingSourceKeys: 0,
        nullDocuments: 0,
        structuralIssues: {},
        fieldInventory: {}
    };
    for (const kind of ['rury', 'studnie'] as const) {
        let afterId: string | undefined;
        while (true) {
            const rows = await loadPage(kind, afterId);
            if (rows.length === 0) break;
            const page = buildOrderPositionBackfillPlan(
                kind === 'rury' ? rows : [],
                kind === 'studnie' ? rows : []
            );
            summary.scanned += page.scanned;
            summary.positions += page.positions;
            summary.missingSourceKeys += page.missingSourceKeys;
            summary.nullDocuments += page.nullDocuments;
            summary.structuralIssues = Object.entries(page.structuralIssues).reduce(
                (issues, [issue, count]) => ({
                    ...issues,
                    [issue]: (issues[issue] ?? 0) + count
                }),
                summary.structuralIssues
            );
            summary.fieldInventory = mergeInventory(summary.fieldInventory, page.fieldInventory);
            afterId = rows[rows.length - 1].id;
        }
    }
    return summary;
}

export async function backfillOrderPositions(
    row: OrderRow,
    kind: OrderPositionKind
): Promise<void> {
    const order = parseOrderData(row, kind);
    if (!order.positions) return;
    await prisma.$transaction(async (tx) => {
        const ids = await syncOrderPositionIds(tx, {
            kind,
            orderId: order.id,
            positions: order.positions,
            identityField: order.identityField
        });
        const key = kind === 'rury' ? 'items' : 'wells';
        const data = JSON.parse(order.data!) as Record<string, unknown>;
        if (kind === 'rury') {
            await tx.orders_rury_rel.update({
                where: { id: order.id },
                data: { data: JSON.stringify({ ...data, [key]: ids }) }
            });
        } else {
            await tx.orders_studnie_rel.update({
                where: { id: order.id },
                data: { data: JSON.stringify({ ...data, [key]: ids }) }
            });
        }
    });
}

async function applyBackfill(): Promise<void> {
    for (const kind of ['rury', 'studnie'] as const) {
        let afterId: string | undefined;
        while (true) {
            const rows = await loadPage(kind, afterId);
            if (rows.length === 0) break;
            for (const row of rows) {
                await backfillOrderPositions(row, kind);
            }
            afterId = rows[rows.length - 1].id;
        }
    }
}

async function verifyBackfill(): Promise<void> {
    for (const kind of ['rury', 'studnie'] as const) {
        let afterId: string | undefined;
        while (true) {
            const rows = await loadPage(kind, afterId);
            if (rows.length === 0) break;
            for (const row of rows) {
                const order = parseOrderData(row, kind);
                if (!order.positions) continue;
                const projected = await projectOrderPositionIds(prisma, {
                    kind,
                    orderId: order.id,
                    positions: order.positions,
                    identityField: order.identityField
                });
                if (
                    projected.length !== order.positions.length ||
                    projected.some((position) => !Number.isSafeInteger(position['ID_PZK']))
                ) {
                    throw new Error(`Weryfikacja mapowania ID_PZK nie przeszła (${kind})`);
                }
            }
            afterId = rows[rows.length - 1].id;
        }
    }
}

async function main(): Promise<void> {
    assertTestDatabaseTarget();
    const args = process.argv.slice(2);
    const apply = args.includes('--apply');
    if (args.some((arg) => !['--apply', '--maintenance-window-confirmed'].includes(arg))) {
        throw new Error(
            'Użycie: npm run backfill:order-position-ids [--apply --maintenance-window-confirmed]'
        );
    }
    if (apply && !args.includes('--maintenance-window-confirmed')) {
        throw new Error('Zapis wymaga potwierdzonego okna serwisowego bez zapisów aplikacji');
    }

    const plan = await inspectDatabase();
    console.log(
        `[ID_PZK] zamówienia=${plan.scanned}; pozycje=${plan.positions}; ` +
            `brak źródłowego klucza=${plan.missingSourceKeys}; ` +
            `dokumenty SQL NULL=${plan.nullDocuments}; ` +
            `problemy struktury=${JSON.stringify(plan.structuralIssues)}`
    );
    for (const fieldPath of Object.keys(plan.fieldInventory).sort()) {
        const stats = plan.fieldInventory[fieldPath];
        console.log(
            `[ID_PZK] pole=${fieldPath}; typy=${JSON.stringify(stats.types)}; ` +
                `null=${stats.nulls}; dokumenty=${stats.documents}; ` +
                `brak=${plan.scanned - stats.documents}`
        );
    }
    if (!apply) {
        console.log('[ID_PZK] dry-run: baza nie została zmieniona');
        return;
    }
    const blockingIssues = plan.structuralIssues;
    if (Object.keys(blockingIssues).length > 0) {
        throw new Error(
            `Backfill przerwany: struktury wymagają klasyfikacji ${JSON.stringify(blockingIssues)}`
        );
    }

    await applyBackfill();
    await verifyBackfill();
    console.log('[ID_PZK] backfill zakończony');
}

if (require.main === module) {
    main()
        .catch((error: unknown) => {
            const message = error instanceof Error ? error.message : String(error);
            console.error(`[ID_PZK] błąd: ${message}`);
            process.exitCode = 1;
        })
        .finally(async () => prisma.$disconnect());
}
