import { Prisma } from '../../../generated/prisma-postgres/client';
import prisma from '../../prismaClient';
import { resolveTechnologyGroupKey, type TechnologyGroup } from './technologyGroup';
import { technologyGroupKeySql } from './technologyGroupSql';

export interface RawTelemetryGroupRow {
    groupKey: string;
    telemetryLogs: string;
    uniqueWells: string;
    uniqueOffers: string;
    snapshotConfigurations: string;
    aiSuggestLogs: string;
    acceptedLogs: string;
    rejectedLogs: string;
    modifiedLogs: string;
    structurallyTrainingEligibleLogs: string;
    missingDn: string;
    missingWellType: string;
    missingFeatureSnapshot: string;
    missingComponents: string;
    firstSampleAt: string | null;
    lastSampleAt: string | null;
}

export interface RawLinkedEventRow {
    groupKey: string | null;
    eventType: string;
    isUnlinked: boolean;
    eventCount: string;
}

export interface TechnologyGroupTelemetryStats {
    source: 'ai_telemetry_logs';
    modelVersion: null;
    period: { from: string; to: string };
    groups: Array<{
        key: string;
        label: string;
        kind: TechnologyGroup['kind'];
        telemetryLogs: number;
        uniqueWells: number;
        uniqueOffers: number;
        snapshotConfigurations: number;
        aiSuggestLogs: number;
        acceptedLogs: number;
        rejectedLogs: number;
        modifiedLogs: number;
        structurallyTrainingEligibleLogs: number;
        missingDn: number;
        missingWellType: number;
        missingFeatureSnapshot: number;
        missingComponents: number;
        linkedTelemetryEvents: number;
        linkedDecisionEvents: { accepted: number; rejected: number; modified: number };
        firstSampleAt: string | null;
        lastSampleAt: string | null;
    }>;
    unattributedTelemetryEvents: number;
}

function createEmptyTelemetryGroup(
    group: TechnologyGroup
): TechnologyGroupTelemetryStats['groups'][number] {
    return {
        key: group.key,
        label: group.label,
        kind: group.kind,
        telemetryLogs: 0,
        uniqueWells: 0,
        uniqueOffers: 0,
        snapshotConfigurations: 0,
        aiSuggestLogs: 0,
        acceptedLogs: 0,
        rejectedLogs: 0,
        modifiedLogs: 0,
        structurallyTrainingEligibleLogs: 0,
        missingDn: 0,
        missingWellType: 0,
        missingFeatureSnapshot: 0,
        missingComponents: 0,
        linkedTelemetryEvents: 0,
        linkedDecisionEvents: { accepted: 0, rejected: 0, modified: 0 },
        firstSampleAt: null,
        lastSampleAt: null
    };
}

export function resolveTelemetryStatsPeriod(
    from: string | undefined,
    to: string | undefined,
    now: Date = new Date()
): { from: string; to: string } | null {
    const end = to ? Date.parse(to) : now.getTime();
    const start = from ? Date.parse(from) : end - 90 * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
    if (end - start > 366 * 24 * 60 * 60 * 1000) return null;
    return { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
}

function safeCount(value: string): number {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
        throw new Error('Telemetry aggregate count is outside the safe integer range');
    }
    return parsed;
}

export function aggregateTechnologyGroupTelemetry(
    logRows: readonly RawTelemetryGroupRow[],
    eventRows: readonly RawLinkedEventRow[],
    period: TechnologyGroupTelemetryStats['period']
): TechnologyGroupTelemetryStats {
    const groups = new Map<string, TechnologyGroupTelemetryStats['groups'][number]>();
    for (const row of logRows) {
        const identity = resolveTechnologyGroupKey(row.groupKey);
        groups.set(identity.key, {
            key: identity.key,
            label: identity.label,
            kind: identity.kind,
            telemetryLogs: safeCount(row.telemetryLogs),
            uniqueWells: safeCount(row.uniqueWells),
            uniqueOffers: safeCount(row.uniqueOffers),
            snapshotConfigurations: safeCount(row.snapshotConfigurations),
            aiSuggestLogs: safeCount(row.aiSuggestLogs),
            acceptedLogs: safeCount(row.acceptedLogs),
            rejectedLogs: safeCount(row.rejectedLogs),
            modifiedLogs: safeCount(row.modifiedLogs),
            structurallyTrainingEligibleLogs: safeCount(row.structurallyTrainingEligibleLogs),
            missingDn: safeCount(row.missingDn),
            missingWellType: safeCount(row.missingWellType),
            missingFeatureSnapshot: safeCount(row.missingFeatureSnapshot),
            missingComponents: safeCount(row.missingComponents),
            linkedTelemetryEvents: 0,
            linkedDecisionEvents: { accepted: 0, rejected: 0, modified: 0 },
            firstSampleAt: row.firstSampleAt,
            lastSampleAt: row.lastSampleAt
        });
    }

    let unattributedTelemetryEvents = 0;
    for (const event of eventRows) {
        const eventCount = safeCount(event.eventCount);
        if (event.isUnlinked || !event.groupKey) {
            unattributedTelemetryEvents += eventCount;
            continue;
        }
        const identity = resolveTechnologyGroupKey(event.groupKey);
        const group = groups.get(identity.key) ?? createEmptyTelemetryGroup(identity);
        group.linkedTelemetryEvents += eventCount;
        if (event.eventType === 'label_accept') group.linkedDecisionEvents.accepted += eventCount;
        else if (event.eventType === 'label_reject')
            group.linkedDecisionEvents.rejected += eventCount;
        else if (event.eventType === 'label_modify')
            group.linkedDecisionEvents.modified += eventCount;
        groups.set(identity.key, group);
    }

    return {
        source: 'ai_telemetry_logs',
        modelVersion: null,
        period,
        groups: [...groups.values()].sort((left, right) => left.key.localeCompare(right.key)),
        unattributedTelemetryEvents
    };
}

