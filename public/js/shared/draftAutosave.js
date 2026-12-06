// @ts-check
/* ===== DRAFT AUTOSAVE (P1.1b) — wpięcie draftu w hooki zapisu, protokół docs/plans/e2-draft-review.md =====
 * Draft to ODRĘBNA warstwa obok SAVED: zapis draftu NIGDY nie woła sieci, a ścieżki
 * SAVED (saveOfferStudnie, saveCurrentOrder/saveOrderStudnie, saveOffer, saveRuryOrder)
 * NIGDY nie czytają draftu — łączy je tylko kasowanie klucza po sukcesie i jawny restore.
 * Zbieranie: delegowane zdarzenia input/change/click + debounce 2000 ms + zapis tylko
 * gdy snapshot różni się od ostatniego (bramka dirty dla studni: _excelDirty/_wizardDirty).
 * Flush synchroniczny: beforeunload/pagehide/visibilitychange + router SPA przy zmianie modułu.
 */

var DRAFT_AUTOSAVE_DEBOUNCE_MS = 2000;
var DRAFT_MODAL_ID = 'sok-draft-modal';
var DRAFT_LOCAL_ONLY_KINDS = { offer_studnie: true };
/** L2: id modala konfliktu kopii serwerowej. */
var DRAFT_SYNC_MODAL_ID = 'sok-draft-sync-modal';

/** Zarejestrowane rodzaje w tym module/iframe (np. studnie: offer+order). */
var _draftInitedKinds = [];
/** Początkowa jednostka pustej oferty; nie może zmieniać się wraz z profilem użytkownika. */
var _draftEmptyOrganizationUnits = {};
/** Ostatnio zapisany kanoniczny JSON per klucz (bramka diff, brak zapisu bez zmian). */
var _draftLastWritten = {};
/** Stan oferty Studnie po inicjalizacji edytora, przypisany do odczytanego SAVED. */
let _draftLoadedOffer = null;
/** Tombstone sesyjny Odrzuć: key → fingerprint comparable-live w chwili odrzucenia.
 * Pamięć sesyjna (reset z przeładowaniem), brak localStorage. Blokuje ponowny
 * zapis TEGO SAMEGO stanu live; realna zmiana formularza zmienia fingerprint
 * i autosave wraca. Nie czyścić w initKind; czyści logout i clearContext. */
var _draftDismissed = {};
/** Stan zapisu draftu: 'ok' | 'quota' | 'storage'. Steruje trwałym paskiem statusu. */
var _draftSaveState = 'ok';
/** Timer ponawiania zapisu w stanie blokady (60 s). */
var _draftRetryTimer = null;
var DRAFT_SAVE_RETRY_MS = 60000;
var DRAFT_STATUS_ID = 'draft-save-status';
/** Flaga oversize per klucz (jeden toast na klucz, nie spam). */
var _draftOversizeNoted = {};
/** L2: debounce pushu kopii serwerowej (localStorage zostaje źródłem prawdy). */
var DRAFT_SYNC_DEBOUNCE_MS = 5000;
/** L2: oczekujący push per klucz draftu (nadpisuje się nowszym payloadem). */
var _draftSyncPending = {};
/** L2: timery debounce pushu per klucz. */
var _draftSyncTimers = {};
/** L2: klucze z trwającym żądaniem (jeden push na klucz naraz). */
var _draftSyncInFlight = {};
/** L2: jednorazowe zgłoszenia odmowy serwera per klucz+powód (bez spamu). */
var _draftSyncNoted = {};
/** L2: klucze z pokazanym modalem konfliktu — kolejny 409 nie otwiera go w kółko. */
var _draftSyncConflictShown = {};
/** L2: token bieżącej próby pushu per klucz — chroni self-heal przed wyścigiem. */
var _draftSyncAttempt = {};
/** L2: klucze, dla których w tej sesji wykorzystano jedyną próbę self-heal. */
var _draftSyncHealTried = {};
/** L2: klucze z trwającym self-heal (drugi 409 nie startuje kolejnego pullu). */
var _draftSyncHealPending = {};
/** Ostatni sweep per userId (throttle 60 s). */
var _draftLastSweepAt = {};
/** Ostatni toast multi-tab per klucz (throttle 5 s). */
var _draftLastTabToastAt = {};
/** Czy globalne listenery już podpięte. */
var _draftListenersBound = false;
var _draftDebounceTimer = null;

/**
 * Bezpieczny dostęp do globali modułu (klasyczne skrypty, typeof-guard).
 * @param {string} name
 * @returns {*}
 */
function _draftG(name) {
    try {
        if (typeof window !== 'undefined' && window[name] !== undefined) return window[name];
    } catch (_e) {}
    return undefined;
}

/**
 * Raport nieudanego zapisu draftu — kod przyczyny, nigdy treść dokumentu.
 * Best-effort: błąd sieci/telemetrii nie wpływa na zapis lokalny.
 * @param {string} reason kod przyczyny ('quota'|'storage'|'oversize'|'unknown')
 */
function _draftReportFailure(reason) {
    try {
        if (typeof fetch !== 'function') return;
        fetch('/api/telemetry/draft-failure', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ reason: reason }),
            keepalive: true
        }).catch(function () {});
    } catch (_e) {}
}

/**
 * Komunikat trwałego paska statusu autosave ('' = brak problemu).
 * @param {string} state
 * @returns {string}
 */
function _draftStatusMessage(state) {
    if (state === 'quota')
        return 'Autosave wstrzymany: brak miejsca w przeglądarce. Zmiany NIE są zabezpieczane — zapisz dokument ręcznie.';
    if (state === 'storage')
        return 'Autosave wstrzymany: pamięć przeglądarki niedostępna. Zmiany NIE są zabezpieczane — zapisz dokument ręcznie.';
    return '';
}

/** Renderuje/usuwa pasek statusu. Nigdy nie rzuca. */
function _draftRenderSaveState() {
    try {
        if (typeof document === 'undefined' || !document.body) return;
        var el = document.getElementById(DRAFT_STATUS_ID);
        if (_draftSaveState === 'ok') {
            if (el && el.parentNode) el.parentNode.removeChild(el);
            return;
        }
        if (!el) {
            el = document.createElement('div');
            el.id = DRAFT_STATUS_ID;
            el.className = 'draft-save-status';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            document.body.appendChild(el);
        }
        el.textContent = _draftStatusMessage(_draftSaveState);
        if (_draftSaveState === 'quota') {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn btn-sm btn-secondary draft-save-status-action';
            btn.textContent = 'Zwolnij miejsce';
            btn.addEventListener('click', _draftQuotaConsent);
            el.appendChild(btn);
        }
    } catch (_e) {}
}

/** Etykieta rodzaju draftu w dialogu zgody (bez zależności od sokDirty). */
function _draftKindLabelShort(kind) {
    if (kind === 'offer_rury') return 'Oferta (Rury)';
    if (kind === 'order_rury') return 'Zamówienie (Rury)';
    if (kind === 'offer_studnie') return 'Oferta (Studnie)';
    if (kind === 'order_studnie') return 'Zamówienie (Studnie)';
    return 'Dokument';
}

/**
 * Dialog zgody na usunięcie JEDNEGO niewygasłego draftu (największy).
 * Bez zgody użytkownika nic nie jest usuwane. Po usunięciu — ponowny zapis.
 */
function _draftQuotaConsent() {
    try {
        var store = window.draftStore;
        if (!store) return;
        var userId = _draftUserId();
        if (!userId) return;
        var key = store.largestUserDraftKey(window.localStorage, userId);
        if (!key) return;
        var loaded = store.loadDraft(window.localStorage, key);
        if (loaded.status !== 'ok' || !loaded.draft) return;
        var d = loaded.draft;
        var when = '';
        try {
            var dt = new Date(d.updatedAt);
            if (!isNaN(dt.getTime())) when = ' z ' + dt.toLocaleString('pl-PL');
        } catch (_e0) {}
        var confirmFn = _draftG('appConfirm');
        if (typeof confirmFn !== 'function') return;
        var res = confirmFn(
            'Brak miejsca w przeglądarce. Usunąć draft „' +
                _draftKindLabelShort(d.kind) +
                '”' +
                when +
                ', aby zapisać bieżące zmiany?',
            {
                title: 'Brak miejsca na draft',
                type: 'warning',
                okText: 'Usuń ten draft',
                cancelText: 'Anuluj'
            }
        );
        if (!res || typeof res.then !== 'function') return;
        res.then(function (ok) {
            if (!ok) return;
            try {
                store.removeDraft(window.localStorage, key);
            } catch (_e1) {}
            _draftSetSaveState('ok');
            _draftFlushAll();
        });
    } catch (_e2) {}
}

/**
 * Ustawia stan zapisu i pasek statusu. W stanie blokady ponawia zapis co 60 s.
 * @param {'ok'|'quota'|'storage'} state
 */
function _draftSetSaveState(state) {
    var next = state === 'quota' || state === 'storage' ? state : 'ok';
    if (next === _draftSaveState) {
        _draftRenderSaveState();
        return;
    }
    _draftSaveState = next;
    _draftRenderSaveState();
    if (next !== 'ok') _draftReportFailure(next);
    if (next === 'ok') {
        try {
            if (_draftRetryTimer) clearInterval(_draftRetryTimer);
        } catch (_e0) {}
        _draftRetryTimer = null;
        return;
    }
    if (_draftRetryTimer) return;
    _draftRetryTimer = setInterval(function () {
        try {
            _draftFlushAll();
        } catch (_e1) {}
    }, DRAFT_SAVE_RETRY_MS);
}

/**
 * Toast gdy dostępny (nigdy nie rzuca).
 * @param {string} msg
 * @param {'info'|'warning'|'error'|'success'} [type]
 */
function _draftToast(msg, type) {
    try {
        if (typeof showToast === 'function') showToast(msg, type || 'info');
    } catch (_e) {}
}

/**
 * ID zalogowanego użytkownika (klucz namespaced per-user). Brak → brak draftu.
 * @returns {string|null}
 */
function _draftUserId() {
    var u = undefined;
    try {
        u = typeof currentUser !== 'undefined' ? currentUser : undefined;
    } catch (_e) {}
    if (!u) u = _draftG('currentUser');
    if (u && (u.id === 0 || u.id)) return String(u.id);
    return null;
}

/**
 * Czy moduł studni jest w podglądzie (read-only nie generuje draftu).
 * @returns {boolean}
 */
function _draftStudniePreview() {
    try {
        if (typeof isPreviewMode !== 'undefined') return !!isPreviewMode;
    } catch (_e) {}
    var w = _draftG('isPreviewMode');
    return !!w;
}

/** Konfiguracje rodzajów: aktywność, docId, źródła SAVED. */
var _draftKindConfig = {
    offer_studnie: {
        isActive: function () {
            var oe = undefined;
            try {
                oe = typeof orderEditMode !== 'undefined' ? orderEditMode : undefined;
            } catch (_e) {}
            if (oe === undefined) oe = _draftG('orderEditMode');
            return !oe && !_draftStudniePreview();
        },
        getDocId: function () {
            try {
                if (typeof editingOfferIdStudnie !== 'undefined' && editingOfferIdStudnie)
                    return editingOfferIdStudnie;
            } catch (_e) {}
            return 'new';
        },
        getSavedDoc: function (docId) {
            try {
                if (typeof getOfferStudnieById === 'function' && docId && docId !== 'new')
                    return getOfferStudnieById(docId) || null;
            } catch (_e) {}
            try {
                if (typeof offersStudnie !== 'undefined' && Array.isArray(offersStudnie))
                    return (
                        offersStudnie.find(function (o) {
                            return o && o.id === docId;
                        }) || null
                    );
            } catch (_e2) {}
            return null;
        }
    },
    order_studnie: {
        isActive: function () {
            var oe = undefined;
            try {
                oe = typeof orderEditMode !== 'undefined' ? orderEditMode : undefined;
            } catch (_e) {}
            if (oe === undefined) oe = _draftG('orderEditMode');
            return !!oe && !_draftStudniePreview();
        },
        getDocId: function () {
            var oe = undefined;
            try {
                oe = typeof orderEditMode !== 'undefined' ? orderEditMode : undefined;
            } catch (_e) {}
            if (oe === undefined) oe = _draftG('orderEditMode');
            if (oe && oe.orderId) return oe.orderId;
            if (oe && oe.order && oe.order.id) return oe.order.id;
            return null;
        },
        getSavedDoc: function (docId) {
            // Świeży detail z bieżącej edycji wygrywa z tablicą listy (stale full:
            // saveCurrentOrder/saveOrderStudnie mutują orderEditMode.order i PATCHują,
            // a ordersStudnie nie jest odświeżana). Porównanie ze stale = wieczny popup.
            var oe2 = undefined;
            try {
                oe2 = typeof orderEditMode !== 'undefined' ? orderEditMode : undefined;
            } catch (_e0) {}
            if (oe2 === undefined) oe2 = _draftG('orderEditMode');
            try {
                if (oe2 && oe2.order && (oe2.orderId === docId || oe2.order.id === docId))
                    return oe2.order;
            } catch (_e1) {}
            try {
                if (typeof ordersStudnie !== 'undefined' && Array.isArray(ordersStudnie))
                    return (
                        ordersStudnie.find(function (o) {
                            return o && o.id === docId;
                        }) || null
                    );
            } catch (_e) {}
            return null;
        }
    },
    offer_rury: {
        isActive: function () {
            return !_draftG('orderEditMode');
        },
        getDocId: function () {
            try {
                if (typeof editingOfferId !== 'undefined' && editingOfferId) return editingOfferId;
            } catch (_e) {}
            var w = _draftG('editingOfferId');
            return w || 'new';
        },
        getSavedDoc: function (docId) {
            try {
                if (typeof getOfferRuryById === 'function' && docId && docId !== 'new')
                    return getOfferRuryById(docId) || null;
            } catch (_e) {}
            try {
                if (typeof offers !== 'undefined' && Array.isArray(offers))
                    return (
                        offers.find(function (o) {
                            return o && o.id === docId;
                        }) || null
                    );
            } catch (_e2) {}
            return null;
        }
    },
    order_rury: {
        isActive: function () {
            return !!_draftG('orderEditMode');
        },
        getDocId: function () {
            try {
                if (typeof editingRuryOrderId !== 'undefined' && editingRuryOrderId)
                    return editingRuryOrderId;
            } catch (_e) {}
            return _draftG('editingRuryOrderId') || null;
        },
        getSavedDoc: function (docId) {
            try {
                if (typeof ordersRury !== 'undefined' && Array.isArray(ordersRury))
                    return (
                        ordersRury.find(function (o) {
                            return o && o.id === docId;
                        }) || null
                    );
            } catch (_e) {}
            return null;
        }
    }
};

