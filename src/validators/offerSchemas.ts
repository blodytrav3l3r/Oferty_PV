/**
 * Schematy walidacji Zod dla ofert
 *
 * Definiuje struktury danych dla ofert rur i studni używane
 * przy tworzeniu, aktualizacji i walidacji danych wejściowych API.
 *
 * @module validators/offerSchemas
 */

import { z } from 'zod';
import { roundMoney, roundMoneyFieldsDeep } from '../utils/money';
import { hasForbiddenTextChars } from '../utils/textSafety';
import { ORGANIZATION_UNIT_VALUES } from '../constants/organizationUnits';
import { lubricantOfferSnapshotSchema } from './lubricantOfferSchemas';

// Limity wejścia (security: DoS przez wielkie tablice). Sufit udokumentowany
// to ~3000 studni (src/mountRoutes.ts); cap 5000 = zapas + zgodny z UI
// XLSX_IMPORT_MAX_ROWS (public/js/import-export/toolbar.js). Komponenty/przejścia:
// zapas 50x ponad realne użycie. Egzekwowane na granicy API (validateData).
const MAX_WELLS_PER_OFFER = 5000;
const MAX_COMPONENTS_PER_WELL = 5000;
const MAX_PASSAGES_PER_WELL = 500;
const MAX_OFFERS_PER_BATCH = 1000;

// Re-export z podzielonych plików dla zachowania zgodności wstecznej
export {
    productPatchSchema,
    productStudniePatchSchema,
    precoPricingUpdateSchema,
    precoPricingPatchSchema,
    pricelistDataSchema,
    pricelistStudnieDataSchema
} from './productSchemas';
export type { PricelistDataInput } from './productSchemas';

export {
    productionOrderItemSchema,
    productionOrdersBatchSchema,
    productionOrderCreateSchema,
    studnieOrderItemSchema,
    studnieOrdersBatchSchema,
    studnieOrderUpdateSchema,
    ruryOrderItemSchema,
    ruryOrdersBatchSchema,
    ruryOrderUpdateSchema,
    ruryOfferExportItemSchema,
    ruryOfferExportSchema,
    studnieOfferExportItemSchema,
    studnieOfferExportSchema
} from './orderSchemas';
export type {
    ProductionOrderItemInput,
    ProductionOrdersBatchInput,
    ProductionOrderCreateInput,
    StudnieOrderItemInput,
    StudnieOrdersBatchInput,
    StudnieOrderUpdateInput,
    RuryOrderItemInput,
    RuryOrdersBatchInput,
    RuryOrderUpdateInput,
    RuryOfferExportItemInput,
    RuryOfferExportInput,
    StudnieOfferExportItemInput,
    StudnieOfferExportInput
} from './orderSchemas';

// =============================================================================
// OFERTY RURY
// =============================================================================

const transportAllocationSchema = z.object({
    version: z.literal(1),
    items: z.array(
        z.object({
            itemUid: z.string().min(1),
            totalCents: z.number().int().nonnegative(),
            segments: z
                .array(
                    z.object({
                        quantity: z.number().int().positive(),
                        transportCentsPerUnit: z.number().int().nonnegative()
                    })
                )
                .max(2)
                .optional()
        })
    )
});

