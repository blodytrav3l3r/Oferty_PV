import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const privateContentMarker = new RegExp(
    [String.raw`P\.V\.`, 'Prefa' + 'bet', 'IB' + 'DIM', 'KDW' + 'U', 'AT/2009-03-' + '1733'].join(
        '|'
    ),
    'i'
);

function loadHelpers(file) {
    const context = { window: {} };
    vm.runInNewContext(readFileSync('public/js/' + file, 'utf8'), context);
    return context;
}

test('Przykładowe etykiety i nowe zlecenia nie deklarują certyfikacji producenta', () => {
    const editor = loadHelpers('studnie/printEtykietaHelpers.js');
    const catalog = loadHelpers('spa/zleceniaHelpers.js');
    const orders = loadHelpers('studnie/orderZleceniaHelpers.js');
    for (const dn of [1000, 1200, 1500, 2000, 2500, undefined]) {
        assert.equal(orders.getStudniaDIN(dn), '');
        for (const mark of [editor.getCertificationData(dn), catalog.getCertData(dn)]) {
            assert.equal(mark.text, 'WZÓR');
            assert.equal(mark.alt, '');
        }
    }
});

test('publiczny pakiet dokumentów i cen nie zawiera profilu klienta', () => {
    const files = [
        'src/services/docx/documentProfile.json',
        'data/pricelists/active-pricelists.json',
        'data/seed_rury.json',
        'data/seed_studnie.json',
        'data/seed_preco.json',
        'data/seed_lubricant.json',
        'public/templates/etykieta.html',
        'public/templates/ofertaStudnie.html',
        'public/templates/zlecenie.html',
        'public/templates/warunkiRury.html',
        'public/partials/shared/karta-build-card.html'
    ];

    for (const file of files) {
        const content = readFileSync(file, 'utf8');
        assert.doesNotMatch(content, privateContentMarker, file);
    }

    const profile = JSON.parse(readFileSync(files[0], 'utf8'));
    assert.equal(profile.example, true);
});
