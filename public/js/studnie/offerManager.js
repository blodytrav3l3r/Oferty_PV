// @ts-check
/* ===== OPERACJE OFERTY — CRUD ===== */

/* Renderowanie oferty przeniesione do offerRendering.js */
/* Zapis oferty przeniesiony do offerSave.js */

function clearOfferForm() {
    if (typeof window !== 'undefined' && window.lockService) window.lockService.release();
    if (typeof _resetKartaBudowyStep4Context === 'function') _resetKartaBudowyStep4Context();
    // P1.1b: nowa oferta = nowy kontekst — sprzątnij draft poprzedniego.
    if (window.draftAutosave)
        window.draftAutosave.clearContext('offer_studnie', editingOfferIdStudnie || 'new');
    editingOfferIdStudnie = null;
    pendingStudnieOfferId = null;
    editingOfferAssignedUserId = null;
    editingOfferAssignedUserName = '';
    editingOfferCreatedByUserId = null;
    editingOfferCreatedByUserName = '';
    isOfferEditFrozen = false;
    // Pieczątka po „Przelicz do aktywnego" (na window — recalc i zapis
    // żyją w różnych plikach, offerSave.js ładuje się wcześniej).
    window.pendingStudnieStampId = null;
    // Nowa oferta = cennik obowiązujący, nie wersja poprzedniej oferty.
    applyStudnieOfferPricelist(null).catch(() => {});
    if (window.offerPricelistBanner) window.offerPricelistBanner.hide('studnie');
    if (window.offerPricelistBanner)
        window.offerPricelistBanner.badge({
            type: 'studnie',
            stampId: null,
            anchorId: 'offer-form-title-studnie'
        });
    clearOfferFormFields(generateOfferNumberStudnie);
    if (typeof clearOrderNumberField === 'function') clearOrderNumberField();
    wells = [];
    const lubricantControls = document.getElementById('studnie-lubricant-controls');
    if (lubricantControls) lubricantControls.dataset.snapshot = '';
    import('./offerLubricant.js')
        .then((lubricant) => lubricant.setStudnieLubricantSnapshot(null))
        .then(() => {
            if (typeof renderOfferSummary === 'function') renderOfferSummary();
        })
        .catch((error) => {
            if (typeof logger !== 'undefined')
                logger.warn('offerManager', 'Nie udało się wyczyścić pozycji środka', error);
        });
    wellCounter = 1;
    currentWellIndex = 0;
    wellDiscounts = {}; // Reset rabatow
    // Nowa oferta = czysty stan widoczności przejść (bez dziedziczenia po
    // poprzedniej ofercie). Katalog (getPrzejsciaCategories) podaje pełną
    // listę kafli; użytkownik włącza typy w popupie "Pokaż / Ukryj".
    visiblePrzejsciaTypes = new Set();
    customPrzejsciaTypes = [];
    if (typeof inlinePrzejsciaState !== 'undefined' && inlinePrzejsciaState) {
        inlinePrzejsciaState.type = null;
        inlinePrzejsciaState.dnId = null;
    }

    offerDefaultZakonczenie = null;
    offerDefaultRedukcja = false;
    offerDefaultRedukcjaMinH = 2500;
    offerDefaultRedukcjaZak = null;

    // Aktualizacja UI
    const offerLockBanner = document.getElementById('offer-lock-banner');
    if (offerLockBanner) offerLockBanner.remove();
    const titleEl = document.getElementById('offer-form-title-studnie');
    if (titleEl)
        titleEl.innerHTML = '<i data-lucide="clipboard-list"></i> Dane klienta i oferty (Nowa)';
    const btnEl2 = document.getElementById('btn-save-studnie-offer');
    if (btnEl2) btnEl2.innerHTML = '<i data-lucide="save"></i> Zapisz oferte';

    const btnChangeUser = document.getElementById('btn-change-offer-user');
    if (btnChangeUser) {
        btnChangeUser.style.display = currentUser ? 'inline-block' : 'none';
        btnChangeUser.innerHTML = '<i data-lucide="user"></i> Zmien opiekuna';
    }

    refreshAll();
    showSection('builder');
    renderOfferSummary();
    if (typeof window.updateTransportCostSummary === 'function')
        window.updateTransportCostSummary();
    // Reset kreatora do kroku 1
    wizardConfirmedParams = new Set();
    goToWizardStep(1);
}

