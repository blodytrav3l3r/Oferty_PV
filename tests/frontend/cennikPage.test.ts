import fs from 'fs';
import path from 'path';

/**
 * #/cennik — host istniejących edytorów cenników (bez zmiany hasha SPA).
 * Kontrakt: trasa w routerze + kafelek w app.html + osadzone sekcje „pricelist"
 * z rury.html i studnie.html (studnie/PRECO), nie read-only kopie tabel.
 */

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

describe('Cennik #/cennik — edycja na istniejących tabelach', () => {
    const html = read('public/cennik.html');
    const router = read('public/js/spa/router.js');
    const app = read('public/app.html');
    const page = read('public/js/cennik/cennik.js');
    const ruryPricelist = read('public/partials/rury/pricelist.html');
    const versions = read('public/js/shared/pricelistVersions.js');

    it('router i nagłówek SPA znają trasę #/cennik', () => {
        expect(router).toContain("cennik: {\n            src: 'cennik.html'");
        expect(router).toContain("cennik: 'spa-app-cennik'");
        expect(app).toContain('href="#/cennik"');
        expect(app).toContain('id="spa-app-cennik"');
    });

    it('osadza istniejące sekcje cennika zamiast własnych tabel', () => {
        expect(page).toContain("src: 'rury.html?tab=pricelist&host=cennik'");
        expect(page).toContain("src: 'studnie.html?tab=pricelist&host=cennik'");
        expect(page).toContain("win.showSection('pricelist')");
        expect(page).toContain("win.selectCennikTab(type === 'preco' ? 'preco' : 'dn1000')");
        expect(page).toContain('pv.autoOpenVersionsPanel(type)');
        expect(html).not.toContain('cennik-body');
    });

    it('otwiera środek poślizgowy we własnej ramce i stronie', () => {
        expect(page).toContain("lubricant: 'lubricant'");
        expect(page).toContain("id: 'cennik-frame-lubricant'");
        expect(page).toContain("src: 'lubricant.html?tab=pricelist&host=cennik'");
        expect(router).toContain("const CENNIK_TYPES = ['rury', 'studnie', 'preco', 'lubricant'];");
        expect(fs.existsSync(path.join(ROOT, 'public/lubricant.html'))).toBe(true);
        expect(ruryPricelist).not.toContain('pv-lubricant-page');
        expect(read('public/partials/studnie/pricelist.html')).not.toContain('pv-lubricant-page');
        const lubricantPage = read('public/lubricant.html');
        const lubricantBootstrap = read('public/js/cennik/lubricant.js');
        expect(lubricantPage).toContain('id="section-pricelist"');
        expect(lubricantPage).toContain('id="pv-lubricant-page"');
        expect(lubricantPage).toContain('js/shared/pricelistVersions.js');
        expect(lubricantPage).toContain('js/cennik/lubricant.js');
        expect(lubricantBootstrap).toContain("toggleVersionsPanel('lubricant')");
        expect(lubricantBootstrap).toContain('/app.html#/cennik?tab=lubricant');
        expect(versions).toContain('function setLubricantMainPage(type)');
        expect(versions).toContain('setLubricantMainPage(type);');
        expect(versions).toContain('function lubricantEditorPageHtml()');
        expect(read('public/css/pricelist-panel.css')).toContain('.pv-lubricant-page__card');
    });

    it('rail jest jedynym lewym paskiem — powłoka nie ma slim-nav', () => {
        expect(html).not.toContain('cennik-sidebar');
        expect(html).not.toContain('cennik-tabs');
        expect(page).not.toContain('setActiveTab');
        expect(page).not.toContain('setRailOpen');
        expect(page).toContain('pv.autoOpenVersionsPanel(type)');
        expect(page).toContain('window.CennikHost = {');
        expect(page).toContain(
            '#wizard-bottom-nav, #studnie-wizard-bottom-nav { display: none !important; }'
        );
    });

    it('strona nie dokłada inline script/handlerów (CSP-A)', () => {
        expect(html).not.toMatch(/<script(?![^>]*src=)/i);
        expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    });
});
