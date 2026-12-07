// @ts-check
/* ============================
   S.O.K. — Wydruk Oferty Studni
   offerPrintManager.js
   ============================ */

// Wspólny fetch eksportów (Paczka A): 429 + błąd sieci z retry 3×,
// backoff z Retry-After, cap 10s. Eksporty read-only (brak zapisów DB).
function fetchExportStudnie(url, fetchOpts) {
    const baseHeaders =
        typeof authHeaders === 'function' ? authHeaders() : { 'Content-Type': 'application/json' };
    const opts = Object.assign({ headers: baseHeaders }, fetchOpts || {});
    const notify = () => {
        if (typeof showToast === 'function') {
            showToast('Kolejka eksportu zajęta — ponawiam...', 'info');
        }
    };
    if (typeof window.fetchWithRetry429 === 'function') {
        return window.fetchWithRetry429(url, opts, { onRetry: notify }).then((out) => out.res);
    }
    return fetch(url, opts);
}

/**
 * Buduje blok danych klienta.
 */
function buildClientInfoHtml() {
    const getValue = (id) => document.getElementById(id)?.value?.trim() || '';

    const clientName = getValue('client-name');
    const clientNip = getValue('client-nip');
    const clientAddress = getValue('client-address');
    const clientContact = getValue('client-contact');

    let html = '';
    if (clientName) html += `<div><strong>${escapeHtml(clientName)}</strong></div>`;
    if (clientNip) html += `<div>NIP: ${escapeHtml(clientNip)}</div>`;
    if (clientAddress) html += `<div>${escapeHtml(clientAddress)}</div>`;
    if (clientContact) html += `<div>Kontakt: ${escapeHtml(clientContact)}</div>`;
    if (!html) html = '<div>—</div>';
    return html;
}

/**
 * Buduje blok danych inwestycji.
 */
function buildInvestInfoHtml() {
    const getValue = (id) => document.getElementById(id)?.value?.trim() || '';
    const fields = typeof getOfferFormFields === 'function' ? getOfferFormFields() : {};

    const investName = getValue('invest-name');
    const investAddress = fields.investAddress || getValue('invest-address');
    const investContractor = getValue('invest-contractor');
    const description = fields.investLocationDescription || '';
    const contacts = Array.isArray(fields.investContacts) ? fields.investContacts : [];

    let html = '';
    if (investName) html += `<div><strong>${escapeHtml(investName)}</strong></div>`;
    if (investAddress) html += `<div>${escapeHtml(investAddress)}</div>`;
    if (description) html += `<div>Opis lokalizacji: ${escapeHtml(description)}</div>`;
    contacts.forEach((contact) => {
        const details = [contact.name, contact.phone, contact.email].filter(Boolean).join(', ');
        if (details) html += `<div>Kontakt na inwestycji: ${escapeHtml(details)}</div>`;
    });
    if (investContractor) html += `<div>Wykonawca: ${escapeHtml(investContractor)}</div>`;
    if (!html) html = '<div>—</div>';
    return html;
}

/**
 * Oblicza mapę kosztów transportu per studnia (proporcjonalnie do wagi).
 * W trybie zamowienia studnie z zamrozonym udzialem (frozenTransportCost)
 * trzymaja wartosc — zmiana sasiada nie rusza ich ceny.
 * Zwraca Map<Well, number>.
 */
