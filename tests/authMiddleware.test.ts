// Mock prisma BEFORE any imports that use it
const mockPrisma = {
    sessions: {
        findUnique: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({})
    },
    users: {
        findUnique: jest.fn(),
        create: jest.fn()
    },
    audit_logs: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 })
    }
};

jest.mock('../src/prismaClient', () => ({
    __esModule: true,
    default: mockPrisma
}));

import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import {
    requireAuth,
    requireAdmin,
    getSession,
    SESSION_MAX_AGE_MS,
    ensureAdminExists,
    hashToken,
    isUnsafeDefaultAdminPassword
} from '../src/middleware/auth';

// ─── getSession ─────────────────────────────────────────────────────

describe('getSession', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('powinien zwrócić null dla niezdefiniowanego tokenu', async () => {
        const result = await getSession(undefined);
        expect(result).toBeNull();
    });

    it('powinien zwrócić null, gdy sesja nie została znaleziona w bazie danych', async () => {
        mockPrisma.sessions.findUnique.mockResolvedValue(null);
        const result = await getSession('nonexistent-token');
        expect(result).toBeNull();
    });

    it('powinien zwrócić sesję dla prawidłowego tokenu', async () => {
        const mockSession = {
            token: 'valid-token',
            userId: 'user1',
            createdAt: BigInt(Date.now())
        };
        mockPrisma.sessions.findUnique.mockResolvedValue(mockSession);

        const result = await getSession('valid-token');
        expect(result).not.toBeNull();
        expect(result?.userId).toBe('user1');
    });

    it('powinien usunąć wygasłą sesję i zwrócić null', async () => {
        const expiredTime = BigInt(Date.now() - SESSION_MAX_AGE_MS - 1000);
        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: 'expired-token',
            userId: 'user1',
            createdAt: expiredTime
        });
        mockPrisma.sessions.deleteMany.mockResolvedValue({ count: 1 });

        const result = await getSession('expired-token');
        expect(result).toBeNull();
        expect(mockPrisma.sessions.deleteMany).toHaveBeenCalledWith({
            where: { token: hashToken('expired-token') }
        });
    });

    it('powinien łagodnie obsługiwać błędy bazy danych', async () => {
        mockPrisma.sessions.findUnique.mockRejectedValue(new Error('DB down'));
        const result = await getSession('some-token');
        expect(result).toBeNull();
    });
});

// ─── requireAuth middleware ──────────────────────────────────────────

