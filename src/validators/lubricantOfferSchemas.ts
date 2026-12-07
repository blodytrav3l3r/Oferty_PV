import { z } from 'zod';

const lubricantVersionStampSchema = z
    .object({
        id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
        version: z.string().min(1),
        sha256: z.string().regex(/^[a-f0-9]{64}$/)
    })
    .strict();

const lubricantRateUsageSchema = z
    .object({
        dn: z.string().min(1),
        connections: z.number().finite().nonnegative(),
        kgPerConnection: z.number().finite().positive(),
        rawKg: z.number().finite().nonnegative(),
        source: z.enum(['TABLE', 'INTERPOLATED', 'EXTRAPOLATED'])
    })
    .strict();

const lubricantConnectionSchema = z
    .object({
        dn: z.union([z.number().finite().positive(), z.string().regex(/^\d+(?:\/\d+)?$/)]),
        connections: z.number().finite().nonnegative(),
        sealTypeId: z.string().min(1).nullable().optional()
    })
    .strict();

const enabledLubricantSnapshotSchema = z
    .object({
        enabled: z.literal(true),
        rawKg: z.number().finite().nonnegative(),
        quantityKg: z.number().finite().nonnegative(),
        packageKg: z.number().finite().positive(),
        packageCount: z.number().int().nonnegative(),
        priceNetto: z.number().finite().nonnegative(),
        manualOverride: z.boolean(),
        adminApproved: z.boolean(),
        connections: z.array(lubricantConnectionSchema),
        rates: z.array(lubricantRateUsageSchema),
        version: lubricantVersionStampSchema.nullable()
    })
    .strict()
    .superRefine((snapshot, context) => {
        if (!snapshot.version) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['version'],
                message: 'Włączony środek poślizgowy wymaga pieczątki wersji'
            });
        }
        if (snapshot.packageCount * snapshot.packageKg !== snapshot.quantityKg) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['quantityKg'],
                message: 'Ilość nie zgadza się z liczbą opakowań'
            });
        }
        if (snapshot.rates.some((rate) => rate.source !== 'TABLE') && !snapshot.adminApproved) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['adminApproved'],
                message: 'Stawka interpolowana lub ekstrapolowana wymaga zatwierdzenia'
            });
        }
    });

const disabledLubricantSnapshotSchema = z
    .object({
        enabled: z.literal(false),
        rawKg: z.literal(0),
        quantityKg: z.literal(0),
        packageKg: z.number().finite().positive(),
        packageCount: z.literal(0),
        priceNetto: z.literal(0),
        manualOverride: z.literal(false),
        adminApproved: z.literal(false),
        connections: z.array(lubricantConnectionSchema).length(0),
        rates: z.array(lubricantRateUsageSchema).length(0),
        version: z.null(),
        previousSnapshot: enabledLubricantSnapshotSchema.optional()
    })
    .strict();

export const lubricantOfferSnapshotSchema = z.discriminatedUnion('enabled', [
    enabledLubricantSnapshotSchema,
    disabledLubricantSnapshotSchema
]);

export type LubricantOfferSnapshot = z.infer<typeof lubricantOfferSnapshotSchema>;

export function disabledLubricantOfferSnapshot(
    previousSnapshot?: Extract<LubricantOfferSnapshot, { enabled: true }>
): LubricantOfferSnapshot {
    return {
        enabled: false,
        rawKg: 0,
        quantityKg: 0,
        packageKg: 5,
        packageCount: 0,
        priceNetto: 0,
        manualOverride: false,
        adminApproved: false,
        connections: [],
        rates: [],
        version: null,
        ...(previousSnapshot ? { previousSnapshot } : {})
    };
}
