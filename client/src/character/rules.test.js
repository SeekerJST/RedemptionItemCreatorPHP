// The book's sample characters (core pp166-167) as fixtures, plus the pools' edge cases.

import { describe, expect, it } from 'vitest';
import { RACES, RULES, ccOf, createCharacter, skillCosts, summarizeCharacter } from './rules.js';

const skill = (key, rank, extra = {}) => ({ id: key, key, rank, specialty: '', secondStat: '', ...extra });
const tag = (text, rank) => ({ id: text, text, rank });

const DIRT = {
    name: 'DIRT team',
    tags: [tag('We Walk in Shadows', 2), tag("Chaos: It's Not Just a Theory", 2), tag("You're Not Cleared for That", 1)],
    skills: ['stealth', 'heavyWeapons', 'tactics'],
};

/** Lt. Commander Hans Jorggesson (p166). */
function hans() {
    return {
        ...createCharacter(),
        name: 'Hans Jorggesson',
        concept: 'Hippocrates Is Not My CO',
        trouble: 'A Career Redacted',
        race: { key: 'human', custom: '', choice: [] },
        psionic: 1,
        personalTags: [tag("Doctor's Orders", 2), tag("Trust Me, I'm a Doctor", 2), tag('This May Sting a Bit', 1)],
        group: DIRT,
        stats: { kinesthetic: 5, logical: 7, spatial: 5, interpersonal: 7, introspection: 3, verbal: 4 },
        skills: [
            skill('athletics', 3), skill('stealth', 3), skill('medicine', 7), skill('science', 5, { specialty: 'Biology' }),
            skill('command', 6), skill('persuade', 2), skill('firearms', 1), skill('heavyWeapons', 5), skill('melee', 2), skill('tactics', 5),
        ],
        incomeLimited: 1,
    };
}

/** Lt. Commander Victor Cassidey (p167): [Psionic 3], a Telekinetic, Telepath and Energy Manipulator. */
function victor() {
    return {
        ...createCharacter(),
        name: 'Victor Cassidey',
        concept: "What You Can't See Can Hurt You",
        trouble: "Trust Me, This'll Be Awesome",
        psionic: 3,
        personalTags: [tag('I Break the Rules, Not My Concentration', 2), tag('Words Make Less of a Mess', 1), tag('Fast as the Speed of Thought', 1)],
        group: DIRT,
        stats: { kinesthetic: 4, logical: 4, spatial: 5, interpersonal: 5, introspection: 7, verbal: 5 },
        skills: [
            skill('stealth', 4), skill('persuade', 4), skill('meditation', 7), skill('energyManipulation', 5),
            skill('telekinesis', 7), skill('telepathy', 6), skill('heavyWeapons', 2), skill('tactics', 4),
        ],
    };
}

const errors = (summary) => summary.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
const tn = (summary, key) => summary.skills.find((row) => row.key === key).target;

describe('sample character: Hans Jorggesson (p166)', () => {
    const s = summarizeCharacter(hans());

    it('Refresh 4: three unspent Tag Points plus the base 1', () => {
        expect(s.pools.tags.left).toBe(3);
        expect(s.tracks.refresh).toBe(4);
    });

    it('Abilities: Detection 17, Discern 14, Initiative 6', () => {
        expect(s.abilities).toEqual({ detection: 17, discern: 14, initiative: 6 });
    });

    it('Skill target numbers match the sheet (rank + group Stat + own Stat)', () => {
        expect([tn(s, 'athletics'), tn(s, 'medicine'), tn(s, 'science'), tn(s, 'command'), tn(s, 'persuade')]).toEqual([13, 21, 16, 18, 13]);
        expect([tn(s, 'firearms'), tn(s, 'heavyWeapons'), tn(s, 'melee'), tn(s, 'tactics')]).toEqual([11, 17, 12, 17]);
        // The book prints Stealth 13 at rank 3; Kinesthetic 5 + Logical 7 + 3 is 15 (a typo in the sample).
        expect(tn(s, 'stealth')).toBe(15);
    });

    it('Character Points: 12 on Stats, 18 on Skills, 3 on Income, within the 35', () => {
        expect(s.pools.cp.spend).toMatchObject({ stats: 12, skills: 18, tags: 0, income: 3 });
        expect(s.pools.cp.spent).toBe(33);
        expect(errors(s)).toEqual([]);
    });

    it('Body 15 and Strain 10 ([Psionic 1], free for a Human)', () => {
        expect(s.tracks).toMatchObject({ body: 15, strain: 10 });
    });
});

describe('sample character: Victor Cassidey (p167)', () => {
    const s = summarizeCharacter(victor());

    it('[Psionic 3] costs 2 Tag Points (Humans have rank 1 free): Refresh 3', () => {
        expect(s.pools.tags.used).toBe(6);
        expect(s.tracks.refresh).toBe(3);
        expect(s.tracks.strain).toBe(30);
    });

    it('Abilities: Detection 13, Discern 17; Initiative 13 / 3 rounded up', () => {
        // The book prints Initiative 4; the rule (p159) rounds up, which gives 5.
        expect(s.abilities).toEqual({ detection: 13, discern: 17, initiative: 5 });
    });

    it('psionic Skill target numbers', () => {
        expect([tn(s, 'meditation'), tn(s, 'energyManipulation'), tn(s, 'telekinesis'), tn(s, 'telepathy')]).toEqual([18, 16, 19, 18]);
        expect([tn(s, 'stealth'), tn(s, 'persuade'), tn(s, 'heavyWeapons'), tn(s, 'tactics')]).toEqual([12, 14, 11, 13]);
    });

    it('Character Points before his Psi-Link: 8 on Stats, 18 on Skills', () => {
        expect(s.pools.cp.spend).toMatchObject({ stats: 8, skills: 18 });
        expect(errors(s)).toEqual([]);
    });
});