function calculateWellTransportMap(wellsList, includeSeparate = false) {
    const transportKm = parseFloat(document.getElementById('transport-km')?.value) || 0;
    const transportRate = parseFloat(document.getElementById('transport-rate')?.value) || 0;

    const map = new Map();
    if (transportKm <= 0 || transportRate <= 0) {
        wellsList.forEach((w) => {
            const frozen =
                includeSeparate &&
                typeof orderEditMode !== 'undefined' &&
                orderEditMode &&
                w &&
                w.frozenTransportCost != null &&
                isFinite(Number(w.frozenTransportCost));
            map.set(w, frozen ? Number(w.frozenTransportCost) : 0);
        });
        return { map, totalTransportCost: 0 };
    }

    // Druk/render: corrupt stored → fallback 0% + flaga (kontrakt throw nietknięty).
    const _csPm = typeof safeCalcWellStats === 'function' ? safeCalcWellStats : calcWellStats;
    let globalWeight = 0;
    wellsList.forEach((w) => {
        globalWeight += _csPm(w).weight;
    });

    const totalTransports =
        typeof calcTransportCount === 'function'
            ? calcTransportCount(
                  globalWeight,
                  typeof currentTransportMode !== 'undefined'
                      ? currentTransportMode || 'full'
                      : 'full'
              )
            : Math.ceil(globalWeight / MAX_TRANSPORT_WEIGHT);
    const costPerTrip = transportKm * transportRate;
    const totalTransportCost = totalTransports * costPerTrip;

    wellsList.forEach((w) => {
        const wWeight = _csPm(w).weight;
        let share = globalWeight > 0 ? totalTransportCost * (wWeight / globalWeight) : 0;
        // Osobna pozycja: koszt nie wchodzi w ceny studni (wiersz TR-STUDNIE).
        const separate =
            typeof isTransportSeparateRow === 'function' && isTransportSeparateRow(null);
        if (separate && !includeSeparate) {
            share = 0;
        } else if (
            typeof orderEditMode !== 'undefined' &&
            orderEditMode &&
            w &&
            w.frozenTransportCost != null &&
            isFinite(Number(w.frozenTransportCost))
        ) {
            share = Number(w.frozenTransportCost);
        }
        map.set(w, share);
    });

    return { map, totalTransportCost };
}

/**
 * Główna funkcja — generuje kod HTML oferty studni.
 */
