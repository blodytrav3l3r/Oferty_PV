// @ts-check
/* ===== HURTOWE GENEROWANIE ZLECEŃ PRODUKCYJNYCH ===== */

/**
 * Zbiera wspólne dane z formularza oferty/zamówienia (nie z formularza zlecenia).
 * Używane przez hurtowe generowanie, aby nie polegać na DOM zlecenia.
 */
function collectSharedFormData() {
    const userName = currentUser
        ? ((currentUser.firstName || '') + ' ' + (currentUser.lastName || '')).trim() ||
          currentUser.username
        : '';
    const isEditingOrder = typeof orderEditMode !== 'undefined' && Boolean(orderEditMode);
    const targetUserId = isEditingOrder
        ? orderEditMode.order?.userId || null
        : (typeof editingOfferAssignedUserId !== 'undefined' && editingOfferAssignedUserId) || null;
    return {
        obiekt: document.getElementById('invest-name')?.value || '',
        adres: document.getElementById('invest-address')?.value || '',
        wykonawca: document.getElementById('invest-contractor')?.value || '',
        fakturowane: document.getElementById('client-name')?.value || '',
        nazwisko: userName,
        dataProdukcji: '',
        userId: targetUserId
    };
}

/**
 * Buduje obiekt zlecenia produkcyjnego programowo (bez DOM).
 * Replikuje logikę z populateZleceniaForm + saveProductionOrder.
 */
function buildAutoOrderData(el, sharedData) {
    const { well, product, elementIndex, wellIndex } = el;
    const parsed = parseWysokoscGlebokosc(product.name);
    const findProductFn = (id) =>
        typeof studnieProducts !== 'undefined'
            ? typeof getStudnieProductById === 'function'
                ? getStudnieProductById(id)
                : studnieProducts.find((pr) => pr.id === id)
            : null;
    const configMap =
        typeof buildConfigMap !== 'undefined' ? buildConfigMap(well, findProductFn, true) : [];
    const coatingSnapshot = getProductionOrderCoatingSnapshot(
        well,
        product,
        elementIndex,
        configMap
    );
    const warehousePart =
        typeof partForProduct === 'function'
            ? partForProduct(product)
            : ['dennica', 'kineta', 'styczna'].includes(product.componentType)
              ? 'dennica'
              : 'nadbudowa';
    const magazyn =
        typeof resolveWellMagazyn === 'function'
            ? resolveWellMagazyn(well, warehousePart)
            : (warehousePart === 'dennica' ? well.magazynDennica : well.magazynNadbudowa) ||
              well.magazyn ||
              'Kluczbork';

    let displayDN = well.dn === 'styczna' ? 'Styczna' : 'DN' + well.dn;
    let displayGlebokosc = parsed.glebokosc || '—';
    let displayWysokosc = parsed.wysokosc || product.height || 0;
    const dnoKinetaVal = parsed.wysokosc - parsed.glebokosc;
    let displayDnoKineta = dnoKinetaVal > 0 ? dnoKinetaVal : '—';

    let actualNextProduct = null;
    for (let i = elementIndex + 1; i < well.config.length; i++) {
        const _p = findProductFn(well.config[i].productId);
        if (_p && _p.componentType !== 'uszczelka') {
            actualNextProduct = _p;
            break;
        }
    }
    const nextIsDennicaLike =
        actualNextProduct &&
        (actualNextProduct.componentType === 'dennica' ||
            actualNextProduct.componentType === 'styczna');
    const shouldReduce =
        product.componentType === 'dennica' &&
        (nextIsDennicaLike || (well.psiaBuda && !actualNextProduct));

    if (shouldReduce) {
        const reducedH = (product.height || 0) - 100;
        displayWysokosc = reducedH;
        displayGlebokosc = reducedH;
        displayDnoKineta = 0;
    }

    if (well.dn === 'styczna') {
        const dnMatch = (product.name || '').match(/DN\s*(\d+)/i);
        if (dnMatch) displayDN = `Styczna DN${dnMatch[1]}`;
        displayGlebokosc = product.height || '—';
        displayWysokosc = parsed.wysokosc || displayWysokosc;
        displayDnoKineta =
            parsed.wysokosc > 0 && parsed.glebokosc > 0 ? parsed.wysokosc - parsed.glebokosc : '—';
    }

    const isKragOt = product && product.componentType === 'krag_ot';
    const shouldForceBrak = shouldReduce || isKragOt;

    const domyslnyRodzajStudni =
        product.componentType === 'dennica'
            ? well.dennicaMaterial === 'zelbetowa'
                ? 'zelbet'
                : 'beton'
            : well.nadbudowa === 'zelbetowa'
              ? 'zelbet'
              : 'beton';

    let baseKatStopni = '';
    let baseRodzajStopni = '';
    const dennicaConfigIdx = well.config.findIndex((c) => {
        const p = findProductFn(c.productId);
        return p && p.componentType === 'dennica';
    });
    if (dennicaConfigIdx >= 0 && elementIndex !== dennicaConfigIdx) {
        const dennicaPo = pzGuard.findPzForElement(
            productionOrders || [],
            well.id,
            (well.config[dennicaConfigIdx] && well.config[dennicaConfigIdx]._elemId) || '',
            dennicaConfigIdx
        );
        if (dennicaPo) {
            if (dennicaPo.katStopni) baseKatStopni = dennicaPo.katStopni;
            if (dennicaPo.rodzajStopni) baseRodzajStopni = dennicaPo.rodzajStopni;
        }
    }
    const katStopni = baseKatStopni || '';
    const wykonanie = katStopni ? calcStopnieExecution(katStopni) : '';

    const autoUwagi = [];
    if (well.agresjaChemiczna === 'XA2' || well.agresjaChemiczna === 'XA3')
        autoUwagi.push('Agresja chem. ' + well.agresjaChemiczna);
    if (well.agresjaMrozowa === 'XF2' || well.agresjaMrozowa === 'XF3')
        autoUwagi.push('Agresja mroz. ' + well.agresjaMrozowa);
    const wklUwagi2 = [];
    if (well.wkladkaDennica && well.wkladkaDennica !== 'brak')
        wklUwagi2.push('Dennica ' + well.wkladkaDennica);
    if (well.wkladkaNadbudowa && well.wkladkaNadbudowa !== 'brak')
        wklUwagi2.push('Nadbudowa ' + well.wkladkaNadbudowa);
    if (well.wkladkaZwienczenie && well.wkladkaZwienczenie !== 'brak')
        wklUwagi2.push('Zwieńczenie ' + well.wkladkaZwienczenie);
    if (wklUwagi2.length > 0) autoUwagi.push('PEHD: ' + wklUwagi2.join(', '));
    autoUwagi.push(...coatingSnapshot.uwagi);
    if (well.dn === 'styczna') autoUwagi.push('STYCZNA');
    if (well.klasaNosnosci_korpus === 'E600' || well.klasaNosnosci_korpus === 'F900')
        autoUwagi.push('Kl. nośn. ' + well.klasaNosnosci_korpus);
    if (well.psiaBuda && !actualNextProduct) autoUwagi.push('UWAGA ! PSIA BUDA');
    if (
        product.componentType === 'dennica' &&
        actualNextProduct &&
        (actualNextProduct.componentType === 'dennica' ||
            actualNextProduct.componentType === 'styczna')
    )
        autoUwagi.push('UWAGA ! KRĄG NA FORMIE STUDNI');

    const rzDna = parseFloat(well.rzednaDna) || 0;
    const allPrzejscia = well.przejscia || [];
    const assignedPrzejscia = allPrzejscia
        .map((item) => {
            let pel = parseFloat(item.rzednaWlaczenia);
            if (isNaN(pel)) pel = rzDna;
            const mmFromBottom = (pel - rzDna) * 1000;
            const assignment =
                configMap.length > 0
                    ? findAssignedElement(mmFromBottom, configMap)
                    : { assignedIndex: elementIndex, entry: null };
            if (assignment.assignedIndex !== elementIndex) return null;
            return {
                item,
                heightFromElementMm: assignment.entry
                    ? Math.round(mmFromBottom - assignment.entry.start)
                    : null
            };
        })
        .filter(Boolean);

    const przejsciaSnapshot = assignedPrzejscia.map(({ item, heightFromElementMm }) => {
        const clone = structuredClone(item);
        if (Number.isFinite(heightFromElementMm)) {
            clone.heightFromElementMm = heightFromElementMm;
        }
        const prod = findProductFn(item.productId);
        if (prod) {
            clone.productCategory = prod.category || '';
            clone.productDn = prod.dn || '';
        } else if (item.isCustom === true) {
            clone.productCategory = String(item.customName || '');
            clone.productDn = item.dn != null ? String(item.dn) : '';
            clone.isCustom = true;
        }
        return clone;
    });

    const todayStr = new Date().toISOString().split('T')[0];

    const order = {
        id: 'prodorder_' + Date.now() + '_' + wellIndex + '_' + elementIndex,
        productionOrderNumber: '',
        userId: sharedData.userId || null,
        wellId: well.id,
        wellName: well.name || well.numer || '',
        offerId: typeof editingOfferIdStudnie !== 'undefined' ? editingOfferIdStudnie : '',
        orderId:
            (typeof orderEditMode !== 'undefined' && orderEditMode && orderEditMode.orderId) || '',
        salesOrderNumber:
            typeof orderEditMode !== 'undefined' &&
            orderEditMode &&
            typeof currentOrder !== 'undefined' &&
            currentOrder
                ? currentOrder.orderNumber
                : '',
        elementIndex: elementIndex,
        elementKey: (well.config[elementIndex] && well.config[elementIndex]._elemId) || '',
        productName: product.name,
        productId: product.id,
        componentType: product.componentType || '',
        dn: well.dn,
        magazyn,
        obiekt: sharedData.obiekt || '',
        data: todayStr,
        adres: sharedData.adres || '',
        nazwisko: sharedData.nazwisko || '',
        wykonawca: sharedData.wykonawca || '',
        dataProdukcji: sharedData.dataProdukcji || '',
        fakturowane: sharedData.fakturowane || '',
        snr: well.numer || '',
        srednica: displayDN,
        wysokosc: String(displayWysokosc),
        glebokosc: String(displayGlebokosc),
        dnoKineta: String(displayDnoKineta),
        rodzajStudni: domyslnyRodzajStudni,
        malowanieW: coatingSnapshot.malowanieW,
        malowanieZ: coatingSnapshot.malowanieZ,
        powlokaNameW: coatingSnapshot.powlokaNameW,
        powlokaNameZ: coatingSnapshot.powlokaNameZ,
        wkladkaOsadnikPreco: well.wkladkaOsadnikPreco ?? '',
        wkladkaOsadnikH: well.wkladkaOsadnikH ?? '',
        precoFullHeight: well.precoFullHeight ?? '',
        przejscia: przejsciaSnapshot,
        etykietaElementy: buildEtykietaElementsSnapshot(well),
        uwagi: autoUwagi.join(', '),
        redukcjaKinety: shouldForceBrak ? 'nie' : (well.redukcjaKinety ?? ''),
        spocznikH: shouldForceBrak ? 'brak' : (well.spocznikH ?? ''),
        din: getStudniaDIN(well.dn),
        rodzajStopni: baseRodzajStopni || '',
        stopnieInne: '',
        katStopni: katStopni,
        wykonanie: wykonanie ? wykonanie + '°' : '',
        usytuowanie: well.usytuowanie ?? '',
        kineta: shouldForceBrak ? 'brak' : (well.kineta ?? ''),
        spocznik: shouldForceBrak ? 'brak' : (well.spocznik ?? ''),
        klasaBetonu: well.klasaBetonu ?? '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'draft'
    };
    const allPrzejsciaForKineta = well.przejscia || [];
    const hasConfiguredKineta = configMap.some((entry) => entry.componentType === 'kineta');
    const blindKinetaPrzejscia = [];
    if (
        product.componentType === 'dennica' &&
        !shouldForceBrak &&
        well.kineta !== 'brak' &&
        hasConfiguredKineta
    ) {
        const dennice = configMap.filter((entry) => entry.componentType === 'dennica');
        const bottomDennica = dennice.reduce(
            (lowest, entry) => (!lowest || entry.start < lowest.start ? entry : lowest),
            null
        );
        if (bottomDennica && bottomDennica.index === elementIndex) {
            const normalizeAngle = (value) => (((parseFloat(value) || 0) % 360) + 360) % 360;
            const getAssigned = (item) => {
                let pel = parseFloat(item.rzednaWlaczenia);
                if (isNaN(pel)) pel = rzDna;
                return findAssignedElement((pel - rzDna) * 1000, configMap);
            };
            const dennicaAngles = new Set(
                allPrzejsciaForKineta
                    .filter((item) => getAssigned(item).assignedIndex === elementIndex)
                    .map((item) => normalizeAngle(item.angle))
            );
            const seenAngles = new Set();
            allPrzejsciaForKineta.forEach((item) => {
                const { assignedIndex, entry } = getAssigned(item);
                if (
                    assignedIndex === elementIndex ||
                    !entry ||
                    (entry.componentType !== 'krag_ot' && entry.componentType !== 'dennica')
                )
                    return;
                const angle = normalizeAngle(item.angle);
                if (dennicaAngles.has(angle) || seenAngles.has(angle)) return;
                seenAngles.add(angle);
                blindKinetaPrzejscia.push({
                    ...item,
                    angle,
                    isBlindKineta: true,
                    productCategory: 'Ślepa kineta',
                    productDn: getProductionTransitionDiameter(item, findProductFn),
                    displayIndex: blindKinetaPrzejscia.length
                });
            });
        }
    }
    order.blindKinetaPrzejscia = blindKinetaPrzejscia;
    return order;
}

