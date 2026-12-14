// @ts-check

import { calculateLubricant } from '../shared/lubricantClient.js';

/** @typedef {{ dn: number|string, connections: number, sealTypeId: string|null }} StudnieLubricantConnection */
/** @typedef {{ id: string, name?: string, componentType?: string, dn?: number|string, sealTypeId?: string|null }} CatalogProduct */
/** @typedef {{ productId: string, quantity?: number|string }} WellConfigItem */
/** @typedef {{ config?: WellConfigItem[] }} WellWithConfig */
/** @typedef {{eligible:boolean,mixed:boolean,includedSealTypes:string[],excludedSealTypes:string[],connectionsKey:string|null,connections:StudnieLubricantConnection[],version:{id:string,version:string,sha256:string}|null}} LubricantQualification */
/** @typedef {{enabled:boolean,rawKg:number,quantityKg:number,packageKg:number,packageCount:number,priceNetto:number,productIndex?:string,manualOverride:boolean,adminApproved:boolean,rates:Array<object>,connections?:StudnieLubricantConnection[],includedSealTypes?:string[],excludedSealTypes?:string[],version:{id:string,version:string,sha256:string}|null,previousSnapshot?:StudnieLubricantSnapshot}} StudnieLubricantSnapshot */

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
let currentProductIndex = '';
let calculationSequence = 0;
let qualificationSequence = 0;
let currentQualification = /** @type {LubricantQualification} */ ({
    eligible: false,
    mixed: false,
    includedSealTypes: [],
    excludedSealTypes: [],
    connectionsKey: null,
    connections: [],
    version: null
});

function summarizeLubricantQualification(result) {
    const includedSealTypes = [
        ...new Set(
            (Array.isArray(result?.countedConnections) ? result.countedConnections : [])
                .filter((connection) => Number(connection?.connections) > 0)
                .map((connection) => String(connection?.sealTypeId || '').trim())
                .filter(Boolean)
        )
    ].sort();
    const excludedSealTypes = [
        ...new Set(
            (Array.isArray(result?.excludedConnections) ? result.excludedConnections : [])
                .filter((connection) => Number(connection?.connections) > 0)
                .map((connection) => String(connection?.sealTypeId || 'BRAK_USZCZELKI').trim())
                .filter(Boolean)
        )
    ].sort();
    const eligible =
        Array.isArray(result?.countedConnections) &&
        result.countedConnections.some((connection) => Number(connection?.connections) > 0);
    return {
        eligible,
        mixed: eligible && excludedSealTypes.length > 0,
        includedSealTypes,
        excludedSealTypes
    };
}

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

