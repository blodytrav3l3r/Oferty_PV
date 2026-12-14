// @ts-check
/**
 * Czysta projekcja wellsExport (P1-A): tylko skalary, zero config/przejscia.
 * Deterministyczna: ten sam (well, stats) daje identyczny wpis; pola runtime
 * i treść config nie wpływają na wynik (guard przed ponownym rozdmuchaniem).
 */

// SSoT zaokrągleń: shared/formatters.js → roundMoney (2 miejsca, half-up).
// Fallback wyłącznie dla sandboxów vm/testów bez formatters.js.
const _moneyRoundOrder =
    typeof roundMoney === 'function'
        ? roundMoney
        : (/** @type {number} */ v) => {
              const n = Number(v);
              if (!Number.isFinite(n)) return 0;
              if (Math.abs(n) >= 1e21) return n;
              const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
              return (
                  (n < 0 ? -1 : 1) *
                  (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100)
              );
          };
function buildWellsExportEntry(well, stats, wellTransportCost, zwienczenie) {
    return {
        name: well.name,
        dn: well.dn,
        height: stats.height,
        weight: stats.weight,
        zwienczenie: zwienczenie,
        price: stats.price,
        transportCost: wellTransportCost,
        totalPrice: stats.price + wellTransportCost
    };
}
if (typeof window !== 'undefined') window.buildWellsExportEntry = buildWellsExportEntry;

/* P5: serializacja zapisu zamówienia (wzorzec isSavingOffer).
 * Dwuklik / fire-and-forget callerzy (offerTransport, offerRendering) dawały
 * 2 równoległe PATCH-e z tym samym baseUpdatedAt → drugi kończył fałszywym 409.
 * Guard na funkcji (nie await u callerów): drugie wejście zwraca natychmiast,
 * finally zawsze odblokowuje (wyjątek nie klinuje kolejnych zapisów). */
let isSavingCurrentOrder = false;
let isSavingOrderStudnie = false;

function disabledOrderLubricantSnapshot() {
    return {
        enabled: false,
        rawKg: 0,
        quantityKg: 0,
        packageKg: 5,
        packageCount: 0,
        priceNetto: 0,
        manualOverride: false,
        adminApproved: false,
        connections: [],
        rates: [],
        version: null
    };
}

function buildOrderLubricantSnapshotFromCalculation(result) {
    return {
        enabled: true,
        rawKg: result.calculation.rawKg,
        quantityKg: result.calculation.quantityKg,
        packageKg: result.calculation.packageKg,
        packageCount: result.calculation.packageCount,
        priceNetto: result.calculation.priceNetto,
        productIndex: result.productIndex,
        manualOverride: result.calculation.manualOverride,
        adminApproved: result.calculation.adminApproved,
        connections: result.connections,
        rates: result.calculation.rates,
        version: result.version
    };
}

function sumOrderNettoWithLubricant(baseNetto, lubricantSnapshot) {
    return _moneyRoundOrder(
        Number(baseNetto || 0) +
            Number(
                (lubricantSnapshot && lubricantSnapshot.enabled && lubricantSnapshot.priceNetto) ||
                    0
            )
    );
}

async function calculateOrderLubricantSnapshot(sourceSnapshot, selectedWells) {
    if (!sourceSnapshot || !sourceSnapshot.enabled) return disabledOrderLubricantSnapshot();
    const [{ calculateLubricant }, studnieLubricant] = await Promise.all([
        import('../shared/lubricantClient.js'),
        import('./offerLubricant.js')
    ]);
    const connections = studnieLubricant.buildStudnieLubricantConnections(
        selectedWells,
        Array.isArray(studnieProducts) ? studnieProducts : []
    );
    const result = await calculateLubricant(connections, {
        versionId: sourceSnapshot.version && sourceSnapshot.version.id,
        adminApproval: sourceSnapshot.adminApproved === true
    });
    return buildOrderLubricantSnapshotFromCalculation(result);
}

async function reconcileOrderLubricantSnapshot(order, orderWells) {
    const lubricantUi = await import('./offerLubricant.js');
    const current = lubricantUi.getStudnieLubricantSnapshot() || (order && order.lubricant);
    if (!current || !current.enabled) return disabledOrderLubricantSnapshot();
    const { buildStudnieLubricantConnections } = lubricantUi;
    const { calculateLubricant } = await import('../shared/lubricantClient.js');
    const connections = buildStudnieLubricantConnections(
        orderWells,
        Array.isArray(studnieProducts) ? studnieProducts : []
    );
    const unchanged = JSON.stringify(connections) === JSON.stringify(current.connections || []);
    if (unchanged) return structuredClone(current);
    const result = await calculateLubricant(connections, {
        versionId: current.version && current.version.id,
        adminApproval: current.adminApproved === true
    });
    return buildOrderLubricantSnapshotFromCalculation(result);
}

async function createOrderFromOffer() {
    try {
        if (typeof orderEditMode !== 'undefined' && orderEditMode) {
            if (typeof showToast === 'function') {
                showToast(
                    'Tworzenie nowego zamówienia jest niedostępne w trybie edycji zamówienia.',
                    'error'
                );
            }
            return;
        }

        const orderableWells = wells.filter((well) =>
            isWellProductBearing(well, getStudnieProductById)
        );
        let selectedWells;
        const existingCheckboxes = document.querySelectorAll('.well-order-checkbox');
        if (existingCheckboxes.length > 0) {
            selectedWells = collectSelectedWellsForOrder();
        } else {
            selectedWells = orderableWells;
        }
        if (selectedWells.length === 0) {
            showToast('Zaznacz co najmniej jedną studnię do zamówienia', 'error');
            return;
        }

        if (isSavingOffer) {
            showToast('Trwa zapisywanie...', 'info');
            let waitIterations = 0;
            while (isSavingOffer && waitIterations < 100) {
                await new Promise((r) => setTimeout(r, 200));
                waitIterations++;
            }
            if (isSavingOffer) {
                showToast('Zapis oferty trwał zbyt długo. Spróbuj ponownie.', 'error');
                return;
            }
        } else {
            const saveResult = await saveOfferStudnie();
            isSavingOffer = false;
            if (saveResult === false) return;
        }

        const number = document.getElementById('offer-number')?.value?.trim();
        if (!number) {
            showToast('Błąd: Brak numeru oferty', 'error');
            return;
        }
        if (!editingOfferIdStudnie) {
            showToast('Błąd krytyczny: Brak ID oferty po zapisie', 'error');
            return;
        }

        logger.info(
            'orderManager',
            '[createOrderFromOffer] editingOfferIdStudnie =',
            editingOfferIdStudnie
        );
        logger.info(
            'orderManager',
            '[createOrderFromOffer] offersStudnie count =',
            offersStudnie.length
        );
        const offer =
            typeof getOfferStudnieById === 'function'
                ? getOfferStudnieById(editingOfferIdStudnie)
                : offersStudnie.find((o) => o.id === editingOfferIdStudnie);
        logger.info('orderManager', '[createOrderFromOffer] offer found =', !!offer);

        if (!offer) {
            showToast(
                'Nie znaleziono oferty (ID: ' +
                    editingOfferIdStudnie +
                    ', total: ' +
                    offersStudnie.length +
                    ')',
                'error'
            );
            return;
        }

        const alreadyOrderedIds = getOrderedWellIds(offer.id);
        const conflicting = selectedWells.filter((w) => alreadyOrderedIds.has(w.id));
        if (conflicting.length > 0) {
            showToast('Wybrane studnie są już częścią innego zamówienia', 'error');
            return;
        }

        const confirmMsg =
            selectedWells.length === orderableWells.length
                ? `Utworzysz zamówienie na WSZYSTKIE ${selectedWells.length} studni z oferty.\nWybrane studnie zostaną zablokowane do edycji w ofercie.\n\nKontynuować?`
                : `Utworzysz zamówienie na ${selectedWells.length} z ${orderableWells.length} studni.\nWybrane studnie zostaną zablokowane do edycji w ofercie.\nPozostałe studnie będziesz mógł domówić później.\n\nKontynuować?`;

        if (
            !(await appConfirm(confirmMsg, {
                title: 'Tworzenie zamówienia częściowego',
                type: 'warning'
            }))
        )
            return;

        if (!ordersStudnie) {
            ordersStudnie = await loadOrdersStudnie();
        }
        const existingOrdersForOffer = getOrdersForOffer(offer.id);
        pendingOrderCreationData = {
            offer,
            selectedWells,
            kartaBudowyTemplateOrders: existingOrdersForOffer
        };
        if (typeof goToWizardStep === 'function') {
            goToWizardStep(4);
        } else {
            _enterKartaBudowyStep4();
            currentWizardStep = 4;
            if (typeof updateWizardIndicator === 'function') updateWizardIndicator();
        }
    } catch (err) {
        logger.error('orderManager', '[createOrderFromOffer] Error:', err);
        if (typeof showToast === 'function') {
            showToast(
                'Wystąpił błąd podczas tworzenia zamówienia: ' + (err.message || 'nieznany błąd'),
                'error'
            );
        }
    }
}