/* ===== P1 — VIRTUAL popup kolejności (>100 studni) =====
 * SSoT: _bulkSeqOrder (wellIndex[]) + _bulkSeqExcluded (Set) + _bulkSeqGroups (Map).
 * DOM to tylko widok: slice ~30 wierszy + spacery (wzorzec excelVirtual/wellVirtual).
 * Kolejność NIGDY nie jest odtwarzana z DOM w virtual.
 */
const BULK_SEQ_VIRTUAL_THRESHOLD = 100;
const BULK_SEQ_OVERSCAN = 10;
let BULK_SEQ_ROW_H = 72;
let _bulkSeqOrder = null;
let _bulkSeqExcluded = null;
let _bulkSeqGroups = null;
let _bulkSeqVirtual = false;
let _bulkSeqScrollRaf = 0;
let _bulkSeqRange = { start: 0, end: 0 };
let _bulkSeqDragWell = null;
let _bulkSeqDropTarget = null;
let _bulkSeqGlobalWarehouse = 'config';
let _bulkSeqConfiguredGlobalWarehouse = null;
let _bulkSeqWarehouseOverrides = new Map();
let _bulkSeqOriginalWarehouses = new Map();
let _bulkSeqOriginalWarehouseDefaults = new Map();

function _bulkSeqCaptureOriginalWarehouses(groups) {
    _bulkSeqOriginalWarehouses = new Map(
        groups.map(({ wellIndex }) => {
            const well = wells[wellIndex];
            return [
                wellIndex,
                well
                    ? {
                          magazyn: well.magazyn,
                          magazynDennica: well.magazynDennica,
                          magazynNadbudowa: well.magazynNadbudowa
                      }
                    : null
            ];
        })
    );
    _bulkSeqOriginalWarehouseDefaults = new Map(
        groups.map(({ wellIndex, warehouseDefaults }) => [
            wellIndex,
            Object.fromEntries(
                Object.entries(warehouseDefaults || {}).map(([part, values]) => [
                    part,
                    Array.isArray(values) ? [...values] : values
                ])
            )
        ])
    );
}

function _bulkSeqSetWellWarehouses(warehouseByWellIndex) {
    const updatedWells = new Map();
    warehouseByWellIndex.forEach((warehouse, wellIndex) => {
        const well = wells[wellIndex];
        if (!well) return;
        const warehouseFields =
            warehouse === null
                ? _bulkSeqOriginalWarehouses.get(wellIndex)
                : { magazyn: warehouse, magazynDennica: warehouse, magazynNadbudowa: warehouse };
        if (warehouseFields) updatedWells.set(wellIndex, { ...well, ...warehouseFields });
    });
    if (updatedWells.size === 0) return;
    wells = wells.map((well, index) => updatedWells.get(index) || well);
    if (Array.isArray(zleceniaElementsList)) {
        zleceniaElementsList = zleceniaElementsList.map((item) =>
            updatedWells.has(item.wellIndex)
                ? { ...item, well: updatedWells.get(item.wellIndex) }
                : item
        );
    }
    updatedWells.forEach((updatedWell, wellIndex) => {
        if (typeof window.syncWellWarehouseToProductionOrders === 'function') {
            window.syncWellWarehouseToProductionOrders(updatedWell);
        }
        const warehouse = warehouseByWellIndex.get(wellIndex);
        const originalDefaults = _bulkSeqOriginalWarehouseDefaults.get(wellIndex) || {};
        const warehouseDefaults =
            warehouse === null
                ? originalDefaults
                : Object.fromEntries(
                      Object.keys(originalDefaults).map((part) => [part, [warehouse]])
                  );
        const group = _bulkSeqGroups && _bulkSeqGroups.get(wellIndex);
        if (group) _bulkSeqGroups.set(wellIndex, { ...group, warehouseDefaults });
        const row = document.querySelector(
            `#bulk-seq-list .bulk-seq-item[data-well-index="${wellIndex}"]`
        );
        const defaultsLabel = row?.querySelector('.bulk-seq-warehouse-label > span');
        if (defaultsLabel) {
            defaultsLabel.textContent = `Domyślnie: ${_bulkSeqWarehouseDefaultsLabel(warehouseDefaults)}`;
        }
    });
}

