// @ts-check
/* ===== PODSUMOWANIE OFERTY — RENDEROWANIE ===== */

function toggleWellExpansion(index, event) {
    if (event) event.stopPropagation();
    if (expandedWellIndices.has(index)) {
        expandedWellIndices.delete(index);
    } else {
        expandedWellIndices.add(index);
    }
    renderOfferSummary();
}

/**
 * Główna funkcja renderująca podsumowanie oferty.
 */
function renderOfferSummary() {
    const container = document.getElementById('offer-summary-body');
    if (!container) return;

    // Świeże błędy konfiguracji wszystkich studni (zapisane oferty bywają nieaktualne)
    refreshAllWellErrors();

    const order = orderEditMode ? getCurrentOfferOrder() : null;
    const orderChanges =
        orderEditMode && order
            ? getOrderChanges({ ...order, wells: wells })
            : { wells: {}, transportChanged: false };

    generateOfferNotes(false);

    const totals = calculateOfferTotals();

    let html = '';
    html += renderOrderProgressBanner();
    html += renderOfferSummaryTable(order, orderChanges, totals);

    container.innerHTML = html;

    if (window.lucide) window.lucide.createIcons({ root: container });

    const statusContainer = document.getElementById('offer-order-banner-top');
    if (statusContainer) {
        const statusHtml = renderOrderStatusBanner(order, orderChanges);
        statusContainer.innerHTML = statusHtml;
        statusContainer.classList.toggle('hidden', !statusHtml);
        if (statusHtml && window.lucide) window.lucide.createIcons({ root: statusContainer });
    }

    updateOfferSummaryUI(totals);
    const lubricantControls = document.getElementById('studnie-lubricant-controls');
    if (lubricantControls) {
        import('./offerLubricant.js')
            .then(async (lubricant) => {
                const previousSnapshot = lubricantControls.dataset.snapshot || '';
                await lubricant.reconcileStudnieLubricantSnapshot(wells || []);
                if (previousSnapshot !== lubricantControls.dataset.snapshot) renderOfferSummary();
            })
            .catch((error) => {
                if (typeof logger !== 'undefined')
                    logger.warn(
                        'offerRendering',
                        'Nie udało się przeliczyć środka poślizgowego',
                        error
                    );
            });
    }

    const saveBtn = document.getElementById('btn-save-studnie-offer');
    const createOrderBtn = document.getElementById('btn-create-order-offer');

    if (saveBtn) {
        if (orderEditMode) {
            saveBtn.innerHTML = '<i data-lucide="save" aria-hidden="true"></i> Zapisz zamówienie';
            saveBtn.onclick = () => {
                if (typeof saveCurrentOrder === 'function') saveCurrentOrder();
            };
            saveBtn.classList.remove('btn-primary');
            saveBtn.classList.add('btn-order-save');
            saveBtn.style.background = '';
            saveBtn.style.borderColor = '';

            if (createOrderBtn) createOrderBtn.classList.add('hidden');
        } else {
            saveBtn.innerHTML = '<i data-lucide="save" aria-hidden="true"></i> Zapisz ofertę';
            saveBtn.onclick = () => {
                if (typeof saveOfferStudnie === 'function') saveOfferStudnie();
            };
            saveBtn.classList.remove('btn-primary');
            saveBtn.classList.add('btn-order-save');
            saveBtn.style.background = '';
            saveBtn.style.borderColor = '';

            if (createOrderBtn) createOrderBtn.classList.remove('hidden');
        }
        if (window.lucide) window.lucide.createIcons({ root: saveBtn });
    }
}

/* ===== Rejestracja globali ===== */
window.toggleWellExpansion = toggleWellExpansion;
