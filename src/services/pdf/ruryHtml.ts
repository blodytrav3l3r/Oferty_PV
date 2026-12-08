import path from 'path';
import { DOCX_COLORS } from '../docx/colors';
import { escapeHtml, formatDatePL, computeUnitPriceNetto } from './helpers';
import { isRuryTransportSeparateFlag, projectRuryTransportAllocation } from '../ruryTransport';
import { buildContactSectionHTML } from './offerUsers';
import type { RuryOfferData } from './types';
import { loadPdfTemplate } from './templateCache';
import { loadLetterheadBase64 } from './letterhead';
import { resolvePublicDir } from '../../utils/paths';
import { roundMoney } from '../../utils/money';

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

const getProductCategory = (item: Record<string, unknown>): string => {
    return String(item.category ?? 'Inne');
};
const getProductDiameter = (item: Record<string, unknown>): number => {
    const id = String(item.productId ?? '');
    const parts = id.split('-');
    if (parts.length >= 3) {
        const code = parseInt(parts[2]);
        if (!isNaN(code) && code > 0) return code * 100;
    }
    return 99999;
};
const isBosy = (item: Record<string, unknown>): boolean => {
    const name = String(item.name ?? '').toLowerCase();
    const id = String(item.productId ?? '');
    return name.includes('bosy') || id.endsWith('-B00');
};

/**
 * Buduje sekcję treści oferty rur (tabele per kategoria + podsumowanie).
 * Współdzielona przez generateRuryHTML oraz wydruk łączny (rury + studnie).
 */
