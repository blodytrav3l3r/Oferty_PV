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
    packageKg: number;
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

export interface LubricantPricingConfig {
    packageKg: number;
    pricePerKg: number;
    rates: readonly { dn: string; kgPerConnection: number }[];
}

const DEFAULT_PRICING: LubricantPricingConfig = Object.freeze({
    packageKg: 5,
    pricePerKg: 45,
    rates: Object.freeze([
        { dn: '200', kgPerConnection: 1 / 15 },
        { dn: '300', kgPerConnection: 1 / 10 },
        { dn: '400', kgPerConnection: 1 / 7.6 },
        { dn: '500', kgPerConnection: 1 / 5.6 },
        { dn: '600', kgPerConnection: 1 / 5 },
        { dn: '800', kgPerConnection: 1 / 4.4 },
        { dn: '1000', kgPerConnection: 1 / 3.8 },
        { dn: '1200', kgPerConnection: 1 / 3.4 },
        { dn: '1400', kgPerConnection: 1 / 3.3 },
        { dn: '1500', kgPerConnection: 0.3125 },
        { dn: '1600', kgPerConnection: 0.3229 },
        { dn: '1800', kgPerConnection: 1 / 3 },
        { dn: '2000', kgPerConnection: 1 / 3 },
        { dn: '2200', kgPerConnection: 0.33 },
        { dn: '2500', kgPerConnection: 0.33 },
        { dn: '600/900', kgPerConnection: 1 / 7 },
        { dn: '800/1200', kgPerConnection: 1 / 3 },
        { dn: '1000/1500', kgPerConnection: 1 / 2 },
        { dn: '1200/1800', kgPerConnection: 0.67 }
    ])
});

function normalizeDn(dn: number | string): string {
    const normalized = String(dn).trim();
    if (!normalized) throw new RangeError('DN środka poślizgowego nie może być puste');
    return /^\d+(?:\.\d+)?$/.test(normalized) ? String(Number(normalized)) : normalized;
}

function resolveRate(
    dn: string,
    pricing: LubricantPricingConfig
): { kgPerConnection: number; source: LubricantRateSource } {
    if (!Number.isFinite(pricing.packageKg) || pricing.packageKg <= 0) {
        throw new RangeError('Nieprawidłowa wielkość opakowania środka poślizgowego');
    }
    if (!Number.isFinite(pricing.pricePerKg) || pricing.pricePerKg < 0) {
        throw new RangeError('Nieprawidłowa cena środka poślizgowego');
    }
    const rates = pricing.rates.map((rate) => {
        if (!Number.isFinite(rate.kgPerConnection) || rate.kgPerConnection <= 0) {
            throw new RangeError(`Nieprawidłowa stawka środka poślizgowego dla DN ${rate.dn}`);
        }
        return { ...rate, key: normalizeDn(rate.dn) };
    });
    const exactRate = rates.find((rate) => rate.key === dn)?.kgPerConnection;
    if (exactRate !== undefined) return { kgPerConnection: exactRate, source: 'TABLE' };

    if (!/^\d+(?:\.\d+)?$/.test(dn)) {
        throw new RangeError(`Brak dokładnej stawki środka poślizgowego dla DN ${dn}`);
    }

    const numericDn = Number(dn);
    const numericRates = rates
        .filter(({ key }) => /^\d+(?:\.\d+)?$/.test(key))
        .map(({ key, kgPerConnection }) => ({ dn: Number(key), kgPerConnection }))
        .sort((left, right) => left.dn - right.dn);
    if (numericRates.length < 2) throw new RangeError('Brak numerycznych stawek do interpolacji');
    const upperIndex = numericRates.findIndex((rate) => rate.dn > numericDn);
    const isBelowTable = numericDn < numericRates[0].dn;
    const isAboveTable = upperIndex === -1;
    const isExtrapolated = isBelowTable || isAboveTable;
    const leftIndex = isBelowTable ? 0 : isAboveTable ? numericRates.length - 2 : upperIndex - 1;
    const rightIndex = isBelowTable ? 1 : isAboveTable ? numericRates.length - 1 : upperIndex;
    const left = numericRates[leftIndex];
    const right = numericRates[rightIndex];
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
    options: LubricantCalculationOptions = {},
    pricing: LubricantPricingConfig = DEFAULT_PRICING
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
        const { kgPerConnection, source } = resolveRate(dn, pricing);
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
        : Math.ceil(rawKg / pricing.packageKg) * pricing.packageKg;
    if (!Number.isFinite(quantityKg) || quantityKg < 0 || quantityKg % pricing.packageKg !== 0) {
        throw new RangeError(
            `Ręczna ilość środka musi być nieujemną wielokrotnością ${pricing.packageKg} kg`
        );
    }

    const packageCount = quantityKg / pricing.packageKg;
    const requiresApproval = rates.some((rate) => rate.source !== 'TABLE');
    const warnings = rates
        .filter((rate) => rate.source !== 'TABLE')
        .map((rate) => {
            const method = rate.source === 'EXTRAPOLATED' ? 'Ekstrapolowana' : 'Interpolowana';
            return `${method} stawka środka poślizgowego dla DN ${rate.dn}`;
        });

    return {
        rawKg,
        packageKg: pricing.packageKg,
        packageCount,
        quantityKg,
        priceNetto: roundMoney(packageCount * pricing.packageKg * pricing.pricePerKg),
        manualOverride,
        rates,
        warnings,
        adminApprovalRequired: requiresApproval
    };
}