/**
 * Bieżący snapshot live dla rodzaju (surowe źródła, klonuje pickDraftPayload).
 * @param {string} kind
 * @returns {object}
 */
function _draftCollectLive(kind) {
    var snap = {};
    try {
        if (typeof getOfferFormFields === 'function') snap.fields = getOfferFormFields();
    } catch (_e) {}
    if (kind === 'offer_studnie' || kind === 'order_studnie') {
        try {
            if (typeof wells !== 'undefined' && Array.isArray(wells)) snap.wells = wells;
        } catch (_e2) {}
        try {
            if (typeof wellDiscounts !== 'undefined' && wellDiscounts)
                snap.wellDiscounts = wellDiscounts;
        } catch (_e3) {}
        try {
            if (typeof visiblePrzejsciaTypes !== 'undefined' && visiblePrzejsciaTypes)
                snap.visiblePrzejsciaTypes = Array.from(visiblePrzejsciaTypes);
        } catch (_e4) {}
        try {
            if (typeof currentTransportMode !== 'undefined')
                snap.transportMode = currentTransportMode;
        } catch (_e5) {}
        try {
            if (typeof getWizardGlobalParams === 'function')
                snap.wizardGlobalParams = getWizardGlobalParams();
        } catch (_e6) {}
        try {
            if (typeof currentWizardStep !== 'undefined') snap.wizardStep = currentWizardStep;
        } catch (_e7) {}
    } else {
        try {
            if (kind === 'offer_rury' && typeof currentOfferItems !== 'undefined')
                snap.items = currentOfferItems;
            else if (kind === 'order_rury' && typeof orderCurrentItems !== 'undefined')
                snap.items = orderCurrentItems;
        } catch (_e8) {}
        if (!snap.items) {
            var wItems =
                kind === 'offer_rury' ? _draftG('currentOfferItems') : _draftG('orderCurrentItems');
            if (Array.isArray(wItems)) snap.items = wItems;
        }
        var tm = _draftG('currentRuryTransportMode');
        if (tm !== undefined) snap.transportMode = tm;
    }
    return window.draftStore.pickDraftPayload(snap);
}

/**
 * Payload kanoniczny z dokumentu SAVED (te same klucze co live → porównywalne).
 * @param {string} kind
 * @param {object|null} doc
 * @returns {object|null}
 */
function _draftSavedPayload(kind, doc) {
    if (!doc) return null;
    var raw = {};
    if (doc.number !== undefined || doc.clientName !== undefined) {
        raw.fields = {};
        window.draftStore.FIELD_KEYS.forEach(function (k) {
            if (doc[k] !== undefined) raw.fields[k] = doc[k];
        });
    }
    if (Array.isArray(doc.wells)) raw.wells = doc.wells;
    else if (Array.isArray(doc.items)) raw.items = doc.items;
    if (doc.wellDiscounts) raw.wellDiscounts = doc.wellDiscounts;
    if (doc.visiblePrzejsciaTypes) raw.visiblePrzejsciaTypes = doc.visiblePrzejsciaTypes;
    if (doc.transportMode !== undefined) raw.transportMode = doc.transportMode;
    if (doc.wizard && typeof doc.wizard === 'object') {
        if (doc.wizard.globalParams) raw.wizardGlobalParams = doc.wizard.globalParams;
        if (doc.wizard.currentStep !== undefined) raw.wizardStep = doc.wizard.currentStep;
    }
    if (kind === 'order_rury' && !raw.items && Array.isArray(doc.items)) raw.items = doc.items;
    return window.draftStore.pickDraftPayload(raw);
}

/**
 * Pusty payload SAVED dla nowych dokumentów (porównanie ignoruje pola ulotne i wizard).
 * Domyślne pól jak w clearOfferFormFields.
 * @param {string} kind
 * @returns {object}
 */
function _draftEmptySavedPayload(kind) {
    var raw = {
        fields: {
            number: '',
            date: '',
            organizationUnit: _draftEmptyOrganizationUnit(kind),
            clientName: '',
            clientNumber: '',
            clientNip: '',
            clientAddress: '',
            clientContact: '',
            investName: '',
            investAddress: '',
            investContractor: '',
            investStreet: '',
            investPostalCode: '',
            investCity: '',
            investCountry: 'PL',
            investLocationDescription: '',
            investContact: '',
            investContacts: [],
            notes: '',
            paymentTerms: 'Do uzgodnienia lub według indywidualnych warunków handlowych.',
            validity: '7 dni',
            transportKm: 100,
            transportRate: 10
        },
        wellDiscounts: {},
        visiblePrzejsciaTypes: [],
        transportMode: 'full'
    };
    if (kind === 'offer_rury' || kind === 'order_rury') raw.items = [];
    else raw.wells = [];
    return window.draftStore.pickDraftPayload(raw);
}

/**
 * Zwraca jednostkę bazową pustej oferty, zapamiętaną przy inicjalizacji draftów.
 * @param {string} kind
 * @param {boolean} [reset]
 * @returns {string}
 */
function _draftEmptyOrganizationUnit(kind, reset) {
    var userId = _draftUserId();
    var baseline = _draftEmptyOrganizationUnits[kind];
    if (!reset && baseline && baseline.userId === userId) return baseline.value;
    var fields = null;
    var getFields = _draftG('getOfferFormFields');
    try {
        if (typeof getFields === 'function') fields = getFields();
    } catch (_e) {}
    var user = _draftG('currentUser');
    var organizationUnit =
        fields && typeof fields.organizationUnit === 'string' && fields.organizationUnit
            ? fields.organizationUnit
            : user &&
                typeof user.defaultOrganizationUnit === 'string' &&
                user.defaultOrganizationUnit
              ? user.defaultOrganizationUnit
              : 'ASM_KLUCZBORK';
    if (userId) _draftEmptyOrganizationUnits[kind] = { userId: userId, value: organizationUnit };
    return organizationUnit;
}

/** Odświeża bazową jednostkę po jawnym utworzeniu lub wyczyszczeniu oferty. */
function _draftResetEmptyOfferBaseline() {
    _draftInitedKinds.forEach(function (kind) {
        if (kind === 'offer_rury' || kind === 'offer_studnie') {
            _draftEmptyOrganizationUnit(kind, true);
        }
    });
}

/**
 * Klucze live studni nigdy niezapisywane w zamówieniu (DTO allowlist, nie denylist).
 * Fallback gdy orderDto.js niedostępny — pełna lista w orderDto.js (ORDER_WELL_FIELDS
 * + ORDER_CONFIG_ITEM_FIELDS + ORDER_PRZEJSCIE_FIELDS + komentarz o pominiętych).
 */
var _DRAFT_ORDER_WELL_DROP = [
    '_lastAutoConfig',
    '_lastAutoTelemetryId',
    '_aiRankInfo',
    '_lastSolveInputHash',
    '__resCache',
    '_psiaBudaBackup',
    'configErrors',
    'configStatus',
    'wellHeight',
    'warehouse'
];

/**
 * Rzutuje wells live do przestrzeni SAVED dla zamówień studni.
 * SAVED order.wells to DTO (toOrderWellsDTO, SSoT w orderDto.js) — porównanie
 * full↔DTO zawsze widziałoby różnicę (solver dopisuje configStatus/configErrors).
 * @param {string} kind
 * @param {*} wells
 * @returns {*}
 */
function _draftProjectWells(kind, wells) {
    if (kind !== 'order_studnie' || !Array.isArray(wells)) return wells;
    var proj = _draftG('toOrderWellsDTO');
    if (typeof toOrderWellsDTO === 'function') proj = toOrderWellsDTO;
    if (typeof proj === 'function') {
        try {
            var dto = proj(wells);
            if (Array.isArray(dto)) return dto;
        } catch (_e) {}
    }
    return wells.map(function (w) {
        if (!w || typeof w !== 'object') return w;
        var copy = {};
        Object.keys(w).forEach(function (k) {
            if (_DRAFT_ORDER_WELL_DROP.indexOf(k) === -1) copy[k] = w[k];
        });
        return copy;
    });
}

/**
 * Pola efemeryczne studni (load/solver/derived) — nigdy tresc uzytkownika.
 * Load dokleja je po odczycie (ensureElemIds/recalc/sync), wiec live po wejsciu
 * zawsze roznilby sie od SAVED. Payload draftu ich NIE traci (restore w calosci),
 * czysci je tylko warstwa porownywalna.
 */
var _DRAFT_WELL_EPHEMERAL = [
    '_lastAutoConfig',
    '_lastAutoTelemetryId',
    '_aiRankInfo',
    '_lastSolveInputHash',
    '_solverErrorsGen',
    '__resCache',
    '_psiaBudaBackup',
    'configErrors',
    'configStatus',
    'wellHeight'
];

/**
 * Pola efemeryczne pozycji config/przejscia (_elemId to tozsamosc PZ, nie tresc;
 * reszta to cache/solver). Czyszczone tylko w porownaniu, nie w payladzie.
 */
var _DRAFT_ITEM_EPHEMERAL = ['_elemId', '__resCache', '_addedAt', '_xp', 'isPlaceholder'];

/**
 * Ceny zamrożone przy odczycie oferty (freeze z cennika wersji oferty) — live po
 * wejściu je dostaje, a zapisana oferta ich nie niesie (zapis ich nie persystuje:
 * `offers_studnie_rel.data` jest bez `frozen*`). Tylko ścieżka OFERT: DTO zamówień
 * celowo niesie frozen* (orderDto.js), więc nie wolno ich wycinać z porównania zamówień.
 */
var _DRAFT_OFFER_ITEM_DERIVED = [
    'frozenPrice',
    'frozenPriceBase',
    'frozenStandalonePrice',
    'frozenName',
    'frozenTransitionPrice',
    'frozenDrillingPrice',
    'frozenDrillingName',
    'frozenDrillingDn'
];

/**
 * Pozycja oferty bez pól efemerycznych i bez cen zamrożonych (kopia, wejście nietknięte).
 * @param {*} item
 * @returns {*}
 */
function _draftStripOfferItem(item) {
    var copy = _draftStripEphemeralItem(item);
    if (!copy || typeof copy !== 'object' || Array.isArray(copy)) return copy;
    _DRAFT_OFFER_ITEM_DERIVED.forEach(function (k) {
        delete copy[k];
    });
    return copy;
}

/**
 * Czyści kopię pozycji config/przejscia z pól efemerycznych (nie mutuje wejścia).
 * @param {*} item
 * @returns {*}
 */
function _draftStripEphemeralItem(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    var copy = {};
    Object.keys(item).forEach(function (k) {
        if (_DRAFT_ITEM_EPHEMERAL.indexOf(k) !== -1) return;
        // B1: quantity number ↔ numeric string (inputy vs SAVED).
        copy[k] = k === 'quantity' ? _draftNumOrKeep(item[k]) : item[k];
    });
    return copy;
}

/**
 * Legacy przejścia dostają techniczne id w pamięci podczas ładowania.
 * Identyfikator nie oznacza niezapisanej zmiany treści zamówienia.
 * @param {*} item
 * @returns {*}
 */
function _draftStripOrderTransition(item) {
    var copy = _draftStripEphemeralItem(item);
    if (!copy || typeof copy !== 'object' || Array.isArray(copy)) return copy;
    var comparable = {};
    Object.keys(copy).forEach(function (key) {
        if (key !== 'id') comparable[key] = copy[key];
    });
    return comparable;
}

/**
 * Czyści kopię studni z pól efemerycznych well-level + item-level (nie mutuje).
 * @param {*} well
 * @returns {*}
 */
function _draftStripEphemeralWell(well) {
    if (!well || typeof well !== 'object') return well;
    var copy = {};
    Object.keys(well).forEach(function (k) {
        if (_DRAFT_WELL_EPHEMERAL.indexOf(k) !== -1) return;
        if (k === 'config' && Array.isArray(well.config))
            copy.config = well.config.map(_draftStripOfferItem);
        else if (k === 'przejscia' && Array.isArray(well.przejscia))
            copy.przejscia = well.przejscia.map(_draftStripOfferItem);
        else copy[k] = well[k];
    });
    return copy;
}

/**
 * Fallbacki pól nagłówka — 1:1 z getOfferFormFields/setOfferFormFields
 * (offerCrudCommon.js) i enterOrderEditMode (orderCrud.js:829-835).
 * Dokumenty legacy/z kreacji (zamówienie bez validity...) nie niosą kluczy,
 * a live zawsze — bez normalizacji braki to wieczny ghost.
 */
var _DRAFT_FIELD_FALLBACKS = {
    transportKm: 100,
    transportRate: 10,
    investCountry: 'PL',
    validity: '7 dni',
    paymentTerms: 'Do uzgodnienia lub według indywidualnych warunków handlowych.'
};

/**
 * Liczby w warstwie porównywalnej — jawna allowlista (B1). Kod dopuszcza
 * number ↔ numeric string (inputy vs SAVED); identyfikatory typu "00123"
 * NIGDY nie normalizowane (inna wartość semantycznie).
 */
var _DRAFT_NUMERIC_FIELD_KEYS = ['transportKm', 'transportRate'];

