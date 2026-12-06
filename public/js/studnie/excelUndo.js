// @ts-check
/* ===== EXCEL UNDO — patch-based undo/redo + stacki snapshotów (E7 split z excelTableManager.js, move-intact; stacki w excelState.js, flaga _excelPasteInProgress #29) ===== */
const USE_PATCH_UNDO = true; // B+ flag — patch undo, fallback full snapshot przy błędzie
let _excelPasteUndoCounter = 0;

/* B+ — path-based patch dla pojedynczej komórki (logicalColumnId) */
function _excelSaveCellPatch(wellId, path, before, after) {
    // P2-undo: paste ma 1 snapshot na całość — per-cell w trakcie flagi to leak.
    if (typeof _excelPasteInProgress !== 'undefined' && _excelPasteInProgress) return;
    if (!USE_PATCH_UNDO) return _excelSaveUndoSnapshot();
    if (typeof wells === 'undefined') return;
    _excelUndoStack.push({
        type: 'cell-edit',
        wellId,
        path,
        before: structuredClone(before),
        after: structuredClone(after)
    });
    if (_excelUndoStack.length > _EXCEL_UNDO_LIMIT) _excelUndoStack.shift();
    _excelRedoStack = [];
}
function _excelSaveBatchPatch(changes) {
    // P2-undo: jak wyżej — batch w trakcie paste przykryty snapshotem całości.
    if (typeof _excelPasteInProgress !== 'undefined' && _excelPasteInProgress) return;
    if (!USE_PATCH_UNDO || !Array.isArray(changes) || changes.length === 0)
        return _excelSaveUndoSnapshot();
    const batch = changes.map(function (c) {
        return {
            wellId: c.wellId,
            path: c.path,
            before: structuredClone(c.before),
            after: structuredClone(c.after)
        };
    });
    _excelUndoStack.push({ type: 'batch', changes: batch });
    if (_excelUndoStack.length > _EXCEL_UNDO_LIMIT) _excelUndoStack.shift();
    _excelRedoStack = [];
}
function _excelSavePasteUndo(wellIndexes, property) {
    if (!Array.isArray(wellIndexes) || typeof wells === 'undefined') return false;
    const seen = new Set();
    const snapshots = [];
    const propertySnapshots = [];
    const pasteUndoProperties = [
        'name',
        'numer',
        'rzednaWlazu',
        'rzednaDna',
        'rzednaWlaczenia',
        'przejscia',
        'config',
        'kineta',
        'spocznik',
        'spocznikH',
        'precoFullHeight',
        'psiaBuda',
        '_psiaBudaBackup',
        'redukcjaDN1000',
        'redukcjaTargetDN',
        'frozenPrecoSuma',
        'autoSelect',
        'configSource',
        'autoLocked'
    ];
    const compactProperties = Array.isArray(property)
        ? property.filter((item) => pasteUndoProperties.includes(item))
        : pasteUndoProperties.includes(property)
          ? [property]
          : pasteUndoProperties;
    if (compactProperties.length === 0) return false;
    const maxBytes =
        typeof _EXCEL_UNDO_MAX_BYTES === 'number' ? _EXCEL_UNDO_MAX_BYTES : 12 * 1024 * 1024;
    let estimatedBytes = 128;
    let exceedsBudget = false;
    for (const idx of wellIndexes) {
        if (!Number.isInteger(idx) || seen.has(idx) || !wells[idx]) continue;
        seen.add(idx);
        for (const compactProperty of compactProperties) {
            const well = wells[idx];
            estimatedBytes += 96 + String(idx).length;
            estimatedBytes += _excelEstimateUndoValueBytes(well.id, maxBytes - estimatedBytes);
            estimatedBytes += _excelEstimateUndoValueBytes(
                compactProperty,
                maxBytes - estimatedBytes
            );
            estimatedBytes += _excelEstimateUndoValueBytes(
                well[compactProperty],
                maxBytes - estimatedBytes
            );
            if (estimatedBytes > maxBytes) {
                exceedsBudget = true;
                break;
            }
        }
        if (exceedsBudget) break;
    }
    if (snapshots.length === 0 && propertySnapshots.length === 0 && seen.size === 0) return false;
    if (!exceedsBudget) {
        for (const idx of seen) {
            for (const compactProperty of compactProperties) {
                propertySnapshots.push({
                    idx,
                    id: wells[idx].id,
                    property: compactProperty,
                    hadProperty: Object.prototype.hasOwnProperty.call(wells[idx], compactProperty),
                    before: structuredClone(wells[idx][compactProperty])
                });
            }
        }
    }
    let entry = {
        type: 'paste-batch',
        batchId: 'paste-' + Date.now() + '-' + ++_excelPasteUndoCounter,
        wells: snapshots,
        properties: propertySnapshots,
        addedIds: []
    };
    if (exceedsBudget) {
        _excelNotifyUndoRejected(
            'wklejanie będzie kontynuowane bez cofania — wpis przekracza budżet pamięci'
        );
        entry = { ...entry, wells: [], properties: [], undoable: false };
    }
    _excelUndoStack.push(entry);
    _excelEvictUndoIfNeeded();
    _excelRedoStack = [];
    return entry;
}
function _excelCompletePasteUndo(entry, addedIds) {
    if (!entry || entry.type !== 'paste-batch' || !Array.isArray(addedIds)) return false;
    for (let i = _excelUndoStack.length - 1; i >= 0; i--) {
        const current = _excelUndoStack[i];
        if (current !== entry && current.batchId !== entry.batchId) continue;
        _excelUndoStack[i] = { ...current, addedIds: addedIds.slice() };
        return true;
    }
    return false;
}
if (typeof window !== 'undefined') {
    window._excelSaveCellPatch = _excelSaveCellPatch;
    window._excelSaveBatchPatch = _excelSaveBatchPatch;
}

