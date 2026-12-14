// @ts-check
/* ===== PODSUMOWANIE OFERTY W ZAKŁADCE "OFERTA" ===== */

const _moneyRoundSummary =
    typeof roundMoney === 'function'
        ? roundMoney
        : (value) => {
              const n = Number(value);
              if (!Number.isFinite(n)) return 0;
              if (Math.abs(n) >= 1e21) return n;
              const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
              return (
                  (n < 0 ? -1 : 1) *
                  (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100)
              );
          };

function renderOfferSummaryTab() {
    // 1. Zaktualizuj dane klienta i inwestycji
    const dispName = document.getElementById('offer-disp-name');
    if (dispName) dispName.textContent = document.getElementById('client-name')?.value || '—';

    const dispNip = document.getElementById('offer-disp-nip');
    if (dispNip) dispNip.textContent = document.getElementById('client-nip')?.value || '—';

    const dispClientNumber = document.getElementById('offer-disp-client-number');
    if (dispClientNumber)
        dispClientNumber.textContent = document.getElementById('client-number')?.value || '—';

    const dispNumber = document.getElementById('offer-disp-number');
    if (dispNumber) dispNumber.textContent = document.getElementById('offer-number')?.value || '—';

    let ruryOrderNum = '—';
    try {
        if (typeof getCurrentRuryOrder === 'function') {
            const ro = getCurrentRuryOrder();
            if (ro && ro.orderNumber) ruryOrderNum = ro.orderNumber;
        }
    } catch (_e) {
        // pasywnie — span pokaże pauzę
    }
    const dispOrderNumber = document.getElementById('offer-disp-order-number');
    if (dispOrderNumber) dispOrderNumber.textContent = ruryOrderNum;

    const dispDate = document.getElementById('offer-disp-date');
    if (dispDate) dispDate.textContent = document.getElementById('offer-date')?.value || '—';

    const dispInvest = document.getElementById('offer-disp-invest');
    if (dispInvest)
        dispInvest.textContent = document.getElementById('offer-invest-name')?.value || '—';

    // Auto-generuj uwagi do oferty (jak w studniach), potem uzupełnij puste pola
    if (typeof generateOfferNotes === 'function') {
        generateOfferNotes(false);
    } else {
        const tabNotes = document.getElementById('offer-tab-notes');
        if (tabNotes && !tabNotes.value) {
            tabNotes.value = document.getElementById('offer-notes')?.value || '';
        }
    }

    // Przepisz Warunki płatności i Data ważności z kroku 1 do pól zakładki
    // Oferta (offer-tab-*) — spójnie ze studniami (syncOfferTabFields w offerCrudCommon.js).
    // Zamiast statycznych domyślnych, które nadpisywały wpisane w kroku 1 wartości przy zapisie.
    if (typeof syncOfferTabFields === 'function') syncOfferTabFields();

    // 2. Wygeneruj tabelę z produktami (podobnie jak do wydruku, ale w HTML)
    const items = getActiveItemsArray();
    const transportResult = calculateTransports(items);
    const costPerTrip = getCostPerTrip();
    const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
    const transportCount =
        typeof getRuryTransportCount === 'function'
            ? getRuryTransportCount(items)
            : transportResult.totalTransports;
    const totalTransportCost = importedTransport
        ? importedTransport.cost
        : transportCount * costPerTrip;
    const allocation = getCurrentRuryTransportAllocation(items, totalTransportCost);
    renderOfferSummaryTableTab(transportResult, costPerTrip, allocation);
}

