window.RuryTransferJson = {
    async exportOffer(offerId) {
        const offer = await JsonOfferTransfer.fetchOffer('rury', offerId);
        const orders = await JsonOfferTransfer.fetchOrders('rury', offerId);
        const payload = JsonOfferTransfer.buildPayload('rury', offer, orders);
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
        JsonOfferTransfer.downloadFile(payload, 'rury_' + safeNumber + '_' + date + '.json');

        await fetch('/api/feature-flags/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                entityType: 'offer',
                entityId: offerId,
                action: 'export.transfer',
                details: { module: 'rury', offerNumber: safeNumber, ordersCount: orders.length }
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

        const excludedOfferFields = [
            'id',
            'type',
            'userId',
            'title',
            'price',
            'createdAt',
            'updatedAt',
            'lastEditedBy',
            'history',
            'pricelistVersionId',
            'version'
        ];
        const offerFields = Object.fromEntries(
            Object.entries(json.offer).filter(([key]) => !excludedOfferFields.includes(key))
        );
        const importPayload = {
            ...offerFields,
            id: targetId,
            offer_number: json.offer.offer_number || json.offer.number,
            number: json.offer.number,
            status: json.offer.status || 'draft',
            transportCost: json.offer.transportCost || 0,
            items: (json.offer.items || []).map((item) => {
                const itemFields = Object.fromEntries(
                    Object.entries(item).filter(([key]) => key !== 'id')
                );
                return {
                    ...itemFields,
                    unitPrice: item.unitPrice ?? item.price ?? 0
                };
            })
        };

        try {
            const ordersToImport = await JsonOfferTransfer.prepareOrdersForOffer(
                'rury',
                json.orders || [],
                action,
                targetId,
                json.offer.offer_number || json.offer.number
            );
            const resp = await fetch('/api/offers-rury', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ data: [importPayload] })
            });
            if (!resp.ok) {
                const err = await resp.json();
                throw new Error(err.error || 'Blad importu oferty');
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
                    offerId: newOfferId
                };
            });
            if (orders.length > 0) {
                try {
                    const orderResponse = await fetch('/api/orders-rury', {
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
                    entityType: 'offer',
                    entityId: newOfferId || '',
                    action: 'import.transfer',
                    details: {
                        module: 'rury',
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
        const order = await JsonOfferTransfer.fetchOrder('rury', orderId);
        const payload = JsonOfferTransfer.buildOrderPayload('rury', order);
        const safeNumber =
            typeof window !== 'undefined' &&
            window.ExportFilenames &&
            window.ExportFilenames.pickPart
                ? window.ExportFilenames.pickPart([order.orderNumber, orderId])
                : String(order.orderNumber || orderId).replace(/[^a-zA-Z0-9_-]/g, '_');
        const date = (order.createdAt || '').slice(0, 10) || 'unknown';
        JsonOfferTransfer.downloadFile(
            payload,
            'zamowienie_rury_' + safeNumber + '_' + date + '.json'
        );

        await fetch('/api/feature-flags/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                entityType: 'order',
                entityId: orderId,
                action: 'export.transfer',
                details: { module: 'rury', orderNumber: safeNumber }
            })
        });
    },

    async importOrder(file) {
        const json = await JsonOfferTransfer.readFile(file);
        const order = json.order;

        const orderPayload = {
            id: order.id,
            offerId: order.offerId,
            status: order.status || 'new',
            createdAt: order.createdAt,
            ...Object.fromEntries(
                Object.entries(order).filter(
                    ([k]) => !['id', 'type', 'offerId', 'status', 'createdAt', 'userId'].includes(k)
                )
            )
        };

        try {
            const resp = await fetch('/api/orders-rury', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ data: [orderPayload] })
            });
            if (!resp.ok) {
                const err = await resp.json();
                throw new Error(err.error || 'Blad importu zamowienia');
            }

            await fetch('/api/feature-flags/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    entityType: 'order',
                    entityId: order.id,
                    action: 'import.transfer',
                    details: { module: 'rury', orderNumber: order.orderNumber, source: 'transfer' }
                })
            });

            return { success: true };
        } catch (err) {
            return { error: true, message: err.message };
        }
    }
};
