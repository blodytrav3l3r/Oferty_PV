// @ts-check

import { calculateLubricant } from '../shared/lubricantClient.js';

/** @typedef {{ dn: number|string, connections: number, sealTypeId: string|null }} StudnieLubricantConnection */
/** @typedef {{ id: string, name?: string, componentType?: string, dn?: number|string, sealTypeId?: string|null }} CatalogProduct */
/** @typedef {{ productId: string, quantity?: number|string }} WellConfigItem */
/** @typedef {{ config?: WellConfigItem[] }} WellWithConfig */
/** @typedef {{enabled:boolean,rawKg:number,quantityKg:number,packageKg:number,packageCount:number,priceNetto:number,manualOverride:boolean,adminApproved:boolean,rates:Array<object>,connections?:StudnieLubricantConnection[],version:{id:string,version:string,sha256:string}|null,previousSnapshot?:StudnieLubricantSnapshot}} StudnieLubricantSnapshot */

const EMPTY_SNAPSHOT = Object.freeze({
    enabled: false,
    rawKg: 0,
    quantityKg: 0,
    packageKg: 5,
    packageCount: 0,
    priceNetto: 0,
    manualOverride: false,
    adminApproved: false,
    rates: [],
    connections: [],
    version: null
});

let currentSnapshot = /** @type {StudnieLubricantSnapshot} */ (EMPTY_SNAPSHOT);
let calculationSequence = 0;

/**
 * Buduje wejście kalkulatora z uszczelek faktycznie zapisanych w konfiguracjach studni.
 *
 * @param {unknown[]} wells
 * @param {unknown[]} products
 * @returns {StudnieLubricantConnection[]}
 */
export function buildStudnieLubricantConnections(wells, products) {
    /** @type {Map<string, CatalogProduct>} */
    const productsById = new Map(
        (Array.isArray(products) ? products : [])
            .filter((product) => product && typeof product === 'object' && 'id' in product)
            .map((product) => /** @type {CatalogProduct} */ (product))
            .map((product) => [product.id, product])
    );
    const connections = [];

    (Array.isArray(wells) ? wells : []).forEach((well) => {
        const wellWithConfig = /** @type {WellWithConfig|null} */ (well);
        const config =
            wellWithConfig && Array.isArray(wellWithConfig.config) ? wellWithConfig.config : [];
        config.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            const product = productsById.get(String(item.productId));
            if (!product || product.componentType !== 'uszczelka') return;

            const quantity = Number(item.quantity);
            if (!Number.isFinite(quantity) || quantity <= 0 || !product.dn) return;
            connections.push({
                dn: product.dn,
                connections: quantity,
                sealTypeId: resolveSealTypeId(product)
            });
        });
    });

    return connections;
}

/** @param {CatalogProduct} product @returns {string|null} */
function resolveSealTypeId(product) {
    if (typeof product.sealTypeId === 'string' && product.sealTypeId.trim()) {
        return product.sealTypeId.trim();
    }
    const name = String(product.name ?? '').toLocaleLowerCase('pl-PL');
    if (name.includes('sdv') && name.includes('pierścieniem odciążającym')) return 'SDV_PO';
    if (name.includes('nbr')) return 'NBR';
    if (name.includes('gsg')) return 'GSG';
    if (name.includes('sdv')) return 'SDV';
    return null;
}

/** @returns {StudnieLubricantSnapshot} */
export function getStudnieLubricantSnapshot() {
    return structuredClone(currentSnapshot);
}

/** @param {unknown} snapshot */
export function setStudnieLubricantSnapshot(snapshot) {
    calculationSequence++;
    if (!snapshot || typeof snapshot !== 'object' || !('enabled' in snapshot)) {
        currentSnapshot = structuredClone(EMPTY_SNAPSHOT);
        writeSnapshotToControls(currentSnapshot);
        return;
    }
    currentSnapshot = structuredClone(/** @type {StudnieLubricantSnapshot} */ (snapshot));
    writeSnapshotToControls(currentSnapshot);
}

function disabledSnapshot(previous = currentSnapshot) {
    return {
        ...EMPTY_SNAPSHOT,
        ...(previous?.enabled ? { previousSnapshot: structuredClone(previous) } : {})
    };
}

