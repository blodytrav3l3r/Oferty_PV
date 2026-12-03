// @ts-nocheck -- vm sandbox, celowy brak typow dla public/js
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import {
    ORDER_CONFIG_ITEM_DTO_FIELDS,
    ORDER_PRZEJSCIE_DTO_FIELDS,
    ORDER_WELL_DTO_FIELDS
} from '../../src/validators/orderSchemas';

function loadOrderDto() {
    const context: any = {
        window: {},
        structuredClone: (obj: any) => JSON.parse(JSON.stringify(obj))
    };
    const code = fs.readFileSync(
        path.join(__dirname, '../../public/js/studnie/orderDto.js'),
        'utf8'
    );
    vm.createContext(context);
    vm.runInContext(code, context);
    return context.window;
}

function fullUiWell() {
    return {
        id: 'well-1',
        name: 'S1',
        dn: '1000',
        rzednaDna: 100.5,
        rzednaWlazu: 103.2,
        magazyn: 'Kluczbork',
        psiaBuda: false,
        stycznaNadbudowa1200: false,
        zakonczenie: 'konus-1',
        zakonczenieByDn: { 1000: 'konus-1' },
        redukcjaDN1000: false,
        redukcjaTargetDN: null,
        wkladkaDennica: 'brak',
        wkladkaNadbudowa: '3mm',
        wkladkaZwienczenie: 'brak',
        wkladkaOsadnikPreco: 'nie',
        wkladkaOsadnikH: 0,
        kineta: 'beton',
        spocznik: 'beton',
        spocznikH: '1/2',
        dennicaMaterial: 'betonowa',
        stopnie: 'drabinka',
        doplata: 0,
        malowanieW: 'brak',
        malowanieWewCena: 0,
        malowanieZ: 'brak',
        malowanieZewCena: 0,
        precoFullHeight: 'nie',
        pehdDiscount: 0,
        autoSelect: true,
        autoLocked: true,
        configSource: 'AUTO',
        config: [
            {
                productId: 'dennica-1',
                quantity: 1,
                frozenPrice: 740,
                frozenPriceBase: 740,
                frozenStandalonePrice: 640,
                frozenName: 'Dennica',
                _elemId: 'el-1'
            },
            { productId: 'krag-1', quantity: 2 }
        ],
        przejscia: [
            {
                productId: 'prz-160',
                dn: '160',
                rzednaWlaczenia: 101.0,
                angle: 90,
                angleExecution: 90,
                angleGony: '100',
                flowType: 'WLOT',
                doplata: 0,
                frozenPrice: 100
            }
        ],
        // --- runtime/cache: NIE mogą opuścić przeglądarki ---
        _lastAutoConfig: JSON.stringify([{ productId: 'x', quantity: 9 }]),
        _lastAutoTelemetryId: 'tel-1',
        _aiRankInfo: { score: 1 },
        _lastSolveInputHash: 'abc',
        __resCache: { big: true },
        _psiaBudaBackup: { kineta: 'beton' },
        configErrors: ['Błąd zapasu'],
        configStatus: 'ERROR',
        wellHeight: 2700,
        type: 'krag',
        warehouse: 'Kluczbork',
        solverCache: { huge: 'x'.repeat(100) },
        renderMeta: { row: 1 },
        telemetry: { events: [1, 2, 3] }
    };
}

