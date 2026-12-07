export interface SealCatalogProduct {
    componentType?: unknown;
    name?: unknown;
    sealTypeId?: unknown;
}

/** Old approved catalogs predate sealTypeId; keep them readable without editing their rows. */
export function resolveSealTypeId(product: SealCatalogProduct): string | null {
    if (product.componentType !== 'uszczelka') return null;
    if (typeof product.sealTypeId === 'string' && product.sealTypeId.trim()) {
        return product.sealTypeId.trim();
    }

    const name = String(product.name ?? '').toLocaleLowerCase('pl-PL');
    if (name.includes('sdv') && name.includes('pierścieniem odciążającym')) return 'SDV_PO';
    if (name.includes('nbr')) return 'NBR';
    if (name.includes('gsg')) return 'GSG';
    if (name.includes('sdv')) return 'SDV';
    return null;
}
