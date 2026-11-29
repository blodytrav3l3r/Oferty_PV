import { Prisma } from '../../../generated/prisma-postgres/client';

export function technologyGroupKeySql(dnColumn: Prisma.Sql, typeColumn: Prisma.Sql): Prisma.Sql {
    const normalizedDn = Prisma.sql`LOWER(BTRIM(${dnColumn}))`;
    const normalizedType = Prisma.sql`LOWER(BTRIM(${typeColumn}))`;
    const dnDigits = Prisma.sql`REGEXP_REPLACE(${normalizedDn}, '^dn[[:space:]]*', '')`;
    const nominalDn = Prisma.sql`CASE
        WHEN ${normalizedDn} ~ '^(dn[[:space:]]*)?[0-9]+$' THEN
            CASE WHEN LENGTH(${dnDigits}) BETWEEN 1 AND 16 THEN
                CASE WHEN ${dnDigits}::numeric BETWEEN 1 AND 9007199254740991
                    THEN ${dnDigits}::numeric ELSE NULL END
                ELSE NULL END
        ELSE NULL
    END`;
    const isTangent = Prisma.sql`(${normalizedType} IN ('styczna', 'styczna_1200') OR ${normalizedDn} = 'styczna')`;
    const missingDn = Prisma.sql`(${dnColumn} IS NULL OR BTRIM(${dnColumn}) = '')`;

    return Prisma.sql`CASE
        WHEN ${isTangent} THEN 'type:styczna'
        WHEN (${nominalDn}) IS NULL AND ${missingDn} THEN 'data:unknown'
        WHEN (${nominalDn}) IS NULL THEN 'data:invalid'
        WHEN ${normalizedType} IN ('psia_buda', 'psia buda', 'psia-buda')
            THEN 'type:psia_buda:dn:' || (${nominalDn})::text
        WHEN ${normalizedType} IS NULL OR ${normalizedType} = 'standard'
            THEN 'dn:' || (${nominalDn})::text
        ELSE 'data:unknown_type:dn:' || (${nominalDn})::text
    END`;
}
