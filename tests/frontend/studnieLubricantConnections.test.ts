import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

describe('połączenia środka poślizgowego w studniach', () => {
    function loadBuilder(): (wells: unknown[], products: unknown[]) => unknown[] {
        const file = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
            'utf8'
        );
        const builder = file
            .match(/export function buildStudnieLubricantConnections[\s\S]*?\n}/)?.[0]
            ?.replace(
                'export function buildStudnieLubricantConnections',
                'function buildStudnieLubricantConnections'
            );
        const resolver = file.match(/function resolveSealTypeId\([\s\S]*?\n}/)?.[0];
        if (!builder || !resolver) throw new Error('Nie znaleziono buildera połączeń studni');
        const context = { module: { exports: {} as Record<string, unknown> } };
        vm.runInNewContext(
            `${resolver}\n${builder}\nmodule.exports = { buildStudnieLubricantConnections };`,
            context
        );
        return (
            context.module.exports as {
                buildStudnieLubricantConnections: (w: unknown[], p: unknown[]) => unknown[];
            }
        ).buildStudnieLubricantConnections;
    }

    test('zbiera ilości uszczelek z każdej studni według DN i rodzaju', () => {
        const buildConnections = loadBuilder();
        const result = buildConnections(
            [
                {
                    config: [
                        { productId: 'gsg-1000', quantity: 2 },
                        { productId: 'ring', quantity: 1 }
                    ]
                },
                {
                    config: [
                        { productId: 'sdv-1000', quantity: 3 },
                        { productId: 'gsg-1200', quantity: 1 }
                    ]
                }
            ],
            [
                { id: 'gsg-1000', componentType: 'uszczelka', dn: 1000, sealTypeId: 'GSG' },
                { id: 'sdv-1000', componentType: 'uszczelka', dn: 1000, sealTypeId: 'SDV' },
                { id: 'gsg-1200', componentType: 'uszczelka', dn: 1200, sealTypeId: 'GSG' },
                { id: 'ring', componentType: 'krag', dn: 1000, sealTypeId: null }
            ]
        );

        expect(result).toEqual([
            { dn: 1000, connections: 2, sealTypeId: 'GSG' },
            { dn: 1000, connections: 3, sealTypeId: 'SDV' },
            { dn: 1200, connections: 1, sealTypeId: 'GSG' }
        ]);
    });

    test('ignoruje brakujące produkty i niepoprawne ilości', () => {
        const buildConnections = loadBuilder();
        expect(
            buildConnections(
                [
                    {
                        config: [
                            { productId: 'missing', quantity: 2 },
                            { productId: 'gasket', quantity: 0 }
                        ]
                    }
                ],
                [{ id: 'gasket', componentType: 'uszczelka', dn: 1000, sealTypeId: 'GSG' }]
            )
        ).toEqual([]);
    });

    test('rozpoznaje rodzaj uszczelki w starszym katalogu bez sealTypeId', () => {
        expect(
            loadBuilder()(
                [{ config: [{ productId: 'legacy-sdv-po', quantity: 1 }] }],
                [
                    {
                        id: 'legacy-sdv-po',
                        name: 'Uszczelka SDV z pierścieniem odciążającym',
                        componentType: 'uszczelka',
                        dn: 1000
                    }
                ]
            )
        ).toEqual([{ dn: 1000, connections: 1, sealTypeId: 'SDV_PO' }]);
    });
});