function _bulkSeqSetWellWarehouse(wellIndex, warehouse) {
    _bulkSeqSetWellWarehouses(new Map([[wellIndex, warehouse]]));
}

function _bulkSeqRefreshMainConfiguration(wellIndexes) {
    if (typeof window.renderWellsList === 'function') window.renderWellsList();
    if (wellIndexes.includes(currentWellIndex) && typeof window.refreshAll === 'function') {
        window.refreshAll();
    }
}

function _bulkSeqIsVirtualRequested() {
    try {
        if (typeof window !== 'undefined' && window.location) {
            if (window.location.search.indexOf('bulkVirtual=0') >= 0) return false;
        }
        if (typeof localStorage !== 'undefined' && localStorage.getItem('sok_bulk_virtual') === '0')
            return false;
    } catch (_e) {}
    return true;
}

function _bulkSeqWarehouseTiles(choice, scope, wellIndex, disabled, wellName) {
    const choices = [
        ['Kluczbork', 'Kluczbork'],
        ['Włocławek', 'Włocławek']
    ];
    const buttons = choices
        .map(
            ([value, label]) =>
                `<button type="button" class="bulk-seq-warehouse-tile${choice === value ? ' is-selected' : ''}" data-warehouse-scope="${scope}"${wellIndex == null ? '' : ` data-well-index="${wellIndex}"`} data-warehouse-choice="${value}" aria-pressed="${choice === value}" aria-label="${scope === 'global' ? 'Magazyn dla wszystkich studni' : `Magazyn dla studni ${escapeHtml(wellName)}`}: ${label}"${disabled ? ' disabled' : ''}>${label}</button>`
        )
        .join('');
    return `<div class="bulk-seq-warehouse-tiles" role="group" aria-label="Magazyn">${buttons}</div>`;
}

function _bulkSeqSingleDefaultWarehouse(defaults) {
    const warehouses = [defaults?.dennica, defaults?.nadbudowa]
        .flatMap((value) => (Array.isArray(value) ? value : value ? [value] : []))
        .filter((value) => value === 'Kluczbork' || value === 'Włocławek');
    const uniqueWarehouses = [...new Set(warehouses)];
    return uniqueWarehouses.length === 1 ? uniqueWarehouses[0] : null;
}

function _bulkSeqWarehouseDefaultsLabel(defaults) {
    const labels = [];
    const valueLabel = (value) => (Array.isArray(value) ? value.join(' / ') : value);
    if (defaults?.dennica) labels.push(`Dennica: ${valueLabel(defaults.dennica)}`);
    if (defaults?.nadbudowa) labels.push(`Nadbudowa: ${valueLabel(defaults.nadbudowa)}`);
    return labels.length ? labels.join(' · ') : 'Domyślne magazyny z konfiguratora';
}

/** Jeden wiersz popupu — ten sam HTML dla legacy i virtual (DRY, legacy bez zmian). */
function _bulkSeqRowHtml(g, numOrNull, excluded, fixedH) {
    const disabled = g.openCount === 0;
    const dnLabel = g.wellDn === 'styczna' ? 'Styczna' : 'DN' + g.wellDn;
    const isExcluded = !disabled && !!excluded;
    const numVal = numOrNull != null ? ` value="${numOrNull}"` : ' value=""';
    const numPlaceholder = numOrNull != null ? '' : ' placeholder="—"';
    const heightStyle = fixedH
        ? ` height:${fixedH}px; box-sizing:border-box; overflow:hidden;`
        : '';
    const configWarehouse = _bulkSeqSingleDefaultWarehouse(g.warehouseDefaults);
    const hasOverride = _bulkSeqWarehouseOverrides.has(g.wellIndex);
    const override = _bulkSeqWarehouseOverrides.get(g.wellIndex);
    const warehouseChoice =
        override === 'config'
            ? configWarehouse
            : hasOverride
              ? override
              : _bulkSeqGlobalWarehouse === 'config'
                ? configWarehouse
                : _bulkSeqGlobalWarehouse;
    const hasWarehouseOverride = hasOverride && override !== 'config';
    return `<div class="bulk-seq-item ${disabled ? 'bulk-seq-disabled' : ''}${isExcluded ? ' bulk-seq-excluded' : ''}"
                draggable="${!disabled && !isExcluded}" data-well-index="${g.wellIndex}" data-config-warehouse="${configWarehouse || ''}"
                style="display:flex; align-items:center; gap:0.6rem; padding:0.6rem 0.8rem;
                background:${disabled || isExcluded ? 'rgba(var(--white-rgb), 0.05)' : 'rgba(var(--accent2-rgb), 0.1)'};
                border:1px solid ${disabled || isExcluded ? 'rgba(var(--white-rgb), 0.05)' : 'rgba(var(--accent2-rgb), 0.3)'};
                border-radius: var(--radius-sm); cursor:${disabled || isExcluded ? 'default' : 'grab'};
                opacity:${disabled || isExcluded ? '0.4' : '1'}; transition:all 0.15s; margin-bottom:0.3rem;${heightStyle}">
            <input type="text" inputmode="numeric" class="bulk-seq-num" ${disabled || isExcluded ? 'disabled' : ''}${numVal}${numPlaceholder}
                data-csp-2="$stashValue" data-csp-2-on="focus"
                data-csp-3="reorderBulkSeqList" data-csp-3-args="[&quot;$el&quot;]" data-csp-3-on="blur"
                data-csp-4="$dom" data-csp-4-args="[&quot;blur&quot;, &quot;$el&quot;]" data-csp-4-on="keydown" data-csp-4-key="Enter"
                style="width:72px; height:28px; text-align:center; padding:0;
                background:${disabled || isExcluded ? 'rgba(var(--white-rgb), 0.05)' : 'rgba(var(--accent2-rgb), 0.15)'};
                border:1px solid ${disabled || isExcluded ? 'transparent' : 'rgba(var(--accent2-rgb), 0.5)'}; border-radius: var(--radius-sm);
                font-size: var(--fs-base); font-weight: var(--fw-extrabold); color:${disabled || isExcluded ? 'var(--text-muted)' : 'var(--accent2-hover)'}; outline:none;">
            <span style="font-size: var(--fs-2xl); color:${disabled || isExcluded ? 'var(--text-muted)' : 'var(--accent2-hover)'}; cursor:grab;">⠿</span>
            <div class="flex-1">
                <div style="font-weight: var(--fw-bold); font-size: var(--fs-md); color:var(--text-primary);">${escapeHtml(g.wellName)}</div>
                <div class="fs-xs-muted">${dnLabel} • ${g.openCount}/${g.totalCount} do wygenerowania</div>
            </div>
            <div class="bulk-seq-warehouse-label">
                <span>Domyślnie: ${escapeHtml(_bulkSeqWarehouseDefaultsLabel(g.warehouseDefaults))}</span>
                ${_bulkSeqWarehouseTiles(warehouseChoice, 'well', g.wellIndex, disabled || isExcluded, g.wellName)}
                <button type="button" class="bulk-seq-warehouse-reset" data-warehouse-scope="well" data-well-index="${g.wellIndex}"${hasWarehouseOverride ? '' : ' hidden'}>Domyślne z konfiguratora</button>
            </div>
            ${
                !disabled
                    ? `<button data-csp="toggleBulkSeqItem" data-csp-args="[&quot;$el&quot;]" class="btn btn-sm" style="background:transparent; border:none; color:${isExcluded ? 'var(--success-hover)' : 'var(--danger-hover)'}; padding:0.2rem; cursor:pointer;" title="${isExcluded ? 'Przywróć studnię' : 'Pomiń studnię'}">
                <i data-lucide="${isExcluded ? 'plus' : 'trash-2'}" class="icon-sm"></i>
            </button>`
                    : ''
            }
        </div>`;
}

function _bulkSeqGetList() {
    return typeof document !== 'undefined' ? document.getElementById('bulk-seq-list') : null;
}

function _bulkSeqVisibleRange() {
    const list = _bulkSeqGetList();
    const flat = _bulkSeqOrder ? _bulkSeqFlat(_bulkSeqOrder, _bulkSeqGroups, _bulkSeqExcluded) : [];
    if (!list) return { start: 0, end: Math.min(flat.length, 30 + BULK_SEQ_OVERSCAN * 2), flat };
    const scrollTop = list.scrollTop || 0;
    const viewportH = list.clientHeight || 600;
    const rowsInView = Math.ceil(viewportH / BULK_SEQ_ROW_H);
    let start = Math.floor(scrollTop / BULK_SEQ_ROW_H) - BULK_SEQ_OVERSCAN;
    if (start < 0) start = 0;
    let end = start + rowsInView + BULK_SEQ_OVERSCAN * 2;
    if (end > flat.length) {
        end = flat.length;
        start = Math.max(0, end - rowsInView - BULK_SEQ_OVERSCAN * 2);
    }
    return { start, end, flat };
}

