import fs from 'fs';
import path from 'path';
import vm from 'vm';

// Regresja audytu 2026-10-19 (#16): zepsuty markup nagłówka tabeli
// („<th scope=\"col\"ead>" zamiast "<thead>") + undefined klasa i mieszane
// wyrównanie kolumn w tabeli podsumowania oferty (rury).

function walkJs(dir: string, acc: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkJs(full, acc);
        else if (entry.name.endsWith('.js')) acc.push(full);
    }
    return acc;
}

describe('frontend: tabela podsumowania oferty (rury) — markup i wyrównanie', () => {
    const tabSrc = fs.readFileSync(
        path.join(process.cwd(), 'public/js/rury/offerSummaryTab.js'),
        'utf-8'
    );
    const css = fs.readFileSync(path.join(process.cwd(), 'public/css/rury.css'), 'utf-8');

    it('brak zepsutego nagłówka <thead> w public/js', () => {
        const offenders = walkJs(path.join(process.cwd(), 'public/js')).filter((f) =>
            fs.readFileSync(f, 'utf-8').includes('col"ead')
        );
        expect(offenders).toEqual([]);
    });

    it('tabela ma poprawny <thead> i klasę offer-summary-table', () => {
        expect(tabSrc).toContain('<table class="offer-summary-table"');
        expect(tabSrc).toMatch(/<thead>\s*<tr>/);
        expect(tabSrc).toContain('</thead>');
    });

    it('brak martwej klasy text-secondary-nowrap i inline text-align:right', () => {
        expect(tabSrc).not.toContain('text-secondary-nowrap');
        expect(tabSrc).not.toContain('text-align:right');
    });

    it('CSS wyśrodkowuje kolumny tabeli', () => {
        expect(css).toMatch(
            /\.offer-summary-table th,\s*\.offer-summary-table td\s*\{\s*text-align:\s*center;/
        );
    });

    it('ukrywa kolumnę zamówienia tylko w konfiguratorze oferty', () => {
        expect(css).toMatch(
            /#wizard-step-3 \.rury-table col:nth-child\(7\),\s*#wizard-step-3 \.rury-table tr > :nth-child\(7\)\s*\{\s*display:\s*none;/
        );
        expect(css).not.toContain('#wizard-step-5 .rury-table');
    });

    it('nie przykleja nagłówków nad pierwszą sekcją i średnicą w kroku 3', () => {
        expect(css).toMatch(/#wizard-step-3 \.rury-table thead th\s*\{\s*position:\s*static;/);
    });

    it('pokazuje pojedynczą średnią kwotę przy alokacji transportu z różnicą grosza', () => {
        const container = { innerHTML: '' };
        const item = {
            uid: 'rur-1',
            productId: 'P1',
            name: 'Rura',
            unitPrice: 420,
            quantity: 20,
            discount: 0
        };
        const sandbox = {
            window: { orderEditMode: false, isRuryTransportSeparate: () => false },
            document: {
                getElementById: (id: string) => (id === 'offer-tab-summary-body' ? container : null)
            },
            getActiveItemsArray: () => [item],
            getSortedRuryItems: () => ({ flat: [{ entries: [{ item }] }] }),
            getProductDiameter: () => 300,
            getTransportAllocationCents: () => 85361,
            _moneyRoundTransport: (value: number) => Math.round(Number(value) * 100) / 100,
            fmt: (value: number) => Number(value).toFixed(2),
            escapeHtml: (value: string) => String(value),
            CATEGORIES: []
        };
        vm.createContext(sandbox);
        vm.runInContext(tabSrc, sandbox, { filename: 'offerSummaryTab.js' });
        vm.runInContext(
            'renderOfferSummaryTableTab({ totalTransports: 0 }, 0, { version: 1, items: [] })',
            sandbox
        );

        expect(container.innerHTML).toContain('42.68');
        expect(container.innerHTML).toContain('462.68');
        expect(container.innerHTML).not.toContain('42.68–42.69');
        expect(container.innerHTML).not.toContain('462.68–462.69');
        expect(container.innerHTML).toContain('9253.61 PLN');
    });

    it('pokazuje liczbę wiaderek w sztukach i pole ilości w sekcji zamówienia', () => {
        const container = { innerHTML: '' };
        const item = {
            uid: 'rur-1',
            productId: 'P1',
            name: 'Rura',
            unitPrice: 420,
            quantity: 20,
            discount: 0
        };
        const lubricantSummary = {
            dataset: {
                enabled: 'true',
                priceNetto: '225',
                quantityKg: '5',
                packageCount: '1',
                packageKg: '5'
            }
        };
        const sandbox = {
            window: { orderEditMode: false, isRuryTransportSeparate: () => false },
            document: {
                getElementById: (id: string) =>
                    id === 'offer-tab-summary-body'
                        ? container
                        : id === 'rury-lubricant-summary'
                          ? lubricantSummary
                          : null
            },
            getActiveItemsArray: () => [item],
            getSortedRuryItems: () => ({ flat: [{ entries: [{ item }] }] }),
            calculateTransports: () => ({ totalTransports: 0 }),
            getCostPerTrip: () => 0,
            getTransportAllocationCents: () => 0,
            getProductDiameter: () => 300,
            getRemainingQuantity: () => 20,
            isItemInAnyOrder: () => false,
            getRuryProductById: () => ({ category: 'Rury' }),
            _moneyRoundTransport: (value: number) => Math.round(Number(value) * 100) / 100,
            fmt: (value: number) => Number(value).toFixed(2),
            escapeHtml: (value: string) => String(value),
            escapeHtmlAttr: (value: string) => String(value),
            CATEGORIES: [],
            projectTransportAllocation: () => ({ version: 1, items: [] })
        };
        vm.createContext(sandbox);
        vm.runInContext(tabSrc, sandbox, { filename: 'offerSummaryTab.js' });
        vm.runInContext(
            'renderOfferSummaryTableTab({ totalTransports: 0 }, 0, { version: 1, items: [] })',
            sandbox
        );

        expect(container.innerHTML).toContain('1 szt.');
        expect(container.innerHTML).toContain('id="offer-summary-lubricant-packages"');
        expect(container.innerHTML).toMatch(
            /id="offer-summary-lubricant-packages"[^>]*readonly[^>]*aria-readonly="true"/
        );
    });
});
