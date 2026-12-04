import { Pool } from 'pg';
import { requirePostgresDatabaseUrl } from '../utils/databaseUrl';
import { IdPzkHighWaterStore, IdPzkHighWaterStoreError } from './idPzkHighWater';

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
let highWaterStore: IdPzkHighWaterStore | undefined;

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
    return createOrderPositionIdAllocator(getAllocatorPool(), getHighWaterStore()).allocate();
}

export function createOrderPositionIdAllocator(pool: Pool, store: IdPzkHighWaterStore) {
    return {
        async allocate(): Promise<bigint> {
            for (let attempt = 0; attempt < 64; attempt += 1) {
                const snapshot = await store.load();
                if (!snapshot) {
                    throw new IdPzkAllocatorError(
                        'Brak trwałego high-water ID_PZK; alokacja zablokowana'
                    );
                }

                let result: { rows: Array<{ id: string }> };
                try {
                    result = await pool.query(
                        'SELECT allocate_order_position_id($1::bigint)::text AS id',
                        [snapshot.highWater.toString()]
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

                try {
                    if (await store.compareAndSet(snapshot, id)) return id;
                    await waitBeforeRetry(attempt);
                } catch (error) {
                    if (error instanceof IdPzkHighWaterStoreError) {
                        throw new IdPzkAllocatorError('Trwały rejestr ID_PZK jest niedostępny');
                    }
                    throw error;
                }
            }
            throw new IdPzkAllocatorError('Konflikt równoległej alokacji ID_PZK; ponów zapis');
        }
    };
}

function waitBeforeRetry(attempt: number): Promise<void> {
    const delayMs = Math.min(2 + attempt, 50) + Math.floor(Math.random() * 6);
    return new Promise((resolve) => setTimeout(resolve, delayMs));
}

function getHighWaterStore(): IdPzkHighWaterStore {
    if (highWaterStore) return highWaterStore;
    const bucket = process.env.ID_PZK_HIGH_WATER_S3_BUCKET;
    const key = process.env.ID_PZK_HIGH_WATER_S3_KEY;
    const region = process.env.ID_PZK_HIGH_WATER_S3_REGION;
    const endpoint = process.env.ID_PZK_HIGH_WATER_S3_ENDPOINT;
    const accessKeyId = process.env.ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY;
    if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
        throw new IdPzkAllocatorError('Konfiguracja poświadczeń rejestru ID_PZK jest niepełna');
    }
    try {
        highWaterStore = new IdPzkHighWaterStore({
            bucket: bucket || '',
            key: key || '',
            region: region || '',
            endpoint: endpoint || undefined,
            forcePathStyle: process.env.ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE === 'true',
            credentials:
                accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined
        });
        return highWaterStore;
    } catch {
        throw new IdPzkAllocatorError('Rejestr high-water ID_PZK nie jest skonfigurowany');
    }
}
