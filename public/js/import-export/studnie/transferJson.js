window.StudnieTransferJson = {
    async exportOffer(offerId) {
        const offer = await JsonOfferTransfer.fetchOffer('studnie', offerId);
        const orders = await JsonOfferTransfer.fetchOrders('studnie', offerId);
        const payload = JsonOfferTransfer.buildPayload('studnie', offer, orders);
        const safeNumber =
            typeof window !== 'undefined' &&
            window.ExportFilenames &&
            window.ExportFilenames.pickPart
                ? window.ExportFilenames.pickPart([offer.offer_number, offer.number, offerId])
                : String(offer.offer_number || offer.number || offerId).replace(
                      /[^a-zA-Z0-9_-]/g,
                      '_'
                  );
        const date = (offer.createdAt || '').slice(0, 10) || 'unknown';
        JsonOfferTransfer.downloadFile(payload, 'studnie_' + safeNumber + '_' + date + '.json');

        await fetch('/api/feature-flags/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                entityType: 'studnia_oferta',
                entityId: offerId,
                action: 'export.transfer',
                details: { module: 'studnie', offerNumber: safeNumber, ordersCount: orders.length }
            })
        });
    },

    async findOfferByNumber(number) {
        return (
            XlsxImportShared.getLoadedOffers().find(
                (o) => o.offer_number === number || o.number === number
            ) || null
        );
    },

    async importOffer(file) {
        const json = await JsonOfferTransfer.readFile(file);

        const existing = await this.findOfferByNumber(json.offer.offer_number || json.offer.number);
        let targetId = json.offer.id;
        let action = 'create';

        if (existing) {
            const choice = await ConflictModal.show(json.offer.offer_number || json.offer.number);
            if (choice === 'skip') return { skipped: true };
            if (choice === 'overwrite') {
                action = 'overwrite';
                targetId = existing.id;
            }
            if (choice === 'clone') {
                action = 'clone';
                targetId = undefined;
                json.offer.offer_number = (json.offer.offer_number || '') + '-2';
                json.offer.number = (json.offer.number || '') + '-2';
            }
        }

        const importPayload = {
            id: targetId,
            number: json.offer.offer_number || json.offer.number || json.offer.number,
            status: json.offer.status || 'draft',
            transportCost: json.offer.transportCost || 0
        };

        if (json.offer.data && typeof json.offer.data === 'object') {
            Object.assign(importPayload, json.offer.data);
        }
        importPayload.id = targetId;

        importPayload.wells = json.offer.wells || json.offer.data?.wells || [];

        try {
            const ordersToImport = await JsonOfferTransfer.prepareOrdersForOffer(
                'studnie',
                json.orders || [],
                action,
                targetId,
                json.offer.offer_number || json.offer.number
            );
            const resp = await fetch('/api/offers-studnie', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ data: [importPayload] })
            });
            if (!resp.ok) {
                const err = await resp.json();
                throw new Error(err.error || 'Blad importu oferty studni');
            }
            const result = await resp.json();
            const newOfferId = result.results?.[0]?.id;

            if (!newOfferId) throw new Error('Serwer nie zwrócił identyfikatora zapisanej oferty.');

            const orders = ordersToImport.map((order) => {
                const { data, id, status, createdAt } = JsonOfferTransfer.extractOrderData(order);
                return {
                    ...data,
                    id,
                    status: status || 'new',
                    createdAt,
                    offerStudnieId: newOfferId
                };
            });
            if (orders.length > 0) {
                try {
                    const orderResponse = await fetch('/api/orders-studnie', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ data: orders })
                    });
                    if (!orderResponse.ok) throw new Error('HTTP ' + orderResponse.status);
                } catch (error) {
                    return {
                        error: true,
                        offerId: newOfferId,
                        message:
                            'Oferta została zapisana. Nie potwierdzono zapisu zamówień (' +
                            error.message +
                            '). Sprawdź ofertę przed ponowieniem importu.'
                    };
                }
            }

            await fetch('/api/feature-flags/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    entityType: 'studnia_oferta',
                    entityId: newOfferId || '',
                    action: 'import.transfer',
                    details: {
                        module: 'studnie',
                        originalNumber: json.offer.offer_number,
                        ordersCount: (json.orders || []).length,
                        source: 'transfer'
                    }
                })
            });

            return { success: true, action, offerId: newOfferId };
        } catch (err) {
            return { error: true, message: err.message };
        }
    },

    async exportOrder(orderId) {
        const order = await JsonOfferTransfer.fetchOrder('studnie', orderId);
        const payload = JsonOfferTransfer.buildOrderPayload('studnie', order);
        const safeNumber =
            typeof window !== 'undefined' &&
            window.ExportFilenames &&
            window.ExportFilenames.pickPart
                ? window.ExportFilenames.pickPart([order.orderNumber, orderId])
                : String(order.orderNumber || orderId).replace(/[^a-zA-Z0-9_-]/g, '_');
        const date = (order.createdAt || '').slice(0, 10) || 'unknown';
        JsonOfferTransfer.downloadFile(
            payload,
            'zamowienie_studnie_' + safeNumber + '_' + date + '.json'
        );

        await fetch('/api/feature-flags/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                entityType: 'order',
                entityId: orderId,
                action: 'export.transfer',
                details: { module: 'studnie', orderNumber: safeNumber }
            })
        });
    },

    async importOrder(file) {
        const json = await JsonOfferTransfer.readFile(file);
        const order = json.order;

        const orderPayload = {
            id: order.id,
            offerStudnieId: order.offerStudnieId || order.offerId,
            status: order.status || 'new',
            createdAt: order.createdAt,
            ...Object.fromEntries(
                Object.entries(order).filter(
                    ([k]) =>
                        ![
                            'id',
                            'type',
                            'offerStudnieId',
                            'offerId',
                            'status',
                            'createdAt',
                            'userId'
                        ].includes(k)
                )
            )
        };

        try {
            const resp = await fetch('/api/orders-studnie', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ data: [orderPayload] })
            });
            if (!resp.ok) {
                const err = await resp.json();
                throw new Error(err.error || 'Blad importu zamowienia studni');
            }

            await fetch('/api/feature-flags/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    entityType: 'order',
                    entityId: order.id,
                    action: 'import.transfer',
                    details: {
                        module: 'studnie',
                        orderNumber: order.orderNumber,
                        source: 'transfer'
                    }
                })
            });

            return { success: true };
        } catch (err) {
            return { error: true, message: err.message };
        }
    }
};
