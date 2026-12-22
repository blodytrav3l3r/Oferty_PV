import request from 'supertest';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import settingsRouter from '../src/routes/settings';

let mockSettingsValues: Record<string, string> = {};

jest.mock('../src/middleware/auth', () => ({
    requireAuth: (req: Request, _res: Response, next: NextFunction) => {
        req.user = { id: 'admin-1', username: 'admin', role: 'admin', subUsers: [] };
        next();
    },
    requireAdmin: (_req: Request, _res: Response, next: NextFunction) => next()
}));

jest.mock('../src/utils/logger', () => ({
    logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() }
}));

const mockSettings = {
    findUnique: jest.fn(async ({ where }: { where: { key: string } }) => {
        const value = mockSettingsValues[where.key];
        return value === undefined ? null : { key: where.key, value };
    }),
    upsert: jest.fn(
        async ({ where, update }: { where: { key: string }; update: { value: string } }) => {
            mockSettingsValues[where.key] = update.value;
            return { key: where.key, value: update.value };
        }
    )
};

jest.mock('../src/prismaClient', () => ({
    __esModule: true,
    default: {
        get settings() {
            return mockSettings;
        }
    }
}));

function createTestApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/settings', settingsRouter);
    return app;
}

describe('year-letter settings', () => {
    beforeEach(() => {
        mockSettingsValues = { year_letter_2026: 'N' };
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-12-31T23:30:00.000Z'));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows the next letter for the Warsaw year when no override exists', async () => {
        const response = await request(createTestApp()).get('/api/settings/year-letter');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ letter: 'O', year: 2027 });
    });

    it('wraps Z to A and starts at A when no previous letter exists', async () => {
        const app = createTestApp();
        mockSettingsValues = { year_letter_2026: 'Z' };
        const afterZ = await request(app).get('/api/settings/year-letter');

        mockSettingsValues = {};
        const firstYear = await request(app).get('/api/settings/year-letter');

        expect(afterZ.body).toEqual({ letter: 'A', year: 2027 });
        expect(firstYear.body).toEqual({ letter: 'A', year: 2027 });
    });

    it('keeps an administrator override for the current year', async () => {
        const app = createTestApp();
        const saved = await request(app).put('/api/settings/year-letter').send({ letter: 'Q' });
        const loaded = await request(app).get('/api/settings/year-letter');

        expect(saved.body).toEqual({ ok: true, letter: 'Q', year: 2027 });
        expect(loaded.body).toEqual({ letter: 'Q', year: 2027 });
    });
});