async function generateOfferHtml() {
    if (!wells || wells.length === 0) {
        showToast('Brak studni w ofercie', 'error');
        return null;
    }

    const template = await getTemplate('templates/ofertaStudnie.html');
    if (!template) return null;

    // Dane oferty
    const offerNumber = document.getElementById('offer-number')?.value || '—';
    const offerDate =
        document.getElementById('offer-date')?.value || new Date().toISOString().slice(0, 10);
    const notes =
        document.getElementById('offer-tab-notes')?.value?.trim() ||
        document.getElementById('offer-notes')?.value?.trim() ||
        '';
    const paymentTerms =
        document.getElementById('offer-tab-payment-terms')?.value?.trim() ||
        document.getElementById('offer-payment-terms')?.value?.trim() ||
        '';
    const validity =
        document.getElementById('offer-tab-validity')?.value?.trim() ||
        document.getElementById('offer-validity')?.value?.trim() ||
        '';

    // Transport
    const { map: transportMap, totalTransportCost } = calculateWellTransportMap(wells);

    // Grupy po średnicach
    const groups = groupWellsByDiameter(wells);

    // Budowanie tabel
    let tablesHtml = '';
    const summaries = [];

    groups.forEach((groupWells, dn) => {
        const result = buildDiameterTableHtml(dn, groupWells, 1, transportMap);
        tablesHtml += result.html;

        const label = dn === 'styczna' ? 'Studnie styczne' : `Studnie DN${dn}`;
        summaries.push({ label, count: result.count, totalPrice: result.totalPrice });
    });

    // Suma netto (produkty + transport wliczony do cen studni)
    const totalNettoAll = summaries.reduce((s, x) => s + x.totalPrice, 0);

    // Podsumowanie (osobna pozycja transportu jako wiersz przed RAZEM)
    const separatePrint =
        typeof isTransportSeparateRow === 'function' && isTransportSeparateRow(null);
    const summaryHtml = buildOfferSummaryHtml(
        summaries,
        totalNettoAll,
        separatePrint && totalTransportCost > 0 ? { total: totalTransportCost } : null,
        (() => {
            const panel = document.getElementById('studnie-lubricant-controls');
            if (!panel || !panel.dataset.snapshot) return null;
            try {
                return JSON.parse(panel.dataset.snapshot);
            } catch (error) {
                logger.warn(
                    'offerPrintManager',
                    'Nieprawidłowy snapshot środka poślizgowego',
                    error
                );
                return null;
            }
        })()
    );

    // Uwagi / warunki
    const notesHtml = buildOfferNotesHtml(notes, paymentTerms, validity, wells);

    // Pobierz dane kontaktowe autora oferty i opiekuna
    // createdByUserName = oryginalna nazwa autora (niezmienna)
    // editingOfferAssignedUserId = aktualny opiekun handlowy
    let usersList = [];
    try {
        const usersResp = await fetch('/api/users-for-assignment', {
            headers: typeof authHeaders === 'function' ? authHeaders() : {}
        });
        if (!usersResp.ok) throw new Error(`HTTP ${usersResp.status}`);
        const usersData = await usersResp.json();
        usersList = usersData?.data || usersData?.users || [];
    } catch (e) {
        logger.warn('offerPrintManager', 'Nie udało się pobrać danych operatorów', e);
    }

    // Opiekun handlowy — z editingOfferAssignedUserId
    const assigneeId =
        typeof editingOfferAssignedUserId !== 'undefined' && editingOfferAssignedUserId
            ? editingOfferAssignedUserId
            : null;
    let offerAssigneeUser = assigneeId
        ? usersList.find((u) => String(u.id) === String(assigneeId)) || null
        : null;
    if (!offerAssigneeUser && typeof currentUser !== 'undefined' && currentUser) {
        offerAssigneeUser = currentUser;
    }

    // Autor oferty — z createdByUserName (szukamy po nazwie) lub currentUser
    const creatorName =
        typeof editingOfferCreatedByUserName !== 'undefined' && editingOfferCreatedByUserName
            ? editingOfferCreatedByUserName
            : null;
    let offerCreatorUser = null;
    if (creatorName && usersList.length) {
        offerCreatorUser =
            usersList.find((u) => {
                const fullName =
                    u.firstName && u.lastName ? `${u.firstName} ${u.lastName}` : u.username;
                return fullName === creatorName || u.username === creatorName;
            }) || null;
    }
    if (!offerCreatorUser) {
        offerCreatorUser = offerAssigneeUser;
    }

    // Sprawdź czy autor i opiekun to ta sama osoba (po rzeczywistym ID)
    const isSamePerson =
        offerCreatorUser &&
        offerAssigneeUser &&
        String(offerCreatorUser.id) === String(offerAssigneeUser.id);

    let contactHtml = `<div class="offer-contact-footer" style="margin-top:20px; padding-top:10px; border-top:1.5px solid var(--slate-400); font-size:9pt;">`;
    contactHtml += `<table style="width:100%; border:none;"><tr>`;

    const renderUser = (title, u) => {
        if (!u) return '';
        const name =
            u.firstName && u.lastName
                ? `${u.firstName} ${u.lastName}`
                : u.displayName || u.username || 'Nieznany';
        let ht = `<td style="vertical-align:top; width:50%;">`;
        ht += `<strong style="color:var(--slate-400);">${title}:</strong><br>`;
        ht += `<strong>${escapeHtml(name)}</strong><br>`;
        if (u.email)
            ht += `Email: <a href="mailto:${escapeHtml(u.email)}" style="color:var(--slate-700);text-decoration:none;">${escapeHtml(u.email)}</a><br>`;
        if (u.phone) ht += `Telefon: ${escapeHtml(u.phone)}`;
        ht += `</td>`;
        return ht;
    };

    if (isSamePerson) {
        contactHtml += renderUser('Opiekun handlowy (kontakt)', offerAssigneeUser);
    } else {
        contactHtml += renderUser('Ofertę przygotował(-a)', offerCreatorUser);
        contactHtml += renderUser('Opiekun handlowy (kontakt)', offerAssigneeUser);
    }

    contactHtml += `</tr></table></div>`;

    // Payload
    const payload = {
        BASE_URL: window.location.origin,
        NR_OFERTY: offerNumber,
        DATA_OFERTY: offerDate,
        DATA_WAZNOSCI: validity,
        DANE_KLIENTA: buildClientInfoHtml(),
        DANE_INWESTYCJI: buildInvestInfoHtml(),
        TABELE_DN: tablesHtml,
        PODSUMOWANIE: summaryHtml,
        SEKCJA_UWAGI: notesHtml,
        DANE_KONTAKTOWE: contactHtml
    };

    const finalHtml = renderTemplate(template, payload);
    return finalHtml;
}

/**
 * Zapisuje ofertę do pliku Word (.doc)
 */
