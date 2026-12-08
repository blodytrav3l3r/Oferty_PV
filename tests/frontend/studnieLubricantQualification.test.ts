import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { lubricantOfferSnapshotSchema } from '../../src/validators/lubricantOfferSchemas';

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

async function buildSnapshotForSave(
    eligible: boolean
): Promise<{ snapshot: unknown; productIndex: unknown }> {
    const source = fs.readFileSync(
        path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
        'utf8'
    );
    const emptySnapshot = source.match(
        /const EMPTY_SNAPSHOT = Object\.freeze\([\s\S]*?\n\}\);/
    )?.[0];
    const disabledSnapshot = source.match(/function disabledSnapshot\([\s\S]*?\n\}/)?.[0];
    const calculationSnapshot = source
        .match(
            /export async function calculateStudnieLubricantSnapshot\(wells, options = \{\}\) \{[\s\S]*?\n\}/
        )?.[0]
        ?.replace('export async function', 'async function');
    if (!emptySnapshot || !disabledSnapshot || !calculationSnapshot)
        throw new Error('Nie znaleziono buildera snapshotu środka Studni');

    const connection = { dn: '1000', connections: 1, sealTypeId: 'NBR' };
    const rate = {
        dn: '1000',
        connections: 1,
        kgPerConnection: 0.1,
        rawKg: 0.1,
        source: 'TABLE'
    };
    const context = {
        module: { exports: {} as Record<string, unknown> },
        currentSnapshot: {
            enabled: false,
            rawKg: 0,
            quantityKg: 0,
            packageKg: 5,
            packageCount: 0,
            priceNetto: 0,
            manualOverride: false,
            adminApproved: false,
            rates: [],
            connections: [],
            version: null
        },
        currentProductIndex: '',
        currentQualification: {
            eligible,
            mixed: false,
            includedSealTypes: eligible ? ['NBR'] : [],
            excludedSealTypes: eligible ? [] : ['NBR'],
            connectionsKey: JSON.stringify([connection]),
            connections: [connection],
            version: { id: 'lubricant-v1', version: 'Lv1', sha256: 'a'.repeat(64) }
        },
        calculationSequence: 0,
        qualificationSequence: 0,
        window: { studnieProducts: [] },
        buildStudnieLubricantConnections: () => [connection],
        calculateLubricant: async () => ({
            calculation: {
                rawKg: 0.1,
                quantityKg: 5,
                packageKg: 5,
                packageCount: 1,
                priceNetto: 225,
                manualOverride: false,
                adminApproved: false,
                rates: [rate]
            },
            countedConnections: [connection],
            excludedConnections: [],
            version: { id: 'lubricant-v1', version: 'Lv1', sha256: 'a'.repeat(64) },
            productIndex: 'Y-S-ADHP'
        }),
        summarizeLubricantQualification: () => ({
            eligible,
            mixed: false,
            includedSealTypes: eligible ? ['NBR'] : [],
            excludedSealTypes: eligible ? [] : ['NBR']
        }),
        getStudnieLubricantSnapshot: () => context.currentSnapshot,
        writeSnapshotToControls: () => undefined,
        writeQualificationToControls: () => undefined,
        structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value))
    };
    vm.runInNewContext(
        `${emptySnapshot}\n${disabledSnapshot}\n${calculationSnapshot}\nmodule.exports = calculateStudnieLubricantSnapshot;`,
        context
    );
    const calculate = context.module.exports as unknown as (
        wells: unknown[],
        options?: { versionId?: string }
    ) => Promise<unknown>;
    const snapshot = await calculate([], { versionId: 'lubricant-v1' });
    return { snapshot, productIndex: context.currentProductIndex };
}

