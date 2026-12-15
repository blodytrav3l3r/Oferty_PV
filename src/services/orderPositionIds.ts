import { Prisma } from '../prismaClient';
import crypto from 'crypto';
import { allocateOrderPositionIds } from './idPzkAllocator';
import {
    attachStudniePositionSubitems,
    loadStudnieSubitems,
    saveStudniePositionSubitems
} from './orderPositionSubitems';

export type OrderPositionKind = 'rury' | 'studnie';
export type PositionIdentityField = 'uid' | 'id';

export class OrderPositionIdentityError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OrderPositionIdentityError';
    }
}

type PositionDb = Pick<Prisma.TransactionClient, 'order_positions' | 'studnie_order_positions'>;
type PositionWriteDb = Pick<
    Prisma.TransactionClient,
    | 'order_positions'
    | 'rury_order_positions'
    | 'studnie_order_positions'
    | 'lubricant_order_positions'
    | 'studnie_order_position_configs'
    | 'studnie_order_position_transitions'
>;

function safeNumber(idPzk: bigint): number {
    const value = Number(idPzk);
    if (!Number.isSafeInteger(value)) {
        throw new OrderPositionIdentityError('ID_PZK przekracza zakres bezpiecznej liczby');
    }
    return value;
}

function getHeaderWhere(kind: OrderPositionKind, orderId: string) {
    return kind === 'rury' ? { ruryOrderId: orderId } : { studnieOrderId: orderId };
}

function validateProjectionIdentity(
    positions: unknown,
    rows: Array<{ sourceKey: string | null }>,
    identityField: PositionIdentityField
): void {
    if (!Array.isArray(positions)) {
        if (rows.length > 0) {
            throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
        }
        return;
    }
    if (positions.some((raw) => !raw || typeof raw !== 'object' || Array.isArray(raw))) {
        throw new OrderPositionIdentityError('Pozycja zamówienia ma nieprawidłową strukturę');
    }
    if (rows.length === 0) return;
    if (rows.some((row) => !row.sourceKey)) {
        throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
    }

    const storedKeys = new Set(rows.map((row) => row.sourceKey));
    if (storedKeys.size !== rows.length) {
        throw new OrderPositionIdentityError('Powielony klucz pozycji w ID_PZK');
    }
    const inputKeys = new Set<string>();
    for (const raw of positions) {
        const key = (raw as Record<string, unknown>)[identityField];
        if (
            typeof key !== 'string' ||
            key.length === 0 ||
            !storedKeys.has(key) ||
            inputKeys.has(key)
        ) {
            throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
        }
        inputKeys.add(key);
    }
    if (inputKeys.size !== storedKeys.size) {
        throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
    }
}

export async function syncOrderPositionIds(
    tx: PositionWriteDb,
    args: {
        kind: OrderPositionKind;
        orderId: string;
        positions: unknown;
        identityField: PositionIdentityField;
    }
): Promise<Record<string, unknown>[]> {
    const { kind, orderId, identityField } = args;
    if (!Array.isArray(args.positions)) return [];

    const existing = await tx.order_positions.findMany({
        where: { ...getHeaderWhere(kind, orderId), kind },
        select: { idPzk: true, sourceKey: true }
    });
    if (args.positions.length > 0 && existing.some((row) => row.sourceKey === null)) {
        throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
    }
    const existingByKey = new Map(
        existing.filter((row) => row.sourceKey !== null).map((row) => [row.sourceKey!, row])
    );
    const seen = new Set<string>();
    const prepared: Array<{
        position: Record<string, unknown>;
        sourceKey: string;
        matching: (typeof existing)[number] | undefined;
    }> = [];
    for (const raw of args.positions) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new OrderPositionIdentityError('Pozycja zamówienia ma nieprawidłową strukturę');
        }
        const position = raw as Record<string, unknown>;
        const originalKey = position[identityField];
        if (existing.length > 0 && (typeof originalKey !== 'string' || originalKey.length === 0)) {
            throw new OrderPositionIdentityError('Nie można pewnie dopasować pozycji do ID_PZK');
        }
        const sourceKey =
            typeof originalKey === 'string' && originalKey.length > 0
                ? originalKey
                : crypto.randomUUID();
        if (seen.has(sourceKey)) {
            throw new OrderPositionIdentityError('Powielony klucz pozycji zamówienia');
        }
        seen.add(sourceKey);
        prepared.push({ position, sourceKey, matching: existingByKey.get(sourceKey) });
    }

    const newCount = prepared.filter(({ matching }) => !matching).length;
    const newIds = newCount > 0 ? await allocateOrderPositionIds(newCount) : [];
    let nextNewId = 0;
    const retained = new Set<bigint>();
    const saved: Record<string, unknown>[] = [];
    for (const [ordinal, { position, sourceKey, matching }] of prepared.entries()) {
        let idPzk: bigint;
        if (matching) {
            idPzk = matching.idPzk;
            await tx.order_positions.update({
                where: { idPzk },
                data: { ordinal }
            });
        } else {
            idPzk = newIds[nextNewId++];
            await tx.order_positions.create({
                data: {
                    idPzk,
                    kind,
                    ...getHeaderWhere(kind, orderId),
                    sourceKey,
                    ordinal
                }
            });
            if (kind === 'rury') {
                await tx.rury_order_positions.create({ data: { idPzk } });
            } else {
                await tx.studnie_order_positions.create({ data: { idPzk } });
            }
        }
        if (kind === 'studnie') {
            await saveStudniePositionSubitems(tx, idPzk, position);
        }
        retained.add(idPzk);
        saved.push({ ...position, [identityField]: sourceKey, ID_PZK: safeNumber(idPzk) });
    }

    const removed = existing.filter((row) => !retained.has(row.idPzk));
    if (removed.length > 0) {
        await tx.order_positions.deleteMany({
            where: { idPzk: { in: removed.map((row) => row.idPzk) } }
        });
    }
    return saved;
}