async function exportOfferToWord() {
    const finalHtml = await generateOfferHtml();
    if (!finalHtml) return;

    showToast('Generowanie pliku Word...', 'info');

    // Dodanie nagłówków specyficznych dla Worda by wymusić formatowanie z HTML
    const wordHtml = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
            <meta charset='utf-8'>
            <title>Oferta</title>
        </head>
        <body>
            ${finalHtml}
        </body>
        </html>
    `;

    const offerNumber = document.getElementById('offer-number')?.value || 'BrakNumeru';
    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = window.ExportFilenames
        ? window.ExportFilenames.filename('oferta_studnie', [[offerNumber]], 'doc')
        : `OFERTA_STUDNIE_${offerNumber.replace(/[^A-Za-z0-9]/g, '_')}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Drukuje ofertę do PDF (wykorzystując systemowy dialog druku)
 */
async function printOfferStudnie() {
    showToast('Generowanie wydruku oferty...', 'info');
    const finalHtml = await generateOfferHtml();
    if (finalHtml) {
        silentPrint(finalHtml);
    }
}

/**
 * Główna funkcja wywoływana przy kliknięciu "Wydruk"
 * Pokazuje uniwersalny modal dający wybór wydruku oferty oraz karty budowy
 */
window.handlePrintClick = function () {
    /** @type {(...args: any[]) => void} */ (window.showUniversalPrintModal)();
};

/**
 * Kompatybilność wsteczna - deleguje do uniwersalnego modala
 */
window.showOfferExportChoice = function () {
    /** @type {(...args: any[]) => void} */ (window.showUniversalPrintModal)();
};

/**
 * Uniwersalny modal dający wybór wydruku oferty oraz karty budowy
 *
 * @param {string|null} offerId       ID oferty
 * @param {string|null} orderId       ID zamówienia (opcjonalne)
 * @param {Array|null}   relatedOrders Powiązane zamówienia — przekazywane przez dispatcher
 *                                     (kartoteka PV ma `this.ordersMap`, edytor studni
 *                                     ma `ordersStudnie` / `getOrdersForOffer`).
 */
window.showUniversalPrintModal = /** @type {function(...[*]=): void} */ (
    function (offerId, orderId, relatedOrders) {
        let finalOfferId = offerId;
        let finalOrderId = orderId;

        if (!finalOfferId && !finalOrderId) {
            // Kliknięcie w aktywnym edytorze
            if (
                typeof orderEditMode !== 'undefined' &&
                orderEditMode &&
                /** @type {any} */ (orderEditMode).orderId
            ) {
                finalOrderId = /** @type {any} */ (orderEditMode).orderId;
                finalOfferId =
                    /** @type {any} */ (
                        orderEditMode.order && /** @type {any} */ (orderEditMode).order.offerId
                    ) ||
                    /** @type {any} */ (orderEditMode).offerId ||
                    (typeof editingOfferIdStudnie !== 'undefined' ? editingOfferIdStudnie : '');
            } else if (typeof editingOfferIdStudnie !== 'undefined' && editingOfferIdStudnie) {
                finalOfferId = editingOfferIdStudnie;
                if (typeof getOrdersForOffer === 'function') {
                    const orders = getOrdersForOffer(finalOfferId);
                    if (orders && orders.length > 0) {
                        finalOrderId = orders[0].id;
                    }
                }
            }
        }

        if (!finalOfferId && !finalOrderId) {
            if (typeof showToast === 'function')
                showToast('Brak aktywnego dokumentu do wydruku', 'error');
            return;
        }

        // Powiązane zamówienia — priorytet: parametr relatedOrders (z dispatchera),
        // potem getOrdersForOffer / ordersStudnie (kontekst edytora studni).
        let orders = [];
        if (Array.isArray(relatedOrders) && relatedOrders.length > 0) {
            orders = relatedOrders;
        } else {
            if (finalOfferId && typeof getOrdersForOffer === 'function') {
                orders = getOrdersForOffer(finalOfferId);
            }
            if (finalOrderId && orders.length === 0) {
                if (typeof ordersStudnie !== 'undefined') {
                    const currentOrder = ordersStudnie.find((o) => o.id === finalOrderId);
                    if (currentOrder) orders = [currentOrder];
                }
            }
        }

        // Buduj config dla uniwersalnego modala (printModal.js)
        const config = {
            modalTitle: 'Wydruk Dokumentów',
            offerSection: finalOfferId
                ? {
                      id: finalOfferId,
                      actionPdf: 'exportOfferDirect_action',
                      actionDocx: 'exportOfferDirect_action',
                      title: 'Wydruk Oferty',
                      description: 'Wybierz format eksportu kalkulacji ofertowej:'
                  }
                : null,
            ordersSection:
                orders.length > 0
                    ? {
                          orders: orders,
                          actionPdf: 'exportOrderDirect_action',
                          actionDocx: 'exportOrderDirect_action',
                          title: 'Wydruk Zamówienia',
                          description: 'Wybierz zamówienie i format eksportu:'
                      }
                    : null,
            kartaSection:
                orders.length > 0
                    ? {
                          orders: orders,
                          actionPdf: 'exportKartaDirect_action',
                          actionDocx: 'exportKartaDirect_action',
                          title: 'Wydruk Karty Budowy',
                          description: 'Wybierz zamówienie i format Karty Budowy:'
                      }
                    : null,
            combinedSection: {
                currentStudnieId: finalOfferId || '',
                title: 'Wydruk łączny (Rury + Studnie)',
                description: 'Połącz ofertę studni z ofertą rur w jeden plik:'
            }
        };

        // Deleguj do wspólnego modala
        if (typeof window.__upmHelperShow === 'function') {
            window.__upmHelperShow(config);
        } else if (typeof showToast === 'function') {
            showToast('Helper printModal.js nie załadowany', 'error');
        }
    }
);

/**
 * Akcja pobierania oferty dla konkretnego ID
 */
window.exportOfferDirect_action = async function (offerId, format) {
    // Jeśli to jest aktualnie edytowana oferta w edytorze, możemy ją najpierw zapisać
    // W trybie edycji zamówienia (orderEditMode) oferta jest już zapisana — pomijamy zapis
    if (typeof editingOfferIdStudnie !== 'undefined' && editingOfferIdStudnie === offerId) {
        const isInOrderEditMode = typeof orderEditMode !== 'undefined' && orderEditMode;
        if (!isInOrderEditMode) {
            if (typeof showToast === 'function') {
                showToast('Zapisywanie oferty przed eksportem...', 'info');
            }
            const savedOk = await saveOfferStudnie();
            if (!savedOk) {
                if (typeof showToast === 'function') {
                    showToast('Eksport przerwany - nie udało się zapisać oferty.', 'error');
                }
                return;
            }
        }
    }

    if (typeof showToast === 'function') {
        showToast(`Generowanie oferty (${format.toUpperCase()})...`, 'info');
    }

    const endpoint = format === 'pdf' ? 'export-pdf' : 'export-docx';
    fetchExportStudnie(`/api/offers-studnie/${offerId}/${endpoint}`)
        .then(async (res) => {
            if (!res.ok) {
                const errText = await res.text().catch(() => res.statusText);
                throw new Error(
                    `Eksport ${format.toUpperCase()} (${res.status}): ${errText.slice(0, 200)}`
                );
            }
            const fileName = window.ExportFilenames.serverFilename(
                res,
                `oferta_studnie_${offerId}.${format}`
            );
            const blob = await res.blob();
            return { blob, fileName };
        })
        .then(({ blob, fileName }) => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            if (typeof showToast === 'function') {
                showToast(`Pobrano ofertę w ${format.toUpperCase()}`, 'success');
            }
        })
        .catch((err) => {
            logger.error('offerPrintManager', '[Export Error]', err);
            if (typeof showToast === 'function') {
                showToast('Błąd eksportu: ' + err.message, 'error');
            }
        });
};

