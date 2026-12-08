import { calculateLubricant } from '../../src/services/lubricant/calculate';
import { getSeedLubricantConfig } from '../../src/services/pricelist/seedData';

describe('calculateLubricant', () => {
    it('uses the exact DN rate and rounds total usage once to full packs', () => {
        const result = calculateLubricant([
            { dn: 200, connections: 1 },
            { dn: 200, connections: 1 },
            { dn: '600/900', connections: 1 }
        ]);

        expect(result.rawKg).toBeCloseTo(1 / 15 + 1 / 15 + 1 / 7);
        expect(result.packageCount).toBe(1);
        expect(result.quantityKg).toBe(5);
        expect(result.priceNetto).toBe(225);
        expect(result.rates.map(({ dn, source }) => ({ dn, source }))).toEqual([
            { dn: '200', source: 'TABLE' },
            { dn: '600/900', source: 'TABLE' }
        ]);
    });

    it('interpolates numeric DN on kg per connection', () => {
        const result = calculateLubricant([{ dn: 700, connections: 1 }]);

        expect(result.rates[0].kgPerConnection).toBeCloseTo(0.2136363636);
        expect(result.rates[0].source).toBe('INTERPOLATED');
        expect(result.rawKg).toBeCloseTo(0.2136363636);
        expect(result.warnings).toEqual(['Interpolowana stawka środka poślizgowego dla DN 700']);
        expect(result.adminApprovalRequired).toBe(true);
    });

    it('extrapolates below the table and requires admin approval', () => {
        const result = calculateLubricant([{ dn: 100, connections: 1 }]);

        expect(result.rates[0].kgPerConnection).toBeCloseTo(1 / 30);
        expect(result.rates[0].source).toBe('EXTRAPOLATED');
        expect(result.adminApprovalRequired).toBe(true);
        expect(result.warnings).toEqual(['Ekstrapolowana stawka środka poślizgowego dla DN 100']);
    });

    it('extrapolates above the table and rounds an exact five kilogram total once', () => {
        const result = calculateLubricant([{ dn: 2600, connections: 15 }]);
        const exactPack = calculateLubricant([{ dn: 200, connections: 75 }]);

        expect(result.rates[0].source).toBe('EXTRAPOLATED');
        expect(result.adminApprovalRequired).toBe(true);
        expect(exactPack.rawKg).toBe(5);
        expect(exactPack.quantityKg).toBe(5);
        expect(exactPack.packageCount).toBe(1);
    });

    it.each([
        [0, 0],
        [0.1, 5],
        [4.99, 5],
        [5, 5],
        [5.01, 10],
        [10, 10],
        [10.01, 15]
    ])('rounds total usage %s kg up to %s kg', (rawKg, quantityKg) => {
        const result = calculateLubricant([{ dn: 200, connections: rawKg * 15 }]);

        expect(result.rawKg).toBeCloseTo(rawKg);
        expect(result.quantityKg).toBe(quantityKg);
        expect(result.priceNetto).toBe(quantityKg * 45);
    });

    it('normalizes numeric DN text before exact table lookup', () => {
        const result = calculateLubricant([{ dn: '0200', connections: 1 }]);

        expect(result.rates[0]).toMatchObject({ dn: '200', source: 'TABLE' });
    });

    it('uses the committed corrected exact rates for 1500, 1600 and 1800', () => {
        const result = calculateLubricant([
            { dn: 1500, connections: 1 },
            { dn: 1600, connections: 1 },
            { dn: 1800, connections: 1 }
        ]);

        expect(result.rates.map((rate) => rate.kgPerConnection)).toEqual([0.3125, 0.3229, 1 / 3]);
        expect(result.rates.every((rate) => rate.source === 'TABLE')).toBe(true);
    });

    it('uses added exact rates for large round and oval diameters', () => {
        const result = calculateLubricant([
            { dn: 2200, connections: 1 },
            { dn: 2500, connections: 1 },
            { dn: '1200/1800', connections: 1 }
        ]);

        expect(
            result.rates.map(({ dn, kgPerConnection, source }) => ({
                dn,
                kgPerConnection,
                source
            }))
        ).toEqual([
            { dn: '2200', kgPerConnection: 0.33, source: 'TABLE' },
            { dn: '2500', kgPerConnection: 0.33, source: 'TABLE' },
            { dn: '1200/1800', kgPerConnection: 0.67, source: 'TABLE' }
        ]);
    });

    it('keeps every factory seed rate at two decimal places', () => {
        const rates = getSeedLubricantConfig().rates;

        expect(rates.map((rate) => rate.kgPerConnection)).toEqual([
            0.07, 0.1, 0.13, 0.18, 0.2, 0.23, 0.26, 0.29, 0.3, 0.31, 0.32, 0.33, 0.33, 0.33, 0.33,
            0.14, 0.33, 0.5, 0.67
        ]);
        expect(
            rates.every((rate) => Number(rate.kgPerConnection.toFixed(2)) === rate.kgPerConnection)
        ).toBe(true);
    });

    it('uses the active version rates and package price supplied by the server adapter', () => {
        const result = calculateLubricant(
            [{ dn: 200, connections: 51 }],
            {},
            {
                packageKg: 10,
                pricePerKg: 20,
                rates: [{ dn: '200', kgPerConnection: 0.1 }]
            }
        );

        expect(result.rawKg).toBeCloseTo(5.1);
        expect(result).toMatchObject({ quantityKg: 10, packageCount: 1, priceNetto: 200 });
    });

    it('accepts a manual override only in nonnegative 5 kg increments', () => {
        const result = calculateLubricant([{ dn: 200, connections: 1 }], {
            manualQuantityKg: 10
        });

        expect(result.rawKg).toBeCloseTo(1 / 15);
        expect(result.quantityKg).toBe(10);
        expect(result.packageCount).toBe(2);
        expect(result.priceNetto).toBe(450);
        expect(result.manualOverride).toBe(true);
        expect(() =>
            calculateLubricant([{ dn: 200, connections: 1 }], { manualQuantityKg: 2 })
        ).toThrow(RangeError);
    });

    it('returns no paid packages for zero usage and rejects nonphysical rates', () => {
        expect(calculateLubricant([])).toMatchObject({
            rawKg: 0,
            packageCount: 0,
            quantityKg: 0,
            priceNetto: 0
        });
        expect(() => calculateLubricant([{ dn: 0, connections: 1 }])).toThrow(RangeError);
        expect(() => calculateLubricant([{ dn: '900/1200', connections: 1 }])).toThrow(
            'Brak dokładnej stawki'
        );
    });
});
