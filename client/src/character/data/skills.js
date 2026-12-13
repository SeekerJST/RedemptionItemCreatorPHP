// The Stats and Skills of character creation (core rulebook pp159-163).
//
// Every Skill's Target Number is its rank plus two Stats: its group's Stat and its own. `sheet` is
// the value the Roll20 sheet's skill dropdown uses (repeating_skills skillName), for the export.

/** The six Stats, in the book's order. `sheet`: the Roll20 sheet's attribute name (its spelling). */
export const STATS = [
    { key: 'kinesthetic', name: 'Kinesthetic', abbr: 'K', sheet: 'Kinestetic', description: 'Physical strength, agility, endurance' },
    { key: 'logical', name: 'Logical', abbr: 'L', sheet: 'Logical', description: 'Deduction, analysis, decision-making' },
    { key: 'spatial', name: 'Spatial', abbr: 'S', sheet: 'Spatial', description: 'Keen senses, quick reflexes, balance' },
    { key: 'interpersonal', name: 'Interpersonal', abbr: 'IP', sheet: 'Interpersonal', description: 'Social cues, body language, moods' },
    { key: 'introspection', name: 'Introspection', abbr: 'IS', sheet: 'Introspection', description: 'Mental focus, willpower, zen' },
    { key: 'verbal', name: 'Verbal', abbr: 'V', sheet: 'Verbal', description: 'Linguistics, coding, ciphers' },
];
export const STAT_BY_KEY = Object.fromEntries(STATS.map((stat) => [stat.key, stat]));

/** Skill groups and the Stat they share (p160). Professions take Logical plus a Stat chosen with the GM. */
export const SKILL_GROUPS = [
    { key: 'technical', name: 'Technical Skills', stat: 'logical' },
    { key: 'social', name: 'Social Skills', stat: 'interpersonal' },
    { key: 'active', name: 'Active Skills', stat: 'kinesthetic' },
    { key: 'psionic', name: 'Psionic Skills', stat: 'introspection' },
    { key: 'combat', name: 'Combat Skills', stat: 'spatial' },
    { key: 'professions', name: 'Professions', stat: 'logical' },
];

/**
 * stat: the Skill's own Stat (its second; the group gives the first). specialty: needs one, e.g.
 * Engineering (Starship). psionic: needs the [Psionic] Tag (Meditation doesn't). chooseStat: the
 * second Stat is chosen (Profession).
 */
export const SKILLS = [
    { key: 'engineering', name: 'Engineering', group: 'technical', stat: 'spatial', specialty: true, sheet: 'engineering', examples: 'Starship, Ground Craft, Genetic, Electronic, Mechanical' },
    { key: 'science', name: 'Science', group: 'technical', stat: 'verbal', specialty: true, sheet: 'science', examples: 'Archeology, Astronomy, Biology, Chemistry, Physics, Psychology' },
    { key: 'computers', name: 'Computers', group: 'technical', stat: 'verbal', sheet: 'computers' },
    { key: 'drive', name: 'Drive', group: 'technical', stat: 'spatial', sheet: 'drive' },
    { key: 'pilot', name: 'Pilot', group: 'technical', stat: 'spatial', sheet: 'pilot' },
    { key: 'medicine', name: 'Medicine', group: 'technical', stat: 'interpersonal', sheet: 'medicine' },
    { key: 'persuade', name: 'Persuade', group: 'social', stat: 'verbal', sheet: 'persuade' },
    { key: 'socialize', name: 'Socialize', group: 'social', stat: 'logical', sheet: 'socialize' },
    { key: 'diplomacy', name: 'Diplomacy', group: 'social', stat: 'verbal', sheet: 'diplomacy' },
    { key: 'organize', name: 'Organize', group: 'social', stat: 'logical', sheet: 'organize' },
    { key: 'command', name: 'Command', group: 'social', stat: 'spatial', sheet: 'command' },
    { key: 'athletics', name: 'Athletics', group: 'active', stat: 'spatial', sheet: 'athletics' },
    { key: 'stealth', name: 'Stealth', group: 'active', stat: 'logical', sheet: 'stealth' },
    { key: 'meditation', name: 'Meditation', group: 'psionic', stat: 'kinesthetic', sheet: 'meditation' },
    { key: 'clairvoyance', name: 'Clairvoyance', group: 'psionic', stat: 'verbal', psionic: true, sheet: 'clairvoyance' },
    { key: 'energyManipulation', name: 'Energy Manipulation', group: 'psionic', stat: 'logical', psionic: true, sheet: 'energy' },
    { key: 'telekinesis', name: 'Telekinesis', group: 'psionic', stat: 'spatial', psionic: true, sheet: 'telekinesis' },
    { key: 'telepathy', name: 'Telepathy', group: 'psionic', stat: 'interpersonal', psionic: true, sheet: 'telepathy' },
    { key: 'melee', name: 'Melee', group: 'combat', stat: 'kinesthetic', sheet: 'melee' },
    { key: 'firearms', name: 'Firearms', group: 'combat', stat: 'kinesthetic', sheet: 'firearms' },
    { key: 'heavyWeapons', name: 'Heavy Weapons', group: 'combat', stat: 'logical', sheet: 'heavy' },
    { key: 'gunnery', name: 'Gunnery', group: 'combat', stat: 'logical', sheet: 'gunnery' },
    { key: 'tactics', name: 'Tactics', group: 'combat', stat: 'logical', sheet: 'tactics' },
    { key: 'profession', name: 'Profession', group: 'professions', stat: null, chooseStat: true, specialty: true, sheet: 'profession', examples: 'Soldier, Lawyer, Merchant, Spacer' },
];
export const SKILL_BY_KEY = Object.fromEntries(SKILLS.map((skill) => [skill.key, skill]));

/** The two Stats a Skill row adds to its rank: the group's, then its own (or the chosen one). */
export function skillStats(row) {
    const skill = SKILL_BY_KEY[row.key];
    if (!skill) return [];
    const group = SKILL_GROUPS.find((g) => g.key === skill.group);
    return [group.stat, skill.chooseStat ? row.secondStat || null : skill.stat];
}

/** "Engineering (Starship)", "Profession (Soldier)", "Pilot". */
export function skillLabel(row) {
    const name = SKILL_BY_KEY[row.key]?.name ?? row.key;
    return row.specialty ? `${name} (${row.specialty})` : name;
}
