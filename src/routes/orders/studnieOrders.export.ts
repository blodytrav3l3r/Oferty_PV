import prisma from '../../prismaClient';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth';
import { EXPORT_LIMITER } from '../../middleware/rateLimiters';
import { studnieOfferExportSchema } from '../../validators/offerSchemas';
import { logger } from '../../utils/logger';
import { canReadOrderWithOfferShare } from '../../utils/ownership';
import {
    generateKartaBudowyPDF,
    generateStudniePDFFromContext,
    generateStudnieOrderPDF,
    lookupOfferUsers
} from '../../services/pdfGenerator';
import type { StudnieOfferData, UserContactInfo } from '../../services/pdfGenerator';
import { mapPdfError } from '../../services/pdf/pdfEngine';
import { exportFilename } from '../../utils/exportFilenames';
import { projectStudnieExportAmounts } from '../../services/studnieExportAmounts';
import { roundMoney } from '../../utils/money';
import {
    generateKartaBudowyDOCX,
    generateStudnieDOCXFromContext,
    generateStudnieOrderDOCX
} from '../../services/docx';
import router from './studnieOrders.crud';

const exportOrdersLimiter = EXPORT_LIMITER;

function withTransportTotals(items: Array<Record<string, unknown>>) {
    return items.map((item) => ({
        ...item,
        totalPrice: Number(item.price ?? 0) + Number(item.transportCost ?? 0)
    }));
}

function getExportSavedTotal(items: Array<Record<string, unknown>>, transportTotal: unknown) {
    if (typeof transportTotal !== 'number') return undefined;
    const priceTotal = items.reduce((sum, item) => sum + Number(item.price ?? 0), 0);
    return roundMoney(priceTotal + transportTotal);
}

/* ===== EKSPORT KARTY BUDOWY ===== */

// GET /api/orders-studnie/:id/export-karta-pdf
router.get('/:id/export-karta-pdf', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const { id } = req.params;
        const order = await prisma.orders_studnie_rel.findUnique({
            where: { id },
            select: { userId: true }
        });
        if (
            !order ||
            !(await canReadOrderWithOfferShare(authReq.user, order.userId, 'order_studnie', id))
        ) {
            return res.status(404).json({ error: 'Not found' });
        }
        const pdfBuffer = await generateKartaBudowyPDF(id);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('karta_budowy', [[id]], 'pdf')}"`
        );
        res.send(pdfBuffer);
    } catch (e: unknown) {
        if (mapPdfError(res, e, 'karta-budowy')) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Export', 'Błąd eksportu Karty Budowy PDF', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

// GET /api/orders-studnie/:id/export-karta-docx
router.get('/:id/export-karta-docx', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const { id } = req.params;
        const order = await prisma.orders_studnie_rel.findUnique({
            where: { id },
            select: { userId: true }
        });
        if (
            !order ||
            !(await canReadOrderWithOfferShare(authReq.user, order.userId, 'order_studnie', id))
        ) {
            return res.status(404).json({ error: 'Not found' });
        }
        const docxBuffer = await generateKartaBudowyDOCX(id);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('karta_budowy', [[id]], 'docx')}"`
        );
        res.send(docxBuffer);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Export', 'Błąd eksportu Karty Budowy DOCX', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

/* ===== EKSPORT ZAMÓWIENIA (PDF/DOCX) — wariant Oferty ===== */

// GET /api/orders-studnie/:id/export-pdf
// Generuje PDF Zamówienia (wariant Oferty) z bieżącego stanu zamówienia w DB.
router.get('/:id/export-pdf', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;
        const o = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_studnie', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie studni nie znalezione' });
        }
        const pdfBuffer = await generateStudnieOrderPDF(docId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('zamowienie_studnie', [[docId]], 'pdf')}"`
        );
        res.send(pdfBuffer);
    } catch (e: unknown) {
        if (mapPdfError(res, e, 'orders-studnie-pdf')) return;
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Orders', 'Błąd GET orders-studnie export-pdf', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

// GET /api/orders-studnie/:id/export-docx
router.get('/:id/export-docx', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const docId = req.params.id;
        const o = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_studnie', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie studni nie znalezione' });
        }
        const docxBuffer = await generateStudnieOrderDOCX(docId);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('zamowienie_studnie', [[docId]], 'docx')}"`
        );
        res.send(docxBuffer);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Orders', 'Błąd GET orders-studnie export-docx', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

/* ===== EKSPORT ZAMÓWIENIA JAKO OFERTY (PDF/DOCX) ===== */

