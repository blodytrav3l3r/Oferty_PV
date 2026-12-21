import { Document, Packer } from 'docx';
import JSZip from 'jszip';
import { buildStaticTerms as rury } from '../src/services/docx/rury/content';
import { buildStaticTerms as studnie } from '../src/services/docx/studnie/content';
import { buildRuryStaticTermsHTML } from '../src/services/pdf/ruryHtml';
import { readFileSync } from 'node:fs';
import profile from '../src/services/docx/documentProfile.json';

jest.mock('../src/prismaClient', () => ({}));

describe('Warunki handlowe profilu dokumentów', () => {
    it.each([
        ['rury', rury],
        ['studnie', studnie]
    ] as const)('DOCX %s zawiera wyłącznie warunki aktywnego profilu', async (kind, build) => {
        const document = new Document({ sections: [{ children: build() }] });
        const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
        const xml = await archive.file('word/document.xml')!.async('string');
        const text = xml
            .replace(/<[^>]+>/g, '')
            .replaceAll('&quot;', '"')
            .replaceAll('&apos;', "'")
            .replaceAll('&lt;', '<')
            .replaceAll('&gt;', '>')
            .replaceAll('&amp;', '&');
        for (const term of profile[kind]) expect(text).toContain(term.text.trim());
        if (profile.example) {
            expect(text).toContain('Dokument przykładowy');
            expect(xml).not.toContain('<w:tbl>');
            expect(text).not.toMatch(/36 miesięcy gwarancji|kaucją|50 tys\. PLN/);
        }
    });

    it('PDF rur korzysta z osobnego szablonu warunków', () => {
        const terms = readFileSync('public/templates/warunkiRury.html', 'utf8').trim();
        expect(buildRuryStaticTermsHTML()).toBe(terms);
        expect(terms).toContain('Informacje dodatkowe i ogólne warunki:');
    });
});
