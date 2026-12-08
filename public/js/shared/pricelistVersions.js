// @ts-check
/* ===== WERSJE CENNIKÓW (F3, współdzielone osie cenników) ===== */
/* Modal „Zapisz jako wersję" + tabela wersji + badge „cennik vX" w ofertach. */
/* Zależności (globalne): authHeaders, escapeHtml/escapeHtmlAttr/escapeJsStr, */
/* showToast, showModal/closeModal z shared/modalCore.js, lucide. */

(function () {
    'use strict';

    var API = '/api/pricelist-versions';
    /** Cache etykiet per typ: id -> {version, seq, effectiveFrom}. */
    var labelCache = {};
    /** Id wersji obowiązującej per typ z BE (pin admina + data) — SSoT badge. */
    var activeIdsByType = {};
    /** Czy bieżący użytkownik widzi pełną listę (admin) per typ. */
    var canManage = {};
    /** Id raila — jeden na stronę; brak = strona bez sekcji cennika (kartoteka). */
    var DOCK_ID = 'pv-dock';
    var DOCK_BACKDROP_ID = 'pv-dock-backdrop';
    /** Stan raila: ostatnio wyświetlony typ. */
    var dockState = { type: null };
    /** Wybrana karta per typ — akcje w pasku działają na tym zaznaczeniu. */
    var selectedVersionId = {};
    /** Filtr listy per oś: true = karty ARCHIVED ukryte (stan pamięci, nie zapis). */
    var hideArchived = {};
    /** Ostatnio pobrane wersje per typ — źródło danych dla paska akcji. */
    var versionsByType = {};
    /** Zzwinięte grupy lat na osi wersji: `<typ>:<rok>` → true. */
    var collapsedYears = {};
    /** Tytuł osi w nagłówku prawej kolumny (studnie i PRECO dzielą stronę). */
    var HEADER_TITLES = {
        rury: 'Cennik Rur',
        studnie: 'Cennik elementów studni',
        preco: 'Cennik wkładek PRECO',
        lubricant: 'Cennik środka poślizgowego'
    };
    /** Oś opisana przez nagłówek — chroni przed spóźnionym fetch/fetchem innej osi. */
    var headerAxis = null;

    /** Fail-closed fallback: brak globalnego escapera nie może wstrzyknąć HTML. */
    function escRaw(s) {
        return String(s ?? '').replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function esc(s) {
        return typeof window.escapeHtml === 'function' ? window.escapeHtml(s) : escRaw(s);
    }

    function escAttr(s) {
        return typeof window.escapeHtmlAttr === 'function' ? window.escapeHtmlAttr(s) : escRaw(s);
    }

    /**
     * Etykieta wyświetlana: ręczna korekta (labelOverride) ma pierwszeństwo nad
     * etykietą pochodną. Kanoniczna etykieta zostaje w `version` (referencja).
     */
    function labelOf(v) {
        var manual = v && typeof v.labelOverride === 'string' ? v.labelOverride.trim() : '';
        return manual !== '' ? manual : (v && v.version) || '';
    }

    function toast(msg, type) {
        if (typeof window.showToast === 'function') window.showToast(msg, type || 'info');
    }

    /** appConfirm z natywnym fallbackiem (jedno miejsce, styl/dark-light z ui.js). */
    function pvConfirm(msg, opts) {
        if (typeof window.appConfirm === 'function') return window.appConfirm(msg, opts);
        if (typeof window.confirm === 'function') return Promise.resolve(window.confirm(msg));
        return Promise.resolve(true);
    }

    function icons(root) {
        if (window.lucide) window.lucide.createIcons(root ? { root: root } : undefined);
    }

    async function apiJson(url, opts) {
        var res = await fetch(url, opts);
        var body = null;
        try {
            body = await res.json();
        } catch (_e) {
            body = null;
        }
        if (!res.ok) {
            var err =
                /** @type {Error & { status?: number; code?: unknown; details?: unknown }} */ (
                    new Error((body && body.error) || 'Błąd HTTP ' + res.status)
                );
            err.status = res.status;
            err.code = body && body.code;
            // Import XLSX pokazuje błędy per komórka z `details`.
            err.details = body && body.details;
            throw err;
        }
        return body;
    }

    /**
     * Nazwa pliku z `Content-Disposition` odpowiedzi (serwer zna numer cennika),
     * z fallbackiem dla starszego BE — inaczej przeglądarka zapisze generyk.
     */
    function downloadNameFrom(res, fallback) {
        try {
            var cd =
                (res && res.headers && typeof res.headers.get === 'function'
                    ? res.headers.get('Content-Disposition')
                    : '') || '';
            var m = /filename="?([^";]+)"?/i.exec(cd);
            if (m && m[1]) return m[1];
        } catch (_e) {
            /* brak nagłówka → fallback */
        }
        return fallback;
    }

    function authed(method, data) {
        var headers = typeof window.authHeaders === 'function' ? window.authHeaders() : {};
        var opts = { method: method || 'GET', headers: headers };
        if (data !== undefined) {
            opts.headers = Object.assign({}, headers, { 'Content-Type': 'application/json' });
            opts.body = JSON.stringify(data);
        }
        return opts;
    }

    /** Etykiety wersji na oś czasu (bez cen) — działa też dla nie-admina. */
    async function fetchLabels(type, force) {
        if (!force && labelCache[type]) return labelCache[type];
        var json = await apiJson(API + '/labels?type=' + encodeURIComponent(type), authed('GET'));
        var map = {};
        (json.versions || []).forEach(function (v) {
            map[v.id] = v;
        });
        // BE wie, co realnie liczy ofertę (pin admina + data) — nie zgadujemy z seq.
        if (json.activeIds && Object.prototype.hasOwnProperty.call(json.activeIds, type)) {
            activeIdsByType[type] = json.activeIds[type] || null;
        }
        labelCache[type] = map;
        return map;
    }

    /** Etykiety wersji po id (bez filtra statusu — też archiwalne);
     *  dopisuje do cache per id. */
    async function fetchLabelsByIds(type, ids) {
        var json = await apiJson(
            API +
                '/labels?type=' +
                encodeURIComponent(type) +
                '&ids=' +
                encodeURIComponent(ids.join(',')),
            authed('GET')
        );
        var map = labelCache[type] || (labelCache[type] = {});
        (json.versions || []).forEach(function (v) {
            map[v.id] = v;
        });
        return map;
    }

    /** Pełna lista wersji (tylko admin; 403 → fallback do etykiet). */
    async function fetchFullList(type) {
        try {
            var json = await apiJson(API + '?type=' + encodeURIComponent(type), authed('GET'));
            canManage[type] = true;
            if (json && json.activeOverrides) activeOverrideIds = json.activeOverrides;
            return applyActiveOverride(type, json.versions || []);
        } catch (e) {
            if (e && e.status === 403) {
                canManage[type] = false;
                var labels = await fetchLabels(type, true);
                return Object.keys(labels).map(function (id) {
                    return labels[id];
                });
            }
            throw e;
        }
    }

    /** Ręcznie ustawiony obowiązujący cennik per oś (id albo null). */
    var activeOverrideIds = {};

    /**
     * Ręczny wybór zmienia stan kafelków: wskazana wersja = ACTIVE,
     * dotychczasowa „najnowsza z daty" = ARCHIVED (nie jest już w użyciu).
     */
    function applyActiveOverride(type, list) {
        var pinned = activeOverrideIds[type];
        if (!pinned) return list;
        var exists = list.some(function (v) {
            return v.id === pinned;
        });
        if (!exists) return list;
        return list.map(function (v) {
            if (v.id === pinned) return Object.assign({}, v, { state: 'ACTIVE', pinned: true });
            if (stateOf(v) === 'ACTIVE') return Object.assign({}, v, { state: 'ARCHIVED' });
            return v;
        });
    }

    /* ===== BADGE „cennik vX" ===== */

    /** Placeholder badge; hydrateBadges() uzupełnia labelkę + tooltip.
     *  Dopisek typu (· Studnie/Rury/Preco) TYLKO na poziomie wyświetlania —
     *  labelki wersji w DB (PricelistVersion.version) niemutowalne.
     *  compact: sam tekst wersji, bez dopisku typu (tooltip zachowuje typ). */
    function badgeHtml(versionId, type, compact) {
        if (!versionId) return '';
        var typeAttr = type ? ' data-pv-type="' + escAttr(type) + '"' : '';
        return (
            '<span class="pv-offer-badge badge-info" data-pv-id="' +
            escAttr(versionId) +
            '"' +
            typeAttr +
            (compact ? ' data-pv-compact="1"' : '') +
            ' title="Wersja cennika…">Cennik…</span>'
        );
    }

    /** Placeholder badge aktywnej wersji per typ (gdy wiersz nie niesie
     *  versionId, np. lista kartoteki); hydrateActiveBadges() uzupełnia.
     *  Bez fetchy per karta — 1× fetchLabels per typ (cache). */
    function activeBadgeHtml(type, compact) {
        return (
            '<span class="pv-offer-badge badge-info" data-pv-active="' +
            escAttr(type) +
            '"' +
            (compact ? ' data-pv-compact="1"' : '') +
            ' title="Aktywny cennik…">Cennik…</span>'
        );
    }

    /** Aktywna = wskazana przez BE (`activeIds`, pin admina) albo najnowszy
     *  effectiveFrom spośród APPROVED z /labels.
     *  SSoT osi czasu: resolver BE wybiera max effectiveFrom, nie max seq
     *  (backdated approve może mieć wyższy seq i starszą datę). */
    function pickActiveLabel(labels, type) {
        var pinned = type ? activeIdsByType[type] : null;
        if (pinned && labels && labels[pinned]) return labels[pinned];
        var best = null;
        Object.keys(labels || {}).forEach(function (id) {
            var v = labels[id];
            if (!best || (v.effectiveFrom || '') > (best.effectiveFrom || '')) best = v;
        });
        return best;
    }

    /** Maluje pojedynczy badge: „cennik {version} · {Typ}" + tooltip z typem.
     *  data-pv-compact="1" → sam tekst wersji (bez dopisku typu). */
    function paintVersionBadge(el, v, type) {
        var label = typeLabel(type || (v && v.type) || '');
        var isCompact = el.getAttribute('data-pv-compact') === '1';
        if (!v) {
            el.textContent = 'Cennik legacy';
            el.setAttribute(
                'title',
                'Oferta sprzed wersjonowania (legacy)' + (label ? ' • Typ: ' + label : '')
            );
            return;
        }
        el.textContent = 'Cennik ' + labelOf(v) + (!isCompact && label ? ' · ' + label : '');
        var local = '';
        try {
            local = new Date(v.effectiveFrom).toLocaleString();
        } catch (_e2) {
            local = v.effectiveFrom;
        }
        el.setAttribute(
            'title',
            'Wersja ' +
                labelOf(v) +
                (v.labelOverride ? ' (kanoniczna: ' + v.version + ')' : '') +
                ' (seq ' +
                v.seq +
                ')' +
                (label ? ' • Typ: ' + label : '') +
                ' • obowiązuje od: ' +
                local +
                ' • UTC: ' +
                v.effectiveFrom
        );
    }

    /** Grupuje spany per typ (data-pv-* albo fallback) — 1 fetch per typ. */
    function groupSpotsByType(spots, attr, fallbackType) {
        var byType = {};
        spots.forEach(function (el) {
            var t = el.getAttribute(attr) || fallbackType || 'rury';
            (byType[t] = byType[t] || []).push(el);
        });
        return byType;
    }

    /** Uzupełnia badge w danym kontenerze (labelka + tooltip effectiveFrom).
     *  Typ per badge z data-pv-type, fallback: parametr type albo v.type. */
    async function hydrateBadges(root, type) {
        var scope = root || document;
        var spots = scope.querySelectorAll ? scope.querySelectorAll('span[data-pv-id]') : [];
        if (spots.length === 0) return;
        var byType = groupSpotsByType(spots, 'data-pv-type', type);
        await Promise.all(
            Object.keys(byType).map(async function (t) {
                var labels;
                try {
                    labels = await fetchLabels(t);
                } catch (_e) {
                    return;
                }
                // Pieczątka archiwalna nie ma w cache /labels (tylko
                // ACTIVE/BACKDATE) — dopytaj batch ?ids= raz per typ.
                var missing = [];
                byType[t].forEach(function (el) {
                    var id = el.getAttribute('data-pv-id');
                    if (id && !labels[id] && missing.indexOf(id) === -1) missing.push(id);
                });
                if (missing.length > 0) {
                    try {
                        labels = await fetchLabelsByIds(t, missing);
                    } catch (_e2) {
                        /* cisza — nieznane id spadnie do legacy */
                    }
                }
                byType[t].forEach(function (el) {
                    paintVersionBadge(el, labels[el.getAttribute('data-pv-id')], t);
                });
            })
        );
    }

    /** Uzupełnia badge aktywnych wersji (data-pv-active); pusty typ → muted. */
    async function hydrateActiveBadges(root) {
        var scope = root || document;
        var spots = scope.querySelectorAll ? scope.querySelectorAll('span[data-pv-active]') : [];
        if (spots.length === 0) return;
        var byType = groupSpotsByType(spots, 'data-pv-active', null);
        await Promise.all(
            Object.keys(byType).map(async function (t) {
                var labels;
                try {
                    labels = await fetchLabels(t);
                } catch (_e) {
                    return;
                }
                var active = pickActiveLabel(labels, t);
                var label = typeLabel(t);
                byType[t].forEach(function (el) {
                    if (!active) {
                        el.className = 'text-muted';
                        el.textContent = 'brak aktywnego cennika';
                        el.setAttribute('title', 'Brak aktywnego cennika (' + label + ')');
                        return;
                    }
                    paintVersionBadge(el, active, t);
                    // Fallback dla ofert bez pieczątki: widać, że to bieżący
                    // cennik, nie wersja z oferty.
                    el.textContent += ' (bieżący)';
                    el.setAttribute(
                        'title',
                        el.getAttribute('title') +
                            ' • Oferta bez pieczątki — pokazano bieżący aktywny cennik'
                    );
                });
            })
        );
    }

    /* ===== MODAL: ZAPISZ JAKO WERSJĘ + TABELA ===== */

    /** Prefiks etykiety per oś (S=studnie, R=rury, P=preco) — SSoT BE lifecycle.versionLabel. */
    var TYPE_PREFIX = { rury: 'R', studnie: 'S', preco: 'P', lubricant: 'L' };

    /** Podgląd labelki: {Prefiks}v{seq}-{RRRRMMDD} z daty (lokalnej lub ISO). */
    function versionLabel(type, seq, dateValue) {
        var prefix = TYPE_PREFIX[type] || '';
        var d = new Date(dateValue);
        if (Number.isNaN(d.getTime())) return prefix + 'v' + seq;
        var y = d.getFullYear();
        var m = String(d.getMonth() + 1).padStart(2, '0');
        var day = String(d.getDate()).padStart(2, '0');
        return prefix + 'v' + seq + '-' + y + m + day;
    }

    /** Etykiety stanów (BE `state`, wyliczany z `effectiveFrom`) — SSoT UI.
     *  4 stany widoczne dla admina: Obowiązuje / Do wdrożenia / W przygotowaniu /
     *  Historyczny. `APPROVED` to surowy status zapisany (nie stan) — tylko fallback. */
    var STATUS_LABELS = {
        ACTIVE: 'Obowiązuje',
        SCHEDULED: 'Do wdrożenia',
        DRAFT: 'W przygotowaniu',
        ARCHIVED: 'Historyczny',
        APPROVED: 'Zatwierdzona'
    };

    /** Statusy sprzed migracji 20261021000000 (bazy bez migracji) — tylko odczyt.
     *  Po migracji w bazie ich nie ma (ACTIVE/SCHEDULED/ARCHIVED/BACKDATE → APPROVED,
     *  BACKDATE_REQUESTED → DRAFT). */
    var LEGACY_STATUS_LABELS = {
        BACKDATE: 'Obowiązuje (korekta)',
        BACKDATE_REQUESTED: 'Szkic (korekta)'
    };

    /** Stan z API (`state`) z fallbackiem na raw status (starsze odpowiedzi). */
    function stateOf(v) {
        return (v && (v.state || v.status)) || '';
    }

    function displayStatus(v) {
        var state = stateOf(v);
        return STATUS_LABELS[state] || LEGACY_STATUS_LABELS[state] || state;
    }

    function canPublish(state) {
        return state === 'DRAFT';
    }

    function canDelete(state) {
        return isDeletable(state);
    }

    /** Kody kolizji daty (BE): PERIOD_OVERLAP (activate) i EFFECTIVE_COLLISION
     *  (backdate) oznaczają to samo — zajęty effectiveFrom. Jeden komunikat. */
    function dateConflictMessage(err) {
        if (err && (err.code === 'PERIOD_OVERLAP' || err.code === 'EFFECTIVE_COLLISION')) {
            return (
                'Kolizja daty obowiązywania: ' +
                (err.message || '') +
                ' Użyj innej daty albo ścieżki wstecznej (backdate).'
            );
        }
        if (err && err.code === 'LOCK_BUSY') {
            return 'Zapis w toku, spróbuj ponownie za chwilę.';
        }
        return null;
    }

    function friendlyError(prefix, err) {
        var mapped = dateConflictMessage(err);
        return prefix + ': ' + (mapped || (err && err.message) || 'nieznany błąd');
    }

    /** true gdy effectiveFrom jest w przeszłości (korekta wsteczna). */
    function isPastDate(iso) {
        if (!iso) return false;
        var t = Date.parse(iso);
        if (Number.isNaN(t)) return false;
        return t < Date.now() - 60000;
    }

    /**
     * Kontrola przed publikacją (advisory, read-only). Fail-soft: brak kontroli
     * nie blokuje publikacji — walidacja krytycznych warunków jest w tx (BE).
     */
    async function fetchChecks(id) {
        try {
            var json = await apiJson(API + '/' + encodeURIComponent(id) + '/checks', authed('GET'));
            return json || null;
        } catch (_e) {
            return null;
        }
    }

    /**
     * Publikacja: kanoniczny POST /:id/approve (aliasy publish/activate/backdate są
     * deprecated). checksCheckedAt przekazujemy, żeby BE mógł odpowiedzieć
     * checksStale=true (200, ostrzeżenie) gdy wersja zmieniła się po kontroli.
     */
    /**
     * Publikacja: `noteOrOpts` = nota (stary wariant) albo { note, effectiveFrom }.
     * effectiveFrom = data, od której wersja obowiązuje (datetime-local → UTC ISO).
     */
    async function approveVersion(id, noteOrOpts) {
        var opts = noteOrOpts && typeof noteOrOpts === 'object' ? noteOrOpts : { note: noteOrOpts };
        var checks = await fetchChecks(id);
        var body = {};
        if (checks && checks.checkedAt) body.checksCheckedAt = checks.checkedAt;
        if (opts.note && String(opts.note).trim()) body.note = opts.note;
        if (opts.effectiveFrom) body.effectiveFrom = opts.effectiveFrom;
        return apiJson(API + '/' + encodeURIComponent(id) + '/approve', authed('POST', body));
    }

    /** Ikony Lucide inline SVG — badge statusu wersji cennika. */
    var STATUS_ICONS = {
        ACTIVE: '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
        SCHEDULED:
            '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
        BACKDATE_REQUESTED:
            '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/></svg>',
        BACKDATE:
            '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
        DRAFT: '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.17 6.83a2.83 2.83 0 0 0-4-4L3.5 16.5 2 22l5.5-1.5Z"/><path d="m15 5 4 4"/></svg>',
        APPROVED:
            '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
        ARCHIVED:
            '<svg class="badge-status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>'
    };

    function statusBadge(status) {
        // Stany wyliczane: ACTIVE zielony, SCHEDULED niebieski, DRAFT/ARCHIVED szare.
        // BACKDATE_REQUESTED (legacy) bursztyn — czeka na decyzję.
        var label = STATUS_LABELS[status] || LEGACY_STATUS_LABELS[status] || status;
        var icon = STATUS_ICONS[status] || '';
        var iconHtml = icon
            ? '<span style="display:inline-flex;align-items:center;gap:3px">' +
              icon +
              esc(label) +
              '</span>'
            : esc(label);
        if (status === 'ACTIVE')
            return (
                '<span class="badge-ok text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Obowiązuje — wybrana przez resolver dla nowych ofert">' +
                iconHtml +
                '</span>'
            );
        if (status === 'SCHEDULED')
            return (
                '<span class="badge-info text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Zatwierdzona, wejdzie w życie w dacie Obowiązuje od">' +
                iconHtml +
                '</span>'
            );
        if (status === 'BACKDATE_REQUESTED')
            return (
                '<span class="badge-warn text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Szkic z datą wsteczną — wymaga uzasadnienia (korekta wsteczna)">' +
                iconHtml +
                '</span>'
            );
        if (status === 'BACKDATE')
            return (
                '<span class="badge-muted text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Zatwierdzona korekta historyczna (tylko odczyt)">' +
                iconHtml +
                '</span>'
            );
        if (status === 'DRAFT')
            return (
                '<span class="badge-muted text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Wersja robocza — opublikuj, aby weszła na oś czasu">' +
                iconHtml +
                '</span>'
            );
        if (status === 'ARCHIVED')
            return (
                '<span class="badge-muted text-nowrap" style="display:inline-flex;align-items:center;gap:4px" title="Poprzednia obowiązująca w archiwum (tylko odczyt)">' +
                iconHtml +
                '</span>'
            );
        return (
            '<span class="text-muted" style="display:inline-flex;align-items:center;gap:4px">' +
            iconHtml +
            '</span>'
        );
    }

    /** Nazwa typu cennika wielką literą do tytułu panelu. */
    function typeLabel(type) {
        if (type === 'studnie') return 'Studnie';
        if (type === 'rury') return 'Rury';
        if (type === 'preco') return 'Preco';
        return type;
    }

    /** Hash huba cenników (#/cennik) dla osi — tam edycja cennika jest realna. */
    function cennikEditorHash(type) {
        if (type === 'rury') return '#/cennik?tab=rury&panel=versions';
        if (type === 'preco') return '#/cennik?tab=preco&panel=versions';
        if (type === 'lubricant') return '#/cennik?tab=lubricant&panel=versions';
        return '#/cennik?tab=studnie&panel=versions';
    }

    /**
     * „Edytuj”: szkic → normalny edytor szkicu; opublikowana → edycja w miejscu.
     * Ostrzeżenie mówi wprost, co zmienia zapis (ceny tej wersji, historia ofert bez zmian).
     * Jedno źródło dla kafelka w sekcji wersji i w pasku trybu edycji.
     */
    async function openVersionOrDraft(type) {
        var v = selectedVersion(type);
        if (v) return startVersionEdit(type, v);
        // Pasek trybu działa też bez otwartego panelu (brak zaznaczenia) —
        // celuje dokładnie w to, co kafelek w panelu: szkic, a bez szkicu ACTIVE.
        var json = await fetchSummary();
        var data = (json && json.types && json.types[type]) || {};
        var target = data.draft || data.active;
        if (!target) {
            toast('Brak wersji do edycji — najpierw zapisz cennik', 'warning');
            return;
        }
        return startVersionEdit(type, target);
    }

    /** Właściwa akcja kafelka „Edytuj" dla konkretnej wersji. */
    function startVersionEdit(type, v) {
        if (isEditableStatus(stateOf(v))) {
            openEditorFor(type, labelOf(v));
            return;
        }
        var state = stateOf(v);
        var kind =
            state === 'ACTIVE'
                ? 'obowiązującą'
                : state === 'SCHEDULED'
                  ? 'zaplanowaną'
                  : 'historyczną';
        var effect =
            state === 'ACTIVE'
                ? 'Nowe oferty policzą się z nowych cen od razu.'
                : 'Wpłynie na podgląd, eksport i przyszłe użycie tej wersji.';
        pvConfirm(
            'Edytujesz opublikowaną wersję ' +
                labelOf(v) +
                ' (' +
                kind +
                '). Zapis podmieni jej ceny w miejscu — ' +
                effect +
                ' Istniejące oferty zachowają swoje ceny (mają własne pieczątki). Kontynuować?',
            {
                title: 'Edycja wersji ' + labelOf(v),
                okText: 'Edytuj wersję',
                type: 'warning'
            }
        ).then(function (ok) {
            if (ok) openVersionEditor(type, v);
        });
    }

    /**
     * Zamyka panel wersji i wchodzi w edycję szkicu: grid czyta DRAFT i zapisuje
     * do niego (nie do LIVE). Toast leci w oknie rodzica, bo iframe modułu może
     * zostać przeładowany przy zmianie Rury ↔ Studnie.
     */
    function openEditorFor(type, label, created) {
        var msg =
            (created ? 'Utworzono szkic ' : 'Edytujesz szkic ') +
            (label || '') +
            ' — „Zapisz" trafia do szkicu, LIVE bez zmian';
        // Podgląd wersji nie może zasłaniać edytora, do którego właśnie wchodzimy.
        closeEditorPreview(type);
        // #/cennik: edycja w miejscu — bez zmiany hasha SPA na #/rury / #/studnie.
        if (isCennikHost()) {
            if (type === 'preco' && typeof window.selectCennikTab === 'function') {
                window.selectCennikTab('preco');
            }
            setEditing(type, true);
            if (type !== 'lubricant') reloadEditorGrid(type);
            syncEditor(type);
            refreshTable(type, canManage[type] === true).catch(function () {
                /* lista odświeży się przy następnym otwarciu */
            });
            renderStatusStrip('pv-dock-status', type).catch(function () {
                /* pasek jest dodatkiem */
            });
            toast(msg, 'info');
            return;
        }
        /** @type {any} */
        var host = window;
        try {
            if (window.parent && window.parent !== window) host = window.parent;
        } catch (_e) {
            host = window;
        }
        // Moduł oferty (studnie/rury) jest tylko podglądem cennika obowiązującego —
        // edycja działa w hubie #/cennik, więc „Edytuj” prowadzi tam.
        var hash = cennikEditorHash(type);
        var current = '';
        try {
            current = host.location.hash;
        } catch (_e2) {
            current = '';
        }
        if (current === hash) {
            // Ten sam widok → router nie dostanie hashchange, zakładkę przełączamy lokalnie.
            if (type === 'preco' && typeof window.selectCennikTab === 'function') {
                window.selectCennikTab('preco');
            }
        } else {
            try {
                host.location.hash = hash;
            } catch (_e3) {
                /* brak dostępu do rodzica — zostaje bieżący widok */
            }
        }
        var notify = typeof host.showToast === 'function' ? host.showToast : window.showToast;
        if (typeof notify === 'function')
            notify(
                'Otwieram edytor cennika w #/cennik — tam zapis trafia do wybranego szkicu lub wersji',
                'info'
            );
    }

    /** Data obowiązywania: czytelny zapis lokalny; ISO (UTC) zostaje w tooltipie. */
    function fmtEff(iso) {
        var local = iso;
        try {
            local = new Date(iso).toLocaleString();
        } catch (_e) {
            /* zostaw ISO */
        }
        return '<span title="' + escAttr(iso) + '">' + esc(local) + '</span>';
    }

    /** Komórka użycia: ile ofert/zamówień albo wersji studni trzyma pieczątkę. */
    function usedByCell(v) {
        if (typeof v.usedBy !== 'number') return '<span class="text-muted">—</span>';
        if (v.usedBy === 0) return '<span class="text-muted">0</span>';
        var kind = v.usedByKind === 'studnieVersions' ? 'wersji studni' : 'ofert/zamówień';
        return (
            '<span title="Tyle ' +
            kind +
            ' trzyma pieczątkę tej wersji — zmiana/aktywacja ich nie ruszy (snapshot w ofercie)">' +
            '<strong>' +
            esc(String(v.usedBy)) +
            '</strong></span>'
        );
    }

    /**
     * Usunąć można wersję, która nie jest obowiązująca i nic jej nie używa:
     * szkic, zaplanowana oraz historyczna (ofert zero).
     */
    function isDeletable(state) {
        return state === 'DRAFT' || state === 'SCHEDULED' || state === 'ARCHIVED';
    }

    /** Statusy z edytowalną treścią i notą (jak EDITABLE_STATUSES w BE). */
    function isEditableStatus(state) {
        return state === 'DRAFT';
    }

    /** Notatki wersji; edycja idzie przez akcję „Notatki” w pasku nad listą. */
    function noteCell(v) {
        return (
            '<span class="pv-note-cell"><span class="pv-note-text">' +
            esc(v.note || '—') +
            '</span></span>'
        );
    }

    /** Powód blokady „Usuń" (null = wolno): PRECO z referencjami, obowiązująca, użycie. */
    function deleteReason(v) {
        var state = stateOf(v);
        if (v.usedByKind === 'studnieVersions' && typeof v.usedBy === 'number' && v.usedBy > 0) {
            return 'Używana przez ' + v.usedBy + ' wersji studni';
        }
        if (state === 'DRAFT') return null;
        if (state === 'ACTIVE') return 'Wersja obowiązująca — najpierw ustaw inną jako aktywną';
        // SCHEDULED i ARCHIVED: usuwalne tylko bez pieczątek ofert/zamówień.
        if (typeof v.usedBy !== 'number') return 'Brak danych o użyciu — nieusuwalna';
        if (v.usedBy > 0) return 'Używana przez ' + v.usedBy + ' ofert/zamówień';
        return null;
    }

    /** Rok podkategorii: effectiveFrom, fallback data utworzenia. */
    function yearOf(v) {
        var m = /^(\d{4})/.exec(String(v.effectiveFrom || v.createdAt || ''));
        return m ? m[1] : 'Bez daty';
    }

    /** Podkategorie rok → wersje (najnowszy rok pierwszy, „Bez daty” na końcu). */
    function groupByYear(versions) {
        var groups = {};
        var order = [];
        versions.forEach(function (v) {
            var year = yearOf(v);
            if (!groups[year]) {
                groups[year] = [];
                order.push(year);
            }
            groups[year].push(v);
        });
        order.sort(function (a, b) {
            if (a === 'Bez daty') return 1;
            if (b === 'Bez daty') return -1;
            return Number(b) - Number(a);
        });
        return order.map(function (year) {
            return { year: year, versions: groups[year] };
        });
    }

    /** Zaznaczenie: trzymaj wybór użytkownika, inaczej domyślnie wersja obowiązująca. */
    function resolveSelection(type, versions) {
        var id = selectedVersionId[type];
        /** @type {any} */
        var hit = null;
        versions.forEach(function (v) {
            if (v.id === id) hit = v;
        });
        if (!hit) {
            versions.forEach(function (v) {
                if (!hit && stateOf(v) === 'ACTIVE') hit = v;
            });
        }
        selectedVersionId[type] = hit ? hit.id : null;
        return selectedVersionId[type];
    }

    function selectedVersion(type) {
        var list = versionsByType[type] || [];
        var id = selectedVersionId[type];
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) return list[i];
        }
        return null;
    }

    /* ===== Nagłówek prawej kolumny: nazwa osi + numer cennika ===== */

    function syncHeaderTitle(type) {
        var title = document.getElementById('pv-title-text');
        if (title && HEADER_TITLES[type]) title.textContent = HEADER_TITLES[type];
    }

    function syncHeaderVersion(text) {
        var badge = document.getElementById('pv-title-version');
        if (!badge) return;
        badge.textContent = text || '';
        badge.hidden = !text;
    }

    function setLubricantMainPage(type) {
        var page = /** @type {HTMLElement|null} */ (document.getElementById('pv-lubricant-page'));
        if (!page) return;
        var isLubricant = type === 'lubricant';
        page.hidden = !isLubricant;
        document.body.classList.toggle('pv-lubricant-active', isLubricant);
        var section = document.getElementById('section-pricelist');
        if (section) section.classList.toggle('pv-lubricant-active', isLubricant);
        var grid = /** @type {HTMLElement|null} */ (
            document.getElementById('pricelist-body') ||
                document.getElementById('studnie-pricelist-body')
        );
        if (grid) grid.hidden = isLubricant;
        var search =
            document.getElementById('pricelist-search') ||
            document.getElementById('studnie-pricelist-search');
        var searchBox = /** @type {HTMLElement|null} */ (
            search && search.closest ? search.closest('.search-box') : null
        );
        if (searchBox) searchBox.hidden = isLubricant;
        if (isLubricant) {
            if (!page.firstElementChild) page.innerHTML = lubricantEditorPageHtml();
            icons(page);
        }
        headerAxis = type;
        syncHeaderTitle(type);
    }

    /** Etykieta wersji obowiązującej osi ('' = brak listy w pamięci). */
    function activeVersionLabel(type) {
        var act = null;
        (versionsByType[type] || []).forEach(function (v) {
            if (!act && stateOf(v) === 'ACTIVE') act = v;
        });
        return act ? labelOf(act) : '';
    }

    /** Nagłówek wg zakładki studni: Wkładki to osobna oś PRECO. */
    function syncHeaderForTab(type) {
        headerAxis = type;
        syncHeaderTitle(type);
        // Siatka pokazuje wersję — numer w nagłówku należy do niej, nie do ACTIVE.
        if (versionAxis()) return;
        if (versionsByType[type]) {
            syncHeaderVersion(activeVersionLabel(type));
            return;
        }
        syncHeaderVersion('');
        fetchFullList(type)
            .then(function (list) {
                versionsByType[type] = list;
                if (headerAxis === type) syncHeaderVersion(activeVersionLabel(type));
            })
            .catch(function () {
                /* brak listy = zostaje sam tytuł */
            });
    }

    /** Wróć do edycji: przywraca dane siatki i nagłówek osi. */
    function closeEditorPreview(type) {
        if (type) restoreGrid(type);
    }

    /** Klik w kartę: zaznaczenie + ta wersja w prawdziwej siatce edytora. */
    function openSelectedPreview(type) {
        var v = selectedVersion(type);
        if (!v) return;
        if (type === 'studnie' && isEditing(type) && !previewReturn[type]) {
            var mode = versionEditMode(type);
            previewReturn[type] = {
                rows: GRID_STATE[type].read(),
                mode: mode,
                version: mode
                    ? (versionsByType[type] || []).find(function (item) {
                          return item.id === mode.id;
                      }) || v
                    : null,
                header: document.getElementById('pv-title-version')?.textContent || ''
            };
        }
        // Podgląd zapisanej wersji chwilowo zawiesza edycję roboczej siatki.
        if (versionEditMode(type)) {
            clearVersionEdit();
            setEditing(type, false);
        }
        showVersionInGrid(type, v);
    }

    /* ===== Wersja w siatce edytora (ta sama tabela, tylko odczyt) ===== */

    /** Odczyt danych osi z window (bez literału `window.X =` — gate kolizji globali). */
    function readAxisData(name) {
        return window[name];
    }

    /** Zapis danych osi: setter z globals.js, inaczej zwykłe przypisanie. */
    function writeAxisData(name, rows) {
        var desc = Object.getOwnPropertyDescriptor(window, name);
        if (desc && typeof desc.set === 'function') {
            desc.set(rows);
            return;
        }
        window[name] = rows;
    }

    var lubricantConfig = null;
    var availableSealTypes = [];

    function sortLubricantRates(rates) {
        return rates
            .map(function (rate, index) {
                var parts = rate.dn.split('/').map(Number);
                return { rate: rate, index: index, firstDn: parts[0], secondDn: parts[1] || 0 };
            })
            .sort(function (left, right) {
                return (
                    left.firstDn - right.firstDn ||
                    left.secondDn - right.secondDn ||
                    left.index - right.index
                );
            })
            .map(function (entry) {
                return entry.rate;
            });
    }

    function normalizeLubricantDn(value) {
        var dn = String(value || '').trim();
        if (!/^\d+(?:\/\d+)?$/.test(dn)) {
            throw new Error('Podaj średnicę jako liczbę lub zakres, np. 200 albo 600/900.');
        }
        return dn
            .split('/')
            .map(function (part) {
                return String(Number(part));
            })
            .join('/');
    }

    function normalizeLubricantConfig(config) {
        var source = config && typeof config === 'object' ? config : {};
        var configuredTypes = source.qualifyingSealTypes || {};
        return {
            packageKg: Number(source.packageKg) || 5,
            pricePerKg: Number(source.pricePerKg) || 0,
            productIndex: String(source.productIndex || 'Y-S-ADHP'),
            rates: sortLubricantRates(
                Array.isArray(source.rates)
                    ? source.rates.map(function (rate) {
                          return {
                              dn: String(rate.dn || ''),
                              kgPerConnection: Number(rate.kgPerConnection) || 0
                          };
                      })
                    : []
            ),
            qualifyingSealTypes: Object.fromEntries(
                availableSealTypes.map(function (id) {
                    return [id, configuredTypes[id] !== false];
                })
            )
        };
    }

    function lubricantEditorContentHtml() {
        return (
            '<div id="pv-lubricant-editor" class="pv-lubricant-editor" aria-live="polite">Ładowanie konfiguracji…</div>' +
            '<div class="pv-lubricant-editor-actions pv-lubricant-page__actions pv-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-pv-lubricant-edit>Edytuj konfigurację</button>' +
            '</div>' +
            '<p id="pv-lubricant-status" class="pv-lubricant-page__status text-muted" role="status" aria-live="polite"></p>'
        );
    }

    function lubricantEditorHtml() {
        return (
            '<details class="pv-dock__section" open>' +
            '<summary><h4 class="pv-section">Konfiguracja środka poślizgowego</h4></summary>' +
            '<div class="pv-dock__section-body">' +
            lubricantEditorContentHtml() +
            '</div></details>'
        );
    }

    function lubricantEditorPageHtml() {
        return (
            '<article class="pv-lubricant-page__card">' +
            '<header class="pv-lubricant-page__intro">' +
            '<h3>Parametry środka poślizgowego</h3>' +
            '<p class="text-muted">Stawka, zużycie i uszczelki uwzględniane w kalkulacji.</p>' +
            '</header>' +
            '<div class="pv-lubricant-page__body">' +
            '<div class="pv-lubricant-page__fields">' +
            lubricantEditorContentHtml() +
            '</div>' +
            '</div></article>'
        );
    }

    function formatLubricantRate(value) {
        return Number(value).toLocaleString('pl-PL', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatLubricantInputRate(value) {
        return Number(value).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            useGrouping: false
        });
    }

    function renderLubricantEditor() {
        var root = document.getElementById('pv-lubricant-editor');
        if (!root || !lubricantConfig) return;
        var editable = isEditing('lubricant');
        var sortedRates = sortLubricantRates(lubricantConfig.rates).map(function (rate, index) {
            var rateId = 'pv-lubricant-rate-' + index;
            var rateName = 'DN ' + esc(rate.dn);
            var rateLabel = editable
                ? '<label class="pv-lubricant-rate__dn" for="' +
                  rateId +
                  '">' +
                  rateName +
                  '</label>'
                : '<span class="pv-lubricant-rate__dn">' + rateName + '</span>';
            var rateField = editable
                ? '<input class="form-input form-input-sm" type="number" min="0.01" step="0.01" required data-pv-lubricant-rate="' +
                  index +
                  '" id="' +
                  rateId +
                  '" value="' +
                  escAttr(formatLubricantInputRate(rate.kgPerConnection)) +
                  '">'
                : '<output class="pv-lubricant-rate__display" title="Dokładna wartość: ' +
                  escAttr(rate.kgPerConnection) +
                  ' kg" aria-label="Dokładna wartość: ' +
                  escAttr(rate.kgPerConnection) +
                  ' kg">' +
                  esc(formatLubricantRate(rate.kgPerConnection)) +
                  '</output>';
            var removeRate = editable
                ? '<button type="button" class="btn btn-secondary btn-sm pv-lubricant-rate__remove" data-pv-lubricant-rate-remove="' +
                  index +
                  '" aria-label="Usuń DN ' +
                  escAttr(rate.dn) +
                  '">Usuń</button>'
                : '';
            return {
                dn: rate.dn,
                html:
                    '<div class="pv-lubricant-rate" role="group" aria-label="' +
                    escAttr('DN ' + rate.dn) +
                    '">' +
                    rateLabel +
                    '<span class="pv-lubricant-rate__value">' +
                    rateField +
                    '<span>kg</span></span>' +
                    removeRate +
                    '</div>'
            };
        });
        var circularRates = sortedRates
            .filter(function (rate) {
                return rate.dn.indexOf('/') === -1;
            })
            .map(function (rate) {
                return rate.html;
            })
            .join('');
        var ovalRates = sortedRates
            .filter(function (rate) {
                return rate.dn.indexOf('/') !== -1;
            })
            .map(function (rate) {
                return rate.html;
            })
            .join('');
        var eligibleSealTypes = availableSealTypes.filter(function (id) {
            return String(id).toLowerCase() !== 'brak';
        });
        var sealTypes = eligibleSealTypes.length
            ? eligibleSealTypes
                  .map(function (id, index) {
                      var checked = lubricantConfig.qualifyingSealTypes[id] !== false;
                      return (
                          '<label class="pv-lubricant-seal" for="pv-lubricant-seal-' +
                          index +
                          '">' +
                          '<input type="checkbox" id="pv-lubricant-seal-' +
                          index +
                          '" data-pv-lubricant-seal="' +
                          escAttr(id) +
                          '"' +
                          (checked ? ' checked' : '') +
                          (editable ? '' : ' disabled') +
                          '><span>' +
                          esc(id) +
                          '</span></label>'
                      );
                  })
                  .join('')
            : '<p class="text-muted pv-lubricant-empty">Brak kwalifikujących typów uszczelek w aktywnym cenniku studni.</p>';
        root.innerHTML =
            '<div class="pv-lubricant-summary">' +
            '<label class="pv-lubricant-metric" for="pv-lubricant-product-index"><span class="pv-lubricant-metric__label">Indeks produktu</span>' +
            (editable
                ? '<input class="form-input" id="pv-lubricant-product-index" data-pv-lubricant-product-index type="text" maxlength="64" required value="' +
                  escAttr(lubricantConfig.productIndex) +
                  '">'
                : '<strong class="pv-lubricant-metric__value">' +
                  esc(lubricantConfig.productIndex) +
                  '</strong>') +
            '</label><label class="pv-lubricant-metric" for="pv-lubricant-price-per-kg"><span class="pv-lubricant-metric__label">Stawka za kilogram</span><span class="pv-lubricant-price-field"><input class="form-input" id="pv-lubricant-price-per-kg" type="number" min="0" step="0.01" required value="' +
            escAttr(lubricantConfig.pricePerKg) +
            '"' +
            (editable ? '' : ' disabled') +
            '><span>PLN / kg</span></span></label>' +
            '<div class="pv-lubricant-metric"><span class="pv-lubricant-metric__label">Wielkość opakowania</span><strong class="pv-lubricant-metric__value">5 kg</strong><span class="pv-lubricant-metric__hint">stała wielkość wiadra</span></div></div>' +
            '<section class="pv-lubricant-group" aria-labelledby="pv-lubricant-rates-title"><div class="pv-lubricant-group__heading"><div><h4 id="pv-lubricant-rates-title">Zużycie na połączenie</h4><p class="text-muted">Wartości w kilogramach są podane z dokładnością do dwóch miejsc po przecinku.</p></div><span class="pv-lubricant-count">' +
            lubricantConfig.rates.length +
            ' stawek DN</span></div><div class="pv-lubricant-rate-set"><h5>Średnice okrągłe</h5><div class="pv-lubricant-rates pv-lubricant-rates--round">' +
            circularRates +
            '</div></div>' +
            (ovalRates
                ? '<div class="pv-lubricant-rate-set"><h5>Średnice jajowe</h5><div class="pv-lubricant-rates pv-lubricant-rates--oval">' +
                  ovalRates +
                  '</div></div>'
                : '') +
            (editable
                ? '<div class="pv-lubricant-add-rate"><div class="pv-lubricant-add-rate__heading"><h5>Dodaj średnicę</h5><p class="text-muted">Podaj DN i zużycie na jedno połączenie.</p></div>' +
                  '<label class="pv-lubricant-add-rate__field" for="pv-lubricant-new-dn"><span>Średnica DN</span><input class="form-input form-input-sm" id="pv-lubricant-new-dn" type="text" inputmode="numeric" placeholder="np. 250 lub 600/900" maxlength="12"></label>' +
                  '<label class="pv-lubricant-add-rate__field" for="pv-lubricant-new-rate"><span>Zużycie na połączenie</span><span class="pv-lubricant-add-rate__input"><input class="form-input form-input-sm" id="pv-lubricant-new-rate" type="number" min="0.01" step="0.01" placeholder="np. 0,08"><span>kg</span></span></label>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-pv-lubricant-rate-add>Dodaj średnicę</button></div>'
                : '') +
            '</section><section class="pv-lubricant-group" aria-labelledby="pv-lubricant-seals-title"><div class="pv-lubricant-group__heading"><div><h4 id="pv-lubricant-seals-title">Uwzględniane typy uszczelek</h4><p class="text-muted">Wybierz rodzaje uszczelek objęte kalkulacją.</p></div></div><div class="pv-lubricant-seals">' +
            sealTypes +
            '</div></section>';
        var save = /** @type {HTMLButtonElement|null} */ (
            document.querySelector('[data-pv-lubricant-save]')
        );
        var edit = /** @type {HTMLButtonElement|null} */ (
            document.querySelector('[data-pv-lubricant-edit]')
        );
        if (edit) {
            edit.hidden = editable;
            edit.disabled = canManage.lubricant !== true;
        }
        if (save) {
            save.hidden = !editable;
            save.disabled = !editable;
            save.textContent = 'Zapisz';
            save.title = editable
                ? 'Zapisz zmiany w cenniku środka poślizgowego'
                : 'Najpierw wejdź w edycję cennika';
        }
    }

    function collectLubricantRates() {
        if (!lubricantConfig) throw new Error('Najpierw wczytaj konfigurację środka poślizgowego.');
        var rates = sortLubricantRates(lubricantConfig.rates).map(function (rate, index) {
            var input = document.querySelector('[data-pv-lubricant-rate="' + index + '"]');
            var kgPerConnection = Number(input && input.value);
            if (!Number.isFinite(kgPerConnection) || kgPerConnection <= 0) {
                throw new Error('Podaj poprawne zużycie dla DN ' + rate.dn + '.');
            }
            return { dn: rate.dn, kgPerConnection: kgPerConnection };
        });
        return rates;
    }

    function collectLubricantConfig() {
        if (!lubricantConfig) throw new Error('Najpierw wczytaj konfigurację środka poślizgowego.');
        var pricePerKg = Number(document.getElementById('pv-lubricant-price-per-kg')?.value);
        if (!Number.isFinite(pricePerKg) || pricePerKg < 0)
            throw new Error('Podaj poprawną cenę za kg.');
        var productIndex = String(
            document.querySelector('[data-pv-lubricant-product-index]')?.value || ''
        ).trim();
        if (!productIndex || productIndex.length > 64)
            throw new Error('Podaj indeks produktu (maksymalnie 64 znaki).');
        var rates = collectLubricantRates();
        var qualifyingSealTypes = {};
        document.querySelectorAll('[data-pv-lubricant-seal]').forEach(function (input) {
            qualifyingSealTypes[input.getAttribute('data-pv-lubricant-seal')] = input.checked;
        });
        return {
            packageKg: 5,
            pricePerKg: pricePerKg,
            productIndex: productIndex,
            rates: sortLubricantRates(rates),
            qualifyingSealTypes: qualifyingSealTypes
        };
    }

    function setLubricantStatus(message) {
        var status = document.getElementById('pv-lubricant-status');
        if (status) status.textContent = message;
    }

    function addLubricantRate() {
        var dnInput = /** @type {HTMLInputElement|null} */ (
            document.getElementById('pv-lubricant-new-dn')
        );
        var rateInput = /** @type {HTMLInputElement|null} */ (
            document.getElementById('pv-lubricant-new-rate')
        );
        var dn = normalizeLubricantDn(dnInput && dnInput.value);
        var kgPerConnection = Number(rateInput && rateInput.value);
        if (!Number.isFinite(kgPerConnection) || kgPerConnection <= 0) {
            throw new Error('Podaj dodatnie zużycie dla nowej średnicy.');
        }
        var rates = collectLubricantRates();
        if (
            rates.some(function (rate) {
                return rate.dn === dn;
            })
        ) {
            throw new Error('DN ' + dn + ' jest już na liście.');
        }
        lubricantConfig = Object.assign({}, lubricantConfig, {
            rates: sortLubricantRates(rates.concat([{ dn: dn, kgPerConnection: kgPerConnection }]))
        });
        renderLubricantEditor();
        setLubricantStatus('Dodano DN ' + dn + '. Zapisz cennik, aby utrwalić zmianę.');
    }

    function deleteLubricantRate(button) {
        var rateIndex = Number(button.getAttribute('data-pv-lubricant-rate-remove'));
        var rates = collectLubricantRates();
        if (rates.length <= 1) {
            throw new Error('Cennik musi zawierać co najmniej jedną średnicę.');
        }
        var removedRate = rates[rateIndex];
        if (!removedRate) throw new Error('Nie znaleziono wybranej średnicy.');
        lubricantConfig = Object.assign({}, lubricantConfig, {
            rates: rates.filter(function (_, index) {
                return index !== rateIndex;
            })
        });
        renderLubricantEditor();
        setLubricantStatus(
            'Usunięto DN ' + removedRate.dn + '. Zapisz cennik, aby utrwalić zmianę.'
        );
    }

    async function loadLubricantEditor() {
        var root = document.getElementById('pv-lubricant-editor');
        if (!root) return;
        root.textContent = 'Ładowanie konfiguracji…';
        try {
            var response = await fetch('/api/lubricant-pricing', {
                headers: typeof window.authHeaders === 'function' ? window.authHeaders() : {},
                cache: 'no-store'
            });
            var payload = await response.json();
            if (!response.ok) throw new Error(payload.error || 'Nie udało się pobrać cennika.');
            availableSealTypes = Array.isArray(payload.availableSealTypes)
                ? payload.availableSealTypes.map(String)
                : [];
            lubricantConfig = normalizeLubricantConfig(payload.data);
            renderLubricantEditor();
        } catch (error) {
            root.textContent =
                error instanceof Error ? error.message : 'Błąd ładowania konfiguracji.';
        }
    }

    async function saveLubricantEditor(button) {
        var status = document.getElementById('pv-lubricant-status');
        button.disabled = true;
        if (status) status.textContent = '';
        try {
            var config = collectLubricantConfig();
            var headers =
                typeof window.pricelistVersions?.draftHeaders === 'function'
                    ? await window.pricelistVersions.draftHeaders('lubricant')
                    : {};
            var auth = typeof window.authHeaders === 'function' ? window.authHeaders() : {};
            var response = await fetch('/api/lubricant-pricing', {
                method: 'PUT',
                headers: Object.assign({}, auth, headers, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({ data: config })
            });
            var payload = await response.json();
            if (!response.ok)
                throw new Error(payload.error || 'Nie udało się zapisać konfiguracji.');
            lubricantConfig = config;
            if (typeof window.pricelistVersions?.noteVersionSaved === 'function') {
                await window.pricelistVersions.noteVersionSaved('lubricant', payload);
            }
            if (status) status.textContent = 'Konfiguracja zapisana.';
            await afterVersionChange('lubricant');
            renderLubricantEditor();
        } catch (error) {
            if (status)
                status.textContent = error instanceof Error ? error.message : 'Błąd zapisu.';
            button.disabled = false;
        }
    }

    /** Odczyt/zapis danych siatki per oś + funkcja renderu (te same co edycja). */
    var GRID_STATE = {
        rury: {
            read: function () {
                return readAxisData('products');
            },
            write: function (rows) {
                writeAxisData('products', rows);
            },
            render: 'renderPriceList'
        },
        studnie: {
            read: function () {
                return readAxisData('studnieProducts');
            },
            write: function (rows) {
                writeAxisData('studnieProducts', rows);
            },
            render: 'renderStudniePriceList'
        },
        preco: {
            read: function () {
                return readAxisData('precoPricing');
            },
            write: function (rows) {
                writeAxisData('precoPricing', rows);
            },
            render: 'renderPrecoPriceList'
        },
        lubricant: {
            read: function () {
                if (!lubricantConfig) {
                    throw new Error('Najpierw wczytaj konfigurację środka poślizgowego.');
                }
                return isEditing('lubricant')
                    ? collectLubricantConfig()
                    : normalizeLubricantConfig(lubricantConfig);
            },
            write: function (config) {
                lubricantConfig = normalizeLubricantConfig(config);
            },
            render: renderLubricantEditor
        }
    };

    /** Snapshot danych siatki — powrót nie gubi niezapisanych zmian. */
    var gridSnapshot = {};
    /** Robocza siatka zachowana na czas podglądu zapisanej wersji. */
    var previewReturn = {};
    var gridLoadGeneration = 0;

    /**
     * Tryb edycji OPUBLIKOWANEJ wersji („Edytuj” na kafelku active/historycznej):
     * zapis idzie do tej wersji, nie do szkicu. null = brak trybu.
     */
    var versionEdit = null;

    function versionEditMode(type) {
        return versionEdit && versionEdit.type === type ? versionEdit : null;
    }

    /** Po zapisie wersji serwer zwraca nowy sha — bez tego drugi zapis = 409. */
    async function noteVersionSaved(type, json, rows) {
        var mode = versionEditMode(type);
        var returning = previewReturn[type];
        if (returning?.mode?.id === json?.versionId && json?.sha256) {
            previewReturn[type] = {
                ...returning,
                mode: { ...returning.mode, sha256: json.sha256 },
                rows: rows || returning.rows
            };
            return Boolean(rows);
        }
        if (returning && !returning.mode && json?.target === 'draft') {
            previewReturn[type] = { ...returning, rows: rows || returning.rows };
            return Boolean(rows);
        }
        if (
            type === 'studnie' &&
            rows &&
            !mode &&
            json?.target === 'draft' &&
            isEditing(type) &&
            gridSnapshot[type]
        ) {
            // Import do szkicu także otwiera pasek z powrotem do widoku bazowego.
            gridSnapshot[type] = rows;
        }
        if (!mode || !json || json.versionId !== mode.id || !json.sha256) return;
        var savedMode = { ...mode, sha256: json.sha256 };
        versionEdit = savedMode;
        if (type !== 'studnie' || !rows) return;

        // Widok bazowy pokazuje szkic, jeśli istnieje. Bez szkicu przy wyjściu
        // z edycji obowiązującej wersji przywracamy jej właśnie zapisane wiersze.
        var summary = await fetchSummary();
        var base = summary?.types?.[type];
        if (versionEdit === savedMode && base?.active?.id === mode.id && !base.draft) {
            gridSnapshot[type] = rows;
        }
    }

    function clearVersionEdit() {
        versionEdit = null;
    }

    /** Przywraca dane osi bez renderu — gdy siatka należy do innej zakładki. */
    function restoreGridDataOnly(type) {
        var cfg = GRID_STATE[type];
        if (!cfg || !Object.prototype.hasOwnProperty.call(gridSnapshot, type)) return;
        cfg.write(gridSnapshot[type]);
        delete gridSnapshot[type];
    }

    /** Zamyka podgląd wersji na pozostałych osiach (PRECO i studnie dzielą kontener). */
    function restoreOtherAxes(type) {
        Object.keys(GRID_STATE).forEach(function (axis) {
            if (axis !== type) restoreGridDataOnly(axis);
        });
    }

    function versionBar(type) {
        var grid = document.getElementById(EDITOR_GRID[type] || '');
        if (!grid) return null;
        var bar = document.getElementById('pv-version-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'pv-version-bar';
            bar.className = 'pv-version-bar';
            grid.parentNode.insertBefore(bar, grid);
        }
        return bar;
    }

    /** Pasek kontekstu nad siatką: która wersja, tryb i wyjście. */
    function showVersionBar(type, v, editing) {
        var bar = versionBar(type);
        if (!bar) return;
        bar.setAttribute('data-axis', type);
        var label =
            '<span class="pv-version-bar__label">' +
            '<span class="pv-version-bar__title">' +
            (editing ? 'Edycja wersji <strong>' : 'Wersja <strong>') +
            esc(labelOf(v)) +
            '</strong></span>' +
            statusBadge(stateOf(v)) +
            '<span class="pv-version-bar__hint">' +
            (editing ? '— zapis podmienia ceny tej wersji' : '— tylko odczyt') +
            '</span>' +
            '</span>';
        bar.innerHTML =
            label +
            '<button type="button" class="btn btn-secondary btn-sm" id="pv-version-bar-back" title="' +
            escAttr(
                editing
                    ? 'Wyjdź z edycji wersji i wróć do danych cennika na żywo'
                    : 'Wróć do edycji cennika na żywo'
            ) +
            '"><i data-lucide="pencil"></i> ' +
            (editing ? 'Zakończ edycję' : 'Wróć do edycji') +
            '</button>';
        bar.hidden = false;
        icons(bar);
        var back = bar.querySelector('#pv-version-bar-back');
        if (back) {
            back.addEventListener('click', function () {
                if (editing) exitVersionEdit(type);
                else restoreGrid(type);
            });
        }
    }

    /** Wyjście z edycji wersji: dane live wracają ze snapshotu, tryb znika. */
    function exitVersionEdit(type) {
        clearVersionEdit();
        setEditing(type, false);
        restoreGrid(type);
        syncEditor(type);
        toast('Zakończono edycję wersji', 'info');
    }

    /** Otwiera OPUBLIKOWANĄ wersję do edycji w miejscu (po ostrzeżeniu w UI). */
    async function openVersionEditor(type, v) {
        if (!document.getElementById(EDITOR_GRID[type] || '')) return;
        if (type === 'lubricant' && !lubricantConfig) {
            await loadLubricantEditor();
            if (!lubricantConfig) {
                toast('Nie udało się wczytać konfiguracji środka poślizgowego.', 'error');
                return;
            }
        }
        if (type === 'preco' && typeof window.selectCennikTab === 'function') {
            var activeTab = document.querySelector('.cennik-tab.active');
            if (!activeTab || activeTab.getAttribute('data-tab') !== 'preco') {
                window.selectCennikTab('preco');
            }
        }
        if (!(await showVersionInGrid(type, v))) return;
        if (!Object.prototype.hasOwnProperty.call(gridSnapshot, type)) return;
        versionEdit = { type: type, id: v.id, sha256: v.sha256 || '', label: labelOf(v) };
        setEditing(type, true);
        applyEditorLock(type);
        showVersionBar(type, v, true);
        applyEditorLock(type);
        syncHeaderVersion(labelOf(v));
        syncEditor(type);
        toast('Edytujesz wersję ' + labelOf(v) + ' — zapis zmienia jej ceny', 'warning');
    }

    /** Odczyt konkretnej wersji: ten sam plik i parser co import XLSX. */
    async function readVersionRows(type, id) {
        if (type === 'lubricant') {
            var xlsxResponse = await fetch(API + '/' + encodeURIComponent(id) + '/export', {
                headers: typeof authHeaders === 'function' ? authHeaders() : {},
                cache: 'no-store'
            });
            if (!xlsxResponse.ok) throw new Error('HTTP ' + xlsxResponse.status);
            if (typeof window.ensureXlsx !== 'function')
                throw new Error('Odczyt konfiguracji XLSX nie jest dostępny.');
            var xlsx = await window.ensureXlsx();
            var lubricantWorkbook = xlsx.read(new Uint8Array(await xlsxResponse.arrayBuffer()), {
                type: 'array'
            });
            var sheet = lubricantWorkbook.Sheets['Środek poślizgowy'];
            if (!sheet) throw new Error('Brak konfiguracji w wersji.');
            var rows = xlsx.utils.sheet_to_json(sheet, { defval: '' });
            if (rows.length !== 1) throw new Error('Wersja nie zawiera jednej konfiguracji.');
            return window.pricelistXlsx.parseLubricantConfig(rows[0]);
        }
        var res = await fetch(API + '/' + encodeURIComponent(id) + '/export', {
            headers: typeof authHeaders === 'function' ? authHeaders() : {},
            cache: 'no-store'
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        if (type === 'studnie') {
            var pehdRateHeader = res.headers?.get('X-Pricelist-Pehd-Price-M2');
            var pehdRate = pehdRateHeader === null ? null : Number(pehdRateHeader);
            _studniePehdPricePerM2 = Number.isFinite(pehdRate) ? pehdRate : null;
            _pehdRateWasManuallyEdited = false;
        }
        var buffer = await res.arrayBuffer();
        if (typeof window.ensureXlsx === 'function') await window.ensureXlsx();
        var workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
        var parsed = window.pricelistXlsx.parseWorkbookToJson(XLSX, workbook, {
            firstSheetOnly: type === 'rury',
            includePreco: type !== 'rury'
        });
        if (type === 'rury') {
            return window.pricelistXlsx.normalizeRows(parsed.rows, window.ruryImportOptions([]));
        }
        var split = window.pricelistXlsx.splitStudnieImport(parsed);
        if (type === 'preco') return split.precoDataMap || {};
        return window.pricelistXlsx.normalizeRows(split.products, window.studnieImportOptions([]));
    }

    /**
     * Wersja cennika → dane osi (kształt LIVE z /rows, bez XLSX i bez modala).
     * @param {string} type
     * @param {string} id
     * @returns {Promise<{rows?: any[], precoMap?: Record<string, any>, label?: string|null, pehdPricePerM2?: number|null}>}
     */
    async function fetchOfferVersionData(type, id) {
        var res = await fetch(API + '/' + encodeURIComponent(id) + '/rows', {
            headers: typeof authHeaders === 'function' ? authHeaders() : {}
        });
        if (!res.ok) {
            var failure = await res.json().catch(function () {
                return null;
            });
            throw new Error((failure && failure.error) || 'HTTP ' + res.status);
        }
        var payload = await res.json();
        var sheets = payload.sheets || {};
        var label = (payload.version && payload.version.version) || null;
        var pehdPricePerM2 =
            type === 'studnie' && typeof payload.version?.pehdPricePerM2 === 'number'
                ? payload.version.pehdPricePerM2
                : null;
        var precoMap = {};
        if (type !== 'rury' && window.pricelistXlsx && window.pricelistXlsx.precoSheetsToMap) {
            precoMap = window.pricelistXlsx.precoSheetsToMap(sheets);
        }
        if (type === 'preco') return { precoMap: precoMap, label: label };
        var raw = [];
        Object.keys(sheets).forEach(function (name) {
            if (name.indexOf('PRECO_') === 0) return;
            raw = raw.concat(sheets[name] || []);
        });
        var opts = type === 'rury' ? window.ruryImportOptions([]) : window.studnieImportOptions([]);
        return {
            rows: window.pricelistXlsx.normalizeRows(raw, opts),
            precoMap: precoMap,
            label: label,
            pehdPricePerM2: pehdPricePerM2
        };
    }

    /* ===== Cennik oferty (pieczątka) ===== */
    /* Oferta odtwarza własny cennik: dane osi pochodzą z wersji pieczątki,
     * nie z ACTIVE. Brak pieczątki / błąd = ACTIVE (z ostrzeżeniem w module). */
    var offerStamps = { rury: null, studnie: null, preco: null };
    var offerStampLabels = { rury: null, studnie: null, preco: null };

    function setOfferStamp(type, id, label) {
        if (!type || !Object.prototype.hasOwnProperty.call(offerStamps, type)) return;
        offerStamps[type] = id || null;
        offerStampLabels[type] = id ? label || offerStampLabels[type] || null : null;
    }

    function offerStamp(type) {
        return Object.prototype.hasOwnProperty.call(offerStamps, type) ? offerStamps[type] : null;
    }

    function offerStampLabel(type) {
        return offerStampLabels[type] || null;
    }

    /**
     * Podstawia cennik wersji pieczątki do danych osi. Studnie niosą też PRECO
     * (eksport wersji studni dokleja PRECO obowiązującą w jej dacie).
     * @param {'rury'|'studnie'|'preco'} type
     * @param {string} versionId
     * @returns {Promise<boolean>} true = dane osi pochodzą z wersji
     */
    async function applyOfferPricelist(type, versionId) {
        if (!versionId) {
            setOfferStamp(type, null);
            return false;
        }
        var generation = gridLoadGeneration;
        var data = await fetchOfferVersionData(type, versionId);
        if (type === 'studnie' && (generation !== gridLoadGeneration || versionAxis() === type)) {
            return false;
        }
        if (type === 'rury') {
            GRID_STATE.rury.write(data.rows || []);
        } else if (type === 'preco') {
            GRID_STATE.preco.write(data.precoMap || {});
        } else {
            GRID_STATE.studnie.write(data.rows || []);
            _studniePehdPricePerM2 = data.pehdPricePerM2;
            _pehdRateWasManuallyEdited = false;
            if (data.precoMap && Object.keys(data.precoMap).length > 0) {
                GRID_STATE.preco.write(data.precoMap);
            }
        }
        setOfferStamp(type, versionId, data.label);
        return true;
    }

    /** Pokazuje wersję w siatce edytora (bez modala i bez osobnej tabeli). */
    async function showVersionInGrid(type, v) {
        var cfg = GRID_STATE[type];
        if (!cfg || !document.getElementById(EDITOR_GRID[type] || '')) return;
        var generation = ++gridLoadGeneration;
        // PRECO dzieli kontener ze studniami — najpierw przełącz widoczną zakładkę.
        if (type === 'preco' && typeof window.selectCennikTab === 'function') {
            var activeTab = document.querySelector('.cennik-tab.active');
            if (!activeTab || activeTab.getAttribute('data-tab') !== 'preco') {
                window.selectCennikTab('preco');
            }
        }
        // Druga oś wraca do danych live, inaczej jej snapshot trzymałby dane wersji.
        restoreOtherAxes(type);
        if (!Object.prototype.hasOwnProperty.call(gridSnapshot, type)) {
            try {
                gridSnapshot[type] = cfg.read();
            } catch (err) {
                toast('Nie można zachować danych cennika: ' + err.message, 'error');
                return false;
            }
        }
        setEditing(type, false);
        try {
            var rows = await readVersionRows(type, v.id);
            if (generation !== gridLoadGeneration) return false;
            cfg.write(rows);
        } catch (err) {
            if (generation !== gridLoadGeneration) return false;
            toast('Błąd wczytania wersji: ' + err.message, 'error');
            restoreGrid(type);
            return false;
        }
        var render =
            typeof cfg.render === 'function' ? cfg.render : /** @type {any} */ (window)[cfg.render];
        if (typeof render === 'function') render();
        applyEditorLock(type);
        showVersionBar(type, v);
        syncHeaderVersion(labelOf(v));
        watchVersionLock(type);
        return true;
    }

    /* ===== Blokada siatki w trybie wersji ===== */

    var lockObserver = null;

    /** Oś aktualnie pokazywana w siatce (null = dane edytora). */
    function versionAxis() {
        var bar = document.getElementById('pv-version-bar');
        return bar && !bar.hidden ? bar.getAttribute('data-axis') : null;
    }

    function stopVersionLock() {
        if (lockObserver) {
            lockObserver.disconnect();
            lockObserver = null;
        }
    }

    /**
     * Renderer podmienia wnętrze kontenera (zmiana DN, szukajka), więc blokadę
     * trzeba nakładać po każdym renderze — stąd obserwator zamiast haków w każdym
     * rendererze. `inert` to atrybut, nie dziecko, więc nie ma pętli.
     */
    function watchVersionLock(type) {
        stopVersionLock();
        // applyEditorLock rerenderuje cały formularz; obserwowanie jego childList
        // uruchamiało rekurencyjną pętlę MutationObserver dla środka.
        if (type === 'lubricant') return;
        var grid = document.getElementById(EDITOR_GRID[type] || '');
        if (!grid || typeof MutationObserver !== 'function') return;
        lockObserver = new MutationObserver(function () {
            var axis = versionAxis();
            if (axis) applyEditorLock(axis);
        });
        lockObserver.observe(grid, { childList: true });
    }

    /** Zwalnia wersję osi bez renderu — gdy siatkę zaraz przejmie druga oś. */
    function releaseEditorVersion(type) {
        if (!type) return;
        if (previewReturn[type]) {
            restoreGrid(type);
            return;
        }
        gridLoadGeneration++;
        stopVersionLock();
        restoreGridDataOnly(type);
        var bar = document.getElementById('pv-version-bar');
        if (bar) {
            bar.hidden = true;
            bar.innerHTML = '';
        }
        applyEditorLock(type);
    }

    /** Powrót do danych edytora (snapshot) + odblokowanie wg trybu osi. */
    function restoreGrid(type) {
        var hadSnapshot = Object.prototype.hasOwnProperty.call(gridSnapshot, type);
        var returning = previewReturn[type];
        gridLoadGeneration++;
        stopVersionLock();
        if (returning) {
            GRID_STATE[type].write(returning.rows);
            versionEdit = returning.mode;
            setEditing(type, true);
            delete previewReturn[type];
        } else {
            clearVersionEdit();
            restoreGridDataOnly(type);
        }
        if (returning || hadSnapshot) {
            var cfg = GRID_STATE[type];
            var render = cfg
                ? typeof cfg.render === 'function'
                    ? cfg.render
                    : /** @type {any} */ (window)[cfg.render]
                : null;
            if (typeof render === 'function') render();
        }
        var bar = document.getElementById('pv-version-bar');
        if (bar) {
            bar.hidden = true;
            bar.innerHTML = '';
            bar.removeAttribute('data-axis');
        }
        applyEditorLock(type);
        if (returning?.version) showVersionBar(type, returning.version, true);
        syncHeaderVersion(returning ? returning.header : activeVersionLabel(type));
    }

    /** Karta = wybór wersji; akcje żyją w jednym pasku nad listą. */
    function versionCardHtml(v, type, selected) {
        var state = stateOf(v);
        var eff = v.effectiveFrom ? fmtEff(v.effectiveFrom) : '<span class="text-muted">—</span>';
        // Wiersz żyje w kontekście taba (typ znany) — bez sufiksu typu w labelce,
        // sam title/tooltip z typem. Badge poza panelem ZAWSZE z typem.
        var typeTitle = type ? ' title="Typ cennika: ' + escAttr(typeLabel(type)) + '"' : '';
        return (
            '<article class="pv-vcard' +
            (selected ? ' is-selected' : '') +
            '" data-pv-state="' +
            escAttr(state) +
            '" data-pv-select="' +
            escAttr(v.id) +
            '" role="button" tabindex="0" aria-pressed="' +
            (selected ? 'true' : 'false') +
            '">' +
            '<div class="pv-vcard__head">' +
            '<strong class="pv-vcard__label"' +
            typeTitle +
            '>' +
            esc(labelOf(v) || '—') +
            (v.labelOverride
                ? ' <span class="text-muted" title="Ręczna korekta etykiety (kanoniczna: ' +
                  escAttr(v.version || '') +
                  ')">(ręczna)</span>'
                : '') +
            '</strong>' +
            statusBadge(state) +
            '</div>' +
            '<dl class="pv-vcard__meta">' +
            '<div><dt>Obowiązuje od</dt><dd>' +
            eff +
            '</dd></div>' +
            '<div><dt>Autor</dt><dd>' +
            esc(v.createdByName || v.createdBy || '—') +
            '</dd></div>' +
            '<div><dt>Użycie</dt><dd>' +
            usedByCell(v) +
            '</dd></div>' +
            '</dl>' +
            '<div class="pv-vcard__note">' +
            noteCell(v) +
            '</div>' +
            '</article>'
        );
    }

    /** Pasek akcji: jeden komplet, aktywny dopiero po zaznaczeniu karty. */
    function actionsBarHtml(v, manageable) {
        var has = Boolean(v) && manageable === true;
        var isDraft = v ? isEditableStatus(stateOf(v)) : false;
        var canEdit = has && Boolean(v);
        var reason = v ? deleteReason(v) : null;
        var canActivate = has && Boolean(v) && stateOf(v) === 'ARCHIVED';
        var idAttr = v ? ' data-pv-id="' + escAttr(v.id) + '"' : '';
        var version = escAttr(v ? v.version || '' : '');
        var label = escAttr(v ? labelOf(v) : '');
        var note = escAttr(v ? v.note || '' : '');
        var eff = escAttr(v ? v.effectiveFrom || '' : '');
        var noSelectionHint = 'Zaznacz wersję na liście, aby użyć akcji';
        var off = function (ok) {
            return ok ? '' : ' disabled';
        };
        var tip = function (ok, okTitle, blockedTitle) {
            return escAttr(ok ? okTitle : blockedTitle || noSelectionHint);
        };
        var canOpen = has && Boolean(v);
        var canDraft = canOpen && isDraft;
        var canClone = canOpen && !isDraft;
        var canDelete = canOpen && reason === null;
        var canCancelSchedule = canOpen && stateOf(v) === 'SCHEDULED';
        return (
            '<div class="pv-version-actions__grid" role="group" aria-label="Akcje wybranej wersji">' +
            editTileHtml({
                act: true,
                idAttr: idAttr,
                version: label,
                disabled: !canEdit,
                title: canEdit
                    ? isDraft
                        ? EDIT_TILE_TITLE
                        : 'Edytuj tę opublikowaną wersję w miejscu (ostrzeżenie; zmienia jej ceny)'
                    : noSelectionHint
            }) +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="clone"' +
            idAttr +
            off(canClone) +
            ' title="' +
            tip(
                canClone,
                'Utwórz szkic jako kopię wybranej wersji i przejdź do edycji (obowiązująca wersja nie zmieni się)',
                'Dostępne dla wersji opublikowanej'
            ) +
            '"><i data-lucide="history"></i> Kopia jako szkic</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="publish"' +
            idAttr +
            ' data-pv-eff="' +
            eff +
            '"' +
            off(canDraft) +
            ' title="' +
            tip(
                canDraft,
                'Wyślij roboczą na oś czasu (data przyszła = Do wdrożenia, data przeszła = korekta wsteczna)',
                'Dostępne dla wersji roboczej (szkicu)'
            ) +
            '">Opublikuj roboczą</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="cancel-schedule"' +
            idAttr +
            ' data-pv-version="' +
            label +
            '"' +
            off(canCancelSchedule) +
            ' title="' +
            tip(
                canCancelSchedule,
                'Anuluj zaplanowane wdrożenie — wersja wróci do szkicu i nie wejdzie w życie w zaplanowanej dacie',
                'Dostępne dla wersji zaplanowanej (Do wdrożenia)'
            ) +
            '"><i data-lucide="undo-2"></i> Anuluj wdrożenie</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="activate"' +
            idAttr +
            ' data-pv-version="' +
            label +
            '"' +
            off(canActivate) +
            ' title="' +
            tip(
                canActivate,
                'Nowe oferty liczą ceny z tej wersji (historia i pieczątki ofert bez zmian)',
                'Dostępne dla opublikowanej wersji, która nie obowiązuje'
            ) +
            '"><i data-lucide="check-circle"></i> Ustaw jako aktywny</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="diff"' +
            idAttr +
            off(canOpen) +
            ' title="' +
            tip(canOpen, 'Porównaj z dowolną wersją (domyślnie poprzednia)') +
            '">Porównaj</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="label"' +
            idAttr +
            ' data-pv-label="' +
            label +
            '" data-pv-canonical="' +
            version +
            '"' +
            off(canOpen) +
            ' title="' +
            tip(
                canOpen,
                'Ręczna korekta etykiety wersji (z ostrzeżeniem; nie zmienia cen, daty obowiązywania ani pieczątek ofert)'
            ) +
            '"><i data-lucide="tag"></i> Etykieta</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-pv-act="edit-note"' +
            idAttr +
            ' data-pv-note="' +
            note +
            '"' +
            off(canDraft) +
            ' title="' +
            tip(canDraft, 'Edytuj notatki', 'Notatki edytujesz w wersji roboczej (szkicu)') +
            '"><i data-lucide="pencil"></i> Notatki</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-pv-act="delete"' +
            idAttr +
            ' data-pv-version="' +
            label +
            '"' +
            off(canDelete) +
            ' title="' +
            escAttr(
                canDelete
                    ? 'Usuwa wersję i jej pozycje (tylko wersje bez ofert i nieobowiązujące)'
                    : reason || noSelectionHint
            ) +
            '">Usuń</button>' +
            '</div>'
        );
    }

    function renderActions(type, manageable) {
        var box = document.getElementById('pv-version-actions');
        if (!box) return;
        box.innerHTML = actionsBarHtml(selectedVersion(type), manageable);
        icons(box);
    }

    function renderRows(versions, manageable, type) {
        versionsByType[type] = versions;
        if (versions.length === 0) {
            selectedVersionId[type] = null;
            return '<p class="pv-vcard-empty text-muted">Brak wersji — zapisz pierwszą powyżej.</p>';
        }
        var hidden = hideArchived[type] === true;
        var visible = hidden
            ? versions.filter(function (v) {
                  return stateOf(v) !== 'ARCHIVED';
              })
            : versions;
        var toggle =
            '<button type="button" class="pv-version-filter" data-pv-hide-archived aria-pressed="' +
            (hidden ? 'true' : 'false') +
            '">' +
            (hidden ? 'Pokaż historyczne' : 'Ukryj historyczne') +
            '</button>';
        if (visible.length === 0) {
            selectedVersionId[type] = null;
            return (
                toggle +
                '<p class="pv-vcard-empty text-muted">Wszystkie wersje historyczne są ukryte.</p>'
            );
        }
        var selectedId = resolveSelection(type, visible);
        return (
            toggle +
            groupByYear(visible)
                .map(function (group) {
                    var collapsed = collapsedYears[type + ':' + group.year] === true;
                    return (
                        '<section class="pv-year' +
                        (collapsed ? ' is-collapsed' : '') +
                        '" data-pv-year="' +
                        escAttr(group.year) +
                        '">' +
                        '<h5 class="pv-year__title">' +
                        '<button type="button" class="pv-year__toggle" data-pv-year-toggle="' +
                        escAttr(group.year) +
                        '" aria-expanded="' +
                        (collapsed ? 'false' : 'true') +
                        '">' +
                        '<i data-lucide="chevron-down" class="pv-year__chev" aria-hidden="true"></i>' +
                        '<span>' +
                        esc(group.year) +
                        ' <span class="text-muted">(' +
                        group.versions.length +
                        ')</span></span></button></h5>' +
                        '<div class="pv-year__list">' +
                        group.versions
                            .map(function (v) {
                                return versionCardHtml(v, type, v.id === selectedId);
                            })
                            .join('') +
                        '</div>' +
                        '</section>'
                    );
                })
                .join('')
        );
    }

    function transferHtml(type) {
        var row = function (label, actions) {
            return (
                '<div class="pv-row pv-transfer-row">' +
                '<h5 class="pv-row-label">' +
                label +
                '</h5>' +
                '<div class="pv-actions">' +
                actions +
                '</div></div>'
            );
        };
        if (type === 'preco') {
            return (
                '<p class="text-muted">Import i eksport dotyczą wersji ZAZNACZONEJ na osi (a bez zaznaczenia — bieżącego szkicu). Popup pokaże numer cennika, którego dotyczy plik. Dotyczy cennika: PRECO.</p>' +
                row(
                    'PRECO (wersja z osi)',
                    '<button class="btn btn-sm btn-secondary" data-csp="exportPrecoToExcel" data-csp-args="[]" title="Eksportuj zaznaczoną wersję cennika PRECO do osobnego pliku Excel"><i data-lucide="download"></i> Eksportuj PRECO</button>' +
                        '<button class="btn btn-sm btn-secondary" data-csp="$dom" data-csp-args="[&quot;click&quot;, &quot;#pv-import-preco&quot;]" title="Importuj plik do zaznaczonej wersji cennika PRECO"><i data-lucide="upload"></i> Importuj PRECO</button>'
                ) +
                '<input type="file" id="pv-import-preco" style="display: none" accept=".xlsx,.xls" data-csp-on="change" data-csp="importPrecoFromExcel" data-csp-args="[&quot;$event&quot;]">'
            );
        }
        if (type === 'lubricant') {
            return (
                '<p class="text-muted">Import i eksport dotyczą zaznaczonej wersji środka poślizgowego, a bez zaznaczenia — szkicu lub wersji obowiązującej. Plik zawiera jedną konfigurację: cenę, zużycie i kwalifikujące się uszczelki.</p>' +
                row(
                    'Środek poślizgowy (wersja z osi)',
                    '<button type="button" class="btn btn-sm btn-secondary" data-pv-lubricant-export title="Eksportuj konfigurację środka poślizgowego do XLSX"><i data-lucide="download"></i> Eksportuj konfigurację</button>' +
                        '<button type="button" class="btn btn-sm btn-secondary" data-pv-lubricant-import title="Importuj konfigurację środka poślizgowego z XLSX"><i data-lucide="upload"></i> Importuj konfigurację</button>'
                ) +
                '<input type="file" id="pv-import-lubricant" hidden accept=".xlsx,.xls">'
            );
        }
        var isRury = type === 'rury';
        var importInput =
            '<input type="file" id="pv-import-excel" style="display: none" accept=".xlsx,.xls" data-csp-on="change" data-csp="' +
            (isRury ? 'importRuryFromExcel' : 'importStudnieProductsFromExcel') +
            '" data-csp-args="[&quot;$event&quot;]"">';
        if (isRury) {
            return (
                '<p class="text-muted">Import i eksport dotyczą wersji ZAZNACZONEJ na osi (a bez zaznaczenia — bieżącego szkicu). Popup pokaże numer cennika, którego dotyczy plik. Dotyczy cennika: Rury.</p>' +
                row(
                    'Rury (wersja z osi)',
                    '<button class="btn btn-sm btn-secondary" data-csp="exportRuryToExcel" data-csp-args="[]" title="Eksportuj zaznaczoną wersję cennika Rury do pliku Excel"><i data-lucide="download"></i> Eksportuj Rury</button>' +
                        '<button class="btn btn-sm btn-secondary" data-csp="$dom" data-csp-args="[&quot;click&quot;, &quot;#pv-import-excel&quot;]" title="Importuj plik do zaznaczonej wersji cennika Rury"><i data-lucide="upload"></i> Importuj Rury</button>'
                ) +
                importInput
            );
        }
        return (
            '<p class="text-muted">Import i eksport dotyczą wersji ZAZNACZONEJ na osi (a bez zaznaczenia — bieżącego szkicu). Popup pokaże numer cennika, którego dotyczy plik. Dotyczy cennika: Studnie.</p>' +
            row(
                'Studnie (wersja z osi)',
                '<button class="btn btn-sm btn-secondary" data-csp="exportStudnieToExcel" data-csp-args="[]" title="Eksportuj zaznaczoną wersję cennika Studnie do osobnego pliku Excel"><i data-lucide="download"></i> Eksportuj Studnie</button>' +
                    '<button class="btn btn-sm btn-secondary" data-csp="$dom" data-csp-args="[&quot;click&quot;, &quot;#pv-import-excel&quot;]" title="Importuj plik do zaznaczonej wersji cennika Studnie"><i data-lucide="upload"></i> Importuj Studnie</button>'
            ) +
            importInput
        );
    }

    async function exportLubricantXlsx() {
        var target = await transferVersion('lubricant');
        if (!target) throw new Error('Brak wersji cennika środka do eksportu.');
        if (!(await transferConfirm('export', 'lubricant', target))) return;
        await exportVersionXlsx('lubricant', target);
        toast('Wyeksportowano konfigurację ' + labelOf(target), 'success');
    }

    async function importLubricantXlsx(file) {
        var target = await transferVersion('lubricant');
        if (!target) throw new Error('Brak wersji cennika środka do importu.');
        if (!(await transferConfirm('import', 'lubricant', target))) return;
        if (typeof window.ensureXlsx !== 'function')
            throw new Error('Eksport XLSX nie jest dostępny.');
        var xlsx = await window.ensureXlsx();
        var workbook = xlsx.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        var sheet = workbook.Sheets['Środek poślizgowy'];
        if (!sheet) throw new Error('Plik musi zawierać arkusz „Środek poślizgowy”.');
        var rows = xlsx.utils.sheet_to_json(sheet, { defval: '' });
        if (rows.length !== 1)
            throw new Error('Arkusz musi zawierać dokładnie jeden wiersz konfiguracji.');
        var config = window.pricelistXlsx.parseLubricantConfig(rows[0]);
        if (!enterVersionEditForImport('lubricant', target))
            throw new Error('Otwórz cennik środka poślizgowego przed importem.');
        GRID_STATE.lubricant.write(config);
        renderLubricantEditor();
        var status = document.getElementById('pv-lubricant-status');
        if (status) status.textContent = 'Konfiguracja wczytana. Zapisz ją, aby utrwalić zmiany.';
        toast(
            'Wczytano konfigurację ' + labelOf(target) + ' — zapisz ją, aby utrwalić import.',
            'info'
        );
    }

    document.addEventListener('click', function (event) {
        var exportButton =
            event.target && event.target.closest
                ? event.target.closest('[data-pv-lubricant-export]')
                : null;
        if (exportButton) {
            exportLubricantXlsx().catch(function (error) {
                toast('Błąd eksportu: ' + error.message, 'error');
            });
            return;
        }
        var importButton =
            event.target && event.target.closest
                ? event.target.closest('[data-pv-lubricant-import]')
                : null;
        if (importButton) {
            var input = document.getElementById('pv-import-lubricant');
            if (input) input.click();
        }
    });

    document.addEventListener('change', function (event) {
        var input = /** @type {HTMLInputElement|null} */ (event.target);
        if (!input || input.id !== 'pv-import-lubricant' || !input.files || !input.files[0]) return;
        var file = input.files[0];
        importLubricantXlsx(file)
            .catch(function (error) {
                toast('Błąd importu: ' + error.message, 'error');
            })
            .finally(function () {
                input.value = '';
            });
    });

    /** Sekcja globalna: widoczna raz, niezależna od taba (te same funkcje). */
    function defaultsHtml() {
        return (
            '<div class="pv-actions pv-defaults-actions">' +
            '<button class="btn btn-sm btn-secondary" data-pv-reset="rury" title="Przywróć domyślne wartości tylko cennika rur (pyta o potwierdzenie)"><i data-lucide="rotate-ccw"></i> Przywróć domyślne (Rury)</button>' +
            '<button class="btn btn-sm btn-secondary" data-pv-reset="studnie" title="Przywróć domyślne wartości tylko cennika studni (pyta o potwierdzenie)"><i data-lucide="rotate-ccw"></i> Przywróć domyślne (Studnie)</button>' +
            '<button class="btn btn-sm btn-secondary" data-pv-reset="preco" title="Przywróć domyślne wartości tylko cennika PRECO (pyta o potwierdzenie)"><i data-lucide="rotate-ccw"></i> Przywróć domyślne (PRECO)</button>' +
            '<button class="btn btn-sm btn-secondary" data-pv-reset="lubricant" title="Wczytaj fabryczną konfigurację środka poślizgowego do edytora; zapis wymaga osobnego potwierdzenia"><i data-lucide="rotate-ccw"></i> Przywróć domyślne (Środek poślizgowy)</button>' +
            '</div>' +
            '<p class="text-muted">Przywrócenie wczytuje wartości fabryczne (pliki seed) do edytora. Zapis aktualizuje szkic albo jawnie edytowaną wersję; szkic zaczyna obowiązywać po publikacji.</p>'
        );
    }

    /** Typy z załadowanym modułem strony (eksport+import istnieją w window).
     *  Drugi typ chowamy zamiast wołać w próżnię (ReferenceError na obcej stronie).
     *  W #/cennik wszystkie typy są osiągalne przez powłokę. */
    function availableTypes() {
        if (isCennikHost()) return ['rury', 'studnie', 'preco', 'lubricant'];
        var out = [];
        if (
            typeof window.exportRuryToExcel === 'function' &&
            typeof window.importRuryFromExcel === 'function'
        ) {
            out.push('rury');
        }
        if (
            typeof window.exportStudnieToExcel === 'function' &&
            typeof window.importStudnieFromExcel === 'function'
        ) {
            out.push('studnie');
        }
        if (
            typeof window.collectPrecoFromUI === 'function' &&
            window.pricelistXlsx &&
            typeof window.pricelistXlsx.precoNestedToFlat === 'function'
        ) {
            out.push('preco');
        }
        if (out.length === 0) out.push('rury', 'studnie');
        if (out.indexOf('lubricant') === -1) out.push('lubricant');
        return out;
    }

    function isAvailable(type) {
        return availableTypes().indexOf(type) !== -1;
    }

    /** Przełącznik typu: przyciski wyboru tylko dla załadowanych modułów. */
    function tabsHtml(activeType) {
        var types = availableTypes();
        if (types.length < 2) return '';
        var labels = {
            rury: 'Rury',
            studnie: 'Studnie',
            preco: 'PRECO',
            lubricant: 'Środek poślizgowy'
        };
        return (
            '<div class="pv-actions" role="group" aria-label="Typ cennika">' +
            types
                .map(function (t) {
                    var active = t === activeType;
                    return (
                        '<button type="button" class="btn btn-sm ' +
                        (active ? 'btn-primary' : 'btn-secondary') +
                        '" data-pv-tab="' +
                        t +
                        '" aria-pressed="' +
                        (active ? 'true' : 'false') +
                        '">' +
                        labels[t] +
                        '</button>'
                    );
                })
                .join('') +
            '</div>'
        );
    }

    /** Strona hostowana przez #/cennik (iframe z ?host=cennik). */
    function isCennikHost() {
        try {
            return new URLSearchParams(window.location.search).get('host') === 'cennik';
        } catch (_e) {
            return false;
        }
    }

    /**
     * Moduł (studnie/rury) uruchomiony w iframe SPA. Taki moduł nie ma
     * własnego headera — sticky pasek jest w `app.html`, a iframe startuje
     * już pod nim. Bez tego rail dostawał `top: var(--header-h)` (57px)
     * i wisiał 57px poniżej górnej nawigacji.
     */
    function isEmbeddedModule() {
        try {
            return !!(window.parent && window.parent !== window);
        } catch (_e) {
            // Cross-origin parent = jesteśmy w iframe (nie ma jak odczytać parent).
            return true;
        }
    }

    /** Taby typów: w #/cennik przełączają moduł w powłoce, w modułach — lokalny typ. */
    function typeTabsHtml(activeType) {
        return tabsHtml(activeType);
    }

    /** #/cennik: przełączenie typu = zmiana iframe w powłoce SPA (parent). */
    function switchCennikType(type) {
        try {
            var w = window.parent;
            if (w && w !== window && w.CennikHost && typeof w.CennikHost.activate === 'function') {
                w.CennikHost.activate(type);
                return true;
            }
        } catch (_e) {
            /* brak dostępu do rodzica */
        }
        return false;
    }

    /** Reset domyślnych per oś — funkcje żyją w module danej osi. */
    var DEFAULTS_RESET_FNS = {
        rury: 'resetPriceList',
        studnie: 'resetStudniePriceList',
        preco: 'loadPrecoDefaults'
    };
    var DEFAULTS_RESET_LABELS = { rury: 'Rury', studnie: 'Studnie', preco: 'PRECO' };
    var DEFAULTS_RESET_TTL_MS = 15000;

    /** Przywraca domyślne tylko wybranej osi; poza jej modułem przełącza tab. */
    function requestDefaultsReset(type, state, button) {
        if (type === 'lubricant') {
            if (
                isCennikHost() &&
                state &&
                state.current !== 'lubricant' &&
                switchCennikType('lubricant')
            ) {
                try {
                    window.parent.__pvPendingDefaultsReset = { type: type, ts: Date.now() };
                } catch (_e) {
                    /* brak dostępu do rodzica */
                }
                return;
            }
            resetLubricantDefaults(state, button);
            return;
        }
        var fn = DEFAULTS_RESET_FNS[type];
        if (!fn) return;
        var callable = /** @type {any} */ (window)[fn];
        if (typeof callable === 'function') {
            callable();
            return;
        }
        if (isCennikHost() && switchCennikType(type)) {
            try {
                window.parent.__pvPendingDefaultsReset = { type: type, ts: Date.now() };
            } catch (_e) {
                /* brak dostępu do rodzica */
            }
            return;
        }
        toast(
            'Otwórz cennik ' +
                (DEFAULTS_RESET_LABELS[type] || type) +
                ', aby przywrócić jego domyślne',
            'info'
        );
    }

    async function resetLubricantDefaults(state, button) {
        if (button) button.disabled = true;
        var status = null;
        try {
            if (state && state.current !== 'lubricant') await switchType('lubricant', state);
            if (canManage.lubricant === undefined) await fetchFullList('lubricant');
            if (canManage.lubricant !== true) {
                toast('Brak uprawnień do edycji cennika środka poślizgowego.', 'warning');
                return;
            }
            var confirmed = await pvConfirm(
                'Wczytać fabryczną konfigurację środka poślizgowego do edytora? Bieżące wartości edytora zostaną zastąpione. Zapis zaktualizuje szkic albo jawnie edytowaną wersję; szkic zacznie obowiązywać po publikacji.'
            );
            if (!confirmed) return;
            var response = await fetch('/api/lubricant-pricing/default', {
                headers: typeof window.authHeaders === 'function' ? window.authHeaders() : {},
                cache: 'no-store'
            });
            var payload = await response.json();
            if (!response.ok) {
                throw new Error(payload.error || 'Nie udało się pobrać domyślnej konfiguracji.');
            }
            availableSealTypes = Array.isArray(payload.availableSealTypes)
                ? payload.availableSealTypes.map(String)
                : [];
            lubricantConfig = normalizeLubricantConfig(payload.data);
            setEditing('lubricant', true);
            renderLubricantEditor();
            await syncEditor('lubricant');
            status = document.getElementById('pv-lubricant-status');
            if (status) {
                status.textContent =
                    'Domyślna konfiguracja wczytana — kliknij „Zapisz konfigurację”, aby zapisać ją w szkicu lub edytowanej wersji. Szkic wymaga publikacji.';
            }
            toast('Domyślna konfiguracja wczytana do edytora.', 'success');
        } catch (error) {
            status = document.getElementById('pv-lubricant-status');
            var message = error instanceof Error ? error.message : 'Błąd wczytywania konfiguracji.';
            if (status) status.textContent = message;
            toast(message, 'error');
        } finally {
            if (button) button.disabled = false;
        }
    }

    /** Po przełączeniu osi w #/cennik dokańcza reset zlecony z innego modułu. */
    function consumePendingDefaultsReset(type) {
        try {
            var w = window.parent;
            if (!w || w === window || !w.__pvPendingDefaultsReset) return;
            var pending = w.__pvPendingDefaultsReset;
            w.__pvPendingDefaultsReset = null;
            if (pending.type !== type) return;
            if (Date.now() - (pending.ts || 0) > DEFAULTS_RESET_TTL_MS) return;
            if (type === 'lubricant') {
                resetLubricantDefaults(null, null);
                return;
            }
            var fn = DEFAULTS_RESET_FNS[type];
            if (!fn) return;
            var callable = /** @type {any} */ (window)[fn];
            if (typeof callable === 'function') callable();
        } catch (_e) {
            /* brak dostępu do rodzica */
        }
    }

    function versionSectionTitle(type) {
        var labels = {
            rury: 'Rury',
            studnie: 'Studnie',
            preco: 'PRECO',
            lubricant: 'Środek poślizgowy'
        };
        return 'Wersje: ' + (labels[type] || type);
    }

    function dockHtml(type) {
        var editorSection = document.getElementById('pv-lubricant-page')
            ? ''
            : '<div id="pv-lubricant-editor-section"' +
              (type === 'lubricant' ? '' : ' hidden') +
              '>' +
              lubricantEditorHtml() +
              '</div>';
        return (
            editorSection +
            '<details class="pv-dock__section" open>' +
            '<summary><h4 class="pv-section" data-pv-versions-title>' +
            versionSectionTitle(type) +
            '</h4></summary>' +
            '<div class="pv-dock__section-body">' +
            '<div id="pv-version-actions" class="pv-version-actions"></div>' +
            '<div id="pv-versions-body" class="pv-version-list"></div>' +
            '</div>' +
            '</details>' +
            (type === 'lubricant'
                ? ''
                : '<details class="pv-dock__section">' +
                  '<summary><h4 class="pv-section">Transfer plików</h4></summary>' +
                  '<div class="pv-dock__section-body" id="pv-transfer">' +
                  transferHtml(type) +
                  '</div></details>') +
            '<details class="pv-dock__section">' +
            '<summary><h4 class="pv-section">Cenniki domyślne</h4></summary>' +
            '<div class="pv-dock__section-body">' +
            defaultsHtml() +
            '</div>' +
            '</details>' +
            '<details class="pv-dock__section" open>' +
            '<summary><h4 class="pv-section">Jak to działa</h4></summary>' +
            '<div class="pv-dock__section-body">' +
            '<button type="button" class="pv-help-tile" data-pv-act="show-help">' +
            '<i data-lucide="book-open" aria-hidden="true"></i>' +
            '<span><strong>Jak to działa — pełna instrukcja</strong>' +
            '<small>Edycja, tworzenie nowych cenników, publikacja, daty i anulowanie wdrożenia</small></span>' +
            '</button>' +
            '</div>' +
            '</details>'
        );
    }

    /**
     * Przenosi akcje siatki (Edycja/Opublikuj/Dodaj/Zapisz) z sekcji cennika
     * do stałego slotu raila. Slot żyje poza `#pv-dock-content`, więc
     * ponowny render listy wersji nie kasuje przycisków.
     */
    function mountGridActions() {
        var source = document.getElementById('pv-grid-actions');
        if (!source) return;
        source.hidden = false;
        var dock = document.getElementById(DOCK_ID);
        var slot = document.querySelector('.pv-dock__pinned');
        // Otwarty rail: akcje w stałym slocie raila. Zamknięty: obok „Panel" w toolbarze,
        // żeby „Edytuj/Zapisz" były widoczne bez otwierania panelu.
        if (dock && !dock.hidden && slot) {
            if (slot.contains(source)) return;
            slot.appendChild(source);
            return;
        }
        var toggle = document.querySelector('#section-pricelist > .toolbar [data-pv-dock-toggle]');
        if (!toggle || toggle.nextSibling === source) return;
        toggle.insertAdjacentElement('afterend', source);
    }

    /** Tworzy rail + backdrop raz na stronę; brak sekcji cennika = brak raila. */
    function ensureDock() {
        var dock = document.getElementById(DOCK_ID);
        if (dock) {
            mountGridActions();
            return dock;
        }
        if (!document.getElementById('section-pricelist')) return null;
        if (isCennikHost()) document.body.classList.add('pv-cennik-host');
        // Iframe SPA: sticky header żyje w app.html, więc rail kleji się do góry.
        if (isEmbeddedModule()) document.body.classList.add('pv-dock-embedded');
        dock = document.createElement('aside');
        dock.id = DOCK_ID;
        dock.className = 'pv-dock';
        dock.setAttribute('role', 'complementary');
        dock.setAttribute('aria-label', 'Zarządzanie cennikami');
        dock.hidden = true;
        dock.innerHTML =
            '<div class="pv-dock__head">' +
            '<div class="pv-dock__title">' +
            '<h3 id="pv-panel-title"><i data-lucide="layers"></i> Cenniki</h3>' +
            '<p class="pv-dock__subtitle">Wersje · publikacja · pliki</p>' +
            '</div>' +
            '<button type="button" class="btn-icon pv-dock__close" aria-label="Zamknij panel" title="Zamknij panel" data-pv-act="close"><i data-lucide="x"></i></button>' +
            '</div>' +
            '<div class="pv-dock__pinned">' +
            '<div id="pv-type-tabs"></div>' +
            '<div id="pv-dock-status" class="pv-status-strip" aria-live="polite"></div>' +
            '</div>' +
            '<div id="pv-dock-content" class="pv-dock__body"></div>';
        document.body.appendChild(dock);
        mountGridActions();
        var backdrop = document.createElement('div');
        backdrop.id = DOCK_BACKDROP_ID;
        backdrop.className = 'pv-dock-backdrop';
        backdrop.hidden = true;
        backdrop.addEventListener('click', function () {
            closeVersionsPanel();
        });
        document.body.appendChild(backdrop);
        return dock;
    }

    /** Spójny stan: widoczność, klasa body, aria-expanded na przyciskach. */
    function setDockExpanded(open) {
        var dock = document.getElementById(DOCK_ID);
        var backdrop = document.getElementById(DOCK_BACKDROP_ID);
        if (dock) dock.hidden = !open;
        if (backdrop) backdrop.hidden = !open;
        document.body.classList.toggle('pv-dock-open', open);
        // Akcje siatki wędrują z railem: otwarty → slot raila, zamknięty → obok „Panel".
        mountGridActions();
        var buttons = document.querySelectorAll('[data-pv-dock-toggle]');
        Array.prototype.forEach.call(buttons, function (btn) {
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.classList.toggle('active', open);
        });
    }

    function closeVersionsPanel() {
        setDockExpanded(false);
    }

    function isVersionsPanelOpen() {
        var dock = document.getElementById(DOCK_ID);
        return Boolean(dock && !dock.hidden);
    }

    /** Toggle dla przycisku „Panel" (moduł i #/cennik). */
    function toggleVersionsPanel(type) {
        if (isVersionsPanelOpen()) {
            closeVersionsPanel();
            return Promise.resolve();
        }
        return openVersionsPanel(dockState.type || type);
    }

    /** Auto-otwarcie w #/cennik — rail jest tam jedynym lewym panelem. */
    function autoOpenVersionsPanel(type) {
        if (!isCennikHost()) return Promise.resolve();
        setLubricantMainPage(type);
        return openVersionsPanel(type).then(function () {
            consumePendingDefaultsReset(type);
        });
    }

    function toUtcIso(localValue) {
        // datetime-local → UTC ISO (jak guard pricelist_defaults_updated_at).
        var d = new Date(localValue);
        if (Number.isNaN(d.getTime())) throw new Error('Nieprawidłowa data');
        return d.toISOString();
    }

    async function refreshTable(type, manageable) {
        var versions = await fetchFullList(type);
        // canManage ustawia dopiero fetchFullList — wartość przekazana przez
        // openVersionsPanel jest na pierwszym otwarciu false i blokowała akcje
        // do zmiany zaznaczenia.
        manageable = canManage[type] === true;
        versions.sort(function (a, b) {
            return (b.seq || 0) - (a.seq || 0);
        });
        var body = document.getElementById('pv-versions-body');
        if (body) body.innerHTML = renderRows(versions, manageable, type);
        renderActions(type, manageable);
        var bar = document.getElementById('pv-version-bar');
        var previewing = bar && !bar.hidden;
        if (!previewing && (headerAxis === null || headerAxis === type)) {
            headerAxis = type;
            syncHeaderVersion(activeVersionLabel(type));
        }
        var dock = document.getElementById(DOCK_ID);
        if (dock) icons(dock);
        return versions;
    }

    /**
     * Wspólne odświeżenie po akcji na wersji: lista w railu + oba paski stanu.
     * `reloadGrid` tylko wtedy, gdy zmiana dotyczy siatki (usunięcie szkicu,
     * publikacja) — inaczej nie ruszamy niezapisanych zmian użytkownika.
     * @param {string} type
     * @param {{reloadGrid?: boolean}} [opts]
     */
    async function afterVersionChange(type, opts) {
        var o = opts || {};
        clearSummaryCache();
        broadcastActiveChange();
        // Siatka pokazywała wersję — po akcji wracamy do danych edytora.
        var bar = document.getElementById('pv-version-bar');
        if (bar && !bar.hidden) restoreGrid(type);
        try {
            await refreshTable(type, canManage[type] === true);
        } catch (e) {
            toast('Błąd odświeżenia listy: ' + e.message, 'error');
        }
        var json = await fetchSummary();
        var draft = json && json.types && json.types[type] && json.types[type].draft;
        if (!draft && isEditing(type) && !versionEditMode(type)) setEditing(type, false);
        if (o.reloadGrid) reloadEditorGrid(type);
        await refreshStatusStrip(type);
    }

    /**
     * Modal notatek (wspólny): backdate (wymagana, min. 10), edycja notatek
     * i aktywacja (opcjonalne). opts: { required?: boolean (domyślnie true),
     * initial?: string, okText?: string }.
     */
    function openNoteModal(title, placeholder, onSubmit, opts) {
        var o = opts || {};
        var required = o.required !== false;
        var initial = typeof o.initial === 'string' ? o.initial : '';
        var okText = o.okText || 'Zatwierdź';
        window.showModal({
            id: 'pv-note-modal',
            titleId: 'pv-note-title',
            html:
                '<div class="modal"><div class="modal-header"><h3 id="pv-note-title">' +
                esc(title) +
                '</h3>' +
                '<button class="btn-icon" aria-label="Zamknij" data-csp="closeModal" data-csp-args="[&quot;pv-note-modal&quot;]"><i data-lucide="x"></i></button></div>' +
                '<div class="modal-body"><div class="form-group"><label for="pv-note-input">Notatki ' +
                (required ? '(min. 10 znaków)' : '(opcjonalna)') +
                '</label>' +
                '<input class="form-input" id="pv-note-input" maxlength="500" placeholder="' +
                escAttr(placeholder) +
                '" value="' +
                escAttr(initial) +
                '"></div>' +
                '<div class="form-group"><button class="btn btn-primary" id="pv-note-ok">' +
                esc(okText) +
                '</button></div></div></div>'
        });
        icons(document.getElementById('pv-note-modal'));
        var input = document.getElementById('pv-note-input');
        if (required && input) {
            var counter = document.createElement('p');
            counter.className = 'text-muted';
            counter.id = 'pv-note-counter';
            input.insertAdjacentElement('afterend', counter);
            var okBtn = document.getElementById('pv-note-ok');
            var update = function () {
                var len = (input.value || '').trim().length;
                counter.textContent = len + '/10 znaków (uzasadnienie zmiany historycznej)';
                if (okBtn) okBtn.disabled = len < 10;
            };
            input.addEventListener('input', update);
            update();
        }
        document.getElementById('pv-note-ok').addEventListener('click', function () {
            var note = document.getElementById('pv-note-input').value || '';
            onSubmit(note);
        });
    }

    /** PATCH /:id/label — ręczna etykieta (null = powrót do pochodnej). */
    async function saveLabelOverride(id, label) {
        var json = await apiJson(
            API + '/' + encodeURIComponent(id) + '/label',
            authed('PATCH', { label: label })
        );
        // Badge w ofertach czytają cache etykiet — po korekcie musi się odświeżyć.
        labelCache = {};
        return json;
    }

    /**
     * Ręczna korekta etykiety wersji (admin) — jawne ostrzeżenie przed zapisem.
     * Puste pole (albo wartość równa etykiecie automatycznej) = powrót do niej.
     * Nie zmienia cen, daty obowiązywania ani pieczątek ofert.
     */
    function openLabelModal(v, type) {
        var canonical = (v && v.version) || '';
        var current = labelOf(v);
        window.showModal({
            id: 'pv-label-modal',
            titleId: 'pv-label-title',
            html:
                '<div class="modal modal--publish modal--label">' +
                '<div class="modal-header"><h3 id="pv-label-title"><i data-lucide="tag" class="icon-16-accent"></i> Ręczna korekta etykiety wersji</h3>' +
                '<button class="btn-icon" aria-label="Zamknij" data-csp="closeModal" data-csp-args="[&quot;pv-label-modal&quot;]"><i data-lucide="x"></i></button></div>' +
                '<div class="modal-body pv-publish-body">' +
                '<p class="pv-label-warn"><strong>Uwaga:</strong> etykieta jest widoczna w ofertach, historii i eksportach. ' +
                'Korekta nie zmienia cen, daty obowiązywania ani pieczątek ofert (te trzymają id wersji), ' +
                'ale zmienia to, co widzą użytkownicy. Każda zmiana trafia do audytu.</p>' +
                '<p class="pv-publish-hint">Etykieta automatyczna: <code>' +
                esc(canonical) +
                '</code></p>' +
                '<div class="pv-publish-field"><label class="form-label" for="pv-label-input">Nowa etykieta (puste = automatyczna)</label>' +
                '<input class="pv-publish-input" id="pv-label-input" maxlength="64" value="' +
                escAttr(current) +
                '"></div>' +
                '<p class="pv-publish-hint">Dozwolone: litery, cyfry, spacja oraz znaki . _ - / (max 64 znaki).</p>' +
                '</div>' +
                '<div class="modal-footer">' +
                '<button class="btn btn-secondary" data-csp="closeModal" data-csp-args="[&quot;pv-label-modal&quot;]">Anuluj</button>' +
                '<button class="btn btn-primary" id="pv-label-ok">Zapisz etykietę</button></div>' +
                '</div>'
        });
        icons(document.getElementById('pv-label-modal'));
        var input = document.getElementById('pv-label-input');
        var ok = document.getElementById('pv-label-ok');
        if (!input || !ok) return;
        input.focus();
        input.select();
        ok.addEventListener('click', function () {
            var raw = (input.value || '').trim();
            var next = raw === '' || raw === canonical ? null : raw;
            ok.disabled = true;
            saveLabelOverride(v.id, next)
                .then(function () {
                    window.closeModal('pv-label-modal');
                    toast(
                        next === null
                            ? 'Przywrócono etykietę automatyczną (' + canonical + ')'
                            : 'Zapisano etykietę: ' + next,
                        'success'
                    );
                    return afterVersionChange(type);
                })
                .catch(function (err) {
                    ok.disabled = false;
                    toast('Błąd korekty etykiety: ' + err.message, 'error');
                });
        });
    }

    function fmtPrice(v) {
        if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
        return v.toLocaleString('pl-PL', { maximumFractionDigits: 2 });
    }

    function diffKindLabel(c) {
        if (c.field === 'height') return (c.kind || '') + ' · prosta';
        if (c.field === 'cena') return (c.kind || '') + ' · cena';
        return c.kind || '';
    }

    function diffChangesHtml(diff) {
        var list = (diff && diff.changes) || [];
        var total = diff && typeof diff.totalChanges === 'number' ? diff.totalChanges : list.length;
        var countLine =
            '<p class="text-muted pv-diff-count">Pokazano ' +
            list.length +
            ' z ' +
            total +
            ' zmian — pełny diff dostępny w eksporcie XLSX</p>';
        if (list.length === 0) return countLine;
        var rows = list
            .map(function (c) {
                var delta =
                    c.deltaPct === null || c.deltaPct === undefined
                        ? '—'
                        : (c.deltaPct > 0 ? '+' : '') + c.deltaPct + ' %';
                return (
                    '<tr><td>' +
                    esc(c.section || '') +
                    '</td><td>' +
                    esc(c.id || '') +
                    (c.name ? '<br><span class="text-muted">' + esc(c.name) + '</span>' : '') +
                    '</td><td>' +
                    esc(diffKindLabel(c)) +
                    '</td><td class="text-right">' +
                    esc(fmtPrice(c.before)) +
                    '</td><td class="text-right">' +
                    esc(fmtPrice(c.after)) +
                    '</td><td class="text-right">' +
                    esc(delta) +
                    '</td></tr>'
                );
            })
            .join('');
        return (
            '<h4 class="pv-section">Top zmian cen (max 100, sort po |Δ%|)' +
            '</h4>' +
            countLine +
            '<div class="table-wrap"><table><thead><tr>' +
            '<th scope="col">Sekcja</th><th scope="col">Pozycja</th><th scope="col">Typ</th>' +
            '<th scope="col">Przed</th><th scope="col">Po</th><th scope="col">Δ</th>' +
            '</tr></thead><tbody>' +
            rows +
            '</tbody></table></div>'
        );
    }

    async function fetchDiff(id, againstId) {
        var url = API + '/' + encodeURIComponent(id) + '/diff';
        if (againstId) url += '?against=' + encodeURIComponent(againstId);
        return apiJson(url, authed('GET'));
    }

    function sortVersions(versions) {
        return [...versions].sort(function (a, b) {
            return (b.seq || 0) - (a.seq || 0);
        });
    }

    function diffVersionOptions(versions, selectedId, excludeId) {
        var found = false;
        var html = sortVersions(versions)
            .map(function (v) {
                if (v.id === excludeId) return '';
                var selected = v.id === selectedId;
                if (selected) found = true;
                var label =
                    (v.version || v.id) +
                    (v.status ? ' · ' + v.status : '') +
                    ' (nr ' +
                    (v.seq ?? '?') +
                    ')';
                return (
                    '<option value="' +
                    escAttr(v.id) +
                    '"' +
                    (selected ? ' selected' : '') +
                    '>' +
                    esc(label) +
                    '</option>'
                );
            })
            .join('');
        if (!found && selectedId) {
            html =
                '<option value="' +
                escAttr(selectedId) +
                '" selected>' +
                esc(selectedId) +
                '</option>' +
                html;
        }
        return html;
    }

    function diffControlsHtml(versions, currentId, againstId) {
        return (
            '<div class="pv-diff-controls" id="pv-diff-controls">' +
            '<label class="pv-diff-field"><span>Wersja</span>' +
            '<select class="form-input" data-pv-diff-select="current">' +
            diffVersionOptions(versions, currentId, null) +
            '</select></label>' +
            '<label class="pv-diff-field"><span>Porównaj z</span>' +
            '<select class="form-input" data-pv-diff-select="against">' +
            '<option value=""' +
            (againstId ? '' : ' selected') +
            '>Poprzednia (auto)</option>' +
            diffVersionOptions(versions, againstId, currentId) +
            '</select></label>' +
            '</div>'
        );
    }

    function diffBodyHtml(diff) {
        var SECTION_LABELS = {
            rury: 'Rury',
            studnie: 'Studnie',
            konfig: 'Konfiguracja',
            kinety: 'Kinety',
            zakresy: 'Zakresy'
        };
        var fromLabel = diff.from ? diff.from.version : null;
        var toLabel = diff.to ? diff.to.version : diff.version;
        var rows = Object.keys(diff.sections || {})
            .map(function (k) {
                var s = diff.sections[k];
                return (
                    '<tr><td>' +
                    esc(SECTION_LABELS[k] || k) +
                    '</td><td class="text-right">' +
                    s.added +
                    '</td><td class="text-right">' +
                    s.removed +
                    '</td><td class="text-right">' +
                    s.changed +
                    '</td></tr>'
                );
            })
            .join('');
        return (
            '<p class="text-muted pv-diff-direction">' +
            (fromLabel
                ? 'Od ' + esc(fromLabel) + ' do ' + esc(toLabel)
                : 'Brak wersji bazowej — wszystko liczone jako dodane (do ' + esc(toLabel) + ')') +
            '</p>' +
            '<div class="table-wrap"><table><thead><tr>' +
            '<th scope="col">Sekcja</th><th scope="col">Dodane</th><th scope="col">Usunięte</th><th scope="col">Zmienione</th>' +
            '</tr></thead><tbody>' +
            (rows || '<tr><td colspan="4" class="text-center text-muted">Brak zmian.</td></tr>') +
            '</tbody></table></div>' +
            diffChangesHtml(diff)
        );
    }

    function setDiffBusy(overlay, busy) {
        overlay.querySelectorAll('[data-pv-diff-select]').forEach(function (el) {
            el.disabled = busy;
        });
        var body = overlay.querySelector('#pv-diff-body');
        if (body) body.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    async function resolveVersionsForDiff(id, type) {
        if (type) {
            try {
                return await fetchFullList(type);
            } catch (e) {
                console.warn('[pricelistVersions] lista wersji do diff:', e);
                return [];
            }
        }
        var types = ['rury', 'studnie', 'preco'];
        for (var i = 0; i < types.length; i += 1) {
            try {
                var list = await fetchFullList(types[i]);
                if (
                    list.some(function (v) {
                        return v.id === id;
                    })
                ) {
                    return list;
                }
            } catch (e2) {
                console.warn('[pricelistVersions] lista wersji do diff (' + types[i] + '):', e2);
            }
        }
        return [];
    }

    async function openDiff(id, againstId, type) {
        var diff;
        try {
            diff = await fetchDiff(id, againstId);
        } catch (e) {
            toast('Błąd porównania: ' + e.message, 'error');
            return;
        }
        var versions = await resolveVersionsForDiff(id, type);
        if (versions.length === 0) {
            versions = [diff.to, diff.from].filter(Boolean);
        }
        var selectedAgainst = againstId && againstId !== id ? againstId : '';
        window.showModal({
            id: 'pv-diff-modal',
            titleId: 'pv-diff-title',
            html:
                '<div class="modal modal--pv-diff"><div class="modal-header"><h3 id="pv-diff-title"><i data-lucide="arrow-right-left"></i> Porównanie wersji cennika</h3>' +
                '<button class="btn-icon" aria-label="Zamknij" data-csp="closeModal" data-csp-args="[&quot;pv-diff-modal&quot;]"><i data-lucide="x"></i></button></div>' +
                '<div class="modal-body">' +
                diffControlsHtml(versions, id, selectedAgainst) +
                '<div id="pv-diff-body">' +
                diffBodyHtml(diff) +
                '</div></div></div>'
        });
        var overlay = document.getElementById('pv-diff-modal');
        icons(overlay);
        if (!overlay) return;
        overlay.addEventListener('change', function (ev) {
            var select =
                ev.target && ev.target.closest ? ev.target.closest('[data-pv-diff-select]') : null;
            if (!select || !overlay.contains(select)) return;
            var currentSelect = overlay.querySelector('[data-pv-diff-select="current"]');
            var againstSelect = overlay.querySelector('[data-pv-diff-select="against"]');
            if (!currentSelect || !againstSelect) return;
            var nextId = currentSelect.value;
            var nextAgainst = againstSelect.value;
            if (nextAgainst === nextId) nextAgainst = '';
            var controls = overlay.querySelector('#pv-diff-controls');
            if (controls) {
                controls.innerHTML = diffControlsHtml(versions, nextId, nextAgainst);
                icons(controls);
            }
            var body = overlay.querySelector('#pv-diff-body');
            if (body) {
                body.innerHTML =
                    '<p class="text-muted pv-diff-direction">Ładowanie porównania…</p>';
            }
            setDiffBusy(overlay, true);
            fetchDiff(nextId, nextAgainst)
                .then(function (nextDiff) {
                    var target = overlay.querySelector('#pv-diff-body');
                    if (target) {
                        target.innerHTML = diffBodyHtml(nextDiff);
                        icons(target);
                    }
                })
                .catch(function (err) {
                    toast('Błąd porównania: ' + err.message, 'error');
                    var target = overlay.querySelector('#pv-diff-body');
                    if (target) {
                        target.innerHTML =
                            '<p class="color-warn">Nie udało się wczytać porównania.</p>';
                    }
                })
                .finally(function () {
                    if (document.getElementById('pv-diff-modal')) setDiffBusy(overlay, false);
                });
        });
    }

    /** Przeładowanie formularza (next seq) + transferu + tabeli po zmianie taba. */
    async function switchType(newType, state) {
        state.current = newType;
        dockState.type = newType;
        setLubricantMainPage(newType);
        var versionsTitle = document.querySelector('[data-pv-versions-title]');
        if (versionsTitle) versionsTitle.textContent = versionSectionTitle(newType);
        var lubricantSection = document.getElementById('pv-lubricant-editor-section');
        if (lubricantSection) lubricantSection.hidden = newType !== 'lubricant';
        var tabs = document.getElementById('pv-type-tabs');
        if (tabs) {
            tabs.innerHTML = typeTabsHtml(newType);
            icons(tabs);
        }
        var manageable = canManage[newType] === true;
        var transfer = document.getElementById('pv-transfer');
        if (transfer) {
            transfer.innerHTML = transferHtml(newType);
            icons(transfer);
        }
        var lubricantLoading = newType === 'lubricant' ? loadLubricantEditor() : null;
        try {
            await refreshTable(newType, manageable);
            if (lubricantLoading) {
                await lubricantLoading;
                renderLubricantEditor();
            }
        } catch (e) {
            toast('Błąd odświeżenia: ' + e.message, 'error');
        }
        // Pasek w railu opisuje typ wybrany w railu (bez przestawiania osi siatki).
        if (document.getElementById('pv-dock-status')) {
            renderStatusStrip('pv-dock-status', newType).catch(function () {
                /* pasek jest dodatkiem */
            });
        }
        if (document.getElementById('pricelist-status-strip')) {
            renderStatusStrip('pricelist-status-strip', newType).catch(function () {
                /* pasek jest dodatkiem */
            });
        }
    }

    /**
     * Globalny panel wersji: jeden panel z tabami [Rury|Studnie|PRECO].
     * @param {string} type 'rury' | 'studnie' | 'preco' (preselekcja taba)
     */
    /**
     * Cold start (deep-link/odświeżenie) potrafi wywołać otwarcie panelu zanim
     * moduł ma w DOM `#section-pricelist` i zarejestrowane osie. Czekamy do
     * 3 s zamiast cicho rezygnować (panel wracał dopiero po ponownym kliknięciu).
     * @param {number} [timeoutMs]
     * @returns {Promise<HTMLElement|null>}
     */
    async function waitForDock(timeoutMs) {
        var deadline = Date.now() + (timeoutMs || 3000);
        for (;;) {
            var dock = ensureDock();
            if (dock && availableTypes().length) return dock;
            // Brak osi = nie ma czego pokazac w panelu; konczymy i pokazujemy blad.
            if (Date.now() >= deadline) return availableTypes().length ? dock : null;
            await new Promise(function (resolve) {
                window.setTimeout(resolve, 50);
            });
        }
    }

    async function openVersionsPanel(type) {
        var dock = await waitForDock();
        if (!dock) {
            toast('Nie udało się otworzyć panelu cennika — brak sekcji cennika', 'error');
            return null;
        }
        // Preselekcja tylko załadowanego modułu — inaczej fallback na pierwszy dostępny.
        if (!isAvailable(type)) type = availableTypes()[0];
        var manageable = canManage[type] === true;
        dockState.type = type;
        var tabs = document.getElementById('pv-type-tabs');
        if (tabs) {
            tabs.innerHTML = typeTabsHtml(type);
            icons(tabs);
        }
        var content = document.getElementById('pv-dock-content');
        if (content) content.innerHTML = dockHtml(type);
        setDockExpanded(true);
        icons(dock);
        wirePanel(dock, type);
        if (type === 'lubricant') loadLubricantEditor();
        refreshTable(type, manageable)
            .then(function () {
                if (type === 'lubricant') renderLubricantEditor();
            })
            .catch(function (e) {
                toast('Błąd odświeżenia: ' + e.message, 'error');
            });
        renderStatusStrip('pv-dock-status', type).catch(function () {
            /* pasek jest dodatkiem — brak /summary nie blokuje panelu */
        });
        return dock;
    }

    /** Zmiana zaznaczenia bez refetchu: karty + pasek akcji. */
    function rerenderCards(type) {
        var manageable = canManage[type] === true;
        var body = document.getElementById('pv-versions-body');
        if (body) body.innerHTML = renderRows(versionsByType[type] || [], manageable, type);
        renderActions(type, manageable);
        var dock = document.getElementById(DOCK_ID);
        if (dock) icons(dock);
    }

    function wirePanel(overlay, initialType) {
        var host = /** @type {any} */ (overlay);
        if (!host.__pvState) host.__pvState = { current: initialType };
        var state = host.__pvState;
        state.current = initialType;
        // Rail jest trwały — listenery wieszamy raz, nie po każdym renderze.
        if (host.__pvWired) return;
        host.__pvWired = true;
        document.addEventListener('click', function (e) {
            var addRateButton =
                e.target && e.target.closest
                    ? e.target.closest('[data-pv-lubricant-rate-add]')
                    : null;
            if (addRateButton) {
                try {
                    addLubricantRate();
                } catch (error) {
                    setLubricantStatus(
                        error instanceof Error ? error.message : 'Błąd dodawania DN.'
                    );
                }
                return;
            }
            var removeRateButton =
                e.target && e.target.closest
                    ? e.target.closest('[data-pv-lubricant-rate-remove]')
                    : null;
            if (removeRateButton) {
                try {
                    deleteLubricantRate(removeRateButton);
                } catch (error) {
                    setLubricantStatus(
                        error instanceof Error ? error.message : 'Błąd usuwania DN.'
                    );
                }
                return;
            }
            var lubricantEdit =
                e.target && e.target.closest ? e.target.closest('[data-pv-lubricant-edit]') : null;
            if (lubricantEdit) {
                openEditorFor('lubricant', 'konfigurację środka poślizgowego');
                return;
            }
            var lubricantSave =
                e.target && e.target.closest ? e.target.closest('[data-pv-lubricant-save]') : null;
            if (lubricantSave) saveLubricantEditor(lubricantSave);
        });
        overlay.addEventListener('click', function (e) {
            var yearToggle =
                e.target && e.target.closest ? e.target.closest('[data-pv-year-toggle]') : null;
            if (yearToggle) {
                var year = yearToggle.getAttribute('data-pv-year-toggle');
                var group = yearToggle.closest('.pv-year');
                if (year && group) {
                    var key = state.current + ':' + year;
                    var nextCollapsed = !group.classList.contains('is-collapsed');
                    collapsedYears[key] = nextCollapsed;
                    group.classList.toggle('is-collapsed', nextCollapsed);
                    yearToggle.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
                }
                return;
            }
            var resetBtn =
                e.target && e.target.closest ? e.target.closest('[data-pv-reset]') : null;
            if (resetBtn) {
                requestDefaultsReset(resetBtn.getAttribute('data-pv-reset'), state, resetBtn);
                return;
            }
            var tab = e.target && e.target.closest ? e.target.closest('[data-pv-tab]') : null;
            if (tab) {
                var next = tab.getAttribute('data-pv-tab');
                if (next && next !== state.current && isAvailable(next)) {
                    // #/cennik: każda oś wybiera swój główny widok w powłoce.
                    if (isCennikHost() && switchCennikType(next)) return;
                    switchType(next, state).catch(function (err) {
                        toast('Błąd przełączania typu: ' + err.message, 'error');
                    });
                }
                return;
            }
            var hideBtn =
                e.target && e.target.closest ? e.target.closest('[data-pv-hide-archived]') : null;
            if (hideBtn) {
                hideArchived[state.current] = !hideArchived[state.current];
                rerenderCards(state.current);
                return;
            }
            var card = e.target && e.target.closest ? e.target.closest('[data-pv-select]') : null;
            if (card) {
                var picked = card.getAttribute('data-pv-select');
                if (!picked) return;
                // Klik w już zaznaczony kafelek też pokazuje wersję — inaczej jedyna
                // wersja na osi (np. PRECO z samym ACTIVE) nie da się obejrzeć.
                if (picked !== selectedVersionId[state.current]) {
                    selectedVersionId[state.current] = picked;
                    rerenderCards(state.current);
                }
                openSelectedPreview(state.current);
                return;
            }
            var btn = e.target && e.target.closest ? e.target.closest('[data-pv-act]') : null;
            if (!btn) return;
            var type = state.current;
            var act = btn.getAttribute('data-pv-act');
            var id = btn.getAttribute('data-pv-id');
            if (act === 'close') closeVersionsPanel();
            else if (act === 'show-help') openHelpDialog();
            else if (act === 'edit') openVersionOrDraft(type);
            else if (act === 'diff' && id) openDiff(id, null, type);
            else if (act === 'label' && id) {
                var canonical = btn.getAttribute('data-pv-canonical') || '';
                var shown = btn.getAttribute('data-pv-label') || canonical;
                openLabelModal(
                    {
                        id: id,
                        version: canonical,
                        labelOverride: shown === canonical ? null : shown
                    },
                    type
                );
            } else if (act === 'publish' && id) {
                openPublishDialog(type, id);
            } else if (act === 'cancel-schedule' && id) {
                var scheduledName = btn.getAttribute('data-pv-version') || id;
                pvConfirm(
                    'Anulować wdrożenie wersji ' +
                        scheduledName +
                        '? Wersja wróci do szkicu i nie wejdzie w życie w zaplanowanej dacie.',
                    { title: 'Anuluj wdrożenie', okText: 'Anuluj wdrożenie', type: 'warning' }
                ).then(function (ok) {
                    if (!ok) return;
                    apiJson(API + '/' + encodeURIComponent(id) + '/cancel-schedule', authed('POST'))
                        .then(function () {
                            toast('Anulowano wdrożenie ' + scheduledName, 'success');
                            afterVersionChange(type, { reloadGrid: true });
                        })
                        .catch(function (err) {
                            toast(friendlyError('Błąd anulowania wdrożenia', err), 'error');
                        });
                });
            } else if (act === 'edit-note' && id) {
                openNoteModal(
                    'Edytuj notatki',
                    'Notatki (max 500 znaków, pustka czyści)…',
                    function (note) {
                        apiJson(API + '/' + encodeURIComponent(id), authed('PUT', { note: note }))
                            .then(function () {
                                window.closeModal('pv-note-modal');
                                toast('Notatki zapisane', 'success');
                                afterVersionChange(type);
                            })
                            .catch(function (err) {
                                toast('Błąd zapisu notatek: ' + err.message, 'error');
                            });
                    },
                    {
                        required: false,
                        initial: btn.getAttribute('data-pv-note') || '',
                        okText: 'Zapisz'
                    }
                );
            } else if (act === 'clone' && id) {
                var doClone = function () {
                    apiJson(API + '/' + encodeURIComponent(id) + '/clone-draft', authed('POST'))
                        .then(function (json) {
                            var v = json.version || {};
                            openEditorFor(type, v.version, true);
                        })
                        .catch(function (err) {
                            toast(friendlyError('Błąd klonowania', err), 'error');
                        });
                };
                var cloneMsg =
                    'Utworzyć wersję roboczą jako kopię tej wersji i przejść do jej edycji? Aktywna wersja nie zmieni się.';
                pvConfirm(cloneMsg, {
                    title: 'Utwórz kopię jako szkic',
                    okText: 'Utwórz i edytuj',
                    type: 'warning'
                }).then(function (ok) {
                    if (ok) doClone();
                });
            } else if (act === 'activate' && id) {
                var activateMsg =
                    'Ustawić ' +
                    (btn.getAttribute('data-pv-version') || id) +
                    ' jako obowiązujący cennik? Nowe oferty będą liczyć ceny z tej wersji, a dotychczasowe oferty zachowają swoje ceny.';
                pvConfirm(activateMsg, {
                    title: 'Ustaw jako aktywny',
                    okText: 'Ustaw',
                    type: 'warning'
                }).then(function (ok) {
                    if (!ok) return;
                    apiJson(API + '/' + encodeURIComponent(id) + '/active', authed('POST'))
                        .then(function () {
                            toast('Cennik obowiązujący zmieniony', 'success');
                            afterVersionChange(type, { reloadGrid: true });
                        })
                        .catch(function (err) {
                            toast(friendlyError('Błąd zmiany cennika', err), 'error');
                        });
                });
            } else if (act === 'delete' && id) {
                var versionName = btn.getAttribute('data-pv-version') || id;
                var doDelete = function () {
                    var wasEdited = false;
                    Promise.resolve(draftRef(type))
                        .then(function (ref) {
                            wasEdited = Boolean(ref && ref.id === id);
                            return apiJson(API + '/' + encodeURIComponent(id), authed('DELETE'));
                        })
                        .then(function () {
                            toast('Wersja ' + versionName + ' usunięta', 'success');
                            if (wasEdited) setEditing(type, false);
                            return afterVersionChange(type, { reloadGrid: wasEdited });
                        })
                        .catch(function (err) {
                            toast(friendlyError('Błąd usuwania', err), 'error');
                        });
                };
                var deleteMsg =
                    'Usunąć wersję ' +
                    versionName +
                    ' wraz z jej pozycjami? Usunięcie jest trwałe.';
                pvConfirm(deleteMsg, {
                    title: 'Usuń wersję',
                    okText: 'Usuń',
                    type: 'danger'
                }).then(function (ok) {
                    if (ok) doDelete();
                });
            }
        });
        // Karta to role="button" — Enter/Spacja zaznaczają jak klik.
        overlay.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            var card = e.target && e.target.closest ? e.target.closest('[data-pv-select]') : null;
            if (!card) return;
            e.preventDefault();
            card.click();
        });
    }

    /**
     * Pasek stanu w edytorze cennika (rury/studnie/preco): co admin edytuje
     * (szkic) vs co liczy oferta (wersja obowiązująca) + tryb edycji.
     * Read-only; dla nie-admina (403) pasek zostaje pusty. Jeden fetch /summary
     * na kilka wywołań — akcje unieważniają cache (clearSummaryCache).
     */
    var summaryCache = null;

    /** Referencja szkicu per typ (id + sha256) — `If-Match` i cel importu XLSX. */
    var draftRefs = {};

    function trackDraftRefs(json) {
        var types = (json && json.types) || {};
        Object.keys(TYPE_PREFIX).forEach(function (t) {
            draftRefs[t] = (types[t] && types[t].draft) || null;
        });
    }

    /** Po klonie/publikacji zmienia się summary i etykiety - czyścimy oba cache. */
    function clearSummaryCache() {
        summaryCache = null;
        labelCache = {};
        activeIdsByType = {};
        draftRefs = {};
    }

    /** Klucz sygnału „zmieniono obowiązujący cennik” między oknami/iframe. */
    var ACTIVE_PING_KEY = 'pv-active-changed';

    /** Rozgłoś zmianę aktywnego cennika — inne okna mają własny cache etykiet. */
    function broadcastActiveChange() {
        try {
            window.localStorage.setItem(ACTIVE_PING_KEY, String(Date.now()));
        } catch (_e) {
            // Brak storage (tryb prywatny) — inne okna odświeżą się po reloadzie.
        }
    }

    // Zmiana pinu w #/cennik nie unieważnia cache modułu rury/studnie (osobny
    // window). Bez tego banner proponuje nieaktualny cennik, a zapis bije 409.
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('storage', function (e) {
            if (!e || e.key !== ACTIVE_PING_KEY) return;
            clearSummaryCache();
        });
    }

    function fetchSummary() {
        if (!summaryCache) {
            summaryCache = apiJson('/api/pricelist-versions/summary', authed('GET'))
                .then(function (json) {
                    trackDraftRefs(json);
                    return json;
                })
                .catch(function () {
                    summaryCache = null;
                    return null;
                });
        }
        return summaryCache;
    }

    /** Szkic typu z summary albo null (brak szkicu / brak sieci). */
    async function draftRef(type) {
        var t = type || editorType;
        if (!(t in draftRefs)) await fetchSummary();
        return draftRefs[t] || null;
    }

    /**
     * Nagłówki warunkowego zapisu szkicu. Brak znanego sha = brak `If-Match`
     * (serwer przyjmie zapis — starszy klient nie jest blokowany).
     */
    async function draftHeaders(type) {
        var mode = versionEditMode(type);
        if (mode) {
            // Jawna edycja opublikowanej wersji: serwer podmienia jej wiersze.
            return {
                'If-Match': '"' + mode.sha256 + '"',
                'X-Pricelist-Version-Id': mode.id
            };
        }
        var ref = await draftRef(type);
        return ref && ref.sha256 ? { 'If-Match': '"' + ref.sha256 + '"' } : {};
    }

    function stripDate(iso) {
        try {
            return new Date(iso).toLocaleDateString('pl-PL');
        } catch (_e) {
            return iso || '';
        }
    }

    function stripDateTime(iso) {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleString('pl-PL', {
                dateStyle: 'short',
                timeStyle: 'short'
            });
        } catch (_e) {
            return iso;
        }
    }

    /** ` · zmiana 22.10.2026, 14:03` — adnotacja „kiedy ostatnio edytowany". */
    function lastChange(ref) {
        return ref && ref.updatedAt ? ' · zmiana ' + stripDateTime(ref.updatedAt) : '';
    }

    /* ===== TRYB EDYCJI (podgląd ↔ edycja szkicu) ===== */

    var STRIP_HOST_ID = 'pricelist-status-strip';
    /** Oś aktualnie wyświetlana w cenniku (PRECO dzieli kontener ze studniami). */
    var editorType = 'rury';
    /** Tryb edycji per oś: false = podgląd (siatka zablokowana), true = edycja szkicu. */
    var editModes = { rury: false, studnie: false, preco: false };
    var EDITOR_GRID = {
        rury: 'pricelist-body',
        studnie: 'studnie-pricelist-body',
        preco: 'studnie-pricelist-body',
        lubricant: 'pv-lubricant-editor'
    };
    var EDITOR_SAVE = {
        rury: 'btn-save-pricelist',
        studnie: 'btn-save-studnie-pricelist',
        preco: 'btn-save-preco',
        lubricant: 'pv-lubricant-save'
    };

    function isEditing(type) {
        return editModes[type] === true;
    }

    /**
     * Czy oś jest w trybie edycji cennika (hub #/cennik albo jawny „Edytuj").
     * Poza edycją moduł oferty jest wyłącznie podglądem: siatka pokazuje cennik
     * obowiązujący (ACTIVE), ten sam, z którego liczy oferta.
     * @param {string} type
     * @returns {boolean}
     */
    function isPricelistEditing(type) {
        return isEditing(type) || isCennikHost();
    }

    function setEditing(type, on) {
        var next = on === true;
        if (editModes[type] === next) return;
        editModes[type] = next;
        // Pasek stanu pokazuje „TRYB EDYCJI" + oś — musi się przerysować od razu,
        // także przy wejściu/wyjściu z edycji opublikowanej wersji.
        refreshStatusStrip(type);
    }

    /** Etykieta wersji edytowanej w miejscu (null = szkic/podgląd). */
    function versionEditLabel(type) {
        var mode = versionEditMode(type);
        return mode ? mode.label : null;
    }

    /** Krótka nazwa osi w pasku stanu — użytkownik ma widzieć, KTÓRY cennik edytuje. */
    var TYPE_SHORT = {
        rury: 'Rury',
        studnie: 'Studnie',
        preco: 'PRECO',
        lubricant: 'Srodek_poslizgowy'
    };

    /**
     * Cel importu/eksportu = wersja ZAZNACZONA na osi; bez zaznaczenia bieżący
     * szkic, a bez szkicu wersja obowiązująca. Null = brak jakiejkolwiek wersji.
     */
    async function transferVersion(type) {
        var picked = selectedVersion(type);
        if (picked) return picked;
        var json = await fetchSummary();
        var data = (json && json.types && json.types[type]) || {};
        return data.draft || data.active || null;
    }

    /** Popup przed transferem: JAKI cennik i co dokładnie się z nim stanie. */
    function transferConfirm(kind, type, v) {
        var axis = TYPE_SHORT[type] || type;
        var label = labelOf(v);
        var state = stateOf(v);
        var what =
            state === 'DRAFT'
                ? 'szkic'
                : state === 'ACTIVE'
                  ? 'wersję obowiązującą'
                  : state === 'SCHEDULED'
                    ? 'wersję zaplanowaną'
                    : 'wersję historyczną';
        var msg =
            kind === 'export'
                ? 'Eksport cennika ' +
                  axis +
                  ' — ' +
                  what +
                  ' ' +
                  label +
                  '. Plik XLSX będzie zawierał pozycje tej wersji wraz z jej numerem.'
                : 'Import do cennika ' +
                  axis +
                  ' — ' +
                  what +
                  ' ' +
                  label +
                  '. Wiersze z pliku trafią do siatki tej wersji, a „Zapisz” podmieni jej ceny.';
        if (kind !== 'export' && state !== 'DRAFT') {
            msg += ' To zmienia OPUBLIKOWANĄ wersję — istniejące oferty zachowają swoje pieczątki.';
        }
        return pvConfirm(msg, {
            title: (kind === 'export' ? 'Eksport cennika ' : 'Import do cennika ') + label,
            okText: kind === 'export' ? 'Eksportuj' : 'Importuj',
            type: kind === 'export' ? undefined : 'warning'
        });
    }

    /** Pobranie XLSX konkretnej wersji (serwer nazywa plik numerem cennika). */
    async function exportVersionXlsx(type, v) {
        var res = await fetch(API + '/' + encodeURIComponent(v.id) + '/export', {
            headers: typeof window.authHeaders === 'function' ? window.authHeaders() : {}
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var blob = await res.blob();
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = downloadNameFrom(
            res,
            'Cennik_' + (TYPE_SHORT[type] || type) + '_' + labelOf(v) + '.xlsx'
        );
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
            URL.revokeObjectURL(a.href);
            a.remove();
        }, 1000);
        return a.download;
    }

    /**
     * Wejście w edycję KONKRETNEJ wersji bez podmiany siatki — import z pliku
     * sam wypełnia siatkę, a „Zapisz” trafia do tej wersji (X-Pricelist-Version-Id).
     * Szkic nie idzie przez nagłówek wersji (serwer podmienia tylko opublikowane).
     */
    function enterVersionEditForImport(type, v) {
        if (!document.getElementById(EDITOR_GRID[type] || '')) return false;
        restoreOtherAxes(type);
        var cfg = GRID_STATE[type];
        if (cfg && !Object.prototype.hasOwnProperty.call(gridSnapshot, type)) {
            gridSnapshot[type] = cfg.read();
        }
        versionEdit = isEditableStatus(stateOf(v))
            ? null
            : { type: type, id: v.id, sha256: v.sha256 || '', label: labelOf(v) };
        setEditing(type, true);
        applyEditorLock(type);
        showVersionBar(type, v, true);
        syncHeaderVersion(labelOf(v));
        syncEditor(type);
        return true;
    }

    /** Wspólny stan przycisku zapisu osi: cel, etykieta i tooltip. */
    function saveButtonMeta(type) {
        var editing = isEditing(type);
        var versionLabel = versionEditLabel(type);
        // Etykieta zawsze „Zapisz" — cel (szkic/wersja) wynika z tooltipa i badge.
        var label = 'Zapisz';
        var title;
        if (!editing) {
            title = 'Najpierw wejdź w edycję: „Edytuj” w panelu wersji';
        } else if (versionLabel) {
            title = 'Zapis podmienia ceny wersji ' + versionLabel + ' — bez tworzenia nowej wersji';
        } else {
            title = 'Zapis tworzy lub aktualizuje szkic; publikacja w panelu wersji';
        }
        return { editing: editing, versionLabel: versionLabel, label: label, title: title };
    }

    /**
     * Podgląd = siatka `inert` (blokuje mysz, fokus i Tab), wyłączony „Zapisz"
     * i „Dodaj". Przycisk zapisu zostaje widoczny, żeby zawsze było jasne,
     * gdzie zapisać edytowany cennik — w podglądzie jest tylko wyszarzony.
     * PRECO: `inert` idzie na rozwinięcia accordionów, nie na całą siatkę —
     * inaczej nie da się rozwinąć DN i podejrzeć cen w podglądzie.
     */
    function applyEditorLock(type) {
        var editing = isEditing(type);
        var grid = document.getElementById(EDITOR_GRID[type] || '');
        if (grid) {
            var canEditGrid = editing;
            var sections = grid.querySelectorAll('.preco-accordion-body');
            Array.prototype.forEach.call(sections, function (el) {
                el.inert = !canEditGrid;
            });
            grid.querySelectorAll('.pricelist-flag-input').forEach(function (input) {
                input.disabled = !canEditGrid;
            });
            grid.inert = !canEditGrid && sections.length === 0;
            // Obrys siatki = ten sam sygnał co pasek „TRYB EDYCJI".
            grid.setAttribute('data-pv-editing', canEditGrid ? '1' : '0');
        }
        var saveBtn = document.getElementById(EDITOR_SAVE[type] || '');
        if (saveBtn) {
            saveBtn.classList.remove('hidden');
            saveBtn.disabled = !editing;
        }
        if (type === 'lubricant') renderLubricantEditor();
        var actions = document.getElementById('pv-grid-actions');
        if (actions) actions.setAttribute('data-axis', type);
        // Etykieta zależy od celu zapisu (szkic / opublikowana wersja) — helper osi.
        if (type === 'preco') {
            if (typeof window.updatePrecoSaveBtn === 'function') window.updatePrecoSaveBtn();
        } else if (type === 'studnie') {
            if (typeof window.updateStudnieSaveBtn === 'function') window.updateStudnieSaveBtn();
        } else if (typeof window.updateSaveBtn === 'function') {
            window.updateSaveBtn();
        }
    }

    function modeBtn(act, label, title) {
        return (
            '<button type="button" class="btn btn-secondary" data-pv-mode="' +
            act +
            '" title="' +
            escAttr(title) +
            '">' +
            esc(label) +
            '</button>'
        );
    }

    /**
     * Kafelek „Edytuj" — JEDEN builder dla sekcji wersji i paska trybu edycji.
     * Ten sam markup, ikona i etykieta; różni się tylko atrybutem akcji
     * (`data-pv-act` w panelu, `data-pv-mode` w edytorze) i stanem disabled.
     * @param {{act?: boolean, idAttr?: string, version?: string, disabled?: boolean, title: string}} o
     */
    function editTileHtml(o) {
        return (
            '<button type="button" class="btn btn-sm btn-secondary" ' +
            (o.act ? 'data-pv-act="edit"' : 'data-pv-mode="edit"') +
            (o.idAttr || '') +
            (o.version ? ' data-pv-version="' + escAttr(o.version) + '"' : '') +
            (o.disabled ? ' disabled' : '') +
            ' title="' +
            escAttr(o.title) +
            '"><i data-lucide="pencil"></i> Edytuj</button>'
        );
    }

    /** Tooltip kafelka „Edytuj" — wspólny dla panelu i paska trybu. */
    var EDIT_TILE_TITLE =
        'Przejdź do edytora cennika — zapis trafia do tego szkicu (LIVE bez zmian)';

    /** Pasek akcji cennika: kopia → edycja (publikacja jest w akcjach wersji na osi). */
    function editorActionsHtml(type, data) {
        var draft = data.draft || null;
        var active = data.active || null;
        var out = [];
        if (isEditing(type)) {
            out.push(
                modeBtn(
                    'cancel',
                    'Anuluj edycję',
                    'Wyjdź z edycji szkicu; niezapisane zmiany zostaną odrzucone'
                )
            );
        } else if (draft) {
            // Kopia kafelka z sekcji wersji — ten sam builder i ta sama akcja.
            out.push(editTileHtml({ title: EDIT_TILE_TITLE }));
        } else if (active) {
            out.push(
                modeBtn(
                    'copy',
                    'Utwórz kopię jako szkic',
                    'Utwórz szkic z obowiązującego cennika; wersja obowiązująca bez zmian'
                )
            );
        }
        return out.join(' ');
    }

    /**
     * Odświeża pasek akcji + blokadę siatki dla osi. Wołane po wejściu w cennik,
     * po zmianie zakładki i po każdej akcji (zapis/klon/publikacja/anulowanie).
     */
    async function syncEditor(type, json) {
        var t = type || editorType;
        editorType = t;
        var data;
        if (json) {
            data = (json.types || {})[t] || {};
        } else {
            var fetched = await fetchSummary();
            data = fetched ? (fetched.types || {})[t] || {} : {};
        }
        var host = document.getElementById('pv-mode-actions');
        if (host) {
            host.innerHTML = editorActionsHtml(t, data);
            icons(host);
        }
        applyEditorLock(t);
        return data;
    }

    /** Ponowne wczytanie siatki z serwera (anulowanie edycji bez zapisu). */
    function reloadEditorGrid(type) {
        if (type === 'rury') {
            // Pełne odświeżenie sekcji cennika (dane + render) — jedno źródło prawdy.
            if (typeof window.showSection === 'function') {
                window.showSection('pricelist');
                return;
            }
            if (typeof window.loadProducts === 'function') window.loadProducts();
            return;
        }
        if (type === 'preco') {
            if (typeof window.loadPrecoPricing === 'function') {
                // Edycja: dane edytora (szkic). Podgląd: cennik obowiązujący.
                window
                    .loadPrecoPricing({ source: isPricelistEditing('preco') ? 'draft' : 'active' })
                    .then(function () {
                        if (typeof window.renderPrecoPriceList === 'function') {
                            window.renderPrecoPriceList();
                        }
                    });
            }
            return;
        }
        if (type === 'lubricant') {
            loadLubricantEditor();
            return;
        }
        if (typeof window.refreshStudnieData === 'function') window.refreshStudnieData();
    }

    async function renderStatusStrip(hostId, type) {
        var host = document.getElementById(hostId);
        var stripType = type || editorType;
        // Pasek w module opisuje siatkę; pasek raila w #/cennik jest jedynym
        // źródłem stanu i steruje blokadą. W module nie przestawia osi siatki.
        var drivesEditor = hostId !== 'pv-dock-status' || isCennikHost();
        if (drivesEditor) editorType = stripType;
        var json = await fetchSummary();
        if (host) {
            if (!json) {
                host.innerHTML = '';
                host.setAttribute('data-editing', '0');
            } else {
                var data = (json.types || {})[stripType] || {};
                var axis = TYPE_SHORT[stripType] || stripType;
                var editing = isEditing(stripType);
                host.setAttribute('data-editing', editing ? '1' : '0');
                var parts = [];
                // Tryb edycji: wyraźny pasek, bo zapis idzie do wersji/szkicu,
                // a nie do ofert. Podgląd nie dostaje tego banera.
                if (editing) {
                    var editMode = versionEditMode(stripType);
                    var target = editMode
                        ? 'zapis podmienia ceny wersji <strong>' +
                          esc(editMode.label) +
                          '</strong> (bez tworzenia nowej wersji)'
                        : data.draft
                          ? 'zmiany idą do szkicu <strong>' +
                            esc(data.draft.version) +
                            '</strong> — oferty liczą z obowiązującego cennika'
                          : 'zapis utworzy szkic obowiązujący po publikacji';
                    parts.push(
                        '<div class="pv-edit-banner" role="status">✎ TRYB EDYCJI · ' +
                            esc(axis) +
                            ' — ' +
                            target +
                            '</div>'
                    );
                }
                // Środek jest konfiguracją, nie siatką produktów; pozostałe osie
                // w module oferty pokazują wersję obowiązującą.
                var editingGrid =
                    stripType === 'lubricant'
                        ? false
                        : stripType === 'studnie'
                          ? isEditing(stripType)
                          : isPricelistEditing(stripType);
                // A5: siatka pokazuje szkic, nie cennik obowiązujący — musi to być widoczne.
                if (data.draft && editingGrid) {
                    parts.push(
                        '<div class="pv-draft-banner">⚠ Siatka pokazuje szkic <strong>' +
                            esc(data.draft.version) +
                            '</strong>' +
                            (data.active
                                ? ' — oferty liczą z obowiązującej ' + esc(data.active.version)
                                : ' — brak wersji obowiązującej') +
                            '</div>'
                    );
                }
                // Etap 1: zapis do LIVE jest wyłączony (zawsze szkic/wersja) —
                // badge trybu LIVE nie ma już stanu, który mógłby go zapalić.
                if (data.draft && stripType === 'lubricant') {
                    parts.push(
                        '<span class="badge badge-muted" title="Konfiguracja robocza nie trafia do ofert do publikacji.">✎ Konfiguracja robocza ' +
                            esc(data.draft.version) +
                            esc(lastChange(data.draft)) +
                            '</span>'
                    );
                } else if (data.draft && editingGrid) {
                    parts.push(
                        '<span class="badge badge-muted" title="Szkic nie trafia do ofert do publikacji.">✎ Szkic ' +
                            esc(data.draft.version) +
                            esc(lastChange(data.draft)) +
                            '</span>'
                    );
                }
                if (stripType !== 'lubricant' && !editingGrid) {
                    // W ofercie siatka pokazuje cennik wersji pieczątki oferty
                    // (oferta odtwarza własne ceny), a nie zawsze ACTIVE.
                    var stampId = offerStamp(stripType);
                    var stampLabel = offerStampLabel(stripType);
                    if (stampId) {
                        var stampIsActive = !!(data.active && data.active.id === stampId);
                        parts.push(
                            '<span class="badge ' +
                                (stampIsActive ? 'badge-ok' : 'badge-warn') +
                                '" title="' +
                                (stampIsActive
                                    ? 'Siatka pokazuje cennik obowiązujący — oferta liczy z tej samej wersji.'
                                    : 'Siatka pokazuje cennik oferty (wersja archiwalna). Oferta liczy z tej wersji; nowe ceny wejdą przez „Przelicz do aktywnego”.') +
                                '">◉ Cennik oferty ' +
                                esc(stampLabel || stampId) +
                                (stampIsActive ? '' : ' (archiwalny)') +
                                '</span>'
                        );
                    } else {
                        parts.push(
                            isCennikHost() && stripType === 'studnie'
                                ? '<span class="badge badge-ok">◉ Podgląd zapisanej wersji Studni</span>'
                                : '<span class="badge badge-ok" title="Podgląd w module oferty: siatka pokazuje cennik obowiązujący, z którego liczy nowa oferta.">◉ Podgląd cennika oferty</span>'
                        );
                    }
                }
                if (data.active) {
                    parts.push(
                        '<span class="badge badge-ok" title="Obowiązuje oferty; zmiany w edytorze nie ruszają ofert do publikacji.">✓ Obowiązuje ' +
                            esc(data.active.version) +
                            ' (od ' +
                            esc(stripDate(data.active.effectiveFrom)) +
                            ')' +
                            esc(lastChange(data.active)) +
                            '</span>'
                    );
                } else {
                    parts.push('<span class="badge badge-muted">brak wersji obowiązującej</span>');
                }
                if (data.nextScheduled) {
                    parts.push(
                        '<span class="badge badge-info">◷ Do wdrożenia ' +
                            esc(data.nextScheduled.version) +
                            ' (od ' +
                            esc(stripDate(data.nextScheduled.effectiveFrom)) +
                            ')</span>'
                    );
                }
                host.innerHTML = parts.join(' ');
            }
        }
        return drivesEditor ? syncEditor(stripType, json) : undefined;
    }

    /** Odświeżenie paska + akcji po zapisie (bez przeładowania strony). */
    function refreshStatusStrip(type) {
        clearSummaryCache();
        var gridType = editorType;
        var dockType = type || gridType;
        var jobs = [renderStatusStrip(STRIP_HOST_ID, gridType)];
        if (document.getElementById('pv-dock-status')) {
            jobs.push(renderStatusStrip('pv-dock-status', dockType));
        }
        return Promise.all(jobs);
    }

    /* ===== AKCJE: kopia → edycja → publikacja ===== */

    function toLocalInput(date) {
        var d = date || new Date();
        var pad = function (n) {
            return String(n).padStart(2, '0');
        };
        return (
            d.getFullYear() +
            '-' +
            pad(d.getMonth() + 1) +
            '-' +
            pad(d.getDate()) +
            'T' +
            pad(d.getHours()) +
            ':' +
            pad(d.getMinutes())
        );
    }

    /** „Utwórz kopię jako szkic" — kopia ACTIVE; nie tworzy drugiego szkicu. */
    async function createDraftCopy(type) {
        var t = type || editorType;
        var json = await fetchSummary();
        var data = json ? (json.types || {})[t] || {} : {};
        if (data.draft) {
            setEditing(t, true);
            await syncEditor(t, json);
            toast('Szkic ' + data.draft.version + ' już istnieje — edytujesz go', 'info');
            return;
        }
        if (!data.active) {
            toast('Brak wersji obowiązującej — najpierw zapisz cennik', 'warning');
            return;
        }
        try {
            var res = await apiJson(
                API + '/' + encodeURIComponent(data.active.id) + '/clone-draft',
                authed('POST')
            );
            var created = (res && res.version) || {};
            setEditing(t, true);
            // Ta sama ścieżka co inne akcje na wersjach: lista w railu + siatka
            // z DRAFT. Bez tego karta nowego szkicu pojawiała się dopiero po F5.
            await afterVersionChange(t, { reloadGrid: true });
            toast(
                'Utworzono szkic ' + (created.version || '') + ' z ' + data.active.version,
                'success'
            );
        } catch (err) {
            toast(friendlyError('Błąd tworzenia szkicu', err), 'error');
        }
    }

    /** Dialog publikacji: data obowiązywania + nota + podgląd etykiety. */
    /**
     * Popup publikacji szkicu: wybór daty i godziny, od której cennik obowiązuje.
     * `versionId` = wersja kliknięta w pasku akcji (bez niego: bieżący szkic osi).
     */
    async function openPublishDialog(type, versionId) {
        var t = type || editorType;
        var draft = null;
        if (versionId) {
            var list = versionsByType[t];
            if (!list) {
                try {
                    list = await fetchFullList(t);
                } catch (e) {
                    toast('Błąd listy wersji: ' + e.message, 'error');
                    return;
                }
            }
            draft = list.filter(function (v) {
                return v.id === versionId;
            })[0];
            if (draft && !isEditableStatus(stateOf(draft))) {
                toast('Opublikować można tylko wersję roboczą', 'warning');
                return;
            }
        } else {
            var json = await fetchSummary();
            draft = ((json && json.types) || {})[t] && json.types[t].draft;
        }
        if (!draft) {
            toast('Brak szkicu do opublikowania', 'warning');
            return;
        }
        window.showModal({
            id: 'pv-publish-modal',
            titleId: 'pv-publish-title',
            html:
                '<div class="modal modal--publish">' +
                '<div class="modal-header"><h3 id="pv-publish-title"><i data-lucide="rocket" class="icon-16-accent"></i> Opublikuj szkic ' +
                esc(labelOf(draft) || draft.version) +
                '</h3>' +
                '<button class="btn-icon" aria-label="Zamknij" data-csp="closeModal" data-csp-args="[&quot;pv-publish-modal&quot;]"><i data-lucide="x"></i></button></div>' +
                '<div class="modal-body pv-publish-body">' +
                '<p class="pv-publish-lead">Wybierz datę i godzinę, od której ten cennik ma obowiązywać. Dotychczasowa wersja obowiązująca zostaje w historii.</p>' +
                '<div class="pv-publish-field"><label class="form-label" for="pv-publish-date">Obowiązuje od</label>' +
                '<input class="pv-publish-input" id="pv-publish-date" type="datetime-local">' +
                '<p class="pv-publish-hint" id="pv-publish-hint"></p></div>' +
                '<div class="pv-publish-field"><label class="form-label" for="pv-publish-note">Nota (opcjonalna)</label>' +
                '<input class="pv-publish-input" id="pv-publish-note" maxlength="500" placeholder="Opis zmiany (opcjonalnie)"></div>' +
                '<p class="pv-publish-error color-danger" id="pv-publish-error" role="alert"></p>' +
                '</div>' +
                '<div class="modal-footer"><button type="button" class="btn btn-secondary" id="pv-publish-cancel">Anuluj</button>' +
                '<button type="button" class="btn btn-primary" id="pv-publish-ok"><i data-lucide="rocket"></i> Opublikuj</button></div>' +
                '</div>'
        });
        var overlay = document.getElementById('pv-publish-modal');
        icons(overlay);
        var dateInput = document.getElementById('pv-publish-date');
        var noteInput = document.getElementById('pv-publish-note');
        var hint = document.getElementById('pv-publish-hint');
        var errBox = document.getElementById('pv-publish-error');
        var okBtn = document.getElementById('pv-publish-ok');
        var cancelBtn = document.getElementById('pv-publish-cancel');

        function showErr(msg) {
            if (errBox) errBox.textContent = msg || '';
        }

        function updateHint() {
            showErr('');
            if (!hint || !dateInput) return;
            var iso;
            try {
                iso = toUtcIso(dateInput.value);
            } catch (_e) {
                hint.textContent = 'Podaj datę i godzinę.';
                return;
            }
            var label = versionLabel(t, draft.seq, iso);
            hint.textContent = isPastDate(iso)
                ? 'Data w przeszłości — korekta wsteczna. Etykieta po publikacji: ' + label + '.'
                : 'Status: do wdrożenia od ' +
                  stripDateTime(iso) +
                  '. Etykieta po publikacji: ' +
                  label +
                  '.';
        }

        if (dateInput) {
            dateInput.value = toLocalInput(new Date());
            dateInput.addEventListener('input', updateHint);
        }
        updateHint();
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function () {
                if (typeof window.closeModal === 'function') window.closeModal('pv-publish-modal');
            });
        }
        if (okBtn) {
            okBtn.addEventListener('click', async function () {
                var iso;
                try {
                    iso = toUtcIso(dateInput ? dateInput.value : '');
                } catch (_e) {
                    showErr('Podaj prawidłową datę.');
                    return;
                }
                var note = noteInput ? String(noteInput.value || '').trim() : '';
                okBtn.disabled = true;
                try {
                    var res = await approveVersion(draft.id, { effectiveFrom: iso, note: note });
                    var published = (res && res.version) || {};
                    if (typeof window.closeModal === 'function')
                        window.closeModal('pv-publish-modal');
                    await afterVersionChange(t, { reloadGrid: true });
                    toast(
                        'Opublikowano ' +
                            (published.version || draft.version) +
                            ' — obowiązuje od ' +
                            stripDateTime(iso) +
                            (res && res.checksStale
                                ? ' — kontrola nieaktualna, sprawdź różnice'
                                : ''),
                        res && res.checksStale ? 'warning' : 'success'
                    );
                } catch (err) {
                    showErr(friendlyError('Błąd publikacji', err));
                    okBtn.disabled = false;
                }
            });
        }
    }

    /** Popup z pełną instrukcją cenników (kafelek w sekcji „Jak to działa”). */
    function openHelpDialog() {
        window.showModal({
            id: 'pv-help-modal',
            titleId: 'pv-help-title',
            html:
                '<div class="modal pv-help-modal">' +
                '<div class="modal-header"><h3 id="pv-help-title"><i data-lucide="book-open"></i> Jak działają cenniki</h3>' +
                '<button type="button" class="btn-icon" aria-label="Zamknij" data-csp="closeModal" data-csp-args="[&quot;pv-help-modal&quot;]"><i data-lucide="x"></i></button></div>' +
                '<div class="modal-body">' +
                '<section><h4>Oś czasu wersji</h4>' +
                '<p class="text-muted">Statusy wersji na osi czasu:</p>' +
                '<div class="pv-actions pv-legend" aria-label="Legenda statusów">' +
                statusBadge('ACTIVE') +
                statusBadge('SCHEDULED') +
                statusBadge('DRAFT') +
                statusBadge('ARCHIVED') +
                '</div>' +
                '<ul>' +
                '<li><strong>Obowiązuje</strong> — najnowsza opublikowana wersja, której data wejścia już minęła. Z niej liczą nowe oferty. Starszą wersję możesz wskazać ręcznie przyciskiem <strong>Ustaw jako aktywny</strong> — wtedy ona liczy oferty, choć na osi nadal ma etykietę <em>Historyczny</em>.</li>' +
                '<li><strong>Do wdrożenia</strong> — opublikowana wersja z datą przyszłą. Zaczyna obowiązywać sama w tej dacie: status wynika z daty, nie z zadania w tle.</li>' +
                '<li><strong>W przygotowaniu</strong> — szkic, dokładnie jeden na oś. Nie wpływa na oferty ani na obowiązujący cennik.</li>' +
                '<li><strong>Historyczny</strong> — opublikowana, wyparta przez nowszą. Służy do podglądu, porównania, eksportu i ewentualnego wskazania jako aktywna.</li>' +
                '</ul></section>' +
                '<section><h4>Jak edytować cennik</h4><ol>' +
                '<li>Otwórz <strong>Panel</strong> i zaznacz wersję na liście.</li>' +
                '<li>Kliknij <strong>Edytuj</strong> — szkic edytujesz normalnie, wersję opublikowaną edytujesz w miejscu (zmienia jej ceny).</li>' +
                '<li>Zmień ceny w siatce i kliknij <strong>Zapisz</strong> — tooltip przycisku pokazuje, do której wersji trafi zapis.</li>' +
                '<li>Szkic publikujesz przyciskiem <strong>Opublikuj roboczą</strong>, wybierając datę i godzinę wejścia w życie.</li>' +
                '</ol></section>' +
                '<section><h4>Jak utworzyć nowy cennik</h4><ul>' +
                '<li><strong>Kopia jako szkic</strong> — kopia dowolnej opublikowanej wersji do swobodnej edycji; obowiązujący cennik się nie zmienia.</li>' +
                '<li><strong>Transfer plików</strong> — eksport i import XLSX działają na wersji zaznaczonej na osi (bez zaznaczenia: szkic, a gdy szkicu nie ma — obowiązująca). Plik zawiera numer wersji; import wczytuje ceny do tej wersji i podmienia je po kliknięciu <strong>Zapisz</strong>.</li>' +
                '<li><strong>Cenniki domyślne</strong> — przywrócenie wczytuje seed do jednej wybranej osi (Rury / Studnie / PRECO / Środek poślizgowy) i wymaga osobnego zapisu. Zapis aktualizuje szkic lub jawnie edytowaną wersję; szkic zaczyna obowiązywać po publikacji.</li>' +
                '</ul></section>' +
                '<section><h4>Daty publikacji</h4><ul>' +
                '<li><strong>Data przyszła</strong> — wersja trafia do <em>Do wdrożenia</em> i obowiązuje od tej daty.</li>' +
                '<li><strong>Data przeszła</strong> — korekta wsteczna; notatka jest opcjonalna.</li>' +
                '<li><strong>Teraz</strong> — wersja obowiązuje od razu dla nowych ofert.</li>' +
                '<li>Ta sama data i godzina na jednej osi = kolizja („Kolizja daty obowiązywania”) — zmień termin.</li>' +
                '</ul></section>' +
                '<section><h4>Anulowanie i wycofanie</h4><ul>' +
                '<li><strong>Anuluj wdrożenie</strong> — tylko dla wersji <em>Do wdrożenia</em>: wraca do szkicu i nie wejdzie w zaplanowanej dacie.</li>' +
                '<li><strong>Ustaw jako aktywny</strong> — tylko wersja historyczna (opublikowana, data miniona); wymaga potwierdzenia.</li>' +
                '<li>Wersji obowiązującej nie usuniesz ani nie wycofasz — opublikuj nowszą albo wskaż inną jako aktywną. Nowa publikacja z datą bieżącą zdejmuje ręczne wskazanie.</li>' +
                '<li><strong>Usuń</strong> — szkic zawsze; <em>Do wdrożenia</em> i <em>Historyczny</em> tylko wtedy, gdy nie używa ich żadna oferta ani zamówienie.</li>' +
                '</ul></section>' +
                '<section><h4>Oferty a cennik</h4><p>Nowa oferta dostaje pieczęć obowiązującej wersji. Zamówienie dziedziczy pieczęć z powiązanej oferty, a bez oferty bierze wersję obowiązującą. Istniejące oferty i zamówienia nie przeliczają się po zmianie cennika — przeliczenie na aktywną wersję jest osobną, jawną akcją („Przelicz do aktywnego”).</p></section>' +
                '<section><h4>Bezpieczeństwo zapisu</h4><ul>' +
                '<li>Zapis jest chroniony sumą kontrolną SHA-256 wczytanej treści — równoległa zmiana kończy się komunikatem, że szkic lub wersja zmieniły się od czasu wczytania; odśwież dane i zapisz ponownie.</li>' +
                '<li>Może istnieć tylko jeden szkic na oś (Rury / Studnie / PRECO / Środek poślizgowy).</li>' +
                '<li>Wersji PRECO używanej przez wersję studni nie da się usunąć.</li>' +
                '<li>Zarządzanie wersjami wymaga roli administratora.</li>' +
                '</ul></section>' +
                '<p class="text-muted">Pełna instrukcja: <code>docs/CENNIKI-INSTRUKCJA-ADMINA.md</code></p>' +
                '<div class="pv-actions"><button type="button" class="btn btn-primary" data-csp="closeModal" data-csp-args="[&quot;pv-help-modal&quot;]">Zamknij</button></div>' +
                '</div></div>'
        });
        icons(document.getElementById('pv-help-modal'));
    }

    /** Jedna delegacja dla przycisków trybu (CSP-E: bez inline handlerów). */
    document.addEventListener('click', async function (event) {
        // Rail należy do sekcji „Cennik" — zmiana sekcji go zamyka.
        var navBtn =
            event.target && event.target.closest
                ? event.target.closest('.nav-btn[data-section]')
                : null;
        if (navBtn && navBtn.getAttribute('data-section') !== 'pricelist') {
            closeVersionsPanel();
        }
        var btn =
            event.target && event.target.closest ? event.target.closest('[data-pv-mode]') : null;
        if (!btn) return;
        var act = btn.getAttribute('data-pv-mode');
        var type = editorType;
        if (act === 'edit') {
            // Ta sama akcja co kafelek w sekcji wersji — bez własnej logiki.
            await openVersionOrDraft(type);
            return;
        }
        if (act === 'cancel') {
            var discard = function () {
                if (versionEditMode(type)) {
                    exitVersionEdit(type);
                    return;
                }
                setEditing(type, false);
                reloadEditorGrid(type);
                renderStatusStrip(STRIP_HOST_ID, type);
            };
            if (typeof window.appConfirm === 'function') {
                pvConfirm('Odrzucić niezapisane zmiany w szkicu?', {
                    okText: 'Odrzuć i wyjdź',
                    danger: true
                }).then(function (ok) {
                    if (ok) discard();
                });
            } else {
                discard();
            }
            return;
        }
        if (act === 'copy') {
            createDraftCopy(type);
            return;
        }
    });

    // Akcje siatki mają być widoczne od razu obok „Panel" — także gdy rail nigdy
    // nie był otwierany (ensureDock tworzy się dopiero przy otwarciu panelu).
    var gridActionsMounted = false;
    function bootGridActions() {
        if (gridActionsMounted) return;
        if (!document.getElementById('pv-grid-actions')) return;
        mountGridActions();
        gridActionsMounted = true;
        if (gridActionsObserver) gridActionsObserver.disconnect();
    }
    var gridActionsObserver = null;
    if (typeof document.addEventListener === 'function')
        document.addEventListener('DOMContentLoaded', bootGridActions);
    else bootGridActions();
    if (typeof window.addEventListener === 'function')
        window.addEventListener('load', bootGridActions);
    // Partial cennika bywa wstrzykiwany po load — czekamy na pojawienie się akcji.
    if (!gridActionsMounted && typeof MutationObserver === 'function' && document.documentElement) {
        gridActionsObserver = new MutationObserver(function () {
            bootGridActions();
        });
        gridActionsObserver.observe(document.documentElement, { childList: true, subtree: true });
    }

    window.pricelistVersions = {
        fetchLabels: fetchLabels,
        fetchLabelsByIds: fetchLabelsByIds,
        pickActiveLabel: pickActiveLabel,
        fetchFullList: fetchFullList,
        badgeHtml: badgeHtml,
        activeBadgeHtml: activeBadgeHtml,
        hydrateBadges: hydrateBadges,
        hydrateActiveBadges: hydrateActiveBadges,
        openVersionsPanel: openVersionsPanel,
        toggleVersionsPanel: toggleVersionsPanel,
        autoOpenVersionsPanel: autoOpenVersionsPanel,
        closeVersionsPanel: closeVersionsPanel,
        isVersionsPanelOpen: isVersionsPanelOpen,
        isCennikHost: isCennikHost,
        isPricelistEditing: isPricelistEditing,
        applyOfferPricelist: applyOfferPricelist,
        offerStamp: offerStamp,
        offerStampLabel: offerStampLabel,
        setOfferStamp: setOfferStamp,
        afterVersionChange: afterVersionChange,
        openDiff: openDiff,
        statusBadge: statusBadge,
        stateOf: stateOf,
        displayStatus: displayStatus,
        canPublish: canPublish,
        canDelete: canDelete,
        syncHeaderForTab: syncHeaderForTab,
        closeEditorPreview: closeEditorPreview,
        releaseEditorVersion: releaseEditorVersion,
        noteVersionSaved: noteVersionSaved,
        approveVersion: approveVersion,
        fetchChecks: fetchChecks,
        isPastDate: isPastDate,
        renderStatusStrip: renderStatusStrip,
        refreshStatusStrip: refreshStatusStrip,
        syncEditor: syncEditor,
        isEditing: isEditing,
        setEditing: setEditing,
        versionEditLabel: versionEditLabel,
        saveButtonMeta: saveButtonMeta,
        applyEditorLock: applyEditorLock,
        openPublishDialog: openPublishDialog,
        createDraftCopy: createDraftCopy,
        draftHeaders: draftHeaders,
        draftRef: draftRef,
        clearSummaryCache: clearSummaryCache,
        downloadNameFrom: downloadNameFrom,
        transferVersion: transferVersion,
        transferConfirm: transferConfirm,
        exportVersionXlsx: exportVersionXlsx,
        readVersionRows: readVersionRows,
        enterVersionEditForImport: enterVersionEditForImport,
        _apiJson: apiJson,
        _authed: authed
    };
})();