export function buildRurySectionHTML(data: RuryOfferData): {
    tables: string;
    summary: string;
    grandTotal: number;
} {
    const formatCurrency = (val: number) => {
        return val.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const fmtIntLocal = (val: number) => {
        return val.toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    };

    const items = data.items as Record<string, unknown>[];
    // Rozliczenie transportu jak na frontendzie: osobna pozycja → wiersz
    // TR-RURY; cena wliczona → koszt dzielony wagowo na pozycje (brak wiersza).
    const separateTransport = isRuryTransportSeparateFlag(data.transportSeparate);
    const transportTotal = Number(data.transportCost ?? 0);
    const transportProjection = separateTransport
        ? []
        : projectRuryTransportAllocation(items, transportTotal, data.transportAllocation);
    const allocationByItem = new Map(
        transportProjection.map((allocation) => [items[allocation.index], allocation])
    );
    const transportShares = items.map(
        (item) => (allocationByItem.get(item)?.totalCents ?? 0) / 100
    );
    const transportDistributed = transportShares.some((s) => s > 0);
    const groupedByCat: Record<string, Record<string, Record<string, unknown>[]>> = {};
    for (const item of items) {
        const cat = getProductCategory(item);
        if (!groupedByCat[cat]) groupedByCat[cat] = {};
        const diam = getProductDiameter(item);
        const diamKey = diam < 99999 ? `DN ${diam}` : 'Inne';
        if (!groupedByCat[cat][diamKey]) groupedByCat[cat][diamKey] = [];
        groupedByCat[cat][diamKey].push(item);
    }

    let tabelaPozycji = '';
    let grandTotalNet = 0;
    let globalLp = 1;
    const sortedCats = Object.keys(groupedByCat).sort((a, b) => {
        const ia = CATEGORY_ORDER.indexOf(a);
        const ib = CATEGORY_ORDER.indexOf(b);
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
    for (const cat of sortedCats) {
        const diamGroups = groupedByCat[cat];
        let catTotal = 0;

        const sortedDiams = Object.keys(diamGroups).sort((a, b) => {
            const da = parseInt(a.replace('DN ', '')) || 99999;
            const db = parseInt(b.replace('DN ', '')) || 99999;
            return da - db;
        });

        tabelaPozycji += `<div class="cat-section">
        <div class="cat-header">${cat}</div>
        <table class="offer-table">
          <thead>
            <tr>
              <th style="width:5%;">Lp.</th>
              <th>Nazwa / Indeks</th>
              <th style="width:10%;">Dł. [m]</th>
              <th style="width:10%;">Ilość [szt.]</th>
              <th style="width:11%;">Cena jedn.</th>
              <th class="nowrap">Suma netto [PLN]</th>
            </tr>
          </thead>
          <tbody>`;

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
                    computeUnitPriceNetto({
                        unitPrice,
                        discountPct: discount,
                        pehdCostPerUnit: pehdCost,
                        surcharge
                    })
                );
                const segments = allocation?.segments?.length
                    ? allocation.segments
                    : [{ quantity, transportCentsPerUnit: 0 }];

                let displayName = name;
                if (pehdType === 'PEHD-3MM') displayName += ' PEHD 3mm';
                if (pehdType === 'PEHD-4MM') displayName += ' PEHD 4mm';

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
                    grandTotalNet += segmentNetto;
                    const transportSubline =
                        fractionalTransportCents > 0
                            ? `<br><span style="font-size:6.5pt;color:#${DOCX_COLORS.headerText};">Transport wliczony: ${formatCurrency(fractionalTransportCents / 100)} PLN</span>`
                            : '';
                    tabelaPozycji += `<tr>
              <td class="text-center">${globalLp}</td>
              <td>${escapeHtml(displayName)}<br><span style="font-size:6.5pt;color:#${DOCX_COLORS.headerText};">${escapeHtml(productId)}</span>${transportSubline}</td>
              <td class="text-center">${hasLength ? segmentMeters.toFixed(2) : '\u2014'}</td>
              <td class="text-center">${fmtIntLocal(segment.quantity)}</td>
              <td class="text-right">${formatCurrency(displayedUnitPrice)}</td>
              <td class="text-right bold nowrap">${formatCurrency(segmentNetto)}</td>
            </tr>`;
                }
                globalLp++;
            }
        }

        tabelaPozycji += `<tr class="cat-summary-row">
          <td colspan="4"></td>
          <td class="text-right">Suma:</td>
          <td class="text-center bold">${formatCurrency(catTotal)} PLN</td>
        </tr>`;

        tabelaPozycji += '</tbody></table></div>';
    }

    const lubricant = data.lubricant;
    if (lubricant?.enabled && Number(lubricant.priceNetto) > 0) {
        const quantityKg = Number(lubricant.quantityKg) || 0;
        const priceNetto = Number(lubricant.priceNetto) || 0;
        const unitPricePerKg = quantityKg > 0 ? roundMoney(priceNetto / quantityKg) : 0;
        tabelaPozycji += `<div class="cat-section">
        <div class="cat-header">Środek poślizgowy</div>
        <table class="offer-table">
          <thead><tr>
            <th style="width:5%;">Lp.</th>
            <th>Nazwa / Indeks</th>
            <th style="width:10%;">Dł. [m]</th>
            <th style="width:10%;">Ilość [kg]</th>
            <th style="width:11%;">Cena jedn. [PLN/kg]</th>
            <th class="nowrap">Suma netto [PLN]</th>
          </tr></thead>
          <tbody>
            <tr>
              <td class="text-center">${globalLp}</td>
              <td>Środek poślizgowy</td>
              <td class="text-center">—</td>
              <td class="text-center">${fmtIntLocal(quantityKg)} kg</td>
              <td class="text-right">${formatCurrency(unitPricePerKg)}</td>
              <td class="text-right bold nowrap">${formatCurrency(priceNetto)}</td>
            </tr>
            <tr class="cat-summary-row">
              <td colspan="4"></td>
              <td class="text-right">Suma:</td>
              <td class="text-center bold">${formatCurrency(priceNetto)} PLN</td>
            </tr>
          </tbody>
        </table>
      </div>`;
        grandTotalNet += priceNetto;
    }

    // Osobna pozycja transportu (TR-RURY) przed SUMA NETTO. Przy cenie
    // wliczonej koszt siedzi już w pozycjach (dystrybucja wagowa wyżej),
    // więc wiersza brak. Fallback (brak wagi do podziału) pokazuje wiersz,
    // żeby koszt nie zniknął z dokumentu.
    const transportTrips = Number(data.transportCount ?? 0);
    let transportSummaryRow = '';
    if (transportTotal > 0 && (separateTransport || !transportDistributed)) {
        const tripsLabel = transportTrips > 0 ? `${transportTrips} kurs.` : `${items.length} poz.`;
        transportSummaryRow = `<tr>
        <td class="text-center" style="width:50%;">Transport bez rozładunku</td>
        <td class="text-center" style="width:20%;">${tripsLabel}</td>
        <td class="text-center" style="width:30%;">${formatCurrency(transportTotal)} PLN</td>
      </tr>`;
        grandTotalNet += transportTotal;
    }
    grandTotalNet = roundMoney(grandTotalNet);

    const podsumowanie = `<div class="summary-section">
    <table class="summary-table">
      ${transportSummaryRow}
      <tr class="grand-total">
        <td class="text-center" colspan="2" style="width:70%;">SUMA NETTO</td>
        <td class="text-center" style="width:30%;">${formatCurrency(grandTotalNet)} PLN</td>
      </tr>
    </table>
  </div>`;

    return { tables: tabelaPozycji, summary: podsumowanie, grandTotal: grandTotalNet };
}

