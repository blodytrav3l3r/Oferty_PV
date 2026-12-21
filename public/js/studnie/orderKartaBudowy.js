// Zachowaj wybór ze starszej karty tylko na czas jej edycji.
const _setKartaProfileChoice = (id, savedValue) => {
    const select = document.getElementById(id);
    if (!select) return;
    select.querySelector?.('option[data-saved-choice]')?.remove();
    const selected = select.querySelector?.('option[selected]');
    const value = savedValue || selected?.value || select.options?.[0]?.value || '';
    if (
        value &&
        select.options &&
        !Array.from(select.options).some((item) => item.value === value)
    ) {
        const option = document.createElement('option');
        option.textContent = value;
        option.value = value;
        option.dataset.savedChoice = 'true';
        select.append(option);
    }
    select.value = value;
};

function _resetKartaBudowyForm() {
    const fields = [
        'step4-email-faktura',
        'step4-email-efaktura',
        'step4-offer-nr-input',
        'step4-adres-wysylki',
        'step4-ilosc-dni',
        'step4-ubezpieczenie',
        'step4-osoba-kontakt',
        'step4-invest-name',
        'step4-invest-postal-code',
        'step4-invest-city',
        'step4-invest-street',
        'step4-invest-location-description',
        'step4-build-contact-name',
        'step4-build-contact-phone',
        'step4-build-contact-email',
        'step4-client-number',
        'step4-client-name',
        'step4-client-nip',
        'step4-client-address',
        'step4-kaskada-uwagi',
        'step4-slepa-kineta-uwagi',
        'step4-data-zamowienia'
    ];
    fields.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    _setKartaProfileChoice('step4-rodzaj-transportu');
    _setKartaProfileChoice('step4-przejscia-szczelne');
    const textDefaults = {
        'step4-warunki-platnosci': 'przelew',
        'step4-zabezpieczenie-transportu': 'Nie dotyczy',
        'step4-wlasciwosci-betonu': 'C40/50',
        'step4-rodzaj-stopni': 'Nie dotyczy',
        'step4-rodzaj-studni': 'Nie dotyczy',
        'step4-uszczelka-studni': 'Brak',
        'step4-uszczelka-studni-auto': 'Brak',
        'step4-kineta': 'Brak',
        'step4-wysokosc-spocznika': 'Nie dotyczy',
        'step4-usytuowanie': 'Linia dolna',
        'step4-kaskada': 'Nie dotyczy',
        'step4-slepa-kineta': 'Nie dotyczy',
        'step4-redukcja-kinety': 'Nie dotyczy',
        'step4-przejscia-tulejowe': 'Nie dotyczy',
        'step4-przejscia-zamowione': 'Nie dotyczy',
        'step4-pozostale-wlasciwosci': ''
    };
    Object.keys(textDefaults).forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = textDefaults[id];
    });

    ['step4-rodzaj-stopni-inne', 'step4-uszczelka-studni-inne', 'step4-kineta-inne'].forEach(
        (id) => {
            const el = document.getElementById(id);
            if (el) el.value = '';
            const wrap = document.getElementById(id + '-wrap');
            if (wrap) wrap.style.display = 'none';
        }
    );

    setUszczelkaMode('auto');
}

let _kartaBudowyStep4ContextKey = null;

function _getKartaBudowyStep4ContextKey() {
    const pending =
        typeof pendingOrderCreationData !== 'undefined' ? pendingOrderCreationData : null;
    if (pending) {
        const offerId = pending.offer?.id || pending.offer?.number || 'offer';
        const selectedWellIds = (pending.selectedWells || [])
            .map((well) => well.id)
            .filter(Boolean)
            .sort()
            .join(',');
        return `pending:${offerId}:${selectedWellIds}`;
    }

    const editOrder =
        typeof orderEditMode !== 'undefined' && orderEditMode ? orderEditMode.order : null;
    if (editOrder) return `order:${editOrder.id || editOrder.orderNumber || 'editing'}`;

    return 'configuration';
}

function _enterKartaBudowyStep4() {
    const contextKey = _getKartaBudowyStep4ContextKey();
    if (_kartaBudowyStep4ContextKey === contextKey) return;

    const pending =
        typeof pendingOrderCreationData !== 'undefined' ? pendingOrderCreationData : null;
    const editOrder =
        typeof orderEditMode !== 'undefined' && orderEditMode ? orderEditMode.order : null;
    const primaryOfferNumber = pending?.offer?.number || editOrder?.offerNumber;
    initKartaBudowyStep4(primaryOfferNumber);
    _kartaBudowyStep4ContextKey = contextKey;
}

function _resetKartaBudowyStep4Context() {
    _kartaBudowyStep4ContextKey = null;
}

