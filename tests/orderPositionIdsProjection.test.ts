import {
    OrderPositionIdentityError,
    projectOrderPositionIds,
    projectOrderPositionIdsForOrders
} from '../src/services/orderPositionIds';

function buildDb(rows: Array<{ idPzk: bigint; sourceKey: string | null }>) {
    return {
        order_positions: { findMany: jest.fn().mockResolvedValue(rows) }
    } as never;
}

test('projection przerywa, gdy pozycja nie pasuje do istniejącej tożsamości ID_PZK', async () => {
    const db = buildDb([{ idPzk: 501n, sourceKey: 'known-position' }]);

    await expect(
        projectOrderPositionIds(db, {
            kind: 'rury',
            orderId: 'order-1',
            positions: [{ uid: 'unknown-position', ID_PZK: 999 }],
            identityField: 'uid'
        })
    ).rejects.toBeInstanceOf(OrderPositionIdentityError);
});

test('projection przerywa, gdy relacje istnieją, ale JSON nie zawiera tablicy pozycji', async () => {
    const db = buildDb([{ idPzk: 501n, sourceKey: 'known-position' }]);

    await expect(
        projectOrderPositionIds(db, {
            kind: 'rury',
            orderId: 'order-1',
            positions: null,
            identityField: 'uid'
        })
    ).rejects.toBeInstanceOf(OrderPositionIdentityError);
});

test('projection listy przerywa, gdy pozycja nie pasuje do ID_PZK zamówienia', async () => {
    const db = {
        order_positions: {
            findMany: jest.fn().mockResolvedValue([
                {
                    idPzk: 501n,
                    sourceKey: 'known-position',
                    ruryOrderId: 'order-1',
                    studnieOrderId: null
                }
            ])
        }
    } as never;

    await expect(
        projectOrderPositionIdsForOrders(db, {
            kind: 'rury',
            identityField: 'uid',
            orders: [{ orderId: 'order-1', positions: [{ uid: 'unknown-position' }] }]
        })
    ).rejects.toBeInstanceOf(OrderPositionIdentityError);
});

test('projection legacy bez relacyjnych tożsamości nie ufa ID_PZK z JSON', async () => {
    const db = buildDb([]);

    await expect(
        projectOrderPositionIds(db, {
            kind: 'rury',
            orderId: 'order-1',
            positions: [{ uid: 'legacy-position', ID_PZK: 999, productId: 'p-1' }],
            identityField: 'uid'
        })
    ).resolves.toEqual([{ uid: 'legacy-position', productId: 'p-1' }]);
});

test('projection nie pomija nieprawidłowej pozycji legacy bez rekordu relacyjnego', async () => {
    const db = buildDb([]);

    await expect(
        projectOrderPositionIds(db, {
            kind: 'rury',
            orderId: 'order-1',
            positions: [null],
            identityField: 'uid'
        })
    ).rejects.toBeInstanceOf(OrderPositionIdentityError);
});

test('projection listy nie pomija nieprawidłowej pozycji legacy', async () => {
    const db = {
        order_positions: { findMany: jest.fn().mockResolvedValue([]) }
    } as never;

    await expect(
        projectOrderPositionIdsForOrders(db, {
            kind: 'rury',
            identityField: 'uid',
            orders: [{ orderId: 'order-1', positions: [null] }]
        })
    ).rejects.toBeInstanceOf(OrderPositionIdentityError);
});
