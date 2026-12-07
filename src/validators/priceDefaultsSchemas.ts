/**
 * Schematy walidacji Zod dla wierszy cennika (używane przez walidację wersji).
 *
 * Kontrakt pól 1:1 z modelami Prisma (schema.prisma). Zod daje wczesną
 * diagnostykę per pole przy restore; Prisma pozostaje twardym guardem
 * runtime. Pola wymagane = pola bez defaulta w modelu.
 */

import { z } from 'zod';

export const productsRuryRowSchema = z.object({
    id: z.string(),
    name: z.string(),
    category: z.string(),
    price: z.number().finite().nonnegative(),
    transport: z.number().nullable().optional(),
    weight: z.number().nullable().optional(),
    area: z.number().nullable().optional()
});

export const productsStudnieRowSchema = z
    .object({
        id: z.string(),
        name: z.string(),
        category: z.string(),
        componentType: z.string(),
        sealTypeId: z
            .string()
            .regex(/^[A-Za-z0-9_-]+$/)
            .nullable()
            .optional(),
        dn: z.string().nullable().optional(),
        height: z.number().int().nullable().optional(),
        weight: z.number().nullable().optional(),
        price: z.number().finite().nonnegative().optional(),
        area: z.number().nullable().optional(),
        areaExt: z.number().nullable().optional(),
        transport: z.number().nullable().optional(),
        magazynWL: z.boolean().optional(),
        magazynKLB: z.boolean().optional(),
        formaStandardowa: z.boolean().optional(),
        formaStandardowaKLB: z.boolean().optional(),
        active: z.boolean().optional(),
        zapasDol: z.number().int().nullable().optional(),
        zapasGora: z.number().int().nullable().optional(),
        zapasDolMin: z.number().int().nullable().optional(),
        zapasGoraMin: z.number().int().nullable().optional(),
        spocznikH: z.string().nullable().optional(),
        hMin1: z.number().int().nullable().optional(),
        hMax1: z.number().int().nullable().optional(),
        cena1: z.number().finite().nonnegative().nullable().optional(),
        hMin2: z.number().int().nullable().optional(),
        hMax2: z.number().int().nullable().optional(),
        cena2: z.number().finite().nonnegative().nullable().optional(),
        hMin3: z.number().int().nullable().optional(),
        hMax3: z.number().int().nullable().optional(),
        cena3: z.number().finite().nonnegative().nullable().optional(),
        doplataPEHD: z.number().nullable().optional(),
        doplataZelbet: z.number().nullable().optional(),
        doplataDrabNierdzewna: z.number().nullable().optional(),
        malowanieWewnetrzne: z.number().nullable().optional(),
        malowanieZewnetrzne: z.number().nullable().optional()
    })
    .superRefine((row, context) => {
        if (row.componentType !== 'kineta') return;

        const bands = [
            { min: row.hMin1, max: row.hMax1, price: row.cena1, field: 'cena1' },
            { min: row.hMin2, max: row.hMax2, price: row.cena2, field: 'cena2' },
            { min: row.hMin3, max: row.hMax3, price: row.cena3, field: 'cena3' }
        ];
        const usableBands = bands.filter(
            (band) =>
                band.min != null && band.max != null && band.price != null && band.min <= band.max
        );

        if (usableBands.length === 0) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['cena1'],
                message: 'Kineta musi mieć co najmniej jeden poprawny zakres Hmin/Hmax z ceną'
            });
        }

        for (const band of bands) {
            const hasBounds = band.min != null || band.max != null;
            if (
                hasBounds &&
                (band.min == null || band.max == null || band.min > band.max || band.price == null)
            ) {
                context.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: [band.field],
                    message:
                        'Zakres kinety wymaga Hmin, Hmax i ceny; Hmax nie może być mniejsze od Hmin'
                });
            }
        }
    });

export const precoKonfigRowSchema = z.object({
    id: z.string(),
    key: z.string(),
    value: z.string()
});

export const precoKinetyRowSchema = z.object({
    id: z.string(),
    order: z.number().int(),
    dn: z.number().int(),
    wellDn: z.number().int(),
    height: z.number().int(),
    cena: z.number().finite().nonnegative()
});

/**
 * Zakres bez trafialnego przedzialu jest martwy: `_findPrecoRange`
 * (`public/js/studnie/precoCalcCore.js`) nie dopasuje go i zwroci 0 zl
 * bez zadnego sygnalu (realny przypadek: DN2000 redukcja 901-1000 max=10,
 * DN2500 uniesienie 401-500 max=400). Dlatego max musi byc dodatni
 * i nie mniejszy od min.
 */
export const precoZakresyRowSchema = z
    .object({
        id: z.string(),
        order: z.number().int(),
        label: z.string(),
        min: z.number().int(),
        max: z.number().int(),
        grupy: z.string(),
        wellDn: z.number().int()
    })
    .refine((row) => row.max > 0 && row.max >= row.min, {
        path: ['max'],
        message: 'Zakres PRECO wymaga max >= min i max > 0 (inaczej cena nigdy się nie dopasuje)'
    });

export type ProductsRuryRow = z.infer<typeof productsRuryRowSchema>;
export type ProductsStudnieRow = z.infer<typeof productsStudnieRowSchema>;
export type PrecoKonfigRow = z.infer<typeof precoKonfigRowSchema>;
export type PrecoKinetyRow = z.infer<typeof precoKinetyRowSchema>;
export type PrecoZakresyRow = z.infer<typeof precoZakresyRowSchema>;
