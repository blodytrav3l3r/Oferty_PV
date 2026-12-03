import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadJsonOfferTransfer(
    windowState: Record<string, unknown> = {},
    fetch: jest.Mock = jest.fn()
) {
    const context: any = { window: windowState, fetch };
    vm.createContext(context);
    vm.runInContext(
        fs.readFileSync(
            path.join(__dirname, '../../public/js/import-export/shared/jsonOfferTransfer.js'),
            'utf8'
        ),
        context
    );
    return context.window.JsonOfferTransfer;
}

test.each([
    ['rury', 'RuryTransferJson', 'offerId'],
    ['studnie', 'StudnieTransferJson', 'offerStudnieId']
])(
    '%s reports partial import and preserves the new link when the order batch is rejected',
    async (kind, name, link) => {
        const offer = { id: 'source-offer', number: 'T1', wells: [], items: [] };
        const orders = [
            {
                id: 'o1',
                type: 'order',
                userId: 'source-user',
                offerId: 'source-offer',
                status: 'accepted',
                createdAt: '2026-11-30T12:00:00.000Z',
                orderNumber: 'ZK/1',
                version: 3,
                pricelistVersionId: 'source-version',
                items: [{ productId: 'pipe-1', pehdType: 'PEHD-4MM', pehdCostPerUnit: 200 }]
            },
            {
                id: 'o2',
                status: 'new',
                createdAt: '2026-11-29T12:00:00.000Z',
                data: {
                    offerId: 'other-pipe',
                    offerStudnieId: 'other-well',
                    notes: 'legacy transfer',
                    items: [{ productId: 'pipe-2', pehdType: 'PEHD-3MM' }]
                }
            }
        ];
        const fetch = jest
            .fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ data: [] })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ results: [{ id: 'new-offer' }] })
            })
            .mockResolvedValueOnce({ ok: false, status: 409 });
        const sandbox = {
            window: {} as Record<string, { importOffer(file: unknown): Promise<unknown> }>,
            JsonOfferTransfer: {
                ...loadJsonOfferTransfer({}, fetch),
                readFile: async () => ({ offer, orders })
            },
            XlsxImportShared: { getLoadedOffers: () => [] },
            fetch
        };
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/import-export', kind, 'transferJson.js'),
            'utf8'
        );
        vm.runInNewContext(source, sandbox);

        const result = await sandbox.window[name].importOffer({});
        expect(result).toMatchObject({ error: true, offerId: 'new-offer' });
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(fetch.mock.calls[2][0]).toBe(`/api/orders-${kind}`);
        const payload = JSON.parse(fetch.mock.calls[2][1].body);
        expect(payload.data).toEqual([
            {
                id: 'o1',
                status: 'accepted',
                createdAt: '2026-11-30T12:00:00.000Z',
                orderNumber: 'ZK/1',
                items: [{ productId: 'pipe-1', pehdType: 'PEHD-4MM', pehdCostPerUnit: 200 }],
                [link]: 'new-offer'
            },
            {
                id: 'o2',
                status: 'new',
                createdAt: '2026-11-29T12:00:00.000Z',
                notes: 'legacy transfer',
                items: [{ productId: 'pipe-2', pehdType: 'PEHD-3MM' }],
                [link]: 'new-offer'
            }
        ]);
    }
);

