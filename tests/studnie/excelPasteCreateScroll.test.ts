import fs from 'fs';
import path from 'path';
import vm from 'vm';

describe('excel paste-create scroll preservation', () => {
    function runPaste(parserResult: unknown[]) {
        const container = { scrollTop: 240, scrollHeight: 5000 };
        const context: any = {
            wells: [],
            _excelActiveTab: '1000',
            _excelMaxTransitions: {},
            _excelUndoStack: [],
            document: {
                getElementById: (id: string) => (id === 'excel-table-container' ? container : null)
            },
            window: {},
            _excelParsePasteData: () => parserResult,
            _excelSyncAutoManualUI: () => {},
            _excelSaveUndoSnapshot: () => {},
            createNewWell: (name: string, dn: number) => ({
                id: name,
                name,
                dn,
                config: [],
                przejscia: []
            }),
            _excelDefaultManual: () => {},
            _excelAutoSetWlaz: () => {},
            _excelWellMatchesTab: (well: { dn: number }, tab: string) =>
                String(well.dn) === String(tab),
            _excelGetMaxTransitions: () => 1,
            _excelRenderTabs: () => {},
            _excelRenderTable: () => {},
            _excelUpdateWellCount: () => {},
            _excelDebouncedRefresh: () => {},
            _excelRebuildWellIndex: () => {},
            _excelInvalidateFilteredIndexes: () => {},
            _excelMarkDirty: () => {},
            showToast: () => {}
        };
        vm.createContext(context);
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/excelTableManager.js'),
            'utf8'
        );
        vm.runInContext(source, context);
        vm.runInContext(
            "_excelPasteCreateWells(Array.from({length: 101}, (_, i) => 'S' + (i + 1)).join('\\n'))",
            context
        );

        return { container, wells: context.wells };
    }

    test('plain list of new well names does not jump to the bottom', () => {
        const { container, wells } = runPaste([]);

        expect(wells).toHaveLength(101);
        expect(container.scrollTop).toBe(240);
    });

    test('parsed list of new wells does not jump to the bottom', () => {
        const rows = Array.from({ length: 101 }, (_, i) => ({ name: `S${i + 1}`, dn: 1000 }));
        const { container, wells } = runPaste(rows);

        expect(wells).toHaveLength(101);
        expect(container.scrollTop).toBe(240);
    });
});
