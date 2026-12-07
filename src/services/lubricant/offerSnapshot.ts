import prisma from '../../prismaClient';
import { calculateLubricant } from './calculate';
import { pricingFromVersion } from '../pricelist/usage';
import { lubricantPricelistSchema } from '../../validators/lubricantSchemas';
import { splitLubricantConnections } from './policy';
import { lubricantConnectionsMatch, type LubricantConnection } from './connections';
import {
    lubricantOfferSnapshotSchema,
    type LubricantOfferSnapshot
} from '../../validators/lubricantOfferSchemas';

export interface LubricantSnapshotValidation {
    ok: boolean;
    status?: 400 | 403 | 409;
    code?: string;
    error?: string;
    versionId: string | null;
    snapshot: LubricantOfferSnapshot | null;
}

export function isEnabledLubricantSnapshot(value: unknown): boolean {
    return Boolean(
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        (value as Record<string, unknown>).enabled === true
    );
}

export function lubricantEnabledInOfferData(value: unknown): boolean | null {
    let data = value;
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data) as unknown;
        } catch {
            return null;
        }
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const lubricant = (data as Record<string, unknown>).lubricant;
    if (!lubricant || typeof lubricant !== 'object' || Array.isArray(lubricant)) return null;
    return typeof (lubricant as Record<string, unknown>).enabled === 'boolean'
        ? Boolean((lubricant as Record<string, unknown>).enabled)
        : null;
}

function canonicalJson(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (value && typeof value === 'object') {
        const row = value as Record<string, unknown>;
        return `{${Object.keys(row)
            .sort()
            .map((key) => `${JSON.stringify(key)}:${canonicalJson(row[key])}`)
            .join(',')}}`;
    }
    return JSON.stringify(value);
}

function matchesCalculation(
    snapshot: LubricantOfferSnapshot,
    calculated: ReturnType<typeof calculateLubricant>
): boolean {
    const close = (left: number, right: number) => Math.abs(left - right) < 1e-9;
    return (
        close(snapshot.rawKg, calculated.rawKg) &&
        snapshot.packageKg === calculated.packageKg &&
        snapshot.quantityKg === calculated.quantityKg &&
        snapshot.packageCount === calculated.packageCount &&
        snapshot.quantityKg === snapshot.packageCount * snapshot.packageKg &&
        close(snapshot.priceNetto, calculated.priceNetto) &&
        snapshot.rates.length === calculated.rates.length &&
        snapshot.rates.every((rate, index) => {
            const expected = calculated.rates[index];
            return (
                Boolean(expected) &&
                rate.dn === expected.dn &&
                rate.connections === expected.connections &&
                close(rate.kgPerConnection, expected.kgPerConnection) &&
                close(rate.rawKg, expected.rawKg) &&
                rate.source === expected.source
            );
        })
    );
}

/** Verifies client snapshots against the referenced immutable approved version. */
export async function validateLubricantOfferSnapshot(
    value: unknown,
    userRole: string | null,
    previousValue?: unknown,
    expectedConnections?: readonly LubricantConnection[],
    expectedEnabled?: boolean | null
): Promise<LubricantSnapshotValidation> {
    if (value === undefined) {
        if (expectedEnabled === true) {
            return {
                ok: false,
                status: 400,
                code: 'LUBRICANT_OFFER_STATE_MISMATCH',
                error: 'Zamówienie musi zachować włączony środek poślizgowy z powiązanej oferty',
                versionId: null,
                snapshot: null
            };
        }
        return { ok: true, versionId: null, snapshot: null };
    }
    const parsed = lubricantOfferSnapshotSchema.safeParse(value);
    if (!parsed.success) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_LUBRICANT_SNAPSHOT',
            error: parsed.error.issues[0]?.message ?? 'Nieprawidłowy snapshot środka poślizgowego',
            versionId: null,
            snapshot: null
        };
    }
    const snapshot = parsed.data;
    if (
        expectedEnabled !== null &&
        expectedEnabled !== undefined &&
        snapshot.enabled !== expectedEnabled
    ) {
        return {
            ok: false,
            status: 400,
            code: 'LUBRICANT_OFFER_STATE_MISMATCH',
            error: 'Włączenie środka poślizgowego w zamówieniu musi odpowiadać powiązanej ofercie',
            versionId: null,
            snapshot: null
        };
    }
    if (!snapshot.enabled) {
        return {
            ok: true,
            versionId: snapshot.previousSnapshot?.version?.id ?? null,
            snapshot
        };
    }
    if (
        !expectedConnections ||
        !lubricantConnectionsMatch(snapshot.connections, expectedConnections)
    ) {
        return {
            ok: false,
            status: 400,
            code: 'LUBRICANT_CONNECTIONS_MISMATCH',
            error: 'Połączenia środka poślizgowego nie odpowiadają produktom zapisanym w dokumencie',
            versionId: null,
            snapshot: null
        };
    }
    const previous = lubricantOfferSnapshotSchema.safeParse(previousValue);
    const previousActive = previous.success
        ? previous.data.enabled
            ? previous.data
            : previous.data.previousSnapshot
        : undefined;
    const unchangedPriorApproval =
        previousActive?.adminApproved && canonicalJson(previousActive) === canonicalJson(snapshot);
    const version = await prisma.pricelistVersion.findUnique({
        where: { id: snapshot.version!.id },
        select: { id: true, type: true, status: true, version: true, sha256: true }
    });
    if (!version || version.type !== 'lubricant' || version.status !== 'APPROVED') {
        return {
            ok: false,
            status: 409,
            code: 'LUBRICANT_VERSION_UNAVAILABLE',
            error: 'Wersja cennika środka poślizgowego ze snapshotu nie jest dostępna',
            versionId: null,
            snapshot: null
        };
    }
    if (
        version.version !== snapshot.version!.version ||
        version.sha256 !== snapshot.version!.sha256
    ) {
        return {
            ok: false,
            status: 409,
            code: 'LUBRICANT_VERSION_MISMATCH',
            error: 'Pieczątka wersji środka poślizgowego nie zgadza się z cennikiem',
            versionId: null,
            snapshot: null
        };
    }
    const versionPricing = await pricingFromVersion('lubricant', version);
    const config = lubricantPricelistSchema.parse(versionPricing.data);
    const { counted: countedConnections } = splitLubricantConnections(
        snapshot.connections,
        config.qualifyingSealTypes
    );
    const calculated = calculateLubricant(
        countedConnections.map(({ dn, connections }) => ({ dn, connections })),
        { manualQuantityKg: snapshot.manualOverride ? snapshot.quantityKg : undefined },
        config
    );
    if (!matchesCalculation(snapshot, calculated)) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_LUBRICANT_SNAPSHOT',
            error: 'Snapshot środka poślizgowego nie odpowiada danej wersji i ilości połączeń',
            versionId: null,
            snapshot: null
        };
    }
    if (calculated.adminApprovalRequired) {
        if (!snapshot.adminApproved || (userRole !== 'admin' && !unchangedPriorApproval)) {
            return {
                ok: false,
                status: 403,
                code: 'ADMIN_APPROVAL_REQUIRED',
                error: 'Interpolowana lub ekstrapolowana stawka wymaga zatwierdzenia administratora',
                versionId: null,
                snapshot: null
            };
        }
    } else if (snapshot.adminApproved) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_LUBRICANT_SNAPSHOT',
            error: 'Zatwierdzenie administratora nie jest wymagane dla stawek tabelarycznych',
            versionId: null,
            snapshot: null
        };
    }
    return { ok: true, versionId: version.id, snapshot };
}
