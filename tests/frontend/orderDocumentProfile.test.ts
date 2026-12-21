/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

describe('Karta budowy po zmianie profilu dokumentów', () => {
    it('przywraca starsze wartości, po resecie pobiera domyślny transport z szablonu', () => {
        const template = readFileSync('public/partials/shared/karta-build-card.html', 'utf8');
        document.body.innerHTML = template;
        const transport = document.querySelector<HTMLSelectElement>('#step4-rodzaj-transportu')!;
        const transitions = document.querySelector<HTMLSelectElement>('#step4-przejscia-szczelne')!;
        const defaultTransport = transport.querySelector<HTMLOptionElement>('option[selected]')!;
        defaultTransport.value = 'Samochód dostawcy';
        const context = vm.createContext({
            window: { ClientContacts: { kartaBudowy: { restore: jest.fn() } } },
            document,
            step4NextAction: jest.fn(),
            showKartaBudowyCopyPicker: jest.fn()
        });
        vm.runInContext(readFileSync('public/js/studnie/orderKartaBudowy.js', 'utf8'), context);

        context._applyExistingKartaBudowyData({
            rodzajTransportu: 'Transport firmy A',
            przejsciaSzczelne: 'W zakresie firmy A'
        });
        expect(transport.value).toBe('Transport firmy A');
        expect(transitions.value).toBe('W zakresie firmy A');

        context._resetKartaBudowyForm();
        expect(transport.value).toBe('Samochód dostawcy');
        expect(transitions.value).toBe('Nie dotyczy');
        expect(transport.textContent).not.toContain('Transport firmy A');
        expect(transitions.textContent).not.toContain('W zakresie firmy A');
    });
});