function _bulkSeqCalibrateRowH() {
    try {
        const list = _bulkSeqGetList();
        const row = list ? list.querySelector('.bulk-seq-item') : null;
        const h = row && row instanceof HTMLElement ? row.offsetHeight + 5 : 0;
        if (h >= 40 && h <= 200) BULK_SEQ_ROW_H = h;
    } catch (_e) {}
}

function _bulkSeqRenderSlice() {
    if (!_bulkSeqVirtual) return;
    const list = _bulkSeqGetList();
    if (!list) return;
    const { start, end, flat } = _bulkSeqVisibleRange();
    _bulkSeqRange = { start, end };
    const nums = _bulkSeqActiveNumbers(_bulkSeqOrder, _bulkSeqGroups, _bulkSeqExcluded);
    let html = '';
    const topH = start * BULK_SEQ_ROW_H;
    const bottomH = (flat.length - end) * BULK_SEQ_ROW_H;
    if (topH > 0) html += `<div style="height:${topH}px;"></div>`;
    for (let i = start; i < end; i++) {
        const g = _bulkSeqGroups.get(flat[i]);
        if (!g) continue;
        html += _bulkSeqRowHtml(
            g,
            nums.has(flat[i]) ? nums.get(flat[i]) : null,
            _bulkSeqExcluded.has(flat[i]),
            BULK_SEQ_ROW_H - 5
        );
    }
    if (bottomH > 0) html += `<div style="height:${bottomH}px;"></div>`;
    list.innerHTML = html;
    if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons({ root: list });
    if (typeof window.debounce === 'function') {
        const debouncedReorder = window.debounce((input) => reorderBulkSeqList(input), 150);
        list.querySelectorAll('.bulk-seq-num:not([disabled])').forEach((input) => {
            input.addEventListener('input', () => debouncedReorder(input));
        });
    }
}

function _bulkSeqOnScroll() {
    if (_bulkSeqScrollRaf) cancelAnimationFrame(_bulkSeqScrollRaf);
    _bulkSeqScrollRaf = requestAnimationFrame(() => {
        _bulkSeqScrollRaf = 0;
        // Guard jak excelVirtual R12: edycja numeru ma pierwszeństwo przed recyklingiem.
        const ae = typeof document !== 'undefined' ? document.activeElement : null;
        if (ae && ae.classList && ae.classList.contains('bulk-seq-num') && ae.isConnected) return;
        const { start, end } = _bulkSeqVisibleRange();
        if (start === _bulkSeqRange.start && end === _bulkSeqRange.end) return;
        _bulkSeqRenderSlice();
    });
}

function _bulkSeqResetState() {
    if (_bulkSeqScrollRaf) {
        try {
            cancelAnimationFrame(_bulkSeqScrollRaf);
        } catch (_e) {}
        _bulkSeqScrollRaf = 0;
    }
    _bulkSeqOrder = null;
    _bulkSeqExcluded = null;
    _bulkSeqGroups = null;
    _bulkSeqVirtual = false;
    _bulkSeqRange = { start: 0, end: 0 };
    _bulkSeqDragWell = null;
    _bulkSeqDropTarget = null;
    _bulkSeqGlobalWarehouse = 'config';
    _bulkSeqConfiguredGlobalWarehouse = null;
    _bulkSeqWarehouseOverrides = new Map();
    _bulkSeqOriginalWarehouses = new Map();
    _bulkSeqOriginalWarehouseDefaults = new Map();
}

function _bulkSeqWellIndexes(overlay) {
    if (_bulkSeqVirtual && _bulkSeqGroups) return [..._bulkSeqGroups.keys()];
    return Array.from(overlay.querySelectorAll('.bulk-seq-item')).map((row) =>
        Number(row.dataset.wellIndex)
    );
}

function _bulkSeqBindWarehouseControls(overlay) {
    overlay.addEventListener('click', (event) => {
        const reset = event.target?.closest?.('.bulk-seq-warehouse-reset');
        if (reset) {
            event.stopPropagation();
            const scope = reset.dataset.warehouseScope;
            if (scope === 'global') {
                _bulkSeqGlobalWarehouse = 'config';
                _bulkSeqWarehouseOverrides.clear();
                const wellIndexes = _bulkSeqWellIndexes(overlay);
                _bulkSeqSetWellWarehouses(
                    new Map(wellIndexes.map((wellIndex) => [wellIndex, null]))
                );
                _bulkSeqRefreshMainConfiguration(wellIndexes);
                overlay.querySelectorAll('.bulk-seq-warehouse-tile').forEach((tile) => {
                    const selected =
                        tile.dataset.warehouseScope === 'global'
                            ? tile.dataset.warehouseChoice === _bulkSeqConfiguredGlobalWarehouse
                            : tile.dataset.warehouseChoice ===
                              tile.closest('.bulk-seq-item')?.dataset.configWarehouse;
                    tile.setAttribute('aria-pressed', String(selected));
                    tile.classList.toggle('is-selected', selected);
                });
                overlay.querySelectorAll('.bulk-seq-warehouse-reset').forEach((button) => {
                    button.hidden = true;
                });
                return;
            }
            if (scope !== 'well') return;
            const wellIndex = Number(reset.dataset.wellIndex);
            if (!Number.isInteger(wellIndex)) return;
            const row = reset.closest('.bulk-seq-item');
            const configuredWarehouse = row?.dataset.configWarehouse || null;
            if (
                _bulkSeqGlobalWarehouse !== 'config' &&
                configuredWarehouse !== _bulkSeqGlobalWarehouse
            ) {
                _bulkSeqWarehouseOverrides.set(wellIndex, 'config');
            } else {
                _bulkSeqWarehouseOverrides.delete(wellIndex);
            }
            const selectedWarehouse = configuredWarehouse;
            row?.querySelectorAll('.bulk-seq-warehouse-tile').forEach((tile) => {
                const selected = tile.dataset.warehouseChoice === selectedWarehouse;
                tile.setAttribute('aria-pressed', String(selected));
                tile.classList.toggle('is-selected', selected);
            });
            reset.hidden = true;
            _bulkSeqSetWellWarehouse(wellIndex, selectedWarehouse);
            _bulkSeqRefreshMainConfiguration([wellIndex]);
            return;
        }
        const target = event.target?.closest?.('.bulk-seq-warehouse-tile');
        if (!target || target.disabled) return;
        event.stopPropagation();
        const choice = target.dataset.warehouseChoice;
        if (!['Kluczbork', 'Włocławek'].includes(choice)) return;
        if (target.dataset.warehouseScope === 'global') {
            _bulkSeqGlobalWarehouse = choice;
            _bulkSeqWarehouseOverrides.clear();
            const wellIndexes = _bulkSeqWellIndexes(overlay);
            _bulkSeqSetWellWarehouses(new Map(wellIndexes.map((wellIndex) => [wellIndex, choice])));
            _bulkSeqRefreshMainConfiguration(wellIndexes);
            overlay.querySelectorAll('.bulk-seq-warehouse-tile').forEach((tile) => {
                const pressed = tile.dataset.warehouseChoice === choice;
                tile.setAttribute('aria-pressed', String(pressed));
                tile.classList.toggle('is-selected', pressed);
            });
            overlay.querySelectorAll('.bulk-seq-warehouse-reset').forEach((button) => {
                button.hidden = button.dataset.warehouseScope !== 'global';
            });
            return;
        }
        if (target.dataset.warehouseScope !== 'well') return;
        const wellIndex = Number(target.dataset.wellIndex);
        if (!Number.isInteger(wellIndex)) return;
        const row = target.closest('.bulk-seq-item');
        const configuredWarehouse = row?.dataset.configWarehouse || null;
        if (_bulkSeqGlobalWarehouse === 'config' && choice === configuredWarehouse) {
            _bulkSeqWarehouseOverrides.delete(wellIndex);
        } else if (_bulkSeqGlobalWarehouse !== 'config' && choice === configuredWarehouse) {
            _bulkSeqWarehouseOverrides.set(wellIndex, 'config');
        } else if (_bulkSeqGlobalWarehouse !== 'config' && choice === _bulkSeqGlobalWarehouse) {
            _bulkSeqWarehouseOverrides.delete(wellIndex);
        } else {
            _bulkSeqWarehouseOverrides.set(wellIndex, choice);
        }
        const override = _bulkSeqWarehouseOverrides.get(wellIndex);
        const selectedWarehouse =
            override === 'config'
                ? configuredWarehouse
                : _bulkSeqWarehouseOverrides.has(wellIndex)
                  ? override
                  : _bulkSeqGlobalWarehouse === 'config'
                    ? configuredWarehouse
                    : _bulkSeqGlobalWarehouse;
        row?.querySelectorAll('.bulk-seq-warehouse-tile[data-warehouse-scope="well"]').forEach(
            (tile) => {
                const pressed = tile.dataset.warehouseChoice === selectedWarehouse;
                tile.setAttribute('aria-pressed', String(pressed));
                tile.classList.toggle('is-selected', pressed);
            }
        );
        const resetButton = row?.querySelector('.bulk-seq-warehouse-reset');
        if (resetButton) resetButton.hidden = !_bulkSeqWarehouseOverrides.has(wellIndex);
        _bulkSeqSetWellWarehouse(wellIndex, selectedWarehouse);
        _bulkSeqRefreshMainConfiguration([wellIndex]);
    });
}

