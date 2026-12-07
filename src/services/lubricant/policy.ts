export interface LubricantPolicyConnection {
    dn: number | string;
    connections: number;
    sealTypeId?: string | null;
}

export interface ExcludedLubricantConnection extends LubricantPolicyConnection {
    sealTypeId: string | null;
    reason: 'BRAK_USZCZELKI' | 'POLITYKA_CENNIKA';
}

export function splitLubricantConnections(
    input: readonly LubricantPolicyConnection[],
    qualifyingSealTypes: Readonly<Record<string, boolean>>
): { counted: LubricantPolicyConnection[]; excluded: ExcludedLubricantConnection[] } {
    const counted: LubricantPolicyConnection[] = [];
    const excluded: ExcludedLubricantConnection[] = [];
    for (const row of input) {
        if (row.sealTypeId === undefined) {
            counted.push({ ...row });
            continue;
        }
        if (row.sealTypeId === null || row.sealTypeId.trim().toLowerCase() === 'brak') {
            excluded.push({
                ...row,
                sealTypeId: row.sealTypeId ?? null,
                reason: 'BRAK_USZCZELKI'
            });
            continue;
        }
        if (qualifyingSealTypes[row.sealTypeId] ?? true) {
            counted.push({ ...row });
        } else {
            excluded.push({ ...row, sealTypeId: row.sealTypeId, reason: 'POLITYKA_CENNIKA' });
        }
    }
    return { counted, excluded };
}
