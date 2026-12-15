import { allocateOrderPositionIds } from '../../src/services/idPzkAllocator';
import {
    projectLubricantSnapshotWithPositionId,
    syncLubricantOrderPositionId
} from '../../src/services/orderPositionIds';

jest.mock('../../src/services/orderPositionSubitems', () => ({
    attachStudniePositionSubitems: jest.fn(),
    loadStudnieSubitems: jest.fn(),
    saveStudniePositionSubitems: jest.fn()
}));

jest.mock('../../src/services/idPzkAllocator', () => ({
    allocateOrderPositionIds: jest.fn()
}));

const allocateMock = jest.mocked(allocateOrderPositionIds);

function makeDb(existing: Array<{ idPzk: bigint }> = []) {
    return {
        order_positions: {
            findMany: jest.fn().mockResolvedValue(existing),
            create: jest.fn().mockResolvedValue({}),
            deleteMany: jest.fn().mockResolvedValue({ count: 0 })
        },
        lubricant_order_positions: {
            create: jest.fn().mockResolvedValue({})
        }
    };
}

describe('syncLubricantOrderPositionId', () => {
    beforeEach(() => allocateMock.mockReset());

    test('tworzy niezależną pozycję z ID nadanym przez allocator', async () => {
        allocateMock.mockResolvedValue([501n]);
        const db = makeDb();

        const result = await syncLubricantOrderPositionId(db as never, {
            kind: 'rury',
            orderId: 'order-1',
            enabled: true
        });

        expect(result).toBe(501);
        expect(allocateMock).toHaveBeenCalledWith(1);
        expect(db.order_positions.create).toHaveBeenCalledWith({
            data: {
                idPzk: 501n,
                kind: 'lubricant',
                ruryOrderId: 'order-1',
                sourceKey: null,
                ordinal: 2147483647
            }
        });
        expect(db.lubricant_order_positions.create).toHaveBeenCalledWith({
            data: { idPzk: 501n, kind: 'lubricant' }
        });
    });

    test('zachowuje istniejące ID i usuwa pozycję po wyłączeniu środka', async () => {
        const existing = [{ idPzk: 502n }];
        const db = makeDb(existing);

        await expect(
            syncLubricantOrderPositionId(db as never, {
                kind: 'studnie',
                orderId: 'order-2',
                enabled: true
            })
        ).resolves.toBe(502);
        await expect(
            syncLubricantOrderPositionId(db as never, {
                kind: 'studnie',
                orderId: 'order-2',
                enabled: false
            })
        ).resolves.toBeNull();

        expect(allocateMock).not.toHaveBeenCalled();
        expect(db.order_positions.deleteMany).toHaveBeenCalledWith({
            where: { idPzk: { in: [502n] } }
        });
    });
});

describe('projectLubricantSnapshotWithPositionId', () => {
    test('nie ufa ID z JSON i dodaje tylko identyfikator z relacji serwerowej', () => {
        const snapshot = { enabled: true, ID_PZK: 999, productIndex: 'Y-S-ADHP', quantityKg: 5 };

        expect(projectLubricantSnapshotWithPositionId(snapshot, null)).toEqual({
            enabled: true,
            quantityKg: 5
        });
        expect(projectLubricantSnapshotWithPositionId(snapshot, 812)).toEqual({
            enabled: true,
            quantityKg: 5,
            ID_PZK: 812
        });
    });
});
