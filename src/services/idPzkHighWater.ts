import { GetObjectCommand, PutObjectCommand, S3Client, S3ClientConfig } from '@aws-sdk/client-s3';

const MAX_SAFE_ID = BigInt(Number.MAX_SAFE_INTEGER);

export interface IdPzkHighWaterStoreConfig {
    bucket: string;
    key: string;
    region: string;
    endpoint?: string;
    forcePathStyle?: boolean;
    credentials?: S3ClientConfig['credentials'];
}

export interface IdPzkHighWaterSnapshot {
    highWater: bigint;
    etag: string;
}

interface HighWaterDocument {
    schemaVersion: 1;
    highWater: string;
}

export class IdPzkHighWaterStoreError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'IdPzkHighWaterStoreError';
    }
}

export class IdPzkHighWaterStore {
    private readonly client: S3Client;
    private readonly bucket: string;
    private readonly key: string;

    constructor(config: IdPzkHighWaterStoreConfig) {
        if (!config.bucket || !config.key || !config.region) {
            throw new IdPzkHighWaterStoreError('Brak konfiguracji rejestru high-water ID_PZK');
        }
        if (config.endpoint) {
            const endpoint = new URL(config.endpoint);
            if (endpoint.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
                throw new IdPzkHighWaterStoreError('Endpoint high-water ID_PZK wymaga HTTPS');
            }
        }
        this.bucket = config.bucket;
        this.key = config.key;
        this.client = new S3Client({
            region: config.region,
            endpoint: config.endpoint,
            forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
            credentials: config.credentials,
            maxAttempts: 1
        });
    }

    close(): void {
        this.client.destroy();
    }

    async load(): Promise<IdPzkHighWaterSnapshot | null> {
        let response;
        try {
            response = await this.client.send(
                new GetObjectCommand({ Bucket: this.bucket, Key: this.key })
            );
        } catch (error) {
            if (isMissingObject(error)) return null;
            throw new IdPzkHighWaterStoreError('Nie można odczytać rejestru high-water ID_PZK');
        }

        if (!response.ETag || !response.Body) {
            throw new IdPzkHighWaterStoreError('Rejestr high-water nie zawiera ETag lub danych');
        }
        const document = parseDocument(await response.Body.transformToString());
        return { highWater: BigInt(document.highWater), etag: response.ETag };
    }

    async initialize(highWater: bigint): Promise<boolean> {
        validateHighWater(highWater);
        try {
            await this.client.send(
                new PutObjectCommand({
                    Bucket: this.bucket,
                    Key: this.key,
                    Body: serializeDocument(highWater),
                    ContentType: 'application/json',
                    IfNoneMatch: '*'
                })
            );
            return true;
        } catch (error) {
            if (isConditionalConflict(error)) return false;
            throw new IdPzkHighWaterStoreError(
                'Nie można zainicjalizować rejestru high-water ID_PZK'
            );
        }
    }

    async compareAndSet(current: IdPzkHighWaterSnapshot, nextHighWater: bigint): Promise<boolean> {
        validateHighWater(nextHighWater);
        if (nextHighWater <= current.highWater) {
            throw new IdPzkHighWaterStoreError('High-water ID_PZK nie może maleć');
        }
        try {
            await this.client.send(
                new PutObjectCommand({
                    Bucket: this.bucket,
                    Key: this.key,
                    Body: serializeDocument(nextHighWater),
                    ContentType: 'application/json',
                    IfMatch: current.etag
                })
            );
            return true;
        } catch (error) {
            if (isConditionalConflict(error)) return false;
            throw new IdPzkHighWaterStoreError('Nie można trwale zapisać high-water ID_PZK');
        }
    }
}

function serializeDocument(highWater: bigint): string {
    const document: HighWaterDocument = { schemaVersion: 1, highWater: highWater.toString() };
    return JSON.stringify(document);
}

function parseDocument(raw: string): HighWaterDocument {
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        throw new IdPzkHighWaterStoreError('Rejestr high-water ID_PZK ma nieprawidłowy JSON');
    }
    if (
        !value ||
        typeof value !== 'object' ||
        !('schemaVersion' in value) ||
        value.schemaVersion !== 1 ||
        !('highWater' in value) ||
        typeof value.highWater !== 'string' ||
        !/^(0|[1-9]\d*)$/.test(value.highWater)
    ) {
        throw new IdPzkHighWaterStoreError('Rejestr high-water ID_PZK ma nieprawidłowy format');
    }
    const highWater = BigInt(value.highWater);
    validateHighWater(highWater);
    return { schemaVersion: 1, highWater: value.highWater };
}

function validateHighWater(highWater: bigint): void {
    if (highWater < 0n || highWater > MAX_SAFE_ID) {
        throw new IdPzkHighWaterStoreError(
            'High-water ID_PZK poza bezpiecznym zakresem JavaScript'
        );
    }
}

function isMissingObject(error: unknown): boolean {
    return hasErrorName(error, 'NoSuchKey') || hasErrorName(error, 'NotFound');
}

function isConditionalConflict(error: unknown): boolean {
    return (
        hasErrorName(error, 'PreconditionFailed') ||
        hasErrorName(error, 'ConditionalRequestConflict') ||
        hasErrorName(error, '412') ||
        hasErrorName(error, '409')
    );
}

function hasErrorName(error: unknown, name: string): boolean {
    return Boolean(error && typeof error === 'object' && 'name' in error && error.name === name);
}
