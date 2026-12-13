import { describe, expect, it } from 'vitest';
import { createCharacter } from './rules.js';
import { toRoll20 } from './roll20Export.js';

describe('Roll20 export', () => {
    const character = {
        ...createCharacter(),
        name: 'Victor Cassidey',
        concept: "What You Can't See Can Hurt You",
        trouble: "Trust Me, This'll Be Awesome",
        psionic: 3,
        personalTags: [{ id: 1, text: 'Words Make Less of a Mess', rank: 1 }],
        group: { name: 'DIRT', tags: [{ id: 2, text: 'We Walk in Shadows', rank: 2 }], skills: ['stealth', 'tactics'] },
        stats: { kinesthetic: 4, logical: 4, spatial: 5, interpersonal: 5, introspection: 7, verbal: 5 },
        skills: [
            { id: 's', key: 'stealth', rank: 4, specialty: '' },
            { id: 'e', key: 'energyManipulation', rank: 5, specialty: '' },
            { id: 'p', key: 'profession', rank: 2, specialty: 'Soldier', secondStat: 'kinesthetic' },
        ],
        gear: [{ id: 'g', itemID: 'x', name: 'Personal Psi Link', cr: 2, cc: 3 }],
    };
    const out = toRoll20(character);

    it("uses the sheet's attribute names, including its spellings", () => {
        expect(out.attributes).toMatchObject({ Kinestetic: 4, Logical: 4, Introspection: 7, Concept: character.concept, ConceptRank: 3, TroubleRank: 2, Race: 'Human' });
    });

    it('Group Skills fill the three Group Skill rows; the rest are repeating rows with sheet keys', () => {
        expect(out.attributes).toMatchObject({ grp1SkillName: 'stealth', grp1SkillRank: 4, grp2SkillName: 'tactics', grp2SkillRank: 0 });
        expect(out.repeating.skills).toEqual([
            { skillName: 'energy', specialty: '', skillRank: 5 },
            { skillName: 'profession', specialty: 'Soldier', skillRank: 2, skillSecondary: 'kinestetic' },
        ]);
    });

    it('tags carry their sheet type: Group, Psionic, Personal', () => {
        expect(out.repeating.tags).toEqual([
            { tagText: 'We Walk in Shadows', tagRank: 2, tagType: 'Group' },
            { tagText: 'Psionic', tagRank: 3, tagType: 'Psionic' },
            { tagText: 'Words Make Less of a Mess', tagRank: 1, tagType: 'Personal' },
        ]);
    });

    it("gear goes in the sheet's equipment slots with CC and CR; Character Points spent show in its counters", () => {
        expect(out.attributes).toMatchObject({ EquipmentListOne: 'Personal Psi Link', EquipmentCCOne: 3, EquipmentCROne: 2, GearFP: 3 });
        expect(out.attributes.StrainPerm).toBe(30);
    });
});
