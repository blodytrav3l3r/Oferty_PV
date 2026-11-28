import express from 'express';
import prisma from '../prismaClient';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import crypto from 'crypto';
import { logger } from '../utils/logger';
import { validateData } from '../validators/authSchema';
import { WRITE_LIMITER } from '../middleware/rateLimiters';
import { telemetryOverrideSchema, draftFailureSchema } from '../validators/offerSchemas';
import { recordDraftFailure } from '../utils/metrics';

const router = express.Router();

// POST /api/telemetry/override
router.post(
    '/override',
    requireAuth,
    WRITE_LIMITER,
    validateData(telemetryOverrideSchema),
    async (req, res) => {
        const authReq = req as AuthenticatedRequest;
        try {
            const { originalConfig, finalConfig, overrideReason } = req.body;
            const userId = authReq.user?.id;

            const id = crypto.randomUUID();
            const createdAt = new Date().toISOString();

            await prisma.$transaction(async (tx) => {
                await tx.ai_telemetry_logs.create({
                    data: {
                        id,
                        userId: userId || '',
                        original_auto_config: JSON.stringify(originalConfig),
                        final_user_config: JSON.stringify(finalConfig),
                        override_reason: overrideReason,
                        wasModified: true,
                        createdAt
                    }
                });
                await tx.ai_telemetry_events.create({
                    data: {
                        id: crypto.randomUUID(),
                        telemetryId: id,
                        eventType: 'modify',
                        userId: userId ?? null,
                        wellId: null,
                        componentId: null,
                        previousValue: null,
                        newValue: null,
                        changeReason: 'telemetry_override',
                        msSinceConfig: null,
                        orderInSession: null,
                        sequenceNo: 0,
                        createdAt
                    }
                });
            });

            return res.json({ success: true, id });
        } catch (e: unknown) {
            logger.error('Telemetry', 'Błąd zapisu', e);
            return res.status(500).json({ error: 'Wewnętrzny błąd telemetryczny' });
        }
    }
);

// POST /api/telemetry/draft-failure — L1: nieudany zapis draftu (bez treści dokumentu)
router.post(
    '/draft-failure',
    requireAuth,
    WRITE_LIMITER,
    validateData(draftFailureSchema),
    (req, res) => {
        const reason = String(req.body.reason);
        recordDraftFailure(reason);
        logger.warn('Draft', `Nieudany zapis draftu: ${reason}`);
        return res.json({ success: true });
    }
);

// GET /api/telemetry/logs (Tylko administrator)
router.get('/logs', requireAuth, WRITE_LIMITER, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.role !== 'admin') {
        return res.status(403).json({ error: 'Brak uprawnień' });
    }

    prisma.ai_telemetry_logs
        .findMany({
            orderBy: { createdAt: 'desc' },
            take: 100
        })
        .then((logs) => {
            // Deserializacja JSON dla widoku administratora
            logs.forEach((l: Record<string, unknown>) => {
                try {
                    const orig = l.original_auto_config;
                    const final = l.final_user_config;
                    if (typeof orig === 'string') {
                        l.original_auto_config = JSON.parse(orig);
                    }
                    if (typeof final === 'string') {
                        l.final_user_config = JSON.parse(final);
                    }
                } catch (_e) {
                    logger.warn('Telemetry', 'Pominięto niepoprawny JSON konfiguracji telemetrii');
                }
            });

            return res.json(logs);
        })
        .catch((e) => {
            logger.error(
                'Telemetry',
                'Błąd odczytu logów telemetrii',
                e instanceof Error ? e.message : e
            );
            return res.status(500).json({ error: 'Błąd bazy' });
        });
});

export default router;
