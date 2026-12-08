window.XlsxImportShared = {
    REQUIRED_COLS: [
        'NUMER_OFERTY',
        'NR_STUDNI',
        'GLEBOKOSC',
        'INDEKS_CZESCI',
        'ILOSC',
        'CENA_JEDNOSTKOWA',
        'WERSJA',
        'RABAT',
        'SREDNICA',
        'ZAKONCZENIE',
        'MAGAZYN',
        'LP'
    ],

    validateHeaders(headers) {
        const missing = [];
        const requiredPresent = ['NUMER_OFERTY', 'INDEKS_CZESCI', 'ILOSC', 'CENA_JEDNOSTKOWA'];
        for (const col of requiredPresent) {
            if (!headers.includes(col)) missing.push(col);
        }
        return missing;
    },

    normalizeHeader(h) {
        if (!h) return '';
        return String(h).trim().toUpperCase();
    },

    // Scisle parsowanie liczb PL/EN z komorek XLSX (import ofert, D-FIX-2).
    // Kontrakt: number | null — nigdy NaN, nigdy ciche 0. Puste/tekst -> null
    // (blad wiersza u wolajacego). Ujemne przechodza (odrzuca Zod serwera).
    // '1 234,50' -> 1234.5; '1,234.50' -> 1234.5; '1.234,50' -> 1234.5;
    // '10%' -> 10; cienkie spacje (NBSP/U+202F/U+2009) ignorowane.
    // Jeden dom (kartoteka laduje ten plik przed importerami; coerceNumerics
    // cennikow nietkniety — osobny kontrakt, osobne testy).
    parsePlNumber(v) {
        if (typeof v === 'number') return Number.isFinite(v) ? v : null;
        if (typeof v !== 'string') return null;
        let s = v
            .trim()
            .replace(/[ \u00A0\u202F\u2009]/g, '')
            .replace(/\s*%\s*$/, '');
        if (s === '') return null;
        const c = s.lastIndexOf(',');
        const d = s.lastIndexOf('.');
        if (c > -1 && d > -1) {
            s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
        } else if (c > -1) {
            s = s.replace(',', '.');
        }
        if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
        const n = Number(s);
        return Number.isFinite(n) ? n : null;
    },

    buildLubricantImportSnapshot(rows, snapshot, roundMoney) {
        const lubricantRows = (rows || []).filter(
            (row) => this.normalizeHeader(row['INDEKS_CZESCI']) === 'LUBRICANT'
        );
        const errors = [];
        const addError = (rowNo, reason) =>
            errors.push({
                sheet: 'Import',
                row: rowNo,
                col: 'INDEKS_CZESCI',
                value: 'LUBRICANT',
                reason
            });
        const enabled = snapshot && typeof snapshot === 'object' && snapshot.enabled === true;
        if (lubricantRows.length === 0) {
            if (enabled) addError(2, 'brak-wiersza-srodka');
            return { lubricant: null, errors };
        }
        if (lubricantRows.length !== 1) {
            addError(2, 'powielony-wiersz-srodka');
            return { lubricant: null, errors };
        }
        if (!enabled) {
            addError(2, 'brak-metadanych-srodka');
            return { lubricant: null, errors };
        }

        const row = lubricantRows[0];
        const rowNo = rows.indexOf(row) + 2;
        const quantity = this.parsePlNumber(row['ILOSC']);
        const pricePerKg = this.parsePlNumber(row['CENA_JEDNOSTKOWA']);
        const expectedQuantity = Number(snapshot.quantityKg);
        const expectedPrice = Number(snapshot.priceNetto);
        const total =
            quantity !== null && pricePerKg !== null ? roundMoney(quantity * pricePerKg) : null;
        if (
            quantity === null ||
            pricePerKg === null ||
            quantity !== expectedQuantity ||
            total !== roundMoney(expectedPrice)
        ) {
            addError(rowNo, 'wiersz-srodka-niezgodny-z-metadanymi');
            return { lubricant: null, errors };
        }

        const { ID_PZK: _untrustedId, ...safeSnapshot } = snapshot;
        return { lubricant: safeSnapshot, errors };
    },

    parseExternalXlsx(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    await ensureXlsx();
                    const data = new Uint8Array(e.target.result);
                    const wb = XLSX.read(data, { type: 'array', cellDates: false, raw: false });
                    const sheet = wb.Sheets[wb.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

                    if (!rows.length) {
                        reject(new Error('Plik XLSX jest pusty'));
                        return;
                    }

                    const headers = Object.keys(rows[0]).map((h) => this.normalizeHeader(h));
                    const missing = this.validateHeaders(headers);
                    if (missing.length) {
                        reject(new Error('Brakujące wymagane kolumny: ' + missing.join(', ')));
                        return;
                    }

                    const normalized = rows.map((row) => {
                        const obj = {};
                        for (const key of Object.keys(row)) {
                            obj[this.normalizeHeader(key)] = String(row[key]).trim();
                        }
                        return obj;
                    });

                    const offers = this.groupRowsIntoOffers(normalized);
                    const metadataSheet = wb.Sheets['_SOK_META'];
                    if (metadataSheet) {
                        const metadataRows = XLSX.utils.sheet_to_json(metadataSheet, {
                            defval: '',
                            raw: false
                        });
                        const metadataByOffer = new Map();
                        metadataRows.forEach((row) => {
                            const normalizedRow = {};
                            Object.keys(row).forEach((key) => {
                                normalizedRow[this.normalizeHeader(key)] = row[key];
                            });
                            if (Number(normalizedRow.VERSION) !== 1) return;
                            const number = String(normalizedRow.OFFER_NUMBER || '');
                            const itemUid = String(normalizedRow.ITEM_UID || '');
                            if (!number || !itemUid) return;
                            let metadata = metadataByOffer.get(number);
                            if (!metadata) {
                                metadata = {
                                    version: 1,
                                    offerNumber: String(normalizedRow.OFFER_NUMBER || ''),
                                    items: []
                                };
                                metadataByOffer.set(number, metadata);
                            }
                            const source = String(normalizedRow.SOURCE_ITEM_JSON || '');
                            let sourceItem;
                            try {
                                sourceItem = source ? JSON.parse(source) : null;
                            } catch (_error) {
                                return;
                            }
                            let segment = null;
                            try {
                                segment = normalizedRow.SEGMENT_JSON
                                    ? JSON.parse(String(normalizedRow.SEGMENT_JSON))
                                    : null;
                            } catch (_error) {
                                return;
                            }
                            let rowSnapshot = null;
                            try {
                                rowSnapshot = normalizedRow.ROW_JSON
                                    ? JSON.parse(String(normalizedRow.ROW_JSON))
                                    : null;
                            } catch (_error) {
                                return;
                            }
                            const allocation = {
                                itemUid,
                                totalCents: Number(normalizedRow.TOTAL_CENTS)
                            };
                            const key = itemUid;
                            const existing = metadata.items.find((item) => item.itemUid === key);
                            if (!existing) {
                                metadata.items.push({
                                    ...allocation,
                                    sourceItem,
                                    segments: segment ? [segment] : [],
                                    lineCents: Number(normalizedRow.LINE_CENTS) || 0,
                                    rowLps: [String(normalizedRow.ROW_LP || '')],
                                    rowDetails: [
                                        {
                                            rowLp: String(normalizedRow.ROW_LP || ''),
                                            segment,
                                            lineCents: Number(normalizedRow.LINE_CENTS) || 0,
                                            rowSnapshot
                                        }
                                    ]
                                });
                            } else {
                                existing.rowLps.push(String(normalizedRow.ROW_LP || ''));
                                if (segment) existing.segments.push(segment);
                                existing.lineCents += Number(normalizedRow.LINE_CENTS) || 0;
                                existing.rowDetails.push({
                                    rowLp: String(normalizedRow.ROW_LP || ''),
                                    segment,
                                    lineCents: Number(normalizedRow.LINE_CENTS) || 0,
                                    rowSnapshot
                                });
                            }
                        });
                        offers.forEach((offer) => {
                            const metadata =
                                metadataByOffer.get(String(offer.number)) ||
                                (offers.length === 1 && metadataByOffer.size === 1
                                    ? metadataByOffer.values().next().value
                                    : null);
                            if (metadata) offer.transportAllocation = metadata;
                        });
                        this.applyLubricantMetadata(offers, metadataRows);
                    }

                    resolve({ rows: normalized, offers, totalRows: normalized.length });
                } catch (err) {
                    reject(new Error('Błąd parsowania XLSX: ' + err.message));
                }
            };
            reader.onerror = () => reject(new Error('Nie udało się odczytać pliku'));
            reader.readAsArrayBuffer(file);
        });
    },

    groupRowsIntoOffers(rows) {
        const grouped = {};
        for (const row of rows) {
            const key = row['NUMER_OFERTY'] || 'BRAK_NUMERU';
            if (!grouped[key]) grouped[key] = { number: key, rows: [] };
            grouped[key].rows.push(row);
        }
        return Object.values(grouped);
    },

    applyLubricantMetadata(offers, metadataRows) {
        const lubricantByOffer = new Map();
        (metadataRows || []).forEach((row) => {
            const normalized = {};
            Object.keys(row || {}).forEach((key) => {
                normalized[this.normalizeHeader(key)] = row[key];
            });
            if (
                Number(normalized.VERSION) !== 1 ||
                String(normalized.RECORD_TYPE || '').toUpperCase() !== 'LUBRICANT'
            )
                return;
            const number = String(normalized.OFFER_NUMBER || '');
            if (!number) return;
            try {
                const snapshot = JSON.parse(String(normalized.LUBRICANT_JSON || ''));
                if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
                    lubricantByOffer.set(number, null);
                    return;
                }
                const { ID_PZK: _untrustedId, ...safeSnapshot } = snapshot;
                lubricantByOffer.set(number, safeSnapshot);
            } catch (_error) {
                lubricantByOffer.set(number, null);
            }
        });
        (offers || []).forEach((offer) => {
            const snapshot =
                lubricantByOffer.get(String(offer.number)) ||
                ((offers || []).length === 1 && lubricantByOffer.size === 1
                    ? lubricantByOffer.values().next().value
                    : null);
            if (snapshot) offer.lubricant = snapshot;
        });
    },

    getLoadedOffers() {
        const ui = window.kartotekaUI;
        return ui && ui.searchResults && Array.isArray(ui.searchResults.items)
            ? ui.searchResults.items
            : [];
    },

    async generateExternalXlsx(module, rows, metadataRows = [], additionalColumns = []) {
        await ensureXlsx();
        const headers = [...new Set([...this.REQUIRED_COLS, ...additionalColumns])];
        const exportRows = headers.includes('ID_PZK')
            ? rows.map((row) =>
                  Object.prototype.hasOwnProperty.call(row, 'ID_PZK') &&
                  row.ID_PZK !== null &&
                  row.ID_PZK !== undefined &&
                  row.ID_PZK !== ''
                      ? { ...row, ID_PZK: String(row.ID_PZK) }
                      : row
              )
            : rows;
        const ws = XLSX.utils.json_to_sheet(exportRows, { header: headers });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Import');
        if (metadataRows.length) {
            const metadataSheet = XLSX.utils.json_to_sheet(metadataRows, {
                header: [
                    'VERSION',
                    'OFFER_NUMBER',
                    'OFFER_ID',
                    'ITEM_UID',
                    'ROW_LP',
                    'TOTAL_CENTS',
                    'SEGMENT_JSON',
                    'LINE_CENTS',
                    'ROW_JSON',
                    'SOURCE_ITEM_JSON',
                    'RECORD_TYPE',
                    'LUBRICANT_JSON'
                ]
            });
            XLSX.utils.book_append_sheet(wb, metadataSheet, '_SOK_META');
            const metadataIndex = wb.SheetNames.indexOf('_SOK_META');
            wb.Workbook = wb.Workbook || {};
            wb.Workbook.Sheets = wb.Workbook.Sheets || [];
            wb.Workbook.Sheets[metadataIndex] = { Hidden: 1 };
        }
        return wb;
    },

    escapeHtml(str) {
        if (typeof str !== 'string') return String(str || '');
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    // Raport blednych wierszy po imporcie (blad nigdy nie przechodzi cicho).
    // errors: [{sheet, row, col, value, reason}]. Cap 50 + licznik reszty.
    // Wartosci z XLSX zawsze przez escapeHtml (XSS, baza #3/#24).
    // Zwraca Promise; zamkniecie = 'close'. Brak nowego window.*.
    showRowErrors(errors, stats) {
        const self = this;
        const list = errors || [];
        const shown = list.slice(0, 50);
        const rest = list.length - shown.length;
        const rows = shown
            .map(
                (e) =>
                    '<tr><td>' +
                    self.escapeHtml(String(e.row)) +
                    '</td><td>' +
                    self.escapeHtml(String(e.col)) +
                    '</td><td>' +
                    self.escapeHtml(String(e.value).slice(0, 60)) +
                    '</td><td>' +
                    self.escapeHtml(String(e.reason)) +
                    '</td></tr>'
            )
            .join('');
        const html =
            '<div class="modal modal--ie" role="document">' +
            '<div class="modal-header"><h3 id="ie-rowerrors-title"><span class="modal-title-icon modal-title-icon--warn"><i data-lucide="alert-triangle" class="icon-sm"></i></span>Odrzucone wiersze importu (' +
            self.escapeHtml(String(list.length)) +
            ')</h3><button type="button" class="btn-icon" aria-label="Zamknij" data-re-close><i data-lucide="x"></i></button></div>' +
            '<div class="modal-body">' +
            '<p class="ie-modal-lead">Te wiersze NIE trafily do ofert (bledne liczby). ' +
            self.escapeHtml(stats || '') +
            '</p>' +
            '<table class="ie-error-table"><thead><tr><th>Wiersz</th><th>Kolumna</th><th>Wartosc</th><th>Powod</th></tr></thead><tbody>' +
            rows +
            '</tbody></table>' +
            (rest > 0
                ? '<p class="ie-modal-lead">… i ' +
                  self.escapeHtml(String(rest)) +
                  ' kolejnych (pelna lista w konsoli).</p>'
                : '') +
            '</div>' +
            '<div class="modal-footer"><button type="button" class="btn btn-sm btn-primary btn-flex-1" data-re-close>Zamknij</button></div>' +
            '</div>';
        return new Promise((resolve) => {
            let settled = false;
            const done = () => {
                if (settled) return;
                settled = true;
                resolve('close');
            };
            if (typeof window === 'undefined' || typeof window.showModal !== 'function') {
                if (typeof console !== 'undefined' && typeof console.warn === 'function') {
                    console.warn('[import] odrzucone wiersze:', list);
                }
                done();
                return;
            }
            window.showModal({
                id: 'ie-rowerrors-modal',
                titleId: 'ie-rowerrors-title',
                html: html,
                onClose: done
            });
            const overlay = document.getElementById('ie-rowerrors-modal');
            if (!overlay) {
                done();
                return;
            }
            if (window.lucide) lucide.createIcons({ root: overlay });
            const close = () => {
                done();
                window.closeModal('ie-rowerrors-modal');
            };
            const btns = overlay.querySelectorAll('[data-re-close]');
            for (const b of btns) b.addEventListener('click', close);
        });
    }
};