it('rury import preserves every field on offer items, including PEHD pricing', async () => {
    const pehdItem = {
        id: 'item-1',
        uid: 'uid-1',
        productId: 'pipe-1',
        quantity: 3,
        discount: 10,
        unitPrice: 300,
        pehdType: 'PEHD-4MM',
        pehdCostPerUnit: 200,
        customLength: 4
    };
    const fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ results: [{ id: 'new-offer' }] })
    });
    const sandbox = {
        window: {} as Record<string, { importOffer(file: unknown): Promise<unknown> }>,
        JsonOfferTransfer: {
            ...loadJsonOfferTransfer({}, fetch),
            readFile: async () => ({
                offer: {
                    id: 'source-offer',
                    offer_number: 'OF/1',
                    items: [pehdItem],
                    transportAllocation: {
                        version: 1,
                        items: [{ itemUid: 'uid-1', totalCents: 500 }]
                    },
                    clientContact: 'Jan Kowalski'
                },
                orders: []
            })
        },
        XlsxImportShared: { getLoadedOffers: () => [] },
        fetch
    };
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export/rury/transferJson.js'),
        'utf8'
    );
    vm.runInNewContext(source, sandbox);

    const result = await sandbox.window.RuryTransferJson.importOffer({});

    expect(result).toMatchObject({ success: true, offerId: 'new-offer' });
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.data[0].items).toEqual([
        {
            uid: 'uid-1',
            productId: 'pipe-1',
            quantity: 3,
            discount: 10,
            unitPrice: 300,
            pehdType: 'PEHD-4MM',
            pehdCostPerUnit: 200,
            customLength: 4
        }
    ]);
    expect(payload.data[0].transportAllocation).toEqual({
        version: 1,
        items: [{ itemUid: 'uid-1', totalCents: 500 }]
    });
    expect(payload.data[0].clientContact).toBe('Jan Kowalski');
    expect(payload.data[0]).not.toHaveProperty('userId');
});

test.each([
    ['rury', 'RuryTransferJson', '/api/orders-rury'],
    ['studnie', 'StudnieTransferJson', '/api/orders-studnie']
])('%s import wysyła istniejący nagłówek i zachowuje klucz pozycji', async (kind, name, url) => {
    const order: Record<string, any> = {
        id: 'existing-order',
        type: 'order',
        userId: 'source-user',
        ...(kind === 'rury' ? { offerId: 'source-offer' } : { offerStudnieId: 'source-offer' }),
        status: 'accepted',
        createdAt: '2026-11-30T12:00:00.000Z',
        ...(kind === 'rury'
            ? { items: [{ uid: 'pipe-uid', ID_PZK: 9001, productId: 'pipe-1' }] }
            : {
                  wells: [{ id: 'well-id', ID_PZK: 9002, name: 'S1', config: [], przejscia: [] }]
              })
    };
    const fetch = jest
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    const sandbox: any = {
        window: {},
        JsonOfferTransfer: {
            ...loadJsonOfferTransfer({}, fetch),
            readFile: async () => ({ order })
        },
        fetch
    };
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export', kind, 'transferJson.js'),
        'utf8'
    );
    vm.runInNewContext(source, sandbox);

    const result = await sandbox.window[name].importOrder({});

    expect(result).toEqual({ success: true });
    expect(fetch.mock.calls[0][0]).toBe(url);
    expect(fetch.mock.calls[0][1].method).toBe('PUT');
    const payload = JSON.parse(fetch.mock.calls[0][1].body).data[0];
    expect(payload.id).toBe('existing-order');
    if (kind === 'rury') {
        expect(payload.items).toEqual([{ uid: 'pipe-uid', ID_PZK: 9001, productId: 'pipe-1' }]);
        expect(payload).not.toHaveProperty('wells');
        expect(payload.offerId).toBe('source-offer');
        expect(payload).not.toHaveProperty('offerStudnieId');
    } else {
        expect(payload.wells).toEqual([
            { id: 'well-id', ID_PZK: 9002, name: 'S1', config: [], przejscia: [] }
        ]);
        expect(payload).not.toHaveProperty('items');
        expect(payload.offerStudnieId).toBe('source-offer');
        expect(payload).not.toHaveProperty('offerId');
    }
    expect(payload).not.toHaveProperty('userId');
});

