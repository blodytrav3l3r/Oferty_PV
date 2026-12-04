import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadScript(relativePath: string, context: Record<string, unknown>): vm.Context {
    const sandbox = { ...context };
    vm.createContext(sandbox);
    vm.runInContext(
        fs.readFileSync(path.join(__dirname, '../../public/js', relativePath), 'utf8'),
        sandbox,
        { filename: relativePath }
    );
    return sandbox;
}

const logger = { error: jest.fn(), warn: jest.fn() };

test('rury mergeuje ID_PZK z odpowiedzi zapisu do bieżących pozycji', async () => {
    const fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
            positionIdsByOrder: [{ id: 'order-1', positions: [{ key: 'pipe-1', ID_PZK: 501 }] }]
        })
    });
    const context = loadScript('rury/orderCrud.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn()
    });
    vm.runInContext(
        "ordersRury = [{ id: 'order-1', items: [{ uid: 'pipe-1', productId: 'p-1' }] }]",
        context
    );

    await vm.runInContext('saveOrdersDataRury(ordersRury)', context);

    expect(vm.runInContext('ordersRury[0].items[0].ID_PZK', context)).toBe(501);
});

test('rury nadają i zachowują uid oraz ID_PZK po kolejnym zapisie i zmianie kolejności', async () => {
    const idsByUid = new Map<string, number>();
    let nextId = 502;
    const fetch = jest.fn().mockImplementation(async (_url: string, request: { body: string }) => {
        const payload = JSON.parse(request.body) as {
            data: Array<{ id: string; items: Array<{ uid: string }> }>;
        };
        const positions = payload.data[0].items.map((item) => {
            if (!idsByUid.has(item.uid)) idsByUid.set(item.uid, nextId++);
            return { key: item.uid, ID_PZK: idsByUid.get(item.uid) };
        });
        return {
            ok: true,
            json: async () => ({ positionIdsByOrder: [{ id: 'order-1', positions }] })
        };
    });
    const context = loadScript('rury/orderCrud.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn()
    });
    vm.runInContext(
        "ordersRury = [{ id: 'order-1', items: [{ productId: 'p-1' }, { productId: 'p-2' }] }]",
        context
    );

    await vm.runInContext('saveOrdersDataRury(ordersRury)', context);
    const firstSave = JSON.parse(
        vm.runInContext('JSON.stringify(ordersRury[0].items)', context)
    ) as Array<{ uid: string; ID_PZK: number }>;
    vm.runInContext('ordersRury[0].items.reverse()', context);
    await vm.runInContext('saveOrdersDataRury(ordersRury)', context);
    const secondSave = JSON.parse(
        vm.runInContext('JSON.stringify(ordersRury[0].items)', context)
    ) as Array<{ uid: string; ID_PZK: number }>;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(firstSave.map((item) => item.uid).every(Boolean)).toBe(true);
    expect(new Map(secondSave.map((item) => [item.uid, item.ID_PZK]))).toEqual(
        new Map(firstSave.map((item) => [item.uid, item.ID_PZK]))
    );
});

test('studnie mergeują ID_PZK z odpowiedzi zapisu do bieżących pozycji', async () => {
    const fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
            positionIdsByOrder: [{ id: 'order-1', positions: [{ key: 'well-1', ID_PZK: 701 }] }]
        })
    });
    const context = loadScript('studnie/orderHelpers.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn()
    });
    vm.runInContext(
        "ordersStudnie = [{ id: 'order-1', wells: [{ id: 'well-1', dn: 1200 }] }]",
        context
    );

    await vm.runInContext('saveOrdersDataStudnie(ordersStudnie)', context);

    expect(vm.runInContext('ordersStudnie[0].wells[0].ID_PZK', context)).toBe(701);
});

