import prisma from '../../prismaClient';
import { Prisma } from '../../../generated/prisma-postgres/client';
import crypto from 'crypto';
import { logger } from '../../utils/logger';
import {
    AcceptanceModel,
    TrainingDivergenceError,
    TrainingNumericalError,
    TrainingTimeoutError
} from './AcceptanceModel';
import {
    modelRegistry,
    ProductionModelChangedError,
    TrainingUsersChangedError,
    type ModelMetrics,
    type StoredModel,
    type TrainingRunCompletion
} from './ModelRegistry';
import { AiModelState } from './aiModelState';
import {
    featureExtractor,
    normalizeWarehouse,
    labelToTrainingWeight,
    type FeatureLabel
} from './FeatureExtractor';
import { ML_CONFIG } from './trainingConfig';
import { FEATURE_NAMES, ML_CONSTANTS } from '../../config/mlConstants';
import {
    computeBrier,
    computeConfusion,
    computeEce,
    computeLogLoss,
    computePrAuc
} from './metrics';
import { buildFeatureDistributions } from './featureDistributions';
import {
    computeFeatureSchemaFingerprint,
    computeModelFingerprint,
    computeTrainingConfigFingerprint,
    computeTrainingFingerprints,
    computeTrainingUserScopeFingerprint,
    type TrainingLineageSnapshot
} from './trainingLineage';
import {
    computeTrainingGroupDiagnostics,
    unavailableTrainingGroupDiagnostics,
    type TrainingGroupDiagnostics,
    type TrainingGroupRow
} from './trainingGroupDiagnostics';
import {
    computeTechnologyGroupDiagnostics,
    type TechnologyGroupTrainingSample
} from './technologyGroupDiagnostics';
import { resolveTechnologyGroup, type TechnologyGroup } from './technologyGroup';
import {
    resolveLabelAvailableAt,
    splitChronologicalGroups,
    type TemporalTrainingSample
} from './temporalGroupSplit';
import { getVersion } from '../../version';
import {
    countEligibleNewFeatures,
    filterFeaturesByTrainingUsers,
    hasSameTrainingUsers,
    getTrainingUserIds,
    lockTrainingUserScope,
    TRAINING_USERS_KEY
} from './trainingUsers';

// Semantyka statusów treningu (plan MLOps):
// RUNNING | SUCCESS | SKIPPED | FAILED_NUMERICAL | FAILED_VALIDATION | FAILED_TIMEOUT | FAILED_ERROR | INTERRUPTED
// - SKIPPED: normalny wynik (za mało danych/klas/testu) — to NIE jest błąd.
// - FAILED_VALIDATION: trening się udał, model POWSTAŁ, ale nie przeszedł guardraili deploy.
// - FAILED_TIMEOUT: cooperative cancellation (deadline sprawdzany co epokę).
export const TRAINING_STATUS = {
    RUNNING: 'RUNNING',
    SUCCESS: 'SUCCESS',
    SKIPPED: 'SKIPPED',
    FAILED_NUMERICAL: 'FAILED_NUMERICAL',
    FAILED_VALIDATION: 'FAILED_VALIDATION',
    FAILED_TIMEOUT: 'FAILED_TIMEOUT',
    FAILED_ERROR: 'FAILED_ERROR',
    FAILED_INTERRUPTED: 'FAILED_INTERRUPTED'
} as const;

export const SEED = 42;
export const TRAINING_HYPERPARAMETERS = {
    algorithm: 'logistic-gradient-descent-v1',
    learningRate: 0.01,
    epochs: 5000,
    l2Lambda: 0.01,
    forgettingLambda: 0.01,
    splitPolicyVersion: 'chronological-trusted-label-events-offer-well-purged-70-15-15-v3',
    preprocessingVersion: 'train-only-minmax-v1'
} as const;

export type TrainingGateReason = 'already_running' | 'too_soon' | 'insufficient_new_data';
export type TrainingGate = { ok: true } | { ok: false; reason: string };

export interface TrainingGateStatus {
    eligible: boolean;
    reason: string;
    newSinceLastTrain: number | null;
    minNewData: number;
    minHoursSinceLastTrain: number;
    hoursSinceLastTrain: number | null;
    lastSuccessAt: string | null;
    nextEligibleAt: string | null;
    lastAttempt: {
        status: string;
        reason: string | null;
        startedAt: string;
        finishedAt: string | null;
    } | null;
    running: boolean;
}

interface TrainingRecord extends TemporalTrainingSample {
    telemetryId: string | null;
    createdAt: string;
    hasTelemetry: boolean;
    technologyGroup: TechnologyGroup;
    technologyGroupKey: string;
}

interface TrainingExample {
    sampleId: string;
    vec: number[];
    label: number;
    weight: number;
}

/**
 * Retencja historii treningów (F2, D6): trzymaj ostatnie keepLastRuns
 * (deterministycznie startedAt DESC, id DESC). Housekeeping, nie semantyka treningu.
 */
export async function pruneTrainingRuns(
    keep: number = ML_CONFIG.retention.keepLastRuns
): Promise<{ deleted: number }> {
    const kept = await prisma.aiTrainingRun.findMany({
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: keep,
        select: { id: true }
    });
    if (kept.length === 0) return { deleted: 0 };
    const res = await prisma.aiTrainingRun.deleteMany({
        where: { id: { notIn: kept.map((r) => r.id) } }
    });
    if (res.count > 0) {
        logger.info(
            'TrainingPipeline',
            `Prune AiTrainingRun: usunięto ${res.count}, trzymam ${kept.length}`
        );
    }
    return { deleted: res.count };
}

/**
 * Fingerprint datasetu treningowego: SHA-256 nad SORTOWANYMI rekordami.
 * Sortowanie przed hashowaniem — ten sam dataset daje ten sam fingerprint
 * niezależnie od kolejności zwróconej przez DB.
 */
export function computeDatasetFingerprint(
    records: Array<{ id: string; timestamp: string; label: string }>,
    featureVersion: string
): string {
    const lines = records.map((r) => `${r.id}|${r.timestamp}|${r.label}|${featureVersion}`).sort();
    return crypto.createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
}

function applyForgetting(exampleAgeDays: number): number {
    return Math.exp(-TRAINING_HYPERPARAMETERS.forgettingLambda * exampleAgeDays);
}

export function seasonToNum(s: string): number {
    const lower = (s || 'unknown').toLowerCase();
    if (lower === 'spring') return 0;
    if (lower === 'summer') return 1;
    if (lower === 'autumn') return 2;
    if (lower === 'winter') return 3;
    return 0;
}

// Agregaty przejść szczelnych (średnica + podniesienie od dna). Używane przy
// treningu (joiny z ai_transition_snapshots) i w mlDualRanking.buildFeatureVector
// (serve) — muszą liczyć identycznie (test parytetu cech weryfikuje zgodność).
export interface TransitionAggregates {
    transitionCount: number;
    maxTransitionDnMm: number;
    minTransitionHeightMm: number;
    maxTransitionHeightMm: number;
    avgTransitionHeightMm: number;
}

