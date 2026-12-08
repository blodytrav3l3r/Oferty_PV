import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('wspólny edytor cennika środka poślizgowego', () => {
    const panel = read('public/js/shared/pricelistVersions.js');

    it('jest osobnym typem cennika w istniejącym railu wersji', () => {
        expect(panel).toContain("lubricant: 'L'");
        expect(panel).toContain("lubricant: 'Cennik środka poślizgowego'");
        expect(panel).toContain('labels[t]');
        expect(panel).toContain("'lubricant'");
    });

    it('renderuje edytowalne stawki i rodzaje uszczelek, a opakowanie pozostaje stałe 5 kg', () => {
        expect(panel).toContain('function renderLubricantEditor');
        expect(panel).toContain('availableSealTypes');
        expect(panel).toContain("String(id).toLowerCase() !== 'brak'");
        expect(panel).toContain('qualifyingSealTypes[id] !== false');
        expect(panel).toContain('Wielkość opakowania');
        expect(panel).toContain('packageKg: 5');
        expect(panel).toContain('pv-lubricant-price-per-kg');
        expect(panel).toContain('kgPerConnection');
    });

    it('oddziela średnice okrągłe od jajowych w cenniku', () => {
        expect(panel).toContain('Średnice okrągłe');
        expect(panel).toContain('Średnice jajowe');
        expect(panel).toContain('pv-lubricant-rates--round');
        expect(panel).toContain('pv-lubricant-rates--oval');
    });

    it('zawiera brakujące średnice rur, uszczelek studni i rur jajowych', () => {
        const seed = JSON.parse(read('data/seed_lubricant.json')) as {
            rates: Array<{ dn: string; kgPerConnection: number }>;
        };
        const expected = [
            { dn: '2200', kgPerConnection: 0.33 },
            { dn: '2500', kgPerConnection: 0.33 },
            { dn: '1200/1800', kgPerConnection: 0.67 }
        ];

        for (const rate of expected) {
            expect(seed.rates).toContainEqual(rate);
        }
    });

    it('pokazuje i zapisuje zużycie z dokładnością do dwóch miejsc po przecinku', () => {
        const start = panel.indexOf('function formatLubricantInputRate(');
        const end = panel.indexOf('\n    }', start) + '\n    }'.length;
        expect(start).toBeGreaterThanOrEqual(0);
        const formatRate = new Function(
            `${panel.slice(start, end)}; return formatLubricantInputRate;`
        )() as (value: number) => string;

        expect(formatRate(0.06666666666666667)).toBe('0.07');
        expect(formatRate(0.1)).toBe('0.10');
        expect(formatRate(0.145)).toBe('0.15');
        expect(panel).toContain('step="0.01" required data-pv-lubricant-rate=');
    });

    it('sortuje średnice rosnąco, a DN złożone porównuje po pierwszym członie', () => {
        const start = panel.indexOf('function sortLubricantRates(');
        expect(start).toBeGreaterThanOrEqual(0);
        const end = panel.indexOf('\n    }', start) + '\n    }'.length;
        const sortSource = panel.slice(start, end);
        const sortRates = new Function(`${sortSource}; return sortLubricantRates;`)() as (
            rates: Array<{ dn: string; kgPerConnection: number }>
        ) => Array<{ dn: string; kgPerConnection: number }>;
        const rates = [
            { dn: '2000', kgPerConnection: 0.3 },
            { dn: '800/1200', kgPerConnection: 0.2 },
            { dn: '600', kgPerConnection: 0.1 },
            { dn: '600/900', kgPerConnection: 0.15 },
            { dn: '200', kgPerConnection: 0.05 }
        ];

        expect(sortRates(rates).map(({ dn }) => dn)).toEqual([
            '200',
            '600',
            '600/900',
            '800/1200',
            '2000'
        ]);
        expect(rates.map(({ dn }) => dn)).toEqual(['2000', '800/1200', '600', '600/900', '200']);
    });

    it('pozwala dodać DN i usunąć zbędną stawkę w trybie edycji', () => {
        expect(panel).toContain('data-pv-lubricant-rate-add');
        expect(panel).toContain('data-pv-lubricant-rate-remove');
        expect(panel).toContain('normalizeLubricantDn');
        expect(panel).toContain('return rate.dn === dn;');
        expect(panel).toContain('collectLubricantRates()');
        expect(panel).toContain("document.addEventListener('click'");
        expect(panel).toContain(
            'sortLubricantRates(rates.concat([{ dn: dn, kgPerConnection: kgPerConnection }]))'
        );
    });

    it('edytuje indeks produktu razem z konfiguracją aktualnej wersji', () => {
        expect(panel).toContain('pv-lubricant-product-index');
        expect(panel).toContain('productIndex:');
        expect(panel).toContain("source.productIndex || 'Y-S-ADHP'");
        expect(panel).toContain('data-pv-lubricant-product-index');
        expect(panel).toContain('productIndex: productIndex');
    });

    it('zapisuje config przez wersjonowany endpoint z nagłówkami szkicu', () => {
        expect(panel).toContain("'/api/lubricant-pricing'");
        expect(panel).toContain("draftHeaders('lubricant')");
        expect(panel).toContain("noteVersionSaved('lubricant'");
        expect(panel).toContain('JSON.stringify({ data: config })');
    });

    it('udostępnia fabryczną konfigurację w railu i wymaga jawnego zapisu', () => {
        expect(panel).toContain('data-pv-reset="lubricant"');
        expect(panel).toContain("'/api/lubricant-pricing/default'");
        expect(panel).toContain('Przywróć domyślne (Środek poślizgowy)');
        expect(panel).toContain('kliknij „Zapisz konfigurację”, aby zapisać ją w szkicu');
        expect(panel).toContain('Szkic wymaga publikacji.');
    });

    it('ładuje uprawnienia środka przed resetem wywołanym z innej osi', () => {
        const start = panel.indexOf('async function resetLubricantDefaults(state, button)');
        const end = panel.indexOf('/** Po przełączeniu osi', start);
        const reset = panel.slice(start, end);

        expect(reset.indexOf("switchType('lubricant', state)")).toBeLessThan(
            reset.indexOf('canManage.lubricant !== true')
        );
        expect(reset).toContain("await fetchFullList('lubricant')");
    });

    it('w #/cennik przełącza główną oś i zostawia edytor poza railem', () => {
        expect(panel).toContain("document.getElementById('pv-lubricant-page')");
        expect(panel).toContain('if (isCennikHost() && switchCennikType(next)) return;');
        expect(panel).toContain('resetLubricantDefaults(null, null)');
    });

    it('wyświetla edytor jako treść wybranego typu w panelu cennika', () => {
        expect(panel).toContain('lubricantEditorHtml()');
        expect(panel).toContain('addEventListener');
        expect(read('public/lubricant.html')).toContain('data-pv-lubricant-save');
    });

    it('udostępnia wspólny pasek zapisu i anulowania edycji środka', () => {
        const html = read('public/lubricant.html');
        expect(html).toContain('id="pv-grid-actions"');
        expect(html).toContain('id="pv-mode-actions"');
        expect(html).toContain('id="pv-lubricant-save"');
        const start = panel.indexOf('function mountGridActions()');
        const end = panel.indexOf('/** Tworzy rail + backdrop', start);
        const mount = panel.slice(start, end);
        expect(mount).not.toContain("dockState.type === 'lubricant'");
    });

    it('zachowuje krótką etykietę Zapisz również przed wejściem w edycję', () => {
        expect(panel).toContain("save.textContent = 'Zapisz';");
        expect(panel).toContain("'Najpierw wejdź w edycję cennika'");
        expect(panel).not.toContain('Wejdź w edycję, aby zapisać');
    });

    it('ładuje konfigurację niezależnie od odświeżenia listy wersji', () => {
        const start = panel.indexOf('async function switchType(newType, state)');
        const end = panel.indexOf('/**\n     * Globalny panel wersji', start);
        const switchType = panel.slice(start, end);

        expect(switchType.indexOf('loadLubricantEditor()')).toBeLessThan(
            switchType.indexOf('await refreshTable(newType, manageable)')
        );
    });

    it('odświeża konfigurację z serwera po anulowaniu edycji', () => {
        const start = panel.indexOf('function reloadEditorGrid(type)');
        const end = panel.indexOf('async function renderStatusStrip', start);
        const reload = panel.slice(start, end);
        expect(reload).toContain("if (type === 'lubricant')");
        expect(reload).toContain('loadLubricantEditor()');
    });

    it('nie zakłada obserwatora DOM na formularzu który renderuje się w applyEditorLock', () => {
        const start = panel.indexOf('function watchVersionLock(type)');
        const end = panel.indexOf('/** Zwalnia wersję osi', start);
        const watcher = panel.slice(start, end);
        expect(watcher).toContain("if (type === 'lubricant') return;");
    });

    it('zachowuje snapshot środka poślizgowego gdy stawki są widoczne jako output', () => {
        const gridStart = panel.indexOf('var GRID_STATE = {');
        const gridEnd = panel.indexOf('\n    };', gridStart);
        const grid = panel.slice(gridStart, gridEnd);
        const lubricant =
            /lubricant:\s*\{\s*read:\s*(function\s*\(\)\s*\{[\s\S]*?\n {12}\}),\s*write:/.exec(
                grid
            );
        expect(lubricant).not.toBeNull();

        const config = {
            packageKg: 5,
            pricePerKg: 45,
            rates: [{ dn: '200', kgPerConnection: 0.06666666666666667 }],
            qualifyingSealTypes: { GSG: true }
        };
        const editedConfig = { ...config, pricePerKg: 50 };
        const collect = jest.fn(() => editedConfig);
        const normalize = jest.fn((value) => JSON.parse(JSON.stringify(value)));
        const makeReader = new Function(
            'collectLubricantConfig',
            'normalizeLubricantConfig',
            'lubricantConfig',
            'isEditing',
            `return (${lubricant?.[1]});`
        ) as (...args: unknown[]) => () => unknown;
        const read = makeReader(collect, normalize, config, () => false);

        expect(read()).toEqual(config);
        expect(collect).not.toHaveBeenCalled();
        expect(normalize).toHaveBeenCalledWith(config);

        const editRead = makeReader(collect, normalize, config, () => true);
        expect(editRead()).toEqual(editedConfig);
        expect(collect).toHaveBeenCalledTimes(1);
    });

    it('ładuje konfigurację środka przed próbą edycji opublikowanej wersji', () => {
        const start = panel.indexOf('async function openVersionEditor(type, v)');
        const end = panel.indexOf('/** Odczyt konkretnej wersji', start);
        const openVersionEditor = panel.slice(start, end);
        expect(openVersionEditor.indexOf('await loadLubricantEditor()')).toBeLessThan(
            openVersionEditor.indexOf('showVersionInGrid(type, v)')
        );
    });

    it('ładuje wybraną wersję z XLSX, także gdy nie obowiązuje jeszcze lub już', () => {
        const start = panel.indexOf('async function readVersionRows(type, id)');
        const end = panel.indexOf('async function fetchOfferVersionData', start);
        const reader = panel.slice(start, end);
        const lubricantReader = reader.slice(
            reader.indexOf("if (type === 'lubricant')"),
            reader.indexOf('\n        }', reader.indexOf("if (type === 'lubricant')"))
        );
        expect(lubricantReader).toContain("'/export'");
        expect(lubricantReader).toContain('parseLubricantConfig');
        expect(lubricantReader).not.toContain("'/rows'");
    });

    it('ma import i eksport XLSX dedykowane konfiguracji środka', () => {
        const start = panel.indexOf('function transferHtml(type)');
        const lubricantStart = panel.indexOf("if (type === 'lubricant')", start);
        const lubricantEnd = panel.indexOf('var isRury', lubricantStart);
        const transfer = panel.slice(lubricantStart, lubricantEnd);
        expect(transfer).toContain('pv-import-lubricant');
        expect(transfer).toContain('data-pv-lubricant-export');
        expect(transfer).not.toContain('exportStudnieToExcel');
        expect(transfer).not.toContain('importStudnieProductsFromExcel');
        expect(read('public/lubricant.html')).toContain('js/shared/xlsxLoader.js');
        expect(read('public/lubricant.html')).toContain('js/shared/pricelistXlsx.js');
    });
});