function renderOfferSummaryTableTab(transportResult, costPerTrip, transportAllocation) {
    const currentOfferId = window.editingOfferId || '';
    const container = document.getElementById('offer-tab-summary-body');
    if (!container) return;

    const items = getActiveItemsArray();
    if (items.length === 0) {
        container.innerHTML = `<div class="empty-muted">Brak pozycji w ofercie</div>`;
        return;
    }

    const orderEditModeActive = window.orderEditMode;
    const orderData =
        orderEditModeActive && typeof getCurrentRuryOrder === 'function'
            ? getCurrentRuryOrder()
            : null;
    const showPriceComparison = !!(orderData && orderData.originalSnapshot);
    const extraCols = showPriceComparison ? 2 : 0;
    const COLSPAN_CAT = 8 + extraCols;
    const snapshotByUid = showPriceComparison
        ? new Map(
              (orderData.originalSnapshot.items || [])
                  .filter((si) => si.uid)
                  .map((si) => [si.uid, si])
          )
        : null;
    const snap = showPriceComparison ? orderData.originalSnapshot : null;
    const snapItems = snap?.items || [];
    const snapCostPerTrip = (snap?.transportKm || 0) * (snap?.transportRate || 0);
    const snapTotalTransportCost = snap
        ? Number(snap.transportCost) ||
          withOfferTransportFlags(snap, () => getRuryTransportCount(snapItems)) * snapCostPerTrip
        : 0;
    const snapshotAllocation = snap
        ? projectTransportAllocation(
              snap.transportSourceItems || snapItems,
              snap.transportAllocation,
              snapTotalTransportCost
          )
        : { version: 1, items: [] };
    const ordersByItemUid = new Map();
    if (window.editingOfferId && Array.isArray(ordersRury)) {
        ordersRury.forEach((order) => {
            if (
                !order ||
                !order.id ||
                order.offerId !== window.editingOfferId ||
                !Array.isArray(order.items)
            ) {
                return;
            }
            const parsedCreatedAt = Date.parse(order.createdAt || '');
            const createdAt = Number.isFinite(parsedCreatedAt) ? parsedCreatedAt : 0;
            order.items.forEach((orderItem) => {
                if (!orderItem?.uid) return;
                const relatedOrders = ordersByItemUid.get(orderItem.uid) || [];
                if (relatedOrders.some((entry) => entry.order.id === order.id)) return;
                ordersByItemUid.set(orderItem.uid, [...relatedOrders, { order, createdAt }]);
            });
        });
    }
    const buildOpenOrderButton = (orders, content, className) => {
        const sortedOrders = [...orders].sort((a, b) => b.createdAt - a.createdAt);
        const orderOptions = sortedOrders.map(({ order }) => ({
            id: order.id,
            label: order.orderNumber || order.offerNumber || order.id
        }));
        if (orderOptions.length === 1) {
            const [order] = orderOptions;
            const accessibleLabel = escapeHtmlAttr(`Otwórz zamówienie ${order.label}`);
            return `<button type="button" class="${className}" data-action="openOrderRury" data-id="${escapeHtmlAttr(order.id)}" title="${accessibleLabel}" aria-label="${accessibleLabel}">${content}</button>`;
        }
        const orderLabels = orderOptions.map((order) => order.label).join(', ');
        const accessibleLabel = escapeHtmlAttr(
            `Wybierz jedno z ${orderOptions.length} zamówień: ${orderLabels}`
        );
        const serializedOrders = escapeHtmlAttr(JSON.stringify(orderOptions));
        return `<button type="button" class="${className}" data-action="showRuryOrderPicker" data-orders="${serializedOrders}" title="${accessibleLabel}" aria-label="${accessibleLabel}">${content}</button>`;
    };

    let progressHtml = '';
    if (!window.orderEditMode && typeof computeOrderedQuantities === 'function') {
        const offerId = window.editingOfferId;
        if (offerId && typeof getOrdersForOffer === 'function') {
            const offerOrders = getOrdersForOffer(offerId);
            if (offerOrders.length > 0) {
                const orderedMap = computeOrderedQuantities();
                let totalQty = 0;
                let orderedQty = 0;
                items.forEach((it) => {
                    if (it.autoAdded) return;
                    const q = it.quantity || 0;
                    totalQty += q;
                    const key =
                        (it.productId || '') +
                        '|' +
                        (it.customLengthM || '') +
                        '|' +
                        (it.pehdType || '');
                    orderedQty += Math.min(q, orderedMap[key] || 0);
                });
                const percent = totalQty > 0 ? Math.round((orderedQty / totalQty) * 100) : 0;
                if (orderedQty > 0) {
                    const color = percent >= 100 ? 'var(--success-hover)' : 'var(--blue-hover)';
                    progressHtml = `<div class="blue-card">
                        <div class="flex-1">
                            <div class="flex-space-between">
                                <span class="fs-sm-bold-secondary">
                                    <i data-lucide="package" aria-hidden="true"></i> Postęp zamówień
                                </span>
                                <span style="font-size: var(--fs-sm); font-weight: var(--fw-extrabold); color:${color};">
                                    ${orderedQty} / ${totalQty} szt. (${percent}%)
                                </span>
                            </div>
                            <div class="progress-track">
                                <div style="height:100%; width:${percent}%; background:${color}; border-radius: var(--radius-2xs); transition:width 0.3s ease;"></div>
                            </div>
                        </div>
                    </div>`;
                }
            }
        }
    }

    let html =
        progressHtml +
        `<div class="table-wrap table-wrap-scroll"><table class="offer-summary-table" style="width:100%; table-layout:auto;">
      <thead>
        <tr>
          <th scope="col" style="width:36px; text-align:center; white-space:nowrap;"><input type="checkbox" id="select-all-offer-summary" data-csp="toggleAllOfferSummaryForOrder" data-csp-args="[&quot;$checked&quot;]" data-csp-on="change" class="cursor-pointer icon-sm"></th>
          <th scope="col" style="width:1%; min-width:36px; text-align:center; white-space:nowrap;">Lp.</th>
          <th scope="col" style="min-width:200px; max-width:320px; white-space:nowrap;">Produkt</th>
          <th scope="col" style="width:1%; min-width:100px;  white-space:nowrap;">Cena jedn.</th>
          <th scope="col" style="width:1%; min-width:64px;  white-space:nowrap;">Rabat</th>
          <th scope="col" class="th-r-120">Cena po rabacie</th>
          <th scope="col" class="th-r-90">Transp/szt</th>
          <th scope="col" style="width:1%; min-width:210px;  white-space:nowrap;">Cena po rabacie + Transp/szt</th>
          <th scope="col" style="width:1%; min-width:80px; text-align:center; white-space:nowrap;">Ilość szt.</th>
          <th scope="col" style="width:80px; text-align:center; white-space:nowrap;">Zamów</th>
          <th scope="col" class="th-r-120">RAZEM NETTO</th>
          ${showPriceComparison ? '<th scope="col" class="th-r-120">Cena z oferty</th>' : ''}
          ${showPriceComparison ? '<th scope="col" class="th-r-90">Różnica</th>' : ''}
        </tr>
      </thead>
      <tbody>`;

    let totalNetto = 0;
    let totalOffer = 0;

    const { flat } = getSortedRuryItems(items);
    const sortedItems = [];
    flat.forEach((g) => g.entries.forEach((e) => sortedItems.push(e)));

    const catGroups = {};

    sortedItems.forEach(({ item }, i) => {
        const displayQuantity =
            window.orderEditMode && Number(item.orderedQuantity) > 0
                ? Number(item.orderedQuantity)
                : item.quantity;
        const basePriceAfterDiscount = item.unitPrice * (1 - item.discount / 100);
        const pehdCost = item.pehdCostPerUnit || 0;
        const surcharge = item.surcharge || 0;
        const priceAfterDiscount = basePriceAfterDiscount + pehdCost + surcharge;
        const roundedBaseCents = Math.round(_moneyRoundTransport(priceAfterDiscount) * 100);
        const transportCents = getTransportAllocationCents(transportAllocation, item.uid);
        const tpu =
            Number.isInteger(displayQuantity) && displayQuantity > 0
                ? transportCents / 100 / displayQuantity
                : 0;
        const unitTotal = _moneyRoundTransport(roundedBaseCents / 100 + tpu);
        const netto = _moneyRoundTransport(
            (roundedBaseCents * displayQuantity + transportCents) / 100
        );

        totalNetto += netto;

        let snapOfferPrice = null;
        if (showPriceComparison && snapshotByUid) {
            const snapItem = snapshotByUid.get(item.uid);
            if (snapItem) {
                const bpa = snapItem.unitPrice * (1 - (snapItem.discount || 0) / 100);
                const ppu = (snapItem.pehdCostPerUnit || 0) + (snapItem.surcharge || 0);
                const snapshotTransportCents = getTransportAllocationCents(
                    snapshotAllocation,
                    snapItem.uid
                );
                const snapshotBaseCents = Math.round(_moneyRoundTransport(bpa + ppu) * 100);
                snapOfferPrice = _moneyRoundTransport(
                    (snapshotBaseCents * (snapItem.quantity || 0) + snapshotTransportCents) / 100
                );
                totalOffer += snapOfferPrice;
            }
        }

        if (showPriceComparison) {
            const catKey = (() => {
                const product = getRuryProductById(item.productId);
                return product ? product.category : 'Inne';
            })();
            if (!catGroups[catKey]) catGroups[catKey] = { count: 0, sumCurrent: 0, sumOffer: 0 };
            catGroups[catKey].count++;
            catGroups[catKey].sumCurrent += netto;
            if (snapOfferPrice !== null) catGroups[catKey].sumOffer += snapOfferPrice;
        }

        let pName = escapeHtml(item.name);
        if (item.autoAdded) pName += ' <span class="fs-xs-warn80">(dodane automatycznie)</span>';
        const pehdLabel =
            item.pehdType === 'PEHD-3MM'
                ? 'PEHD 3mm'
                : item.pehdType === 'PEHD-4MM'
                  ? 'PEHD 4mm'
                  : '';
        const pehdBadge = pehdLabel ? `<span class="pehd-badge">+ ${pehdLabel}</span>` : '';
        const baseUnitPrice = _moneyRoundSummary(item.unitPrice);
        const pehdUnitPrice = _moneyRoundSummary(pehdCost);
        const unitPriceWithPehd = pehdLabel
            ? _moneyRoundSummary(baseUnitPrice + pehdUnitPrice)
            : baseUnitPrice;
        if (item.surcharge) {
            const isPos = item.surcharge > 0;
            const color = isPos ? 'var(--success-hover)' : 'var(--danger-hover)';
            const bg = isPos ? 'rgba(var(--success-rgb), 0.1)' : 'rgba(var(--danger-rgb), 0.1)';
            const border = isPos ? 'rgba(var(--success-rgb), 0.5)' : 'rgba(var(--danger-rgb), 0.3)';
            pName += ` <span style="font-size: var(--fs-xs); padding:1px 4px; border-radius: var(--radius-2xs); background:${bg}; color:${color}; border:1px solid ${border}; font-weight: var(--fw-bold);">Dopłata: ${fmt(item.surcharge)}</span>`;
        }

        const remaining =
            typeof getRemainingQuantity === 'function' ? getRemainingQuantity(item) : item.quantity;
        const relatedOrders = item.uid ? ordersByItemUid.get(item.uid) || [] : [];
        const isOrdered =
            remaining <= 0 &&
            (typeof isItemInAnyOrder === 'function' ? isItemInAnyOrder(item.uid) : false);
        const summDiamRaw = getProductDiameter(item.productId) || 0;
        const summDiamAttr = summDiamRaw > 0 ? `data-diameter="${summDiamRaw}"` : '';
        const summAutoClass = item.autoAdded ? ' offer-summary-auto' : '';
        let summaryCheckboxCell;
        let summaryOrderCell;
        if (isOrdered) {
            summaryCheckboxCell =
                '<td class="text-center"><i data-lucide="package-check" class="icon-16-accent"></i></td>';
            const status =
                relatedOrders.length > 0
                    ? buildOpenOrderButton(
                          relatedOrders,
                          'Zamówione',
                          'order-fully-badge order-fully-badge--link'
                      )
                    : '<span class="order-fully-badge">Zamówione</span>';
            summaryOrderCell = `<td class="text-center">${status}</td>`;
        } else if (item.autoAdded) {
            summaryCheckboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="offer-summary-checkbox${summAutoClass} cursor-pointer icon-sm" data-uid="${item.uid}" ${summDiamAttr} data-csp="$summaryPipeCheck" data-csp-on="change" data-csp-args="[${item.autoAdded ? 0 : 1}]" ></td>`;
            summaryOrderCell =
                '<td class="text-center"><span class="order-fully-badge order-fully-badge--auto">Auto</span></td>';
        } else if (remaining > 0) {
            summaryCheckboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="offer-summary-checkbox${summAutoClass} cursor-pointer icon-sm" data-uid="${item.uid}" ${summDiamAttr} data-csp="$summaryPipeCheck" data-csp-on="change" data-csp-args="[${item.autoAdded ? 0 : 1}]" ></td>`;
            const inputId = 'offer-summary-qty-' + item.uid;
            const orderLink =
                relatedOrders.length > 0
                    ? buildOpenOrderButton(
                          relatedOrders,
                          '<i data-lucide="arrow-right" aria-hidden="true"></i>',
                          'btn-icon btn-icon-sm offer-summary-order-link'
                      )
                    : '';
            summaryOrderCell = `<td class="text-center text-nowrap offer-summary-order-cell" data-csp-stop="1" >
                <span class="offer-summary-order-status">
                <span class="rury-input-suffix-wrap"><input type="number" id="${inputId}" class="order-partial-qty" value="${remaining}" min="1" max="${remaining}" title="Ilość do zamówienia (pozostało ${remaining} z ${item.quantity})" aria-label="Ilość do zamówienia [szt.], pozostało ${remaining} z ${item.quantity}"><span class="rury-input-suffix" aria-hidden="true">szt.</span></span>
                <span class="order-qty-max">/ ${item.quantity}</span>${orderLink}
                </span>
            </td>`;
        } else {
            summaryCheckboxCell = `<td class="text-center" data-csp-stop="1"><input type="checkbox" class="offer-summary-checkbox${summAutoClass} cursor-pointer icon-sm" data-uid="${item.uid}" ${summDiamAttr} data-csp="$summaryPipeCheck" data-csp-on="change" data-csp-args="[${item.autoAdded ? 0 : 1}]" ></td>`;
            summaryOrderCell =
                '<td class="text-center"><span class="order-qty-all">&mdash;</span></td>';
        }

        let offerCell = '';
        let diffCell = '';
        if (snapOfferPrice !== null) {
            const diff = netto - snapOfferPrice;
            const diffSign = diff >= 0 ? '+' : '';
            const diffColor =
                diff > 0
                    ? 'var(--danger-hover)'
                    : diff < 0
                      ? 'var(--success-hover)'
                      : 'var(--text-muted)';
            offerCell = `<td style="font-weight: var(--fw-semibold);color:var(--text-secondary);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(snapOfferPrice)} PLN</td>`;
            diffCell = `<td style="font-weight: var(--fw-bold);color:${diffColor};white-space:nowrap;padding:0.5rem 0.75rem;">${diffSign}${fmt(diff)} PLN</td>`;
        } else if (showPriceComparison) {
            offerCell =
                '<td style="color:var(--text-muted);font-weight: var(--fw-semibold);white-space:nowrap;padding:0.5rem 0.75rem;">—</td>';
            diffCell = '<td style="color:var(--text-muted);padding:0.5rem 0.75rem;">—</td>';
        }

        const isFullyOrdered = remaining <= 0;
        html += `<tr style="border-bottom:1px solid var(--border-glass); ${isFullyOrdered ? 'border-left:3px solid rgba(var(--accent-rgb), 0.5); background:rgba(var(--accent-rgb), 0.05);' : ''}">
            ${summaryCheckboxCell}
            <td style="text-align:center; color:var(--text-muted); font-weight: var(--fw-semibold); white-space:nowrap;">${i + 1}</td>
            <td class="offer-summary-product-cell"><div class="offer-summary-product"><span class="offer-summary-product-name">${pName}</span>${pehdBadge}</div></td>
            <td class="text-center">${fmt(unitPriceWithPehd)}</td>
            <td class="text-center">${item.discount}%</td>
            <td class="text-center">${fmt(_moneyRoundTransport(priceAfterDiscount))}</td>
            <td style=" color:var(--warn); white-space:nowrap;">${!Number.isInteger(displayQuantity) && transportCents ? `${fmt(transportCents / 100)} / poz.` : tpu > 0 ? fmt(_moneyRoundTransport(tpu)) : '—'}</td>
            <td style=" color:var(--text-primary); font-weight: var(--fw-semibold); white-space:nowrap;">${Number.isInteger(displayQuantity) ? fmt(unitTotal) : fmt(_moneyRoundTransport(roundedBaseCents / 100))}</td>
            <td style="text-align:center; font-weight: var(--fw-semibold); white-space:nowrap;">${displayQuantity} szt.</td>
            ${summaryOrderCell}
            <td style=" font-weight: var(--fw-bold); color:var(--success); white-space:nowrap;">${fmt(netto)} PLN</td>
            ${offerCell}${diffCell}
        </tr>`;
    });

    html += `</tbody>`;

    // Osobna pozycja transportu (TR-RURY): koszt nie siedzi w cenach jednostkowych.
    const separateTransport =
        typeof window.isRuryTransportSeparate === 'function' && window.isRuryTransportSeparate();
    if (separateTransport) {
        const importedTransport = window.isRuryTransportSeparate?.getImported?.() || null;
        const sepTrips = importedTransport
            ? importedTransport.count
            : transportResult.totalTransports || 0;
        const sepTotal = importedTransport ? importedTransport.cost : sepTrips * (costPerTrip || 0);
        if (sepTotal > 0) {
            const tripsLabel = importedTransport
                ? '1'
                : typeof formatTransportCount === 'function'
                  ? formatTransportCount(sepTrips, currentRuryTransportMode)
                  : sepTrips;
            const transportUnitPrice = importedTransport ? sepTotal : costPerTrip;
            const transportLabel = importedTransport
                ? 'Transport bez rozładunku (kwota z importu)'
                : `Transport bez rozładunku ${escapeHtml(String(tripsLabel))} × ${fmt(costPerTrip)} PLN`;
            let sepOfferCell = '';
            let sepDiffCell = '';
            if (showPriceComparison) {
                const snapTransport = Number(orderData.originalSnapshot.transportCost) || 0;
                const sepDiff = sepTotal - snapTransport;
                const sepDiffSign = sepDiff >= 0 ? '+' : '';
                const sepDiffColor =
                    sepDiff > 0
                        ? 'var(--danger-hover)'
                        : sepDiff < 0
                          ? 'var(--success-hover)'
                          : 'var(--text-muted)';
                sepOfferCell = `<td style="font-weight: var(--fw-semibold);color:var(--text-secondary);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(snapTransport)} PLN</td>`;
                sepDiffCell = `<td style="font-weight: var(--fw-bold);color:${sepDiffColor};white-space:nowrap;padding:0.5rem 0.75rem;">${sepDiffSign}${fmt(sepDiff)} PLN</td>`;
                totalOffer += snapTransport;
            }
            totalNetto += sepTotal;
            html += `<tbody><tr style="border-bottom:1px solid var(--border-glass); background:rgba(var(--warn-rgb), 0.05);">
                <td></td>
                <td style="text-align:center; color:var(--text-muted); font-weight: var(--fw-semibold); white-space:nowrap;">—</td>
                <td style="text-align:left; font-weight: var(--fw-semibold); color:var(--text-primary); max-width: 320px; overflow-wrap:break-word;">${transportLabel}</td>
                <td class="text-center">${fmt(transportUnitPrice)}</td>
                <td class="text-center">—</td>
                <td class="text-center">${fmt(transportUnitPrice)}</td>
                <td style=" color:var(--warn); white-space:nowrap;">—</td>
                <td style=" color:var(--text-primary); font-weight: var(--fw-semibold); white-space:nowrap;">${fmt(transportUnitPrice)}</td>
                <td style="text-align:center; font-weight: var(--fw-semibold); white-space:nowrap;">${escapeHtml(String(tripsLabel))}</td>
                <td class="text-center"><span class="order-qty-all">&mdash;</span></td>
                <td style=" font-weight: var(--fw-bold); color:var(--success); white-space:nowrap;">${fmt(sepTotal)} PLN</td>
                ${sepOfferCell}${sepDiffCell}
            </tr></tbody>`;
        }
    }

    const lubricantSummary = document.getElementById('rury-lubricant-summary');
    const lubricantSnapshot = lubricantSummary
        ? {
              enabled: lubricantSummary.dataset.enabled === 'true',
              priceNetto: Number(lubricantSummary.dataset.priceNetto) || 0,
              quantityKg: Number(lubricantSummary.dataset.quantityKg) || 0,
              packageCount: Number(lubricantSummary.dataset.packageCount) || 0,
              packageKg: Number(lubricantSummary.dataset.packageKg) || 0
          }
        : null;
    const currentLubricantPrice =
        lubricantSnapshot && lubricantSnapshot.enabled
            ? Number(lubricantSnapshot.priceNetto) || 0
            : 0;
    const offerLubricantSnapshot = showPriceComparison
        ? orderData.originalSnapshot.lubricant
        : null;
    const offerLubricantPrice =
        offerLubricantSnapshot && offerLubricantSnapshot.enabled
            ? Number(offerLubricantSnapshot.priceNetto) || 0
            : 0;
    const offerHasLubricant = showPriceComparison
        ? Boolean(offerLubricantSnapshot?.enabled)
        : Boolean(lubricantSnapshot?.enabled);
    if (offerHasLubricant || currentLubricantPrice > 0 || offerLubricantPrice > 0) {
        totalNetto += currentLubricantPrice;
        if (showPriceComparison) totalOffer += offerLubricantPrice;
        const lubricantDiff = currentLubricantPrice - offerLubricantPrice;
        const diffClass =
            lubricantDiff > 0
                ? 'rury-lubricant-diff--increase'
                : lubricantDiff < 0
                  ? 'rury-lubricant-diff--decrease'
                  : 'rury-lubricant-diff--equal';
        const diffSign = lubricantDiff >= 0 ? '+' : '';
        const quantityKg =
            Number(
                (lubricantSnapshot && lubricantSnapshot.quantityKg) ||
                    (offerLubricantSnapshot && offerLubricantSnapshot.quantityKg)
            ) || 0;
        const packageCount =
            Number(
                (lubricantSnapshot && lubricantSnapshot.packageCount) ||
                    (offerLubricantSnapshot && offerLubricantSnapshot.packageCount)
            ) || 0;
        const packageKg =
            Number(
                (lubricantSnapshot && lubricantSnapshot.packageKg) ||
                    (offerLubricantSnapshot && offerLubricantSnapshot.packageKg)
            ) || 0;
        const packageQuantityKg = packageCount * packageKg || quantityKg;
        const selectedPackageCount = orderEditModeActive ? packageCount : 0;
        html += `<tbody><tr class="rury-lubricant-offer-row">
            <td class="text-center"><input type="checkbox" class="offer-summary-lubricant-checkbox" aria-label="Środek poślizgowy uwzględniony w ofercie" ${offerHasLubricant ? 'checked' : ''} disabled></td><td>—</td>
            <td class="offer-summary-product-cell">Środek poślizgowy — opakowanie ${packageKg || packageQuantityKg} kg</td>
            <td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>
            <td style="text-align:center; font-weight: var(--fw-semibold); white-space:nowrap;">${packageCount} szt.</td>
            <td class="text-center text-nowrap offer-summary-order-cell" data-csp-stop="1">
                <span class="rury-input-suffix-wrap"><input type="number" id="offer-summary-lubricant-packages" data-offer-id="${escapeHtmlAttr(currentOfferId)}" value="${selectedPackageCount}" min="0" step="1" readonly aria-readonly="true" title="Ilość wyliczana z wybranych rur"><span class="rury-input-suffix" aria-hidden="true">szt.</span></span>
            </td>
            <td style="font-weight: var(--fw-bold); color:var(--success); white-space:nowrap;">${fmt(currentLubricantPrice)} PLN</td>
            ${showPriceComparison ? `<td>${fmt(offerLubricantPrice)} PLN</td><td class="${diffClass}">${diffSign}${fmt(lubricantDiff)} PLN</td>` : ''}
        </tr></tbody>`;
    }

    if (showPriceComparison && Object.keys(catGroups).length > 0) {
        const sortedCats = Object.keys(catGroups).sort((a, b) => {
            const ia = CATEGORIES.indexOf(a);
            const ib = CATEGORIES.indexOf(b);
            return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });

        html += '<tfoot>';
        sortedCats.forEach((cat) => {
            const g = catGroups[cat];
            const catDiff = g.sumCurrent - g.sumOffer;
            const catDiffSign = catDiff >= 0 ? '+' : '';
            const catDiffColor =
                catDiff > 0
                    ? 'var(--danger-hover)'
                    : catDiff < 0
                      ? 'var(--success-hover)'
                      : 'var(--text-muted)';
            html += `<tr class="border-top-white05">
                <td colspan="${COLSPAN_CAT}" style="text-align:left; padding:0.6rem 0.5rem; font-size: var(--fs-lg); color:var(--text-secondary); white-space:nowrap;">Podsumowanie ${escapeHtml(cat)} — ${g.count} szt.</td>
                <td class="text-right" style="font-size: var(--fs-lg);color:var(--success);font-weight: var(--fw-bold);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(g.sumCurrent)} PLN</td>
                <td class="text-right" style="font-size: var(--fs-md);color:var(--text-secondary);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(g.sumOffer)} PLN</td>
                <td class="text-right" style="font-size: var(--fs-md);color:${catDiffColor};white-space:nowrap;padding:0.5rem 0.75rem;">${catDiffSign}${fmt(catDiff)} PLN</td>
            </tr>`;
        });

        const totalDiff = totalNetto - totalOffer;
        const totalDiffSign = totalDiff >= 0 ? '+' : '';
        const totalDiffColor =
            totalDiff > 0
                ? 'var(--danger-hover)'
                : totalDiff < 0
                  ? 'var(--success-hover)'
                  : 'var(--text-muted)';
        html += `<tr class="border-top-glass2">
            <td colspan="${COLSPAN_CAT}" style="text-align:left; font-weight: var(--fw-bold); font-size: var(--fs-xl); color:var(--text-primary); padding:1rem 0.5rem; white-space:nowrap;">RAZEM (${items.length} pozycji)</td>
            <td class="text-right" style="font-weight: var(--fw-extrabold);font-size: var(--fs-2xl);color:var(--success);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(totalNetto)} PLN</td>
            <td class="text-right" style="font-weight: var(--fw-bold);font-size: var(--fs-lg);color:var(--text-secondary);white-space:nowrap;padding:0.5rem 0.75rem;">${fmt(totalOffer)} PLN</td>
            <td class="text-right" style="font-weight: var(--fw-bold);font-size: var(--fs-lg);color:${totalDiffColor};white-space:nowrap;padding:0.5rem 0.75rem;">${totalDiffSign}${fmt(totalDiff)} PLN</td>
        </tr>`;
        html += '</tfoot>';
    }

    html += `</table></div>`;
    container.innerHTML = html;

    if (window.lucide) window.lucide.createIcons({ root: container });
}

