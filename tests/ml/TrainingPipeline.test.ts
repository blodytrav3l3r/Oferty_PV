/**
 * Testy modułu TrainingPipeline i FeatureExtractor.
 */

import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { AcceptanceModel, TrainingNumericalError } from '../../src/services/ml/AcceptanceModel';
import { FEATURE_NAMES } from '../../src/config/mlConstants';
import { logger } from '../../src/utils/logger';

const mockFindMany = jest.fn<any>();
const mockFindFirst = jest.fn<any>();
const mockCreate = jest.fn<any>();
const mockModelCreate = jest.fn<any>();
const mockCount = jest.fn<any>();
const mockEligibleFeatures = jest.fn<any>();
const mockUpdate = jest.fn<any>();
const mockUpdateMany = jest.fn<any>();
const mockTransitionFindMany = jest.fn<any>().mockResolvedValue([]);
const mockRunCreate = jest.fn<any>();
const mockRunUpdate = jest.fn<any>();
const mockRunUpdateMany = jest.fn<any>();
const mockRunFindFirst = jest.fn<any>();
const mockRunDeleteMany = jest.fn<any>().mockResolvedValue({ count: 0 });
const mockSettingsFindUnique = jest.fn<any>();
const mockFeatureLabels = new Map<string, { label: string; createdAt: string }>();

function setEligibleFeatures(count: number): void {
    mockEligibleFeatures.mockResolvedValue(
        Array.from({ length: count }, (_, index) => ({ telemetryId: `eligible-${index}` }))
    );
}

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: {
        ai_telemetry_logs: {
            findMany: (...args: any[]) => {
                const [query] = args;
                if (query?.select?.offerId) {
                    return Promise.resolve(
                        query.where.id.in.map((id: string) => ({
                            id,
                            offerId: `offer-${id}`,
                            wellId: `well-${id}`,
                            dn: '1000',
                            wellType: 'standard'
                        }))
                    );
                }
                if (query?.where?.id?.in) {
                    return Promise.resolve(
                        query.where.id.in.map((id: string) => ({
                            id,
                            userId: 'userA',
                            trainingEligible: true
                        }))
                    );
                }
                return mockFindMany(...args);
            }
        },
        ai_transition_snapshots: {
            findMany: (...args: any[]) => mockTransitionFindMany(...args)
        },
        ai_telemetry_events: {
            findMany: async (...args: any[]) => {
                const ids: string[] = args[0]?.where?.telemetryId?.in ?? [];
                return ids.flatMap((id) => {
                    const feature = mockFeatureLabels.get(id);
                    if (!feature) return [];
                    const timestamp = new Date(
                        Date.parse(feature.createdAt) + 3_600_000
                    ).toISOString();
                    const types =
                        feature.label === 'ACCEPTED'
                            ? ['label_accept']
                            : feature.label === 'REJECTED'
                              ? ['label_reject']
                              : feature.label === 'MODIFIED'
                                ? ['label_modify']
                                : feature.label === 'ACCEPTED_AFTER_MODIFICATION'
                                  ? ['label_modify', 'label_accept']
                                  : [];
                    return types.map((eventType) => ({
                        telemetryId: id,
                        eventType,
                        createdAt: timestamp
                    }));
                });
            }
        },
        aiFeature: {
            findFirst: (...args: any[]) => mockFindFirst(...args),
            findMany: (...args: any[]) =>
                args[0]?.select?.telemetryId && Object.keys(args[0].select).length === 1
                    ? mockEligibleFeatures(...args)
                    : mockFindMany(...args),
            create: (...args: any[]) => mockCreate(...args),
            update: (...args: any[]) => mockUpdate(...args),
            updateMany: (...args: any[]) => mockUpdateMany(...args),
            count: (...args: any[]) => mockCount(...args)
        },
        aiModel: {
            findFirst: (...args: any[]) => mockFindFirst(...args),
            findUnique: jest.fn<any>(),
            // saveModel woła pruneOldModels — findMany/deleteMany muszą mieć sensowne odpowiedzi
            findMany: jest.fn<any>().mockResolvedValue([]),
            create: (...args: any[]) => mockModelCreate(...args),
            update: jest.fn<any>(),
            count: jest.fn<any>(),
            deleteMany: jest.fn<any>().mockResolvedValue({ count: 0 })
        },
        aiTrainingRun: {
            findFirst: (...args: any[]) => mockRunFindFirst(...args),
            create: (...args: any[]) => mockRunCreate(...args),
            update: (...args: any[]) => mockRunUpdate(...args),
            updateMany: (...args: any[]) => mockRunUpdateMany(...args),
            deleteMany: (...args: any[]) => mockRunDeleteMany(...args)
        },
        aiRewardLog: { count: jest.fn<any>().mockResolvedValue(0) },
        users: {
            findMany: jest.fn<any>(async ({ where }: any) =>
                where.id.in.map((id: string) => ({ id }))
            ),
            update: jest.fn<any>()
        },
        $queryRaw: async (query: { sql?: string }) =>
            query.sql?.includes('FROM "users"')
                ? [{ id: 'userA' }]
                : [{ value: JSON.stringify(['userA']) }],
        settings: {
            findUnique: (...args: any[]) => mockSettingsFindUnique(...args)
        },
        $transaction: async (callback: any) =>
            callback({
                $queryRaw: async (query: { sql?: string }) =>
                    query.sql?.includes('FROM "users"')
                        ? [{ id: 'userA' }]
                        : [{ value: JSON.stringify(['userA']) }],
                aiModel: {
                    findFirst: (...args: any[]) => mockFindFirst(...args),
                    update: (...args: any[]) => mockUpdate(...args),
                    create: (...args: any[]) => mockModelCreate(...args)
                }
            })
    }
}));

jest.mock('../../src/utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }
}));

