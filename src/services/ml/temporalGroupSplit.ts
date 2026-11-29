export type TemporalSplitName = 'train' | 'validation' | 'test';

export interface TemporalTrainingSample {
    sampleId: string;
    offerId: string | null;
    wellId: string | null;
    labelAvailableAt: string | null;
    technologyGroupKey?: string | null;
}

export interface LabelFeedbackEvent {
    eventType: string;
    createdAt: string | null;
}

export interface TemporalGroupSplitDiagnostics {
    excludedMissingLabelTime: number;
    excludedInvalidGroupIdentity: number;
    purgedGroups: number;
    purgedSamples: number;
    excludedByTechnologyGroup: Record<
        string,
        {
            missingLabelTime: number;
            invalidGroupIdentity: number;
            purgedSamples: number;
        }
    >;
}

export type TemporalGroupSplit<T extends TemporalTrainingSample> =
    | {
          status: 'ready';
          train: T[];
          validation: T[];
          test: T[];
          diagnostics: TemporalGroupSplitDiagnostics;
      }
    | {
          status: 'skipped';
          reason: 'duplicate_sample_identity';
          train: [];
          validation: [];
          test: [];
          diagnostics: TemporalGroupSplitDiagnostics;
      };

interface TimedSample<T extends TemporalTrainingSample> {
    sample: T;
    timestamp: number;
}

interface SampleGroup<T extends TemporalTrainingSample> {
    samples: TimedSample<T>[];
    minTimestamp: number;
    maxTimestamp: number;
}

const SPLIT_RATIOS = { train: 0.7, validation: 0.85 } as const;

export function resolveLabelAvailableAt(
    label: string,
    events: readonly LabelFeedbackEvent[]
): string | null {
    const feedback = events
        .filter((event) =>
            ['label_accept', 'label_reject', 'label_modify'].includes(event.eventType)
        )
        .flatMap((event) => {
            const timestamp = event.createdAt ? Date.parse(event.createdAt) : NaN;
            return Number.isFinite(timestamp) ? [{ ...event, timestamp }] : [];
        })
        .sort(
            (left, right) =>
                left.timestamp - right.timestamp || left.eventType.localeCompare(right.eventType)
        );
    for (let index = 1; index < feedback.length; index++) {
        const previous = feedback[index - 1];
        const current = feedback[index];
        if (previous.timestamp === current.timestamp && previous.eventType !== current.eventType) {
            return null;
        }
    }
    const latest = (eventType: string) => {
        const matching = feedback.filter((event) => event.eventType === eventType);
        return matching[matching.length - 1];
    };
    const latestDecision = feedback[feedback.length - 1];

    if (label === 'ACCEPTED') {
        return latestDecision?.eventType === 'label_accept' ? latestDecision.createdAt : null;
    }
    if (label === 'REJECTED') {
        return latestDecision?.eventType === 'label_reject' ? latestDecision.createdAt : null;
    }
    if (label === 'MODIFIED') {
        return latestDecision?.eventType === 'label_modify' ? latestDecision.createdAt : null;
    }
    if (label !== 'ACCEPTED_AFTER_MODIFICATION') return null;

    const modified = latest('label_modify');
    const accepted = latest('label_accept');
    if (!modified || !accepted || latestDecision?.eventType !== 'label_accept') return null;
    return accepted.timestamp > modified.timestamp ? accepted.createdAt : null;
}

function normalizeIdentity(value: string | null): string | null {
    const normalized = value?.trim();
    return normalized ? normalized : null;
}

function compareTimedSamples<T extends TemporalTrainingSample>(
    left: TimedSample<T>,
    right: TimedSample<T>
): number {
    return (
        left.timestamp - right.timestamp ||
        left.sample.sampleId.localeCompare(right.sample.sampleId)
    );
}

function findRoot(parent: Map<string, string>, key: string): string {
    const current = parent.get(key);
    if (!current) return key;
    if (current === key) return key;
    const root = findRoot(parent, current);
    parent.set(key, root);
    return root;
}

function union(parent: Map<string, string>, left: string, right: string): void {
    const leftRoot = findRoot(parent, left);
    const rightRoot = findRoot(parent, right);
    if (leftRoot === rightRoot) return;
    const [first, second] = [leftRoot, rightRoot].sort((a, b) => a.localeCompare(b));
    parent.set(second, first);
}

