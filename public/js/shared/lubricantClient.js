// @ts-check

/** @typedef {{ dn: number|string, connections: number, sealTypeId?: string|null }} LubricantConnectionInput */
/** @typedef {{ manualQuantityKg?: number, versionId?: string, adminApproval?: boolean }} LubricantCalculationOptions */

/**
 * Calls the server-owned lubricant calculator. Server response shape:
 * `{version, countedConnections, excludedConnections, calculation}`.
 * @param {LubricantConnectionInput[]} connections
 * @param {LubricantCalculationOptions} [options]
 */
export async function calculateLubricant(connections, options = {}) {
    const headers = typeof window.authHeaders === 'function' ? window.authHeaders() : {};
    const response = await fetch('/api/lubricant-pricing/calculate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ connections, ...options })
    });
    let payload;
    try {
        payload = await response.json();
    } catch (_error) {
        payload = null;
    }
    if (!response.ok) {
        const error = /** @type {Error & {status: number, code?: string, payload?: unknown}} */ (
            new Error(payload && payload.error ? payload.error : `HTTP ${response.status}`)
        );
        error.status = response.status;
        error.code = payload && payload.code;
        error.payload = payload;
        throw error;
    }
    return payload;
}
