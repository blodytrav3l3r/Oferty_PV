import { roundMoney } from '../../utils/money';

export type LubricantRateSource = 'TABLE' | 'INTERPOLATED' | 'EXTRAPOLATED';

export interface LubricantConnectionCount {
    dn: number | string;
    connections: number;
}

export interface LubricantRateUsage {
    dn: string;
    connections: number;
    kgPerConnection: number;
    rawKg: number;
    source: LubricantRateSource;
}

export interface LubricantCalculation {
    rawKg: number;
    packageCount: number;
    quantityKg: number;
    priceNetto: number;
    manualOverride: boolean;
    rates: LubricantRateUsage[];
    warnings: string[];
    adminApprovalRequired: boolean;
}

export interface LubricantCalculationOptions {
    manualQuantityKg?: number;
}

const PACKAGE_KG = 5;
const PRICE_PER_PACKAGE = 225;

const KG_PER_CONNECTION: Readonly<Record<string, number>> = Object.freeze({
    '200': 1 / 15,
    '300': 1 / 10,
    '400': 1 / 7.6,
    '500': 1 / 5.6,
    '600': 1 / 5,
    '800': 1 / 4.4,
    '1000': 1 / 3.8,
    '1200': 1 / 3.4,
    '1400': 1 / 3.3,
    '1500': 0.3125,
    // DN1600 jest bezpośrednio zatwierdzonym kg/połączenie; nie wyliczać z odwrotności zaokrąglonego opisu.
    '1600': 0.3229,
    '1800': 1 / 3,
    '2000': 1 / 3,
    '600/900': 1 / 7,
    '800/1200': 1 / 3,
    '1000/1500': 1 / 2
});

const NUMERIC_RATES = Object.freeze(
    Object.entries(KG_PER_CONNECTION)
        .filter(([dn]) => /^\d+$/.test(dn))
        .map(([dn, kgPerConnection]) => ({ dn: Number(dn), kgPerConnection }))
        .sort((left, right) => left.dn - right.dn)
);

function normalizeDn(dn: number | string): string {
    const normalized = String(dn).trim();
    if (!normalized) throw new RangeError('DN środka poślizgowego nie może być puste');
    return /^\d+(?:\.\d+)?$/.test(normalized) ? String(Number(normalized)) : normalized;
}

function resolveRate(dn: string): { kgPerConnection: number; source: LubricantRateSource } {
    const exactRate = KG_PER_CONNECTION[dn];
    if (exactRate !== undefined) return { kgPerConnection: exactRate, source: 'TABLE' };

    if (!/^\d+(?:\.\d+)?$/.test(dn)) {
        throw new RangeError(`Brak dokładnej stawki środka poślizgowego dla DN ${dn}`);
    }

    const numericDn = Number(dn);
    const upperIndex = NUMERIC_RATES.findIndex((rate) => rate.dn > numericDn);
    const isBelowTable = numericDn < NUMERIC_RATES[0].dn;
    const isAboveTable = upperIndex === -1;
    const isExtrapolated = isBelowTable || isAboveTable;
    const leftIndex = isBelowTable ? 0 : isAboveTable ? NUMERIC_RATES.length - 2 : upperIndex - 1;
    const rightIndex = isBelowTable ? 1 : isAboveTable ? NUMERIC_RATES.length - 1 : upperIndex;
    const left = NUMERIC_RATES[leftIndex];
    const right = NUMERIC_RATES[rightIndex];
    const ratio = (numericDn - left.dn) / (right.dn - left.dn);
    const kgPerConnection =
        left.kgPerConnection + ratio * (right.kgPerConnection - left.kgPerConnection);

    if (!Number.isFinite(kgPerConnection) || kgPerConnection <= 0) {
        throw new RangeError(`Nieprawidłowa stawka środka poślizgowego dla DN ${dn}`);
    }
    return { kgPerConnection, source: isExtrapolated ? 'EXTRAPOLATED' : 'INTERPOLATED' };
}

export function calculateLubricant(
    input: readonly LubricantConnectionCount[],
    options: LubricantCalculationOptions = {}
): LubricantCalculation {
    if (!Array.isArray(input))
        throw new TypeError('Lista połączeń środka poślizgowego jest wymagana');

    const grouped = new Map<string, number>();
    input.forEach(({ dn, connections }) => {
        const key = normalizeDn(dn);
        if (!Number.isFinite(connections) || connections < 0) {
            throw new RangeError(`Nieprawidłowa liczba połączeń dla DN ${key}`);
        }
        grouped.set(key, (grouped.get(key) || 0) + connections);
    });

    const rates = Array.from(grouped, ([dn, connections]) => {
        const { kgPerConnection, source } = resolveRate(dn);
        const rawKg = kgPerConnection * connections;
        if (!Number.isFinite(rawKg))
            throw new RangeError(`Nieprawidłowe zużycie środka dla DN ${dn}`);
        return { dn, connections, kgPerConnection, rawKg, source };
    });
    const rawKg = rates.reduce((total, rate) => total + rate.rawKg, 0);
    if (!Number.isFinite(rawKg))
        throw new RangeError('Nieprawidłowe łączne zużycie środka poślizgowego');

    const manualOverride = options.manualQuantityKg !== undefined;
    const quantityKg = manualOverride
        ? options.manualQuantityKg!
        : Math.ceil(rawKg / PACKAGE_KG) * PACKAGE_KG;
    if (!Number.isFinite(quantityKg) || quantityKg < 0 || quantityKg % PACKAGE_KG !== 0) {
        throw new RangeError('Ręczna ilość środka musi być nieujemną wielokrotnością 5 kg');
    }

    const packageCount = quantityKg / PACKAGE_KG;
    const requiresApproval = rates.some((rate) => rate.source !== 'TABLE');
    const warnings = rates
        .filter((rate) => rate.source !== 'TABLE')
        .map((rate) => {
            const method = rate.source === 'EXTRAPOLATED' ? 'Ekstrapolowana' : 'Interpolowana';
            return `${method} stawka środka poślizgowego dla DN ${rate.dn}`;
        });

    return {
        rawKg,
        packageCount,
        quantityKg,
        priceNetto: roundMoney(packageCount * PRICE_PER_PACKAGE),
        manualOverride,
        rates,
        warnings,
        adminApprovalRequired: requiresApproval
    };
}
