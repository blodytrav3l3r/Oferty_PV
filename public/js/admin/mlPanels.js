(function () {
    'use strict';

    // Extract z aiDashboardMl.js (Etap 1, przeniesienie 1:1): leaf-renderery paneli ML.
    // getEndpoints to lokalna kopia - mlPanels.js nie zalezy od aiDashboardMl.js.

    function getEndpoints() {
        return window.AI_ENDPOINTS || {};
    }

    function renderTrainingSources(container) {
        const host = container.querySelector('.ai-training-sources-host');
        if (!host) return;
        host.innerHTML = window.aiLoadingHtml();
        const pSources = window.fetchJson(getEndpoints().trainingUsers);
        const pUsers = window.fetchJson(getEndpoints().users);
        if (!pSources || !pUsers) {
            host.innerHTML = window.aiApiErrorHtml('server');
            return;
        }
        Promise.all([pSources, pUsers])
            .then(function (results) {
                const sources = results[0] || {};
                const usersResp = results[1] || {};
                if (sources.error) {
                    host.innerHTML = window.aiApiErrorHtml(sources.error);
                    return;
                }
                const status =
                    sources.status || (sources.configured === true ? 'CONFIGURED' : 'UNCONFIGURED');
                if (status === 'UNAVAILABLE') {
                    host.innerHTML =
                        '<div class="card-note card-note--with-icon"><i data-lucide="alert-triangle"></i>' +
                        '<span><strong>Źródła treningu niedostępne</strong> — trening jest zablokowany. Sprawdź połączenie z bazą lub konfigurację allowlisty.</span></div>';
                    return;
                }
                const users = Array.isArray(usersResp.data)
                    ? usersResp.data
                    : Array.isArray(usersResp)
                      ? usersResp
                      : null;
                if (
                    !users ||
                    usersResp.error ||
                    !users.every(function (user) {
                        return (
                            user &&
                            typeof user === 'object' &&
                            typeof user.id === 'string' &&
                            user.id.length > 0
                        );
                    })
                ) {
                    host.innerHTML =
                        '<div class="card-note card-note--with-icon"><i data-lucide="alert-triangle"></i>' +
                        '<span><strong>Nie udało się pobrać listy użytkowników</strong> — konfiguracja źródeł treningu nie została zmieniona. Odśwież panel i spróbuj ponownie.</span></div>';
                    if (typeof lucide !== 'undefined') {
                        lucide.createIcons({ root: host });
                    }
                    return;
                }
                const configured = status === 'CONFIGURED';
                const selected = Array.isArray(sources.userIds) ? sources.userIds : [];
                const selectedSet = {};
                selected.forEach(function (id) {
                    selectedSet[id] = true;
                });
                let banner;
                if (status === 'INVALID') {
                    banner =
                        '<div class="card-note card-note--with-icon"><i data-lucide="alert-triangle"></i>' +
                        '<span><strong>Konfiguracja źródeł jest uszkodzona</strong> — wybierz użytkowników i zapisz, aby ją zastąpić.</span></div>';
                } else if (sources.legacyMigrated === true) {
                    banner =
                        '<div class="card-note card-note--with-icon"><i data-lucide="alert-triangle"></i>' +
                        '<span><strong>Sprawdź odziedziczoną listę</strong> — migracja zachowała dotychczasowych użytkowników. Zmień wybór i zapisz, aby zatwierdzić aktualny zakres.</span></div>';
                } else if (!configured) {
                    banner =
                        '<div class="card-note card-note--with-icon"><i data-lucide="alert-triangle"></i>' +
                        '<span><strong>Trening wstrzymany</strong> — wybierz użytkowników, aby dopuścić ich dane do uczenia modelu.</span></div>';
                } else if (selected.length === 0) {
                    banner =
                        '<div class="card-note card-note--with-icon"><i data-lucide="pause-circle"></i>' +
                        '<span><strong>Tryb: nikt</strong> — allowlista pusta, model nie uczy się na nowych danych.</span></div>';
                } else {
                    banner =
                        '<div class="card-note card-note--with-icon"><i data-lucide="users"></i>' +
                        '<span><strong>Tryb: allowlista (' +
                        selected.length +
                        ' wybranych)</strong> — trening i wzorce tylko z wybranych użytkowników. Wzorce historyczne sprzed konfiguracji wygasają naturalnie (archiwizacja 90 dni).</span></div>';
                }
                const tiles = users
                    .map(function (u) {
                        const fullName =
                            u.firstName || u.lastName
                                ? ((u.firstName || '') + ' ' + (u.lastName || '')).trim()
                                : u.username || u.id;
                        const username = u.username || u.id;
                        const role = u.role || 'USER';
                        const isChecked = Boolean(selectedSet[u.id]);
                        const iconName = role === 'ADMIN' ? 'shield-check' : 'user';
                        const roleBadge =
                            role === 'ADMIN'
                                ? '<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:var(--fs-3xs);font-weight:var(--fw-bold);background:rgba(var(--accent-rgb),0.2);color:var(--accent-text);border:1px solid rgba(var(--accent-rgb),0.3)">ADMIN</span>'
                                : '<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:var(--fs-3xs);font-weight:var(--fw-semibold);background:var(--bg-subtle);color:var(--text-secondary)">' +
                                  window.escapeHtml(role) +
                                  '</span>';
                        const tileStyle = isChecked
                            ? 'border-color:var(--accent);background:rgba(var(--accent-rgb),0.14);box-shadow:0 0 0 1px var(--accent);'
                            : 'border-color:var(--border-color);background:var(--bg-card);box-shadow:none;';

                        return (
                            '<label class="ai-user-tile' +
                            (isChecked ? ' selected' : '') +
                            '" style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:var(--radius-md);border:1px solid;cursor:pointer;transition:all 0.15s ease;user-select:none;' +
                            tileStyle +
                            '">' +
                            '<input type="checkbox" class="ai-source-user" value="' +
                            window.aiEscapeHtmlAttr(u.id || '') +
                            '"' +
                            (isChecked ? ' checked' : '') +
                            ' style="accent-color:var(--accent);width:16px;height:16px;flex-shrink:0;cursor:pointer">' +
                            '<div class="ai-user-tile-avatar" style="width:34px;height:34px;border-radius:50%;background:rgba(var(--accent-rgb),0.12);border:1px solid rgba(var(--accent-rgb),0.25);display:flex;align-items:center;justify-content:center;color:var(--accent-text);flex-shrink:0">' +
                            '<i data-lucide="' +
                            iconName +
                            '"></i>' +
                            '</div>' +
                            '<div style="display:flex;flex-direction:column;min-width:0;flex:1">' +
                            '<span style="font-weight:600;font-size:var(--fs-md);color:var(--text-primary);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                            window.escapeHtml(fullName) +
                            '</span>' +
                            '<div style="display:flex;align-items:center;gap:6px;margin-top:2px;font-size:var(--fs-xs);color:var(--text-muted)"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">@' +
                            window.escapeHtml(username) +
                            '</span>' +
                            roleBadge +
                            '</div>' +
                            '</div>' +
                            '</label>'
                        );
                    })
                    .join('');
                host.innerHTML =
                    '<section class="ai-training-users-section" aria-labelledby="ai-training-users-title">' +
                    '<h4 id="ai-training-users-title" class="ai-section-title ai-training-users-title"><i data-lucide="users"></i> Użytkownicy uwzględniani w uczeniu AI</h4>' +
                    '<p class="ai-training-users-help">Zaznaczone konta określają, czyje zapisane konfiguracje studni i reakcje na podpowiedzi AI są używane do treningu modelu oraz wykrywania wzorców. Niezaznaczone konta są pomijane.</p>' +
                    banner +
                    '<div class="ai-training-sources-list" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:10px;max-height:280px;overflow-y:auto;margin-top:10px;padding:2px">' +
                    (tiles || '<div class="card-note">Brak użytkowników do wyboru.</div>') +
                    '</div>' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;margin-bottom:8px;flex-wrap:wrap">' +
                    '<div class="ai-training-users-actions">' +
                    '<button type="button" id="ai-sources-select-all" class="btn btn-sm" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;font-size:var(--fs-xs);font-weight:600;cursor:pointer;border-radius:var(--radius-sm);background:rgba(var(--accent-rgb),0.16);border:1px solid var(--accent);color:var(--accent-text);transition:all 0.15s ease" title="Zaznacz wszystkich użytkowników"><i data-lucide="check-square" class="icon-xs"></i> Zaznacz wszystkich</button>' +
                    '<button type="button" id="ai-sources-select-none" class="btn btn-sm" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;font-size:var(--fs-xs);font-weight:600;cursor:pointer;border-radius:var(--radius-sm);background:rgba(var(--warn-rgb),0.12);border:1px solid var(--warn-border);color:var(--warn);transition:all 0.15s ease" title="Odznacz wszystkich (wyłącza zbieranie od wszystkich)"><i data-lucide="square" class="icon-xs"></i> Odznacz wszystkich</button>' +
                    '</div>' +
                    '<div class="ai-sources-hint" style="display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-xs);color:var(--text-secondary);background:var(--bg-subtle);padding:6px 12px;border-radius:var(--radius-sm);border:1px solid var(--border-color);margin-left:auto">' +
                    '<i data-lucide="check-circle-2" class="icon-xs" style="color:var(--success)"></i> <span style="font-weight:500">Zmiana zapisuje się automatycznie</span>' +
                    '</div>' +
                    '</div>' +
                    '</section>';
                if (typeof lucide !== 'undefined') {
                    lucide.createIcons({ root: host });
                }
                function updateTileState(cb) {
                    const tile = cb.closest('.ai-user-tile');
                    if (!tile) return;
                    if (cb.checked) {
                        tile.classList.add('selected');
                        tile.style.borderColor = 'var(--accent)';
                        tile.style.background = 'rgba(var(--accent-rgb),0.12)';
                        tile.style.boxShadow = '0 0 0 1px var(--accent)';
                    } else {
                        tile.classList.remove('selected');
                        tile.style.borderColor = 'var(--border-color)';
                        tile.style.background = 'var(--bg-card)';
                        tile.style.boxShadow = 'none';
                    }
                }
                let saveTimer = null;
                const save = function () {
                    if (saveTimer) clearTimeout(saveTimer);
                    saveTimer = setTimeout(function () {
                        const checked = Array.prototype.map.call(
                            host.querySelectorAll('.ai-source-user:checked'),
                            function (el) {
                                return el.value;
                            }
                        );
                        const p = window.fetchJson(getEndpoints().trainingUsers, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ userIds: checked })
                        });
                        if (!p) return;
                        p.then(function (result) {
                            if (result && !result.error) {
                                if (typeof window.showToast === 'function')
                                    window.showToast(
                                        'Źródła treningu: ' + checked.length + ' wybranych',
                                        'success'
                                    );
                                window.aiRenderTrainingSources(container);
                            } else if (typeof window.showToast === 'function') {
                                window.showToast('Błąd zapisu źródeł treningu', 'error');
                            }
                        }).catch(function () {
                            if (typeof window.showToast === 'function')
                                window.showToast('Błąd zapisu źródeł treningu', 'error');
                        });
                    }, 600);
                };
                host.querySelectorAll('.ai-source-user').forEach(function (cb) {
                    cb.addEventListener('change', function () {
                        updateTileState(cb);
                        save();
                    });
                });
                const allBtn = host.querySelector('#ai-sources-select-all');
                const noneBtn = host.querySelector('#ai-sources-select-none');
                if (allBtn) {
                    allBtn.addEventListener('click', function () {
                        host.querySelectorAll('.ai-source-user').forEach(function (cb) {
                            cb.checked = true;
                            updateTileState(cb);
                        });
                        save();
                    });
                }
                if (noneBtn) {
                    noneBtn.addEventListener('click', function () {
                        host.querySelectorAll('.ai-source-user').forEach(function (cb) {
                            cb.checked = false;
                            updateTileState(cb);
                        });
                        save();
                    });
                }
            })
            .catch(function () {
                host.innerHTML = window.aiApiErrorHtml('server');
            });
    }
    window.aiRenderTrainingSources = renderTrainingSources;

    function renderTrainingRuns(container) {
        const host = container.querySelector('.ai-training-runs-host');
        if (!host) return;
        host.innerHTML = window.aiLoadingHtml();
        const p = window.fetchJson(getEndpoints().trainingRuns);
        if (!p) {
            host.innerHTML = window.aiApiErrorHtml('server');
            return;
        }
        p.then(function (data) {
            if (!data || data.error) {
                host.innerHTML = window.aiApiErrorHtml(data && data.error ? data.error : 'server');
                return;
            }
            const runs = data.runs || [];
            if (!runs.length) {
                host.innerHTML =
                    '<div class="ai-model-empty">Brak zapisanych przebiegów treningu.</div>';
                return;
            }
            const rows = runs
                .map(function (r) {
                    const statusLabel =
                        r.status === 'FAILED_INTERRUPTED'
                            ? 'Przerwane po restarcie'
                            : r.status || '—';
                    const statusCls =
                        r.status === 'SUCCESS'
                            ? 'class="fs-xl-success-bold"'
                            : r.status === 'RUNNING'
                              ? 'style="color:var(--warn);font-weight: var(--fw-bold)"'
                              : r.status === 'SKIPPED'
                                ? 'class="text-muted"'
                                : 'class="fs-xl-danger-bold"';
                    const range =
                        r.datasetStartAt && r.datasetEndAt
                            ? r.datasetStartAt.slice(0, 10) + ' → ' + r.datasetEndAt.slice(0, 10)
                            : '—';
                    const fp = r.datasetFingerprint ? r.datasetFingerprint.slice(0, 8) : '—';
                    return (
                        '<tr>' +
                        '<td style="white-space:nowrap;color:var(--text-muted);font-size: var(--fs-base)">' +
                        window.escapeHtml((r.startedAt || '').slice(0, 16)) +
                        '</td>' +
                        '<td ' +
                        statusCls +
                        '>' +
                        window.escapeHtml(statusLabel) +
                        '</td>' +
                        '<td>' +
                        (r.datasetSize || 0) +
                        ' (' +
                        (r.trainSize || 0) +
                        '/' +
                        (r.validationSize || 0) +
                        '/' +
                        (r.testSize || 0) +
                        ')</td>' +
                        '<td>' +
                        window.escapeHtml(r.candidateModelVersion || '—') +
                        '</td>' +
                        '<td>' +
                        (r.deployed ? 'Tak' : '—') +
                        '</td>' +
                        '<td>' +
                        window.escapeHtml(range) +
                        '</td>' +
                        '<td style="font-family:monospace;font-size: var(--fs-base);color:var(--text-muted)">' +
                        window.escapeHtml(fp) +
                        '</td>' +
                        '</tr>'
                    );
                })
                .join('');
            host.innerHTML =
                '<div class="ai-section-title"><i data-lucide="history"></i> Przebiegi treningu (ostatnie 20)</div>' +
                '<div class="ai-table-wrap">' +
                '<table class="ai-table">' +
                '<thead><tr>' +
                '<th scope="col" title="Data rozpoczęcia przebiegu">Start</th>' +
                '<th scope="col" title="Status przebiegu (w tym przerwanie przy restarcie)">Status</th>' +
                '<th scope="col" title="Rozmiar zbioru: dataset (train/validation/test)">Zbiór</th>' +
                '<th scope="col" title="Wersja modelu wyprodukowanego przez przebieg">Model</th>' +
                '<th scope="col" title="Czy model został wdrożony do produkcji">Wdrożony</th>' +
                '<th scope="col" title="Zakres czasowy zbioru treningowego">Zakres datasetu</th>' +
                '<th scope="col" title="Skrót fingerprintu zbioru (SHA-256, 8 znaków)">Fingerprint</th>' +
                '</tr></thead><tbody>' +
                rows +
                '</tbody></table></div>';
            if (typeof lucide !== 'undefined') {
                lucide.createIcons({ root: host });
            }
        }).catch(function () {
            host.innerHTML = window.aiApiErrorHtml('server');
        });
    }
    window.aiRenderTrainingRuns = renderTrainingRuns;

    function formatGroupMetric(value) {
        return value == null || !Number.isFinite(Number(value))
            ? 'N/A — niewystarczające dane'
            : (Number(value) * 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 }) + '%';
    }

    function formatGroupCount(value) {
        return Number.isSafeInteger(Number(value)) && Number(value) >= 0
            ? new Intl.NumberFormat('pl-PL').format(Number(value))
            : '—';
    }

    function formatGroupNumber(value) {
        return value == null || !Number.isFinite(Number(value))
            ? 'N/A — niewystarczające dane'
            : Number(value).toLocaleString('pl-PL', { maximumFractionDigits: 4 });
    }

    function technologyGroupColor(group) {
        if (group.kind === 'tangent') return 'ai-tech-group--tangent';
        const diameter = Number(group.nominalDn);
        return [1000, 1200, 1500, 2000, 2500].indexOf(diameter) >= 0
            ? 'ai-tech-group--dn-' + diameter
            : 'ai-tech-group--default';
    }

    function renderTechnologyGroupTelemetry(stats, selectedGroupKey) {
        const groups = stats && Array.isArray(stats.groups) ? stats.groups : [];
        const visibleGroups = selectedGroupKey
            ? groups.filter(function (group) {
                  return group.key === selectedGroupKey;
              })
            : groups;
        if (!stats) return '';
        if (visibleGroups.length === 0) {
            return (
                '<section class="ai-technology-groups-section" aria-label="Statystyki logów telemetrii według grupy"><h5 class="ai-technology-groups-subtitle">Telemetria w okresie</h5>' +
                '<div class="ai-model-empty" role="status">Brak logów telemetrii w wybranym okresie dla tej grupy.</div></section>'
            );
        }
        const rows = visibleGroups
            .map(function (group) {
                const decisions = group.linkedDecisionEvents || {};
                return (
                    '<tr class="' +
                    technologyGroupColor(group) +
                    '">' +
                    '<th scope="row">' +
                    window.escapeHtml(group.label || group.key) +
                    '</th>' +
                    '<td>' +
                    formatGroupCount(group.telemetryLogs) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.uniqueWells) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.uniqueOffers) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.snapshotConfigurations) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.aiSuggestLogs) +
                    '</td>' +
                    '<td>' +
                    [group.acceptedLogs, group.rejectedLogs, group.modifiedLogs]
                        .map(formatGroupCount)
                        .join(' / ') +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.linkedTelemetryEvents) +
                    '</td>' +
                    '<td>' +
                    [decisions.accepted, decisions.rejected, decisions.modified]
                        .map(formatGroupCount)
                        .join(' / ') +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(group.structurallyTrainingEligibleLogs) +
                    '</td>' +
                    '<td>' +
                    [
                        group.missingDn,
                        group.missingWellType,
                        group.missingFeatureSnapshot,
                        group.missingComponents
                    ]
                        .map(formatGroupCount)
                        .join(' / ') +
                    '</td>' +
                    '<td>' +
                    window.escapeHtml(group.firstSampleAt || 'N/A') +
                    ' / ' +
                    window.escapeHtml(group.lastSampleAt || 'N/A') +
                    '</td>' +
                    '</tr>'
                );
            })
            .join('');
        const range = stats.period
            ? window.escapeHtml(stats.period.from) + ' – ' + window.escapeHtml(stats.period.to)
            : 'N/A';
        return (
            '<section class="ai-technology-groups-section" aria-label="Statystyki logów telemetrii według grupy">' +
            '<h5 class="ai-technology-groups-subtitle">Telemetria w okresie</h5>' +
            '<p class="ai-technology-groups-provenance" role="note">' +
            'Źródło: zapisane logi telemetrii, ' +
            range +
            '. To liczba rekordów, nie wszystkich wywołań solvera ani rekomendacji modelu. ' +
            'AI_SUGGEST oznacza źródło logu; wersja modelu nie jest zapisana, więc filtr modelu dotyczy tylko runów treningowych. ' +
            'Akceptacja użytkownika nie jest Accuracy. Flagi decyzji i zdarzenia label są osobnymi licznikami; niepowiązane zdarzenia: ' +
            formatGroupCount(stats.unattributedTelemetryEvents) +
            '. Kwalifikowalność jest strukturalna i nie potwierdza historycznej allowlisty.' +
            '</p><div class="ai-table-wrap ai-technology-groups-table-wrap"><table class="ai-table ai-technology-groups-table--telemetry"><thead><tr>' +
            '<th scope="col">Grupa</th><th scope="col">Logi</th><th scope="col">Studnie</th><th scope="col">Oferty</th>' +
            '<th scope="col">Unikalne snapshoty</th><th scope="col">Logi AI_SUGGEST</th>' +
            '<th scope="col" title="Flagi zapisane na rekordach: zaakceptowany / odrzucony / zmodyfikowany">Flagi A/O/M</th>' +
            '<th scope="col">Zdarzenia powiązane</th>' +
            '<th scope="col" title="Powiązane zdarzenia label_accept / label_reject / label_modify">Zdarzenia A/O/M</th>' +
            '<th scope="col" title="Strukturalna kompletność logu; nie historyczna zgoda użytkownika">Kandydaci strukturalni</th>' +
            '<th scope="col" title="Brakujące: DN / typ / feature snapshot / komponenty">Braki DN/typ/cechy/komp.</th>' +
            '<th scope="col">Pierwszy / ostatni log</th></tr></thead><tbody>' +
            rows +
            '</tbody></table></div></section>'
        );
    }

    function renderTechnologyGroupHistory(runs, selectedGroupKey) {
        const visibleRuns = selectedGroupKey ? runs : runs.slice(0, 10);
        const rows = [];
        visibleRuns.forEach(function (run) {
            const groups = run.groups && Array.isArray(run.groups.groups) ? run.groups.groups : [];
            groups
                .filter(function (group) {
                    return !selectedGroupKey || group.key === selectedGroupKey;
                })
                .forEach(function (group) {
                    const metrics = group.testMetrics || {};
                    rows.push(
                        '<tr class="' +
                            technologyGroupColor(group) +
                            '">' +
                            '<td>' +
                            window.escapeHtml(run.startedAt || 'N/A') +
                            '</td>' +
                            '<td>' +
                            window.escapeHtml(run.modelVersion || 'N/A') +
                            '</td>' +
                            '<th scope="row">' +
                            window.escapeHtml(group.label || group.key) +
                            '</th>' +
                            '<td>' +
                            formatGroupCount(metrics.sampleSize) +
                            '</td>' +
                            '<td>' +
                            formatGroupCount(metrics.positive) +
                            ' / ' +
                            formatGroupCount(metrics.negative) +
                            '</td>' +
                            '<td>' +
                            formatGroupMetric(metrics.rocAuc) +
                            '</td>' +
                            '<td>' +
                            formatGroupMetric(metrics.f1) +
                            '</td>' +
                            '</tr>'
                    );
                });
        });
        if (rows.length === 0) return '';
        return (
            '<section class="ai-technology-groups-section" aria-label="Historia metryk grup technologicznych"><h5 class="ai-technology-groups-subtitle">Historia holdoutu per grupa</h5>' +
            '<div class="ai-table-wrap ai-technology-groups-table-wrap"><table class="ai-table ai-technology-groups-table--history"><thead><tr>' +
            '<th scope="col">Run</th><th scope="col">Model</th><th scope="col">Grupa</th>' +
            '<th scope="col">Test n</th><th scope="col">Klasy + / −</th><th scope="col">ROC-AUC</th><th scope="col">F1</th>' +
            '</tr></thead><tbody>' +
            rows.join('') +
            '</tbody></table></div></section>'
        );
    }

    function renderTechnologyGroupRun(host, run, selectedGroupKey, runs, telemetryStats) {
        const allGroups =
            run && run.groups && Array.isArray(run.groups.groups) ? run.groups.groups : [];
        const groups = selectedGroupKey
            ? allGroups.filter(function (group) {
                  return group.key === selectedGroupKey;
              })
            : allGroups;
        const rows = groups
            .map(function (group) {
                const total = ['train', 'validation', 'test'].reduce(function (sum, split) {
                    return sum + Number((group.samples && group.samples[split]) || 0);
                }, 0);
                const train = Number((group.samples && group.samples.train) || 0);
                const validation = Number((group.samples && group.samples.validation) || 0);
                const test = Number((group.samples && group.samples.test) || 0);
                const wells = ['train', 'validation', 'test']
                    .map(function (split) {
                        return formatGroupCount(
                            Number((group.uniqueWells && group.uniqueWells[split]) || 0)
                        );
                    })
                    .join(' / ');
                const offers = ['train', 'validation', 'test']
                    .map(function (split) {
                        return formatGroupCount(
                            Number((group.uniqueOffers && group.uniqueOffers[split]) || 0)
                        );
                    })
                    .join(' / ');
                const testClasses = (group.classes && group.classes.test) || {};
                const metrics = group.testMetrics || {};
                const quality =
                    metrics.status === 'available'
                        ? 'Wynik obserwacyjny'
                        : 'N/A — niewystarczające dane';
                const readiness =
                    metrics.sampleSize === 0
                        ? 'Brak próbek w holdoucie'
                        : metrics.positive === 0 || metrics.negative === 0
                          ? 'W holdoucie jest jedna klasa'
                          : 'Obie klasy w holdoucie; próg liczebności nieustalony';
                return (
                    '<tr class="' +
                    technologyGroupColor(group) +
                    '">' +
                    '<th scope="row">' +
                    window.escapeHtml(group.label || 'Grupa nieznana') +
                    '</th>' +
                    '<td>' +
                    formatGroupCount(total) +
                    '</td>' +
                    '<td>' +
                    wells +
                    '</td>' +
                    '<td>' +
                    offers +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(train) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(validation) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(test) +
                    '</td>' +
                    '<td>' +
                    formatGroupCount(testClasses.positive) +
                    ' / ' +
                    formatGroupCount(testClasses.negative) +
                    '</td>' +
                    '<td>' +
                    formatGroupMetric(metrics.rocAuc) +
                    '</td>' +
                    '<td>' +
                    formatGroupMetric(metrics.f1) +
                    '</td>' +
                    '<td>' +
                    window.escapeHtml(quality) +
                    '</td>' +
                    '<td>' +
                    window.escapeHtml(readiness) +
                    '</td>' +
                    '<td>N/A — brak baseline per grupa</td>' +
                    '</tr>'
                );
            })
            .join('');
        const model = window.escapeHtml((run && run.modelVersion) || 'brak wersji');
        const startedAt = window.escapeHtml((run && run.startedAt) || '');
        const fingerprint = window.escapeHtml((run && run.datasetFingerprint) || 'brak');
        const period =
            run && run.evaluationPeriod && run.evaluationPeriod.from && run.evaluationPeriod.to
                ? window.escapeHtml(run.evaluationPeriod.from) +
                  ' – ' +
                  window.escapeHtml(run.evaluationPeriod.to)
                : 'N/A';
        const selected = selectedGroupKey && groups.length ? groups[0] : null;
        const selectedMetrics = (selected && selected.testMetrics) || {};
        const selectedClasses = (selected && selected.classes) || {};
        const matrix = selectedMetrics.confusion;
        const excluded = (run && run.groups && run.groups.excluded) || {};
        const excludedText =
            'Wykluczenia całego runu: brak czasu etykiety ' +
            formatGroupCount(excluded.missingLabelTime) +
            ', brak tożsamości ' +
            formatGroupCount(excluded.invalidGroupIdentity) +
            ', purged próbek/grup ' +
            formatGroupCount(excluded.purgedSamples) +
            '/' +
            formatGroupCount(excluded.purgedGroups) +
            '.';
        const detailHtml = selected
            ? '<details class="ai-technology-groups-detail"><summary>Szczegóły: ' +
              window.escapeHtml(selected.label) +
              '</summary><dl>' +
              '<dt>Zakres ewaluacji</dt><dd>test holdout · ' +
              formatGroupCount(selectedMetrics.sampleSize) +
              ' próbek</dd>' +
              '<dt>Klasy testowe</dt><dd>pozytywne ' +
              formatGroupCount(selectedMetrics.positive) +
              ' / negatywne ' +
              formatGroupCount(selectedMetrics.negative) +
              '</dd>' +
              '<dt>Klasy train / validation</dt><dd>' +
              ['train', 'validation']
                  .map(function (split) {
                      const splitClasses = selectedClasses[split] || {};
                      return (
                          split +
                          ': +' +
                          formatGroupCount(splitClasses.positive) +
                          ' / −' +
                          formatGroupCount(splitClasses.negative)
                      );
                  })
                  .join(' · ') +
              '</dd>' +
              '<dt>PR-AUC</dt><dd>' +
              formatGroupMetric(selectedMetrics.prAuc) +
              '</dd>' +
              '<dt>Log Loss</dt><dd>' +
              formatGroupNumber(selectedMetrics.logLoss) +
              '</dd>' +
              '<dt>Brier Score</dt><dd>' +
              formatGroupNumber(selectedMetrics.brierScore) +
              '</dd>' +
              '<dt>ECE</dt><dd>' +
              formatGroupMetric(selectedMetrics.ece) +
              '</dd>' +
              '<dt>Macierz pomyłek (TP/FP/FN/TN)</dt><dd>' +
              (matrix
                  ? [matrix.tp, matrix.fp, matrix.fn, matrix.tn].map(formatGroupCount).join(' / ')
                  : 'N/A — niewystarczające dane') +
              '</dd>' +
              '<dt>Udział próbek w zbiorze</dt><dd>' +
              formatGroupMetric(selected.shareOfDataset) +
              '</dd>' +
              '<dt>Wykluczenia grupy (brak czasu / tożsamości / purged)</dt><dd>' +
              [
                  selected.excluded && selected.excluded.missingLabelTime,
                  selected.excluded && selected.excluded.invalidGroupIdentity,
                  selected.excluded && selected.excluded.purgedSamples
              ]
                  .map(formatGroupCount)
                  .join(' / ') +
              '</dd>' +
              '<dt>Pierwsza / ostatnia próbka</dt><dd>' +
              window.escapeHtml(selected.firstSampleAt || 'N/A') +
              ' / ' +
              window.escapeHtml(selected.lastSampleAt || 'N/A') +
              '</dd>' +
              '<dt>Efektywna suma wag train</dt><dd>' +
              formatGroupNumber(selected.effectiveWeight && selected.effectiveWeight.train) +
              '</dd>' +
              '</dl></details>'
            : '';
        const runHtml = !run
            ? '<div class="ai-model-empty" role="status">Brak przebiegów treningu w wybranym okresie.</div>'
            : run.groups && groups.length > 0
              ? '<section class="ai-technology-groups-section" aria-label="Diagnostyka przebiegu treningu"><h5 class="ai-technology-groups-subtitle">Diagnostyka przebiegu</h5>' +
                '<p class="ai-technology-groups-provenance" role="note">Wspólny model · wersja ' +
                model +
                ' · run ' +
                startedAt +
                ' · okres ewaluacji ' +
                period +
                ' · test niezależny od treningu · dataset ' +
                fingerprint +
                '. Metryki jakości są obserwacyjne; brak grupowego baseline driftu. ' +
                window.escapeHtml(excludedText) +
                '</p>' +
                '<div class="ai-table-wrap ai-technology-groups-table-wrap"><table class="ai-table ai-technology-groups-table--training"><thead><tr>' +
                '<th scope="col">Grupa</th><th scope="col">Próbki</th><th scope="col">Studnie Train/Walidacja/Test</th><th scope="col">Oferty Train/Walidacja/Test</th>' +
                '<th scope="col">Train</th><th scope="col">Validation</th><th scope="col">Test</th><th scope="col">Test + / −</th>' +
                '<th scope="col" title="ROC-AUC na niezależnym zbiorze testowym; N/A jeśli brakuje jednej z klas">AUC</th>' +
                '<th scope="col" title="F1 przy progu 0,5 na niezależnym zbiorze testowym">F1</th><th scope="col">Status jakości</th>' +
                '<th scope="col" title="Sygnał opisuje obecność klas w holdoucie, nie potwierdzenie jakości ani minimalną liczebność">Dane do metryk</th>' +
                '<th scope="col">Drift</th></tr></thead><tbody>' +
                rows +
                '</tbody></table></div>' +
                detailHtml +
                '</section>'
              : '<div class="ai-model-empty" role="status">' +
                (selectedGroupKey
                    ? 'Brak diagnostyki tej grupy w wybranym przebiegu.'
                    : 'Brak diagnostyki grup dla tego przebiegu; starsze runy nie zapisywały tych danych.') +
                '</div>';
        host.innerHTML =
            renderTechnologyGroupTelemetry(telemetryStats, selectedGroupKey) +
            runHtml +
            renderTechnologyGroupHistory(runs, selectedGroupKey);
    }

    function renderTechnologyGroups(container) {
        const host = container.querySelector('.ai-technology-groups-host');
        if (!host) return;
        host.innerHTML =
            '<section class="ai-technology-groups" aria-labelledby="ai-technology-groups-title">' +
            '<h4 class="ai-section-title" id="ai-technology-groups-title"><i data-lucide="bar-chart-3" aria-hidden="true"></i> Statystyki AI/ML według średnic i grup technologicznych</h4>' +
            '<form class="ai-technology-groups-filters">' +
            '<label>Od <input class="form-input form-input-sm" type="date" name="from"></label>' +
            '<label>Do <input class="form-input form-input-sm" type="date" name="to"></label>' +
            '<label>Wersja modelu <input class="form-input form-input-sm" type="text" name="modelVersion" maxlength="100"></label>' +
            '<button class="ai-btn" type="submit">Filtruj</button></form>' +
            '<div class="ai-technology-groups-limit-note" role="status"></div>' +
            '<div class="ai-technology-groups-selectors"><label class="ai-technology-groups-run-label">Przebieg treningu <select class="form-select" name="run" aria-label="Wybierz przebieg treningu"></select></label>' +
            '<label class="ai-technology-groups-run-label">Grupa technologiczna <select class="form-select" name="group" aria-label="Wybierz grupę technologiczną"><option value="">Wszystkie grupy</option></select></label></div>' +
            '<div class="ai-technology-groups-result" role="status" aria-live="polite">Ładowanie statystyk…</div></section>';

        if (typeof lucide !== 'undefined') {
            lucide.createIcons({ root: host });
        }

        const form = host.querySelector('.ai-technology-groups-filters');
        const result = host.querySelector('.ai-technology-groups-result');
        const limitNote = host.querySelector('.ai-technology-groups-limit-note');
        const runSelect = host.querySelector('[name="run"]');
        const groupSelect = host.querySelector('[name="group"]');
        if (!form || !result || !runSelect || !groupSelect || !limitNote) return;

        let runs = [];
        let telemetryStats = null;
        const renderSelectedRun = function () {
            const selected = runs.find(function (run) {
                return run.runId === runSelect.value;
            });
            renderTechnologyGroupRun(
                result,
                selected || null,
                groupSelect.value,
                runs,
                telemetryStats
            );
        };
        runSelect.addEventListener('change', function () {
            renderSelectedRun();
        });
        groupSelect.addEventListener('change', function () {
            renderSelectedRun();
        });
        const load = function () {
            result.innerHTML =
                '<div class="ai-ml-loading" role="status">Ładowanie statystyk grup…</div>';
            const params = [];
            const from = form.elements.from.value;
            const to = form.elements.to.value;
            const modelVersion = form.elements.modelVersion.value.trim();
            if (from)
                params.push(
                    'from=' + encodeURIComponent(new Date(from + 'T00:00:00').toISOString())
                );
            if (to)
                params.push(
                    'to=' + encodeURIComponent(new Date(to + 'T23:59:59.999').toISOString())
                );
            if (modelVersion) params.push('modelVersion=' + encodeURIComponent(modelVersion));
            const endpoint = getEndpoints().technologyGroupStats;
            const request =
                endpoint &&
                window.fetchJson(endpoint + (params.length ? '?' + params.join('&') : ''));
            if (!request) {
                result.innerHTML = window.aiApiErrorHtml('unavailable');
                return;
            }
            request
                .then(function (data) {
                    if (!data || data.error) {
                        result.innerHTML = window.aiApiErrorHtml(
                            data && data.error ? data.error : 'server'
                        );
                        return;
                    }
                    runs = Array.isArray(data.runs) ? data.runs : [];
                    telemetryStats = data.telemetryStats || null;
                    limitNote.textContent = data.truncated
                        ? 'Pokazano najnowsze 100 przebiegów. Zawęź okres lub wersję modelu, aby zobaczyć starsze.'
                        : '';
                    const groupOptions = new Map();
                    (telemetryStats && Array.isArray(telemetryStats.groups)
                        ? telemetryStats.groups
                        : []
                    ).forEach(function (group) {
                        groupOptions.set(group.key, group);
                    });
                    runs.forEach(function (run) {
                        const groups =
                            run.groups && Array.isArray(run.groups.groups) ? run.groups.groups : [];
                        groups.forEach(function (group) {
                            groupOptions.set(group.key, group);
                        });
                    });
                    groupSelect.innerHTML =
                        '<option value="">Wszystkie grupy</option>' +
                        Array.from(groupOptions.values())
                            .map(function (group) {
                                return (
                                    '<option value="' +
                                    window.aiEscapeHtmlAttr(group.key) +
                                    '">' +
                                    window.escapeHtml(group.label || group.key) +
                                    '</option>'
                                );
                            })
                            .join('');
                    runSelect.innerHTML = runs
                        .map(function (run, index) {
                            const label =
                                (run.startedAt || '—') + ' · ' + (run.modelVersion || 'bez modelu');
                            return (
                                '<option value="' +
                                window.aiEscapeHtmlAttr(run.runId) +
                                '"' +
                                (index === 0 ? ' selected' : '') +
                                '>' +
                                window.escapeHtml(label) +
                                '</option>'
                            );
                        })
                        .join('');
                    renderSelectedRun();
                })
                .catch(function () {
                    result.innerHTML = window.aiApiErrorHtml('server');
                });
        };
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            load();
        });
        load();
    }
    window.aiRenderTechnologyGroups = renderTechnologyGroups;

    function renderDrift(container) {
        const host = container.querySelector('.ai-drift-host');
        if (!host) return;
        host.innerHTML = window.aiLoadingHtml();
        const p = window.fetchJson(getEndpoints().drift);
        if (!p) {
            host.innerHTML = window.aiApiErrorHtml('server');
            return;
        }
        p.then(function (data) {
            if (!data || data.error) {
                host.innerHTML = window.aiApiErrorHtml(data && data.error ? data.error : 'server');
                return;
            }
            const psiBadge = function (psi) {
                if (psi == null || !Number.isFinite(Number(psi))) {
                    return '<span class="text-muted">brak danych</span>';
                }
                const v = Number(psi);
                const color =
                    v < 0.1
                        ? 'var(--success-hover)'
                        : v < 0.25
                          ? 'var(--warn)'
                          : 'var(--danger-hover)';
                return (
                    '<span style="color:' +
                    color +
                    ';font-weight: var(--fw-bold)">' +
                    v.toFixed(4) +
                    '</span>'
                );
            };
            const featureRows = (data.feature || [])
                .slice(0, 5)
                .map(function (f, i) {
                    return (
                        '<tr>' +
                        '<td>' +
                        (i + 1) +
                        '</td>' +
                        '<td style="font-family:monospace;font-size: var(--fs-base)">' +
                        window.escapeHtml(f.feature || '—') +
                        '</td>' +
                        '<td>' +
                        psiBadge(f.psi) +
                        '</td>' +
                        '</tr>'
                    );
                })
                .join('');
            let labelHtml = '';
            const lab = data.label || {};
            if (lab.currentPositiveRate != null || lab.trainingPositiveRate != null) {
                const delta = lab.delta;
                const deltaCls =
                    delta == null
                        ? 'var(--text-muted)'
                        : Math.abs(delta) < 0.05
                          ? 'var(--success-hover)'
                          : 'var(--warn)';
                const trainingTxt =
                    lab.trainingPositiveRate != null
                        ? Number(lab.trainingPositiveRate).toFixed(4)
                        : 'brak baseline (uruchom trening)';
                labelHtml =
                    '<div class="ai-drift-label">' +
                    '<span><strong>Label drift:</strong> bieżący ' +
                    (lab.currentPositiveRate != null
                        ? Number(lab.currentPositiveRate).toFixed(4)
                        : '—') +
                    ' vs treningowy ' +
                    window.escapeHtml(trainingTxt) +
                    '</span>' +
                    '<span style="color:' +
                    deltaCls +
                    ';font-weight: var(--fw-bold)">Δ ' +
                    (delta != null ? (delta >= 0 ? '+' : '') + Number(delta).toFixed(4) : '—') +
                    '</span></div>';
            } else {
                labelHtml =
                    '<div class="ai-drift-label"><span><strong>Label drift:</strong> brak danych do oceny — uruchom trening ML</span><span class="text-muted">Δ —</span></div>';
            }
            let shadowHtml = '';
            const sh = data.shadow || {};
            if (sh.candidateVersion && sh.reason) {
                const shadowReason =
                    {
                        allowlist_scope_changed:
                            'zakres użytkowników różni się od zakresu trenowania',
                        legacy_training_lineage: 'brak zapisanego zakresu trenowania kandydata',
                        no_matching_training_run: 'brak treningu przypisanego do kandydata',
                        insufficient_post_training_samples: 'za mało nowych próbek po treningu',
                        missing_training_completion_time: 'brak czasu zakończenia treningu'
                    }[sh.reason] || 'nie można potwierdzić zgodności danych';
                shadowHtml =
                    '<div class="ai-drift-label"><span><strong>Shadow (A/B):</strong> wynik niedostępny — ' +
                    shadowReason +
                    '.</span></div>';
            } else if (sh.candidateVersion) {
                shadowHtml =
                    '<div class="ai-drift-label">' +
                    '<span><strong>Shadow (A/B):</strong> kandydat ' +
                    window.escapeHtml(sh.candidateVersion || '—') +
                    ' AUC ' +
                    (sh.shadowAuc != null ? Number(sh.shadowAuc).toFixed(4) : '—') +
                    ' vs produkcja ' +
                    window.escapeHtml(sh.productionVersion || '—') +
                    ' AUC ' +
                    (sh.productionAuc != null ? Number(sh.productionAuc).toFixed(4) : '—') +
                    ' (' +
                    (sh.samples || 0) +
                    ' wspólnych próbek)</span></div>';
            }
            const pred = data.prediction || {};
            const predSamplesTxt =
                pred.currentSamples != null && pred.baselineSamples != null
                    ? pred.currentSamples + ' / ' + pred.baselineSamples + ' próbek'
                    : pred.currentSamples || pred.baselineSamples
                      ? (pred.currentSamples || 0) +
                        ' próbek (baseline ' +
                        (pred.baselineSamples || 0) +
                        ')'
                      : 'brak próbek — min. 20 score';
            const predictionDriftNote =
                pred.reliability === 'VERIFIED'
                    ? 'Zweryfikowane próbki serwera dla modelu ' +
                      window.escapeHtml(pred.modelVersion || '—') +
                      '; porównanie obejmuje wyłącznie tę wersję.'
                    : pred.reason === 'active_model_unavailable'
                      ? 'Metryka niedostępna: brak aktywnego modelu.'
                      : pred.reason === 'insufficient_verified_samples'
                        ? 'Metryka niedostępna: potrzeba co najmniej 20 zweryfikowanych próbek tej wersji modelu.'
                        : 'Metryka niedostępna: nie można potwierdzić pochodzenia próbek.';
            const predCard =
                '<div class="ai-drift-card"><strong>Prediction drift</strong><br>' +
                psiBadge(pred.psi != null ? pred.psi : null) +
                '<div class="fs-sm-muted-2px">PSI rozkładu score</div>' +
                '<div class="fs-sm-muted-2px--compact">' +
                window.escapeHtml(predSamplesTxt) +
                '</div><div class="ai-drift-provenance">' +
                predictionDriftNote +
                '</div></div>';
            const featureCount = Array.isArray(data.feature) ? data.feature.length : 0;
            const trainingScope = data.trainingScope || {};
            const scopeUnavailable = trainingScope.status === 'UNAVAILABLE';
            const scopeReason =
                {
                    allowlist_scope_changed:
                        'Zakres użytkowników różni się od zakresu użytego przy trenowaniu',
                    legacy_training_lineage:
                        'Trening modelu nie zawiera zapisanego zakresu użytkowników',
                    no_matching_training_run:
                        'Brak udanego treningu przypisanego do aktywnego modelu',
                    no_production_model: 'Brak aktywnego modelu produkcyjnego',
                    allowlist_unconfigured:
                        'Lista użytkowników treningowych nie jest skonfigurowana',
                    allowlist_invalid: 'Lista użytkowników treningowych jest nieprawidłowa',
                    allowlist_unavailable: 'Nie można odczytać listy użytkowników treningowych',
                    invalid_training_lineage: 'Zapis pochodzenia treningu jest uszkodzony',
                    invalid_training_scope_fingerprint: 'Zapis zakresu treningu jest nieprawidłowy',
                    missing_training_completion_time:
                        'Brak czasu zakończenia treningu, więc nie da się wybrać nowych próbek po treningu'
                }[trainingScope.reason] ||
                'Nie można potwierdzić zgodności danych z aktywnym modelem';
            const modelLabel = trainingScope.modelVersion
                ? ' modelu ' + window.escapeHtml(trainingScope.modelVersion)
                : '';
            if (
                scopeUnavailable &&
                lab.currentPositiveRate == null &&
                lab.trainingPositiveRate == null
            ) {
                labelHtml =
                    '<div class="ai-drift-label"><span><strong>Label drift:</strong> niedostępny dla tego modelu (szczegóły powyżej).</span><span class="text-muted">Δ —</span></div>';
            }
            const featureCard =
                '<div class="ai-drift-card"><strong>Feature drift</strong><br>' +
                '<span style="font-size:var(--fs-xl);font-weight:var(--fw-bold);color:' +
                (featureCount ? 'var(--accent)' : 'var(--text-muted)') +
                '">' +
                (featureCount ? featureCount + ' cech' : 'brak danych') +
                '</span>' +
                '<div class="fs-sm-muted-2px">top-5 cech wg PSI</div></div>';
            const featureBlock = featureRows
                ? '<div class="ai-table-wrap"><table class="ai-table"><thead><tr><th scope="col">#</th><th scope="col">Cecha</th><th scope="col">PSI</th></tr></thead><tbody>' +
                  featureRows +
                  '</tbody></table></div>'
                : scopeUnavailable
                  ? '<div class="card-note">Drift cech: niedostępny dla tego modelu.</div>'
                  : '<div class="card-note">Brak danych do oceny driftu cech — baseline zapisywany jest przy treningu ML. Uruchom trening, aby ustalić rozkłady referencyjne.</div>';
            host.innerHTML =
                '<div class="ai-section-title"><i data-lucide="waves"></i> Drift modelu</div>' +
                (scopeUnavailable
                    ? '<div class="card-note" role="status">Drift cech i etykiet jest niedostępny — ' +
                      scopeReason +
                      modelLabel +
                      '.</div>'
                    : '') +
                '<div class="ai-drift-grid">' +
                predCard +
                featureCard +
                '</div>' +
                featureBlock +
                labelHtml +
                shadowHtml;
            if (typeof lucide !== 'undefined') {
                lucide.createIcons({ root: host });
            }
        }).catch(function () {
            host.innerHTML = window.aiApiErrorHtml('server');
        });
    }
    window.aiRenderDrift = renderDrift;

    function renderFeatureImportance(container) {
        container.innerHTML = window.aiLoadingHtml();
        const statusRequest = window.fetchJson(getEndpoints().mlStatus);
        if (!statusRequest) {
            container.innerHTML = window.aiApiErrorHtml('server');
            return;
        }
        statusRequest
            .then(function (status) {
                if (!status || status.error) {
                    container.innerHTML = window.aiApiErrorHtml(status?.error || 'server');
                    return;
                }
                if (!status.mlOnline) {
                    container.innerHTML =
                        '<div class="card-note">Brak aktywnego modelu — uruchom trening ML, aby zobaczyć ważność cech.</div>';
                    return;
                }
                if (!status.modelTrained) {
                    container.innerHTML =
                        '<div class="card-note">Model nie jest wytrenowany — ważność cech będzie dostępna po udanym treningu.</div>';
                    return;
                }
                renderActiveFeatureImportance(container);
            })
            .catch(function () {
                container.innerHTML = window.aiApiErrorHtml('server');
            });
    }

    function renderActiveFeatureImportance(container) {
        const p = window.fetchJson(getEndpoints().featureImportance);
        if (!p) {
            container.innerHTML = window.aiApiErrorHtml('server');
            return;
        }
        p.then(function (data) {
            if (!data) {
                container.innerHTML = window.aiApiErrorHtml('server');
                return;
            }
            if (data.error) {
                if (data.error === 'forbidden' || data.error === 'server') {
                    container.innerHTML = window.aiApiErrorHtml(data.error);
                    return;
                }
                if (data.error === 'unavailable') {
                    container.innerHTML =
                        '<div class="card-note">Brak aktywnego modelu — uruchom trening ML, aby zobaczyć ważność cech.</div>';
                    return;
                }
                if (data.error === 'model_untrained') {
                    container.innerHTML =
                        '<div class="card-note">Model nie jest wytrenowany — ważność cech będzie dostępna po udanym treningu.</div>';
                    return;
                }
                container.innerHTML = window.aiApiErrorHtml(data.error);
                return;
            }
            const feats = data.features || [];
            if (!Array.isArray(feats) || feats.length === 0) {
                container.innerHTML =
                    '<div class="card-note">Brak aktywnego modelu — uruchom trening ML, aby zobaczyć ważność cech.</div>';
                return;
            }
            let max = feats.reduce(function (mx, f) {
                return Math.max(mx, f.importance || 0);
            }, 0);
            max = max > 0 ? max : 1;
            const rows = feats
                .map(function (f) {
                    const val = f.importance || 0;
                    const pct = Math.round((val / max) * 100);
                    return (
                        '<div style="margin-bottom:6px">' +
                        '<div style="display:flex;justify-content:space-between;font-size: var(--fs-base);margin-bottom:2px">' +
                        '<span class="text-secondary">' +
                        window.escapeHtml(f.featureName || '—') +
                        '</span>' +
                        '<span style="color:var(--text-primary);font-weight: var(--fw-semibold)">' +
                        val.toFixed(4) +
                        '</span>' +
                        '</div>' +
                        '<div style="background:var(--bg-tertiary);border-radius: var(--radius-2xs);height:8px;overflow:hidden">' +
                        '<div style="width:' +
                        pct +
                        '%;height:100%;background:var(--accent);border-radius: var(--radius-2xs)"></div>' +
                        '</div>' +
                        '</div>'
                    );
                })
                .join('');
            container.innerHTML =
                '<div style="background:var(--bg-card);border:1px solid var(--border-glass);border-radius:var(--radius-md);padding:12px;margin-top:10px">' +
                '<h4 class="ai-section-title"><i data-lucide="bar-chart-3"></i> Feature Importance</h4>' +
                '<div style="font-size: var(--fs-sm);color:var(--text-muted);margin-bottom:10px">Ważność cech aktywnego modelu: <strong>' +
                window.escapeHtml(data.modelVersion || '—') +
                '</strong></div>' +
                rows +
                '</div>';
            if (typeof lucide !== 'undefined') {
                lucide.createIcons({ root: container });
            }
        }).catch(function () {
            container.innerHTML = window.aiApiErrorHtml('server');
        });
    }
    window.aiRenderFeatureImportance = renderFeatureImportance;
})();
