import {
    createOrderPositionIdAllocator,
    IdPzkAllocatorError
} from '../../src/services/idPzkAllocator';

describe('ID_PZK batch allocator', () => {
    test('reserves 1038 identifiers with one PostgreSQL call', async () => {
        const query = jest.fn().mockResolvedValue({
            rows: Array.from({ length: 1038 }, (_value, index) => ({ id: String(index + 1) }))
        });
        const allocator = createOrderPositionIdAllocator({ query } as never);

        const ids = await allocator.allocateMany(1038);

        expect(ids).toHaveLength(1038);
        expect(ids[0]).toBe(1n);
        expect(ids[1037]).toBe(1038n);
        expect(query).toHaveBeenCalledTimes(1);
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('allocate_order_position_ids'),
            [1038]
        );
    });

    test('rejects invalid reservation sizes before contacting PostgreSQL', async () => {
        const query = jest.fn();
        const allocator = createOrderPositionIdAllocator({ query } as never);

        await expect(allocator.allocateMany(0)).rejects.toBeInstanceOf(IdPzkAllocatorError);
        await expect(allocator.allocateMany(100_001)).rejects.toBeInstanceOf(IdPzkAllocatorError);
        expect(query).not.toHaveBeenCalled();
    });

    test('rejects incomplete ranges from PostgreSQL', async () => {
        const allocator = createOrderPositionIdAllocator({
            query: jest.fn().mockResolvedValue({ rows: [{ id: '1' }] })
        } as never);

        await expect(allocator.allocateMany(2)).rejects.toThrow(
            'Alokator ID_PZK nie zwrócił całego zakresu'
        );
    });
});
