import { splitLubricantConnections } from '../../src/services/lubricant/policy';

describe('polityka zużycia środka dla uszczelek', () => {
    it('wyklucza brak i wyłączone rodziny, a nowe rodziny domyślnie uwzględnia', () => {
        const result = splitLubricantConnections(
            [
                { dn: 800, connections: 2 },
                { dn: 800, connections: 1, sealTypeId: 'brak' },
                { dn: 800, connections: 3, sealTypeId: 'SDV' },
                { dn: 800, connections: 4, sealTypeId: 'NEW_FAMILY' }
            ],
            { SDV: false }
        );

        expect(result.counted).toEqual([
            { dn: 800, connections: 2 },
            { dn: 800, connections: 4, sealTypeId: 'NEW_FAMILY' }
        ]);
        expect(result.excluded.map(({ sealTypeId, reason }) => ({ sealTypeId, reason }))).toEqual([
            { sealTypeId: 'brak', reason: 'BRAK_USZCZELKI' },
            { sealTypeId: 'SDV', reason: 'POLITYKA_CENNIKA' }
        ]);
    });
});
