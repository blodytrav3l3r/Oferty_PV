import fs from 'fs';
import path from 'path';

const rury = fs.readFileSync(path.join(process.cwd(), 'public/js/rury/pricelistUi.js'), 'utf-8');
const studnie = fs.readFileSync(
    path.join(process.cwd(), 'public/js/studnie/pricelistManager.js'),
    'utf-8'
);
const studnieCss = fs.readFileSync(path.join(process.cwd(), 'public/css/studnie.css'), 'utf-8');

describe('frontend: kontrakt colspan nagłówków grup (błąd #7)', () => {
    it('studnie: nagłówek grupy używa labelki (colspan - 1) plus komórka akcji', () => {
        expect(studnie).toMatch(
            'colspan="${colCount - (isKinety ? 1 : 2) - categoryFields.length}"'
        );
        expect(studnie).toContain('cat-header-actions-cell');
        expect(studnie).toContain('class="pricelist-flag-cell">${categoryFlag(');
        expect(studnie).toContain('wlaz: \'<i data-lucide="circle-dot"></i> Właz\'');
        expect(studnie).not.toMatch("colspan=\"${isPrzejscia ? '11'");
    });
    it('rury: colspan grupowy zgadza się z liczbą kolumn nagłówka', () => {
        const thCount = (rury.match(/<th scope="col"/g) || []).length;
        expect(rury).toContain('<td colspan="7"');
        expect(thCount).toBe(7);
    });
});

describe('frontend: oznaczenia cen kinet', () => {
    it('wyróżnia trzy zakresy cen i ukrywa cenę PLN wyłącznie dla kinet', () => {
        expect(studnie).toContain('pricelist-kineta-band--1');
        expect(studnie).toContain('pricelist-kineta-band--2');
        expect(studnie).toContain('pricelist-kineta-band--3');
        expect(studnie).toContain('Cena do wyceny dla wysokości dennicy w zakresie Hmin1–Hmax1');
        expect(studnie).toContain('Cena do wyceny dla wysokości dennicy w zakresie Hmin2–Hmax2');
        expect(studnie).toContain('Cena do wyceny dla wysokości dennicy w zakresie Hmin3–Hmax3');
        expect(studnie).toContain(
            '${!isKinety ? \'<th scope="col" class="text-right ui-col-6">Cena PLN</th>\' : \'\'}'
        );
        expect(studnie).toContain(
            '${!isKinety ? `<td class="text-right" data-action="editStudnieCell" data-field="price"'
        );
        expect(studnie).toContain('const colCount = isPrzejscia ? 11 : isKinety ? 15 : 18;');
        expect(studnie).not.toContain('pricelist-kineta-catalog-price');
        expect(studnie).toContain('pricelist-kineta-price');
        expect(studnieCss).toContain('color: var(--success-hover);');
        expect(studnieCss).toContain('color: var(--warn-hover);');
        expect(studnieCss).toContain('color: var(--danger-hover);');
        expect(studnieCss).toContain('font-weight: var(--fw-bold);');
    });
});

describe('frontend: unifikacja chrome cenników (Faza A/B)', () => {
    it('rury i studnie: ten sam toolbar i tytuł bez inline style', () => {
        const ruryPartial = fs.readFileSync(
            path.join(process.cwd(), 'public/partials/rury/pricelist.html'),
            'utf-8'
        );
        const studniePartial = fs.readFileSync(
            path.join(process.cwd(), 'public/partials/studnie/pricelist.html'),
            'utf-8'
        );
        for (const content of [ruryPartial, studniePartial]) {
            expect(content).toContain('<div class="toolbar">');
            expect(content).toContain('pricelist-toolbar-title');
            expect(content).not.toContain('rury-toolbar');
            expect(content).not.toContain('style="margin: 0; width: 100%');
            expect(content).not.toContain('padding-left: 2.2rem');
        }
        expect(ruryPartial).toContain('id="pricelist-search"');
        expect(studniePartial).toContain('id="studnie-pricelist-search"');
    });
    it('reset ma tę samą ikonę w obu panelach (Zarządzanie cennikiem)', () => {
        const panel = fs.readFileSync(
            path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
            'utf-8'
        );
        expect(panel).toContain('data-lucide="rotate-ccw"');
        expect(panel).not.toContain('data-lucide="refresh-cw"');
    });
    it('studnie: nagłówek grupy używa wspólnego .cat-header', () => {
        expect(studnie).toContain('<div class="cat-header">');
        expect(studnie).toContain('cat-count');
        expect(studnie).not.toContain('rgba(var(--accent-rgb), 0.05)');
    });
});

