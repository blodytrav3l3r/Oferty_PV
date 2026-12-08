import {
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    BorderStyle,
    ShadingType
} from 'docx';
import { DOCX_COLORS } from '../colors';
import { FONT, COLOR_GRAY_HEADER, COLOR_WHITE, COLOR_BG_SUMMARY, CELL_BORDERS } from '../constants';

const SZ_RURY_DH = 20; // 10pt
const SZ_RURY_TH = 14; // 7pt
const SZ_RURY_TB = 16; // 8pt
const SZ_RURY_PID = 14; // 7pt
import { fmtCurrency, textCell } from '../helpers';
import {
    isRuryTransportSeparateFlag,
    projectRuryTransportAllocation,
    resolveRuryTransportTotal
} from '../../ruryTransport';
import { roundMoney } from '../../../utils/money';

const CATEGORY_ORDER = [
    'Rury Betonowe',
    'Rury Żelbetowe KL. A',
    'Rury Żelbetowe KL. S',
    'Duże Rury Żelbetowe',
    'Rury Jajowe Betonowe',
    'Rury Jajowe Żelbetowe',
    'Akcesoria PEHD',
    'Uszczelki',
    'Zabezpieczenie transportu'
];

function getDiameter(id: string): number {
    const parts = id.split('-');
    if (parts.length >= 3) {
        const code = parseInt(parts[2]);
        if (!isNaN(code) && code > 0) return code * 100;
    }
    return 99999;
}

function isBosy(item: Record<string, unknown>): boolean {
    const name = String(item.name ?? '').toLowerCase();
    const id = String(item.productId ?? '');
    return name.includes('bosy') || id.endsWith('-B00');
}

/**
 * Transport do wiersza TR-RURY: z zapisanych pól oferty, fallback z wagi
 * pozycji (zamówienia nie trzymają licznika). Zwraca zero, gdy transport
 * jest wliczony w ceny pozycji (wtedy koszt dzieli `distributeTotal`
 * w `buildItemsTable`, a wiersza brak).
 */
export function resolveRuryTransport(
    offerData: Record<string, unknown>,
    items: Record<string, unknown>[]
): { total: number; trips: number } {
    if (!isRuryTransportSeparateFlag(offerData.transportSeparate)) return { total: 0, trips: 0 };
    const total = resolveRuryTransportTotal(offerData, items);
    if (!(total > 0)) return { total: 0, trips: 0 };
    const storedTrips = Number(offerData.transportCount ?? 0);
    if (storedTrips > 0) return { total, trips: Math.round(storedTrips * 100) / 100 };
    const perTrip = Number(offerData.transportCostPerTrip ?? 0);
    const trips = perTrip > 0 ? total / perTrip : 0;
    return { total, trips: Math.round(trips * 100) / 100 };
}

function getCategory(item: Record<string, unknown>): string {
    return String(item.category ?? 'Inne');
}

