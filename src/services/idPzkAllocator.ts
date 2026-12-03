import { Pool } from 'pg';
import { requirePostgresDatabaseUrl } from '../utils/databaseUrl';

const MAX_SAFE_ID = BigInt(Number.MAX_SAFE_INTEGER);
const registerCleanup = Symbol.for('sok.jest.registerPrismaCleanup');
type RegisterCleanup = (disconnect: () => Promise<void>) => void;

export class IdPzkAllocatorError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'IdPzkAllocatorError';
    }
}

let allocatorPool: Pool | undefined;

function getAllocatorPool(): Pool {
    if (allocatorPool) return allocatorPool;
    const rawUrl = process.env.ID_PZK_ALLOCATOR_DATABASE_URL;
    if (!rawUrl) {
        throw new IdPzkAllocatorError('Alokator ID_PZK nie jest skonfigurowany');
    }

    try {
        const parsed = new URL(requirePostgresDatabaseUrl(rawUrl));
        if (process.env.NODE_ENV === 'production') {
            const main = new URL(requirePostgresDatabaseUrl(process.env.DATABASE_URL));
            if (
                parsed.hostname === main.hostname &&
                parsed.port === main.port &&
                parsed.pathname === main.pathname
            ) {
                throw new Error('Allocator must use a separate database');
            }
        }
        const schema = parsed.searchParams.get('schema') || 'public';
        if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Invalid allocator schema');
        parsed.searchParams.delete('schema');
        allocatorPool = new Pool({
            connectionString: parsed.toString(),
            options: `-c search_path=${schema}`,
            max: 2,
            connectionTimeoutMillis: 5_000,
            idleTimeoutMillis: 30_000
        });
    } catch {
        throw new IdPzkAllocatorError('Adres bazy alokatora ID_PZK jest nieprawidłowy');
    }

    const cleanup = (globalThis as { [registerCleanup]?: RegisterCleanup })[registerCleanup];
    cleanup?.(() => allocatorPool?.end() ?? Promise.resolve());
    return allocatorPool;
}

export async function allocateOrderPositionId(): Promise<bigint> {
    let result: { rows: Array<{ id: string }> };
    try {
        result = await getAllocatorPool().query(
            `SELECT nextval('"order_positions_ID_PZK_seq"'::regclass)::text AS id`
        );
    } catch {
        throw new IdPzkAllocatorError('Alokator ID_PZK jest niedostępny');
    }

    const rawId = result.rows[0]?.id;
    if (!rawId) throw new IdPzkAllocatorError('Alokator ID_PZK nie zwrócił numeru');
    const id = BigInt(rawId);
    if (id < 1n || id > MAX_SAFE_ID) {
        throw new IdPzkAllocatorError('Alokator ID_PZK wyczerpał zakres JavaScript');
    }
    return id;
}
