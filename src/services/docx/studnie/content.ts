/**
 * StudnieDocx — Statyczne warunki handlowe i tabele transportowe
 *
 * Zawiera całą statyczną treść tekstową dla dokumentu oferty:
 * warunki handlowe, cennik zabezpieczeń transportu oraz cennik pętli transportowych.
 */

import { Paragraph, TextRun, Table, TableRow, WidthType, AlignmentType } from 'docx';
import { DOCX_COLORS } from '../colors';
import {
    FONT,
    COLOR_GRAY_HEADER,
    COLOR_BG_SUMMARY,
    SZ_TERMS,
    SZ_TERMS_TABLE,
    SZ_TERMS_HEADER,
    SZ_THANKS
} from '../constants';
import { documentProfile } from '../profile';
import { textCell } from '../helpers';

// ─── Warunki statyczne (Static Terms) ───────────────────────────────

export function buildStaticTerms(): (Paragraph | Table)[] {
    const result: (Paragraph | Table)[] = [];

    result.push(
        new Paragraph({
            children: [
                new TextRun({
                    text: 'Informacje dodatkowe i ogólne warunki:',
                    bold: true,
                    size: SZ_TERMS_HEADER,
                    font: FONT,
                    color: COLOR_GRAY_HEADER
                })
            ],
            spacing: { before: 150, after: 50 }
        })
    );

    const addP = (text: string, opts?: { bold?: boolean; marginTop?: number }) => {
        result.push(
            new Paragraph({
                children: [
                    new TextRun({
                        text,
                        size: SZ_TERMS,
                        font: FONT,
                        color: DOCX_COLORS.labelText,
                        bold: opts?.bold
                    })
                ],
                spacing: { before: opts?.marginTop ?? 60, after: 0 },
                alignment: AlignmentType.JUSTIFIED
            })
        );
    };

    for (const term of documentProfile.studnie) {
        addP(term.text, term.opts);
        if (term.afterTable === 'transport_security') {
            result.push(buildTransportSecurityTable());
        }
        if (term.afterTable === 'transport_loops') {
            result.push(buildTransportLoopsTable());
        }
    }

    result.push(
        new Paragraph({
            children: [
                new TextRun({
                    text: 'Dziękujemy Państwu za zainteresowanie ofertą naszej firmy i mamy nadzieję na dalszą owocną współpracę.',
                    bold: true,
                    size: SZ_THANKS,
                    font: FONT,
                    color: DOCX_COLORS.labelText
                })
            ],
            spacing: { before: 100, after: 40 }
        })
    );

    return result;
}

function buildTransportSecurityTable(): Table {
    const thStyle = {
        bold: true,
        size: SZ_TERMS_TABLE,
        fill: COLOR_BG_SUMMARY,
        alignment: AlignmentType.CENTER
    };
    const tdStyle = { size: SZ_TERMS_TABLE };
    const tdcStyle = { size: SZ_TERMS_TABLE, alignment: AlignmentType.CENTER };

    const rows: TableRow[] = [
        new TableRow({
            children: [
                textCell('Zabezpieczenie transportu wg średnicy rur', { ...thStyle, width: 35 }),
                textCell('Cena netto [PLN]', { ...thStyle, width: 15 }),
                textCell('Zabezpieczenie transportu wg średnicy rur', { ...thStyle, width: 35 }),
                textCell('Cena netto [PLN]', { ...thStyle, width: 15 })
            ]
        })
    ];

    const half = Math.ceil(documentProfile.security.length / 2);
    for (let i = 0; i < half; i++) {
        const left = documentProfile.security[i];
        const right =
            i + half < documentProfile.security.length ? documentProfile.security[i + half] : null;

        const rightLabel = right ? `Zabezpieczenie transportu ${right[0]}` : '';

        rows.push(
            new TableRow({
                children: [
                    textCell(`Zabezpieczenie transportu ${left[0]}`, { ...tdStyle }),
                    textCell(left[1], { ...tdcStyle }),
                    textCell(rightLabel, { ...tdStyle }),
                    textCell(right ? right[1] : '', { ...tdcStyle })
                ]
            })
        );
    }

    return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

/** Ceny pętli transportowych według średnicy studni */

function buildTransportLoopsTable(): Table {
    const thStyle = {
        bold: true,
        size: SZ_TERMS_TABLE,
        fill: COLOR_BG_SUMMARY,
        alignment: AlignmentType.CENTER
    };
    const tdStyle = { size: SZ_TERMS_TABLE };
    const tdcStyle = { size: SZ_TERMS_TABLE, alignment: AlignmentType.CENTER };

    const rows: TableRow[] = [
        new TableRow({
            children: [
                textCell('Pętle transportowe wg średnic studni', { ...thStyle, width: 40 }),
                textCell('Oznaczenie pętli', { ...thStyle, width: 15 }),
                textCell('Cena za sztukę [PLN]', { ...thStyle, width: 15 }),
                textCell('Ilość szt. na komplet', { ...thStyle, width: 15 }),
                textCell('Cena kompletu [PLN]', { ...thStyle, width: 15 })
            ]
        })
    ];

    for (const [name, oznaczenie, cena, ilosc, komplet] of documentProfile.loops) {
        rows.push(
            new TableRow({
                children: [
                    textCell(name, { ...tdStyle }),
                    textCell(oznaczenie, { ...tdcStyle }),
                    textCell(cena, { ...tdcStyle }),
                    textCell(ilosc, { ...tdcStyle }),
                    textCell(komplet, { ...tdcStyle })
                ]
            })
        );
    }

    return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}
