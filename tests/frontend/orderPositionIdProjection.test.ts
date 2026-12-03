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
