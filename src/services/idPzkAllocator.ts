import { Pool } from 'pg';
import { requirePostgresDatabaseUrl } from '../utils/databaseUrl';

const MAX_SAFE_ID = BigInt(Number.MAX_SAFE_INTEGER);
const MAX_BATCH_SIZE = 100_000;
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
    if (!rawUrl) throw new IdPzkAllocatorError('Alokator ID_PZK nie jest skonfigurowany');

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

export async function allocateOrderPositionIds(count: number): Promise<bigint[]> {
    return createOrderPositionIdAllocator(getAllocatorPool()).allocateMany(count);
}

export async function allocateOrderPositionId(): Promise<bigint> {
    const [id] = await allocateOrderPositionIds(1);
    return id;
}

export function createOrderPositionIdAllocator(pool: Pick<Pool, 'query'>) {
    return {
        async allocateMany(count: number): Promise<bigint[]> {
            if (!Number.isSafeInteger(count) || count < 1 || count > MAX_BATCH_SIZE) {
                throw new IdPzkAllocatorError('Nieprawidłowa liczba ID_PZK do rezerwacji');
            }
            let result: { rows: Array<{ id: string }> };
            try {
                result = await pool.query(
                    'SELECT id::text AS id FROM allocate_order_position_ids($1::integer) AS allocated(id)',
                    [count]
                );
            } catch {
                throw new IdPzkAllocatorError('Alokator ID_PZK jest niedostępny');
            }
            if (result.rows.length !== count) {
                throw new IdPzkAllocatorError('Alokator ID_PZK nie zwrócił całego zakresu');
            }
            return result.rows.map(({ id }) => {
                const value = BigInt(id);
                if (value < 1n || value > MAX_SAFE_ID) {
                    throw new IdPzkAllocatorError('Alokator ID_PZK wyczerpał zakres JavaScript');
                }
                return value;
            });
        }
    };
}