function validateTransportAllocation(
    value: unknown,
    rawItems: unknown,
    rawTransportCost?: unknown
): string | null {
    const parsed = transportAllocationSchema.safeParse(value);
    if (!parsed.success) return 'Nieprawidłowa alokacja transportu';
    const items = Array.isArray(rawItems)
        ? rawItems.filter(
              (item): item is Record<string, unknown> =>
                  Boolean(item) && typeof item === 'object' && !Array.isArray(item)
          )
        : [];
    const sourceByUid = new Map<string, Record<string, unknown>>();
    for (const item of items) {
        if (typeof item.uid !== 'string' || !item.uid) continue;
        if (sourceByUid.has(item.uid)) return 'Powtórzony UID pozycji';
        sourceByUid.set(item.uid, item);
    }
    const seen = new Set<string>();
    for (const entry of parsed.data.items) {
        if (seen.has(entry.itemUid)) return 'Powtórzony UID alokacji transportu';
        seen.add(entry.itemUid);
        const source = sourceByUid.get(entry.itemUid);
        if (!source) return 'Alokacja wskazuje nieznaną pozycję';
        const quantity = Number(source.quantity ?? 1);
        if (!Number.isFinite(quantity)) return 'Nieprawidłowa ilość pozycji';
        if (Number.isInteger(quantity)) {
            const segmentQuantity = entry.segments?.reduce(
                (sum, segment) => sum + segment.quantity,
                0
            );
            const segmentCents = entry.segments?.reduce(
                (sum, segment) => sum + segment.quantity * segment.transportCentsPerUnit,
                0
            );
            if (segmentQuantity !== quantity || segmentCents !== entry.totalCents) {
                return 'Suma segmentów alokacji jest niezgodna z pozycją';
            }
        } else if (entry.segments !== undefined) {
            return 'Ilość ułamkowa nie może mieć segmentów';
        }
    }
    const transportCost = Number(rawTransportCost);
    if (
        Number.isFinite(transportCost) &&
        transportCost >= 0 &&
        Math.round(roundMoney(transportCost) * 100) !==
            parsed.data.items.reduce((sum, entry) => sum + entry.totalCents, 0)
    ) {
        return 'Suma alokacji nie zgadza się z kosztem transportu';
    }
    return null;
}

export const offerItemSchema = z
    .object({
        id: z.string().optional(),
        productId: z.string().min(1, 'ID produktu jest wymagane'),
        quantity: z.number().finite().positive('Ilość musi być dodatnia'),
        discount: z.number().min(0).max(100).finite().optional(),
        price: z
            .number()
            .finite()
            .nonnegative('Cena nie może być ujemna')
            .transform(roundMoney)
            .optional(),
        unitPrice: z.number().finite().nonnegative().transform(roundMoney).optional()
    })
    .passthrough(); // P0.3(A): celowy passthrough — payload niesie pola domenowe/serwerowe (uid/id/version), walidacja bramkuje rdzeń

const offerDataSchema = z.record(z.string(), z.unknown()).superRefine((data, ctx) => {
    if (data.transportAllocation === undefined) return;
    const error = validateTransportAllocation(
        data.transportAllocation,
        data.items,
        data.transportCost
    );
    if (error) {
        ctx.addIssue({
            code: 'custom',
            path: ['transportAllocation'],
            message: error
        });
    }
});

const offerBaseSchema = z
    .object({
        id: z.string().optional(),
        generateOfferNumber: z.boolean().optional(),
        clientId: z.string().min(1, 'ID klienta jest wymagane'),
        state: z.enum(['draft', 'final']).default('draft'),
        status: z.enum(['active', 'draft']).optional(),
        organizationUnit: z.enum(ORGANIZATION_UNIT_VALUES).or(z.literal('')).nullable().optional(),
        transportCost: z.number().finite().min(0).transform(roundMoney).default(0),
        transportAllocation: transportAllocationSchema.optional(),
        lubricant: lubricantOfferSnapshotSchema.optional(),
        items: z.array(offerItemSchema),
        data: offerDataSchema.optional()
    })
    .passthrough(); // P0.3(A): celowy passthrough — payload niesie pola domenowe/serwerowe (uid/id/version), walidacja bramkuje rdzeń

function validateOfferTransportAllocation(
    offer: {
        transportAllocation?: z.infer<typeof transportAllocationSchema>;
        items?: z.infer<typeof offerItemSchema>[];
        transportCost?: number;
    },
    ctx: z.RefinementCtx
): void {
    if (
        offer.transportAllocation === undefined ||
        !Array.isArray(offer.items) ||
        offer.transportCost === undefined
    )
        return;
    const error = validateTransportAllocation(
        offer.transportAllocation,
        offer.items,
        offer.transportCost
    );
    if (error) {
        ctx.addIssue({ code: 'custom', path: ['transportAllocation'], message: error });
    }
}

export const offerCreateSchema = offerBaseSchema
    .superRefine(validateOfferTransportAllocation)
    .transform(roundMoneyFieldsDeep);

export const offerUpdateSchema = offerBaseSchema
    .partial()
    .superRefine(validateOfferTransportAllocation)
    .transform(roundMoneyFieldsDeep);

export const offersBatchSchema = z.object({
    data: z.array(
        offerBaseSchema
            .partial({ clientId: true })
            .superRefine(validateOfferTransportAllocation)
            .transform(roundMoneyFieldsDeep)
    )
});

