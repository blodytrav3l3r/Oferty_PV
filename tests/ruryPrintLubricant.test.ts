import { buildSummarySection as buildDocxSummary } from '../src/services/docx/rury/sections';
import { buildLubricantSectionTable } from '../src/services/docx/rury/tables';
import { buildRurySectionHTML } from '../src/services/pdf/ruryHtml';
import type { RuryOfferData } from '../src/services/pdf/types';

jest.mock('../src/services/pdf/offerUsers', () => ({
    buildContactSectionHTML: jest.fn()
}));

describe('wiersz środka poślizgowego na wydrukach rur', () => {
    it('renderuje środek jako sekcję pozycji podobną do zabezpieczenia transportu', () => {
        const data = {
            items: [],
            lubricant: { enabled: true, quantityKg: 5, packageKg: 5, priceNetto: 225 }
        } as unknown as RuryOfferData;

        const pdf = buildRurySectionHTML(data);
        const docx = buildLubricantSectionTable({ quantityKg: 5, priceNetto: 225 }, 1);
        const docxSection = JSON.stringify(docx);
        const docxSummary = JSON.stringify(buildDocxSummary(225));

        expect(pdf.tables).toContain('<div class="cat-header">Środek poślizgowy</div>');
        expect(pdf.tables).toContain('Ilość [kg]');
        expect(pdf.tables).toContain('5 kg');
        expect(pdf.tables).toContain('45,00');
        expect(pdf.tables).toContain('225,00 PLN');
        expect(pdf.summary).not.toContain('Środek poślizgowy');
        expect(pdf.summary).toContain('225,00 PLN');
        expect(pdf.tables).not.toContain('wiader');
        expect(docxSection).toContain('Środek poślizgowy');
        expect(docxSection).toContain('Ilość [kg]');
        expect(docxSection).toContain('5 kg');
        expect(docxSection).toContain('45,00');
        expect(docxSection).toContain('225,00 PLN');
        expect(docxSection).not.toContain('wiader');
        expect(docxSummary).not.toContain('Środek poślizgowy');
        expect(docxSummary).toContain('225,00 PLN');
    });
});