function buildGroups<T extends TemporalTrainingSample>(
    samples: readonly TimedSample<T>[]
): SampleGroup<T>[] {
    const parent = new Map<string, string>();
    const keysBySample = samples.map(({ sample }) => {
        const keys = [
            `offer:${normalizeIdentity(sample.offerId)}`,
            `well:${normalizeIdentity(sample.wellId)}`
        ];
        keys.forEach((key) => parent.set(key, key));
        union(parent, keys[0], keys[1]);
        return keys;
    });
    const groups = new Map<string, TimedSample<T>[]>();
    samples.forEach((sample, index) => {
        const root = findRoot(parent, keysBySample[index][0]);
        groups.set(root, [...(groups.get(root) ?? []), sample]);
    });
    return [...groups.values()].map((groupSamples) => ({
        samples: groupSamples,
        minTimestamp: Math.min(...groupSamples.map((sample) => sample.timestamp)),
        maxTimestamp: Math.max(...groupSamples.map((sample) => sample.timestamp))
    }));
}

function createEmptyDiagnostics(): TemporalGroupSplitDiagnostics {
    return {
        excludedMissingLabelTime: 0,
        excludedInvalidGroupIdentity: 0,
        purgedGroups: 0,
        purgedSamples: 0,
        excludedByTechnologyGroup: {}
    };
}

function incrementGroupExclusion(
    counts: Map<string, TemporalGroupSplitDiagnostics['excludedByTechnologyGroup'][string]>,
    sample: TemporalTrainingSample,
    reason: 'missingLabelTime' | 'invalidGroupIdentity' | 'purgedSamples'
): void {
    const groupKey = normalizeIdentity(sample.technologyGroupKey ?? null) ?? 'data:unknown';
    const previous = counts.get(groupKey) ?? {
        missingLabelTime: 0,
        invalidGroupIdentity: 0,
        purgedSamples: 0
    };
    counts.set(groupKey, { ...previous, [reason]: previous[reason] + 1 });
}

export function splitChronologicalGroups<T extends TemporalTrainingSample>(
    samples: readonly T[]
): TemporalGroupSplit<T> {
    const diagnostics = createEmptyDiagnostics();
    const excludedByTechnologyGroup = new Map<
        string,
        TemporalGroupSplitDiagnostics['excludedByTechnologyGroup'][string]
    >();
    const sampleIds = samples.map((sample) => sample.sampleId.trim());
    if (sampleIds.some((sampleId) => !sampleId) || new Set(sampleIds).size !== sampleIds.length) {
        return {
            status: 'skipped',
            reason: 'duplicate_sample_identity',
            train: [],
            validation: [],
            test: [],
            diagnostics
        };
    }

    const timedSamples: TimedSample<T>[] = [];
    for (const sample of samples) {
        const timestamp = sample.labelAvailableAt ? Date.parse(sample.labelAvailableAt) : NaN;
        if (!Number.isFinite(timestamp)) {
            diagnostics.excludedMissingLabelTime++;
            incrementGroupExclusion(excludedByTechnologyGroup, sample, 'missingLabelTime');
            continue;
        }
        if (!normalizeIdentity(sample.offerId) || !normalizeIdentity(sample.wellId)) {
            diagnostics.excludedInvalidGroupIdentity++;
            incrementGroupExclusion(excludedByTechnologyGroup, sample, 'invalidGroupIdentity');
            continue;
        }
        timedSamples.push({ sample, timestamp });
    }

    const orderedSamples = [...timedSamples].sort(compareTimedSamples);
    const trainBoundaryIndex = Math.floor(orderedSamples.length * SPLIT_RATIOS.train) - 1;
    const validationBoundaryIndex = Math.floor(orderedSamples.length * SPLIT_RATIOS.validation) - 1;
    const trainBoundary = orderedSamples[trainBoundaryIndex]?.timestamp ?? -Infinity;
    const validationBoundary = orderedSamples[validationBoundaryIndex]?.timestamp ?? -Infinity;
    const partitions: Record<TemporalSplitName, TimedSample<T>[]> = {
        train: [],
        validation: [],
        test: []
    };

    for (const group of buildGroups(orderedSamples)) {
        const split =
            group.maxTimestamp <= trainBoundary
                ? 'train'
                : group.minTimestamp > trainBoundary && group.maxTimestamp <= validationBoundary
                  ? 'validation'
                  : group.minTimestamp > validationBoundary
                    ? 'test'
                    : null;
        if (!split) {
            diagnostics.purgedGroups++;
            diagnostics.purgedSamples += group.samples.length;
            group.samples.forEach(({ sample }) =>
                incrementGroupExclusion(excludedByTechnologyGroup, sample, 'purgedSamples')
            );
            continue;
        }
        partitions[split].push(...group.samples);
    }

    const toSamples = (rows: readonly TimedSample<T>[]): T[] =>
        [...rows].sort(compareTimedSamples).map(({ sample }) => sample);

    return {
        status: 'ready',
        train: toSamples(partitions.train),
        validation: toSamples(partitions.validation),
        test: toSamples(partitions.test),
        diagnostics: {
            ...diagnostics,
            excludedByTechnologyGroup: Object.fromEntries(
                [...excludedByTechnologyGroup.entries()].sort(([left], [right]) =>
                    left.localeCompare(right)
                )
            )
        }
    };
}
