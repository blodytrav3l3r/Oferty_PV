import type { Prisma } from '../prismaClient';
import { canReadOrderWithOfferShare } from '../utils/ownership';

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
    input: PositionLinkInput,
    user: Parameters<typeof canReadOrderWithOfferShare>[0]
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

    const sourceOrder = await tx.orders_studnie_rel.findUnique({
        where: { id: orderId },
        select: { userId: true }
    });
    if (!sourceOrder) {
        throw { status: 404, message: 'Zamówienie klienta nie zostało znalezione' };
    }
    if (
        !(await canReadOrderWithOfferShare(user, sourceOrder.userId, 'order_studnie', orderId, tx))
    ) {
        throw { status: 404, message: 'Zamówienie klienta nie zostało znalezione' };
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
