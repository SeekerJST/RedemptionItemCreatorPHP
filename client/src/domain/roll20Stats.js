// The Roll20 sheet's side of a gear export: `stats` = { attributes, repeating }, keyed by the
// sheet's own attribute and repeating-row field names (docs/roll20_import_contract.md). The sheet
// imports these values as they are; it never re-applies the rules, so everything here is
// resolved: a Weapon Multiplier, not an Attack Multiplier rank.
//
// Only starships so far (contract §4). Weapons and armor (§5) wait on the sheet.

import { relatedRuleRows } from './ruleRows.js';
import { GRADE, GRADE_NAMES } from './rules/common.js';
import { MULTIPLIER_IMPLEMENTATIONS } from './rules/attacks.js';
import {
    COMMUNICATION_IMPLEMENTATIONS,
    DRIVE_IMPLEMENTATIONS,
    LAUNCHERS_PER_INCREMENT,
    LINK_IMPLEMENTATIONS,
} from './rules/systems.js';

/** The sheet's starshipSize select: 1 Small … 5 Colossal (a number, not the word). */
const STARSHIP_SIZE = { SMALL: 1, MEDIUM: 2, LARGE: 3, HUGE: 4, COLOSSAL: 5 };

/** The sheet's weaponType select: Energy, Kinetic, Melee, Exotic. */
const WEAPON_TYPE = {
    energy: 'Energy',
    flare: 'Energy',
    kinetic: 'Kinetic',
    kineticSelfPowered: 'Kinetic',
    tse: 'Melee',
    plasma: 'Exotic',
    plasmaSelfPowered: 'Exotic',
    hyperspace: 'Exotic',
    gravitic: 'Exotic',
    pyre: 'Exotic',
};

/** Area rank = size steps (Small = 1); the sheet's spread select stops at Large. */
const AREA_SPREAD = { 1: 'Small', 2: 'Medium', 3: 'Large' };

const grade = (row) => GRADE_NAMES[row.grade] ?? '';
const name = (table, key, fallback) => table[key]?.name ?? fallback;

/** Drives that never leave a planet, whatever their grade (a Moderate Ground Drive is a big tank). */
const PLANETARY_DRIVES = new Set(['air', 'ground', 'sea', 'biological', 'arboreal']);

/**
 * A starship, for the export: at least Small, not sold per 10 (missiles), with a Drive that leaves
 * the planet (Moderate or Major, not Ground/Sea/Air…) or a crewed Space-scale hull (the Telekinetic
 * Shuttle has no Drive). A ship's accessory (a mounted gun, the Vigilance Missile Module) has neither.
 * The category is free text, so the rows decide. Importing writes the ship's Body, Hull and the
 * rest, so anything that isn't a whole ship must stay out.
 */
export function isStarship(item, related) {
    if (!(String(item.size ?? '').toUpperCase() in STARSHIP_SIZE)) return false;
    if ((item.groupSize ?? 0) > 1) return false;
    const crewed = related.some(({ row }) => row.key === 'lifeSupport');
    return related.some(({ row }) =>
        (row.key === 'drive' && row.grade >= GRADE.MODERATE && !PLANETARY_DRIVES.has(row.implementation)) ||
        (row.key === 'armorRating' && row.grade === GRADE.MAJOR && crewed)
    );
}

/** One starshipWeapons row per mount (an Attack of rank 2 is two turrets, each fired on its own). */
function weaponRows({ row, children }, label) {
    const multiplier = children.find((c) => c.key === 'attackMultiplier');
    const times = 2 + (multiplier?.rank ?? 0);
    const melee = row.key === 'attackMelee';
    const type = melee ? 'Melee' : WEAPON_TYPE[multiplier?.implementation] ?? 'Energy';
    const fields = {
        starshipWeaponName: label || name(MULTIPLIER_IMPLEMENTATIONS, multiplier?.implementation, 'Weapon'),
        starshipWeaponMultiplier: times,
        weaponType: type,
    };
    // A bought Bleed; Plasma's free Bleed is floor(m / 2) at the Attack's scale (spec §5.3).
    const bleed = children.find((c) => c.key === 'bleed');
    if (bleed) Object.assign(fields, { starshipWeaponBleed: bleed.rank, weaponBleedType: grade(bleed) });
    else if (multiplier?.implementation === 'plasma') Object.assign(fields, { starshipWeaponBleed: Math.floor(times / 2), weaponBleedType: grade(row) });
    const area = children.find((c) => c.key === 'area');
    if (area && AREA_SPREAD[area.rank]) fields.starshipWeaponAreaSpread = AREA_SPREAD[area.rank];
    const ammunition = children.find((c) => c.key === 'resource' && c.implementation === 'ammunition');
    if (ammunition) fields.starhshipWeaponAmmo = ammunition.rank * 10; // sic: the sheet's attribute name
    const mounts = Math.max(1, row.rank);
    return Array.from({ length: mounts }, (_, i) => ({
        ...fields,
        starshipWeaponName: mounts > 1 ? `${fields.starshipWeaponName} ${i + 1}` : fields.starshipWeaponName,
    }));
}

/** A tag row for the sheet; ship tags key their type as starshipTagType. */
const tagRow = (tag) => ({
    tagText: tag.TagDesc.trim(),
    tagRank: Math.min(3, Math.max(1, Number(tag.TagRank) || 1)),
    starshipTagType: tag.TagFree ? 'Free' : 'Equipment',
});

/**
 * @param {object} item state from itemReducer
 * @param {object} summary from summarizeItem
 * @param {{attributes: Array}} lookups the reference data (attribute names)
 * @returns {{attributes: object, repeating: object} | null} null when the item isn't a starship
 */
