// @ts-check
/* ===== ZARZĄDZANIE STUDNIAMI (CRUD + LOCK) ===== */

function getWizardGlobalParams() {
    const params = {
        nadbudowa: 'betonowa',
        dennicaMaterial: 'betonowa',
        wkladkaDennica: 'brak',
        wkladkaNadbudowa: 'brak',
        wkladkaZwienczenie: 'brak',
        klasaBetonu: 'C40/50',
        agresjaChemiczna: 'XA1',
        agresjaMrozowa: 'XF1',
        klasaNosnosci_korpus: 'D400',
        klasaNosnosci_zwienczenie: 'D400',
        malowanieW: 'brak',
        malowanieZ: 'brak',
        powlokaNameW: '',
        powlokaNameZ: '',
        kineta: 'brak',
        spocznik: 'brak',
        redukcjaKinety: 'nie',
        stopnie: 'brak',
        spocznikH: '1/2',
        uszczelka: 'GSG',
        magazyn: 'Kluczbork',
        precoFullHeight: 'nie'
    };
    document.querySelectorAll('#wizard-step-2 .param-group').forEach((group) => {
        const paramName = group.getAttribute('data-param');
        if (!paramName) return;
        const activeBtn = group.querySelector('.param-tile.active');
        if (activeBtn) {
            params[paramName] = activeBtn.getAttribute('data-val');
        }
    });

    const wkladkaGlobal = params.wkladka || 'brak';
    if (wkladkaGlobal !== 'brak') {
        const cbDennica = document.getElementById('pehd-dennica');
        const cbNadbudowa = document.getElementById('pehd-nadbudowa');
        const cbZwienczenie = document.getElementById('pehd-zwienczenie');
        params.wkladkaDennica = cbDennica && cbDennica.checked ? wkladkaGlobal : 'brak';
        params.wkladkaNadbudowa = cbNadbudowa && cbNadbudowa.checked ? wkladkaGlobal : 'brak';
        params.wkladkaZwienczenie = cbZwienczenie && cbZwienczenie.checked ? wkladkaGlobal : 'brak';
    } else {
        params.wkladkaDennica = 'brak';
        params.wkladkaNadbudowa = 'brak';
        params.wkladkaZwienczenie = 'brak';
    }

    const pwW = document.getElementById('powloka-name-w');
    if (pwW) params.powlokaNameW = pwW.value || '';
    const pwZ = document.getElementById('powloka-name-z');
    if (pwZ) params.powlokaNameZ = pwZ.value || '';
    const mccW = document.getElementById('malowanie-wew-cena');
    if (mccW) params.malowanieWewCena = parseFloat(mccW.value) || 0;
    const mccZ = document.getElementById('malowanie-zew-cena');
    if (mccZ) params.malowanieZewCena = parseFloat(mccZ.value) || 0;
    return params;
}

let _generatedWellIdSource = null;
let _generatedWellIds = new Set();

function generateUniqueWellId() {
    if (_generatedWellIdSource !== wells || wells.length === 0) {
        _generatedWellIdSource = wells;
        _generatedWellIds = new Set(
            wells.filter((well) => well && well.id != null).map((well) => String(well.id))
        );
    }
    let id;
    do {
        wellCounter++;
        id = 'well-' + Date.now() + '-' + wellCounter;
    } while (_generatedWellIds.has(id));
    _generatedWellIds.add(id);
    return id;
}

/**
 * @param {string} name
 * @param {string|number} [dn=1000]
 */