export async function generateRuryHTML(data: RuryOfferData): Promise<string> {
    const validityString = data.validity || `${data.validityDays} dni`;
    const isOrder = data.documentType === 'order';
    const docNumber = isOrder && data.orderNumber ? data.orderNumber : data.offerNumber;
    const titleText = isOrder ? `ZAMÓWIENIE ${docNumber}` : `OFERTA HANDLOWA ${docNumber}`;
    const validitySection = isOrder
        ? ''
        : `<div><strong>Data ważności oferty:</strong> ${escapeHtml(validityString)}</div>`;

    const templatePath = path.join(resolvePublicDir(), 'templates', 'ofertaRury.html');
    const template = loadPdfTemplate(templatePath);

    const letterhead = loadLetterheadBase64();
    const naglowekBase64 = letterhead.header;
    const stopkaBase64 = letterhead.footer;

    const daneKlienta = `
    <div><strong>${escapeHtml(data.clientName)}</strong></div>
    ${data.clientAddress ? `<div>${escapeHtml(data.clientAddress)}</div>` : ''}
    ${data.clientNip ? `<div>NIP: ${escapeHtml(data.clientNip)}</div>` : ''}
    ${data.clientNumber ? `<div>Kod kontrahenta: ${escapeHtml(data.clientNumber)}</div>` : ''}
    ${data.clientPhone ? `<div>Kontakt: ${escapeHtml(data.clientPhone)}</div>` : ''}
  `.trim();

    const daneInwestycji = `
    ${data.investName ? `<div><strong>Symbol oferty - Obiekt:</strong> ${escapeHtml(data.investName)}</div>` : '<div>\u2014</div>'}
    ${data.investAddress ? `<div>Adres: ${escapeHtml(data.investAddress)}</div>` : ''}
    ${data.investContractor ? `<div>Wykonawca: ${escapeHtml(data.investContractor)}</div>` : ''}
    ${data.investLocationDescription ? `<div>Opis lokalizacji: ${escapeHtml(data.investLocationDescription)}</div>` : ''}
    ${(data.investContacts || [])
        .map((contact) => {
            const details = [contact.name, contact.phone, contact.email].filter(Boolean).join(', ');
            return details ? `<div>Kontakt na budowie: ${escapeHtml(details)}</div>` : '';
        })
        .join('')}
  `.trim();

    const { tables, summary } = buildRurySectionHTML(data);

    // D-014: uszkodzony blob JSON = best-effort render, ale dokument MUSI być
    // jawnie oznaczony, żeby nie wyglądał na ważny dokument prawny.
    const corruptedBanner = data.dataCorrupted
        ? '<div style="border:2pt solid #c00;color:#c00;font-weight:700;text-align:center;padding:8px;margin:10px 0;">DANE_USZKODZONE — dokument wygenerowany z niepełnych danych (uszkodzony zapis oferty/zamówienia). Nie używać jako ważny dokument.</div>'
        : '';

    let sekcjaUwagi = '';
    if (data.notes) {
        sekcjaUwagi += `<div class="notes-section"><div class="note-box">${escapeHtml(data.notes).replace(/\n/g, '<br>')}</div></div>`;
    }
    if (data.paymentTerms) {
        sekcjaUwagi += `<div class="conditions" style="margin-top:10px;"><div><strong>Warunki płatności:</strong> ${escapeHtml(data.paymentTerms).replace(/\n/g, '<br>')}</div></div>`;
    }

    const warunkiStatyczne = buildRuryStaticTermsHTML();

    const daneKontaktowe = buildContactSectionHTML(
        data.authorUser || null,
        data.guardianUser || null
    );

    let html = template;
    html = html.replace(/\{\{TYTUL_DOKUMENTU\}\}/g, escapeHtml(titleText));
    html = html.replace(/\{\{VALIDITY_SECTION\}\}/g, validitySection);
    html = html.replace(/\{\{NR_OFERTY\}\}/g, escapeHtml(docNumber));
    html = html.replace(/\{\{DATA_OFERTY\}\}/g, formatDatePL(data.createdAt));
    html = html.replace(/\{\{DATA_WAZNOSCI\}\}/g, escapeHtml(validityString));
    html = html.replace(/\{\{DANE_KLIENTA\}\}/g, daneKlienta);
    html = html.replace(/\{\{DANE_INWESTYCJI\}\}/g, daneInwestycji);
    html = html.replace(/\{\{TABELA_POZYCJI\}\}/g, corruptedBanner + tables);
    html = html.replace(/\{\{TABELA_TRANSPORTU\}\}/g, '');
    html = html.replace(/\{\{PODSUMOWANIE\}\}/g, summary);
    html = html.replace(/\{\{SEKCJA_UWAGI\}\}/g, sekcjaUwagi);
    html = html.replace(/\{\{WARUNKI_STATYCZNE\}\}/g, warunkiStatyczne);
    html = html.replace(/\{\{DANE_KONTAKTOWE\}\}/g, daneKontaktowe);
    html = html.replace(/\{\{BASE_URL\}\}\/images\/letterhead-header\.png/g, naglowekBase64);
    html = html.replace(/\{\{BASE_URL\}\}\/images\/letterhead-footer\.png/g, stopkaBase64);
    html = html.replace(/\{\{BASE_URL\}\}/g, '');

    return html;
}