describe('FeatureExtractor', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFeatureLabels.clear();
        mockRunUpdateMany.mockResolvedValue({ count: 0 });
        mockSettingsFindUnique.mockResolvedValue({
            key: 'ai_training_user_ids',
            value: JSON.stringify(['userA'])
        });
        setEligibleFeatures(500);
    });

    it('extract() tworzy poprawny FeatureVector z rekordu telemetry', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const record = {
            id: 'test-1',
            dn: '1500',
            warehouse: 'KLB',
            wellType: 'standard',
            wellHeight: 3000,
            ringCount: 3,
            wasAccepted: true,
            wasRejected: false,
            wasModified: false,
            modificationCount: 0,
            totalPrice: 2500,
            totalWeight: 5000,
            allComponentIds: JSON.stringify([
                { productId: 'KDB-1500-1000' },
                { productId: 'KDB-1500-1000' },
                { productId: 'DDD-1500-500' }
            ]),
            appliedReductions: null,
            appliedKonus: JSON.stringify([{ productId: 'KNS-1500-500' }]),
            appliedSeals: JSON.stringify([{ productId: 'USZ-1500' }]),
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'AUTO_JS',
            trainingEligible: true
        };

        const fv = featureExtractor.extract(record as any);

        expect(fv.dn).toBe(1500);
        expect(fv.heightMm).toBe(3000);
        expect(fv.warehouse).toBe('KLB');
        expect(fv.wellType).toBe('standard');
        expect(fv.hasReduction).toBe(false);
        expect(fv.hasPsiaBuda).toBe(false);
        expect(fv.hasStyczna).toBe(false);
        expect(fv.ringCount).toBeGreaterThanOrEqual(2);
        expect(fv.connectionCount).toBe(1);
        expect(fv.totalPrice).toBe(2500);
        expect(fv.totalWeight).toBe(5000);
        expect(fv.label).toBe('ACCEPTED');
        expect(fv.reward).toBe(1.0);
        expect(fv.season).toBe('summer');
    });

    it('extract() oznacza odrzucone jako REJECTED z reward=-1.0', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-2',
            dn: '1200',
            warehouse: 'WL',
            wellType: 'psia_buda',
            wasAccepted: false,
            wasRejected: true,
            wasModified: false,
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'AUTO_JS'
        } as any);

        expect(fv.label).toBe('REJECTED');
        expect(fv.reward).toBe(-1.0);
        expect(fv.wellType).toBe('psia_buda');
    });

    it('updateLabelByTelemetry ustawia etykiete negatywna (REJECTED) w aiFeature', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        mockUpdateMany.mockResolvedValueOnce({ count: 0 });
        await featureExtractor.updateLabelByTelemetry('telemetry-1', 'REJECTED');
        expect(mockUpdateMany).toHaveBeenCalledWith({
            where: { telemetryId: 'telemetry-1' },
            data: { label: 'REJECTED', reward: -1.0 }
        });
        expect(logger.warn).toHaveBeenCalledWith(
            'FeatureExtractor',
            'updateLabelByTelemetry: brak cech dla telemetry (label REJECTED)'
        );
    });

    it('resyncLabels używa kursora (createdAt, id) z orderBy array (A-18)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        mockFindMany
            // 1. ai_telemetry_logs.findMany — rekordy źródłowe z feedbackiem
            .mockResolvedValueOnce([
                { id: 'log-1', userId: 'userA', createdAt: '2026-07-01T12:00:00Z' },
                { id: 'log-2', userId: 'userA', createdAt: '2026-07-01T12:00:00Z' }
            ])
            // 2. aiFeature.findMany — bez istniejących (brak aktualizacji)
            .mockResolvedValueOnce([])
            // 3. kolejne iteracje pętli (kursor) — pusta lista kończy pętlę
            .mockResolvedValue([]);

        await featureExtractor.resyncLabels(2000);

        type FindManyArgs = {
            orderBy?: Array<Record<string, string>>;
            where?: { trainingEligible?: boolean; OR?: Array<Record<string, unknown>> };
        };
        const firstCall = mockFindMany.mock.calls[0][0] as FindManyArgs;
        /* Brak kursora przy pierwszym wywołaniu */
        expect(firstCall.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
        expect(firstCall.where?.trainingEligible).toBe(true);
        expect(firstCall.where?.OR).toBeUndefined();

        const secondCall = mockFindMany.mock.calls[2][0] as FindManyArgs;
        /* Kursor po (createdAt, id) — nie pomija rekordów z równym createdAt */
        expect(secondCall.where?.OR).toEqual([
            { createdAt: { lt: '2026-07-01T12:00:00Z' } },
            { createdAt: '2026-07-01T12:00:00Z', id: { lt: 'log-2' } }
        ]);
        expect(secondCall.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    it('updateLabelByTelemetry pomija brak telemetryId', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        mockUpdateMany.mockClear();
        await featureExtractor.updateLabelByTelemetry(null, 'REJECTED');
        await featureExtractor.updateLabelByTelemetry(undefined, 'REJECTED');
        expect(mockUpdateMany).not.toHaveBeenCalled();
    });

    it('resyncLabels nadpisuje ACCEPTED na MODIFIED gdy feedback sie zmienil', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        mockFindMany
            // 1. ai_telemetry_logs.findMany — rekordy źródłowe z feedbackiem
            .mockResolvedValueOnce([
                {
                    id: 'log-1',
                    userId: 'userA',
                    wasRejected: false,
                    wasModified: true,
                    modificationCount: 2
                }
            ])
            // 2. aiFeature.findMany — już wyekstrahowane (stara etykieta ACCEPTED)
            .mockResolvedValueOnce([{ id: 'feat-1', telemetryId: 'log-1', label: 'ACCEPTED' }])
            // 3. kolejne iteracje pętli (kursor) — pusta lista kończy pętlę
            .mockResolvedValue([]);
        mockUpdate.mockResolvedValue({ id: 'feat-1' });

        const updated = await featureExtractor.resyncLabels();
        expect(updated).toBe(1);
        expect(mockUpdate).toHaveBeenCalledWith({
            where: { id: 'feat-1' },
            data: { label: 'MODIFIED', reward: -0.3 }
        });
    });

    it('extract() daje NO_FEEDBACK gdy brak jakiegokolwiek feedbacku (K2)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-nf',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: false,
            wasRejected: false,
            wasModified: false,
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'AUTO_JS'
        } as any);

        expect(fv.label).toBe('NO_FEEDBACK');
        expect(fv.reward).toBe(0.0);
    });

    it('extract() nie klasyfikuje konfiguracji MANUAL jako MODIFIED (G2)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-manual',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: false,
            wasRejected: false,
            wasModified: true,
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'MANUAL'
        } as any);

        expect(fv.label).toBe('NO_FEEDBACK');
        expect(fv.reward).toBe(0.0);
    });

    it('extract() traktuje wasAccepted=true jako ACCEPTED nawet przy MANUAL (G2)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-manual-accepted',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: true,
            wasRejected: false,
            wasModified: false,
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'MANUAL'
        } as any);

        expect(fv.label).toBe('ACCEPTED');
        expect(fv.reward).toBe(1.0);
    });

    it('extract() daje MODIFIED gdy decyzja z parentConfigId wskazuje sugestie (G3)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-decision-modified',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: false,
            wasRejected: false,
            wasModified: true,
            parentConfigId: 'suggestion-S123',
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'MANUAL'
        } as any);

        expect(fv.label).toBe('MODIFIED');
        expect(fv.reward).toBe(-0.3);
    });

    it('extract() daje ACCEPTED_AFTER_MODIFICATION gdy ORDER_CONFIRM z parentConfigId (G3)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-decision-confirm',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: true,
            wasRejected: false,
            wasModified: true,
            parentConfigId: 'suggestion-S123',
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'MANUAL'
        } as any);

        expect(fv.label).toBe('ACCEPTED_AFTER_MODIFICATION');
        expect(fv.reward).toBe(1.0);
    });

    it('extract() daje AAM dla sugestii AUTO z flagami acc+mod bez parentConfigId (G3)', async () => {
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');

        const fv = featureExtractor.extract({
            id: 'test-suggestion-confirmed',
            dn: '1000',
            warehouse: 'KLB',
            wellType: 'standard',
            wasAccepted: true,
            wasRejected: false,
            wasModified: true,
            allComponentIds: null,
            appliedReductions: null,
            appliedKonus: null,
            appliedSeals: null,
            createdAt: '2026-07-01T12:00:00Z',
            solverSource: 'AUTO_JS'
        } as any);

        expect(fv.label).toBe('ACCEPTED_AFTER_MODIFICATION');
        expect(fv.reward).toBe(1.0);
    });

    it('labelToTrainingWeight: ACCEPTED=1.0, AAM=0.5, MODIFIED=0.5, REJECTED=1.0, NO_FEEDBACK=0', async () => {
        const { labelToTrainingWeight } = await import('../../src/services/ml/FeatureExtractor');

        expect(labelToTrainingWeight('ACCEPTED')).toBe(1.0);
        expect(labelToTrainingWeight('ACCEPTED_AFTER_MODIFICATION')).toBe(0.5);
        expect(labelToTrainingWeight('MODIFIED')).toBe(0.5);
        expect(labelToTrainingWeight('REJECTED')).toBe(1.0);
        expect(labelToTrainingWeight('NO_FEEDBACK')).toBe(0.0);
    });
});

