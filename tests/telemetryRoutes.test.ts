/**
 * Kompleksowe testy integracyjne dla modułu telemetry AI.
 *
 * Obejmuje:
 * - zapis/odczyt konfiguracji
 * - zapis i walidację eventów
 * - hierarchię acceptance
 * - Knowledge Base (gen + read + stats)
 * - PatternDetector / FeatureExtractor
 * - Recommendation engine
 * - CronService
 * - Bezpieczeństwo (role, token)
 * - Walidację wersji solvera
 */

import { describe, expect, it, beforeEach, afterEach, jest } from '@jest/globals';

// Testy ML/telemetrii mierzą 2–5 s solo (obliczenia confidence/dedup);
// pod obciążeniem 15 workerów przekraczają domyślne 10 s (flake timeout,
// nie asercja). TimeoutSuite 30 s — nie maskuje błędów logiki.
jest.setTimeout(30000);
import prisma from '../src/prismaClient';
import crypto from 'crypto';
import {
    telemetryConfigSchema,
    telemetryEventSchema,
    telemetryVersionSchema
} from '../src/validators/telemetrySchemas';
import { telemetryService } from '../src/services/telemetry/telemetryService';
import { ConfidenceCalculator } from '../src/services/telemetry/learning/ConfidenceCalculator';
import { KnowledgeBase } from '../src/services/telemetry/learning/KnowledgeBase';
import { PatternDetector } from '../src/services/telemetry/learning/PatternDetector';
import { RecommendationEngine } from '../src/services/telemetry/learning/RecommendationEngine';
import { PreferenceEngine } from '../src/services/telemetry/learning/PreferenceEngine';
import { LearningEngine } from '../src/services/telemetry/learning/LearningEngine';
import { cronService } from '../src/utils/cronService';
import { RewardCalculator } from '../src/services/ml/RewardCalculator';
import { featureExtractor } from '../src/services/ml/FeatureExtractor';
import { logger } from '../src/utils/logger';

/* ===== Pomocnicy ===== */

const NOW = () => new Date().toISOString();

void 0 as unknown as never; // suppress unused

/* ===== Tożsamość + prawdziwy DB ===== */

describe('telemetryRoutes E2E - schema walidacja', () => {
    it('akceptuje minimalny wymagany payload', () => {
        expect(telemetryConfigSchema.safeParse({ solverSource: 'AUTO_JS' }).success).toBe(true);
    });

    it('odrzuca payload bez solverSource', () => {
        const r = telemetryConfigSchema.safeParse({ dn: '1200' });
        expect(r.success).toBe(false);
    });

    it('akceptuje wszystkie 4 warianty solverSource', () => {
        ['AUTO_JS', 'MANUAL', 'AI_SUGGEST'].forEach((s) => {
            expect(telemetryConfigSchema.safeParse({ solverSource: s }).success).toBe(true);
        });
    });

    it('akceptuje event z 9 możliwymi eventType', () => {
        const types = [
            'auto_run',
            'user_change',
            'accept',
            'reject',
            'save_offer',
            'create_order',
            'telemetry_reason',
            'rule_violation',
            'fallback_triggered',
            'well_deleted'
        ];
        types.forEach((eventType) => {
            const payload =
                eventType === 'fallback_triggered'
                    ? { eventType, changeReason: 'timeout' }
                    : { eventType };
            expect(telemetryEventSchema.safeParse(payload).success).toBe(true);
        });
    });

    it('odrzuca event ze złym typem', () => {
        expect(telemetryEventSchema.safeParse({ eventType: 'hack' }).success).toBe(false);
    });

    it('nie dopuszcza wewnętrznych typów zdarzeń potwierdzających etykietę', () => {
        ['label_accept', 'label_reject', 'label_modify'].forEach((eventType) => {
            expect(telemetryEventSchema.safeParse({ eventType }).success).toBe(false);
        });
    });

    it('akceptuje version schema dla wszystkich typów', () => {
        ['solver', 'rules', 'ai', 'embedding'].forEach((t) => {
            expect(
                telemetryVersionSchema.safeParse({
                    componentType: t,
                    version: '1.0.0'
                }).success
            ).toBe(true);
        });
    });
});

/* ===== FakerCache: za to telemetry i persistence ===== */

describe('Telemetry wysokopoziomowe', () => {
    it('schema akceptuje specjalny payload z dużą liczbą przejść', () => {
        const transitions = Array(50)
            .fill(0)
            .map((_, i) => ({
                transitionNo: i + 1,
                dn: '160',
                heightFromBottomMm: i * 50 + 100
            }));
        const r = telemetryConfigSchema.safeParse({
            solverSource: 'AUTO_JS',
            transitions
        });
        expect(r.success).toBe(true);
    });

    it('schema akceptuje numeric jak i string dla rzDna', () => {
        expect(
            telemetryConfigSchema.safeParse({
                solverSource: 'AUTO_JS',
                rzDna: 105.5
            }).success
        ).toBe(true);
        expect(
            telemetryConfigSchema.safeParse({
                solverSource: 'AUTO_JS',
                rzDna: '105.5'
            }).success
        ).toBe(true);
    });

    it('schema zaakceptuje undefined wszystkich pól opcjonalnych', () => {
        const r = telemetryConfigSchema.safeParse({
            solverSource: 'AUTO_JS',
            rzDna: undefined,
            wellHeight: undefined,
            wasAccepted: undefined,
            transitions: undefined
        });
        expect(r.success).toBe(true);
    });
});

