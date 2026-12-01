/**
 * money.ts — SSoT zaokrągleń kwot PLN (2 miejsca po przecinku, half-up).
 *
 * Reguła projektu: każda kwota pieniężna zapisywana lub prezentowana ma
 * 2 miejsca po przecinku. Tryb handlowy (half-up, od zera). Przesunięcie
 * dziesiętne umożliwia poprawne zaokrąglenie m.in. 1.005 i 10.075.
 *
 * Zobacz docs/MONEY_ROUNDING.md.
 */

/**
 * Zaokrągla kwotę do 2 miejsc po przecinku (half-up). NaN/Infinity/null → 0.
 * @param value liczba, string liczbowa lub null/undefined
 */
export function roundMoney(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    if (Math.abs(n) >= 1e21) return n;
    const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
    return (n < 0 ? -1 : 1) * (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100);
}

const MONEY_KEY_SUFFIX =
    /(?:pehdCostPerUnit|pehdPricePerM2|pricePer(?:Unit|M2)|frozenPriceBase|transportCostPerTrip|frozenPrecoSuma|price|cost|cena\w*|preco\w*|kwota\w*|surcharge|doplata\w*|doplaty\w*|netto|brutto|transportrate|transporttotal)$/i;
const INTEGER_MONEY_KEYS = /(?:cents|grosze|groszy|grosz)$/i;
const ALLOCATED_TRANSPORT_KEYS = new Set([
    'transportcost',
    'frozentransportcost',
    'transporttotal'
]);

/**
 * Kopiuje dokument i zaokrągla nazwane pola kwotowe, także w zagnieżdżonych
 * danych historycznych. Ilości, rabaty, wymiary, wagi i wartości w groszach
 * pozostają bez zmian.
 */
export function roundMoneyFieldsDeep<T>(value: T): T {
    if (Array.isArray(value)) return value.map(roundMoneyFieldsDeep) as T;
    if (!value || typeof value !== 'object') return value;

    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, entry]) => {
            const amount = typeof entry === 'string' && entry.trim() ? Number(entry) : entry;
            if (
                typeof amount === 'number' &&
                Number.isFinite(amount) &&
                MONEY_KEY_SUFFIX.test(key) &&
                !INTEGER_MONEY_KEYS.test(key) &&
                !ALLOCATED_TRANSPORT_KEYS.has(key.toLowerCase()) &&
                !Number.isInteger(amount * 100)
            ) {
                return [key, roundMoney(amount)];
            }
            return [key, roundMoneyFieldsDeep(entry)];
        })
    ) as T;
}
