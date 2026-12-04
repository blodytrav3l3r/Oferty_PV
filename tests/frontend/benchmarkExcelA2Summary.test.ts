import { execFileSync } from 'node:child_process';
import path from 'node:path';

describe('Excel A2 benchmark conclusion', () => {
    it('reports gains measured during this run', () => {
        const output = execFileSync(
            process.execPath,
            [path.join(process.cwd(), 'scripts/benchmark-excel-a2.mjs')],
            {
                cwd: process.cwd(),
                encoding: 'utf8',
                timeout: 30_000
            }
        );

        const mapGain = output.match(/n=10000\s+indexOf .*?gain ([\d.]+)%/);
        const memoGain = output.match(/no-memo .*?gain ([\d.]+)%/);

        expect(mapGain).not.toBeNull();
        expect(memoGain).not.toBeNull();
        expect(output).toContain(
            `Porównanie wyszukiwania Map przy 10k: poprawa ${mapGain?.[1]}% w tym pomiarze`
        );
        expect(output).toContain(
            `Budowanie kolumn z memo: poprawa ${memoGain?.[1]}% w tym pomiarze`
        );
        expect(output).not.toContain('84% gain przy 10k');
        expect(output).not.toContain('~95% gain');
        expect(output).toContain('renderedRows=5000');
    });
});