function buildRuryStaticTermsHTML(): string {
    return `
    <span style="font-size:9pt;font-weight:700;color:#${DOCX_COLORS.headerText};margin-bottom:5px;display:block;">Informacje dodatkowe i ogólne warunki:</span>

    <p>Transport rur w średnicach DN 300 – DN 2200 odbywa się na jednorazowych podkładach drewnianych jako „Zabezpieczenie transportu". Koszt podkładów zostanie zafakturowany na fakturze VAT wg poniższego zestawienia (wartości w tabeli podają cenę Zabezpieczenia transportu do jednej sztuki rury).</p>

    <table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:7.5pt;">
      <thead>
        <tr style="background:#${DOCX_COLORS.headerBg};">
          <th style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:4px;">Zabezpieczenie transportu wg średnicy rur</th>
          <th style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:4px;">Cena netto [PLN]</th>
          <th style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:4px;">Zabezpieczenie transportu wg średnicy rur</th>
          <th style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:4px;">Cena netto [PLN]</th>
        </tr>
      </thead>
      <tbody>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 300</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">13,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1400</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">90,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 400</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">13,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1500</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">90,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 500</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">14,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1600</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">90,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 600</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">20,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1800</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">230,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 800</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">20,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 2000</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">310,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1000</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">40,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 2200</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">310,00</td></tr>
        <tr><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu DN 1200</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">50,00</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;">Zabezpieczenie transportu WPUST ULICZNY</td><td style="border:0.5pt solid #${DOCX_COLORS.tableBorder};padding:3px;text-align:center;">14,00</td></tr>
      </tbody>
    </table>

    <p>Dla rur powyżej średnicy DN1200 oferujemy kotwy montażowe 45 PLN/szt. w rurze są montowane dwie kotwy.<br />Sprzęgi uniwersalne mogą być przez nas dostarczane za kaucją 2300 PLN/szt., na wyraźne zamówienie. Po zwrocie w stanie nieuszkodzonym zostanie z kaucji potrącone 40% jako koszty własne P.V. Prefabet S.A. i amortyzacja.</p>

    <p>Do montażu rur i studni P.V. Prefabet Kluczbork S.A. oferuje środek poślizgowy w wiaderkach 5kg w cenie 225 PLN.<br />Dedykowany środek poślizgowy ułatwia montaż, nie wpływa negatywnie na uszczelki przez co gwarantujemy szczelność naszych wyrobów. W celu prawidłowego montażu rur i studni do każdego transportu studni i co do drugiego transportu rur należy uwzględnić 5kg środka poślizgowego. Koszt środka poślizgowego stanowi osobną pozycję na fakturze. Zastosowanie innych środków o nieznanym składzie chemicznym może negatywnie wpłynąć na szczelność połączeń, a tym samym wyklucza odpowiedzialność gwarancyjną Producenta.</p>

    <p style="margin-top:10px;"><strong>Termin realizacji zamówienia:</strong> I partia towaru według indywidualnych ustaleń z doradcą techniczno-handlowym. Zamówienie należy złożyć w formie pisemnej z wszystkimi istotnymi parametrami potrzebnymi do zrealizowania zamówienia.</p>

    <p style="margin-top:5px;">Odstąpienie od złożonego zamówienia powoduje konieczność zapłaty 100% wartości wyprodukowanego towaru oraz pokrycie kosztów przygotowania produkcji.</p>

    <p style="margin-top:10px;">Ceny podane w ofercie uwzględniają rabat obowiązujący przy terminowym uregulowaniu należności oraz przy zamówieniu całości asortymentu objętego ofertą.</p>

    <p style="margin-top:10px;">Po otrzymaniu zamówienia na kwotę wyższą niż 50 tys. PLN netto P.V. Prefabet Kluczbork S.A. przedstawi umowę określającą warunki dostaw, która zostanie podpisana przed rozpoczęciem dostaw.<br />P.V. Prefabet Kluczbork S.A. ubezpiecza wszystkie transakcje z odroczonym terminem płatności, w związku z tym sprzedaż na przelew może nastąpić po weryfikacji przez firmę ubezpieczeniową i ubezpieczeniu transakcji. Procedura ubezpieczenia trwa do 10 dni roboczych, a wszelkie formalności i koszty leżą po stronie P.V. Prefabet Kluczbork S.A.</p>

    <p style="margin-top:10px;">Wszelkie spory mogące wyniknąć w związku z realizacją zamówienia, Strony poddają pod rozstrzygnięcie sądu powszechnego właściwego dla siedziby Dostawcy.</p>

    <p style="margin-top:10px;">Niewymienione elementy dodatkowe (elementy do wbudowania, powłoki itp.) nie są częścią tej oferty.<br />Wszelkie zmiany ilościowe bądź jakościowe w zamówieniu korygowane będą poprzez wystawienie kolejnej oferty cenowej lub ustaleniach między stronami.<br />Cena loco budowa przy zamówieniu na całość zadania i dostawie pełnych transportów 24-tonowych. W przypadku niepełnych dostaw zostanie doliczony dodatkowy koszt transportu.</p>

    <p style="margin-top:10px;">Drogi dojazdowe do miejsca budowy muszą być przejezdne dla pojazdów ciężkich (ładowność 24 tony). Zleceniodawca jest odpowiedzialny za zapewnienie odpowiedniego dojazdu i miejsca rozładunku na budowie. Rozładunek oraz wynajęcie dźwigu na miejscu budowy leży po stronie zamawiającego.<br />Oferta standardowa obejmuje jedno miejsce rozładunku. W przypadku, gdy miejsc rozładunku jest więcej - za każde dodatkowe miejsce rozładunku klient płaci 500 PLN.<br />Standardowy czas rozładunku wyrobów wynosi maksymalnie do 1,5 godz. Za każdą następną rozpoczętą godzinę klient zapłaci 200 PLN netto. Czas liczony jest od momentu zgłoszenia przez kierowcę osobie upoważnionej gotowości do rozładunku.</p>

    <p style="margin-top:10px;">W przypadku wzrostu cen materiałów wsadowych (cement, kruszywa, usługi transportowe itp.) powyżej 3 % zastrzegamy sobie prawo zmiany cen.</p>

    <p style="margin-top:10px;">Na oferowane prefabrykaty betonowe i żelbetowe udzielamy 36 miesięcy gwarancji licząc od daty podpisania dokumentu WZ pod warunkiem montażu ze sztuką budowlaną i zgodnie z dokumentacją techniczną producenta (instrukcje montażu wyrobów do pobrania na stronie <a href="https://www.pv-prefabet.com.pl" style="color:#${DOCX_COLORS.titleText};text-decoration:none;">www.pv-prefabet.com.pl</a>).<br />W zamówieniach prosimy powoływać się na nr niniejszej oferty.</p>

    <p style="margin-top:10px;">Parametry techniczne oferowanych wyrobów, według odpowiednich deklaracji dostępnych na <a href="https://www.pv-prefabet.com.pl" style="color:#${DOCX_COLORS.titleText};text-decoration:none;">https://www.pv-prefabet.com.pl</a> lub po przesłaniu przez odpowiedni dział P.V. Prefabet Kluczbork S.A.</p>

    <p style="margin-top:10px;">Obligatoryjnym załącznikiem do niniejszej oferty są Ogólne Warunki Sprzedaży dostępne na stronie internetowej <a href="https://www.pv-prefabet.com.pl" style="color:#${DOCX_COLORS.titleText};text-decoration:none;">www.pv-prefabet.com.pl</a> oraz Polityka Prywatności dostępna na stronie internetowej <a href="https://www.pv-prefabet.com.pl/rodo-dane" style="color:#${DOCX_COLORS.titleText};text-decoration:none;">www.pv-prefabet.com.pl/rodo-dane</a></p>

    <p style="margin-top:15px;font-weight:bold;font-size:8.5pt;">Dziękujemy Państwu za zainteresowanie ofertą naszej firmy i mamy nadzieję na dalszą owocną współpracę.</p>
  `.trim();
}

export { buildRuryStaticTermsHTML };
