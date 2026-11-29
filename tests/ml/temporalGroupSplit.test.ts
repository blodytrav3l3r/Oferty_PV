import {
    resolveLabelAvailableAt,
    splitChronologicalGroups
} from '../../src/services/ml/temporalGroupSplit';

function sample(
    sampleId: string,
    day: number,
    overrides: Partial<{
        offerId: string | null;
        wellId: string | null;
        labelAvailableAt: string | null;
    }> = {}
) {
    return {
        sampleId,
        offerId: overrides.offerId === undefined ? `offer-${sampleId}` : overrides.offerId,
        wellId: overrides.wellId === undefined ? `well-${sampleId}` : overrides.wellId,
        labelAvailableAt:
            overrides.labelAvailableAt === undefined
                ? new Date(Date.UTC(2026, 0, day)).toISOString()
                : overrides.labelAvailableAt
    };
}

describe('splitChronologicalGroups', () => {
    it('keeps connected offer and well samples in one chronological partition', () => {
        const samples = Array.from({ length: 40 }, (_, index) => {
            const day = index + 1;
            return [
                sample(`a-${day}`, day, { offerId: `offer-${day}`, wellId: `well-${day}` }),
                sample(`b-${day}`, day, { offerId: `offer-${day}`, wellId: `well-${day}-second` })
            ];
        }).flat();

        const result = splitChronologicalGroups(samples);

        expect(result.status).toBe('ready');
        expect(result.train).toHaveLength(56);
        expect(result.validation).toHaveLength(12);
        expect(result.test).toHaveLength(12);
        const splitByOffer = new Map<string, Set<string>>();
        for (const [split, rows] of Object.entries({
            train: result.train,
            validation: result.validation,
            test: result.test
        })) {
            for (const row of rows) {
                const offerId = row.offerId;
                if (!offerId) continue;
                const splits = splitByOffer.get(offerId) ?? new Set<string>();
                splits.add(split);
                splitByOffer.set(offerId, splits);
            }
        }
        expect([...splitByOffer.values()].every((splits) => splits.size === 1)).toBe(true);
        expect(
            Date.parse(result.train[result.train.length - 1].labelAvailableAt ?? '')
        ).toBeLessThan(Date.parse(result.validation[0].labelAvailableAt ?? ''));
        expect(
            Date.parse(result.validation[result.validation.length - 1].labelAvailableAt ?? '')
        ).toBeLessThan(Date.parse(result.test[0].labelAvailableAt ?? ''));
    });

    it('purges a connected group that crosses a chronological boundary', () => {
        const rows = Array.from({ length: 20 }, (_, index) => sample(`row-${index}`, index + 1));
        rows[14] = { ...rows[14], offerId: rows[13].offerId };

        const result = splitChronologicalGroups(rows);

        expect(result.status).toBe('ready');
        expect(result.diagnostics.purgedGroups).toBe(1);
        expect(result.diagnostics.purgedSamples).toBe(2);
        expect(
            [...result.train, ...result.validation, ...result.test].some(
                (row) => row.sampleId === 'row-13' || row.sampleId === 'row-14'
            )
        ).toBe(false);
    });

    it('excludes samples without proven label time or complete group identity', () => {
        const rows = [
            sample('kept', 1),
            sample('no-time', 2, { labelAvailableAt: null }),
            sample('bad-time', 3, { labelAvailableAt: 'not-a-date' }),
            sample('no-offer', 4, { offerId: null }),
            sample('no-well', 5, { wellId: '   ' })
        ];

        const result = splitChronologicalGroups(rows);

        expect(result.status).toBe('ready');
        expect(result.diagnostics.excludedMissingLabelTime).toBe(2);
        expect(result.diagnostics.excludedInvalidGroupIdentity).toBe(2);
        expect([...result.train, ...result.validation, ...result.test]).toHaveLength(1);
    });

    it('reports excluded and purged sample counts by the captured technology group', () => {
        const rows = Array.from({ length: 20 }, (_, index) => ({
            ...sample(`group-${index}`, index + 1),
            technologyGroupKey: index % 2 ? 'dn:1200' : 'dn:1000'
        }));
        rows[14] = { ...rows[14], offerId: rows[13].offerId };
        rows.push(
            {
                ...sample('missing-time-group', 21, { labelAvailableAt: null }),
                technologyGroupKey: 'type:styczna'
            },
            {
                ...sample('invalid-identity-group', 22, { wellId: null }),
                technologyGroupKey: 'type:psia_buda:dn:1000'
            }
        );

        const result = splitChronologicalGroups(rows);

        expect(result.diagnostics.excludedByTechnologyGroup).toEqual({
            'dn:1000': { missingLabelTime: 0, invalidGroupIdentity: 0, purgedSamples: 1 },
            'dn:1200': { missingLabelTime: 0, invalidGroupIdentity: 0, purgedSamples: 1 },
            'type:styczna': { missingLabelTime: 1, invalidGroupIdentity: 0, purgedSamples: 0 },
            'type:psia_buda:dn:1000': {
                missingLabelTime: 0,
                invalidGroupIdentity: 1,
                purgedSamples: 0
            }
        });
    });

    it('produces deterministic splits independent of input order', () => {
        const rows = Array.from({ length: 30 }, (_, index) => sample(`row-${index}`, index + 1));

        expect(splitChronologicalGroups(rows)).toEqual(
            splitChronologicalGroups([...rows].reverse())
        );
    });

    it('fails closed when sample IDs are duplicated', () => {
        const rows = [sample('duplicate', 1), sample('duplicate', 2)];

        expect(splitChronologicalGroups(rows)).toMatchObject({
            status: 'skipped',
            reason: 'duplicate_sample_identity'
        });
    });
});

