import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogItem, catalogLookups } from './catalog.js';
import { itemExport } from './exportJson.js';
import { relatedRuleRows } from './ruleRows.js';
import { isStarship, starshipStats } from './roll20Stats.js';
import { summarizeItem } from './summary.js';

const catalog = JSON.parse(readFileSync(new URL('../../../db/seed/catalog.json', import.meta.url), 'utf-8'));
const itemNamed = (name) => catalogItem(catalog.items.find((entry) => entry.itemName === name));
const statsOf = (name) => {
    const item = itemNamed(name);
    return starshipStats(item, summarizeItem(item, catalogLookups), catalogLookups);
};
const shipLike = (name) => {
    const item = itemNamed(name);
    return isStarship(item, relatedRuleRows(item.attributes, catalogLookups.attributes));
};

describe('Roll20 starship stats (docs/roll20_import_contract.md §4)', () => {
    it('Security Escort/Corsair (p252): every field, as the sheet names it', () => {
        expect(statsOf('Security Escort/Corsair')).toEqual({
            attributes: {
                starshipSize: 3,
                starshipBody: 110, starshipCurrBody: 100, starshipCurrBodyHdn: 110, // 50 + 3 × 20; the bar is a percentage
                starshipHull: 3,
                starshipForceField: 0, starshipForceFieldCurr: 0, starshipFFRegen: 0,
                starshipPowerSlots: 6, // Major only: the Gravitic Drive's 3 and the Fusion supply's 3
                starshipPowerSlotsModerate: 3, // the Reaction Drive's
                starshipLifeSupport: 1,
                starshipMaxFuel: 8, starshipCurrFuel: 100, starshipCurrFuelHdn: 8,
                starshipCompRank: 3, starshipCompScope: 'Moderate',
                starshipMissileSalvo: 0, starshipMissileLaunchers: 0, starshipMissileMagazine: 0,
            },
            repeating: {
                starshipWeapons: [{ starshipWeaponName: 'Main battery', starshipWeaponMultiplier: 4, weaponType: 'Energy' }],
                starshipDrives: [
                    { starshipDriveName: 'Reaction Drive', starshipDriveScale: 'Moderate', starshipDriveManeuver: 3, starshipDriveLim: '' },
                    { starshipDriveName: 'Gravitic Drive', starshipDriveScale: 'Major', starshipDriveManeuver: 0, starshipDriveLim: '' },
                ],
                starshipComms: [{ starshipCommsName: 'Radio', starshipCommsScale: 'Moderate', starshipCommsResource: 0 }],
                starshipLimitation: [{ starshipLimitationName: 'Crew Requirement (2 skeleton, 5 full)' }],
                starshipTags: [
                    { tagText: 'Security', tagRank: 2, starshipTagType: 'Equipment' },
                    { tagText: 'Float Like a Butterfly, Sting Like a Bee', tagRank: 2, starshipTagType: 'Equipment' },
                ],
                starshipCapabilities: [
                    { starshipCapabilitiesName: 'Anti-Missile', starshipCapabilitiesScale: 'Major', starshipCapabilitiesRank: 1, starshipCapabilitiesPowerSlots: 1 },
                    { starshipCapabilitiesName: 'Weapon Link', starshipCapabilitiesScale: 'Minor', starshipCapabilitiesRank: 2, starshipCapabilitiesPowerSlots: 2 },
                    { starshipCapabilitiesName: 'Gunnery +1', starshipCapabilitiesScale: 'Minor', starshipCapabilitiesRank: 1 },
                ],
            },
        });
    });

    it('Redemption-class Frigate (p259): one row per turret, Plasma as Exotic with its Bleed, missiles counted', () => {
        const { attributes, repeating } = statsOf('Redemption-class Frigate');
        expect(attributes).toMatchObject({
            starshipSize: 4, starshipBody: 350, starshipHull: 6, starshipPowerSlots: 9,
            starshipCompRank: 3, starshipCompScope: 'Major', starshipMaxFuel: 7,
            starshipMissileSalvo: 4, starshipMissileLaunchers: 4, starshipMissileMagazine: 60,
        });
        expect(repeating.starshipWeapons).toEqual([1, 2].map((n) => ({
            starshipWeaponName: `Heavy plasma cannon ${n}`, starshipWeaponMultiplier: 8, weaponType: 'Exotic', starshipWeaponBleed: 4, weaponBleedType: 'Major',
        })));
        expect(repeating.starshipDrives.map((d) => [d.starshipDriveName, d.starshipDriveManeuver])).toEqual([['Reaction Drive', 0], ['Gravitic Drive', 3]]);
        expect(repeating.starshipComms).toContainEqual({ starshipCommsName: 'Ansible', starshipCommsScale: 'Major', starshipCommsResource: 5 });
    });

    it('only whole ships: not ship guns, modules, missiles, ground vehicles, or hand weapons', () => {
        for (const name of ['Security Escort/Corsair', 'Telekinetic Shuttle', 'Shohan Dreadnought', 'Recon Drone', 'Phantom Mk. 3']) {
            expect(shipLike(name), name).toBe(true);
        }
        for (const name of ['Heavy Railgun', 'Quad Missile Pack', 'Vigilance Missile Module', 'Grav Missile', 'Assault Platform', 'Plasma Carbine']) {
            expect(shipLike(name), name).toBe(false);
        }
    });

    it('rides in the gear JSON export as `stats`, which the sheet reads when there are no top-level attributes', () => {
        const ship = itemNamed('Security Escort/Corsair');
        const exported = itemExport(ship, summarizeItem(ship, catalogLookups), catalogLookups.attributes);
        expect(exported.stats.attributes.starshipBody).toBe(110);
        expect(exported.attributes).toBeUndefined();

        const carbine = itemNamed('Plasma Carbine');
        expect(itemExport(carbine, summarizeItem(carbine, catalogLookups), catalogLookups.attributes)).not.toHaveProperty('stats');
    });
});