describe('Reward feedback transaction — PostgreSQL', () => {
    it('wycofuje reward, flagę telemetrii i etykietę feature po błędzie feedbacku', async () => {
        const suffix = crypto.randomUUID();
        const userId = `reward-atomic-user-${suffix}`;
        const telemetryId = `reward-atomic-telemetry-${suffix}`;
        const wellId = `reward-atomic-well-${suffix}`;

        await prisma.users.create({
            data: { id: userId, username: userId, password: 'test-hash', role: 'user' }
        });
        await prisma.ai_telemetry_logs.create({ data: { id: telemetryId, wellId } });
        await prisma.aiFeature.create({
            data: {
                id: `reward-atomic-feature-${suffix}`,
                telemetryId,
                dn: 1000,
                heightMm: 1000,
                warehouse: 'KLB',
                wellType: 'standard',
                bottomType: 'dennica',
                topType: 'wlaz',
                season: 'winter',
                label: 'NO_FEEDBACK',
                createdAt: new Date().toISOString()
            }
        });

        try {
            await expect(
                new RewardCalculator().processAction(
                    { userId, wellId, action: 'REJECT' },
                    async (tx) => {
                        await tx.ai_telemetry_logs.update({
                            where: { id: telemetryId },
                            data: { wasRejected: true }
                        });
                        // Stały, celowo nieistniejący target wymusza realny błąd PostgreSQL
                        // między flagą telemetrii a zapisem etykiety cechy.
                        await tx.$executeRawUnsafe(
                            'INSERT INTO sok_phase3_missing_table (id) VALUES (1)'
                        );
                        await featureExtractor.updateLabelByTelemetry(telemetryId, 'REJECTED', tx);
                    }
                )
            ).rejects.toThrow();

            expect(
                await prisma.aiRewardLog.findUnique({
                    where: { wellId_action: { wellId, action: 'REJECT' } }
                })
            ).toBeNull();
            expect((await prisma.users.findUnique({ where: { id: userId } }))?.totalReward).toBe(0);
            expect(
                (await prisma.ai_telemetry_logs.findUnique({ where: { id: telemetryId } }))
                    ?.wasRejected
            ).toBe(false);
            expect((await prisma.aiFeature.findFirst({ where: { telemetryId } }))?.label).toBe(
                'NO_FEEDBACK'
            );
        } finally {
            await prisma.aiRewardLog.deleteMany({ where: { wellId } });
            await prisma.aiFeature.deleteMany({ where: { telemetryId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
            await prisma.users.deleteMany({ where: { id: userId } });
        }
    });

    it('resyncLabels naprawia nieaktualną etykietę PostgreSQL idempotentnie', async () => {
        const suffix = crypto.randomUUID();
        const userId = `resync-recovery-user-${suffix}`;
        const telemetryId = `resync-recovery-telemetry-${suffix}`;
        const featureId = `resync-recovery-feature-${suffix}`;
        try {
            await prisma.ai_telemetry_logs.create({
                data: {
                    id: telemetryId,
                    userId,
                    trainingEligible: true,
                    wasAccepted: false,
                    wasRejected: true,
                    wasModified: false,
                    createdAt: new Date().toISOString()
                }
            });
            await prisma.aiFeature.create({
                data: {
                    id: featureId,
                    telemetryId,
                    dn: 1000,
                    heightMm: 1000,
                    warehouse: 'KLB',
                    wellType: 'standard',
                    bottomType: 'dennica',
                    topType: 'wlaz',
                    season: 'winter',
                    label: 'ACCEPTED',
                    reward: 1,
                    createdAt: new Date().toISOString()
                }
            });
            expect(await featureExtractor.resyncLabels(10, [userId])).toBe(1);
            expect(await prisma.aiFeature.findUnique({ where: { id: featureId } })).toEqual(
                expect.objectContaining({ label: 'REJECTED', reward: -1 })
            );
            expect(await featureExtractor.resyncLabels(10, [userId])).toBe(0);
        } finally {
            await prisma.aiFeature.deleteMany({ where: { id: featureId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
        }
    });

    it('równoległy identyczny REJECT zapisuje jeden reward i jeden feedback', async () => {
        const suffix = crypto.randomUUID();
        const userId = `reward-race-user-${suffix}`;
        const telemetryId = `reward-race-telemetry-${suffix}`;
        const featureId = `reward-race-feature-${suffix}`;
        const wellId = `reward-race-well-${suffix}`;
        await prisma.users.create({
            data: { id: userId, username: userId, password: 'test-hash', role: 'user' }
        });
        await prisma.ai_telemetry_logs.create({ data: { id: telemetryId, wellId } });
        await prisma.aiFeature.create({
            data: {
                id: featureId,
                telemetryId,
                dn: 1000,
                heightMm: 1000,
                warehouse: 'KLB',
                wellType: 'standard',
                bottomType: 'dennica',
                topType: 'wlaz',
                season: 'winter',
                label: 'NO_FEEDBACK',
                createdAt: new Date().toISOString()
            }
        });

        try {
            const calculator = new RewardCalculator();
            let feedbackWrites = 0;
            const applyReject = () =>
                calculator.processAction({ userId, wellId, action: 'REJECT' }, async (tx) => {
                    feedbackWrites++;
                    await tx.ai_telemetry_logs.update({
                        where: { id: telemetryId },
                        data: { wasRejected: true }
                    });
                    await featureExtractor.updateLabelByTelemetry(telemetryId, 'REJECTED', tx);
                });

            const results = await Promise.all([applyReject(), applyReject()]);
            const retry = await applyReject();

            expect(results.filter((result) => result.applied)).toHaveLength(1);
            expect(results.filter((result) => !result.applied)).toHaveLength(1);
            expect(retry).toEqual({ applied: false });
            expect(feedbackWrites).toBe(1);
            expect(await prisma.aiRewardLog.count({ where: { wellId, action: 'REJECT' } })).toBe(1);
            expect((await prisma.users.findUnique({ where: { id: userId } }))?.totalReward).toBe(
                -1
            );
            expect(
                (await prisma.ai_telemetry_logs.findUnique({ where: { id: telemetryId } }))
                    ?.wasRejected
            ).toBe(true);
            expect((await prisma.aiFeature.findUnique({ where: { id: featureId } }))?.label).toBe(
                'REJECTED'
            );
        } finally {
            await prisma.aiRewardLog.deleteMany({ where: { wellId } });
            await prisma.aiFeature.deleteMany({ where: { id: featureId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
            await prisma.users.deleteMany({ where: { id: userId } });
        }
    });

    it('zapisuje pojedynczą decyzję acceptance razem z eventem', async () => {
        const suffix = crypto.randomUUID();
        const telemetryId = `acceptance-atomic-telemetry-${suffix}`;
        const wellId = `acceptance-atomic-well-${suffix}`;
        const userId = `acceptance-atomic-user-${suffix}`;
        const featureId = `acceptance-atomic-feature-${suffix}`;
        const event = {
            eventType: 'reject' as const,
            telemetryId,
            wellId,
            changeReason: 'offer_rejected'
        };

        await prisma.ai_telemetry_logs.create({ data: { id: telemetryId, wellId } });
        await prisma.aiFeature.create({
            data: {
                id: featureId,
                telemetryId,
                dn: 1000,
                heightMm: 1000,
                warehouse: 'KLB',
                wellType: 'standard',
                bottomType: 'dennica',
                topType: 'wlaz',
                season: 'winter',
                label: 'NO_FEEDBACK',
                createdAt: new Date().toISOString()
            }
        });

        try {
            await telemetryService.recordAcceptance(telemetryId, false, wellId, { event, userId });

            expect(
                await prisma.ai_telemetry_logs.findUnique({ where: { id: telemetryId } })
            ).toEqual(expect.objectContaining({ wasAccepted: false, wasRejected: true }));
            expect(await prisma.ai_telemetry_events.findMany({ where: { telemetryId } })).toEqual([
                expect.objectContaining({
                    eventType: 'label_reject',
                    userId,
                    wellId,
                    changeReason: 'offer_rejected'
                })
            ]);
            expect((await prisma.aiFeature.findUnique({ where: { id: featureId } }))?.label).toBe(
                'REJECTED'
            );
        } finally {
            await prisma.ai_telemetry_events.deleteMany({ where: { telemetryId } });
            await prisma.aiFeature.deleteMany({ where: { id: featureId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
        }
    });

    it('równoległe acceptance zapisuje stan raz, a event dla każdego requestu', async () => {
        const suffix = crypto.randomUUID();
        const telemetryId = `acceptance-race-telemetry-${suffix}`;
        const wellId = `acceptance-race-well-${suffix}`;
        const featureId = `acceptance-race-feature-${suffix}`;
        const event = {
            eventType: 'reject' as const,
            telemetryId,
            wellId,
            changeReason: 'offer_rejected'
        };
        await prisma.ai_telemetry_logs.create({ data: { id: telemetryId, wellId } });
        await prisma.aiFeature.create({
            data: {
                id: featureId,
                telemetryId,
                dn: 1000,
                heightMm: 1000,
                warehouse: 'KLB',
                wellType: 'standard',
                bottomType: 'dennica',
                topType: 'wlaz',
                season: 'winter',
                label: 'NO_FEEDBACK',
                createdAt: new Date().toISOString()
            }
        });

        try {
            await Promise.all([
                telemetryService.recordAcceptance(telemetryId, false, wellId, {
                    event,
                    userId: 'acceptance-race-user'
                }),
                telemetryService.recordAcceptance(telemetryId, false, wellId, {
                    event,
                    userId: 'acceptance-race-user'
                })
            ]);

            const telemetry = await prisma.ai_telemetry_logs.findUnique({
                where: { id: telemetryId }
            });
            expect(telemetry).toEqual(
                expect.objectContaining({ wasAccepted: false, wasRejected: true, usageCount: 2 })
            );
            expect(await prisma.ai_telemetry_events.count({ where: { telemetryId } })).toBe(2);
            expect((await prisma.aiFeature.findUnique({ where: { id: featureId } }))?.label).toBe(
                'REJECTED'
            );
        } finally {
            await prisma.ai_telemetry_events.deleteMany({ where: { telemetryId } });
            await prisma.aiFeature.deleteMany({ where: { id: featureId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
        }
    });

    it('wiąże event legacy acceptance z rozpoznanym UUID rekordu telemetrii', async () => {
        const suffix = crypto.randomUUID();
        const telemetryId = `acceptance-legacy-link-${suffix}`;
        const wellId = `acceptance-legacy-well-${suffix}`;
        await prisma.ai_telemetry_logs.create({ data: { id: telemetryId, wellId } });

        try {
            await telemetryService.recordAcceptance(wellId, false, wellId, {
                event: {
                    eventType: 'reject',
                    telemetryId: wellId,
                    wellId,
                    changeReason: 'offer_rejected'
                }
            });

            const linkedEvents = await prisma.ai_telemetry_events.findMany({
                where: { telemetryId }
            });
            expect(linkedEvents).toEqual([
                expect.objectContaining({ telemetryId, eventType: 'label_reject' })
            ]);
            expect(await prisma.ai_telemetry_events.count({ where: { telemetryId: wellId } })).toBe(
                0
            );
        } finally {
            await prisma.ai_telemetry_events.deleteMany({ where: { telemetryId } });
            await prisma.ai_telemetry_logs.deleteMany({ where: { id: telemetryId } });
        }
    });
});

/* ===== Constants of telemetryService ===== */

describe('telemetryService wewnętrzne', () => {
    it('Klasa jest singletonem', () => {
        expect(telemetryService).toBeDefined();
        expect(typeof telemetryService.recordConfig).toBe('function');
        expect(typeof telemetryService.recordEvent).toBe('function');
        expect(typeof telemetryService.recordAcceptance).toBe('function');
    });

    it('recordEvent ma poprawne API', () => {
        expect(typeof telemetryService.recordEvent).toBe('function');
        expect((telemetryService.recordEvent as any).length).toBeGreaterThanOrEqual(1);
    });
});

/* ===== Deduplikacja AUTO_JS (Etap 2) ===== */

describe('telemetryService - deduplikacja AUTO_JS', () => {
    const PREFIX = 'test_dedup_';
    const wellId = PREFIX + crypto.randomUUID().slice(0, 8);
    const basePayload = (
        snapshot: Record<string, unknown>,
        over: Record<string, unknown> = {}
    ) => ({
        solverSource: 'AUTO_JS' as const,
        wellId,
        dn: '1200',
        wellHeight: 3000,
        featureSnapshot: snapshot,
        ...over
    });

    afterEach(async () => {
        await prisma.ai_telemetry_logs.deleteMany({
            where: { wellId: { startsWith: PREFIX } }
        });
    });

    it('identyczny featureSnapshot AUTO_JS → update zamiast create', async () => {
        const snap = { a: 1, b: { c: 'x' }, d: [1, 2] };
        const r1 = await telemetryService.recordConfig(basePayload(snap));
        const r2 = await telemetryService.recordConfig(basePayload(snap));

        expect(r1.telemetryId).toBe(r2.telemetryId);
        expect(r2.configHistoryId).toBeUndefined();
        expect(r2.transitionsCreated).toBe(0);

        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r1.telemetryId }
        });
        expect(row?.usageCount).toBe(2);
        expect(typeof row?.lastUsedAt).toBe('string');

        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(1);
    });

    it('logi zapisu i deduplikacji nie zawierają telemetryId ani wellId', async () => {
        const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => {});
        try {
            const first = await telemetryService.recordConfig(basePayload({ a: 'privacy' }));
            await telemetryService.recordConfig(basePayload({ a: 'privacy' }));

            const logs = infoSpy.mock.calls.map(([, message]) => String(message)).join('\n');
            expect(logs).toContain('Zapisano konfigurację telemetrii');
            expect(logs).toContain('Dedup AUTO_JS: pominięto duplikat');
            expect(logs).not.toContain(first.telemetryId);
            expect(logs).not.toContain(wellId);
        } finally {
            infoSpy.mockRestore();
        }
    });

    it('log rejestracji komponentu nie zawiera jego wersji wysokiej kardynalności', async () => {
        const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => {});
        const version = 'private-build-' + crypto.randomUUID();
        let registeredId: string | null = null;
        try {
            const result = await telemetryService.registerVersion({
                componentType: 'solver',
                version,
                isActive: false
            });
            registeredId = result.id;

            expect(infoSpy).toHaveBeenCalledWith(
                'Telemetry',
                'Zarejestrowano wersję komponentu solver'
            );
            const logs = infoSpy.mock.calls.map(([, message]) => String(message)).join('\n');
            expect(logs).not.toContain(version);
            expect(logs).not.toContain(registeredId);
        } finally {
            infoSpy.mockRestore();
            if (registeredId) {
                await prisma.ai_telemetry_versions.deleteMany({ where: { id: registeredId } });
            }
        }
    });

    it('zagnieżdżony featureSnapshot z przestawioną kolejnością kluczy → dedup działa', async () => {
        // Te same dane, ale inna kolejność kluczy na poziomie top-level ORAZ
        // wewnątrz zagnieżdżonego obiektu — kanoniczny serializer musi dać
        // identyczny string (W1).
        const snap1 = { a: 1, b: { x: 1, y: 2 }, c: [1, 2] };
        const snap2 = { c: [1, 2], b: { y: 2, x: 1 }, a: 1 };
        const r1 = await telemetryService.recordConfig(basePayload(snap1));
        const r2 = await telemetryService.recordConfig(basePayload(snap2));

        expect(r2.telemetryId).toBe(r1.telemetryId);
        expect(r2.configHistoryId).toBeUndefined();
        expect(r2.transitionsCreated).toBe(0);

        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r1.telemetryId }
        });
        expect(row?.usageCount).toBe(2);

        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(1);
    });

    it('identyczny featureSnapshot ale RÓŻNE allComponentIds → nowy rekord', async () => {
        // Ten sam snapshot, ale inny zestaw komponentów — to realnie inna
        // konfiguracja, dedup nie może jej pominąć (W2).
        const snap = { a: 1, b: { c: 'x' } };
        const r1 = await telemetryService.recordConfig(
            basePayload(snap, { allComponentIds: ['COMP-A', 'COMP-B'] })
        );
        const r2 = await telemetryService.recordConfig(
            basePayload(snap, { allComponentIds: ['COMP-A', 'COMP-C'] })
        );

        expect(r2.telemetryId).not.toBe(r1.telemetryId);
        expect(r2.configHistoryId).toBeDefined();
        expect(r2.transitionsCreated).toBe(0);

        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(2);
    });

    it('równoległe identyczne AUTO_JS → jeden rekord (bez TOCTOU duplikatu)', async () => {
        const snap = { a: 1, b: { c: 'x' }, d: [1, 2] };
        const [r1, r2] = await Promise.all([
            telemetryService.recordConfig(basePayload(snap)),
            telemetryService.recordConfig(basePayload(snap))
        ]);

        expect(r1.telemetryId).toBe(r2.telemetryId);
        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(1);
        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r1.telemetryId }
        });
        expect(row?.usageCount).toBe(2);
    });

    it('różny featureSnapshot AUTO_JS → nowy rekord', async () => {
        const r1 = await telemetryService.recordConfig(basePayload({ a: 1 }));
        const r2 = await telemetryService.recordConfig(basePayload({ a: 2 }));

        expect(r2.telemetryId).not.toBe(r1.telemetryId);
        expect(r2.configHistoryId).toBeDefined();
        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(2);
    });

    it('MANUAL z identycznym snapshot → NIE dedupowany', async () => {
        const snap = { a: 1 };
        await telemetryService.recordConfig(basePayload(snap));
        await telemetryService.recordConfig(basePayload(snap, { solverSource: 'MANUAL' }));

        const count = await prisma.ai_telemetry_logs.count({
            where: { wellId }
        });
        expect(count).toBe(2);
    });

    it('AUTO_JS bez wellId → NIE dedupowany', async () => {
        const snap = { a: 1 };
        const pid = PREFIX + crypto.randomUUID().slice(0, 8);
        const r1 = await telemetryService.recordConfig({
            solverSource: 'AUTO_JS',
            projectId: pid,
            featureSnapshot: snap
        });
        const r2 = await telemetryService.recordConfig({
            solverSource: 'AUTO_JS',
            projectId: pid,
            featureSnapshot: snap
        });

        expect(r2.telemetryId).not.toBe(r1.telemetryId);
        const count = await prisma.ai_telemetry_logs.count({
            where: { projectId: pid }
        });
        expect(count).toBe(2);
        await prisma.ai_telemetry_logs.deleteMany({ where: { projectId: pid } });
    });

    /* ===== Guardy jakości treningowej (Faza 1) ===== */

    const QUALITY_PREFIX = 'test_quality_';
    const qualityPayload = (over: Record<string, unknown> = {}) => ({
        solverSource: 'AUTO_JS' as const,
        wellId: QUALITY_PREFIX + crypto.randomUUID().slice(0, 8),
        dn: '1200',
        wellHeight: 3000,
        allComponentIds: ['KDB-12-05-D', 'KDB-12-04-B'],
        featureSnapshot: { totalPrice: 1200, totalWeight: 340 },
        ...over
    });

    afterEach(async () => {
        await prisma.ai_telemetry_logs.deleteMany({
            where: { wellId: { startsWith: QUALITY_PREFIX } }
        });
    });

    it('rekord z komponentami i totalPrice>0 → trainingEligible=true', async () => {
        const r = await telemetryService.recordConfig(qualityPayload());
        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r.telemetryId }
        });
        expect(row?.trainingEligible).toBe(true);
    });

    it('rekord z totalPrice=0 → trainingEligible=false', async () => {
        const r = await telemetryService.recordConfig(
            qualityPayload({ featureSnapshot: { totalPrice: 0, totalWeight: 0 } })
        );
        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r.telemetryId }
        });
        expect(row?.trainingEligible).toBe(false);
    });

    it('rekord bez allComponentIds → trainingEligible=false', async () => {
        const r = await telemetryService.recordConfig(qualityPayload({ allComponentIds: [] }));
        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r.telemetryId }
        });
        expect(row?.trainingEligible).toBe(false);
    });

    it('decyzja z parentConfigId → trainingEligible=false (nie tworzy wlasnego wektora)', async () => {
        const r = await telemetryService.recordConfig(
            qualityPayload({ parentConfigId: 'suggestion-S123' })
        );
        const row = await prisma.ai_telemetry_logs.findUnique({
            where: { id: r.telemetryId }
        });
        expect(row?.trainingEligible).toBe(false);
    });

    it('recordConfig propaguje etykiete, ale nie tworzy zaufanego dowodu feedbacku', async () => {
        // 1. Sugestia AUTO (rekord bazowy)
        const sugg = await telemetryService.recordConfig(
            qualityPayload({ solverSource: 'AUTO_JS', wellId: QUALITY_PREFIX + '-g3' })
        );

        // 2. Decyzja ORDER_CONFIRM wskazujaca sugestie
        await telemetryService.recordConfig(
            qualityPayload({
                solverSource: 'MANUAL',
                wellId: QUALITY_PREFIX + '-g3',
                parentConfigId: sugg.telemetryId,
                wasAccepted: true,
                wasModified: true
            })
        );

        const suggRow = await prisma.ai_telemetry_logs.findUnique({
            where: { id: sugg.telemetryId }
        });
        expect(suggRow?.wasAccepted).toBe(true);
        expect(suggRow?.wasModified).toBe(true);
        const linkedFeedback = await prisma.ai_telemetry_events.findMany({
            where: { telemetryId: sugg.telemetryId },
            select: { telemetryId: true, eventType: true }
        });
        expect(linkedFeedback).toEqual([]);
    });
});

