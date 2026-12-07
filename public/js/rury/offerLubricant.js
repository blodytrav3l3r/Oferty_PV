// @ts-check

/** @typedef {{ dn: number|string, connections: number, sealTypeId?: string|null }} LubricantConnectionInput */
/** @typedef {{ enabled: boolean, rawKg: number, packageKg: number, quantityKg: number, packageCount: number, priceNetto: number, manualOverride: boolean, adminApproved: boolean, connections: LubricantConnectionInput[], rates: Array<{dn:string,connections:number,kgPerConnection:number,rawKg:number,source:string}>, version: null|{id:string,version:string,sha256:string}, previousSnapshot?: LubricantOfferSnapshot }} LubricantOfferSnapshot */

const EMPTY_SNAPSHOT = Object.freeze({
    enabled: false,
    rawKg: 0,
    packageKg: 5,
    quantityKg: 0,
    packageCount: 0,
    priceNetto: 0,
    manualOverride: false,
    adminApproved: false,
    connections: [],
    rates: [],
    version: null
});

/** @type {LubricantOfferSnapshot} */
let snapshot = { ...EMPTY_SNAPSHOT };
let enabled = false;
let refreshTimer = null;
let requestSequence = 0;

function connectionInput(items) {
    const grouped = new Map();
    for (const item of Array.isArray(items) ? items : []) {
        const product =
            typeof getRuryProductById === 'function' ? getRuryProductById(item.productId) : null;
        const category = String(product?.category ?? '');
        if (!category.startsWith('Rury') && !category.startsWith('Duże Rury')) continue;
        const dn =
            typeof getProductDiameter === 'function' ? getProductDiameter(item.productId) : null;
        const connections = Number(
            window.orderEditMode ? (item.orderedQuantity ?? item.quantity) : item.quantity
        );
        if (!dn || !Number.isFinite(connections) || connections < 0) {
            throw new Error(
                `Nie można ustalić DN lub ilości dla rury ${String(item.name ?? item.productId)}`
            );
        }
        const key = String(dn);
        grouped.set(key, (grouped.get(key) || 0) + connections);
    }
    return [...grouped.entries()]
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([dn, connections]) => ({ dn, connections }));
}

function sameConnections(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}

function showSnapshot() {
    const toggle = document.getElementById('rury-lubricant-enabled');
    const quantity = document.getElementById('rury-lubricant-quantity');
    const summary = document.getElementById('rury-lubricant-summary');
    if (toggle && 'checked' in toggle) toggle.checked = enabled;
    if (toggle && 'disabled' in toggle) toggle.disabled = !!window.orderEditMode;
    if (quantity && 'value' in quantity)
        quantity.value = snapshot.manualOverride ? String(snapshot.quantityKg) : '';
    if (!summary) return;
    summary.dataset.enabled = String(enabled && snapshot.priceNetto > 0);
    summary.dataset.priceNetto = String(snapshot.priceNetto || 0);
    summary.dataset.quantityKg = String(snapshot.quantityKg || 0);
    summary.dataset.packageCount = String(snapshot.packageCount || 0);
    if (!enabled) {
        summary.textContent = 'Wyłączony — bez dodatkowej pozycji i kosztu';
        return;
    }
    const rateSources =
        [...new Set(snapshot.rates.map((rate) => rate.source))].join(', ') || 'brak połączeń';
    const approval = snapshot.adminApproved ? ' · zatwierdzone przez administratora' : '';
    summary.textContent = `${snapshot.packageCount} opak. × ${snapshot.packageKg} kg = ${snapshot.quantityKg} kg · ${snapshot.priceNetto.toFixed(2)} PLN netto · ${rateSources}${approval}`;
}

export function getSnapshot() {
    return structuredClone(snapshot);
}

function renderOfferTotals() {
    if (typeof window.updateOfferSummary === 'function') window.updateOfferSummary();
}

async function requestCalculation(items, manualQuantityKg = undefined) {
    const connections = connectionInput(items);
    const { calculateLubricant } = await import('../shared/lubricantClient.js');
    const options = {
        ...(snapshot.version ? { versionId: snapshot.version.id } : {}),
        ...(manualQuantityKg !== undefined
            ? { manualQuantityKg }
            : snapshot.manualOverride
              ? { manualQuantityKg: snapshot.quantityKg }
              : {})
    };
    try {
        return await calculateLubricant(connections, options);
    } catch (error) {
        if (
            error?.code !== 'ADMIN_APPROVAL_REQUIRED' ||
            error.status !== 409 ||
            window.currentUser?.role !== 'admin'
        ) {
            throw error;
        }
        const calculation = error.payload?.calculation;
        const warnings = Array.isArray(calculation?.warnings)
            ? calculation.warnings.join('\n')
            : '';
        const confirmed = await window.appConfirm(
            `Zastosowanie stawki spoza tabeli wymaga zatwierdzenia.${warnings ? `\n${warnings}` : ''}\n\nZatwierdzić ten snapshot środka poślizgowego?`,
            { title: 'Zatwierdzenie administratora', type: 'warning', okText: 'Zatwierdź' }
        );
        if (!confirmed) throw new Error('Zatwierdzenie administratora zostało anulowane');
        return calculateLubricant(connections, {
            ...options,
            versionId: error.payload.version.id,
            adminApproval: true
        });
    }
}

