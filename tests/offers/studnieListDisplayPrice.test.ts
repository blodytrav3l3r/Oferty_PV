import { deriveStudnieListDisplayPrice } from '../../src/utils/studnieListDisplayPrice';

describe('deriveStudnieListDisplayPrice', () => {
    test('returns null when the persisted data has no top-level wellsExport array', () => {
        expect(deriveStudnieListDisplayPrice('{"totalNetto":10}')).toBeNull();
        expect(deriveStudnieListDisplayPrice('{"wellsExport":null}')).toBeNull();
        expect(deriveStudnieListDisplayPrice('not-json')).toBeNull();
        expect(deriveStudnieListDisplayPrice(null)).toBeNull();
    });

    test('returns zero for an empty export and sums only valid numeric prices', () => {
        expect(deriveStudnieListDisplayPrice('{"wellsExport":[]}')).toBe(0);
        expect(
            deriveStudnieListDisplayPrice(
                '{"wellsExport":[{"totalPrice":10.25},{"totalPrice":"20.50"},{"totalPrice":"bad"},{},{"totalPrice":null}]}'
            )
        ).toBe(30.75);
    });

    test('ignores numeric strings outside the finite price range', () => {
        expect(
            deriveStudnieListDisplayPrice(
                JSON.stringify({
                    wellsExport: [{ totalPrice: '9'.repeat(500) }, { totalPrice: '1.25' }]
                })
            )
        ).toBe(1.25);
    });

    test('rounds the final sum through the money helper', () => {
        expect(
            deriveStudnieListDisplayPrice(
                '{"wellsExport":[{"totalPrice":1.005},{"totalPrice":"0.005"}]}'
            )
        ).toBe(1.01);
    });

    test('matches PostgreSQL numeric aggregation for repeated fractional prices', () => {
        const wellsExport = Array.from({ length: 150 }, () => ({ totalPrice: 10.0001 }));

        expect(deriveStudnieListDisplayPrice(JSON.stringify({ wellsExport }))).toBe(1500.02);
    });

    test('handles a large export without changing its aggregate', () => {
        const wellsExport = Array.from({ length: 1038 }, (_, index) => ({
            totalPrice: index % 2 === 0 ? 12.34 : '5.67'
        }));

        expect(deriveStudnieListDisplayPrice(JSON.stringify({ wellsExport }))).toBe(9347.19);
    });
});
