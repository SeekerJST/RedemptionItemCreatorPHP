// Character creation (core rulebook pp154-164) as pure functions: the pools, what each choice
// costs, the derived Abilities and Tracks, and the checks. The character editor and its summary
// panel show what summarizeCharacter() returns; nothing here touches React or the API.
//
// Pools: Tag Points 8, Stat Points 10, Skill Points 25, then Character Points 35 (+ XP) for
// anything past them. A GM can grant bonus points to any pool (character.bonus). A choice is paid from its own pool first; only the excess costs Character
// Points, at the book's prices (p163).

import racesData from './data/races.json';
import { SKILL_BY_KEY, STATS, skillLabel, skillStats } from './data/skills.js';

export const RACES = racesData.races;
export const RACE_BY_KEY = Object.fromEntries(RACES.map((race) => [race.key, race]));

export const RULES = {
    tagPoints: 8,
    statPoints: 10,
    skillPoints: 25,
    characterPoints: 35,
    statMin: 3,
    statMax: 7,
    skillMax: 7,
    conceptRank: 3,
    troubleRank: 2,
    personalTagMax: 2, // [Psionic] alone may reach 3 at creation
    psionicMax: 3,
    groupTagRanks: 5,
    groupTagMax: 3,
    groupSkills: 3,
    groupDiscountPoints: 10, // the first 10 Skill Points on Group Skills buy 2 ranks each...
    groupDiscountMaxRank: 4, // ...but not past rank 4
    baseRefresh: 1,
    baseBody: 15,
    bodyPerPurchase: 5,
    strainPerPsionic: 10,
};

/** Character Point prices (p163). Gear costs its Character Creation cost (CC). */
export const CP_COST = { skill: 2, stat: 4, tag: 5, refresh: 5, body: 5, incomeLimited: 3, incomeUnlimited: 6 };

/** A Cost Rating's Character Creation cost: 0 at CR 0 or below, else 1 + 2 + ... + CR. */
export const ccOf = (cr) => (cr > 0 ? (cr * (cr + 1)) / 2 : 0);

let nextId = 1;
export const newId = () => `c${Date.now().toString(36)}${(nextId++).toString(36)}`;

export function createCharacter() {
    return {
        id: null, // saved character's ID
        dirty: false,
        name: '',
        concept: '',
        trouble: '',
        /** key: a RACES key, or null for a race typed in `custom`. choice: the race's creation choice. */
        race: { key: 'human', custom: '', choice: [] },
        /** The total [Psionic] rank; a race's free rank (Human, Thral) counts toward it. */
        psionic: 1,
        personalTags: [],
        group: { name: '', tags: [], skills: [] },
        stats: Object.fromEntries(STATS.map((stat) => [stat.key, RULES.statMin])),
        /** { id, key, specialty, secondStat, rank } */
        skills: [],
        refreshBought: 0,
        bodyBought: 0,
        incomeLimited: 0,
        incomeUnlimited: 0,
        /** { id, itemID, name, size, cr, cc, groupSize } from the gear catalog */
        gear: [],
        xp: 0,
        /** Extra points a GM grants beyond the book's starting pools. */
        bonus: { characterPoints: 0, tagPoints: 0, statPoints: 0, skillPoints: 0 },
        background: '',
    };
}

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** The race as chosen: its data (null for a typed-in race) and the name shown. */
export function raceOf(character) {
    const race = character.race?.key ? RACE_BY_KEY[character.race.key] ?? null : null;
    return { race, name: race?.name ?? (character.race?.custom || '').trim() };
}

/** The pool sizes for this character: the book's, plus any bonus points a GM granted. */
export function poolSizes(character) {
    const bonus = (key) => Math.max(0, character.bonus?.[key] || 0);
    return {
        tagPoints: RULES.tagPoints + bonus('tagPoints'),
        statPoints: RULES.statPoints + bonus('statPoints'),
        skillPoints: RULES.skillPoints + bonus('skillPoints'),
        characterPoints: RULES.characterPoints + bonus('characterPoints') + Math.max(0, character.xp || 0),
    };
}

/**
 * Skill Points and Character Points for the Skills. The Group Skill discount (2 ranks per point)
 * applies to the first 10 Skill Points, and only to ranks up to 4 of a Group Skill (p163).
 * `skillPoints`: the pool's size (25, plus any bonus).
 */
