// @ts-check
/* ===== EKSPORT / IMPORT OFERT (RURY) ===== */
/* Wydzielone z app.js — odpowiedzialność: import/eksport PDF, XLSX, JSON, modal rabatów */
/* Zależności: offers, currentOfferItems, products, CATEGORIES (globalne) */
/* buildOfferXlsxRows, buildOfferXlsxMetaRows z offerExportsHelpers.js */
/* calculateTransports, calculateTransportDistributionStandalone z transport.js */
/* syncGaskets, renderOfferItems z offerItems.js */
/* updateOfferSummary z transport.js */
/* renderSavedOffers, saveOffersData z offerCrud.js / dataService.js */
/* fmt, fmtInt z shared/formatters.js; showToast, appConfirm, closeModal z shared/ui.js */

// SSoT zaokrągleń: shared/formatters.js → roundMoney (2 miejsca, half-up).
// Fallback wyłącznie dla sandboxów vm/testów bez formatters.js.
const _moneyRoundExports =
    typeof roundMoney === 'function'
        ? roundMoney
        : (/** @type {number} */ v) => {
              const n = Number(v);
              if (!Number.isFinite(n)) return 0;
              if (Math.abs(n) >= 1e21) return n;
              const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
              return (
                  (n < 0 ? -1 : 1) *
                  (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100)
              );
          };

/* ===== IMPORT OFERTY Z PLIKU JSON ===== */

function importOfferFromFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.multiple = true;
    input.addEventListener('change', (e) => {
        const files = Array.from(/** @type {HTMLInputElement} */ (e.target).files);
        if (!files.length) return;
        files.forEach((file) => {
            const reader = new FileReader();
            reader.onload = async (ev) => {
                try {
                    const offer = JSON.parse(/** @type {string} */ (ev.target.result));
                    if (!offer.number || !offer.items || !Array.isArray(offer.items)) {
                        showToast(`Plik ${file.name} nie zawiera poprawnej oferty`, 'error');
                        return;
                    }
                    // Sprawdz czy oferta o tym samym ID juz istnieje
                    const existingIdx = offers.findIndex((o) => o.id === offer.id);
                    if (existingIdx >= 0) {
                        if (
                            await appConfirm(`Oferta "${offer.number}" już istnieje. Nadpisać?`, {
                                title: 'Nadpisanie oferty',
                                type: 'warning'
                            })
                        ) {
                            offers[existingIdx] = offer;
                        } else {
                            return;
                        }
                    } else {
                        offers.push(offer);
                    }
                    if (typeof _rebuildRuryOffersMap === 'function') _rebuildRuryOffersMap();
                    saveOffersData(offers);
                    renderSavedOffers();
                    showToast(`Zaimportowano: ${offer.number}`, 'success');
                } catch (_err) {
                    showToast(`Błąd odczytu pliku ${file.name}`, 'error');
                }
            };
            reader.readAsText(file);
        });
    });
    input.click();
}

/* ===== EKSPORT PDF ===== */