function createNewWell(name, dn = 1000) {
    const id = generateUniqueWellId();
    const gp = getWizardGlobalParams();
    const defaultName =
        dn === 'styczna'
            ? 'Studnia Styczna (#' + wellCounter + ')'
            : 'Studnia DN' + dn + ' (#' + wellCounter + ')';
    const well = {
        id,
        name: name || defaultName,
        dn: dn,
        config: [],
        przejscia: [],
        doplata: 0,
        rzednaWlazu: null,
        rzednaDna: null,
        numer: name ? String(name).replace(/ (PRE|UTH)$/, '') : '',
        autoLocked: false,
        autoSelect: true,
        zakonczenie: offerDefaultZakonczenie,
        redukcjaDN1000: offerDefaultRedukcja,
        redukcjaMinH: offerDefaultRedukcjaMinH,
        redukcjaZakonczenie: offerDefaultRedukcjaZak,
        nadbudowa: gp.nadbudowa || gp.material || 'betonowa',
        dennicaMaterial: gp.dennicaMaterial || gp.material || 'betonowa',
        wkladkaDennica: gp.wkladkaDennica || 'brak',
        wkladkaNadbudowa: gp.wkladkaNadbudowa || 'brak',
        wkladkaZwienczenie: gp.wkladkaZwienczenie || 'brak',
        klasaBetonu: gp.klasaBetonu,
        agresjaChemiczna: gp.agresjaChemiczna,
        agresjaMrozowa: gp.agresjaMrozowa,
        klasaNosnosci_korpus: gp.klasaNosnosci_korpus,
        klasaNosnosci_zwienczenie: gp.klasaNosnosci_zwienczenie,
        malowanieW: gp.malowanieW,
        malowanieZ: gp.malowanieZ,
        powlokaNameW: gp.powlokaNameW,
        powlokaNameZ: gp.powlokaNameZ,
        malowanieWewCena: gp.malowanieWewCena,
        malowanieZewCena: gp.malowanieZewCena,
        kineta: gp.kineta,
        spocznik: gp.spocznik,
        redukcjaKinety: gp.redukcjaKinety,
        stopnie: gp.stopnie,
        spocznikH: gp.spocznikH,
        usytuowanie: gp.usytuowanie,
        uszczelka: gp.uszczelka,
        magazyn: gp.magazyn,
        magazynDennica: gp.magazyn,
        magazynNadbudowa: gp.magazyn,
        precoFullHeight: gp.precoFullHeight,
        uwagi: ''
    };

    if (well.wkladkaZwienczenie && well.wkladkaZwienczenie !== 'brak') {
        if (well.zakonczenie) {
            const p =
                typeof getStudnieProductById === 'function'
                    ? getStudnieProductById(well.zakonczenie)
                    : studnieProducts.find((pr) => pr.id === well.zakonczenie);
            if (p && p.componentType === 'konus') {
                well.zakonczenie = null;
            }
        }
        if (well.redukcjaZakonczenie) {
            const p =
                typeof getStudnieProductById === 'function'
                    ? getStudnieProductById(well.redukcjaZakonczenie)
                    : studnieProducts.find((pr) => pr.id === well.redukcjaZakonczenie);
            if (p && p.componentType === 'konus') {
                well.redukcjaZakonczenie = null;
            }
        }
    }

    if (typeof autoUpdateWellName === 'function') {
        autoUpdateWellName(well, wellCounter - 1);
    }

    return well;
}

function isOfferLocked() {
    if (orderEditMode) return false;
    return isWellLocked();
}

function isWellLocked(wellIdx) {
    const idx = wellIdx !== undefined ? wellIdx : currentWellIndex;
    const well = wells[idx];
    if (!well) return false;

    const hasAcceptedPO = (
        typeof productionOrders !== 'undefined' && productionOrders ? productionOrders : []
    ).some((po) => po.wellId === well.id && po.status === 'accepted');
    if (hasAcceptedPO) return true;

    if (orderEditMode) return false;

    if (typeof isWellOrdered === 'function' && isWellOrdered(well)) return true;

    return false;
}

/**
 * @param {string|number} [dn=1000]
 * @param {object|null} [preparedWell=null] A well created after a confirmed builder popup choice.
 */