/**
 * Number gdy numeric string, inaczej bez zmian (NaN/puste zostają).
 * @param {*} v
 * @returns {*}
 */
function _draftNumOrKeep(v) {
    if (typeof v !== 'string' || v.trim() === '') return v;
    var n = Number(v);
    return isNaN(n) ? v : n;
}

/**
 * Klucz sortowania pozycji (B2: items insensitive). Wells celowo BEZ sortowania
 * (kolejność studni niesie znaczenie: numeracja/nazwy W1/W2).
 */
function _draftItemSortKey(it) {
    if (!it || typeof it !== 'object') return '#' + String(it);
    return (
        String(it.uid || '') +
        '|' +
        String(it.productId || it.name || '') +
        '|' +
        String(it.lengthM !== undefined ? it.lengthM : it.length !== undefined ? it.length : '')
    );
}

/**
 * Kanoniczny kształt listy kontaktów do diffu: trim, drop pustych wierszy,
 * limit 10 (jak MAX_CONTACTS w clientContacts.js), dokładnie klucze
 * {name,phone,email}. Symetryczny po obu stronach (live-tablica i SAVED-legacy).
 * Deterministyczny, bez zależności od kolejności ładowania modułu ESM.
 */
function _draftNormContacts(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length && out.length < 10; i++) {
        var r = list[i] || {};
        var nm = String(r.name ?? '').trim();
        var ph = String(r.phone ?? '').trim();
        var em = String(r.email ?? '').trim();
        if (!nm && !ph && !em) continue;
        out.push({ name: nm, phone: ph, email: em });
    }
    return out;
}

/**
 * Payload w przestrzeni porównywalnej (obie strony tą samą projekcją).
 * order_studnie: DTO (allowlist SSoT) + strip _elemId w pozycjach (PZ-id to nie
 * tresc zmiany); offer_studnie: strip efemerycznych (DTO nie obowiazuje ofert);
 * transportMode undefined traktuj jak 'full' (default load, legacy SAVED).
 * Zamówienia: wizard to szum (tiles z oferty, step wymuszony 5, restore go nie
 * czyta) — obie strony bez kluczy wizarda. Pola: brak klucza = fallback UI.
 * B1: liczby z allowlisty (number ↔ numeric string). B2: items sortowane
 * (kolejność pozycji nie jest semantyką — render rur i tak sortuje).
 * B3: brak wellDiscounts/visiblePrzejsciaTypes = {}/[] (szum w diffie).
 * Kontakty: clientContacts [] = brak klucza = '' (szum kolekcji/edytora,
 * nie brud); wiersze kanonizowane _draftNormContacts. Mirror/split
 * (clientContact/contactPerson/clientPhone/clientEmail) porównuj surowo —
 * sync z edytora (syncOrderContactsFromForm) trzyma je w zgodzie z tablicą.
 * @param {string} kind
 * @param {*} payload
 * @returns {object}
 */
function _draftComparablePayload(kind, payload) {
    var src = payload && typeof payload === 'object' ? payload : {};
    var out = {};
    Object.keys(src).forEach(function (k) {
        out[k] = src[k];
    });
    if (out.transportMode === undefined) out.transportMode = 'full';
    if (out.wellDiscounts === undefined) out.wellDiscounts = {};
    if (out.visiblePrzejsciaTypes === undefined) out.visiblePrzejsciaTypes = [];
    if (kind === 'order_studnie' || kind === 'order_rury') {
        delete out.wizardGlobalParams;
        delete out.wizardStep;
    }
    if (out.fields && typeof out.fields === 'object') {
        var fields = {};
        Object.keys(out.fields).forEach(function (k) {
            fields[k] = out.fields[k];
        });
        // Notatki generowane (studnie pre-wypełniają świeży formularz tekstem
        // z generatora) to nie brud użytkownika — porównuj sam tekst użytkownika.
        // Symetrycznie po obu stronach (live i SAVED po zapisie też niesie blok).
        // typeof-guard w czasie wywołania (kolejność <script> dowolna).
        if (typeof fields.notes === 'string') {
            try {
                var _sgn = null;
                if (typeof stripGeneratedNotes === 'function') _sgn = stripGeneratedNotes;
                else if (
                    typeof window !== 'undefined' &&
                    typeof window.stripGeneratedNotes === 'function'
                )
                    _sgn = window.stripGeneratedNotes;
                if (_sgn) fields.notes = _sgn(fields.notes);
            } catch (_eNotes) {}
        }
        Object.keys(_DRAFT_FIELD_FALLBACKS).forEach(function (k) {
            if (fields[k] === undefined || fields[k] === null)
                fields[k] = _DRAFT_FIELD_FALLBACKS[k];
        });
        // Puste stringi: brak klucza w legacy = '' w live (collect zwraca ''
        // dla pustych inputów). Liczby/daty/numeru to nie dotyczy.
        window.draftStore.FIELD_KEYS.forEach(function (k) {
            if (k === 'transportKm' || k === 'transportRate' || k === 'date' || k === 'number')
                return;
            if (fields[k] === undefined || fields[k] === null) fields[k] = '';
        });
        _DRAFT_NUMERIC_FIELD_KEYS.forEach(function (k) {
            if (fields[k] !== undefined) fields[k] = _draftNumOrKeep(fields[k]);
        });
        // Kontakty: brak/''/null tablicy = [] (edytor zawsze niesie Array).
        if (
            fields.clientContacts === undefined ||
            fields.clientContacts === null ||
            fields.clientContacts === ''
        )
            fields.clientContacts = [];
        else if (Array.isArray(fields.clientContacts))
            fields.clientContacts = _draftNormContacts(fields.clientContacts);
        if (
            fields.investContacts === undefined ||
            fields.investContacts === null ||
            fields.investContacts === ''
        )
            fields.investContacts = [];
        else if (Array.isArray(fields.investContacts))
            fields.investContacts = _draftNormContacts(fields.investContacts);
        out.fields = fields;
    }
    if (Array.isArray(out.items)) {
        out.items = out.items.map(function (it) {
            if (!it || typeof it !== 'object') return it;
            if (it.quantity === undefined) return it;
            var copy = {};
            Object.keys(it).forEach(function (k) {
                copy[k] = k === 'quantity' ? _draftNumOrKeep(it[k]) : it[k];
            });
            return copy;
        });
        out.items = out.items.slice().sort(function (x, y) {
            var kx = _draftItemSortKey(x);
            var ky = _draftItemSortKey(y);
            return kx < ky ? -1 : kx > ky ? 1 : 0;
        });
    }
    if (!Array.isArray(src.wells)) return out;
    if (kind === 'order_studnie') {
        var dto = _draftProjectWells(kind, src.wells);
        out.wells = dto.map(function (w) {
            if (!w || typeof w !== 'object') return w;
            var copy = {};
            Object.keys(w).forEach(function (k) {
                if (k === 'config' && Array.isArray(w.config))
                    copy.config = w.config.map(_draftStripEphemeralItem);
                else if (k === 'przejscia' && Array.isArray(w.przejscia))
                    copy.przejscia = w.przejscia.map(_draftStripOrderTransition);
                else copy[k] = w[k];
            });
            return copy;
        });
        return out;
    }
    out.wells = src.wells.map(_draftStripEphemeralWell);
    return out;
}

/**
 * Pola osobowe nie są persystowane w drafcie (DRAFT_PII_FIELD_KEYS w draftStore).
 * Komparatory ze STORED draftem muszą je zignorować po obu stronach, inaczej
 * draft zawsze „różni się" od SAVED/live i popup recovery wraca bez końca.
 * @param {object} p
 * @returns {object}
 */
function _draftStripPiiComparable(p) {
    try {
        if (window.draftStore && typeof window.draftStore.stripDraftPiiFields === 'function')
            return window.draftStore.stripDraftPiiFields(p);
    } catch (_e) {}
    return p;
}

/**
 * Jedyny komparator draft↔SAVED (SSoT recovery i autosave-write).
 * @param {string} kind
 * @param {*} draftPayload
 * @param {*} savedPayload
 * @param {boolean} isNewDoc
 * @param {{ignorePii?: boolean}} [extra] ignorePii=true gdy draftPayload jest STORED (bez PII)
 * @returns {boolean} true = równoważne (brak recovery, brak zapisu)
 */
function _draftEquivalent(kind, draftPayload, savedPayload, isNewDoc, extra) {
    if (!draftPayload) return true;
    if (!savedPayload) return false;
    // Krok kreatora to nawigacja, nie treść: ten sam dokument na innym stepie nie
    // jest „niezapisaną zmianą" (inaczej każde przejście kroku pisze draft i wraca
    // jako modal). Payload draftu krok nadal niesie — restore go odtwarza.
    var opts = { ignoreWizard: true };
    if (isNewDoc) opts.ignoreVolatile = true;
    var a = _draftComparablePayload(kind, draftPayload);
    var b = _draftComparablePayload(kind, savedPayload);
    if (extra && extra.ignorePii) {
        a = _draftStripPiiComparable(a);
        b = _draftStripPiiComparable(b);
    }
    // date/number: brak po którejkolwiek stronie (legacy, kreacja) = drop obu.
    // Bez tego live (dzisiejsza data z inputa) dryfuje codziennie vs brak.
    ['date', 'number'].forEach(function (k) {
        if (
            a.fields &&
            b.fields &&
            (a.fields[k] === undefined ||
                a.fields[k] === null ||
                a.fields[k] === '' ||
                b.fields[k] === undefined ||
                b.fields[k] === null ||
                b.fields[k] === '')
        ) {
            delete a.fields[k];
            delete b.fields[k];
        }
    });
    var ca = window.draftStore.canonicalPayloadJson(a, opts);
    var cb = window.draftStore.canonicalPayloadJson(b, opts);
    return !!ca && ca === cb;
}

/**
 * @param {string} kind
 * @param {object} live
 * @param {object} cur
 */
const _draftMatchesSaved = function (kind, live, cur) {
    if (_draftEquivalent(kind, live, cur.payload, cur.isNew)) return true;
    const loaded = _draftLoadedOffer;
    return (
        kind === 'offer_studnie' &&
        loaded !== null &&
        loaded.savedDoc === cur.savedDoc &&
        _draftEquivalent(kind, live, loaded.payload, false)
    );
};

/**
 * Bieżący SAVED w przestrzeni porównywalnej dla rodzaju i docId.
 * Zwraca null (defensive, z logiem) gdy istniejący dokument jest slim
 * (lista bez wells/items — brak danych = brak decyzji recovery).
 * @param {string} kind
 * @param {object} cfg
 * @param {string} docId
 * @returns {{payload: object|null, savedDoc: object|null, isNew: boolean, slim: boolean}}
 */
function _draftCurrentSaved(kind, cfg, docId) {
    var savedDoc = null;
    try {
        savedDoc = docId === 'new' ? null : cfg.getSavedDoc(docId);
    } catch (_e) {}
    var isNew = docId === 'new' || savedDoc === null;
    if (isNew)
        return {
            payload: _draftEmptySavedPayload(kind),
            savedDoc: savedDoc,
            isNew: true,
            slim: false
        };
    var hasRows = Array.isArray(savedDoc.wells) || Array.isArray(savedDoc.items);
    if (!hasRows) {
        try {
            var log = _draftG('logger');
            if (log && typeof log.warn === 'function')
                log.warn('draft', 'SAVED slim — pomijam decyzję recovery', {
                    kind: kind,
                    docId: docId
                });
        } catch (_e2) {}
        return { payload: null, savedDoc: savedDoc, isNew: false, slim: true };
    }
    return {
        payload: _draftSavedPayload(kind, savedDoc),
        savedDoc: savedDoc,
        isNew: false,
        slim: false
    };
}
/** Early-hint dirty (nie źródło prawdy — rozstrzyga _draftEquivalent w _draftWriteKind). */
function _draftIsDirty(kind) {
    if (kind === 'offer_rury' || kind === 'order_rury') return true;
    try {
        if (typeof isExcelDirty === 'function' && isExcelDirty()) return true;
    } catch (_e) {}
    if (
        typeof window !== 'undefined' &&
        typeof window.isExcelDirty === 'function' &&
        window.isExcelDirty()
    )
        return true;
    if (_draftG('_excelDirty')) return true;
    if (_draftG('_wizardDirty')) return true;
    return true; // diff poniżej i tak odrzuci brak zmian
}

/**
 * Self-heal martwego ghosta: klucz istnieje, ale jego draft jest równoważny
 * SAVED (duch po mutacjach load / wycofanej edycji). Kasuje TYLKO wtedy —
 * draft z obcą treścią (porzucona edycja) zostaje i czeka na Odrzuć.
 * @param {string} key
 * @param {string} kind
 * @param {{payload: object|null, isNew: boolean, slim: boolean}} cur
 * @returns {boolean} true = skasowano martwy klucz
 */
function _draftRemoveIfDead(key, kind, cur) {
    try {
        if (!key || !window.draftStore || !cur || cur.slim || !cur.payload) return false;
        var loaded = window.draftStore.loadDraft(window.localStorage, key);
        if (loaded.status !== 'ok' || !loaded.draft) return false;
        if (
            !_draftEquivalent(kind, loaded.draft.payload, cur.payload, cur.isNew, {
                ignorePii: true
            })
        )
            return false;
        window.draftStore.removeDraft(window.localStorage, key);
        delete _draftLastWritten[key];
        delete _draftOversizeNoted[key];
        return true;
    } catch (_e) {
        return false;
    }
}

/**
 * Jednorazowy sweep przed zapisem (throttle 60 s per user).
 * @param {string} userId
 */
function _draftMaybeSweep(userId) {
    var now = Date.now();
    if (_draftLastSweepAt[userId] && now - _draftLastSweepAt[userId] < 60000) return;
    _draftLastSweepAt[userId] = now;
    try {
        window.draftStore.sweepDrafts(window.localStorage, userId, { now: now });
    } catch (_e) {}
}