function _excelEstimateUndoBytes(entry) {
    return _excelEstimateUndoValueBytes(entry, Number.POSITIVE_INFINITY);
}

function _excelEstimateUndoValueBytes(root, maxBytes) {
    const pending = [{ value: root, exit: false }];
    const active = new WeakSet();
    let bytes = 0;
    while (pending.length > 0) {
        const current = pending.pop();
        const value = current.value;
        if (current.exit) {
            active.delete(value);
            continue;
        }
        if (value === null) {
            bytes += 4;
        } else if (typeof value === 'string') {
            bytes += _excelEstimateJsonStringLength(value, maxBytes - bytes);
        } else if (typeof value === 'number') {
            bytes += Number.isFinite(value) ? String(value).length : 4;
        } else if (typeof value === 'boolean') {
            bytes += value ? 4 : 5;
        } else if (
            typeof value === 'bigint' ||
            typeof value === 'function' ||
            typeof value === 'symbol'
        ) {
            return Number.POSITIVE_INFINITY;
        } else if (typeof value === 'undefined') {
            bytes += 4;
        } else if (typeof value === 'object') {
            if (active.has(value)) return Number.POSITIVE_INFINITY;
            active.add(value);
            pending.push({ value, exit: true });
            if (Array.isArray(value)) {
                bytes += 2 + Math.max(0, value.length - 1);
                for (let i = value.length - 1; i >= 0; i--) {
                    pending.push({ value: value[i], exit: false });
                }
            } else {
                const keys = Object.keys(value);
                bytes += 2 + Math.max(0, keys.length - 1);
                for (let i = keys.length - 1; i >= 0; i--) {
                    const key = keys[i];
                    bytes += _excelEstimateJsonStringLength(key, maxBytes - bytes) + 1;
                    pending.push({ value: value[key], exit: false });
                }
            }
        }
        if (bytes > maxBytes) return bytes;
    }
    return bytes;
}

