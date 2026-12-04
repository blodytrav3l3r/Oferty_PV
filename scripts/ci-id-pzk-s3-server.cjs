const { createHash } = require('node:crypto');
const { createServer } = require('node:http');

const port = Number(process.env.ID_PZK_CI_S3_PORT || 19000);
const objects = new Map();

function respondError(response, status, code) {
    response.writeHead(status, { 'Content-Type': 'application/xml' });
    response.end('<Error><Code>' + code + '</Code><Message>' + code + '</Message></Error>');
}

const server = createServer((request, response) => {
    if (request.url === '/health') {
        response.writeHead(200).end('ok');
        return;
    }
    const key = new URL(request.url || '/', 'http://localhost').pathname;
    if (request.method === 'GET') {
        const current = objects.get(key);
        if (!current) return respondError(response, 404, 'NoSuchKey');
        response.writeHead(200, {
            ETag: current.etag,
            'Content-Length': Buffer.byteLength(current.body),
            'Content-Type': 'application/octet-stream'
        });
        response.end(current.body);
        return;
    }
    if (request.method !== 'PUT') return respondError(response, 501, 'NotImplemented');
    const ifMatch = request.headers['if-match'];
    const ifNoneMatch = request.headers['if-none-match'];
    if (!ifMatch && ifNoneMatch !== '*') {
        return respondError(response, 400, 'ConditionalWriteRequired');
    }
    const chunks = [];
    request.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    request.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        const current = objects.get(key);
        if (ifNoneMatch === '*' && current)
            return respondError(response, 412, 'PreconditionFailed');
        if (ifMatch && (!current || ifMatch !== current.etag)) {
            return respondError(response, 412, 'PreconditionFailed');
        }
        const etag = '"' + createHash('md5').update(body).digest('hex') + '"';
        objects.set(key, { body, etag });
        response.writeHead(200, { ETag: etag }).end();
    });
});

server.listen(port, '0.0.0.0', () => {
    process.stdout.write('[ID_PZK CI] conditional S3-compatible fixture ready\n');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close(() => process.exit(0)));
}