async function ensureOfferDetail(offer) {
    if (!offer || Array.isArray(offer.wells)) return offer;
    if (!offer.id) return offer;
    try {
        const { storageService } = await import('../shared/StorageService.js');
        const detailed = await storageService.getOfferById(offer.id);
        if (detailed && Array.isArray(detailed.wells)) return detailed;
    } catch (e) {
        if (typeof logger !== 'undefined' && logger.warn)
            logger.warn('offerManager', 'ensureOfferDetail failed', String(e));
    }
    return offer;
}

/** Migruj stare dane studni (material -> nadbudowa/dennicaMaterial) */
async function loadSavedOfferStudnie(id_or_doc, optionalId, targetSection, preventStepOverride) {
    // Nowy kontekst oferty: pieczątka z poprzedniego „Przelicz" nie może wyciec.
    window.pendingStudnieStampId = null;
    // Twarda blokada: drugi uzytkownik nie otwiera formularza wcale (modal 423).
    if (typeof window !== 'undefined' && window.lockService) {
        const _lockId = typeof id_or_doc === 'object' ? id_or_doc?.id || optionalId : id_or_doc;
        if (
            _lockId &&
            !(await window.lockService.tryOpen('offer_studnie', _lockId, function () {
                loadSavedOfferStudnie(id_or_doc, optionalId, targetSection, preventStepOverride);
            }))
        )
            return;
    }
    if (typeof _resetKartaBudowyStep4Context === 'function') _resetKartaBudowyStep4Context();
    const sectionToShow = targetSection || 'offer';
    // Deterministyczne wejście: VPT/notatki liczone są z cennika.
    if (typeof ensureStudnieCatalogReady === 'function') {
        await ensureStudnieCatalogReady();
    } else if (typeof window.ensureStudnieCatalogReady === 'function') {
        await window.ensureStudnieCatalogReady();
    }
    let offer;
    if (typeof id_or_doc === 'object') {
        offer = id_or_doc;
        if (optionalId && !offer.id) offer.id = optionalId;
        offer = await ensureOfferDetail(offer);
    } else {
        offer =
            typeof getOfferStudnieById === 'function'
                ? getOfferStudnieById(id_or_doc)
                : offersStudnie.find((o) => o.id === id_or_doc);
        offer = await ensureOfferDetail(offer);
        if (!offer) {
            try {
                const { storageService } = await import('../shared/StorageService.js');
                offer = await storageService.getOfferById(id_or_doc);
            } catch (_e) {
                showToast('Blad: Nie znaleziono oferty w bazie.', 'error');
                return;
            }
        }
    }

    if (!offer) return;

    // P1.1b-fix: getSavedDoc (draft recovery) czyta cache offersStudnie.
    // Bez podmiany cache trzyma slim/stale, a decyzja recovery zapada na
    // niepełnych danych. Podmiana tylko gdy dociągnięto świeży detail
    // (obiekt wejściowy bez wells); snapshot historii ma wells — nietknięty.
    const _hadWellsBefore =
        typeof id_or_doc === 'object' && id_or_doc && Array.isArray(id_or_doc.wells);
    if (!_hadWellsBefore && offer.id && Array.isArray(offer.wells)) {
        const _resolvedId = typeof id_or_doc === 'object' ? optionalId || id_or_doc.id : id_or_doc;
        if (_resolvedId && String(offer.id) === String(_resolvedId)) {
            const _ci = offersStudnie.findIndex((o) => o && String(o.id) === String(offer.id));
            if (_ci >= 0) offersStudnie[_ci] = offer;
            else offersStudnie.push(offer);
            if (typeof _rebuildOffersStudnieById === 'function') _rebuildOffersStudnieById();
        }
    }

    // Normalizacja inline — storageService jest tylko ESM i nie jest dostepny w zasięgu globalnym
    const normalized = normalizeOfferData(offer);

    orderEditMode = null; // wyjdz z trybu zamowienia, jesli jest aktywny
    if (typeof clearOrderNumberField === 'function') clearOrderNumberField();
    editingOfferIdStudnie = normalized.id || '';
    editingOfferAssignedUserId = normalized.userId || null;
    editingOfferAssignedUserName = normalized.userName || '';
    editingOfferCreatedByUserId = normalized.createdByUserId || null;
    editingOfferCreatedByUserName = normalized.createdByUserName || '';
    setOfferFormFields({
        number: normalized.number,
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
        transportKm: normalized.transportKm,
        transportRate: normalized.transportRate
    });
    currentTransportMode = normalized.transportMode || 'full';
    currentTransportSeparate = !!normalized.transportSeparate;

    wellDiscounts = normalized.wellDiscounts ? structuredClone(normalized.wellDiscounts) : {};
    visiblePrzejsciaTypes = new Set(normalized.visiblePrzejsciaTypes || []);

    wells = structuredClone(normalized.wells || []);
    const lubricant = await import('./offerLubricant.js');
    lubricant.setStudnieLubricantSnapshot(normalized.lubricant || null);
    migrateWellData(wells);
    // Typy custom: zapisane na ofercie + back-compat z pozycji isCustom.
    customPrzejsciaTypes =
        typeof hydrateCustomPrzejsciaTypes === 'function'
            ? hydrateCustomPrzejsciaTypes(normalized.customPrzejsciaTypes || [], wells)
            : [];
    // Backfill pieczatki solvera dla starych danych (notki bez _solverErrorsGen
    // inaczej znikalyby nigdy — preserve). Pierwsza reczna edycja po loadzie
    // uniewaznia nieaktualne notki; nietkniete trzymaja.
    if (typeof backfillSolverStamps === 'function') backfillSolverStamps(wells);

    // Cennik oferty: ceny z wersji pieczątki (oferta odtwarza własny cennik),
    // nie z bieżącego ACTIVE. Brak pieczątki / błąd → ACTIVE z ostrzeżeniem.
    await applyStudnieOfferPricelist(normalized.pricelistVersionId);

    // Mrożenie cen edycji: snapshot cennika do frozen* (reuse
    // freezeWellPrices z zamówień); recalc omija zamrożone przez
    // isOfferEditFrozen (isFrozenPriceCtx). Transport/ilości edytowalne.
    isOfferEditFrozen = true;
    if (typeof freezeWellPrices === 'function') freezeWellPrices(wells, true);

    // Przelicz uszczelki i zsynchronizuj kinete dla wszystkich studni
    wells.forEach((w) => {
        if (typeof recalcGaskets === 'function') recalcGaskets(w);
        if (typeof syncKineta === 'function') syncKineta(w);
    });

    // Zawsze sprawdzaj, czy jakies przejscia juz sa fizycznie dodane w studniach
    // i automatycznie wlacz kategorie do widoku (aby nie trzeba bylo ich "wczytywac")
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

    currentWellIndex = 0;

    // Przywroc domyslne parametry poziomu oferty z wczytanych studni
    if (wells.length > 0) {
        const lastWell = wells[wells.length - 1];
        offerDefaultZakonczenie = lastWell.zakonczenie || null;
        offerDefaultRedukcja = lastWell.redukcjaDN1000 || false;
        offerDefaultRedukcjaMinH = lastWell.redukcjaMinH || 2500;
        offerDefaultRedukcjaZak = lastWell.redukcjaZakonczenie || null;
    } else {
        offerDefaultZakonczenie = null;
        offerDefaultRedukcja = false;
        offerDefaultRedukcjaMinH = 2500;
        offerDefaultRedukcjaZak = null;
    }

    refreshAll();

    restoreWizardState(normalized.wizard, preventStepOverride);

    showSection(sectionToShow);
    showToast('Wczytano oferte: ' + (normalized.number || offer.id), 'info');

    updateOfferFormHeader(normalized.number || offer.id, offer.id);
    if (window.offerPricelistBanner) {
        window.offerPricelistBanner.refresh({
            type: 'studnie',
            stampId: normalized.pricelistVersionId || null,
            anchorId: 'offer-form-title-studnie',
            onRecalc: function (activeId) {
                return recalcStudnieToActive(activeId);
            }
        });
        window.offerPricelistBanner.badge({
            type: 'studnie',
            stampId: normalized.pricelistVersionId || null,
            anchorId: 'offer-form-title-studnie'
        });
    }
    // False-positive guard: wyczysc stale flagi brudu z poprzedniego dokumentu.
    // checkRecovery ponizej postawi je na nowo, jesli odtworzy draft.
    try {
        if (typeof setExcelDirty === 'function') setExcelDirty(false);
        else if (typeof window !== 'undefined' && typeof window.setExcelDirty === 'function')
            window.setExcelDirty(false);
    } catch (_e) {}
    try {
        if (window.draftAutosave && typeof window.draftAutosave.resetWizardDirty === 'function')
            window.draftAutosave.resetWizardDirty();
    } catch (_e2) {}
    // Zamrożone ceny i dane uzupełnione podczas odczytu są stanem początkowym edytora.
    if (window.draftAutosave)
        window.draftAutosave.checkRecovery('offer_studnie', { loadedOffer: offer });
}

