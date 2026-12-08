import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface Qualification {
    eligible: boolean;
    mixed: boolean;
    includedSealTypes: string[];
    excludedSealTypes: string[];
}

function loadQualificationResolver(): (result: unknown) => Qualification {
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
        'utf8'
    );
    const resolver = source.match(
        /function summarizeLubricantQualification\(result\) \{[\s\S]*?\n\}/
    )?.[0];
    if (!resolver) throw new Error('Nie znaleziono podsumowania kwalifikacji środka');

    const context = { module: { exports: {} as Record<string, unknown> } };
    vm.runInNewContext(
        `${resolver}\nmodule.exports = { summarizeLubricantQualification };`,
        context
    );
    return (
        context.module.exports as {
            summarizeLubricantQualification: (input: unknown) => Qualification;
        }
    ).summarizeLubricantQualification;
}

describe('kwalifikacja środka poślizgowego dla zestawu uszczelek studni', () => {
    test('ignoruje starszą odpowiedź kwalifikacji po szybkiej zmianie uszczelek', async () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
            'utf8'
        );
        const reconcile = source
            .match(
                /export async function reconcileStudnieLubricantSnapshot\(wells\) \{[\s\S]*?\n\}/
            )?.[0]
            ?.replace('export async function', 'async function');
        if (!reconcile) throw new Error('Nie znaleziono uzgadniania kwalifikacji środka');

        const requests: Array<{
            dn: number;
            resolve: (value: { sealType: string; version: null }) => void;
        }> = [];
        const writes: string[][] = [];
        const context = {
            module: { exports: {} as Record<string, unknown> },
            qualificationSequence: 0,
            currentSnapshot: { enabled: false, connections: [], version: null },
            currentQualification: {
                eligible: false,
                mixed: false,
                includedSealTypes: [],
                excludedSealTypes: [],
                connectionsKey: null,
                connections: [],
                version: null
            },
            window: { studnieProducts: [] },
            buildStudnieLubricantConnections: (wells: number[]) =>
                wells.map((dn) => ({ dn, connections: 1, sealTypeId: null })),
            calculateLubricant: (connections: Array<{ dn: number }>) =>
                new Promise((resolve) => requests.push({ dn: connections[0].dn, resolve })),
            summarizeLubricantQualification: (result: { sealType: string }) => ({
                eligible: true,
                mixed: false,
                includedSealTypes: [result.sealType],
                excludedSealTypes: []
            }),
            disabledSnapshot: () => ({
                enabled: false,
                connections: [...context.currentQualification.connections],
                includedSealTypes: [...context.currentQualification.includedSealTypes],
                version: null
            }),
            document: { getElementById: () => null },
            writeQualificationToControls: () =>
                writes.push([...context.currentQualification.includedSealTypes]),
            getStudnieLubricantSnapshot: () => ({ ...context.currentSnapshot })
        };
        vm.runInNewContext(
            `${reconcile}\nmodule.exports = reconcileStudnieLubricantSnapshot;`,
            context
        );
        const run = context.module.exports as unknown as (wells: number[]) => Promise<unknown>;

        const olderRequest = run([200]);
        const newerRequest = run([300]);
        requests[1].resolve({ sealType: 'NBR', version: null });
        await newerRequest;
        requests[0].resolve({ sealType: 'GSG', version: null });
        await olderRequest;

        expect(writes).toEqual([['NBR']]);
        expect(context.currentQualification.includedSealTypes).toEqual(['NBR']);
    });

    test('rozpoznaje mieszane typy i zachowuje tylko kwalifikujące typy do kalkulacji', () => {
        const summarize = loadQualificationResolver();

        expect(
            summarize({
                countedConnections: [
                    { sealTypeId: 'GSG', connections: 2 },
                    { sealTypeId: 'GSG', connections: 1 }
                ],
                excludedConnections: [{ sealTypeId: 'NBR', connections: 3 }]
            })
        ).toEqual({
            eligible: true,
            mixed: true,
            includedSealTypes: ['GSG'],
            excludedSealTypes: ['NBR']
        });
    });

    test('blokuje wybór, gdy cennik wyklucza wszystkie wybrane uszczelki', () => {
        expect(
            loadQualificationResolver()({
                countedConnections: [],
                excludedConnections: [{ sealTypeId: 'NBR', connections: 2 }]
            })
        ).toEqual({
            eligible: false,
            mixed: false,
            includedSealTypes: [],
            excludedSealTypes: ['NBR']
        });
    });

    test('wyłącza kontrolkę Tak, gdy nie ma kwalifikujących połączeń', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
            'utf8'
        );
        const writer = source.match(
            /function writeQualificationToControls\(\) \{[\s\S]*?\n\}/
        )?.[0];
        if (!writer) throw new Error('Nie znaleziono aktualizacji przełącznika środka');

        const yes = { disabled: false, checked: true };
        const no = { checked: false };
        const context = {
            module: { exports: {} as Record<string, unknown> },
            currentQualification: {
                eligible: false,
                mixed: false,
                includedSealTypes: [],
                excludedSealTypes: [],
                connectionsKey: '[]',
                version: null
            },
            currentSnapshot: { enabled: false },
            document: {
                getElementById: (id: string) =>
                    id === 'studnie-lubricant-enabled'
                        ? yes
                        : id === 'studnie-lubricant-disabled'
                          ? no
                          : null
            },
            renderSnapshotDetails: () => undefined
        };
        vm.runInNewContext(`${writer}\nmodule.exports = writeQualificationToControls;`, context);
        (context.module.exports as unknown as () => void)();

        expect(yes).toEqual({ disabled: true, checked: false });
        expect(no).toEqual({ checked: true });
    });

    test('oddziela przełącznik od rabatów i nie pokazuje ręcznej korekty ani przeliczenia', () => {
        const html = fs.readFileSync(
            path.join(__dirname, '../../public/partials/studnie/offer.html'),
            'utf8'
        );
        const transportStart = html.indexOf('Koszt transportu');
        const lubricantStart = html.indexOf('studnie-lubricant-title');
        const totalStart = html.indexOf('RAZEM Netto');
        const actionsStart = html.indexOf('summary-card-actions');

        expect(transportStart).toBeGreaterThan(-1);
        expect(lubricantStart).toBeGreaterThan(transportStart);
        expect(totalStart).toBeGreaterThan(lubricantStart);
        expect(actionsStart).toBeGreaterThan(totalStart);
        expect(html).toContain('id="studnie-lubricant-disabled"');
        expect(html).toContain('id="studnie-lubricant-enabled"');
        expect(html).toMatch(/>\s*Tak\s*<\/label>/);
        expect(html).toMatch(/>\s*Nie\s*<\/label>/);
        expect(html).not.toContain('studnie-lubricant-quantity');
        expect(html).not.toContain('data-studnie-lubricant-recalculate');
    });

    test('pokazuje indeks i koszt środka w zestawieniu oraz w wydruku oferty', () => {
        const summarySource = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerSummaryTable.js'),
            'utf8'
        );
        const summaryFooter = summarySource.match(
            /function renderOfferSummaryFooter\([\s\S]*?\n\}/
        )?.[0];
        const printSource = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerPrintManagerHelpers.js'),
            'utf8'
        );
        const printSummary = printSource.match(/function buildOfferSummaryHtml\([\s\S]*?\n\}/)?.[0];
        if (!summaryFooter || !printSummary)
            throw new Error('Nie znaleziono renderera podsumowania');

        const renderContext = {
            module: { exports: {} as Record<string, unknown> },
            readStudnieLubricantPanelSnapshot: () => ({
                enabled: true,
                productIndex: 'Y-S-ADHP',
                quantityKg: 5,
                priceNetto: 225
            }),
            window: { escapeHtml: (value: string) => value },
            fmt: (value: number) => value.toFixed(2),
            fmtInt: (value: number) => String(value),
            escapeHtmlAttr: (value: string) => value
        };
        vm.runInNewContext(
            `${summaryFooter}\nmodule.exports = renderOfferSummaryFooter;`,
            renderContext
        );
        const renderOfferSummaryFooter = renderContext.module.exports as unknown as (
            ...args: unknown[]
        ) => string;
        const table = renderOfferSummaryFooter(1, 0, 100, false, {}, false, null, false, false);

        const printContext = {
            module: { exports: {} as Record<string, unknown> },
            fmt: (value: number) => value.toFixed(2),
            escapeHtml: (value: string) => value
        };
        vm.runInNewContext(
            `${printSummary}\nmodule.exports = buildOfferSummaryHtml;`,
            printContext
        );
        const buildOfferSummaryHtml = printContext.module.exports as unknown as (
            ...args: unknown[]
        ) => string;
        const print = buildOfferSummaryHtml(
            [{ label: 'DN1000', count: 1, totalPrice: 100 }],
            100,
            null,
            {
                enabled: true,
                productIndex: 'Y-S-ADHP',
                quantityKg: 5,
                packageCount: 1,
                priceNetto: 225
            }
        );

        expect(table).toContain('Y-S-ADHP · Środek poślizgowy (5 kg)');
        expect(table).toContain('225.00 PLN');
        expect(print).toContain('Y-S-ADHP · Środek poślizgowy (5 kg)');
        expect(print).toContain('225.00 PLN');
        expect(print).toContain('325.00 PLN');
    });
});