function _calcTransportCosts() {
    let tCost = 0,
        tWeight = 0,
        costPerTrip = 0;

    if (orderEditMode && orderEditMode.order) {
        const o = orderEditMode.order;
        tWeight = o.totalWeight || 0;
        if (o.wells) {
            o.wells.forEach((w) => {
                const wc =
                    typeof w.transportCost === 'number'
                        ? w.transportCost
                        : typeof w.frozenTransportCost === 'number'
                          ? w.frozenTransportCost
                          : 0;
                tCost += wc;
            });
        }
        if (tCost === 0 && Array.isArray(o.wellsExport)) {
            o.wellsExport.forEach((exp) => {
                tCost += typeof exp.transportCost === 'number' ? exp.transportCost : 0;
            });
        }
        costPerTrip = (parseFloat(o.transportKm) || 0) * (parseFloat(o.transportRate) || 0);
        if (tCost === 0 && costPerTrip > 0 && tWeight > 0) {
            const offerMode = o.transportMode || 'full';
            const count =
                typeof calcTransportCount === 'function'
                    ? calcTransportCount(tWeight, offerMode)
                    : Math.ceil(tWeight / MAX_TRANSPORT_WEIGHT);
            tCost = count * costPerTrip;
        }
    } else if (typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData) {
        const off = pendingOrderCreationData.offer;
        const sel = pendingOrderCreationData.selectedWells;
        if (sel) {
            sel.forEach(
                (w) =>
                    (tWeight += typeof calcWellStats === 'function' ? calcWellStats(w).weight : 0)
            );
        }
        const gWeight = off.totalWeight || 0;
        const gKm = parseFloat(off.transportKm) || 0;
        const gRate = parseFloat(off.transportRate) || 0;
        const offerMode = off.transportMode || 'full';
        const gCost =
            gKm > 0 && gRate > 0
                ? (typeof calcTransportCount === 'function'
                      ? calcTransportCount(gWeight, offerMode)
                      : Math.ceil(gWeight / MAX_TRANSPORT_WEIGHT)) *
                  gKm *
                  gRate
                : 0;
        if (gWeight > 0 && tWeight > 0) {
            tCost = gCost * (tWeight / gWeight);
        }
        costPerTrip = gKm * gRate;
    }

    return { tCost: Math.max(0, tCost), costPerTrip };
}

function _displayTransportCost(tCost, costPerTrip) {
    const wyliczonyTransportInput = document.getElementById('step4-wyliczony-transport');
    if (!wyliczonyTransportInput) return;
    const t = Math.max(0, tCost);
    const fmt = (v) =>
        v
            .toFixed(2)
            .replace('.', ',')
            .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

    if (t > 0 && costPerTrip > 0) {
        const count = Math.round((t / costPerTrip) * 1000) / 1000;
        const countLabel = count % 1 === 0 ? String(count) : count.toFixed(2).replace('.', ',');
        wyliczonyTransportInput.value = `${countLabel} x ${fmt(costPerTrip)} zł = ${fmt(t)} zł`;
    } else if (t > 0) {
        wyliczonyTransportInput.value = `${fmt(t)} zł`;
    } else {
        wyliczonyTransportInput.value = 'Brak transportu';
    }
}

/**
 * Wykrywa typ uszczelki per DN na podstawie studni w zamówieniu.
 * Typ z well.uszczelka (GASKET_TYPES), fallback inferUszczelkaType z configu
 * dla legacy zamówień bez pola well.uszczelka. Jawny 'brak'/nieznany typ
 * danego DN = brak wpisu (nie blokuje typów z innych studni tego DN).
 * @param {Array} wells studnie (order.wells albo pendingOrderCreationData.selectedWells)
 * @returns {string} np. "DN800: GSG, DN1000: SDV" albo "Brak"
 */
function detectUszczelkaPerDn(wells) {
    if (!Array.isArray(wells) || wells.length === 0) return 'Brak';
    const known =
        typeof GASKET_TYPES !== 'undefined' && Array.isArray(GASKET_TYPES)
            ? GASKET_TYPES
            : ['GSG', 'SDV', 'SDV PO', 'NBR'];
    const byDn = new Map();
    wells.forEach((w) => {
        if (!w) return;
        const dn = w.dn == null || w.dn === '' ? null : String(w.dn);
        if (!dn) return;
        let uType = null;
        if (typeof w.uszczelka === 'string' && known.includes(w.uszczelka)) {
            uType = w.uszczelka;
        } else if (typeof inferUszczelkaType === 'function') {
            try {
                uType = inferUszczelkaType(w);
            } catch (_e) {
                uType = null;
            }
        }
        if (!uType) return;
        if (!byDn.has(dn)) byDn.set(dn, new Set());
        byDn.get(dn).add(uType);
    });
    if (byDn.size === 0) return 'Brak';
    const sorted = [...byDn.keys()].sort((a, b) => {
        if (a === 'styczna') return 1;
        if (b === 'styczna') return -1;
        const na = parseFloat(a);
        const nb = parseFloat(b);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return String(a).localeCompare(String(b));
    });
    return sorted.map((dn) => `DN${dn}: ${[...byDn.get(dn)].join('/')}`).join(', ');
}

/**
 * Tryb pola uszczelki: 'auto' (per DN z konfiguracji) albo 'manual' (select).
 * Stan trzyma przycisk #step4-uszczelka-mode-btn (dataset.mode).
 * @returns {string}
 */
function getUszczelkaMode() {
    const btn = document.getElementById('step4-uszczelka-mode-btn');
    return btn && btn.dataset.mode === 'manual' ? 'manual' : 'auto';
}

