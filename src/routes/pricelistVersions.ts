/**
 * F2: API wersjonowania cenników (Expand & Contract — obok starego LIVE).
 *
 * GET /?type= · POST /:type/drafts · PUT /:id · POST /:id/activate
 * POST /:id/backdate · GET /:id/diff · GET /:id/export (XLSX).
 * Admin + lock per-type + PRICELIST_WRITE_LIMITER (wzorzec priceOverrides.ts).
 */

import express from 'express';
import { z } from 'zod';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { PRICELIST_WRITE_LIMITER, READ_LIMITER } from '../middleware/rateLimiters';
import { logger } from '../utils/logger';
import {
    PRICELIST_TYPES,
    PricelistVersionError,
    activate,
    approveVersion,
    applyBackdate,
    cancelScheduledRelease,
    cennikMetaSheet,
    cloneAsDraft,
    createDraft,
    countVersionUsageBatch,
    countLubricantSnapshotUsageBatch,
    deleteVersion,
    effectiveLabel,
    getPrecoReferences,
    getVersionDiff,
    getVersionExportSheets,
    getVersionPreview,
    getVersionsSummary,
    publishDraft,
    readActiveOverrides,
    resolveActive,
    setActiveVersion,
    clearActiveOverride,
    setLabelOverride,
    updateDraft
} from '../services/pricelistVersionService';
import prisma from '../prismaClient';
import { deriveState } from '../services/pricelist/validation';
import { getVersionChecks, isChecksStale } from '../services/pricelist/checks';
import { parseIfMatch } from '../services/pricelist/writeTarget';
import { buildXlsx, type XlsxSheet } from '../utils/minimalXlsx';
import { versionExportFilename } from '../utils/exportFilenames';

const router = express.Router();

/** Etykiety osi w arkuszu `_Cennik` (nazwa pliku i tak niesie numer). */
const TYPE_LABEL: Record<string, string> = { rury: 'Rury', studnie: 'Studnie', preco: 'Preco' };

function sendVersionError(res: express.Response, err: unknown): void {
    if (err instanceof PricelistVersionError) {
        res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details === undefined ? {} : { details: err.details })
        });
        return;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('PricelistVersions', 'Błąd serwera', message);
    res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
}

function userIdOf(req: express.Request): string | undefined {
    const id = (req as express.Request & { user?: { id?: unknown } }).user?.id;
    return typeof id === 'string' ? id : undefined;
}

function isKnownType(value: unknown): value is (typeof PRICELIST_TYPES)[number] {
    return typeof value === 'string' && (PRICELIST_TYPES as readonly string[]).includes(value);
}

/** Wiersz etykiety: `label` = ręczna korekta (labelOverride) albo etykieta pochodna. */
function withLabel<T extends { version: string; labelOverride?: string | null }>(
    v: T
): T & { label: string } {
    return { ...v, label: effectiveLabel(v) };
}

/** Id wersji: tylko bezpieczny alfabet (bez echa surowego id w błędzie, plan §5). */
const versionIdParamsSchema = z.object({
    id: z
        .string()
        .min(1)
        .max(64)
        .regex(/^[A-Za-z0-9_-]+$/)
});

function parseVersionId(params: unknown): string | null {
    const parsed = versionIdParamsSchema.safeParse(params);
    return parsed.success ? parsed.data.id : null;
}

function sendInvalidId(res: express.Response): void {
    res.status(400).json({
        error: 'Nieprawidłowy identyfikator wersji',
        code: 'INVALID_ID'
    });
}

const ALIAS_SUNSET = 'Wed, 31 Mar 2027 23:59:59 GMT';

/** S2b: aliasy publish/activate/backdate wygasają na rzecz POST /:id/approve. */
function markDeprecatedAlias(res: express.Response): void {
    res.setHeader('Deprecation', 'true');
    res.setHeader('Sunset', ALIAS_SUNSET);
}

