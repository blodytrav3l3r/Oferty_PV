import { roundMoney } from './money';

const NUMERIC_PRICE = /^-?[0-9]+(?:\.[0-9]+)?$/;

interface DecimalValue {
    coefficient: bigint;
    scale: number;
}

function parseTotalPrice(value: unknown): DecimalValue | null {
    if (typeof value === 'string' && !NUMERIC_PRICE.test(value)) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    if (String(value).length > 400 || !Number.isFinite(Number(value))) return null;

    const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(value));
    if (!match) return null;

    const [, sign, integer, fraction = '', exponentText = '0'] = match;
    const exponent = Number(exponentText);
    if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 400) return null;

    const rawDigits = `${integer}${fraction}`;
    const scale = fraction.length - exponent;
    const digits = scale < 0 ? rawDigits + '0'.repeat(-scale) : rawDigits;
    const coefficient = BigInt(`${sign}${digits}`);
    return { coefficient, scale: Math.max(scale, 0) };
}

function roundDecimalTotal(values: readonly DecimalValue[]): number {
    const scale = values.reduce((maximum, value) => Math.max(maximum, value.scale), 0);
    const total = values.reduce(
        (sum, value) => sum + value.coefficient * 10n ** BigInt(scale - value.scale),
        0n
    );
    const centsScale = scale - 2;
    const roundedCents =
        centsScale <= 0
            ? total * 10n ** BigInt(-centsScale)
            : (() => {
                  const divisor = 10n ** BigInt(centsScale);
                  const absolute = total < 0n ? -total : total;
                  const quotient = absolute / divisor;
                  const remainder = absolute % divisor;
                  const rounded = quotient + (remainder * 2n >= divisor ? 1n : 0n);
                  return total < 0n ? -rounded : rounded;
              })();

    return roundMoney(Number(roundedCents) / 100);
}

/** Calculates the Kartoteka display price from the persisted offer envelope. */
export function deriveStudnieListDisplayPrice(data: string | null): number | null {
    if (typeof data !== 'string' || data.length === 0) return null;

    let parsed: unknown;
    try {
        parsed = JSON.parse(data);
    } catch {
        return null;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const wellsExport = (parsed as Record<string, unknown>).wellsExport;
    if (!Array.isArray(wellsExport)) return null;

    const prices = wellsExport.flatMap((entry: unknown) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
        const price = parseTotalPrice((entry as Record<string, unknown>).totalPrice);
        return price === null ? [] : [price];
    });

    return roundDecimalTotal(prices);
}
