// @ts-check
/* Obsługa samodzielnej ramki cennika środka poślizgowego. */
(function () {
    'use strict';

    if (window.top === window.self) {
        window.location.replace('/app.html#/cennik?tab=lubricant');
        return;
    }

    document.addEventListener('click', function (event) {
        var target = event.target;
        var toggle = target && target.closest ? target.closest('#pv-lubricant-panel-toggle') : null;
        if (!toggle) return;
        var panel = window.pricelistVersions;
        if (panel && typeof panel.toggleVersionsPanel === 'function') {
            void panel.toggleVersionsPanel('lubricant');
        }
    });
})();