// =============================================================================
// OFERTY STUDNIE
// =============================================================================

export const wellComponentSchema = z
    .object({
        id: z.string().optional(),
        name: z.string().optional(),
        typ: z.string().optional(),
        componentType: z.string().optional(),
        layer: z.string().optional(),
        dn: z.number().finite().positive().optional(),
        height: z.number().finite().nonnegative().optional(),
        wysokoscUzytkowa: z.number().finite().nonnegative().optional(),
        waga: z.number().finite().nonnegative().optional(),
        pojemnosc: z.number().finite().nonnegative().optional(),
        iloscStopni: z.number().int().finite().nonnegative().optional(),
        position: z.number().int().finite().nonnegative().optional(),
        quantity: z.number().int().finite().positive().default(1),
        price: z.number().finite().nonnegative().transform(roundMoney).optional(),
        discount: z.number().min(0).max(100).finite().optional(),
        isOverwritten: z.boolean().optional(),
        overwrittenCost: z.number().finite().nonnegative().transform(roundMoney).optional()
    })
    .passthrough(); // P0.3(A): celowy passthrough — payload niesie pola domenowe/serwerowe (uid/id/version), walidacja bramkuje rdzeń

export const passageConfigSchema = z
    .object({
        kat: z.union([z.string(), z.number()]).optional(),
        angle: z.union([z.string(), z.number()]).optional(),
        DN: z.union([z.string(), z.number()]).optional(),
        dnPrzejscia: z.union([z.string(), z.number()]).optional(),
        typRury: z.string().optional(),
        typPrzejscia: z.string().optional(),
        isCustom: z.boolean().optional(),
        customName: z
            .string()
            .trim()
            .min(1)
            .max(120)
            .refine((v) => !hasForbiddenTextChars(v), {
                message: 'Niedozwolone znaki w nazwie przejścia'
            })
            .optional(),
        customPrice: z
            .number()
            .finite()
            .nonnegative()
            .max(10_000_000)
            .transform(roundMoney)
            .optional(),
        heightFromBottom: z.number().finite().nonnegative().optional(),
        zapasDol: z.number().finite().nonnegative().optional(),
        zapasGora: z.number().finite().nonnegative().optional(),
        zapasDolMin: z.number().finite().nonnegative().optional(),
        zapasGoraMin: z.number().finite().nonnegative().optional()
    })
    .passthrough(); // P0.3(A): celowy passthrough — payload niesie pola domenowe/serwerowe (uid/id/version), walidacja bramkuje rdzeń

export const wellDataSchema = z
    .object({
        id: z.string().optional(),
        dn: z.union([z.number(), z.string().min(1, 'Średnica DN jest wymagana')]).optional(),
        type: z.string().optional(),
        totalPrice: z.number().finite().nonnegative().transform(roundMoney).optional(),
        price: z.number().finite().nonnegative().transform(roundMoney).optional(),
        transportCost: z.number().finite().nonnegative().transform(roundMoney).optional(),
        discount: z.number().min(0).max(100).finite().optional(),
        zwienczenie: z.string().optional(),
        components: z.array(wellComponentSchema).max(MAX_COMPONENTS_PER_WELL).optional(),
        passages: z.array(passageConfigSchema).max(MAX_PASSAGES_PER_WELL).optional(),
        height: z.number().finite().positive('Wysokość studni jest wymagana').optional(),
        depth: z.number().finite().nonnegative().optional()
    })
    .passthrough();

const offerStudnieBaseSchema = z
    .object({
        id: z.string().optional(),
        generateOfferNumber: z.boolean().optional(),
        clientId: z.string().min(1, 'ID klienta jest wymagane'),
        state: z.enum(['draft', 'final']).default('draft'),
        status: z.enum(['active', 'draft']).optional(),
        organizationUnit: z.enum(ORGANIZATION_UNIT_VALUES).or(z.literal('')).nullable().optional(),
        transportCost: z.number().finite().min(0).transform(roundMoney).default(0),
        wells: z.array(wellDataSchema).max(MAX_WELLS_PER_OFFER),
        totalPrice: z.number().finite().nonnegative().transform(roundMoney).optional(),
        data: z.record(z.string(), z.unknown()).optional()
    })
    .passthrough(); // P0.3(A): celowy passthrough — payload niesie pola domenowe/serwerowe (uid/id/version), walidacja bramkuje rdzeń