/**
 * Akcja eksportu Zamowienia studni (PDF/DOCX) — wariant Oferty.
 * Wywolywane z uniwersalnego modala (printModal.js) dla sekcji ZAMOWIENIA.
 * GET /api/orders-studnie/:id/export-pdf|docx
 */
window.exportOrderDirect_action = async function (orderId, format) {
    if (!orderId) {
        if (typeof showToast === 'function') {
            showToast('Brak ID zamówienia do eksportu', 'error');
        }
        return;
    }
    if (format !== 'pdf' && format !== 'docx') {
        if (typeof showToast === 'function') {
            showToast('Nieobsługiwany format eksportu', 'error');
        }
        return;
    }

    if (typeof showToast === 'function') {
        showToast(`Generowanie Zamówienia (${format.toUpperCase()})...`, 'info');
    }

    const endpoint = format === 'pdf' ? 'export-pdf' : 'export-docx';
    fetchExportStudnie(`/api/orders-studnie/${orderId}/${endpoint}`)
        .then(async (res) => {
            if (!res.ok) {
                const errText = await res.text().catch(() => res.statusText);
                throw new Error(
                    `Eksport ${format.toUpperCase()} (${res.status}): ${errText.slice(0, 200)}`
                );
            }
            const fileName = window.ExportFilenames.serverFilename(
                res,
                `zamowienie_studnie_${orderId.substring(0, 8)}.${format}`
            );
            const blob = await res.blob();
            return { blob, fileName };
        })
        .then(({ blob, fileName }) => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            if (typeof showToast === 'function') {
                showToast(`Pobrano Zamówienie w ${format.toUpperCase()}`, 'success');
            }
        })
        .catch((err) => {
            logger.error('offerPrintManager', '[Export Error]', err);
            if (typeof showToast === 'function') {
                showToast('Błąd eksportu: ' + err.message, 'error');
            }
        });
};

