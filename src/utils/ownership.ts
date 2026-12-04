import { User } from '../helpers';
import prisma from '../prismaClient';
import { logger } from './logger';

/**
 * Sprawdza czy user może odczytać dokument (owner / pro parent / admin).
 * Zwraca true jeśli ma dostęp, false w przeciwnym razie.
 */
export function canReadDoc(user: User | undefined, docUserId: string | null | undefined): boolean {
    if (!user || !docUserId) return false;
    if (user.role === 'admin') return true;
    if (docUserId === user.id) return true;
    if (user.role === 'pro' && (user.subUsers || []).includes(docUserId)) return true;
    return false;
}

/**
 * Sprawdza czy user może zapisać dokument (tworzyć / aktualizować).
 * Reguły:
 *  - admin: zawsze
 *  - owner (docUserId === user.id): tak
 *  - pro parent (docUserId in subUsers): tak
 *  - user impersonation via body (docUserId !== user.id i nie pro-parent): NIE
 *  - legacy rekord bez userId (docUserId null/undefined): NIE dla nie-admina
 *    (brak właściciela = brak prawa zapisu, spójnie z canReadDoc)
 */
export function canWriteDoc(user: User | undefined, docUserId: string | null | undefined): boolean {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (!docUserId) return false;
    if (docUserId === user.id) return true;
    if (user.role === 'pro' && (user.subUsers || []).includes(docUserId)) return true;
    return false;
}

/**
 * Wyciąga userId z dokumentu (z różnych miejsc) i weryfikuje prawo zapisu.
 * Dla nowych dokumentów (tworzonych) zwraca właściwy userId do zapisu:
 *  - admin może tworzyć dla dowolnego userId (np. dla sub-usera)
 *  - zwykły user zawsze user.id
 *  - pro może tworzyć dla siebie lub swoich subUsers
 *
 * Zwraca: { allowed: boolean, effectiveUserId: string }
 */
export function resolveWriteUserId(
    user: User | undefined,
    requestedUserId: string | null | undefined
): { allowed: boolean; effectiveUserId: string } {
    if (!user) return { allowed: false, effectiveUserId: '' };
    if (user.role === 'admin') {
        return { allowed: true, effectiveUserId: requestedUserId || user.id };
    }
    const target = requestedUserId || user.id;
    if (canWriteDoc(user, target)) {
        return { allowed: true, effectiveUserId: target };
    }
    return { allowed: false, effectiveUserId: '' };
}

/**
 * Centralny gate zapisu dokumentu biznesowego (P0.1):
 * zapis (create/update/assign) wymaga canWriteDoc względem właściciela.
 * Zwraca true jeśli zapis dozwolony, false = odpowiedz 403.
 */
export function assertWriteAccess(
    user: User | undefined,
    docUserId: string | null | undefined
): boolean {
    return canWriteDoc(user, docUserId);
}

/**
 * Rozstrzygnięcie opiekuna przy aktualizacji istniejącego dokumentu (P0.1):
 * - edycja wymaga canWriteDoc względem STAREGO właściciela,
 * - zmiana opiekuna (requested !== old) wymaga dodatkowo canWriteDoc
 *   względem NOWEGO userId (nie-admin nie podrzuci dokumentu obcemu).
 * Zwraca: { allowed: boolean, effectiveUserId: string }
 */
export function resolveAssignUserId(
    user: User | undefined,
    oldUserId: string | null | undefined,
    requestedUserId: string | null | undefined
): { allowed: boolean; effectiveUserId: string } {
    if (!user) return { allowed: false, effectiveUserId: '' };
    if (!canWriteDoc(user, oldUserId)) return { allowed: false, effectiveUserId: '' };
    if (typeof requestedUserId === 'string' && requestedUserId && requestedUserId !== oldUserId) {
        if (!canWriteDoc(user, requestedUserId)) return { allowed: false, effectiveUserId: '' };
        return { allowed: true, effectiveUserId: requestedUserId };
    }
    return { allowed: true, effectiveUserId: oldUserId || user.id };
}

/**
 * P0.2: claim/podgląd/recycle numeru — tylko własny licznik,
 * podwładnego (pro) albo dowolny (admin). Zapobiega drainowi
 * i lukom numeracji cudzego userId.
 */
export function canClaimNumber(
    user: User | undefined,
    targetUserId: string | null | undefined
): boolean {
    return canWriteDoc(user, targetUserId);
}
/**
 * Model uprawnień dokumentów biznesowych (oferty/zlecenia) — P0.1:
 * - Odczyt: canReadDoc (owner / pro-parent / admin) + udostępnienia (share).
 * - Zapis i zmiana opiekuna: assertWriteAccess / resolveAssignUserId
 *   (owner / pro-parent / admin względem STAREGO i NOWEGO właściciela).
 * - Usuwanie: canDeleteDoc = canWriteDoc.
 * Shimy canEditDoc / canAssignDoc / resolveEditUserId usunięte (0 callerów
 * w src, zastąpione twardym canWriteDoc) — nie przywracać bez audytu.
 */
export function canDeleteDoc(
    user: User | undefined,
    docUserId: string | null | undefined
): boolean {
    return canWriteDoc(user, docUserId);
}

// --- Sharing helpers (Zasada 2: documentType + documentId) ---

export const SHARE_DOCUMENT_TYPES = [
    'offer',
    'offer_studnie',
    'order_rury',
    'order_studnie'
] as const;
export type ShareDocumentType = (typeof SHARE_DOCUMENT_TYPES)[number];

