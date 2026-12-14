import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from '@jest/globals';

function loadMlPanels(
    response: unknown,
    modelStatus = { mlOnline: true, modelTrained: true }
): any {
    const code = fs.readFileSync(
        path.resolve(__dirname, '../../public/js/admin/mlPanels.js'),
        'utf8'
    );
    const window: any = {
        AI_ENDPOINTS: {
            drift: '/drift',
            mlStatus: '/ml-status',
            featureImportance: '/feature-importance'
        },
        apiCalls: [] as string[],
        fetchJson: (url: string) => {
            window.apiCalls.push(url);
            return Promise.resolve(url === '/ml-status' ? modelStatus : response);
        },
        aiLoadingHtml: () => '<div>loading</div>',
        aiApiErrorHtml: (error: string) => '<div>error:' + error + '</div>',
        escapeHtml: (value: unknown) => String(value)
    };
    const sandbox = { window, document: {}, setTimeout, clearTimeout };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return window;
}

function createHost() {
    return { innerHTML: '', querySelector: () => null };
}

function render(window: any, renderer: string) {
    const host = createHost();
    const container = {
        innerHTML: '',
        querySelector: () => host
    };
    window[renderer](container);
    return new Promise<string>((resolve) =>
        setTimeout(
            () => resolve(renderer === 'aiRenderDrift' ? host.innerHTML : container.innerHTML),
            0
        )
    );
}

describe('AI dashboard telemetry quality labels', () => {
    it('explains why drift is unavailable when training cohort changed', async () => {
        const window = loadMlPanels({
            feature: [],
            trainingScope: {
                status: 'UNAVAILABLE',
                reason: 'allowlist_scope_changed',
                modelVersion: 'v1'
            },
            prediction: {
                psi: null,
                baselineSamples: 0,
                currentSamples: 0,
                reliability: 'UNAVAILABLE',
                reason: 'insufficient_verified_samples',
                modelVersion: 'v1'
            },
            label: { currentPositiveRate: null, trainingPositiveRate: null, delta: null },
            shadow: {}
        });

        const html = await render(window, 'aiRenderDrift');

        expect(html).toContain(
            'Zakres użytkowników różni się od zakresu użytego przy trenowaniu modelu v1'
        );
        expect(html).toContain('potrzeba co najmniej 20 zweryfikowanych próbek tej wersji modelu');
        expect(html).not.toContain('Uruchom trening aby ustalić rozkłady referencyjne');
    });

    it('explains that starter weights are not trained feature importance', async () => {
        const window = loadMlPanels(
            { error: 'model_untrained' },
            { mlOnline: true, modelTrained: false }
        );

        const html = await render(window, 'aiRenderFeatureImportance');

        expect(html).toContain('Model nie jest wytrenowany');
        expect(html).not.toContain('0.0000');
        expect(window.apiCalls).toEqual(['/ml-status']);
    });

    it('does not request feature importance when there is no active model', async () => {
        const window = loadMlPanels({}, { mlOnline: false, modelTrained: false });

        const html = await render(window, 'aiRenderFeatureImportance');

        expect(html).toContain('Brak aktywnego modelu');
        expect(window.apiCalls).toEqual(['/ml-status']);
    });

    it('loads feature importance after status confirms a trained model', async () => {
        const window = loadMlPanels({
            modelVersion: 'v1',
            features: [{ featureName: 'liczba rur', importance: 0.75 }]
        });

        const html = await render(window, 'aiRenderFeatureImportance');

        expect(html).toContain('Ważność cech aktywnego modelu');
        expect(html).toContain('liczba rur');
        expect(window.apiCalls).toEqual(['/ml-status', '/feature-importance']);
    });

    it('does not show shadow AUC when model lineage cannot be matched', async () => {
        const window = loadMlPanels({
            feature: [],
            trainingScope: { status: 'AVAILABLE', reason: null, modelVersion: 'v1' },
            prediction: { psi: null, baselineSamples: 0, currentSamples: 0 },
            label: {},
            shadow: {
                candidateVersion: 'v2',
                reason: 'legacy_training_lineage',
                shadowAuc: null,
                productionAuc: null,
                samples: 0
            }
        });

        const html = await render(window, 'aiRenderDrift');

        expect(html).toContain('wynik niedostępny — brak zapisanego zakresu trenowania kandydata');
        expect(html).not.toContain('AUC — vs produkcja');
    });
});