function syncUszczelkaModeUI() {
    const isManual = getUszczelkaMode() === 'manual';
    const autoInput = document.getElementById('step4-uszczelka-studni-auto');
    const select = document.getElementById('step4-uszczelka-studni');
    const inneWrap = document.getElementById('step4-uszczelka-studni-inne-wrap');
    // Widoczne zawsze tylko jedno pole: auto-tekst albo select.
    if (autoInput) autoInput.style.display = isManual ? 'none' : '';
    if (select) select.style.display = isManual ? '' : 'none';
    if (inneWrap && (!isManual || (select && select.value !== 'Inne'))) {
        inneWrap.style.display = 'none';
    }
}

function setUszczelkaMode(mode) {
    const btn = document.getElementById('step4-uszczelka-mode-btn');
    const isManual = mode === 'manual';
    if (btn) {
        btn.dataset.mode = isManual ? 'manual' : 'auto';
        btn.textContent = isManual ? 'Ręcznie' : 'Auto';
        btn.style.background = isManual
            ? 'rgba(var(--accent2-rgb), 0.3)'
            : 'rgba(var(--accent2-rgb), 0.1)';
    }
    syncUszczelkaModeUI();
}

function handleUszczelkaModeToggle() {
    setUszczelkaMode(getUszczelkaMode() === 'manual' ? 'auto' : 'manual');
}

/**
 * Ustawia wartość uszczelki wraz z trybem. Zapisana wartość równa bieżącej
 * auto-detekcji → tryb auto; w przeciwnym razie manual (wartość spoza listy
 * opcji, np. per-DN sprzed edycji studni, ląduje w polu "Inne").
 */
function _applyUszczelkaValueWithMode(savedVal) {
    const select = document.getElementById('step4-uszczelka-studni');
    if (!select || savedVal === undefined || savedVal === null || savedVal === '') return;
    const autoText = (document.getElementById('step4-uszczelka-studni-auto')?.value || '').trim();
    if (savedVal === autoText) {
        setUszczelkaMode('auto');
        return;
    }
    setUszczelkaMode('manual');
    const opts = [...select.options].map((o) => o.value);
    if (opts.includes(savedVal)) {
        select.value = savedVal;
    } else {
        select.value = 'Inne';
        const inneInput = document.getElementById('step4-uszczelka-studni-inne');
        if (inneInput) inneInput.value = savedVal;
    }
    const wrap = document.getElementById('step4-uszczelka-studni-inne-wrap');
    if (wrap) wrap.style.display = select.value === 'Inne' ? 'block' : 'none';
}

function _detectWellParams() {
    const result = {
        stopnie: 'Nie dotyczy',
        rodzajStudni: 'Nie dotyczy',
        uszczelkaPerDn: 'Brak',
        kineta: 'Brak',
        wysokoscSpocznika: 'Nie dotyczy',
        pozostale: []
    };

    const wellsToDetect =
        typeof orderEditMode !== 'undefined' && orderEditMode && orderEditMode.order
            ? orderEditMode.order.wells
            : typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData
              ? pendingOrderCreationData.selectedWells
              : [];

    if (!wellsToDetect || wellsToDetect.length === 0) return result;

    let hasNierdzewna = false,
        hasDrabinka = false,
        hasBrak = false;
    let hasZelbet = false,
        hasBetonStudnia = false;
    let hasPrecoTop = false,
        hasPreco = false,
        hasBetonKineta = false;
    let spocznikHFound = null;

    wellsToDetect.forEach((w) => {
        if (w.stopnie === 'nierdzewna') hasNierdzewna = true;
        else if (w.stopnie === 'drabinka') hasDrabinka = true;
        else if (w.stopnie === 'brak') hasBrak = true;

        if (
            w.dennicaMaterial === 'zelbetowa' ||
            w.nadbudowa === 'zelbetowa' ||
            w.material === 'zelbetowa'
        )
            hasZelbet = true;
        else if (
            w.dennicaMaterial === 'betonowa' ||
            w.nadbudowa === 'betonowa' ||
            w.material === 'betonowa'
        )
            hasBetonStudnia = true;

        if (w.kineta === 'precotop') hasPrecoTop = true;
        else if (w.kineta === 'preco') hasPreco = true;
        else if (w.kineta === 'beton') hasBetonKineta = true;

        if (w.spocznikH && w.spocznikH !== 'brak') spocznikHFound = w.spocznikH;

        if (
            w.agresjaChemiczna &&
            w.agresjaChemiczna !== 'brak' &&
            !result.pozostale.includes(w.agresjaChemiczna)
        ) {
            result.pozostale.push(w.agresjaChemiczna);
        }
        if (
            w.agresjaMrozowa &&
            w.agresjaMrozowa !== 'brak' &&
            !result.pozostale.includes(w.agresjaMrozowa)
        ) {
            result.pozostale.push(w.agresjaMrozowa);
        }
    });

    if (hasNierdzewna) result.stopnie = 'Drabinka nierdzewna';
    else if (hasDrabinka) result.stopnie = 'Drabinka';
    else if (hasBrak) result.stopnie = 'Brak';

    if (hasZelbet) result.rodzajStudni = 'Żelbet';
    else if (hasBetonStudnia) result.rodzajStudni = 'Beton';

    if (hasPrecoTop) result.kineta = 'PrecoTop';
    else if (hasPreco) result.kineta = 'Preco';
    else if (hasBetonKineta) result.kineta = 'Beton';

    if (spocznikHFound) result.wysokoscSpocznika = spocznikHFound;

    result.uszczelkaPerDn = detectUszczelkaPerDn(wellsToDetect);

    return result;
}

