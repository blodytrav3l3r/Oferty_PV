import fs from 'fs';
import path from 'path';

describe('frontend: baner kontekstu oferty studni', () => {
    const offerPartial = fs.readFileSync(
        path.join(process.cwd(), 'public/partials/studnie/offer.html'),
        'utf-8'
    );
    const globals = fs.readFileSync(
        path.join(process.cwd(), 'public/js/studnie/globals.js'),
        'utf-8'
    );

    it('nie renderuje banera „Nowa oferta — Dodaj produkty w zakładce Konfiguracja”', () => {
        expect(offerPartial).not.toContain('offer-context-banner-studnie');
        expect(globals).not.toContain('offer-context-banner-studnie');
        expect(globals).not.toContain('Dodaj produkty w zakładce');
        expect(globals).toContain('if (window.lucide) lucide.createIcons();');
    });
});
