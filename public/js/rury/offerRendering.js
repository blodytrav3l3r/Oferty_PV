// @ts-check
/* ===== RENDEROWANIE POZYCJI OFERTY (RURY) ===== */

const _moneyRoundOfferRendering = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    if (Math.abs(n) >= 1e21) return n;
    const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
    return (n < 0 ? -1 : 1) * (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100);
};

function renderOfferItems() {
    const _items = getActiveItemsArray();
    const tbody = document.getElementById('offer-items-body');
    if (_items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="14" class="empty-state">
      Wróć do kroku 2 aby dodać produkty</td></tr>`;
        updateOfferSummary();
        import('./offerLubricant.js')
            .then((module) => module.scheduleRefresh(_items))
            .catch((error) =>
                logger.warn('offerRendering', 'Nie udało się odświeżyć środka', error)
            );
        return;
    }

    _items.forEach((item) => {
        const product = getRuryProductById(item.productId);
        if (product !== undefined) {
            if (!item.name) item.name = product.name;
            if (item.unitPrice === undefined) item.unitPrice = product.price;

            if (!item.customLengthM) {
                item.weight = product.weight;
                item.transport = product.transport;
                item.lengthM = getProductLength(item.productId) / 1000;
            }
        } else {
            if (!item.name) item.name = 'Nieznany produkt (' + item.productId + ')';
        }

        if (!item.meters && item.quantity > 0 && item.lengthM > 0) {
            item.meters = item.quantity * item.lengthM;
        }

        if (item.pehdType) {
            const pehdProd = getRuryProductById(item.pehdType);
            if (pehdProd) {
                const area = getPipeInnerArea(item.productId);
                let ratio = 1;
                if (item.customLengthM) {
                    const origL = getProductLength(item.productId) / 1000;
                    if (origL > 0) ratio = item.customLengthM / origL;
                }
                item.pehdCostPerUnit = _moneyRoundOfferRendering(area * ratio * pehdProd.price);
            }
        }
    });

    _items.forEach((item) => {
        if (!item.uid)
            item.uid = 'rur_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    });

    const tripCost = getCostPerTrip();
    const transportCount =
        typeof getRuryTransportCount === 'function'
            ? getRuryTransportCount(_items)
            : calculateTransports(_items).totalTransports;
    const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
    const transportAllocation = getCurrentRuryTransportAllocation(
        _items,
        importedTransport ? importedTransport.cost : transportCount * tripCost
    );

    const { flat } = getSortedRuryItems(_items);

    // P4-P0: mapa zamówionych ilości + zbiór uid raz per render (nie per wiersz).
    const orderedMap =
        typeof computeOrderedQuantities === 'function' ? computeOrderedQuantities() : {};
    const orderedUidSet = new Set();
    if (typeof ordersRury !== 'undefined' && Array.isArray(ordersRury) && window.editingOfferId) {
        for (const o of ordersRury) {
            if (!o || o.offerId !== window.editingOfferId || !Array.isArray(o.items)) continue;
            for (const it of o.items) if (it && it.uid) orderedUidSet.add(it.uid);
        }
    }

    let html = '';
    let lp = 1;

    const offerColgroup = document.getElementById('offer-colgroup');
    if (offerColgroup) offerColgroup.innerHTML = buildRuryColgroup(0);

    let lastCat;
    flat.forEach(({ cat, dk, entries }) => {
        const displayEntries = entries.filter((e) => !e.item.isPehd);
        if (displayEntries.length === 0) return;
        if (cat !== lastCat) {
            html += `<tr class="offer-cat-header"><td colspan="14">${escapeHtml(cat)}</td></tr>`;
            lastCat = cat;
        }
        html += `<tr class="offer-diam-header"><td colspan="14">⌀ ${dk}</td></tr>`;
        displayEntries.forEach(({ item, originalIndex: i }) => {
            const displayQuantity =
                window.orderEditMode && Number(item.orderedQuantity) > 0
                    ? Number(item.orderedQuantity)
                    : item.quantity;
            const basePriceAfterDiscount = item.unitPrice * (1 - item.discount / 100);
            const pehdCost = item.pehdCostPerUnit || 0;
            const surcharge = item.surcharge || 0;
            const priceAfterDiscount = basePriceAfterDiscount + pehdCost + surcharge;

            const baseCents = Math.round(_moneyRoundTransport(priceAfterDiscount) * 100);
            const transportCents = getTransportAllocationCents(transportAllocation, item.uid);
            const transportPerUnit =
                Number.isInteger(displayQuantity) && displayQuantity > 0
                    ? transportCents / 100 / displayQuantity
                    : 0;
            const unitTotal = _moneyRoundTransport(baseCents / 100 + transportPerUnit);
            const netto = _moneyRoundTransport(
                (baseCents * displayQuantity + transportCents) / 100
            );
            const unitTotalLabel =
                !Number.isInteger(displayQuantity) && transportCents
                    ? fmt(_moneyRoundTransport(baseCents / 100))
                    : fmt(unitTotal);
            const transportLabel =
                !Number.isInteger(displayQuantity) && transportCents
                    ? `${fmt(transportCents / 100)} / poz.`
                    : transportPerUnit > 0
                      ? fmt(_moneyRoundTransport(transportPerUnit))
                      : '—';
            const hasLength = item.lengthM && item.lengthM > 0;
            const metersVal = hasLength ? item.meters || 0 : '';
            const autoTag = item.autoAdded
                ? ' <span class="fs-xs-warn80">(dodane automatycznie)</span>'
                : '';
            const is1m = isOneMetrePipe(item.productId);

            const pName = escapeHtml(item.name);

            let rowClass = '';
            if (item.autoAdded) {
                rowClass = 'row-autoadded';
            } else if (is1m) {
                rowClass = 'row-1m';
            }
            const active3mm =
                item.pehdType === 'PEHD-3MM' ? 'pehd-btn-active' : 'pehd-btn-inactive';
            const active4mm =
                item.pehdType === 'PEHD-4MM' ? 'pehd-btn-active' : 'pehd-btn-inactive';
            const pehdLabel =
                item.pehdType === 'PEHD-3MM'
                    ? 'PEHD 3mm'
                    : item.pehdType === 'PEHD-4MM'
                      ? 'PEHD 4mm'
                      : '';
            const baseUnitPrice = _moneyRoundOfferRendering(item.unitPrice);
            const pehdUnitPrice = _moneyRoundOfferRendering(item.pehdCostPerUnit || 0);
            const unitPriceWithPehd = pehdLabel
                ? _moneyRoundOfferRendering(baseUnitPrice + pehdUnitPrice)
                : baseUnitPrice;

            const remaining = Math.max(
                0,
                (item.quantity || 0) - (orderedMap[getConfigKey(item)] || 0)
            );
            const isLocked = window.orderEditMode ? false : remaining <= 0;
            const isOrdered = remaining <= 0 && orderedUidSet.has(item.uid);
            const uidAttr = escapeHtmlAttr(item.uid);
            const orderPositionId =
                window.orderEditMode && Number.isSafeInteger(item.ID_PZK)
                    ? `<small class="rury-order-position-id">ID_PZK: ${item.ID_PZK}</small>`
                    : '';

            const isEditableLength =
                cat === 'Rury Jajowe Betonowe' ||
                cat === 'Rury Jajowe Żelbetowe' ||
                cat === 'Duże Rury Żelbetowe';
            const lengthEditor =
                isEditableLength && hasLength && !isLocked
                    ? `<div class="length-editor" data-action="showPipeLengthModal" data-pid="${escapeHtmlAttr(item.productId)}" data-i="${i}" title="Zmień długość rury i automatycznie przelicz wagę oraz transport">
                            <i data-lucide="ruler" class="icon-xxs"></i>
                            <span>Dł:</span>
                            <span class="length-value">${fmt(item.customLengthM || item.lengthM)}m</span>
                            <i data-lucide="pencil" class="icon-xxs" style="opacity:0.65"></i>
                        </div>`
                    : '';

            const itemDiamRaw = (() => {
                let d = getProductDiameter(item.productId);
                if (!d && item.productId) {
                    const parts = item.productId.split('-');
                    if (parts.length >= 5) {
                        const code = parseInt(parts[4]);
                        if (!isNaN(code) && code > 0) d = code * 100;
                    }
                }
                return d || 0;
            })();
            const itemDiamAttr = itemDiamRaw > 0 ? `data-diameter="${itemDiamRaw}"` : '';
            const isAuto = item.autoAdded === true;

            let checkboxCell = '';
            if (isOrdered) {
                checkboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="item-order-checkbox" data-uid="${uidAttr}" checked disabled style="cursor:not-allowed;width:16px;height:16px;opacity:0.5" title="Wszystkie sztuki zamówione" aria-label="Wszystkie sztuki zamówione"></td>`;
            } else if (isAuto) {
                checkboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="item-order-checkbox item-order-auto" data-uid="${uidAttr}" ${itemDiamAttr} data-csp="updateOrderSelectionCount" data-csp-args="[]" data-csp-on="change" style="cursor:pointer;width:16px;height:16px;opacity:0.7" title="Dodawane automatycznie razem z rurą — odznacz aby pominąć" aria-label="Wybierz pozycję automatyczną"></td>`;
            } else {
                checkboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="item-order-checkbox item-order-pipe cursor-pointer icon-sm" data-uid="${uidAttr}" ${itemDiamAttr} data-csp="$orderPipeCheck" data-csp-on="change" aria-label="Wybierz pozycję do zamówienia"></td>`;
            }

            let orderCell = '';
            if (isOrdered) {
                orderCell =
                    '<td class="text-center"><span class="order-fully-badge">Zamówione</span></td>';
            } else if (isAuto) {
                orderCell =
                    '<td class="text-center"><span class="order-fully-badge order-fully-badge--auto">Auto</span></td>';
            } else if (remaining > 0) {
                const inputId = 'order-qty-' + item.uid;
                orderCell = `<td class="text-center text-nowrap" data-csp-stop="1" >
                  <span class="rury-input-suffix-wrap"><input type="number" id="${inputId}" class="order-partial-qty" value="${remaining}" min="1" max="${remaining}" title="Ilość do zamówienia (pozostało ${remaining} z ${item.quantity})" aria-label="Ilość do zamówienia (pozostało ${remaining} z ${item.quantity})"><span class="rury-input-suffix" aria-hidden="true">szt.</span></span>
                  <span class="order-qty-max">/ ${item.quantity}</span>
                </td>`;
            } else {
                orderCell =
                    '<td class="text-center"><span class="order-qty-all">&mdash;</span></td>';
            }
            const orderedRowStyle = isOrdered
                ? 'border-left:3px solid rgba(var(--accent-rgb), 0.5); background:rgba(var(--accent-rgb), 0.05);'
                : '';
            const lockAttr = isLocked ? ' disabled' : '';

            html += `<tr class="${rowClass}" data-uid="${uidAttr}" ${orderedRowStyle ? `style="${orderedRowStyle}"` : ''}>
          ${checkboxCell}
          <td class="rury-col-num" style="text-align:left">${lp++}</td>
          <td style="max-width:400px;text-align:left">${pName}${autoTag}${lengthEditor}${orderPositionId}</td>
          <td class="rury-col-num text-right"><span class="text-center-block">${fmt(unitPriceWithPehd)}</span>${pehdLabel ? `<span class="text-center-block"><small class="text-warn">Rura ${fmt(baseUnitPrice)} + ${pehdLabel} ${fmt(pehdUnitPrice)}</small></span>` : ''}</td>
          <td class="text-right qty-cell"><span class="text-center-block">${
              hasLength
                  ? `<span class="rury-input-suffix-wrap"><input type="number" class="edit-input w-75-c" min="0" step="0.1" value="${metersVal}" data-csp-2="$select" data-csp-3="updateItemMeters" data-csp-3-args="${escapeHtmlAttr(JSON.stringify([i, '$value']))}" data-csp-3-on="change" title="Metry bieżące" aria-label="Metry bieżące"${lockAttr}><span class="rury-input-suffix" aria-hidden="true">m</span></span>`
                  : '—'
          }</span></td>
          <td class="text-right qty-cell"><span class="text-center-block"><span class="rury-input-suffix-wrap"><input type="number" class="edit-input w-75-c" min="1" value="${displayQuantity}" data-csp-2="$select" data-csp-3="updateItem" data-csp-3-args="${escapeHtmlAttr(JSON.stringify([i, 'quantity', '$value']))}" data-csp-3-on="change" aria-label="Ilość [szt.]"${lockAttr}><span class="rury-input-suffix" aria-hidden="true">szt.</span></span></span></td>
          ${orderCell}
          <td class="text-right qty-cell"><span class="text-center-block"><span class="rury-input-suffix-wrap"><input type="number" class="edit-input w-75-c" min="0" max="100" step="0.5" value="${item.discount}" data-csp-2="$select" data-csp-3="updateItem" data-csp-3-args="${escapeHtmlAttr(JSON.stringify([i, 'discount', '$value']))}" data-csp-3-on="change" aria-label="Rabat [%]"${lockAttr}><span class="rury-input-suffix" aria-hidden="true">%</span></span></span></td>
          <td class="rury-col-num text-right" ><span class="text-center-block">${unitTotalLabel}</span></td>
          <td class="text-right"><span class="text-center-block"><input type="number" class="edit-input w-75-c"  min="0" step="0.01" value="${item.surcharge || 0}" data-csp-2="$select" data-csp-3="updateItem" data-csp-3-args="${escapeHtmlAttr(JSON.stringify([i, 'surcharge', '$value']))}" data-csp-3-on="change" aria-label="Dopłata [PLN]"${lockAttr}></span></td>
          <td class="rury-col-num" style="text-align:right;color:var(--warn)"><span class="text-center-block">${transportLabel}</span></td>
          <td class="rury-col-num" style="text-align:right;font-weight: var(--fw-semibold)"><span class="text-center-block">${fmt(netto)}</span></td>
          <td class="text-right"><span class="text-center-block"><input type="text" class="edit-input" style="width:200px;text-align:center" value="${escapeHtmlAttr(item.commercialVersion || '')}" data-csp="updateItemText" data-csp-args="${escapeHtmlAttr(JSON.stringify([i, 'commercialVersion', '$value']))}" data-csp-on="change" placeholder="Notatki"${lockAttr}></span></td>
          <td style="text-align:right;white-space:nowrap;">
            <div style="display: inline-flex; align-items: center; gap: 0.5rem; justify-content: center;">
              ${
                  getPipeInnerArea(item.productId) > 0 && !item.autoAdded
                      ? `
                <div class="pehd-btn-stack">
                  <button class="btn btn-sm btn-secondary pehd-btn ${active3mm}" data-action="addPehdToPipe" data-i="${i}" data-fmt="PEHD-3MM" title="Dolicz wkładkę 3mm" aria-pressed="${item.pehdType === 'PEHD-3MM'}" aria-label="Wkładka PEHD 3mm">+ PEHD 3mm</button>
                  <button class="btn btn-sm btn-secondary pehd-btn ${active4mm}" data-action="addPehdToPipe" data-i="${i}" data-fmt="PEHD-4MM" title="Dolicz wkładkę 4mm" aria-pressed="${item.pehdType === 'PEHD-4MM'}" aria-label="Wkładka PEHD 4mm">+ PEHD 4mm</button>
                </div>
              `
                      : ''
              }
              <button class="btn-icon" title="Usuń" aria-label="Usuń" data-action="removeOfferItem" data-i="${i}"><i data-lucide="x" aria-hidden="true"></i></button>
            </div>
          </td>
        </tr>`;
        });
    });

    tbody.innerHTML = html;
    if (window.lucide) lucide.createIcons();
    updateOfferSummary();
    import('./offerLubricant.js')
        .then((module) => module.scheduleRefresh(_items))
        .catch((error) => logger.warn('offerRendering', 'Nie udało się odświeżyć środka', error));
}
window.renderOfferItems = renderOfferItems;

/* ===== Delegacja kliknięć (data-action) — TASK-036 ===== */
if (typeof document !== 'undefined' && !window.__orrDelegated) {
    window.__orrDelegated = true;
    document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-action]');
        if (!el) return;
        const action = el.getAttribute('data-action') || '';
        const pid = el.getAttribute('data-pid');
        const i = el.getAttribute('data-i');
        const fmt = el.getAttribute('data-fmt');
        if (action === 'showPipeLengthModal') {
            window.showPipeLengthModal(pid, parseInt(i, 10));
        } else if (action === 'addPehdToPipe') {
            window.addPehdToPipe(parseInt(i, 10), fmt);
        } else if (action === 'removeOfferItem') {
            window.removeOfferItem(parseInt(i, 10));
        }
    });
}