/**
 * Otwiera popup z drag & drop listą studni do ustalenia kolejności generowania.
 */
function openBulkOrderSequencePopup() {
    if (wells.length === 0) {
        showToast('Brak studni do wygenerowania zleceń', 'error');
        return;
    }
    // P0: popup nie potrzebuje renderu listy zleceń — tylko dane (skipRender).
    buildZleceniaWellList({ skipRender: true });
    // P0: jeden PZ lookup O(1) zamiast getElementStatus (list.find) per element.
    const pzMap = _bulkBuildPzMap();

    const wellGroups = {};
    zleceniaElementsList.forEach((el) => {
        if (!wellGroups[el.wellIndex]) {
            wellGroups[el.wellIndex] = {
                wellIndex: el.wellIndex,
                wellName: el.well.name,
                wellDn: el.well.dn,
                totalCount: 0,
                openCount: 0,
                warehouseDefaults: {}
            };
        }
        const group = wellGroups[el.wellIndex];
        group.totalCount++;
        const part =
            typeof partForProduct === 'function'
                ? partForProduct(el.product)
                : ['dennica', 'kineta', 'styczna'].includes(el.product?.componentType)
                  ? 'dennica'
                  : 'nadbudowa';
        const defaultWarehouse =
            typeof resolveWellMagazyn === 'function'
                ? resolveWellMagazyn(el.well, part)
                : (part === 'dennica' ? el.well.magazynDennica : el.well.magazynNadbudowa) ||
                  el.well.magazyn ||
                  'Kluczbork';
        const warehouseKey = part === 'dennica' ? 'dennica' : 'nadbudowa';
        const currentDefaults = group.warehouseDefaults[warehouseKey] || [];
        if (!currentDefaults.includes(defaultWarehouse)) {
            group.warehouseDefaults[warehouseKey] = [...currentDefaults, defaultWarehouse];
        }
        if (_bulkElementStatus(el, pzMap) === 'open') wellGroups[el.wellIndex].openCount++;
    });

    const groupList = Object.values(wellGroups);
    const hasAnyOpen = groupList.some((g) => g.openCount > 0);
    if (!hasAnyOpen) {
        showToast('Wszystkie elementy mają już zlecenia produkcyjne', 'info');
        return;
    }

    // P1: virtual powyżej progu — seqOrder SSoT, DOM tylko slice (jak excelVirtual).
    _bulkSeqResetState();
    _bulkSeqCaptureOriginalWarehouses(groupList);
    const configuredWarehouses = [
        ...new Set(
            groupList.map((group) => _bulkSeqSingleDefaultWarehouse(group.warehouseDefaults))
        )
    ];
    _bulkSeqConfiguredGlobalWarehouse =
        configuredWarehouses.length === 1 ? configuredWarehouses[0] : null;
    _bulkSeqVirtual = groupList.length > BULK_SEQ_VIRTUAL_THRESHOLD && _bulkSeqIsVirtualRequested();
    let itemsHtml;
    if (_bulkSeqVirtual) {
        _bulkSeqGroups = new Map();
        _bulkSeqExcluded = new Set();
        _bulkSeqOrder = [];
        for (let i = 0; i < groupList.length; i++) {
            _bulkSeqGroups.set(groupList[i].wellIndex, groupList[i]);
            _bulkSeqOrder.push(groupList[i].wellIndex);
        }
        itemsHtml = '';
    } else {
        const nums = new Map();
        let counter = 1;
        for (let i = 0; i < groupList.length; i++) {
            if (groupList[i].openCount > 0) nums.set(groupList[i].wellIndex, counter++);
        }
        itemsHtml = groupList
            .map((g) =>
                _bulkSeqRowHtml(
                    g,
                    nums.has(g.wellIndex) ? nums.get(g.wellIndex) : null,
                    false,
                    null
                )
            )
            .join('');
    }

    let overlay = document.getElementById('bulk-seq-overlay');
    if (overlay) overlay.remove();
    overlay = document.createElement('div');
    overlay.id = 'bulk-seq-overlay';
    overlay.style.cssText =
        'position:fixed; inset:0; background:var(--shadow-color); z-index:' +
        LAYERS.BULK_ORDER +
        '; display:flex; align-items:center; justify-content:center;';
    overlay.innerHTML = `
        <div class="bulk-seq-dialog" style="background:var(--bg-secondary); border:1px solid rgba(var(--accent2-rgb), 0.3); border-radius: var(--radius-md); padding:1.5rem; width:420px; max-height:80vh; display:flex; flex-direction:column; box-shadow:0 20px 60px rgba(var(--black-rgb), 0.5);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:1rem;">
                <div>
                    <div style="font-size: var(--fs-2xl); font-weight: var(--fw-extrabold); color:var(--accent2-hover);"><i data-lucide="list-ordered"></i> Kolejność generowania</div>
                    <div class="fs-sm-muted">Przeciągnij studnie, aby ustalić kolejność numerów produkcyjnych</div>
                </div>
                <button data-csp="closeBulkOrderPopup" data-csp-args="[]" class="btn-icon btn-icon--danger" aria-label="Zamknij">
                    <i data-lucide="x"></i>
                </button>
            </div>
            <div class="bulk-seq-global-warehouse-label">
                <span>Magazyn dla wszystkich studni · domyślnie według konfiguratora</span>
                ${_bulkSeqWarehouseTiles(_bulkSeqConfiguredGlobalWarehouse, 'global', null, false, '')}
                <button type="button" class="bulk-seq-warehouse-reset" data-warehouse-scope="global" hidden>Domyślne według konfiguratora</button>
            </div>
            <div id="bulk-seq-list" style="flex:1; overflow-y:auto; padding:0.3rem 0;">${itemsHtml}</div>
            <button data-csp="executeBulkFromPopup" data-csp-args="[]" class="btn btn-sm" style="margin-top:1rem; width:100%; background:rgba(var(--accent2-rgb), 0.2); border:1px solid rgba(var(--accent2-rgb), 0.5); color:var(--accent2-hover); font-weight: var(--fw-extrabold); padding:0.6rem; font-size: var(--fs-lg); border-radius: var(--radius-sm);">
                <i data-lucide="zap"></i> Generuj w tej kolejności
            </button>
        </div>
    `;
    document.body.appendChild(overlay);
    _bulkSeqBindWarehouseControls(overlay);
    overlay.classList.add('js-modal-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Kolejność generowania');
    document.body.style.overflow = 'hidden';
    /** @type {any} */ (overlay)._previousFocus = document.activeElement;
    if (typeof trapFocus === 'function') trapFocus(overlay);
    overlay.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeBulkOrderPopup();
    });

    if (_bulkSeqVirtual) {
        _bulkSeqRenderSlice();
        _bulkSeqCalibrateRowH();
        _bulkSeqRenderSlice();
    } else {
        updateBulkSeqNumbers();
    }

    const list = document.getElementById('bulk-seq-list');
    if (_bulkSeqVirtual) list.addEventListener('scroll', _bulkSeqOnScroll, { passive: true });
    let dragEl = null;
    // P0: rAF-throttle dragover (wzorzec wellVirtual/excelVirtual) + guard tego samego celu.
    let bulkDragRaf = 0;
    let bulkDragPending = null;
    let bulkDragLastTarget = null;
    let bulkDragLastAfter = null;
    list.addEventListener('dragstart', (e) => {
        dragEl = e.target.closest('.bulk-seq-item');
        bulkDragLastTarget = null;
        bulkDragLastAfter = null;
        _bulkSeqClearHints(list);
        if (_bulkSeqVirtual) {
            _bulkSeqDragWell =
                dragEl && dragEl.dataset.wellIndex ? parseInt(dragEl.dataset.wellIndex, 10) : null;
            _bulkSeqDropTarget = null;
        }
        if (dragEl) dragEl.classList.add('bulk-seq-dragging');
    });
    list.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!dragEl) return;
        const target = e.target && e.target.closest ? e.target.closest('.bulk-seq-item') : null;
        if (!target || target === dragEl || target.classList.contains('bulk-seq-disabled')) return;
        bulkDragPending = { target: target, clientY: e.clientY };
        if (bulkDragRaf) return;
        bulkDragRaf = requestAnimationFrame(() => {
            bulkDragRaf = 0;
            const pending = bulkDragPending;
            bulkDragPending = null;
            if (!pending || !dragEl || !pending.target.isConnected) return;
            const rect = pending.target.getBoundingClientRect();
            const after = pending.clientY > rect.top + rect.height / 2;
            // Guard: ten sam cel i ten sam kierunek — pomiń (bez layout thrash).
            if (pending.target === bulkDragLastTarget && after === bulkDragLastAfter) return;
            bulkDragLastTarget = pending.target;
            bulkDragLastAfter = after;
            _bulkSeqShowHint(list, pending.target, after);
            if (_bulkSeqVirtual) {
                // P1: brak ruchów DOM w locie — tylko zapamiętaj cel, reorder na drop.
                _bulkSeqDropTarget = {
                    wellIndex: parseInt(pending.target.dataset.wellIndex, 10),
                    after
                };
                return;
            }
            if (after) pending.target.after(dragEl);
            else pending.target.before(dragEl);
            // Pulsująca linia pozostaje na przeciąganym wierszu i wskazuje jego pozycję.
            pending.target.classList.remove('bulk-seq-drop-before', 'bulk-seq-drop-after');
            dragEl.classList.add(after ? 'bulk-seq-drop-after' : 'bulk-seq-drop-before');
            bulkDragLastTarget = null;
            bulkDragLastAfter = null;
        });
    });
    function bulkDragFinalize() {
        // Anuluj spóźniony rAF, żeby nie nadpisał stanu po drop.
        if (bulkDragRaf) {
            cancelAnimationFrame(bulkDragRaf);
            bulkDragRaf = 0;
        }
        bulkDragPending = null;
        bulkDragLastTarget = null;
        bulkDragLastAfter = null;
        _bulkSeqClearHints(list);
        if (_bulkSeqVirtual) {
            // P1: jedyny reorder modelu — na drop/dragend, potem re-render slice.
            if (
                _bulkSeqDragWell !== null &&
                _bulkSeqDropTarget &&
                !isNaN(_bulkSeqDropTarget.wellIndex)
            ) {
                _bulkSeqOrder = _bulkSeqMove(
                    _bulkSeqOrder,
                    _bulkSeqDragWell,
                    _bulkSeqDropTarget.wellIndex,
                    _bulkSeqDropTarget.after
                );
            }
            _bulkSeqDragWell = null;
            _bulkSeqDropTarget = null;
            dragEl = null;
            _bulkSeqRenderSlice();
            return;
        }
        if (dragEl) dragEl.classList.remove('bulk-seq-dragging');
        dragEl = null;
        updateBulkSeqNumbers();
    }
    list.addEventListener('dragend', bulkDragFinalize);
    list.addEventListener('drop', (e) => {
        e.preventDefault();
        bulkDragFinalize();
    });

    // P0: scoped lucide tylko w overlayu (nie cały document).
    if (window.lucide) window.lucide.createIcons({ root: overlay });
    // P0: debounce wpisywania numeru (shared/debounce.js, ~150 ms jak wellVirtual).
    if (typeof window.debounce === 'function') {
        const debouncedReorder = window.debounce((input) => reorderBulkSeqList(input), 150);
        list.querySelectorAll('.bulk-seq-num:not([disabled])').forEach((input) => {
            input.addEventListener('input', () => debouncedReorder(input));
        });
    }
}

