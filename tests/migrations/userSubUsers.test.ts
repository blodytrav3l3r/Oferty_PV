import fs from 'node:fs';
import path from 'node:path';
import { createIsolatedProject } from './helpers';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'prisma', 'migrations-postgresql');

function postgresMigrations(): string[] {
    return fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .filter((name) => fs.existsSync(path.join(MIGRATIONS_DIR, name, 'migration.sql')))
        .sort();
}

describe('PostgreSQL user subordinate relation', () => {
    it('preserves order, duplicates, and unresolved user references without orphaning parents', () => {
        const project = createIsolatedProject('user-sub-users', postgresMigrations());
        try {
            project.runPrisma(['migrate', 'deploy']);
            project.query(
                'INSERT INTO "users" ("id", "username", "password", "role") VALUES ($1, $2, $3, $4)',
                ['parent', 'parent', 'test-password', 'PRO']
            );
            project.query(
                `INSERT INTO "user_sub_users" ("parentUserId", "ordinal", "subUserId")
                 VALUES ($1, $2, $3), ($1, $4, $3), ($1, $5, $6)`,
                ['parent', 0, 'sub-1', 1, 2, 'missing-user']
            );

            expect(
                project.query<{ ordinal: number; subUserId: string }>(
                    'SELECT "ordinal", "subUserId" FROM "user_sub_users" WHERE "parentUserId" = $1 ORDER BY "ordinal"',
                    ['parent']
                )
            ).toEqual([
                { ordinal: 0, subUserId: 'sub-1' },
                { ordinal: 1, subUserId: 'sub-1' },
                { ordinal: 2, subUserId: 'missing-user' }
            ]);
            expect(() =>
                project.query(
                    'INSERT INTO "user_sub_users" ("parentUserId", "ordinal", "subUserId") VALUES ($1, $2, $3)',
                    ['unknown-parent', 0, 'sub-1']
                )
            ).toThrow();
            expect(() =>
                project.query(
                    'INSERT INTO "user_sub_users" ("parentUserId", "ordinal", "subUserId") VALUES ($1, $2, $3)',
                    ['parent', -1, 'sub-1']
                )
            ).toThrow();

            project.query('DELETE FROM "users" WHERE "id" = $1', ['parent']);
            expect(project.query('SELECT 1 FROM "user_sub_users"')).toEqual([]);
        } finally {
            project.cleanup();
        }
    }, 180_000);
});