describe('Skill Points and the Group Skill discount (p163)', () => {
    it('25 ranks fit the 25 Skill Points', () => {
        expect(skillCosts([skill('pilot', 7), skill('gunnery', 7), skill('tactics', 7), skill('command', 4)])).toMatchObject({ skillPointsUsed: 25, cpRanks: 0 });
    });

    it('Group Skills buy 2 ranks per point, but only up to rank 4 and for the first 10 points', () => {
        // Three Group Skills at 7: 12 discounted ranks (4 each) for 6 points; 9 more ranks at full price.
        expect(skillCosts([skill('stealth', 7), skill('heavyWeapons', 7), skill('tactics', 7)], ['stealth', 'heavyWeapons', 'tactics']))
            .toMatchObject({ discountedRanks: 12, skillPointsUsed: 15, skillPointsLeft: 10, cpRanks: 0 });
    });

    it('ranks past the Skill Points cost 2 Character Points each', () => {
        const s = summarizeCharacter({ ...createCharacter(), skills: [skill('pilot', 7), skill('gunnery', 7), skill('tactics', 7), skill('command', 7)] });
        expect(s.pools.skills.overflow).toBe(3);
        expect(s.pools.cp.spend.skills).toBe(6);
    });
});

describe('checks', () => {
    it('Personal Tags start at rank 2 at most; [Psionic] may reach 3', () => {
        const s = summarizeCharacter({ ...createCharacter(), personalTags: [tag('Too Good', 3)], psionic: 3 });
        expect(errors(s)).toEqual(['[Too Good] is rank 3: Personal Tags start at rank 2 at most.']);
    });

    it('psionic Skills need [Psionic]; Meditation does not', () => {
        const s = summarizeCharacter({ ...createCharacter(), race: { key: 'chiron', custom: '', choice: [] }, psionic: 0, skills: [skill('telepathy', 1), skill('meditation', 1)] });
        expect(errors(s)).toEqual(['Telepathy needs the [Psionic] Tag.']);
    });

    it('Hadiians cannot take [Psionic]', () => {
        const s = summarizeCharacter({ ...createCharacter(), race: { key: 'hadiian', custom: '', choice: [] }, psionic: 1 });
        expect(errors(s)[0]).toMatch(/^Hadiian can't take the \[Psionic\] Tag/);
    });

    it('[Altered] and [Thral] cost a Tag Point; [Thral] gives [Psionic 1] free', () => {
        const altered = summarizeCharacter({ ...createCharacter(), race: { key: 'altered', custom: '', choice: [] }, psionic: 0 });
        expect(altered.pools.tags.used).toBe(1);
        const thral = summarizeCharacter({ ...createCharacter(), race: { key: 'thral', custom: '', choice: [] }, psionic: 1 });
        expect(thral.pools.tags.used).toBe(1);
        expect(thral.tracks.strain).toBe(10);
    });

    it('a typed-in race is accepted with no rules of its own', () => {
        const s = summarizeCharacter({ ...createCharacter(), race: { key: null, custom: 'Cat Monkey', choice: [] }, psionic: 0 });
        expect(s.raceName).toBe('Cat Monkey');
        expect(s.race).toBeNull();
    });

    it('over budget on Character Points is an error', () => {
        const s = summarizeCharacter({ ...createCharacter(), bodyBought: 8 });
        expect(s.pools.cp.left).toBe(-5);
        expect(errors(s)).toEqual(['5 Character Points over budget (40 of 35 spent).']);
    });

    it('XP adds to the Character Point pool', () => {
        expect(summarizeCharacter({ ...createCharacter(), xp: 6 }).pools.cp.total).toBe(RULES.characterPoints + 6);
    });
});

describe('data', () => {
    it('every race has its Racial Tag rules and write-up', () => {
        expect(RACES.map((race) => race.key)).toEqual(['human', 'abascian', 'havenite', 'altered', 'thral', 'chiron', 'mendicant', 'hadiian', 'kriak', 'sindir', 'teuthid']);
        for (const race of RACES) {
            expect(race.tagRules.length).toBeGreaterThan(300);
            expect(race.description.length).toBeGreaterThan(500);
        }
    });

    it('Character Creation cost from Cost Rating: 1 + 2 + ... + CR', () => {
        expect([0, 1, 2, 3, 4, 7].map(ccOf)).toEqual([0, 1, 3, 6, 10, 28]);
    });
});

describe('XP and bonus points', () => {
    it('bonus points grow each pool; XP and bonus Character Points add to the Character Points', () => {
        const s = summarizeCharacter({ ...createCharacter(), xp: 4, bonus: { characterPoints: 6, tagPoints: 2, statPoints: 1, skillPoints: 5 } });
        expect([s.pools.tags.total, s.pools.stats.total, s.pools.skills.total, s.pools.cp.total]).toEqual([10, 11, 30, 45]);
    });

    it('bonus Tag Points left unspent still go to Refresh', () => {
        expect(summarizeCharacter({ ...createCharacter(), bonus: { tagPoints: 2 } }).tracks.refresh).toBe(RULES.baseRefresh + 10);
    });

    it('bonus Skill Points cover ranks that would otherwise cost Character Points', () => {
        const ranks = [skill('pilot', 7), skill('gunnery', 7), skill('tactics', 7), skill('command', 7)];
        expect(summarizeCharacter({ ...createCharacter(), skills: ranks }).pools.cp.spend.skills).toBe(6);
        expect(summarizeCharacter({ ...createCharacter(), skills: ranks, bonus: { skillPoints: 3 } }).pools.cp.spend.skills).toBe(0);
    });
});
