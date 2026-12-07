// @ts-check
/* ===== CRUD OFERT (RURY) ===== */
/* Wydzielone z app.js — odpowiedzialność: zapis, ładowanie, duplikacja, usuwanie, historia ofert */
/* Zależności: offers, currentOfferItems, editingOfferId, editingOfferAssignedUserId/Name, currentUser (globalne) */

// SSoT zaokrągleń: shared/formatters.js → roundMoney (2 miejsca, half-up).
// Fallback wyłącznie dla sandboxów vm/testów bez formatters.js.
const _moneyRoundOfferCrud =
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

window.editingOfferCreatedByUserId = null;
window.editingOfferCreatedByUserName = '';
window.isSavingOffer = false;
/* Pieczątka po „Przelicz do aktywnego" — active.id z bannera; saveOffer
 * dokleja do offerDoc tylko gdy ustawione, czyści po udanym zapisie. */
let pendingRuryStampId = null;
let pendingRuryOfferId = null;
/* calculateTransports, calculateTransportDistributionStandalone z transport.js */
/* renderOfferItems, generateOfferNumber z offerItems.js */
/* showToast, appConfirm, closeModal z shared/ui.js; authHeaders z shared/auth.js; fmt z shared/formatters.js */

/* ===== POBIERANIE PLIKU OFERTY ===== */

