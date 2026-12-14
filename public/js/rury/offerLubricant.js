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

function connectionInput(items, useOrderQuantities = false) {
    const grouped = new Map();
    for (const item of Array.isArray(items) ? items : []) {
        const product =
            typeof getRuryProductById === 'function' ? getRuryProductById(item.productId) : null;
        const category = String(product?.category ?? '');
        if (!category.startsWith('Rury') && !category.startsWith('Duże Rury')) continue;
        const dn =
            typeof getProductDiameter === 'function' ? getProductDiameter(item.productId) : null;
        const connections = Number(
            useOrderQuantities || window.orderEditMode
                ? (item.orderedQuantity ?? item.quantity)
                : item.quantity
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

function formatLubricantNumber(value, maximumFractionDigits = 2) {
    const number = Number(value);
    return (Number.isFinite(number) ? number : 0).toLocaleString('pl-PL', {
        minimumFractionDigits: Math.min(2, maximumFractionDigits),
        maximumFractionDigits
    });
}

function renderLubricantBreakdown(currentSnapshot, isEnabled) {
    const container = document.getElementById('rury-lubricant-breakdown');
    if (!container) return;
    container.hidden = !isEnabled;
    if (!isEnabled) return;

    const previousDetails = /** @type {HTMLDetailsElement|null} */ (
        container.querySelector('details')
    );
    const wasInitialized = container.dataset.initialized === 'true';
    const shouldOpen = wasInitialized ? !!previousDetails?.open : true;
    const rates = Array.isArray(currentSnapshot.rates) ? [...currentSnapshot.rates] : [];
    const connectionCount = rates.reduce(
        (total, rate) => total + (Number(rate.connections) || 0),
        0
    );
    const packageCount = Number(currentSnapshot.packageCount) || 0;
    const packageKg = Number(currentSnapshot.packageKg) || 0;
    const calculation =
        rates.length || packageCount > 0
            ? `<div class="table-wrap"><table class="rury-lubricant-breakdown__table">
                <thead><tr>
                    <th scope="col">Produkt</th>
                    <th scope="col" class="text-right">Połączenia</th>
                    <th scope="col" class="text-right">Zużycie (kg)</th>
                    <th scope="col" class="text-right">Ilość wiaderek</th>
                    <th scope="col" class="text-right">Cena</th>
                </tr></thead><tbody><tr>
                    <td>Środek poślizgowy</td>
                    <td class="text-right">${formatLubricantNumber(connectionCount, 0)} szt.</td>
                    <td class="text-right">${formatLubricantNumber(currentSnapshot.rawKg)} kg</td>
                    <td class="text-right">${formatLubricantNumber(packageCount, 0)} szt. × ${formatLubricantNumber(packageKg, 0)} kg</td>
                    <td class="text-right">${formatLubricantNumber(currentSnapshot.priceNetto)} PLN</td>
                </tr></tbody>
            </table></div>
            <p class="rury-lubricant-breakdown__empty">Wersja cennika: <strong>${escapeHtml(String(currentSnapshot.version?.version || '—'))}</strong></p>`
            : `<p class="rury-lubricant-breakdown__empty">${currentSnapshot.version ? 'Brak połączeń do przeliczenia.' : 'Pobieranie kalkulacji z aktywnego cennika…'}</p>`;

    container.innerHTML = `<details class="rury-lubricant-breakdown__details">
        <summary class="cat-header rury-lubricant-breakdown__header">
            <span><i data-lucide="droplets"></i> Kalkulacja środka poślizgowego <span class="cat-count">(${formatLubricantNumber(connectionCount, 0)} połączeń)</span></span>
            <i data-lucide="chevron-down" class="rury-lubricant-breakdown__chevron" aria-hidden="true"></i>
        </summary>
        <div class="rury-lubricant-breakdown__content">${calculation}</div>
    </details>`;
    const details = /** @type {HTMLDetailsElement|null} */ (container.querySelector('details'));
    if (details) details.open = shouldOpen;
    container.dataset.initialized = 'true';
    if (window.lucide) window.lucide.createIcons();
}

function showSnapshot() {
    const enabledChoice = document.getElementById('rury-lubricant-enabled');
    const disabledChoice = document.getElementById('rury-lubricant-disabled');
    const summary = document.getElementById('rury-lubricant-summary');
    if (enabledChoice && 'checked' in enabledChoice) enabledChoice.checked = enabled;
    if (disabledChoice && 'checked' in disabledChoice) disabledChoice.checked = !enabled;
    if (enabledChoice && 'disabled' in enabledChoice)
        enabledChoice.disabled = !!window.orderEditMode;
    if (disabledChoice && 'disabled' in disabledChoice)
        disabledChoice.disabled = !!window.orderEditMode;
    if (!summary) return;
    summary.dataset.enabled = String(enabled && snapshot.priceNetto > 0);
    summary.dataset.priceNetto = String(snapshot.priceNetto || 0);
    summary.dataset.quantityKg = String(snapshot.quantityKg || 0);
    summary.dataset.packageCount = String(snapshot.packageCount || 0);
    summary.dataset.packageKg = String(snapshot.packageKg || 0);
    const price = summary.querySelector('[data-rury-lubricant-price]');
    const quantity = summary.querySelector('[data-rury-lubricant-quantity]');
    if (price)
        price.textContent = `${Number(snapshot.priceNetto || 0).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} PLN`;
    if (quantity) quantity.textContent = enabled ? `${snapshot.quantityKg || 0} kg` : 'Wyłączony';
    renderLubricantBreakdown(snapshot, enabled);
}

export function getSnapshot() {
    return structuredClone(snapshot);
}

function renderOfferTotals() {
    if (typeof window.updateOfferSummary === 'function') window.updateOfferSummary();
}

async function requestCalculation(items, manualQuantityKg = undefined, calculationOptions = {}) {
    const connections = connectionInput(items, calculationOptions.useOrderQuantities === true);
    const { calculateLubricant } = await import('../shared/lubricantClient.js');
    const calculationSnapshot = calculationOptions.sourceSnapshot || snapshot;
    const options = {
        ...(calculationSnapshot.version ? { versionId: calculationSnapshot.version.id } : {}),
        ...(calculationSnapshot.adminApproved ? { adminApproval: true } : {}),
        ...(manualQuantityKg !== undefined
            ? { manualQuantityKg }
            : !calculationOptions.ignoreManualOverride && calculationSnapshot.manualOverride
              ? { manualQuantityKg: calculationSnapshot.quantityKg }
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

/** @param {unknown} offerSnapshot @param {Array<unknown>} items */
export async function calculateOrderPreview(offerSnapshot, items) {
    const source = /** @type {{enabled?:boolean}|null} */ (
        offerSnapshot && typeof offerSnapshot === 'object' ? offerSnapshot : null
    );
    if (!source?.enabled) return structuredClone(offerSnapshot);
    const result = await requestCalculation(items, undefined, {
        sourceSnapshot: offerSnapshot,
        useOrderQuantities: true,
        ignoreManualOverride: true
    });
    return toSnapshot(result);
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
    const quantity = document.querySelector('[data-rury-lubricant-quantity]');
    if (quantity) quantity.textContent = 'Pobieranie ceny z cennika…';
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
        if (quantity) quantity.textContent = 'Nie udało się pobrać ceny z cennika';
        if (typeof showToast === 'function')
            showToast(error.message || 'Nie udało się przeliczyć środka poślizgowego', 'warning');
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

export async function snapshotForSave(items, packageCount = undefined) {
    if (!enabled) return structuredClone(snapshot);
    if (packageCount !== undefined) {
        const count = Number(packageCount);
        if (!Number.isSafeInteger(count) || count < 1)
            throw new RangeError('Liczba wiaderek musi być dodatnią liczbą całkowitą');
        const result = await requestCalculation(items, count * snapshot.packageKg);
        return toSnapshot(result);
    }
    return refresh(items);
}

/**
 * Build order lubricant snapshots from the linked offer, not stale module state.
 * @param {unknown} offerSnapshot
 * @param {Array<unknown>} items
 */
export async function snapshotForOrder(offerSnapshot, items) {
    restore(offerSnapshot);
    const originalSnapshot = getSnapshot();
    const orderSnapshot = await calculateOrderPreview(originalSnapshot, items);
    return { originalSnapshot, orderSnapshot };
}

export async function recalculateForItems(items) {
    if (!enabled) return { ...EMPTY_SNAPSHOT };
    return refresh(items);
}

document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const items = window.currentOfferItems || [];
    if (target.id === 'rury-lubricant-enabled' || target.id === 'rury-lubricant-disabled') {
        setEnabled(target.id === 'rury-lubricant-enabled', items).catch((error) => {
            enabled = false;
            snapshot = disabledSnapshot(snapshot);
            showSnapshot();
            if (typeof showToast === 'function') showToast(error.message, 'error');
        });
    }
});