describe('requireAuth', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('powinien zwrócić 401, gdy nie podano tokenu', async () => {
        const app = express();
        app.use(express.json());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));

        const res = await request(app).get('/protected');
        expect(res.statusCode).toBe(401);
        expect(res.body.error).toContain('Nieautoryzowany');
    });

    it('powinien zwrócić 401, gdy token jest nieprawidłowy', async () => {
        mockPrisma.sessions.findUnique.mockResolvedValue(null);

        const app = express();
        app.use(express.json());
        app.use(cookieParser());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));

        const res = await request(app).get('/protected').set('Cookie', 'authToken=invalid-token');

        expect(res.statusCode).toBe(401);
    });

    it('powinien zwrócić generyczne 503, gdy nie można zweryfikować sesji w bazie', async () => {
        mockPrisma.sessions.findUnique.mockRejectedValue(new Error('DB down: connection refused'));

        const app = express();
        app.use(cookieParser());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));

        const res = await request(app)
            .get('/protected')
            .set('Cookie', 'authToken=database-down-token');

        expect(res.statusCode).toBe(503);
        expect(res.body).toEqual({
            error: 'Uwierzytelnienie chwilowo niedostępne',
            code: 'AUTH_UNAVAILABLE'
        });
        expect(JSON.stringify(res.body)).not.toContain('connection refused');
    });

    it('powinien zwrócić generyczne 503, gdy baza nie może zweryfikować użytkownika', async () => {
        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: hashToken('user-lookup-down-token'),
            userId: 'user1',
            createdAt: BigInt(Date.now())
        });
        mockPrisma.users.findUnique.mockRejectedValue(new Error('database secret message'));

        const app = express();
        app.use(cookieParser());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));

        const res = await request(app)
            .get('/protected')
            .set('Cookie', 'authToken=user-lookup-down-token');

        expect(res.statusCode).toBe(503);
        expect(res.body).toEqual({
            error: 'Uwierzytelnienie chwilowo niedostępne',
            code: 'AUTH_UNAVAILABLE'
        });
        expect(JSON.stringify(res.body)).not.toContain('database secret message');
    });

    it('nie używa cache użytkownika jako obejścia weryfikacji sesji podczas awarii bazy', async () => {
        const token = 'cached-user-database-down-token';
        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: hashToken(token),
            userId: 'user1',
            createdAt: BigInt(Date.now())
        });
        mockPrisma.users.findUnique.mockResolvedValue({
            id: 'user1',
            username: 'testuser',
            password: 'hashed',
            role: 'user',
            firstName: 'Test',
            lastName: 'User',
            subUsers: null
        });

        const app = express();
        app.use(cookieParser());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));
        const authenticatedRequest = () =>
            request(app).get('/protected').set('Cookie', `authToken=${token}`);

        const initialResponse = await authenticatedRequest();
        expect(initialResponse.statusCode).toBe(200);

        mockPrisma.sessions.findUnique.mockRejectedValue(new Error('database unavailable'));
        const unavailableResponse = await authenticatedRequest();
        expect(unavailableResponse.statusCode).toBe(503);

        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: hashToken(token),
            userId: 'user1',
            createdAt: BigInt(Date.now())
        });
        const recoveredResponse = await authenticatedRequest();
        expect(recoveredResponse.statusCode).toBe(200);
        expect(mockPrisma.users.findUnique).toHaveBeenCalledTimes(1);
    });

    it('powinien dołączyć obiekt użytkownika, gdy sesja jest prawidłowa', async () => {
        const now = BigInt(Date.now());
        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: 'valid-token',
            userId: 'user1',
            createdAt: now
        });
        mockPrisma.users.findUnique.mockResolvedValue({
            id: 'user1',
            username: 'testuser',
            password: 'hashed',
            role: 'user',
            firstName: 'Test',
            lastName: 'User',
            subUsers: null
        });

        const app = express();
        app.use(express.json());
        app.use(cookieParser());
        app.get('/protected', requireAuth, (req, res) => {
            res.json({ user: req.user });
        });

        const res = await request(app).get('/protected').set('Cookie', 'authToken=valid-token');

        expect(res.statusCode).toBe(200);
        expect(res.body.user.username).toBe('testuser');
        expect(res.body.user).not.toHaveProperty('password');
    });

    it('nagłówek x-auth-token ignorowany (sunset): liczy się tylko cookie', async () => {
        const now = BigInt(Date.now());
        const seenTokens: string[] = [];
        mockPrisma.sessions.findUnique.mockImplementation(async (args: any) => {
            seenTokens.push(args?.where?.token);
            if (args?.where?.token === hashToken('cookie-token')) {
                return { token: hashToken('cookie-token'), userId: 'user1', createdAt: now };
            }
            return null;
        });
        mockPrisma.users.findUnique.mockResolvedValue({
            id: 'user1',
            username: 'testuser',
            password: 'hashed',
            role: 'user',
            firstName: 'Test',
            lastName: 'User',
            subUsers: null
        });

        const app = express();
        app.use(express.json());
        app.use(cookieParser());
        app.get('/protected', requireAuth, (req, res) => {
            res.json({ user: req.user });
        });

        const res = await request(app)
            .get('/protected')
            .set('Cookie', 'authToken=cookie-token')
            .set('x-auth-token', 'attacker-token');

        expect(res.statusCode).toBe(200);
        expect(res.body.user.username).toBe('testuser');
        expect(seenTokens).toEqual([hashToken('cookie-token')]);
    });

    it('powinien zwrócić 401, jeśli użytkownik nie został znaleziony w bazie danych', async () => {
        const now = BigInt(Date.now());
        mockPrisma.sessions.findUnique.mockResolvedValue({
            token: 'valid-token',
            userId: 'deleted-user',
            createdAt: now
        });
        mockPrisma.users.findUnique.mockResolvedValue(null);

        const app = express();
        app.use(cookieParser());
        app.get('/protected', requireAuth, (_req, res) => res.json({ ok: true }));

        const res = await request(app).get('/protected').set('Cookie', 'authToken=valid-token');

        expect(res.statusCode).toBe(401);
        expect(res.body.error).toContain('Użytkownik nie istnieje');
    });
});

// ─── requireAdmin middleware ─────────────────────────────────────────

