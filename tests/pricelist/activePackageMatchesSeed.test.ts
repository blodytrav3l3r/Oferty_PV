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
        const [config] = artifact.items.lubricant.pricelist_item_lubricant;
        expect(config.productIndex ?? 'Y-S-ADHP').toBe('Y-S-ADHP');
        expect(transformPackageRow('pricelist_item_lubricant', config).productIndex).toBe(
            'Y-S-ADHP'
        );
    });

    it.each(ACTIVE_PACKAGE_TYPES)('%s: sha256 wersji zgadza się z wierszami', (type) => {
        const version = artifact.versions[type];
        expect(packageVersionSha(type, version.id, artifact.items[type])).toBe(version.sha256);
    });

    it('zachowuje poprzedni checksum studni, gdy wersja historyczna nie ma typów uszczelek', () => {
        const version = artifact.versions.studnie;
        const legacyRows = artifact.items.studnie.pricelist_item_studnie.map(
            ({ sealTypeId: _ignored, ...row }) => row
        );

        expect(
            packageVersionSha('studnie', version.id, {
                ...artifact.items.studnie,
                pricelist_item_studnie: legacyRows
            })
        ).toBe('41705f6c179285c2c22749b31adb2b699017cda7cfdb06a11f45af0f79cf0eae');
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
