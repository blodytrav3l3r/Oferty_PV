import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import express from 'express';
import request from 'supertest';

const mockFindRuns = jest.fn<any>();
const mockGetTelemetryStats = jest.fn<any>();

jest.mock('../../src/prismaClient', () => ({
    __esModule: true,
    default: { aiTrainingRun: { findMany: (...args: unknown[]) => mockFindRuns(...args) } }
}));
jest.mock('../../src/services/ml/technologyGroupTelemetry', () => ({
    getTechnologyGroupTelemetryStats: (...args: unknown[]) => mockGetTelemetryStats(...args),
    resolveTelemetryStatsPeriod: (from: string, to: string) => ({
        from: from || '2026-09-01T00:00:00.000Z',
        to: to || '2026-11-30T00:00:00.000Z'
    })
}));
jest.mock('../../src/middleware/auth', () => ({
    requireAuth: (req: any, res: any, next: any) => {
        if (!req.headers['x-test-userid']) return res.status(401).json({ error: 'Unauthorized' });
        req.user = { id: req.headers['x-test-userid'], role: req.headers['x-test-role'] || 'user' };
        next();
    },
    requireAdmin: (req: any, res: any, next: any) =>
        req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Forbidden' })
}));
jest.mock('../../src/middleware/rateLimiters', () => ({
    READ_LIMITER: (_req: any, _res: any, next: any) => next(),
    WRITE_LIMITER: (_req: any, _res: any, next: any) => next(),
    TELEMETRY_WRITE_LIMITER: (_req: any, _res: any, next: any) => next()
}));
jest.mock('../../src/utils/logger', () => ({
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
}));
jest.mock('../../src/services/ml/ModelRegistry', () => ({ modelRegistry: {} }));
jest.mock('../../src/services/ml/TrainingPipeline', () => ({ trainingPipeline: {} }));
jest.mock('../../src/services/ml/SelfEvaluation', () => ({ selfEvaluation: {} }));
jest.mock('../../src/services/ml/RewardCalculator', () => ({ rewardCalculator: {} }));
jest.mock('../../src/services/ml/FeatureExtractor', () => ({ featureExtractor: {} }));
jest.mock('../../src/services/telemetry/aiReadModel', () => ({
    getWellSelections: jest.fn(),
    getPredictionStats: jest.fn(),
    getTrainingRuns: jest.fn(),
    getTrainingRunById: jest.fn()
}));

describe('GET /ai/technology-groups/training-stats', () => {
    let app: express.Application;

    beforeEach(async () => {
        jest.clearAllMocks();
        mockGetTelemetryStats.mockResolvedValue({
            source: 'ai_telemetry_logs',
            modelVersion: null,
            period: { from: '2026-11-01T00:00:00.000Z', to: '2026-11-30T23:59:59.999Z' },
            groups: [],
            unattributedTelemetryEvents: 0
        });
        const { default: router } = await import('../../src/routes/telemetryAiMl');
        app = express();
        app.use('/api/telemetry', router);
    });

    it('requires authentication and admin permission', async () => {
        await request(app).get('/api/telemetry/ai/technology-groups/training-stats').expect(401);
        await request(app)
            .get('/api/telemetry/ai/technology-groups/training-stats')
            .set('x-test-userid', 'user-1')
            .expect(403);
        expect(mockFindRuns).not.toHaveBeenCalled();
    });

    it('validates filters and returns only bounded aggregate diagnostics', async () => {
        mockFindRuns.mockResolvedValue([
            {
                id: 'run-1',
                startedAt: '2026-11-29T10:00:00.000Z',
                finishedAt: null,
                status: 'SUCCESS',
                candidateModelVersion: 'shared-v1',
                datasetFingerprint: 'sha256:abc',
                datasetSize: 12,
                trainSize: 8,
                validationSize: 2,
                testSize: 2,
                lineageSnapshot: JSON.stringify({
                    technologyGroupDiagnostics: {
                        version: 1,
                        source: 'training_run_split',
                        evaluationSplit: 'test',
                        status: 'available',
                        totalSamples: 12,
                        classifiedSamples: 12,
                        excluded: {
                            missingLabelTime: 0,
                            invalidGroupIdentity: 0,
                            purgedGroups: 0,
                            purgedSamples: 0
                        },
                        groups: [
                            {
                                key: 'dn:1000',
                                label: 'DN 1000',
                                kind: 'diameter',
                                nominalDn: 1000,
                                samples: { train: 8, validation: 2, test: 2 },
                                effectiveWeight: { train: 8, validation: 2, test: 2 },
                                classes: {
                                    train: { positive: 4, negative: 4 },
                                    validation: { positive: 1, negative: 1 },
                                    test: { positive: 1, negative: 1 }
                                },
                                uniqueWells: { train: 8, validation: 2, test: 2 },
                                uniqueOffers: { train: 8, validation: 2, test: 2 },
                                shareOfDataset: 1,
                                testMetrics: {
                                    sampleSize: 2,
                                    positive: 1,
                                    negative: 1,
                                    accuracy: 1,
                                    precision: 1,
                                    recall: 1,
                                    f1: 1,
                                    rocAuc: 1,
                                    prAuc: 1,
                                    logLoss: 0.1,
                                    brierScore: 0.1,
                                    ece: 0.1,
                                    confusion: { tp: 1, fp: 0, fn: 0, tn: 1 },
                                    status: 'available'
                                }
                            }
                        ]
                    }
                })
            }
        ]);

        const response = await request(app)
            .get('/api/telemetry/ai/technology-groups/training-stats')
            .query({
                from: '2026-11-01T00:00:00.000Z',
                to: '2026-11-30T23:59:59.999Z',
                modelVersion: 'shared-v1'
            })
            .set({ 'x-test-userid': 'admin', 'x-test-role': 'admin' });

        expect(response.status).toBe(200);
        expect(response.body.runs[0]).toMatchObject({
            runId: 'run-1',
            modelVersion: 'shared-v1',
            split: { train: 8, validation: 2, test: 2 },
            groups: {
                status: 'available',
                totalSamples: 12,
                groups: [{ key: 'dn:1000', testMetrics: { rocAuc: 1 } }]
            }
        });
        expect(response.body.telemetryStats).toMatchObject({
            source: 'ai_telemetry_logs',
            modelVersion: null,
            groups: []
        });
        expect(mockGetTelemetryStats).toHaveBeenCalledWith(
            '2026-11-01T00:00:00.000Z',
            '2026-11-30T23:59:59.999Z'
        );
        expect(JSON.stringify(response.body)).not.toContain('userId');
        expect(mockFindRuns).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    startedAt: { gte: '2026-11-01T00:00:00.000Z', lte: '2026-11-30T23:59:59.999Z' },
                    candidateModelVersion: 'shared-v1'
                }),
                take: 101
            })
        );
    });

    it('rejects malformed ranges before querying PostgreSQL', async () => {
        const response = await request(app)
            .get('/api/telemetry/ai/technology-groups/training-stats')
            .query({ from: '2026-11-30T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' })
            .set({ 'x-test-userid': 'admin', 'x-test-role': 'admin' });

        expect(response.status).toBe(400);
        expect(mockFindRuns).not.toHaveBeenCalled();
    });
});