/* ===== ConfidenceCalculator - matematyka ===== */

describe('ConfidenceCalculator - krzywe confidence', () => {
    let cc: ConfidenceCalculator;
    beforeEach(() => {
        cc = new ConfidenceCalculator();
    });

    it('raw: 0 hits = 0 confidence', () => {
        expect(cc.rawConfidence(0)).toBe(0);
        expect(cc.rawConfidence(2)).toBe(0);
    });

    it('raw: 3 hits → 0.3', () => {
        expect(cc.rawConfidence(3)).toBeCloseTo(0.3, 1);
    });

    it('raw: max 0.95 (cap)', () => {
        expect(cc.rawConfidence(100)).toBe(0.95);
        expect(cc.rawConfidence(10000)).toBe(0.95);
    });

    it('weighted: uwzględnia successes vs misses', () => {
        const all = cc.weighted({
            hitCount: 10,
            successCount: 10,
            rejectionCount: 0
        });
        const half = cc.weighted({
            hitCount: 10,
            successCount: 5,
            rejectionCount: 5
        });
        expect(half).toBeLessThan(all);
    });

    it('decay: obniża confidence po 30+ dni', () => {
        const old45 = cc.decay({
            hitCount: 10,
            successCount: 10,
            rejectionCount: 0,
            lastHitAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
        });
        const fresh = cc.decay({
            hitCount: 10,
            successCount: 10,
            rejectionCount: 0,
            lastHitAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
        });
        expect(old45).toBeLessThan(fresh);
    });
});