function _excelEstimateJsonStringLength(value, maxBytes) {
    let length = 2;
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (
            code === 34 ||
            code === 92 ||
            code === 8 ||
            code === 9 ||
            code === 10 ||
            code === 12 ||
            code === 13
        ) {
            length += 2;
        } else if (code < 32 || (code >= 0xdc00 && code <= 0xdfff)) {
            length += 6;
        } else if (code >= 0xd800 && code <= 0xdbff) {
            const next = value.charCodeAt(i + 1);
            if (next >= 0xdc00 && next <= 0xdfff) {
                length += 2;
                i++;
            } else {
                length += 6;
            }
        } else {
            length++;
        }
        if (length > maxBytes) return length;
    }
    return length;
}
function _excelUndoTotalBytes(stack) {
    let s = 0;
    for (let i = 0; i < stack.length; i++) s += _excelEstimateUndoBytes(stack[i]);
    return s;
}
function _excelEvictUndoIfNeeded() {
    const maxEntries =
        typeof wells !== 'undefined' && Array.isArray(wells) && wells.length > 1000 ? 20 : 50;
    const maxBytes =
        typeof _EXCEL_UNDO_MAX_BYTES !== 'undefined' ? _EXCEL_UNDO_MAX_BYTES : 12 * 1024 * 1024;
    while (_excelUndoStack.length > maxEntries) _excelUndoStack.shift();
    // bytes eviction FIFO — expected ~8-12MB, Actual TBD baseline
    let guard = 0;
    while (
        _excelUndoTotalBytes(_excelUndoStack) > maxBytes &&
        _excelUndoStack.length > 1 &&
        guard < 100
    ) {
        _excelUndoStack.shift();
        guard++;
    }
}

/* ===== UNDO / REDO — patch-based dla 10k, fallback full snapshot dla splice ===== */
/* E5: gate'y undo odrzucały snapshot po cichu (N>100 / cap 1 MB) — użytkownik
   widział tylko martwy Ctrl+Z. Helper loguje powód (logger) + throttled toast
   (max 1/10 s, bez spamu przy operacjach seryjnych). Bez zmian semantyki undo. */
let _excelUndoWarnLastTs = 0;
function _excelNotifyUndoRejected(reason) {
    try {
        if (typeof logger !== 'undefined' && logger && typeof logger.warn === 'function')
            logger.warn('excelUndo', reason);
        else if (
            typeof window !== 'undefined' &&
            window.logger &&
            typeof window.logger.warn === 'function'
        )
            window.logger.warn('excelUndo', reason);
    } catch (_eWarn) {}
    try {
        const now = Date.now();
        if (now - _excelUndoWarnLastTs < 10000) return;
        _excelUndoWarnLastTs = now;
        if (typeof showToast === 'function')
            showToast('Cofnij (Ctrl+Z) niedostępne dla tej zmiany: ' + reason, 'warning');
    } catch (_eToast) {}
}
function _excelSaveUndoSnapshot() {
    const request = arguments[0];
    if (request && typeof request === 'object' && !Array.isArray(request)) {
        if (Array.isArray(request.pasteWellIndexes))
            return _excelSavePasteUndo(request.pasteWellIndexes, request.pasteProperty);
        if (request.completePaste)
            return _excelCompletePasteUndo(request.completePaste, request.addedIds);
    }
    // Paste already saved one bounded snapshot before setting this flag.
    // Ignore snapshots requested by nested cell handlers until paste finishes.
    if (typeof _excelPasteInProgress !== 'undefined' && _excelPasteInProgress) return false;
    if (typeof wells === 'undefined') return false;
    const args = Array.prototype.slice.call(arguments);
    let idxs = [];
    if (args.length === 1 && Array.isArray(args[0])) idxs = args[0];
    else if (args.length > 0 && typeof args[0] === 'number') idxs = args;
    else if (
        args.length === 1 &&
        typeof args[0] === 'object' &&
        args[0] !== null &&
        args[0].wellIdx != null
    )
        idxs = [args[0].wellIdx];
    const n = Array.isArray(wells) ? wells.length : 0;
    // v1.1 hard gate: N>100 → structuredClone(wells) FORBIDDEN — bytes budget > entry count
    if (n > 100 && idxs.length === 0) {
        // bulk op without idxs at >100: use bulk-add pattern, not full — caller should use _excelPushBulkAddUndo
        // compact fallback: store ids only if possible, else single patch of last well
        _excelNotifyUndoRejected('za dużo studni (>100) — operacja zbiorcza bez Ctrl+Z');
        return false;
    }
    // patch dla 1..N wells, full dla braku args (np. bulk add) lub dużych zmian
    if (idxs.length > 0 && idxs.length < wells.length && idxs.length <= 100) {
        const patch = { type: 'patch', wells: [] };
        for (let k = 0; k < idxs.length; k++) {
            const i = idxs[k];
            if (wells[i])
                patch.wells.push({ idx: i, id: wells[i].id, before: structuredClone(wells[i]) });
        }
        if (patch.wells.length === 0) return false;
        // per-entry bytes cap: if patch >1MB split via bulk-add — not full
        if (
            _excelEstimateUndoBytes(patch) >
            (typeof _EXCEL_UNDO_MAX_BYTES_PER_ENTRY !== 'undefined'
                ? _EXCEL_UNDO_MAX_BYTES_PER_ENTRY
                : 1024 * 1024)
        ) {
            _excelNotifyUndoRejected('wpis undo >1 MB — pominięto snapshot (Ctrl+Z niedostępne)');
            return false;
        }
        _excelUndoStack.push(patch);
        _excelEvictUndoIfNeeded();
        _excelRedoStack = [];
        return patch;
    } else {
        if (n > 100) {
            _excelNotifyUndoRejected('za dużo studni (>100) — pełny snapshot zablokowany');
            return false; // hard gate — never full snapshot at >100
        }
        // fallback full snapshot (np. add/delete, duże paste) only when N<=100
        const full = { type: 'full', data: structuredClone(wells) };
        _excelUndoStack.push(full);
        _excelEvictUndoIfNeeded();
        _excelRedoStack = [];
        return full;
    }
}