function _applyDetectedParams(detected) {
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    };
    setVal('step4-rodzaj-stopni', detected.stopnie);
    setVal('step4-rodzaj-studni', detected.rodzajStudni);
    const uszczelkaAutoEl = document.getElementById('step4-uszczelka-studni-auto');
    if (uszczelkaAutoEl) uszczelkaAutoEl.value = detected.uszczelkaPerDn || 'Brak';
    const uszczelkaSelect = document.getElementById('step4-uszczelka-studni');
    if (uszczelkaSelect) uszczelkaSelect.value = 'Brak';
    setUszczelkaMode('auto');
    setVal('step4-kineta', detected.kineta);
    setVal('step4-wysokosc-spocznika', detected.wysokoscSpocznika);
    setVal('step4-usytuowanie', 'Linia dolna');
    setVal('step4-kaskada', 'Nie dotyczy');
    setVal('step4-kaskada-uwagi', '');
    setVal('step4-slepa-kineta', 'Nie dotyczy');
    setVal('step4-slepa-kineta-uwagi', '');
    setVal('step4-redukcja-kinety', 'Nie dotyczy');
    setVal('step4-przejscia-tulejowe', 'Nie dotyczy');
    setVal('step4-przejscia-szczelne', 'Nie dotyczy');
    setVal('step4-wlasciwosci-betonu', 'C40/50');
    setVal('step4-pozostale-wlasciwosci', detected.pozostale ? detected.pozostale.join(', ') : '');
    setVal('step4-przejscia-zamowione', 'Nie dotyczy');
    setVal('step4-data-zamowienia', '');
}

function _getExistingKartaBudowyData() {
    if (
        typeof orderEditMode !== 'undefined' &&
        orderEditMode &&
        orderEditMode.order &&
        orderEditMode.order.kartaBudowy
    ) {
        return orderEditMode.order.kartaBudowy;
    }
    if (
        typeof pendingOrderCreationData !== 'undefined' &&
        pendingOrderCreationData &&
        pendingOrderCreationData.kartaBudowyTemplate
    ) {
        return pendingOrderCreationData.kartaBudowyTemplate;
    }
    return null;
}

function _applyExistingKartaBudowyData(existingData, primaryOfferNumber) {
    if (!existingData) {
        if (primaryOfferNumber) {
            const el = document.getElementById('step4-offer-nr-input');
            if (el) el.value = primaryOfferNumber;
        }
        return;
    }

    const mappings = [
        'emailFaktura',
        'emailEfaktura',
        'adresWysylki',
        'iloscDni',
        'ubezpieczenie',
        'wyliczonyTransport',
        'wysokoscSpocznika',
        'usytuowanie',
        'kaskada',
        'kaskadaUwagi',
        'slepaKineta',
        'slepaKinetaUwagi',
        'redukcjaKinety',
        'przejsciaTulejowe',
        'wlasciwosciBetonu',
        'pozostaleWlasciwosci',
        'przejsciaZamowione',
        'dataZamowienia',
        'uwagiOgolne'
    ];
    mappings.forEach((field) => {
        const inputId = 'step4-' + field.replace(/([A-Z])/g, '-$1').toLowerCase();
        const el = document.getElementById(inputId);
        if (el && existingData[field]) el.value = existingData[field];
    });

    window.ClientContacts.kartaBudowy.restore(existingData);
    _setKartaProfileChoice('step4-rodzaj-transportu', existingData.rodzajTransportu);
    _setKartaProfileChoice('step4-przejscia-szczelne', existingData.przejsciaSzczelne);

    const selectMappings = [
        { field: 'warunkiPlatnosci', id: 'step4-warunki-platnosci' },
        { field: 'zabezpieczenieTransportu', id: 'step4-zabezpieczenie-transportu' },
        { field: 'rodzajStudni', id: 'step4-rodzaj-studni' }
    ];
    selectMappings.forEach(({ field, id }) => {
        const el = document.getElementById(id);
        if (el && existingData[field]) el.value = existingData[field];
    });

    ['rodzajStopni', 'uszczelkaStudni', 'kineta'].forEach((field) => {
        const inputId = 'step4-' + field.replace(/([A-Z])/g, '-$1').toLowerCase();
        const el = document.getElementById(inputId);
        if (el && existingData[field]) {
            // Uszczelka ma własny tryb Auto/Ręcznie — restore przez helper.
            if (field === 'uszczelkaStudni') {
                _applyUszczelkaValueWithMode(existingData[field]);
                return;
            }
            el.value = existingData[field];
            if (existingData[field] === 'Inne') {
                const wrap = document.getElementById(inputId + '-inne-wrap');
                if (wrap) wrap.style.display = 'block';
                const inneInput = document.getElementById(inputId + '-inne');
                if (inneInput) inneInput.value = existingData[field + 'Inne'] || '';
            }
        }
    });

    if (existingData.offerNumbers && existingData.offerNumbers.length > 0) {
        const el = document.getElementById('step4-offer-nr-input');
        if (el) el.value = existingData.offerNumbers.join(', ');
    } else if (primaryOfferNumber) {
        const el = document.getElementById('step4-offer-nr-input');
        if (el) el.value = primaryOfferNumber;
    }
}