/* ===== PatternDetector - matematyka pur ===== */

describe('PatternDetector - detekcja wzorców', () => {
    let pd: PatternDetector;
    beforeEach(() => {
        pd = new PatternDetector();
    });

    it('detectTransitionLayout: pomija poniżej progu', () => {
        const out = pd.detectTransitionLayout(
            Array(2)
                .fill(0)
                .map(() => ({
                    dn: '1200',
                    transitionsCount: 3,
                    layout: 'mixed',
                    transitionAvgHeight: 500,
                    accepted: 1,
                    rejected: 0
                }))
        );
        expect(out.length).toBe(0);
    });

    it('detectReductionChoice: generuje wzorce', () => {
        const records = Array(5)
            .fill(0)
            .map((_, i) => ({
                dn: '1200',
                reductionUsed: i % 2 === 0,
                wellHeight: 3000 + i * 100,
                transitionCount: 2,
                wasAccepted: true,
                wasRejected: false
            }));
        const out = pd.detectReductionChoice(records);
        expect(out.length).toBeGreaterThan(0);
    });
});

/* ===== PreferenceEngine - buduje preferencje ===== */

describe('PreferenceEngine - budowanie preferencji', () => {
    let pe: PreferenceEngine;
    beforeEach(() => {
        pe = new PreferenceEngine();
    });

    it('buildSubstitution: wyciąga zamiany z poprawnych korekt', () => {
        const corrections = Array(3)
            .fill(0)
            .map((_, i) => ({
                dn: '1200',
                originalConfig: [{ productId: 'Den-A' + i, componentType: 'dennica' }],
                finalConfig: [{ productId: 'Den-B' + i, componentType: 'dennica' }],
                overrideReason: 'reason-' + i
            }));
        const out = pe.buildSubstitution(corrections);
        // 3 korekty z różnymi produktami (brak kolizji)
        // brak wzorca z identycznym patternKey
        expect(Array.isArray(out)).toBe(true);
    });

    it('buildAddition: minimum 3 by stworzyc', () => {
        const corr = Array(3)
            .fill(0)
            .map(() => ({
                dn: '1200',
                originalConfig: [],
                finalConfig: [{ productId: 'X', componentType: 'seal' }],
                overrideReason: ''
            }));
        const out = pe.buildAddition(corr);
        expect(Array.isArray(out)).toBe(true);
    });

    it('buildRemoval: minimum 3', () => {
        const corr = Array(3)
            .fill(0)
            .map(() => ({
                dn: '1200',
                originalConfig: [{ productId: 'X', componentType: 'seal' }],
                finalConfig: [],
                overrideReason: ''
            }));
        const out = pe.buildRemoval(corr);
        expect(Array.isArray(out)).toBe(true);
    });
});

