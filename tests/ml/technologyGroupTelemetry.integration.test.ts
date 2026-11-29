import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import crypto from 'node:crypto';
import prisma from '../../src/prismaClient';
import { getTechnologyGroupTelemetryStats } from '../../src/services/ml/technologyGroupTelemetry';

const TAG = `technology-group-telemetry-${crypto.randomUUID()}`;
const LOG_IDS = [
    `${TAG}-log-1`,
    `${TAG}-log-2`,
    `${TAG}-log-invalid`,
    `${TAG}-log-tangent`,
    `${TAG}-log-old`,
    `${TAG}-log-whitespace`,
    `${TAG}-log-oversized`
];

beforeAll(async () => {
    const sharedSnapshot = '{"totalPrice":100}';
    await prisma.ai_telemetry_logs.createMany({
        data: [
            {
                id: LOG_IDS[0],
                dn: '1000',
                wellType: null,
                wellId: `${TAG}-well`,
                offerId: `${TAG}-offer`,
                createdAt: '2026-01-02T00:00:00.000Z',
                solverSource: 'AI_SUGGEST',
                wasAccepted: true,
                wasModified: true,
                trainingEligible: true,
                featureSnapshot: sharedSnapshot,
                allComponentIds: '["component-1"]'
            },
            {
                id: LOG_IDS[1],
                dn: 'DN 1000',
                wellType: 'standard',
                wellId: `${TAG}-well`,
                offerId: `${TAG}-offer`,
                createdAt: '2026-01-03T00:00:00.000Z',
                solverSource: 'AUTO_JS',
                wasRejected: true,
                trainingEligible: false,
                featureSnapshot: sharedSnapshot,
                allComponentIds: '["component-1"]'
            },
            {
                id: LOG_IDS[2],
                dn: 'DN xyz',
                wellType: 'standard',
                createdAt: '2026-01-05T00:00:00.000Z'
            },
            {
                id: LOG_IDS[3],
                dn: '1200',
                wellType: 'styczna',
                createdAt: '2026-01-06T00:00:00.000Z'
            },
            {
                id: LOG_IDS[4],
                dn: '1600',
                wellType: 'standard',
                createdAt: '2025-12-31T00:00:00.000Z'
            },
            {
                id: LOG_IDS[5],
                dn: '   ',
                wellType: 'standard',
                createdAt: '2026-01-07T00:00:00.000Z'
            },
            {
                id: LOG_IDS[6],
                dn: '9'.repeat(5000),
                wellType: 'standard',
                createdAt: '2026-01-08T00:00:00.000Z'
            }
        ]
    });
    await prisma.ai_telemetry_events.createMany({
        data: [
            {
                id: `${TAG}-event-linked`,
                telemetryId: LOG_IDS[0],
                eventType: 'label_accept',
                createdAt: '2026-01-04T00:00:00.000Z'
            },
            {
                id: `${TAG}-event-unlinked`,
                telemetryId: `${TAG}-missing`,
                eventType: 'label_reject',
                createdAt: '2026-01-04T00:00:00.000Z'
            },
            {
                id: `${TAG}-event-old-log`,
                telemetryId: LOG_IDS[4],
                eventType: 'label_modify',
                createdAt: '2026-01-04T00:00:00.000Z'
            }
        ]
    });
});

afterAll(async () => {
    await prisma.ai_telemetry_events.deleteMany({ where: { id: { startsWith: TAG } } });
    await prisma.ai_telemetry_logs.deleteMany({ where: { id: { startsWith: TAG } } });
    await prisma.$disconnect();
});

describe('technology-group telemetry PostgreSQL aggregation', () => {
    it('merges normalized group aliases and counts only distinct snapshot identities', async () => {
        const stats = await getTechnologyGroupTelemetryStats(
            '2026-01-01T00:00:00.000Z',
            '2026-01-31T23:59:59.999Z'
        );

        expect(stats.groups).toContainEqual(
            expect.objectContaining({
                key: 'dn:1000',
                telemetryLogs: 2,
                uniqueWells: 1,
                uniqueOffers: 1,
                snapshotConfigurations: 1,
                aiSuggestLogs: 1,
                acceptedLogs: 1,
                rejectedLogs: 1,
                modifiedLogs: 1,
                structurallyTrainingEligibleLogs: 1,
                linkedDecisionEvents: { accepted: 1, rejected: 0, modified: 0 },
                firstSampleAt: '2026-01-02T00:00:00.000Z',
                lastSampleAt: '2026-01-03T00:00:00.000Z'
            })
        );
        expect(stats.groups.find((group) => group.key === 'dn:1000')?.linkedTelemetryEvents).toBe(
            1
        );
        expect(stats.unattributedTelemetryEvents).toBe(1);
        expect(stats.groups).toContainEqual(
            expect.objectContaining({ key: 'data:invalid', telemetryLogs: 2 })
        );
        expect(stats.groups).toContainEqual(
            expect.objectContaining({ key: 'type:styczna', telemetryLogs: 1 })
        );
        expect(stats.groups).toContainEqual(
            expect.objectContaining({ key: 'data:unknown', telemetryLogs: 1 })
        );
        expect(stats.groups).toContainEqual(
            expect.objectContaining({ key: 'data:invalid', telemetryLogs: 2 })
        );
        expect(stats.groups).toContainEqual(
            expect.objectContaining({
                key: 'dn:1600',
                telemetryLogs: 0,
                linkedTelemetryEvents: 1,
                linkedDecisionEvents: { accepted: 0, rejected: 0, modified: 1 }
            })
        );
    });
});