function _generateDefaultUwagi() {
    const uwagiEl = document.getElementById('step4-uwagi-ogolne');
    if (!uwagiEl || uwagiEl.value) return;

    const selectedWells = pendingOrderCreationData
        ? pendingOrderCreationData.selectedWells
        : typeof orderEditMode !== 'undefined' && orderEditMode && orderEditMode.order
          ? orderEditMode.order.wells
          : [];
    if (selectedWells.length === 0 || typeof wellDiscounts === 'undefined') return;

    const lines = [];
    const precoDiscounts = new Set();
    const pehdDiscounts = new Set();
    const paintingLines = new Set();

    const uniqueDns = [...new Set(selectedWells.map((w) => w.dn))];
    uniqueDns.forEach((dn) => {
        const discountKey = dn === 'styczna' ? 'styczne' : dn;
        const d = wellDiscounts[discountKey];
        if (d) {
            const den = parseFloat(d.dennica || 0);
            const nad = parseFloat(d.nadbudowa || 0);
            const pre = parseFloat(d.preco || 0);
            const pehd = parseFloat(d.pehd || 0);

            const parts = [];
            if (den > 0) parts.push(`Dennica: ${den.toFixed(2).replace('.', ',')}%`);
            if (nad > 0) parts.push(`Nadbudowa: ${nad.toFixed(2).replace('.', ',')}%`);
            ['E600', 'F900'].forEach((cls) => {
                const denCls = parseFloat(d['dennica' + cls] || 0);
                const nadCls = parseFloat(d['nadbudowa' + cls] || 0);
                const zwCls = parseFloat(d['zwienczenie' + cls] || 0);
                if (denCls > 0)
                    parts.push(`${cls} Dennica: ${denCls.toFixed(2).replace('.', ',')}%`);
                if (nadCls > 0)
                    parts.push(`${cls} Nadbudowa: ${nadCls.toFixed(2).replace('.', ',')}%`);
                if (zwCls > 0)
                    parts.push(`${cls} Zakończenie: ${zwCls.toFixed(2).replace('.', ',')}%`);
            });

            if (parts.length > 0) {
                const label = dn === 'styczna' ? 'Styczne' : `DN${dn}`;
                lines.push(`${label} ${parts.join(', ')}`);
            }
            if (pre > 0) precoDiscounts.add(pre);
            if (pehd > 0) pehdDiscounts.add(pehd);
        }
    });

    selectedWells.forEach((w) => {
        if (w.malowanieW && w.malowanieW !== 'brak') {
            const price = fmt(roundMoney(parseFloat(w.malowanieWewCena || 0)));
            paintingLines.add(`Malowanie wewnątrz (${w.malowanieW}): ${price} PLN/m²`);
        }
        if (w.malowanieZ && w.malowanieZ !== 'brak') {
            const price = fmt(roundMoney(parseFloat(w.malowanieZewCena || 0)));
            paintingLines.add(`Malowanie zewnątrz (${w.malowanieZ}): ${price} PLN/m²`);
        }
    });

    precoDiscounts.forEach((pre) => lines.push(`Preco: ${pre.toFixed(2).replace('.', ',')}%`));
    pehdDiscounts.forEach((pehd) =>
        lines.push(`Wkładka PEHD: ${pehd.toFixed(2).replace('.', ',')}%`)
    );
    paintingLines.forEach((pl) => lines.push(pl));

    if (lines.length > 0) {
        uwagiEl.value = lines.join('\n');
    }
}

function initKartaBudowyStep4(primaryOfferNumber) {
    _przejsciaInitialized = false;
    _resetKartaBudowyForm();

    const pending =
        typeof pendingOrderCreationData !== 'undefined' ? pendingOrderCreationData : null;
    const editOrder =
        typeof orderEditMode !== 'undefined' && orderEditMode ? orderEditMode.order : null;
    window.ClientContacts.kartaBudowy.prefill(pending?.offer || editOrder || {});

    const transport = _calcTransportCosts();
    _displayTransportCost(transport.tCost, transport.costPerTrip);

    const detected = _detectWellParams();
    _applyDetectedParams(detected);

    const existingData = _getExistingKartaBudowyData();
    _applyExistingKartaBudowyData(existingData, primaryOfferNumber);

    // Przełącznik Auto/Ręcznie działa przez inline onclick → handleUszczelkaModeToggle.
    syncUszczelkaModeUI();

    if (typeof renderKartaBudowyCopyOptions === 'function') {
        renderKartaBudowyCopyOptions();
    }
    renderPrzejsciaDetailsTable(existingData ? existingData.przejsciaDetails : null);

    _generateDefaultUwagi();
}

async function step4NextAction() {
    const kartaData = collectKartaBudowyDataStep4();

    // Scenariusz 1: Edycja istniejącego zamówienia — zapisz kartę i przejdź do kroku 5
    if (typeof orderEditMode !== 'undefined' && orderEditMode && orderEditMode.order) {
        orderEditMode.order.kartaBudowy = kartaData;
        goToWizardStep(5);
        return;
    }

    // Scenariusz 2: Tworzenie nowego zamówienia — finalizuj z zebranymi danymi
    if (typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData) {
        const { offer, selectedWells } = pendingOrderCreationData;
        pendingOrderCreationData = null;
        await finalizeOrderFromOffer(offer, selectedWells, kartaData);
        return;
    }

    // Scenariusz 3: Fallback — po prostu przejdź do kroku 5
    goToWizardStep(5);
}