export async function syncLubricantOrderPositionId(
    tx: PositionWriteDb,
    args: { kind: OrderPositionKind; orderId: string; enabled: boolean }
): Promise<number | null> {
    const where = getHeaderWhere(args.kind, args.orderId);
    const existing = await tx.order_positions.findMany({
        where: { ...where, kind: 'lubricant' },
        select: { idPzk: true }
    });
    if (existing.length > 1) {
        throw new OrderPositionIdentityError('Powielona pozycja środka poślizgowego');
    }
    if (!args.enabled) {
        if (existing.length > 0) {
            await tx.order_positions.deleteMany({
                where: { idPzk: { in: existing.map((position) => position.idPzk) } }
            });
        }
        return null;
    }
    if (existing[0]) return safeNumber(existing[0].idPzk);

    const [idPzk] = await allocateOrderPositionIds(1);
    await tx.order_positions.create({
        data: {
            idPzk,
            kind: 'lubricant',
            ...where,
            sourceKey: null,
            ordinal: 2147483647
        }
    });
    await tx.lubricant_order_positions.create({
        data: { idPzk, kind: 'lubricant' }
    });
    return safeNumber(idPzk);
}

export async function projectLubricantOrderPositionId(
    db: PositionDb,
    args: { kind: OrderPositionKind; orderId: string }
): Promise<number | null> {
    const positions = await db.order_positions.findMany({
        where: { ...getHeaderWhere(args.kind, args.orderId), kind: 'lubricant' },
        select: { idPzk: true }
    });
    if (positions.length > 1) {
        throw new OrderPositionIdentityError('Powielona pozycja środka poślizgowego');
    }
    return positions[0] ? safeNumber(positions[0].idPzk) : null;
}

export async function projectLubricantOrderPositionIdsForOrders(
    db: PositionDb,
    args: { kind: OrderPositionKind; orderIds: string[] }
): Promise<Map<string, number>> {
    const positions =
        args.orderIds.length === 0
            ? []
            : args.kind === 'rury'
              ? await db.order_positions.findMany({
                    where: { kind: 'lubricant', ruryOrderId: { in: args.orderIds } },
                    select: { idPzk: true, ruryOrderId: true }
                })
              : await db.order_positions.findMany({
                    where: { kind: 'lubricant', studnieOrderId: { in: args.orderIds } },
                    select: { idPzk: true, studnieOrderId: true }
                });
    const byOrderId = new Map<string, number>();
    positions.forEach((position) => {
        const orderId = 'ruryOrderId' in position ? position.ruryOrderId : position.studnieOrderId;
        if (typeof orderId !== 'string' || byOrderId.has(orderId)) {
            throw new OrderPositionIdentityError('Powielona pozycja środka poślizgowego');
        }
        byOrderId.set(orderId, safeNumber(position.idPzk));
    });
    return byOrderId;
}

export function projectLubricantSnapshotWithPositionId(
    snapshot: unknown,
    idPzk: number | null | undefined
): Record<string, unknown> | null {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
    // Starszy frontend wysyłał indeks produktu obok wersji cennika.
    const {
        ID_PZK: _untrustedId,
        productIndex: _legacyProductIndex,
        ...safeSnapshot
    } = snapshot as Record<string, unknown>;
    return idPzk === null || idPzk === undefined
        ? safeSnapshot
        : { ...safeSnapshot, ID_PZK: idPzk };
}