function _excelAppendUndoPropertySnapshot(property, wellIndexes, globalSnapshot, expectedEntry) {
    if (!Array.isArray(wellIndexes)) return false;
    const undoIndex = _excelUndoStack.length - 1;
    const entry = _excelUndoStack[undoIndex];
    if (
        !entry ||
        entry !== expectedEntry ||
        (entry.type !== 'patch' && entry.type !== 'full' && entry.type !== 'paste-batch')
    )
        return false;
    if (entry.type === 'paste-batch' && entry.undoable === false) return true;

    if (entry.type === 'full') {
        const globals = entry.globals || [];
        const nextGlobals =
            globalSnapshot && !globals.some((snapshot) => snapshot.key === globalSnapshot.key)
                ? [...globals, globalSnapshot]
                : globals;
        _excelUndoStack[undoIndex] = { ...entry, globals: nextGlobals };
        return true;
    }

    const existing = entry.properties || [];
    const seen = new Set(existing.map((snapshot) => snapshot.idx + ':' + snapshot.property));
    const snapshots = wellIndexes
        .filter((idx) => Number.isInteger(idx) && wells[idx] && !seen.has(idx + ':' + property))
        .map((idx) => ({
            idx,
            id: wells[idx].id,
            property,
            hadProperty: Object.prototype.hasOwnProperty.call(wells[idx], property),
            before: structuredClone(wells[idx][property])
        }));
    const globals = entry.globals || [];
    const nextGlobals =
        globalSnapshot && !globals.some((snapshot) => snapshot.key === globalSnapshot.key)
            ? [...globals, globalSnapshot]
            : globals;
    const nextEntry = {
        ...entry,
        properties: [...existing, ...snapshots],
        globals: nextGlobals
    };
    if (entry.type === 'paste-batch') {
        const pasteMaxBytes =
            typeof _EXCEL_UNDO_MAX_BYTES === 'number' ? _EXCEL_UNDO_MAX_BYTES : 12 * 1024 * 1024;
        if (_excelEstimateUndoBytes(nextEntry) > pasteMaxBytes) {
            _excelNotifyUndoRejected(
                'wklejanie będzie kontynuowane bez cofania — wpis przekracza budżet pamięci'
            );
            _excelUndoStack[undoIndex] = {
                ...entry,
                wells: [],
                properties: [],
                globals: [],
                undoable: false
            };
            _excelEvictUndoIfNeeded();
            return true;
        }
    }
    const maxBytes =
        typeof _EXCEL_UNDO_MAX_BYTES_PER_ENTRY !== 'undefined'
            ? _EXCEL_UNDO_MAX_BYTES_PER_ENTRY
            : 1024 * 1024;
    if (entry.type !== 'paste-batch' && _excelEstimateUndoBytes(nextEntry) > maxBytes) {
        _excelNotifyUndoRejected('wpis undo >1 MB — nie rozszerzono układu przejść');
        return false;
    }
    _excelUndoStack[undoIndex] = nextEntry;
    _excelEvictUndoIfNeeded();
    return true;
}

function _excelRestoreUndoProperty(well, snapshot, value, hadProperty) {
    if (!well) return;
    if (hadProperty) well[snapshot.property] = structuredClone(value);
    else delete well[snapshot.property];
}