function getKartaBudowyCopyOrders() {
    if (typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData) {
        return pendingOrderCreationData.kartaBudowyTemplateOrders || [];
    }
    if (typeof orderEditMode !== 'undefined' && orderEditMode && orderEditMode.order) {
        const offerId =
            orderEditMode.order.offerId ||
            orderEditMode.order.offerStudnieId ||
            editingOfferIdStudnie;
        return getOrdersForOffer(offerId).filter(
            (order) => String(order.id) !== String(orderEditMode.order.id)
        );
    }
    return [];
}

async function showKartaBudowyCopyPicker() {
    if (!ordersStudnie) {
        ordersStudnie = await loadOrdersStudnie();
    }

    renderKartaBudowyCopyOptions();

    const copySelect = document.getElementById('step4-copy-order-select');
    const orders = getKartaBudowyCopyOrders();

    if (!orders.some((order) => order.kartaBudowy)) {
        if (typeof showToast === 'function') {
            showToast('Brak zamówień z zapisaną Kartą Budowy dla tej oferty.', 'info');
        }
        return;
    }

    if (copySelect) copySelect.focus();
}

function renderKartaBudowyCopyOptions() {
    const copySelect = document.getElementById('step4-copy-order-select');
    const copyButton = document.getElementById('step4-copy-toggle-btn');
    const helpText = document.getElementById('step4-copy-order-help');
    const orders =
        typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData
            ? pendingOrderCreationData.kartaBudowyTemplateOrders || []
            : getKartaBudowyCopyOrders();

    if (!copySelect) return;

    if (!orders || orders.length === 0) {
        copySelect.innerHTML = '<option>Brak zamówień do kopiowania</option>';
        copySelect.disabled = true;
        if (copyButton) copyButton.disabled = true;
        if (helpText)
            helpText.textContent = 'Brak wcześniejszych zamówień powiązanych z tą ofertą.';
        return;
    }

    const optionsHtml = [`<option value="">Wybierz kartę budowy do skopiowania</option>`].concat(
        orders.map((order) => {
            const label = order.orderNumber
                ? order.orderNumber
                : order.id
                  ? order.id.substring(0, 8)
                  : 'Brak numeru';
            const suffix = order.kartaBudowy ? '' : ' (brak karty budowy)';
            return `<option value="${escapeHtmlAttr(order.id)}"${order.kartaBudowy ? '' : ' disabled'}>${escapeHtml(label)}${suffix}</option>`;
        })
    );

    copySelect.innerHTML = optionsHtml.join('');
    copySelect.disabled = false;
    if (copyButton) copyButton.disabled = !orders.some((order) => order.kartaBudowy);
    if (helpText)
        helpText.textContent =
            'Wybierz istniejące zamówienie, aby skopiować jego dane Karty Budowy.';
}

function copyKartaBudowyFromOrder() {
    const copySelect = document.getElementById('step4-copy-order-select');
    if (!copySelect) return;

    const orderId = copySelect.value;
    if (!orderId) {
        if (typeof showToast === 'function') {
            showToast('Wybierz zamówienie do skopiowania.', 'error');
        }
        return;
    }

    const orders =
        typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData
            ? pendingOrderCreationData.kartaBudowyTemplateOrders || []
            : getKartaBudowyCopyOrders();
    const sourceOrder = orders.find((order) => String(order.id) === String(orderId));

    if (!sourceOrder) {
        if (typeof showToast === 'function') {
            showToast('Nie znaleziono wybranego zamówienia.', 'error');
        }
        return;
    }

    if (!sourceOrder.kartaBudowy) {
        if (typeof showToast === 'function') {
            showToast('Wybrane zamówienie nie ma zapisanych danych Karty Budowy.', 'error');
        }
        return;
    }

    applyCopiedKartaBudowyData({ ...sourceOrder, ...sourceOrder.kartaBudowy });

    if (typeof pendingOrderCreationData !== 'undefined' && pendingOrderCreationData) {
        pendingOrderCreationData.kartaBudowyTemplate = collectKartaBudowyDataStep4();
    }

    if (typeof showToast === 'function') {
        showToast(
            `Skopiowano dane Karty Budowy z zamówienia ${sourceOrder.orderNumber || sourceOrder.id.substring(0, 8)}.`,
            'success'
        );
    }
}