/**
 * Fingerprint porównywalnego live dla tombstone (ten sam SSoT co komparator:
 * _draftComparablePayload + canonicalPayloadJson). Zwraca '' przy błędzie.
 * @param {string} kind
 * @param {*} livePayload payload z _draftCollectLive
 * @returns {string}
 */
function _draftLiveFingerprint(kind, livePayload) {
    try {
        var proj = _draftComparablePayload(kind, livePayload);
        var fp = window.draftStore.canonicalPayloadJson(proj);
        return typeof fp === 'string' ? fp : '';
    } catch (_e) {
        return '';
    }
}

/**
 * Klucze draftu do skasowania przy Odrzuć: bieżący kontekst + draft.docId
 * (dedup; chroni rozjazd sanitizacji docId).
 * @param {string} userId
 * @param {string} kind
 * @param {*} currentDocId
 * @param {*} draftDocId
 * @returns {string[]}
 */
function _draftDismissKeys(userId, kind, currentDocId, draftDocId) {
    var keys = [];
    [currentDocId, draftDocId].forEach(function (d) {
        if (d === undefined || d === null) return;
        var key = window.draftStore.buildDraftKey(userId, kind, d);
        if (key && keys.indexOf(key) === -1) keys.push(key);
    });
    return keys;
}

/** Musi być zgodne z `draftStore.EXIT_TRIGGERS` (stary cache JS = brak helpera). */
var DRAFT_EXIT_TRIGGERS = ['pagehide', 'unload', 'hidden', 'route'];

/**
 * @param {*} raw
 * @returns {{trigger: string}|null}
 */
function _draftExitTag(raw) {
    var store = window.draftStore;
    if (store && typeof store.normalizeDraftExit === 'function') {
        return store.normalizeDraftExit(raw);
    }
    var r = raw && typeof raw === 'object' ? raw : null;
    if (!r || typeof r.trigger !== 'string') return null;
    return DRAFT_EXIT_TRIGGERS.indexOf(r.trigger) === -1 ? null : { trigger: r.trigger };
}

/**
 * Znacznik wyjścia zapisany w istniejącej kopercie (przyczyna przerwania pracy).
 * Brak/uszkodzona wartość → null.
 * @param {string} key
 * @returns {{trigger: string}|null}
 */
function _draftStoredExit(key) {
    try {
        var raw = window.localStorage.getItem(key);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        return _draftExitTag(parsed && parsed.exit);
    } catch (_e) {
        return null;
    }
}

/**
 * Właściwy zapis draftu dla rodzaju. Zwraca false gdy pominięto/zablokowano.
 * @param {string} kind
 * @param {boolean} isFlush wywołanie synchroniczne przy wyjściu (bez toastów-spamu)
 * @param {string} [exitTrigger] wyzwalacz wyjścia ('pagehide'|'unload'|'hidden'|'route')
 * @returns {boolean}
 */
function _draftWriteKind(kind, isFlush, exitTrigger) {
    var cfg = _draftKindConfig[kind];
    if (!cfg || !cfg.isActive()) return false;
    var userId = _draftUserId();
    if (!userId) return false;
    var docId = cfg.getDocId();
    if (!docId) return false;
    if (!_draftIsDirty(kind)) return false;
    var key = window.draftStore.buildDraftKey(userId, kind, docId);
    if (!key) return false;
    var payload = _draftCollectLive(kind);
    var canon = window.draftStore.canonicalPayloadJson(payload);
    if (!canon) return false;
    // Znacznik wyjścia: świeży z flushu, inaczej zachowaj poprzedni — zwykły
    // autosave po powrocie do dokumentu nie kasuje przyczyny przerwania.
    var storedExit = _draftStoredExit(key);
    var exitTag = isFlush ? _draftExitTag({ trigger: exitTrigger }) : null;
    if (!exitTag) exitTag = storedExit;
    var storedTrigger = storedExit ? storedExit.trigger : null;
    var nextTrigger = exitTag ? exitTag.trigger : null;
    // Idempotencja: ten sam payload I ten sam znacznik wyjścia → brak zapisu.
    // Sam payload bez zmian, a inny trigger (np. pagehide po hidden) → dopisz.
    if (_draftLastWritten[key] === canon && storedTrigger === nextTrigger) return false;
    // Tombstone Odrzuć (sesyjny): live identyczny ze stanem odrzuconym → brak
    // zapisu. Bez self-heal-delete: obcy draft pod kluczem zostaje nietknięty.
    // Realna zmiana formularza zmienia fingerprint → blokada sama odpada.
    var _fp = _draftLiveFingerprint(kind, payload);
    if (_fp && _draftDismissed[key] === _fp) return false;
    // Idempotency guard (SSoT z recovery): live równoważny SAVED → brak zapisu.
    // Bez tego flush po czystym SAVED wskrzeszał draft-ducha (slim/DTO robiły resztę).
    // Slim (payload null): brak podstaw do bramki — zapis według _draftLastWritten.
    var cur = _draftCurrentSaved(kind, cfg, docId);
    if (cur && !cur.slim && _draftMatchesSaved(kind, payload, cur)) {
        // Self-heal: live czysty, a pod kluczem lezy martwy ghost → sprzatnij.
        _draftRemoveIfDead(key, kind, cur);
        return false;
    }
    _draftMaybeSweep(userId);
    var savedDoc = cur ? cur.savedDoc : null;
    var baseVersion = savedDoc && typeof savedDoc.version === 'number' ? savedDoc.version : null;
    var draft = window.draftStore.buildDraft({
        userId: userId,
        kind: kind,
        docId: docId,
        baseVersion: baseVersion,
        payload: payload,
        exit: exitTag || undefined
    });
    if (!draft) return false;
    var res = window.draftStore.saveDraftAuto
        ? window.draftStore.saveDraftAuto(window.localStorage, draft)
        : window.draftStore.saveDraft(window.localStorage, draft);
    if (res.ok) {
        _draftLastWritten[key] = canon;
        // Duże drafty (> DRAFT_SYNC_MAX_BYTES) lądują w IndexedDB: stan „ok" i L2
        // dopiero po commicie. Serwer ma własny limit payloadu, więc dużej kopii
        // nie wysyłamy wcale.
        if (res.write) {
            res.write.then(function (out) {
                if (out && out.ok) {
                    _draftSetSaveState('ok');
                    return;
                }
                _draftSetSaveState(out && out.reason === 'quota' ? 'quota' : 'storage');
            });
            return true;
        }
        _draftSetSaveState('ok');
        // Drafty studni pozostają wyłącznie lokalne; nie tworzymy kopii L2.
        if (DRAFT_LOCAL_ONLY_KINDS[kind]) return true;
        // L2: kopia serwerowa po potwierdzonym zapisie lokalnym. Flush (wyjście
        // z karty) idzie od razu z keepalive; zwykły autosave debounce'uje.
        if (isFlush) {
            _draftSyncPending[key] = {
                kind: kind,
                docId: docId,
                payload: draft.payload,
                baseVersion: draft.baseVersion
            };
            _draftSyncRun(key, true);
        } else {
            _draftSyncSchedule(kind, docId, draft);
        }
        return true;
    }
    if (res.reason === 'oversize' && !_draftOversizeNoted[key]) {
        _draftOversizeNoted[key] = true;
        _draftReportFailure('oversize');
        if (!isFlush)
            _draftToast(
                '<i data-lucide="alert-triangle"></i> Draft zbyt duży — NIE zostanie zapisany; chroń się jawnym zapisem (Ctrl+S)',
                'warning'
            );
    } else if (res.reason === 'quota') {
        // Trwały pasek statusu zamiast jednorazowego toastu: użytkownik nie może
        // sądzić, że zmiany są zabezpieczone, dopóki zapis nie zostanie potwierdzony.
        _draftSetSaveState('quota');
    } else if (res.reason === 'error') {
        _draftSetSaveState('storage');
    }
    return false;
}

/**
 * Zapis wszystkich aktywnych rodzajów (debounce 2000 ms).
 */
function _draftScheduleSave() {
    if (_draftInitedKinds.length === 0) return;
    if (_draftDebounceTimer) clearTimeout(_draftDebounceTimer);
    _draftDebounceTimer = setTimeout(function () {
        _draftDebounceTimer = null;
        _draftInitedKinds.forEach(function (kind) {
            try {
                _draftWriteKind(kind, false);
            } catch (_e) {}
        });
    }, DRAFT_AUTOSAVE_DEBOUNCE_MS);
}

/**
 * Synchroniczny flush wszystkich aktywnych rodzajów (wyjście z modułu/karty).
 * @param {string} [exitTrigger] wyzwalacz wyjścia; brak = zachowaj poprzedni
 */
function _draftFlushAll(exitTrigger) {
    _draftInitedKinds.forEach(function (kind) {
        try {
            _draftWriteKind(kind, true, exitTrigger);
        } catch (_e) {}
    });
}

/**
 * Anuluje pending debounce (wyścig save/discard → timer sprzed operacji).
 */
function _draftCancelPending() {
    try {
        if (_draftDebounceTimer) {
            clearTimeout(_draftDebounceTimer);
            _draftDebounceTimer = null;
        }
    } catch (_e0) {}
}

/**
 * Kasuje draft kontekstu (sukces SAVED / nowa oferta / DELETE). Kasowanie TYLKO
 * po potwierdzonym sukcesie woła caller — ta funkcja sama nie ocenia wyniku.
 * @param {string} kind
 * @param {*} oldDocId
 * @param {*} [newDocId]
 */
function _draftClearContext(kind, oldDocId, newDocId) {
    // Wyścig save→debounce: timer sprzed zapisu nie może pisać po sukcesie SAVED.
    _draftCancelPending();
    var userId = _draftUserId();
    if (!userId) return;
    [oldDocId, newDocId].forEach(function (d) {
        if (d === undefined || d === null) return;
        if (
            kind === 'offer_studnie' &&
            _draftLoadedOffer &&
            String(_draftLoadedOffer.savedDoc.id) === String(d)
        )
            _draftLoadedOffer = null;
        var key = window.draftStore.buildDraftKey(userId, kind, d);
        if (key) {
            // Pending push (debounce L2) nie może wskrzesić kopii po SAVED/Odrzuć.
            _draftSyncForget(key);
            window.draftStore.removeDraft(window.localStorage, key);
            delete _draftLastWritten[key];
            delete _draftOversizeNoted[key];
            delete _draftDismissed[key];
        }
    });
    // Kopia serwerowa po SAVED jest martwa: bez DELETE wracałaby jako „starszy
    // draft do odzyskania”, a meta z nieaktualną wersją psuła CAS kolejnych zapisów.
    var sync = _draftG('draftSync');
    if (
        !DRAFT_LOCAL_ONLY_KINDS[kind] &&
        sync &&
        typeof sync.remove === 'function' &&
        oldDocId !== undefined &&
        oldDocId !== null
    ) {
        try {
            sync.remove({
                storage: window.localStorage,
                userId: userId,
                kind: kind,
                docId: oldDocId
            }).catch(function () {});
        } catch (_eRemove) {}
    }
    try {
        _draftHideDraftModal();
    } catch (_e) {}
}

/**
 * Reset podpowiedzi dirty kreatora (load dokumentu czyści stale flagi
 * z poprzedniego dokumentu; checkRecovery stawia je na nowo przy odtworzeniu
 * draftu). Jedyny zapis _wizardDirty = false — call sites nie tykają globala.
 */
function _draftResetWizardDirty() {
    try {
        window._wizardDirty = false;
    } catch (_e) {}
}

/**
 * Czyści całą mapę tombstone (logout — razem z kontekstem draftów).
 * initKind celowo NIE czyści (semantyka „Odrzuć w tej sesji").
 */
function _draftClearDismissed() {
    var keys = Object.keys(_draftDismissed);
    for (var i = 0; i < keys.length; i++) delete _draftDismissed[keys[i]];
}

/**
 * Format daty draftu do popupa (pl-PL, nigdy nie rzuca).
 * @param {string} iso
 * @returns {string}
 */
