import {
    disabledLubricantOfferSnapshot,
    lubricantOfferSnapshotSchema
} from '../../src/validators/lubricantOfferSchemas';
import {
    lubricantEnabledInOfferData,
    validateLubricantOfferSnapshot
} from '../../src/services/lubricant/offerSnapshot';

describe('snapshot środka poślizgowego w ofercie', () => {
    it('daje nowym ofertom jawny stan wyłączony', () => {
        expect(lubricantOfferSnapshotSchema.parse(disabledLubricantOfferSnapshot())).toMatchObject({
            enabled: false,
            rawKg: 0,
            quantityKg: 0,
            packageCount: 0,
            connections: [],
            rates: [],
            version: null
        });
    });

    it('zachowuje poprzedni snapshot w historii po wyłączeniu pozycji', () => {
        const previous = {
            enabled: true as const,
            rawKg: 0.1,
            quantityKg: 5,
            packageKg: 5,
            packageCount: 1,
            priceNetto: 225,
            manualOverride: false,
            adminApproved: false,
            connections: [{ dn: 1000, connections: 1 }],
            rates: [
                {
                    dn: '1000',
                    connections: 1,
                    kgPerConnection: 0.1,
                    rawKg: 0.1,
                    source: 'TABLE' as const
                }
            ],
            version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
        };

        expect(
            lubricantOfferSnapshotSchema.parse(disabledLubricantOfferSnapshot(previous))
        ).toMatchObject({ enabled: false, previousSnapshot: previous });
    });

    it('nie pozwala zamówieniu wyłączyć pozycji aktywnej w powiązanej ofercie', async () => {
        const result = await validateLubricantOfferSnapshot(
            disabledLubricantOfferSnapshot(),
            'user',
            undefined,
            undefined,
            true
        );

        expect(result).toMatchObject({ ok: false, code: 'LUBRICANT_OFFER_STATE_MISMATCH' });
    });

    it('odczytuje stan środka z danych oferty jako obiektu lub JSON', () => {
        expect(lubricantEnabledInOfferData({ lubricant: { enabled: true } })).toBe(true);
        expect(lubricantEnabledInOfferData(JSON.stringify({ lubricant: { enabled: false } }))).toBe(
            false
        );
        expect(lubricantEnabledInOfferData('{}')).toBeNull();
    });

    it('odrzuca obliczenie z interpolacją bez zatwierdzenia admina', () => {
        const disabled = disabledLubricantOfferSnapshot();
        expect(() =>
            lubricantOfferSnapshotSchema.parse({
                ...disabled,
                enabled: true,
                rawKg: 0.25,
                quantityKg: 5,
                packageCount: 1,
                priceNetto: 225,
                connections: [{ dn: 700, connections: 1 }],
                rates: [
                    {
                        dn: '700',
                        connections: 1,
                        kgPerConnection: 0.25,
                        rawKg: 0.25,
                        source: 'INTERPOLATED'
                    }
                ],
                version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
            })
        ).toThrow('wymaga zatwierdzenia');
    });
});
