import { buildSummarySection as buildDocxSummary } from '../src/services/docx/rury/sections';
import { buildRurySectionHTML } from '../src/services/pdf/ruryHtml';
import type { RuryOfferData } from '../src/services/pdf/types';

jest.mock('../src/services/pdf/offerUsers', () => ({
    buildContactSectionHTML: jest.fn()
}));

describe('wiersz środka poślizgowego na wydrukach rur', () => {
    it('pokazuje nazwę, ilość w kg i cenę w osobnych kolumnach PDF i DOCX', () => {
        const data = {
            items: [],
            lubricant: { enabled: true, quantityKg: 5, packageKg: 5, priceNetto: 225 }
        } as unknown as RuryOfferData;

        const pdf = buildRurySectionHTML(data);
        const docx = buildDocxSummary(225, { quantityKg: 5, packageKg: 5, priceNetto: 225 });
        const docxText = JSON.stringify(docx);

        expect(pdf.summary).toContain(
            '<td class="text-center" style="width:50%;">Środek poślizgowy</td>'
        );
        expect(pdf.summary).toContain('<td class="text-center" style="width:20%;">5 kg</td>');
        expect(pdf.summary).toContain('<td class="text-center" style="width:30%;">225,00 PLN</td>');
        expect(pdf.summary).not.toContain('wiader');
        expect(docxText).toContain('Środek poślizgowy');
        expect(docxText).toContain('5 kg');
        expect(docxText).toContain('225,00 PLN');
        expect(docxText).not.toContain('wiader');
    });
});
