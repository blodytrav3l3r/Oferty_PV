import { PRICELIST_TYPES, validateRows } from '../src/services/pricelist/validation';

const CONFIG = {
    packageKg: 5,
    pricePerKg: 45,
    qualifyingSealTypes: { GSG: true, SDV: false },
    rates: [{ dn: '200', kgPerConnection: 1 / 15 }]
};

describe('wersjonowany cennik środka poślizgowego', () => {
    it('rejestruje typ i waliduje kompletną konfigurację', () => {
        expect(PRICELIST_TYPES).toContain('lubricant');
        expect(validateRows('lubricant', CONFIG)).toEqual(CONFIG);
    });

    it('odrzuca niepoprawne i zduplikowane średnice', () => {
        expect(() =>
            validateRows('lubricant', {
                ...CONFIG,
                rates: [
                    { dn: '200', kgPerConnection: 1 / 15 },
                    { dn: '0200', kgPerConnection: 0.1 }
                ]
            })
        ).toThrow('Nieprawidłowe wiersze');
        expect(() => validateRows('lubricant', { ...CONFIG, pricePerKg: -1 })).toThrow(
            'Nieprawidłowe wiersze'
        );
    });

    it('odrzuca politykę wymagającą smarowania przy braku uszczelki', () => {
        expect(() =>
            validateRows('lubricant', {
                ...CONFIG,
                qualifyingSealTypes: { ...CONFIG.qualifyingSealTypes, brak: true }
            })
        ).toThrow('Nieprawidłowe wiersze');
    });
});