/**
 * Calculates against an explicit, immutable pricelist version when supplied.
 *
 * @param {unknown[]} wells
 * @param {{versionId?:string,manualQuantityKg?:number,adminApproval?:boolean}} [options]
 * @returns {Promise<StudnieLubricantSnapshot>}
 */
export async function calculateStudnieLubricantSnapshot(wells, options = {}) {
    const sequence = ++calculationSequence;
    const connections = buildStudnieLubricantConnections(
        wells,
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    const result = await calculateLubricant(connections, options);
    if (sequence !== calculationSequence) return getStudnieLubricantSnapshot();
    const calculation = result.calculation;
    const nextSnapshot = {
        enabled: true,
        rawKg: calculation.rawKg,
        quantityKg: calculation.quantityKg,
        packageKg: calculation.packageKg,
        packageCount: calculation.packageCount,
        priceNetto: calculation.priceNetto,
        manualOverride: calculation.manualOverride,
        adminApproved: calculation.adminApproved,
        rates: calculation.rates,
        connections,
        version: result.version
    };
    currentSnapshot = nextSnapshot;
    writeSnapshotToControls(currentSnapshot);
    return structuredClone(currentSnapshot);
}

/**
 * Uses saved data until the well gasket inputs change. Any recalculation stays
 * pinned to the snapshot's version; a pricelist update therefore needs an
 * explicit user action.
 *
 * @param {unknown[]} wells
 * @returns {Promise<StudnieLubricantSnapshot>}
 */
export async function reconcileStudnieLubricantSnapshot(wells) {
    if (!currentSnapshot.enabled) return getStudnieLubricantSnapshot();
    const manualInput = document.getElementById('studnie-lubricant-quantity');
    const manualQuantityKg =
        manualInput && manualInput.value !== '' ? Number(manualInput.value) : undefined;
    const manualChanged =
        manualQuantityKg === undefined
            ? currentSnapshot.manualOverride
            : !currentSnapshot.manualOverride || manualQuantityKg !== currentSnapshot.quantityKg;
    const connections = buildStudnieLubricantConnections(
        wells,
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    const inputsChanged =
        JSON.stringify(connections) !== JSON.stringify(currentSnapshot.connections || []);
    if (inputsChanged && currentSnapshot.manualOverride && typeof window.showToast === 'function') {
        window.showToast(
            'Po zmianie uszczelek korekta ręczna została zastąpiona wynikiem automatycznym',
            'info'
        );
    }
    if (inputsChanged && currentSnapshot.manualOverride && manualInput) manualInput.value = '';
    if (!manualChanged && !inputsChanged) {
        return getStudnieLubricantSnapshot();
    }
    return calculateStudnieLubricantSnapshot(wells, {
        versionId: currentSnapshot.version?.id,
        ...(inputsChanged ? {} : { manualQuantityKg })
    });
}

function writeSnapshotToControls(snapshot) {
    const panel = document.getElementById('studnie-lubricant-controls');
    if (!panel) return;
    panel.dataset.snapshot = JSON.stringify(snapshot);
    const enabled = document.getElementById('studnie-lubricant-enabled');
    if (enabled) enabled.checked = !!snapshot.enabled;
    const quantity = document.getElementById('studnie-lubricant-quantity');
    if (quantity)
        quantity.value =
            snapshot.enabled && snapshot.manualOverride ? String(snapshot.quantityKg) : '';
    renderSnapshotDetails(snapshot);
}

function renderSnapshotDetails(snapshot) {
    const details = document.getElementById('studnie-lubricant-details');
    if (!details) return;
    if (!snapshot.enabled) {
        details.textContent = 'Pozycja wyłączona';
        return;
    }
    details.textContent = `${snapshot.quantityKg} kg • ${snapshot.packageCount} wiader • ${snapshot.priceNetto.toFixed(2)} zł netto`;
}

async function calculateFromControls({ useActiveVersion = false } = {}) {
    const panel = document.getElementById('studnie-lubricant-controls');
    const enabled = document.getElementById('studnie-lubricant-enabled');
    if (!panel || !enabled) return;
    if (!enabled.checked) {
        setStudnieLubricantSnapshot(disabledSnapshot());
        if (typeof window.renderOfferSummary === 'function') window.renderOfferSummary();
        return;
    }
    const details = document.getElementById('studnie-lubricant-details');
    if (details) details.textContent = 'Przeliczam…';
    const quantityInput = document.getElementById('studnie-lubricant-quantity');
    const manualQuantityKg =
        quantityInput && quantityInput.value !== '' ? Number(quantityInput.value) : undefined;
    const connections = buildStudnieLubricantConnections(
        Array.isArray(window.wells) ? window.wells : [],
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    const inputsChanged =
        JSON.stringify(connections) !== JSON.stringify(currentSnapshot.connections || []);
    const replacedManualOverride = inputsChanged && currentSnapshot.manualOverride;
    if (replacedManualOverride && quantityInput) quantityInput.value = '';
    const options = {
        versionId: useActiveVersion ? undefined : currentSnapshot.version?.id,
        ...(!inputsChanged ? { manualQuantityKg } : {})
    };
    try {
        const snapshot = await calculateStudnieLubricantSnapshot(
            Array.isArray(window.wells) ? window.wells : [],
            options
        );
        if (replacedManualOverride && typeof window.showToast === 'function') {
            window.showToast(
                'Po zmianie uszczelek korekta ręczna została zastąpiona wynikiem automatycznym',
                'info'
            );
        }
        writeSnapshotToControls(snapshot);
        if (typeof window.renderOfferSummary === 'function') window.renderOfferSummary();
    } catch (error) {
        const typedError = /** @type {Error & {code?:string,payload?:any}} */ (error);
        if (
            typedError.code === 'ADMIN_APPROVAL_REQUIRED' &&
            typeof window.appConfirm === 'function'
        ) {
            const warnings = Array.isArray(typedError.payload?.calculation?.warnings)
                ? typedError.payload.calculation.warnings.join('\n')
                : 'Wynik używa stawki interpolowanej lub ekstrapolowanej.';
            const approved = await window.appConfirm(`${warnings}\n\nZatwierdzić wyliczenie?`, {
                okText: 'Zatwierdź i przelicz',
                type: 'danger'
            });
            if (approved) {
                await recalculateFromControls({ useActiveVersion, adminApproval: true });
                return;
            }
        }
        if (details) details.textContent = typedError.message || 'Nie udało się przeliczyć środka';
        if (typeof window.showToast === 'function')
            window.showToast(typedError.message || 'Nie udało się przeliczyć środka', 'error');
    }
}

/** @param {{useActiveVersion?:boolean,adminApproval?:boolean}} [options] */
async function recalculateFromControls(options = {}) {
    if (options.adminApproval) {
        const quantityInput = document.getElementById('studnie-lubricant-quantity');
        const manualQuantityKg =
            quantityInput && quantityInput.value !== '' ? Number(quantityInput.value) : undefined;
        try {
            const snapshot = await calculateStudnieLubricantSnapshot(
                Array.isArray(window.wells) ? window.wells : [],
                {
                    versionId: options.useActiveVersion ? undefined : currentSnapshot.version?.id,
                    manualQuantityKg,
                    adminApproval: true
                }
            );
            writeSnapshotToControls(snapshot);
            if (typeof window.renderOfferSummary === 'function') window.renderOfferSummary();
        } catch (error) {
            const message =
                error instanceof Error ? error.message : 'Nie udało się zatwierdzić wyliczenia';
            if (typeof window.showToast === 'function') window.showToast(message, 'error');
        }
        return;
    }
    return calculateFromControls(options);
}

if (typeof document !== 'undefined') {
    document.addEventListener('change', (event) => {
        const target = /** @type {HTMLElement|null} */ (event.target);
        if (target?.id === 'studnie-lubricant-enabled') {
            const enabled = /** @type {HTMLInputElement} */ (target).checked;
            if (!enabled) {
                setStudnieLubricantSnapshot(disabledSnapshot());
                if (typeof window.renderOfferSummary === 'function') window.renderOfferSummary();
            } else {
                if (currentSnapshot.previousSnapshot) {
                    currentSnapshot = {
                        ...structuredClone(currentSnapshot.previousSnapshot),
                        enabled: true
                    };
                    writeSnapshotToControls(currentSnapshot);
                }
                void recalculateFromControls();
            }
        }
        if (target?.id === 'studnie-lubricant-quantity') void recalculateFromControls();
        if (target?.matches('[data-studnie-lubricant-recalculate]'))
            void recalculateFromControls({ useActiveVersion: true });
    });
}