function _excelCaptureUndoGlobals(entry) {
    return (entry.globals || []).map((snapshot) => ({
        ...snapshot,
        before: _excelMaxTransitions[snapshot.key]
    }));
}

function _excelApplyUndoGlobals(entry) {
    for (const snapshot of entry.globals || [])
        _excelMaxTransitions[snapshot.key] = snapshot.before;
}

function _excelApplyPatchPath(obj, path, value) {
    if (!obj || !path) return;
    const parts = String(path).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const key = parts[i];
        const idx = parseInt(key, 10);
        if (!isNaN(idx) && Array.isArray(cur)) cur = cur[idx];
        else cur = cur[key];
        if (!cur) return;
    }
    const last = parts[parts.length - 1];
    const lastIdx = parseInt(last, 10);
    if (!isNaN(lastIdx) && Array.isArray(cur)) cur[lastIdx] = value;
    else cur[last] = value;
}
function _excelFindWellIdxById(id) {
    if (typeof _excelWellIndexById !== 'undefined' && _excelWellIndexById.has(id))
        return _excelWellIndexById.get(id);
    return wells.findIndex(function (w) {
        return w && w.id === id;
    });
}

function _excelPushBulkAddUndo(ids, batchId) {
    if (!Array.isArray(ids) || ids.length === 0) return;
    _excelUndoStack.push({ type: 'bulk-add', ids: ids.slice(), batchId: batchId || null });
    _excelEvictUndoIfNeeded();
    _excelRedoStack = [];
}
if (typeof window !== 'undefined') window._excelPushBulkAddUndo = _excelPushBulkAddUndo;