describe('kwalifikacja środka poślizgowego dla zestawu uszczelek studni', () => {
    test.each([false, true])(
        'tworzy snapshot zgodny z kontraktem backendu (włączony: %s)',
        async (eligible) => {
            const { snapshot, productIndex } = await buildSnapshotForSave(eligible);

            expect(lubricantOfferSnapshotSchema.safeParse(snapshot).success).toBe(true);
            if (eligible) expect(productIndex).toBe('Y-S-ADHP');
        }
    );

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

    test('wyłącza i wyszarza wybór środka, gdy brak kwalifikujących połączeń', () => {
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
        const choices = { disabled: false };
        const card = {
            classList: { toggle: jest.fn() },
            setAttribute: jest.fn()
        };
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
                          : id === 'studnie-lubricant-choices'
                            ? choices
                            : null,
                querySelector: () => card
            },
            renderSnapshotDetails: () => undefined
        };
        vm.runInNewContext(`${writer}\nmodule.exports = writeQualificationToControls;`, context);
        (context.module.exports as unknown as () => void)();

        expect(yes).toEqual({ disabled: true, checked: false });
        expect(no).toEqual({ checked: true });
        expect(choices.disabled).toBe(true);
        expect(card.classList.toggle).toHaveBeenCalledWith(
            'studnie-lubricant-card--disabled',
            true
        );
        expect(card.setAttribute).toHaveBeenCalledWith('aria-disabled', 'true');
    });

    test('nie pokazuje komunikatów pomocniczych na kafelku środka', () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
            'utf8'
        );
        const html = fs.readFileSync(
            path.join(__dirname, '../../public/partials/studnie/offer.html'),
            'utf8'
        );

        expect(source).not.toContain('studnie-lubricant-details');
        expect(html).not.toContain('studnie-lubricant-details');
        expect(source).not.toContain('Uwzględnia:');
        expect(source).not.toContain('Uszczelki kwalifikują się.');
        expect(source).not.toContain('Uszczelki nie wymagają środka.');
        expect(source).not.toContain('Dodaj uszczelkę, aby sprawdzić.');
        expect(source).not.toContain('Przeliczam…');
    });

    test('wyszarza pole, gdy przeliczenie włączonej oferty traci kwalifikujące uszczelki', async () => {
        const source = fs.readFileSync(
            path.join(__dirname, '../../public/js/studnie/offerLubricant.js'),
            'utf8'
        );
        const calculate = source
            .match(
                /export async function calculateStudnieLubricantSnapshot\(wells, options = \{\}\) \{[\s\S]*?\n\}/
            )?.[0]
            ?.replace('export async function', 'async function');
        if (!calculate) throw new Error('Nie znaleziono przeliczania środka dla studni');

        const writeQualificationToControls = jest.fn();
        const context = {
            module: { exports: {} as Record<string, unknown> },
            calculationSequence: 0,
            qualificationSequence: 0,
            currentSnapshot: { enabled: true, connections: [], version: { id: 'lubricant-v1' } },
            currentQualification: { eligible: true, connections: [], version: null },
            currentProductIndex: 'Y-S-ADHP',
            window: { studnieProducts: [] },
            buildStudnieLubricantConnections: () => [],
            calculateLubricant: async () => ({ version: null }),
            summarizeLubricantQualification: () => ({
                eligible: false,
                mixed: false,
                includedSealTypes: [],
                excludedSealTypes: ['NBR']
            }),
            disabledSnapshot: () => ({ enabled: false, connections: [], version: null }),
            writeSnapshotToControls: () => undefined,
            writeQualificationToControls,
            getStudnieLubricantSnapshot: () => ({ enabled: false }),
            structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value))
        };
        vm.runInNewContext(
            `${calculate}\nmodule.exports = calculateStudnieLubricantSnapshot;`,
            context
        );
        const run = context.module.exports as unknown as (wells: unknown[]) => Promise<{
            enabled: boolean;
        }>;

        const snapshot = await run([]);

        expect(snapshot.enabled).toBe(false);
        expect(writeQualificationToControls).toHaveBeenCalledTimes(1);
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

    test('ładuje moduł środka wyłącznie przez współdzielony import dynamiczny', () => {
        const html = fs.readFileSync(path.join(__dirname, '../../public/studnie.html'), 'utf8');

        expect(html).not.toMatch(/<script[^>]+src="[^"]*offerLubricant\.js/);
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
        expect(print).toContain('<td class="text-center">Środek poślizgowy</td>');
        expect(print).toContain('<td class="text-center">5 kg</td>');
        expect(print).not.toContain('Y-S-ADHP');
        expect(print).toContain('225.00 PLN');
        expect(print).toContain('325.00 PLN');
    });
});