export function aggregateTransitionFeatures(
    snaps: Array<{ dn?: string | number | null; heightFromBottomMm?: number | null }>
): TransitionAggregates | null {
    if (!snaps || snaps.length === 0) return null;
    const heights: number[] = [];
    let maxDn = 0;
    for (const s of snaps) {
        const dn = s.dn != null ? parseInt(String(s.dn), 10) : NaN;
        if (Number.isFinite(dn) && dn > 0) maxDn = Math.max(maxDn, dn);
        const h = s.heightFromBottomMm ?? NaN;
        if (Number.isFinite(h)) heights.push(h);
    }
    const min = heights.length > 0 ? Math.round(Math.min(...heights)) : 0;
    const max = heights.length > 0 ? Math.round(Math.max(...heights)) : 0;
    const avg =
        heights.length > 0 ? Math.round(heights.reduce((a, b) => a + b, 0) / heights.length) : 0;
    return {
        transitionCount: snaps.length,
        maxTransitionDnMm: maxDn,
        minTransitionHeightMm: min,
        maxTransitionHeightMm: max,
        avgTransitionHeightMm: avg
    };
}

// Eksportowany dla testu parytetu cech train/serve (tests/ml/featureParity.test.ts).
export function oneHotEncode(raw: Record<string, unknown>): number[] {
    const warehouse = normalizeWarehouse(raw.warehouse as string);
    const wellType = ((raw.wellType as string) || 'standard').toLowerCase();
    const dn = Number(raw.dn) || 0;
    const ringCount = Number(raw.ringCount) || 0;

    // v8: kineta — beton/standard, preco, unolith i jawny brak są osobnymi cechami.
    // Brak wartości lub nieznana etykieta nie są zgadywane jako żadna z kategorii.
    const kineta = String(raw.kinetaType ?? raw.kineta ?? '').toLowerCase();

    const vec: number[] = [];
    vec.push(dn);
    vec.push(Number(raw.heightMm) || 0);
    vec.push(warehouse === 'KLB' ? 1 : 0);
    vec.push(warehouse === 'WL' ? 1 : 0);
    vec.push(wellType === 'standard' ? 1 : 0);
    vec.push(wellType === 'psia_buda' ? 1 : 0);
    vec.push(wellType === 'styczna' || wellType === 'styczna_1200' ? 1 : 0);
    vec.push(raw.hasReduction ? 1 : 0);
    vec.push(raw.hasPsiaBuda ? 1 : 0);
    vec.push(ringCount);
    vec.push(Number(raw.connectionCount) || 0);
    vec.push(Number(raw.transitionsAboveDennica) || 0);
    vec.push(Number(raw.totalPrice) || 0);
    vec.push(Number(raw.totalWeight) || 0);
    vec.push(Number(raw.ringVariety) || 0);
    vec.push(seasonToNum(raw.season as string));
    vec.push(raw.bottomType && String(raw.bottomType) !== 'unknown' ? 1 : 0);
    vec.push(raw.topType && String(raw.topType) !== 'unknown' ? 1 : 0);
    vec.push(dn * ringCount);
    vec.push(warehouse === 'KLB' && wellType === 'standard' ? 1 : 0);
    vec.push(kineta === 'preco' || kineta === 'precotop' ? 1 : 0);
    vec.push(kineta === 'unolith' ? 1 : 0);
    vec.push(kineta === 'beton' || kineta === 'standard' ? 1 : 0);
    vec.push(kineta === 'brak' ? 1 : 0);
    vec.push(Number(raw.dennicaHeight) || 0);
    vec.push(Number(raw.transitionCount) || 0);
    vec.push(Number(raw.maxTransitionDnMm) || 0);
    vec.push(Number(raw.minTransitionHeightMm) || 0);
    vec.push(Number(raw.maxTransitionHeightMm) || 0);
    vec.push(Number(raw.avgTransitionHeightMm) || 0);
    return vec;
}

function normalize(vec: number[], mins: number[], maxs: number[]): number[] {
    return vec.map((v, i) => {
        const range = maxs[i] - mins[i];
        if (range === 0) return 0;
        return (v - mins[i]) / range;
    });
}

function fitMinMax(vectors: number[][], dim: number): { mins: number[]; maxs: number[] } {
    const mins = new Array(dim).fill(Infinity);
    const maxs = new Array(dim).fill(-Infinity);
    for (const vec of vectors) {
        for (let i = 0; i < dim; i++) {
            if (vec[i] < mins[i]) mins[i] = vec[i];
            if (vec[i] > maxs[i]) maxs[i] = vec[i];
        }
    }
    for (let i = 0; i < dim; i++) {
        if (!isFinite(mins[i])) mins[i] = 0;
        if (!isFinite(maxs[i])) maxs[i] = 1;
    }
    return { mins, maxs };
}

function normalizeExamples(
    examples: Array<{ vec: number[]; label: number; weight: number }>,
    mins: number[],
    maxs: number[]
): Array<{ vec: number[]; label: number; weight: number }> {
    return examples.map((example) => ({
        ...example,
        vec: normalize(example.vec, mins, maxs)
    }));
}

