import { describe, expect, it } from 'vitest';
import { pageHref } from '../hooks/useHashRoute.js';
import { gearFromItem } from './state.js';

describe('gearFromItem', () => {
    const catalogEntry = { itemID: 'a', itemName: 'Gauss Pistol', itemSize: 'SMALL', CostRating: 3, groupSize: null };

    it('turns a catalog entry into a gear row with its Character Creation cost', () => {
        const row = gearFromItem(catalogEntry);
        expect(row).toMatchObject({ itemID: 'a', name: 'Gauss Pistol', size: 'SMALL', cr: 3, groupSize: null });
        expect(row.cc).toBeGreaterThan(0);
        expect(row).not.toHaveProperty('campaign');
    });

    it("keeps the campaign's name on campaign gear, so the row says where it came from", () => {
        expect(gearFromItem({ ...catalogEntry, campaign: 'The Long Dark' }).campaign).toBe('The Long Dark');
    });
});

describe('pageHref', () => {
    it('builds a page address, with parameters when given', () => {
        expect(pageHref('gear')).toBe('#/gear');
        expect(pageHref('gear', { item: 'abc' })).toBe('#/gear?item=abc');
        expect(pageHref('character', { view: 'x y', character: null })).toBe('#/character?view=x+y');
    });
});
