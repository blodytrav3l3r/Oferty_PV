import prisma from '../../prismaClient';
import { resolveSealTypeId } from './sealTypes';

export interface LubricantConnection {
    dn: number | string;
    connections: number;
    sealTypeId?: string | null;
}

export class LubricantConnectionSourceError extends Error {
    constructor(
        message: string,
        readonly code = 'INVALID_LUBRICANT_CONNECTION_SOURCE'
    ) {
        super(message);
        this.name = 'LubricantConnectionSourceError';
    }
}

function businessId(id: string, versionId: string): string {
    const prefix = `${versionId}:`;
    return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

function catalogIndex<T extends { id: string }>(
    rows: readonly T[],
    versionId: string
): Map<string, T> {
    return new Map(
        rows.flatMap((row) => [
            [row.id, row] as const,
            [businessId(row.id, versionId), row] as const
        ])
    );
}

function parsePipeDn(productId: string): number | null {
    const code = Number(productId.split('-')[2]);
    return Number.isInteger(code) && code > 0 ? code * 100 : null;
}

function itemQuantity(item: Record<string, unknown>, order: boolean): number {
    const raw = order ? (item.orderedQuantity ?? item.quantity) : item.quantity;
    const quantity = Number(raw);
    if (!Number.isFinite(quantity) || quantity < 0) {
        throw new LubricantConnectionSourceError('Nieprawidłowa ilość produktu w pozycji oferty');
    }
    return quantity;
}

export function buildRuryLubricantConnections(
    input: unknown,
    products: readonly { id: string; category: string }[],
    versionId: string,
    isOrder = false
): LubricantConnection[] {
    if (!Array.isArray(input)) {
        throw new LubricantConnectionSourceError('Brak pozycji Rur do weryfikacji środka');
    }
    const productsById = catalogIndex(products, versionId);
    const grouped = new Map<number, number>();
    for (const value of input) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        const item = value as Record<string, unknown>;
        const productId = String(item.productId ?? '');
        const product = productsById.get(productId);
        if (!product) {
            throw new LubricantConnectionSourceError(
                `Produkt ${productId || '(bez ID)'} nie występuje w przypiętym cenniku Rur`,
                'LUBRICANT_PRODUCT_NOT_IN_PRICELIST'
            );
        }
        if (!product.category.startsWith('Rury') && !product.category.startsWith('Duże Rury')) {
            continue;
        }
        const dn = parsePipeDn(businessId(product.id, versionId));
        if (!dn) {
            throw new LubricantConnectionSourceError(
                `Nie można ustalić DN rury ${productId}`,
                'LUBRICANT_PIPE_DN_UNAVAILABLE'
            );
        }
        const quantity = itemQuantity(item, isOrder);
        grouped.set(dn, (grouped.get(dn) ?? 0) + quantity);
    }
    return [...grouped.entries()]
        .sort(([left], [right]) => left - right)
        .map(([dn, connections]) => ({ dn, connections }));
}

export function buildStudnieLubricantConnections(
    wellsInput: unknown,
    products: readonly {
        id: string;
        componentType: string;
        name: string;
        dn: string | null;
        sealTypeId: string | null;
    }[],
    versionId: string
): LubricantConnection[] {
    if (!Array.isArray(wellsInput)) {
        throw new LubricantConnectionSourceError('Brak studni do weryfikacji środka');
    }
    const productsById = catalogIndex(products, versionId);
    const grouped = new Map<string, LubricantConnection>();
    for (const wellValue of wellsInput) {
        if (!wellValue || typeof wellValue !== 'object' || Array.isArray(wellValue)) continue;
        const well = wellValue as Record<string, unknown>;
        const config = Array.isArray(well.config) ? well.config : [];
        for (const itemValue of config) {
            if (!itemValue || typeof itemValue !== 'object' || Array.isArray(itemValue)) continue;
            const item = itemValue as Record<string, unknown>;
            const productId = String(item.productId ?? '');
            const product = productsById.get(productId);
            if (!product) {
                throw new LubricantConnectionSourceError(
                    `Produkt ${productId || '(bez ID)'} nie występuje w przypiętym cenniku Studni`,
                    'LUBRICANT_PRODUCT_NOT_IN_PRICELIST'
                );
            }
            if (product.componentType !== 'uszczelka') continue;
            const dn = product.dn;
            const sealTypeId = resolveSealTypeId(product);
            if (!dn || !sealTypeId) {
                throw new LubricantConnectionSourceError(
                    `Uszczelka ${product.name} nie ma DN lub rodzaju w cenniku`,
                    'LUBRICANT_GASKET_METADATA_UNAVAILABLE'
                );
            }
            const quantity = itemQuantity(item, false);
            if (quantity === 0) continue;
            const key = `${String(dn)}\u0000${sealTypeId}`;
            const existing = grouped.get(key);
            grouped.set(key, {
                dn,
                sealTypeId,
                connections: (existing?.connections ?? 0) + quantity
            });
        }
    }
    return [...grouped.values()].sort((left, right) => {
        const dnOrder = Number(left.dn) - Number(right.dn);
        return dnOrder || String(left.sealTypeId).localeCompare(String(right.sealTypeId));
    });
}

export async function deriveRuryLubricantConnections(
    items: unknown,
    versionId: string,
    isOrder = false
): Promise<LubricantConnection[]> {
    const products = await prisma.pricelistItemRury.findMany({
        where: { versionId },
        select: { id: true, category: true }
    });
    return buildRuryLubricantConnections(items, products, versionId, isOrder);
}

export async function deriveStudnieLubricantConnections(
    wells: unknown,
    versionId: string
): Promise<LubricantConnection[]> {
    const products = await prisma.pricelistItemStudnie.findMany({
        where: { versionId },
        select: { id: true, componentType: true, name: true, dn: true, sealTypeId: true }
    });
    return buildStudnieLubricantConnections(wells, products, versionId);
}

export function lubricantConnectionsMatch(
    supplied: readonly LubricantConnection[],
    expected: readonly LubricantConnection[]
): boolean {
    const normalize = (rows: readonly LubricantConnection[]) => {
        const grouped = new Map<string, number>();
        for (const row of rows) {
            const dn = /^\d+(?:\.\d+)?$/.test(String(row.dn).trim())
                ? String(Number(row.dn))
                : String(row.dn).trim();
            const sealTypeId = row.sealTypeId == null ? '' : row.sealTypeId.trim();
            const key = `${dn}\u0000${sealTypeId}`;
            grouped.set(key, (grouped.get(key) ?? 0) + row.connections);
        }
        return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right));
    };
    const actual = normalize(supplied);
    const wanted = normalize(expected);
    return (
        actual.length === wanted.length &&
        actual.every(([key, count], index) => {
            const expectedRow = wanted[index];
            return key === expectedRow?.[0] && count === expectedRow[1];
        })
    );
}
