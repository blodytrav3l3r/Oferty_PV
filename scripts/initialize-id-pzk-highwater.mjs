import { Client } from 'pg';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const MAX_ID = 9007199254740991n;

function parseDatabaseUrl(rawUrl) {
    if (!rawUrl) throw new Error('DATABASE_URL is required');
    const url = new URL(rawUrl);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
        throw new Error('DATABASE_URL must use PostgreSQL');
    }
    const schema = url.searchParams.get('schema') || 'public';
    if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('DATABASE_URL schema is invalid');
    url.searchParams.delete('schema');
    return { connectionString: url.toString(), schema };
}

function getS3Config() {
    const bucket = process.env.ID_PZK_HIGH_WATER_S3_BUCKET;
    const key = process.env.ID_PZK_HIGH_WATER_S3_KEY;
    const region = process.env.ID_PZK_HIGH_WATER_S3_REGION;
    if (!bucket || !key || !region)
        throw new Error('ID_PZK S3 high-water configuration is required');
    const endpoint = process.env.ID_PZK_HIGH_WATER_S3_ENDPOINT || undefined;
    if (
        endpoint &&
        new URL(endpoint).protocol !== 'https:' &&
        !(process.env.NODE_ENV === 'test' && new URL(endpoint).hostname === '127.0.0.1')
    ) {
        throw new Error('ID_PZK S3 endpoint must use HTTPS');
    }
    const accessKeyId = process.env.ID_PZK_HIGH_WATER_S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.ID_PZK_HIGH_WATER_S3_SECRET_ACCESS_KEY;
    if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
        throw new Error('Both ID_PZK S3 access key values must be configured together');
    }
    return {
        bucket,
        key,
        client: new S3Client({
            region,
            endpoint,
            forcePathStyle: process.env.ID_PZK_HIGH_WATER_S3_FORCE_PATH_STYLE === 'true',
            credentials: accessKeyId ? { accessKeyId, secretAccessKey } : undefined,
            maxAttempts: 1
        })
    };
}

async function main() {
    const database = parseDatabaseUrl(process.env.DATABASE_URL);
    const source = new Client({ connectionString: database.connectionString });
    const s3 = getS3Config();
    try {
        await source.connect();
        const sequence = await source.query(
            'SELECT last_value::text AS value, is_called FROM "' +
                database.schema +
                '"."order_positions_ID_PZK_seq"'
        );
        const sequenceHigh =
            BigInt(sequence.rows[0].value) - (sequence.rows[0].is_called ? 0n : 1n);
        const maximum = await source.query(
            'SELECT COALESCE(MAX("ID_PZK"), 0)::text AS value FROM "' +
                database.schema +
                '"."order_positions"'
        );
        const highWater = [sequenceHigh, BigInt(maximum.rows[0].value)].reduce(
            (highest, value) => (value > highest ? value : highest),
            0n
        );
        if (highWater > MAX_ID)
            throw new Error('ID_PZK high-water exceeds the JavaScript safe range');
        await s3.client.send(
            new PutObjectCommand({
                Bucket: s3.bucket,
                Key: s3.key,
                Body: JSON.stringify({ schemaVersion: 1, highWater: highWater.toString() }),
                ContentType: 'application/json',
                IfNoneMatch: '*'
            })
        );
        console.log('[ID_PZK] initialized durable high-water=' + highWater.toString());
    } finally {
        s3.client.destroy();
        await source.end();
    }
}

main().catch((error) => {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error('[ID_PZK] high-water initialization failed: ' + message);
    process.exitCode = 1;
});
