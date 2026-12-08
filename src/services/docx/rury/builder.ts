import { Document, ISectionOptions, Paragraph, Table } from 'docx';
import { UserContactInfo } from '../../pdfGenerator';
import { fmtDate, buildCorruptedBanner } from '../helpers';
import { buildImageHeader, buildImageFooter } from '../headerFooter';
import {
    buildTitleParagraph,
    buildDateParagraphs,
    buildClientInvestTable,
    buildNotesParagraph,
    buildPaymentTermsParagraph,
    buildSummarySection,
    buildContactSection
} from './sections';
import { buildItemsTable, buildLubricantSectionTable, resolveRuryTransport } from './tables';
import { isRuryTransportSeparateFlag, resolveRuryTransportTotal } from '../../ruryTransport';
import { buildStaticTerms } from './content';

export function buildRuryDocument(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    items: Record<string, unknown>[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    dataCorrupted = false
): Document {
    return new Document({
        sections: [
            buildRurySection(
                offer,
                offerData,
                client,
                items,
                authorUser,
                guardianUser,
                documentType,
                dataCorrupted
            )
        ]
    });
}

/**
 * Buduje pojedynczą sekcję dokumentu rur (children + marginesy + nagłówek/stopka).
 * Wydzielona, aby można było łączyć sekcje rur i studni w jednym dokumencie
 * (wydruk łączny).
 */
export function buildRurySection(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    items: Record<string, unknown>[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    dataCorrupted = false
): ISectionOptions {
    const children = buildRurySectionChildren(
        offer,
        offerData,
        client,
        items,
        authorUser,
        guardianUser,
        documentType,
        dataCorrupted
    );

    return {
        properties: {
            page: {
                margin: {
                    top: 60,
                    bottom: 280,
                    right: 570,
                    left: 570,
                    header: 60,
                    footer: 280
                }
            }
        },
        headers: { default: buildImageHeader() },
        footers: { default: buildImageFooter() },
        children
    };
}

/**
 * Buduje listę elementów (akapity + tabele) dokumentu rur — sekcję treści.
 * Współdzielona przez buildRuryDocument oraz wydruk łączny (rury + studnie).
 */
export function buildRurySectionChildren(
    offer: Record<string, unknown>,
    offerData: Record<string, unknown>,
    client: Record<string, unknown> | null,
    items: Record<string, unknown>[],
    authorUser: UserContactInfo | null,
    guardianUser: UserContactInfo | null,
    documentType: 'offer' | 'order' = 'offer',
    // A-01: stempel uszkodzonych danych (best-effort render z corrupt bloba).
    dataCorrupted = false
): (Paragraph | Table)[] {
    const isOrder = documentType === 'order';
    const offerNumber =
        isOrder && offerData.orderNumber
            ? String(offerData.orderNumber)
            : String(offer.offer_number ?? 'N/A');
    const offerDate = fmtDate(
        String(offerData.date ?? offer.createdAt ?? new Date().toISOString())
    );
    const validity = String(offerData.validity ?? '30 dni');

    const clientName = String(client?.name ?? offerData.clientName ?? 'Klient niezidentyfikowany');
    const clientNip = String(client?.nip ?? offerData.clientNip ?? '');
    const clientAddress = String(client?.address ?? offerData.clientAddress ?? '');
    const clientContact = String(offerData.clientContact ?? client?.contact ?? client?.phone ?? '');
    const investName = String(offerData.investName ?? '');
    const investAddress = String(offerData.investAddress ?? '');
    const investContractor = String(offerData.investContractor ?? '');
    const investLocationDescription = String(offerData.investLocationDescription ?? '');
    const investContacts = Array.isArray(offerData.investContacts) ? offerData.investContacts : [];
    const notes = String(offerData.notes ?? '');
    const paymentTerms = String(offerData.paymentTerms ?? '');

    const children: (Paragraph | Table)[] = [];

    // A-01: stempel na początku dokumentu.
    if (dataCorrupted) children.push(buildCorruptedBanner());

    // 1. Tytuł
    children.push(buildTitleParagraph(offerNumber, documentType));

    // 2. Daty
    children.push(...buildDateParagraphs(offerDate, validity, documentType));

    // 3. Info grid: Klient + Inwestycja
    children.push(
        buildClientInvestTable(
            clientName,
            clientNip,
            clientAddress,
            clientContact,
            investName,
            investAddress,
            investContractor,
            investLocationDescription,
            investContacts
        )
    );

    // Spacer między infobox a tabelami pozycji
    children.push(new Paragraph({ children: [], spacing: { before: 60, after: 60 } }));

    // 4. Tabele pozycji per kategoria (+ wiersz TR-RURY tylko przy osobnej pozycji)
    const { paragraphs: catParagraphs, grandTotal: itemGrandTotal } = buildItemsTable(
        items,
        resolveRuryTransport(offerData, items),
        {
            separate: isRuryTransportSeparateFlag(offerData.transportSeparate),
            distributeTotal: resolveRuryTransportTotal(offerData, items),
            allocation: offerData.transportAllocation
        }
    );
    children.push(...catParagraphs);
    const lubricant =
        offerData.lubricant && typeof offerData.lubricant === 'object'
            ? (offerData.lubricant as {
                  enabled?: unknown;
                  quantityKg?: unknown;
                  packageKg?: unknown;
                  priceNetto?: unknown;
              })
            : null;
    const lubricantSummary =
        lubricant?.enabled && Number(lubricant.priceNetto) > 0
            ? {
                  quantityKg: Number(lubricant.quantityKg) || 0,
                  priceNetto: Number(lubricant.priceNetto) || 0
              }
            : undefined;
    if (lubricantSummary) {
        children.push(...buildLubricantSectionTable(lubricantSummary, items.length + 1));
    }
    const grandTotal = itemGrandTotal + (lubricantSummary?.priceNetto || 0);

    // Spacer między tabelami pozycji a podsumowaniem
    children.push(new Paragraph({ children: [], spacing: { before: 60, after: 60 } }));

    // 5. Podsumowanie
    children.push(...buildSummarySection(grandTotal));

    // 6. Uwagi
    if (notes) {
        children.push(buildNotesParagraph(notes));
    }

    // 7. Warunki płatności
    if (paymentTerms) {
        children.push(buildPaymentTermsParagraph(paymentTerms));
    }

    // 8. Statyczne warunki handlowe
    children.push(...buildStaticTerms());

    // 9. Dane kontaktowe
    children.push(...buildContactSection(authorUser, guardianUser));

    return children;
}