export function computeRocAuc(scores: number[], labels: number[]): number {
    const n = scores.length;
    if (n < 2) return 0.5;
    const pairs = scores.map((s, i) => ({ score: s, label: labels[i] }));
    let pos = 0;
    let neg = 0;
    for (const p of pairs) {
        if (p.label === 1) pos++;
        else neg++;
    }
    if (pos === 0 || neg === 0) return 0.5;
    // Sortowanie rosnące: najniższy score = ranga 1, najwyższy = ranga n.
    // Równe wartości dostają ŚREDNIĄ rangę grupy (Mann-Whitney z tie-correction) —
    // bez tego saturowany sigmoid (identyczne predykcje) daje zdegenerowany AUC
    // zależny od kolejności rekordów i fałszywy auto-rollback.
    pairs.sort((a, b) => a.score - b.score);
    let rankSum = 0;
    let i = 0;
    while (i < n) {
        let j = i;
        while (j + 1 < n && pairs[j + 1].score === pairs[i].score) {
            j++;
        }
        const avgRank = (i + 1 + j + 1) / 2;
        for (let k = i; k <= j; k++) {
            if (pairs[k].label === 1) rankSum += avgRank;
        }
        i = j + 1;
    }
    const auc = (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
    return parseFloat(auc.toFixed(4));
}

export class TrainingPipeline {
    private running = false;

    private acquire(): (() => void) | null {
        if (this.running) return null;
        this.running = true;
        return () => {
            this.running = false;
        };
    }

    async recoverInterruptedRuns(): Promise<number> {
        const result = await prisma.aiTrainingRun.updateMany({
            where: { status: TRAINING_STATUS.RUNNING },
            data: {
                status: TRAINING_STATUS.FAILED_INTERRUPTED,
                finishedAt: new Date().toISOString(),
                error: 'interrupted_by_process_restart'
            }
        });
        if (result.count > 0) {
            logger.warn('TrainingPipeline', `Oznaczono ${result.count} przerwanych runów`);
        }
        return result.count;
    }

    /**
     * Read-only pre-flight gate (F1, SSoT decyzji): czy próba treningu ma sens?
     * Advisory — mutex w run() pozostaje autorytatywnym zabezpieczeniem.
     * Kolejność od najtańszego sprawdzenia: running → too_soon → count.
     * Trwałe źródło czasu: ostatni AiTrainingRun SUCCESS z DB (finishedAt,
     * fallback startedAt) — przetrwa restart serwera (poprzedni lastTrainedAt w RAM ginął).
     */
    async shouldTrain(): Promise<TrainingGate> {
        if (this.running) return { ok: false, reason: 'already_running' };
        return this.checkDataGate();
    }

    /**
     * Jedyna implementacja bramki danych (SSoT): too_soon (minHoursSinceLastTrain
     * od ZAKOŃCZONEGO SUCCESS) + minimum kwalifikujących nowych rekordów (wspólny
     * predykat countEligibleNewFeatures — ten sam co w run()). Brak SUCCESS =
     * first-run: too_soon=false, wymagane ≥50 kwalifikujących.
     * withCount=false pomija droższy COUNT przy too_soon (gorąca ścieżka crona).
     */
    private async evaluateGate(withCount: boolean): Promise<{
        ok: boolean;
        reason: string;
        newSinceLastTrain: number | null;
        hoursSinceLastTrain: number | null;
        lastSuccessAt: string | null;
    }> {
        const lastSuccess = await prisma.aiTrainingRun.findFirst({
            where: { status: TRAINING_STATUS.SUCCESS },
            orderBy: { startedAt: 'desc' }
        });
        const lastSuccessAt = lastSuccess
            ? (lastSuccess.finishedAt ?? lastSuccess.startedAt)
            : null;
        const hoursSince =
            lastSuccessAt !== null
                ? (Date.now() - new Date(lastSuccessAt).getTime()) / (1000 * 60 * 60)
                : null;
        if (hoursSince !== null && hoursSince < ML_CONFIG.minHoursSinceLastTrain) {
            return {
                ok: false,
                reason: `too_soon:${hoursSince.toFixed(1)}h`,
                newSinceLastTrain: withCount ? await countEligibleNewFeatures(lastSuccessAt) : null,
                hoursSinceLastTrain: hoursSince,
                lastSuccessAt
            };
        }
        const eligible = await countEligibleNewFeatures(lastSuccessAt);
        if (eligible < ML_CONFIG.minNewRecordsForTraining) {
            return {
                ok: false,
                reason: `insufficient_new_data:${eligible}`,
                newSinceLastTrain: eligible,
                hoursSinceLastTrain: hoursSince,
                lastSuccessAt
            };
        }
        return {
            ok: true,
            reason: 'ok',
            newSinceLastTrain: eligible,
            hoursSinceLastTrain: hoursSince,
            lastSuccessAt
        };
    }

    private async checkDataGate(): Promise<TrainingGate> {
        const g = await this.evaluateGate(false);
        if (!g.ok) {
            if (g.reason.startsWith('too_soon')) {
                logger.info(
                    'TrainingPipeline',
                    `Od ostatniego SUCCESS ${(g.hoursSinceLastTrain ?? 0).toFixed(1)}h < ${ML_CONFIG.minHoursSinceLastTrain}h — pomijam`
                );
            } else {
                logger.info(
                    'TrainingPipeline',
                    `Za mało nowych danych: ${g.newSinceLastTrain} < ${ML_CONFIG.minNewRecordsForTraining}`
                );
            }
            return { ok: false, reason: g.reason };
        }
        return { ok: true };
    }

    /**
     * Strukturalny status bramki dla dashboardu (F3, read-only): bieżąca decyzja
     * + ostatnia RZECZYWISTA próba treningu (osobna informacja historyczna —
     * nie część mechanizmu bramki). Frontend tylko prezentuje.
     */
    async gateStatus(): Promise<TrainingGateStatus> {
        const g = await this.evaluateGate(true);
        const last = await prisma.aiTrainingRun.findFirst({
            orderBy: [{ startedAt: 'desc' }, { id: 'desc' }]
        });
        const nextEligibleAt =
            !g.ok && g.reason.startsWith('too_soon') && g.lastSuccessAt !== null
                ? new Date(
                      new Date(g.lastSuccessAt).getTime() +
                          ML_CONFIG.minHoursSinceLastTrain * 3600 * 1000
                  ).toISOString()
                : null;
        return {
            eligible: !this.running && g.ok,
            reason: this.running ? 'already_running' : g.reason,
            newSinceLastTrain: g.newSinceLastTrain,
            minNewData: ML_CONFIG.minNewRecordsForTraining,
            minHoursSinceLastTrain: ML_CONFIG.minHoursSinceLastTrain,
            hoursSinceLastTrain: g.hoursSinceLastTrain,
            lastSuccessAt: g.lastSuccessAt,
            nextEligibleAt,
            lastAttempt: last
                ? {
                      status: last.status,
                      reason: last.error,
                      startedAt: last.startedAt,
                      finishedAt: last.finishedAt
                  }
                : null,
            running: this.running
        };
    }

    async run(
        force = false
    ): Promise<{ trained: boolean; version?: string; metrics?: ModelMetrics; reason?: string }> {
        const release = this.acquire();
        if (!release) return { trained: false, reason: 'already_running' };

        // Run audit — jeden wiersz AiTrainingRun na każdą RZECZYWISTĄ próbę treningu
        // (split guard, brak klas, FAILED_*). Pre-flight skippidy wiersza nie tworzą.
        const runId = crypto.randomUUID();
        const startedAt = new Date().toISOString();
        let datasetSize = 0;
        let trainSize = 0;
        let valSize = 0;
        let testSize = 0;
        let candidateModelVersion: string | null = null;
        let comparedAgainstVersion: string | null = null;
        let metricsJson: string | null = null;
        let baselineAccuracy: number | null = null;
        let positiveRate: number | null = null;
        let deployed = false;
        let deploymentReason: string | null = null;
        let errorMsg: string | null = null;
        let fingerprint: string | null = null;
        let datasetStartAt: string | null = null;
        let datasetEndAt: string | null = null;
        let lineageSnapshot: TrainingLineageSnapshot | null = null;
        let status: string = TRAINING_STATUS.RUNNING;
        let finishFailed = false;
        let terminalSaved = false;
        let stageDurations: Record<string, number> = {};
        const measureStage = async <T>(
            name: string,
            operation: () => T | Promise<T>
        ): Promise<T> => {
            const stageStartedAt = Date.now();
            try {
                return await operation();
            } finally {
                stageDurations = { ...stageDurations, [name]: Date.now() - stageStartedAt };
            }
        };

        const finish = async (
            s: string,
            reason?: string
        ): Promise<{ trained: boolean; reason: string }> => {
            status = s;
            if (reason) errorMsg = reason;
            if (!terminalSaved && lineageSnapshot) {
                lineageSnapshot = {
                    ...lineageSnapshot,
                    validationResult: {
                        status: s,
                        reason: reason ?? null,
                        metrics: lineageSnapshot.validationResult?.metrics ?? null
                    },
                    decision: lineageSnapshot.decision ?? {
                        deployed: false,
                        reason: reason ?? null
                    }
                };
            }
            logger.info(
                'TrainingPipeline',
                `Czasy runu: ${JSON.stringify({ status: s, totalMs: Date.now() - new Date(startedAt).getTime(), stagesMs: stageDurations })}`
            );
            if (terminalSaved) return { trained: false, reason: errorMsg || s };
            try {
                await prisma.aiTrainingRun.update({
                    where: { id: runId },
                    data: {
                        status,
                        finishedAt: new Date().toISOString(),
                        datasetSize,
                        trainSize,
                        validationSize: valSize,
                        testSize,
                        candidateModelVersion,
                        comparedAgainstVersion,
                        datasetStartAt,
                        datasetEndAt,
                        datasetFingerprint: fingerprint,
                        lineageSnapshot: lineageSnapshot ? JSON.stringify(lineageSnapshot) : null,
                        metrics: metricsJson,
                        baselineAccuracy,
                        positiveRate,
                        deployed,
                        deploymentReason,
                        error: errorMsg
                    }
                });
            } catch (e) {
                finishFailed = true;
                logger.error(
                    'TrainingPipeline',
                    `Błąd zapisu AiTrainingRun (${e instanceof Error ? e.name : 'UnknownError'})`
                );
                throw e;
            }
            return { trained: false, reason: errorMsg || s };
        };

        const buildRunCompletion = (
            completionStatus: string,
            error: string | null
        ): TrainingRunCompletion => ({
            id: runId,
            data: {
                status: completionStatus,
                finishedAt: new Date().toISOString(),
                datasetSize,
                trainSize,
                validationSize: valSize,
                testSize,
                candidateModelVersion: null,
                comparedAgainstVersion,
                datasetStartAt,
                datasetEndAt,
                datasetFingerprint: fingerprint,
                lineageSnapshot: lineageSnapshot ? JSON.stringify(lineageSnapshot) : null,
                metrics: metricsJson,
                baselineAccuracy,
                positiveRate,
                deployed,
                deploymentReason,
                error
            }
        });

        try {
            // Pre-flight gate (F1/F2): tania decyzja PRZED ciężką pracą (extract/resync)
            // i PRZED utworzeniem wiersza AiTrainingRun. Odrzucenie = brak wiersza (D5).
            // Wewnątrz try, żeby early return przeszedł przez finally (mutex + running).
            // To też re-check po mutexie dla callerów, które wołały shouldTrain()
            // przed acquire (wyścig cron ↔ self-eval). Force (admin) omija bramkę
            // z konstrukcji — gate żyje w callerach, nie w run().
            if (!force) {
                const gate = await this.checkDataGate();
                if (!gate.ok) return { trained: false, reason: gate.reason };
            }

            const allowlist = await getTrainingUserIds();

            await prisma.aiTrainingRun.create({
                data: {
                    id: runId,
                    startedAt,
                    status,
                    datasetSize: 0,
                    trainSize: 0,
                    validationSize: 0,
                    testSize: 0,
                    featureVersion: ML_CONSTANTS.FEATURE_VERSION,
                    seed: SEED,
                    datasetFingerprint: null,
                    lineageSnapshot: null,
                    deployed: false
                }
            });

            const preprocessingInScope = await prisma.$transaction(async (tx) => {
                const rows = await tx.$queryRaw<Array<{ value: string | null }>>(
                    Prisma.sql`SELECT "value" FROM "settings" WHERE "key" = ${TRAINING_USERS_KEY} FOR SHARE`
                );
                const lockedUsers = await lockTrainingUserScope(rows[0]?.value, tx);
                return !!lockedUsers && hasSameTrainingUsers(allowlist, lockedUsers);
            });
            if (!preprocessingInScope) {
                return finish(TRAINING_STATUS.SKIPPED, 'training_users_changed');
            }

            // Preprocessing wyłącznie utrwala historię. Nie trzymaj blokady kont
            // podczas potencjalnie długich batchy; zakres sprawdzimy ponownie przed
            // treningiem, a transakcje zapisu modelu i tak blokują efektywną listę.
            await measureStage('extract', () => featureExtractor.extractAndStore(allowlist));
            // Feedback (accept/reject/modify) często nadchodzi PO ekstrakcji cech.
            // Re-synchronizuj etykiety, żeby trening miał klasę negatywną (bez niej
            // model jest zdegenerowany — stała predykcja ~1.0 dla wszystkich kandydatów).
            await measureStage('resyncLabels', () =>
                featureExtractor.resyncLabels(undefined, allowlist)
            );
            // Historyczne wektory policzone przez stare wersje ekstraktora mają puste
            // cechy (ringCount/connectionCount/bottomType) — przelicz je w miejscu.
            await measureStage('resyncFeatures', () => featureExtractor.resyncFeatures(allowlist));

            if (!hasSameTrainingUsers(allowlist, await getTrainingUserIds())) {
                return finish(TRAINING_STATUS.SKIPPED, 'training_users_changed');
            }

            // Okno treningowe: najnowsze TRAINING_BATCH_SIZE wektorów (sliding window).
            // Kolejność desc + reverse, by split train/val pozostał chronologiczny
            // (train = starsze z okna, val = najnowsze z okna).
            // Invariant allowlisty: AiFeature nie ma userId — filtr przez join
            // z telemetry per batch. Gdy filtr wycina rekordy, dobieramy starsze
            // batche kursorem (createdAt, id), aż okno się wypełni lub dane się
            // skończą. Guard insufficient_data liczony PO filtrze.
            let features: Awaited<ReturnType<typeof prisma.aiFeature.findMany>> = [];
            if (allowlist.length > 0) {
                let cursor: { createdAt: string; id: string } | undefined;
                const seen = new Set<string>();
                while (features.length < ML_CONSTANTS.TRAINING_BATCH_SIZE) {
                    const batch = await prisma.aiFeature.findMany({
                        where: cursor
                            ? {
                                  OR: [
                                      { createdAt: { lt: cursor.createdAt } },
                                      { createdAt: cursor.createdAt, id: { lt: cursor.id } }
                                  ]
                              }
                            : {},
                        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                        take: ML_CONSTANTS.TRAINING_BATCH_SIZE
                    });
                    if (batch.length === 0) break;
                    const fresh = batch.filter((b) => !seen.has(b.id));
                    if (fresh.length === 0) break;
                    fresh.forEach((b) => seen.add(b.id));
                    const allowed = await filterFeaturesByTrainingUsers(fresh, allowlist);
                    features.push(...allowed);
                    const last = batch[batch.length - 1];
                    cursor = { createdAt: last.createdAt, id: last.id };
                    if (features.length >= ML_CONSTANTS.TRAINING_BATCH_SIZE) break;
                }
                features = features.slice(0, ML_CONSTANTS.TRAINING_BATCH_SIZE);
            }
            features.reverse();

            const { examples, dim, records } = await this.loadTrainingExamples(features);
            if (examples.length === 0) {
                return finish(
                    TRAINING_STATUS.SKIPPED,
                    `insufficient_labeled_samples:0;unlabeled_samples=${features.length}`
                );
            }
            const split = splitChronologicalGroups(records);
            if (split.status === 'skipped') {
                return finish(TRAINING_STATUS.SKIPPED, split.reason);
            }
            const examplesById = new Map(examples.map((example) => [example.sampleId, example]));
            const selectExamples = (rows: readonly TemporalTrainingSample[]) =>
                rows.flatMap((row) => {
                    const example = examplesById.get(row.sampleId);
                    return example
                        ? [{ vec: example.vec, label: example.label, weight: example.weight }]
                        : [];
                });
            const trainExamples = selectExamples(split.train);
            const valExamples = selectExamples(split.validation);
            const testExamples = selectExamples(split.test);
            const n = trainExamples.length + valExamples.length + testExamples.length;
            if (n < ML_CONFIG.minFeatureCountForTraining) {
                return finish(
                    TRAINING_STATUS.SKIPPED,
                    `insufficient_verified_samples:${n};missing_label_time=${split.diagnostics.excludedMissingLabelTime};invalid_group_identity=${split.diagnostics.excludedInvalidGroupIdentity};purged_groups=${split.diagnostics.purgedGroups};purged_samples=${split.diagnostics.purgedSamples}`
                );
            }
            const testPositive = testExamples.filter((example) => example.label === 1).length;
            const testNegative = testExamples.length - testPositive;
            const guardFail =
                n < ML_CONFIG.minDatasetForSplit ||
                trainExamples.length < ML_CONFIG.minTrain ||
                valExamples.length < ML_CONFIG.minVal ||
                testExamples.length < ML_CONFIG.minTest ||
                testPositive < ML_CONFIG.minTestPositive ||
                testNegative < ML_CONFIG.minTestNegative;
            if (guardFail) {
                return finish(
                    TRAINING_STATUS.SKIPPED,
                    `split_guard:dataset=${n},train=${trainExamples.length},val=${valExamples.length},test=${testExamples.length},testPos=${testPositive},testNeg=${testNegative};missing_label_time=${split.diagnostics.excludedMissingLabelTime};invalid_group_identity=${split.diagnostics.excludedInvalidGroupIdentity};purged_samples=${split.diagnostics.purgedSamples}`
                );
            }
            const groupOverlapDiagnostics = this.loadTrainingGroupDiagnostics(records, split);
            if (
                groupOverlapDiagnostics.status !== 'available' ||
                groupOverlapDiagnostics.well.groupsAcrossSplits > 0 ||
                groupOverlapDiagnostics.offer.groupsAcrossSplits > 0 ||
                groupOverlapDiagnostics.well.pairwiseOverlap.trainValidation > 0 ||
                groupOverlapDiagnostics.well.pairwiseOverlap.trainTest > 0 ||
                groupOverlapDiagnostics.well.pairwiseOverlap.validationTest > 0 ||
                groupOverlapDiagnostics.offer.pairwiseOverlap.trainValidation > 0 ||
                groupOverlapDiagnostics.offer.pairwiseOverlap.trainTest > 0 ||
                groupOverlapDiagnostics.offer.pairwiseOverlap.validationTest > 0
            ) {
                return finish(TRAINING_STATUS.SKIPPED, 'group_integrity_failed');
            }
            const { mins, maxs } = fitMinMax(
                trainExamples.map((example) => example.vec),
                FEATURE_NAMES.length
            );
            const trainSet = normalizeExamples(trainExamples, mins, maxs);
            const valSet = normalizeExamples(valExamples, mins, maxs);
            const testSet = normalizeExamples(testExamples, mins, maxs);

            // Guardy minimalnych rozmiarów — niespełnienie → SKIPPED (nie błąd).
            trainSize = trainSet.length;
            valSize = valSet.length;
            testSize = testSet.length;
            datasetSize = n;

            // Fingerprint bazuje na dokładnych znormalizowanych wektorach,
            // efektywnych wagach i przypisaniu do splitu; nie zawiera ID użytkownika ani rekordu.
            if (records.length > 0) {
                const fingerprintRows = [
                    ...trainSet.map((example) => ({ split: 'train' as const, ...example })),
                    ...valSet.map((example) => ({ split: 'validation' as const, ...example })),
                    ...testSet.map((example) => ({ split: 'test' as const, ...example }))
                ];
                const splitPolicyVersion = TRAINING_HYPERPARAMETERS.splitPolicyVersion;
                const fingerprints = computeTrainingFingerprints(
                    fingerprintRows.map((row) => ({
                        split: row.split,
                        features: row.vec,
                        label: row.label,
                        weight: row.weight
                    })),
                    ML_CONSTANTS.FEATURE_VERSION,
                    splitPolicyVersion
                );
                fingerprint = fingerprints.datasetFingerprint;
                datasetStartAt = split.train[0]?.labelAvailableAt ?? null;
                datasetEndAt = split.test[split.test.length - 1]?.labelAvailableAt ?? null;
                const trainingConfig: TrainingLineageSnapshot['trainingConfig'] = {
                    ...TRAINING_HYPERPARAMETERS,
                    maxTrainingDurationMs: ML_CONFIG.maxTrainingDurationMs,
                    divergenceThreshold: ML_CONFIG.divergenceThreshold,
                    divergenceEpochs: ML_CONFIG.divergenceEpochs,
                    seed: SEED,
                    seedUsage: 'metadata_only',
                    gateAndDeploymentThresholds: {
                        minFeatureCountForTraining: ML_CONFIG.minFeatureCountForTraining,
                        minDatasetForSplit: ML_CONFIG.minDatasetForSplit,
                        minTrain: ML_CONFIG.minTrain,
                        minVal: ML_CONFIG.minVal,
                        minTest: ML_CONFIG.minTest,
                        minTestPositive: ML_CONFIG.minTestPositive,
                        minTestNegative: ML_CONFIG.minTestNegative,
                        minAuc: ML_CONFIG.minAuc,
                        minPrAuc: ML_CONFIG.minPrAuc,
                        maxLogLoss: ML_CONFIG.maxLogLoss,
                        maxEce: ML_CONFIG.maxEce,
                        deployAucImprovement: ML_CONFIG.deployAucImprovement,
                        maxLogLossRegression: ML_CONFIG.maxLogLossRegression,
                        maxEceRegression: ML_CONFIG.maxEceRegression
                    }
                };
                const configFingerprint = computeTrainingConfigFingerprint({
                    featureSchemaVersion: ML_CONSTANTS.FEATURE_VERSION,
                    featureNames: FEATURE_NAMES,
                    trainingConfig
                });
                const version = getVersion();
                const commitSha = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(version.commitHash)
                    ? version.commitHash
                    : null;
                lineageSnapshot = {
                    lineageSchemaVersion: 2,
                    runId,
                    modelVersion: null,
                    appVersion: version.version,
                    appCommitSha: commitSha,
                    codeFingerprint: commitSha ? `git-commit:${commitSha}` : null,
                    featureSchemaVersion: ML_CONSTANTS.FEATURE_VERSION,
                    featureSchemaFingerprint: computeFeatureSchemaFingerprint(
                        ML_CONSTANTS.FEATURE_VERSION,
                        FEATURE_NAMES
                    ),
                    datasetFingerprint: fingerprint,
                    trainingConfigFingerprint: configFingerprint,
                    trainingUserScopeFingerprint: computeTrainingUserScopeFingerprint(allowlist),
                    trainingConfig,
                    splitPolicyVersion,
                    splitFingerprints: fingerprints.splitFingerprints,
                    groupOverlapDiagnostics,
                    solverVersion: null,
                    rulesVersion: null,
                    unavailableFields: [
                        'solverVersion: no stable solver version constant',
                        'rulesVersion: no stable rules version constant'
                    ],
                    environment: {
                        nodeVersion: process.version,
                        platform: process.platform,
                        arch: process.arch
                    },
                    validationResult: null,
                    decision: null,
                    modelFingerprint: null
                };
            }

            // Guarda balansu klas: model trenowany na jednej klasie (np. same
            // ACCEPTED) daje zdegenerowane predykcje ~1.0 i AUC=0.5 — nie ma
            // sensu go trenować ani tym bardziej wdrażać (gate bestAuc<0 był
            // otwarty i pierwszy taki model deployował się automatycznie).
            const trainClasses = new Set(trainSet.map((ex) => ex.label));
            const valClasses = new Set(valSet.map((ex) => ex.label));
            if (trainClasses.size < 2 || valClasses.size < 2) {
                logger.info(
                    'TrainingPipeline',
                    `Brak balansu klas (train=${trainClasses.size}, val=${valClasses.size}) — pomijam trening`
                );
                return finish(
                    TRAINING_STATUS.SKIPPED,
                    `insufficient_label_diversity:train=${trainClasses.size},val=${valClasses.size}`
                );
            }

            const model = new AcceptanceModel(dim);
            await measureStage('fit', () =>
                model.train(
                    trainSet.map((ex) => ({
                        features: ex.vec,
                        label: ex.label,
                        weight: ex.weight
                    })),
                    TRAINING_HYPERPARAMETERS.learningRate,
                    TRAINING_HYPERPARAMETERS.epochs,
                    TRAINING_HYPERPARAMETERS.l2Lambda,
                    {
                        // Timeout: cooperative cancellation — deadline sprawdzany co epokę
                        deadline: Date.now() + ML_CONFIG.maxTrainingDurationMs,
                        divergenceThreshold: ML_CONFIG.divergenceThreshold,
                        divergenceEpochs: ML_CONFIG.divergenceEpochs
                    }
                )
            );

            // TEST — wyłącznie końcowa, niezależna ocena. NIE wpływa na tuning,
            // thresholdy, wybór modelu ani decyzję o treningu/deploy.
            const metrics = this.evaluateModel(model, valSet, testSet, trainSet.length);
            metricsJson = JSON.stringify(metrics);
            const testScoresBySampleId = new Map(
                split.test.map((record, index) => [
                    record.sampleId,
                    model.predict(testSet[index].vec)
                ])
            );
            const technologyGroupRows: TechnologyGroupTrainingSample[] = [
                ...split.train.map((record) => ({
                    split: 'train' as const,
                    group: record.technologyGroup,
                    label: examplesById.get(record.sampleId)!.label as 0 | 1,
                    weight: examplesById.get(record.sampleId)!.weight,
                    wellId: record.wellId,
                    offerId: record.offerId,
                    observedAt: record.labelAvailableAt
                })),
                ...split.validation.map((record) => ({
                    split: 'validation' as const,
                    group: record.technologyGroup,
                    label: examplesById.get(record.sampleId)!.label as 0 | 1,
                    weight: examplesById.get(record.sampleId)!.weight,
                    wellId: record.wellId,
                    offerId: record.offerId,
                    observedAt: record.labelAvailableAt
                })),
                ...split.test.map((record) => ({
                    split: 'test' as const,
                    group: record.technologyGroup,
                    label: examplesById.get(record.sampleId)!.label as 0 | 1,
                    weight: examplesById.get(record.sampleId)!.weight,
                    wellId: record.wellId,
                    offerId: record.offerId,
                    observedAt: record.labelAvailableAt,
                    score: testScoresBySampleId.get(record.sampleId)
                }))
            ];
            const technologyGroupDiagnostics = computeTechnologyGroupDiagnostics(
                technologyGroupRows,
                computeRocAuc,
                {
                    missingLabelTime: split.diagnostics.excludedMissingLabelTime,
                    invalidGroupIdentity: split.diagnostics.excludedInvalidGroupIdentity,
                    purgedGroups: split.diagnostics.purgedGroups,
                    purgedSamples: split.diagnostics.purgedSamples,
                    byGroup: split.diagnostics.excludedByTechnologyGroup
                }
            );
            const lineageMetrics = {
                accuracy: metrics.accuracy,
                precision: metrics.precision,
                recall: metrics.recall,
                f1: metrics.f1,
                rocAuc: metrics.rocAuc,
                testRocAuc: metrics.testRocAuc ?? null,
                prAuc: metrics.prAuc ?? null,
                logLoss: metrics.logLoss ?? null,
                brierScore: metrics.brierScore ?? null,
                ece: metrics.ece ?? null
            };
            const modelFingerprint = computeModelFingerprint({
                features: FEATURE_NAMES,
                weights: model.getWeights(),
                bias: model.getBias(),
                featureMins: mins,
                featureMaxs: maxs
            });
            if (lineageSnapshot) {
                lineageSnapshot = {
                    ...lineageSnapshot,
                    validationResult: {
                        status: 'EVALUATED',
                        reason: null,
                        metrics: lineageMetrics
                    },
                    technologyGroupDiagnostics,
                    modelFingerprint
                };
            }

            // Baseline: accuracy klasyfikatora majority-class (ETAP 5).
            // positiveRate = częstotliwość klasy pozytywnej w TRAIN (osobno
            // przydatna w label drift). Porównanie model vs baseline w dashboardzie.
            const trainPositives = trainSet.filter((ex) => ex.label === 1).length;
            const positiveRateValue = trainPositives / trainSet.length;
            baselineAccuracy = Math.max(positiveRateValue, 1 - positiveRateValue);
            positiveRate = positiveRateValue;

            if (!hasSameTrainingUsers(allowlist, await getTrainingUserIds())) {
                return finish(TRAINING_STATUS.SKIPPED, 'training_users_changed');
            }

            // Guardrail deploy (ETAP 5): porównanie z aktualnym PRODUCTION,
            // NIE z historycznym best. Pierwszy model (brak PRODUCTION) → tylko
            // absolutne progi; kolejne → absolutne + relatywne (brak regresji).
            const productionModel = await modelRegistry.getProductionModel();
            comparedAgainstVersion = productionModel?.version ?? null;
            const isFirstModel = productionModel == null;

            const gate = this.evaluateDeployGuard(metrics, productionModel, isFirstModel);
            if (!gate.ok) {
                if (lineageSnapshot) {
                    lineageSnapshot = {
                        ...lineageSnapshot,
                        validationResult: {
                            status: TRAINING_STATUS.FAILED_VALIDATION,
                            reason: `${gate.code}:${gate.reason}`,
                            metrics: lineageMetrics
                        },
                        decision: { deployed: false, reason: gate.reason }
                    };
                }
                logger.info(
                    'TrainingPipeline',
                    `Kandydat nie przeszedł guardrailu deploy (${gate.reason}) — FAILED_VALIDATION, REJECTED`
                );
                // Model POWSTAŁ (trening się udał) — zapisujemy go jako REJECTED,
                // żeby miał ślad w rejestrze i nie wpływał na ranking (active=false).
                const rejectedVersion = await measureStage('saveAndFinalize', () =>
                    modelRegistry.saveModel(
                        model,
                        metrics,
                        FEATURE_NAMES,
                        mins,
                        maxs,
                        false,
                        `REJECTED przez guardrail: ${gate.reason}`,
                        AiModelState.REJECTED,
                        this.buildFeatureDistributionsJson(trainSet),
                        undefined,
                        buildRunCompletion(
                            TRAINING_STATUS.FAILED_VALIDATION,
                            `${gate.code}:${gate.reason}`
                        ),
                        undefined,
                        lineageSnapshot ? JSON.stringify(lineageSnapshot) : null
                    )
                );
                candidateModelVersion = rejectedVersion;
                deployed = false;
                deploymentReason = gate.reason;
                terminalSaved = true;
                return finish(TRAINING_STATUS.FAILED_VALIDATION, `${gate.code}:${gate.reason}`);
            }

            let version: string;
            deployed = true;
            deploymentReason = gate.reason;
            if (lineageSnapshot) {
                lineageSnapshot = {
                    ...lineageSnapshot,
                    validationResult: {
                        status: TRAINING_STATUS.SUCCESS,
                        reason: null,
                        metrics: lineageMetrics
                    },
                    decision: { deployed: true, reason: gate.reason }
                };
            }
            try {
                version = await measureStage('saveAndFinalize', () =>
                    modelRegistry.saveModel(
                        model,
                        metrics,
                        FEATURE_NAMES,
                        mins,
                        maxs,
                        true,
                        undefined,
                        AiModelState.PRODUCTION,
                        this.buildFeatureDistributionsJson(trainSet),
                        allowlist,
                        buildRunCompletion(TRAINING_STATUS.SUCCESS, null),
                        comparedAgainstVersion,
                        lineageSnapshot ? JSON.stringify(lineageSnapshot) : null
                    )
                );
            } catch (e) {
                if (!(e instanceof ProductionModelChangedError)) throw e;
                deployed = false;
                deploymentReason = 'production_model_changed_during_training';
                if (lineageSnapshot) {
                    lineageSnapshot = {
                        ...lineageSnapshot,
                        validationResult: {
                            status: TRAINING_STATUS.SKIPPED,
                            reason: deploymentReason,
                            metrics: lineageMetrics
                        },
                        decision: { deployed: false, reason: deploymentReason }
                    };
                }
                version = await measureStage('saveAndFinalize', () =>
                    modelRegistry.saveModel(
                        model,
                        metrics,
                        FEATURE_NAMES,
                        mins,
                        maxs,
                        false,
                        'Kandydat wymaga ponownej oceny względem aktualnej produkcji',
                        AiModelState.CANDIDATE,
                        this.buildFeatureDistributionsJson(trainSet),
                        undefined,
                        buildRunCompletion(TRAINING_STATUS.SKIPPED, deploymentReason),
                        undefined,
                        lineageSnapshot ? JSON.stringify(lineageSnapshot) : null
                    )
                );
                candidateModelVersion = version;
                terminalSaved = true;
                return finish(TRAINING_STATUS.SKIPPED, deploymentReason);
            }
            candidateModelVersion = version;
            terminalSaved = true;
            logger.info('TrainingPipeline', `Wytrenowano i wdrożono model (auc=${metrics.rocAuc})`);
            return finish(TRAINING_STATUS.SUCCESS, undefined).then(() => ({
                trained: true,
                version,
                metrics
            }));
        } catch (e) {
            if (finishFailed) throw e;
            if (e instanceof TrainingUsersChangedError) {
                await finish(TRAINING_STATUS.SKIPPED, e.message);
                return { trained: false, reason: e.message };
            }
            const msg = e instanceof Error ? e.message : String(e);
            // Guardraile numeryczne (ETAP 3) — specyficzne statusy zamiast FAILED_ERROR.
            let status: string = TRAINING_STATUS.FAILED_ERROR;
            if (e instanceof TrainingNumericalError) status = TRAINING_STATUS.FAILED_NUMERICAL;
            else if (e instanceof TrainingTimeoutError) status = TRAINING_STATUS.FAILED_TIMEOUT;
            else if (e instanceof TrainingDivergenceError)
                status = TRAINING_STATUS.FAILED_VALIDATION;
            const errorType = e instanceof Error ? e.name : 'UnknownError';
            logger.error('TrainingPipeline', `${status} (${errorType})`);
            await finish(status, `${status.toLowerCase()}:${msg}`);
            return { trained: false, reason: `${status.toLowerCase()}:${msg}` };
        } finally {
            release();
        }
    }

    /**
     * Guardrail deploy (ETAP 5). Zasada braku regresji: NIE wdrażaj, jeśli
     * dowolna krytyczna metryka istotnie się pogorszyła, nawet gdy ROC-AUC wzrósł.
     *
     * Pierwszy model (brak PRODUCTION): absolutne progi (minAuc/minPrAuc/maxLogLoss/maxEce).
     * Kolejne: absolutne + relatywne vs aktualny PRODUCTION:
     *   rocAuc >= production.rocAuc + deployAucImprovement
     *   logLoss <= production.logLoss + maxLogLossRegression
     *   ece     <= production.ece     + maxEceRegression
     */
    private evaluateDeployGuard(
        metrics: ModelMetrics,
        production: StoredModel | null,
        isFirstModel: boolean
    ): { ok: boolean; reason: string; code: string } {
        const abs =
            metrics.rocAuc >= ML_CONFIG.minAuc &&
            (metrics.prAuc ?? -1) >= ML_CONFIG.minPrAuc &&
            (metrics.logLoss ?? Infinity) <= ML_CONFIG.maxLogLoss &&
            (metrics.ece ?? Infinity) <= ML_CONFIG.maxEce;
        if (!abs) {
            const reason = `auc=${metrics.rocAuc.toFixed(4)},prAuc=${metrics.prAuc ?? 'null'},logLoss=${metrics.logLoss ?? 'null'},ece=${metrics.ece ?? 'null'} (wymagane minAuc=${ML_CONFIG.minAuc},minPrAuc=${ML_CONFIG.minPrAuc},maxLogLoss=${ML_CONFIG.maxLogLoss},maxEce=${ML_CONFIG.maxEce})`;
            return { ok: false, reason, code: 'deploy_abs_insufficient' };
        }
        if (isFirstModel) return { ok: true, reason: 'first_model_abs_progi', code: 'ok' };
        if (production == null) {
            return {
                ok: false,
                reason: 'brak produkcji mimo isFirstModel=false',
                code: 'no_production'
            };
        }

        const relAuc = metrics.rocAuc >= production.metrics.rocAuc + ML_CONFIG.deployAucImprovement;
        const relLogLoss =
            production.metrics.logLoss == null ||
            (metrics.logLoss ?? Infinity) <=
                production.metrics.logLoss + ML_CONFIG.maxLogLossRegression;
        const relEce =
            production.metrics.ece == null ||
            (metrics.ece ?? Infinity) <= production.metrics.ece + ML_CONFIG.maxEceRegression;
        if (!relAuc || !relLogLoss || !relEce) {
            const reason = `vs PRODUCTION ${production.version}: auc=${metrics.rocAuc.toFixed(4)} (wym. >=${(production.metrics.rocAuc + ML_CONFIG.deployAucImprovement).toFixed(4)}), logLoss=${metrics.logLoss ?? 'null'} (wym. <=${production.metrics.logLoss == null ? 'n/d' : (production.metrics.logLoss + ML_CONFIG.maxLogLossRegression).toFixed(4)}), ece=${metrics.ece ?? 'null'} (wym. <=${production.metrics.ece == null ? 'n/d' : (production.metrics.ece + ML_CONFIG.maxEceRegression).toFixed(4)})`;
            return { ok: false, reason, code: 'deploy_rel_regression' };
        }
        return { ok: true, reason: 'guardrail_ok_vs_production', code: 'ok' };
    }

    /**
     * Baseline driftu cech: histogramy liczone WYŁĄCZNIE z TRAIN (nigdy
     * validation/test) — baseline nie może być skażony danymi spoza treningu.
     */
    private buildFeatureDistributionsJson(
        trainSet: Array<{ vec: number[]; label: number; weight: number }>
    ): string | null {
        try {
            const dist = buildFeatureDistributions(
                FEATURE_NAMES,
                trainSet.map((ex) => ex.vec)
            );
            return JSON.stringify(dist);
        } catch (e) {
            logger.error(
                'TrainingPipeline',
                `Błąd budowy featureDistributions: ${e instanceof Error ? e.message : String(e)}`
            );
            return null;
        }
    }

    private async loadTrainingExamples(
        features: Awaited<ReturnType<typeof prisma.aiFeature.findMany>>
    ): Promise<{
        examples: TrainingExample[];
        dim: number;
        records: TrainingRecord[];
    }> {
        // Cechy przejść: agregaty z ai_transition_snapshots (configId == telemetryId).
        const transIds = features.map((f) => f.telemetryId).filter(Boolean) as string[];
        const telemetryIds = [...new Set(transIds)];
        const [transRows, telemetryRows, feedbackEvents] = await Promise.all([
            prisma.ai_transition_snapshots.findMany({
                where:
                    telemetryIds.length > 0
                        ? { configId: { in: telemetryIds } }
                        : { configId: { in: [''] } }
            }),
            telemetryIds.length > 0
                ? prisma.ai_telemetry_logs.findMany({
                      where: { id: { in: telemetryIds } },
                      select: { id: true, offerId: true, wellId: true, dn: true, wellType: true }
                  })
                : [],
            telemetryIds.length > 0
                ? prisma.ai_telemetry_events.findMany({
                      where: {
                          telemetryId: { in: telemetryIds },
                          eventType: { in: ['label_accept', 'label_reject', 'label_modify'] }
                      },
                      select: { telemetryId: true, eventType: true, createdAt: true }
                  })
                : []
        ]);
        const groups = new Map<string, Array<(typeof transRows)[number]>>();
        for (const row of transRows) {
            if (!row.configId) continue;
            const group = groups.get(row.configId) || [];
            group.push(row);
            groups.set(row.configId, group);
        }
        const transAggByConfig = new Map<string, TransitionAggregates>();
        for (const [configId, group] of groups) {
            const agg = aggregateTransitionFeatures(group);
            if (agg) transAggByConfig.set(configId, agg);
        }
        const telemetryById = new Map(telemetryRows.map((row) => [row.id, row]));
        const eventsByTelemetry = new Map<
            string,
            Array<{ eventType: string; createdAt: string | null }>
        >();
        for (const event of feedbackEvents) {
            if (!event.telemetryId) continue;
            const linkedEvents = eventsByTelemetry.get(event.telemetryId) ?? [];
            eventsByTelemetry.set(event.telemetryId, [
                ...linkedEvents,
                { eventType: event.eventType, createdAt: event.createdAt }
            ]);
        }
        const labeledFeatures = features
            // NO_FEEDBACK (brak jakiegokolwiek sygnału użytkownika) nie niesie
            // informacji — wrzucenie go do klasy negatywnej zanieczyściłoby model.
            .filter((feature) => feature.label !== 'NO_FEEDBACK');
        const records: TrainingRecord[] = labeledFeatures.map((feature) => {
            const telemetry = feature.telemetryId
                ? telemetryById.get(feature.telemetryId)
                : undefined;
            const technologyGroup = resolveTechnologyGroup(telemetry?.dn, telemetry?.wellType);
            return {
                sampleId: feature.id,
                telemetryId: feature.telemetryId,
                createdAt: feature.createdAt,
                offerId: telemetry?.offerId ?? null,
                wellId: telemetry?.wellId ?? null,
                hasTelemetry: Boolean(telemetry),
                technologyGroup,
                technologyGroupKey: technologyGroup.key,
                labelAvailableAt: resolveLabelAvailableAt(
                    feature.label,
                    feature.telemetryId ? (eventsByTelemetry.get(feature.telemetryId) ?? []) : []
                )
            };
        });
        const examples = labeledFeatures.map((f, index) => {
            const raw: Record<string, unknown> = {
                dn: f.dn,
                heightMm: f.heightMm,
                warehouse: f.warehouse,
                wellType: f.wellType,
                hasReduction: f.hasReduction,
                hasPsiaBuda: f.hasPsiaBuda,
                hasStyczna: f.hasStyczna,
                ringCount: f.ringCount,
                connectionCount: f.connectionCount,
                transitionsAboveDennica: f.transitionsAboveDennica,
                totalPrice: f.totalPrice,
                totalWeight: f.totalWeight,
                ringVariety: f.ringVariety,
                season: f.season,
                bottomType: f.bottomType,
                topType: f.topType,
                kinetaType: f.kinetaType,
                dennicaHeight: f.dennicaHeight
            };
            const agg = f.telemetryId ? transAggByConfig.get(f.telemetryId) : undefined;
            if (agg) Object.assign(raw, agg);
            const createdAt = new Date(f.createdAt);
            const ageDays = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
            return {
                sampleId: records[index].sampleId,
                vec: oneHotEncode(raw),
                label: f.label === 'ACCEPTED' || f.label === 'ACCEPTED_AFTER_MODIFICATION' ? 1 : 0,
                ageDays,
                featureLabel: f.label
            };
        });

        const dim = FEATURE_NAMES.length;
        const trainingExamples = examples.map((ex) => ({
            sampleId: ex.sampleId,
            vec: ex.vec,
            label: ex.label,
            weight:
                applyForgetting(ex.ageDays) * labelToTrainingWeight(ex.featureLabel as FeatureLabel)
        }));

        return { examples: trainingExamples, dim, records };
    }

    private loadTrainingGroupDiagnostics(
        records: readonly TrainingRecord[],
        split: Exclude<
            ReturnType<typeof splitChronologicalGroups<TrainingRecord>>,
            { status: 'skipped' }
        >
    ): TrainingGroupDiagnostics {
        const diagnosticRows: TrainingGroupRow[] = [
            ...split.train.map((record) => ({ ...record, split: 'train' as const })),
            ...split.validation.map((record) => ({ ...record, split: 'validation' as const })),
            ...split.test.map((record) => ({ ...record, split: 'test' as const }))
        ];
        if (diagnosticRows.length === 0) {
            return unavailableTrainingGroupDiagnostics(records.length, 'no_examples');
        }
        return computeTrainingGroupDiagnostics(diagnosticRows);
    }

    private evaluateModel(
        model: AcceptanceModel,
        valSet: Array<{ vec: number[]; label: number; weight: number }>,
        testSet: Array<{ vec: number[]; label: number; weight: number }>,
        trainSize: number
    ): ModelMetrics {
        const valPredictions = valSet.map((ex) => model.predict(ex.vec));
        const valLabels = valSet.map((ex) => ex.label);

        let tp = 0,
            fp = 0,
            fn = 0,
            tn = 0;
        for (let i = 0; i < valLabels.length; i++) {
            const predBin = valPredictions[i] >= 0.5 ? 1 : 0;
            if (predBin === 1 && valLabels[i] === 1) tp++;
            else if (predBin === 1 && valLabels[i] === 0) fp++;
            else if (predBin === 0 && valLabels[i] === 1) fn++;
            else tn++;
        }
        const accuracy = (tp + tn) / (tp + fp + fn + tn || 1);
        const precision = tp / (tp + fp || 1);
        const recall = tp / (tp + fn || 1);
        const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
        const rocAuc = computeRocAuc(valPredictions, valLabels);

        // TEST: wyłącznie końcowa, niezależna ocena (testRocAuc).
        const testPredictions = testSet.map((ex) => model.predict(ex.vec));
        const testLabels = testSet.map((ex) => ex.label);
        const testRocAuc = computeRocAuc(testPredictions, testLabels);

        // ETAP 4: metryki uzupełniające na zbiorze walidacyjnym.
        // Matematycznie nieokreślone → null (nigdy NaN/Inf).
        const prAuc = computePrAuc(valPredictions, valLabels);
        const logLoss = computeLogLoss(valPredictions, valLabels);
        const brierScore = computeBrier(valPredictions, valLabels);
        const ece = computeEce(valPredictions, valLabels);
        const confusion = computeConfusion(valPredictions, valLabels);

        return {
            accuracy: parseFloat(accuracy.toFixed(4)),
            precision: parseFloat(precision.toFixed(4)),
            recall: parseFloat(recall.toFixed(4)),
            f1: parseFloat(f1.toFixed(4)),
            rocAuc,
            testRocAuc,
            prAuc,
            logLoss,
            brierScore,
            ece,
            confusion,
            trainSize,
            valSize: valSet.length
        };
    }

    getStatus(): { running: boolean } {
        return { running: this.running };
    }
}

export const trainingPipeline = new TrainingPipeline();