export function buildItemsTable(
    items: Record<string, unknown>[],
    transport?: { total: number; trips: number },
    opts?: { separate?: boolean; distributeTotal?: number; allocation?: unknown }
): {
    paragraphs: (Paragraph | Table)[];
    grandTotal: number;
} {
    const paragraphs: (Paragraph | Table)[] = [];
    let grandTotal = 0;
    let globalLp = 1;

    // Cena wliczona: koszt dzielony wagowo na pozycje (lustro frontendu),
    // wiersza TR-RURY brak. Osobna pozycja: koszt tylko wierszem.
    const separate = !!opts?.separate;
    const distributeTotal = !separate ? Number(opts?.distributeTotal ?? 0) || 0 : 0;
    const transportProjection =
        distributeTotal > 0
            ? projectRuryTransportAllocation(items, distributeTotal, opts?.allocation)
            : [];
    const allocationByItem = new Map(
        transportProjection.map((allocation) => [items[allocation.index], allocation])
    );
    const transportShares = items.map(
        (item) => (allocationByItem.get(item)?.totalCents ?? 0) / 100
    );
    const transportDistributed = transportShares.some((s) => s > 0);

    // Group by category → diameter
    const groupedByCat: Record<string, Record<string, Record<string, unknown>[]>> = {};
    for (const item of items) {
        const cat = getCategory(item);
        if (!groupedByCat[cat]) groupedByCat[cat] = {};
        const diam = getDiameter(String(item.productId ?? ''));
        const diamKey = diam < 99999 ? `DN ${diam}` : 'Inne';
        if (!groupedByCat[cat][diamKey]) groupedByCat[cat][diamKey] = [];
        groupedByCat[cat][diamKey].push(item);
    }

    const sortedCats = Object.keys(groupedByCat).sort((a, b) => {
        const ia = CATEGORY_ORDER.indexOf(a);
        const ib = CATEGORY_ORDER.indexOf(b);
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    const thStyle = {
        bold: true,
        size: SZ_RURY_TH,
        fill: COLOR_GRAY_HEADER,
        color: COLOR_WHITE,
        alignment: AlignmentType.CENTER
    };

    for (const cat of sortedCats) {
        const diamGroups = groupedByCat[cat];
        let catTotal = 0;

        const sortedDiams = Object.keys(diamGroups).sort((a, b) => {
            const da = parseInt(a.replace('DN ', '')) || 99999;
            const db = parseInt(b.replace('DN ', '')) || 99999;
            return da - db;
        });

        paragraphs.push(
            new Paragraph({
                children: [
                    new TextRun({
                        text: cat,
                        bold: true,
                        size: SZ_RURY_DH,
                        font: FONT,
                        color: COLOR_GRAY_HEADER
                    })
                ],
                spacing: { before: 120, after: 40 },
                border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: COLOR_GRAY_HEADER } }
            })
        );

        const rows: TableRow[] = [];
        rows.push(
            new TableRow({
                tableHeader: true,
                children: [
                    textCell('Lp.', { ...thStyle, width: 5 }),
                    textCell('Nazwa / Indeks', { ...thStyle, width: 52 }),
                    textCell('Dł. [m]', { ...thStyle, width: 10 }),
                    textCell('Ilość [szt.]', { ...thStyle, width: 10 }),
                    textCell('Cena jedn.', { ...thStyle, width: 11 }),
                    textCell('Suma netto [PLN]', { ...thStyle, width: 12 })
                ]
            })
        );

        for (const diamKey of sortedDiams) {
            const itemsInDiam = [...diamGroups[diamKey]].sort((a, b) => {
                const aBB = isBosy(a);
                const bBB = isBosy(b);
                if (aBB !== bBB) return aBB ? -1 : 1;
                return Number(a.lengthM ?? 0) - Number(b.lengthM ?? 0);
            });

            for (const item of itemsInDiam) {
                const name = String(item.name ?? '');
                const productId = String(item.productId ?? '');
                const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
                const quantity = Number(item.quantity ?? 1);
                const discount = Number(item.discount ?? 0);
                const lengthM = Number(item.lengthM ?? 0);
                const meters = Number(item.meters ?? 0);
                const hasLength = lengthM > 0;
                const pehdType = String(item.pehdType ?? '');
                const pehdCost = Number(item.pehdCostPerUnit ?? 0);
                const surcharge = Number(item.surcharge ?? 0);
                const allocation = allocationByItem.get(item);
                const fractionalTransportCents = allocation?.segments
                    ? 0
                    : (allocation?.totalCents ?? 0);
                const baseUnitPrice = roundMoney(
                    unitPrice * (1 - discount / 100) + pehdCost + surcharge
                );
                const segments = allocation?.segments?.length
                    ? allocation.segments
                    : [{ quantity, transportCentsPerUnit: 0 }];
                const rowFill = globalLp % 2 !== 0 ? undefined : DOCX_COLORS.rowAlt;

                const nameRuns: TextRun[] = [
                    new TextRun({
                        text: name,
                        size: SZ_RURY_TB,
                        font: FONT,
                        color: DOCX_COLORS.titleText
                    })
                ];
                if (pehdType === 'PEHD-3MM')
                    nameRuns.push(
                        new TextRun({
                            text: ' PEHD 3mm',
                            size: SZ_RURY_TB,
                            font: FONT,
                            color: DOCX_COLORS.titleText
                        })
                    );
                if (pehdType === 'PEHD-4MM')
                    nameRuns.push(
                        new TextRun({
                            text: ' PEHD 4mm',
                            size: SZ_RURY_TB,
                            font: FONT,
                            color: DOCX_COLORS.titleText
                        })
                    );

                if (fractionalTransportCents > 0) {
                    nameRuns.push(
                        new TextRun({
                            text: `\nTransport wliczony: ${fmtCurrency(fractionalTransportCents / 100)} PLN`,
                            size: SZ_RURY_PID,
                            font: FONT,
                            color: DOCX_COLORS.headerText
                        })
                    );
                }

                for (const segment of segments) {
                    const segmentMeters = hasLength
                        ? meters > 0
                            ? (meters / quantity) * segment.quantity
                            : (lengthM / 1000) * segment.quantity
                        : 0;
                    const segmentNetto = roundMoney(
                        baseUnitPrice * segment.quantity +
                            (fractionalTransportCents > 0
                                ? (fractionalTransportCents / 100) * (segment.quantity / quantity)
                                : (segment.transportCentsPerUnit * segment.quantity) / 100)
                    );
                    const displayedUnitPrice = roundMoney(
                        baseUnitPrice +
                            (fractionalTransportCents > 0 ? 0 : segment.transportCentsPerUnit / 100)
                    );
                    catTotal += segmentNetto;
                    grandTotal += segmentNetto;
                    rows.push(
                        new TableRow({
                            children: [
                                textCell(String(globalLp), {
                                    size: SZ_RURY_TB,
                                    alignment: AlignmentType.CENTER,
                                    fill: rowFill
                                }),
                                new TableCell({
                                    children: [
                                        new Paragraph({
                                            children: nameRuns,
                                            spacing: { before: 15, after: 0 }
                                        }),
                                        new Paragraph({
                                            children: [
                                                new TextRun({
                                                    text: productId,
                                                    size: SZ_RURY_PID,
                                                    font: FONT,
                                                    color: DOCX_COLORS.headerText
                                                })
                                            ],
                                            spacing: { before: 0, after: 15 }
                                        })
                                    ],
                                    shading: rowFill
                                        ? { type: ShadingType.SOLID, color: rowFill, fill: rowFill }
                                        : undefined,
                                    borders: CELL_BORDERS
                                }),
                                textCell(hasLength ? segmentMeters.toFixed(2) : '\u2014', {
                                    size: SZ_RURY_TB,
                                    alignment: AlignmentType.CENTER,
                                    fill: rowFill
                                }),
                                textCell(
                                    segment.quantity.toLocaleString('pl-PL', {
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 2
                                    }),
                                    {
                                        size: SZ_RURY_TB,
                                        alignment: AlignmentType.CENTER,
                                        fill: rowFill
                                    }
                                ),
                                textCell(fmtCurrency(displayedUnitPrice), {
                                    size: SZ_RURY_TB,
                                    alignment: AlignmentType.RIGHT,
                                    fill: rowFill
                                }),
                                textCell(fmtCurrency(segmentNetto), {
                                    bold: true,
                                    size: SZ_RURY_TB,
                                    alignment: AlignmentType.RIGHT,
                                    fill: rowFill
                                })
                            ]
                        })
                    );
                }
                globalLp++;
            }
        }

        rows.push(
            new TableRow({
                children: [
                    textCell('', { columnSpan: 4, fill: COLOR_BG_SUMMARY, size: SZ_RURY_TB }),
                    textCell('Suma:', {
                        bold: true,
                        size: SZ_RURY_TB,
                        alignment: AlignmentType.RIGHT,
                        fill: COLOR_BG_SUMMARY
                    }),
                    textCell(`${fmtCurrency(catTotal)} PLN`, {
                        bold: true,
                        size: SZ_RURY_TB,
                        alignment: AlignmentType.CENTER,
                        fill: COLOR_BG_SUMMARY
                    })
                ]
            })
        );

        paragraphs.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
    }

    // Wiersz TR-RURY tylko przy osobnej pozycji. Przy cenie wliczonej koszt
    // siedzi w pozycjach; fallback (brak wagi do podziału) pokazuje wiersz,
    // żeby koszt nie zniknął z dokumentu.
    let rowTransportTotal = Number(transport?.total ?? 0);
    if (!(rowTransportTotal > 0) && !separate && distributeTotal > 0 && !transportDistributed) {
        rowTransportTotal = distributeTotal;
    }
    if (rowTransportTotal > 0) {
        const trips = Number(transport?.trips ?? 0);
        const tripsLabel = trips > 0 ? `${trips} kurs.` : `${items.length} poz.`;
        grandTotal += rowTransportTotal;
        const trRows: TableRow[] = [
            new TableRow({
                children: [
                    textCell('Transport bez rozładunku', {
                        bold: true,
                        size: SZ_RURY_TB,
                        alignment: AlignmentType.CENTER
                    }),
                    textCell(tripsLabel, {
                        size: SZ_RURY_TB,
                        alignment: AlignmentType.CENTER
                    }),
                    textCell(`${fmtCurrency(rowTransportTotal)} PLN`, {
                        bold: true,
                        size: SZ_RURY_TB,
                        alignment: AlignmentType.CENTER
                    })
                ]
            })
        ];
        paragraphs.push(
            new Table({ rows: trRows, width: { size: 100, type: WidthType.PERCENTAGE } })
        );
    }

    return { paragraphs, grandTotal };
}