describe('frontend: akcje paska bocznego studni', () => {
    it('przycisk Excel ma taką samą wysokość jak Przelicz', () => {
        const sidebar = fs.readFileSync(
            path.join(process.cwd(), 'public/partials/studnie/sidebar.html'),
            'utf-8'
        );
        const getButtonHeight = (actionId: string) => {
            const actionIndex = sidebar.indexOf(`data-csp="${actionId}"`);
            const buttonStart = sidebar.lastIndexOf('<button', actionIndex);
            const buttonEnd = sidebar.indexOf('</button>', actionIndex);
            const buttonMarkup = sidebar.slice(buttonStart, buttonEnd);
            return buttonMarkup.match(/height:\s*(\d+px)/)?.[1];
        };

        const excelHeight = getButtonHeight('openExcelTableModal');
        const recalcHeight = getButtonHeight('openGlobalRecalcModal');
        expect(excelHeight).toBeDefined();
        expect(recalcHeight).toBeDefined();
        expect(excelHeight).toBe(recalcHeight);
    });
});

describe('frontend: panel Zarządzanie cennikiem (3 przyciski + 3 sekcje)', () => {
    const ruryPartial = fs.readFileSync(
        path.join(process.cwd(), 'public/partials/rury/pricelist.html'),
        'utf-8'
    );
    const studniePartial = fs.readFileSync(
        path.join(process.cwd(), 'public/partials/studnie/pricelist.html'),
        'utf-8'
    );
    const panel = fs.readFileSync(
        path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
        'utf-8'
    );

    it('toolbar: tytuł, szukaj, Panel + akcje siatki obok niego (rury)', () => {
        const toolbar = ruryPartial.slice(
            ruryPartial.indexOf('<div class="toolbar">'),
            ruryPartial.indexOf('<div id="pricelist-body"')
        );
        expect(toolbar).toContain('data-csp="toggleRuryVersionsPanel"');
        expect(toolbar).toContain('data-pv-dock-toggle');
        // Akcje siatki stoją obok „Panel" — widoczne bez otwierania raila.
        expect(toolbar).toContain('id="pv-grid-actions"');
        expect(toolbar).toContain('id="pv-editor-actions"');
        expect(toolbar).toContain('id="btn-save-pricelist"');
        // Dodawanie produktu zostaje przy tabeli, nie w toolbarze.
        expect(toolbar).not.toContain('id="btn-add-product"');
        // Jedno źródło akcji: bez kopii poza blokiem w toolbarze.
        expect(ruryPartial.split('id="pv-grid-actions"').length - 1).toBe(1);
        expect(ruryPartial.split('id="btn-save-pricelist"').length - 1).toBe(1);
        expect(ruryPartial).toContain('title="Zarządzanie cennikiem: wersje, pliki, domyślne"');
    });
    it('toolbar: tytuł, szukaj, Panel + akcje siatki obok niego (studnie)', () => {
        const toolbar = studniePartial.slice(
            studniePartial.indexOf('<div class="toolbar">'),
            studniePartial.indexOf('<div class="gap-1"')
        );
        expect(toolbar).toContain('data-csp="toggleStudnieVersionsPanel"');
        expect(toolbar).toContain('data-pv-dock-toggle');
        expect(toolbar).toContain('id="pv-grid-actions"');
        expect(toolbar).toContain('id="pv-editor-actions"');
        expect(toolbar).toContain('id="btn-save-studnie-pricelist"');
        expect(toolbar).not.toContain('id="btn-add-studnie-product"');
        expect(studniePartial.split('id="pv-grid-actions"').length - 1).toBe(1);
        expect(studniePartial.split('id="btn-save-studnie-pricelist"').length - 1).toBe(1);
        expect(studniePartial).toContain('title="Zarządzanie cennikiem: wersje, pliki, domyślne"');
    });
    it('toolbar: brak Wersje/Zapisz domyślne/Eksportuj/Importuj/Przywróć + brak hidden inputów', () => {
        for (const content of [ruryPartial, studniePartial]) {
            expect(content).not.toContain('> Wersje');
            expect(content).not.toContain('Zapisz domyślne');
            expect(content).not.toContain('Eksportuj');
            expect(content).not.toContain('Importuj');
            expect(content).not.toContain('Przywróć domyślne');
            expect(content).not.toContain('import-pricelist-excel');
        }
    });
    it('panel: globalny tytuł bez typu + taby Rury/Studnie + 3 sekcje h4.pv-section', () => {
        expect(panel).toContain('Zarządzanie cennikami');
        expect(panel).not.toContain('Zarządzanie cennikiem (');
        expect(panel).toContain('function versionSectionTitle(type)');
        for (const title of [
            "rury: 'Rury'",
            "studnie: 'Studnie'",
            "preco: 'PRECO'",
            "lubricant: 'Środek poślizgowy'"
        ]) {
            expect(panel).toContain(title);
        }
        expect(panel).toContain('data-pv-versions-title');
        expect(panel.indexOf('data-pv-versions-title>')).toBeLessThan(
            panel.indexOf('>Transfer plików</h4>')
        );
        expect(panel.indexOf('>Transfer plików</h4>')).toBeLessThan(
            panel.indexOf('>Cenniki domyślne</h4>')
        );
        for (const tab of ['data-pv-tab="', 'aria-pressed', 'role="group"']) {
            expect(panel).toContain(tab);
        }
        expect(panel).not.toContain('role="tab"');
        expect(panel).toContain('labels[t]');
        expect(panel).toContain('id="pv-type-tabs"');
    });
    it('panel: taby tylko dla załadowanych modułów (fix obcej strony)', () => {
        expect(panel).toContain('function availableTypes()');
        expect(panel).toContain('window.exportRuryToExcel');
        expect(panel).toContain('window.exportStudnieToExcel');
        expect(panel).toContain('function isAvailable(type)');
        expect(panel).toContain('if (types.length < 2) return');
        expect(panel).toContain('if (!isAvailable(type)) type = availableTypes()[0]');
        expect(panel).toContain('isAvailable(next)');
        expect(panel).not.toContain('id="pv-save-wrap"');
        expect(panel).toContain('id="pv-transfer"');
    });
    it('PRECO transfer tylko w panelu (toolbar bez Eksportuj/Importuj)', () => {
        const preco = fs.readFileSync(
            path.join(process.cwd(), 'public/js/studnie/pricelistPreco.js'),
            'utf-8'
        );
        expect(preco).not.toContain('> Eksportuj PRECO');
        expect(preco).not.toContain('> Importuj PRECO');
        expect(preco).not.toContain('import-preco-excel');
        expect(preco).toContain('window.exportPrecoToExcel = exportPrecoToExcel');
    });
    it('panel: domyślne z resetem każdej osi osobno', () => {
        for (const type of ['rury', 'studnie', 'preco', 'lubricant']) {
            expect(panel).toContain(`data-pv-reset="${type}"`);
        }
        expect(panel).toContain('> Przywróć domyślne (PRECO)');
        expect(panel).toContain('function requestDefaultsReset(type, state, button)');
        expect(panel).toContain('function consumePendingDefaultsReset(type)');
        expect(panel).toContain('Rury / Studnie / PRECO / Środek poślizgowy');
        const css = fs.readFileSync(
            path.join(process.cwd(), 'public/css/pricelist-panel.css'),
            'utf-8'
        );
        expect(css).toMatch(/\.pv-dock \.pv-defaults-actions \.btn \{[^}]*width: 100%/);
    });
    it('panel: transfer woła istniejące eksporty/importy; domyślne globalne raz', () => {
        expect(panel).toContain('data-csp="exportRuryToExcel"');
        expect(panel).toContain('data-csp="exportStudnieToExcel"');
        expect(panel).toContain('pv-transfer-row');
        expect(panel).toContain('<h5 class="pv-row-label">');
        expect(panel).toContain("'Rury (wersja z osi)'");
        expect(panel).toContain('wersji ZAZNACZONEJ na osi');
        expect(panel).toContain('Importuj Rury');
        expect(panel).not.toContain('pv-row-label">PRECO<');
        expect(panel).not.toContain('onclick="exportPrecoToExcel()"');
        expect(panel).toContain('id="pv-import-excel"');
        expect(panel).toContain('data-csp-on="change"');
        expect(panel).toContain('importRuryFromExcel');
        expect(panel).toContain('importStudnieProductsFromExcel');
        // PRECO ma osobny plik importu/eksportu (arkusze PRECO_*).
        expect(panel).toContain('data-csp="exportPrecoToExcel"');
        expect(panel).toContain('id="pv-import-preco"');
        expect(panel).toContain('data-csp="importPrecoFromExcel"');
        expect(panel).not.toContain('data-csp="saveAllDefaults"');
        expect(panel).not.toContain('id="btn-save-defaults"');
        expect(panel).not.toContain('data-csp="resetPriceList"');
        expect(panel).not.toContain('data-csp="resetStudniePriceList"');
        expect(panel).toContain('Przywróć domyślne (Rury)');
        expect(panel).toContain('Przywróć domyślne (Studnie)');
        expect(panel).toContain('wartości fabryczne (pliki seed)');
    });
    it('panel: brak eksportu wersji z raila (tylko transfer LIVE)', () => {
        expect(panel).not.toContain('data-pv-act="export"');
        expect(panel).not.toContain('X-Preco-Included');
    });
    it('panel: otwarcie preselektuje tab; bez starej mapy getRows', () => {
        expect(panel).not.toContain('resolveGetRows');
        expect(panel).not.toContain('getRowsByType');
        expect(panel).toContain('switchType');
        expect(rury).toContain('openVersionsPanel(');
        expect(studnie).toContain('openVersionsPanel(type)');
    });
});

