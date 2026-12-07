import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

describe('historia snapshotu środka w ofertach rur', () => {
    function loadSnapshotHelpers() {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/rury/offerLubricant.js'),
            'utf8'
        );
        const restore = source
            .match(/export function restore\(value\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export function restore', 'function restore');
        const snapshotForSave = source
            .match(/export async function snapshotForSave\(items\) \{[\s\S]*?\n}/)?.[0]
            ?.replace('export async function snapshotForSave', 'async function snapshotForSave');
        if (!restore || !snapshotForSave)
            throw new Error('Nie znaleziono helperów snapshotu środka');

        const context = {
            requestSequence: 0,
            snapshot: {},
            enabled: false,
            structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value)),
            showSnapshot: () => undefined,
            renderOfferTotals: () => undefined,
            module: { exports: {} as Record<string, unknown> }
        };
        vm.runInNewContext(
            `${restore}\n${snapshotForSave}\nmodule.exports = { restore, snapshotForSave, state: () => ({ snapshot, enabled }) };`,
            context
        );
        return context.module.exports as {
            restore: (value: unknown) => void;
            snapshotForSave: (items: unknown[]) => Promise<unknown>;
            state: () => { snapshot: unknown; enabled: boolean };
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
});
