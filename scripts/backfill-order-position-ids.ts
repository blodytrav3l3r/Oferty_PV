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
}

function parseOrderData(row: OrderRow, kind: OrderPositionKind): PlannedOrder {
    const identityField: PositionIdentityField = kind === 'rury' ? 'uid' : 'id';
    if (row.data === null) {
        return { ...row, kind, identityField, positions: null };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(row.data);
    } catch {
        throw new OrderPositionIdentityError(`Nieprawidłowy JSON zamówienia (${kind})`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new OrderPositionIdentityError(`Nieprawidłowy dokument zamówienia (${kind})`);
    }

    const order = parsed as Record<string, unknown>;
    const key = kind === 'rury' ? 'items' : 'wells';
    if (order[key] === undefined) {
        return { ...row, kind, identityField, positions: null };
    }
    if (!Array.isArray(order[key])) {
        throw new OrderPositionIdentityError(`Nieprawidłowa tablica ${key} (${kind})`);
    }

    const positions = order[key].map((position) => {
        if (!position || typeof position !== 'object' || Array.isArray(position)) {
            throw new OrderPositionIdentityError(`Nieprawidłowa pozycja w ${key} (${kind})`);
        }
        return position as Record<string, unknown>;
    });
    const keys = positions
        .map((position) => position[identityField])
        .filter((value): value is string => typeof value === 'string' && value.length > 0);
    if (new Set(keys).size !== keys.length) {
        throw new OrderPositionIdentityError(`Powielony klucz w ${key} (${kind})`);
    }
    return { ...row, kind, identityField, positions };
}

export function assertTestDatabaseTarget(rawUrl = process.env.DATABASE_URL): void {
    parsePostgresTestUrl(rawUrl);
}

export function buildOrderPositionBackfillPlan(
    ruryOrders: OrderRow[],
    studnieOrders: OrderRow[]
): BackfillPlan {
    const orders = [
        ...ruryOrders.map((row) => parseOrderData(row, 'rury')),
        ...studnieOrders.map((row) => parseOrderData(row, 'studnie'))
    ];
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
    return {
        scanned: orders.length,
        positions,
        missingSourceKeys,
        nullDocuments: orders.filter((order) => order.data === null).length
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
        nullDocuments: 0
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
            `brak źródłowego klucza=${plan.missingSourceKeys}; dokumenty NULL=${plan.nullDocuments}`
    );
    if (!apply) {
        console.log('[ID_PZK] dry-run: baza nie została zmieniona');
        return;
    }
    if (plan.nullDocuments > 0) {
        throw new Error(
            'Backfill przerwany: zamówienia z SQL NULL wymagają klasyfikacji przed zapisem'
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