describe('requireAdmin', () => {
    it('powinien zwrócić 403, gdy użytkownik nie jest administratorem', async () => {
        const app = express();
        app.get(
            '/admin',
            (req, _res, next) => {
                req.user = { id: '1', username: 'user', role: 'user', subUsers: [] };
                next();
            },
            requireAdmin,
            (_req, res) => res.json({ ok: true })
        );

        const res = await request(app).get('/admin');
        expect(res.statusCode).toBe(403);
    });

    it('powinien przepuścić, gdy użytkownik jest administratorem', async () => {
        const app = express();
        app.get(
            '/admin',
            (req, _res, next) => {
                req.user = { id: '1', username: 'admin', role: 'admin', subUsers: [] };
                next();
            },
            requireAdmin,
            (_req, res) => res.json({ ok: true })
        );

        const res = await request(app).get('/admin');
        expect(res.statusCode).toBe(200);
        expect(res.body.ok).toBe(true);
    });

    it('powinien zwrócić 403, gdy nie dołączono użytkownika', async () => {
        const app = express();
        app.get('/admin', requireAdmin, (_req, res) => res.json({ ok: true }));

        const res = await request(app).get('/admin');
        expect(res.statusCode).toBe(403);
    });
});

// ─── ensureAdminExists ────────────────────────────────────────────────

describe('ensureAdminExists', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        jest.clearAllMocks();
        process.env = { ...originalEnv };
    });

    afterAll(() => {
        process.env = originalEnv;
    });

    it('nie tworzy admina, gdy już istnieje', async () => {
        mockPrisma.users.findUnique.mockResolvedValue({
            id: 'usr_admin',
            username: 'admin',
            password: 'hash',
            role: 'admin'
        });
        await expect(ensureAdminExists()).resolves.toBeUndefined();
        expect(mockPrisma.users.create).not.toHaveBeenCalled();
    });

    it('tworzy admina z hasłem z env', async () => {
        process.env.DEFAULT_ADMIN_PASSWORD = 'super-secret-pass';
        mockPrisma.users.findUnique.mockResolvedValue(null);
        mockPrisma.users.create.mockResolvedValue({});

        await expect(ensureAdminExists()).resolves.toBeUndefined();
        expect(mockPrisma.users.create).toHaveBeenCalledTimes(1);
    });

    it('rzuca błąd, gdy DEFAULT_ADMIN_PASSWORD nie jest ustawione', async () => {
        delete process.env.DEFAULT_ADMIN_PASSWORD;
        mockPrisma.users.findUnique.mockResolvedValue(null);

        await expect(ensureAdminExists()).rejects.toThrow(/must be set/);
        expect(mockPrisma.users.create).not.toHaveBeenCalled();
    });

    it('w produkcji rzuca błąd przy hasle domyslnym', async () => {
        process.env.NODE_ENV = 'production';
        process.env.DEFAULT_ADMIN_PASSWORD = 'anim123456';
        mockPrisma.users.findUnique.mockResolvedValue(null);

        await expect(ensureAdminExists()).rejects.toThrow(/must not be the default/);
        expect(mockPrisma.users.create).not.toHaveBeenCalled();
    });

    it('w produkcji rzuca błąd przy placeholderze z .env.example', async () => {
        process.env.NODE_ENV = 'production';
        process.env.DEFAULT_ADMIN_PASSWORD = 'CHANGE_ME_PLEASE';
        mockPrisma.users.findUnique.mockResolvedValue(null);

        await expect(ensureAdminExists()).rejects.toThrow(/must not be the default/);
        expect(mockPrisma.users.create).not.toHaveBeenCalled();
    });

    // W1 (kontrakt docelowy): fallback/placeholder odrzucane niezależnie
    // od NODE_ENV — brak cichego tworzenia admina ze wspólnym sekretem.
    it.each(['anim123456', 'CHANGE_ME_PLEASE'])(
        'poza produkcją też rzuca przy haśle domyślnym (%s), admin nie powstaje',
        async (pw) => {
            process.env.NODE_ENV = 'development';
            process.env.DEFAULT_ADMIN_PASSWORD = pw;
            mockPrisma.users.findUnique.mockResolvedValue(null);

            await expect(ensureAdminExists()).rejects.toThrow(/must not be the default/);
            expect(mockPrisma.users.create).not.toHaveBeenCalled();
        }
    );
});

describe('isUnsafeDefaultAdminPassword', () => {
    it.each(['anim123456', 'CHANGE_ME_PLEASE', ''])(
        'rejects a default or missing admin password',
        (password) => {
            expect(isUnsafeDefaultAdminPassword(password)).toBe(true);
        }
    );

    it('accepts a generated administrator password', () => {
        expect(isUnsafeDefaultAdminPassword('a'.repeat(48))).toBe(false);
    });
});
