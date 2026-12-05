// @ts-nocheck
import { expect, test } from '@playwright/test';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3199';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;

async function openExcel(page: any, initialWells: any[]) {
    expect(ADMIN_PASSWORD, 'TEST_ADMIN_PASSWORD must be set locally').toBeTruthy();
    const login = await page.request.post(`${BASE}/api/auth/login`, {
        headers: { Origin: BASE },
        data: { username: 'admin', password: ADMIN_PASSWORD }
    });
    expect(login.status()).toBe(200);

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await page.goto(`${BASE}/app.html#/studnie`, { waitUntil: 'load' });
    const iframe = await page.waitForSelector('#spa-iframe-studnie', { state: 'attached' });
    let frame = await iframe.contentFrame();
    for (let attempt = 0; attempt < 20 && !frame; attempt++) {
        await page.waitForTimeout(500);
        frame = await iframe.contentFrame();
    }
    expect(frame).toBeTruthy();
    await frame!.waitForFunction(
        () =>
            typeof studnieProducts !== 'undefined' &&
            Array.isArray(studnieProducts) &&
            studnieProducts.length > 0,
        null,
        { timeout: 30000 }
    );
    await frame!.evaluate((wellsData) => {
        wells = wellsData;
        _excelRebuildWellIndex();
        _excelInvalidateFilteredIndexes();
        openExcelTableModal();
    }, initialWells);
    await frame!.waitForSelector('#excel-table-overlay', { timeout: 15000 });
    return frame!;
}

function makeWells(count: number) {
    return Array.from({ length: count }, (_, index) => ({
        id: `paste-scroll-seed-${index}`,
        name: `S${index}`,
        numer: `S${index}`,
        dn: '1000',
        config: [],
        przejscia: [],
        autoSelect: false,
        configSource: 'MANUAL'
    }));
}

async function pasteNames(page: any) {
    const names = Array.from({ length: 101 }, (_, index) => `S${index + 1}`).join('\n');
    await page.evaluate((text) => navigator.clipboard.writeText(text), names);
    await page.keyboard.press('Control+V');
}

test('pasting 10,000 zero elevations supports one undo and redo entry', async ({ page }) => {
    test.setTimeout(90000);
    const frame = await openExcel(page, makeWells(10_000));
    const elevationInput = frame!.locator(
        '#excel-table-container tbody tr[data-widx="0"] td:nth-child(5) input'
    );
    await elevationInput.waitFor({ state: 'visible' });
    await elevationInput.click();

    const zeros = Array.from({ length: 10_000 }, () => '0').join('\n');
    await frame!.evaluate((text) => {
        _excelHandlePaste({
            clipboardData: { getData: (type) => (type === 'text' ? text : '') },
            preventDefault: () => {},
            stopPropagation: () => {}
        });
    }, zeros);
    await frame!.waitForFunction(
        () =>
            typeof wells !== 'undefined' &&
            wells.length === 10_000 &&
            !_excelPasteInProgress &&
            wells.every((well) => well.rzednaWlazu === 0),
        null,
        { timeout: 60000 }
    );
    expect(await frame!.evaluate(() => _excelUndoStack.at(-1).type)).toBe('paste-batch');

    await frame!.evaluate(() => _excelUndo());
    expect(
        await frame!.evaluate(() => [wells.length, wells[0].rzednaWlazu, wells[9999].rzednaWlazu])
    ).toEqual([10_000, undefined, undefined]);
    await frame!.evaluate(() => _excelRedo());
    expect(
        await frame!.evaluate(() => [wells.length, wells[0].rzednaWlazu, wells[9999].rzednaWlazu])
    ).toEqual([10_000, 0, 0]);
});

test('pasting 101 well names into the empty row keeps the table scroll position', async ({
    page
}) => {
    const frame = await openExcel(page, makeWells(1));

    const input = frame!.locator('#excel-empty-name');
    await input.waitFor({ state: 'visible' });
    await input.click();
    const container = frame!.locator('#excel-table-container');
    await container.evaluate((el) => {
        el.scrollTop = 0;
    });
    const scrollBefore = await container.evaluate((el) => el.scrollTop);
    expect(scrollBefore).toBe(0);

    await pasteNames(page);
    await frame!.waitForFunction(() => Array.isArray(wells) && wells.length === 102);

    const scrollAfter = await container.evaluate((el) => el.scrollTop);
    expect(scrollAfter).toBe(scrollBefore);
});
