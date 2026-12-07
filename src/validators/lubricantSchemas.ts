import { z } from 'zod';

const lubricantRateSchema = z
    .object({
        dn: z.string().regex(/^\d+(?:\/\d+)?$/, 'DN musi być liczbą albo typem złożonym'),
        kgPerConnection: z.number().finite().positive()
    })
    .strict();

export const lubricantPricelistSchema = z
    .object({
        packageKg: z.literal(5),
        pricePerKg: z.number().finite().nonnegative(),
        rates: z.array(lubricantRateSchema).min(1),
        qualifyingSealTypes: z.record(z.string().regex(/^[A-Za-z0-9_-]+$/), z.boolean()).default({})
    })
    .strict()
    .superRefine((config, context) => {
        const brakType = Object.keys(config.qualifyingSealTypes).find(
            (type) => type.trim().toLowerCase() === 'brak'
        );
        if (brakType && config.qualifyingSealTypes[brakType] === true) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['qualifyingSealTypes', brakType],
                message: 'Typ uszczelki „brak” nie może wymagać środka poślizgowego'
            });
        }
        const dns = new Set<string>();
        config.rates.forEach((rate, index) => {
            const canonicalDn = /^\d+$/.test(rate.dn) ? String(Number(rate.dn)) : rate.dn;
            if (dns.has(canonicalDn)) {
                context.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['rates', index, 'dn'],
                    message: `DN ${rate.dn} powtarza się w tabeli`
                });
            }
            dns.add(canonicalDn);
        });
    });

export type LubricantPricelistConfig = z.infer<typeof lubricantPricelistSchema>;