/* ===== SELEKCJA POZYCJI W ZAKŁADCE OFERTA ===== */

window.toggleAllOfferSummaryForOrder = function (checked) {
    document.querySelectorAll('.offer-summary-checkbox').forEach((cb) => {
        cb.checked = checked;
    });
};

(() => {
    async function updateRuryOrderLubricantPreview() {
        const input = /** @type {HTMLInputElement|null} */ (
            document.getElementById('offer-summary-lubricant-packages')
        );
        if (!input || window.orderEditMode) return;
        const sequence = Number(input.dataset.previewSequence || 0) + 1;
        input.dataset.previewSequence = String(sequence);
        const selectedItems =
            typeof window.collectSelectedItemsForOrder === 'function'
                ? window.collectSelectedItemsForOrder()
                : [];
        if (selectedItems.length === 0) {
            input.value = '0';
            input.placeholder = '';
            input.title = 'Ilość wyliczana z wybranych rur';
            input.removeAttribute('aria-invalid');
            return;
        }
        try {
            const lubricant = await import('./offerLubricant.js');
            const source = lubricant.getSnapshot();
            const preview = /** @type {{packageCount?:number}} */ (
                await lubricant.calculateOrderPreview(source, selectedItems)
            );
            if (sequence === Number(input.dataset.previewSequence) && input.isConnected) {
                input.value = String(preview.packageCount || 0);
                input.placeholder = '';
                input.title = 'Ilość wyliczana z wybranych rur';
                input.removeAttribute('aria-invalid');
            }
        } catch (error) {
            if (sequence === Number(input.dataset.previewSequence) && input.isConnected) {
                input.value = '';
                input.placeholder = '—';
                input.title = 'Nie udało się przeliczyć ilości. Ponów wybór lub spróbuj ponownie.';
                input.setAttribute('aria-invalid', 'true');
            }
            logger.warn(
                'offerSummary',
                'Nie udało się przeliczyć wiaderek dla wybranych rur',
                error
            );
        }
    }

    document.addEventListener('change', (event) => {
        const target = event.target;
        if (
            target instanceof HTMLInputElement &&
            (target.matches('.offer-summary-checkbox') ||
                target.matches('.offer-summary-order-cell .order-partial-qty') ||
                target.id === 'select-all-offer-summary')
        ) {
            updateRuryOrderLubricantPreview();
        }
    });
})();

window.updateOfferSummarySelectionCount = function () {
    const total = document.querySelectorAll('.offer-summary-checkbox').length;
    const checked = document.querySelectorAll('.offer-summary-checkbox:checked').length;
    const selectAll = document.getElementById('select-all-offer-summary');
    if (selectAll) {
        selectAll.checked = total > 0 && checked === total;
        selectAll.indeterminate = checked > 0 && checked < total;
    }
};

// Udostępnij globalnie
window.renderOfferSummaryTab = renderOfferSummaryTab;
