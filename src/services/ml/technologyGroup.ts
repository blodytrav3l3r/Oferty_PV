export type TechnologyGroupKind = 'diameter' | 'special' | 'tangent' | 'unknown' | 'invalid';

export interface TechnologyGroup {
    key: string;
    label: string;
    kind: TechnologyGroupKind;
    nominalDn: number | null;
    wellType: 'standard' | 'psia_buda' | 'tangent' | 'unknown';
    reason: 'recognized' | 'missing_dn' | 'missing_type' | 'unknown_type' | 'invalid_dn';
}

const TANGENT_TYPES = new Set(['styczna', 'styczna_1200']);
const SPECIAL_TYPES = new Set(['psia_buda', 'psia buda', 'psia-buda']);

function parseNominalDn(value: unknown): {
    dn: number | null;
    reason: 'missing_dn' | 'invalid_dn' | null;
} {
    if (value == null || (typeof value === 'string' && value.trim() === '')) {
        return { dn: null, reason: 'missing_dn' };
    }
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0
            ? { dn: value, reason: null }
            : { dn: null, reason: 'invalid_dn' };
    }
    if (typeof value !== 'string') return { dn: null, reason: 'invalid_dn' };

    const match = /^(?:DN\s*)?(\d+)$/i.exec(value.trim());
    if (!match) return { dn: null, reason: 'invalid_dn' };
    const dn = Number(match[1]);
    return Number.isSafeInteger(dn) && dn > 0
        ? { dn, reason: null }
        : { dn: null, reason: 'invalid_dn' };
}

function normalizedType(value: unknown): string | null {
    if (typeof value !== 'string' || value.trim() === '') return null;
    return value.trim().toLocaleLowerCase('pl-PL');
}

/** Classifies a well using only its raw, well-level diameter and type. */
export function resolveTechnologyGroup(dnValue: unknown, wellTypeValue: unknown): TechnologyGroup {
    const wellType = normalizedType(wellTypeValue);
    const parsedDn = parseNominalDn(dnValue);
    const isTangent =
        (wellType !== null && TANGENT_TYPES.has(wellType)) ||
        (typeof dnValue === 'string' && dnValue.trim().toLocaleLowerCase('pl-PL') === 'styczna');

    if (isTangent) {
        return {
            key: 'type:styczna',
            label: 'Styczne',
            kind: 'tangent',
            nominalDn: null,
            wellType: 'tangent',
            reason: 'recognized'
        };
    }

    if (parsedDn.dn === null) {
        const invalid = parsedDn.reason === 'invalid_dn';
        return {
            key: invalid ? 'data:invalid' : 'data:unknown',
            label: invalid ? 'Dane niepoprawne' : 'Dane nieznane',
            kind: invalid ? 'invalid' : 'unknown',
            nominalDn: null,
            wellType: 'unknown',
            reason: parsedDn.reason ?? 'missing_dn'
        };
    }

    if (wellType !== null && SPECIAL_TYPES.has(wellType)) {
        return {
            key: `type:psia_buda:dn:${parsedDn.dn}`,
            label: `Psia buda · DN ${parsedDn.dn}`,
            kind: 'special',
            nominalDn: parsedDn.dn,
            wellType: 'psia_buda',
            reason: 'recognized'
        };
    }

    if (wellType !== null && wellType !== 'standard') {
        return {
            key: `data:unknown_type:dn:${parsedDn.dn}`,
            label: `Nieznany typ · DN ${parsedDn.dn}`,
            kind: 'unknown',
            nominalDn: parsedDn.dn,
            wellType: 'unknown',
            reason: 'unknown_type'
        };
    }

    return {
        key: `dn:${parsedDn.dn}`,
        label: `DN ${parsedDn.dn}`,
        kind: 'diameter',
        nominalDn: parsedDn.dn,
        wellType: wellType === 'standard' ? 'standard' : 'unknown',
        reason: wellType === null ? 'missing_type' : 'recognized'
    };
}

export function resolveTechnologyGroupKey(key: string): TechnologyGroup {
    if (key === 'type:styczna') return resolveTechnologyGroup('styczna', null);
    if (key === 'data:unknown') return resolveTechnologyGroup(null, null);
    if (key === 'data:invalid') return resolveTechnologyGroup('invalid', null);

    const diameter = /^dn:(\d+)$/.exec(key);
    if (diameter) return resolveTechnologyGroup(diameter[1], 'standard');

    const special = /^type:psia_buda:dn:(\d+)$/.exec(key);
    if (special) return resolveTechnologyGroup(special[1], 'psia_buda');

    const unknownType = /^data:unknown_type:dn:(\d+)$/.exec(key);
    if (unknownType) return resolveTechnologyGroup(unknownType[1], 'unknown');

    throw new Error(`Unknown technology group key: ${key}`);
}
