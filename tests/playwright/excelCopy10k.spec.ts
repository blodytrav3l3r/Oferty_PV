// @ts-nocheck
import { expect, test } from '@playwright/test';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3199';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;

function makeWells(count: number) {
    return Array.from({ length: count }, (_, index) => ({
        id: 'excel-copy-' + index,
        name: 'K-' + index,
        numer: 'K-' + index,
        dn: '1000',
        rzednaWlazu: 10 + index,
        rzednaDna: 5 + index,
        przejscia: [],
        config: [],
        autoSelect: false,
        configSource: 'MANUAL',
        kineta: '',
        psiaBuda: false,
        magazyn: 'Kluczbork'
    }));
}

test('virtual Excel copies 10,000 rows without mounting the full table', async ({ page }) => {
    expect(ADMIN_PASSWORD, 'TEST_ADMIN_PASSWORD must be set locally').toBeTruthy();
    const login = await page.request.post(`${BASE}/api/auth/login`, {
        headers: { Origin: BASE },
        data: { username: 'admin', password: ADMIN_PASSWORD }
    });
    expect(login.status(), 'Admin login failed').toBe(200);

    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(`${BASE}/app.html#/studnie`, { waitUntil: 'load', timeout: 60000 });
    const iframe = await page.waitForSelector('#spa-iframe-studnie', {
        timeout: 60000,
        state: 'attached'
    });
    let frame = await iframe.contentFrame();
    for (let attempt = 0; attempt < 20 && !frame; attempt++) {
        await page.waitForTimeout(1000);
        frame = await iframe.contentFrame();
    }
    expect(frame, 'Studnie frame is not available').toBeTruthy();
    await frame.waitForFunction(
        () => {
            try {
                return Array.isArray(studnieProducts) && studnieProducts.length > 0;
            } catch (_error) {
                return false;
            }
        },
        null,
        { timeout: 30000 }
    );

    const renderResult = await frame.evaluate(async (wellsData) => {
        wells = wellsData;
        _excelRebuildWellIndex();
        _excelInvalidateFilteredIndexes();

        const openStartedAt = performance.now();
        openExcelTableModal();
        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const rowSelector = '#excel-table-container tbody tr[data-widx]';
        for (let attempt = 0; attempt < 150; attempt++) {
            if (document.querySelectorAll(rowSelector).length > 0) break;
            await wait(200);
        }
        const openMs = Math.round(performance.now() - openStartedAt);
        const visibleRowCount = document.querySelectorAll(rowSelector).length;
        if (visibleRowCount === 0) throw new Error('Excel modal did not render rows');
        return {
            openMs,
            visibleRowCount
        };
    }, makeWells(10000));

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: BASE
    });
    await frame.evaluate(() => {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        document.body.tabIndex = -1;
        document.body.focus();
    });
    await page.keyboard.press('Control+a');
    const copyStartedAt = Date.now();
    await page.keyboard.press('Control+c');
    const copyMs = Date.now() - copyStartedAt;
    const text = await frame.evaluate(() => navigator.clipboard.readText());
    const copiedRows = text.trimEnd().split('\n');

    expect(copiedRows).toHaveLength(10000);
    expect(copiedRows[0]?.split('\t')[0]).toBe('10');
    expect(copiedRows[9999]?.split('\t')[0]).toBe('10009');
    expect(copiedRows[0]).not.toContain('K-0');
    expect(renderResult.visibleRowCount).toBeLessThanOrEqual(200);
    expect(pageErrors).toEqual([]);
    console.log(
        `PASS copy=${copiedRows.length} rows, mounted=${renderResult.visibleRowCount}, open=${renderResult.openMs}ms, copy=${copyMs}ms, TSV=${text.length} chars`
    );
});