/** Lista wersji (opcjonalny filtr ?type=), najnowsze seq pierwsze. */
router.get('/', requireAuth, requireAdmin, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const { type } = req.query;
        if (type !== undefined && !isKnownType(type)) {
            res.status(422).json({
                error: 'Nieprawidłowy typ cennika (dozwolone: rury, studnie, preco)',
                code: 'INVALID_TYPE'
            });
            return;
        }
        const nowIso = new Date().toISOString();
        const versions = await prisma.pricelistVersion.findMany({
            where: type === undefined ? undefined : { type },
            orderBy: [{ type: 'asc' }, { seq: 'desc' }]
        });
        const latestByType = new Map<string, string>();
        for (const v of versions) {
            if (v.status !== 'APPROVED' || v.effectiveFrom > nowIso) continue;
            const current = latestByType.get(v.type);
            if (current === undefined || v.effectiveFrom > current) {
                latestByType.set(v.type, v.effectiveFrom);
            }
        }
        // Ile ofert/zamówień trzyma pieczątkę wersji (pod wyszarzony „Usuń" w FE).
        // F1: rury/studnie liczone batch (4 groupBy na całą listę, nie 4×N).
        // PRECO: jedna mapa referencji studni (getPrecoReferences).
        const hasPreco = versions.some((v) => v.type === 'preco');
        const offerVersionIds = versions.filter((v) => v.type !== 'preco').map((v) => v.id);
        const lubricantVersionIds = versions.filter((v) => v.type === 'lubricant').map((v) => v.id);
        const [precoRefs, usageBatch, lubricantUsage, activeOverrides] = await Promise.all([
            hasPreco ? getPrecoReferences() : Promise.resolve(null),
            countVersionUsageBatch(offerVersionIds),
            countLubricantSnapshotUsageBatch(lubricantVersionIds),
            readActiveOverrides()
        ]);
        const withUsage = versions.map((v) => ({
            ...v,
            label: effectiveLabel(v),
            usedBy:
                v.type === 'preco'
                    ? (precoRefs?.get(v.id)?.count ?? 0)
                    : v.type === 'lubricant'
                      ? (lubricantUsage.get(v.id) ?? 0)
                      : (usageBatch.get(v.id)?.total ?? 0),
            usedByKind: (v.type === 'preco'
                ? 'studnieVersions'
                : v.type === 'lubricant'
                  ? 'lubricantSnapshots'
                  : 'offers') as 'studnieVersions' | 'offers' | 'lubricantSnapshots'
        }));
        // Autor: nazwa zamiast id (kolumna Autor w panelu). Batch 1 query;
        // nie-user (auto-ensure/backfill) i usunięci zostają słownie po id.
        const authorIds = [
            ...new Set(
                withUsage
                    .map((v) => v.createdBy)
                    .filter((id): id is string => typeof id === 'string' && id.length > 0)
            )
        ];
        const authors =
            authorIds.length > 0
                ? await prisma.users.findMany({
                      where: { id: { in: authorIds } },
                      select: { id: true, username: true, firstName: true, lastName: true }
                  })
                : [];
        const authorName = new Map(
            authors.map((u) => [
                u.id,
                [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username
            ])
        );
        res.json({
            // Ręcznie ustawiony obowiązujący cennik per oś (null = wybór czasowy).
            activeOverrides,
            versions: withUsage.map((v) => ({
                ...v,
                state: deriveState(
                    v.status,
                    v.effectiveFrom,
                    new Date(nowIso),
                    latestByType.get(v.type) ?? null
                ),
                createdByName:
                    typeof v.createdBy === 'string'
                        ? (authorName.get(v.createdBy) ?? v.createdBy)
                        : null
            }))
        });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * F3: etykiety wersji na oś czasu (bez cen) — dla badge „cennik vX" w ofertach.
 * Bez requireAdmin: tylko APPROVED z effectiveFrom <= now, tylko id/version/seq/effectiveFrom.
 * Z ?ids=a,b,c (max 50): te wersje BEZ filtra statusu (też archiwalne —
 * pieczątki ofert nie kłamią „legacy"); zły format → 422.
 */
router.get('/labels', requireAuth, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const { type, ids } = req.query;
        if (type !== undefined && !isKnownType(type)) {
            res.status(422).json({
                error: 'Nieprawidłowy typ cennika (dozwolone: rury, studnie, preco)',
                code: 'INVALID_TYPE'
            });
            return;
        }
        if (ids !== undefined) {
            if (typeof ids !== 'string') {
                res.status(422).json({
                    error: 'Nieprawidłowy format ids (oczekiwano a,b,c, max 50)',
                    code: 'INVALID_IDS'
                });
                return;
            }
            const list = ids.split(',').map((s) => s.trim());
            if (list.length === 0 || list.length > 50 || list.some((s) => s.length === 0)) {
                res.status(422).json({
                    error: 'Nieprawidłowy format ids (oczekiwano a,b,c, max 50)',
                    code: 'INVALID_IDS'
                });
                return;
            }
            const versions = await prisma.pricelistVersion.findMany({
                where: {
                    ...(type === undefined ? {} : { type }),
                    ...(req.user?.role === 'admin' ? {} : { status: 'APPROVED' }),
                    id: { in: [...new Set(list)] }
                },
                select: {
                    id: true,
                    type: true,
                    seq: true,
                    version: true,
                    labelOverride: true,
                    effectiveFrom: true
                },
                orderBy: [{ type: 'asc' }, { seq: 'desc' }]
            });
            res.json({ versions: versions.map(withLabel) });
            return;
        }
        const versions = await prisma.pricelistVersion.findMany({
            where: {
                ...(type === undefined ? {} : { type }),
                status: 'APPROVED',
                effectiveFrom: { lte: new Date().toISOString() }
            },
            select: {
                id: true,
                type: true,
                seq: true,
                version: true,
                labelOverride: true,
                effectiveFrom: true
            },
            orderBy: [{ type: 'asc' }, { seq: 'desc' }]
        });
        // „Aktywny” liczy resolver (pin admina + data), nie max effectiveFrom —
        // FE bierze stąd badge oferty, żeby nie wskazywał innej wersji niż oferta.
        // Tylko id obecne na liście: FE nie może dostać wskaźnika bez etykiety
        // (wersja wchodząca w życie w tej samej ms wypada z listy).
        const types = [...new Set(versions.map((v) => v.type))].filter((t) =>
            (PRICELIST_TYPES as readonly string[]).includes(t)
        );
        const activeIds: Record<string, string | null> = {};
        await Promise.all(
            types.map(async (t) => {
                const hit = await resolveActive(t);
                activeIds[t] = hit && versions.some((v) => v.id === hit.id) ? hit.id : null;
            })
        );
        res.json({ versions: versions.map(withLabel), activeIds });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/** Skrót stanu cenników: aktywna + najbliższa przyszła APPROVED per typ. */
router.get('/summary', requireAuth, requireAdmin, READ_LIMITER, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        res.json(await getVersionsSummary());
    } catch (err) {
        sendVersionError(res, err);
    }
});

/** Nowy draft wersji (seq auto, version = v{seq} — nigdy z inputu). */
router.post(
    '/:type/drafts',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        try {
            const { type } = req.params;
            if (!isKnownType(type)) {
                res.status(422).json({
                    error: 'Nieprawidłowy typ cennika (dozwolone: rury, studnie, preco)',
                    code: 'INVALID_TYPE'
                });
                return;
            }
            const { rows, effectiveFrom, note } = req.body as {
                rows?: unknown;
                effectiveFrom?: string;
                note?: string;
            };
            const result = await createDraft(type, rows, {
                effectiveFrom,
                note,
                createdBy: userIdOf(req)
            });
            res.status(201).json({ version: result });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** Usunięcie: DRAFT zawsze; APPROVED tylko przyszła bez użycia. */
router.delete('/:id', requireAuth, requireAdmin, PRICELIST_WRITE_LIMITER, async (req, res) => {
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        const result = await deleteVersion(id, { userId: userIdOf(req) });
        res.json(result);
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * Kształt body PUT: tylko typy (rows dowolne, note string). Domenę
 * (trim/max 500/NO_CHANGES/zod wierszy per typ) zostawia serwisowi
 * (updateDraft → 422) — bez dublowania błędów 400/422.
 */
const updateDraftBodySchema = z.object({
    rows: z.unknown().optional(),
    note: z.string().optional()
});

/**
 * Edycja wersji (tylko DRAFT): podmiana wierszy
 * i/lub noty. rows undefined = bez podmiany wierszy (sama nota dozwolona);
 * note undefined = nota bez zmian, pusty string czyści notę. Brak obu → 422.
 * Labelka version niemutowalna (nigdy z inputu).
 */
router.put('/:id', requireAuth, requireAdmin, PRICELIST_WRITE_LIMITER, async (req, res) => {
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        const bodyParsed = updateDraftBodySchema.safeParse(req.body ?? {});
        if (!bodyParsed.success) {
            res.status(400).json({
                error: 'Nieprawidłowe dane edycji wersji (rows dowolne, note musi być tekstem)',
                code: 'INVALID_BODY'
            });
            return;
        }
        const version = await updateDraft(id, bodyParsed.data.rows, bodyParsed.data.note, {
            userId: userIdOf(req),
            expectedSha: parseIfMatch(req.get('If-Match'))
        });
        res.json({ version });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * Kształt body korekty etykiety: `label` tekst albo null (null/pusty = powrót
 * do etykiety pochodnej). Długość i znaki waliduje serwis (422).
 */
const labelOverrideBodySchema = z.object({
    label: z.string().max(200).nullable()
});

/**
 * Ręczna korekta etykiety wersji (admin, w UI jawne ostrzeżenie).
 * Nie zmienia seq, effectiveFrom, cen ani pieczątek ofert (te trzymają id);
 * `label: null` przywraca etykietę pochodną. Każda zmiana trafia do audytu.
 */
router.patch('/:id/label', requireAuth, requireAdmin, PRICELIST_WRITE_LIMITER, async (req, res) => {
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        const bodyParsed = labelOverrideBodySchema.safeParse(req.body ?? {});
        if (!bodyParsed.success) {
            res.status(400).json({
                error: 'Nieprawidłowe dane korekty etykiety (label: tekst albo null)',
                code: 'INVALID_BODY'
            });
            return;
        }
        const version = await setLabelOverride(id, bodyParsed.data.label, {
            userId: userIdOf(req)
        });
        res.json({ version, label: effectiveLabel(version) });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * Publikacja roboczej (DRAFT → APPROVED; stan SCHEDULED/ACTIVE z daty).
 * Domyka lukę klonów: DRAFT nie aktywuje się bezpośrednio.
 */
router.post(
    '/:id/publish',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        markDeprecatedAlias(res);
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const version = await publishDraft(id, { userId: userIdOf(req) });
            res.json({ version });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

const isoDateString = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Oczekiwano daty ISO'
});

const approveBodySchema = z.object({
    effectiveFrom: isoDateString.optional(),
    note: z.string().optional(),
    checksCheckedAt: isoDateString.optional()
});

/**
 * S2b: docelowa publikacja. effectiveFrom domyślnie z wersji; nota jest
 * opcjonalna również dla daty z przeszłości. Checks doradcze:
 * edycja po ich policzeniu daje checksStale=true, nie blokuje (200).
 */
router.post(
    '/:id/approve',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const parsed = approveBodySchema.safeParse(req.body ?? {});
            if (!parsed.success) {
                res.status(400).json({
                    error: 'Nieprawidłowe dane publikacji (daty ISO, note tekstem)',
                    code: 'INVALID_BODY'
                });
                return;
            }
            const { effectiveFrom, note, checksCheckedAt } = parsed.data;
            const version = await approveVersion(id, {
                userId: userIdOf(req),
                effectiveFrom,
                note
            });
            const checkedAtIso =
                checksCheckedAt === undefined ? undefined : new Date(checksCheckedAt).toISOString();
            let checksStale = false;
            if (checkedAtIso !== undefined) {
                try {
                    checksStale = await isChecksStale(id, checkedAtIso);
                } catch (err) {
                    const message = err instanceof Error ? err.message : 'Unknown error';
                    logger.warn(
                        'PricelistVersions',
                        'Nie udało się sprawdzić checksStale',
                        message
                    );
                    checksStale = true;
                }
            }
            res.json({ version, checksStale });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/**
 * Anulowanie zaplanowanego wdrożenia: APPROVED z przyszłą datą → DRAFT.
 * Wersja nie wejdzie na oś czasu; wraca do edycji jako szkic.
 */
router.post(
    '/:id/cancel-schedule',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const version = await cancelScheduledRelease(id, { userId: userIdOf(req) });
            res.json({ version });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** Kanoniczna zmiana obowiązującego cennika: nowe oferty biorą ceny z tej wersji. */
router.post('/:id/active', requireAuth, requireAdmin, PRICELIST_WRITE_LIMITER, async (req, res) => {
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        const version = await setActiveVersion(id, { userId: userIdOf(req) });
        res.json({ version });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/** Powrót do wyboru czasowego (najnowsza opublikowana wersja obowiązuje). */
router.post(
    '/active/reset',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        try {
            const { type } = (req.body ?? {}) as { type?: unknown };
            if (!isKnownType(type)) {
                res.status(422).json({
                    error: 'Nieprawidłowy typ cennika (dozwolone: rury, studnie, preco)',
                    code: 'INVALID_TYPE'
                });
                return;
            }
            const out = await clearActiveOverride(type, { userId: userIdOf(req) });
            res.json(out);
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** Alias aktywacji (due, data <= now); opcjonalna nota → audyt APPROVE. */
router.post(
    '/:id/activate',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        markDeprecatedAlias(res);
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const { note } = (req.body ?? {}) as { note?: unknown };
            const version = await activate(id, { userId: userIdOf(req), note });
            res.json({ version });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** Alias backdate: nota ≥ 10 znaków; kolizja (type, effectiveFrom) → 409. */
router.post(
    '/:id/backdate',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        markDeprecatedAlias(res);
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const { note } = req.body as { note?: unknown };
            const version = await applyBackdate(id, note, {
                userId: userIdOf(req)
            });
            res.json({ version });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** Faza B: rollback — kopia wierszy dowolnej wersji → nowy DRAFT (seq auto). */
router.post(
    '/:id/clone-draft',
    requireAuth,
    requireAdmin,
    PRICELIST_WRITE_LIMITER,
    async (req, res) => {
        try {
            const id = parseVersionId(req.params);
            if (!id) {
                sendInvalidId(res);
                return;
            }
            const version = await cloneAsDraft(id, { userId: userIdOf(req) });
            res.status(201).json({ version });
        } catch (err) {
            sendVersionError(res, err);
        }
    }
);

/** S2a: cron usunięty — stary endpoint zostaje jako jawne 410 Gone. */
router.post('/activate-due', requireAuth, requireAdmin, PRICELIST_WRITE_LIMITER, (_req, res) => {
    res.status(410).json({
        error: 'Automatyczna aktywacja została usunięta — użyj /publish lub /approve',
        code: 'GONE'
    });
});

/** S1b: read-only checks wersji (advisory, bez CTA). */
router.get('/:id/checks', requireAuth, requireAdmin, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        res.json(await getVersionChecks(id));
    } catch (err) {
        sendVersionError(res, err);
    }
});

/** Id wersji: tylko bezpieczny alfabet (bez echa surowego id w błędzie). */
router.get('/:id/preview', requireAuth, requireAdmin, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        res.json(await getVersionPreview(id));
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * Diff wersji: bez `against` → seq-1 (legacy), z `against` → dowolna wersja
 * tego samego typu. Zły/niejednoznaczny `against` → 400 bez echa wejścia.
 */
router.get('/:id/diff', requireAuth, requireAdmin, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        let againstId: string | undefined;
        if (req.query.against !== undefined) {
            const parsedAgainst = versionIdParamsSchema.shape.id.safeParse(req.query.against);
            if (!parsedAgainst.success) {
                res.status(400).json({
                    error: 'Nieprawidłowy identyfikator wersji bazowej',
                    code: 'INVALID_QUERY'
                });
                return;
            }
            againstId = parsedAgainst.data;
        }
        if (againstId === id) {
            res.status(400).json({
                error: 'Wersja bazowa porównania musi być inna niż porównywana',
                code: 'INVALID_QUERY'
            });
            return;
        }
        res.json(await getVersionDiff(id, againstId));
    } catch (err) {
        sendVersionError(res, err);
    }
});

/**
 * GET /:id/rows — wiersze wersji w kształcie LIVE (te same arkusze co eksport).
 * Bez requireAdmin: oferta każdego użytkownika liczy z wersji swojej pieczątki,
 * więc odczyt cen musi być dostępny bez uprawnień edycji. Tylko wersja
 * zatwierdzona i już obowiązująca — szkic ani data z przyszłości nigdy nie
 * trafiają do oferty.
 */
router.get('/:id/rows', requireAuth, READ_LIMITER, async (req, res) => {
    const id = parseVersionId(req.params);
    if (!id) {
        sendInvalidId(res);
        return;
    }
    try {
        const { version, sheets, precoIncluded, precoSource, precoVersion } =
            await getVersionExportSheets(id);
        const effectiveFrom = version.effectiveFrom
            ? new Date(version.effectiveFrom).getTime()
            : NaN;
        if (
            version.status !== 'APPROVED' ||
            !Number.isFinite(effectiveFrom) ||
            effectiveFrom > Date.now()
        ) {
            res.status(409).json({
                error: 'Wersja nie obowiązuje — oferta liczy tylko z zatwierdzonego cennika',
                code: 'VERSION_NOT_EFFECTIVE'
            });
            return;
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json({
            version: {
                id: version.id,
                type: version.type,
                version: version.version,
                seq: version.seq,
                effectiveFrom: version.effectiveFrom,
                status: version.status,
                pehdPricePerM2:
                    version.pehdPricePerM2 === null ? null : Number(version.pehdPricePerM2)
            },
            sheets,
            precoIncluded,
            precoSource,
            precoVersion
        });
    } catch (err) {
        sendVersionError(res, err);
    }
});

/** Eksport wersji do XLSX — shape 1:1 z eksportem LIVE (studnie + PRECO same-seq jak F1). */
router.get('/:id/export', requireAuth, requireAdmin, READ_LIMITER, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const id = parseVersionId(req.params);
        if (!id) {
            sendInvalidId(res);
            return;
        }
        const {
            version,
            sheets: live,
            precoIncluded,
            precoSource,
            precoVersion
        } = await getVersionExportSheets(id);
        if (!isKnownType(version.type)) {
            res.status(422).json({ error: 'Wersja ma nieznany typ', code: 'INVALID_TYPE' });
            return;
        }
        // Flaga dla UI: studnie bez PRECO same-seq eksportują same studnie (ciche
        // pominięcie zamienione na toast po stronie FE).
        res.setHeader('X-Preco-Included', precoIncluded ? '1' : '0');
        res.setHeader('X-Preco-Source', precoSource);
        if (version.type === 'studnie' && version.pehdPricePerM2 !== null) {
            res.setHeader('X-Pricelist-Pehd-Price-M2', String(version.pehdPricePerM2));
        }
        const sheets: XlsxSheet[] = Object.entries(live).map(([name, rows]) => {
            const headers = rows.length > 0 ? Object.keys(rows[0]) : ['id'];
            return {
                name,
                headers,
                rows: rows.map((row) =>
                    headers.map((h) => {
                        const value = row[h];
                        return version.type === 'lubricant' &&
                            value !== null &&
                            typeof value === 'object'
                            ? JSON.stringify(value)
                            : toCell(value);
                    })
                )
            };
        });
        const xlsx = await buildXlsx([
            ...(sheets.length > 0 ? sheets : [{ name: 'Cennik', headers: ['id'], rows: [] }]),
            // Numer wersji także w pliku (importer pomija arkusze techniczne `_*`).
            cennikMetaSheet(
                TYPE_LABEL[version.type] || version.type,
                version.version,
                precoSource === 'ACTIVE_FALLBACK' && precoVersion
                    ? { version: precoVersion.version, seq: precoVersion.seq }
                    : null
            )
        ]);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${versionExportFilename(version.type, version.version)}"`
        );
        res.send(xlsx);
    } catch (err) {
        sendVersionError(res, err);
    }
});

function toCell(value: unknown): string | number | boolean | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return value;
    }
    return String(value);
}

export default router;