export async function getTechnologyGroupTelemetryStats(
    from: string,
    to: string
): Promise<TechnologyGroupTelemetryStats> {
    const logGroupKey = technologyGroupKeySql(Prisma.raw('"dn"'), Prisma.raw('"wellType"'));
    const eventGroupKey = technologyGroupKeySql(Prisma.raw('"dn"'), Prisma.raw('"wellType"'));
    const [logRows, eventRows] = await Promise.all([
        prisma.$queryRaw<RawTelemetryGroupRow[]>`
            WITH classified AS (
                SELECT *, ${logGroupKey} AS "groupKey"
                FROM "ai_telemetry_logs"
                WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
            )
            SELECT
                "groupKey",
                COUNT(*)::text AS "telemetryLogs",
                COUNT(DISTINCT "wellId")::text AS "uniqueWells",
                COUNT(DISTINCT "offerId")::text AS "uniqueOffers",
                COUNT(DISTINCT ("featureSnapshot", "allComponentIds"))
                    FILTER (WHERE "featureSnapshot" IS NOT NULL AND "featureSnapshot" NOT IN ('', '{}')
                        AND "allComponentIds" IS NOT NULL AND "allComponentIds" NOT IN ('', '[]'))::text
                    AS "snapshotConfigurations",
                COUNT(*) FILTER (WHERE "solverSource" = 'AI_SUGGEST')::text AS "aiSuggestLogs",
                COUNT(*) FILTER (WHERE "wasAccepted" = true)::text AS "acceptedLogs",
                COUNT(*) FILTER (WHERE "wasRejected" = true)::text AS "rejectedLogs",
                COUNT(*) FILTER (WHERE "wasModified" = true)::text AS "modifiedLogs",
                COUNT(*) FILTER (WHERE "trainingEligible" = true)::text
                    AS "structurallyTrainingEligibleLogs",
                COUNT(*) FILTER (WHERE "dn" IS NULL OR BTRIM("dn") = '')::text AS "missingDn",
                COUNT(*) FILTER (WHERE "wellType" IS NULL OR BTRIM("wellType") = '')::text
                    AS "missingWellType",
                COUNT(*) FILTER (WHERE "featureSnapshot" IS NULL OR "featureSnapshot" IN ('', '{}'))::text
                    AS "missingFeatureSnapshot",
                COUNT(*) FILTER (WHERE "allComponentIds" IS NULL OR "allComponentIds" IN ('', '[]'))::text
                    AS "missingComponents",
                MIN("createdAt") AS "firstSampleAt",
                MAX("createdAt") AS "lastSampleAt"
            FROM classified
            GROUP BY "groupKey"
        `,
        prisma.$queryRaw<RawLinkedEventRow[]>`
            WITH decisionRows AS (
                SELECT l."dn", l."wellType", e."eventType", (l."id" IS NULL) AS "isUnlinked"
                FROM "ai_telemetry_events" e
                LEFT JOIN "ai_telemetry_logs" l ON l."id" = e."telemetryId"
                WHERE e."createdAt" >= ${from} AND e."createdAt" <= ${to}
            ), classified AS (
                SELECT *, CASE WHEN "isUnlinked" THEN NULL ELSE ${eventGroupKey} END AS "groupKey"
                FROM decisionRows
            )
            SELECT
                "groupKey",
                "eventType",
                "isUnlinked",
                COUNT(*)::text AS "eventCount"
            FROM classified
            GROUP BY "groupKey", "eventType", "isUnlinked"
        `
    ]);
    return aggregateTechnologyGroupTelemetry(logRows, eventRows, { from, to });
}