/** Aktualizuje widoczne numery kolejności w popupie drag & drop */
function updateBulkSeqNumbers() {
    // P1: w virtual numeracja jest częścią renderu slice — tu tylko odśwież slice.
    if (_bulkSeqVirtual) {
        _bulkSeqRenderSlice();
        return;
    }
    const items = document.querySelectorAll('#bulk-seq-list .bulk-seq-item');
    let counter = 1;
    items.forEach((item) => {
        const numEl = item.querySelector('.bulk-seq-num');
        if (!numEl) return;
        if (
            item.classList.contains('bulk-seq-disabled') ||
            item.classList.contains('bulk-seq-excluded')
        ) {
            numEl.value = '';
            numEl.placeholder = '—';
        } else {
            numEl.value = String(counter);
            counter++;
        }
    });
}

/** Przestawia element na liście na podstawie wpisanego numeru */
function reorderBulkSeqList(inputEl) {
    const newVal = parseInt(inputEl.value, 10);
    if (isNaN(newVal) || newVal < 1) {
        if (inputEl.dataset.old) {
            inputEl.value = inputEl.dataset.old;
        }
        updateBulkSeqNumbers();
        return;
    }

    const item = inputEl.closest('.bulk-seq-item');
    if (!item) return;

    // P1: reorder modelu seqOrder (nie DOM), potem re-render slice.
    if (_bulkSeqVirtual) {
        const wIdx = parseInt(item.dataset.wellIndex, 10);
        const p = _bulkSeqPartition(_bulkSeqOrder, _bulkSeqGroups, _bulkSeqExcluded);
        const oldIndex = p.active.indexOf(wIdx);
        let newIndex = newVal - 1;
        if (newIndex >= p.active.length) newIndex = p.active.length - 1;
        if (newIndex < 0) newIndex = 0;
        if (oldIndex >= 0 && oldIndex !== newIndex) {
            const nextActive = p.active.slice();
            nextActive.splice(oldIndex, 1);
            nextActive.splice(newIndex, 0, wIdx);
            _bulkSeqOrder = nextActive.concat(p.excluded, p.disabled);
        }
        _bulkSeqRenderSlice();
        return;
    }

    const list = document.getElementById('bulk-seq-list');
    const items = Array.from(
        list.querySelectorAll('.bulk-seq-item:not(.bulk-seq-disabled):not(.bulk-seq-excluded)')
    );

    const oldIndex = items.indexOf(item);
    let newIndex = newVal - 1;

    if (newIndex >= items.length) newIndex = items.length - 1;
    if (newIndex < 0) newIndex = 0;

    if (oldIndex === newIndex) {
        updateBulkSeqNumbers();
        return;
    }

    items.splice(oldIndex, 1);
    items.splice(newIndex, 0, item);

    // P0: jeden przebieg zamiast 3× querySelectorAll + 3× pętli.
    _bulkReappendInOrder(list);

    updateBulkSeqNumbers();
}

/** Wyklucza/przywraca element z kolejki generowania */
function toggleBulkSeqItem(btn) {
    const item = btn.closest('.bulk-seq-item');
    if (!item) return;

    // P1: toggle w modelu + re-render slice (wykluczone lądują na końcu jak w legacy).
    if (_bulkSeqVirtual) {
        const wIdx = parseInt(item.dataset.wellIndex, 10);
        if (_bulkSeqExcluded.has(wIdx)) _bulkSeqExcluded.delete(wIdx);
        else _bulkSeqExcluded.add(wIdx);
        const p = _bulkSeqPartition(_bulkSeqOrder, _bulkSeqGroups, _bulkSeqExcluded);
        _bulkSeqOrder = p.active.concat(p.excluded, p.disabled);
        _bulkSeqRenderSlice();
        return;
    }

    const isExcluded = item.classList.contains('bulk-seq-excluded');

    if (isExcluded) {
        item.classList.remove('bulk-seq-excluded');
        item.style.opacity = '1';
        item.setAttribute('draggable', 'true');

        const input = item.querySelector('.bulk-seq-num');
        input.removeAttribute('disabled');
        input.style.background = 'rgba(var(--accent2-rgb), 0.15)';

        btn.innerHTML = '<i data-lucide="trash-2" class="icon-sm"></i>';
        btn.style.color = 'var(--danger-hover)';
        btn.title = 'Pomiń studnię';
    } else {
        item.classList.add('bulk-seq-excluded');
        item.style.opacity = '0.4';
        item.setAttribute('draggable', 'false');

        const input = item.querySelector('.bulk-seq-num');
        input.setAttribute('disabled', 'true');
        input.value = '';
        input.placeholder = '—';
        input.style.background = 'rgba(var(--white-rgb), 0.05)';

        btn.innerHTML = '<i data-lucide="plus" class="icon-sm"></i>';
        btn.style.color = 'var(--success-hover)';
        btn.title = 'Przywróć studnię';
    }

    if (window.lucide) window.lucide.createIcons({ root: item });

    const list = document.getElementById('bulk-seq-list');
    // P0: jeden przebieg zamiast 3× querySelectorAll.
    _bulkReappendInOrder(list);

    updateBulkSeqNumbers();
}

function closeBulkOrderPopup() {
    _bulkSeqResetState();
    const overlay = document.getElementById('bulk-seq-overlay');
    if (overlay) {
        if (typeof untrapFocus === 'function') untrapFocus(overlay);
        overlay.remove();
        if (typeof restoreBodyScroll === 'function') restoreBodyScroll();
    }
}

/**
 * Wywołane z popupu kolejności — odczytuje kolejność studni z DOM i generuje.
 */
