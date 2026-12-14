// The character editor's state: a reducer over the character shape from rules.js.

import { STATS } from './data/skills.js';
import { RULES, ccOf, createCharacter, newId } from './rules.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const int = (value) => Number.parseInt(value, 10) || 0;

/** A saved character back into editor state, filling anything an older save lacks. */
export function fromSaved(characterID, saved) {
    const base = createCharacter();
    return {
        ...base,
        ...saved,
        id: characterID,
        dirty: false,
        race: { ...base.race, ...(saved.race ?? {}) },
        group: { ...base.group, ...(saved.group ?? {}) },
        stats: { ...base.stats, ...(saved.stats ?? {}) },
        bonus: { ...base.bonus, ...(saved.bonus ?? {}) },
    };
}

/**
 * A gear catalog entry (getallitems), or an entry from a campaign's gear list, as a character's gear
 * row. campaign: the campaign's name for campaign gear, so the row still says where it came from
 * after the character moves on.
 */
export function gearFromItem(item) {
    const cr = Number(item.CostRating) || 0;
    const row = { id: newId(), itemID: item.itemID, name: item.itemName, size: item.itemSize, cr, cc: ccOf(cr), groupSize: item.groupSize ?? null };
    return item.campaign ? { ...row, campaign: item.campaign } : row;
}

const LISTS = { personalTags: () => ({ id: newId(), text: '', rank: 1 }), groupTags: () => ({ id: newId(), text: '', rank: 1 }), skills: () => ({ id: newId(), key: '', specialty: '', secondStat: '', rank: 1 }) };

function listOf(character, list) {
    return list === 'groupTags' ? character.group.tags : character[list];
}

function withList(character, list, rows) {
    return list === 'groupTags' ? { ...character, group: { ...character.group, tags: rows } } : { ...character, [list]: rows };
}

export function characterReducer(character, action) {
    switch (action.type) {
        case 'new':
            return createCharacter();
        case 'load':
            return fromSaved(action.characterID, action.character);
        case 'saved':
            return { ...character, id: action.characterID, dirty: false };
        default:
            return { ...edit(character, action), dirty: true };
    }
}

function edit(character, action) {
    switch (action.type) {
        case 'set':
            // name, concept, trouble, background
            return { ...character, [action.field]: action.value };
        case 'setNumber': {
            // psionic, refreshBought, bodyBought, incomeLimited, incomeUnlimited, xp
            const max = action.field === 'psionic' ? RULES.psionicMax : 99;
            return { ...character, [action.field]: clamp(int(action.value), 0, max) };
        }
        case 'setRace': {
            // Choosing a race: [Psionic] follows its free rank unless the player already raised it.
            const race = { key: action.key, custom: action.key ? '' : character.race.custom, choice: [] };
            const free = action.freePsionic ?? 0;
            const psionic = action.noPsionic ? 0 : Math.max(free, character.psionic > 1 ? character.psionic : free);
            return { ...character, race, psionic };
        }
        case 'setRaceCustom':
            return { ...character, race: { key: null, custom: action.value, choice: [] } };
        case 'setRaceChoice':
            return { ...character, race: { ...character.race, choice: action.value } };
        case 'setBonus':
            return { ...character, bonus: { ...character.bonus, [action.pool]: clamp(int(action.value), 0, 999) } };
        case 'setStat':
            return { ...character, stats: { ...character.stats, [action.stat]: clamp(int(action.value), RULES.statMin, RULES.statMax) } };
        case 'setGroup':
            return { ...character, group: { ...character.group, [action.field]: action.value } };
        case 'toggleGroupSkill': {
            const skills = character.group.skills.includes(action.key)
                ? character.group.skills.filter((key) => key !== action.key)
                : [...character.group.skills, action.key].slice(0, RULES.groupSkills);
            return { ...character, group: { ...character.group, skills } };
        }
        case 'addRow':
            return withList(character, action.list, [...listOf(character, action.list), LISTS[action.list]()]);
        case 'updateRow':
            return withList(character, action.list, listOf(character, action.list).map((row) => (row.id === action.id ? { ...row, ...action.values } : row)));
        case 'removeRow':
            return withList(character, action.list, listOf(character, action.list).filter((row) => row.id !== action.id));
        case 'addGear':
            return { ...character, gear: [...character.gear, gearFromItem(action.item)] };
        case 'removeGear':
            return { ...character, gear: character.gear.filter((row) => row.id !== action.id) };
        default:
            return character;
    }
}

/** The Stat keys, for iterating the editor's Stat rows. */
export const STAT_KEYS = STATS.map((stat) => stat.key);