test.each([
    ['rury', 'RuryTransferJson', { items: [{ uid: 'pipe-1', ID_PZK: 501, productId: 'R1' }] }],
    [
        'studnie',
        'StudnieTransferJson',
        {
            wells: [
                {
                    id: 'well-1',
                    ID_PZK: 502,
                    config: [{ productId: 'DEN-1', quantity: 1 }],
                    przejscia: [{ productId: 'TR-1', dn: 200 }]
                }
            ]
        }
    ]
])('%s JSON export zachowuje ID_PZK i dane pozycji', async (kind, name, positions) => {
    const order = { id: 'order-1', orderNumber: 'ZK/1', createdAt: '2026-12-03', ...positions };
    const downloadFile = jest.fn();
    const fetch = jest.fn().mockResolvedValue({ ok: true });
    const jsonOfferTransfer = loadJsonOfferTransfer({}, fetch);
    const sandbox: any = {
        window: {},
        fetch,
        JsonOfferTransfer: {
            ...jsonOfferTransfer,
            fetchOrder: jest.fn().mockResolvedValue(order),
            downloadFile
        }
    };
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export', kind, 'transferJson.js'),
        'utf8'
    );
    vm.runInNewContext(source, sandbox);

    await sandbox.window[name].exportOrder('order-1');

    expect(downloadFile.mock.calls[0][0].order).toEqual(order);
    expect(JSON.stringify(downloadFile.mock.calls[0][0])).toContain(
        `"ID_PZK":${kind === 'rury' ? 501 : 502}`
    );
    if (kind === 'studnie') {
        expect(downloadFile.mock.calls[0][0].order.wells[0].config).toEqual([
            { productId: 'DEN-1', quantity: 1 }
        ]);
        expect(downloadFile.mock.calls[0][0].order.wells[0].przejscia).toEqual([
            { productId: 'TR-1', dn: 200 }
        ]);
    }
});

it('cloning an offer creates linked orders with new IDs and S.O.K. numbers', async () => {
    const offer = { id: 'source-offer', offer_number: 'OF/1', items: [] };
    const order = {
        id: 'source-order',
        type: 'order',
        userId: 'source-user',
        offerId: 'source-offer',
        status: 'accepted',
        createdAt: '2026-11-30T12:00:00.000Z',
        orderNumber: 'ZK/00001/2026',
        items: [
            {
                uid: 'source-item-uid',
                ID_PZK: 9001,
                productId: 'pipe-1',
                pehdType: 'PEHD-4MM',
                pehdCostPerUnit: 200
            }
        ]
    };
    const fetch = jest
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ number: 'ZK/00002/2026' }) })
        .mockResolvedValueOnce({
            ok: true,
            json: async () => ({ results: [{ id: 'cloned-offer' }] })
        })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    const randomUUID = jest
        .fn()
        .mockReturnValueOnce('claim-request-id')
        .mockReturnValueOnce('cloned-order-id');
    const sandbox: any = {
        window: {
            appState: { currentUser: { id: 'current-user' } },
            crypto: { randomUUID: () => 'cloned-order-id' }
        },
        JsonOfferTransfer: {
            ...loadJsonOfferTransfer(
                {
                    appState: { currentUser: { id: 'current-user' } },
                    crypto: { randomUUID }
                },
                fetch
            ),
            readFile: async () => ({ offer, orders: [order] })
        },
        XlsxImportShared: { getLoadedOffers: () => [offer] },
        ConflictModal: { show: async () => 'clone' },
        fetch
    };
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export/rury/transferJson.js'),
        'utf8'
    );
    vm.runInNewContext(source, sandbox);

    const result = await sandbox.window.RuryTransferJson.importOffer({});

    expect(result).toMatchObject({ success: true, action: 'clone', offerId: 'cloned-offer' });
    expect(fetch.mock.calls[0][0]).toBe('/api/orders-rury/claim-rury-number/current-user');
    const orderPayload = JSON.parse(fetch.mock.calls[2][1].body).data[0];
    expect(orderPayload).toMatchObject({
        id: 'cloned-order-id',
        offerNumber: 'OF/1-2',
        orderNumber: 'ZK/00002/2026',
        status: 'new',
        offerId: 'cloned-offer',
        items: [
            {
                uid: 'source-item-uid',
                ID_PZK: 9001,
                productId: 'pipe-1',
                pehdType: 'PEHD-4MM',
                pehdCostPerUnit: 200
            }
        ]
    });
    expect(orderPayload.createdAt).not.toBe(order.createdAt);
});