let pendingOrderCreationData = null;

function assignNewOrderWellIdsForCreate(wells) {
    if (!Array.isArray(wells)) throw new Error('Pozycje zamówienia studni muszą być tablicą');
    const seen = new Set();
    return wells.map((well) => {
        if (!well || typeof well !== 'object') {
            throw new Error('Pozycja zamówienia studni ma nieprawidłową strukturę');
        }
        if (well.id !== undefined && well.id !== null && well.id !== '') {
            if (typeof well.id !== 'string') throw new Error('Klucz studni musi być tekstem');
            if (seen.has(well.id)) throw new Error('Powielony klucz studni w nowym zamówieniu');
            seen.add(well.id);
            return well;
        }
        let id;
        do {
            const randomId =
                typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                    ? crypto.randomUUID()
                    : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
            id = `well_${randomId}`;
        } while (seen.has(id));
        seen.add(id);
        return { ...well, id };
    });
}

async function finalizeOrderFromOffer(offer, selectedWells, kartaBudowyData) {
    let assignedUserId = offer.userId || (currentUser ? currentUser.id : null);
    let assignedUserName =
        offer.userName ||
        (currentUser
            ? currentUser.firstName && currentUser.lastName
                ? `${currentUser.firstName} ${currentUser.lastName}`
                : currentUser.username
            : '');

    if (currentUser) {
        try {
            const usersResp = await fetch('/api/users-for-assignment', { headers: authHeaders() });
            if (!usersResp.ok) throw new Error(`HTTP ${usersResp.status}`);
            const usersData = await usersResp.json();
            const allUsers = usersData.data || [];

            if (allUsers.length > 0) {
                const selectedUser = await showUserSelectionPopup(allUsers, assignedUserId);
                if (selectedUser === null) {
                    showToast('Anulowano tworzenie zamówienia', 'info');
                    return;
                }
                assignedUserId = selectedUser.id;
                assignedUserName =
                    selectedUser.firstName && selectedUser.lastName
                        ? `${selectedUser.firstName} ${selectedUser.lastName}`
                        : selectedUser.displayName || selectedUser.username;
            }
        } catch (e) {
            logger.error('orderManager', 'Błąd pobierania użytkowników:', e);
        }
    }

    let orderNumber = '';
    try {
        const claimResp = await fetch('/api/orders-studnie/claim-number/' + assignedUserId, {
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

    const effectiveDiscounts =
        offer && offer.wellDiscounts ? structuredClone(offer.wellDiscounts) : {};

    let selectedWellsCopy = structuredClone(selectedWells);
    selectedWellsCopy = assignNewOrderWellIdsForCreate(selectedWellsCopy);
    // Faza 2, #6: normalizacja kopii PRZED DTO/snapshotem — ten sam kształt
    // co po loadzie (enterOrderEditMode: migrateWellData + syncKineta).
    // Bez tego snapshot i live well to dwie reprezentacje tej samej studni.
    // Działa na klonie — oryginalne studnie oferty nietknięte.
    if (typeof migrateWellData === 'function') migrateWellData(selectedWellsCopy);
    if (typeof syncKineta === 'function') {
        selectedWellsCopy.forEach((w) => syncKineta(w));
    }
    if (typeof stripWellRuntimeFields === 'function') {
        stripWellRuntimeFields(selectedWellsCopy);
    }
    // P0: transportowy kontrakt allowlist — runtime/cache nie opuszcza przeglądarki.
    // stripWellRuntimeFields powyżej zostaje jako defense-in-depth na czas migracji.
    const orderWellsDTO =
        typeof toOrderWellsDTO === 'function'
            ? toOrderWellsDTO(selectedWellsCopy)
            : selectedWellsCopy;
    const orderLubricant = await calculateOrderLubricantSnapshot(
        offer.lubricant,
        selectedWellsCopy
    );
    // P0.2: pomiar redukcji DTO na tym samym logicznym payloadzie (before/after).
    try {
        if (typeof Blob !== 'undefined' && selectedWellsCopy.length > 0) {
            const beforeBytes = new Blob([JSON.stringify(selectedWellsCopy)]).size;
            const afterBytes = new Blob([JSON.stringify(orderWellsDTO)]).size;
            window._lastOrderDtoStats = {
                wellsCount: selectedWellsCopy.length,
                beforeBytes,
                afterBytes,
                dtoReductionPercent:
                    beforeBytes > 0
                        ? Math.round(((beforeBytes - afterBytes) / beforeBytes) * 1000) / 10
                        : 0
            };
        }
    } catch (_e) {
        // pomiar pasywny — nigdy nie blokuje tworzenia zamówienia
    }
    const order = {
        id: 'order_studnie_' + Date.now(),
        offerId: offer.id,
        offerNumber: offer.number,
        userId: assignedUserId,
        userName: assignedUserName,
        number: offer.number,
        orderNumber: orderNumber,
        date: offer.date,
        organizationUnit: document.getElementById('offer-organization-unit')?.value || '',
        clientName: offer.clientName,
        clientNip: offer.clientNip,
        clientNumber:
            document.getElementById('client-number')?.value?.trim() || offer.clientNumber || '',
        clientAddress: offer.clientAddress,
        clientContact: offer.clientContact,
        clientContacts: Array.isArray(offer.clientContacts)
            ? structuredClone(offer.clientContacts)
            : [],
        contactPerson: offer.contactPerson || '',
        clientPhone: offer.clientPhone || '',
        clientEmail: offer.clientEmail || '',
        investName: offer.investName,
        investAddress: offer.investAddress,
        investContractor: offer.investContractor,
        investStreet: offer.investStreet,
        investPostalCode: offer.investPostalCode,
        investCity: offer.investCity,
        investCountry: offer.investCountry,
        investLocationDescription: offer.investLocationDescription,
        investContact: offer.investContact,
        investContacts: offer.investContacts,
        notes: offer.notes,
        paymentTerms: offer.paymentTerms,
        validity: offer.validity,
        wells: orderWellsDTO,
        lubricant: orderLubricant,
        visiblePrzejsciaTypes: Array.from(visiblePrzejsciaTypes),
        customPrzejsciaTypes:
            typeof customPrzejsciaTypes !== 'undefined'
                ? structuredClone(customPrzejsciaTypes)
                : [],
        originalSnapshot: {
            // P1: slim snapshot — [{id,name,price,weight,configHash}]
            // zamiast pełnej kopii wells (buyty, nie megabajty).
            // Kształty legacy (Array | {wells}) nadal odczytywane (back-compat).
            slimWells: [],
            wellDiscounts: structuredClone(effectiveDiscounts),
            transportKm: offer.transportKm,
            transportRate: offer.transportRate,
            transportMode: normalizeTransportMode(offer.transportMode),
            transportSeparate: !!offer.transportSeparate,
            lubricant: structuredClone(orderLubricant)
        },
        transportKm: offer.transportKm,
        transportRate: offer.transportRate,
        transportMode: normalizeTransportMode(offer.transportMode),
        transportSeparate: !!offer.transportSeparate,
        kartaBudowy: kartaBudowyData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: currentUser ? currentUser.username : ''
    };

    const originalGlobalDiscounts =
        typeof wellDiscounts !== 'undefined' ? structuredClone(wellDiscounts) : {};
    if (typeof wellDiscounts !== 'undefined') {
        window.wellDiscounts = effectiveDiscounts;
    }

    let totalNetto = 0;
    let totalWeight = 0;
    selectedWells.forEach((well) => {
        const stats = calcWellStats(well);
        totalNetto += stats.price;
        totalWeight += stats.weight;
    });

    let orderTransportCost = 0;
    const globalOfferWeight = offer.totalWeight || 0;
    const gKm = parseFloat(offer.transportKm) || 0;
    const gRate = parseFloat(offer.transportRate) || 0;
    const offerMode = offer.transportMode || 'full';
    if (typeof calcOrderTheoreticalTransport === 'function') {
        orderTransportCost = calcOrderTheoreticalTransport(
            totalWeight,
            globalOfferWeight,
            gKm,
            gRate,
            offerMode
        );
    } else if (gKm > 0 && gRate > 0) {
        const globalOfferTransport =
            (typeof calcTransportCount === 'function'
                ? calcTransportCount(globalOfferWeight, offerMode)
                : Math.ceil(globalOfferWeight / MAX_TRANSPORT_WEIGHT)) *
            gKm *
            gRate;
        if (globalOfferWeight > 0 && totalWeight > 0) {
            orderTransportCost = globalOfferTransport * (totalWeight / globalOfferWeight);
        }
    }

    // Zamrozenie udzialow transportu per studnia — niezmienione studnie
    // trzymaja cene przy pozniejszych zmianach sasiadow (przed wellsExport i slim).
    if (typeof freezeTransportShares === 'function') {
        freezeTransportShares(orderWellsDTO, {
            theoreticalTotal: orderTransportCost,
            refreezeAll: true
        });
    }

    // P1-A: wellsExport to projekcja (nie snapshot) — tylko skalary.
    // config/przejscia żyją w wells; konsumenci configu (export) fallbackują do wells.
    // Pełne kopie configu dawały 8.6MB → ~0.5MB przy 2920 studni.
    const slimStatsByWell = [];
    order.wellsExport = orderWellsDTO.map((well) => {
        const stats = calcWellStats(well);
        slimStatsByWell.push(stats);
        const frozenShare =
            well && well.frozenTransportCost != null && isFinite(Number(well.frozenTransportCost))
                ? Number(well.frozenTransportCost)
                : null;
        const wellTransportCost =
            frozenShare != null
                ? frozenShare
                : totalWeight > 0
                  ? orderTransportCost * (stats.weight / totalWeight)
                  : 0;
        const zwienczenie =
            typeof getWellZwienczenieName === 'function' ? getWellZwienczenieName(well) : '—';
        return buildWellsExportEntry(well, stats, wellTransportCost, zwienczenie);
    });

    const frozenSum = orderWellsDTO.reduce(
        (s, w) =>
            s +
            (w && w.frozenTransportCost != null && isFinite(Number(w.frozenTransportCost))
                ? Number(w.frozenTransportCost)
                : 0),
        0
    );
    const finalOrderNetto = sumOrderNettoWithLubricant(totalNetto + frozenSum, orderLubricant);

    order.totalWeight = totalWeight;
    order.totalNetto = finalOrderNetto;
    order.originalTotalNetto = finalOrderNetto;
    order.totalBrutto = _moneyRoundOrder(finalOrderNetto * 1.23);
    order.wellDiscounts = effectiveDiscounts;

    // P1: materializacja slim snapshotu na DTO (ten sam kontekst rabatów co totals).
    // Statystyki reuse z pętli wellsExport — zero dodatkowych calcWellStats.
    if (typeof buildSlimWells === 'function') {
        const statsByIndex = new Map(slimStatsByWell.map((s, i) => [orderWellsDTO[i], s]));
        order.originalSnapshot.slimWells = buildSlimWells(orderWellsDTO, (w) => {
            const s = statsByIndex.get(w);
            return s || { price: 0, weight: 0 };
        });
    }

    freezeWellPrices(order.wells);

    if (typeof wellDiscounts !== 'undefined') {
        window.wellDiscounts = originalGlobalDiscounts;
    }

    if (!ordersStudnie) ordersStudnie = [];
    ordersStudnie.push(order);
    // Cache lookup (orderHelpers) oparty na tożsamości referencji — push w miejscu
    // go nie unieważnia, więc invaliduj jawnie, żeby badge/lock odświeżyły się od razu.
    if (typeof _invalidateOrdersLookupCache === 'function') _invalidateOrdersLookupCache();
    // P1 HIGH: zapis tylko nowego zamówienia (payload ~1 zamówienie, nie N).
    if (typeof putSingleOrderStudnie === 'function') {
        const saved = await putSingleOrderStudnie(order);
        if (!saved) return;
    } else {
        await saveOrdersDataStudnie(ordersStudnie);
        // P4: create przez batch — serwer nadaje version 1; bez sync kolejny
        // zapis wysyła starą bazę. Best-effort, jak w ścieżce głównej.
        if (typeof order.version !== 'number') order.version = 1;
        if (typeof markOrderSaved === 'function') markOrderSaved(order, order.updatedAt);
        if (typeof syncOrdersStudnieEntry === 'function') syncOrdersStudnieEntry(order);
    }

    await saveOfferStudnie();
    renderSavedOffersStudnie();

    showToast(
        `<i data-lucide="package"></i> Zamówienie ${orderNumber} utworzone (${selectedWells.length} studni z oferty ${offer.number})`,
        'success'
    );

    if (window.kartotekaUI) {
        window.kartotekaUI.notifyOrderMutation();
    }

    if (typeof _sendAcceptanceTelemetry === 'function') {
        _sendAcceptanceTelemetry(selectedWellsCopy, 'ORDER_CONFIRM');
    }

    if (typeof window.mlRewardHooks !== 'undefined' && window.mlRewardHooks.sendRewardBatch) {
        // P1-HIGH-reward: jeden batch (O(N/500) sekwencyjnych requestów) zamiast
        // N równoległych fetchy → brak ERR_INSUFFICIENT_RESOURCES. Wysyłane tylko
        // studnie z potwierdzonym wierszem telemetry (_lastAutoTelemetryId) —
        // resztę backend i tak odrzuciłby 400 WELL_NOT_FOUND.
        window.mlRewardHooks
            .sendRewardBatch(selectedWellsCopy, {
                action: 'ACCEPT',
                eventType: 'ORDER_CONFIRMED',
                wasAiRanked: (w) => w.configSource === 'AUTO_AI'
            })
            .catch(() => {
                // pasywnie
            });
    } else if (typeof window.mlRewardHooks !== 'undefined' && window.mlRewardHooks.onWellAccepted) {
        selectedWellsCopy.forEach(function (w) {
            if (w.config && w.config.length > 0) {
                window.mlRewardHooks.onWellAccepted({
                    eventType: 'ORDER_CONFIRMED',
                    wasAiRanked: w.configSource === 'AUTO_AI',
                    well: w
                });
            }
        });
    }

    currentWizardStep = 5;
    if (typeof updateWizardIndicator === 'function') updateWizardIndicator();

    window.location.href = 'studnie.html?order=' + order.id;
}

function collectSelectedWellsForOrder() {
    const checkboxes = document.querySelectorAll('.well-order-checkbox:checked');
    const selectedWells = [];
    checkboxes.forEach((cb) => {
        const idx = parseInt(cb.dataset.wellIndex, 10);
        if (!isNaN(idx) && wells[idx] && isWellProductBearing(wells[idx], getStudnieProductById)) {
            selectedWells.push(wells[idx]);
        }
    });
    return selectedWells;
}

(() => {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    document.addEventListener('change', (event) => {
        const target = event.target;
        if (
            !(target instanceof HTMLInputElement) ||
            (!target.matches('.well-order-checkbox[data-well-index]') &&
                target.id !== 'select-all-wells-for-order')
        ) {
            return;
        }
        updateStudnieOrderLubricantPreview();
    });

    async function updateStudnieOrderLubricantPreview() {
        const countElement = /** @type {HTMLElement|null} */ (
            document.querySelector('[data-order-package-count]')
        );
        const panel = document.getElementById('studnie-lubricant-controls');
        if (!countElement || !panel?.dataset.snapshot) return;
        const sequence = Number(countElement.dataset.previewSequence || 0) + 1;
        countElement.dataset.previewSequence = String(sequence);
        const selectedWells = collectSelectedWellsForOrder();
        const summaryContainer = document.getElementById('offer-summary-body');
        if (selectedWells.length === 0) {
            countElement.textContent = '0';
            countElement.removeAttribute('title');
            if (summaryContainer) {
                summaryContainer.dataset.orderLubricantPackageCount = '0';
                summaryContainer.dataset.orderLubricantPreviewError = 'false';
            }
            return;
        }
        try {
            const lubricant = await import('./offerLubricant.js');
            const sourceSnapshot = JSON.parse(panel.dataset.snapshot);
            const preview = await lubricant.calculateOrderLubricantPreview(
                sourceSnapshot,
                selectedWells
            );
            if (
                sequence === Number(countElement.dataset.previewSequence) &&
                countElement.isConnected
            ) {
                if (summaryContainer) {
                    summaryContainer.dataset.orderLubricantPackageCount = String(
                        preview.packageCount || 0
                    );
                    summaryContainer.dataset.orderLubricantPreviewError = 'false';
                }
                countElement.textContent = String(preview.packageCount || 0);
                countElement.removeAttribute('title');
            }
        } catch (_error) {
            if (
                sequence === Number(countElement.dataset.previewSequence) &&
                countElement.isConnected
            ) {
                countElement.textContent = 'Błąd';
                countElement.title =
                    'Nie udało się przeliczyć ilości. Ponów wybór lub spróbuj ponownie.';
                if (summaryContainer) {
                    summaryContainer.dataset.orderLubricantPackageCount = '0';
                    summaryContainer.dataset.orderLubricantPreviewError = 'true';
                }
            }
        }
    }
})();

async function saveOrderStudnie() {
    if (isSavingOrderStudnie) return;
    isSavingOrderStudnie = true;
    try {
        await saveOrderStudnieUnsafe();
    } finally {
        isSavingOrderStudnie = false;
    }
}

async function saveOrderStudnieUnsafe() {
    if (!editingOfferIdStudnie) return;
    const offer =
        typeof getOfferStudnieById === 'function'
            ? getOfferStudnieById(editingOfferIdStudnie)
            : offersStudnie.find((o) => o.id === editingOfferIdStudnie);
    if (!offer) return;
    const oId = normalizeId(offer.id);
    const order = ordersStudnie ? ordersStudnie.find((o) => normalizeId(o.offerId) === oId) : null;
    if (!order) return;
    // P1 HIGH: baza do optimistic concurrency — PRZED nadpisaniem updatedAt.
    if (!order._baseUpdatedAt) order._baseUpdatedAt = order.updatedAt || null;

    freezeWellPrices(wells);

    order.wells =
        typeof toOrderWellsDTO === 'function'
            ? toOrderWellsDTO(structuredClone(wells))
            : structuredClone(wells);
    order.lubricant = await reconcileOrderLubricantSnapshot(order, wells);
    if (typeof window.wellDiscounts !== 'undefined') {
        order.wellDiscounts = structuredClone(window.wellDiscounts);
    }
    order.visiblePrzejsciaTypes = Array.from(visiblePrzejsciaTypes);
    order.customPrzejsciaTypes =
        typeof customPrzejsciaTypes !== 'undefined' ? structuredClone(customPrzejsciaTypes) : [];
    order.updatedAt = new Date().toISOString();
    order.paymentTerms =
        document.getElementById('offer-tab-payment-terms')?.value ||
        document.getElementById('offer-payment-terms')?.value ||
        order.paymentTerms ||
        '';
    order.validity =
        document.getElementById('offer-tab-validity')?.value ||
        document.getElementById('offer-validity')?.value ||
        order.validity ||
        '7 dni';

    let totalNetto = 0,
        totalWeight = 0;
    wells.forEach((well) => {
        const stats = calcWellStats(well);
        totalNetto += stats.price;
        totalWeight += stats.weight;
    });
    order.totalWeight = totalWeight;

    const transportKmVal = parseFloat(offer.transportKm) || 0;
    const transportRateVal = parseFloat(offer.transportRate) || 0;
    const orderMode = order.transportMode || offer.transportMode || 'full';
    let totalTransportCostForOffer = 0;
    if (transportKmVal > 0 && transportRateVal > 0 && totalWeight > 0) {
        totalTransportCostForOffer =
            (typeof calcTransportCount === 'function'
                ? calcTransportCount(totalWeight, orderMode)
                : Math.ceil(totalWeight / MAX_TRANSPORT_WEIGHT)) *
            transportKmVal *
            transportRateVal;
    }
    const orderTotal = sumOrderNettoWithLubricant(
        totalNetto + totalTransportCostForOffer,
        order.lubricant
    );
    order.totalNetto = orderTotal;
    order.totalBrutto = _moneyRoundOrder(orderTotal * 1.23);

    // P1-A: projekcja skalarna (config/przejscia w wells, nie duplikowane).
    order.wellsExport = wells.map((well) => {
        const stats = calcWellStats(well);
        const wellTransportCost =
            totalWeight > 0 ? totalTransportCostForOffer * (stats.weight / totalWeight) : 0;
        const zwienczenie =
            typeof getWellZwienczenieName === 'function' ? getWellZwienczenieName(well) : '—';
        return buildWellsExportEntry(well, stats, wellTransportCost, zwienczenie);
    });

    // P1 HIGH: PATCH pojedynczego zamówienia zamiast batch-PUT całego ordersStudnie.
    if (typeof patchSingleOrderStudnie === 'function') {
        const saved = await patchSingleOrderStudnie(order, {
            wells: order.wells,
            wellDiscounts: order.wellDiscounts,
            visiblePrzejsciaTypes: order.visiblePrzejsciaTypes,
            customPrzejsciaTypes: order.customPrzejsciaTypes,
            updatedAt: order.updatedAt,
            paymentTerms: order.paymentTerms,
            validity: order.validity,
            totalWeight: order.totalWeight,
            totalNetto: order.totalNetto,
            totalBrutto: order.totalBrutto,
            wellsExport: order.wellsExport,
            lubricant: order.lubricant
        });
        if (!saved) return;
    } else {
        // P4: fallback bez helpera — batch nie niesie baseUpdatedAt, więc po
        // sukcesie odśwież bazę konfliktu, żeby kolejny PATCH nie był fałszywym 409.
        await saveOrdersDataStudnie(ordersStudnie);
        if (typeof markOrderSaved === 'function') markOrderSaved(order, order.updatedAt);
        if (typeof syncOrdersStudnieEntry === 'function') syncOrdersStudnieEntry(order);
    }
    showToast('<i data-lucide="package"></i> Zamówienie zaktualizowane', 'success');
    // P1.1b: sukces SAVED kasuje draft zamówienia.
    if (window.draftAutosave) window.draftAutosave.clearContext('order_studnie', order.id);
    if (window.kartotekaUI) {
        window.kartotekaUI.notifyOrderMutation();
    }
}

/* Usuwa parametr ?order= z URL bez przeładowania (po usunięciu / 404 zamówienia). */
function _clearOrderUrlParam(orderId) {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        if (orderId && urlParams.get('order') !== orderId) return;
        urlParams.delete('order');
        const qs = urlParams.toString();
        window.history.replaceState({}, '', window.location.pathname + (qs ? '?' + qs : ''));
    } catch (_e) {}
}

/* 404/brak zamówienia: czyść tryb + URL + cache, odmaluj bieżący widok. Wells nietknięte. */
function _handleMissingOrder(orderId) {
    orderEditMode = null;
    // Brak release z premedytacją: zamówienie nieznane (404/brak), więc
    // POST /api/locks/release wróciłby z celowym 404 guarda P1.5,
    // nic nie zwalniając. Wygasłe blokady czyszczą się same.
    _clearOrderUrlParam(orderId);
    if (typeof _invalidateOrdersLookupCache === 'function') _invalidateOrdersLookupCache();
    showToast('Zamówienie nie znalezione', 'error');
    if (typeof refreshAll === 'function') refreshAll();
}

async function deleteOrderStudnie(orderId) {
    const order = ordersStudnie ? ordersStudnie.find((o) => o.id === orderId) : null;
    if (
        order &&
        window.pzGuard &&
        window.pzGuard.hasPzForOrder(order.id, order.offerId || order.offerStudnieId)
    ) {
        showToast(
            '<i data-lucide="x-circle"></i> Nie można usunąć zamówienia — ma przypisane zlecenia produkcyjne. Usuń najpierw zlecenia w zakładce „Zlecenia produkcyjne”.',
            'error'
        );
        return;
    }

    if (
        !(await appConfirm('Czy na pewno usunąć to zamówienie?', {
            title: 'Usuwanie zamówienia',
            type: 'danger'
        }))
    )
        return;

    try {
        const res = await fetch(`/api/orders-studnie/${orderId}`, {
            method: 'DELETE',
            headers: typeof authHeaders === 'function' ? authHeaders() : {}
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            showToast(
                '<i data-lucide="x-circle"></i> ' + (errData.error || 'Błąd usuwania zamówienia'),
                'error'
            );
            return;
        }
    } catch (e) {
        logger.error('orderManager', 'Błąd usuwania zamówienia przez API:', e);
        showToast('Błąd połączenia z serwerem', 'error');
        return;
    }

    const rawOfferId = order ? order.offerId || order.offerStudnieId : null;
    const affectedOfferId =
        rawOfferId && typeof normalizeId === 'function' ? normalizeId(rawOfferId) : rawOfferId;
    if (ordersStudnie) {
        ordersStudnie = ordersStudnie.filter((o) => o.id !== orderId);
        // P1 HIGH: DELETE już usunął rekord po stronie serwera — bez re-save całości.
    }
    // P1.1b: DELETE dokumentu sprząta jego draft.
    if (window.draftAutosave) window.draftAutosave.clearContext('order_studnie', orderId);
    // Jawna invalidacja — push mutuje tablicę w miejscu, a cache w orderHelpers
    // oparty jest na tożsamości referencji (patrz _ensureOrdersLookupCache).
    if (typeof _invalidateOrdersLookupCache === 'function') _invalidateOrdersLookupCache();
    renderSavedOffersStudnie();
    showToast('Zamówienie usunięte. Studnie odblokowane do ponownego zamówienia.', 'info');

    if (typeof renderWellConfig === 'function') renderWellConfig();
    // Brak release po DELETE z premedytacją: dokumentu nie ma, więc
    // POST /api/locks/release wróciłby z celowym 404 guarda P1.5,
    // nic nie zwalniając. Wygasłe blokady czyszczą się same.

    // Usunięte zamówienie było otwarte (tryb edycji lub ?order= w URL):
    // wyjdź z trybu i wróć do widoku oferty. Źródłem są dane OFERTY
    // (loadSavedOfferStudnie), nigdy sklonowane orderEditMode.wells.
    let deletedWasOpen = false;
    try {
        if (
            typeof orderEditMode !== 'undefined' &&
            orderEditMode &&
            orderEditMode.orderId === orderId
        )
            deletedWasOpen = true;
        if (new URLSearchParams(window.location.search).get('order') === orderId)
            deletedWasOpen = true;
    } catch (_e) {}
    if (deletedWasOpen) {
        orderEditMode = null;
        _clearOrderUrlParam(orderId);
        if (rawOfferId && typeof loadSavedOfferStudnie === 'function') {
            await loadSavedOfferStudnie(rawOfferId);
        } else if (typeof refreshAll === 'function') {
            refreshAll();
        }
    } else {
        const viewingAffected =
            affectedOfferId &&
            typeof editingOfferIdStudnie !== 'undefined' &&
            typeof normalizeId === 'function' &&
            normalizeId(editingOfferIdStudnie) === affectedOfferId;
        if (viewingAffected) {
            if (typeof refreshAll === 'function') refreshAll();
        } else if (typeof renderOfferSummary === 'function') {
            renderOfferSummary();
        }
    }

    if (window.kartotekaUI) {
        window.kartotekaUI.notifyOrderMutation();
    }
}

function getCurrentOfferOrder() {
    if (orderEditMode) return orderEditMode.order;
    if (!editingOfferIdStudnie) return null;
    return ordersStudnie
        ? ordersStudnie.find((o) => o.offerId === editingOfferIdStudnie) || null
        : null;
}

/**
 * Heal typu uszczelki dla zamówień zapisanych bez pola well.uszczelka
 * (allowlist DTO sprzed fixu). Typ odtwarzany z pozycji w configu, tylko
 * w pamięci — bez migracji bazy. Śmieci (np. 'smar') normalizowane tak samo.
 */
function healUszczelkaType(w) {
    if (!w || typeof inferUszczelkaType !== 'function') return;
    const knownList =
        typeof GASKET_TYPES !== 'undefined' && Array.isArray(GASKET_TYPES)
            ? GASKET_TYPES.concat(['brak'])
            : ['brak', 'GSG', 'SDV', 'SDV PO', 'NBR'];
    if (knownList.includes(w.uszczelka)) return;
    const inferred = inferUszczelkaType(w);
    if (inferred) w.uszczelka = inferred;
    else delete w.uszczelka;
}

async function enterOrderEditMode(orderId) {
    // Twarda blokada: drugi uzytkownik nie otwiera formularza wcale (modal 423).
    if (
        window.lockService &&
        !(await window.lockService.tryOpen('order_studnie', orderId, function () {
            enterOrderEditMode(orderId);
        }))
    )
        return;
    try {
        logger.info('orderManager', '[enterOrderEditMode] START orderId=', orderId);
        // Deterministyczne wejście: VPT/notatki liczone są z cennika.
        if (typeof ensureStudnieCatalogReady === 'function') {
            await ensureStudnieCatalogReady();
        } else if (typeof window.ensureStudnieCatalogReady === 'function') {
            await window.ensureStudnieCatalogReady();
        }
        const res = await fetchWithTimeout(
            `/api/orders-studnie/${orderId}`,
            { headers: authHeaders() },
            15000
        );
        if (!res.ok) {
            // Zamówienie nie istnieje (np. usunięte — stale ?order= w URL po F5).
            // Wyczyść tryb i URL, żeby nie zapętlać 404 i nie pokazywać starych studni.
            _handleMissingOrder(orderId);
            return;
        }
        const json = await res.json();
        const order = json.data;
        if (!order) {
            _handleMissingOrder(orderId);
            return;
        }

        logger.info(
            'orderManager',
            '[enterOrderEditMode] order loaded, wells count:',
            order.wells ? order.wells.length : 'NO WELLS'
        );

        orderEditMode = { orderId: order.id, order: order };
        const lubricantUi = await import('./offerLubricant.js');
        lubricantUi.setStudnieLubricantSnapshot(order.lubricant || null);
        // P1 HIGH: baza do optimistic concurrency.
        order._baseUpdatedAt = order.updatedAt || null;
        editingOfferIdStudnie = order.offerId || order.offerStudnieId || null;
        window.isPreviewMode = false;

        visiblePrzejsciaTypes = new Set(order.visiblePrzejsciaTypes || []);

        wells = Array.isArray(order.wells) ? structuredClone(order.wells) : [];
        migrateWellData(wells);
        if (typeof backfillSolverStamps === 'function') backfillSolverStamps(wells);
        customPrzejsciaTypes =
            typeof hydrateCustomPrzejsciaTypes === 'function'
                ? hydrateCustomPrzejsciaTypes(order.customPrzejsciaTypes || [], wells)
                : [];

        if (order.wellDiscounts) {
            window.wellDiscounts = structuredClone(order.wellDiscounts);
        }

        if (order.wells && order.wells.length > 0) {
            const orderOfferId = order.offerId || order.offerStudnieId;
            const offer = offersStudnie
                ? typeof getOfferStudnieById === 'function'
                    ? getOfferStudnieById(orderOfferId)
                    : offersStudnie.find((o) => o.id === orderOfferId)
                : null;
            let _w = 0,
                _t = 0;
            order.wells.forEach((w) => {
                const s = calcWellStats(w);
                _w += s.price;
                _t += s.weight;
            });
            const km = parseFloat(order.transportKm || offer?.transportKm) || 0;
            const rate = parseFloat(order.transportRate || offer?.transportRate) || 0;
            const _mode = normalizeTransportMode(order.transportMode || offer?.transportMode);
            let tc = 0;
            if (km > 0 && rate > 0 && _t > 0) {
                const _offerTotalWeight = offer?.totalWeight || _t;
                const _fullOfferCost =
                    (typeof calcTransportCount === 'function'
                        ? calcTransportCount(_offerTotalWeight, _mode)
                        : Math.ceil(_offerTotalWeight / MAX_TRANSPORT_WEIGHT)) *
                    km *
                    rate;
                tc = _offerTotalWeight > 0 ? _fullOfferCost * (_t / _offerTotalWeight) : 0;
            }
            order.totalNetto = sumOrderNettoWithLubricant(_w + tc, order.lubricant);
            order.totalBrutto = _moneyRoundOrder(order.totalNetto * 1.23);
        }

        wells.forEach((w) => {
            if (!Array.isArray(w.config)) w.config = [];
            if (!Array.isArray(w.przejscia)) w.przejscia = [];
            if (typeof syncKineta === 'function') syncKineta(w);
            healUszczelkaType(w);
        });

        logger.info('orderManager', '[enterOrderEditMode] wells migrated, count:', wells.length);

        wells.forEach((w) => {
            if (w.przejscia) {
                w.przejscia.forEach((pr) => {
                    const prod =
                        typeof getStudnieProductById === 'function'
                            ? getStudnieProductById(pr.productId)
                            : studnieProducts.find((p) => p.id === pr.productId);
                    if (prod && prod.category) {
                        visiblePrzejsciaTypes.add(prod.category);
                    }
                });
            }
        });

        wellCounter = wells.length;
        currentWellIndex = 0;

        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val;
        };
        setVal('offer-number', order.number || '');
        if (typeof setOrderNumberField === 'function') setOrderNumberField(order.orderNumber || '');
        setVal('offer-date', order.date || new Date().toISOString().slice(0, 10));
        setVal('offer-organization-unit', order.organizationUnit || '');
        setVal('client-name', order.clientName || '');
        setVal('client-nip', order.clientNip || '');
        setVal('client-number', order.clientNumber || '');
        setVal('client-address', order.clientAddress || '');
        setVal('client-contact', order.clientContact || '');
        // Edytor osób z danych zamówienia (nie śmieć po poprzednim dokumencie)
        // + sync baseline: SAVED ma widzieć to samo co formularz.
        if (typeof renderClientContactsList === 'function') {
            try {
                renderClientContactsList(order.clientContacts, order);
            } catch (_e) {}
        }
        if (typeof syncOrderContactsFromForm === 'function') {
            try {
                syncOrderContactsFromForm(order);
            } catch (_e2) {}
        }
        setVal('invest-name', order.investName || '');
        setVal('invest-address', order.investAddress || '');
        setVal('invest-contractor', order.investContractor || '');
        if (typeof ensureInvestCountryOptions === 'function') ensureInvestCountryOptions();
        if (typeof bindInvestAddressMirror === 'function') bindInvestAddressMirror();
        setVal('invest-street', order.investStreet || '');
        setVal('invest-postal-code', order.investPostalCode || '');
        setVal('invest-city', order.investCity || '');
        setVal('invest-country', order.investCountry || 'PL');
        setVal('invest-location-description', order.investLocationDescription || '');
        const legacyInvestAddress = document.getElementById('invest-legacy-address');
        const hasStructuredInvestAddress = !!(
            order.investStreet ||
            order.investPostalCode ||
            order.investCity
        );
        if (legacyInvestAddress) {
            legacyInvestAddress.textContent = hasStructuredInvestAddress
                ? ''
                : order.investAddress
                  ? 'Adres zapisany wcześniej: ' + order.investAddress
                  : '';
            legacyInvestAddress.hidden = hasStructuredInvestAddress || !order.investAddress;
        }
        if (typeof renderInvestContactsList === 'function') {
            renderInvestContactsList(order.investContacts || [], {
                investContact: order.investContact || ''
            });
        }
        if (typeof syncInvestAddressMirror === 'function') syncInvestAddressMirror();

        setVal('transport-km', order.transportKm ?? 100);
        setVal('transport-rate', order.transportRate ?? 10);
        currentTransportMode = order.transportMode || 'full';
        currentTransportSeparate = !!order.transportSeparate;
        setVal('offer-validity', order.validity || order.offerValidity || '');
        setVal('offer-tab-validity', order.validity || order.offerValidity || '');
        setVal('offer-payment-terms', order.paymentTerms || '');
        setVal('offer-tab-payment-terms', order.paymentTerms || '');

        logger.info(
            'orderManager',
            '[enterOrderEditMode] fields filled, calling skipWizardToStep3...'
        );

        wizardConfirmedParams = new Set(WIZARD_REQUIRED_PARAMS);
        currentWizardStep = 5;
        document.querySelectorAll('.wizard-step').forEach((s) => s.classList.remove('active'));
        const target = document.getElementById('wizard-step-3');
        if (target) target.classList.add('active');
        if (typeof updateWizardIndicator === 'function') updateWizardIndicator();
        if (typeof updateWizardSummaryBar === 'function') updateWizardSummaryBar();

        const layout = document.querySelector('.well-app-layout');
        if (layout) layout.classList.remove('intro-mode');

        showSection('builder');

        logger.info('orderManager', '[enterOrderEditMode] calling refreshAll...');
        refreshAll();
        // Krok 5 (tryb edycji) chowa przyciski kreatora — sam napis „Zamówienie".
        if (typeof updateStudnieBottomNav === 'function') updateStudnieBottomNav();

        logger.info('orderManager', '[enterOrderEditMode] calling renderOrderModeBanner...');
        renderOrderModeBanner();
        if (typeof renderOfferLockBanner === 'function') renderOfferLockBanner();
        // Pieczątka zamówienia (kolumna, nie blob) — ten sam helper co oferty.
        if (window.offerPricelistBanner)
            window.offerPricelistBanner.badge({
                type: 'studnie',
                stampId: order.pricelistVersionId || null
            });

        document.title = `Zamówienie: ${order.orderNumber || order.number || orderId}`;

        logger.info('orderManager', '[enterOrderEditMode] DONE');
        showToast('<i data-lucide="package"></i> Zamówienie wczytane do edycji', 'success');
        // P1.1b: banner recovery tylko gdy draft istnieje i różni się od SAVED.
        if (window.draftAutosave) window.draftAutosave.checkRecovery('order_studnie');
    } catch (err) {
        logger.error('orderManager', 'Błąd ładowania zamówienia:', err);
        logger.error('orderManager', 'Stack:', err.stack);
        showToast('Błąd ładowania zamówienia: ' + err.message, 'error');
    }
}

window.isPreviewMode = false;

window.applyPreviewLockUI = function () {
    // G1 re-entrancy guard (kolizja saveOfferStudnie): powtórne wywołanie owijałoby
    // już owinięty wrapper (oryginał tracony w łańcuchu). exitPreviewMode reloaduje stronę.
    if (window.applyPreviewLockUI.__previewGuard) return;
    window.applyPreviewLockUI.__previewGuard = true;
    let banner = document.getElementById('preview-lock-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'preview-lock-banner';
        banner.innerHTML = `
            <div style="position:fixed; top:2rem; left:50%; transform:translateX(-50%); background:rgba(var(--slate-950-rgb), 0.8); border:2px solid var(--warn-hover); color:var(--warn-hover); padding:0.8rem 2.5rem; border-radius:40px; z-index:${LAYERS.PREVIEW_BANNER}; box-shadow:0 20px 40px rgba(var(--black-rgb), 0.8); font-weight: var(--fw-extrabold); display:flex; align-items:center; gap:1.5rem; backdrop-filter:blur(10px);">
                <span class="fs-4xl"><i data-lucide="eye"></i>️ HISTORIA — TYLKO DO ODCZYTU</span>
                <button data-csp="exitPreviewMode" data-csp-args="[]" class="btn btn-sm" style="background:var(--warn-hover); color:var(--black); border:none; padding:0.4rem 1rem; border-radius: var(--radius-lg); font-weight: var(--fw-bold);">ZAMKNIJ PODGLĄD</button>
            </div>
        `;
        document.body.appendChild(banner);
    }

    document
        .querySelectorAll('.drop-zone, #svg-trash, #studnie-product-list, .actions-bar')
        .forEach((el) => {
            el.style.pointerEvents = 'none';
            el.style.opacity = '0.7';
        });

    const originalSaveOrder = window.saveCurrentOrder;
    window.saveCurrentOrder = async () => {
        if (window.isPreviewMode)
            showToast('Zapisywanie w trybie podglądu jest zablokowane', 'error');
        else if (originalSaveOrder) await originalSaveOrder();
    };
    const originalSaveOffer = window.saveOfferStudnie;
    window.saveOfferStudnie = async () => {
        if (window.isPreviewMode) {
            showToast('Zapisywanie w trybie podglądu jest zablokowane', 'error');
            return false;
        } else if (originalSaveOffer) return await originalSaveOffer();
    };

    window.isPreviewMode = true;
};

window.exitPreviewMode = function () {
    window.location.reload();
};

async function loadOrderSnapshot(rebuiltData, orderId) {
    try {
        const order = rebuiltData;
        orderEditMode = { orderId: orderId, order: order };
        const lubricantUi = await import('./offerLubricant.js');
        lubricantUi.setStudnieLubricantSnapshot(order.lubricant || null);
        // P1 HIGH: baza do optimistic concurrency.
        order._baseUpdatedAt = order.updatedAt || null;
        editingOfferIdStudnie = order.offerId || order.offerStudnieId || null;

        visiblePrzejsciaTypes = new Set(order.visiblePrzejsciaTypes || []);

        if (order.wellDiscounts) {
            window.wellDiscounts = structuredClone(order.wellDiscounts);
        } else {
            window.wellDiscounts = {};
        }

        wells = Array.isArray(order.wells) ? structuredClone(order.wells) : [];
        if (typeof migrateWellData === 'function') migrateWellData(wells);
        if (typeof backfillSolverStamps === 'function') backfillSolverStamps(wells);
        customPrzejsciaTypes =
            typeof hydrateCustomPrzejsciaTypes === 'function'
                ? hydrateCustomPrzejsciaTypes(order.customPrzejsciaTypes || [], wells)
                : [];
        wells.forEach((w) => {
            if (!Array.isArray(w.config)) w.config = [];
            if (!Array.isArray(w.przejscia)) w.przejscia = [];

            if (typeof syncKineta === 'function') syncKineta(w);
            healUszczelkaType(w);

            if (w.przejscia) {
                w.przejscia.forEach((pr) => {
                    const prod =
                        typeof studnieProducts !== 'undefined'
                            ? typeof getStudnieProductById === 'function'
                                ? getStudnieProductById(pr.productId)
                                : studnieProducts.find((p) => p.id === pr.productId)
                            : null;
                    if (prod && prod.category) visiblePrzejsciaTypes.add(prod.category);
                });
            }
        });

        wellCounter = wells.length > 0 ? wells.length : 1;
        currentWellIndex = 0;

        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val;
        };
        setVal('offer-number', order.number || '');
        if (typeof setOrderNumberField === 'function') setOrderNumberField(order.orderNumber || '');
        setVal('offer-date', order.date || new Date().toISOString().slice(0, 10));
        setVal('offer-organization-unit', order.organizationUnit || '');
        setVal('client-name', order.clientName || '');
        setVal('client-nip', order.clientNip || '');
        setVal('client-number', order.clientNumber || '');
        setVal('client-address', order.clientAddress || '');
        setVal('client-contact', order.clientContact || '');
        setVal('invest-name', order.investName || '');
        setVal('invest-address', order.investAddress || '');
        setVal('invest-contractor', order.investContractor || '');
        if (typeof ensureInvestCountryOptions === 'function') ensureInvestCountryOptions();
        if (typeof bindInvestAddressMirror === 'function') bindInvestAddressMirror();
        setVal('invest-street', order.investStreet || '');
        setVal('invest-postal-code', order.investPostalCode || '');
        setVal('invest-city', order.investCity || '');
        setVal('invest-country', order.investCountry || 'PL');
        setVal('invest-location-description', order.investLocationDescription || '');
        const legacyInvestAddress = document.getElementById('invest-legacy-address');
        const hasStructuredInvestAddress = !!(
            order.investStreet ||
            order.investPostalCode ||
            order.investCity
        );
        if (legacyInvestAddress) {
            legacyInvestAddress.textContent = hasStructuredInvestAddress
                ? ''
                : order.investAddress
                  ? 'Adres zapisany wcześniej: ' + order.investAddress
                  : '';
            legacyInvestAddress.hidden = hasStructuredInvestAddress || !order.investAddress;
        }
        if (typeof renderInvestContactsList === 'function') {
            renderInvestContactsList(order.investContacts || [], {
                investContact: order.investContact || ''
            });
        }
        if (typeof syncInvestAddressMirror === 'function') syncInvestAddressMirror();

        if (typeof skipWizardToStep3 === 'function') skipWizardToStep3();
        if (typeof showSection === 'function') showSection('builder');
        if (typeof refreshAll === 'function') refreshAll();

        renderOrderModeBanner();
        document.title = `PODGLĄD Zamówienia: ${order.orderNumber || order.number || orderId}`;

        window.applyPreviewLockUI();
    } catch (err) {
        window.isPreviewMode = false;
        logger.error('orderManager', 'Błąd ładowania podglądu zamówienia:', err);
        showToast('Błąd ładowania podglądu zamówienia', 'error');
    }
}
window.loadOrderSnapshot = loadOrderSnapshot;

async function saveCurrentOrder(options = {}) {
    if (!orderEditMode) {
        showToast('Brak trybu zamówienia', 'error');
        return;
    }
    if (isSavingCurrentOrder) {
        try {
            if (typeof console !== 'undefined' && console.debug)
                console.debug('[orderCrud] save-skip: zapis już w locie (wyścig)');
        } catch (_e) {}
        return;
    }
    isSavingCurrentOrder = true;
    try {
        await saveCurrentOrderUnsafe(options);
        try {
            if (typeof console !== 'undefined' && console.debug)
                console.debug('[orderCrud] save-done: unsafe zakończone bez wyjątku');
        } catch (_e2) {}
    } finally {
        isSavingCurrentOrder = false;
    }
}

async function saveCurrentOrderUnsafe(options = {}) {
    if (!orderEditMode) {
        showToast('Brak trybu zamówienia', 'error');
        return;
    }

    const order = orderEditMode.order;

    // P1 HIGH: baza do optimistic concurrency — PRZED nadpisaniem updatedAt.
    if (!order._baseUpdatedAt) order._baseUpdatedAt = order.updatedAt || null;

    if (!options.skipFreeze) {
        freezeWellPrices(wells);
    }

    // Transport do freeze: wczesny odczyt pol (przed DTO), zeby zamrozone
    // udzialy trafily do order.wells przez allowlist DTO.
    const transportKmVal = parseFloat(document.getElementById('transport-km')?.value) || 0;
    const transportRateVal = parseFloat(document.getElementById('transport-rate')?.value) || 0;
    const transportModeVal =
        typeof currentTransportMode !== 'undefined' ? currentTransportMode : 'full';
    const prevModeNorm =
        typeof normalizeTransportMode === 'function'
            ? normalizeTransportMode(order.transportMode)
            : order.transportMode;
    const nextModeNorm =
        typeof normalizeTransportMode === 'function'
            ? normalizeTransportMode(transportModeVal)
            : transportModeVal;
    const transportParamsChanged =
        (order.transportKm || 0) !== transportKmVal ||
        (order.transportRate || 0) !== transportRateVal ||
        prevModeNorm !== nextModeNorm;

    order.wells =
        typeof toOrderWellsDTO === 'function'
            ? toOrderWellsDTO(structuredClone(wells))
            : structuredClone(wells);
    order.lubricant = await reconcileOrderLubricantSnapshot(order, wells);
    if (typeof window.wellDiscounts !== 'undefined') {
        order.wellDiscounts = structuredClone(window.wellDiscounts);
    }
    order.visiblePrzejsciaTypes = Array.from(visiblePrzejsciaTypes);
    order.customPrzejsciaTypes =
        typeof customPrzejsciaTypes !== 'undefined' ? structuredClone(customPrzejsciaTypes) : [];
    order.updatedAt = new Date().toISOString();

    let totalNetto = 0,
        totalWeight = 0;
    wells.forEach((well) => {
        const stats = calcWellStats(well);
        totalNetto += stats.price;
        totalWeight += stats.weight;
    });
    order.totalWeight = totalWeight;

    const saveOfferId = order.offerId || order.offerStudnieId;
    const offer = offersStudnie
        ? typeof getOfferStudnieById === 'function'
            ? getOfferStudnieById(saveOfferId)
            : offersStudnie.find((o) => o.id === saveOfferId)
        : null;

    // Zamrozenie transportu: zmiana km/stawki/trybu = refreeze wszystkich,
    // zmiana skladu/wagi = reszta na nowe/zmienione (pozostale trzymaja).
    // Musi byc PO odczycie pol a PRZED DTO — ponizej tylko przepisanie na DTO.
    if (typeof freezeTransportShares === 'function') {
        const saveTheoretical =
            typeof calcOrderTheoreticalTransport === 'function'
                ? calcOrderTheoreticalTransport(
                      totalWeight,
                      offer?.totalWeight || totalWeight,
                      transportKmVal,
                      transportRateVal,
                      transportModeVal
                  )
                : 0;
        freezeTransportShares(wells, {
            theoreticalTotal: saveTheoretical,
            refreezeAll: transportParamsChanged,
            orderLike: order
        });
        order.wells =
            typeof toOrderWellsDTO === 'function'
                ? toOrderWellsDTO(structuredClone(wells))
                : structuredClone(wells);
    }

    order.transportKm = transportKmVal;
    order.transportRate = transportRateVal;
    const organizationUnitInput = document.getElementById('offer-organization-unit');
    if (organizationUnitInput) order.organizationUnit = organizationUnitInput.value;
    order.transportMode = currentTransportMode;
    order.transportSeparate = !!currentTransportSeparate;
    order.paymentTerms =
        document.getElementById('offer-tab-payment-terms')?.value ||
        document.getElementById('offer-payment-terms')?.value ||
        order.paymentTerms ||
        '';
    order.validity =
        document.getElementById('offer-tab-validity')?.value ||
        document.getElementById('offer-validity')?.value ||
        order.validity ||
        '7 dni';

    // Persist kontaktów: sync baseline z formularza, potem te same wartości
    // do PATCH (PATCH ≡ baseline). Bez tego edycja kontaktów ginęła przy F5,
    // a diff live-vs-SAVED wieszał flagę dirty po zapisie.
    if (typeof syncOrderContactsFromForm === 'function') {
        try {
            syncOrderContactsFromForm(order);
        } catch (_e) {}
    }
    const orderContactFields =
        typeof pickOrderContactFields === 'function' ? pickOrderContactFields(order) : {};

    // RAZEM z zamrozonych udzialow (nie z proporcji na zywo) — suma
    // zamrozonych = to co widzi tabela; teoretyczny w linii rozliczenia.
    let frozenTotal = 0;
    wells.forEach((well) => {
        const fz =
            well && well.frozenTransportCost != null && isFinite(Number(well.frozenTransportCost))
                ? Number(well.frozenTransportCost)
                : 0;
        frozenTotal += fz;
    });
    if (typeof freezeTransportShares !== 'function' && transportKmVal > 0) {
        const offerTotalWeight = offer?.totalWeight || totalWeight;
        const fullOfferCost =
            (typeof calcTransportCount === 'function'
                ? calcTransportCount(offerTotalWeight, currentTransportMode)
                : Math.ceil(offerTotalWeight / MAX_TRANSPORT_WEIGHT)) *
            transportKmVal *
            transportRateVal;
        frozenTotal = offerTotalWeight > 0 ? (fullOfferCost * totalWeight) / offerTotalWeight : 0;
    }
    const orderTotal = sumOrderNettoWithLubricant(totalNetto + frozenTotal, order.lubricant);
    order.totalNetto = orderTotal;
    order.totalBrutto = _moneyRoundOrder(orderTotal * 1.23);

    // P1-A: projekcja skalarna (config/przejscia w wells, nie duplikowane).
    order.wellsExport = wells.map((well) => {
        const stats = calcWellStats(well);
        const frozenShare =
            well && well.frozenTransportCost != null && isFinite(Number(well.frozenTransportCost))
                ? Number(well.frozenTransportCost)
                : null;
        const wellTransportCost =
            frozenShare != null
                ? frozenShare
                : totalWeight > 0
                  ? frozenTotal * (stats.weight / totalWeight)
                  : 0;
        const zwienczenie =
            typeof getWellZwienczenieName === 'function' ? getWellZwienczenieName(well) : '—';
        return buildWellsExportEntry(well, stats, wellTransportCost, zwienczenie);
    });

    // P1 HIGH: PATCH pojedynczego zamówienia + 409 przy konflikcie
    // (wcześniej fire-and-forget bez sprawdzania res.ok).
    if (typeof patchSingleOrderStudnie === 'function') {
        const saved = await patchSingleOrderStudnie(order, {
            wells: order.wells,
            wellDiscounts: order.wellDiscounts,
            kartaBudowy: order.kartaBudowy,
            customPrzejsciaTypes: order.customPrzejsciaTypes,
            updatedAt: order.updatedAt,
            wellsExport: order.wellsExport,
            lubricant: order.lubricant,
            totalWeight: order.totalWeight,
            totalNetto: order.totalNetto,
            totalBrutto: order.totalBrutto,
            transportKm: order.transportKm,
            transportRate: order.transportRate,
            organizationUnit: order.organizationUnit,
            transportMode: order.transportMode,
            transportSeparate: !!order.transportSeparate,
            paymentTerms: order.paymentTerms,
            validity: order.validity,
            ...orderContactFields
        });
        if (!saved) {
            try {
                if (typeof console !== 'undefined' && console.debug)
                    console.debug(
                        '[orderCrud] save-exit: konflikt/odmowa (saved=false), stan zapisany w modalu'
                    );
            } catch (_e) {}
            return;
        }
    } else {
        // P4: fallback na tym samym standardzie co patchSingleOrderStudnie —
        // baseUpdatedAt + version + obsługa 409 + sync z odpowiedzi serwera.
        try {
            /** @type {any} dynamiczny PATCH body (pola kontaktów dokładane spreadem) */
            const fallbackBody = {
                wells: order.wells,
                wellDiscounts: order.wellDiscounts,
                kartaBudowy: order.kartaBudowy,
                updatedAt: order.updatedAt,
                wellsExport: order.wellsExport,
                lubricant: order.lubricant,
                totalWeight: order.totalWeight,
                totalNetto: order.totalNetto,
                totalBrutto: order.totalBrutto,
                transportKm: order.transportKm,
                transportRate: order.transportRate,
                organizationUnit: order.organizationUnit,
                transportMode: order.transportMode,
                transportSeparate: !!order.transportSeparate,
                paymentTerms: order.paymentTerms,
                validity: order.validity,
                ...orderContactFields,
                baseUpdatedAt:
                    typeof getOrderBaseUpdatedAt === 'function'
                        ? getOrderBaseUpdatedAt(order)
                        : order._baseUpdatedAt || order.updatedAt || null
            };
            if (typeof order.version === 'number') fallbackBody.version = order.version;
            const fallbackRes = await fetch(`/api/orders-studnie/${order.id}`, {
                method: 'PATCH',
                headers: authHeaders(),
                body: JSON.stringify(fallbackBody)
            });
            if (fallbackRes.status === 409 || fallbackRes.status === 423) {
                const conflictBody = await fallbackRes.json().catch(() => ({}));
                if (typeof handleOrderConflict === 'function') {
                    const extra =
                        fallbackRes.status === 423 && conflictBody.holder
                            ? { lockHolder: conflictBody.holder }
                            : undefined;
                    await handleOrderConflict(order, conflictBody, extra);
                }
                return;
            }
            if (!fallbackRes.ok) throw new Error(`HTTP ${fallbackRes.status}`);
            const fallbackOk = await fallbackRes.json().catch(() => ({}));
            if (typeof markOrderSaved === 'function') {
                markOrderSaved(
                    order,
                    (fallbackOk && fallbackOk.updatedAt) || order.updatedAt,
                    fallbackOk && typeof fallbackOk.version === 'number'
                        ? fallbackOk.version
                        : undefined
                );
            }
            if (typeof syncOrdersStudnieEntry === 'function') syncOrdersStudnieEntry(order);
        } catch (err) {
            logger.error('orderManager', 'Błąd zapisu zamówienia:', err);
            try {
                if (typeof console !== 'undefined' && console.debug)
                    console.debug('[orderCrud] save-exit: wyjątek zapisu', {
                        error: err && err.message ? err.message : String(err)
                    });
            } catch (_e) {}
            // A1: offline/network — draft zachowany, jasny komunikat.
            var _kind = typeof saveErrorKind === 'function' ? saveErrorKind(err) : 'unknown';
            var _off = typeof saveOfflineMessage === 'function' ? saveOfflineMessage(_kind) : null;
            showToast(_off || 'Błąd zapisu zamówienia', _off ? 'warning' : 'error');
            return;
        }
    }
    showToast('<i data-lucide="package"></i> Zamówienie zapisane', 'success');
    // P1.1b: sukces SAVED kasuje draft zamówienia.
    if (window.draftAutosave) window.draftAutosave.clearContext('order_studnie', order.id);
    renderOrderModeBanner();
    if (typeof renderOfferSummary === 'function') renderOfferSummary();
    if (window.kartotekaUI) {
        window.kartotekaUI.notifyOrderMutation();
    }
}

window.createOrderFromOffer = createOrderFromOffer;
window.saveOrderStudnie = saveOrderStudnie;
window.saveCurrentOrder = saveCurrentOrder;
window.deleteOrderStudnie = deleteOrderStudnie;
window.getCurrentOfferOrder = getCurrentOfferOrder;
window.enterOrderEditMode = enterOrderEditMode;
window.finalizeOrderFromOffer = finalizeOrderFromOffer;

async function syncSourceData(options = {}) {
    let synced = '';
    try {
        if (typeof orderEditMode !== 'undefined' && orderEditMode) {
            if (typeof window.saveCurrentOrder === 'function') {
                await window.saveCurrentOrder(options);
                synced += 'Zamówienie';
            }
        } else {
            if (typeof window.saveOfferStudnie === 'function') {
                const offerSaved = await window.saveOfferStudnie();
                if (offerSaved) synced += 'Oferta';
            }
        }
    } catch (err) {
        logger.error('orderManager', 'syncSourceData error:', err);
    }
    return synced;
}
window.syncSourceData = syncSourceData;
window.pendingOrderCreationData = pendingOrderCreationData;

// P1.1b: draft lokalny (odrębna warstwa obok SAVED) — rejestracja na końcu modułu.
if (window.draftAutosave) {
    window.draftAutosave.initKind('offer_studnie');
    window.draftAutosave.initKind('order_studnie');
}