export function isValidShareDocumentType(v: string): v is ShareDocumentType {
    return (SHARE_DOCUMENT_TYPES as readonly string[]).includes(v);
}

export async function hasShare(
    userId: string,
    documentType: string,
    documentId: string,
    client: Pick<typeof prisma, 'document_shares'> = prisma
): Promise<boolean> {
    if (!userId || !documentType || !documentId) return false;
    try {
        const row = await client.document_shares.findFirst({
            where: { sharedWithUserId: userId, documentType, documentId },
            select: { id: true }
        });
        return !!row;
    } catch (e) {
        logger.warn('Ownership', 'Błąd hasShare (fail-closed)', String(e));
        return false;
    }
}

export async function getSharedIdsForUser(userId: string, documentType: string): Promise<string[]> {
    if (!userId || !documentType) return [];
    try {
        const rows = await prisma.document_shares.findMany({
            where: { sharedWithUserId: userId, documentType },
            select: { documentId: true }
        });
        if (!rows) return [];
        return rows.map((r: any) => r.documentId);
    } catch (e) {
        // F1: awaria odczytu shares = widoczny błąd (500 w route), nie ciche [].
        // Ciche [] gubiło udostępnienia bez śladu w UI.
        logger.error('Ownership', 'Błąd getSharedIdsForUser (fail-visible)', String(e));
        throw e;
    }
}

export async function canReadWithShare(
    user: User | undefined,
    docUserId: string | null | undefined,
    documentType: string,
    documentId: string,
    client: Pick<typeof prisma, 'document_shares'> = prisma
): Promise<boolean> {
    if (canReadDoc(user, docUserId)) return true;
    if (!user || !documentType || !documentId) return false;
    return hasShare(user.id, documentType, documentId, client);
}

type OrderOfferLinkClient = Pick<
    typeof prisma,
    'offers_rel' | 'offers_studnie_rel' | 'document_shares'
>;

type OrderOfferLinkErrorDetails =
    | { status: 404; code: 'OFFER_NOT_FOUND'; message: string }
    | { status: 403; code: 'OFFER_ACCESS_DENIED'; message: string };

export class OrderOfferLinkError extends Error {
    readonly status: OrderOfferLinkErrorDetails['status'];
    readonly code: OrderOfferLinkErrorDetails['code'];

    constructor(details: OrderOfferLinkErrorDetails) {
        super(details.message);
        this.name = 'OrderOfferLinkError';
        this.status = details.status;
        this.code = details.code;
    }
}

export async function assertOrderOfferLinkAccess(
    client: OrderOfferLinkClient,
    user: User | undefined,
    offerId: string,
    type: 'rury' | 'studnie'
): Promise<void> {
    if (!offerId) return;

    const documentType = type === 'rury' ? 'offer' : 'offer_studnie';
    const offer =
        type === 'rury'
            ? await client.offers_rel.findUnique({
                  where: { id: offerId },
                  select: { userId: true }
              })
            : await client.offers_studnie_rel.findUnique({
                  where: { id: offerId },
                  select: { userId: true }
              });

    if (!offer) {
        throw new OrderOfferLinkError({
            status: 404,
            code: 'OFFER_NOT_FOUND',
            message: 'Powiązana oferta nie istnieje'
        });
    }
    if (!(await canReadWithShare(user, offer.userId, documentType, offerId, client))) {
        throw new OrderOfferLinkError({
            status: 403,
            code: 'OFFER_ACCESS_DENIED',
            message: 'Brak dostępu do powiązanej oferty'
        });
    }
}

/**
 * Odczyt zamówienia z dziedziczeniem po ofercie-rodzicu (P0.5):
 * własne / jawnie udostępnione / udostępniona oferta (przez offerId /
 * offerStudnieId z wiersza).
 * Zapis dziedziczenia NIE ma (PATCH/DELETE/locks zostają przy canWriteDoc).
 */
type OrderReadClient = Pick<
    typeof prisma,
    'orders_rury_rel' | 'orders_studnie_rel' | 'document_shares'
>;

export async function canReadOrderWithOfferShare(
    user: User | undefined,
    orderUserId: string | null | undefined,
    orderDocType: 'order_rury' | 'order_studnie',
    orderId: string,
    client: OrderReadClient = prisma
): Promise<boolean> {
    if (user?.role === 'admin' || canReadDoc(user, orderUserId)) return true;
    if (!user || !orderId) return false;
    if (await hasShare(user.id, orderDocType, orderId, client)) return true;
    try {
        const offerDocType = orderDocType === 'order_rury' ? 'offer' : 'offer_studnie';
        const row =
            orderDocType === 'order_rury'
                ? await client.orders_rury_rel.findUnique({
                      where: { id: orderId },
                      select: { offerId: true }
                  })
                : await client.orders_studnie_rel.findUnique({
                      where: { id: orderId },
                      select: { offerStudnieId: true }
                  });
        const offerId =
            orderDocType === 'order_rury'
                ? (row as { offerId?: string | null } | null)?.offerId
                : (row as { offerStudnieId?: string | null } | null)?.offerStudnieId;
        if (!offerId) return false;
        return hasShare(user.id, offerDocType, offerId, client);
    } catch (e) {
        logger.warn('Ownership', 'Błąd canReadOrderWithOfferShare (fail-closed)', String(e));
        return false;
    }
}
