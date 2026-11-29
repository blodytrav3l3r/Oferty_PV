import {
    computeTechnologyGroupDiagnostics,
    parseTechnologyGroupDiagnosticsFromSnapshot
} from '../../src/services/ml/technologyGroupDiagnostics';
import { resolveTechnologyGroup } from '../../src/services/ml/technologyGroup';

const rocAuc = (scores: number[], labels: number[]) => {
    const positives = scores.filter((_, index) => labels[index] === 1);
    const negatives = scores.filter((_, index) => labels[index] === 0);
    let wins = 0;
    for (const positive of positives) {
        for (const negative of negatives) {
            if (positive > negative) wins++;
            else if (positive === negative) wins += 0.5;
        }
    }
    return positives.length && negatives.length
        ? wins / (positives.length * negatives.length)
        : 0.5;
};

describe('computeTechnologyGroupDiagnostics', () => {
    it('reports exact split counts and held-out metrics by dynamic group', () => {
        const dn1000 = resolveTechnologyGroup(1000, 'standard');
        const tangent = resolveTechnologyGroup('styczna', null);
        const diagnostics = computeTechnologyGroupDiagnostics(
            [
                {
                    split: 'train',
                    group: dn1000,
                    label: 1,
                    wellId: 'w1',
                    offerId: 'o1',
                    observedAt: '2026-01-03T00:00:00.000Z'
                },
                {
                    split: 'validation',
                    group: dn1000,
                    label: 0,
                    wellId: 'w2',
                    offerId: 'o2',
                    observedAt: '2026-01-02T00:00:00.000Z'
                },
                {
                    split: 'test',
                    group: dn1000,
                    label: 1,
                    score: 0.9,
                    wellId: 'w3',
                    offerId: 'o3',
                    observedAt: '2026-01-04T00:00:00.000Z'
                },
                { split: 'test', group: dn1000, label: 0, score: 0.1, wellId: 'w4', offerId: 'o4' },
                { split: 'test', group: tangent, label: 1, score: 0.8, wellId: 'w5', offerId: 'o5' }
            ],
            rocAuc
        );

        expect(diagnostics.totalSamples).toBe(5);
        expect(diagnostics.groups.map((group) => group.key)).toEqual(['dn:1000', 'type:styczna']);
        expect(diagnostics.groups[0]).toMatchObject({
            samples: { train: 1, validation: 1, test: 2 },
            classes: {
                train: { positive: 1, negative: 0 },
                validation: { positive: 0, negative: 1 },
                test: { positive: 1, negative: 1 }
            },
            uniqueWells: { train: 1, validation: 1, test: 2 },
            firstSampleAt: '2026-01-02T00:00:00.000Z',
            lastSampleAt: '2026-01-04T00:00:00.000Z',
            testMetrics: {
                sampleSize: 2,
                accuracy: 1,
                precision: 1,
                recall: 1,
                f1: 1,
                rocAuc: 1,
                status: 'available'
            }
        });
        expect(diagnostics.groups[1].testMetrics).toMatchObject({
            sampleSize: 1,
            accuracy: null,
            rocAuc: null,
            status: 'insufficient_data'
        });
    });

    it('keeps unknown classifications in totals and does not turn absent data into zero quality', () => {
        const unknown = resolveTechnologyGroup(null, null);
        const diagnostics = computeTechnologyGroupDiagnostics(
            [{ split: 'test', group: unknown, label: 0, score: 0.2, wellId: null, offerId: null }],
            rocAuc
        );

        expect(diagnostics).toMatchObject({
            status: 'partial',
            totalSamples: 1,
            classifiedSamples: 0,
            groups: [
                {
                    key: 'data:unknown',
                    samples: { train: 0, validation: 0, test: 1 },
                    shareOfDataset: 1,
                    testMetrics: {
                        sampleSize: 1,
                        accuracy: null,
                        f1: null,
                        rocAuc: null,
                        status: 'insufficient_data'
                    }
                }
            ]
        });
    });

    it('rejects malformed persisted snapshots', () => {
        expect(
            parseTechnologyGroupDiagnosticsFromSnapshot('{"technologyGroupDiagnostics":{}}')
        ).toBeNull();
        expect(parseTechnologyGroupDiagnosticsFromSnapshot('{invalid')).toBeNull();
    });

    it('retains per-group exclusions even when no sample from the group survives splitting', () => {
        const diagnostics = computeTechnologyGroupDiagnostics([], rocAuc, {
            missingLabelTime: 1,
            invalidGroupIdentity: 0,
            purgedGroups: 0,
            purgedSamples: 0,
            byGroup: {
                'type:styczna': {
                    missingLabelTime: 1,
                    invalidGroupIdentity: 0,
                    purgedSamples: 0
                }
            }
        });

        expect(diagnostics.groups).toEqual([
            expect.objectContaining({
                key: 'type:styczna',
                samples: { train: 0, validation: 0, test: 0 },
                excluded: { missingLabelTime: 1, invalidGroupIdentity: 0, purgedSamples: 0 }
            })
        ]);
        expect(diagnostics.totalSamples).toBe(0);
    });
});
