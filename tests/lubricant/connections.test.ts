import {
    buildRuryLubricantConnections,
    buildStudnieLubricantConnections,
    lubricantConnectionsMatch
} from '../../src/services/lubricant/connections';

describe('połączenia środka wyliczane po stronie serwera', () => {
    it('liczy rury z identyfikatorów i kategorii przypiętego cennika', () => {
        const connections = buildRuryLubricantConnections(
            [
                { productId: 'RTB-0-10-25-K00', quantity: 2 },
                { productId: 'RTB-0-10-30-K00', quantity: 1 },
                { productId: 'ZT-1000', quantity: 20 }
            ],
            [
                { id: 'rury-v1:RTB-0-10-25-K00', category: 'Rury Betonowe' },
                { id: 'rury-v1:RTB-0-10-30-K00', category: 'Rury Betonowe' },
                { id: 'rury-v1:ZT-1000', category: 'Zabezpieczenie transportu' }
            ],
            'rury-v1'
        );

        expect(connections).toEqual([{ dn: 1000, connections: 3 }]);
    });

    it('liczy uszczelki ze wszystkich studni według DN i rodzaju z cennika', () => {
        const connections = buildStudnieLubricantConnections(
            [
                {
                    config: [
                        { productId: 'gsg', quantity: 2 },
                        { productId: 'ring', quantity: 1 }
                    ]
                },
                { config: [{ productId: 'nbr', quantity: 3 }] }
            ],
            [
                {
                    id: 'studnie-v1:gsg',
                    componentType: 'uszczelka',
                    name: 'GSG',
                    dn: '1000',
                    sealTypeId: null
                },
                {
                    id: 'studnie-v1:nbr',
                    componentType: 'uszczelka',
                    name: 'GSG z NBR',
                    dn: '1000',
                    sealTypeId: null
                },
                {
                    id: 'studnie-v1:ring',
                    componentType: 'krag',
                    name: 'Krąg',
                    dn: '1000',
                    sealTypeId: null
                }
            ],
            'studnie-v1'
        );

        expect(connections).toEqual([
            { dn: '1000', sealTypeId: 'GSG', connections: 2 },
            { dn: '1000', sealTypeId: 'NBR', connections: 3 }
        ]);
    });

    it('odrzuca snapshot, gdy klient podał mniej połączeń niż wynika z pozycji', () => {
        expect(
            lubricantConnectionsMatch(
                [{ dn: '1000', connections: 0 }],
                [{ dn: 1000, connections: 2 }]
            )
        ).toBe(false);
        expect(
            lubricantConnectionsMatch(
                [
                    { dn: '1000', connections: 1 },
                    { dn: 1000, connections: 1 }
                ],
                [{ dn: 1000, connections: 2 }]
            )
        ).toBe(true);
    });
});