/**
 * Cennik oferty studni: podstawia dane osi z wersji pieczątki (studnie + PRECO).
 * Brak pieczątki, wersja nieobowiązująca albo błąd sieci → obowiązujący (ACTIVE)
 * i jawny komunikat; nigdy cicha podmiana cennika.
 * @param {string|null|undefined} stampId
 * @returns {Promise<boolean>} true = cennik z wersji oferty
 */
async function applyStudnieOfferPricelist(stampId) {
    const pv = window.pricelistVersions;
    if (stampId && pv && typeof pv.applyOfferPricelist === 'function') {
        try {
            if (await pv.applyOfferPricelist('studnie', stampId)) return true;
        } catch (e) {
            logger.warn('offerManager', 'cennik oferty niedostępny', String(e));
            showToast(
                'Nie udało się wczytać cennika oferty (' + stampId + ') — liczę z obowiązującego',
                'warning'
            );
        }
    }
    if (pv && typeof pv.setOfferStamp === 'function') pv.setOfferStamp('studnie', null);
    if (typeof loadStudnieProducts === 'function') {
        window.studnieProducts = await loadStudnieProducts({ source: 'active' });
    }
    if (typeof loadPrecoPricing === 'function') await loadPrecoPricing({ source: 'active' });
    return false;
}