function _excelUndo() {
    if (typeof _excelPasteInProgress !== 'undefined' && _excelPasteInProgress) return;
    if (_excelUndoStack.length === 0) return;
    const patch = _excelUndoStack.pop();
    if (patch.type === 'paste-batch' && patch.undoable === false) {
        _excelNotifyUndoRejected('cofnięcie niedostępne dla tego dużego wklejenia');
        return;
    }
    if (patch.type === 'cell-edit') {
        const wIdx = _excelFindWellIdxById(patch.wellId);
        if (wIdx >= 0 && wells[wIdx]) {
            const redoPatch = {
                type: 'cell-edit',
                wellId: patch.wellId,
                path: patch.path,
                before: structuredClone(patch.before),
                after: structuredClone(patch.after)
            };
            _excelRedoStack.push(redoPatch);
            _excelApplyPatchPath(wells[wIdx], patch.path, patch.before);
            if (typeof _excelRebuildWellIndex === 'function' && patch.path === 'id')
                _excelRebuildWellIndex();
        } else {
            // fallback full
            _excelRedoStack.push({ type: 'full', data: structuredClone(wells) });
        }
    } else if (patch.type === 'batch') {
        const redoBatch = { type: 'batch', changes: [] };
        for (let i = 0; i < patch.changes.length; i++) {
            const c = patch.changes[i];
            redoBatch.changes.push({
                wellId: c.wellId,
                path: c.path,
                before: structuredClone(c.before),
                after: structuredClone(c.after)
            });
        }
        _excelRedoStack.push(redoBatch);
        for (let i = 0; i < patch.changes.length; i++) {
            const c = patch.changes[i];
            const wIdx = _excelFindWellIdxById(c.wellId);
            if (wIdx >= 0 && wells[wIdx]) {
                _excelApplyPatchPath(wells[wIdx], c.path, c.before);
            }
        }
    } else if (patch.type === 'paste-batch') {
        const idxById = new Map();
        for (let i = 0; i < wells.length; i++)
            if (wells[i] && wells[i].id != null) idxById.set(String(wells[i].id), i);
        const redoWells = patch.wells
            .map(function (entry) {
                const idx = idxById.get(String(entry.id));
                return idx === undefined
                    ? null
                    : { idx, id: entry.id, before: structuredClone(wells[idx]) };
            })
            .filter(Boolean);
        const redoProperties = (patch.properties || []).map(function (snapshot) {
            const well = wells[snapshot.idx];
            return {
                ...snapshot,
                hadProperty:
                    Boolean(well) && Object.prototype.hasOwnProperty.call(well, snapshot.property),
                before: well ? structuredClone(well[snapshot.property]) : undefined
            };
        });
        const redoGlobals = _excelCaptureUndoGlobals(patch);
        const addedWells = [];
        const addedIndexes = [];
        for (const id of patch.addedIds || []) {
            const idx = idxById.get(String(id));
            if (idx === undefined) continue;
            addedIndexes.push(idx);
            addedWells.push({ idx, data: structuredClone(wells[idx]) });
        }
        addedIndexes.sort(function (a, b) {
            return b - a;
        });
        for (const idx of addedIndexes) wells.splice(idx, 1);
        for (const entry of patch.wells) {
            const idx = _excelFindWellIdxById(entry.id);
            if (idx >= 0) wells[idx] = structuredClone(entry.before);
        }
        for (const snapshot of patch.properties || [])
            _excelRestoreUndoProperty(
                wells[snapshot.idx],
                snapshot,
                snapshot.before,
                snapshot.hadProperty
            );
        _excelApplyUndoGlobals(patch);
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        if (typeof _excelInvalidateFilteredIndexes === 'function')
            _excelInvalidateFilteredIndexes();
        _excelRedoStack.push({
            type: 'paste-batch-redo',
            batchId: patch.batchId,
            wells: redoWells,
            addedWells,
            properties: redoProperties,
            globals: redoGlobals
        });
    } else if (patch.type === 'patch') {
        const redoPatch = { type: 'patch', wells: [], properties: [] };
        for (let k = 0; k < patch.wells.length; k++) {
            const e = patch.wells[k];
            const curIdx =
                typeof e.idx === 'number'
                    ? e.idx
                    : wells.findIndex(function (w) {
                          return w && w.id === e.id;
                      });
            if (curIdx >= 0 && wells[curIdx])
                redoPatch.wells.push({
                    idx: curIdx,
                    id: e.id,
                    before: structuredClone(wells[curIdx])
                });
        }
        for (let k = 0; k < (patch.properties || []).length; k++) {
            const snapshot = patch.properties[k];
            const well = wells[snapshot.idx];
            if (!well) continue;
            redoPatch.properties.push({
                ...snapshot,
                hadProperty: Object.prototype.hasOwnProperty.call(well, snapshot.property),
                before: structuredClone(well[snapshot.property])
            });
        }
        redoPatch.globals = _excelCaptureUndoGlobals(patch);
        _excelRedoStack.push(redoPatch);
        const locked = _excelSnapshotLockedWells();
        for (let k = 0; k < patch.wells.length; k++) {
            const e = patch.wells[k];
            const curIdx =
                typeof e.idx === 'number'
                    ? e.idx
                    : wells.findIndex(function (w) {
                          return w && w.id === e.id;
                      });
            if (curIdx >= 0) wells[curIdx] = structuredClone(e.before);
            else if (e.before) wells.push(structuredClone(e.before));
        }
        for (let k = 0; k < (patch.properties || []).length; k++) {
            const snapshot = patch.properties[k];
            _excelRestoreUndoProperty(
                wells[snapshot.idx],
                snapshot,
                snapshot.before,
                snapshot.hadProperty
            );
        }
        _excelApplyUndoGlobals(patch);
        _excelRestoreLockedWells(locked);
    } else if (patch.type === 'bulk-add') {
        const ids = patch.ids || [];
        const removed = [];
        // ponytail: Map O(N+K) zamiast O(K*N) findIndex
        const idxById = new Map();
        for (let j = 0; j < wells.length; j++)
            if (wells[j] && wells[j].id != null) idxById.set(String(wells[j].id), j);
        for (let i = 0; i < ids.length; i++) {
            const idx = idxById.get(String(ids[i]));
            if (idx !== undefined && wells[idx])
                removed.push({ idx: idx, data: structuredClone(wells[idx]) });
        }
        // splice descending to keep indices valid
        const toRemove = [];
        for (let i = 0; i < ids.length; i++) {
            const idx = idxById.get(String(ids[i]));
            if (idx !== undefined) toRemove.push(idx);
        }
        toRemove.sort(function (a, b) {
            return b - a;
        });
        for (let i = 0; i < toRemove.length; i++) wells.splice(toRemove[i], 1);
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        if (typeof _excelInvalidateFilteredIndexes === 'function')
            _excelInvalidateFilteredIndexes();
        _excelRedoStack.push({ type: 'bulk-add-redo', wells: removed, batchId: patch.batchId });
    } else {
        _excelRedoStack.push({
            type: 'full',
            data: structuredClone(wells),
            globals: _excelCaptureUndoGlobals(patch)
        });
        const snap = patch.data || patch;
        const locked = _excelSnapshotLockedWells();
        const arr = Array.isArray(snap) ? snap : snap.data;
        wells.splice(0, wells.length, ...(Array.isArray(arr) ? arr : []));
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        _excelApplyUndoGlobals(patch);
        _excelRestoreLockedWells(locked);
    }
    _excelMarkDirty();
    if (typeof _excelPrzDirty !== 'undefined') _excelPrzDirty = true;
    if (typeof _excelDupDirty !== 'undefined') _excelDupDirty = true;
    _excelRenderTable(_excelActiveTab);
    if (typeof _excelDebouncedRefresh === 'function') _excelDebouncedRefresh();
    showToast('Cofnięto', 'info');
}

