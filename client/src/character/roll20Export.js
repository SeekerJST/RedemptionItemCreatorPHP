// A character as the Roll20 sheet's JSON (F:\Projects\Redemption Roll20 Character): the shape
// RedemptionCharacterExport.js writes, { name, attributes: {attr: value}, repeating: {section: [row]} },
// so the sheet's planned Export/Import tab (its Phase 4) can fill a sheet from it.
//
// Attribute names are the sheet's own, including its spellings (Kinestetic). The sheet's workers
// compute target numbers and point totals from these on open.

import { STATS, SKILL_BY_KEY } from './data/skills.js';
import { summarizeCharacter } from './rules.js';

/** The sheet's ten equipment rows: EquipmentListOne ... EquipmentListTen (with CC and CR). */
const SLOT_NAMES = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export const ROLL20_FORMAT = 'redemption-roll20-sheet';

/**
 * @param {object} character from the character editor (rules.js createCharacter shape)
 * @returns {{ format: string, version: number, name: string, attributes: object, repeating: object, notes: string[] }}
 *          notes: anything the sheet has no place for (e.g. gear past its tenth slot)
 */
export function toRoll20(character) {
    const summary = summarizeCharacter(character);
    const notes = [];
    const attributes = {
        Concept: character.concept,
        ConceptRank: 3,
        Trouble: character.trouble,
        TroubleRank: 2,
        Race: summary.raceName,
        RaceRank: summary.race?.tagRank ?? 1,
        RefreshRating: summary.tracks.refresh,
        BodyMax: summary.tracks.body,
        BodyCurr: summary.tracks.body,
        StrainPerm: summary.tracks.strain,
        StrainCurr: summary.tracks.strain,
        // The sheet's Character Point pool is 35 + XP, so bonus Character Points travel as XP.
        XP: (character.xp || 0) + (character.bonus?.characterPoints || 0),
        // What Character Points bought, in the sheet's own counters (its availFP formula prices them).
        AttribFP: summary.pools.stats.overflow,
        SkillsFP: summary.pools.skills.overflow,
        TagsFP: summary.pools.tags.overflow + (character.refreshBought || 0),
        BodyFP: character.bodyBought || 0,
        IncomeLimFP: character.incomeLimited || 0,
        IncomeFP: character.incomeUnlimited || 0,
        GearFP: summary.pools.cp.spend.gear,
    };
    for (const stat of STATS) {
        attributes[stat.sheet] = character.stats[stat.key];
    }

    // Group Skills go in the sheet's three Group Skill rows; the rest are repeating Skill rows.
    const skillRow = (row) => ({
        skillName: SKILL_BY_KEY[row.key]?.sheet ?? row.key,
        specialty: row.specialty || '',
        skillRank: row.rank || 0,
        ...(SKILL_BY_KEY[row.key]?.chooseStat && row.secondStat ? { skillSecondary: row.secondStat === 'kinesthetic' ? 'kinestetic' : row.secondStat } : {}),
    });
    const groupKeys = character.group.skills.slice(0, 3);
    groupKeys.forEach((key, i) => {
        const row = character.skills.find((s) => s.key === key) ?? { key, rank: 0, specialty: '' };
        const r = skillRow(row);
        attributes[`grp${i + 1}SkillName`] = r.skillName;
        attributes[`grp${i + 1}SkillRank`] = r.skillRank;
        attributes[`grp${i + 1}Specialty`] = r.specialty;
    });
    const skills = character.skills.filter((row) => !groupKeys.includes(row.key)).map(skillRow);

    const tags = [
        ...character.group.tags.map((t) => ({ tagText: t.text, tagRank: t.rank, tagType: 'Group' })),
        ...(character.psionic > 0 ? [{ tagText: 'Psionic', tagRank: character.psionic, tagType: 'Psionic' }] : []),
        ...(summary.race?.extraTags ?? []).map((text) => ({ tagText: text, tagRank: 1, tagType: 'Personal' })),
        ...character.personalTags.map((t) => ({ tagText: t.text, tagRank: t.rank, tagType: 'Personal' })),
    ];

    character.gear.forEach((item, i) => {
        if (i >= SLOT_NAMES.length) return;
        const slot = SLOT_NAMES[i];
        attributes[`EquipmentList${slot}`] = item.groupSize > 1 ? `${item.name} (×${item.groupSize})` : item.name;
        attributes[`EquipmentCC${slot}`] = item.cc;
        attributes[`EquipmentCR${slot}`] = item.cr;
    });
    const extraPools = ['tagPoints', 'statPoints', 'skillPoints'].filter((key) => (character.bonus?.[key] || 0) > 0);
    if (extraPools.length > 0) {
        notes.push(`The sheet has no bonus ${extraPools.map((k) => k.replace('Points', ' Points').replace(/^./, (c) => c.toUpperCase())).join(', ')}: its point counters will show those as overspent.`);
    }
    if (character.gear.length > SLOT_NAMES.length) {
        notes.push(`The sheet has ${SLOT_NAMES.length} equipment slots; ${character.gear.length - SLOT_NAMES.length} item(s) left out.`);
    }

    return { format: ROLL20_FORMAT, version: 1, name: character.name || 'Unnamed character', attributes, repeating: { skills, tags }, notes };
}