/**
 * „Przelicz do aktywnego": czyści freeze (ceny jednostkowe wracają do live
 * ACTIVE), gasi tryb mrożenia i przelicza widok. Transport/ilości nietknięte.
 * activeId z bannera ląduje w window.pendingStudnieStampId — saveOfferStudnie
 * dokleja je jako pieczątkę (serwer weryfikuje zgodność z ACTIVE).
 * @param {string} [activeId] id aktywnej wersji cennika
 * @returns {Promise<boolean>} true = przeliczono
 */
async function recalcStudnieToActive(activeId) {
    if (typeof activeId === 'string' && activeId) window.pendingStudnieStampId = activeId;
    (wells || []).forEach(function (w) {
        if (!w) return;
        (w.config || []).forEach(function (it) {
            delete it.frozenPrice;
            delete it.frozenPriceBase;
            delete it.frozenStandalonePrice;
            delete it.frozenName;
        });
        (w.przejscia || []).forEach(function (it) {
            delete it.frozenPrice;
            delete it.frozenPriceBase;
            delete it.frozenStandalonePrice;
            delete it.frozenName;
            delete it.frozenTransitionPrice;
            delete it.frozenDrillingPrice;
            delete it.frozenDrillingName;
            delete it.frozenDrillingDn;
        });
        delete w.frozenPrecoSuma;
    });
    isOfferEditFrozen = false;
    // Ceny muszą pochodzić z ACTIVE — inaczej „przelicz" liczyłby dalej
    // z cennika wersji oferty.
    await applyStudnieOfferPricelist(null);
    if (typeof refreshAll === 'function') refreshAll();
    if (typeof renderOfferSummary === 'function') renderOfferSummary();
    // Badge od razu na pending (nie dopiero po zapisie+reload).
    if (window.offerPricelistBanner)
        window.offerPricelistBanner.badge({
            type: 'studnie',
            stampId: window.pendingStudnieStampId || null,
            anchorId: 'offer-form-title-studnie'
        });
    return true;
}

// Globalne udostepnienie
window.loadSavedOfferStudnie = loadSavedOfferStudnie;
window.recalcStudnieToActive = recalcStudnieToActive;

/* ===== Rejestracja globali ===== */
window.clearOfferForm = clearOfferForm;