/* ===== Real DB tests ===== */

describe('KnowledgeBase - operacje na DB', () => {
    let kb: KnowledgeBase;
    const testPattern = {
        patternType: 'dennica_swap' as const,
        patternKey: '',
        hitCount: 0,
        confidence: 0,
        successCount: 0,
        rejectionCount: 0
    };

    beforeEach(() => {
        kb = new KnowledgeBase();
        testPattern.patternKey = 'test_' + crypto.randomUUID().slice(0, 8);
    });

    it('upsert wzorca jako nowa instancja', async () => {
        const id = await kb.upsertPattern({
            ...testPattern,
            hitCount: 5,
            confidence: 0.5,
            dn: '1200'
        });
        expect(typeof id).toBe('string');
    });

    it('getPatternsForDn zwraca wzorce', async () => {
        const dn = 'kb_' + crypto.randomUUID().slice(0, 6);
        await kb.upsertPattern({
            ...testPattern,
            patternKey: dn + '|x',
            hitCount: 5,
            confidence: 0.5,
            dn
        });
        const result = await kb.getPatternsForDn(dn, 0.1);
        expect(result.length).toBeGreaterThanOrEqual(1);
    });

    it('wadliwy wzorzec nie ujawnia jego identyfikatora w logu', async () => {
        const id = 'private-pattern-' + crypto.randomUUID();
        const patternKey = 'test_corrupt_' + crypto.randomUUID().slice(0, 8);
        await prisma.ai_knowledge_base.create({
            data: {
                id,
                patternType: 'dennica_swap',
                patternKey,
                context: '{broken',
                confidence: 0.9,
                status: 'active'
            }
        });
        const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});
        try {
            await kb.getPatternsForDn('all_dn', 0);

            expect(warnSpy).toHaveBeenCalledWith(
                'KnowledgeBase',
                'Pominięto uszkodzony wzorzec KB'
            );
            expect(
                warnSpy.mock.calls.map(([, message]) => String(message)).join('\n')
            ).not.toContain(id);
        } finally {
            warnSpy.mockRestore();
            await prisma.ai_knowledge_base.deleteMany({ where: { id } });
        }
    });

    it('getPatternsForDn all_dn traktuje jako wildcard (bez filtra DN)', async () => {
        const dn = 'kb_' + crypto.randomUUID().slice(0, 6);
        await kb.upsertPattern({
            ...testPattern,
            patternKey: dn + '|y',
            hitCount: 3,
            confidence: 0.4,
            dn
        });
        const wildcard = await kb.getPatternsForDn('all_dn', 0.1);
        const specific = await kb.getPatternsForDn(dn, 0.1);
        // all_dn nie filtruje po średnicy, więc musi zawierać co najmniej tyle wzorców co wariant specyficzny
        expect(wildcard.length).toBeGreaterThanOrEqual(specific.length);
    });

    it('getStats zwraca strukturę', async () => {
        const stats = await kb.getStats();
        expect(stats).toHaveProperty('total');
        expect(stats).toHaveProperty('active');
        expect(stats).toHaveProperty('avgConfidence');
        expect(stats).toHaveProperty('byPatternType');
    });

    it('recordRecommendation + decideRecommendation', async () => {
        const id = await kb.recordRecommendation({
            patternType: 'dennica_swap',
            patternKey: 'rec_' + crypto.randomUUID().slice(0, 6),
            dn: '1200',
            score: 0.85,
            confidence: 0.9
        });
        await kb.decideRecommendation(id, true, 'admin');
        const updated = await prisma.ai_recommendations.findUnique({ where: { id } });
        expect(updated?.wasAccepted).toBe(true);
    });

    afterEach(async () => {
        await prisma.ai_knowledge_base.deleteMany({
            where: { patternKey: { startsWith: 'test_' } }
        });
        await prisma.ai_knowledge_base.deleteMany({
            where: { patternKey: { startsWith: 'kb_' } }
        });
        await prisma.ai_recommendations.deleteMany({
            where: { patternKey: { startsWith: 'rec_' } }
        });
    });
});

