import { z } from 'zod';
import rawProfile from './documentProfile.json';

const label = z.string().trim().min(1);
const term = z.object({
    text: label,
    opts: z
        .object({
            bold: z.boolean().optional(),
            marginTop: z.number().int().nonnegative().optional()
        })
        .optional(),
    afterTable: z.enum(['transport_security', 'transport_loops']).optional()
});

const schema = z
    .object({
        example: z.boolean(),
        company: label,
        rury: z
            .array(term.extend({ afterTable: z.literal('transport_security').optional() }))
            .min(1),
        studnie: z.array(term).min(1),
        security: z.array(z.tuple([label, label])),
        loops: z.array(z.tuple([label, label, label, label, label]))
    })
    .refine(
        ({ rury, studnie, security, loops }) =>
            [...rury, ...studnie].every(({ afterTable }) => {
                if (afterTable === 'transport_security') return security.length > 0;
                if (afterTable === 'transport_loops') return loops.length > 0;
                return true;
            }),
        'Brak danych tabeli wskazanej w warunkach handlowych dokumentu'
    );

export const documentProfile = schema.parse(rawProfile);
