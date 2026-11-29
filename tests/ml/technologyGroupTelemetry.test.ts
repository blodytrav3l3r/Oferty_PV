import {
    aggregateTechnologyGroupTelemetry,
    resolveTelemetryStatsPeriod,
    type RawTelemetryGroupRow,
    type RawLinkedEventRow
} from '../../src/services/ml/technologyGroupTelemetry';

describe('aggregateTechnologyGroupTelemetry', () => {
    it('bounds telemetry aggregation to an explicit or default 90-day period', () => {
        const now = new Date('2026-11-30T00:00:00.000Z');
        expect(resolveTelemetryStatsPeriod(undefined, undefined, now)).toEqual({
            from: '2026-09-01T00:00:00.000Z',
            to: '2026-11-30T00:00:00.000Z'
        });
        expect(
            resolveTelemetryStatsPeriod('2025-01-01T00:00:00.000Z', '2026-11-30T00:00:00.000Z', now)
        ).toBeNull();
    });

    it('combines linked decision events with grouped telemetry snapshots and keeps unlinked decisions separate', () => {
        const logs: RawTelemetryGroupRow[] = [
            {
                groupKey: 'dn:1000',
                telemetryLogs: '10',
                uniqueWells: '4',
                uniqueOffers: '3',
                snapshotConfigurations: '8',
                aiSuggestLogs: '2',
                acceptedLogs: '3',
                rejectedLogs: '1',
                modifiedLogs: '2',
                structurallyTrainingEligibleLogs: '6',
                missingDn: '0',
                missingWellType: '1',
                missingFeatureSnapshot: '2',
                missingComponents: '1',
                firstSampleAt: '2026-01-01T00:00:00.000Z',
                lastSampleAt: '2026-02-01T00:00:00.000Z'
            }
        ];
        const events: RawLinkedEventRow[] = [
            { groupKey: 'dn:1000', eventType: 'label_accept', isUnlinked: false, eventCount: '2' },
            { groupKey: 'dn:1000', eventType: 'auto_run', isUnlinked: false, eventCount: '1' },
            { groupKey: 'dn:1000', eventType: 'label_modify', isUnlinked: false, eventCount: '1' },
            { groupKey: null, eventType: 'user_change', isUnlinked: true, eventCount: '3' }
        ];

        expect(
            aggregateTechnologyGroupTelemetry(logs, events, {
                from: '2026-01-01T00:00:00.000Z',
                to: '2026-02-28T00:00:00.000Z'
            })
        ).toMatchObject({
            modelVersion: null,
            groups: [
                {
                    key: 'dn:1000',
                    telemetryLogs: 10,
                    snapshotConfigurations: 8,
                    aiSuggestLogs: 2,
                    structurallyTrainingEligibleLogs: 6,
                    linkedTelemetryEvents: 4,
                    linkedDecisionEvents: { accepted: 2, rejected: 0, modified: 1 }
                }
            ],
            unattributedTelemetryEvents: 3
        });
    });

    it('rejects unsafe aggregate counts instead of emitting rounded statistics', () => {
        const logs: RawTelemetryGroupRow[] = [
            {
                groupKey: 'dn:1000',
                telemetryLogs: '9007199254740992',
                uniqueWells: '0',
                uniqueOffers: '0',
                snapshotConfigurations: '0',
                aiSuggestLogs: '0',
                acceptedLogs: '0',
                rejectedLogs: '0',
                modifiedLogs: '0',
                structurallyTrainingEligibleLogs: '0',
                missingDn: '0',
                missingWellType: '0',
                missingFeatureSnapshot: '0',
                missingComponents: '0',
                firstSampleAt: null,
                lastSampleAt: null
            }
        ];

        expect(() =>
            aggregateTechnologyGroupTelemetry(logs, [], {
                from: '2026-01-01T00:00:00.000Z',
                to: '2026-02-01T00:00:00.000Z'
            })
        ).toThrow('safe integer');
    });
});