export async function setManualQuantity(value, items) {
    if (value === '') {
        snapshot = { ...snapshot, manualOverride: false };
        const sequence = ++requestSequence;
        const result = await requestCalculation(items);
        if (sequence !== requestSequence || !enabled) return snapshot;
        snapshot = toSnapshot(result);
        showSnapshot();
        renderOfferTotals();
        return snapshot;
    }
    const manualQuantityKg = Number(value);
    if (!Number.isInteger(manualQuantityKg) || manualQuantityKg < 0 || manualQuantityKg % 5 !== 0) {
        throw new Error('Ręczna ilość środka musi być nieujemną wielokrotnością 5 kg');
    }
    if (!enabled) throw new Error('Najpierw włącz pozycję środka poślizgowego');
    const sequence = ++requestSequence;
    const result = await requestCalculation(items, manualQuantityKg);
    if (sequence !== requestSequence || !enabled) return snapshot;
    snapshot = toSnapshot(result);
    showSnapshot();
    renderOfferTotals();
    return snapshot;
}

function toSnapshot(result) {
    const calculation = result.calculation;
    return {
        enabled: true,
        rawKg: calculation.rawKg,
        packageKg: calculation.packageKg,
        quantityKg: calculation.quantityKg,
        packageCount: calculation.packageCount,
        priceNetto: calculation.priceNetto,
        manualOverride: calculation.manualOverride,
        adminApproved: calculation.adminApproved,
        connections: result.connections,
        rates: calculation.rates,
        version: result.version
    };
}

function disabledSnapshot(previous = snapshot) {
    return {
        ...EMPTY_SNAPSHOT,
        ...(previous?.enabled ? { previousSnapshot: structuredClone(previous) } : {})
    };
}

function enabledSnapshot(current) {
    const previous = current?.previousSnapshot;
    if (previous && typeof previous === 'object')
        return { ...structuredClone(previous), enabled: true };
    return { ...EMPTY_SNAPSHOT, enabled: true };
}

async function refresh(items) {
    if (!enabled) return snapshot;
    const connections = connectionInput(items);
    if (snapshot.version && sameConnections(connections, snapshot.connections)) {
        renderOfferTotals();
        return snapshot;
    }
    const replacedManualOverride = snapshot.manualOverride;
    if (replacedManualOverride) snapshot = { ...snapshot, manualOverride: false };
    const sequence = ++requestSequence;
    showSnapshot();
    const summary = document.getElementById('rury-lubricant-summary');
    if (summary) summary.textContent = 'Przeliczanie środka poślizgowego…';
    try {
        const result = await requestCalculation(items);
        if (sequence !== requestSequence || !enabled) return snapshot;
        snapshot = toSnapshot(result);
        showSnapshot();
        if (replacedManualOverride && typeof showToast === 'function') {
            showToast(
                'Po zmianie połączeń korekta ręczna została zastąpiona wynikiem automatycznym',
                'info'
            );
        }
        renderOfferTotals();
        return snapshot;
    } catch (error) {
        if (sequence !== requestSequence) return snapshot;
        if (summary)
            summary.textContent = error.message || 'Nie udało się przeliczyć środka poślizgowego';
        if (typeof showToast === 'function')
            showToast(summary?.textContent || 'Błąd kalkulacji', 'warning');
        throw error;
    }
}

export function reset() {
    requestSequence += 1;
    enabled = false;
    snapshot = { ...EMPTY_SNAPSHOT };
    showSnapshot();
    renderOfferTotals();
}

export function restore(value) {
    requestSequence += 1;
    const row = value && typeof value === 'object' ? value : null;
    snapshot = row ? structuredClone(row) : { ...EMPTY_SNAPSHOT };
    enabled = row?.enabled === true;
    showSnapshot();
    renderOfferTotals();
}

export async function setEnabled(value, items) {
    requestSequence += 1;
    enabled = !!value;
    if (!enabled) {
        snapshot = disabledSnapshot();
        showSnapshot();
        renderOfferTotals();
        return snapshot;
    }
    snapshot = enabledSnapshot(snapshot);
    showSnapshot();
    return refresh(items);
}

export function scheduleRefresh(items) {
    if (!enabled) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        refreshTimer = null;
        refresh(items).catch(() => {});
    }, 250);
}

export async function snapshotForSave(items) {
    if (!enabled) return structuredClone(snapshot);
    return refresh(items);
}

export async function recalculateForItems(items) {
    if (!enabled) return { ...EMPTY_SNAPSHOT };
    return refresh(items);
}

document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const items = window.currentOfferItems || [];
    if (target.id === 'rury-lubricant-enabled') {
        setEnabled(target.checked, items).catch((error) => {
            enabled = false;
            snapshot = disabledSnapshot(snapshot);
            showSnapshot();
            if (typeof showToast === 'function') showToast(error.message, 'error');
        });
    } else if (target.id === 'rury-lubricant-quantity') {
        setManualQuantity(target.value, items).catch((error) => {
            if (typeof showToast === 'function') showToast(error.message, 'error');
            showSnapshot();
        });
    }
});
