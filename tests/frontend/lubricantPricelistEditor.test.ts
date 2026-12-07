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
        expect(panel).toContain('Opakowanie');
        expect(panel).toContain('packageKg: 5');
        expect(panel).toContain('pv-lubricant-price-per-kg');
        expect(panel).toContain('kgPerConnection');
    });

    it('zapisuje config przez wersjonowany endpoint z nagłówkami szkicu', () => {
        expect(panel).toContain("'/api/lubricant-pricing'");
        expect(panel).toContain("draftHeaders('lubricant')");
        expect(panel).toContain("noteVersionSaved('lubricant'");
        expect(panel).toContain('JSON.stringify({ data: config })');
    });

    it('wyświetla edytor jako treść wybranego typu w panelu cennika', () => {
        expect(panel).toContain('lubricantEditorHtml()');
        expect(panel).toContain('data-pv-lubricant-save');
        expect(panel).toContain('addEventListener');
    });

    it('ładuje konfigurację niezależnie od odświeżenia listy wersji', () => {
        const start = panel.indexOf('async function switchType(newType, state)');
        const end = panel.indexOf('/**\n     * Globalny panel wersji', start);
        const switchType = panel.slice(start, end);

        expect(switchType.indexOf('loadLubricantEditor()')).toBeLessThan(
            switchType.indexOf('await refreshTable(newType, manageable)')
        );
    });
});