function applyCopiedKartaBudowyData(sourceData) {
    if (!sourceData) return;

    const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (!el || value === undefined || value === null) return;
        el.value = value;
    };
    const setSelect = (id, value) => {
        const el = document.getElementById(id);
        if (!el || value === undefined || value === null || value === '') return;
        el.value = value;
    };

    setValue('step4-email-faktura', sourceData.emailFaktura || '');
    setValue('step4-email-efaktura', sourceData.emailEfaktura || '');
    if (Array.isArray(sourceData.offerNumbers) && sourceData.offerNumbers.length > 0) {
        setValue('step4-offer-nr-input', sourceData.offerNumbers.join(', '));
    }
    setValue('step4-adres-wysylki', sourceData.adresWysylki || '');
    setSelect('step4-warunki-platnosci', sourceData.warunkiPlatnosci);
    setValue('step4-ilosc-dni', sourceData.iloscDni || '');
    setValue('step4-ubezpieczenie', sourceData.ubezpieczenie || '');
    setValue('step4-wyliczony-transport', sourceData.wyliczonyTransport || '');
    window.ClientContacts.kartaBudowy.restore(sourceData);
    setSelect('step4-zabezpieczenie-transportu', sourceData.zabezpieczenieTransportu);
    if (sourceData.rodzajTransportu) {
        _setKartaProfileChoice('step4-rodzaj-transportu', sourceData.rodzajTransportu);
    }
    setSelect('step4-rodzaj-stopni', sourceData.rodzajStopni);
    setValue('step4-rodzaj-stopni-inne', sourceData.rodzajStopniInne || '');
    setSelect('step4-rodzaj-studni', sourceData.rodzajStudni);
    _applyUszczelkaValueWithMode(sourceData.uszczelkaStudni);
    setValue('step4-uszczelka-studni-inne', sourceData.uszczelkaStudniInne || '');
    setSelect('step4-kineta', sourceData.kineta);
    setValue('step4-kineta-inne', sourceData.kinetaInne || '');
    setSelect('step4-wysokosc-spocznika', sourceData.wysokoscSpocznika);
    setSelect('step4-usytuowanie', sourceData.usytuowanie);
    setSelect('step4-kaskada', sourceData.kaskada);
    setValue('step4-kaskada-uwagi', sourceData.kaskadaUwagi || '');
    setSelect('step4-slepa-kineta', sourceData.slepaKineta);
    setValue('step4-slepa-kineta-uwagi', sourceData.slepaKinetaUwagi || '');
    setSelect('step4-redukcja-kinety', sourceData.redukcjaKinety);
    setSelect('step4-przejscia-tulejowe', sourceData.przejsciaTulejowe);
    if (sourceData.przejsciaSzczelne) {
        _setKartaProfileChoice('step4-przejscia-szczelne', sourceData.przejsciaSzczelne);
    }
    setSelect('step4-wlasciwosci-betonu', sourceData.wlasciwosciBetonu);
    setValue('step4-pozostale-wlasciwosci', sourceData.pozostaleWlasciwosci || '');
    setSelect('step4-przejscia-zamowione', sourceData.przejsciaZamowione);
    setValue('step4-data-zamowienia', sourceData.dataZamowienia || '');
    setValue('step4-uwagi-ogolne', sourceData.uwagiOgolne || '');

    const toggleOther = (selectId, wrapId) => {
        const select = document.getElementById(selectId);
        const wrap = document.getElementById(wrapId);
        if (select && wrap) wrap.style.display = select.value === 'Inne' ? 'block' : 'none';
    };
    toggleOther('step4-rodzaj-stopni', 'step4-rodzaj-stopni-inne-wrap');
    toggleOther('step4-uszczelka-studni', 'step4-uszczelka-studni-inne-wrap');
    toggleOther('step4-kineta', 'step4-kineta-inne-wrap');

    mergeCopiedCustomPrzejscia(sourceData.przejsciaDetails);
}

function mergeCopiedCustomPrzejscia(sourceDetails) {
    if (!Array.isArray(sourceDetails)) return;

    _syncCustomRowsFromDOM();
    const copiedCustomRows = sourceDetails
        .filter((row) => row && row.source !== 'offer' && row.rodzaj)
        .map((row) => ({
            rodzaj: row.rodzaj || '',
            dnOd: row.dnOd ?? '',
            dnDo: row.dnDo ?? '',
            uwagi: row.uwagi || '',
            czyPrzejscie: row.czyPrzejscie || 'TAK',
            source: 'custom'
        }));

    copiedCustomRows.forEach((row) => {
        const exists = _customPrzejscieRows.some(
            (current) =>
                String(current.rodzaj || '') === String(row.rodzaj || '') &&
                String(current.dnOd || '') === String(row.dnOd || '') &&
                String(current.dnDo || '') === String(row.dnDo || '') &&
                String(current.uwagi || '') === String(row.uwagi || '')
        );
        if (!exists) _customPrzejscieRows.push(row);
    });

    renderPrzejsciaDetailsTable(null);
}