function addNewWell(dn = 1000, preparedWell = null) {
    if (enforceGlobalKonusPehdRule()) {
        showToast(
            'Nie można dodać nowej studni, dopóki nie rozwiążesz konfliktu Konus+PEHD w poprzedniej.',
            'error'
        );
        return;
    }
    if (dn === 'styczna' && !preparedWell) {
        showStycznaPopup('add');
        return;
    }
    if (preparedWell) {
        const productById =
            typeof getStudnieProductById === 'function'
                ? getStudnieProductById
                : (productId) => studnieProducts.find((product) => product.id === productId);
        const hasSelectedStyczna =
            dn === 'styczna' &&
            preparedWell.dn === 'styczna' &&
            Array.isArray(preparedWell.config) &&
            preparedWell.config.some((item) => {
                const product = item && productById(item.productId);
                return product && product.componentType === 'styczna' && Number(item.quantity) > 0;
            });
        if (!hasSelectedStyczna) {
            showToast('Nie można dodać studni stycznej bez wybranego produktu.', 'error');
            return;
        }
    }
    const well = preparedWell || createNewWell(null, dn);
    const snapshots = /** @type {WeakMap<object, string>} */ (
        Reflect.get(addNewWell, '__pristineSnapshots')
    );
    const removeAbandonedDraft = /** @type {() => boolean} */ (
        Reflect.get(addNewWell, '__removeAbandonedDraft')
    );
    const removedAbandonedDraft = removeAbandonedDraft();
    wells.push(well);
    currentWellIndex = wells.length - 1;
    if (removedAbandonedDraft) {
        if (typeof window._rebuildWellsById === 'function') window._rebuildWellsById();
        if (typeof window._excelRebuildWellIndex === 'function') window._excelRebuildWellIndex();
    }
    const bcontentConcrete = document.getElementById('bcontent-concrete');
    if (bcontentConcrete && bcontentConcrete.style.display === 'none') {
        switchBuilderTab('concrete');
    }
    refreshAll();
    if (!preparedWell) snapshots.set(well, JSON.stringify(well));
    if (removedAbandonedDraft && window.draftAutosave) {
        if (typeof window.draftAutosave.scheduleSave === 'function') {
            window.draftAutosave.scheduleSave();
        }
    }
    showToast(
        removedAbandonedDraft
            ? `Dodano: ${well.name}. Pominięto pustą, nieuzupełnioną studnię.`
            : `Dodano: ${well.name}`,
        removedAbandonedDraft ? 'warning' : 'success'
    );
}

function duplicateWell(index) {
    if (enforceGlobalKonusPehdRule()) {
        showToast(
            'Nie można skopiować studni, dopóki nie rozwiążesz konfliktu Konus+PEHD.',
            'error'
        );
        return;
    }
    const src = wells[index];
    if (!src) return;
    const copy = structuredClone(src);
    copy.id = generateUniqueWellId();
    copy.name = src.name + ' (kopia)';
    // Kopia dostaje nową tożsamość przejść — inaczej dzieliłaby pr.id
    // z oryginałem i hover SVG podświetlałby oba wiersze.
    if (typeof resetPrzejsciaIds === 'function') resetPrzejsciaIds(copy.przejscia);
    wells.splice(index + 1, 0, copy);
    currentWellIndex = index + 1;
    refreshAll();
    showToast(`Skopiowano: ${copy.name}`, 'success');
}

