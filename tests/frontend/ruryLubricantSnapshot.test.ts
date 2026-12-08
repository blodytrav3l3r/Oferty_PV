import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

describe('historia snapshotu środka w ofertach rur', () => {
    test('pokazuje zbiorczą kalkulację środka bez rozbicia na średnice', () => {
        const partial = fs.readFileSync(
            path.join(__dirname, '../../public/partials/rury/step3-offer-summary.html'),
            'utf8'
        );
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );

        expect(partial).toContain('id="rury-lubricant-breakdown"');
        expect(source).toContain('function renderLubricantBreakdown(');
        expect(source).toContain('Zużycie (kg)');
        expect(source).toContain('Ilość wiaderek');
        expect(source).toContain('Połączenia');
        expect(source).toContain('Cena</th>');
        expect(source).not.toContain('kg / połączenie');
        expect(source).not.toContain('Średnica</th>');
    });

    test('wybór Tak/Nie pokazuje kwotę z cennika i ilość pod nią bez ręcznej korekty', () => {
        const html = fs.readFileSync(
            path.join(__dirname, '../../public/partials/rury/summary-bar.html'),
            'utf8'
        );
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );
        const showSnapshot = source.match(/function showSnapshot\(\) \{[\s\S]*?\n\}/)?.[0];

        expect(html).toContain('id="rury-lubricant-disabled"');
        expect(html).toContain('id="rury-lubricant-enabled"');
        expect(html).toMatch(/id="rury-lubricant-disabled"[\s\S]*?type="radio"/);
        expect(html).not.toContain('id="rury-lubricant-quantity"');
        expect(html).toContain('data-rury-lubricant-price');
        expect(html).toContain('data-rury-lubricant-quantity');
        expect(showSnapshot).toContain('data-rury-lubricant-price');
        expect(showSnapshot).toContain('data-rury-lubricant-quantity');
        expect(showSnapshot).toContain("toLocaleString('pl-PL'");
    });

    test('wydruk oferty pokazuje ilość środka poślizgowego w kilogramach', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerExports.js'),
            'utf8'
        );

        expect(source).toContain(
            'Środek poślizgowy — ilość: ${Number(lubricantSnapshot.quantityKg) || 0} kg'
        );
    });

    function loadSnapshotHelpers() {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );
        const restore = source
            .match(/export function restore\(value\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export function restore', 'function restore');
        const snapshotForSave = source
            .match(/export async function snapshotForSave\(items[^)]*\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export async function snapshotForSave', 'async function snapshotForSave');
        if (!restore || !snapshotForSave)
            throw new Error('Nie znaleziono helperów snapshotu środka');

        const calculationCalls: Array<{ items: unknown[]; manualQuantityKg: number }> = [];
        const context = {
            requestSequence: 0,
            snapshot: {},
            enabled: false,
            calculationCalls,
            structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value)),
            showSnapshot: () => undefined,
            renderOfferTotals: () => undefined,
            requestCalculation: async (items: unknown[], manualQuantityKg: number) => {
                calculationCalls.push({ items, manualQuantityKg });
                return {
                    calculation: {
                        rawKg: 1.2,
                        packageKg: 5,
                        packageCount: manualQuantityKg / 5,
                        quantityKg: manualQuantityKg,
                        priceNetto: manualQuantityKg * 45,
                        manualOverride: true,
                        adminApproved: false,
                        rates: [],
                        warnings: []
                    },
                    connections: items,
                    version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
                };
            },
            toSnapshot: (result: { calculation: Record<string, unknown> }) => ({
                enabled: true,
                ...result.calculation
            }),
            module: { exports: {} as Record<string, unknown> }
        };
        vm.runInNewContext(
            `${restore}\n${snapshotForSave}\nmodule.exports = { restore, snapshotForSave, state: () => ({ snapshot, enabled }), calculationCalls };`,
            context
        );
        return context.module.exports as {
            restore: (value: unknown) => void;
            snapshotForSave: (items: unknown[], packageCount?: number) => Promise<unknown>;
            state: () => { snapshot: unknown; enabled: boolean };
            calculationCalls: Array<{ items: unknown[]; manualQuantityKg: number }>;
        };
    }

    test('odtwarza i zapisuje historię także dla wyłączonej pozycji', async () => {
        const helpers = loadSnapshotHelpers();
        const previousSnapshot = {
            enabled: true,
            version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) },
            quantityKg: 5
        };
        const disabledSnapshot = { enabled: false, previousSnapshot };

        helpers.restore(disabledSnapshot);

        expect(helpers.state()).toEqual({ snapshot: disabledSnapshot, enabled: false });
        expect(await helpers.snapshotForSave([])).toEqual(disabledSnapshot);
    });

    test('zapis zamówienia przyjmuje wybraną liczbę wiaderek bez zmiany snapshotu oferty', async () => {
        const helpers = loadSnapshotHelpers();
        const offerSnapshot = {
            enabled: true,
            rawKg: 1.2,
            packageKg: 5,
            packageCount: 1,
            quantityKg: 5,
            priceNetto: 225,
            manualOverride: false,
            version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
        };
        const orderItems = [{ uid: 'rur-1' }];
        helpers.restore(offerSnapshot);

        const orderSnapshot = (await helpers.snapshotForSave(orderItems, 3)) as {
            packageCount: number;
            quantityKg: number;
            priceNetto: number;
        };

        expect(orderSnapshot).toMatchObject({ packageCount: 3, quantityKg: 15, priceNetto: 675 });
        expect(helpers.calculationCalls).toEqual([{ items: orderItems, manualQuantityKg: 15 }]);
        expect(helpers.state()).toEqual({ snapshot: offerSnapshot, enabled: true });
    });

    test('tworzenie zamówienia przekazuje liczbę wiaderek z tabeli Zamów do snapshotu', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/orderCrud.js'),
            'utf8'
        );

        expect(source).toContain("document.getElementById('offer-summary-lubricant-packages')");
        expect(source).toContain('lubricantPackageCount,');
        expect(source).toMatch(
            /snapshotForSave\(\s*snapshotItems,\s*window\.pendingOrderCreationData\.lubricantPackageCount\s*\)/
        );
    });
});