describe('resolveLabelAvailableAt', () => {
    const event = (eventType: string, day: number) => ({
        eventType,
        createdAt: new Date(Date.UTC(2026, 0, day)).toISOString()
    });

    it('uses only an exact, timestamped event consistent with the current label', () => {
        expect(resolveLabelAvailableAt('ACCEPTED', [event('label_accept', 3)])).toBe(
            event('label_accept', 3).createdAt
        );
        expect(resolveLabelAvailableAt('REJECTED', [event('label_reject', 4)])).toBe(
            event('label_reject', 4).createdAt
        );
        expect(resolveLabelAvailableAt('MODIFIED', [event('label_modify', 5)])).toBe(
            event('label_modify', 5).createdAt
        );
    });

    it('requires an ordered modification and acceptance for accepted-after-modification', () => {
        expect(
            resolveLabelAvailableAt('ACCEPTED_AFTER_MODIFICATION', [
                event('label_modify', 2),
                event('label_accept', 3)
            ])
        ).toBe(event('label_accept', 3).createdAt);
        expect(
            resolveLabelAvailableAt('ACCEPTED_AFTER_MODIFICATION', [
                event('label_accept', 2),
                event('label_modify', 3)
            ])
        ).toBeNull();
    });

    it('fails closed for missing, malformed, or contradictory feedback history', () => {
        expect(resolveLabelAvailableAt('ACCEPTED', [])).toBeNull();
        expect(resolveLabelAvailableAt('ACCEPTED', [event('label_reject', 2)])).toBeNull();
        expect(
            resolveLabelAvailableAt('MODIFIED', [
                { eventType: 'label_modify', createdAt: 'invalid' }
            ])
        ).toBeNull();
        expect(resolveLabelAvailableAt('NO_FEEDBACK', [event('label_accept', 2)])).toBeNull();
        expect(
            resolveLabelAvailableAt('REJECTED', [
                event('label_accept', 2),
                event('label_reject', 2)
            ])
        ).toBeNull();
    });

    it('does not trust public event names even with a forged internal reason', () => {
        const forgedEvent = { ...event('accept', 3), changeReason: 'offer_saved_user_accept' };

        expect(resolveLabelAvailableAt('ACCEPTED', [forgedEvent])).toBeNull();
    });
});
