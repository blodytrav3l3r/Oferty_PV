// @ts-check
/* ===== PEHD (wkładki do rur) ===== */

const _moneyRoundPehd = (value) =>
    typeof roundMoney === 'function'
        ? roundMoney(value)
        : (() => {
              const n = Number(value);
              if (!Number.isFinite(n)) return 0;
              if (Math.abs(n) >= 1e21) return n;
              const [mantissa, exponent = '0'] = Math.abs(n).toString().split('e');
              return (
                  (n < 0 ? -1 : 1) *
                  (Math.round(Number(`${mantissa}e${Number(exponent) + 2}`)) / 100)
              );
          })();

function addPehdToPipe(pipeIndex, pehdId) {
    if (isItemLocked(getActiveItemsArray()[pipeIndex])) return;
    const pipe = getActiveItemsArray()[pipeIndex];
    const area = getPipeInnerArea(pipe.productId);
    if (area <= 0) return;

    const pehdProd = getRuryProductById(pehdId);
    if (!pehdProd) return;

    if (pipe.pehdType === pehdId) {
        pipe.pehdType = null;
        pipe.pehdCostPerUnit = 0;
        showToast('Wkładka usunięta', 'info');
    } else {
        pipe.pehdType = pehdId;
        let ratio = 1;
        if (pipe.customLengthM) {
            const origL = getProductLength(pipe.productId) / 1000;
            if (origL > 0) ratio = pipe.customLengthM / origL;
        }
        pipe.pehdCostPerUnit = _moneyRoundPehd(area * ratio * pehdProd.price);
        showToast('Wkładka została przypisana do rury', 'success');
    }

    renderOfferItems();
    if (typeof syncOrderTableIfNeeded === 'function') syncOrderTableIfNeeded();
}
window.addPehdToPipe = addPehdToPipe;
