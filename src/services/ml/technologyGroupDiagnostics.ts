import { z } from 'zod';
import type { TrainingSplit } from './trainingLineage';
import { resolveTechnologyGroupKey, type TechnologyGroup } from './technologyGroup';
import {
    computeBrier,
    computeConfusion,
    computeEce,
    computeLogLoss,
    computePrAuc
} from './metrics';

const countSchema = z.number().int().nonnegative().refine(Number.isSafeInteger);
const weightSchema = z.number().finite().nonnegative();
const nullableRateSchema = z.number().finite().min(0).max(1).nullable();
const splitCountsSchema = z.object({
    train: countSchema,
    validation: countSchema,
    test: countSchema
});
const splitWeightsSchema = z.object({
    train: weightSchema,
    validation: weightSchema,
    test: weightSchema
});

export const technologyGroupDiagnosticsSchema = z
    .object({
        version: z.literal(1),
        source: z.literal('training_run_split'),
        evaluationSplit: z.literal('test'),
        status: z.enum(['available', 'partial', 'unavailable']),
        totalSamples: countSchema,
        classifiedSamples: countSchema,
        excluded: z.object({
            missingLabelTime: countSchema,
            invalidGroupIdentity: countSchema,
            purgedGroups: countSchema,
            purgedSamples: countSchema,
            byGroup: z
                .record(
                    z.string(),
                    z.object({
                        missingLabelTime: countSchema,
                        invalidGroupIdentity: countSchema,
                        purgedSamples: countSchema
                    })
                )
                .optional()
        }),
        groups: z.array(
            z.object({
                key: z.string().min(1),
                label: z.string().min(1),
                kind: z.enum(['diameter', 'special', 'tangent', 'unknown', 'invalid']),
                nominalDn: countSchema.nullable(),
                samples: splitCountsSchema,
                effectiveWeight: splitWeightsSchema,
                classes: z.object({
                    train: z.object({ positive: countSchema, negative: countSchema }),
                    validation: z.object({ positive: countSchema, negative: countSchema }),
                    test: z.object({ positive: countSchema, negative: countSchema })
                }),
                uniqueWells: splitCountsSchema,
                uniqueOffers: splitCountsSchema,
                firstSampleAt: z.string().datetime({ offset: true }).nullable().optional(),
                lastSampleAt: z.string().datetime({ offset: true }).nullable().optional(),
                excluded: z
                    .object({
                        missingLabelTime: countSchema,
                        invalidGroupIdentity: countSchema,
                        purgedSamples: countSchema
                    })
                    .optional(),
                shareOfDataset: nullableRateSchema,
                testMetrics: z.object({
                    sampleSize: countSchema,
                    positive: countSchema,
                    negative: countSchema,
                    accuracy: nullableRateSchema,
                    precision: nullableRateSchema,
                    recall: nullableRateSchema,
                    f1: nullableRateSchema,
                    rocAuc: nullableRateSchema,
                    prAuc: nullableRateSchema,
                    logLoss: weightSchema.nullable(),
                    brierScore: nullableRateSchema,
                    ece: nullableRateSchema,
                    confusion: z
                        .object({
                            tp: countSchema,
                            fp: countSchema,
                            fn: countSchema,
                            tn: countSchema
                        })
                        .nullable(),
                    status: z.enum(['available', 'insufficient_data'])
                })
            })
        )
    })
    .refine((value) => value.classifiedSamples <= value.totalSamples)
    .refine(
        (value) =>
            value.groups.reduce(
                (sum, group) =>
                    sum + group.samples.train + group.samples.validation + group.samples.test,
                0
            ) === value.totalSamples
    );

export type TechnologyGroupDiagnostics = z.infer<typeof technologyGroupDiagnosticsSchema>;

export interface TechnologyGroupTrainingSample {
    split: TrainingSplit;
    group: TechnologyGroup;
    label: 0 | 1;
    wellId: string | null;
    offerId: string | null;
    observedAt?: string | null;
    weight?: number;
    score?: number;
}