async function exportOfferPDF(id) {
    let offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(id)
            : offers.find((o) => o.id === id);
    if (!offer) return;
    const printWin = window.open('', '_blank');
    if (!printWin) {
        showToast('Nie udało się otworzyć okna wydruku', 'error');
        return;
    }
    try {
        const { storageService } = await import('../shared/StorageService.js');
        const full = await storageService.getOfferById(id);
        if (!full || !Array.isArray(full.items)) throw new Error('Brak pełnych danych oferty');
        offer = full;
    } catch (_error) {
        printWin.close();
        showToast('Nie udało się pobrać pełnej oferty do wydruku', 'error');
        return;
    }

    let totalNetto = 0,
        totalWeight = 0;
    const costPerTrip = offer.transportCostPerTrip || 0;

    // Przelicz transport dla PDF
    const transportResult = calculateTransports(offer.items);
    const offerMode = offer.transportMode || 'full';
    const exportTransports =
        offerMode === 'fractional'
            ? offer.items
                  .filter((i) => !i.autoAdded && i.weight && i.weight > 0 && i.quantity > 0)
                  .reduce((s, i) => s + i.weight * i.quantity, 0) / MAX_TRANSPORT_WEIGHT
            : transportResult.totalTransports;
    const transportCost = _moneyRoundExports(
        offer.transportSeparate && offer.externalTransportCost != null
            ? Number(offer.externalTransportCost)
            : Number(offer.transportCost ?? exportTransports * costPerTrip)
    );
    const transportAllocation = offer.transportSeparate
        ? { version: 1, items: [] }
        : withOfferTransportFlags(offer, () =>
              projectTransportAllocation(offer.items, offer.transportAllocation, transportCost)
          );

    offer.items.forEach((item) => {
        const priceAfterDiscount = _moneyRoundExports(
            item.unitPrice * (1 - item.discount / 100) +
                (item.pehdCostPerUnit || 0) +
                (item.surcharge || 0)
        );
        const transportCents = getTransportAllocationCents(transportAllocation, item.uid);
        totalNetto += _moneyRoundExports(
            (_moneyRoundExports(priceAfterDiscount) * 100 * item.quantity + transportCents) / 100
        );
        totalWeight += (item.weight || 0) * item.quantity;
    });
    // Osobna pozycja: koszt nie siedzi w cenach jednostkowych — dolicz raz do sumy.
    if (offer.transportSeparate) totalNetto += _moneyRoundExports(transportCost);
    const lubricantSnapshot = offer.lubricant && offer.lubricant.enabled ? offer.lubricant : null;
    const lubricantPrice = lubricantSnapshot ? Number(lubricantSnapshot.priceNetto) || 0 : 0;
    totalNetto += lubricantPrice;
    totalNetto = _moneyRoundExports(totalNetto);

    const totalVat = _moneyRoundExports(totalNetto * 0.23);
    const totalBrutto = _moneyRoundExports(totalNetto + totalVat);

    // HTML tabeli transportu
    let transportHtml = '';
    if (transportResult.lines.length > 0) {
        transportHtml = `<h3 style="font-size: var(--fs-md);color:var(--brand-navy);margin-top:18px;margin-bottom:6px"><i data-lucide="truck"></i> Transport (max 24 000 kg / kurs)</h3>
    <table><thead><tr><th scope="col">Produkt</th><th scope="col" class="text-right">Ilość</th><th scope="col" class="text-right">Waga/szt</th><th scope="col" class="text-right">Łączna waga</th><th scope="col" class="text-right">Max/transport</th><th scope="col" class="text-right">Transporty</th></tr></thead><tbody>`;
        transportResult.lines.forEach((l) => {
            transportHtml += `<tr><td>${escapeHtml(l.name)}</td><td class="text-right">${l.quantity}</td><td class="text-right">${fmtInt(l.weightPerPiece)} kg</td><td class="text-right">${fmtInt(l.totalWeight)} kg</td><td class="text-right">${l.maxPerTransport}</td><td class="text-right" style="font-weight:bold">${l.dedicatedTransports}</td></tr>`;
        });
        transportHtml += `</tbody></table>`;
        if (transportResult.saved > 0 && offerMode !== 'fractional') {
            transportHtml += `<div style="font-size: var(--fs-sm);color:var(--success);margin-top:4px">Optymalizacja: połączono niepełne transporty (${transportResult.lines.reduce((s, l) => s + l.dedicatedTransports, 0)} → ${transportResult.totalTransports})</div>`;
        }
    }

    printWin.document
        .write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Oferta ${escapeHtml(offer.number)}</title>
  <style>
    ${PRINT_TOKENS_CSS}
    body{font-family:Arial,sans-serif;color:var(--slate-950);padding:30px;font-size: var(--fs-md);line-height:1.5}
    h1{font-size: var(--fs-4xl);color:var(--brand-navy);margin-bottom:5px}
    .header-line{border-bottom:3px solid var(--brand-navy);padding-bottom:10px;margin-bottom:15px}
    .info-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin-bottom:20px}
    .info-box{background:var(--slate-100);border-radius: var(--radius-sm);padding:12px}
    .info-box h3{font-size: var(--fs-base);color:var(--slate-500);text-transform:uppercase;margin-bottom:5px}
    table{width:100%;border-collapse:collapse;margin:15px 0;font-size: var(--fs-base)}
    th{background:var(--brand-navy);color:var(--white);padding:8px;text-align:left;font-size: var(--fs-sm)}
    td{padding:7px 8px;border-bottom:1px solid var(--slate-200)}
    tr:nth-child(even){background:var(--slate-50)}
    .text-right{text-align:right}
    .summary{background:var(--slate-100);border-radius: var(--radius-sm);padding:15px;margin-top:15px}
    .summary-row{display:flex;justify-content:space-between;padding:4px 0}
    .summary-row.total{font-weight:bold;font-size: var(--fs-xl);border-top:2px solid var(--brand-navy);padding-top:8px;margin-top:5px}
    .summary-row.transport{color:var(--warn)}
    .notes{margin-top:15px;padding:10px;background:var(--warn-bg-light);border-left:3px solid var(--warn);border-radius: var(--radius-2xs);font-size: var(--fs-base)}
    .footer{margin-top:10px;font-size: var(--fs-sm);color:var(--slate-500);text-align:center;padding-top:10px}
    .letterhead-header { width: 100%; object-fit: contain; margin-bottom: 20px; display: block; }
    .letterhead-footer { width: 100%; object-fit: contain; margin-top: 20px; display: block; page-break-inside: avoid; }
  </style></head><body>
  <img src="${window.location.origin}/images/letterhead-header.png" class="letterhead-header" data-print-img="h" />
  <div class="header-line" style="margin-top:20px;">
    <h1>OFERTA HANDLOWA</h1>
    <div style="display:flex;justify-content:space-between">
      <span><strong>Nr:</strong> ${escapeHtml(offer.number)}</span>
      <span><strong>Data:</strong> ${escapeHtml(offer.date)}</span>
    </div>
  </div>
  <div class="info-grid">
    <div class="info-box"><h3>Dane klienta</h3>
      ${offer.clientName ? `<div><strong>${escapeHtml(offer.clientName)}</strong></div>` : ''}
      ${offer.clientNip ? `<div>NIP: ${escapeHtml(offer.clientNip)}</div>` : ''}
      ${offer.clientAddress ? `<div>${escapeHtml(offer.clientAddress)}</div>` : ''}
      ${offer.clientContact ? `<div>Kontakt: ${escapeHtml(offer.clientContact)}</div>` : ''}
      ${offer.investName ? `<div style="margin-top:6px"><strong>Symbol oferty - Obiekt:</strong> ${escapeHtml(offer.investName)}</div>` : ''}
      ${offer.investAddress ? `<div>Adres inwestycji: ${escapeHtml(offer.investAddress)}</div>` : ''}
      ${offer.investLocationDescription ? `<div>Opis lokalizacji: ${escapeHtml(offer.investLocationDescription)}</div>` : ''}
      ${(offer.investContacts || [])
          .map((contact) => {
              const details = [contact.name, contact.phone, contact.email]
                  .filter(Boolean)
                  .join(', ');
              return details ? `<div>Kontakt na budowie: ${escapeHtml(details)}</div>` : '';
          })
          .join('')}
    </div>
    <div class="info-box"><h3>Podsumowanie</h3>
      <div>Pozycji: ${offer.items.length}</div>
      <div>Łączna waga: ${fmtInt(totalWeight)} kg</div>
      <div>Transportów: ${typeof formatTransportCount === 'function' ? formatTransportCount(exportTransports, offerMode) : transportResult.totalTransports}</div>
    </div>
  </div>
  <table>
    <thead><tr><th scope="col">Lp.</th><th scope="col">Indeks</th><th scope="col">Nazwa</th><th scope="col" class="text-right">Cena jedn.</th><th scope="col" class="text-right">Rabat</th><th scope="col" class="text-right">Po rabacie</th><th scope="col" class="text-right">Transport/szt.</th><th scope="col" class="text-right">Ilość</th><th scope="col" class="text-right">Netto</th><th scope="col" class="text-right">Brutto</th></tr></thead>
    <tbody>${offer.items
        .map((item, i) => {
            let pName = escapeHtml(item.name);
            if (item.pehdType === 'PEHD-3MM') pName += ' + PEHD 3mm';
            if (item.pehdType === 'PEHD-4MM') pName += ' + PEHD 4mm';
            const presentation = getOfferTransportPresentation(item, transportAllocation);
            return presentation.rows
                .map((row) => {
                    const lineNetto = _moneyRoundExports(row.lineCents / 100);
                    if (row.isTransportAdjustment) {
                        return `<tr><td>${i + 1}</td><td>TR-RURY</td><td>Transport wliczony w cenę — ${pName}</td><td class="text-right">${fmt(lineNetto)}</td><td class="text-right">—</td><td class="text-right">—</td><td class="text-right">—</td><td class="text-right">1</td><td class="text-right">${fmt(lineNetto)}</td><td class="text-right">${fmt(_moneyRoundExports(lineNetto * 1.23))}</td></tr>`;
                    }
                    const transportPerUnit = row.transportCentsPerUnit / 100;
                    return `<tr><td>${i + 1}</td><td>${escapeHtml(item.productId)}</td><td>${pName}</td><td class="text-right">${fmt(item.unitPrice)}</td><td class="text-right">${item.discount}%</td><td class="text-right">${fmt(row.unitPriceCents / 100 - transportPerUnit)}</td><td class="text-right">${transportPerUnit > 0 ? fmt(transportPerUnit) : '—'}</td><td class="text-right">${row.quantity}</td><td class="text-right">${fmt(lineNetto)}</td><td class="text-right">${fmt(_moneyRoundExports(lineNetto * 1.23))}</td></tr>`;
                })
                .join('');
        })
        .join('')}</tbody>
  </table>
  ${transportHtml}
  <div class="summary">
    ${lubricantSnapshot && lubricantPrice > 0 ? `<div class="summary-row"><span>Środek poślizgowy (${Number(lubricantSnapshot.quantityKg) || 0} kg, ${Number(lubricantSnapshot.packageCount) || 0} wiader):</span><span>${fmt(lubricantPrice)} PLN</span></div>` : ''}
    <div class="summary-row"><span>RAZEM netto (produkty + transport):</span><span>${fmt(totalNetto)} PLN</span></div>
    ${offer.transportSeparate && offer.externalTransportCost != null ? `<div class="summary-row transport"><span>w tym transport (kwota z importu)</span><span>${fmt(transportCost)} PLN</span></div>` : costPerTrip > 0 ? `<div class="summary-row transport"><span>w tym transport: ${escapeHtml(offer.transportKm || '?')} km × ${fmt(offer.transportRate || 0)} PLN/km = ${fmt(costPerTrip)} PLN/kurs × ${typeof formatTransportCount === 'function' ? formatTransportCount(exportTransports, offerMode) : transportResult.totalTransports} kursów</span><span>${fmt(transportCost)} PLN</span></div>` : ''}
    <div class="summary-row"><span>RAZEM netto:</span><span>${fmt(totalNetto)} PLN</span></div>
    <div class="summary-row"><span>VAT (23%):</span><span>${fmt(totalVat)} PLN</span></div>
    <div class="summary-row total"><span>SUMA BRUTTO:</span><span>${fmt(totalBrutto)} PLN</span></div>
  </div>
  ${offer.notes ? `<div class="notes"><strong>Uwagi:</strong> ${escapeHtml(offer.notes)}</div>` : ''}
  <div style="margin-top: 15px; font-size: var(--fs-sm);">
    <strong>Warunki płatności:</strong> ${escapeHtml(offer.paymentTerms || 'Do uzgodnienia lub według indywidualnych warunków handlowych.')}<br>
    <strong>Data ważności oferty:</strong> ${escapeHtml(offer.validity || '7 dni')}
  </div>
  <img src="${window.location.origin}/images/letterhead-footer.png" class="letterhead-footer" data-print-img="f" />
  <div class="footer">Oferta wygenerowana automatycznie • ${escapeHtml(window.APP_NAME || 'S.O.K.')}</div>
  </body></html>`);
    printWin.document.close();
    // CSP-B3: ladowanie obrazow bez onload/onerror (blokowane w enforce).
    try {
        const mark = (key) => {
            printWin['_' + key + 'Loaded'] = true;
        };
        printWin.document.querySelectorAll('img[data-print-img]').forEach((img) => {
            const key = img.getAttribute('data-print-img');
            const loaded = img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
            if (loaded) mark(key);
            else {
                img.addEventListener('load', () => mark(key));
                img.addEventListener('error', () => mark(key));
            }
        });
    } catch (_e) {}
    let rounds = 0;
    const checkInterval = setInterval(() => {
        rounds++;
        if ((printWin._hLoaded && printWin._fLoaded) || rounds > 15) {
            clearInterval(checkInterval);
            printWin.print();
        }
    }, 100);
}

/* ===== MODAL RABATU NA POZIOMIE POZYCJI ===== */
let tempDiscounts = [];
let initialTempDiscounts = [];

function showItemDiscountModal() {
    const items = getActiveItemsArray();
    if (items.length === 0) {
        showToast('Brak produktów w ofercie.', 'error');
        return;
    }

    // Utwórz płytką kopię bieżących rabatów
    tempDiscounts = items.map((item) => item.discount || 0);
    initialTempDiscounts = [...tempDiscounts];

    showModal({
        id: 'item-discount-modal',
        titleId: 'item-discount-title',
        html: `
    <div class="modal" style="max-width:1200px; width:95%; border-radius: var(--radius); box-shadow: 0 20px 25px -5px rgba(var(--black-rgb), 0.1); max-height:90vh; display:flex; flex-direction:column;">
      <div class="modal-header" style="border-bottom: 1px solid var(--border); padding-bottom: 0.8rem; margin-bottom: 0.5rem;">
        <h3 id="item-discount-title" class="fs-4xl-bold-primary">% Edytuj rabaty pozycji</h3>
        <button class="btn-icon" aria-label="Zamknij" data-discount-action="cancel"><i data-lucide="x" aria-hidden="true"></i></button>
      </div>
      
      <div style="overflow-y:auto; flex:1; padding-right:0.5rem;" id="discount-modal-list">
        <!-- JS wypełni to miejsce -->
      </div>

      <div class="modal-footer" style="margin-top:1rem; border-top: 1px solid var(--border); padding-top: 1rem; display: flex; justify-content: space-between; align-items: center;">
        <div style="text-align:left; display:flex; gap:1.5rem; align-items:baseline;">
          <div>
            <div class="fs-md-muted">Suma Netto (po rabatach):</div>
            <div id="discount-modal-total" style="font-size: var(--fs-4xl); font-weight: var(--fw-extrabold); color:var(--success);">0,00 PLN</div>
          </div>
          <div>
            <div class="fs-md-muted">Zabezpieczenie transportu:</div>
            <div id="discount-modal-zabezpieczenie" style="font-size: var(--fs-2xl); font-weight: var(--fw-bold); color:var(--text-primary);">—</div>
          </div>
        </div>
        <div style="display:flex; gap: 1rem;">
          <button class="btn btn-secondary p-075-15" data-discount-action="cancel">Anuluj</button>
          <button class="btn btn-primary" data-csp="applyItemDiscounts" data-csp-args="[]" style="padding: 0.75rem 2rem; font-size: var(--fs-2xl); font-weight: var(--fw-semibold);">Zastosuj</button>
        </div>
      </div>
    </div>`
    });
    const modal = document.getElementById('item-discount-modal');
    if (modal) {
        modal.querySelectorAll('[data-discount-action="cancel"]').forEach((button) => {
            button.addEventListener('click', cancelItemDiscounts);
        });
    }
    if (window.lucide) lucide.createIcons();

    renderDiscountModalItems();
}

function renderDiscountModalItems() {
    const container = document.getElementById('discount-modal-list');
    if (!container) return;

    let html = `<table style="width:100%; text-align:left; border-collapse:collapse;">
    <thead>
      <tr style="border-bottom:1px solid var(--border); font-size: var(--fs-base); color:var(--text-muted);">
        <th scope="col" style="padding:0.4rem; width:50%;">Produkt</th>
        <th scope="col" style="padding:0.4rem; width:15%; text-align:center;">Rabat (%)</th>
        <th scope="col" style="padding:0.4rem; width:15%; text-align:right;">Cena jedn. po rabacie</th>
        <th scope="col" style="padding:0.4rem; width:20%; text-align:right;">Wartość Netto</th>
      </tr>
    </thead>
    <tbody>`;

    let totalNetto = 0;
    let totalZabezpieczenie = 0;

    const items = getActiveItemsArray();
    const sortedItems = items
        .map((item, index) => {
            const product = getRuryProductById(item.productId);
            const category = product ? product.category : 'Inne';
            const catOrder = CATEGORIES.indexOf(category);
            const diameter = getProductDiameter(item.productId) || 99999;
            const isBB =
                item.name.toLowerCase().includes('bosy') || item.productId.endsWith('-B00');
            return {
                item,
                index,
                catOrder: catOrder === -1 ? 999 : catOrder,
                diameter,
                isBB,
                lengthM: item.lengthM || 0
            };
        })
        .sort((a, b) => {
            if (a.catOrder !== b.catOrder) return a.catOrder - b.catOrder;
            if (a.diameter !== b.diameter) return a.diameter - b.diameter;
            if (a.isBB !== b.isBB) return a.isBB ? -1 : 1;
            return a.lengthM - b.lengthM;
        });

    sortedItems.forEach(({ item, index }) => {
        if (item.productId && item.productId.startsWith('ZT-')) {
            totalZabezpieczenie += item.unitPrice * item.quantity;
            return;
        }

        const d = tempDiscounts[index];
        const basePriceAfterDiscount = item.unitPrice * (1 - d / 100);
        const pehdCost = item.pehdCostPerUnit || 0;
        const priceAfterDiscount = basePriceAfterDiscount + pehdCost;
        const netto = priceAfterDiscount * item.quantity;

        totalNetto += netto;

        let pName = escapeHtml(item.name);
        if (item.pehdType === 'PEHD-3MM') pName += ' <span class="pehd-badge">+ PEHD 3mm</span>';
        if (item.pehdType === 'PEHD-4MM') pName += ' <span class="pehd-badge">+ PEHD 4mm</span>';
        if (item.autoAdded) pName += ' <span class="fs-xs-warn80">(dodane automatycznie)</span>';

        const isGasket =
            item.autoAdded ||
            item.name.toLowerCase().includes('uszczelk') ||
            (item.productId && item.productId.includes('Y-U-GZ-U'));
        const warningText = isGasket
            ? '<div style="font-size: var(--fs-xs); color:var(--danger); font-weight: var(--fw-bold); margin-top:4px; line-height:1.2;">Uwaga rabat<br>na uszczelki !</div>'
            : '';

        html += `
      <tr style="border-bottom:1px solid var(--border-glass);">
        <td style="padding:0.4rem; font-size: var(--fs-md); font-weight: var(--fw-medium);">
          ${pName} <br>
          <span class="fs-sm-muted">Ilość: ${item.quantity}</span>
        </td>
        <td style="padding:0.4rem; text-align:center; vertical-align:middle;">
          <input type="number" step="0.5" min="0" max="100" value="${d}" 
            data-csp-2="$select"
            data-csp-3="updateTempDiscount" data-csp-3-args="${escapeHtmlAttr(JSON.stringify([index, '$el']))}" data-csp-3-on="input"
            data-csp-4="checkGasketDiscount" data-csp-4-args="${escapeHtmlAttr(JSON.stringify([index, '$el']))}" data-csp-4-on="change"
            style="width:65px; padding:0.3rem; text-align:center; border:1px solid var(--border); border-radius: var(--radius-2xs); font-weight: var(--fw-bold); color:var(--accent-text); background:var(--bg-input);">
          ${warningText}
        </td>
        <td id="modal-price-${index}" style="padding:0.4rem; text-align:right; font-size: var(--fs-md);">${fmt(priceAfterDiscount)} PLN</td>
        <td id="modal-netto-${index}" style="padding:0.4rem; text-align:right; font-weight: var(--fw-bold); color:var(--text-primary); font-size: var(--fs-xl);">${fmt(netto)} PLN</td>
      </tr>
    `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;

    const totalEl = document.getElementById('discount-modal-total');
    if (totalEl) totalEl.textContent = `${fmt(totalNetto)} PLN`;

    const ztEl = document.getElementById('discount-modal-zabezpieczenie');
    if (ztEl) ztEl.textContent = totalZabezpieczenie > 0 ? `${fmt(totalZabezpieczenie)} PLN` : '—';
}

function updateTempDiscount(index, inputEl) {
    const val = inputEl.value;
    let v = parseFloat(val);
    if (isNaN(v)) v = 0;
    if (v < 0) v = 0;
    if (v > 100) {
        v = 100;
        inputEl.value = 100;
    }
    tempDiscounts[index] = v;

    const item = getActiveItemsArray()[index];

    const basePriceAfterDiscount = item.unitPrice * (1 - v / 100);
    const pehdCost = item.pehdCostPerUnit || 0;
    const priceAfterDiscount = basePriceAfterDiscount + pehdCost;
    const netto = priceAfterDiscount * item.quantity;

    const priceTd = document.getElementById(`modal-price-${index}`);
    const nettoTd = document.getElementById(`modal-netto-${index}`);
    if (priceTd) priceTd.textContent = `${fmt(priceAfterDiscount)} PLN`;
    if (nettoTd) nettoTd.textContent = `${fmt(netto)} PLN`;

    let totalNetto = 0;
    let totalZabezpieczenie = 0;
    getActiveItemsArray().forEach((it, idx) => {
        const d = tempDiscounts[idx];
        const bpad = it.unitPrice * (1 - d / 100);
        const pCost = it.pehdCostPerUnit || 0;
        const itemTotal = (bpad + pCost) * it.quantity;
        if (it.productId && it.productId.startsWith('ZT-')) {
            totalZabezpieczenie += itemTotal;
        } else {
            totalNetto += itemTotal;
        }
    });

    const totalEl = document.getElementById('discount-modal-total');
    if (totalEl) totalEl.textContent = `${fmt(totalNetto)} PLN`;

    const ztEl = document.getElementById('discount-modal-zabezpieczenie');
    if (ztEl) ztEl.textContent = totalZabezpieczenie > 0 ? `${fmt(totalZabezpieczenie)} PLN` : '—';
}

function checkGasketDiscount(index, inputEl) {
    const item = getActiveItemsArray()[index];
    const v = parseFloat(inputEl.value) || 0;
    const isGasket =
        item.autoAdded ||
        item.name.toLowerCase().includes('uszczelk') ||
        (item.productId && item.productId.includes('Y-U-GZ-U'));
    if (isGasket && v > 0) {
        showToast('UWAGA! Wpisujesz rabat na uszczelki!', 'warning');
    }
}

async function applyItemDiscounts() {
    const isOrder = !!window.orderEditMode;
    const shouldSave = await window.appConfirm(
        '<div class="fs-xl">Czy na pewno chcesz zapisać zmienione rabaty na stałe do bazy?</div>',
        {
            title: '<div class="fs-3xl-eb">Zapisz nową konfigurację cenową</div>',
            type: 'info',
            allowHtml: true,
            okText: isOrder
                ? '<i data-lucide="save"></i> Zapisz zamówienie'
                : '<i data-lucide="save"></i> Zapisz ofertę',
            cancelText: 'Anuluj'
        }
    );
    if (!shouldSave) return;

    getActiveItemsArray().forEach((item, index) => {
        item.discount = tempDiscounts[index];
    });

    closeModal();
    syncGaskets();
    syncTransportSecurity();
    renderOfferItems();
    updateOfferSummary();
    if (typeof renderOfferSummaryTab === 'function') renderOfferSummaryTab();
    showToast('Zaktualizowano rabaty dla wybranych pozycji', 'success');
    if (typeof window.saveOfferOrOrder === 'function') {
        await window.saveOfferOrOrder();
    } else {
        showToast('Zapis oferty jest niedostępny.', 'error');
    }
}

const cancelItemDiscounts = async () => {
    const hasChanges = tempDiscounts.some(
        (discount, index) => discount !== initialTempDiscounts[index]
    );
    if (hasChanges) {
        const shouldDiscard = await window.appConfirm(
            '<div class="fs-xl">Zmieniono rabaty. Czy na pewno odrzucić niezapisane zmiany?</div>',
            {
                title: '<div class="fs-3xl-eb">Niezapisane zmiany rabatów</div>',
                type: 'warning',
                allowHtml: true,
                okText: '<i data-lucide="x-circle"></i> Tak, odrzuć zmiany',
                cancelText: 'Nie, wracam do edycji'
            }
        );
        if (!shouldDiscard) return;
    }
    closeModal();
};

/* ===== EKSPORT XLSX ===== */

async function exportOfferXlsx(id) {
    let offer =
        typeof getOfferRuryById === 'function'
            ? getOfferRuryById(id)
            : offers.find((o) => o.id === id);
    if (!offer) return;
    try {
        const { storageService } = await import('../shared/StorageService.js');
        const full = await storageService.getOfferById(id);
        if (!full || !Array.isArray(full.items)) throw new Error('Brak pełnych danych oferty');
        offer = full;
    } catch (_error) {
        showToast('Nie udało się pobrać pełnej oferty do eksportu', 'error');
        return;
    }
    await ensureXlsx();

    const costPerTrip = offer.transportCostPerTrip || 0;
    const transportResult = calculateTransports(offer.items);
    const xlsxMode = offer.transportMode || 'full';
    const xlsxTransports =
        xlsxMode === 'fractional'
            ? offer.items
                  .filter((i) => !i.autoAdded && i.weight && i.weight > 0 && i.quantity > 0)
                  .reduce((s, i) => s + i.weight * i.quantity, 0) / MAX_TRANSPORT_WEIGHT
            : transportResult.totalTransports;
    const xlsxTransportCost = _moneyRoundExports(
        Number(offer.transportCost ?? xlsxTransports * costPerTrip)
    );
    const transportAllocation = offer.transportSeparate
        ? { version: 1, items: [] }
        : withOfferTransportFlags(offer, () =>
              projectTransportAllocation(offer.items, offer.transportAllocation, xlsxTransportCost)
          );
    const { rows, headerRow, itemRowMap } = buildOfferXlsxRows(
        offer,
        transportAllocation,
        costPerTrip,
        xlsxTransports
    );
    const metaRows = buildOfferXlsxMetaRows(offer, itemRowMap);

    const ws = XLSX.utils.aoa_to_sheet(rows);

    ws['!cols'] = [
        { wch: 5 },
        { wch: 20 },
        { wch: 55 },
        { wch: 12 },
        { wch: 12 },
        { wch: 10 },
        { wch: 10 },
        { wch: 10 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 10 }
    ];

    const itemStartRow = headerRow + 1;
    const itemEndRow = rows.findIndex((row) => row[8] === 'RAZEM Netto:');
    for (let r = itemStartRow; r < itemEndRow; r++) {
        ['E', 'I', 'J', 'K', 'L'].forEach((col) => {
            const ref = col + (r + 1);
            if (ws[ref] && typeof ws[ref].v === 'number') {
                ws[ref].z = '#,##0.00';
            }
        });
    }

    for (let r = itemEndRow + 1; r < rows.length; r++) {
        const ref = 'K' + (r + 1);
        if (ws[ref] && typeof ws[ref].v === 'number') {
            ws[ref].z = '#,##0.00';
        }
    }

    const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
    wsMeta['!cols'] = [{ wch: 15 }, { wch: 120 }];

    // Utworz skoroszyt
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Oferta');
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Dane');

    // Download
    const safeNumber = offer.number.replace(/[/\\:*?"<>|]/g, '_');
    XLSX.writeFile(
        wb,
        window.ExportFilenames
            ? window.ExportFilenames.filename('oferta', [[offer.number], [offer.date]], 'xlsx')
            : `Oferta_${safeNumber}_${offer.date}.xlsx`
    );
    showToast('Pobrano plik XLSX', 'success');
}

/* ===== IMPORT XLSX ===== */

function importOfferFromXlsx() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xls';
    input.addEventListener('change', (e) => {
        const file = /** @type {HTMLInputElement} */ (e.target).files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                await ensureXlsx();
                const data = new Uint8Array(/** @type {ArrayBuffer} */ (ev.target.result));
                const wb = XLSX.read(data, { type: 'array' });

                // Najpierw spróbuj znaleźć arkusz metadanych (bezstratny import)
                const metaSheet = wb.Sheets['Dane'];
                if (metaSheet) {
                    const metaData = XLSX.utils.sheet_to_json(metaSheet, { header: 1 });
                    const meta = {};
                    metaData.forEach((row) => {
                        if (row[0] && row[0] !== 'KEY') meta[row[0]] = row[1];
                    });
                    let investContacts = [];
                    try {
                        const parsedContacts = JSON.parse(meta.investContacts || '[]');
                        if (Array.isArray(parsedContacts)) investContacts = parsedContacts;
                    } catch (_e) {
                        showToast(
                            'Nie udało się odczytać kontaktów inwestycji z pliku.',
                            'warning'
                        );
                    }

                    // Odczytaj pozycje z metadanych (pełny cykl JSON)
                    const items = [];
                    const itemCount = parseInt(meta.itemCount) || 0;
                    for (let i = 0; i < itemCount; i++) {
                        const key = `item_${i}`;
                        if (meta[key]) {
                            try {
                                items.push(JSON.parse(meta[key]));
                            } catch (_e) {
                                /* skip broken items */
                            }
                        }
                    }
                    const sourceItems = structuredClone(items);
                    let itemRowMap = {};
                    try {
                        itemRowMap = meta.itemRowMap ? JSON.parse(meta.itemRowMap) : {};
                    } catch (_e) {
                        showToast(
                            'Nie udało się odczytać mapowania wierszy z metadanych.',
                            'warning'
                        );
                    }
                    let savedTransportAllocation = null;
                    try {
                        savedTransportAllocation = meta.transportAllocation
                            ? JSON.parse(meta.transportAllocation)
                            : null;
                    } catch (_e) {
                        showToast(
                            'Nie udało się odczytać podziału transportu z metadanych.',
                            'warning'
                        );
                    }

                    // Teraz sprawdź arkusz Oferta pod kątem edycji ilości i rabatu przez użytkownika
                    const ofertaSheet = wb.Sheets['Oferta'];
                    if (ofertaSheet) {
                        const ofertaData = XLSX.utils.sheet_to_json(ofertaSheet, { header: 1 });

                        // Znajdź wiersz nagłówka
                        let headerRowIdx = -1;
                        for (let r = 0; r < ofertaData.length; r++) {
                            if (
                                ofertaData[r] &&
                                ofertaData[r][0] === 'Lp.' &&
                                String(ofertaData[r][5]).includes('Ilość')
                            ) {
                                headerRowIdx = r;
                                break;
                            }
                        }

                        if (headerRowIdx >= 0 && items.length > 0) {
                            // Odczytaj edytowane wartości z arkusza kalkulacyjnego
                            for (let i = 0; i < items.length; i++) {
                                const rowIndexes = Array.isArray(itemRowMap[i])
                                    ? itemRowMap[i]
                                    : [headerRowIdx + 1 + i];
                                const visibleRows = rowIndexes
                                    .map((rowIndex) => ofertaData[rowIndex])
                                    .filter(Boolean);
                                if (visibleRows.length === 0) continue;

                                const visibleQuantities = visibleRows
                                    .map((row) => parseFloat(row[5]))
                                    .filter((quantity) => !isNaN(quantity) && quantity >= 0);
                                const newQty = visibleQuantities.length
                                    ? visibleQuantities.reduce((sum, quantity) => sum + quantity, 0)
                                    : NaN;
                                const newDiscount = parseFloat(visibleRows[0][7]);

                                if (!isNaN(newQty) && newQty >= 0) {
                                    items[i].quantity = newQty;
                                    if (items[i].lengthM) {
                                        items[i].meters = newQty * items[i].lengthM;
                                    }
                                }
                                if (!isNaN(newDiscount) && newDiscount >= 0 && newDiscount <= 100) {
                                    items[i].discount = newDiscount;
                                }
                            }
                        }
                    }

                    if (items.length === 0) {
                        showToast('Plik nie zawiera pozycji oferty', 'error');
                        return;
                    }

                    const transportKm = parseFloat(meta.transportKm) || 0;
                    const transportRate = parseFloat(meta.transportRate) || 0;
                    const transportCostPerTrip = _moneyRoundExports(transportKm * transportRate);
                    const importedCostRaw = meta.externalTransportCost;
                    const importedCostNumber = Number(importedCostRaw);
                    const externalTransportCost =
                        importedCostRaw != null &&
                        importedCostRaw !== '' &&
                        Number.isFinite(importedCostNumber) &&
                        importedCostNumber >= 0
                            ? _moneyRoundExports(importedCostNumber)
                            : null;
                    const importedCount = Number(meta.transportCount);
                    const transportResult = calculateTransports(items);
                    const importFlags = {
                        transportMode: meta.transportMode || 'full',
                        transportSeparate: String(meta.transportSeparate) === '1'
                    };
                    const importTransports = withOfferTransportFlags(importFlags, () =>
                        typeof getRuryTransportCount === 'function'
                            ? getRuryTransportCount(items)
                            : transportResult.totalTransports
                    );
                    const transportCost = _moneyRoundExports(
                        externalTransportCost ?? importTransports * transportCostPerTrip
                    );
                    const quantitiesUnchanged = items.every(
                        (item, index) => item.quantity === sourceItems[index]?.quantity
                    );
                    const transportAllocation = importFlags.transportSeparate
                        ? { version: 1, items: [] }
                        : withOfferTransportFlags(importFlags, () =>
                              projectTransportAllocation(
                                  items,
                                  quantitiesUnchanged ? savedTransportAllocation : null,
                                  transportCost
                              )
                          );

                    let totalNetto = 0;
                    items.forEach((item) => {
                        const priceAfterDiscount = _moneyRoundExports(
                            item.unitPrice * (1 - item.discount / 100) +
                                (item.pehdCostPerUnit || 0) +
                                (item.surcharge || 0)
                        );
                        const transportCents = getTransportAllocationCents(
                            transportAllocation,
                            item.uid
                        );
                        totalNetto += _moneyRoundExports(
                            (_moneyRoundExports(priceAfterDiscount) * 100 * item.quantity +
                                transportCents) /
                                100
                        );
                    });
                    totalNetto = _moneyRoundExports(totalNetto);

                    let lubricantSnapshot = null;
                    if (meta.lubricant) {
                        try {
                            const importedLubricant = JSON.parse(meta.lubricant);
                            if (importedLubricant?.enabled === true) {
                                const lubricantModule = await import('./offerLubricant.js');
                                await lubricantModule.restore(importedLubricant);
                                lubricantSnapshot =
                                    await lubricantModule.recalculateForItems(items);
                                totalNetto = _moneyRoundExports(
                                    totalNetto + (Number(lubricantSnapshot.priceNetto) || 0)
                                );
                            } else if (importedLubricant && typeof importedLubricant === 'object') {
                                lubricantSnapshot = importedLubricant;
                            }
                        } catch (error) {
                            throw new Error(
                                `Nie udało się odtworzyć środka poślizgowego z XLSX: ${error.message}`
                            );
                        }
                    }

                    // Osobna pozycja: koszt nie siedzi w cenach jednostkowych.
                    if (importFlags.transportSeparate)
                        totalNetto = _moneyRoundExports(totalNetto + transportCost);

                    const offer = {
                        id: meta.offerId || 'offer_' + Date.now(),
                        number: meta.number || 'XLSX-Import',
                        date: meta.date || new Date().toISOString().slice(0, 10),
                        clientName: meta.clientName || '',
                        clientNip: meta.clientNip || '',
                        clientAddress: meta.clientAddress || '',
                        clientContact: meta.clientContact || '',
                        investName: meta.investName || '',
                        investAddress: meta.investAddress || '',
                        investStreet: meta.investStreet || '',
                        investPostalCode: meta.investPostalCode || '',
                        investCity: meta.investCity || '',
                        investCountry: meta.investCountry || 'PL',
                        investLocationDescription: meta.investLocationDescription || '',
                        investContacts,
                        notes: meta.notes || '',
                        paymentTerms:
                            meta.paymentTerms ||
                            'Do uzgodnienia lub według indywidualnych warunków handlowych.',
                        validity: meta.validity || '7 dni',
                        items,
                        transportKm,
                        transportRate,
                        transportMode: importFlags.transportMode,
                        transportSeparate: importFlags.transportSeparate,
                        transportCostPerTrip,
                        transportCount:
                            externalTransportCost != null &&
                            Number.isFinite(importedCount) &&
                            importedCount > 0
                                ? importedCount
                                : transportResult.totalTransports,
                        externalTransportCost,
                        transportCost,
                        lubricant: lubricantSnapshot,
                        ...(!importFlags.transportSeparate ? { transportAllocation } : {}),
                        totalNetto,
                        totalBrutto: _moneyRoundExports(totalNetto * 1.23),
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    };

                    // Sprawdź duplikaty
                    const existingIdx = offers.findIndex((o) => o.id === offer.id);
                    if (existingIdx >= 0) {
                        if (
                            await appConfirm(`Oferta "${offer.number}" już istnieje. Nadpisać?`, {
                                title: 'Nadpisanie oferty',
                                type: 'warning'
                            })
                        ) {
                            offers[existingIdx] = offer;
                        } else {
                            return;
                        }
                    } else {
                        offers.push(offer);
                    }
                    if (typeof _rebuildRuryOffersMap === 'function') _rebuildRuryOffersMap();

                    saveOffersData(offers);
                    renderSavedOffers();
                    showToast(`Zaimportowano z XLSX: ${offer.number}`, 'success');
                } else {
                    showToast(
                        'Plik XLSX nie zawiera arkusza "Dane" — nie można zaimportować',
                        'error'
                    );
                }
            } catch (err) {
                logger.error('offerExports', err);
                showToast('Błąd odczytu pliku XLSX: ' + err.message, 'error');
            }
        };
        reader.readAsArrayBuffer(file);
    });
    input.click();
}

/* ===== Rejestracja globali ===== */
window.importOfferFromFile = importOfferFromFile;
window.exportOfferPDF = exportOfferPDF;
window.showItemDiscountModal = showItemDiscountModal;
window.updateTempDiscount = updateTempDiscount;
window.checkGasketDiscount = checkGasketDiscount;
window.applyItemDiscounts = applyItemDiscounts;
window.importOfferFromXlsx = importOfferFromXlsx;

/* ===== Rejestracja globali ===== */
window.exportOfferXlsx = exportOfferXlsx;
