import type { Prisma } from '../prismaClient';

interface PositionLinkInput {
    oldIdPzk?: bigint | null;
    oldOrderId?: string | null;
    oldWellId?: string | null;
    orderId?: string | null;
    wellId?: string | null;
}

interface PositionLink {
    idPzk: bigint | null;
    orderId: string;
    wellId: string;
}

export async function resolveProductionOrderPosition(
    tx: Prisma.TransactionClient,
    input: PositionLinkInput
): Promise<PositionLink> {
    const orderId = input.orderId === undefined ? input.oldOrderId || '' : input.orderId || '';
    const wellId = input.wellId === undefined ? input.oldWellId || '' : input.wellId || '';

    if (!orderId) {
        if (input.oldIdPzk != null) {
            throw positionConflict('Powiązanie PZ z pozycją zamówienia jest trwałe.');
        }
        return { idPzk: null, orderId, wellId };
    }
    if (!wellId) {
        throw positionConflict('Zamówienie PZ musi wskazywać konkretną studnię.');
    }

    const position = await tx.order_positions.findFirst({
        where: { kind: 'studnie', studnieOrderId: orderId, sourceKey: wellId },
        select: { idPzk: true }
    });
    if (!position || (input.oldIdPzk != null && input.oldIdPzk !== position.idPzk)) {
        throw positionConflict('Nie można jednoznacznie dopasować pozycji studni do PZ.');
    }

    return { idPzk: position.idPzk, orderId, wellId };
}

function positionConflict(message: string) {
    return { status: 409, code: 'POSITION_LINK_CONFLICT', message };
}