describe('predictionCache', () => {
    it('clear() opróżnia cache po TTL-cechach', async () => {
        const { setCache, getCached, clearPredictionCache } =
            await import('../../src/services/ml/predictionCache');

        setCache('k1', { result: [{ score: 0.9, version: 'v1' }], timestamp: Date.now() });
        expect(getCached('k1')).toEqual({
            result: [{ score: 0.9, version: 'v1' }],
            timestamp: expect.any(Number)
        });

        clearPredictionCache();
        expect(getCached('k1')).toBeUndefined();
    });
});

describe('computeDatasetFingerprint (ETAP 1)', () => {
    it('ten sam dataset daje ten sam fingerprint niezależnie od kolejności rekordów', async () => {
        const { computeDatasetFingerprint } =
            await import('../../src/services/ml/TrainingPipeline');
        const records = [
            { id: 'a', timestamp: '2026-01-01', label: 'ACCEPTED' },
            { id: 'b', timestamp: '2026-01-02', label: 'REJECTED' },
            { id: 'c', timestamp: '2026-01-03', label: 'ACCEPTED' }
        ];
        const shuffled = [records[2], records[0], records[1]];
        expect(computeDatasetFingerprint(records, 'v7')).toBe(
            computeDatasetFingerprint(shuffled, 'v7')
        );
    });

    it('zmiana label/featureVersion zmienia fingerprint', async () => {
        const { computeDatasetFingerprint } =
            await import('../../src/services/ml/TrainingPipeline');
        const records = [{ id: 'a', timestamp: '2026-01-01', label: 'ACCEPTED' }];
        expect(computeDatasetFingerprint(records, 'v7')).not.toBe(
            computeDatasetFingerprint(records, 'v8')
        );
        expect(computeDatasetFingerprint(records, 'v7')).not.toBe(
            computeDatasetFingerprint([{ ...records[0], label: 'REJECTED' }], 'v7')
        );
    });
});

describe('Guardrail deploy (ETAP 5)', () => {
    let trainingPipeline: any;

    beforeAll(async () => {
        const mod = await import('../../src/services/ml/TrainingPipeline');
        trainingPipeline = mod.trainingPipeline;
    });

    const baseMetrics = {
        accuracy: 0.8,
        precision: 0.8,
        recall: 0.8,
        f1: 0.8,
        rocAuc: 0.9,
        prAuc: 0.85,
        logLoss: 0.3,
        ece: 0.05,
        trainSize: 280,
        valSize: 60
    };
    const production = {
        version: 'v1.0.0-prod',
        metrics: { ...baseMetrics, rocAuc: 0.88, logLoss: 0.25, ece: 0.03 }
    };

    it('pierwszy model (brak PRODUCTION) → APPROVED gdy absolutne progi spełnione', () => {
        const g = trainingPipeline.evaluateDeployGuard(baseMetrics, null, true);
        expect(g.ok).toBe(true);
    });

    it('pierwszy model → REJECTED gdy absolutne progi niespełnione (minPrAuc)', () => {
        const g = trainingPipeline.evaluateDeployGuard({ ...baseMetrics, prAuc: 0.3 }, null, true);
        expect(g.ok).toBe(false);
        expect(g.code).toBe('deploy_abs_insufficient');
    });

    it('kolejny model: AUC +0.02 i brak regresji → APPROVED', () => {
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.9, logLoss: 0.26, ece: 0.04 },
            production as any,
            false
        );
        expect(g.ok).toBe(true);
    });

    it('kolejny model: AUC poniżej production+0.01 → REJECTED (relatywna regresja AUC)', () => {
        // logLoss/ECE w normie — jedynym powodem REJECTED jest AUC < 0.88+0.01
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.885, logLoss: 0.26, ece: 0.04 },
            production as any,
            false
        );
        expect(g.ok).toBe(false);
        expect(g.code).toBe('deploy_rel_regression');
        expect(g.reason).toContain('auc=0.8850');
    });

    it('kolejny model: AUC dokładnie production+0.01 → przechodzi (operator >=)', () => {
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.89, logLoss: 0.26, ece: 0.04 },
            production as any,
            false
        );
        expect(g.ok).toBe(true);
        expect(g.code).toBe('ok');
    });

    it('kolejny model: AUC wzrost, ale logLoss regresja >0.02 → REJECTED (zasada braku regresji)', () => {
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.95, logLoss: 0.3 }, // production.logLoss=0.25 → 0.30 > 0.27
            production as any,
            false
        );
        expect(g.ok).toBe(false);
        expect(g.code).toBe('deploy_rel_regression');
    });

    it('kolejny model: AUC wzrost, ale ECE regresja >0.02 → REJECTED', () => {
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.95, ece: 0.1 }, // production.ece=0.03 → 0.10 > 0.05
            production as any,
            false
        );
        expect(g.ok).toBe(false);
        expect(g.code).toBe('deploy_rel_regression');
    });

    it('production bez nowych metryk (logLoss/ece null) → relatywne progi pomijane', () => {
        const legacy = {
            version: 'v0.1.0-starter',
            metrics: { rocAuc: 0.5, trainSize: 0, valSize: 0 }
        };
        const g = trainingPipeline.evaluateDeployGuard(
            { ...baseMetrics, rocAuc: 0.6 },
            legacy as any,
            false
        );
        // relAuc: 0.6 >= 0.5+0.01 → ok; logLoss/ece relatywne pomijane (null production)
        expect(g.ok).toBe(true);
    });
});