// POST /api/orders-studnie/:id/export-offer-pdf
// Generuje PDF oferty w formacie standardowym na podstawie bieżącego stanu edycji zamówienia.
// Body: { items, clientName, clientNip, clientAddress, clientContact, investName,
//         investAddress, notes, paymentTerms, validity, validityDays, date,
//         transportKm, transportRate, orderNumber, offerNumber }
router.post('/:id/export-offer-pdf', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const parseResult = studnieOfferExportSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({
                error: 'Nieprawidłowe dane eksportu oferty',
                details: parseResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
            });
        }
        const body = parseResult.data as Record<string, unknown>;
        const items = body.items as Array<Record<string, unknown>>;

        const docId = req.params.id;
        const o = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_studnie', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie studni nie znalezione' });
        }

        let authorUser: UserContactInfo | null = null;
        let guardianUser: UserContactInfo | null = null;
        try {
            const lu = await lookupOfferUsers(body, o.userId || '');
            authorUser = lu.authorUser;
            guardianUser = lu.guardianUser;
        } catch (e) {
            logger.warn('Orders', 'Błąd lookupOfferUsers w studnie export-offer-pdf', e);
        }

        const separateTransport = body.transportSeparate === true;
        const projectedItems = withTransportTotals(items);
        const projectedAmounts = projectStudnieExportAmounts(
            projectedItems,
            separateTransport,
            getExportSavedTotal(items, body.transportTotal)
        );
        const printItems =
            body.transportSeparate === undefined
                ? items
                : items.map((item, index) => ({
                      ...item,
                      price: projectedAmounts[index].price,
                      transportCost: separateTransport
                          ? projectedAmounts[index].transportCost
                          : Number(item.transportCost ?? 0)
                  }));
        const totalTransportCost =
            body.transportSeparate === undefined
                ? Number(body.transportKm ?? 0) * Number(body.transportRate ?? 0)
                : items.reduce((sum, item) => sum + Number(item.transportCost ?? 0), 0);

        const ctx: StudnieOfferData = {
            offerNumber: String(body.orderNumber || body.offerNumber || docId.substring(0, 8)),
            clientName: String(body.clientName ?? 'Klient niezidentyfikowany'),
            clientNip: String(body.clientNip ?? ''),
            clientNumber: String(body.clientNumber ?? ''),
            clientAddress: String(body.clientAddress ?? ''),
            clientPhone: String(body.clientContact ?? ''),
            investName: String(body.investName ?? ''),
            investAddress: String(body.investAddress ?? ''),
            investContractor: String(body.investContractor ?? ''),
            investLocationDescription: String(body.investLocationDescription ?? ''),
            investContacts: Array.isArray(body.investContacts) ? body.investContacts : [],
            items: printItems,
            lubricant:
                body.lubricant && typeof body.lubricant === 'object'
                    ? (body.lubricant as StudnieOfferData['lubricant'])
                    : null,
            transportCost: totalTransportCost,
            transportSeparate: separateTransport,
            createdAt: String(body.date ?? new Date().toISOString()),
            validityDays: Number(body.validityDays ?? 30),
            notes: String(body.notes ?? ''),
            paymentTerms: String(body.paymentTerms ?? ''),
            validity: String(body.validity ?? ''),
            authorUser,
            guardianUser
        };

        const pdfBuffer = await generateStudniePDFFromContext(ctx);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('oferta_studnie_zamowienie', [[ctx.offerNumber, docId]], 'pdf')}"`
        );
        res.send(pdfBuffer);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Orders', 'Błąd POST orders-studnie export-offer-pdf', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

// POST /api/orders-studnie/:id/export-offer-docx
// Generuje DOCX oferty w formacie standardowym na podstawie bieżącego stanu edycji zamówienia.
// Body: jak export-offer-pdf
router.post('/:id/export-offer-docx', requireAuth, exportOrdersLimiter, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
        const parseResult = studnieOfferExportSchema.safeParse(req.body);
        if (!parseResult.success) {
            return res.status(400).json({
                error: 'Nieprawidłowe dane eksportu oferty',
                details: parseResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
            });
        }
        const body = parseResult.data as Record<string, unknown>;
        const items = body.items as Array<Record<string, unknown>>;

        const docId = req.params.id;
        const o = await prisma.orders_studnie_rel.findUnique({
            where: { id: docId },
            select: { id: true, userId: true }
        });
        if (
            !o ||
            !(await canReadOrderWithOfferShare(authReq.user, o.userId, 'order_studnie', docId))
        ) {
            return res.status(404).json({ error: 'Zamówienie studni nie znalezione' });
        }

        let authorUser: UserContactInfo | null = null;
        let guardianUser: UserContactInfo | null = null;
        try {
            const lu = await lookupOfferUsers(body, o.userId || '');
            authorUser = lu.authorUser;
            guardianUser = lu.guardianUser;
        } catch (e) {
            logger.warn('Orders', 'Błąd lookupOfferUsers w studnie export-offer-docx', e);
        }

        const offerData: Record<string, unknown> = {
            date: body.date ?? new Date().toISOString(),
            validity: body.validity ?? '',
            clientName: body.clientName ?? 'Klient niezidentyfikowany',
            clientNip: body.clientNip ?? '',
            clientNumber: body.clientNumber ?? '',
            clientAddress: body.clientAddress ?? '',
            clientContact: body.clientContact ?? '',
            investName: body.investName ?? '',
            investAddress: body.investAddress ?? '',
            investContractor: body.investContractor ?? '',
            investLocationDescription: body.investLocationDescription ?? '',
            investContacts: Array.isArray(body.investContacts) ? body.investContacts : [],
            lubricant: body.lubricant && typeof body.lubricant === 'object' ? body.lubricant : null,
            notes: body.notes ?? '',
            paymentTerms: body.paymentTerms ?? ''
        };

        if (body.transportSeparate !== undefined) {
            offerData.transportSeparate = body.transportSeparate;
            offerData.transportKm = body.transportKm;
            offerData.transportRate = body.transportRate;
            offerData.totalNetto = getExportSavedTotal(items, body.transportTotal);
        }

        const ctx = {
            offerNumber: String(body.orderNumber || body.offerNumber || docId.substring(0, 8)),
            offerData,
            wells: body.transportSeparate === undefined ? items : withTransportTotals(items),
            authorUser,
            guardianUser
        };

        const docxBuffer = await generateStudnieDOCXFromContext(ctx);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${exportFilename('oferta_studnie_zamowienie', [[ctx.offerNumber, docId]], 'docx')}"`
        );
        res.send(docxBuffer);
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error';
        logger.error('Orders', 'Błąd POST orders-studnie export-offer-docx', message);
        res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
    }
});

export default router;