it('does not reassign an order ID that already belongs to another offer', async () => {
    const offer = { id: 'source-offer', offer_number: 'OF/2', items: [] };
    const order = {
        id: 'existing-order',
        offerId: 'other-offer',
        items: [{ productId: 'pipe-1' }]
    };
    const fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [order] })
    });
    const sandbox: any = {
        window: {},
        JsonOfferTransfer: {
            ...loadJsonOfferTransfer({}, fetch),
            readFile: async () => ({ offer, orders: [order] })
        },
        XlsxImportShared: { getLoadedOffers: () => [] },
        fetch
    };
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export/rury/transferJson.js'),
        'utf8'
    );
    vm.runInNewContext(source, sandbox);

    const result = await sandbox.window.RuryTransferJson.importOffer({});

    expect(result).toMatchObject({ error: true });
    expect(result.message).toMatch(/Wybierz „Klonuj”/);
    expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([
    [
        'rury',
        'RuryTransferJson',
        {
            items: [
                { uid: 'pipe-1', ID_PZK: 501, productId: 'R1' },
                { uid: 'pipe-2', ID_PZK: 502, productId: 'R2' }
            ]
        }
    ],
    [
        'studnie',
        'StudnieTransferJson',
        {
            wells: [
                {
                    id: 'well-1',
                    ID_PZK: 601,
                    config: [{ productId: 'DEN-1', quantity: 1 }],
                    przejscia: [{ productId: 'TR-1', dn: 200 }]
                },
                { id: 'well-2', ID_PZK: 602, config: [], przejscia: [] }
            ]
        }
    ]
])(
    '%s order transfer JSON completes an export/import file round trip',
    async (kind, name, positions) => {
        const order: Record<string, any> = {
            id: 'order-1',
            orderNumber: 'ZK/1',
            createdAt: '2026-12-03',
            status: 'accepted',
            notes: 'zachowaj',
            ...positions
        };
        let filePayload: unknown;
        const fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        const transfer = {
            ...loadJsonOfferTransfer({}, fetch),
            fetchOrder: jest.fn().mockResolvedValue(order),
            downloadFile: jest.fn((payload: unknown) => {
                filePayload = JSON.parse(JSON.stringify(payload));
            }),
            readFile: async () => filePayload
        };
        const sandbox: any = { window: {}, fetch, JsonOfferTransfer: transfer };
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/import-export', kind, 'transferJson.js'),
            'utf8'
        );
        vm.runInNewContext(source, sandbox);

        await sandbox.window[name].exportOrder(order.id);
        const result = await sandbox.window[name].importOrder({});

        expect(result).toEqual({ success: true });
        const importRequest = fetch.mock.calls.find((call) => call[1]?.method === 'PUT');
        expect(importRequest[0]).toBe(`/api/orders-${kind}`);
        const importedOrder = JSON.parse(importRequest[1].body).data[0];
        expect(importedOrder.id).toBe(order.id);
        expect(importedOrder.notes).toBe(order.notes);
        if (kind === 'rury') {
            expect(importedOrder.items).toEqual(order.items);
            expect(importedOrder.items.map((item: any) => item.uid)).toEqual(['pipe-1', 'pipe-2']);
        } else {
            expect(importedOrder.wells).toEqual(order.wells);
            expect(importedOrder.wells.map((well: any) => well.id)).toEqual(['well-1', 'well-2']);
            expect(importedOrder.wells[0].config).toEqual(order.wells[0].config);
            expect(importedOrder.wells[0].przejscia).toEqual(order.wells[0].przejscia);
        }
    }
);