test('studnie nadają i zachowują id oraz ID_PZK po kolejnym zapisie i zmianie kolejności', async () => {
    const idsByWellId = new Map<string, number>();
    let nextId = 702;
    const fetch = jest.fn().mockImplementation(async (_url: string, request: { body: string }) => {
        const payload = JSON.parse(request.body) as {
            data: Array<{ id: string; wells: Array<{ id: string }> }>;
        };
        const positions = payload.data[0].wells.map((well) => {
            if (!idsByWellId.has(well.id)) idsByWellId.set(well.id, nextId++);
            return { key: well.id, ID_PZK: idsByWellId.get(well.id) };
        });
        return {
            ok: true,
            json: async () => ({ positionIdsByOrder: [{ id: 'order-1', positions }] })
        };
    });
    const context = loadScript('studnie/orderHelpers.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn()
    });
    vm.runInContext(
        "ordersStudnie = [{ id: 'order-1', wells: [{ dn: 1200 }, { dn: 800 }] }]",
        context
    );

    await vm.runInContext('saveOrdersDataStudnie(ordersStudnie)', context);
    const firstSave = JSON.parse(
        vm.runInContext('JSON.stringify(ordersStudnie[0].wells)', context)
    ) as Array<{ id: string; ID_PZK: number }>;
    vm.runInContext('ordersStudnie[0].wells.reverse()', context);
    await vm.runInContext('saveOrdersDataStudnie(ordersStudnie)', context);
    const secondSave = JSON.parse(
        vm.runInContext('JSON.stringify(ordersStudnie[0].wells)', context)
    ) as Array<{ id: string; ID_PZK: number }>;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(firstSave.map((well) => well.id).every(Boolean)).toBe(true);
    expect(new Map(secondSave.map((well) => [well.id, well.ID_PZK]))).toEqual(
        new Map(firstSave.map((well) => [well.id, well.ID_PZK]))
    );
});

test('studnie PATCH nadaje stabilny klucz i scala ID_PZK', async () => {
    const fetch = jest.fn().mockImplementation(async (_url: string, request: { body: string }) => {
        const payload = JSON.parse(request.body) as { wells: Array<{ id: string }> };
        return {
            ok: true,
            json: async () => ({
                positionIdsByOrder: [
                    {
                        id: 'order-1',
                        positions: [{ key: payload.wells[0].id, ID_PZK: 703 }]
                    }
                ]
            })
        };
    });
    const context = loadScript('studnie/orderHelpers.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn(),
        measureSingleOrderPayload: jest.fn(),
        markOrderSaved: jest.fn(),
        syncOrdersStudnieEntry: jest.fn()
    });
    vm.runInContext("ordersStudnie = [{ id: 'order-1', wells: [{ dn: 1200 }] }]", context);

    await vm.runInContext(
        'patchSingleOrderStudnie(ordersStudnie[0], { wells: ordersStudnie[0].wells })',
        context
    );

    expect(vm.runInContext('ordersStudnie[0].wells[0].id', context)).toMatch(/^well_/);
    expect(vm.runInContext('ordersStudnie[0].wells[0].ID_PZK', context)).toBe(703);
});

test('studnie single PUT nadaje stabilny klucz i scala ID_PZK', async () => {
    const fetch = jest.fn().mockImplementation(async (_url: string, request: { body: string }) => {
        const payload = JSON.parse(request.body) as {
            data: Array<{ id: string; wells: Array<{ id: string }> }>;
        };
        return {
            ok: true,
            json: async () => ({
                positionIdsByOrder: [
                    {
                        id: payload.data[0].id,
                        positions: [{ key: payload.data[0].wells[0].id, ID_PZK: 704 }]
                    }
                ]
            })
        };
    });
    const context = loadScript('studnie/orderHelpers.js', {
        window: {},
        fetch,
        authHeaders: () => ({}),
        logger,
        showToast: jest.fn(),
        markOrderSaved: jest.fn()
    });
    vm.runInContext("ordersStudnie = [{ id: 'order-1', wells: [{ dn: 1200 }] }]", context);

    await vm.runInContext('putSingleOrderStudnie(ordersStudnie[0])', context);

    expect(vm.runInContext('ordersStudnie[0].wells[0].id', context)).toMatch(/^well_/);
    expect(vm.runInContext('ordersStudnie[0].wells[0].ID_PZK', context)).toBe(704);
});