describe('Determinizm treningu (ETAP 2)', () => {
    it('ten sam dataset + hyperparametry → identyczne weights (SEED=42 jako metadata)', () => {
        const dataset = [
            { features: [1000, 500, 2], label: 1, weight: 1 },
            { features: [1200, 600, 3], label: 1, weight: 1 },
            { features: [1000, 400, 1], label: 1, weight: 1 },
            { features: [5000, 3000, 10], label: 0, weight: 1 },
            { features: [4000, 2500, 8], label: 0, weight: 1 },
            { features: [6000, 3500, 12], label: 0, weight: 1 }
        ];
        const m1 = new AcceptanceModel(3);
        m1.train(dataset, 0.01, 5000);
        const m2 = new AcceptanceModel(3);
        m2.train(dataset, 0.01, 5000);
        expect(m1.getWeights()).toEqual(m2.getWeights());
        expect(m1.getBias()).toBe(m2.getBias());
    });

    it('SEED=42 jest eksportowany jako stała (metadata/audyt)', async () => {
        const { SEED } = await import('../../src/services/ml/TrainingPipeline');
        expect(SEED).toBe(42);
    });
});

describe('Split 70/15/15 (ETAP 2)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockSettingsFindUnique.mockResolvedValue({
            key: 'ai_training_user_ids',
            value: JSON.stringify(['userA'])
        });
        setEligibleFeatures(500);
    });

    it('guard rozmiaru → SKIPPED przy zbyt małym teście (n=250)', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        const { default: prisma } = await import('../../src/prismaClient');
        jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        (prisma.aiModel as any).findMany = jest.fn<any>().mockResolvedValue([]);
        // Pre-flight gate musi przepuścić: brak SUCCESS + 500 kwalifikujących.
        mockRunFindFirst.mockResolvedValue(null);
        mockCount.mockResolvedValue(500);
        // 250 rekordów: n < minDatasetForSplit (300) → SKIPPED przed balansem klas
        const mixed = Array.from({ length: 250 }, (_, i) => {
            const createdAt = new Date(Date.UTC(2026, 6, 1) + i * 86400000).toISOString();
            const label = i % 2 === 0 ? 'ACCEPTED' : 'REJECTED';
            const feature = {
                id: `feature-${i}`,
                dn: 1000,
                heightMm: 3000,
                warehouse: 'KLB',
                wellType: 'standard',
                hasReduction: false,
                hasPsiaBuda: false,
                hasStyczna: false,
                ringCount: 3,
                connectionCount: 2,
                transitionsAboveDennica: 1,
                totalPrice: 2500 + i,
                totalWeight: 5000 + i,
                ringVariety: 1,
                season: 'summer',
                bottomType: 'unknown',
                topType: 'unknown',
                kinetaType: '',
                dennicaHeight: 0,
                label,
                createdAt,
                telemetryId: `tel-${i}`
            };
            mockFeatureLabels.set(feature.telemetryId, { label, createdAt });
            return feature;
        });
        mockFindMany.mockResolvedValue(mixed);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(mockRunUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: 'SKIPPED',
                    error: expect.stringContaining('split_guard')
                })
            })
        );
    });
});

describe('AcceptanceModel trening', () => {
    it('model potrafi odróżnić dobre od złych konfiguracji', () => {
        const model = new AcceptanceModel(3);

        const dataset = [
            { features: [1000, 500, 2], label: 1, weight: 1 },
            { features: [1200, 600, 3], label: 1, weight: 1 },
            { features: [1000, 400, 1], label: 1, weight: 1 },
            { features: [5000, 3000, 10], label: 0, weight: 1 },
            { features: [4000, 2500, 8], label: 0, weight: 1 },
            { features: [6000, 3500, 12], label: 0, weight: 1 }
        ];

        model.train(dataset, 0.01, 10000);

        const goodScore = model.predict([1000, 500, 2]);
        const badScore = model.predict([5000, 3000, 10]);

        expect(goodScore).toBeGreaterThan(0.5);
        expect(badScore).toBeLessThan(0.5);
        expect(goodScore).toBeGreaterThan(badScore);
    });

    it('forgetting krzywa zanika wykładniczo', () => {
        const lambda = 0.01;
        const ageDays = 69;
        const weight = Math.exp(-lambda * ageDays);
        expect(weight).toBeCloseTo(0.5, 1);

        const oldWeight = Math.exp(-lambda * 365);
        expect(oldWeight).toBeLessThan(0.03);

        const freshWeight = Math.exp(-lambda * 1);
        expect(freshWeight).toBeGreaterThan(0.99);
    });
});

describe('ModelRegistry', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('saveModel tworzy wpis w bazie', async () => {
        const { modelRegistry } = await import('../../src/services/ml/ModelRegistry');
        const { default: prisma } = await import('../../src/prismaClient');
        const createSpy = jest.fn<any>().mockResolvedValue({ id: 'saved-id' });
        (prisma.aiModel as any).create = createSpy;
        (prisma.aiModel as any).findFirst = jest.fn<any>().mockResolvedValue(null);
        // saveModel używa $transaction — wykonaj callback z prisma jako tx,
        // aby mocki aiModel.create/findFirst działały wewnątrz transakcji.
        (prisma as any).$transaction = async (cb: (tx: any) => Promise<any>) => cb(prisma);

        const model = new AcceptanceModel(2);
        const version = await modelRegistry.saveModel(
            model,
            {
                accuracy: 0.95,
                precision: 0.94,
                recall: 0.93,
                f1: 0.93,
                rocAuc: 0.92,
                trainSize: 100,
                valSize: 25
            },
            ['dn', 'heightMm'],
            [0, 0],
            [2000, 5000],
            true
        );

        expect(version).toContain('v1.0.0-');
        expect(createSpy).toHaveBeenCalledTimes(1);
    });
});