async function executeBulkFromPopup() {
    const warehouseChoices = new Map(_bulkSeqWarehouseOverrides);
    const globalWarehouse = _bulkSeqGlobalWarehouse;
    // P1: w virtual kolejność z seqOrder SSoT — nigdy z DOM.
    let orderedIndexes;
    if (_bulkSeqVirtual) {
        const p = _bulkSeqPartition(_bulkSeqOrder, _bulkSeqGroups, _bulkSeqExcluded);
        orderedIndexes = p.active;
    } else {
        const items = document.querySelectorAll(
            '#bulk-seq-list .bulk-seq-item:not(.bulk-seq-disabled):not(.bulk-seq-excluded)'
        );
        orderedIndexes = Array.from(items).map((el) => parseInt(el.dataset.wellIndex, 10));
    }

    closeBulkOrderPopup();

    // P0: jeden build + Map wellIndex→els zamiast filter O(W×E) per studnia.
    buildZleceniaWellList({ skipRender: true });
    const pzMap = _bulkBuildPzMap();
    const elsByWell = new Map();
    for (let i = 0; i < zleceniaElementsList.length; i++) {
        const el = zleceniaElementsList[i];
        if (_bulkElementStatus(el, pzMap) !== 'open') continue;
        let arr = elsByWell.get(el.wellIndex);
        if (!arr) {
            arr = [];
            elsByWell.set(el.wellIndex, arr);
        }
        arr.push(el);
    }
    const unsaved = [];
    orderedIndexes.forEach((wIdx) => {
        const arr = elsByWell.get(wIdx);
        if (arr) for (let i = 0; i < arr.length; i++) unsaved.push(arr[i]);
    });

    if (unsaved.length === 0) {
        showToast('Brak elementów do wygenerowania', 'info');
        return;
    }

    const msg = `Wygenerować zlecenia dla ${unsaved.length} elementów w wybranej kolejności?`;
    if (
        !(await appConfirm(msg, {
            title: 'Generuj w kolejności',
            type: 'warning',
            okText: 'Generuj'
        }))
    )
        return;

    const affectedWellIndexes = new Set(unsaved.map((el) => el.wellIndex));
    affectedWellIndexes.forEach((wellIndex) => {
        const warehouseOverride = warehouseChoices.get(wellIndex);
        if (warehouseOverride === 'config') return;
        if (!warehouseChoices.has(wellIndex) && globalWarehouse === 'config') return;
        const warehouse = warehouseChoices.has(wellIndex) ? warehouseOverride : globalWarehouse;
        const well = wells[wellIndex];
        if (!well) return;
        well.magazyn = warehouse;
        well.magazynDennica = warehouse;
        well.magazynNadbudowa = warehouse;
        if (typeof window.syncWellWarehouseToProductionOrders === 'function') {
            window.syncWellWarehouseToProductionOrders(well);
        }
    });

    await executeBulkGeneration(unsaved);
}

/**
 * Hurtowy claim numerów produkcyjnych — 1 request na maks. 200 pozycji (bulk P0).
 * @param {string} userId właściciel numeracji
 * @param {number} count liczba numerów (1..200)
 * @param {string} idemKey stabilny klucz operacji (A2) — retry tym samym
 *   kluczem replayuje TE SAME numery (backend claimIdempotencyKey), nowy
 *   chunk = nowy klucz. Bez klucza każdy retry mintowałby nowy zakres.
 * @returns {Promise<{numbers: string[], seqs: number[]}>}
 */
async function _bulkClaimRange(userId, count, idemKey, signal) {
    const headers = Object.assign({}, authHeaders());
    if (idemKey) headers['Idempotency-Key'] = idemKey;
    const url = '/api/orders-studnie/claim-production-numbers/' + encodeURIComponent(userId);
    const opts = {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ count: count })
    };
    const run =
        typeof window.fetchWithRetry429 === 'function'
            ? () => window.fetchWithRetry429(url, opts, { signal: signal || null })
            : async () => ({ res: await fetch(url, opts), attempts: 1 });
    const out = await run();
    const data = await out.res.json();
    if (!out.res.ok) throw new Error((data && data.error) || 'Server error');
    return data;
}

/**
 * Hurtowy zapis chunka zleceń (PUT batch). Zwraca status + ciało do reconciliacji.
 * Retry 3× po 429 (helper); retry sieciowy jawnie dozwolony — PUT jest
 * upsertem po stabilnym client-id w all-or-nothing Tx (production.ts:245-505),
 * więc powtórka nie duplikuje (dowód w komentarzu Paczki A, nie założenie).
 */
async function _bulkPutChunk(orders, idemKey, signal) {
    const headers = Object.assign({}, authHeaders());
    if (idemKey) headers['Idempotency-Key'] = idemKey;
    const url = '/api/orders-studnie/production';
    const opts = {
        method: 'PUT',
        headers: headers,
        body: JSON.stringify({ data: orders })
    };
    let res;
    if (typeof window.fetchWithRetry429 === 'function') {
        const out = await window.fetchWithRetry429(url, opts, {
            retryNetwork: true,
            signal: signal || null
        });
        res = out.res;
    } else {
        res = await fetch(url, opts);
    }
    const body = await res.json();
    return {
        status: res.status,
        ok: res.ok,
        body: body,
        retryAfter: res.headers ? res.headers.get('Retry-After') : null
    };
}

/**
 * Zwrot niezapisanych numerów do puli recycled (reconciliacja claimed - saved).
 * Chunkami 200 — jak limit endpointu (bez tego >200 niezapisanych = 400 i dziury).
 * Retry 3× po 429 + sieciowy: INSERT ON CONFLICT DO NOTHING (production.ts:835-839)
 * czyni powtórkę no-op — brak dziur ani dubli.
 */
async function _bulkRecycleNumbers(userId, seqNumbers, signal) {
    if (!Array.isArray(seqNumbers) || seqNumbers.length === 0) return;
    for (let i = 0; i < seqNumbers.length; i += _BULK_CHUNK) {
        const opts = {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
                userId: userId,
                seqNumbers: seqNumbers.slice(i, i + _BULK_CHUNK)
            })
        };
        try {
            if (typeof window.fetchWithRetry429 === 'function') {
                await window.fetchWithRetry429(
                    '/api/orders-studnie/production/recycle-numbers',
                    opts,
                    { retryNetwork: true, signal: signal || null }
                );
            } else {
                await fetch('/api/orders-studnie/production/recycle-numbers', opts);
            }
        } catch (_e) {
            /* best-effort: dziura w numeracji lepsza niż błąd dla użytkownika */
        }
    }
}

/** Czekanie przerywalne AbortController — abort działa też w trakcie retryAfter. */
function _bulkSleepAbortable(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal && signal.aborted) {
            reject(new Error('aborted'));
            return;
        }
        const t = setTimeout(() => {
            cleanup();
            resolve();
        }, ms);
        function onAbort() {
            clearTimeout(t);
            cleanup();
            reject(new Error('aborted'));
        }
        function cleanup() {
            if (signal) signal.removeEventListener('abort', onAbort);
        }
        if (signal) signal.addEventListener('abort', onAbort);
    });
}

/** Maks. pozycji w jednym claimie / chunku PUT — jak limit batch-delete (200). */
var _BULK_CHUNK = 200;

/**
 * Wspólna pętla generowania zleceń hurtowo dla podanej listy elementów.
 * Batch P0: claim chunkami 200 → PUT chunkami 200 (retry 429) → recycle
 * wyłącznie niezapisanych (invariant: claimed = saved + recycled).
 */
