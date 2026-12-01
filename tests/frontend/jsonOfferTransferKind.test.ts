// @ts-nocheck
import fs from 'fs';
import path from 'path';
import vm from 'vm';

function loadTransfer() {
    const context: any = { window: {}, fetch: jest.fn() };
    vm.createContext(context);
    vm.runInContext(
        fs.readFileSync(path.join(__dirname, '../../public/js/shared/formatters.js'), 'utf8'),
        context
    );
    const code = fs.readFileSync(
        path.join(__dirname, '../../public/js/import-export/shared/jsonOfferTransfer.js'),
        'utf8'
    );
    vm.runInContext(code, context, { filename: 'jsonOfferTransfer.js' });
    return context.window.JsonOfferTransfer;
}

describe('jsonOfferTransfer — kind transferu (sok-* + kompatybilność wsteczna)', () => {
    it('eksport JSON usuwa ułamki grosza z cen PEHD w zagnieżdżonych zamówieniach', () => {
        const context: any = { window: {}, fetch: jest.fn() };
        context.Blob = class {
            constructor(parts: string[]) {
                context.exportText = parts[0];
            }
        };
        context.URL = { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} };
        context.document = {
            createElement: () => ({ click: () => {} }),
            body: { appendChild: () => {}, removeChild: () => {} }
        };
        context.setTimeout = () => {};
        vm.createContext(context);
        vm.runInContext(
            fs.readFileSync(path.join(__dirname, '../../public/js/shared/formatters.js'), 'utf8'),
            context
        );
        vm.runInContext(
            fs.readFileSync(
                path.join(__dirname, '../../public/js/import-export/shared/jsonOfferTransfer.js'),
                'utf8'
            ),
            context
        );

        context.window.JsonOfferTransfer.downloadFile({
            order: {
                items: [
                    {
                        pehdCostPerUnit: 1061.1000000000001,
                        frozenPriceBase: '10.075',
                        quantity: 1.234
                    }
                ]
            }
        });

        expect(JSON.parse(context.exportText).order.items[0]).toEqual({
            pehdCostPerUnit: 1061.1,
            frozenPriceBase: 10.08,
            quantity: 1.234
        });
    });

    it('eksportuje aktualny kind oferty i zamówienia', () => {
        const transfer = loadTransfer();
        expect(transfer.buildPayload('rury', {}, []).kind).toBe('sok-offer-transfer');
        expect(transfer.buildOrderPayload('rury', {}).kind).toBe('sok-order-transfer');
    });

    it('pobiera do eksportu tylko zamówienia powiązane z wybraną ofertą', async () => {
        const orders = [{ id: 'order-1' }];
        const fetch = jest
            .fn()
            .mockResolvedValue({ ok: true, json: async () => ({ data: orders }) });
        const context: any = { window: {}, fetch };
        vm.createContext(context);
        vm.runInContext(
            fs.readFileSync(
                path.join(__dirname, '../../public/js/import-export/shared/jsonOfferTransfer.js'),
                'utf8'
            ),
            context
        );

        await expect(
            context.window.JsonOfferTransfer.fetchOrders('rury', 'offer-1')
        ).resolves.toEqual(orders);
        expect(fetch).toHaveBeenCalledWith('/api/orders-rury?ids=offer-1', {
            credentials: 'include'
        });
    });

    it('zgłasza błąd, jeśli nie można pobrać zamówień oferty', async () => {
        const fetch = jest.fn().mockResolvedValue({ ok: false });
        const context: any = { window: {}, fetch };
        vm.createContext(context);
        vm.runInContext(
            fs.readFileSync(
                path.join(__dirname, '../../public/js/import-export/shared/jsonOfferTransfer.js'),
                'utf8'
            ),
            context
        );

        await expect(
            context.window.JsonOfferTransfer.fetchOrders('rury', 'offer-1')
        ).rejects.toThrow('Nie udało się pobrać zamówień powiązanych z ofertą');
    });

    it('akceptuje aktualny i historyczny kind oferty', () => {
        const transfer = loadTransfer();
        const kinds = ['sok-offer-transfer', 'witros-offer-transfer'];
        for (const kind of kinds) {
            expect(
                transfer.validatePayload({ kind, schemaVersion: 1, module: 'rury', offer: {} })
            ).toBe(true);
        }
    });

    it('akceptuje aktualny i historyczny kind zamówienia', () => {
        const transfer = loadTransfer();
        const kinds = ['sok-order-transfer', 'witros-order-transfer'];
        for (const kind of kinds) {
            expect(
                transfer.validateOrderPayload({ kind, schemaVersion: 1, module: 'rury', order: {} })
            ).toBe(true);
        }
    });

    it('odrzuca nieznany kind z komunikatem o nagłówku kind', () => {
        const transfer = loadTransfer();
        const payload = { kind: 'inny-transfer', schemaVersion: 1, module: 'rury' };
        expect(() => transfer.validatePayload({ ...payload, offer: {} })).toThrow(/kind/);
        expect(() => transfer.validateOrderPayload({ ...payload, order: {} })).toThrow(/kind/);
    });

    it('rozpoznaje typ transferu niezależnie od wariantu kind', () => {
        const transfer = loadTransfer();
        expect(transfer.isOfferKind('sok-offer-transfer')).toBe(true);
        expect(transfer.isOfferKind('witros-offer-transfer')).toBe(true);
        expect(transfer.isOfferKind('witros-order-transfer')).toBe(false);
        expect(transfer.isOrderKind('sok-order-transfer')).toBe(true);
        expect(transfer.isOrderKind('witros-order-transfer')).toBe(true);
        expect(transfer.isOrderKind('sok-offer-transfer')).toBe(false);
    });
});