function _excelRedo() {
    if (typeof _excelPasteInProgress !== 'undefined' && _excelPasteInProgress) return;
    if (_excelRedoStack.length === 0) return;
    const patch = _excelRedoStack.pop();
    if (patch.type === 'cell-edit') {
        const wIdx = _excelFindWellIdxById(patch.wellId);
        if (wIdx >= 0 && wells[wIdx]) {
            const undoPatch = {
                type: 'cell-edit',
                wellId: patch.wellId,
                path: patch.path,
                before: structuredClone(patch.before),
                after: structuredClone(patch.after)
            };
            _excelUndoStack.push(undoPatch);
            _excelApplyPatchPath(wells[wIdx], patch.path, patch.after);
        }
    } else if (patch.type === 'batch') {
        const undoBatch = { type: 'batch', changes: [] };
        for (let i = 0; i < patch.changes.length; i++) {
            const c = patch.changes[i];
            undoBatch.changes.push({
                wellId: c.wellId,
                path: c.path,
                before: structuredClone(c.before),
                after: structuredClone(c.after)
            });
        }
        _excelUndoStack.push(undoBatch);
        for (let i = 0; i < patch.changes.length; i++) {
            const c = patch.changes[i];
            const wIdx = _excelFindWellIdxById(c.wellId);
            if (wIdx >= 0 && wells[wIdx]) {
                _excelApplyPatchPath(wells[wIdx], c.path, c.after);
            }
        }
    } else if (patch.type === 'paste-batch-redo') {
        const undoWells = patch.wells
            .map(function (entry) {
                const idx = _excelFindWellIdxById(entry.id);
                return idx < 0 ? null : { idx, id: entry.id, before: structuredClone(wells[idx]) };
            })
            .filter(Boolean);
        const undoProperties = (patch.properties || []).map(function (snapshot) {
            const well = wells[snapshot.idx];
            return {
                ...snapshot,
                hadProperty:
                    Boolean(well) && Object.prototype.hasOwnProperty.call(well, snapshot.property),
                before: well ? structuredClone(well[snapshot.property]) : undefined
            };
        });
        const undoGlobals = _excelCaptureUndoGlobals(patch);
        for (const entry of patch.addedWells || [])
            wells.splice(entry.idx, 0, structuredClone(entry.data));
        for (const entry of patch.wells) {
            const idx = _excelFindWellIdxById(entry.id);
            if (idx >= 0) wells[idx] = structuredClone(entry.before);
        }
        for (const snapshot of patch.properties || [])
            _excelRestoreUndoProperty(
                wells[snapshot.idx],
                snapshot,
                snapshot.before,
                snapshot.hadProperty
            );
        _excelApplyUndoGlobals(patch);
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        if (typeof _excelInvalidateFilteredIndexes === 'function')
            _excelInvalidateFilteredIndexes();
        _excelUndoStack.push({
            type: 'paste-batch',
            batchId: patch.batchId,
            wells: undoWells,
            addedIds: (patch.addedWells || []).map(function (entry) {
                return entry.data.id;
            }),
            properties: undoProperties,
            globals: undoGlobals
        });
    } else if (patch.type === 'patch') {
        const undoPatch = { type: 'patch', wells: [], properties: [] };
        for (let k = 0; k < patch.wells.length; k++) {
            const e = patch.wells[k];
            const curIdx =
                typeof e.idx === 'number'
                    ? e.idx
                    : wells.findIndex(function (w) {
                          return w && w.id === e.id;
                      });
            if (curIdx >= 0 && wells[curIdx])
                undoPatch.wells.push({
                    idx: curIdx,
                    id: e.id,
                    before: structuredClone(wells[curIdx])
                });
        }
        for (let k = 0; k < (patch.properties || []).length; k++) {
            const snapshot = patch.properties[k];
            const well = wells[snapshot.idx];
            if (!well) continue;
            undoPatch.properties.push({
                ...snapshot,
                hadProperty: Object.prototype.hasOwnProperty.call(well, snapshot.property),
                before: structuredClone(well[snapshot.property])
            });
        }
        undoPatch.globals = _excelCaptureUndoGlobals(patch);
        _excelUndoStack.push(undoPatch);
        const locked = _excelSnapshotLockedWells();
        for (let k = 0; k < patch.wells.length; k++) {
            const e = patch.wells[k];
            const curIdx =
                typeof e.idx === 'number'
                    ? e.idx
                    : wells.findIndex(function (w) {
                          return w && w.id === e.id;
                      });
            if (curIdx >= 0) wells[curIdx] = structuredClone(e.before);
        }
        for (let k = 0; k < (patch.properties || []).length; k++) {
            const snapshot = patch.properties[k];
            _excelRestoreUndoProperty(
                wells[snapshot.idx],
                snapshot,
                snapshot.before,
                snapshot.hadProperty
            );
        }
        _excelApplyUndoGlobals(patch);
        _excelRestoreLockedWells(locked);
    } else if (patch.type === 'bulk-add') {
        const ids = patch.ids || [];
        const removed = [];
        const idxById2 = new Map();
        for (let j = 0; j < wells.length; j++)
            if (wells[j] && wells[j].id != null) idxById2.set(String(wells[j].id), j);
        for (let i = 0; i < ids.length; i++) {
            const idx = idxById2.get(String(ids[i]));
            if (idx !== undefined && wells[idx])
                removed.push({ idx: idx, data: structuredClone(wells[idx]) });
        }
        const toRemove2 = [];
        for (let i = 0; i < ids.length; i++) {
            const idx = idxById2.get(String(ids[i]));
            if (idx !== undefined) toRemove2.push(idx);
        }
        toRemove2.sort(function (a, b) {
            return b - a;
        });
        for (let i = 0; i < toRemove2.length; i++) wells.splice(toRemove2[i], 1);
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        if (typeof _excelInvalidateFilteredIndexes === 'function')
            _excelInvalidateFilteredIndexes();
        _excelUndoStack.push({ type: 'bulk-add-redo', wells: removed, batchId: patch.batchId });
    } else if (patch.type === 'bulk-add-redo') {
        const toRestore = patch.wells || [];
        const sorted = toRestore.slice().sort(function (a, b) {
            return a.idx - b.idx;
        });
        for (let i = 0; i < sorted.length; i++) {
            const entry = sorted[i];
            wells.splice(entry.idx, 0, structuredClone(entry.data));
        }
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        if (typeof _excelInvalidateFilteredIndexes === 'function')
            _excelInvalidateFilteredIndexes();
        _excelUndoStack.push({
            type: 'bulk-add',
            ids: sorted.map(function (e) {
                return e.data.id;
            }),
            batchId: patch.batchId
        });
    } else {
        _excelUndoStack.push({
            type: 'full',
            data: structuredClone(wells),
            globals: _excelCaptureUndoGlobals(patch)
        });
        const snap = patch.data || patch;
        const arr = Array.isArray(snap) ? snap : snap.data;
        const locked = _excelSnapshotLockedWells();
        wells.splice(0, wells.length, ...(Array.isArray(arr) ? arr : []));
        if (typeof _excelRebuildWellIndex === 'function') _excelRebuildWellIndex();
        _excelApplyUndoGlobals(patch);
        _excelRestoreLockedWells(locked);
    }
    _excelMarkDirty();
    if (typeof _excelPrzDirty !== 'undefined') _excelPrzDirty = true;
    if (typeof _excelDupDirty !== 'undefined') _excelDupDirty = true;
    _excelRenderTable(_excelActiveTab);
    if (typeof _excelDebouncedRefresh === 'function') _excelDebouncedRefresh();
    showToast('Przywrócono', 'info');
}