describe('orderDto — allowlist transportowa (P0.1)', () => {
    let dto: any;
    beforeAll(() => {
        dto = loadOrderDto();
    });

    test('nie mutuje wejścia i zwraca DTO z polami biznesowymi', () => {
        const well = fullUiWell();
        const out = dto.toWellOrderDTO(well);
        expect(out.id).toBe('well-1');
        expect(out.dn).toBe('1000');
        expect(out.rzednaDna).toBe(100.5);
        expect(out.kineta).toBe('beton');
        expect(out.configSource).toBe('AUTO');
        // wejście nietknięte
        expect(well._lastAutoConfig).toBeDefined();
        expect(well.config).toHaveLength(2);
    });

    test('runtime/cache/telemetry NIE wyciekają do DTO', () => {
        const out = dto.toWellOrderDTO(fullUiWell());
        for (const k of [
            '_lastAutoConfig',
            '_lastAutoTelemetryId',
            '_aiRankInfo',
            '_lastSolveInputHash',
            '__resCache',
            '_psiaBudaBackup',
            'configErrors',
            'configStatus',
            'solverCache',
            'renderMeta',
            'telemetry'
        ]) {
            expect(out).not.toHaveProperty(k);
        }
    });

    test('pola sterujące logiką post-load PRZECHODZĄ do DTO (fix uszczelek)', () => {
        const well = {
            ...fullUiWell(),
            uszczelka: 'SDV',
            stycznaDn: '1000',
            redukcjaMinH: 2500,
            redukcjaZakonczenie: 'red-1',
            redukcjaZakonczenieByDn: { 1000: 'red-1' }
        };
        const out = dto.toWellOrderDTO(well);
        // 'type' też biznesowe (hash solvera, mlDualRanking) — nie runtime
        expect(out.type).toBe('krag');
        expect(out.uszczelka).toBe('SDV');
        expect(out.stycznaDn).toBe('1000');
        expect(out.redukcjaMinH).toBe(2500);
        expect(out.redukcjaZakonczenie).toBe('red-1');
        expect(out.redukcjaZakonczenieByDn).toEqual({ 1000: 'red-1' });
    });

    test('zachowuje _elemId i frozenPrice (PZ + kolumna Ceny z oferty)', () => {
        const out = dto.toWellOrderDTO(fullUiWell());
        expect(out.config[0]._elemId).toBe('el-1');
        expect(out.config[0].frozenPrice).toBe(740);
        expect(out.config[0].frozenPriceBase).toBe(740);
        expect(out.config[0].frozenStandalonePrice).toBe(640);
        expect(out.config[0].frozenName).toBe('Dennica');
        expect(out.przejscia[0].frozenPrice).toBe(100);
        expect(out.przejscia[0].angle).toBe(90);
        expect(out.przejscia[0].flowType).toBe('WLOT');
    });

    test('zachowuje historyczne pola biznesowe studni, config i przejść', () => {
        const well = fullUiWell();
        well.uwagi = 'Uwagi do studni';
        well.warehouse = 'Magazyn historyczny';
        well.wellHeight = 2700;
        well.wkladka = 'legacy';
        well.config[0].autoAdded = true;
        well.config[0].height = 1200;
        well.config[0]._addedAt = 123;
        Object.assign(well.przejscia[0], {
            id: 'transition-1',
            displayIndex: 2,
            tempCategory: 'PVC SN8',
            frozenDrillingPrice: 75,
            frozenDrillingName: 'Wiercenie DN160',
            frozenDrillingDn: '160',
            frozenTransitionPrice: 40,
            spadekKineta: null,
            spadekMufa: null
        });

        const out = dto.toWellOrderDTO(well);

        expect(out).toMatchObject({
            uwagi: 'Uwagi do studni',
            warehouse: 'Magazyn historyczny',
            wellHeight: 2700,
            wkladka: 'legacy'
        });
        expect(out.config[0]).toMatchObject({
            autoAdded: true,
            height: 1200,
            _addedAt: 123
        });
        expect(out.przejscia[0]).toMatchObject({
            id: 'transition-1',
            displayIndex: 2,
            tempCategory: 'PVC SN8',
            frozenDrillingPrice: 75,
            frozenDrillingName: 'Wiercenie DN160',
            frozenDrillingDn: '160',
            frozenTransitionPrice: 40,
            spadekKineta: null,
            spadekMufa: null
        });
    });

    test('zachowuje kolejność pozycji config, ale odcina stan przeciągania i cache', () => {
        const well = fullUiWell();
        well.config.push({
            productId: 'krag-2',
            quantity: 1,
            isPlaceholder: true,
            _addedAt: Date.now(),
            _xp: {}
        });
        const out = dto.toWellOrderDTO(well);
        const last = out.config[out.config.length - 1];
        expect(last).not.toHaveProperty('isPlaceholder');
        expect(last._addedAt).toBeDefined();
        expect(last).not.toHaveProperty('_xp');
        expect(last.productId).toBe('krag-2');
    });

    test('pomija pozycje bez productId i studnie bez obiektu', () => {
        expect(dto.toWellConfigItemDTO(null)).toBeNull();
        expect(dto.toWellConfigItemDTO({ quantity: 2 })).toBeNull();
        expect(dto.toWellPrzejscieDTO({ dn: '160' })).toBeNull();
        expect(dto.toWellOrderDTO(null)).toBeNull();
        expect(dto.toOrderWellsDTO(null)).toEqual([]);
    });

    test('toOrderWellsDTO filtruje puste wpisy, quantity domyślnie 1', () => {
        const out = dto.toOrderWellsDTO([fullUiWell(), null, { dn: '1000', config: [] }]);
        expect(out).toHaveLength(2);
        const noQty = dto.toWellConfigItemDTO({ productId: 'k-1' });
        expect(noQty.quantity).toBe(1);
    });

    test('T6: custom przejście (bez productId) przechodzi do DTO z nazwą i ceną', () => {
        const well = fullUiWell();
        well.przejscia.push({
            id: 'prz-custom',
            productId: '',
            isCustom: true,
            customName: 'Przejście specjalne 315',
            customPrice: 1000,
            dn: '315',
            zapasDol: 240,
            zapasGora: 360,
            zapasDolMin: 100,
            zapasGoraMin: 180,
            rzednaWlaczenia: 101.5,
            angle: 0,
            flowType: 'WLOT'
        });
        const out = dto.toWellOrderDTO(well);
        const custom = out.przejscia.find((p: any) => p.isCustom === true);
        expect(custom).toBeDefined();
        expect(custom.customName).toBe('Przejście specjalne 315');
        expect(custom.customPrice).toBe(1000);
        expect(custom.zapasDol).toBe(240);
        expect(custom.zapasGora).toBe(360);
        expect(custom.zapasDolMin).toBe(100);
        expect(custom.zapasGoraMin).toBe(180);
        expect(custom.productId).toBe('');
        expect(dto.toWellPrzejscieDTO({ dn: '160' })).toBeNull();
    });

    test('T12: allowlista przejść FE = allowlista BE (parity)', () => {
        expect(dto.ORDER_PRZEJSCIE_FIELDS).toEqual([...ORDER_PRZEJSCIE_DTO_FIELDS]);
    });

    test('allowlisty studni i config FE odpowiadają kontraktowi BE', () => {
        expect([...dto.ORDER_WELL_FIELDS].sort()).toEqual([...ORDER_WELL_DTO_FIELDS].sort());
        expect([...dto.ORDER_CONFIG_ITEM_FIELDS].sort()).toEqual(
            [...ORDER_CONFIG_ITEM_DTO_FIELDS].sort()
        );
    });

    test('zachowuje ID_PZK w DTO bez zmiany hasha cenowego', () => {
        const wellWithId = { ...fullUiWell(), ID_PZK: 7001 };
        const dtoWithId = dto.toWellOrderDTO(wellWithId);
        const dtoWithAnotherId = { ...dtoWithId, ID_PZK: 7002 };

        expect(dtoWithId.ID_PZK).toBe(7001);
        expect(dto.wellConfigHash(dtoWithId)).toBe(dto.wellConfigHash(dtoWithAnotherId));
    });

    test('T7: hash widzi cenę/nazwę custom i nie zależy od kolejności przejść', () => {
        const a = fullUiWell();
        a.przejscia.push({
            productId: '',
            isCustom: true,
            customName: 'Spec',
            customPrice: 100,
            dn: '315',
            rzednaWlaczenia: 101.5
        });
        const b = fullUiWell();
        b.przejscia.push({
            productId: '',
            isCustom: true,
            customName: 'Spec',
            customPrice: 150,
            dn: '315',
            rzednaWlaczenia: 101.5
        });
        const hA = dto.wellConfigHash(dto.toWellOrderDTO(a));
        const hB = dto.wellConfigHash(dto.toWellOrderDTO(b));
        expect(hA).not.toBe(hB);

        const reordered = fullUiWell();
        reordered.przejscia = [...reordered.przejscia].reverse();
        expect(dto.wellConfigHash(dto.toWellOrderDTO(reordered))).toBe(
            dto.wellConfigHash(dto.toWellOrderDTO(fullUiWell()))
        );
    });
});
