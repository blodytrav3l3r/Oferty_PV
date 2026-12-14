// @ts-check
/* ===== ZAMÓWIENIA RUR — CRUD ===== */

let ordersRury = [];
window.pendingOrderCreationData = null;

function hasStableRuryOrderItemUids(orders) {
    if (!Array.isArray(orders)) return true;
    return orders.every((order) => {
        if (!Array.isArray(order.items)) return true;
        const seen = new Set();
        return order.items.every((item) => {
            if (!item || typeof item !== 'object' || typeof item.uid !== 'string' || !item.uid) {
                return false;
            }
            if (seen.has(item.uid)) return false;
            seen.add(item.uid);
            return true;
        });
    });
}

function assignNewRuryOrderItemUids(items, rejectKnownIdPzk = false) {
    const seen = new Set();
    return items.map((item) => {
        if (!item || typeof item !== 'object') {
            throw new Error('Pozycja zamówienia rur ma nieprawidłową strukturę');
        }
        if (typeof item.uid === 'string' && item.uid) {
            if (seen.has(item.uid)) throw new Error('Powielony klucz uid w pozycji zamówienia rur');
            seen.add(item.uid);
            return item;
        }
        if (rejectKnownIdPzk && item.ID_PZK !== undefined && item.ID_PZK !== null) {
            throw new Error('Pozycja z ID_PZK nie ma stabilnego klucza uid');
        }
        let uid;
        do {
            uid = `rur_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
        } while (seen.has(uid));
        seen.add(uid);
        return { ...item, uid };
    });
}

function prepareRuryOrderPositions(orders) {
    if (!Array.isArray(orders)) return orders;
    return orders.map((order) =>
        Array.isArray(order.items)
            ? { ...order, items: assignNewRuryOrderItemUids(order.items, true) }
            : order
    );
}

async function loadOrdersRury() {
    try {
        const res = await fetchWithTimeout('/api/orders-rury', { headers: authHeaders() });
        const json = await res.json();
        ordersRury = json.data || [];
        return ordersRury;
    } catch (err) {
        logger.error('orderCrud', 'Błąd ładowania zamówień rur:', err);
        return [];
    }
}

async function saveOrdersDataRury(data) {
    try {
        const requestData = prepareRuryOrderPositions(data);
        if (!hasStableRuryOrderItemUids(requestData)) {
            throw new Error('Pozycja zamówienia rur nie ma unikalnego klucza uid');
        }
        const requestOrdersById = new Map(requestData.map((order) => [order.id, order]));
        ordersRury = ordersRury.map((order) => requestOrdersById.get(order.id) || order);
        const res = await fetch('/api/orders-rury', {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ data: requestData })
        });
        if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            // P0-D2: konflikt wersji — serwer wygrywa, odśwież listę.
            // Twarda blokada 423: zapis odrzucony, lista odświeżona.
            // Detekcja strukturalna (status/code), nigdy tekst komunikatu.
            if (res.status === 409 || errBody.code === 'VERSION_CONFLICT') {
                const err =
                    /** @type {Error & {status?: number, code?: string, serverVersion?: number}} */ (
                        new Error(errBody.error || 'Zamówienie zmieniono w międzyczasie')
                    );
                err.status = 409;
                err.code = errBody.code || 'VERSION_CONFLICT';
                err.serverVersion = errBody.serverVersion;
                try {
                    await loadOrdersRury();
                } catch (_e) {
                    /* lista mogła się nie odświeżyć — toast poniżej wystarczy */
                }
                if (typeof showToast === 'function')
                    showToast(
                        'Zamówienie zmieniono w międzyczasie — wczytano aktualną wersję. Niezapisane zmiany zachowane w drafcie.',
                        'warning'
                    );
                throw err;
            }
            if (res.status === 423 || errBody.code === 'DOC_LOCKED') {
                const holderName =
                    window.lockService && errBody.holder
                        ? window.lockService.describeHolder(errBody.holder).name
                        : 'inny użytkownik';
                const err =
                    /** @type {Error & {status?: number, code?: string, holder?: object}} */ (
                        new Error(errBody.error || 'Dokument edytuje ' + holderName)
                    );
                err.status = 423;
                err.code = errBody.code || 'DOC_LOCKED';
                if (errBody.holder) err.holder = errBody.holder;
                try {
                    await loadOrdersRury();
                } catch (_e) {
                    /* lista mogła się nie odświeżyć — toast poniżej wystarczy */
                }
                if (typeof showToast === 'function')
                    showToast(
                        'Zapis odrzucony — dokument edytuje ' +
                            holderName +
                            '. Skopiuj swoje zmiany. Niezapisane zmiany zachowane w drafcie.',
                        'warning'
                    );
                throw err;
            }
            throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const savedBody = await res.json().catch(() => ({}));
        const savedEntryByOrderId = new Map(
            (Array.isArray(savedBody.positionIdsByOrder) ? savedBody.positionIdsByOrder : []).map(
                (entry) => [entry.id, entry]
            )
        );
        if (savedEntryByOrderId.size > 0) {
            ordersRury = ordersRury.map((order) => {
                const savedEntry = savedEntryByOrderId.get(order.id);
                if (!savedEntry) return order;
                const savedPositions = Array.isArray(savedEntry.positions)
                    ? savedEntry.positions
                    : [];
                const savedByUid = new Map(
                    savedPositions.map((position) => [position.key, position])
                );
                const lubricant = order.lubricant;
                const safeLubricant =
                    lubricant && typeof lubricant === 'object'
                        ? Object.fromEntries(
                              Object.entries(lubricant).filter(([key]) => key !== 'ID_PZK')
                          )
                        : lubricant;
                return {
                    ...order,
                    ...(Array.isArray(order.items)
                        ? {
                              items: order.items.map((item) => {
                                  const uid = String(item.uid ?? '');
                                  const saved = savedByUid.get(uid);
                                  const { ID_PZK: _oldId, ...rest } = item;
                                  if (!saved || !Number.isSafeInteger(saved.ID_PZK)) return rest;
                                  return {
                                      ...rest,
                                      ...(uid || typeof saved.key !== 'string'
                                          ? {}
                                          : { uid: saved.key }),
                                      ID_PZK: saved.ID_PZK
                                  };
                              })
                          }
                        : {}),
                    ...(safeLubricant && typeof safeLubricant === 'object'
                        ? {
                              lubricant: Number.isSafeInteger(savedEntry.lubricantID_PZK)
                                  ? { ...safeLubricant, ID_PZK: savedEntry.lubricantID_PZK }
                                  : safeLubricant
                          }
                        : {})
                };
            });
        }
        return res;
    } catch (err) {
        logger.error('orderCrud', 'Błąd zapisu zamówień rur:', err);
        if (
            err?.status !== 409 &&
            err?.code !== 'VERSION_CONFLICT' &&
            err?.status !== 423 &&
            err?.code !== 'DOC_LOCKED'
        )
            showToast('Błąd zapisu zamówień', 'error');
        throw err;
    }
}

function getOrdersForOffer(offerId) {
    if (!ordersRury || !offerId) return [];
    return ordersRury.filter((o) => o.offerId === offerId || o.id === offerId);
}
window.getOrdersForOffer = getOrdersForOffer;

async function createOrderFromOffer() {
    if (!editingOfferId) {
        showToast('Najpierw zapisz ofertę', 'error');
        return;
    }

    const number = document.getElementById('offer-number').value.trim();
    if (!number) {
        showToast('Błąd: Brak numeru oferty', 'error');
        return;
    }

    const offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(editingOfferId)
            : offers.find((o) => o.id === editingOfferId);
    if (!offer) {
        showToast('Nie znaleziono oferty', 'error');
        return;
    }

    if (!ordersRury || ordersRury.length === 0) {
        ordersRury = await loadOrdersRury();
    }
    const existingOrdersForOffer = getOrdersForOffer(offer.id);

    const selectedItems =
        typeof collectSelectedItemsForOrder === 'function' ? collectSelectedItemsForOrder() : [];
    if (selectedItems.length === 0) {
        showToast('Zaznacz co najmniej jeden produkt do zamówienia', 'warning');
        return;
    }

    const lubricantPackageInput = document.getElementById('offer-summary-lubricant-packages');
    const lubricantPackageCount = lubricantPackageInput
        ? Number(lubricantPackageInput.value)
        : undefined;
    if (
        lubricantPackageInput &&
        (!Number.isSafeInteger(lubricantPackageCount) || lubricantPackageCount < 1)
    ) {
        showToast('Podaj dodatnią, całkowitą liczbę wiaderek środka poślizgowego', 'warning');
        lubricantPackageInput.focus();
        return;
    }

    let selectedItemsClone;
    try {
        selectedItemsClone = structuredClone(selectedItems);
    } catch (_e) {
        showToast('Nie można przetworzyć wybranych elementów', 'error');
        return;
    }

    window.pendingOrderCreationData = {
        offer,
        selectedItems: selectedItemsClone,
        lubricantPackageCount,
        kartaBudowyTemplateOrders: existingOrdersForOffer
    };

    if (typeof showSection === 'function') showSection('builder');
    if (typeof goToPhase === 'function') {
        goToPhase(4);
    }
}
window.createOrderFromOffer = createOrderFromOffer;

async function finalizeOrderFromOffer(offer, kartaBudowyData) {
    const orderId = 'order_rury_' + Date.now();
    const savedOffer =
        offer?.id && typeof getOfferRuryById === 'function'
            ? getOfferRuryById(offer.id) || offer
            : offer;
    const offerNumber = document.getElementById('offer-number')?.value?.trim() || '';

    const clientName = document.getElementById('client-name')?.value?.trim() || '';
    const clientNip = document.getElementById('client-nip')?.value?.trim() || '';
    const clientNumber =
        document.getElementById('client-number')?.value?.trim() ||
        (offer && offer.clientNumber) ||
        '';
    const clientAddress = document.getElementById('client-address')?.value?.trim() || '';
    const clientContact = document.getElementById('client-contact')?.value?.trim() || '';
    const contactApi = window.ClientContacts;
    const contactEditor = document.getElementById('client-contacts');
    const clientContacts = contactApi
        ? contactEditor
            ? contactApi.normalizeContacts(contactApi.collectContacts(contactEditor))
            : contactApi.legacyToContacts(offer)
        : [];
    const contactMirrors = contactApi ? contactApi.contactsToLegacy(clientContacts) : {};
    const investName = document.getElementById('invest-name')?.value?.trim() || '';
    const investAddress = document.getElementById('invest-address')?.value?.trim() || '';
    const investContractor = document.getElementById('invest-contractor')?.value?.trim() || '';
    const investmentFields = getOfferFormFields();
    const notes = document.getElementById('offer-notes')?.value?.trim() || '';
    const transportKm = Number(document.getElementById('transport-km')?.value || 0);
    const transportRate = Number(document.getElementById('transport-rate')?.value || 0);

    const assignedUserId =
        (typeof editingOfferAssignedUserId !== 'undefined' && editingOfferAssignedUserId) ||
        (offer && offer.userId) ||
        (typeof currentUser !== 'undefined' && currentUser && currentUser.id) ||
        null;

    if (!assignedUserId) {
        showToast('Brak opiekuna oferty — nie można nadać numeru zamówienia', 'error');
        return;
    }

    let orderNumber = '';
    try {
        const claimResp = await fetch('/api/orders-rury/claim-rury-number/' + assignedUserId, {
            method: 'POST',
            headers: authHeaders()
        });
        const claimData = await claimResp.json();
        if (claimResp.ok && claimData.number) {
            orderNumber = claimData.number;
        } else {
            showToast('Błąd generowania numeru zamówienia: ' + (claimData.error || ''), 'error');
            return;
        }
    } catch (_e) {
        showToast('Błąd połączenia przy generowaniu numeru zamówienia', 'error');
        return;
    }

    try {
        const snapshotItems = assignNewRuryOrderItemUids(
            structuredClone(
                window.pendingOrderCreationData.selectedItems || getActiveItemsArray() || []
            )
        );

        const lubricantModule = await import('./offerLubricant.js');
        const { originalSnapshot: lubricantOriginalSnapshot, orderSnapshot: lubricantSnapshot } =
            await lubricantModule.snapshotForOrder(
                savedOffer?.lubricant,
                snapshotItems,
                window.pendingOrderCreationData.lubricantPackageCount
            );

        const orderItems = structuredClone(snapshotItems);
        orderItems.forEach((it) => {
            it.orderedQuantity = it.orderedQuantity || it.quantity || 0;
        });

        const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
        const offerTransportCost = importedTransport
            ? Number(importedTransport.cost) || 0
            : Number(offer.transportCost) ||
              (Number(offer.transportCount) || 0) *
                  (Number(offer.transportCostPerTrip) ||
                      Number(offer.transportKm || 0) * Number(offer.transportRate || 0));
        const offerAllocation = projectTransportAllocation(
            offer.items || [],
            offer.transportAllocation,
            offerTransportCost
        );
        const orderTransportProjection = currentRuryTransportSeparate
            ? { valid: true, allocation: { version: 1, items: [] }, transportCost: 0 }
            : allocateRuryOrderTransport(
                  orderItems,
                  offer.items || [],
                  offerAllocation,
                  getOrdersForOffer(offer.id),
                  null
              );
        if (!orderTransportProjection.valid) {
            showToast('Konflikt alokacji transportu: brak wolnej ilości lub groszy', 'error');
            return;
        }
        const orderAllocation = orderTransportProjection.allocation;
        const orderTransportCost = orderTransportProjection.transportCost;

        const orderData = {
            id: orderId,
            offerId: offer.id || editingOfferId,
            offerNumber: offerNumber,
            orderNumber: orderNumber,
            organizationUnit: investmentFields.organizationUnit || '',
            userId: assignedUserId,
            userName:
                (typeof editingOfferAssignedUserName !== 'undefined' &&
                    editingOfferAssignedUserName) ||
                (typeof currentUser !== 'undefined' &&
                    currentUser &&
                    (currentUser.username || '')) ||
                '',
            originalSnapshot: {
                items: snapshotItems,
                lubricant: lubricantOriginalSnapshot,
                transportSourceItems: structuredClone(offer.items || []),
                transportKm,
                transportRate,
                transportMode: offer.transportMode || 'full',
                transportSeparate: !!offer.transportSeparate,
                transportCost: offerTransportCost,
                transportCount: offer.transportCount,
                externalTransportCost: offer.externalTransportCost ?? null,
                ...(!offer.transportSeparate ? { transportAllocation: offerAllocation } : {}),
                zabezpieczenieTransportuEnabled: !!window.zabezpieczenieTransportuEnabled
            },
            clientName,
            clientNip,
            clientNumber,
            clientAddress,
            clientContact,
            clientContacts,
            ...contactMirrors,
            investName,
            investAddress,
            investContractor,
            investStreet: investmentFields.investStreet || '',
            investPostalCode: investmentFields.investPostalCode || '',
            investCity: investmentFields.investCity || '',
            investCountry: investmentFields.investCountry || 'PL',
            investLocationDescription: investmentFields.investLocationDescription || '',
            investContact: investmentFields.investContact || '',
            investContacts: investmentFields.investContacts || [],
            notes,
            transportKm,
            transportRate,
            transportMode: currentRuryTransportMode || 'full',
            transportSeparate: !!currentRuryTransportSeparate,
            transportCost: importedTransport
                ? importedTransport.cost
                : !currentRuryTransportSeparate
                  ? orderTransportCost
                  : undefined,
            transportCount: importedTransport ? importedTransport.count : undefined,
            externalTransportCost: importedTransport ? importedTransport.cost : null,
            ...(!currentRuryTransportSeparate ? { transportAllocation: orderAllocation } : {}),
            zabezpieczenieTransportuEnabled: !!window.zabezpieczenieTransportuEnabled,
            items: orderItems,
            lubricant: lubricantSnapshot || null,
            kartaBudowy: kartaBudowyData,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            createdBy: currentUser ? currentUser.id : ''
        };

        if (!ordersRury) ordersRury = [];
        ordersRury.push(orderData);

        await saveOrdersDataRury(ordersRury);
        showToast('Zamówienie utworzone', 'success');

        if (window.kartotekaUI) {
            window.kartotekaUI.notifyOrderMutation();
        }

        editingRuryOrderId = orderId;
        window.editingRuryOrderId = orderId;
        window.pendingOrderCreationData = null;

        if (typeof enterRuryOrderEditMode === 'function') {
            enterRuryOrderEditMode(orderId);
        } else {
            if (typeof goToPhase === 'function') {
                goToPhase(5);
            }
            updateRuryOrderSummary(ordersRury.find((order) => order.id === orderId) || orderData);
        }
    } catch (err) {
        logger.error('orderCrud', 'Błąd tworzenia zamówienia:', err);
        // A1: offline/network — draft zachowany, jasny komunikat.
        var _kindC = typeof saveErrorKind === 'function' ? saveErrorKind(err) : 'unknown';
        var _offC = typeof saveOfflineMessage === 'function' ? saveOfflineMessage(_kindC) : null;
        if (_offC) showToast(_offC, 'warning');
        else if (
            err?.status !== 409 &&
            err?.code !== 'VERSION_CONFLICT' &&
            err?.status !== 423 &&
            err?.code !== 'DOC_LOCKED'
        )
            showToast('Błąd tworzenia zamówienia', 'error');
    }
}

async function saveRuryOrder() {
    if (!editingRuryOrderId) {
        showToast('Brak aktywnego zamówienia do zapisania', 'error');
        return;
    }

    const orderIndex = (ordersRury || []).findIndex((o) => o.id === editingRuryOrderId);
    if (orderIndex === -1) {
        showToast('Nie znaleziono zamówienia w pamięci', 'error');
        return;
    }

    const orderData = ordersRury[orderIndex];
    const investmentFields =
        typeof getInvestLocationFields === 'function' ? getInvestLocationFields() : null;
    const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
    const updatedTransport =
        !importedTransport && orderData.externalTransportCost != null
            ? window.isRuryTransportSeparate.getCalculated(orderCurrentItems || [])
            : null;
    const snapshot = orderData.originalSnapshot;
    const snapshotItems = snapshot?.transportSourceItems || snapshot?.items || [];
    let lubricantSnapshot;
    try {
        const lubricantModule = await import('./offerLubricant.js');
        lubricantSnapshot = await lubricantModule.snapshotForSave(orderCurrentItems || []);
    } catch (error) {
        showToast(error?.message || 'Nie udało się przeliczyć środka poślizgowego', 'error');
        return;
    }
    const snapshotCost = snapshot
        ? Number(snapshot.transportCost) ||
          withOfferTransportFlags(snapshot, () => getRuryTransportCount(snapshotItems)) *
              ((Number(snapshot.transportKm) || 0) * (Number(snapshot.transportRate) || 0))
        : 0;
    const orderSourceAllocation = projectTransportAllocation(
        snapshotItems,
        snapshot?.transportAllocation,
        snapshotCost
    );
    const orderTransportProjection = currentRuryTransportSeparate
        ? { valid: true, allocation: { version: 1, items: [] }, transportCost: 0 }
        : allocateRuryOrderTransport(
              orderCurrentItems || [],
              snapshotItems,
              orderSourceAllocation,
              getOrdersForOffer(orderData.offerId),
              orderData
          );
    if (!orderTransportProjection.valid) {
        showToast('Konflikt alokacji transportu: brak wolnej ilości lub groszy', 'error');
        return;
    }
    const orderAllocation = orderTransportProjection.allocation;
    const orderTransportCost = orderTransportProjection.transportCost;
    const updatedOrderData = {
        ...orderData,
        items: structuredClone(orderCurrentItems || []),
        lubricant: lubricantSnapshot || orderData.lubricant || null,
        transportKm: Number(document.getElementById('transport-km')?.value || 0),
        transportRate: Number(document.getElementById('transport-rate')?.value || 0),
        transportMode: currentRuryTransportMode || 'full',
        transportSeparate: !!currentRuryTransportSeparate,
        ...(!currentRuryTransportSeparate ? { transportAllocation: orderAllocation } : {}),
        ...(!currentRuryTransportSeparate ? { transportCost: orderTransportCost } : {}),
        externalTransportCost: importedTransport ? importedTransport.cost : null,
        ...(importedTransport
            ? { transportCost: importedTransport.cost, transportCount: importedTransport.count }
            : updatedTransport
              ? { transportCost: updatedTransport.cost, transportCount: updatedTransport.count }
              : {}),
        zabezpieczenieTransportuEnabled: !!window.zabezpieczenieTransportuEnabled,
        organizationUnit: document.getElementById('offer-organization-unit')?.value || '',
        investName:
            document.getElementById('invest-name')?.value?.trim() ?? orderData.investName ?? '',
        investAddress:
            investmentFields?.investAddress ??
            document.getElementById('invest-address')?.value?.trim() ??
            orderData.investAddress ??
            '',
        investContractor:
            document.getElementById('invest-contractor')?.value?.trim() ??
            orderData.investContractor ??
            '',
        ...(investmentFields || {}),
        updatedAt: new Date().toISOString()
    };
    ordersRury = ordersRury.map((order, index) =>
        index === orderIndex ? updatedOrderData : order
    );

    try {
        await saveOrdersDataRury(ordersRury);
        showToast('Zamówienie zaktualizowane', 'success');
        // P1.1b: sukces SAVED kasuje draft zamówienia.
        if (window.draftAutosave)
            window.draftAutosave.clearContext('order_rury', editingRuryOrderId);
        if (window.kartotekaUI) {
            window.kartotekaUI.notifyOrderMutation();
        }
        const savedOrder = ordersRury[orderIndex];
        if (typeof renderOrderModeBanner === 'function') renderOrderModeBanner(savedOrder);
        if (typeof updateRuryOrderSummary === 'function') updateRuryOrderSummary(savedOrder);
    } catch (err) {
        logger.error('orderCrud', 'Błąd zapisu zamówienia:', err);
        // A1: offline/network — draft zachowany, jasny komunikat.
        var _kindS = typeof saveErrorKind === 'function' ? saveErrorKind(err) : 'unknown';
        var _offS = typeof saveOfflineMessage === 'function' ? saveOfflineMessage(_kindS) : null;
        if (_offS) showToast(_offS, 'warning');
        else if (
            err?.status !== 409 &&
            err?.code !== 'VERSION_CONFLICT' &&
            err?.status !== 423 &&
            err?.code !== 'DOC_LOCKED'
        )
            showToast('Błąd zapisu zamówienia', 'error');
    }
}
window.saveRuryOrder = saveRuryOrder;

window.saveOfferOrOrder = async function () {
    if (window.orderEditMode && editingRuryOrderId) {
        await saveRuryOrder();
    } else {
        await saveOffer();
    }
};

/* ===== Rejestracja globali ===== */
window.finalizeOrderFromOffer = finalizeOrderFromOffer;
