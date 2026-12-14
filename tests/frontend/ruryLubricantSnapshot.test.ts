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
        const getSnapshot = source
            .match(/export function getSnapshot\(\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export function getSnapshot', 'function getSnapshot');
        const snapshotForSave = source
            .match(/export async function snapshotForSave\(items[^)]*\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export async function snapshotForSave', 'async function snapshotForSave');
        const snapshotForOrder = source
            .match(/export async function snapshotForOrder\(offerSnapshot,[\s\S]*?\n}/)?.[0]
            ?.replace('export async function snapshotForOrder', 'async function snapshotForOrder');
        const calculateOrderPreview = source
            .match(/export async function calculateOrderPreview\(offerSnapshot,[\s\S]*?\n}/)?.[0]
            ?.replace(
                'export async function calculateOrderPreview',
                'async function calculateOrderPreview'
            );
        if (
            !restore ||
            !snapshotForSave ||
            !snapshotForOrder ||
            !getSnapshot ||
            !calculateOrderPreview
        )
            throw new Error('Nie znaleziono helperów snapshotu środka');

        const calculationCalls: Array<{
            items: unknown[];
            manualQuantityKg?: number;
            options?: unknown;
        }> = [];
        const context = {
            requestSequence: 0,
            snapshot: {},
            enabled: false,
            EMPTY_SNAPSHOT: { enabled: false, packageCount: 0, quantityKg: 0, packageKg: 5 },
            calculationCalls,
            structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value)),
            showSnapshot: () => undefined,
            renderOfferTotals: () => undefined,
            requestCalculation: async (
                items: unknown[],
                manualQuantityKg?: number,
                options?: unknown
            ) => {
                calculationCalls.push({ items, manualQuantityKg, options });
                return {
                    calculation: {
                        rawKg: 6.1,
                        packageKg: 5,
                        packageCount: 2,
                        quantityKg: 10,
                        priceNetto: 450,
                        manualOverride: false,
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
            `${restore}\n${getSnapshot}\n${snapshotForSave}\n${calculateOrderPreview}\n${snapshotForOrder}\nmodule.exports = { restore, getSnapshot, snapshotForSave, snapshotForOrder, state: () => ({ snapshot, enabled }), calculationCalls };`,
            context
        );
        return context.module.exports as {
            restore: (value: unknown) => void;
            getSnapshot: () => unknown;
            snapshotForSave: (items: unknown[], packageCount?: number) => Promise<unknown>;
            snapshotForOrder: (
                offerSnapshot: unknown,
                items: unknown[],
                packageCount?: number
            ) => Promise<{ originalSnapshot: unknown; orderSnapshot: unknown }>;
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

    test('zapis zamówienia automatycznie przelicza wiaderka bez zmiany snapshotu oferty', async () => {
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
        const orderItems = [{ uid: 'rur-1', orderedQuantity: 3 }];
        helpers.restore(offerSnapshot);

        const { originalSnapshot, orderSnapshot } = (await helpers.snapshotForOrder(
            offerSnapshot,
            orderItems
        )) as {
            originalSnapshot: unknown;
            orderSnapshot: {
                packageCount: number;
                quantityKg: number;
                priceNetto: number;
            };
        };

        expect(originalSnapshot).toEqual(offerSnapshot);
        expect(orderSnapshot).toMatchObject({ packageCount: 2, quantityKg: 10, priceNetto: 450 });
        expect(helpers.calculationCalls).toEqual([
            {
                items: orderItems,
                manualQuantityKg: undefined,
                options: {
                    sourceSnapshot: offerSnapshot,
                    useOrderQuantities: true,
                    ignoreManualOverride: true
                }
            }
        ]);
        expect(helpers.state()).toEqual({ snapshot: offerSnapshot, enabled: true });
    });

    test('pozycja środka w zamówieniu odzwierciedla ofertę, a ilość wiaderek jest tylko do odczytu', () => {
        const summary = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerSummaryTab.js'),
            'utf8'
        );
        const orderCrud = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/orderCrud.js'),
            'utf8'
        );

        expect(summary).toContain('class="offer-summary-lubricant-checkbox"');
        expect(summary).toMatch(/id="offer-summary-lubricant-packages"[^>]*readonly/);
        expect(orderCrud).not.toContain('lubricantPackageCount');
    });

    test('przelicza zamówienie rur z orderedQuantity i stawką z wersji oferty', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );

        expect(source).toMatch(/function connectionInput\(items, useOrderQuantities = false\)/);
        expect(source).toMatch(/useOrderQuantities\s*\|\|\s*window\.orderEditMode/);
        expect(source).toMatch(/calculateOrderPreview\(offerSnapshot, items\)/);
        expect(source).toMatch(/snapshotForOrder\(offerSnapshot, items\)/);
    });

    test('wylicza połączenia rur z ilości wybranej do zamówienia', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );
        const connectionInput = source.match(
            /function connectionInput\(items, useOrderQuantities = false\) \{[\s\S]*?\n\}/
        )?.[0];
        if (!connectionInput) throw new Error('Nie znaleziono helpera połączeń rur');
        const context = {
            window: { orderEditMode: false },
            getRuryProductById: () => ({ category: 'Rury' }),
            getProductDiameter: () => 1000,
            module: { exports: {} as Record<string, unknown> }
        };
        vm.runInNewContext(`${connectionInput}\nmodule.exports = connectionInput;`, context);
        const calculateConnections = context.module.exports as unknown as (
            items: Array<Record<string, unknown>>,
            useOrderQuantities?: boolean
        ) => Array<{ dn: string; connections: number }>;
        const items = [{ productId: 'pipe', quantity: 12, orderedQuantity: 3 }];

        expect(calculateConnections(items, true)).toEqual([{ dn: '1000', connections: 3 }]);
        expect(calculateConnections(items, false)).toEqual([{ dn: '1000', connections: 12 }]);
    });

    test('nie przenosi starego włączonego stanu do zamówienia z wyłączonej oferty', async () => {
        const helpers = loadSnapshotHelpers();
        const previousSnapshot = {
            enabled: true,
            rawKg: 1.2,
            packageKg: 5,
            quantityKg: 5,
            packageCount: 1,
            priceNetto: 225,
            manualOverride: false,
            adminApproved: false,
            connections: [],
            rates: [],
            version: { id: 'l-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
        };
        const disabledOfferSnapshot = {
            enabled: false,
            rawKg: 0,
            packageKg: 5,
            quantityKg: 0,
            packageCount: 0,
            priceNetto: 0,
            manualOverride: false,
            adminApproved: false,
            connections: [],
            rates: [],
            version: null,
            previousSnapshot
        };
        helpers.restore(previousSnapshot);

        const result = await helpers.snapshotForOrder(disabledOfferSnapshot, [{ uid: 'rur-1' }], 3);

        expect(result.originalSnapshot).toEqual(disabledOfferSnapshot);
        expect(result.orderSnapshot).toEqual(disabledOfferSnapshot);
        expect(helpers.calculationCalls).toEqual([]);
        expect(helpers.state().enabled).toBe(false);
    });

    test('tworzenie zamówienia przekazuje liczbę wiaderek z tabeli Zamów do snapshotu', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/orderCrud.js'),
            'utf8'
        );

        expect(source).not.toContain('lubricantPackageCount');
        expect(source).toMatch(/getOfferRuryById\(offer\.id\)\s*\|\|\s*offer/);
        expect(source).toMatch(/snapshotForOrder\(\s*savedOffer\?\.lubricant,/);
    });
});
