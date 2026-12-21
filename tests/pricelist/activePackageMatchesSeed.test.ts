/**
 * Pakiet instalacyjny (`data/pricelists/active-pricelists.json`) musi nieść
 * dokładnie tę samą treść co `data/seed_*.json` — inaczej świeża instalacja
 * dostaje cennik inny niż widzi aplikacja.
 */
import path from 'node:path';
import {
    ACTIVE_PACKAGE_TYPES,
    packageVersionSha,
    readActivePackage,
    transformPackageRow
} from '../../src/services/pricelist/package';
import { diffPackageRows, seedPackageRows } from '../../src/services/pricelist/drift';

const PACKAGE_PATH = path.join(
    __dirname,
    '..',
    '..',
    'data',
    'pricelists',
    'active-pricelists.json'
);

describe('pakiet aktywnych cenników', () => {
    const artifact = readActivePackage(PACKAGE_PATH);

    it.each(ACTIVE_PACKAGE_TYPES)('%s: treść zgodna z seedem', (type) => {
        const diffs = diffPackageRows(type, seedPackageRows(type), artifact.items[type]);
        expect(diffs.slice(0, 10)).toEqual([]);
        expect(diffs).toHaveLength(0);
    });

    it('stosuje domyślny indeks dla historycznego pakietu bez nowego pola', () => {
        const [{ productIndex: _index, ...legacyConfig }] =
            artifact.items.lubricant.pricelist_item_lubricant;
        expect(transformPackageRow('pricelist_item_lubricant', legacyConfig).productIndex).toBe(
            'Y-S-ADHP'
        );
    });

    it('zachowuje własny indeks środka z pakietu instalacyjnego', () => {
        const [config] = artifact.items.lubricant.pricelist_item_lubricant;
        const custom = { ...config, productIndex: 'DEMO-SMP' };
        expect(transformPackageRow('pricelist_item_lubricant', custom).productIndex).toBe(
            'DEMO-SMP'
        );
    });

    it.each(ACTIVE_PACKAGE_TYPES)('%s: sha256 wersji zgadza się z wierszami', (type) => {
        const version = artifact.versions[type];
        expect(packageVersionSha(type, version.id, artifact.items[type])).toBe(version.sha256);
    });

    it('zachowuje poprzedni checksum studni, gdy wersja historyczna nie ma typów uszczelek', () => {
        // Stały wzorzec nie zależy od katalogu produktów konkretnego klienta.
        const legacyRow = {
            id: 'legacy:ring',
            versionId: 'legacy',
            name: 'Test',
            category: 'Test',
            componentType: 'krag',
            price: '12.00'
        };

        expect(
            packageVersionSha('studnie', legacyRow.versionId, {
                ...artifact.items.studnie,
                pricelist_item_studnie: [legacyRow]
            })
        ).toBe('027d20ea5770d8d194c63c789d615da828c4e0fbab2ff656ef714af8a3c146b6');
    });

    it.each(ACTIVE_PACKAGE_TYPES)('%s: liczności zgodne z wierszami', (type) => {
        for (const [key, expected] of Object.entries(artifact.items[type])) {
            expect(artifact.counts[`${type}.${key}`]).toBe((expected as unknown[]).length);
        }
    });

    it('pakiet świeżej instalacji ma poprawne pasma cen wszystkich kinet', () => {
        const rows = artifact.items.studnie.pricelist_item_studnie as Array<
            Record<string, unknown>
        >;
        const kinety = rows.filter((row) => row.componentType === 'kineta');

        expect(kinety.length).toBeGreaterThan(0);
        for (const kineta of kinety) {
            const hasUsableBand = [1, 2, 3].some((number) => {
                const values = [
                    kineta[`hMin${number}`],
                    kineta[`hMax${number}`],
                    kineta[`cena${number}`]
                ];
                if (values.some((value) => value == null || String(value).trim() === ''))
                    return false;
                const [min, max, price] = values.map(Number);
                return (
                    Number.isFinite(min) &&
                    Number.isFinite(max) &&
                    Number.isFinite(price) &&
                    min <= max &&
                    price >= 0
                );
            });
            expect(hasUsableBand).toBe(true);
        }
    });
});