async function executeBulkGeneration(elements) {
    const list = Array.isArray(elements) ? elements : [];
    const sharedData = collectSharedFormData();
    const userId = (sharedData && sharedData.userId) || null;
    if (!userId) {
        if (typeof appAlert === 'function') {
            await appAlert(
                'Przypisz Opiekuna do oferty lub zamówienia przed generowaniem zleceń produkcyjnych.',
                { title: 'Brak Opiekuna', type: 'warning' }
            );
        } else {
            showToast('Brak Opiekuna — generowanie zleceń zostało przerwane', 'error');
        }
        return;
    }
    const built = [];
    for (const el of list) {
        try {
            built.push({ el: el, order: buildAutoOrderData(el, sharedData) });
        } catch (e) {
            logger.error(
                'orderManager',
                'Błąd budowania zlecenia dla',
                (el && el.product && el.product.name) || '?',
                ':',
                e
            );
        }
    }
    // Świeży kontroler na start — excelBulkController.cancel() z progressu anuluje ten przebieg.
    let signal = null;
    if (
        typeof window !== 'undefined' &&
        window.excelBulkController &&
        typeof window.excelBulkController.newAbort === 'function'
    ) {
        const ctl = window.excelBulkController.newAbort();
        signal = ctl && ctl.signal ? ctl.signal : null;
    }
    const isAborted = () => {
        if (
            typeof window !== 'undefined' &&
            window.excelBulkController &&
            typeof window.excelBulkController.isAborted === 'function'
        ) {
            return window.excelBulkController.isAborted(signal);
        }
        return !!(signal && signal.aborted);
    };

    // Progress z Anuluj (istniejący scheduler UI z excelBulkJob.js via excelBulkController).
    const showBulkProgress = (done) => {
        if (
            typeof window !== 'undefined' &&
            window.excelBulkController &&
            typeof window.excelBulkController.showProgress === 'function'
        ) {
            window.excelBulkController.showProgress(
                'Generowanie zleceń...',
                done,
                built.length,
                () => {
                    if (typeof window.excelBulkController.cancel === 'function')
                        window.excelBulkController.cancel();
                }
            );
        }
    };
    const hideBulkProgress = () => {
        if (
            typeof window !== 'undefined' &&
            window.excelBulkController &&
            typeof window.excelBulkController.hideProgress === 'function'
        ) {
            window.excelBulkController.hideProgress();
        }
    };
    showBulkProgress(0);

    // Klucz przebiegu (A2): stabilny dla retry tej samej operacji, nowy
    // dla nowego przebiegu. Chunk dokleja własny sufiks — NIGDY nowy klucz
    // przy retry tego samego chunka (to mintowałoby nowe numery).
    const bulkRunKey = 'bulk_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);

    // Faza 1: claimy chunkami 200 (sekwencyjnie — numery po kolei popupu, 1:1 z built).
    // Retry 3× w _bulkClaimRange (429 + sieć, ten sam klucz = te same numery).
    const claimed = [];
    let stopped = false;
    let claimError = null;
    for (let start = 0; start < built.length && !stopped; start += _BULK_CHUNK) {
        if (isAborted()) {
            stopped = true;
            break;
        }
        const n = Math.min(_BULK_CHUNK, built.length - start);
        let range = null;
        try {
            range = await _bulkClaimRange(userId, n, bulkRunKey + '_claim_' + start, signal);
        } catch (e) {
            logger.error('orderManager', 'Błąd claima numerów produkcyjnych:', e);
            claimError = e instanceof Error ? e : new Error(String(e));
            range = null;
        }
        if (
            !range ||
            !Array.isArray(range.numbers) ||
            !Array.isArray(range.seqs) ||
            range.numbers.length < n ||
            range.seqs.length < n
        ) {
            stopped = true;
            break;
        }
        for (let i = 0; i < n; i++) claimed.push({ seq: range.seqs[i], number: range.numbers[i] });
        showBulkProgress(Math.min(start + n, built.length));
    }

    // Faza 2: PUT chunkami 200. Retry 3× po 429 w _bulkPutChunk (helper,
    // ten sam klucz chunka); końcowy 429/5xx = putErrors + recycle.
    const savedIds = new Set();
    const savedVersions = new Map();
    let putErrors = 0;
    if (!stopped && !isAborted()) {
        for (let start = 0; start < built.length; start += _BULK_CHUNK) {
            if (isAborted()) {
                stopped = true;
                break;
            }
            const slice = built.slice(start, start + _BULK_CHUNK);
            slice.forEach((b, i) => {
                b.order.productionOrderNumber = claimed[start + i].number;
            });
            const payload = slice.map((b) => b.order);
            let resp = null;
            try {
                resp = await _bulkPutChunk(payload, bulkRunKey + '_put_' + start, signal);
            } catch (e) {
                logger.error('orderManager', 'Błąd zapisu chunka zleceń:', e);
                resp = null;
            }
            const saved =
                resp && resp.body && Array.isArray(resp.body.saved) ? resp.body.saved : [];
            if (!resp || !resp.ok) putErrors++;
            // P0-V: wpis to {id, version} (lub string w starym kontrakcie).
            for (const entry of saved) {
                const id = typeof entry === 'string' ? entry : entry && entry.id;
                if (!id) continue;
                savedIds.add(id);
                const ver = entry && typeof entry.version === 'number' ? entry.version : undefined;
                if (ver !== undefined) savedVersions.set(id, ver);
            }
            showBulkProgress(Math.min(start + _BULK_CHUNK, built.length));
        }
    } else {
        stopped = true;
    }
    hideBulkProgress();

    // Faza 3: reconciliacja — zapisane do listy, niezapisane seq do recycle (1 request).
    const unsavedSeqs = [];
    const newOrders = [];
    for (let i = 0; i < built.length; i++) {
        if (savedIds.has(built[i].order.id)) {
            // P0-V: wersja z serwera (create → 1), żeby późniejszy zapis nie 409.
            if (savedVersions.has(built[i].order.id)) {
                built[i].order.version = savedVersions.get(built[i].order.id);
            }
            productionOrders.push(built[i].order);
            newOrders.push(built[i].order);
        } else if (i < claimed.length) {
            unsavedSeqs.push(claimed[i].seq);
        }
    }
    if (unsavedSeqs.length > 0) {
        try {
            await _bulkRecycleNumbers(userId, unsavedSeqs, signal);
        } catch (e) {
            logger.error('orderManager', 'Błąd zwrotu numerów produkcyjnych:', e);
        }
    }

    buildZleceniaWellList();
    renderZleceniaList();
    if (zleceniaSelectedIdx >= 0 && zleceniaElementsList[zleceniaSelectedIdx]) {
        await populateZleceniaForm(zleceniaElementsList[zleceniaSelectedIdx]);
    }
    refreshGlobalMetrics();

    if (wellsSnapshotBeforeZlecenia) {
        wellsSnapshotBeforeZlecenia = structuredClone(wells);
    }

    const errMsg =
        stopped || putErrors > 0
            ? ` (przerwano, zapisano ${newOrders.length} z ${built.length})`
            : '';
    if (claimError && !isAborted()) {
        const message = claimError.message || 'Nie udało się pobrać numerów zleceń produkcyjnych.';
        if (typeof appAlert === 'function') {
            await appAlert(message, {
                title: 'Nie można pobrać numerów zleceń',
                type: 'warning'
            });
        } else {
            showToast(message, 'error');
        }
        return;
    }
    showToast(
        `<i data-lucide="zap"></i> Wygenerowano ${newOrders.length} zleceń produkcyjnych${errMsg}`,
        newOrders.length > 0 && !stopped ? 'success' : newOrders.length > 0 ? 'info' : 'error'
    );
}

window.openBulkOrderSequencePopup = openBulkOrderSequencePopup;
window.closeBulkOrderPopup = closeBulkOrderPopup;
window.executeBulkFromPopup = executeBulkFromPopup;
window.reorderBulkSeqList = reorderBulkSeqList;
window.toggleBulkSeqItem = toggleBulkSeqItem;

/** Usuwa zlecenie produkcyjne dla aktualnie wybranego elementu */
async function deleteSelectedProductionOrder() {
    if (zleceniaSelectedIdx < 0 || !zleceniaElementsList[zleceniaSelectedIdx]) {
        showToast('Najpierw wybierz element z listy', 'error');
        return;
    }

    const el = zleceniaElementsList[zleceniaSelectedIdx];
    const po = pzGuard.findPzForElement(
        productionOrders || [],
        el.well.id,
        (el.configItem && el.configItem._elemId) || '',
        el.elementIndex
    );
    if (!po) {
        showToast('To zlecenie nie zostało jeszcze zapisane', 'info');
        return;
    }
    await deleteProductionOrder(po.id);
}
window.deleteSelectedProductionOrder = deleteSelectedProductionOrder;

/**
 * Jednoprzebiegowe uporządkowanie listy popupu: aktywne, wykluczone, zablokowane.
 * Zastępuje 3× querySelectorAll + 3× pętlę appendChild (reflow per wiersz).
 */
function _bulkReappendInOrder(list) {
    const active = [];
    const excluded = [];
    const disabled = [];
    const children = list.children;
    for (let i = 0; i < children.length; i++) {
        const item = children[i];
        if (item.classList.contains('bulk-seq-disabled')) disabled.push(item);
        else if (item.classList.contains('bulk-seq-excluded')) excluded.push(item);
        else active.push(item);
    }
    for (let i = 0; i < active.length; i++) list.appendChild(active[i]);
    for (let i = 0; i < excluded.length; i++) list.appendChild(excluded[i]);
    for (let i = 0; i < disabled.length; i++) list.appendChild(disabled[i]);
}

/** Wskaźnik miejsca upuszczenia: linia nad/pod wierszem docelowym (klasy w studnie.css). */
function _bulkSeqShowHint(list, target, after) {
    list.querySelectorAll('.bulk-seq-drop-before, .bulk-seq-drop-after').forEach((el) =>
        el.classList.remove('bulk-seq-drop-before', 'bulk-seq-drop-after')
    );
    target.classList.add(after ? 'bulk-seq-drop-after' : 'bulk-seq-drop-before');
}

function _bulkSeqClearHints(list) {
    if (!list) return;
    list.querySelectorAll('.bulk-seq-drop-before, .bulk-seq-drop-after').forEach((el) =>
        el.classList.remove('bulk-seq-drop-before', 'bulk-seq-drop-after')
    );
}
