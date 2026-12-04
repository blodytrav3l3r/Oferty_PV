// @ts-nocheck
import fs from 'fs';
import path from 'path';
import vm from 'vm';

describe('Excel virtual copy event', () => {
    test('Ctrl+A kopiuj wszystkie 10 000 wierszy mimo starszego listenera', () => {
        const listeners = [];
        const cells = Array.from({ length: 34 }, () => ({
            classList: { add: () => {} },
            querySelector: () => null
        }));
        const row = {
            getAttribute: (name) => (name === 'data-widx' ? '0' : null),
            children: cells,
            querySelectorAll: () => cells
        };
        const tbody = { querySelectorAll: () => [row] };
        const document = {
            activeElement: null,
            addEventListener: (type, listener, options) => {
                listeners.push({
                    type,
                    listener,
                    capture: options === true || Boolean(options && options.capture)
                });
            },
            getElementById: (id) => (id === 'excel-table-overlay' ? {} : null),
            querySelector: (selector) =>
                selector === '#excel-table-container tbody' ? tbody : null,
            querySelectorAll: (selector) =>
                selector === '#excel-table-container tbody tr[data-widx]' ? [row] : []
        };
        const context = {
            document,
            location: { search: '' },
            localStorage: { getItem: () => null },
            _excelActiveTab: '1000',
            _excelMaxTransitions: { '1000': 1 },
            _excelSelectedCells: [],
            _excelSelectedCols: [],
            _excelHiddenColumnIds: [],
            _excelRowSelectStates: {},
            _excelColWidths: {},
            _excelVirtualFiltered: null,
            _excelVirtualTotal: 0,
            wells: Array.from({ length: 10000 }, (_, i) => ({
                id: 'well-' + i,
                name: 'Ss' + i,
                numer: 'Ss' + i,
                dn: '1000',
                rzednaWlazu: 10 + i,
                rzednaDna: 5 + i,
                config: [],
                przejscia: []
            })),
            studnieProducts: [],
            DN_COLORS: { '1000': { border: '#3b82f6' }, styczne: { border: '#ec4899' } },
            LAYERS_EXCEL: {
                STICKY_COLUMN: 5,
                STICKY_HEADER_TH: 20,
                RESIZE_HANDLE: 30,
                TOAST: 5000
            },
            LAYERS: { TOAST: 5000 },
            KINETA_OPTIONS: [],
            console,
            logger: { warn() {}, error() {} },
            window: null
        };
        context.window = context;
        vm.createContext(context);

        const base = path.join(__dirname, '../../public/js/studnie');
        for (const file of [
            'excelState.js',
            'excelHelpers.js',
            'excelReductionColumns.js',
            'excelColumns.js',
            'excelCopyPaste.js',
            'excelVirtual.js'
        ]) {
            vm.runInContext(fs.readFileSync(path.join(base, file), 'utf8'), context);
        }
        vm.runInContext(
            '_excelVirtualEnabled = true; _excelVirtualBuildFiltered(); _excelVirtualLogicalCols = Array.from({length: 34}, function(_, i) { return "c" + i; }); document.addEventListener("copy", _excelHandleCopy);',
            context
        );

        const keydown = {
            ctrlKey: true,
            shiftKey: false,
            altKey: false,
            key: 'a',
            preventDefault() {}
        };
        listeners
            .filter((entry) => entry.type === 'keydown' && entry.capture)
            .forEach((entry) => entry.listener(keydown));

        let clipboardText = '';
        const writes = [];
        const copyEvent = {
            clipboardData: {
                setData: (_type, value) => {
                    clipboardText = value;
                    writes.push(value);
                }
            },
            preventDefault() {},
            stopImmediatePropagation() {
                propagationStopped = true;
            }
        };
        let propagationStopped = false;
        listeners
            .filter((entry) => entry.type === 'copy')
            .sort((a, b) => Number(b.capture) - Number(a.capture))
            .forEach((entry) => {
                if (!propagationStopped) entry.listener(copyEvent);
            });

        expect(writes[0].trimEnd().split('\n')).toHaveLength(10000);
        const copiedRows = clipboardText.trimEnd().split('\n');
        expect(copiedRows).toHaveLength(10000);
        expect(copiedRows[0].split('\t')[0]).toBe('10');
        expect(copiedRows[9999].split('\t')[0]).toBe('10009');
        expect(copiedRows[0]).not.toContain('Ss0');

        vm.runInContext('_excelVirtualTotal = 2; _excelVirtualFiltered = [0, 1];', context);
        listeners
            .filter((entry) => entry.type === 'keydown' && entry.capture)
            .forEach((entry) => entry.listener(keydown));
        expect(
            vm.runInContext(
                '_excelSelectedCells.length === 52 && _excelSelectedCells.every(function(cell) { return cell.colIdx >= 4; })',
                context
            )
        ).toBe(true);
    });
});