export function skillCosts(skills, groupSkills = [], skillPoints = RULES.skillPoints) {
    const total = sum(skills.map((row) => Math.max(0, row.rank || 0)));
    const groupKeys = new Set(groupSkills);
    const discountable = sum(skills.filter((row) => groupKeys.has(row.key)).map((row) => Math.min(Math.max(0, row.rank || 0), RULES.groupDiscountMaxRank)));
    const discountedRanks = Math.min(discountable, 2 * RULES.groupDiscountPoints);
    const discountPoints = Math.ceil(discountedRanks / 2);
    const fullPriceRanks = total - discountedRanks;
    const pointsLeft = skillPoints - discountPoints;
    const cpRanks = Math.max(0, fullPriceRanks - pointsLeft);
    return {
        totalRanks: total,
        discountedRanks,
        skillPointsUsed: Math.min(skillPoints, discountPoints + fullPriceRanks),
        skillPointsLeft: Math.max(0, pointsLeft - fullPriceRanks),
        cpRanks,
    };
}

/**
 * Everything the summary shows and the editor needs: pools, Character Point spending, Abilities,
 * Tracks, each Skill's Target Number, and the rule checks.
 */
export function summarizeCharacter(character) {
    const { race, name: raceName } = raceOf(character);
    const sizes = poolSizes(character);
    const issues = [];
    const error = (message, field) => issues.push({ severity: 'error', message, field });
    const warning = (message, field) => issues.push({ severity: 'warning', message, field });

    // ---- Tags ---------------------------------------------------------------------------------
    const freePsionic = race?.freePsionic ?? 0;
    const psionic = Math.max(0, character.psionic || 0);
    const personalRanks = sum(character.personalTags.map((tag) => Math.max(0, tag.rank || 0)));
    const tagPointsUsed = personalRanks + Math.max(0, psionic - freePsionic) + (race?.tagCost ?? 0);
    const tagOverflow = Math.max(0, tagPointsUsed - sizes.tagPoints);
    const tagPointsLeft = Math.max(0, sizes.tagPoints - tagPointsUsed);
    const refresh = RULES.baseRefresh + tagPointsLeft + (character.refreshBought || 0);

    if (!character.concept.trim()) warning('Give the character a Concept Tag (rank 3): their core concept in one phrase.', 'concept');
    if (!character.trouble.trim()) warning('Give the character a Trouble Tag (rank 2): their internal conflict or motivation.', 'trouble');
    if (!raceName) warning('Choose a race, or type one in.', 'race');
    for (const tag of character.personalTags) {
        if (!tag.text.trim()) warning('A Personal Tag has no text.', 'personalTags');
        if (tag.rank > RULES.personalTagMax) error(`[${tag.text || 'Personal Tag'}] is rank ${tag.rank}: Personal Tags start at rank ${RULES.personalTagMax} at most.`, 'personalTags');
    }
    if (psionic > RULES.psionicMax) error(`[Psionic] can be at most rank ${RULES.psionicMax} at creation.`, 'psionic');
    if (race?.noPsionic && psionic > 0) error(`${race.name} can't take the [Psionic] Tag (with the GM's permission, [Necromancer] instead).`, 'psionic');
    if (psionic < freePsionic && !race?.noPsionic) warning(`${race.name} characters have [Psionic ${freePsionic}] free.`, 'psionic');
    if (race?.choice) {
        const chosen = (character.race.choice ?? []).filter(Boolean);
        const needed = race.choice.kind === 'skill' ? race.choice.count : 1;
        if (chosen.length < needed) warning(`${race.name}: ${race.choice.label}.`, 'race');
    }

    // ---- Group ------------------------------------------------------------------------------
    const groupRanks = sum(character.group.tags.map((tag) => Math.max(0, tag.rank || 0)));
    if (groupRanks > RULES.groupTagRanks) error(`Group Tags have ${groupRanks} ranks; a new group has ${RULES.groupTagRanks}.`, 'group');
    for (const tag of character.group.tags) {
        if (tag.rank > RULES.groupTagMax) error(`[${tag.text || 'Group Tag'}] is rank ${tag.rank}: Group Tags go up to rank ${RULES.groupTagMax}.`, 'group');
    }
    if (character.group.skills.length > RULES.groupSkills) error(`A group has at most ${RULES.groupSkills} Group Skills.`, 'group');
    for (const key of character.group.skills) {
        if (!character.skills.some((row) => row.key === key && row.rank >= 1)) {
            warning(`Group Skill ${SKILL_BY_KEY[key]?.name ?? key}: every member needs at least 1 rank for the group discount.`, 'group');
        }
    }

    // ---- Stats ------------------------------------------------------------------------------
    const stats = character.stats;
    const statRanks = sum(STATS.map((stat) => Math.max(0, (stats[stat.key] ?? RULES.statMin) - RULES.statMin)));
    const statOverflow = Math.max(0, statRanks - sizes.statPoints);
    for (const stat of STATS) {
        const value = stats[stat.key] ?? RULES.statMin;
        if (value < RULES.statMin || value > RULES.statMax) error(`${stat.name} is ${value}: Stats run from ${RULES.statMin} to ${RULES.statMax}.`, 'stats');
    }
    const detection = stats.kinesthetic + stats.logical + stats.spatial;
    const discern = stats.interpersonal + stats.verbal + stats.introspection;
    const abilities = { detection, discern, initiative: Math.ceil(detection / 3) };

    // ---- Skills -----------------------------------------------------------------------------
    const skills = skillCosts(character.skills, character.group.skills, sizes.skillPoints);
    const skillRows = character.skills.map((row) => {
        const statKeys = skillStats(row);
        const target = statKeys.every(Boolean) ? (row.rank || 0) + sum(statKeys.map((key) => stats[key] ?? 0)) : null;
        return { ...row, label: skillLabel(row), statKeys, target, group: character.group.skills.includes(row.key) };
    });
    for (const row of character.skills) {
        const skill = SKILL_BY_KEY[row.key];
        if (!skill) continue;
        if (row.rank > RULES.skillMax) error(`${skillLabel(row)} is rank ${row.rank}: Skills go up to rank ${RULES.skillMax}.`, 'skills');
        if (skill.specialty && !row.specialty?.trim()) warning(`${skill.name} needs a specialty, e.g. ${skill.examples.split(',')[0]}.`, 'skills');
        if (skill.chooseStat && !row.secondStat) warning(`${skillLabel(row)}: choose its second Stat with the GM (Logical + ?).`, 'skills');
        if (skill.psionic && psionic < 1) error(`${skill.name} needs the [Psionic] Tag.`, 'skills');
    }

    // ---- Character Points -------------------------------------------------------------------
    const gearCC = sum(character.gear.map((item) => item.cc || 0));
    const spend = {
        stats: CP_COST.stat * statOverflow,
        skills: CP_COST.skill * skills.cpRanks,
        tags: CP_COST.tag * tagOverflow,
        refresh: CP_COST.refresh * (character.refreshBought || 0),
        body: CP_COST.body * (character.bodyBought || 0),
        income: CP_COST.incomeLimited * (character.incomeLimited || 0) + CP_COST.incomeUnlimited * (character.incomeUnlimited || 0),
        gear: gearCC,
    };
    const cpTotal = sizes.characterPoints;
    const cpSpent = sum(Object.values(spend));
    const cpLeft = cpTotal - cpSpent;
    if (cpLeft < 0) error(`${-cpLeft} Character Point${cpLeft === -1 ? '' : 's'} over budget (${cpSpent} of ${cpTotal} spent).`, 'cp');

    return {
        race,
        raceName,
        pools: {
            tags: { total: sizes.tagPoints, used: Math.min(tagPointsUsed, sizes.tagPoints), left: tagPointsLeft, overflow: tagOverflow },
            stats: { total: sizes.statPoints, used: Math.min(statRanks, sizes.statPoints), left: Math.max(0, sizes.statPoints - statRanks), overflow: statOverflow },
            skills: { total: sizes.skillPoints, used: skills.skillPointsUsed, left: skills.skillPointsLeft, overflow: skills.cpRanks, discountedRanks: skills.discountedRanks },
            cp: { total: cpTotal, spent: cpSpent, left: cpLeft, spend },
            groupTags: { total: RULES.groupTagRanks, used: groupRanks },
        },
        abilities,
        tracks: {
            refresh,
            body: RULES.baseBody + RULES.bodyPerPurchase * (character.bodyBought || 0),
            strain: RULES.strainPerPsionic * psionic,
            incomeLimited: character.incomeLimited || 0,
            incomeUnlimited: character.incomeUnlimited || 0,
        },
        skills: skillRows,
        issues,
    };
}