/**
 * Akcja pobierania karty budowy dla konkretnego ID
 */
window.exportKartaDirect_action = async function (orderId, format) {
    if (typeof showToast === 'function') {
        showToast(`Generowanie Karty Budowy (${format.toUpperCase()})...`, 'info');
    }

    const endpoint = format === 'pdf' ? 'export-karta-pdf' : 'export-karta-docx';
    fetchExportStudnie(`/api/orders-studnie/${orderId}/${endpoint}`)
        .then(async (res) => {
            if (!res.ok) {
                const errText = await res.text().catch(() => res.statusText);
                throw new Error(
                    `Eksport ${format.toUpperCase()} (${res.status}): ${errText.slice(0, 200)}`
                );
            }
            const fileName = window.ExportFilenames.serverFilename(
                res,
                `karta_budowy_${orderId.substring(0, 8)}.${format}`
            );
            const blob = await res.blob();
            return { blob, fileName };
        })
        .then(({ blob, fileName }) => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            if (typeof showToast === 'function') {
                showToast(`Pobrano Kartę Budowy w ${format.toUpperCase()}`, 'success');
            }
        })
        .catch((err) => {
            logger.error('offerPrintManager', '[Export Error]', err);
            if (typeof showToast === 'function') {
                showToast('Błąd eksportu: ' + err.message, 'error');
            }
        });
};

/**
 * Akcja eksportu bieżącego stanu zamówienia studni jako oferty (PDF/DOCX).
 * Mirror implementacji rury: czyta pozycje z globalnej `wells`,
 * czyta pola formularza klienta/inwestora/transportu, POST do endpointu
 * /api/orders-studnie/:id/export-offer-pdf|docx i pobiera plik.
 */