function downloadOfferFile(offer) {
    const json = JSON.stringify(offer, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeNumber = offer.number.replace(/[/\\:*?"<>|]/g, '_');
    a.href = url;
    a.download = window.ExportFilenames
        ? window.ExportFilenames.filename('oferta', [[offer.number], [offer.date]], 'json')
        : `Oferta_${safeNumber}_${offer.date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/* ===== ZAPIS OFERTY ===== */

async function saveOffer() {
    if (window.orderEditMode) {
        showToast('Edycja oferty zablokowana w trybie edycji zamówienia', 'warning');
        return;
    }
    if (window.isSavingOffer) return;
    const fields = getOfferFormFields();
    if (!fields.number) {
        showToast('Podaj numer oferty', 'error');
        return;
    }
    if (currentOfferItems.length === 0) {
        showToast('Dodaj przynajmniej jeden produkt', 'error');
        return;
    }
    const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
    const transportCostPerTrip = _moneyRoundOfferCrud(fields.transportKm * fields.transportRate);

    const transportResult = calculateTransports(currentOfferItems);
    const transportCount =
        typeof getRuryTransportCount === 'function'
            ? getRuryTransportCount(currentOfferItems)
            : transportResult.totalTransports;
    const transportCost = _moneyRoundOfferCrud(
        importedTransport ? importedTransport.cost : transportCount * transportCostPerTrip
    );
    const transportAllocation = currentRuryTransportSeparate
        ? { version: 1, items: [] }
        : calculateTransportAllocation(currentOfferItems, transportCost);

    let lubricantSnapshot;
    try {
        const lubricantModule = await import('./offerLubricant.js');
        lubricantSnapshot = await lubricantModule.snapshotForSave(currentOfferItems);
    } catch (error) {
        showToast(error?.message || 'Nie udało się przeliczyć środka poślizgowego', 'error');
        return;
    }

    let totalNetto = 0;
    currentOfferItems.forEach((item) => {
        const priceAfterDiscount = _moneyRoundOfferCrud(
            item.unitPrice * (1 - item.discount / 100) +
                (item.pehdCostPerUnit || 0) +
                (item.surcharge || 0)
        );
        const transportCents = getTransportAllocationCents(transportAllocation, item.uid);
        totalNetto += _moneyRoundOfferCrud(
            (_moneyRoundOfferCrud(priceAfterDiscount) * 100 * item.quantity + transportCents) / 100
        );
    });
    // Osobna pozycja: koszt nie siedzi w cenach jednostkowych — dolicz raz do sumy.
    if (currentRuryTransportSeparate) totalNetto += _moneyRoundOfferCrud(transportCost);
    if (lubricantSnapshot.enabled) totalNetto += _moneyRoundOfferCrud(lubricantSnapshot.priceNetto);
    totalNetto = _moneyRoundOfferCrud(totalNetto);

    const assignedUserRes = await assignOfferSupervisor(
        currentUser,
        !editingOfferId,
        editingOfferId
    );
    if (assignedUserRes === undefined) {
        showToast('Anulowano zapis oferty - brak wybranego opiekuna', 'info');
        return;
    }
    if (assignedUserRes) {
        editingOfferAssignedUserId = assignedUserRes.id;
        editingOfferAssignedUserName = assignedUserRes.displayName || assignedUserRes.username;
        const btnChangeUser = document.getElementById('btn-change-offer-user');
        if (btnChangeUser)
            btnChangeUser.innerHTML = `<i data-lucide="user"></i> Opiekun: ${escapeHtml(editingOfferAssignedUserName)}`;
        if (window.lucide) lucide.createIcons();
    }

    let storageService;
    try {
        const mod = await import('../shared/StorageService.js');
        storageService = mod.storageService;
    } catch (e) {
        logger.error('offerCrud', '[App] Błąd importu StorageService:', e);
        showToast('Błąd ładowania modułu zapisu oferty', 'error');
        return;
    }

    let existingDoc = null;
    if (editingOfferId) {
        try {
            existingDoc = await storageService.getOfferById(editingOfferId);
        } catch (e) {
            logger.warn('offerCrud', '[App] Nie udało się pobrać istniejącej oferty do edycji:', e);
        }
    }

    const base = buildBaseOfferDoc({
        id: editingOfferId || (pendingRuryOfferId ||= 'offer_' + Date.now()),
        type: 'offer',
        fields: fields,
        existingDoc: existingDoc,
        currentUser: currentUser,
        assignedUserId: editingOfferAssignedUserId,
        assignedUserName: editingOfferAssignedUserName,
        createdByUserId: window.editingOfferCreatedByUserId,
        createdByUserName: window.editingOfferCreatedByUserName
    });

    const offerDoc = Object.assign({}, base, {
        items: structuredClone(currentOfferItems),
        transportCostPerTrip: transportCostPerTrip,
        transportMode: currentRuryTransportMode || 'full',
        transportSeparate: !!currentRuryTransportSeparate,
        transportCount: importedTransport ? importedTransport.count : transportCount,
        transportCost: transportCost,
        externalTransportCost: importedTransport ? importedTransport.cost : null,
        ...(!currentRuryTransportSeparate ? { transportAllocation } : {}),
        zabezpieczenieTransportuEnabled: !!window.zabezpieczenieTransportuEnabled,
        lubricant: lubricantSnapshot,
        totalNetto: totalNetto,
        totalBrutto: _moneyRoundOfferCrud(totalNetto * 1.23)
    });
    // Pieczątka po „Przelicz do aktywnego" — tylko gdy recalc ją ustawił.
    if (pendingRuryStampId) offerDoc.pricelistVersionId = pendingRuryStampId;

    window.isSavingOffer = true;
    try {
        if (offerDoc.items.length === 0) {
            showToast('Błąd: Nie można zapisać pustej oferty.', 'error');
            return;
        }
        const result = await storageService.saveOffer(offerDoc, {
            generateOfferNumber: !editingOfferId
        });
        if (!importedTransport && window.isRuryTransportSeparate)
            window.isRuryTransportSeparate.imported = null;
        pendingRuryStampId = null;
        showToast('Oferta zapisana <i data-lucide="check"></i>', 'success');
        editingOfferId = result.id || offerDoc.id;
        pendingRuryOfferId = null;
        const numberInput = document.getElementById('offer-number');
        if (result.number && numberInput) {
            numberInput.value = result.number;
            numberInput.dataset.numberGenerated = 'false';
        }

        // Aktualizuj lokalna tablice do natychmiastowego renderowania
        const idx = offers.findIndex((o) => o.id === offerDoc.id);
        if (idx >= 0)
            offers[idx] = {
                ...offerDoc,
                number: result.number || offerDoc.number,
                id: offerDoc.id
            };
        else
            offers.push({ ...offerDoc, number: result.number || offerDoc.number, id: offerDoc.id });
        if (typeof _rebuildRuryOffersMap === 'function') _rebuildRuryOffersMap();

        renderSavedOffers();
        // Badge na pieczątkę z zapisu (pending już wyczyszczony).
        if (window.offerPricelistBanner)
            window.offerPricelistBanner.badge({
                type: 'rury',
                stampId: offerDoc.pricelistVersionId || null,
                anchorId: 'offer-form-title'
            });
        // P1.1b: sukces SAVED kasuje draft (zapis draftu ≠ zapis SAVED).
        if (window.draftAutosave)
            window.draftAutosave.clearContext('offer_rury', 'new', editingOfferId);
    } catch (err) {
        logger.error('offerCrud', '[App] Save error:', err);
        // 423: zapis odrzucony — ktos inny trzyma blokade. Formularza NIE
        // podmieniac (ochrona niezapisanych zmian uzytkownika).
        if (window.lockService && window.lockService.isLocked(err)) {
            const info = window.lockService.describeHolder(err.holder);
            showToast(
                'Zapis odrzucony — dokument edytuje ' +
                    info.name +
                    '. Skopiuj swoje zmiany. Niezapisane zmiany zachowane w drafcie.',
                'warning'
            );
            return;
        }
        // Cennik obowiązujący zmienił się (pin w innym oknie) — to nie konflikt
        // edycji: nie podmieniamy formularza, tylko unieważniamy cache etykiet.
        if (err && err.code === 'STALE_PRICELIST') {
            if (window.pricelistVersions && window.pricelistVersions.clearSummaryCache)
                window.pricelistVersions.clearSummaryCache();
            showToast(
                'Cennik obowiązujący się zmienił — odśwież stronę i przelicz ofertę ponownie.',
                'warning'
            );
            return;
        }
        // P0-D2: konflikt wersji — serwer wygrywa, formularz zastąpiony świeżą
        // kopią. Bez auto-merge (wartości kalkulacyjne zależne od siebie).
        // Bezpieczne: loadOffer nie woła save (tylko render/showSection/goToPhase).
        const conflict =
            typeof isVersionConflict === 'function'
                ? isVersionConflict(err)
                : err?.code === 'VERSION_CONFLICT';
        if (conflict) {
            showToast(
                'Oferta zmieniona przez innego użytkownika — wczytano aktualną wersję. Niezapisane zmiany zachowane w drafcie.',
                'warning'
            );
            try {
                const fresh = await storageService.getOfferById(offerDoc.id);
                if (fresh) {
                    const idx2 = offers.findIndex((o) => o.id === offerDoc.id);
                    if (idx2 >= 0) offers[idx2] = { ...fresh, id: fresh.id };
                    else offers.push({ ...fresh, id: fresh.id });
                    if (typeof _rebuildRuryOffersMap === 'function') _rebuildRuryOffersMap();
                    renderSavedOffers();
                    await loadOffer(offerDoc.id);
                }
            } catch (_e) {
                /* toast powyżej już poinformował */
            }
            return;
        }
        // A1: offline/network — draft zachowany, jasny komunikat.
        var _kind = typeof saveErrorKind === 'function' ? saveErrorKind(err) : 'unknown';
        var _off = typeof saveOfflineMessage === 'function' ? saveOfflineMessage(_kind) : null;
        if (_off) {
            showToast(_off, 'warning');
            return;
        }
        // P1-idle: 401 po 1h bezczynnosci / 7d absolute — draft zachowany
        // (clearContext tylko po sukcesie), modal zamiast cichego redirectu.
        if (_kind === 'session-idle' || _kind === 'session-expired') {
            var _msg =
                typeof saveSessionIdleMessage === 'function'
                    ? saveSessionIdleMessage(_kind)
                    : 'Sesja wygasła — zaloguj się ponownie. Zmiany zachowane w drafcie.';
            showToast(_msg, 'warning');
            try {
                if (
                    window.sessionIdle &&
                    typeof window.sessionIdle.notifyUnauthorized === 'function'
                )
                    window.sessionIdle.notifyUnauthorized(err);
            } catch (_e) {}
            return;
        }
        showToast('Błąd zapisu oferty', 'error');
    } finally {
        window.isSavingOffer = false;
    }
}

/* ===== CZYSZCZENIE FORMULARZA ===== */

function clearOfferForm() {
    if (window.lockService) window.lockService.release();
    // P1.1b: nowa oferta = nowy kontekst — sprzątnij draft poprzedniego.
    if (window.draftAutosave)
        window.draftAutosave.clearContext('offer_rury', editingOfferId || 'new');
    editingOfferId = null;
    pendingRuryOfferId = null;
    editingOfferAssignedUserId = null;
    editingOfferAssignedUserName = '';
    pendingRuryStampId = null;
    // Nowa oferta = cennik obowiązujący, nie wersja poprzedniej oferty.
    applyRuryOfferPricelist(null).catch(() => {});
    window.editingOfferCreatedByUserId = null;
    window.editingOfferCreatedByUserName = '';
    if (window.offerPricelistBanner) window.offerPricelistBanner.hide('rury');
    if (window.offerPricelistBanner)
        window.offerPricelistBanner.badge({
            type: 'rury',
            stampId: null,
            anchorId: 'offer-form-title'
        });
    clearOfferFormFields(generateOfferNumber);
    if (typeof clearOrderEditState === 'function') clearOrderEditState();
    currentOfferItems = [];
    import('./offerLubricant.js').then((module) => module.reset()).catch(() => {});

    // Aktualizacja UI
    const titleEl = document.getElementById('offer-form-title');
    if (titleEl)
        titleEl.innerHTML = `<i data-lucide="clipboard-list"></i> Dane klienta i oferty (Nowa)`;
    if (window.lucide) lucide.createIcons();

    const btnChangeUser = document.getElementById('btn-change-offer-user');
    if (btnChangeUser) {
        btnChangeUser.style.display = currentUser ? 'inline-block' : 'none';
        btnChangeUser.innerHTML = `<i data-lucide="user"></i> Zmień opiekuna`;
        if (window.lucide) lucide.createIcons();
    }

    const btnSaveOffer = document.getElementById('btn-save-offer');
    if (btnSaveOffer) {
        btnSaveOffer.innerHTML = '<i data-lucide="save"></i> Zapisz ofertę';
        if (window.lucide) lucide.createIcons();
    }

    syncTransportSecurity();
    renderOfferItems();
    if (typeof goToPhase === 'function') goToPhase(1);
}

/* ===== ŁADOWANIE OFERTY ===== */

async function loadOffer(id) {
    // Nowy kontekst oferty: pieczątka z poprzedniego „Przelicz" nie może wyciec.
    pendingRuryStampId = null;
    // Twarda blokada: drugi uzytkownik nie otwiera formularza wcale (modal 423).
    if (
        window.lockService &&
        !(await window.lockService.tryOpen('offer', id, function () {
            loadOffer(id);
        }))
    )
        return;
    let offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(id)
            : offers.find((o) => o.id === id);
    let srv = null;
    try {
        const { storageService } = await import('../shared/StorageService.js');
        srv = storageService;
    } catch (e) {
        logger.warn('offerCrud', 'Could not import storageService', e);
    }

    if (!offer) {
        try {
            if (srv) offer = await srv.getOfferById(id);
        } catch (_e) {
            showToast('Błąd: Nie znaleziono oferty w bazie.', 'error');
            return;
        }
    }
    if (!offer) return;

    // Normalizuj, jeśli są to dane archiwalne
    let normalized = srv && srv.normalizeOffer ? srv.normalizeOffer(offer) : offer;

    // Lista ofert (GET /) zwraca slim bez transportKm/Rate/Mode — dociągnij pełny dokument.
    if (
        srv &&
        (normalized.transportKm === undefined ||
            normalized.transportRate === undefined ||
            normalized.transportMode === undefined)
    ) {
        try {
            const full = await srv.getOfferById(id);
            if (full) normalized = srv.normalizeOffer ? srv.normalizeOffer(full) : full;
        } catch (_e) {
            /* fallback na wersję z listy */
        }
    }

    // Baseline SAVED z wczytanego dokumentu (false-positive guard):
    // getSavedDoc czyta cache offers — bez podmiany widzi slim/stale z listy,
    // a diff live-vs-SAVED sieje brud mimo braku edycji (jak studnie:135-143).
    try {
        if (!normalized.id) normalized.id = id;
        if (typeof offers !== 'undefined' && Array.isArray(offers) && normalized.id) {
            const _li = offers.findIndex((o) => o && String(o.id) === String(normalized.id));
            if (_li >= 0) offers[_li] = normalized;
            else offers.push(normalized);
            if (typeof window._rebuildRuryOffersMap === 'function') window._rebuildRuryOffersMap();
            else if (typeof _rebuildRuryOffersMap === 'function') _rebuildRuryOffersMap();
        }
    } catch (_e) {}

    if (typeof clearOrderEditState === 'function') clearOrderEditState();
    editingOfferId = id;
    editingOfferAssignedUserId = normalized.userId || null;
    editingOfferAssignedUserName = normalized.userName || '';
    window.editingOfferCreatedByUserId = normalized.createdByUserId || null;
    window.editingOfferCreatedByUserName = normalized.createdByUserName || '';
    const finalNumber =
        normalized.number ||
        normalized.offerNumber ||
        normalized.title ||
        normalized.offerName ||
        '';
    setOfferFormFields({
        number: finalNumber,
        date: normalized.date,
        organizationUnit: normalized.organizationUnit || '',
        clientName: normalized.clientName,
        clientNumber: normalized.clientNumber,
        clientNip: normalized.clientNip,
        clientAddress: normalized.clientAddress,
        clientContact: normalized.clientContact,
        clientContacts: normalized.clientContacts,
        contactPerson: normalized.contactPerson,
        clientPhone: normalized.clientPhone,
        clientEmail: normalized.clientEmail,
        investName: normalized.investName,
        investAddress: normalized.investAddress,
        investContractor: normalized.investContractor,
        investStreet: normalized.investStreet,
        investPostalCode: normalized.investPostalCode,
        investCity: normalized.investCity,
        investCountry: normalized.investCountry,
        investLocationDescription: normalized.investLocationDescription,
        investContact: normalized.investContact,
        investContacts: normalized.investContacts || [],
        notes: normalized.notes,
        paymentTerms: normalized.paymentTerms,
        validity: normalized.validity,
        transportKm: normalized.externalTransportCost != null ? 0 : normalized.transportKm,
        transportRate: normalized.externalTransportCost != null ? 0 : normalized.transportRate
    });
    currentRuryTransportMode = normalized.transportMode || 'full';
    currentRuryTransportSeparate = !!normalized.transportSeparate;
    if (window.isRuryTransportSeparate) {
        window.isRuryTransportSeparate.imported =
            normalized.externalTransportCost != null
                ? {
                      id,
                      cost: Number(normalized.externalTransportCost),
                      count: Number(normalized.transportCount) || 1
                  }
                : null;
    }
    currentOfferItems = structuredClone(normalized.items || []);
    import('./offerLubricant.js')
        .then((module) => module.restore(normalized.lubricant))
        .catch((error) =>
            logger.warn('offerCrud', 'Nie udało się odtworzyć środka poślizgowego', error)
        );

    // Backfill uid dla starych itemów (flagi 'ordered' nie przechowujemy — obliczamy z ordersRury)
    if (typeof loadOrdersRury === 'function' && (!ordersRury || ordersRury.length === 0)) {
        try {
            await loadOrdersRury();
        } catch (e) {
            logger.error('offerCrud', 'Błąd ładowania zamówień rur:', e);
            showToast('Nie udało się załadować zamówień', 'warning');
        }
    }
    currentOfferItems.forEach((item) => {
        if (!item.uid)
            item.uid = 'rur_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    });

    // Uprawnienia
    const isAdmin = currentUser && currentUser.role === 'admin';
    const isOwner =
        currentUser &&
        (normalized.userId === currentUser.id || normalized.creatorId === currentUser.id);
    const subUsers = (currentUser && currentUser.subUsers) || [];
    const isPro = currentUser && currentUser.role === 'pro';
    const isSubUserOffer = isPro && subUsers.includes(normalized.userId);
    const canEdit = isAdmin || isOwner || isSubUserOffer;

    // Aktualizacja UI
    const titleEl = document.getElementById('offer-form-title');
    if (titleEl)
        titleEl.innerHTML = `<i data-lucide="pencil"></i> Edycja Oferty: <span class="fw-bold">${escapeHtml(normalized.number || id)}</span>`;
    if (window.lucide) lucide.createIcons();

    const btnChangeUser = document.getElementById('btn-change-offer-user');
    if (btnChangeUser) {
        btnChangeUser.style.display = currentUser ? 'inline-block' : 'none';
        if (editingOfferAssignedUserName) {
            btnChangeUser.innerHTML = `<i data-lucide="user"></i> Opiekun: ${escapeHtml(editingOfferAssignedUserName)}`;
        } else {
            btnChangeUser.innerHTML = `<i data-lucide="user"></i> Zmień opiekuna`;
        }
        if (window.lucide) lucide.createIcons();
    }

    const btnSaveOffer = document.getElementById('btn-save-offer');
    if (btnSaveOffer) {
        btnSaveOffer.innerHTML = '<i data-lucide="save"></i> Zapisz zmiany';
        btnSaveOffer.disabled = !canEdit;
        btnSaveOffer.title = canEdit ? 'Zapisz zmiany' : 'Brak uprawnień do edycji';
        if (window.lucide) lucide.createIcons();
    }

    window.zabezpieczenieTransportuEnabled =
        normalized.zabezpieczenieTransportuEnabled !== undefined
            ? !!normalized.zabezpieczenieTransportuEnabled
            : (normalized.items || []).some((i) => i.productId && i.productId.startsWith('ZT-'));
    // Cennik oferty: katalog z wersji pieczątki (podgląd cennika i przeliczenia),
    // pozycje trzymają własne unitPrice ze snapshotu oferty.
    await applyRuryOfferPricelist(normalized.pricelistVersionId);
    if (typeof updateZabezpieczenieTransportuUI === 'function') updateZabezpieczenieTransportuUI();
    syncTransportSecurity();
    renderOfferItems();
    if (window.offerPricelistBanner) {
        window.offerPricelistBanner.refresh({
            type: 'rury',
            stampId: normalized.pricelistVersionId || null,
            anchorId: 'offer-form-title',
            onRecalc: function (activeId) {
                return recalcRuryToActive(activeId);
            }
        });
        window.offerPricelistBanner.badge({
            type: 'rury',
            stampId: normalized.pricelistVersionId || null,
            anchorId: 'offer-form-title'
        });
    }
    showSection('builder');
    if (typeof goToPhase === 'function') goToPhase(3);
    showToast('Wczytano ofertę: ' + (normalized.number || 'bez numeru'), 'info');
    // False-positive guard: wyczysc stale flagi brudu z poprzedniego dokumentu.
    // checkRecovery ponizej postawi je na nowo, jesli odtworzy draft.
    try {
        if (typeof _excelDirty !== 'undefined') _excelDirty = false;
    } catch (_e) {}
    try {
        if (window.draftAutosave && typeof window.draftAutosave.resetWizardDirty === 'function')
            window.draftAutosave.resetWizardDirty();
    } catch (_e2) {}
    // P1.1b: banner recovery tylko gdy draft istnieje i różni się od SAVED.
    if (window.draftAutosave) window.draftAutosave.checkRecovery('offer_rury');
}

// Kompatybilność z PVSalesUI
window.loadSavedOfferData = function (doc, id) {
    offers = offers.filter((o) => o.id !== id);
    offers.push({ ...doc, id: id });
    loadOffer(id);
};

/* ===== DUPLIKACJA ===== */

/**
 * Cennik oferty rur: podstawia dane osi z wersji pieczątki. Pozycje oferty
 * trzymają własne `unitPrice` (snapshot), więc podmiana dotyczy katalogu:
 * podglądu cennika i ewentualnego przeliczenia.
 * Brak pieczątki / błąd → obowiązujący (ACTIVE) z jawnym komunikatem.
 * @param {string|null|undefined} stampId
 * @returns {Promise<boolean>} true = katalog z wersji oferty
 */
async function applyRuryOfferPricelist(stampId) {
    const pv = window.pricelistVersions;
    if (stampId && pv && typeof pv.applyOfferPricelist === 'function') {
        try {
            if (await pv.applyOfferPricelist('rury', stampId)) return true;
        } catch (e) {
            logger.warn('offerCrud', 'cennik oferty niedostępny', String(e));
            showToast(
                'Nie udało się wczytać cennika oferty (' + stampId + ') — liczę z obowiązującego',
                'warning'
            );
        }
    }
    if (pv && typeof pv.setOfferStamp === 'function') pv.setOfferStamp('rury', null);
    if (typeof loadProducts === 'function') products = await loadProducts({ source: 'active' });
    return false;
}

/**
 * „Przelicz do aktywnego" (rury): ceny jednostkowe z live cennika ACTIVE.
 * Poza tym zero zmian logiki — unitPrice edycji trzyma zapis (frozen).
 * activeId z bannera ląduje w pendingStampId — saveOffer dokleja je jako
 * pieczątkę (serwer weryfikuje zgodność z ACTIVE, 409 w przeciwnym razie).
 * @param {string} [activeId] id aktywnej wersji cennika
 * @returns {Promise<boolean>} true = przeliczono
 */
async function recalcRuryToActive(activeId) {
    if (typeof activeId === 'string' && activeId) pendingRuryStampId = activeId;
    // Katalog musi być ACTIVE — nie wersja pieczątki, z której liczyła oferta.
    await applyRuryOfferPricelist(null);
    currentOfferItems.forEach(function (item) {
        if (!item || !item.productId) return;
        const product =
            typeof getRuryProductById === 'function' ? getRuryProductById(item.productId) : null;
        if (product && product.price != null) item.unitPrice = product.price;
    });
    renderOfferItems();
    // Badge od razu na pending (nie dopiero po zapisie+reload).
    if (window.offerPricelistBanner)
        window.offerPricelistBanner.badge({
            type: 'rury',
            stampId: pendingRuryStampId || null,
            anchorId: 'offer-form-title'
        });
    return true;
}

function duplicateOffer(id) {
    const offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(id)
            : offers.find((o) => o.id === id);
    if (!offer) return;
    const newOffer = structuredClone(offer);
    newOffer.id = 'offer_' + Date.now();
    newOffer.number = offer.number + ' (kopia)';
    newOffer.userId = currentUser ? currentUser.id : null;
    newOffer.userName = currentUser
        ? currentUser.firstName && currentUser.lastName
            ? `${currentUser.firstName} ${currentUser.lastName}`
            : currentUser.username
        : '';
    newOffer.createdAt = new Date().toISOString();
    newOffer.updatedAt = new Date().toISOString();
    offers.push(newOffer);
    saveOffersData(offers);
    renderSavedOffers();
    showToast('Zduplikowano ofertę', 'success');
}

/* ===== USUWANIE ===== */

async function deleteOffer(id) {
    if (
        !(await appConfirm('Czy na pewno usunąć tę ofertę?', {
            title: 'Usuwanie oferty',
            type: 'danger'
        }))
    )
        return;
    try {
        const res = await fetch(`/api/offers-rury/${id}`, {
            method: 'DELETE',
            headers: authHeaders()
        });
        if (!res.ok) {
            const err = await res.json();
            showToast(err.error || 'Błąd usuwania', 'error');
            return;
        }
        offers = offers.filter((o) => o.id !== id);
        // P1.1b: DELETE dokumentu sprząta jego draft (bez omijania blokad).
        if (window.draftAutosave) window.draftAutosave.clearContext('offer_rury', id);
        // Brak release po DELETE z premedytacją: dokumentu nie ma, więc
        // POST /api/locks/release wróciłby z celowym 404 guarda P1.5,
        // nic nie zwalniając. Wygasłe blokady czyszczą się same.
        renderSavedOffers();
        showToast('Oferta usunięta', 'info');
    } catch (err) {
        logger.error('offerCrud', 'deleteOffer error:', err);
        showToast('Błąd połączenia z serwerem', 'error');
    }
}

function downloadExistingOffer(id) {
    const offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(id)
            : offers.find((o) => o.id === id);
    if (!offer) return;
    downloadOfferFile(offer);
    showToast('Pobrano plik oferty', 'success');
}

/* ===== HISTORIA OFERTY ===== */

async function restoreOfferVersion(offerId, historyIndex) {
    const offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(offerId)
            : offers.find((o) => o.id === offerId);
    if (!offer) return;
    // P1-C: lista niesie historię slim (bez pełnych pozycji) — pełny snapshot z detalu.
    let history = offer.history;
    if (!history?.[historyIndex]?.items) {
        try {
            const { storageService: ss } = await import('../shared/StorageService.js');
            const srv = ss ? await ss.getOfferById(offerId) : null;
            if (srv?.history?.[historyIndex]) history = srv.history;
        } catch (_e) {
            /* fallback na wersję z listy */
        }
    }
    if (!history || !history[historyIndex]) return;

    const snapshot = history[historyIndex];

    // Wczytaj migawke jako nowa oferte z biezacym ID edycji
    editingOfferId = offer.id;
    setOfferFormFields({
        number: snapshot.number || offer.number,
        date: snapshot.date || offer.date,
        organizationUnit: snapshot.organizationUnit || '',
        clientName: snapshot.clientName,
        clientNumber: snapshot.clientNumber,
        clientNip: snapshot.clientNip,
        clientAddress: snapshot.clientAddress,
        clientContact: snapshot.clientContact,
        clientContacts: snapshot.clientContacts,
        contactPerson: snapshot.contactPerson,
        clientPhone: snapshot.clientPhone,
        clientEmail: snapshot.clientEmail,
        investName: snapshot.investName,
        investAddress: snapshot.investAddress,
        investContractor: snapshot.investContractor,
        investStreet: snapshot.investStreet,
        investPostalCode: snapshot.investPostalCode,
        investCity: snapshot.investCity,
        investCountry: snapshot.investCountry,
        investLocationDescription: snapshot.investLocationDescription,
        investContact: snapshot.investContact,
        investContacts: snapshot.investContacts || [],
        notes: snapshot.notes,
        paymentTerms: snapshot.paymentTerms,
        validity: snapshot.validity,
        transportKm: snapshot.transportKm,
        transportRate: snapshot.transportRate
    });

    currentOfferItems = structuredClone(snapshot.items || []);
    window.zabezpieczenieTransportuEnabled =
        snapshot.zabezpieczenieTransportuEnabled !== undefined
            ? !!snapshot.zabezpieczenieTransportuEnabled
            : (snapshot.items || []).some((i) => i.productId && i.productId.startsWith('ZT-'));
    if (typeof updateZabezpieczenieTransportuUI === 'function') updateZabezpieczenieTransportuUI();
    syncTransportSecurity();
    renderOfferItems();

    // Przełącz na widok formularza
    const navOffer = document.getElementById('nav-offer');
    if (navOffer) navOffer.click();

    if (typeof closeModal === 'function') closeModal();
    if (typeof window.showToast === 'function')
        window.showToast('Wersja z historii wczytana', 'success');
}

/* ===== Rejestracja globali ===== */
window.clearOfferForm = clearOfferForm;
window.duplicateOffer = duplicateOffer;
window.downloadExistingOffer = downloadExistingOffer;
window.restoreOfferVersion = restoreOfferVersion;

/* ===== Rejestracja globali ===== */
window.saveOffer = saveOffer;
window.deleteOffer = deleteOffer;
window.recalcRuryToActive = recalcRuryToActive;
