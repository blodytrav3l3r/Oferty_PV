import {
    resolveTechnologyGroup,
    resolveTechnologyGroupKey
} from '../../src/services/ml/technologyGroup';

describe('resolveTechnologyGroup', () => {
    it.each([
        [1000, 'standard', 'dn:1000', 'DN 1000'],
        ['DN 1200', 'standard', 'dn:1200', 'DN 1200'],
        ['1500', null, 'dn:1500', 'DN 1500'],
        ['2800', 'standard', 'dn:2800', 'DN 2800']
    ])('classifies nominal diameter %s dynamically', (dn, wellType, key, label) => {
        expect(resolveTechnologyGroup(dn, wellType)).toMatchObject({
            key,
            label,
            kind: 'diameter',
            nominalDn: Number(String(dn).replace(/^DN\s*/i, ''))
        });
    });

    it.each(['styczna', 'styczna_1200'])('keeps %s separate from nominal DN groups', (wellType) => {
        expect(resolveTechnologyGroup(1200, wellType)).toMatchObject({
            key: 'type:styczna',
            kind: 'tangent',
            nominalDn: null
        });
    });

    it('recognizes tangent telemetry encoded in the DN field', () => {
        expect(resolveTechnologyGroup('styczna', null).kind).toBe('tangent');
    });

    it('keeps the confirmed psia buda type distinct within its nominal diameter', () => {
        expect(resolveTechnologyGroup('1000', 'psia_buda')).toMatchObject({
            key: 'type:psia_buda:dn:1000',
            kind: 'special',
            nominalDn: 1000
        });
    });

    it.each([null, undefined, '', '   '])('keeps missing diameter unknown (%s)', (dn) => {
        expect(resolveTechnologyGroup(dn, 'standard')).toMatchObject({
            key: 'data:unknown',
            kind: 'unknown',
            reason: 'missing_dn',
            nominalDn: null
        });
    });

    it.each(['DN xyz', '0', '-1000', 1.5, Number.MAX_SAFE_INTEGER + 1])(
        'reports invalid diameter %s without defaulting it',
        (dn) => {
            expect(resolveTechnologyGroup(dn, 'standard')).toMatchObject({
                key: 'data:invalid',
                kind: 'invalid',
                reason: 'invalid_dn',
                nominalDn: null
            });
        }
    );

    it('does not silently classify an unrecognized well type as standard', () => {
        expect(resolveTechnologyGroup(1000, 'future_type')).toMatchObject({
            key: 'data:unknown_type:dn:1000',
            kind: 'unknown',
            reason: 'unknown_type'
        });
    });

    it.each([
        [1000, 'standard'],
        ['styczna', null],
        [1200, 'psia_buda'],
        [1500, 'future_type'],
        [null, null],
        ['bad', null]
    ])('resolves canonical group keys for %s / %s', (dn, wellType) => {
        const group = resolveTechnologyGroup(dn, wellType);
        expect(resolveTechnologyGroupKey(group.key)).toMatchObject({
            key: group.key,
            label: group.label,
            kind: group.kind
        });
    });
});