/** Zbiera dane z formularza Kroku 4 */
function collectKartaBudowyDataStep4() {
    const emailFaktura = (document.getElementById('step4-email-faktura')?.value || '').trim();
    const emailEfaktura = (document.getElementById('step4-email-efaktura')?.value || '').trim();
    const offerInput = document.getElementById('step4-offer-nr-input')?.value || '';
    const uwagiOgolne = (document.getElementById('step4-uwagi-ogolne')?.value || '').trim();
    const adresWysylki = (document.getElementById('step4-adres-wysylki')?.value || '').trim();
    const warunkiPlatnosci = (
        document.getElementById('step4-warunki-platnosci')?.value || 'przelew'
    ).trim();
    const iloscDni = (document.getElementById('step4-ilosc-dni')?.value || '').trim();
    const ubezpieczenie = (document.getElementById('step4-ubezpieczenie')?.value || '').trim();
    const common = window.ClientContacts.kartaBudowy.collect();
    const kontaktZamawiajacy = common.kontaktZamawiajacy;
    const kontaktyBudowa = common.kontaktyBudowa;
    const osobaKontakt = common.osobaKontakt;
    const zabezpieczenieTransportu = (
        document.getElementById('step4-zabezpieczenie-transportu')?.value || 'Nie dotyczy'
    ).trim();
    const rodzajTransportu = (
        document.getElementById('step4-rodzaj-transportu')?.value || ''
    ).trim();
    const rodzajStopni = (
        document.getElementById('step4-rodzaj-stopni')?.value || 'Nie dotyczy'
    ).trim();
    const rodzajStopniInne = (
        document.getElementById('step4-rodzaj-stopni-inne')?.value || ''
    ).trim();
    const rodzajStudni = (
        document.getElementById('step4-rodzaj-studni')?.value || 'Nie dotyczy'
    ).trim();
    const uszczelkaSelectEl = document.getElementById('step4-uszczelka-studni');
    const uszczelkaAutoText = (
        document.getElementById('step4-uszczelka-studni-auto')?.value || ''
    ).trim();
    // Tryb Ręcznie: wybór z selecta; tryb Auto: detekcja per DN.
    const uszczelkaStudni =
        getUszczelkaMode() === 'manual'
            ? (uszczelkaSelectEl?.value || 'Brak').trim()
            : uszczelkaAutoText || 'Brak';
    const uszczelkaStudniInne = (
        document.getElementById('step4-uszczelka-studni-inne')?.value || ''
    ).trim();
    const kineta = (document.getElementById('step4-kineta')?.value || 'Brak').trim();
    const kinetaInne = (document.getElementById('step4-kineta-inne')?.value || '').trim();
    const wysokoscSpocznika = (
        document.getElementById('step4-wysokosc-spocznika')?.value || 'Nie dotyczy'
    ).trim();
    const usytuowanie = (
        document.getElementById('step4-usytuowanie')?.value || 'Linia dolna'
    ).trim();
    const kaskada = (document.getElementById('step4-kaskada')?.value || 'Nie dotyczy').trim();
    const kaskadaUwagi = (document.getElementById('step4-kaskada-uwagi')?.value || '').trim();
    const slepaKineta = (
        document.getElementById('step4-slepa-kineta')?.value || 'Nie dotyczy'
    ).trim();
    const slepaKinetaUwagi = (
        document.getElementById('step4-slepa-kineta-uwagi')?.value || ''
    ).trim();
    const redukcjaKinety = (
        document.getElementById('step4-redukcja-kinety')?.value || 'Nie dotyczy'
    ).trim();
    const przejsciaTulejowe = (
        document.getElementById('step4-przejscia-tulejowe')?.value || 'Nie dotyczy'
    ).trim();
    const przejsciaSzczelne = (
        document.getElementById('step4-przejscia-szczelne')?.value || 'Nie dotyczy'
    ).trim();
    const wlasciwosciBetonu = (
        document.getElementById('step4-wlasciwosci-betonu')?.value || 'C40/50'
    ).trim();
    const pozostaleWlasciwosci = (
        document.getElementById('step4-pozostale-wlasciwosci')?.value || ''
    ).trim();
    const wyliczonyTransport = (
        document.getElementById('step4-wyliczony-transport')?.value || ''
    ).trim();
    const przejsciaZamowione = (
        document.getElementById('step4-przejscia-zamowione')?.value || 'Nie dotyczy'
    ).trim();
    const dataZamowienia = (document.getElementById('step4-data-zamowienia')?.value || '').trim();

    const offerNumbers = offerInput
        .split(',')
        .map((n) => n.trim())
        .filter((n) => n);

    return {
        emailFaktura,
        emailEfaktura,
        offerNumbers,
        adresWysylki,
        warunkiPlatnosci,
        iloscDni,
        ubezpieczenie,
        osobaKontakt,
        kontaktZamawiajacy,
        kontaktyBudowa,
        ...common,
        zabezpieczenieTransportu,
        rodzajTransportu,
        wyliczonyTransport,
        rodzajStopni,
        rodzajStopniInne,
        rodzajStudni,
        uszczelkaStudni,
        uszczelkaStudniInne,
        kineta,
        kinetaInne,
        wysokoscSpocznika,
        usytuowanie,
        kaskada,
        kaskadaUwagi,
        slepaKineta,
        slepaKinetaUwagi,
        redukcjaKinety,
        przejsciaTulejowe,
        przejsciaSzczelne,
        wlasciwosciBetonu,
        pozostaleWlasciwosci,
        przejsciaZamowione,
        dataZamowienia,
        przejsciaDetails: collectPrzejsciaDetailsFromTable(),
        uwagiOgolne: uwagiOgolne,
        createdAt: new Date().toISOString()
    };
}

/* ===== Rejestracja globali ===== */
window.detectUszczelkaPerDn = detectUszczelkaPerDn;
window.handleUszczelkaModeToggle = handleUszczelkaModeToggle;
window.initKartaBudowyStep4 = initKartaBudowyStep4;
window.copyKartaBudowyFromOrder = copyKartaBudowyFromOrder;

/* ===== Rejestracja globali ===== */
window.step4NextAction = step4NextAction;
window.showKartaBudowyCopyPicker = showKartaBudowyCopyPicker;