async function removeWell(index) {
    if (isOfferLocked()) {
        showToast(OFFER_LOCKED_MSG, 'error');
        return;
    }
    if (isWellLocked(index)) {
        showToast(WELL_LOCKED_MSG, 'error');
        return;
    }
    if (window.pzGuard && window.pzGuard.hasPzForWell(wells[index].id)) {
        showToast(
            '<i data-lucide="x-circle"></i> Nie można usunąć studni — ma przypisane zlecenia produkcyjne. Usuń najpierw zlecenia w zakładce „Zlecenia produkcyjne”.',
            'error'
        );
        return;
    }
    if (
        !(await appConfirm(`Usunąć "${wells[index].name}"?`, {
            title: 'Usuwanie studni',
            type: 'danger'
        }))
    )
        return;
    // A (§8a): telemetryczny event well_deleted — wyłącznie pomiar skali gubionych
    // negatywów. reason zawsze 'unknown' (brak wymuszonego wyboru w UI — nie zgadujemy,
    // usunięcie NIGDY nie jest domyślnie bad_suggestion). Event NIGDY nie zmienia
    // AiFeature.label (granica telemetria vs dane treningowe). Wysyłamy tylko dla
    // studni z sugestią AUTO (_lastAutoTelemetryId) — usunięcie czystego MANUAL
    // nie niesie sygnału o sugestii.
    var removedWellForTelemetry = wells[index];
    if (
        removedWellForTelemetry &&
        removedWellForTelemetry._lastAutoTelemetryId &&
        typeof window.telemetryRecordEvent === 'function'
    ) {
        try {
            window.telemetryRecordEvent({
                eventType: 'well_deleted',
                telemetryId: removedWellForTelemetry._lastAutoTelemetryId,
                wellId: removedWellForTelemetry.id,
                changeReason: 'unknown'
            });
        } catch (_telemetryErr) {
            /* pasywne — usunięcie studni nie może paść przez telemetrię */
        }
    }
    wells.splice(index, 1);
    if (currentWellIndex >= wells.length) currentWellIndex = Math.max(0, wells.length - 1);
    refreshAll();
    showToast('Studnia usunięta', 'info');
}

function selectWell(index) {
    if (index < 0 || index >= wells.length) return;
    currentWellIndex = index;
    refreshAll(true);
}

async function renameWell(index) {
    if (isWellLocked(index)) {
        showToast(WELL_LOCKED_MSG, 'error');
        return;
    }
    const well = wells[index];
    if (!well) return;
    const name = await appPrompt('Nazwa studni:', well.name || '');
    if (name && name.trim()) {
        well.numer = name.trim().replace(/ (PRE|UTH)$/, '');
        if (typeof autoUpdateWellName === 'function') {
            autoUpdateWellName(well, index);
        } else {
            well.name = name.trim();
        }
        renderWellsList();
        renderOfferSummary();
    }
}

function getCurrentWell() {
    if (wells.length === 0) return null;
    return wells[currentWellIndex] || wells[0];
}

/* ===== Rejestracja globali ===== */
Object.defineProperties(addNewWell, {
    __pristineSnapshots: { value: new WeakMap() },
    __rememberPristineDraft: {
        value: function (well) {
            if (well && typeof well === 'object') {
                const snapshots = /** @type {WeakMap<object, string>} */ (
                    Reflect.get(addNewWell, '__pristineSnapshots')
                );
                snapshots.set(well, JSON.stringify(well));
            }
        }
    },
    __removeAbandonedDraft: {
        value: function () {
            if (orderEditMode || !Array.isArray(wells)) return false;
            const well = wells[currentWellIndex];
            const snapshots = /** @type {WeakMap<object, string>} */ (
                Reflect.get(addNewWell, '__pristineSnapshots')
            );
            const initialSnapshot = well && snapshots.get(well);
            if (
                !well ||
                !initialSnapshot ||
                String(well.numer || '').trim() ||
                (Array.isArray(well.config) && well.config.length > 0) ||
                (Array.isArray(well.przejscia) && well.przejscia.length > 0) ||
                JSON.stringify(well) !== initialSnapshot ||
                (typeof isWellLocked === 'function' && isWellLocked(currentWellIndex)) ||
                (window.pzGuard &&
                    typeof window.pzGuard.hasPzForWell === 'function' &&
                    window.pzGuard.hasPzForWell(well.id))
            )
                return false;

            const removedIndex = currentWellIndex;
            wells = wells.filter((_well, index) => index !== removedIndex);
            currentWellIndex = Math.min(removedIndex, Math.max(0, wells.length - 1));
            if (typeof window._excelResetLayoutDependentState === 'function')
                window._excelResetLayoutDependentState();
            if (typeof window.clearExcelRowSelection === 'function')
                window.clearExcelRowSelection();
            return true;
        }
    }
});
window.addNewWell = addNewWell;
window.duplicateWell = duplicateWell;
window.selectWell = selectWell;
window.getCurrentWell = getCurrentWell;

/* ===== Rejestracja globali ===== */
window.removeWell = removeWell;
window.renameWell = renameWell;