function _draftFmtDate(iso) {
    try {
        var d = new Date(iso);
        if (isNaN(d.getTime())) return String(iso || '');
        return d.toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (_e) {
        return String(iso || '');
    }
}

/**
 * Pobranie helpera escapującego (legacy bridge z escapeHtml.js).
 * @param {string} name
 * @returns {function(string): string}
 */
function _draftEscaper(name) {
    try {
        if (typeof window !== 'undefined' && typeof window[name] === 'function')
            return window[name];
    } catch (_e) {}
    return function (s) {
        return String(s === null || s === undefined ? '' : s);
    };
}

/**
 * Zamyka popup recovery (modalCore.closeModal gdy dostępny, inaczej usuwa overlay).
 * Escape / click-outside modalCore zamyka sam — draft zostaje do TTL / jawnego Odrzuć.
 */
function _draftHideDraftModal() {
    try {
        var closer = _draftG('closeModal');
        if (typeof closeModal === 'function') closer = closeModal;
        if (typeof closer === 'function') {
            try {
                closer(DRAFT_MODAL_ID);
            } catch (_e2) {}
        }
        var el = document.getElementById(DRAFT_MODAL_ID);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_e) {}
}

/** Alias wstecznej kompatybilności (eksport window.draftAutosave.hideBanner). */
function _draftHideBanner() {
    _draftHideDraftModal();
}

/**
 * Pobiera draft do pliku JSON (awaryjny eksport).
 * @param {object} draft
 * @param {string} kind
 */
function _draftDownloadJson(draft, kind) {
    try {
        var docId = (draft && draft.docId) || 'new';
        var json = JSON.stringify(draft, null, 2);
        var blob = new Blob([json], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download =
            typeof window !== 'undefined' && window.ExportFilenames
                ? window.ExportFilenames.filename('draft', [[kind], [docId]], 'json')
                : 'draft_' +
                  String(kind) +
                  '_' +
                  String(docId).replace(/[^A-Za-z0-9_-]/g, '_') +
                  '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (_e) {
        _draftToast('Nie udało się pobrać draftu', 'error');
    }
}

/**
 * Wypełnia formularz draftem jako NIEZAPISANE zmiany (restore nigdy nie zapisuje).
 * @param {string} kind
 * @param {object} draft
 */
function _draftApply(kind, draft) {
    var payload = (draft && draft.payload) || {};
    if (typeof setOfferFormFields === 'function' && payload.fields) {
        try {
            setOfferFormFields(payload.fields);
        } catch (_e) {}
    }
    if (kind === 'offer_studnie' || kind === 'order_studnie') {
        if (Array.isArray(payload.wells)) {
            var wellsClone =
                window.draftStore.pickDraftPayload({ wells: payload.wells }).wells || [];
            try {
                wells = wellsClone;
            } catch (_e2) {}
        }
        if (payload.wellDiscounts && typeof payload.wellDiscounts === 'object') {
            var dwClone =
                window.draftStore.pickDraftPayload({ wellDiscounts: payload.wellDiscounts })
                    .wellDiscounts || {};
            try {
                wellDiscounts = dwClone;
            } catch (_e3) {}
            var wWd = _draftG('wellDiscounts');
            if (wWd === undefined) {
                try {
                    window.wellDiscounts = dwClone;
                } catch (_e4) {}
            }
        }
        if (Array.isArray(payload.visiblePrzejsciaTypes)) {
            try {
                visiblePrzejsciaTypes = new Set(payload.visiblePrzejsciaTypes);
            } catch (_e5) {}
        }
        if (payload.transportMode !== undefined) {
            try {
                currentTransportMode = payload.transportMode;
            } catch (_e6) {}
        }
        if (
            (payload.wizardGlobalParams || payload.wizardStep !== undefined) &&
            typeof restoreWizardState === 'function'
        ) {
            try {
                restoreWizardState(
                    {
                        globalParams: payload.wizardGlobalParams || {},
                        currentStep: payload.wizardStep
                    },
                    true
                );
            } catch (_e7) {}
        }
        try {
            window._wizardDirty = true;
        } catch (_e8) {}
        try {
            if (typeof emitExcelMutated === 'function') emitExcelMutated();
            else if (typeof setExcelDirty === 'function') setExcelDirty(true);
            else if (typeof window !== 'undefined' && typeof window.setExcelDirty === 'function')
                window.setExcelDirty(true);
        } catch (_e9) {}
        if (typeof refreshAll === 'function') {
            try {
                refreshAll();
            } catch (_e10) {}
        }
        if (typeof renderOfferSummary === 'function') {
            try {
                renderOfferSummary();
            } catch (_e11) {}
        }
    } else {
        var itemsClone =
            window.draftStore.pickDraftPayload({ items: payload.items || [] }).items || [];
        if (kind === 'offer_rury') {
            try {
                currentOfferItems = itemsClone;
            } catch (_e12) {}
            try {
                window.currentOfferItems = itemsClone;
            } catch (_e13) {}
        } else {
            try {
                orderCurrentItems = itemsClone;
            } catch (_e14) {}
            try {
                window.orderCurrentItems = itemsClone;
            } catch (_e15) {}
        }
        // Zabezpieczenie transportu odtwarzalne z pozycji (jak przy loadOffer).
        try {
            window.zabezpieczenieTransportuEnabled = itemsClone.some(function (i) {
                return i && i.productId && String(i.productId).indexOf('ZT-') === 0;
            });
        } catch (_e16) {}
        if (typeof updateZabezpieczenieTransportuUI === 'function') {
            try {
                updateZabezpieczenieTransportuUI();
            } catch (_e17) {}
        }
        if (payload.transportMode !== undefined) {
            try {
                currentRuryTransportMode = payload.transportMode;
            } catch (_e18) {}
            try {
                window.currentRuryTransportMode = payload.transportMode;
            } catch (_e19) {}
        }
        if (typeof renderOfferItems === 'function') {
            try {
                renderOfferItems();
            } catch (_e20) {}
        }
        if (typeof updateTransportCostSummary === 'function') {
            try {
                updateTransportCostSummary();
            } catch (_e21) {}
        }
    }
    _draftToast(
        '<i data-lucide="history"></i> Draft przywrócony jako niezapisane zmiany — zapisz jawnie',
        'warning'
    );
}

/**
 * Pokazuje popup recovery (Przywróć / Pobierz JSON / Odrzuć) w stylu projektu
 * (window.showModal + .modal, jak reszta popupów — patrz docs/UI_GUIDELINES.md §6).
 * Escape / click-outside zamyka bez usuwania draftu (draft żyje do TTL / Odrzuć).
 * @param {string} kind
 * @param {object} draft
 * @param {object|null} savedDoc
 */
function _draftShowDraftModal(kind, draft, savedDoc) {
    _draftHideDraftModal();
    var escapeHtml = _draftEscaper('escapeHtml');
    var escapeHtmlAttr = _draftEscaper('escapeHtmlAttr');
    var showModalFn = _draftG('showModal');
    if (typeof showModal === 'function') showModalFn = showModal;
    if (typeof showModalFn !== 'function') {
        _draftToast('Znaleziono niezapisany draft — otwórz moduł ponownie', 'warning');
        return;
    }
    var counts = window.draftStore.summarizeDraftCounts(draft.payload);
    var n =
        kind === 'offer_rury' || kind === 'order_rury'
            ? counts.items + ' poz.'
            : counts.wells + ' stud.';
    // Szczegóły zmian: czyste string[] z _draftDescribeDiff, escapuje renderer.
    var diffLines = _draftDiffLinesForModal(kind, draft);
    var diffHtml = '';
    if (diffLines.length) {
        var items = diffLines
            .map(function (l) {
                return '<li>' + escapeHtml(l) + '</li>';
            })
            .join('');
        diffHtml =
            '<details class="text-muted fs-xs-muted"><summary>' +
            escapeHtml('Szczegóły zmian (' + diffLines.length + ')') +
            '</summary><ul>' +
            items +
            '</ul></details>';
    }
    // Tekst przez escapeHtml, atrybuty przez escapeHtmlAttr (reguła P0.3).
    var html =
        '<div class="modal">' +
        '<div class="modal-header"><h3 id="sok-draft-modal-title"><i data-lucide="history" aria-hidden="true"></i> ' +
        escapeHtml('Znaleziono niezapisany draft') +
        '</h3><button type="button" class="btn-icon" data-draft-act="close" aria-label="' +
        escapeHtmlAttr('Zamknij') +
        '"><i data-lucide="x" aria-hidden="true"></i></button></div>' +
        '<div class="text-muted fs-xs-muted" title="' +
        escapeHtmlAttr(draft.updatedAt || '') +
        '">' +
        escapeHtml(
            'Draft z ' +
                _draftFmtDate(draft.updatedAt) +
                ' (' +
                n +
                ') różni się od zapisanej wersji. Przywrócenie nie zapisuje — wymagany jawny zapis.'
        ) +
        '</div>' +
        diffHtml +
        '<div class="modal-footer">' +
        '<button type="button" class="btn btn-primary btn-sm" data-draft-act="restore"><i data-lucide="history" aria-hidden="true"></i> ' +
        escapeHtml('Przywróć') +
        '</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-draft-act="download"><i data-lucide="download" aria-hidden="true"></i> ' +
        escapeHtml('Pobierz JSON') +
        '</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-draft-act="discard"><i data-lucide="x" aria-hidden="true"></i> ' +
        escapeHtml('Odrzuć') +
        '</button>' +
        '</div>' +
        '</div>';
    var overlay = null;
    try {
        overlay = showModalFn({
            id: DRAFT_MODAL_ID,
            titleId: 'sok-draft-modal-title',
            html: html,
            onClose: function () {
                _draftHideDraftModal();
            }
        });
    } catch (_e) {
        return;
    }
    if (!overlay) return;
    overlay.addEventListener('click', function (ev) {
        var t = ev.target;
        var btn = null;
        try {
            btn = t && typeof t.closest === 'function' ? t.closest('[data-draft-act]') : null;
        } catch (_e3) {}
        if (!btn) return;
        var act = btn.getAttribute('data-draft-act');
        if (act === 'download') {
            _draftDownloadJson(draft, kind);
        } else if (act === 'discard') {
            // Odrzuć = „nie zapisuj ponownie tego samego stanu w sesji":
            // cancelPending → aktualny docId/klucze → fingerprint live →
            // tombstone → removeDraft (current + draft.docId) → clear bramek.
            _draftCancelPending();
            var discarded = false;
            var userId = _draftUserId();
            if (userId) {
                var _cfg = _draftKindConfig[kind];
                var _curDocId = null;
                try {
                    _curDocId = _cfg && _cfg.getDocId ? _cfg.getDocId() : null;
                } catch (_eCur) {}
                var _live = null;
                try {
                    _live = _draftCollectLive(kind);
                } catch (_eLive) {}
                var _lfp = _live ? _draftLiveFingerprint(kind, _live) : '';
                var _keys = _draftDismissKeys(userId, kind, _curDocId, draft && draft.docId);
                if (_keys.length === 0) {
                    var _fb = window.draftStore.buildDraftKey(userId, kind, draft && draft.docId);
                    if (_fb) _keys.push(_fb);
                }
                _keys.forEach(function (k) {
                    if (_lfp) _draftDismissed[k] = _lfp;
                    window.draftStore.removeDraft(window.localStorage, k);
                    _draftSyncForget(k);
                    delete _draftLastWritten[k];
                    delete _draftOversizeNoted[k];
                    discarded = true;
                });
                // Kopia serwerowa odrzucona jawnie = usuwamy też wiersz na serwerze,
                // inaczej wracałaby przy każdym wejściu do dokumentu.
                if (draft && draft._source === 'server' && !DRAFT_LOCAL_ONLY_KINDS[kind]) {
                    try {
                        _draftG('draftSync').remove({
                            storage: window.localStorage,
                            userId: userId,
                            kind: kind,
                            docId: draft.docId
                        });
                    } catch (_eSrv) {}
                }
            }
            _draftHideDraftModal();
            if (discarded) _draftToast('Draft odrzucony (zapisana wersja nietknięta)', 'info');
            else _draftToast('Nie udało się odrzucić draftu (brak użytkownika)', 'error');
        } else if (act === 'restore') {
            _draftHideDraftModal();
            _draftRestoreFlow(kind, draft, savedDoc);
        } else if (act === 'close') {
            _draftHideDraftModal();
        }
    });
    try {
        var lucideG = _draftG('lucide');
        if (typeof lucide !== 'undefined' && lucide.createIcons)
            lucide.createIcons({ root: overlay });
        else if (lucideG && lucideG.createIcons) lucideG.createIcons({ root: overlay });
    } catch (_e5) {}
}

/** Alias wstecznej kompatybilności. */
function _draftShowBanner(kind, draft, savedDoc) {
    _draftShowDraftModal(kind, draft, savedDoc);
}

/**
 * Przywracanie z kontrolą konfliktu: SAVED nowszy niż baza draftu → appConfirm
 * (liczba pozycji), restore ZAWSZE jako niezapisane. Draft zostaje do jawnego SAVED.
 * @param {string} kind
 * @param {object} draft
 * @param {object|null} savedDoc
 */
function _draftRestoreFlow(kind, draft, savedDoc) {
    var doApply = function () {
        _draftApply(kind, draft);
    };
    var savedVersion = savedDoc && typeof savedDoc.version === 'number' ? savedDoc.version : null;
    var baseVersion = typeof draft.baseVersion === 'number' ? draft.baseVersion : null;
    if (baseVersion !== null && savedVersion !== null && baseVersion !== savedVersion) {
        var counts = window.draftStore.summarizeDraftCounts(draft.payload);
        var n =
            kind === 'offer_rury' || kind === 'order_rury'
                ? counts.items + ' pozycji'
                : counts.wells + ' studni';
        var confirmFn = _draftG('appConfirm');
        if (typeof appConfirm === 'function') confirmFn = appConfirm;
        if (typeof confirmFn !== 'function') {
            doApply();
            return;
        }
        try {
            var res = confirmFn(
                'Serwer ma nowszą wersję (v' +
                    baseVersion +
                    ' → v' +
                    savedVersion +
                    '). Draft: ' +
                    n +
                    '. Przywrócić draft jako NIEZAPISANE zmiany?',
                {
                    title: 'Draft a nowsza wersja',
                    type: 'warning',
                    okText: 'Przywróć jako niezapisane',
                    cancelText: 'Odrzuć draft'
                }
            );
            if (res && typeof res.then === 'function') {
                res.then(function (ok) {
                    if (ok) doApply();
                    else {
                        var userId = _draftUserId();
                        if (userId) {
                            var key = window.draftStore.buildDraftKey(userId, kind, draft.docId);
                            if (key) window.draftStore.removeDraft(window.localStorage, key);
                        }
                        _draftHideBanner();
                    }
                });
            } else if (res) {
                doApply();
            }
            return;
        } catch (_e) {
            doApply();
            return;
        }
    }
    doApply();
}

/**
 * Sekcje różniące draft od SAVED (diagnostyka wiecznego popupa — tylko nazwy
 * sekcji i długości tablic, nigdy treść). Wołane przed pokazaniem modala.
 * @param {string} kind
 * @param {*} draftPayload
 * @param {*} savedPayload
 * @param {boolean} isNewDoc
 */
function _draftLogRecoveryDiff(kind, draftPayload, savedPayload, isNewDoc) {
    try {
        var log = _draftG('logger');
        if (!log || typeof log.warn !== 'function') return;
        var opts = isNewDoc ? { ignoreVolatile: true, ignoreWizard: true } : undefined;
        var a = _draftStripPiiComparable(_draftComparablePayload(kind, draftPayload));
        var b = _draftStripPiiComparable(_draftComparablePayload(kind, savedPayload));
        var keys = {};
        Object.keys(a).forEach(function (k) {
            keys[k] = 1;
        });
        Object.keys(b).forEach(function (k) {
            keys[k] = 1;
        });
        var diffs = [];
        Object.keys(keys).forEach(function (k) {
            var x = window.draftStore.canonicalPayloadJson({ v: a[k] }, opts);
            var y = window.draftStore.canonicalPayloadJson({ v: b[k] }, opts);
            if (x !== y) {
                var extra = '';
                if (Array.isArray(a[k]) || Array.isArray(b[k]))
                    extra =
                        ' len ' + ((a[k] || []).length || 0) + ' vs ' + ((b[k] || []).length || 0);
                diffs.push(k + extra);
            }
        });
        log.warn('draft', 'recovery modal — rozniące sekcje', {
            kind: kind,
            diff: diffs.join(', ') || '(puste)',
            pola: (function () {
                try {
                    return (
                        _draftDescribeDiff(kind, draftPayload, savedPayload, isNewDoc, {
                            ignorePii: true
                        }) || []
                    );
                } catch (_e3) {
                    return [];
                }
            })()
        });
    } catch (_e) {}
}

/**
 * Opis różnic draft↔SAVED jako czyste dane (bez HTML — escapuje renderer).
 * Ta sama projekcja co _draftEquivalent (SSoT): równoważne → [].
 * Default bez stara→nowa: sekcje + nazwy (Pola: a, b / Studnie: 2 → 3 / + ~/−).
 * @param {string} kind
 * @param {*} draftPayload
 * @param {*} savedPayload
 * @param {boolean} isNewDoc
 * @param {{ignorePii?: boolean}} [extra] ignorePii=true gdy draftPayload jest STORED (bez PII)
 * @returns {string[]}
 */
function _draftDescribeDiff(kind, draftPayload, savedPayload, isNewDoc, extra) {
    try {
        if (_draftEquivalent(kind, draftPayload, savedPayload, isNewDoc, extra)) return [];
        var a = _draftComparablePayload(kind, draftPayload);
        var b = _draftComparablePayload(kind, savedPayload);
        if (extra && extra.ignorePii) {
            a = _draftStripPiiComparable(a);
            b = _draftStripPiiComparable(b);
        }
        // Ten sam drop date/number co _draftEquivalent (legacy/kreacja dryf).
        ['date', 'number'].forEach(function (k) {
            if (
                a.fields &&
                b.fields &&
                (a.fields[k] === undefined ||
                    a.fields[k] === null ||
                    a.fields[k] === '' ||
                    b.fields[k] === undefined ||
                    b.fields[k] === null ||
                    b.fields[k] === '')
            ) {
                delete a.fields[k];
                delete b.fields[k];
            }
        });
        var lines = [];
        var canon = function (v, opts) {
            try {
                return window.draftStore.canonicalPayloadJson({ v: v }, opts);
            } catch (_e) {
                return null;
            }
        };
        var opts = isNewDoc ? { ignoreVolatile: true, ignoreWizard: true } : undefined;
        // Pola nagłówka: lista kluczy (bez wartości — pełne wartości w Pobierz JSON).
        if (canon(a.fields, opts) !== canon(b.fields, opts)) {
            var changed = [];
            window.draftStore.FIELD_KEYS.forEach(function (k) {
                var av = a.fields ? a.fields[k] : undefined;
                var bv = b.fields ? b.fields[k] : undefined;
                if (canon(av) !== canon(bv)) changed.push(k);
            });
            if (changed.length) lines.push('Pola: ' + changed.join(', '));
            else lines.push('Pola: zmienione');
        }
        var short = function (s, n) {
            s = String(s === null || s === undefined ? '' : s);
            var lim = n || 40;
            return s.length > lim ? s.slice(0, lim - 1) + '…' : s;
        };
        var wellLabel = function (w, i) {
            if (!w || typeof w !== 'object') return '#' + (i + 1);
            return short(w.name || w.numer || (w.dn ? 'DN' + w.dn : null) || w.id || '#' + (i + 1));
        };
        var wellKey = function (w, i) {
            if (w && typeof w === 'object') {
                if (w.id !== undefined && w.id !== null && String(w.id) !== '')
                    return 'id:' + String(w.id);
                var nm = w.name || w.numer;
                if (nm !== undefined && nm !== null && String(nm) !== '') return 'nm:' + String(nm);
            }
            return '#' + i;
        };
        // Studnie: N vs M + per-wiersz +/~/− (klucz id → nazwa → index fallback).
        if (Array.isArray(a.wells) || Array.isArray(b.wells)) {
            var aw = Array.isArray(a.wells) ? a.wells : [];
            var bw = Array.isArray(b.wells) ? b.wells : [];
            if (canon(aw, opts) !== canon(bw, opts)) {
                lines.push('Studnie: ' + bw.length + ' → ' + aw.length);
                var bMap = {};
                bw.forEach(function (w, i) {
                    bMap[wellKey(w, i)] = { w: w, i: i };
                });
                var aKeys = {};
                aw.forEach(function (w, i) {
                    var k = wellKey(w, i);
                    aKeys[k] = 1;
                    if (!bMap[k]) lines.push('+ „' + wellLabel(w, i) + '"');
                    else if (canon(w) !== canon(bMap[k].w))
                        lines.push('~ „' + wellLabel(w, i) + '"');
                });
                bw.forEach(function (w, i) {
                    if (!aKeys[wellKey(w, i)]) lines.push('− „' + wellLabel(w, i) + '"');
                });
            }
        }
        // Pozycje rur: N vs M + per-pozycja (klucz uid → productId → index fallback).
        if (Array.isArray(a.items) || Array.isArray(b.items)) {
            var ai = Array.isArray(a.items) ? a.items : [];
            var bi = Array.isArray(b.items) ? b.items : [];
            if (canon(ai, opts) !== canon(bi, opts)) {
                lines.push('Pozycje: ' + bi.length + ' → ' + ai.length);
                var itemKey = function (it, i) {
                    if (it && typeof it === 'object') {
                        if (it.uid) return 'u:' + String(it.uid);
                        if (it.productId)
                            return (
                                'p:' + String(it.productId) + '#' + (it.lengthM || it.length || '')
                            );
                    }
                    return '#' + i;
                };
                var itemLabel = function (it, i) {
                    if (!it || typeof it !== 'object') return '#' + (i + 1);
                    var q = it.quantity !== undefined ? ' ×' + it.quantity : '';
                    return short(it.productId || it.name || '#' + (i + 1)) + q;
                };
                var biMap = {};
                bi.forEach(function (it, i) {
                    biMap[itemKey(it, i)] = { it: it, i: i };
                });
                var aiKeys = {};
                ai.forEach(function (it, i) {
                    var k = itemKey(it, i);
                    aiKeys[k] = 1;
                    if (!biMap[k]) lines.push('+ „' + itemLabel(it, i) + '"');
                    else if (canon(it) !== canon(biMap[k].it))
                        lines.push('~ „' + itemLabel(it, i) + '"');
                });
                bi.forEach(function (it, i) {
                    if (!aiKeys[itemKey(it, i)]) lines.push('− „' + itemLabel(it, i) + '"');
                });
            }
        }
        if (canon(a.transportMode, opts) !== canon(b.transportMode, opts))
            lines.push(
                'Transport: ' +
                    short((b.transportMode ?? '—') + ' → ' + (a.transportMode ?? '—'), 60)
            );
        if (canon(a.wellDiscounts, opts) !== canon(b.wellDiscounts, opts))
            lines.push('Rabaty: zmienione');
        if (canon(a.visiblePrzejsciaTypes, opts) !== canon(b.visiblePrzejsciaTypes, opts))
            lines.push('Widoczne przejścia: zmienione');
        // Limit modalu: pierwsze 20 + ogon (ponytail: summary, nie diff-viewer).
        if (lines.length > 20)
            return lines.slice(0, 20).concat(['i ' + (lines.length - 20) + ' więcej…']);
        return lines;
    } catch (_e) {
        return [];
    }
}

/**
 * Linie diffu dla otwartego kontekstu (modal liczy sam — zgodny z checkRecovery).
 * @param {string} kind
 * @param {object} draft
 * @returns {string[]}
 */
function _draftDiffLinesForModal(kind, draft) {
    try {
        var cfg = _draftKindConfig[kind];
        if (!cfg || !draft) return [];
        var docId = (draft && draft.docId) || cfg.getDocId() || 'new';
        var cur = _draftCurrentSaved(kind, cfg, docId);
        if (!cur || cur.slim || !cur.payload) return [];
        return _draftDescribeDiff(kind, draft.payload, cur.payload, cur.isNew, { ignorePii: true });
    } catch (_e) {
        return [];
    }
}

/**
 * L2: zgłoszenie odmowy serwera raz per klucz+powód (pasek statusu już istnieje
 * dla problemów lokalnych; tu chodzi o kopię cross-device, więc tylko raz).
 * @param {string} key
 * @param {string} reason
 * @param {string} msg
 */
function _draftSyncNoteOnce(key, reason, msg) {
    var id = key + '|' + reason;
    if (_draftSyncNoted[id]) return;
    _draftSyncNoted[id] = true;
    _draftReportFailure(reason);
    _draftToast(msg, 'warning');
}

/**
 * L2: zapomina pending push dla klucza (odrzucenie draftu nie może go wskrzesić
 * na serwerze). Nie rusza meta — to robi draftSync.remove.
 * @param {string} key
 */
function _draftSyncForget(key) {
    try {
        if (_draftSyncTimers[key]) {
            clearTimeout(_draftSyncTimers[key]);
            _draftSyncTimers[key] = null;
        }
        delete _draftSyncPending[key];
        delete _draftSyncNoted[key + '|too_large'];
        delete _draftSyncNoted[key + '|limit'];
        delete _draftSyncNoted[key + '|forbidden'];
        delete _draftSyncNoted[key + '|conflict'];
        delete _draftSyncConflictShown[key];
        delete _draftSyncAttempt[key];
        delete _draftSyncHealTried[key];
        delete _draftSyncHealPending[key];
    } catch (_e) {}
}

/**
 * L2: harmonogram pushu kopii serwerowej. Zapis lokalny już się udał — ten krok
 * jest wyłącznie kopią, więc jego błąd nigdy nie zmienia stanu formularza.
 * @param {string} kind
 * @param {string} docId
 * @param {object} draft koperta z draftStore.buildDraft
 */
function _draftSyncSchedule(kind, docId, draft) {
    try {
        if (DRAFT_LOCAL_ONLY_KINDS[kind] || !_draftG('draftSync') || !draft || !draft.payload)
            return;
        var userId = _draftUserId();
        if (!userId) return;
        var key = window.draftStore.buildDraftKey(userId, kind, docId);
        if (!key) return;
        _draftSyncPending[key] = {
            kind: kind,
            docId: docId,
            payload: draft.payload,
            baseVersion: typeof draft.baseVersion === 'number' ? draft.baseVersion : null
        };
        if (_draftSyncTimers[key]) clearTimeout(_draftSyncTimers[key]);
        _draftSyncTimers[key] = setTimeout(function () {
            _draftSyncTimers[key] = null;
            _draftSyncRun(key, false);
        }, DRAFT_SYNC_DEBOUNCE_MS);
    } catch (_e) {}
}

/**
 * L2: kanoniczny JSON payloadu draftu (sortowanie kluczy); null przy błędzie.
 * Do self-heal używamy PORÓWNANIA ŚCISŁEGO, nie `_draftEquivalent` — komparator
 * recovery normalizuje domyślne, sortuje pozycje i wycina PII, więc mógłby uznać
 * za „równe" payloady różniące się realną treścią oferty (np. dopłatą studni).
 * Oba payloady są już po `buildDraft` (PII zdjęte), więc porównanie bajtów
 * kanonicznych nie gubi pól istotnych dla treści.
 * @param {*} payload
 * @returns {string|null}
 */
function _draftSyncCanonical(payload) {
    try {
        return window.draftStore.canonicalPayloadJson(payload) || null;
    } catch (_e) {
        return null;
    }
}

/**
 * L2: czy lokalna kopia nadal odpowiada próbie, której wynik właśnie wrócił.
 * Sprawdza tożsamość dokumentu (kind + docId) i dokładnie ten sam payload.
 * @param {string} key
 * @param {string} kind
 * @param {string} docId
 * @param {string} canon
 * @returns {boolean}
 */
function _draftSyncLocalDraftMatches(key, kind, docId, canon) {
    try {
        var loaded = window.draftStore.loadDraft(window.localStorage, key);
        if (!loaded || loaded.status !== 'ok' || !loaded.draft) return false;
        if (String(loaded.draft.kind) !== String(kind)) return false;
        if (String(loaded.draft.docId) !== String(docId)) return false;
        return _draftSyncCanonical(loaded.draft.payload) === canon;
    } catch (_e) {
        return false;
    }
}

/**
 * L2: czy próba pushu jest wciąż aktualna (nie ma nowszego zapisu w kolejce).
 * @param {string} key
 * @param {object} pending
 * @returns {boolean}
 */
function _draftSyncAttemptCurrent(key, pending) {
    if (!pending || typeof pending.attempt !== 'number') return false;
    if (_draftSyncAttempt[key] !== pending.attempt) return false;
    var queued = _draftSyncPending[key];
    if (!queued) return true;
    return _draftSyncCanonical(queued.payload) === _draftSyncCanonical(pending.payload);
}

/**
 * L2: ograniczony self-heal konfliktu. Meta dogania serwer TYLKO wtedy, gdy
 * serwer ma DOKŁADNIE ten sam payload, ten sam dokument i próba jest wciąż
 * aktualna. Żadna inna ścieżka nie rusza meta — różna treść zawsze zostaje
 * dla użytkownika (modal), nigdy nie jest nadpisywana.
 * @param {string} key
 * @param {object} pending
 * @returns {Promise<boolean>} true = meta dogoniła serwer, można ponowić push
 */
function _draftSyncTryHeal(key, pending) {
    var sync = _draftG('draftSync');
    var userId = _draftUserId();
    if (!sync || typeof sync.pull !== 'function' || !userId || !pending) {
        return Promise.resolve(false);
    }
    var kind = pending.kind;
    var docId = pending.docId;
    var canon = _draftSyncCanonical(pending.payload);
    if (!canon) return Promise.resolve(false);
    // Przed siecią: bez aktualnej próby i lokalnej kopii nie ma czego uzgadniać.
    if (!_draftSyncAttemptCurrent(key, pending)) return Promise.resolve(false);
    if (!_draftSyncLocalDraftMatches(key, kind, docId, canon)) return Promise.resolve(false);
    return sync
        .pull({
            storage: window.localStorage,
            userId: userId,
            kind: kind,
            docId: docId,
            persistMeta: false
        })
        .then(function (pulled) {
            if (!pulled || pulled.status !== 'ok' || !pulled.payload) return false;
            // Tożsamość i stan usunięcia: 404/`missing` nigdy nie jest „identyczną
            // kopią"; obcy kind/docId to nie nasz dokument.
            if (String(pulled.kind) !== String(kind)) return false;
            if (String(pulled.docId) !== String(docId)) return false;
            if (typeof pulled.version !== 'number' || pulled.version < 1) return false;
            // PORÓWNANIE ŚCISŁE — patrz komentarz _draftSyncCanonical.
            if (_draftSyncCanonical(pulled.payload) !== canon) return false;
            // Po pullu ponownie: nowszy zapis/pending unieważnia wynik pullu.
            if (!_draftSyncAttemptCurrent(key, pending)) return false;
            if (!_draftSyncLocalDraftMatches(key, kind, docId, canon)) return false;
            // Wymuszamy wersję serwera: to nadal CAS — treść jest identyczna,
            // więc żadna wersja nie jest nadpisywana.
            return (
                sync.saveMeta(
                    window.localStorage,
                    userId,
                    kind,
                    docId,
                    { version: pulled.version, updatedAt: pulled.updatedAt || null },
                    true
                ) === true
            );
        })
        .catch(function () {
            return false;
        });
}

/**
 * L2: wykonanie pushu. Jeden równoległy push na klucz; nowszy pending czeka.
 * @param {string} key
 * @param {boolean} keepalive wyjście z karty (limit 64 KB, jawnie pomijane wyżej)
 */
function _draftSyncRun(key, keepalive) {
    try {
        var sync = _draftG('draftSync');
        var pending = _draftSyncPending[key];
        if (!sync || !pending) return;
        if (DRAFT_LOCAL_ONLY_KINDS[pending.kind]) {
            delete _draftSyncPending[key];
            return;
        }
        // Niezapisana oferta nie ma tożsamości dokumentu (docId 'new') — kopia
        // serwerowa tylko generuje fałszywe konflikty CAS i nie jest nigdzie
        // pokazywana. Draft lokalny wystarcza.
        if (pending.docId === 'new') {
            delete _draftSyncPending[key];
            return;
        }
        if (_draftSyncTimers[key]) {
            clearTimeout(_draftSyncTimers[key]);
            _draftSyncTimers[key] = null;
        }
        // Self-heal w toku: nowy push czeka w kolejce, żeby nie zmienił wersji
        // serwera w trakcie porównania (wynik pullu byłby nieaktualny).
        if (_draftSyncHealPending[key]) return;
        if (_draftSyncInFlight[key]) return;
        delete _draftSyncPending[key];
        var userId = _draftUserId();
        if (!userId) return;
        // Token próby: self-heal po pullu może działać tylko na tej próbie,
        // której wynik dopiero co przyszedł — nie na stanie po nowszym zapisie.
        var attempt = (_draftSyncAttempt[key] || 0) + 1;
        _draftSyncAttempt[key] = attempt;
        pending.attempt = attempt;
        _draftSyncInFlight[key] = true;
        sync.push({
            storage: window.localStorage,
            userId: userId,
            kind: pending.kind,
            docId: pending.docId,
            payload: pending.payload,
            baseVersion: pending.baseVersion,
            keepalive: keepalive === true
        })
            .then(function (res) {
                _draftSyncFinish(key, pending, res);
            })
            .catch(function () {
                _draftSyncFinish(key, pending, { status: 'offline' });
            });
    } catch (_e) {}
}

/**
 * L2: reakcja na wynik pushu. `ok`/`offline`/`error` są ciche (kopia to
 * best-effort); konflikt i odmowy limitów są jawne.
 * @param {string} key
 * @param {object} pending
 * @param {object} res
 */
function _draftSyncFinish(key, pending, res) {
    try {
        delete _draftSyncInFlight[key];
        if (pending && DRAFT_LOCAL_ONLY_KINDS[pending.kind]) return;
        var status = res && res.status ? res.status : 'error';
        if (status === 'conflict') {
            // Jedna, ograniczona próba self-heal na klucz w sesji. Dogonienie meta
            // jest dozwolone tylko przy IDENTYCZNYM payloadzie i aktualnej próbie
            // (patrz _draftSyncTryHeal) — różna treść zawsze trafia do modala.
            if (
                typeof pending.attempt === 'number' &&
                !_draftSyncHealTried[key] &&
                !_draftSyncConflictShown[key]
            ) {
                _draftSyncHealTried[key] = true;
                _draftSyncHealPending[key] = true;
                _draftSyncTryHeal(key, pending)
                    .then(function (healed) {
                        delete _draftSyncHealPending[key];
                        if (healed) {
                            if (_draftSyncAttemptCurrent(key, pending) && !_draftSyncPending[key]) {
                                _draftSyncPending[key] = pending;
                            }
                            _draftSyncTail(key);
                            return;
                        }
                        _draftSyncReportConflict(key, pending, res);
                        _draftSyncTail(key);
                    })
                    .catch(function () {
                        delete _draftSyncHealPending[key];
                        _draftSyncReportConflict(key, pending, res);
                        _draftSyncTail(key);
                    });
                return;
            }
            _draftSyncReportConflict(key, pending, res);
        } else if (status === 'too_large') {
            _draftSyncNoteOnce(
                key,
                'too_large',
                'Kopia serwerowa pominięta: draft przekracza 256 KB. Praca jest zapisana lokalnie.'
            );
        } else if (status === 'limit') {
            _draftSyncNoteOnce(
                key,
                'limit',
                'Limit 50 draftów na serwerze — kopia wstrzymana. Usuń niepotrzebne drafty.'
            );
        } else if (status === 'forbidden') {
            _draftSyncNoteOnce(
                key,
                'forbidden',
                'Kopia serwerowa wstrzymana: sesja wygasła. Praca jest zapisana lokalnie.'
            );
        }
        _draftSyncTail(key);
    } catch (_e) {}
}

/**
 * L2: jawne zgłoszenie konfliktu — modal raz na klucz (latch), potem tylko nota.
 * @param {string} key
 * @param {object} pending
 * @param {object} res
 */
function _draftSyncReportConflict(key, pending, res) {
    if (_draftSyncConflictShown[key]) {
        _draftSyncNoteOnce(
            key,
            'conflict',
            'Kopia serwerowa wstrzymana — najpierw rozstrzygnij konflikt draftu.'
        );
        return;
    }
    _draftSyncConflictShown[key] = true;
    _draftShowSyncConflictModal(key, pending, res);
}

/**
 * L2: dogonienie stanu po zakończeniu obsługi pushu.
 * @param {string} key
 */
function _draftSyncTail(key) {
    if (_draftSyncPending[key]) _draftSyncRun(key, false);
}

/**
 * L2: modal konfliktu — trzy jawne wybory, żaden nie jest domyślny.
 * Auto-merge świadomie nie istnieje (bez historii wersji = cicha utrata danych).
 * @param {string} key
 * @param {object} pending
 * @param {object} res {serverVersion, serverUpdatedAt}
 */
function _draftShowSyncConflictModal(key, pending, res) {
    try {
        if (pending && DRAFT_LOCAL_ONLY_KINDS[pending.kind]) return;
        var sync = _draftG('draftSync');
        var showModalFn = _draftG('showModal');
        if (typeof showModal === 'function') showModalFn = showModal;
        if (!sync || typeof showModalFn !== 'function') return;
        var escapeHtml = _draftEscaper('escapeHtml');
        var escapeHtmlAttr = _draftEscaper('escapeHtmlAttr');
        var userId = _draftUserId();
        if (!userId) return;
        var when = '';
        try {
            if (res && res.serverUpdatedAt) {
                var dt = new Date(res.serverUpdatedAt);
                if (!isNaN(dt.getTime())) when = ' z ' + dt.toLocaleString('pl-PL');
            }
        } catch (_e0) {}
        // Brak znacznika (428) i nieaktualny znacznik (409) to różne przyczyny:
        // 428 = ta przeglądarka nie zna wersji, 409 = ktoś podniósł wersję.
        var missingTag = res && res.reason === 'precondition_required';
        var title = missingTag
            ? 'Brak znacznika wersji draftu'
            : 'Draft ma nowszą wersję na serwerze';
        var body = missingTag
            ? 'Ta przeglądarka nie ma zapisanego znacznika wersji kopii roboczej (' +
              _draftKindLabelShort(pending.kind) +
              '), a na serwerze istnieje kopia' +
              when +
              '. Nic nie zostało nadpisane — wybierz świadomie, którą kopię zachować.'
            : 'Ta sama kopia robocza (' +
              _draftKindLabelShort(pending.kind) +
              ') istnieje w wersji serwerowej' +
              when +
              '. Zmiana mogła powstać w innej karcie lub na innym urządzeniu.' +
              ' Wybierz świadomie, którą zachować — nic nie jest nadpisywane automatycznie.';
        var html =
            '<div class="modal">' +
            '<div class="modal-header"><h3 id="sok-draft-sync-title"><i data-lucide="alert-triangle" aria-hidden="true"></i> ' +
            escapeHtml(title) +
            '</h3><button type="button" class="btn-icon" data-draft-sync-act="close" aria-label="' +
            escapeHtmlAttr('Zamknij') +
            '"><i data-lucide="x" aria-hidden="true"></i></button></div>' +
            '<div class="text-muted fs-xs-muted">' +
            escapeHtml(body) +
            '</div>' +
            '<div class="modal-footer">' +
            '<button type="button" class="btn btn-primary btn-sm" data-draft-sync-act="server"><i data-lucide="server" aria-hidden="true"></i> ' +
            escapeHtml('Użyj serwera') +
            '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-draft-sync-act="local"><i data-lucide="monitor" aria-hidden="true"></i> ' +
            escapeHtml('Użyj lokalnego') +
            '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-draft-sync-act="both"><i data-lucide="copy" aria-hidden="true"></i> ' +
            escapeHtml('Zachowaj oba') +
            '</button>' +
            '</div>' +
            '</div>';
        var overlay = null;
        try {
            overlay = showModalFn({
                id: DRAFT_SYNC_MODAL_ID,
                titleId: 'sok-draft-sync-title',
                html: html,
                onClose: function () {
                    _draftHideSyncConflictModal();
                }
            });
        } catch (_e1) {
            return;
        }
        if (!overlay) return;
        overlay.addEventListener('click', function (ev) {
            var btn = null;
            try {
                btn =
                    ev.target && typeof ev.target.closest === 'function'
                        ? ev.target.closest('[data-draft-sync-act]')
                        : null;
            } catch (_e2) {}
            if (!btn) return;
            var act = btn.getAttribute('data-draft-sync-act');
            if (act === 'close') {
                _draftHideSyncConflictModal();
                return;
            }
            _draftSyncApplyChoice(act, userId, pending, res);
        });
        try {
            var lucideG = _draftG('lucide');
            if (typeof lucide !== 'undefined' && lucide.createIcons)
                lucide.createIcons({ root: overlay });
            else if (lucideG && lucideG.createIcons) lucideG.createIcons({ root: overlay });
        } catch (_e5) {}
    } catch (_e6) {}
}

/** Zamknięcie modala konfliktu (bez rzucania). */
function _draftHideSyncConflictModal() {
    try {
        if (typeof document === 'undefined') return;
        var overlay = document.getElementById(DRAFT_SYNC_MODAL_ID);
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    } catch (_e) {}
}

/**
 * L2: wykonanie wyboru z modala konfliktu.
 * - `server`: payload serwera wchodzi do formularza jako niezapisane zmiany,
 * - `local`: lokalny payload nadpisuje serwer (CAS na wersję serwera),
 * - `both`: lokalny ląduje pod `docId-konflikt-<ts>` (tylko localStorage).
 * @param {string} choice
 * @param {string} userId
 * @param {object} pending
 * @param {object} res
 */
function _draftSyncApplyChoice(choice, userId, pending, res) {
    if (pending && DRAFT_LOCAL_ONLY_KINDS[pending.kind]) return;
    var sync = _draftG('draftSync');
    if (!sync || !choice) return;
    var key = window.draftStore.buildDraftKey(userId, pending.kind, pending.docId);
    if (!key || _draftSyncInFlight[key]) return;
    var local = _draftSyncPending[key] || pending;
    _draftSyncInFlight[key] = true;
    var finish = function () {
        delete _draftSyncInFlight[key];
        delete _draftSyncConflictShown[key];
        delete _draftSyncNoted[key + '|conflict'];
        _draftHideSyncConflictModal();
    };
    sync.resolveConflict({
        choice: choice,
        storage: window.localStorage,
        draftStore: window.draftStore,
        userId: userId,
        kind: pending.kind,
        docId: pending.docId,
        payload: local.payload,
        baseVersion: local.baseVersion,
        serverVersion: res && typeof res.serverVersion === 'number' ? res.serverVersion : null
    })
        .then(function (out) {
            finish();
            var status = out && out.status ? out.status : 'error';
            if (out && out.conflictCopyKey)
                _draftToast(
                    'Kopia lokalna zachowana jako „' +
                        _draftKindLabelShort(pending.kind) +
                        ' (kopia konfliktu)"',
                    'info'
                );
            if (status === 'ok') {
                if (choice === 'local') {
                    _draftToast('Wersja lokalna wysłana na serwer', 'success');
                    if (_draftSyncPending[key] === local) delete _draftSyncPending[key];
                    _draftSyncTail(key);
                    return;
                }
                if (out && out.payload) {
                    _draftSyncForget(key);
                    _draftApply(pending.kind, { payload: out.payload });
                    // Formularz pokazuje teraz wersję serwera: lokalny draft musi
                    // dogonić ten stan, inaczej recovery zaproponuje starą kopię.
                    _draftScheduleSave();
                }
                return;
            }
            _draftToast('Nie udało się rozstrzygnąć konfliktu draftu — spróbuj ponownie', 'error');
        })
        .catch(function () {
            finish();
            _draftToast('Nie udało się rozstrzygnąć konfliktu draftu — spróbuj ponownie', 'error');
        });
}

/**
 * L2: odzysk z kopii serwerowej, gdy lokalnej nie ma (inne urządzenie).
 * Ten sam komparator co recovery lokalne — modal tylko dla realnej różnicy.
 * @param {string} kind
 * @param {object} cfg
 * @param {string} docId
 */
function _draftCheckServerRecovery(kind, cfg, docId) {
    try {
        if (DRAFT_LOCAL_ONLY_KINDS[kind]) return;
        var sync = _draftG('draftSync');
        if (!sync || typeof sync.pull !== 'function') return;
        var userId = _draftUserId();
        if (!userId) return;
        var cur = _draftCurrentSaved(kind, cfg, docId);
        if (!cur || cur.slim) return;
        sync.pull({ storage: window.localStorage, userId: userId, kind: kind, docId: docId })
            .then(function (res) {
                if (!res || res.status !== 'ok' || !res.payload) return;
                var same = _draftEquivalent(kind, res.payload, cur.payload, cur.isNew, {
                    ignorePii: true
                });
                if (same) {
                    // Martwy ghost serwerowy (równy SAVED) — usuń, żeby nie wracał.
                    sync.remove({
                        storage: window.localStorage,
                        userId: userId,
                        kind: kind,
                        docId: docId
                    });
                    return;
                }
                var live = null;
                try {
                    live = _draftCollectLive(kind);
                } catch (_eLive) {}
                if (
                    live &&
                    _draftEquivalent(kind, res.payload, live, cur.isNew, { ignorePii: true })
                )
                    return;
                _draftShowDraftModal(
                    kind,
                    {
                        v: 1,
                        kind: kind,
                        userId: userId,
                        docId: docId,
                        baseVersion: res.baseVersion,
                        updatedAt: res.updatedAt,
                        payload: res.payload,
                        _source: 'server',
                        _serverVersion: res.version
                    },
                    cur.savedDoc
                );
            })
            .catch(function () {});
    } catch (_e) {}
}

/**
 * Decyzja recovery dla wczytanego draftu: modal tylko gdy draft istnieje i NIE
 * jest równoważny SAVED (ten sam komparator co bramka zapisu — _draftEquivalent).
 * @param {string} kind
 * @param {object} cfg
 * @param {string} docId
 * @param {string} key
 * @param {object} draft
 */
function _draftRecoveryDecide(kind, cfg, docId, key, draft) {
    _draftHideDraftModal();
    var cur = _draftCurrentSaved(kind, cfg, docId);
    if (!cur || cur.slim) return;
    if (
        _draftEquivalent(kind, draft.payload, cur.payload, cur.isNew, {
            ignorePii: true
        })
    ) {
        // Martwy ghost (payload jak SAVED) — ciche sprzatniecie, bez modala.
        try {
            window.draftStore.removeDraft(window.localStorage, key);
            delete _draftLastWritten[key];
        } catch (_e4) {}
        return;
    }
    // Wariant (v): live po solverze deterministycznie różni się od serwera
    // (domyślne kinety/uszczelki, auto-dobór) — draft równy temu, co formularz
    // już pokazuje, nie ma nic do odzyskania. Modal tylko gdy draft różni się
    // ZARÓWNO od serwera, JAK i od live-at-entry.
    var livePayload = null;
    try {
        livePayload = _draftCollectLive(kind);
    } catch (_e3) {
        livePayload = null;
    }
    if (
        livePayload &&
        _draftEquivalent(kind, draft.payload, livePayload, cur.isNew, {
            ignorePii: true
        })
    )
        return;
    _draftLogRecoveryDiff(kind, draft.payload, cur.payload, cur.isNew);
    _draftShowDraftModal(kind, draft, cur.savedDoc);
}

/**
 * Sprawdza recovery dla rodzaju. Draft lokalny czyta synchronicznie; duże drafty
 * siedzą w IndexedDB, więc brak kopii lokalnej sprawdzamy asynchronicznie
 * (potem L2: kopia serwerowa). Modal pokazuje się tylko przy realnej różnicy.
 * @param {string} kind
 * @param {{loadedOffer?: object}} [options]
 */
function _draftCheckRecovery(kind, options) {
    try {
        _draftHideDraftModal();
        var cfg = _draftKindConfig[kind];
        if (!cfg) return;
        var userId = _draftUserId();
        if (!userId) return;
        var docId = cfg.getDocId() || 'new';
        var key = window.draftStore.buildDraftKey(userId, kind, docId);
        if (!key) return;
        if (kind === 'offer_studnie' && options && options.loadedOffer) {
            const cur = _draftCurrentSaved(kind, cfg, docId);
            _draftLoadedOffer =
                cur.savedDoc === options.loadedOffer && !cur.slim
                    ? { savedDoc: cur.savedDoc, payload: _draftCollectLive(kind) }
                    : null;
        }
        var loaded = window.draftStore.loadDraft(window.localStorage, key);
        if (loaded.status === 'ok' && loaded.draft) {
            _draftRecoveryDecide(kind, cfg, docId, key, loaded.draft);
            return;
        }
        var settled = false;
        var useLoaded = function (res) {
            if (settled) return;
            settled = true;
            if (res && res.status === 'ok' && res.draft) {
                try {
                    _draftRecoveryDecide(kind, cfg, docId, key, res.draft);
                } catch (_e5) {}
                return;
            }
            // L2: brak draftu lokalnego ≠ brak pracy. Kopia serwerowa może być
            // z innego urządzenia — sprawdzamy ją tym samym komparatorem.
            _draftCheckServerRecovery(kind, cfg, docId);
        };
        if (typeof window.draftStore.loadDraftAuto !== 'function') {
            useLoaded(null);
            return;
        }
        window.draftStore.loadDraftAuto(window.localStorage, key).then(useLoaded, function () {
            useLoaded(null);
        });
    } catch (_e2) {}
}

/**
 * Rejestruje rodzaj w module. Idempotentne. Sweep przy starcie, listenery globalnie raz.
 * @param {string} kind
 */
function _draftInitKind(kind) {
    if (!window.draftStore || !_draftKindConfig[kind]) return;
    if (_draftInitedKinds.indexOf(kind) === -1) _draftInitedKinds.push(kind);
    var userId = _draftUserId();
    if (userId) {
        try {
            window.draftStore.sweepDrafts(window.localStorage, userId);
        } catch (_e) {}
    }
    if (_draftListenersBound) return;
    _draftListenersBound = true;
    try {
        ['input', 'change', 'click'].forEach(function (evt) {
            document.addEventListener(evt, function () {
                _draftScheduleSave();
            });
        });
    } catch (_e2) {}
    try {
        window.addEventListener('pagehide', function () {
            _draftFlushAll('pagehide');
        });
        window.addEventListener('beforeunload', function () {
            _draftFlushAll('unload');
        });
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') _draftFlushAll('hidden');
        });
        // Multi-tab: last-write-wins + jeden toast (bez przeładowania formularza).
        window.addEventListener('storage', function (ev) {
            try {
                if (!ev || typeof ev.key !== 'string') return;
                if (ev.key.indexOf(window.draftStore.KEY_PREFIX) !== 0) return;
                if (ev.newValue === ev.oldValue) return;
                var now = Date.now();
                if (_draftLastTabToastAt[ev.key] && now - _draftLastTabToastAt[ev.key] < 5000)
                    return;
                _draftLastTabToastAt[ev.key] = now;
                _draftToast('Draft zmieniony w innej karcie', 'info');
            } catch (_e3) {}
        });
    } catch (_e4) {}
}