export function buildLubricantSectionTable(
    lubricant: { quantityKg: number; priceNetto: number },
    lineNumber: number
): (Paragraph | Table)[] {
    const quantityKg = Number(lubricant.quantityKg) || 0;
    const priceNetto = roundMoney(Number(lubricant.priceNetto) || 0);
    const unitPricePerKg = quantityKg > 0 ? roundMoney(priceNetto / quantityKg) : 0;
    const thStyle = {
        bold: true,
        size: SZ_RURY_TH,
        fill: COLOR_GRAY_HEADER,
        color: COLOR_WHITE,
        alignment: AlignmentType.CENTER
    };
    const rowFill = lineNumber % 2 === 0 ? DOCX_COLORS.rowAlt : undefined;
    const quantityLabel = quantityKg.toLocaleString('pl-PL', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
    const heading = new Paragraph({
        children: [
            new TextRun({
                text: 'Środek poślizgowy',
                bold: true,
                size: SZ_RURY_DH,
                font: FONT,
                color: COLOR_GRAY_HEADER
            })
        ],
        spacing: { before: 120, after: 40 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: COLOR_GRAY_HEADER } }
    });
    const rows = [
        new TableRow({
            tableHeader: true,
            children: [
                textCell('Lp.', { ...thStyle, width: 5 }),
                textCell('Nazwa / Indeks', { ...thStyle, width: 52 }),
                textCell('Dł. [m]', { ...thStyle, width: 10 }),
                textCell('Ilość [kg]', { ...thStyle, width: 10 }),
                textCell('Cena jedn. [PLN/kg]', { ...thStyle, width: 11 }),
                textCell('Suma netto [PLN]', { ...thStyle, width: 12 })
            ]
        }),
        new TableRow({
            children: [
                textCell(String(lineNumber), {
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.CENTER,
                    fill: rowFill
                }),
                textCell('Środek poślizgowy', { size: SZ_RURY_TB, fill: rowFill }),
                textCell('—', { size: SZ_RURY_TB, alignment: AlignmentType.CENTER, fill: rowFill }),
                textCell(`${quantityLabel} kg`, {
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.CENTER,
                    fill: rowFill
                }),
                textCell(fmtCurrency(unitPricePerKg), {
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.RIGHT,
                    fill: rowFill
                }),
                textCell(fmtCurrency(priceNetto), {
                    bold: true,
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.RIGHT,
                    fill: rowFill
                })
            ]
        }),
        new TableRow({
            children: [
                textCell('', { columnSpan: 4, fill: COLOR_BG_SUMMARY, size: SZ_RURY_TB }),
                textCell('Suma:', {
                    bold: true,
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.RIGHT,
                    fill: COLOR_BG_SUMMARY
                }),
                textCell(`${fmtCurrency(priceNetto)} PLN`, {
                    bold: true,
                    size: SZ_RURY_TB,
                    alignment: AlignmentType.CENTER,
                    fill: COLOR_BG_SUMMARY
                })
            ]
        })
    ];
    return [heading, new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } })];
}
