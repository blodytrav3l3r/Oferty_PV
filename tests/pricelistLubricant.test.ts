import {
    PRICELIST_TYPES,
    rowsForVersionHash,
    validateRows
} from '../src/services/pricelist/validation';
import { sha256Canonical } from '../src/services/pricelist/canonical';

const getVersionExport = jest.fn();
jest.mock('../src/services/pricelist/export', () => ({
    getVersionExport: (...args: unknown[]) => getVersionExport(...args),
    pickPrecoVersionFromTimeline: jest.fn()
}));

import { pricingFromVersion } from '../src/services/pricelist/usage';

const CONFIG = {
    packageKg: 5,
    pricePerKg: 45,
    qualifyingSealTypes: { GSG: true, SDV: false },
    rates: [{ dn: '200', kgPerConnection: 1 / 15 }]
};

describe('wersjonowany cennik środka poślizgowego', () => {
    it('rejestruje typ i waliduje kompletną konfigurację', () => {
        expect(PRICELIST_TYPES).toContain('lubricant');
        expect(validateRows('lubricant', CONFIG)).toEqual({
            ...CONFIG,
            productIndex: 'Y-S-ADHP'
        });
    });

    it('zachowuje indeks produktu w walidowanej konfiguracji wersji', () => {
        expect(
            validateRows('lubricant', { ...CONFIG, productIndex: 'Y-S-ADHP-ALT' })
        ).toMatchObject({
            productIndex: 'Y-S-ADHP-ALT'
        });
    });

    it('zachowuje historyczny hash dla indeksu domyślnego i hashuje indeks własny', () => {
        const defaultRows = validateRows('lubricant', CONFIG);
        const customRows = validateRows('lubricant', { ...CONFIG, productIndex: 'Y-S-ADHP-ALT' });

        expect(sha256Canonical(rowsForVersionHash('lubricant', defaultRows))).toBe(
            sha256Canonical(CONFIG)
        );
        expect(sha256Canonical(rowsForVersionHash('lubricant', customRows))).not.toBe(
            sha256Canonical(CONFIG)
        );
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

    it('zwraca dane konfiguracji bez technicznych identyfikatorów wiersza', async () => {
        getVersionExport.mockResolvedValue({
            version: {},
            sections: {
                lubricant: [
                    {
                        id: 'item-1',
                        versionId: 'version-1',
                        ...CONFIG
                    }
                ]
            }
        });

        const pricing = await pricingFromVersion('lubricant', { id: 'version-1' });

        expect(pricing.data).toEqual(CONFIG);
    });
});