/**
 * Czy live różni się od SAVED dla któregokolwiek ZAREJESTROWANEGO rodzaju.
 * Read-only (nie zapisuje, nie toastuje) — źródło prawdy guarda SPA (P0.2).
 * Slim (lista bez pozycji) = brak decyzji. Brak initKind = false (rodzic SPA
 * nie rejestruje rodzajów, guard działa tam przez skan iframe).
 * @returns {boolean} true = są niezapisane zmiany
 */
function _draftHasUnsavedChanges() {
    if (_draftInitedKinds.length === 0) return false;
    for (var i = 0; i < _draftInitedKinds.length; i++) {
        var kind = _draftInitedKinds[i];
        var cfg = _draftKindConfig[kind];
        if (!cfg || typeof cfg.isActive !== 'function') continue;
        try {
            if (!cfg.isActive()) continue;
        } catch (_e) {
            continue;
        }
        var docId = null;
        try {
            docId = cfg.getDocId();
        } catch (_e2) {
            continue;
        }
        if (!docId) continue;
        var cur = _draftCurrentSaved(kind, cfg, docId);
        if (!cur || cur.slim || !cur.payload) continue;
        var live = null;
        try {
            live = _draftCollectLive(kind);
        } catch (_e3) {
            continue;
        }
        try {
            if (!_draftMatchesSaved(kind, live, cur)) {
                // Diagnostyka wiecznego brudu: co się różni (same nazwy, bez wartości).
                // Czyta to log save-unclean w sokDirty (__sokLastDirtyDetail).
                try {
                    var _desc =
                        typeof _draftDescribeDiff === 'function'
                            ? _draftDescribeDiff(kind, live, cur.payload, cur.isNew) || []
                            : [];
                    window.__sokLastDirtyDetail = {
                        kind: kind,
                        docId: String(docId),
                        desc: _desc.slice(0, 12)
                    };
                } catch (_eD) {}
                return true;
            }
        } catch (_e4) {}
    }
    return false;
}