export function starshipStats(item, summary, lookups) {
    const related = relatedRuleRows(item.attributes, lookups.attributes);
    if (!isStarship(item, related)) return null;
    const top = related.filter((entry) => entry.row.parentId == null);
    const ofKey = (...keys) => top.filter((entry) => keys.includes(entry.row.key));
    const anywhere = (key) => related.filter((entry) => entry.row.key === key);
    const systemOf = (id) => {
        const label = summary.attributeSystems.get(id);
        return label && label !== 'Weapons' ? label : '';
    };
    const sumRank = (entries) => entries.reduce((total, { row }) => total + row.rank, 0);

    const slotsOf = (g) => summary.powerSlots.find((s) => s.grade === g)?.available ?? 0;
    const fuel = sumRank(anywhere('resource').filter(({ row, parent }) => row.implementation === 'fuel' && parent?.key !== 'attack'));
    const computer = ofKey('computer').sort((a, b) => b.row.grade - a.row.grade || b.row.rank - a.row.rank)[0]?.row;
    const launchers = ofKey('launchers');
    const launcherCount = sumRank(launchers) * LAUNCHERS_PER_INCREMENT;
    const magazine = sumRank(launchers.flatMap(({ children }) => children.filter((c) => c.key === 'resource').map((row) => ({ row }))));

    // current = max, so the ship imports "full". The current bars are percentages on the sheet.
    const attributes = {
        starshipSize: STARSHIP_SIZE[String(item.size).toUpperCase()],
        starshipBody: summary.body, starshipCurrBody: 100, starshipCurrBodyHdn: summary.body,
        starshipHull: sumRank(ofKey('armorRating')),
        starshipForceField: summary.forceField, starshipForceFieldCurr: summary.forceField,
        starshipFFRegen: sumRank(anywhere('regeneration').filter(({ parent }) => parent?.key === 'forceField')),
        starshipPowerSlots: Math.min(12, slotsOf(GRADE.MAJOR)), // the sheet's count is Major slots, up to 12
        starshipPowerSlotsModerate: slotsOf(GRADE.MODERATE), // no sheet field yet: proposed to the sheet side
        starshipLifeSupport: sumRank(ofKey('lifeSupport')),
        starshipMaxFuel: fuel, starshipCurrFuel: fuel > 0 ? 100 : 0, starshipCurrFuelHdn: fuel,
        starshipCompRank: computer?.rank ?? 0,
        starshipCompScope: computer ? grade(computer) : 'Minor',
        starshipMissileSalvo: launcherCount,
        starshipMissileLaunchers: launcherCount,
        starshipMissileMagazine: magazine * 10, // missiles: 10 per Magazine rank
    };

    const repeating = {
        starshipWeapons: ofKey('attack', 'attackMelee').flatMap((entry) => weaponRows(entry, systemOf(entry.row.id))),
        starshipDrives: ofKey('drive').map(({ row, children }) => ({
            starshipDriveName: `${name(DRIVE_IMPLEMENTATIONS, row.implementation, 'Standard')} Drive`,
            starshipDriveScale: grade(row),
            starshipDriveManeuver: children.find((c) => c.key === 'maneuver')?.rank ?? 0,
            starshipDriveLim: '',
        })),
        starshipComms: ofKey('communication').map(({ row, children }) => ({
            starshipCommsName: name(COMMUNICATION_IMPLEMENTATIONS, row.implementation, 'Communications'),
            starshipCommsScale: grade(row),
            starshipCommsResource: children.find((c) => c.key === 'resource')?.rank ?? 0, // an Ansible's Tangle
        })),
        starshipTasks: anywhere('task').map(({ row }) => ({ starshipTaskName: item.taskNames[row.id] || 'Task', starshipTaskRank: row.rank })),
        starshipLimitation: item.limits.filter((l) => (l.LimitDesc ?? '').trim()).map((l) => ({ starshipLimitationName: l.LimitDesc.trim() })),
        starshipTags: item.tags.filter((t) => (t.TagDesc ?? '').trim()).map(tagRow),
        starshipCapabilities: [
            ...ofKey('antiMissile').map(({ row }) => ({ starshipCapabilitiesName: 'Anti-Missile', starshipCapabilitiesScale: grade(row), starshipCapabilitiesRank: row.rank, starshipCapabilitiesPowerSlots: row.rank })),
            ...ofKey('link').map(({ row }) => ({
                starshipCapabilitiesName: `${name(LINK_IMPLEMENTATIONS, row.implementation, 'Link').replace(/^Link$/, '')} Link`.trim(),
                starshipCapabilitiesScale: grade(row),
                starshipCapabilitiesRank: row.rank,
                starshipCapabilitiesPowerSlots: LINK_IMPLEMENTATIONS[row.implementation]?.drawsPower ? row.rank : 0,
            })),
            ...['cargo', 'hangar', 'manufacture', 'gravityControl', 'neuralInterface'].flatMap((key) => ofKey(key).map(({ row }) => ({
                starshipCapabilitiesName: { cargo: 'Cargo', hangar: 'Hangar', manufacture: 'Manufacture', gravityControl: 'Gravity Control', neuralInterface: 'Neural Interface' }[key],
                starshipCapabilitiesScale: grade(row),
                starshipCapabilitiesRank: row.rank,
            }))),
            // The sheet has no Modifier field: each one goes here, "Gunnery +1".
            ...summary.modifiers.map((m) => ({ starshipCapabilitiesName: `${m.skill} +${m.Rank}`, starshipCapabilitiesScale: GRADE_NAMES[m.grade] ?? 'Minor', starshipCapabilitiesRank: Number(m.Rank) || 0 })),
        ],
    };
    // An empty section adds nothing on import; leave it out.
    for (const key of Object.keys(repeating)) if (repeating[key].length === 0) delete repeating[key];
    return { attributes, repeating };
}
