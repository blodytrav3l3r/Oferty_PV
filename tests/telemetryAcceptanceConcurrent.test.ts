/**
 * D-FIX-3: acceptance-full idempotentne przy współbieżności.
 * Granica mocka: prismaClient (in-memory mini-DB z wierną semantyką
 * updateMany-where, w tym `wasAccepted: { not }`), auth/ownership/limitery.
 * Service + route REALNE. Dowodzi kontraktu, nie obecności wywołania:
 * równoległy double-POST = 1× increment + 1× wiersz MANUAL.
 */
import request from 'supertest';
import express from 'express';

type LogRow = Record<string, any>;
type EventRow = Record<string, any>;

const logs: LogRow[] = [];
const events: EventRow[] = [];
let failNextTransaction = false;

function matchWhere(row: LogRow, where: any): boolean {
    if (!where) return true;
    if (where.OR && !(where.OR as any[]).some((condition) => matchWhere(row, condition)))
        return false;
    if (where.id !== undefined) {
        if (where.id.in && !where.id.in.includes(row.id)) return false;
        if (!where.id.in && row.id !== where.id) return false;
    }
    if (where.wellId !== undefined) {
        if (where.wellId.in && !where.wellId.in.includes(row.wellId)) return false;
        if (!where.wellId.in && row.wellId !== where.wellId) return false;
    }
    if (where.offerId !== undefined && row.offerId !== where.offerId) return false;
    if (where.solverSource !== undefined && row.solverSource !== where.solverSource) return false;
    const notAcc = where.wasAccepted?.not;
    if (notAcc !== undefined && row.wasAccepted === notAcc) return false;
    const notRejected = where.wasRejected?.not;
    if (notRejected !== undefined && row.wasRejected === notRejected) return false;
    return true;
}

function applyData(row: LogRow, data: any): void {
    for (const [k, v] of Object.entries(data)) {
        if (v !== null && typeof v === 'object' && 'increment' in (v as any)) {
            row[k] = (row[k] ?? 0) + (v as any).increment;
        } else {
            row[k] = v;
        }
    }
}

jest.mock('../src/middleware/auth', () => ({
    requireAuth: (req: any, _res: any, next: any) => {
        req.user = { id: 'u1', username: 'admin', role: 'admin', subUsers: [] };
        next();
    }
}));

jest.mock('../src/middleware/rateLimiters', () => ({
    READ_LIMITER: (_req: any, _res: any, next: any) => next(),
    TELEMETRY_WRITE_LIMITER: (_req: any, _res: any, next: any) => next()
}));

jest.mock('../src/utils/telemetryOwnership', () => ({
    assertOfferReadable: jest.fn(async () => true),
    assertTelemetryIdWritable: jest.fn(async () => true)
}));

jest.mock('../src/services/ml/FeatureExtractor', () => ({
    featureExtractor: { updateLabelByTelemetry: jest.fn(async () => undefined) },
    deriveLabelFromFlags: jest.fn(() => 'ACCEPTED')
}));