/**
 * Pierwszy brudny kontekst do komunikatu guarda (P1.1). Read-only.
 * @returns {{kind: string, docId: string, number: string}|null}
 */
function _draftDescribeDirty() {
    if (_draftInitedKinds.length === 0) return null;
    for (var i = 0; i < _draftInitedKinds.length; i++) {
        var kind = _draftInitedKinds[i];
        var cfg = _draftKindConfig[kind];
        if (!cfg || typeof cfg.isActive !== 'function') continue;
        try {
            if (!cfg.isActive()) continue;
        } catch (_e) {
            continue;
        }
        var docId = null;
        try {
            docId = cfg.getDocId();
        } catch (_e2) {
            continue;
        }
        if (!docId) continue;
        var cur = _draftCurrentSaved(kind, cfg, docId);
        if (!cur || cur.slim || !cur.payload) continue;
        var live = null;
        try {
            live = _draftCollectLive(kind);
        } catch (_e3) {
            continue;
        }
        var dirty = false;
        try {
            dirty = !_draftMatchesSaved(kind, live, cur);
        } catch (_e4) {}
        if (!dirty) continue;
        var number = '';
        try {
            if (live && live.fields && live.fields.number) number = String(live.fields.number);
            else if (cur.savedDoc && cur.savedDoc.number) number = String(cur.savedDoc.number);
        } catch (_e5) {}
        return { kind: kind, docId: String(docId), number: number };
    }
    return null;
}

