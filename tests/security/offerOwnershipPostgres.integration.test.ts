import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import prisma from '../../src/prismaClient';
import offersRouter from '../../src/routes/offers/crud';
import { createSession, deleteSession } from '../../src/middleware/auth';

describe('własność ofert — PostgreSQL i rzeczywista sesja', () => {
    const suffix = randomUUID();
    const userId = `ownership-user-${suffix}`;
    const foreignUserId = `ownership-foreign-${suffix}`;
    const username = `ownership-${suffix}`;
    const ownOfferId = `ownership-own-${suffix}`;
    const foreignOfferId = `ownership-foreign-offer-${suffix}`;
    let sessionToken: string;

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/offers', offersRouter);

    beforeAll(async () => {
        await prisma.users.createMany({
            data: [
                { id: userId, username, password: 'test-hash', role: 'user' },
                {
                    id: foreignUserId,
                    username: `foreign-${suffix}`,
                    password: 'test-hash',
                    role: 'user'
                }
            ]
        });
        sessionToken = await createSession(userId);
        await prisma.offers_rel.createMany({
            data: [
                {
                    id: ownOfferId,
                    userId,
                    data: JSON.stringify({ title: 'Oferta własna' }),
                    history: '[]'
                },
                {
                    id: foreignOfferId,
                    userId: foreignUserId,
                    data: JSON.stringify({ title: 'Dane innego użytkownika' }),
                    history: '[]'
                }
            ]
        });
    });

    afterAll(async () => {
        if (sessionToken) await deleteSession(sessionToken);
        await prisma.offers_rel.deleteMany({ where: { id: { in: [ownOfferId, foreignOfferId] } } });
        await prisma.users.deleteMany({ where: { id: { in: [userId, foreignUserId] } } });
    });

    it('pozwala właścicielowi odczytać ofertę i odmawia dostępu do cudzej bez ujawnienia jej danych', async () => {
        const ownResponse = await request(app)
            .get(`/api/offers/${ownOfferId}`)
            .set('Cookie', `authToken=${sessionToken}`);
        expect(ownResponse.status).toBe(200);
        expect(ownResponse.body.data.userId).toBe(userId);

        const foreignResponse = await request(app)
            .get(`/api/offers/${foreignOfferId}`)
            .set('Cookie', `authToken=${sessionToken}`);
        expect(foreignResponse.status).toBe(403);
        expect(JSON.stringify(foreignResponse.body)).not.toContain('Dane innego użytkownika');
        expect(foreignResponse.body).not.toHaveProperty('data');
    });
});