export async function projectOrderPositionIds(
    db: PositionDb,
    args: {
        kind: OrderPositionKind;
        orderId: string;
        positions: unknown;
        identityField: PositionIdentityField;
    }
): Promise<Record<string, unknown>[]> {
    const rows = await db.order_positions.findMany({
        where: { ...getHeaderWhere(args.kind, args.orderId), kind: args.kind },
        select: { idPzk: true, sourceKey: true }
    });
    validateProjectionIdentity(args.positions, rows, args.identityField);
    if (!Array.isArray(args.positions)) return [];
    const idsByKey = new Map(
        rows
            .filter((row) => row.sourceKey !== null)
            .map((row) => [row.sourceKey!, safeNumber(row.idPzk)])
    );
    const rowsByKey = new Map(
        rows.filter((row) => row.sourceKey !== null).map((row) => [row.sourceKey!, row])
    );
    const subitems =
        args.kind === 'studnie'
            ? await loadStudnieSubitems(
                  db,
                  rows.map((row) => row.idPzk)
              )
            : new Map();
    return args.positions.flatMap((raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
        const position = raw as Record<string, unknown>;
        const key = position[args.identityField];
        const idPzk = typeof key === 'string' ? idsByKey.get(key) : undefined;
        const { ID_PZK: _untrustedId, ...rest } = position;
        if (idPzk === undefined) return [rest];
        const projected = { ...rest, ID_PZK: idPzk };
        if (args.kind !== 'studnie') return [projected];
        const row = typeof key === 'string' ? rowsByKey.get(key) : undefined;
        const details = row ? subitems.get(row.idPzk) : undefined;
        return [details ? attachStudniePositionSubitems(projected, details) : projected];
    });
}

export async function projectOrderPositionIdsForOrders(
    db: PositionDb,
    args: {
        kind: OrderPositionKind;
        identityField: PositionIdentityField;
        orders: Array<{ orderId: string; positions: unknown }>;
    }
): Promise<Map<string, Record<string, unknown>[]>> {
    const orderIds = args.orders.map((order) => order.orderId);
    const rows = orderIds.length
        ? await db.order_positions.findMany({
              where:
                  args.kind === 'rury'
                      ? { kind: args.kind, ruryOrderId: { in: orderIds } }
                      : { kind: args.kind, studnieOrderId: { in: orderIds } },
              select: { idPzk: true, sourceKey: true, ruryOrderId: true, studnieOrderId: true }
          })
        : [];
    const subitems =
        args.kind === 'studnie'
            ? await loadStudnieSubitems(
                  db,
                  rows.map((row) => row.idPzk)
              )
            : new Map();
    const idsByOrder = new Map<string, Map<string, number>>();
    const rowsByOrder = new Map<string, typeof rows>();
    const rowsByOrderAndKey = new Map<string, Map<string, (typeof rows)[number]>>();
    for (const row of rows) {
        const orderId = args.kind === 'rury' ? row.ruryOrderId : row.studnieOrderId;
        if (!orderId) continue;
        rowsByOrder.set(orderId, [...(rowsByOrder.get(orderId) ?? []), row]);
        if (!row.sourceKey) continue;
        const rowsByKey = rowsByOrderAndKey.get(orderId) ?? new Map();
        rowsByKey.set(row.sourceKey, row);
        rowsByOrderAndKey.set(orderId, rowsByKey);
        const ids = idsByOrder.get(orderId) ?? new Map<string, number>();
        ids.set(row.sourceKey, safeNumber(row.idPzk));
        idsByOrder.set(orderId, ids);
    }

    return new Map(
        args.orders.map(({ orderId, positions }) => {
            validateProjectionIdentity(
                positions,
                rowsByOrder.get(orderId) ?? [],
                args.identityField
            );
            const ids = idsByOrder.get(orderId) ?? new Map<string, number>();
            const projected = Array.isArray(positions)
                ? positions.flatMap((raw) => {
                      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
                      const position = raw as Record<string, unknown>;
                      const key = position[args.identityField];
                      const idPzk = typeof key === 'string' ? ids.get(key) : undefined;
                      const { ID_PZK: _untrustedId, ...rest } = position;
                      if (idPzk === undefined) return [rest];
                      const projected = { ...rest, ID_PZK: idPzk };
                      if (args.kind !== 'studnie') return [projected];
                      const row =
                          typeof key === 'string'
                              ? rowsByOrderAndKey.get(orderId)?.get(key)
                              : undefined;
                      const details = row ? subitems.get(row.idPzk) : undefined;
                      return [
                          details ? attachStudniePositionSubitems(projected, details) : projected
                      ];
                  })
                : [];
            return [orderId, projected];
        })
    );
}
