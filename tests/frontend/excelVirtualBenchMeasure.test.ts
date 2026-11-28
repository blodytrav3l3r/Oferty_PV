// eslint-disable-next-line @typescript-eslint/no-require-imports -- vm jest modułem CommonJS
const vm = require('node:vm');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- helper jest CJS (.cjs), nie ESM
const {
    measureFirstRzednaHandler
} = require('../../tests/playwright/excelVirtualBenchMeasure.cjs');

describe('Excel virtual benchmark edit timing', () => {
    test('measures handler execution and confirms the resulting well value', () => {
        const input = { value: '' };
        const well = { rzednaWlazu: 2.0 };
        const wells = [well];
        const row = {
            style: { display: '' },
            getAttribute: () => '0',
            querySelector: () => input
        };
        let time = 100;
        const context = {
            document: {
                querySelectorAll: () => [row]
            },
            performance: {
                now: () => {
                    time += 7;
                    return time;
                }
            },
            wells,
            excelOnRzednaChange: (wIdx: number) => {
                wells[wIdx].rzednaWlazu = Number(input.value);
                time += 13;
            }
        };

        const result = vm.runInNewContext(
            `(${measureFirstRzednaHandler.toString()})(7.7)`,
            context
        );

        expect(result.editHandlerMs).toBe(20);
        expect(result.ok).toBe(true);
        expect(well.rzednaWlazu).toBe(7.7);
    });
});
