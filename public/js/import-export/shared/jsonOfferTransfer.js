window.JsonOfferTransfer = {
    SCHEMA_VERSION: 1,
    OFFER_KIND: 'sok-offer-transfer',
    ORDER_KIND: 'sok-order-transfer',
    // Legacy `kind` sprzed rebrandingu — import starych eksportów musi działać.
    LEGACY_OFFER_KINDS: ['witros-offer-transfer'],
    LEGACY_ORDER_KINDS: ['witros-order-transfer'],

    isOfferKind(kind) {
        return kind === this.OFFER_KIND || this.LEGACY_OFFER_KINDS.indexOf(kind) !== -1;
    },

    isOrderKind(kind) {
        return kind === this.ORDER_KIND || this.LEGACY_ORDER_KINDS.indexOf(kind) !== -1;
    },

    async fetchOffer(module, offerId) {
        const base = module === 'studnie' ? '/api/offers-rury/studnie' : '/api/offers-rury';
        const r = await fetch(base + '/' + offerId, { credentials: 'include' });
        if (!r.ok) throw new Error('Nie znaleziono oferty (ID: ' + offerId + ')');
        const j = await r.json();
        return j.data;
    },

    async fetchOrders(module, offerId) {
        const base = module === 'studnie' ? '/api/orders-studnie' : '/api/orders-rury';
        const r = await fetch(base + '?ids=' + encodeURIComponent(offerId), {
            credentials: 'include'
        });
        if (!r.ok) throw new Error('Nie udało się pobrać zamówień powiązanych z ofertą');
        const j = await r.json();
        return j.data || [];
    },

    buildPayload(module, offer, orders) {
        return {
            kind: this.OFFER_KIND,
            schemaVersion: this.SCHEMA_VERSION,
            module: module,
            exportedAt: new Date().toISOString(),
            exportedBy:
                (window.appState &&
                    window.appState.currentUser &&
                    window.appState.currentUser.id) ||
                null,
            offer: offer,
            orders: orders
        };
    },

    validatePayload(json) {
        if (!json || typeof json !== 'object') throw new Error('Nieprawidłowy format pliku');
        if (!this.isOfferKind(json.kind))
            throw new Error('Plik nie jest plikiem transferu ofert (brak nagłówka kind)');
        if (typeof json.schemaVersion !== 'number' || json.schemaVersion > this.SCHEMA_VERSION) {
            throw new Error('Nieobsługiwana wersja schematu (' + json.schemaVersion + ')');
        }
        if (!json.module || !json.offer) {
            throw new Error('Plik nie zawiera wymaganych pól: module, offer');
        }
        return true;
    },

    async _fetchOrdersFlat(module) {
        const base = module === 'studnie' ? '/api/orders-studnie' : '/api/orders-rury';
        const r = await fetch(base + '?t=' + Date.now(), { credentials: 'include' });
        if (!r.ok) throw new Error('Nie znaleziono zamówień');
        const j = await r.json();
        return j.data || [];
    },

    async fetchOrder(module, orderId) {
        const orders = await this._fetchOrdersFlat(module);
        const order = orders.find((o) => o.id === orderId);
        if (!order) throw new Error('Nie znaleziono zamówienia (ID: ' + orderId + ')');
        return order;
    },

    async fetchOrderByNumber(module, orderNumber) {
        const orders = await this._fetchOrdersFlat(module);
        return orders.find((o) => o.orderNumber === orderNumber) || null;
    },

    buildOrderPayload(module, order) {
        return {
            kind: this.ORDER_KIND,
            schemaVersion: this.SCHEMA_VERSION,
            module: module,
            exportedAt: new Date().toISOString(),
            exportedBy:
                (window.appState &&
                    window.appState.currentUser &&
                    window.appState.currentUser.id) ||
                null,
            order: order
        };
    },

    extractOrderData(order) {
        const sourceData =
            order.data && typeof order.data === 'object' && !Array.isArray(order.data)
                ? order.data
                : order;
        const data = Object.fromEntries(
            Object.entries(sourceData).filter(
                ([key]) =>
                    ![
                        'id',
                        'type',
                        'userId',
                        'offerId',
                        'offerStudnieId',
                        'status',
                        'createdAt',
                        'version',
                        'pricelistVersionId'
                    ].includes(key)
            )
        );
        return {
            data,
            id: order.id || sourceData.id,
            status: order.status || sourceData.status,
            createdAt: order.createdAt || sourceData.createdAt
        };
    },

    async prepareOrdersForOffer(module, orders, action, targetOfferId, offerNumber) {
        if (orders.length === 0) return orders;
        if (action !== 'clone') {
            const existingOrders = await this._fetchOrdersFlat(module);
            const conflicts = orders.filter((order) => {
                const { id } = this.extractOrderData(order);
                const existing = existingOrders.find((candidate) => candidate.id === id);
                return existing && (action !== 'overwrite' || existing.offerId !== targetOfferId);
            });
            if (conflicts.length > 0) {
                throw new Error(
                    'ID zamówienia z pliku istnieje już przy innej ofercie. Wybierz „Klonuj”, aby nadać nowe ID i numery.'
                );
            }
            return orders;
        }
        const userId = window.appState?.currentUser?.id;
        if (!userId)
            throw new Error('Brak zalogowanego użytkownika do nadania nowych numerów zamówień');

        const clonedOrders = [];
        for (const order of orders) {
            const { data } = this.extractOrderData(order);
            const number = await this.claimOrderNumber(module, userId, order.id);
            const id = window.crypto?.randomUUID?.();
            if (!id) throw new Error('Przeglądarka nie może wygenerować identyfikatora zamówienia');
            clonedOrders.push({
                ...data,
                id,
                offerNumber,
                orderNumber: number,
                status: 'new',
                createdAt: new Date().toISOString()
            });
        }
        return clonedOrders;
    },

    async claimOrderNumber(module, userId, sourceOrderId) {
        const base =
            module === 'studnie'
                ? '/api/orders-studnie/claim-number/'
                : '/api/orders-rury/claim-rury-number/';
        const requestId = window.crypto?.randomUUID?.();
        if (!requestId)
            throw new Error('Przeglądarka nie może przygotować bezpiecznego żądania numeracji');
        const response = await fetch(base + encodeURIComponent(userId), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': requestId
            },
            credentials: 'include',
            body: JSON.stringify({ sourceOrderId })
        });
        const result = await response.json();
        if (!response.ok || !result.number) {
            throw new Error(result.error || 'Nie udało się nadać nowego numeru zamówienia');
        }
        return result.number;
    },

    validateOrderPayload(json) {
        if (!json || typeof json !== 'object') throw new Error('Nieprawidłowy format pliku');
        if (!this.isOrderKind(json.kind))
            throw new Error('Plik nie jest plikiem transferu zamówienia (brak nagłówka kind)');
        if (typeof json.schemaVersion !== 'number' || json.schemaVersion > this.SCHEMA_VERSION) {
            throw new Error('Nieobsługiwana wersja schematu (' + json.schemaVersion + ')');
        }
        if (!json.module || !json.order) {
            throw new Error('Plik nie zawiera wymaganych pól: module, order');
        }
        return true;
    },

    downloadFile(payload, fileName) {
        const exportPayload =
            typeof window.roundMoneyFieldsDeep === 'function'
                ? window.roundMoneyFieldsDeep(payload)
                : payload;
        const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
            type: 'application/json'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'oferta_transfer.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    },

    readFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const json = JSON.parse(e.target.result);
                    if (this.isOrderKind(json.kind)) {
                        this.validateOrderPayload(json);
                    } else {
                        this.validatePayload(json);
                    }
                    resolve(json);
                } catch (err) {
                    reject(new Error(err.message));
                }
            };
            reader.onerror = () => reject(new Error('Nie udało się odczytać pliku'));
            reader.readAsText(file);
        });
    }
};
