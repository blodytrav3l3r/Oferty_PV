import express from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { PRICELIST_WRITE_LIMITER, READ_LIMITER } from '../middleware/rateLimiters';
import { pricelistLock } from '../middleware/writeLock';
import { getSeedLubricantConfig } from '../services/pricelist/seedData';
import {
    getEditorPricing,
    parseIfMatch,
    parseVersionIdHeader,
    saveRowsToDraft
} from '../services/pricelist/writeTarget';
import { lubricantPricelistSchema } from '../validators/lubricantSchemas';
import { validateData } from '../validators/authSchema';
import { resolveActive } from '../services/pricelistVersionService';
import { pricingFromVersion } from '../services/pricelist/usage';
import { calculateLubricant } from '../services/lubricant/calculate';
import { splitLubricantConnections } from '../services/lubricant/policy';
import { resolveSealTypeId } from '../services/lubricant/sealTypes';
import prisma from '../prismaClient';

const router = express.Router();
const requestSchema = z.object({ data: lubricantPricelistSchema }).strict();
const calculateSchema = z
    .object({
        connections: z
            .array(
                z
                    .object({
                        dn: z.union([
                            z.number().finite().positive(),
                            z.string().regex(/^\d+(?:\/\d+)?$/)
                        ]),
                        connections: z.number().finite().nonnegative(),
                        sealTypeId: z.string().min(1).nullable().optional()
                    })
                    .strict()
            )
            .max(2000),
        manualQuantityKg: z.number().finite().nonnegative().optional(),
        versionId: z
            .string()
            .regex(/^[A-Za-z0-9_-]{1,64}$/)
            .optional(),
        adminApproval: z.boolean().default(false)
    })
    .strict();

function resolveSealTypes(products: unknown, configured: Record<string, boolean>) {
    const ids = Array.isArray(products)
        ? [
              ...new Set(
                  products.flatMap((product) => {
                      if (!product || typeof product !== 'object') return [];
                      const row = product as Record<string, unknown>;
                      const sealTypeId = resolveSealTypeId(row);
                      return sealTypeId ? [sealTypeId] : [];
                  })
              )
          ].sort()
        : [];
    return {
        availableSealTypes: ids,
        qualifyingSealTypes: Object.fromEntries(
            ids.map((id) => [
                id,
                id.trim().toLowerCase() === 'brak' ? false : (configured[id] ?? true)
            ])
        )
    };
}

router.post(
    '/calculate',
    requireAuth,
    READ_LIMITER,
    validateData(calculateSchema),
    async (req, res, next) => {
        try {
            const selected = req.body.versionId
                ? await prisma.pricelistVersion.findUnique({
                      where: { id: req.body.versionId },
                      select: { id: true, type: true, status: true, version: true, sha256: true }
                  })
                : await resolveActive('lubricant');
            if (!selected || selected.type !== 'lubricant' || selected.status !== 'APPROVED') {
                res.status(409).json({
                    error: 'Brak aktywnego cennika środka poślizgowego',
                    code: 'NO_ACTIVE_VERSION'
                });
                return;
            }
            const pricing = await pricingFromVersion('lubricant', selected);
            const config = lubricantPricelistSchema.parse(pricing.data);
            const { counted: countedConnections, excluded: excludedConnections } =
                splitLubricantConnections(req.body.connections, config.qualifyingSealTypes);
            const calculation = calculateLubricant(
                countedConnections.map(({ dn, connections }) => ({ dn, connections })),
                { manualQuantityKg: req.body.manualQuantityKg },
                config
            );
            const userIsAdmin = req.user?.role === 'admin';
            if (calculation.adminApprovalRequired && !userIsAdmin) {
                res.status(403).json({
                    error: 'Interpolowana lub ekstrapolowana stawka wymaga zatwierdzenia administratora',
                    code: 'ADMIN_APPROVAL_REQUIRED',
                    version: {
                        id: selected.id,
                        version: selected.version,
                        sha256: selected.sha256
                    },
                    productIndex: config.productIndex,
                    countedConnections,
                    excludedConnections
                });
                return;
            }
            if (calculation.adminApprovalRequired && !req.body.adminApproval) {
                res.status(409).json({
                    error: 'Potwierdź użycie interpolowanej lub ekstrapolowanej stawki',
                    code: 'ADMIN_APPROVAL_REQUIRED',
                    version: {
                        id: selected.id,
                        version: selected.version,
                        sha256: selected.sha256
                    },
                    productIndex: config.productIndex,
                    countedConnections,
                    excludedConnections,
                    calculation
                });
                return;
            }
            const result = {
                ...calculation,
                adminApproved: calculation.adminApprovalRequired && userIsAdmin
            };
            res.json({
                version: { id: selected.id, version: selected.version, sha256: selected.sha256 },
                productIndex: config.productIndex,
                connections: req.body.connections,
                countedConnections,
                excludedConnections,
                calculation: result
            });
        } catch (error) {
            next(error);
        }
    }
);

router.get('/', requireAuth, async (_req, res, next) => {
    try {
        const [editor, studnie] = await Promise.all([
            getEditorPricing('lubricant'),
            getEditorPricing('studnie')
        ]);
        const config = lubricantPricelistSchema.parse(editor.data ?? getSeedLubricantConfig());
        res.setHeader('X-Pricelist-Write-Target', editor.fallback ? 'seed' : 'draft');
        res.json({ data: config, ...resolveSealTypes(studnie.data, config.qualifyingSealTypes) });
    } catch (error) {
        next(error);
    }
});

router.get('/default', requireAuth, async (_req, res, next) => {
    try {
        const config = getSeedLubricantConfig();
        const studnie = await getEditorPricing('studnie');
        res.json({ data: config, ...resolveSealTypes(studnie.data, config.qualifyingSealTypes) });
    } catch (error) {
        next(error);
    }
});

router.put(
    '/',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    validateData(requestSchema),
    async (req, res, next) => {
        try {
            const config = lubricantPricelistSchema.parse(req.body.data);
            const versionId = parseVersionIdHeader(req.get('X-Pricelist-Version-Id'));
            const result = await pricelistLock.runWithLock(() =>
                saveRowsToDraft(
                    'lubricant',
                    config,
                    req.user?.id,
                    parseIfMatch(req.get('If-Match')),
                    versionId ?? undefined
                )
            );
            if (!result.acquired) {
                res.status(429).json({ error: 'Zapis w toku, spróbuj ponownie za chwilę' });
                return;
            }
            const studnie = await getEditorPricing('studnie');
            res.json({
                ok: true,
                target: versionId ? 'version' : 'draft',
                versionId: result.value.id,
                sha256: result.value.sha256,
                ...resolveSealTypes(studnie.data, config.qualifyingSealTypes)
            });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