jest.mock('../src/prismaClient', () => ({
    __esModule: true,
    default: {
        ai_telemetry_logs: {
            create: jest.fn(async ({ data }: any) => {
                logs.push({ usageCount: 1, wasAccepted: false, wasRejected: false, ...data });
                return data;
            }),
            createMany: jest.fn(async ({ data }: any) => {
                logs.push(
                    ...data.map((row: any) => ({
                        usageCount: 1,
                        wasAccepted: false,
                        wasRejected: false,
                        ...row
                    }))
                );
                return { count: data.length };
            }),
            findFirst: jest.fn(async ({ where, orderBy }: any) => {
                const rows = logs.filter((r) => matchWhere(r, where));
                if (orderBy?.createdAt === 'desc')
                    rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
                const hit = rows[0];
                return hit ? { id: hit.id, offerId: hit.offerId ?? null } : null;
            }),
            findMany: jest.fn(async ({ where }: any) => logs.filter((r) => matchWhere(r, where))),
            update: jest.fn(async ({ where, data }: any) => {
                const row = logs.find((r) => matchWhere(r, where));
                if (!row) throw new Error('P2025');
                applyData(row, data);
                return row;
            }),
            updateMany: jest.fn(async ({ where, data }: any) => {
                let n = 0;
                for (const row of logs) {
                    if (!matchWhere(row, where)) continue;
                    applyData(row, data);
                    n++;
                }
                return { count: n };
            })
        },
        ai_telemetry_events: {
            create: jest.fn(async ({ data }: any) => {
                events.push({ ...data });
                return data;
            })
        },
        ai_config_history: { create: jest.fn(async ({ data }: any) => data) },
        ai_transition_snapshots: { createMany: jest.fn(async () => ({ count: 0 })) },
        $transaction: jest.fn(async (fn: any) => {
            if (failNextTransaction) {
                failNextTransaction = false;
                throw new Error('synthetic telemetry transaction failure');
            }
            if (typeof fn === 'function') {
                const tx = {
                    ai_telemetry_logs: {
                        findFirst: jest.fn(async ({ where }: any) => {
                            const row = logs.find((entry) => matchWhere(entry, where));
                            return row ? { id: row.id, offerId: row.offerId ?? null } : null;
                        }),
                        updateMany: jest.fn(async ({ where, data }: any) => {
                            let count = 0;
                            for (const row of logs) {
                                if (!matchWhere(row, where)) continue;
                                applyData(row, data);
                                count++;
                            }
                            return { count };
                        }),
                        create: jest.fn(async ({ data }: any) => {
                            logs.push({
                                usageCount: 1,
                                wasAccepted: false,
                                wasRejected: false,
                                ...data
                            });
                            return data;
                        }),
                        createMany: jest.fn(async ({ data }: any) => {
                            logs.push(
                                ...data.map((row: any) => ({
                                    usageCount: 1,
                                    wasAccepted: false,
                                    wasRejected: false,
                                    ...row
                                }))
                            );
                            return { count: data.length };
                        })
                    },
                    ai_config_history: {
                        create: jest.fn(async ({ data }: any) => data),
                        createMany: jest.fn(async () => ({ count: 0 }))
                    },
                    ai_transition_snapshots: {
                        createMany: jest.fn(async () => ({ count: 0 }))
                    },
                    aiFeature: { updateMany: jest.fn(async () => ({ count: 1 })) },
                    ai_telemetry_events: {
                        create: jest.fn(async ({ data }: any) => {
                            events.push({ ...data });
                            return data;
                        }),
                        createMany: jest.fn(async ({ data }: any) => {
                            events.push(...data.map((row: any) => ({ ...row })));
                            return { count: data.length };
                        })
                    }
                };
                return fn(tx);
            }
            return [];
        })
    }
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const telemetryRouter = require('../src/routes/telemetryAi').default;
import { telemetryService } from '../src/services/telemetry';

function buildApp(): express.Application {
    const app = express();
    app.use(express.json());
    app.use('/api/telemetry', telemetryRouter);
    return app;
}

const ACCEPT_PAYLOAD = {
    telemetryId: 'no-such-id',
    accepted: true,
    offerId: 'o1',
    wellId: 'w2',
    warehouse: 'KLB',
    configSnapshot: { dn: '1000' }
};

describe('D-FIX-3 acceptance idempotentne', () => {
    let app: express.Application;
    beforeEach(() => {
        logs.length = 0;
        events.length = 0;
        failNextTransaction = false;
        jest.clearAllMocks();
        app = buildApp();
    });

    test('powtórzony accept nie inkrementuje (poziom DB, niezależny od locka)', async () => {
        logs.push({
            id: 't1',
            wellId: 'w1',
            wasAccepted: false,
            usageCount: 0,
            createdAt: '2026-01-01'
        });
        await telemetryService.recordAcceptance('t1', true, 'w1');
        await telemetryService.recordAcceptance('t1', true, 'w1');
        const row = logs.find((r) => r.id === 't1')!;
        expect(row.wasAccepted).toBe(true);
        // BEZ fixa: 2 (każdy updateMany inkrementował). Z fixem: 1.
        expect(row.usageCount).toBe(1);
    });

    test('legalna zmiana stanu nadal liczy (accept -> reject -> accept)', async () => {
        logs.push({
            id: 't1',
            wellId: 'w1',
            wasAccepted: false,
            usageCount: 0,
            createdAt: '2026-01-01'
        });
        await telemetryService.recordAcceptance('t1', true, 'w1');
        await telemetryService.recordAcceptance('t1', false, 'w1');
        await telemetryService.recordAcceptance('t1', true, 'w1');
        expect(logs.find((r) => r.id === 't1')!.usageCount).toBe(3);
    });

    test('pierwsze odrzucenie zapisuje wasRejected mimo domyślnego wasAccepted=false', async () => {
        logs.push({
            id: 't1',
            wellId: 'w1',
            wasAccepted: false,
            wasRejected: false,
            usageCount: 0,
            createdAt: '2026-01-01'
        });

        await telemetryService.recordAcceptance('t1', false, 'w1');

        expect(logs.find((r) => r.id === 't1')).toEqual(
            expect.objectContaining({ wasAccepted: false, wasRejected: true, usageCount: 1 })
        );
    });

    test('błąd zapisu telemetry nie przerywa acceptance i nie utrwala częściowej etykiety', async () => {
        logs.push({
            id: 't-failed-telemetry',
            wellId: 'w-failed-telemetry',
            wasAccepted: false,
            wasRejected: false,
            usageCount: 0,
            createdAt: '2026-01-01'
        });
        failNextTransaction = true;

        await expect(
            telemetryService.recordAcceptance('t-failed-telemetry', true, 'w-failed-telemetry', {
                event: {
                    eventType: 'accept',
                    telemetryId: 't-failed-telemetry',
                    wellId: 'w-failed-telemetry'
                }
            })
        ).resolves.toBeUndefined();

        expect(logs.find((row) => row.id === 't-failed-telemetry')).toEqual(
            expect.objectContaining({ wasAccepted: false, wasRejected: false, usageCount: 0 })
        );
        expect(events).toHaveLength(0);
    });

    test('akceptacja wiąże istniejącą telemetrię z ofertą, jeśli nie miała powiązania', async () => {
        logs.push({
            id: 't-linked',
            wellId: 'w-linked',
            offerId: null,
            wasAccepted: false,
            wasRejected: false,
            usageCount: 0,
            createdAt: '2026-01-01'
        });

        await telemetryService.recordAcceptance('t-linked', true, 'w-linked', {
            event: { eventType: 'accept', telemetryId: 't-linked', wellId: 'w-linked' },
            userId: 'u1',
            offerId: 'o1'
        });

        expect(logs.find((row) => row.id === 't-linked')).toEqual(
            expect.objectContaining({ offerId: 'o1', wasAccepted: true })
        );
    });

    test('acceptance-batch wiąże istniejący rekord i nie nadpisuje innej oferty', async () => {
        logs.push(
            {
                id: 'batch-unlinked',
                wellId: 'w-batch-unlinked',
                offerId: null,
                wasAccepted: false,
                wasRejected: false,
                usageCount: 0,
                createdAt: '2026-01-01'
            },
            {
                id: 'batch-linked',
                wellId: 'w-batch-linked',
                offerId: 'other-offer',
                wasAccepted: false,
                wasRejected: false,
                usageCount: 0,
                createdAt: '2026-01-01'
            }
        );

        const response = await request(app)
            .post('/api/telemetry/ai/acceptance-batch')
            .send({
                items: [
                    {
                        telemetryId: 'batch-unlinked',
                        accepted: true,
                        offerId: 'current-offer',
                        wellId: 'w-batch-unlinked'
                    },
                    {
                        telemetryId: 'batch-linked',
                        accepted: true,
                        offerId: 'current-offer',
                        wellId: 'w-batch-linked'
                    }
                ]
            });

        expect(response.status).toBe(200);
        expect(logs.find((row) => row.id === 'batch-unlinked')?.offerId).toBe('current-offer');
        expect(logs.find((row) => row.id === 'batch-linked')?.offerId).toBe('other-offer');
    });

    test('równoległy double-POST acceptance-full: 1× MANUAL, 1× increment', async () => {
        const [r1, r2] = await Promise.all([
            request(app).post('/api/telemetry/ai/acceptance-full').send(ACCEPT_PAYLOAD),
            request(app).post('/api/telemetry/ai/acceptance-full').send(ACCEPT_PAYLOAD)
        ]);
        expect(r1.status).toBe(200);
        expect(r2.status).toBe(200);
        const manualRows = logs.filter((r) => r.wellId === 'w2' && r.solverSource === 'MANUAL');
        // BEZ fixa (check-then-act poza lockiem): 2 wiersze. Z fixem: 1.
        expect(manualRows).toHaveLength(1);
        expect(manualRows[0].usageCount).toBe(1);
        // Zwykłe eventy requestów nie są dowodem; MANUAL capture zapisuje
        // jeden wewnętrzny label event pod dokładnym ID nowej telemetrii.
        expect(events.filter((e) => e.wellId === 'w2' && e.eventType === 'accept')).toHaveLength(1);
        expect(
            events.filter(
                (e) => e.telemetryId === manualRows[0].id && e.eventType === 'label_accept'
            )
        ).toHaveLength(2);
    });

    test('publiczny config z flagą wasAccepted nie tworzy zaufanego label eventu', async () => {
        const response = await request(app).post('/api/telemetry/ai/config').send({
            solverSource: 'MANUAL',
            wasAccepted: true,
            wasRejected: false,
            wasModified: false,
            wellId: 'config-forged-label'
        });

        expect(response.status).toBe(200);
        expect(logs.find((row) => row.wellId === 'config-forged-label')?.wasAccepted).toBe(true);
        expect(events.filter((event) => event.eventType.startsWith('label_'))).toHaveLength(0);

        const batchResponse = await request(app)
            .post('/api/telemetry/ai/config-batch')
            .send({
                items: [
                    {
                        solverSource: 'MANUAL',
                        wasAccepted: true,
                        wasRejected: false,
                        wasModified: false,
                        wellId: 'batch-config-forged-label'
                    }
                ]
            });

        expect(batchResponse.status).toBe(200);
        expect(logs.find((row) => row.wellId === 'batch-config-forged-label')?.wasAccepted).toBe(
            true
        );
        expect(events.filter((event) => event.eventType.startsWith('label_'))).toHaveLength(0);
    });

    test('accept bez wellId i bez rekordu: 200, brak crashu, brak wierszy', async () => {
        const res = await request(app)
            .post('/api/telemetry/ai/acceptance-full')
            .send({ telemetryId: 'ghost', accepted: true });
        expect(res.status).toBe(200);
        expect(logs).toHaveLength(0);
    });
});
