import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from '@jest/globals';

const testDocument: any = (globalThis as any).document;

function loadPanels(response: unknown) {
    const code = fs.readFileSync(
        path.resolve(__dirname, '../../public/js/admin/mlPanels.js'),
        'utf8'
    );
    const requests: string[] = [];
    const escapeHtml = (value: unknown) =>
        String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    const window: any = {
        AI_ENDPOINTS: { technologyGroupStats: '/technology-group-stats' },
        fetchJson: (url: string) => {
            requests.push(url);
            return Promise.resolve(response);
        },
        aiLoadingHtml: () => '<div>loading</div>',
        aiApiErrorHtml: (error: string) => '<div>error:' + error + '</div>',
        escapeHtml,
        aiEscapeHtmlAttr: escapeHtml,
        requests
    };
    const sandbox = { window, document: testDocument, setTimeout, clearTimeout, URLSearchParams };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return { window, requests };
}

function createContainer() {
    const container = testDocument.createElement('div');
    const host = testDocument.createElement('div');
    host.className = 'ai-technology-groups-host';
    container.append(host);
    return { container, host };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('AI technology group dashboard', () => {
    it('shows the held-out run metrics and explains unavailable values', async () => {
        const { window } = loadPanels({
            telemetryStats: {
                source: 'ai_telemetry_logs',
                modelVersion: null,
                period: { from: '2026-09-01T00:00:00.000Z', to: '2026-11-30T00:00:00.000Z' },
                unattributedTelemetryEvents: 2,
                groups: [
                    {
                        key: 'dn:1000',
                        label: 'DN 1000',
                        kind: 'diameter',
                        telemetryLogs: 12,
                        uniqueWells: 5,
                        uniqueOffers: 4,
                        snapshotConfigurations: 7,
                        aiSuggestLogs: 2,
                        acceptedLogs: 3,
                        rejectedLogs: 1,
                        modifiedLogs: 2,
                        structurallyTrainingEligibleLogs: 8,
                        missingDn: 0,
                        missingWellType: 1,
                        missingFeatureSnapshot: 2,
                        missingComponents: 1,
                        linkedTelemetryEvents: 6,
                        linkedDecisionEvents: { accepted: 2, rejected: 1, modified: 1 },
                        firstSampleAt: '2026-09-01T00:00:00.000Z',
                        lastSampleAt: '2026-11-29T00:00:00.000Z'
                    }
                ]
            },
            runs: [
                {
                    runId: 'run-1',
                    startedAt: '2026-11-29T10:00:00.000Z',
                    modelVersion: 'shared-v1',
                    datasetFingerprint: 'sha256:abcd',
                    groups: {
                        groups: [
                            {
                                key: 'dn:1000',
                                label: 'DN 1000',
                                samples: { train: 80, validation: 10, test: 10 },
                                uniqueWells: { train: 40, validation: 5, test: 5 },
                                uniqueOffers: { train: 30, validation: 4, test: 3 },
                                testMetrics: {
                                    status: 'available',
                                    sampleSize: 10,
                                    positive: 5,
                                    negative: 5,
                                    rocAuc: 0.9,
                                    f1: 0.8
                                }
                            },
                            {
                                key: 'type:styczna',
                                label: 'Styczne',
                                samples: { train: 4, validation: 1, test: 1 },
                                uniqueWells: { train: 4, validation: 1, test: 1 },
                                testMetrics: {
                                    status: 'insufficient_data',
                                    sampleSize: 1,
                                    positive: 1,
                                    negative: 0,
                                    rocAuc: null,
                                    f1: null
                                }
                            }
                        ]
                    }
                }
            ]
        });
        const { container, host } = createContainer();

        window.aiRenderTechnologyGroups(container);
        await tick();

        expect(host.textContent).toContain(
            'Statystyki AI/ML według średnic i grup technologicznych'
        );
        expect(host.querySelector('.ai-technology-groups-selectors')).not.toBeNull();
        expect(host.querySelectorAll('input.form-input.form-input-sm[type="date"]')).toHaveLength(
            2
        );
        expect(
            host.querySelector('input.form-input.form-input-sm[name="modelVersion"]')
        ).not.toBeNull();
        expect(
            host.querySelector(
                '.ai-technology-groups-section[aria-label="Statystyki logów telemetrii według grupy"]'
            )
        ).not.toBeNull();
        expect(host.querySelector('.ai-technology-groups-table--telemetry')).not.toBeNull();
        expect(host.querySelector('.ai-technology-groups-table--training')).not.toBeNull();
        expect(host.querySelector('.ai-technology-groups-table--history')).not.toBeNull();
        expect(host.textContent).toContain('DN 1000');
        expect(host.textContent).toContain('Styczne');
        const firstRowCells = host
            .querySelectorAll('.ai-table')[1]
            ?.querySelector('tbody tr')?.children;
        expect(firstRowCells?.[2].textContent).toBe('40 / 5 / 5');
        expect(firstRowCells?.[3].textContent).toBe('30 / 4 / 3');
        expect(host.textContent).toContain('90%');
        expect(host.textContent).toContain('N/A — niewystarczające dane');
        expect(host.textContent).toContain('Akceptacja użytkownika nie jest Accuracy');
        expect(host.textContent).toContain('Telemetria w okresie');
        expect(host.textContent).toContain('Obie klasy w holdoucie');
        expect(host.textContent).toContain('Historia holdoutu per grupa');

        const groupSelect: any = host.querySelector('[name="group"]');
        groupSelect.value = 'type:styczna';
        groupSelect.dispatchEvent(new Event('change', { bubbles: true }));
        expect(host.textContent).toContain('Styczne');
        expect(
            host.querySelectorAll('.ai-table')[1]?.querySelector('tbody')?.textContent
        ).not.toContain('DN 1000');
    });

    it('applies a bounded period and model version through query parameters', async () => {
        const { window, requests } = loadPanels({ runs: [] });
        const { container, host } = createContainer();
        window.aiRenderTechnologyGroups(container);
        await tick();

        const form: any = host.querySelector('form');
        form.elements.namedItem('from').value = '2026-11-01';
        form.elements.namedItem('to').value = '2026-11-28';
        form.elements.namedItem('modelVersion').value = 'shared-v1';
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await tick();

        expect(requests[1]).toContain('from=');
        expect(requests[1]).toContain('to=');
        expect(requests[1]).toContain('modelVersion=shared-v1');
        expect(host.textContent).toContain('Brak przebiegów treningu');
    });

    it('escapes group labels before rendering them as HTML', async () => {
        const { window } = loadPanels({
            runs: [
                {
                    runId: 'run-xss',
                    startedAt: '2026-11-29',
                    modelVersion: 'v1',
                    groups: {
                        groups: [
                            {
                                key: 'unknown',
                                label: '<img src=x onerror=alert(1)>',
                                samples: { train: 0, validation: 0, test: 0 },
                                uniqueWells: { train: 0, validation: 0, test: 0 },
                                testMetrics: { status: 'insufficient_data', rocAuc: null, f1: null }
                            }
                        ]
                    }
                }
            ]
        });
        const { container, host } = createContainer();

        window.aiRenderTechnologyGroups(container);
        await tick();

        expect(host.querySelector('img')).toBeNull();
        expect(host.textContent).toContain('<img src=x onerror=alert(1)>');
    });
});