describe('frontend: przycisk Usuń zawsze widoczny (wyszarzony gdy nie wolno)', () => {
    const panel = fs.readFileSync(
        path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
        'utf-8'
    );
    const route = fs.readFileSync(
        path.join(process.cwd(), 'src/routes/pricelistVersions.ts'),
        'utf-8'
    );

    it('renderRows: Usuń zawsze w źródle (data-pv-act="delete"), nigdy warunkowe znikanie', () => {
        expect(panel).toContain('data-pv-act="delete"');
        expect(panel).not.toMatch(/isDeletable\(v\.status\)\s*\?\s*'<button/);
    });
    it('renderRows: enabled dla DRAFT, przyszłej (SCHEDULED) i historycznej (ARCHIVED)', () => {
        expect(panel).toContain('usedBy');
        expect(panel).toContain("state === 'ACTIVE'");
        expect(panel).toContain("state === 'SCHEDULED'");
        expect(panel).toContain("state === 'ARCHIVED'");
        expect(panel).toContain("typeof v.usedBy !== 'number'");
        expect(panel).toContain('v.usedBy > 0');
        expect(panel).toContain('deleteReason');
        expect(panel).toContain('reason === null');
    });
    it('renderRows: disabled + title z powodem (obowiązująca / użycie / brak danych)', () => {
        expect(panel).toContain('disabled');
        expect(panel).toContain('Wersja obowiązująca — najpierw ustaw inną jako aktywną');
        expect(panel).toContain('Używana przez ');
        expect(panel).toContain('ofert/zamówień');
        expect(panel).toContain('Brak danych o użyciu — nieusuwalna');
    });
    it('route GET /: dokleja usedBy per wersję (batch countVersionUsage)', () => {
        expect(route).toContain('countVersionUsage');
        expect(route).toContain('usedBy');
    });
});

describe('frontend: widoczność wersji cennika (dopisek typu, pasek, kartoteka)', () => {
    const panel = fs.readFileSync(
        path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
        'utf-8'
    );
    const topbar = fs.readFileSync(
        path.join(process.cwd(), 'public/js/versionDisplay.js'),
        'utf-8'
    );
    const appHtml = fs.readFileSync(path.join(process.cwd(), 'public/app.html'), 'utf-8');
    const kartHtml = fs.readFileSync(path.join(process.cwd(), 'public/kartoteka.html'), 'utf-8');
    const kartHelpers = fs.readFileSync(
        path.join(process.cwd(), 'public/js/kartoteka/kartotekaHelpers.js'),
        'utf-8'
    );
    const kartSearch = fs.readFileSync(
        path.join(process.cwd(), 'public/js/kartoteka/kartotekaSearch.js'),
        'utf-8'
    );

    it('badge ZAWSZE z typem (labelka + tooltip), labelki DB nietknięte', () => {
        expect(panel).toContain('function badgeHtml(versionId, type, compact)');
        expect(panel).toContain('data-pv-type="');
        expect(panel).toContain("' · ' + label");
        expect(panel).toContain("• Typ: ' + label");
        // Wyświetlanie tylko — brak mutacji version w źródle panelu.
        expect(panel).not.toMatch(/v\.version\s*=[^=]/);
    });
    it('tabela wersji BEZ sufiksu typu (kontekst taba) + title z typem', () => {
        expect(panel).toContain('function renderRows(versions, manageable, type)');
        expect(panel).toContain('title="Typ cennika: ');
        expect(panel).not.toContain("v.version + ' · '");
    });
    it('tankowanie per typ bez N+1 (grupowanie + cache fetchLabels)', () => {
        expect(panel).toContain('function groupSpotsByType(');
        expect(panel).toContain('function hydrateActiveBadges(');
        expect(panel).toContain('function activeBadgeHtml(');
        expect(panel).toContain('function pickActiveLabel(');
        // SSoT aktywnego: pin admina z BE (`activeIds`), fallback max effectiveFrom.
        expect(panel).toMatch(
            /function pickActiveLabel\(labels, type\) \{[\s\S]*?activeIdsByType\[type\][\s\S]*?effectiveFrom[\s\S]*?return best;/
        );
        expect(panel).toContain('data-pv-active="');
        expect(panel).toContain('brak aktywnego cennika');
        expect(panel).toContain('hydrateActiveBadges');
        // Fallback dla ofert bez pieczątki: dopisek (bieżący), nie mylić z wersją oferty.
        expect(panel).toContain("(bieżący)'");
        expect(panel).toContain('pokazano bieżący aktywny cennik');
    });
    it('pasek górny: aktywne cenniki obok wersji aplikacji, istniejąca logika nietknięta', () => {
        expect(topbar).toContain("var versionLabel = 'v' + data.version");
        expect(topbar).toContain('versionEl.textContent = versionLabel');
        expect(topbar).toContain("versionEl.classList.add('header-versions-stack')");
        expect(topbar).toContain("versionLine.title = 'Commit: ' + commitHash");
        expect(topbar).toContain('commitHash.slice(0, 12)');
        expect(topbar).toContain('app-pricelists-toolbar');
        expect(topbar).toContain('/api/pricelist-versions/labels?type=');
        expect(topbar).toContain('header-versions-stack');
        expect(topbar).toContain('line.textContent = parts[j]');
        expect(topbar).toContain('brak aktywnego cennika');
        expect(topbar).toContain('header-version header-versions-stack text-muted');
        expect(topbar).toContain("insertAdjacentElement('beforebegin', el)");
        // Aktywny z BE (`activeIds` = pin admina), nie max seq.
        expect(topbar).toContain('json.activeIds');
        expect(topbar).toContain('effectiveFrom');
        expect(topbar).not.toContain('(v.seq || 0) > (best.seq || 0)');
        // textContent, nie innerHTML (kontrakt SEC-01 jak wersja aplikacji).
        expect(topbar).not.toMatch(/pricelists-toolbar['"]?\)\.innerHTML/);
        expect(appHtml).toContain('id="app-version-toolbar"');
        // Span paska cenników tworzony dynamicznie — brak statycznego duplikatu.
        expect(appHtml).not.toContain('app-pricelists-toolbar');
    });
    it('kartoteka: badge per karta (pieczątka albo aktywna per typ) + hydratacja', () => {
        expect(kartHtml).toContain('js/shared/pricelistVersions.js');
        expect(kartHelpers).toContain('badgeHtml(offer.pricelistVersionId, pvType, true)');
        expect(kartHelpers).toContain('activeBadgeHtml(pvType, true)');
        expect(kartHelpers).toContain("offer.type === 'studnia_oferta' ? 'studnie' : 'rury'");
        expect(kartHelpers).toContain('offer-meta');
        expect(kartSearch).toContain('hydrateBadges(listDiv)');
        expect(kartSearch).toContain('hydrateActiveBadges(listDiv)');
    });
    it('listy ofert przekazują typ do badgeHtml (studnie/rury)', () => {
        const studnie = fs.readFileSync(
            path.join(process.cwd(), 'public/js/studnie/offerSavedList.js'),
            'utf-8'
        );
        const rury = fs.readFileSync(
            path.join(process.cwd(), 'public/js/rury/offerCrudHelpers.js'),
            'utf-8'
        );
        expect(studnie).toContain("badgeHtml(o.pricelistVersionId, 'studnie')");
        expect(rury).toContain("badgeHtml(o.pricelistVersionId, 'rury')");
    });
});

describe('frontend: badge archiwalnej pieczątki (nie fałszywe legacy)', () => {
    const panel = fs.readFileSync(
        path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
        'utf-8'
    );

    it('hydrateBadges: pieczątka spoza cache dopytana batch ?ids= (raz per typ)', () => {
        expect(panel).toContain('function fetchLabelsByIds(');
        expect(panel).toContain('&ids=');
        expect(panel).toContain('missing');
        expect(panel).toContain('fetchLabelsByIds(t, missing)');
    });
    it('legacy tylko dla null/nieznanego stamp (paintVersionBadge !v → Cennik legacy)', () => {
        expect(panel).toContain('function paintVersionBadge(el, v, type)');
        expect(panel).toContain('if (!v)');
        expect(panel).toContain('Cennik legacy');
        expect(panel).toContain('Oferta sprzed wersjonowania (legacy)');
    });
    it('cache dopisywany per id (archiwalna labelka trafia do labelCache)', () => {
        expect(panel).toContain('labelCache[type]');
        expect(panel).toContain('map[v.id] = v');
        expect(panel).toContain('fetchLabelsByIds');
    });
    it('compact (kartoteka): badgeHtml/activeBadgeHtml emitują data-pv-compact, paintVersionBadge pomija typ', () => {
        expect(panel).toContain('function badgeHtml(versionId, type, compact)');
        expect(panel).toContain('function activeBadgeHtml(type, compact)');
        expect(panel).toContain('data-pv-compact="1"');
        expect(panel).toContain("el.getAttribute('data-pv-compact') === '1'");
        expect(panel).toContain("!isCompact && label ? ' · ' + label : ''");
    });
});

describe('frontend: edycja notatek + notatki przy aktywacji (źródło)', () => {
    const panel = fs.readFileSync(
        path.join(process.cwd(), 'public/js/shared/pricelistVersions.js'),
        'utf-8'
    );

    it('pasek akcji: Edytuj notatki tylko dla edytowalnych (DRAFT), ołówek i data-pv-note', () => {
        expect(panel).toContain('data-pv-act="edit-note"');
        expect(panel).toContain('data-lucide="pencil"');
        expect(panel).toContain('Edytuj notatki');
        expect(panel).toContain('pv-note-cell');
        expect(panel).toContain('function isEditableStatus(state)');
        expect(panel).toContain('data-pv-note="');
    });
    it('openNoteModal reuse: tryb opcjonalny (required:false, initial, okText)', () => {
        expect(panel).toContain('o.required !== false');
        expect(panel).toContain('(opcjonalna)');
        expect(panel).toContain('o.initial');
        expect(panel).toContain('o.okText');
    });
    it('publikacja przez approve: notatka jest opcjonalna przy korekcie wstecznej', () => {
        expect(panel).toContain("'/approve'");
        expect(panel).toContain('function isPastDate(');
        expect(panel).toContain('placeholder="Opis zmiany (opcjonalnie)"');
        expect(panel).not.toContain('Data w przeszłości — podaj uzasadnienie');
        expect(panel).not.toContain("'/activate'");
    });
    it('edycja notatek woła PUT samymi notatkami (bez rows)', () => {
        expect(panel).toContain("'Edytuj notatki'");
        expect(panel).toContain("authed('PUT', { note: note })");
        expect(panel).toContain('Notatki zapisane');
    });
});