describe('TrainingPipeline.run() — guardy (K6)', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        mockFeatureLabels.clear();
        mockRunUpdateMany.mockResolvedValue({ count: 0 });
        // Bramka czyta trwały stan z DB (AiTrainingRun SUCCESS), nie z RAM —
        // domyślnie: brak poprzedniego SUCCESS + 500 kwalifikujących (gate przepuszcza).
        mockSettingsFindUnique.mockResolvedValue({
            key: 'ai_training_user_ids',
            value: JSON.stringify(['userA'])
        });
        setEligibleFeatures(500);
        mockRunFindFirst.mockResolvedValue(null);
        mockCount.mockResolvedValue(500);
    });

    function makeFeature(label: string, i = 0): any {
        const feature = {
            id: `feature-${i}`,
            dn: 1000,
            heightMm: 3000,
            warehouse: 'KLB',
            wellType: 'standard',
            hasReduction: false,
            hasPsiaBuda: false,
            hasStyczna: false,
            ringCount: 3,
            connectionCount: 2,
            transitionsAboveDennica: 1,
            totalPrice: 2500 + i,
            totalWeight: 5000 + i,
            ringVariety: 1,
            season: 'summer',
            bottomType: 'unknown',
            topType: 'unknown',
            kinetaType: '',
            dennicaHeight: 0,
            label,
            // Unikalne daty — run() sortuje desc + reverse (chronologicznie); bez tego
            // kolejność po reverse jest odwrócona i split 70/15/15 łapie złe rekordy.
            createdAt: new Date(Date.UTC(2026, 6, 1) + i * 86400000).toISOString(),
            telemetryId: `tel-${i}`
        };
        mockFeatureLabels.set(feature.telemetryId, { label, createdAt: feature.createdAt });
        return feature;
    }

    async function setupRun(): Promise<any> {
        mockSettingsFindUnique.mockResolvedValue({
            key: 'ai_training_user_ids',
            value: JSON.stringify(['userA'])
        });
        setEligibleFeatures(500);
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        const { default: prisma } = await import('../../src/prismaClient');
        // run() woła pre-treningowe kroki ekstrakcji — wyciszamy je (realny
        // FeatureExtractor testowany osobno w tym pliku).
        const spies = [
            jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0),
            jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0),
            jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0)
        ];
        // getBestAuc: brak poprzednich modeli → isFirstModel=true (próg >0.5)
        (prisma.aiModel as any).findMany = jest.fn<any>().mockResolvedValue([]);
        return { trainingPipeline, prisma, spies };
    }

    it('za mało danych (< minFeatureCountForTraining) → insufficient_data', async () => {
        const { trainingPipeline } = await setupRun();
        mockFindMany.mockResolvedValue([]);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(res.reason).toMatch(/insufficient_labeled_samples/);
    });

    it('za mało NOWYCH danych (A-14) → insufficient_new_data przy force=false, bez wiersza', async () => {
        const { trainingPipeline } = await setupRun();
        setEligibleFeatures(0);
        mockFindMany.mockResolvedValue(
            Array.from({ length: 400 }, (_, i) => makeFeature('ACCEPTED', i))
        );
        // Brak SUCCESS + 0 kwalifikujących → pre-flight skip bez wiersza AiTrainingRun.
        mockRunFindFirst.mockResolvedValue(null);
        mockCount.mockResolvedValue(0);

        const res = await trainingPipeline.run(false);

        expect(res.trained).toBe(false);
        expect(res.reason).toMatch(/insufficient_new_data:0/);
        expect(mockRunCreate).not.toHaveBeenCalled();
    });

    it('A-14: force=true pomija guard nowych danych', async () => {
        const { trainingPipeline } = await setupRun();
        mockFindMany.mockResolvedValue(
            Array.from({ length: 400 }, (_, i) => makeFeature('ACCEPTED', i))
        );
        mockCount.mockResolvedValue(0);

        const res = await trainingPipeline.run(true);

        /* force omija insufficient_new_data — nie może to być przyczyna odmowy */
        expect(res.reason).not.toMatch(/insufficient_new_data/);
    });

    it('force podczas aktywnego runu odrzuca drugiego wywołującego bez kolejki', async () => {
        const { trainingPipeline } = await setupRun();
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        let announceStarted: () => void = () => undefined;
        let releaseExtraction: () => void = () => undefined;
        const started = new Promise<void>((resolve) => {
            announceStarted = resolve;
        });
        const extraction = new Promise<void>((resolve) => {
            releaseExtraction = resolve;
        });
        jest.spyOn(featureExtractor, 'extractAndStore').mockImplementation(async () => {
            announceStarted();
            await extraction;
            return 0;
        });

        const first = trainingPipeline.run(true);
        await started;
        const [forced, scheduled] = await Promise.all([
            trainingPipeline.run(true),
            trainingPipeline.run(false)
        ]);

        expect(forced).toEqual({ trained: false, reason: 'already_running' });
        expect(scheduled).toEqual({ trained: false, reason: 'already_running' });
        releaseExtraction();
        await first;
    });

    it('jedna klasa w treningu/val (same ACCEPTED) → insufficient_label_diversity', async () => {
        const { trainingPipeline } = await setupRun();
        // 400 rekordów: train/val (0..339) same ACCEPTED, test (340..399) z balansem
        // 30/30 — guarda rozmiaru przechodzi (n=400), ale trainClasses=1 → label diversity.
        // Uwaga: run() robi features.reverse() (po orderBy desc) — mock musi zwrócić
        // tablicę w kolejności DESC, żeby po reverse split był chronologiczny.
        const onlyAccepted = Array.from({ length: 340 }, (_, i) => makeFeature('ACCEPTED', i));
        const testBalanced = Array.from({ length: 60 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', 400 + i)
        );
        mockFindMany.mockResolvedValue([...testBalanced, ...onlyAccepted]);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(res.reason).toMatch(/insufficient_label_diversity:train=1/);
    });

    it('P0 run-level: okno treningowe zawiera tylko A (B odcięte join-filtrem)', async () => {
        const { trainingPipeline, prisma } = await setupRun();
        mockEligibleFeatures.mockResolvedValue(
            Array.from({ length: 500 }, (_, i) => ({ telemetryId: `tel-a-${i}` }))
        );
        // Allowlista [userA]: połowa rekordów należy do B.
        (prisma as any).settings = {
            findUnique: jest.fn<any>().mockResolvedValue({ value: JSON.stringify(['userA']) })
        };
        const mixed = Array.from({ length: 400 }, (_, i) => {
            const f = makeFeature('ACCEPTED', i);
            f.telemetryId = i % 2 === 0 ? `tel-a-${i}` : `tel-b-${i}`;
            mockFeatureLabels.set(f.telemetryId, { label: f.label, createdAt: f.createdAt });
            return f;
        });
        mockFindMany.mockResolvedValue([...mixed].reverse());
        const origTelemetryFindMany = (prisma.ai_telemetry_logs as any).findMany;
        const origSettings = (prisma as any).settings;
        (prisma.ai_telemetry_logs as any).findMany = jest.fn<any>(async (args: any) => {
            const ids: string[] = args?.where?.id?.in || [];
            return ids.map((id) => ({
                id,
                offerId: `offer-${id}`,
                wellId: `well-${id}`,
                userId: id.startsWith('tel-a-') ? 'userA' : 'userB',
                trainingEligible: true
            }));
        });
        try {
            const res = await trainingPipeline.run();

            expect(res.trained).toBe(false);
            // 400 rekordów, ale po filtrze 200 (tylko A) → split_guard liczy 200.
            // Bez filtra byłoby dataset=400.
            expect(res.reason).toMatch(/split_guard:dataset=200,/);
        } finally {
            (prisma.ai_telemetry_logs as any).findMany = origTelemetryFindMany;
            (prisma as any).settings = origSettings;
        }
    });

    it('dopasowuje min/max wyłącznie do train, bez wpływu wartości z test', async () => {
        const { trainingPipeline } = await setupRun();
        const { modelRegistry } = await import('../../src/services/ml/ModelRegistry');
        const saveSpy = jest.spyOn(modelRegistry, 'saveModel').mockResolvedValue('candidate-v');
        const trainSpy = jest
            .spyOn(AcceptanceModel.prototype, 'train')
            .mockImplementation(() => {});
        const metrics = {
            accuracy: 0.8,
            precision: 0.8,
            recall: 0.8,
            f1: 0.8,
            rocAuc: 0.9,
            prAuc: 0.85,
            logLoss: 0.3,
            brierScore: 0.1,
            ece: 0.05,
            confusion: { tp: 1, fp: 1, fn: 1, tn: 1 },
            trainSize: 280,
            valSize: 60,
            testRocAuc: 0.9
        };
        const evaluateSpy = jest
            .spyOn(trainingPipeline as any, 'evaluateModel')
            .mockReturnValue(metrics);
        const features = Array.from({ length: 400 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', i)
        );
        features.slice(340).forEach((feature) => {
            feature.totalPrice = 1_000_000;
        });
        mockFindMany.mockResolvedValue([...features].reverse());

        try {
            const result = await trainingPipeline.run();
            const totalPriceIndex = FEATURE_NAMES.indexOf('totalPrice');
            const [, , , featureMins, featureMaxs] = saveSpy.mock.calls[0];

            expect(result.trained).toBe(true);
            expect(saveSpy.mock.calls[0][10]).toMatchObject({
                id: expect.any(String),
                data: expect.objectContaining({
                    status: 'SUCCESS',
                    deployed: true,
                    datasetFingerprint: expect.stringMatching(/^sok-ml-dataset-v2:sha256:/),
                    lineageSnapshot: expect.any(String),
                    metrics: expect.any(String)
                })
            });
            expect(saveSpy.mock.calls[0][11]).toBeNull();
            const lineageSnapshot = JSON.parse(saveSpy.mock.calls[0][12] as string);
            expect(lineageSnapshot).toMatchObject({
                lineageSchemaVersion: 2,
                runId: expect.any(String),
                modelVersion: null,
                featureSchemaVersion: expect.any(String),
                trainingConfig: {
                    learningRate: 0.01,
                    epochs: 5000,
                    l2Lambda: 0.01,
                    maxTrainingDurationMs: expect.any(Number),
                    divergenceThreshold: expect.any(Number),
                    divergenceEpochs: expect.any(Number),
                    seed: 42,
                    seedUsage: 'metadata_only'
                },
                splitFingerprints: {
                    train: { count: 280 },
                    validation: { count: 60 },
                    test: { count: 60 }
                },
                groupOverlapDiagnostics: {
                    status: 'available',
                    well: { groupsAcrossSplits: 0 },
                    offer: { groupsAcrossSplits: 0 }
                },
                technologyGroupDiagnostics: {
                    source: 'training_run_split',
                    evaluationSplit: 'test',
                    totalSamples: 400,
                    classifiedSamples: 400,
                    groups: [
                        {
                            key: 'dn:1000',
                            samples: { train: 280, validation: 60, test: 60 },
                            effectiveWeight: {
                                train: expect.any(Number),
                                validation: expect.any(Number),
                                test: expect.any(Number)
                            },
                            testMetrics: {
                                sampleSize: 60,
                                positive: 30,
                                negative: 30,
                                status: 'available',
                                rocAuc: 0.5
                            }
                        }
                    ]
                },
                solverVersion: null,
                rulesVersion: null,
                decision: { deployed: true }
            });
            expect(mockRunUpdate).not.toHaveBeenCalled();
            expect(featureMins[totalPriceIndex]).toBe(2500);
            expect(featureMaxs[totalPriceIndex]).toBe(2779);
            const evaluatedTestSet = evaluateSpy.mock.calls[0][2] as Array<{ vec: number[] }>;
            expect(evaluatedTestSet[59].vec[totalPriceIndex]).toBeGreaterThan(1);
        } finally {
            saveSpy.mockRestore();
            trainSpy.mockRestore();
            evaluateSpy.mockRestore();
        }
    });

    it('blokuje promocję, gdy nie da się zweryfikować tożsamości próbek', async () => {
        const { trainingPipeline } = await setupRun();
        const { modelRegistry } = await import('../../src/services/ml/ModelRegistry');
        const { default: prisma } = await import('../../src/prismaClient');
        const saveSpy = jest.spyOn(modelRegistry, 'saveModel').mockResolvedValue('candidate-v');
        const originalTelemetryFindMany = (prisma.ai_telemetry_logs as any).findMany;
        const features = Array.from({ length: 400 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', i)
        );
        mockFindMany.mockResolvedValue([...features].reverse());
        (prisma.ai_telemetry_logs as any).findMany = jest.fn<any>((query: any) =>
            query?.select?.offerId
                ? Promise.reject(new Error('diagnostic lookup failed'))
                : Promise.resolve(
                      query.where.id.in.map((id: string) => ({
                          id,
                          userId: 'userA',
                          trainingEligible: true
                      }))
                  )
        );

        try {
            const result = await trainingPipeline.run();

            expect(result.trained).toBe(false);
            expect(result.reason).toMatch(/failed_error:/);
            expect(saveSpy).not.toHaveBeenCalled();
        } finally {
            (prisma.ai_telemetry_logs as any).findMany = originalTelemetryFindMany;
            saveSpy.mockRestore();
        }
    });

    it('nie zmienia identyfikatora ani wersji aktywnego modelu przy braku dowodu czasu etykiety', async () => {
        const { trainingPipeline } = await setupRun();
        const { modelRegistry } = await import('../../src/services/ml/ModelRegistry');
        const { default: prisma } = await import('../../src/prismaClient');
        const activeRecord = {
            id: 'active-model-id',
            version: 'v-test-7',
            weights: '[]',
            bias: 0,
            metrics: '{}',
            features: '[]',
            featureMins: '[]',
            featureMaxs: '[]',
            trainingRows: 300,
            active: true,
            createdAt: '2026-01-01T00:00:00.000Z',
            featureVersion: 'v7',
            state: 'PRODUCTION',
            seed: 42,
            featureDistributions: null
        };
        mockFindFirst.mockResolvedValue(activeRecord);
        const before = await modelRegistry.getActiveModel();
        const activeIdentityBefore = { id: before?.id, version: before?.version };
        const saveSpy = jest.spyOn(modelRegistry, 'saveModel').mockResolvedValue('candidate');
        const originalEventsFindMany = (prisma.ai_telemetry_events as any).findMany;
        const features = Array.from({ length: 400 }, (_, index) =>
            makeFeature(index % 2 === 0 ? 'ACCEPTED' : 'REJECTED', index)
        );
        mockFindMany.mockResolvedValue([...features].reverse());
        (prisma.ai_telemetry_events as any).findMany = jest.fn<any>().mockResolvedValue([]);

        try {
            const result = await trainingPipeline.run();
            const after = await modelRegistry.getActiveModel();

            expect(result.trained).toBe(false);
            expect(result.reason).toMatch(/insufficient_verified_samples:0/);
            expect({ id: after?.id, version: after?.version }).toEqual(activeIdentityBefore);
            expect(saveSpy).not.toHaveBeenCalled();
        } finally {
            (prisma.ai_telemetry_events as any).findMany = originalEventsFindMany;
            mockFindFirst.mockReset();
            saveSpy.mockRestore();
        }
    });

    it('przy zmianie produkcji zapisuje model jako nieaktywnego kandydata i kończy run', async () => {
        const { trainingPipeline } = await setupRun();
        const { modelRegistry, ProductionModelChangedError } =
            await import('../../src/services/ml/ModelRegistry');
        const saveSpy = jest
            .spyOn(modelRegistry, 'saveModel')
            .mockRejectedValueOnce(new ProductionModelChangedError())
            .mockResolvedValue('fallback-candidate');
        const trainSpy = jest
            .spyOn(AcceptanceModel.prototype, 'train')
            .mockImplementation(() => {});
        const metrics = {
            accuracy: 0.9,
            precision: 0.9,
            recall: 0.9,
            f1: 0.9,
            rocAuc: 0.9,
            prAuc: 0.9,
            logLoss: 0.2,
            brierScore: 0.1,
            ece: 0.02,
            confusion: { tp: 1, fp: 1, fn: 1, tn: 1 },
            trainSize: 280,
            valSize: 60,
            testRocAuc: 0.9
        };
        const evaluateSpy = jest
            .spyOn(trainingPipeline as any, 'evaluateModel')
            .mockReturnValue(metrics);
        jest.spyOn(modelRegistry, 'getProductionModel').mockResolvedValue({
            id: 'production-model',
            version: 'production-v1',
            metrics: { rocAuc: 0.7, logLoss: 0.2, ece: 0.02 }
        } as any);
        mockFindMany.mockResolvedValue(
            [
                ...Array.from({ length: 400 }, (_, i) =>
                    makeFeature(i % 2 ? 'ACCEPTED' : 'REJECTED', i)
                )
            ].reverse()
        );

        try {
            const result = await trainingPipeline.run();

            expect(result).toEqual({
                trained: false,
                reason: 'production_model_changed_during_training'
            });
            expect(saveSpy).toHaveBeenCalledTimes(2);
            expect(saveSpy.mock.calls[0][5]).toBe(true);
            expect(saveSpy.mock.calls[0][11]).toBe('production-v1');
            expect(saveSpy.mock.calls[1][5]).toBe(false);
            expect(saveSpy.mock.calls[1][7]).toBe('CANDIDATE');
            expect(saveSpy.mock.calls[1][10]).toMatchObject({
                data: expect.objectContaining({
                    status: 'SKIPPED',
                    deployed: false,
                    error: 'production_model_changed_during_training'
                })
            });
        } finally {
            saveSpy.mockRestore();
            trainSpy.mockRestore();
            evaluateSpy.mockRestore();
        }
    });

    it('zmiana allowlisty w trakcie runu blokuje trening na nieaktualnym snapshotcie', async () => {
        const { trainingPipeline, prisma, spies } = await setupRun();
        let allowlistReads = 0;
        const settings = prisma.settings as any;
        const originalFindUnique = settings.findUnique;
        settings.findUnique = jest.fn(({ where }: any) => {
            if (where.key === 'ai_training_user_ids_migrated') return Promise.resolve(null);
            allowlistReads += 1;
            const userIds = allowlistReads === 1 ? ['userA'] : ['userB'];
            return Promise.resolve({ value: JSON.stringify(userIds) });
        });
        try {
            const res = await trainingPipeline.run(true);

            expect(spies[0]).toHaveBeenCalledWith(['userA']);
            expect(spies[1]).toHaveBeenCalledWith(undefined, ['userA']);
            expect(spies[2]).toHaveBeenCalledWith(['userA']);
            expect(allowlistReads).toBe(2);
            expect(res).toEqual({ trained: false, reason: 'training_users_changed' });
            expect(mockModelCreate).not.toHaveBeenCalled();
        } finally {
            settings.findUnique = originalFindUnique;
        }
    });

    it('pierwszy model z AUC=0.5 (gorzej niż losowe) → deploy_abs_insufficient (gate minAuc>0.55)', async () => {
        const { trainingPipeline } = await setupRun();
        const mixed = Array.from({ length: 400 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', i)
        );
        mockFindMany.mockResolvedValue(mixed);
        // Wymuś zdegenerowany AUC=0.5 — prawdziwy trening na syntetycznych danych
        // mógłby przypadkiem przekroczyć 0.5 (test nie może być flaky).
        const metrics = {
            accuracy: 0.5,
            precision: 0.5,
            recall: 0.5,
            f1: 0.5,
            rocAuc: 0.5,
            trainSize: 280,
            valSize: 60
        };
        (trainingPipeline as any).evaluateModel = jest.fn<any>().mockReturnValue(metrics);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(res.reason).toMatch(/deploy_abs_insufficient:auc=0.5/);
    });
});

describe('TrainingPipeline AiTrainingRun (ETAP 1)', () => {
    beforeEach(() => {
        mockFeatureLabels.clear();
        jest.clearAllMocks();
        mockRunUpdateMany.mockResolvedValue({ count: 0 });
        mockSettingsFindUnique.mockResolvedValue({
            key: 'ai_training_user_ids',
            value: JSON.stringify(['userA'])
        });
        setEligibleFeatures(500);
        mockRunCreate.mockResolvedValue({ id: 'run-1' });
        mockRunUpdate.mockResolvedValue({ id: 'run-1' });
        // Pre-flight gate przepuszcza (brak SUCCESS + 500 kwalifikujących),
        // żeby testy docierały do tworzenia wiersza i właściwych guardów.
        mockRunFindFirst.mockResolvedValue(null);
        mockCount.mockResolvedValue(500);
    });

    function makeFeature(label: string, i = 0): any {
        const feature = {
            id: `feature-${i}`,
            dn: 1000,
            heightMm: 3000,
            warehouse: 'KLB',
            wellType: 'standard',
            hasReduction: false,
            hasPsiaBuda: false,
            hasStyczna: false,
            ringCount: 3,
            connectionCount: 2,
            transitionsAboveDennica: 1,
            totalPrice: 2500 + i,
            totalWeight: 5000 + i,
            ringVariety: 1,
            season: 'summer',
            bottomType: 'unknown',
            topType: 'unknown',
            kinetaType: '',
            dennicaHeight: 0,
            label,
            createdAt: new Date(Date.UTC(2026, 6, 1) + i * 86400000).toISOString(),
            telemetryId: `tel-${i}`
        };
        mockFeatureLabels.set(feature.telemetryId, { label, createdAt: feature.createdAt });
        return feature;
    }

    it('run() tworzy AiTrainingRun RUNNING na start i kończy SKIPPED przy za mało danych', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        mockFindMany.mockResolvedValue([]);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        // create: RUNNING + seed 42 + featureVersion
        expect(mockRunCreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: 'RUNNING',
                    seed: 42,
                    featureVersion: expect.any(String),
                    deployed: false
                })
            })
        );
        // update: SKIPPED + finishedAt + powód
        expect(mockRunUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: 'SKIPPED',
                    finishedAt: expect.any(String),
                    error: expect.stringContaining('insufficient_labeled_samples')
                })
            })
        );
    });

    it('run() kończy FAILED_ERROR przy wyjątku z ekstrakcji cech', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        const privateFailureDetail = 'private-telemetry-sentinel';
        jest.spyOn(featureExtractor, 'extractAndStore')
            .mockRejectedValueOnce(new Error(privateFailureDetail))
            .mockResolvedValue(0);

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(res.reason).toBe(`failed_error:${privateFailureDetail}`);
        expect(mockRunUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: 'FAILED_ERROR',
                    error: `failed_error:${privateFailureDetail}`
                })
            })
        );
        expect(logger.error).toHaveBeenCalledWith('TrainingPipeline', 'FAILED_ERROR (Error)');
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        mockFindMany.mockResolvedValue([]);
        const retried = await trainingPipeline.run();
        expect(retried.reason).not.toBe('already_running');
    });

    it('błąd zapisu terminalnego statusu nie może zwrócić sukcesu ani próbować ukryć błędu', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        mockFindMany.mockResolvedValue([]);
        mockRunUpdate.mockRejectedValueOnce(new Error('database unavailable'));

        await expect(trainingPipeline.run()).rejects.toThrow('database unavailable');
        expect(mockRunUpdate).toHaveBeenCalledTimes(1);
        expect(logger.error).toHaveBeenCalledWith(
            'TrainingPipeline',
            'Błąd zapisu AiTrainingRun (Error)'
        );
    });

    it('run() kończy FAILED_VALIDATION gdy kandydat nie przechodzi gate AUC', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        const { default: prisma } = await import('../../src/prismaClient');
        jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        const mixed = Array.from({ length: 400 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', i)
        );
        mockFindMany.mockResolvedValue(mixed);
        (prisma.aiModel as any).findMany = jest.fn<any>().mockResolvedValue([]);
        (trainingPipeline as any).evaluateModel = jest.fn<any>().mockReturnValue({
            accuracy: 0.5,
            precision: 0.5,
            recall: 0.5,
            f1: 0.5,
            rocAuc: 0.5,
            trainSize: 280,
            valSize: 60
        });

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(mockRunUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: 'FAILED_VALIDATION',
                    error: expect.stringContaining('deploy_abs_insufficient'),
                    deployed: false,
                    baselineAccuracy: 0.5,
                    positiveRate: 0.5
                })
            })
        );
    });

    it('run() mapuje TrainingNumericalError na FAILED_NUMERICAL', async () => {
        const { trainingPipeline } = await import('../../src/services/ml/TrainingPipeline');
        const { featureExtractor } = await import('../../src/services/ml/FeatureExtractor');
        const { default: prisma } = await import('../../src/prismaClient');
        const { AcceptanceModel } = await import('../../src/services/ml/AcceptanceModel');
        jest.spyOn(featureExtractor, 'extractAndStore').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncLabels').mockResolvedValue(0);
        jest.spyOn(featureExtractor, 'resyncFeatures').mockResolvedValue(0);
        const mixed = Array.from({ length: 400 }, (_, i) =>
            makeFeature(i % 2 === 0 ? 'ACCEPTED' : 'REJECTED', i)
        );
        mockFindMany.mockResolvedValue(mixed);
        (prisma.aiModel as any).findMany = jest.fn<any>().mockResolvedValue([]);
        // Rzuć wyjątek numeryczny podczas treningu (przez przechwycenie train)
        jest.spyOn(AcceptanceModel.prototype, 'train').mockImplementation(() => {
            throw new TrainingNumericalError('non-finite at epoch 5/5000');
        });

        const res = await trainingPipeline.run();

        expect(res.trained).toBe(false);
        expect(res.reason).toMatch(/failed_numerical:/);
        expect(mockRunUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ status: 'FAILED_NUMERICAL' })
            })
        );
    });
});
