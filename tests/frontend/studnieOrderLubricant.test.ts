import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { lubricantOfferSnapshotSchema } from '../../src/validators/lubricantOfferSchemas';

interface OrderLubricantApi {
    buildOrderLubricantSnapshotFromCalculation: (result: any) => any;
    sumOrderNettoWithLubricant: (base: number, snapshot: any) => number;
}

function loadApi(): OrderLubricantApi {
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/studnie/orderCrud.js'),
        'utf8'
    );
    const build = source.match(
        /function buildOrderLubricantSnapshotFromCalculation\(result\) \{[\s\S]*?\n\}/
    )?.[0];
    const sum = source.match(
        /function sumOrderNettoWithLubricant\(baseNetto, lubricantSnapshot\) \{[\s\S]*?\n\}/
    )?.[0];
    if (!build || !sum) throw new Error('Nie znaleziono helperów snapshotu środka dla zamówienia');
    const context = {
        _moneyRoundOrder: (value: number) => Math.round((value + Number.EPSILON) * 100) / 100,
        module: { exports: {} as Record<string, unknown> }
    };
    vm.runInNewContext(
        `${build}\n${sum}\nmodule.exports = { buildOrderLubricantSnapshotFromCalculation, sumOrderNettoWithLubricant };`,
        context
    );
    return context.module.exports as unknown as OrderLubricantApi;
}

describe('snapshot środka poślizgowego w zamówieniu studni', () => {
    test('ujawnia przyczynę odrzucenia zapisu przez serwer', async () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/orderHelpers.js'),
            'utf8'
        );
        const save = source.match(
            /async function putSingleOrderStudnie\(order\) \{[\s\S]*?\n\}/
        )?.[0];
        if (!save) throw new Error('Nie znaleziono zapisu zamówienia');
        const errors: string[] = [];
        const context = {
            ordersStudnie: [],
            prepareStudnieOrderPositions: (orders: unknown[]) => orders,
            hasStableStudniePositionIds: () => true,
            authHeaders: () => ({}),
            getOrderBaseUpdatedAt: () => undefined,
            measureSingleOrderPayload: () => {},
            fetch: async () => ({
                ok: false,
                status: 400,
                json: async () => ({ error: 'Nieprawidłowy środek poślizgowy' })
            }),
            logger: {
                error: (_scope: string, _message: string, error: Error) =>
                    errors.push(error.message)
            },
            showToast: () => {},
            module: { exports: {} as { save?: (order: object) => Promise<boolean> } }
        };
        vm.runInNewContext(`${save}\nmodule.exports.save = putSingleOrderStudnie;`, context);
        expect(await context.module.exports.save!({ id: 'order-1' })).toBe(false);
        expect(errors).toEqual(['Nieprawidłowy środek poślizgowy']);
    });

    test('utrwala wersję cennika, ilość ręczną i połączenia dla wybranych studni', () => {
        const api = loadApi();
        const response = {
            productIndex: 'Y-S-ADHP',
            version: { id: 'lubricant-1', version: 'L1', sha256: 'a'.repeat(64) },
            connections: [
                { dn: 1000, connections: 2, sealTypeId: 'GSG' },
                { dn: 1200, connections: 1, sealTypeId: 'NBR' }
            ],
            calculation: {
                rawKg: 0.9,
                quantityKg: 5,
                packageKg: 5,
                packageCount: 1,
                priceNetto: 225,
                manualOverride: true,
                adminApproved: false,
                rates: [
                    {
                        dn: '1000',
                        connections: 2,
                        kgPerConnection: 0.2,
                        rawKg: 0.4,
                        source: 'TABLE'
                    }
                ]
            }
        };

        expect(api.buildOrderLubricantSnapshotFromCalculation(response)).toEqual({
            enabled: true,
            rawKg: 0.9,
            quantityKg: 5,
            packageKg: 5,
            packageCount: 1,
            priceNetto: 225,
            manualOverride: true,
            adminApproved: false,
            connections: response.connections,
            rates: response.calculation.rates,
            version: response.version
        });
        expect(
            lubricantOfferSnapshotSchema.safeParse(
                api.buildOrderLubricantSnapshotFromCalculation(response)
            ).success
        ).toBe(true);
    });

    test('dolicza pozycję raz i nie dolicza wyłączonego snapshotu', () => {
        const api = loadApi();
        expect(api.sumOrderNettoWithLubricant(100.1, { enabled: true, priceNetto: 225 })).toBe(
            325.1
        );
        expect(api.sumOrderNettoWithLubricant(100.1, { enabled: false, priceNetto: 225 })).toBe(
            100.1
        );
    });

    test('wiersz środka odzwierciedla wybór w ofercie i pokazuje przeliczone wiaderka', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerSummaryTable.js'),
            'utf8'
        );
        const orderCrud = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/orderCrud.js'),
            'utf8'
        );

        expect(source).toContain('class="studnie-lubricant-order-checkbox"');
        expect(source).toContain('disabled checked');
        expect(orderCrud).toContain('String(preview.packageCount || 0)');
    });

    test('zamówienie przelicza ilość dla wybranych studni automatycznie', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/orderCrud.js'),
            'utf8'
        );

        expect(source).toMatch(
            /calculateOrderLubricantSnapshot\(\s*offer\.lubricant,\s*selectedWellsCopy\s*\)/
        );
        expect(source).not.toContain('manualQuantityKg: sourceSnapshot.quantityKg');
    });
});