export interface TechnologyGroupExcludedSamples {
    missingLabelTime: number;
    invalidGroupIdentity: number;
    purgedGroups: number;
    purgedSamples: number;
    byGroup?: Record<
        string,
        {
            missingLabelTime: number;
            invalidGroupIdentity: number;
            purgedSamples: number;
        }
    >;
}

const EMPTY_EXCLUSIONS: TechnologyGroupExcludedSamples = {
    missingLabelTime: 0,
    invalidGroupIdentity: 0,
    purgedGroups: 0,
    purgedSamples: 0
};

type Counts = Record<TrainingSplit, number>;
type ClassCounts = Record<TrainingSplit, { positive: number; negative: number }>;
type UniqueCounts = Record<TrainingSplit, Set<string>>;

function emptyCounts(): Counts {
    return { train: 0, validation: 0, test: 0 };
}

function emptyClasses(): ClassCounts {
    return {
        train: { positive: 0, negative: 0 },
        validation: { positive: 0, negative: 0 },
        test: { positive: 0, negative: 0 }
    };
}

function uniqueId(value: string | null): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function metricValues(
    testSamples: readonly TechnologyGroupTrainingSample[],
    computeRocAuc: (scores: number[], labels: number[]) => number
): TechnologyGroupDiagnostics['groups'][number]['testMetrics'] {
    const positive = testSamples.filter((sample) => sample.label === 1).length;
    const negative = testSamples.length - positive;
    const hasCompleteScores = testSamples.every((sample) => Number.isFinite(sample.score));
    if (testSamples.length === 0 || positive === 0 || negative === 0 || !hasCompleteScores) {
        return {
            sampleSize: testSamples.length,
            positive,
            negative,
            accuracy: null,
            precision: null,
            recall: null,
            f1: null,
            rocAuc: null,
            prAuc: null,
            logLoss: null,
            brierScore: null,
            ece: null,
            confusion: null,
            status: 'insufficient_data'
        };
    }

    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (const sample of testSamples) {
        const predictedPositive = (sample.score as number) >= 0.5;
        if (predictedPositive && sample.label === 1) tp++;
        else if (predictedPositive) fp++;
        else if (sample.label === 1) fn++;
        else tn++;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : null;
    const recall = tp / (tp + fn);
    const f1 =
        precision !== null && precision + recall > 0
            ? (2 * precision * recall) / (precision + recall)
            : null;
    const scores = testSamples.map((sample) => sample.score as number);
    const labels = testSamples.map((sample) => sample.label);
    const rocAuc = computeRocAuc(scores, labels);

    return {
        sampleSize: testSamples.length,
        positive,
        negative,
        accuracy: (tp + tn) / testSamples.length,
        precision,
        recall,
        f1,
        rocAuc: Number.isFinite(rocAuc) ? rocAuc : null,
        prAuc: computePrAuc(scores, labels),
        logLoss: computeLogLoss(scores, labels),
        brierScore: computeBrier(scores, labels),
        ece: computeEce(scores, labels),
        confusion: computeConfusion(scores, labels),
        status: 'available'
    };
}

export function computeTechnologyGroupDiagnostics(
    samples: readonly TechnologyGroupTrainingSample[],
    computeRocAuc: (scores: number[], labels: number[]) => number,
    excluded: TechnologyGroupExcludedSamples = EMPTY_EXCLUSIONS
): TechnologyGroupDiagnostics {
    const grouped = new Map<
        string,
        {
            group: TechnologyGroup;
            samples: Counts;
            effectiveWeight: Record<TrainingSplit, number>;
            classes: ClassCounts;
            wells: UniqueCounts;
            offers: UniqueCounts;
            testRows: TechnologyGroupTrainingSample[];
            firstSampleAt: string | null;
            lastSampleAt: string | null;
        }
    >();

    const emptyGroupRow = (group: TechnologyGroup) => ({
        group,
        samples: emptyCounts(),
        effectiveWeight: { train: 0, validation: 0, test: 0 },
        classes: emptyClasses(),
        wells: { train: new Set<string>(), validation: new Set<string>(), test: new Set<string>() },
        offers: {
            train: new Set<string>(),
            validation: new Set<string>(),
            test: new Set<string>()
        },
        testRows: [] as TechnologyGroupTrainingSample[],
        firstSampleAt: null as string | null,
        lastSampleAt: null as string | null
    });

    for (const key of Object.keys(excluded.byGroup ?? {})) {
        grouped.set(key, emptyGroupRow(resolveTechnologyGroupKey(key)));
    }

    for (const sample of samples) {
        const row = grouped.get(sample.group.key) ?? emptyGroupRow(sample.group);
        row.samples[sample.split]++;
        if (Number.isFinite(sample.weight) && (sample.weight ?? 0) >= 0) {
            row.effectiveWeight[sample.split] += sample.weight ?? 0;
        }
        row.classes[sample.split][sample.label === 1 ? 'positive' : 'negative']++;
        const wellId = uniqueId(sample.wellId);
        const offerId = uniqueId(sample.offerId);
        if (wellId) row.wells[sample.split].add(wellId);
        if (offerId) row.offers[sample.split].add(offerId);
        const observedAt =
            sample.observedAt && Number.isFinite(Date.parse(sample.observedAt))
                ? new Date(sample.observedAt).toISOString()
                : null;
        if (observedAt && (!row.firstSampleAt || observedAt < row.firstSampleAt))
            row.firstSampleAt = observedAt;
        if (observedAt && (!row.lastSampleAt || observedAt > row.lastSampleAt))
            row.lastSampleAt = observedAt;
        if (sample.split === 'test') row.testRows.push(sample);
        grouped.set(sample.group.key, row);
    }

    const totalSamples = samples.length;
    const groups = [...grouped.values()]
        .map(
            ({
                group,
                samples: splitCounts,
                effectiveWeight,
                classes,
                wells,
                offers,
                testRows,
                firstSampleAt,
                lastSampleAt
            }) => ({
                key: group.key,
                label: group.label,
                kind: group.kind,
                nominalDn: group.nominalDn,
                samples: splitCounts,
                effectiveWeight,
                classes,
                uniqueWells: {
                    train: wells.train.size,
                    validation: wells.validation.size,
                    test: wells.test.size
                },
                uniqueOffers: {
                    train: offers.train.size,
                    validation: offers.validation.size,
                    test: offers.test.size
                },
                firstSampleAt,
                lastSampleAt,
                ...(excluded.byGroup?.[group.key] ? { excluded: excluded.byGroup[group.key] } : {}),
                shareOfDataset:
                    totalSamples > 0
                        ? (splitCounts.train + splitCounts.validation + splitCounts.test) /
                          totalSamples
                        : null,
                testMetrics: metricValues(testRows, computeRocAuc)
            })
        )
        .sort((left, right) => left.key.localeCompare(right.key));

    const classifiedSamples = samples.filter(
        (sample) =>
            sample.group.kind === 'diameter' ||
            sample.group.kind === 'special' ||
            sample.group.kind === 'tangent'
    ).length;
    return technologyGroupDiagnosticsSchema.parse({
        version: 1,
        source: 'training_run_split',
        evaluationSplit: 'test',
        status:
            totalSamples === 0
                ? 'unavailable'
                : classifiedSamples === totalSamples
                  ? 'available'
                  : 'partial',
        totalSamples,
        classifiedSamples,
        excluded,
        groups
    });
}

export function parseTechnologyGroupDiagnostics(value: unknown): TechnologyGroupDiagnostics | null {
    const parsed = technologyGroupDiagnosticsSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
}

export function parseTechnologyGroupDiagnosticsFromSnapshot(
    snapshot: string | null | undefined
): TechnologyGroupDiagnostics | null {
    if (!snapshot) return null;
    try {
        const parsed: unknown = JSON.parse(snapshot);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
        return parseTechnologyGroupDiagnostics(
            (parsed as Record<string, unknown>).technologyGroupDiagnostics
        );
    } catch {
        return null;
    }
}
