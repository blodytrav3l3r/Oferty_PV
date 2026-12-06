import fs from 'fs';
import path from 'path';
import vm from 'vm';

describe('excel patch undo — B+ fuzz oracle', () => {
    let ctx: any;
    beforeAll(() => {
        const base = path.join(__dirname, '../../public/js/studnie');
        const context: any = {
            wells: [],
            currentWellIndex: 0,
            _excelActiveTab: '1000',
            _excelMaxTransitions: { '1000': 1 },
            _excelUndoStack: [],
            _excelRedoStack: [],
            _EXCEL_UNDO_LIMIT: 50,
            _excelWellIndexById: new Map(),
            structuredClone:
                global.structuredClone || ((value: any) => JSON.parse(JSON.stringify(value))),
            _excelMarkDirty: () => {},
            _excelRenderTable: () => {},
            _excelRebuildWellIndex: () => {},
            _excelSnapshotLockedWells: () => ({}),
            _excelRestoreLockedWells: () => {},
            _excelDebouncedRefresh: () => {},
            showToast: () => {},
            console,
            logger: { warn() {}, error() {} },
            document: {
                getElementById: () => null,
                addEventListener: () => {},
                querySelector: () => null,
                querySelectorAll: () => [],
                createElement: () => ({})
            },
            window: null as any,
            localStorage: { getItem: () => null },
            location: { search: '' }
        };
        context.window = context;
        vm.createContext(context);
        for (const f of ['excelState.js', 'excelUndo.js', 'excelTableManager.js']) {
            const code = fs.readFileSync(path.join(base, f), 'utf8');
            try {
                vm.runInContext(code, context);
            } catch {}
        }
        ctx = context;
        // ensure wells global
        ctx.wells = [
            { id: 'well-0', name: 'Ss0', dn: '1000', config: [], rzednaWlazu: 10, rzednaDna: 5 },
            { id: 'well-1', name: 'Ss1', dn: '1000', config: [], rzednaWlazu: 11, rzednaDna: 6 }
        ];
        if (ctx._excelBuildWellIndex) ctx._excelBuildWellIndex();
    });

    test('cell-edit patch undo/redo vs full snapshot', () => {
        for (let i = 0; i < 100; i++) {
            const wIdx = i % 2;
            const well = ctx.wells[wIdx];
            const before = well.name;
            const after = 'Ss' + wIdx + '-edit-' + i;
            // save cell-edit patch
            ctx._excelSaveCellPatch(well.id, 'name', before, after);
            // apply edit
            well.name = after;
            expect(well.name).toBe(after);
            // undo should restore before
            ctx._excelUndo();
            expect(well.name).toBe(before);
            // redo should reapply after
            ctx._excelRedo();
            expect(well.name).toBe(after);
            // cleanup for next iter: undo to before for determinism
            ctx._excelUndo();
            expect(well.name).toBe(before);
            // clear stacks for next
            ctx._excelUndoStack.length = 0;
            ctx._excelRedoStack.length = 0;
        }
    });

    test('batch patch undo/redo', () => {
        const w0Before = ctx.wells[0].name;
        const w1Before = ctx.wells[1].name;
        const changes = [
            { wellId: 'well-0', path: 'name', before: w0Before, after: 'batch0' },
            { wellId: 'well-1', path: 'name', before: w1Before, after: 'batch1' }
        ];
        ctx._excelSaveBatchPatch(changes);
        ctx.wells[0].name = 'batch0';
        ctx.wells[1].name = 'batch1';
        expect(ctx.wells[0].name).toBe('batch0');
        ctx._excelUndo();
        expect(ctx.wells[0].name).toBe(w0Before);
        expect(ctx.wells[1].name).toBe(w1Before);
        ctx._excelRedo();
        expect(ctx.wells[0].name).toBe('batch0');
        expect(ctx.wells[1].name).toBe('batch1');
    });

    test('large paste undo/redo stores only touched rows and appended wells', () => {
        ctx.wells = Array.from({ length: 10_000 }, (_, i) => ({
            id: 'bulk-' + i,
            name: 'S' + i,
            numer: 'S' + i,
            rzednaWlazu: 10,
            rzednaWlaczenia: 6,
            przejscia: [],
            config: []
        }));
        ctx._excelBuildWellIndex();
        const entry = ctx._excelSavePasteUndo([9998, 9999]);
        expect(entry.type).toBe('paste-batch');
        expect(entry.wells).toHaveLength(0);
        expect(entry.properties.length).toBeGreaterThan(0);
        expect(entry.data).toBeUndefined();
        expect(
            ctx._excelAppendUndoPropertySnapshot(
                'przejscia',
                [9999],
                { key: '1000', before: 1 },
                entry
            )
        ).toBe(true);
        ctx.wells[9998].rzednaWlazu = 0;
        ctx.wells[9999].rzednaWlaczenia = 0;
        ctx.wells[9999].przejscia = [{ rzednaWlaczenia: 0 }];
        vm.runInContext("_excelMaxTransitions['1000'] = 2", ctx);
        ctx.wells.push({ id: 'new-1', name: 'N1', rzednaWlazu: 0, config: [] });
        ctx._excelCompletePasteUndo(entry, ['new-1']);

        vm.runInContext('_excelPasteInProgress = true', ctx);
        ctx._excelUndo();
        ctx._excelRedo();
        expect(ctx.wells).toHaveLength(10_001);
        expect(ctx.wells[9998].rzednaWlazu).toBe(0);
        vm.runInContext('_excelPasteInProgress = false', ctx);

        ctx._excelUndo();
        expect(ctx.wells).toHaveLength(10_000);
        expect(ctx.wells[9998].rzednaWlazu).toBe(10);
        expect(ctx.wells[9999].rzednaWlaczenia).toBe(6);
        expect(ctx.wells[9999].przejscia).toEqual([]);
        expect(vm.runInContext("_excelMaxTransitions['1000']", ctx)).toBe(1);

        ctx._excelRedo();
        expect(ctx.wells).toHaveLength(10_001);
        expect(ctx.wells[9998].rzednaWlazu).toBe(0);
        expect(ctx.wells[9999].rzednaWlaczenia).toBe(0);
        expect(ctx.wells[9999].przejscia).toEqual([{ rzednaWlaczenia: 0 }]);
        expect(vm.runInContext("_excelMaxTransitions['1000']", ctx)).toBe(2);
        expect(ctx.wells[10_000].id).toBe('new-1');
        expect(vm.runInContext('_excelUndoStack.at(-1).type', ctx)).toBe('paste-batch');
    });

    test('single-column elevation paste snapshots only the touched property', () => {
        ctx.wells = Array.from({ length: 1_037 }, (_, i) => ({
            id: 'elevation-' + i,
            name: 'S' + i,
            rzednaWlazu: 10,
            rzednaDna: 5,
            config: [{ productId: 'ring', name: 'Large product metadata '.repeat(20) }]
        }));
        ctx._excelBuildWellIndex();

        const entry = ctx._excelSaveUndoSnapshot({
            pasteWellIndexes: ctx.wells.map((_: any, i: number) => i),
            pasteProperty: 'rzednaWlazu'
        });

        expect(entry.type).toBe('paste-batch');
        expect(entry.wells).toHaveLength(0);
        expect(entry.properties).toHaveLength(1_037);
        expect(entry.properties[0]).toMatchObject({ property: 'rzednaWlazu', before: 10 });

        ctx.wells.forEach((well: any) => {
            well.rzednaWlazu = 5;
        });
        ctx._excelUndo();
        expect(ctx.wells[0].rzednaWlazu).toBe(10);
        ctx._excelRedo();
        expect(ctx.wells[0].rzednaWlazu).toBe(5);
    });

    test('single-column name paste snapshots only the two name properties', () => {
        ctx.wells = Array.from({ length: 1_037 }, (_, i) => ({
            id: 'name-' + i,
            name: 'S' + i,
            numer: 'S' + i,
            config: [{ productId: 'ring', name: 'Large product metadata '.repeat(20) }]
        }));
        ctx._excelBuildWellIndex();

        const entry = ctx._excelSaveUndoSnapshot({
            pasteWellIndexes: ctx.wells.map((_: any, i: number) => i),
            pasteProperty: ['name', 'numer']
        });

        expect(entry.type).toBe('paste-batch');
        expect(entry.wells).toHaveLength(0);
        expect(entry.properties).toHaveLength(2_074);
        expect(entry.properties[0]).toMatchObject({ property: 'name', before: 'S0' });
        expect(entry.properties[1]).toMatchObject({ property: 'numer', before: 'S0' });

        ctx.wells.forEach((well: any, i: number) => {
            well.name = 'Renamed ' + i;
            well.numer = 'Renamed ' + i;
        });
        ctx._excelUndo();
        expect(ctx.wells[0].name).toBe('S0');
        expect(ctx.wells[1_036].numer).toBe('S1036');
        ctx._excelRedo();
        expect(ctx.wells[0].name).toBe('Renamed 0');
        expect(ctx.wells[1_036].numer).toBe('Renamed 1036');
    });

    test('single-column component paste snapshots compact model fields on a large offer', () => {
        ctx.wells = Array.from({ length: 1_037 }, (_, i) => ({
            id: 'component-' + i,
            name: 'S' + i,
            config: [{ productId: 'ring', quantity: 1 }],
            autoSelect: true,
            configSource: 'AUTO',
            autoLocked: false,
            unrelatedMetadata: 'x'.repeat(30_000)
        }));
        ctx._excelBuildWellIndex();

        const entry = ctx._excelSaveUndoSnapshot({
            pasteWellIndexes: ctx.wells.map((_: any, i: number) => i),
            pasteProperty: ['config', 'autoSelect', 'configSource', 'autoLocked']
        });

        expect(entry.type).toBe('paste-batch');
        expect(entry.wells).toHaveLength(0);
        expect(entry.properties).toHaveLength(4_148);
        expect(entry.properties[0]).toMatchObject({
            property: 'config',
            before: [{ productId: 'ring', quantity: 1 }]
        });
        expect(
            entry.properties.some((snapshot: any) => snapshot.property === 'unrelatedMetadata')
        ).toBe(false);

        ctx.wells.forEach((well: any) => {
            well.config = [{ productId: 'ring', quantity: 5 }];
            well.autoSelect = false;
            well.configSource = 'MANUAL';
            well.autoLocked = true;
        });
        ctx._excelUndo();
        expect(ctx.wells[0].config[0].quantity).toBe(1);
        expect(ctx.wells[1_036].autoLocked).toBe(false);
        ctx._excelRedo();
        expect(ctx.wells[0].config[0].quantity).toBe(5);
        expect(ctx.wells[1_036].configSource).toBe('MANUAL');
    });

    test('paste undo entries over the memory budget use a bounded marker instead of blocking paste', () => {
        ctx.wells = Array.from({ length: 1_000 }, (_, i) => ({
            id: 'large-' + i,
            config: [{ value: 'x'.repeat(25_000) }]
        }));
        ctx._excelBuildWellIndex();
        let cloneCount = 0;
        const originalClone = ctx.structuredClone;
        ctx.structuredClone = (value: any) => {
            cloneCount += 1;
            return originalClone(value);
        };

        const entry = ctx._excelSavePasteUndo(
            ctx.wells.map((_: any, i: number) => i),
            ['config']
        );
        ctx.structuredClone = originalClone;

        expect(entry.type).toBe('paste-batch');
        expect(entry.undoable).toBe(false);
        expect(entry.properties).toHaveLength(0);
        expect(cloneCount).toBe(0);
        expect(
            ctx._excelAppendUndoPropertySnapshot(
                'przejscia',
                [0],
                { key: '1000', before: 1 },
                entry
            )
        ).toBe(true);
        expect(vm.runInContext('_excelUndoStack[_excelUndoStack.length - 1]', ctx)).toBe(entry);
    });

    test('appending transition snapshots switches an oversized paste undo to a bounded marker', () => {
        ctx.wells = Array.from({ length: 1_000 }, (_, i) => ({
            id: 'transition-' + i,
            name: 'S' + i,
            przejscia: [{ data: 'x'.repeat(13_000) }]
        }));
        ctx._excelBuildWellIndex();
        const indexes = ctx.wells.map((_: any, i: number) => i);
        const entry = ctx._excelSavePasteUndo(indexes, ['name']);

        expect(entry.undoable).not.toBe(false);
        expect(ctx._excelAppendUndoPropertySnapshot('przejscia', indexes, null, entry)).toBe(true);

        const storedEntry = vm.runInContext('_excelUndoStack[_excelUndoStack.length - 1]', ctx);
        expect(storedEntry.undoable).toBe(false);
        expect(storedEntry.properties).toHaveLength(0);
    });
});