async function exportStudnieOrderAsOffer_action(orderId, format) {
    if (!orderId) {
        if (typeof showToast === 'function') {
            showToast('Brak ID zamówienia do eksportu', 'error');
        }
        return;
    }
    if (format !== 'pdf' && format !== 'docx') {
        if (typeof showToast === 'function') {
            showToast('Nieobsługiwany format eksportu', 'error');
        }
        return;
    }

    const items = typeof wells !== 'undefined' && Array.isArray(wells) ? wells : [];
    if (!items.length) {
        if (typeof showToast === 'function') {
            showToast('Brak pozycji w bieżącym zamówieniu', 'warning');
        }
        return;
    }

    const getVal = (id) => document.getElementById(id)?.value?.trim() || '';
    const investFields = typeof getOfferFormFields === 'function' ? getOfferFormFields() : {};
    const transportKm = Number(document.getElementById('transport-km')?.value || 0);
    const transportRate = Number(document.getElementById('transport-rate')?.value || 0);

    const currentOrder = typeof getCurrentOfferOrder === 'function' ? getCurrentOfferOrder() : null;
    const orderNumber = currentOrder?.orderNumber || orderId;
    const offerNumber = currentOrder?.offerNumber || getVal('offer-number') || '';
    const lubricantSnapshot = currentOrder?.lubricant || null;
    const transportSeparate =
        typeof isTransportSeparateRow === 'function' && isTransportSeparateRow(null);
    const transportResult = calculateWellTransportMap(items, true);
    const transportMap = transportResult.map;
    const hasFrozenTransport =
        typeof orderEditMode !== 'undefined' &&
        orderEditMode &&
        items.some(
            (well) =>
                well?.frozenTransportCost != null && isFinite(Number(well.frozenTransportCost))
        );

    const exportItems = items.map((well) => {
        const stats =
            typeof safeCalcWellStats === 'function'
                ? safeCalcWellStats(well)
                : typeof calcWellStats === 'function'
                  ? calcWellStats(well)
                  : { price: 0, weight: 0, height: 0 };
        const zwienczenieName =
            typeof getWellZwienczenieName === 'function' ? getWellZwienczenieName(well) : '—';
        return {
            productId: (well.config && well.config[0] && well.config[0].productId) || '',
            productName: well.name || `Studnia DN${well.dn}`,
            quantity: 1,
            discount: 0,
            price: Number(stats.price) || 0,
            DN: String(well.dn ?? ''),
            height: Number(stats.height) || 0,
            zwienczenie: zwienczenieName,
            transportCost: transportMap.get(well) || 0,
            transportFrozen:
                typeof orderEditMode !== 'undefined' &&
                !!orderEditMode &&
                well.frozenTransportCost != null &&
                isFinite(Number(well.frozenTransportCost)),
            dodatkowe_info: well.dodatkowe_info || ''
        };
    });

    const payload = {
        items: exportItems,
        clientName: getVal('client-name'),
        clientNip: getVal('client-nip'),
        clientNumber: getVal('client-number'),
        clientAddress: getVal('client-address'),
        clientContact: getVal('client-contact'),
        investName: getVal('invest-name'),
        investAddress: investFields.investAddress || getVal('invest-address'),
        investStreet: investFields.investStreet || '',
        investPostalCode: investFields.investPostalCode || '',
        investCity: investFields.investCity || '',
        investCountry: investFields.investCountry || 'PL',
        investLocationDescription: investFields.investLocationDescription || '',
        investContacts: investFields.investContacts || [],
        notes: getVal('offer-notes'),
        paymentTerms: getVal('offer-payment-terms'),
        validity: getVal('offer-validity'),
        date: document.getElementById('offer-date')?.value || new Date().toISOString(),
        transportKm,
        transportRate,
        transportSeparate,
        lubricant: lubricantSnapshot
            ? {
                  enabled: lubricantSnapshot.enabled === true,
                  quantityKg: Number(lubricantSnapshot.quantityKg) || 0,
                  packageKg: Number(lubricantSnapshot.packageKg) || 5,
                  priceNetto: Number(lubricantSnapshot.priceNetto) || 0
              }
            : undefined,
        transportTotal: hasFrozenTransport
            ? [...transportMap.values()].reduce((sum, share) => sum + share, 0)
            : transportResult.totalTransportCost,
        orderNumber,
        offerNumber
    };

    try {
        if (typeof showToast === 'function') {
            showToast(`Generowanie oferty z zamówienia (${format.toUpperCase()})...`, 'info');
        }
        const endpoint = format === 'pdf' ? 'export-offer-pdf' : 'export-offer-docx';
        const res = await fetchExportStudnie(`/api/orders-studnie/${orderId}/${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(typeof authHeaders === 'function' ? authHeaders() : {})
            },
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            const errBody = await res.json().catch(() => ({ error: 'Unknown error' }));
            const details = Array.isArray(errBody.details)
                ? ` (${errBody.details.join('; ')})`
                : '';
            throw new Error(`${errBody.error || 'Błąd serwera'}${details}`);
        }
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const safeNumber = String(orderNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
        a.download = window.ExportFilenames.serverFilename(
            res,
            `oferta_studnie_zamowienie_${safeNumber}.${format}`
        );
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        if (typeof showToast === 'function') {
            showToast('Eksport oferty z bieżącego stanu zakończony', 'success');
        }
    } catch (err) {
        logger.error('offerPrintManager', 'exportStudnieOrderAsOffer_action error:', err);
        if (typeof showToast === 'function') {
            showToast(
                'Błąd eksportu oferty z zamówienia: ' + (err instanceof Error ? err.message : err),
                'error'
            );
        }
    }
}

window.exportStudnieOrderAsOffer_action = exportStudnieOrderAsOffer_action;

// ===== GLOBAL EXPORTS =====
window.printOfferStudnie = printOfferStudnie;

/* ===== Rejestracja globali ===== */
window.exportOfferToWord = exportOfferToWord;