/**
 * Liczba pozycji live rodzaju (do bramki zapisywalności guarda).
 * Pusta oferta (0 pozycji) jest niezapisywalna w obu modułach.
 * @param {string} kind
 * @returns {number}
 */
function _draftLiveRowCount(kind) {
    var live = null;
    try {
        live = _draftCollectLive(kind);
    } catch (_e) {
        return 0;
    }
    if (!live) return 0;
    if (Array.isArray(live.wells)) return live.wells.length;
    if (Array.isArray(live.items)) return live.items.length;
    return 0;
}

window.draftAutosave = {
    DEBOUNCE_MS: DRAFT_AUTOSAVE_DEBOUNCE_MS,
    SAVE_RETRY_MS: DRAFT_SAVE_RETRY_MS,
    STATUS_ID: DRAFT_STATUS_ID,
    saveState: function () {
        return _draftSaveState;
    },
    MODAL_ID: DRAFT_MODAL_ID,
    initKind: _draftInitKind,
    scheduleSave: _draftScheduleSave,
    flushAll: _draftFlushAll,
    clearContext: _draftClearContext,
    clearDismissed: _draftClearDismissed,
    resetEmptyOfferBaseline: _draftResetEmptyOfferBaseline,
    checkRecovery: _draftCheckRecovery,
    resetWizardDirty: _draftResetWizardDirty,
    hideBanner: _draftHideBanner,
    hideModal: _draftHideDraftModal,
    showModal: _draftShowDraftModal,
    areEquivalent: _draftEquivalent,
    currentSaved: _draftCurrentSaved,
    collectLive: _draftCollectLive,
    hasUnsavedChanges: _draftHasUnsavedChanges,
    describeDirty: _draftDescribeDirty,
    liveRowCount: _draftLiveRowCount,
    currentUserId: _draftUserId,
    describeDiff: _draftDescribeDiff,
    SYNC_MODAL_ID: DRAFT_SYNC_MODAL_ID,
    SYNC_DEBOUNCE_MS: DRAFT_SYNC_DEBOUNCE_MS,
    syncSchedule: _draftSyncSchedule,
    syncRun: _draftSyncRun
};