export const offerStudnieCreateSchema = offerStudnieBaseSchema.transform(roundMoneyFieldsDeep);

export const offerStudnieUpdateSchema = offerStudnieBaseSchema
    .partial()
    .transform(roundMoneyFieldsDeep);

export const offersStudnieBatchSchema = z.object({
    data: z
        .array(
            offerStudnieBaseSchema
                .partial({ clientId: true, wells: true })
                .transform(roundMoneyFieldsDeep)
        )
        .max(MAX_OFFERS_PER_BATCH)
});

// =============================================================================
// TYPY TYPEScript (inferencja z Zod)
// =============================================================================

export type OfferItemInput = z.infer<typeof offerItemSchema>;
export type OfferCreateInput = z.infer<typeof offerCreateSchema>;
export type OfferUpdateInput = z.infer<typeof offerUpdateSchema>;
export type OffersBatchInput = z.infer<typeof offersBatchSchema>;

export type WellComponentInput = z.infer<typeof wellComponentSchema>;
export type PassageConfigInput = z.infer<typeof passageConfigSchema>;
export type WellDataInput = z.infer<typeof wellDataSchema>;
export type OfferStudnieCreateInput = z.infer<typeof offerStudnieCreateSchema>;
export type OfferStudnieUpdateInput = z.infer<typeof offerStudnieUpdateSchema>;
export type OffersStudnieBatchInput = z.infer<typeof offersStudnieBatchSchema>;

// =============================================================================
// KLIENCI
// =============================================================================

function isValidNip(nip: string): boolean {
    const cleaned = nip.replace(/[\s-]/g, '');
    if (!/^\d{10}$/.test(cleaned)) return false;
    const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7];
    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += parseInt(cleaned[i], 10) * weights[i];
    }
    const checksum = sum % 11;
    return checksum === parseInt(cleaned[9], 10);
}

export const clientSchema = z.object({
    // min/max zamiast uuid(): FE fallback mintuje 'cc_*' bez crypto.randomUUID.
    id: z.string().min(1).max(100).optional(),
    name: z
        .string()
        .min(1, 'Nazwa klienta jest wymagana')
        .max(200, 'Nazwa klienta nie może przekraczać 200 znaków'),
    nip: z
        .string()
        .optional()
        .refine((val) => !val || val.trim() === '' || isValidNip(val), {
            message: 'Nieprawidłowy format NIP (wymagane 10 cyfr z poprawną sumą kontrolną)'
        }),
    address: z.string().max(500, 'Adres nie może przekraczać 500 znaków').optional(),
    contact: z.string().max(200, 'Kontakt nie może przekraczać 200 znaków').optional(),
    clientNumber: z.string().max(50, 'Kod kontrahenta nie może przekraczać 50 znaków').optional(),
    phone: z
        .string()
        .optional()
        .refine((val) => !val || val.trim() === '' || /^[\d+\-() ]{7,20}$/.test(val), {
            message: 'Nieprawidłowy format telefonu (7-20 znaków: cyfry, +, -, (), spacje)'
        }),
    email: z.string().email('Nieprawidłowy format email').optional().or(z.literal(''))
});

export const clientsBatchSchema = z.object({
    catalogRevision: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional(),
    data: z.array(clientSchema)
});

export type ClientInput = z.infer<typeof clientSchema>;
export type ClientsBatchInput = z.infer<typeof clientsBatchSchema>;

// =============================================================================
// USTAWIENIA
// =============================================================================

export const yearLetterSchema = z.object({
    letter: z.string().length(1, 'Litera musi być pojedynczym znakiem')
});

export type YearLetterInput = z.infer<typeof yearLetterSchema>;

const magazynCodeField = z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .pipe(
        z
            .string()
            .min(1, 'Kod magazynu jest wymagany')
            .max(20, 'Kod magazynu max 20 znaków')
            .regex(/^[^\p{Cc}\p{Cf}]+$/u, 'Kod magazynu nie może zawierać znaków kontrolnych')
    );

