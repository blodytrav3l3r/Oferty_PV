/* global document, wells, performance, excelOnRzednaChange */
function measureFirstRzednaHandler(value) {
    const row = [...document.querySelectorAll('#excel-table-container tbody tr[data-widx]')].find(
        (candidate) => candidate.style.display !== 'none'
    );
    const wIdx = row ? Number(row.getAttribute('data-widx')) : -1;
    const input = row ? row.querySelector('input[data-field="rzednaWlazu"]') : null;
    if (!input || !Number.isInteger(wIdx) || !wells[wIdx]) {
        return { editHandlerMs: null, ok: false };
    }

    input.value = String(value);
    const startedAt = performance.now();
    excelOnRzednaChange(wIdx);

    return {
        editHandlerMs: Math.round(performance.now() - startedAt),
        ok: wells[wIdx].rzednaWlazu === value
    };
}

module.exports = { measureFirstRzednaHandler };