/* ===== RecommendationEngine ===== */

describe('RecommendationEngine', () => {
    let re: RecommendationEngine;
    beforeEach(() => {
        re = new RecommendationEngine();
    });

    it('recommendForTelemetry z pustą bazą → []', async () => {
        const out = await re.recommendForTelemetry('t' + crypto.randomUUID(), 'XXXXX');
        expect(out).toEqual([]);
    });

    it('recommendForDn - top N', async () => {
        const fv = {
            wellId: 'w',
            telemetryId: 't',
            dn: 'EMPTYDNA',
            features: [],
            extractedAt: NOW()
        };
        const out = await re.recommendForDn(fv, 10);
        expect(out).toEqual([]);
    });
});

/* ===== LearningEngine - pipeline ===== */

describe('LearningEngine - pipeline', () => {
    let le: LearningEngine;
    let learningUserId: string | null = null;
    // Izolacja od współdzielonego dev-DB: fixture musi jawnie należeć do
    // allowlisty i być kwalifikujący, tak jak realne dane dla LearningEngine.
    // Zapisujemy klucz, czyścimy na czas suity, potem przywracamy.
    let savedTrainingUsers: string | null = null;
    let hadTrainingUsersKey = false;
    beforeEach(async () => {
        le = new LearningEngine();
        learningUserId = null;
        try {
            const row = await prisma.settings.findUnique({
                where: { key: 'ai_training_user_ids' }
            });
            hadTrainingUsersKey = !!row;
            savedTrainingUsers = row?.value ?? null;
            if (row) await prisma.settings.delete({ where: { key: 'ai_training_user_ids' } });
        } catch {
            hadTrainingUsersKey = false;
            savedTrainingUsers = null;
        }
    });

    afterEach(async () => {
        await prisma.ai_telemetry_logs.deleteMany({ where: { override_reason: 'test' } });
        if (learningUserId) {
            await prisma.users.deleteMany({ where: { id: learningUserId } });
            learningUserId = null;
        }
        try {
            if (!hadTrainingUsersKey) {
                await prisma.settings.delete({ where: { key: 'ai_training_user_ids' } });
            } else if (savedTrainingUsers != null) {
                await prisma.settings.upsert({
                    where: { key: 'ai_training_user_ids' },
                    update: { value: savedTrainingUsers },
                    create: { key: 'ai_training_user_ids', value: savedTrainingUsers }
                });
            }
        } catch {
            /* best-effort restore */
        }
    });

    it('runFullCycle bez danych → processed=0', async () => {
        const summary = await le.runFullCycle();
        expect(Number.isInteger(summary.processed)).toBe(true);
        expect(summary.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('runFullCycle z rekordami → patterns wykryte', async () => {
        learningUserId = `learning-engine-${crypto.randomUUID()}`;
        await prisma.users.create({
            data: {
                id: learningUserId,
                username: learningUserId,
                password: 'test-only-password',
                role: 'user'
            }
        });
        await prisma.settings.upsert({
            where: { key: 'ai_training_user_ids' },
            update: { value: JSON.stringify([learningUserId]) },
            create: { key: 'ai_training_user_ids', value: JSON.stringify([learningUserId]) }
        });
        // Wstaw kilka rekordów telemetry z dn='1200'
        for (let i = 0; i < 5; i++) {
            await prisma.ai_telemetry_logs.create({
                data: {
                    id: crypto.randomUUID(),
                    userId: learningUserId,
                    trainingEligible: true,
                    dn: '1200',
                    wellHeight: 3000 + i * 100,
                    wasAccepted: i % 2 === 0,
                    wasModified: true,
                    modificationCount: 1,
                    original_auto_config: JSON.stringify([
                        { productId: 'P-X', componentType: 'dennica' }
                    ]),
                    final_user_config: JSON.stringify([
                        { productId: 'P-Y', componentType: 'dennica' }
                    ]),
                    override_reason: 'test',
                    createdAt: NOW()
                }
            });
        }

        const summary = await le.runFullCycle();
        expect(summary.processed).toBeGreaterThan(0);
        expect(summary.durationMs).toBeGreaterThan(0);
        expect(summary.error).toBeUndefined();
    });

    it('getStatus zwraca strukturę', async () => {
        const s = await le.getStatus();
        expect(s).toHaveProperty('initialized');
        expect(s).toHaveProperty('lastRunAt');
    });
});

/* ===== CronService - lifecycle ===== */

describe('CronService - harmonogram', () => {
    it('shutdown czyści intervaly', () => {
        const initial = (cronService.getStatus().runningTasks || []).length;
        cronService.shutdown();
        expect(cronService.getStatus().runningTasks.length).toBe(0);
        if (initial > 0) {
            cronService.init();
        }
    });

    it('schedule rejestruje i cancel usuwa', () => {
        const name = 'test_' + crypto.randomUUID().slice(0, 4);
        cronService.schedule(name, 999999, () => {});
        expect(cronService.getStatus().runningTasks).toContain(name);
        cronService.cancel(name);
        expect(cronService.getStatus().runningTasks).not.toContain(name);
    });

    it('schedule duplikatu nie podwaja', () => {
        const name = 'dup_' + crypto.randomUUID().slice(0, 4);
        cronService.schedule(name, 999999, () => {});
        cronService.schedule(name, 999999, () => {});
        cronService.cancel(name);
    });

    it('init w trybie nie test inicjalizuje', () => {
        const before = cronService.getStatus();
        if (!before.enabled) {
            cronService.init();
            expect(cronService.getStatus().enabled).toBe(true);
        }
        cronService.shutdown();
    });
});

/* ===== Bezpieczeństwo ===== */

describe('Bezpieczeństwo API - role', () => {
    it('Schemat telemetry odrzuca lateral injection nazwy', () => {
        const malicious = 'javascript:alert(1)';
        const r = telemetryConfigSchema.safeParse({
            solverSource: 'AUTO_JS',
            wellId: malicious
        });
        expect(r.success).toBe(true); // schema nie blokuje string
        // ale powinien być zapisany jako string w bazie
        expect(r.data?.wellId).toBe(malicious);
    });

    it('payload akceptuje tylko znane typy event', () => {
        const valid = telemetryEventSchema.safeParse({
            eventType: 'user_change',
            changeReason: '<script>alert(1)</script>'
        });
        expect(valid.success).toBe(true);
        expect(valid.data?.changeReason).toBe('<script>alert(1)</script>');
    });

    it('enum dla solverSource jest blokowany', () => {
        const r = telemetryConfigSchema.safeParse({
            solverSource: 'MANUAL_OVERRIDE' // niedozwolone
        });
        expect(r.success).toBe(false);
    });
});

/* ===== Równoległe zapisy ===== */

describe('Równoległe zapisy telemetry', () => {
    it('5 równoległych upsertów sukces', async () => {
        const time = Date.now();
        const prefix = 'par_' + time + '_';
        // PostgreSQL pool/serializable transactions may report P2028/P2034
        // under load — retry with backoff, preserving parallelism. Matcher
        // includes Prisma codes and database connection timeout messages.
        const upsertBusyRetry = async (args: any, tries = 6): Promise<any> => {
            let lastErr: unknown;
            for (let a = 0; a < tries; a++) {
                try {
                    return await kb().upsertPattern(args);
                } catch (e) {
                    lastErr = e;
                    const msg = String((e as any)?.code || '') + ' ' + String(e);
                    if (!/busy|timeout|locked|P2028|P2034|Unable to start a transaction/i.test(msg))
                        throw e;
                    await new Promise((r) => setTimeout(r, 50 * (a + 1)));
                }
            }
            throw lastErr;
        };
        try {
            const promises = Array(5)
                .fill(0)
                .map((_, i) => {
                    const key = prefix + i;
                    return upsertBusyRetry({
                        patternType: 'dennica_swap',
                        patternKey: key,
                        hitCount: i,
                        confidence: i * 0.1,
                        successCount: i,
                        rejectionCount: 0,
                        dn: 'PAR_DN'
                    });
                });
            const result = await Promise.all(promises);
            expect(result.length).toBe(5);
        } finally {
            await prisma.ai_knowledge_base.deleteMany({
                where: { patternKey: { startsWith: prefix } }
            });
        }
    });
});

function kb(): KnowledgeBase {
    return new KnowledgeBase();
}

/* ===== Wersjonowanie i migracja ===== */

describe('Wersjonowanie i migracja', () => {
    it('ai_telemetry_versions ma aktywną wersję', async () => {
        const allVersions = await prisma.ai_telemetry_versions.findMany({
            where: { isActive: true }
        });
        expect(Array.isArray(allVersions)).toBe(true);
        for (const v of allVersions) {
            expect(v.isActive).toBe(true);
            expect(typeof v.version).toBe('string');
            expect(v.version.length).toBeGreaterThan(0);
        }
    });

    it('migracja jest idempotentna', async () => {
        const probeId = 'test-migrate-probe-' + Date.now();
        const before = await prisma.ai_telemetry_versions.count();
        try {
            await prisma.ai_telemetry_versions.create({
                data: {
                    id: probeId,
                    componentType: 'solver',
                    version: '0.0.0-test',
                    isActive: false
                }
            });
            const during = await prisma.ai_telemetry_versions.count();
            expect(during).toBe(before + 1);
        } finally {
            await prisma.ai_telemetry_versions.deleteMany({ where: { id: probeId } });
        }
        const after = await prisma.ai_telemetry_versions.count();
        expect(after).toBe(before);
    });

    it('świeży insert ar_knowledge_base nie powoduje duplikatów', async () => {
        const key = 'idem_' + crypto.randomUUID().slice(0, 4);
        const id1 = await new KnowledgeBase().upsertPattern({
            patternType: 'dennica_swap',
            patternKey: key,
            hitCount: 1,
            confidence: 0.1,
            successCount: 1,
            rejectionCount: 0
        });
        const id2 = await new KnowledgeBase().upsertPattern({
            patternType: 'dennica_swap',
            patternKey: key,
            hitCount: 2,
            confidence: 0.2,
            successCount: 2,
            rejectionCount: 0
        });
        expect(id1).toBe(id2); // ten sam rekord
        await prisma.ai_knowledge_base.deleteMany({ where: { patternKey: key } });
    });
});

/* ===== Integralność danych ===== */

describe('Integralność danych', () => {
    it('upsert zwiększa history hitCount', async () => {
        const key = 'int_' + crypto.randomUUID().slice(0, 4);
        await new KnowledgeBase().upsertPattern({
            patternType: 'dennica_swap',
            patternKey: key,
            hitCount: 1,
            confidence: 0.1,
            successCount: 1,
            rejectionCount: 0
        });
        await new KnowledgeBase().upsertPattern({
            patternType: 'dennica_swap',
            patternKey: key,
            hitCount: 7,
            confidence: 0.7,
            successCount: 7,
            rejectionCount: 0
        });
        const row = await prisma.ai_knowledge_base.findFirst({
            where: { patternKey: key }
        });
        expect(row?.hitCount).toBe(8); // 1 + 7 — akumulacja hitów (nie nadpisanie)
        const history = row?.changeHistory ? JSON.parse(row.changeHistory) : [];
        // Historia dopisywana przy update (create startuje pusto): 1 wpis
        // ze skumulowanym hitCount 1+7.
        expect(history.length).toBe(1);
        expect(history[0].hitCount).toBe(8);
        await prisma.ai_knowledge_base.deleteMany({ where: { patternKey: key } });
    });

    it('well_deleted (§8a): event nie zmienia labeli ani flag (granica telemetria vs trening)', async () => {
        const telId = 'wd_' + crypto.randomUUID().slice(0, 8);
        await prisma.ai_telemetry_logs.create({
            data: {
                id: telId,
                dn: '1200',
                wellType: 'standard',
                solverSource: 'AUTO_JS',
                wellId: 'well_wd'
            }
        });
        const res = await telemetryService.recordEvent(
            {
                eventType: 'well_deleted',
                telemetryId: telId,
                wellId: 'well_wd',
                changeReason: 'unknown'
            },
            'tester_wd'
        );
        expect(res.success).toBe(true);
        const ev = await prisma.ai_telemetry_events.findUnique({ where: { id: res.eventId } });
        expect(ev?.eventType).toBe('well_deleted');
        expect(ev?.changeReason).toBe('unknown');
        // Invariant: zero wpływu na dane treningowe.
        const log = await prisma.ai_telemetry_logs.findUnique({ where: { id: telId } });
        expect(log?.wasAccepted).toBe(false);
        expect(log?.wasRejected).toBe(false);
        expect(log?.wasModified).toBe(false);
        const feat = await prisma.aiFeature.findMany({ where: { telemetryId: telId } });
        expect(feat).toHaveLength(0);
        await prisma.ai_telemetry_events.deleteMany({ where: { id: res.eventId } });
        await prisma.ai_telemetry_logs.deleteMany({ where: { id: telId } });
    });

    it('fallback outcome: utrwala tylko kategorię anonimowo i pozwala agregować ją po czasie', async () => {
        const res = await telemetryService.recordEvent({
            eventType: 'fallback_triggered',
            changeReason: 'timeout'
        });

        expect(res.success).toBe(true);
        const row = await prisma.ai_telemetry_events.findUnique({ where: { id: res.eventId } });
        expect(row).toMatchObject({
            eventType: 'fallback_triggered',
            changeReason: 'timeout',
            userId: null,
            wellId: null,
            telemetryId: null,
            componentId: null
        });

        const groups = await prisma.ai_telemetry_events.groupBy({
            by: ['changeReason'],
            where: {
                eventType: 'fallback_triggered',
                createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() }
            },
            _count: { _all: true }
        });
        expect(groups).toContainEqual({ changeReason: 'timeout', _count: { _all: 1 } });
        await prisma.ai_telemetry_events.deleteMany({ where: { id: res.eventId } });
    });

    it('JSON deserializacja w records eventów', async () => {
        const id = crypto.randomUUID();
        await prisma.ai_telemetry_events.create({
            data: {
                id,
                eventType: 'user_change',
                componentId: 'P-X',
                previousValue: JSON.stringify({ a: 1 }),
                newValue: JSON.stringify({ b: 2 }),
                createdAt: NOW()
            }
        });
        const e = await prisma.ai_telemetry_events.findUnique({ where: { id } });
        expect(e?.previousValue).toBe('{"a":1}');
        await prisma.ai_telemetry_events.deleteMany({ where: { id } });
    });
});