export const magazynCodesSchema = z
    .object({
        dennicaWl: magazynCodeField,
        dennicaKlb: magazynCodeField,
        nadbudowaWl: magazynCodeField,
        nadbudowaKlb: magazynCodeField
    })
    .refine((c) => c.dennicaWl !== c.dennicaKlb, {
        message: 'Kody dennicy: Włocławek i Kluczbork muszą się różnić',
        path: ['dennicaKlb']
    })
    .refine((c) => c.nadbudowaWl !== c.nadbudowaKlb, {
        message: 'Kody nadbudowy: Włocławek i Kluczbork muszą się różnić',
        path: ['nadbudowaKlb']
    });

export type MagazynCodesInput = z.infer<typeof magazynCodesSchema>;

export const DEFAULT_MAGAZYN_CODES = {
    dennicaWl: 'WL',
    dennicaKlb: 'M0',
    nadbudowaWl: 'WL',
    nadbudowaKlb: 'M0'
} as const;

// =============================================================================
// TELEMETRIA
// =============================================================================

export const telemetryOverrideSchema = z.object({
    originalConfig: z.array(z.record(z.string(), z.unknown())).optional(),
    finalConfig: z.array(z.record(z.string(), z.unknown())).optional(),
    overrideReason: z.string().min(1, 'Powód nadpisania jest wymagany')
});

export type TelemetryOverrideInput = z.infer<typeof telemetryOverrideSchema>;

/** L1/L2: raport nieudanego zapisu draftu — wyłącznie kod przyczyny, bez treści. */
export const draftFailureSchema = z.object({
    reason: z.enum([
        'quota',
        'storage',
        'oversize',
        'unknown',
        'conflict',
        'too_large',
        'limit',
        'forbidden'
    ])
});

export type DraftFailureInput = z.infer<typeof draftFailureSchema>;

// =============================================================================
// UŻYTKOWNICY
// =============================================================================

export const userUpdateSchema = z.object({
    username: z.string().min(3).optional(),
    password: z.string().min(8).optional(),
    role: z.enum(['admin', 'user', 'pro']).optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional().or(z.literal('')),
    symbol: z.string().optional(),
    subUsers: z.array(z.string()).optional(),
    productionRangeFrom: z.number().int().min(1).max(99999).nullable().optional(),
    productionRangeTo: z.number().int().min(1).max(99999).nullable().optional(),
    defaultOrganizationUnit: z.enum(ORGANIZATION_UNIT_VALUES).nullable().optional()
});

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

// Preferencje użytkownika (motyw i przyszłe) — PUT /api/users/me/preferences.
export const userPreferenceSchema = z.object({
    key: z.enum(['theme']),
    value: z.enum(['light', 'dark'])
});

export type UserPreferenceInput = z.infer<typeof userPreferenceSchema>;

// =============================================================================
// PAGINACJA
// =============================================================================

export const shareDocumentTypeSchema = z.enum([
    'offer',
    'offer_studnie',
    'order_rury',
    'order_studnie'
]);

export const shareCreateSchema = z.object({
    documentType: shareDocumentTypeSchema,
    documentId: z.string().min(1, 'ID dokumentu jest wymagane'),
    userIds: z.array(z.string().min(1)).min(1, 'Wybierz co najmniej jednego użytkownika').max(50)
});

export const shareRevokeSchema = z.object({
    documentType: shareDocumentTypeSchema,
    documentId: z.string().min(1),
    userIds: z.array(z.string().min(1)).min(1).max(50)
});

export type ShareCreateInput = z.infer<typeof shareCreateSchema>;
export type ShareRevokeInput = z.infer<typeof shareRevokeSchema>;

// =============================================================================
// PARAMETR :id — FORMAT UUID (E3c: 400 przy malformed zamiast 404-oracle)
// ID dokumentów i share'y to crypto.randomUUID — sonda enumeracyjna
// (losowy string) dostaje 400 przed dotknięciem bazy.
// =============================================================================

export const idUuidParamSchema = z.object({
    id: z.string().uuid('Nieprawidłowy format ID')
});

export type IdUuidParam = z.infer<typeof idUuidParamSchema>;

export const paginationQuerySchema = z.object({
    skip: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    sort: z.enum(['createdAt', 'updatedAt', 'offer_number']).optional(),
    order: z.enum(['asc', 'desc']).default('desc'),
    cursor: z.string().optional(),
    cursorId: z.string().optional()
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
