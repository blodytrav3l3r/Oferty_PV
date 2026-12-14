import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

describe('połączenia środka poślizgowego w rurach', () => {
    function loadBuilder(isOrder = false): (items: unknown[]) => unknown[] {
        const source = fs
            .readFileSync(path.join(__dirname, '../../public/js/rury/offerLubricant.js'), 'utf8')
            .match(/function connectionInput\(items[^)]*\) \{[\s\S]*?\n\}/)?.[0];
        if (!source) throw new Error('Nie znaleziono buildera połączeń rur');

        const context = {
            window: { orderEditMode: isOrder },
            getRuryProductById: (id: string) => ({
                category: id === 'other' ? 'Zabezpieczenie transportu' : 'Rury Żelbetowe'
            }),
            getProductDiameter: (id: string) => ({ pipe1000: 1000, pipe1200: 1200 })[id] ?? null,
            module: { exports: {} as Record<string, unknown> }
        };
        vm.runInNewContext(`${source}\nmodule.exports = { connectionInput };`, context);
        return (context.module.exports as { connectionInput: (items: unknown[]) => unknown[] })
            .connectionInput;
    }

    test('liczy każdą rurę jako jedno połączenie według DN', () => {
        const buildConnections = loadBuilder();
        expect(
            buildConnections([
                { productId: 'pipe1000', quantity: 2 },
                { productId: 'pipe1000', quantity: 1 },
                { productId: 'pipe1200', quantity: 4 },
                { productId: 'other', quantity: 50 }
            ])
        ).toEqual([
            { dn: '1000', connections: 3 },
            { dn: '1200', connections: 4 }
        ]);
    });

    test('w częściowym zamówieniu liczy orderedQuantity zamiast ilości oferty', () => {
        expect(
            loadBuilder(true)([{ productId: 'pipe1000', quantity: 8, orderedQuantity: 3 }])
        ).toEqual([{ dn: '1000', connections: 3 }]);
    });

    test('odrzuca rurę bez DN zamiast pominąć jej zużycie', () => {
        expect(() => loadBuilder()([{ productId: 'pipeMissingDn', quantity: 1 }])).toThrow(
            'Nie można ustalić DN'
        );
    });
});