/** @param {unknown} sourceSnapshot @param {unknown[]} selectedWells */
export async function calculateOrderLubricantPreview(sourceSnapshot, selectedWells) {
    const source =
        /** @type {{enabled?:boolean,version?:{id?:string},adminApproved?:boolean}|null} */ (
            sourceSnapshot && typeof sourceSnapshot === 'object' ? sourceSnapshot : null
        );
    if (!source?.enabled) return { packageCount: 0, quantityKg: 0 };
    const connections = buildStudnieLubricantConnections(
        selectedWells,
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    if (connections.length === 0) return { packageCount: 0, quantityKg: 0 };
    const result = await calculateLubricant(connections, {
        ...(source.version?.id ? { versionId: source.version.id } : {}),
        ...(source.adminApproved ? { adminApproval: true } : {})
    });
    return {
        packageCount: Number(result.calculation?.packageCount) || 0,
        quantityKg: Number(result.calculation?.quantityKg) || 0
    };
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
    qualificationSequence++;
    if (!snapshot || typeof snapshot !== 'object' || !('enabled' in snapshot)) {
        currentSnapshot = structuredClone(EMPTY_SNAPSHOT);
        currentQualification = {
            eligible: false,
            mixed: false,
            includedSealTypes: [],
            excludedSealTypes: [],
            connectionsKey: null,
            connections: [],
            version: null
        };
        writeSnapshotToControls(currentSnapshot);
        return;
    }
    currentSnapshot = structuredClone(/** @type {StudnieLubricantSnapshot} */ (snapshot));
    const snapshotFields = /** @type {Record<string, unknown>} */ (currentSnapshot);
    currentProductIndex = String(snapshotFields.productIndex || '').trim();
    const includedSealTypes = Array.isArray(snapshotFields.includedSealTypes)
        ? [...snapshotFields.includedSealTypes]
        : [];
    const excludedSealTypes = Array.isArray(snapshotFields.excludedSealTypes)
        ? [...snapshotFields.excludedSealTypes]
        : [];
    const hasQualificationSnapshot =
        Array.isArray(snapshotFields.includedSealTypes) &&
        Array.isArray(snapshotFields.excludedSealTypes);
    delete snapshotFields.productIndex;
    delete snapshotFields.eligible;
    delete snapshotFields.mixed;
    delete snapshotFields.includedSealTypes;
    delete snapshotFields.excludedSealTypes;
    if (!currentSnapshot.enabled) {
        const previousSnapshot = /** @type {Record<string, unknown>|undefined} */ (
            snapshotFields.previousSnapshot
        );
        currentProductIndex = String(previousSnapshot?.productIndex || '').trim();
        const canonicalPreviousSnapshot = previousSnapshot
            ? /** @type {StudnieLubricantSnapshot} */ (
                  /** @type {unknown} */ ({ ...previousSnapshot })
              )
            : null;
        if (canonicalPreviousSnapshot) {
            const previousFields = /** @type {Record<string, unknown>} */ (
                canonicalPreviousSnapshot
            );
            delete previousFields.productIndex;
            delete previousFields.eligible;
            delete previousFields.mixed;
            delete previousFields.includedSealTypes;
            delete previousFields.excludedSealTypes;
        }
        currentSnapshot = {
            ...EMPTY_SNAPSHOT,
            ...(canonicalPreviousSnapshot ? { previousSnapshot: canonicalPreviousSnapshot } : {})
        };
    }
    currentQualification = {
        eligible: currentSnapshot.enabled || includedSealTypes.length > 0,
        mixed: includedSealTypes.length > 0 && excludedSealTypes.length > 0,
        includedSealTypes: includedSealTypes,
        excludedSealTypes: excludedSealTypes,
        connectionsKey: hasQualificationSnapshot
            ? JSON.stringify(currentSnapshot.connections || [])
            : null,
        connections: [...(currentSnapshot.connections || [])],
        version: currentSnapshot.version
    };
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
    qualificationSequence++;
    const connections = buildStudnieLubricantConnections(
        wells,
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    const result = await calculateLubricant(connections, options);
    if (sequence !== calculationSequence) return getStudnieLubricantSnapshot();
    const qualification = summarizeLubricantQualification(result);
    currentQualification = {
        ...qualification,
        connectionsKey: JSON.stringify(connections),
        connections,
        version: result.version
    };
    if (!qualification.eligible) {
        currentSnapshot = disabledSnapshot();
        writeSnapshotToControls(currentSnapshot);
        writeQualificationToControls();
        return structuredClone(currentSnapshot);
    }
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
    currentProductIndex = String(result.productIndex || '').trim();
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
    const sequence = ++qualificationSequence;
    const connections = buildStudnieLubricantConnections(
        wells,
        Array.isArray(window.studnieProducts) ? window.studnieProducts : []
    );
    const connectionsKey = JSON.stringify(connections);
    const hasChanged =
        connectionsKey !== JSON.stringify(currentSnapshot.connections || []) ||
        connectionsKey !== currentQualification.connectionsKey;
    const versionId = currentSnapshot.version?.id || currentQualification.version?.id;

    if (!currentSnapshot.enabled && !hasChanged && currentQualification.connectionsKey) {
        return getStudnieLubricantSnapshot();
    }
    if (currentSnapshot.enabled && !hasChanged && currentProductIndex)
        return getStudnieLubricantSnapshot();
    if (currentSnapshot.enabled) {
        return calculateStudnieLubricantSnapshot(wells, { versionId });
    }

    const panel = document.getElementById('studnie-lubricant-controls');
    try {
        const result = await calculateLubricant(connections, { versionId });
        if (sequence !== qualificationSequence) return getStudnieLubricantSnapshot();
        currentQualification = {
            ...summarizeLubricantQualification(result),
            connectionsKey,
            connections,
            version: result.version
        };
        currentSnapshot = disabledSnapshot();
        if (panel) panel.dataset.snapshot = JSON.stringify(currentSnapshot);
    } catch (error) {
        if (sequence !== qualificationSequence) return getStudnieLubricantSnapshot();
        const payload =
            /** @type {Error & {payload?:{countedConnections?:unknown[],excludedConnections?:unknown[],version?:LubricantQualification['version']}}} */ (
                error
            ).payload;
        if (payload?.countedConnections || payload?.excludedConnections) {
            currentQualification = {
                ...summarizeLubricantQualification(payload),
                connectionsKey,
                connections,
                version: payload.version || null
            };
        } else {
            currentQualification = {
                eligible: false,
                mixed: false,
                includedSealTypes: [],
                excludedSealTypes: [],
                connectionsKey,
                connections,
                version: null
            };
            if (typeof window.showToast === 'function')
                window.showToast('Nie udało się sprawdzić cennika środka.', 'error');
        }
    }
    writeQualificationToControls();
    return getStudnieLubricantSnapshot();
}

function writeQualificationToControls() {
    const enabled = document.getElementById('studnie-lubricant-enabled');
    const disabled = document.getElementById('studnie-lubricant-disabled');
    const choices = document.getElementById('studnie-lubricant-choices');
    const card = document.querySelector('.studnie-lubricant-card');
    const isDisabled = !currentQualification.eligible;
    if (choices) choices.disabled = isDisabled;
    if (card) {
        card.classList.toggle('studnie-lubricant-card--disabled', isDisabled);
        card.setAttribute('aria-disabled', String(isDisabled));
    }
    if (enabled) {
        enabled.disabled = isDisabled;
        if (isDisabled) {
            enabled.checked = false;
            if (disabled) disabled.checked = true;
        }
    }
}

function writeSnapshotToControls(snapshot) {
    const panel = document.getElementById('studnie-lubricant-controls');
    if (!panel) return;
    panel.dataset.snapshot = JSON.stringify({
        ...snapshot,
        ...(snapshot.enabled && currentProductIndex ? { productIndex: currentProductIndex } : {})
    });
    const summary = document.getElementById('studnie-lubricant-summary');
    const price = summary?.querySelector('[data-studnie-lubricant-price]');
    const amount = summary?.querySelector('[data-studnie-lubricant-amount]');
    if (price)
        price.textContent = `${Number(snapshot.priceNetto || 0).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} PLN`;
    if (amount)
        amount.textContent = snapshot.enabled ? `${snapshot.quantityKg || 0} kg` : 'Wyłączony';
    const enabled = document.getElementById('studnie-lubricant-enabled');
    const disabled = document.getElementById('studnie-lubricant-disabled');
    if (enabled) enabled.checked = !!snapshot.enabled;
    if (disabled) disabled.checked = !snapshot.enabled;
    if (enabled) enabled.disabled = !currentQualification.eligible;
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
    const options = {
        versionId: useActiveVersion
            ? undefined
            : currentSnapshot.version?.id || currentQualification.version?.id
    };
    try {
        const snapshot = await calculateStudnieLubricantSnapshot(
            Array.isArray(window.wells) ? window.wells : [],
            options
        );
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
        if (typeof window.showToast === 'function')
            window.showToast(typedError.message || 'Nie udało się przeliczyć środka', 'error');
    }
}

/** @param {{useActiveVersion?:boolean,adminApproval?:boolean}} [options] */
async function recalculateFromControls(options = {}) {
    if (options.adminApproval) {
        try {
            const snapshot = await calculateStudnieLubricantSnapshot(
                Array.isArray(window.wells) ? window.wells : [],
                {
                    versionId: options.useActiveVersion ? undefined : currentSnapshot.version?.id,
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
        if (
            target?.id === 'studnie-lubricant-enabled' ||
            target?.id === 'studnie-lubricant-disabled'
        ) {
            const enabled =
                target.id === 'studnie-lubricant-enabled' &&
                /** @type {HTMLInputElement} */ (target).checked;
            if (enabled && !currentQualification.eligible) {
                /** @type {HTMLInputElement} */ (target).checked = false;
                return;
            }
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
    });
}
