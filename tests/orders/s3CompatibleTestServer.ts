import { createHash } from 'node:crypto';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';

interface StoredObject {
    body: string;
    etag: string;
}

export interface S3CompatibleTestServer {
    endpoint: string;
    readObject: (key: string) => string | undefined;
    close: () => Promise<void>;
    reset: () => void;
    dropNextSuccessfulPutResponse: () => void;
}

function sendError(response: ServerResponse, statusCode: number, code: string): void {
    response.writeHead(statusCode, { 'Content-Type': 'application/xml' });
    response.end(`<Error><Code>${code}</Code><Message>${code}</Message></Error>`);
}

function objectKey(request: IncomingMessage): string {
    return new URL(request.url || '/', 'http://localhost').pathname;
}

async function readBody(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks).toString('utf8');
}

async function handleRequest(
    request: IncomingMessage,
    response: ServerResponse,
    objects: Map<string, StoredObject>,
    dropSuccessfulPutResponse: { value: boolean }
): Promise<void> {
    const key = objectKey(request);
    if (request.method === 'GET') {
        const current = objects.get(key);
        if (!current) return sendError(response, 404, 'NoSuchKey');
        response.writeHead(200, {
            ETag: current.etag,
            'Content-Length': Buffer.byteLength(current.body),
            'Content-Type': 'application/octet-stream'
        });
        response.end(current.body);
        return;
    }
    if (request.method !== 'PUT') return sendError(response, 501, 'NotImplemented');

    const body = await readBody(request);
    const current = objects.get(key);
    const ifMatch = request.headers['if-match'];
    const ifNoneMatch = request.headers['if-none-match'];
    if (ifNoneMatch === '*' && current) return sendError(response, 412, 'PreconditionFailed');
    if (ifMatch && (!current || ifMatch !== current.etag)) {
        return sendError(response, 412, 'PreconditionFailed');
    }
    if (!ifMatch && ifNoneMatch !== '*') {
        return sendError(response, 400, 'ConditionalWriteRequired');
    }

    const etag = `"${createHash('md5').update(body).digest('hex')}"`;
    objects.set(key, { body, etag });
    if (dropSuccessfulPutResponse.value) {
        dropSuccessfulPutResponse.value = false;
        response.destroy();
        return;
    }
    response.writeHead(200, { ETag: etag });
    response.end();
}

export async function createS3CompatibleTestServer(): Promise<S3CompatibleTestServer> {
    const objects = new Map<string, StoredObject>();
    const dropResponse = { value: false };
    const server: Server = createServer((request, response) => {
        void handleRequest(request, response, objects, dropResponse).catch(() => {
            if (!response.headersSent) sendError(response, 500, 'InternalError');
            else response.destroy();
        });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as AddressInfo;
    let isClosed = false;
    return {
        endpoint: `http://127.0.0.1:${address.port}`,
        readObject: (key) => objects.get(key)?.body,
        reset: () => objects.clear(),
        dropNextSuccessfulPutResponse: () => {
            dropResponse.value = true;
        },
        close: () => {
            if (isClosed) return Promise.resolve();
            isClosed = true;
            return new Promise<void>((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve()))
            );
        }
    };
}
