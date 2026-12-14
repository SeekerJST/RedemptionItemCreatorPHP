import { useMemo, useState } from 'react';
import { SKILLS, SKILL_BY_KEY, SKILL_GROUPS, STATS, STAT_BY_KEY } from '../../character/data/skills.js';
import { CP_COST, RACES, RULES, ccOf } from '../../character/rules.js';
import { itemSourceKey, sourceEnabled } from '../../domain/rules/sources.js';

/** A titled block of the character editor, with an optional [+] and a line saying what it costs. */
function Block({ title, note, onAdd, addLabel, children }) {
    return (
        <section className="cc_block">
            <header>
                <h3 className="rd-heading">{title}</h3>
                {note && <span className="cc_note">{note}</span>}
                {onAdd && (
                    <button type="button" className="rd-button cc_add" onClick={onAdd} title={addLabel}>
                        [+]
                    </button>
                )}
            </header>
            {children}
        </section>
    );
}

const RankSelect = ({ value, max = 3, min = 1, onChange, label }) => (
    <select className="rd-field cc_rank" aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
            <option key={n} value={n}>{n}</option>
        ))}
    </select>
);

const Remove = ({ onClick, label }) => (
    <button type="button" className="cc_remove" onClick={onClick} title={label} aria-label={label}>
        ×
    </button>
);

/** A small number field with − and + buttons. */
function Stepper({ value, min = 0, max = 99, onChange, label }) {
    return (
        <span className="cc_stepper">
            <button type="button" aria-label={`Lower ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
            <input className="rd-field rd-number" aria-label={label} value={value} onChange={(e) => onChange(Number.parseInt(e.target.value, 10) || 0)} />
            <button type="button" aria-label={`Raise ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
        </span>
    );
}

/**
 * Panel 2 of the Character Creator: the character, in the book's order (Tags, Stats, Skills,
 * Character Points). Every number shown comes from rules.js (summary).
 */
export default function CharacterEditor({ character, dispatch, summary, catalog, sources }) {
    const set = (field) => (e) => dispatch({ type: 'set', field, value: e.target.value });
    const setNumber = (field) => (value) => dispatch({ type: 'setNumber', field, value });
    const row = (list, id) => (values) => dispatch({ type: 'updateRow', list, id, values });
    const { race } = summary;
    const [showRace, setShowRace] = useState(false);
    const [gearQuery, setGearQuery] = useState('');

    const gearMatches = useMemo(() => {
        const q = gearQuery.trim().toLowerCase();
        if (q.length < 2) return [];
        return catalog
            .filter((item) => sourceEnabled(itemSourceKey(item.source), sources))
            .filter((item) => item.itemName.toLowerCase().includes(q))
            .slice(0, 8);
    }, [gearQuery, catalog, sources]);

    const pools = summary.pools;

    return (
        <div className="cc_editor">
            {/* ---- who ------------------------------------------------------------------------ */}
            <Block title="Character">
                <label className="cc_field">
                    <span>Name</span>
                    <input className="rd-field" value={character.name} maxLength={120} onChange={set('name')} />
                </label>
                <label className="cc_field">
                    <span>Concept Tag <small>(rank 3)</small></span>
                    <input className="rd-field" value={character.concept} placeholder="e.g. If It's Got Wings, I Can Fly It" onChange={set('concept')} />
                </label>
                <label className="cc_field">
                    <span>Trouble Tag <small>(rank 2)</small></span>
                    <input className="rd-field" value={character.trouble} placeholder="e.g. Bad Debts to the Wrong People" onChange={set('trouble')} />
                </label>
            </Block>

            {/* ---- XP and bonus points ------------------------------------------------------------------------ */}
            <Block title="XP and Bonus Points" note="Earned in play, or granted by the GM beyond the starting pools">
                <div className="cc_stats">
                    <label className="cc_stat" title="Experience Points, awarded in play and spent like Character Points (p164)">
                        <span>XP</span>
                        <Stepper value={character.xp} max={999} label="XP" onChange={setNumber('xp')} />
                    </label>
                    {[
                        ['characterPoints', 'Bonus Character Points', `adds to the ${RULES.characterPoints} Character Points`],
                        ['tagPoints', 'Bonus Tag Points', `adds to the ${RULES.tagPoints} Tag Points`],
                        ['statPoints', 'Bonus Stat Points', `adds to the ${RULES.statPoints} Stat Points`],
                        ['skillPoints', 'Bonus Skill Points', `adds to the ${RULES.skillPoints} Skill Points`],
                    ].map(([pool, label, title]) => (
                        <label key={pool} className="cc_stat" title={title}>
                            <span>{label}</span>
                            <Stepper value={character.bonus?.[pool] ?? 0} max={999} label={label} onChange={(value) => dispatch({ type: 'setBonus', pool, value })} />
                        </label>
                    ))}
                </div>
            </Block>

            {/* ---- race ------------------------------------------------------------------------ */}
            <Block title="Race" note={race ? (race.tagCost ? `[${race.tag} ${race.tagRank}]: costs ${race.tagCost} Tag Point` : `[${race.tag}]: free`) : 'Racial Tag'}>
                <div className="cc_row">
                    <select
                        className="rd-field"
                        aria-label="Race"
                        value={character.race.key ?? ''}
                        onChange={(e) => {
                            const picked = RACES.find((r) => r.key === e.target.value);
                            dispatch({ type: 'setRace', key: picked?.key ?? null, freePsionic: picked?.freePsionic ?? 0, noPsionic: picked?.noPsionic ?? false });
                        }}
                    >
                        {RACES.map((r) => (
                            <option key={r.key} value={r.key}>{r.name}</option>
                        ))}
                        <option value="">Other (type it in)</option>
                    </select>
                    {!character.race.key && (
                        <input className="rd-field" aria-label="Race name" placeholder="Race, e.g. Digital Intelligence" value={character.race.custom} onChange={(e) => dispatch({ type: 'setRaceCustom', value: e.target.value })} />
                    )}
                    {race && (
                        <button type="button" className="account_link" onClick={() => setShowRace((v) => !v)} aria-expanded={showRace}>
                            {showRace ? 'Hide' : 'Show'} the {race.name} write-up
                        </button>
                    )}
                </div>
                {race?.choice?.kind === 'option' && (
                    <label className="cc_field">
                        <span>{race.choice.label}</span>
                        <select className="rd-field" value={character.race.choice[0] ?? ''} onChange={(e) => dispatch({ type: 'setRaceChoice', value: [e.target.value] })}>
                            <option value="">Choose…</option>
                            {race.choice.options.map((o) => (
                                <option key={o}>{o}</option>
                            ))}
                        </select>
                    </label>
                )}
                {race?.choice?.kind === 'skill' && (
                    <label className="cc_field">
                        <span>{race.choice.label}</span>
                        <span className="cc_row">
                            {Array.from({ length: race.choice.count }, (_, i) => (
                                <select
                                    key={i}
                                    className="rd-field"
                                    aria-label={`${race.name} Skill ${i + 1}`}
                                    value={character.race.choice[i] ?? ''}
                                    onChange={(e) => {
                                        const next = [...character.race.choice];
                                        next[i] = e.target.value;
                                        dispatch({ type: 'setRaceChoice', value: next });
                                    }}
                                >
                                    <option value="">Choose a Skill…</option>
                                    {SKILLS.map((s) => (
                                        <option key={s.key} value={s.key}>{s.name}</option>
                                    ))}
                                </select>
                            ))}
                        </span>
                    </label>
                )}
                {race && showRace && (
                    <div className="cc_race_text">
                        <h4>[{race.tag}] <small>core p{race.tagRulesPage}</small></h4>
                        <p>{race.tagRules}</p>
                        {race.extraTags.length > 0 && <p><b>Also gains:</b> {race.extraTags.map((t) => `[${t}]`).join(', ')}</p>}
                        <h4>The {race.name} <small>core p{race.descriptionPage}</small></h4>
                        <p className="cc_prose">{race.description}</p>
                    </div>
                )}
            </Block>

            {/* ---- tags ------------------------------------------------------------------------ */}
            <Block
                title="Personal Tags"
                note={`Tag Points: ${pools.tags.used} of ${pools.tags.total}${pools.tags.left ? ` · ${pools.tags.left} left → Refresh` : ''}${pools.tags.overflow ? ` · ${pools.tags.overflow} more at ${CP_COST.tag} CP each` : ''}`}
                onAdd={() => dispatch({ type: 'addRow', list: 'personalTags' })}
                addLabel="Add a Personal Tag"
            >
                <div className="cc_row">
                    <span className="cc_tag">[Psionic]</span>
                    <RankSelect value={character.psionic} min={0} max={RULES.psionicMax} label="[Psionic] rank" onChange={setNumber('psionic')} />
                    <span className="cc_note">
                        {race?.noPsionic ? `${race.name} can't take it` : race?.freePsionic ? `rank ${race.freePsionic} free for ${race.name}` : 'needed for Psionic Skills; +10 Strain per rank'}
                    </span>
                </div>
                {character.personalTags.map((tag) => (
                    <div className="cc_row" key={tag.id}>
                        <input className="rd-field cc_grow" aria-label="Personal Tag" placeholder="e.g. Gun In, Blood Out" value={tag.text} onChange={(e) => row('personalTags', tag.id)({ text: e.target.value })} />
                        <RankSelect value={tag.rank} max={RULES.personalTagMax} label="Rank" onChange={(rank) => row('personalTags', tag.id)({ rank })} />
                        <Remove label="Remove this Tag" onClick={() => dispatch({ type: 'removeRow', list: 'personalTags', id: tag.id })} />
                    </div>
                ))}
            </Block>

            {/* ---- group ------------------------------------------------------------------------ */}
            <Block
                title="Group"
                note={`Group Tags: ${pools.groupTags.used} of ${pools.groupTags.total} ranks · Group Skills: ${character.group.skills.length} of ${RULES.groupSkills}`}
                onAdd={() => dispatch({ type: 'addRow', list: 'groupTags' })}
                addLabel="Add a Group Tag"
            >
                <label className="cc_field">
                    <span>Group name</span>
                    <input className="rd-field" value={character.group.name} placeholder="e.g. DIRT team" onChange={(e) => dispatch({ type: 'setGroup', field: 'name', value: e.target.value })} />
                </label>
                {character.group.tags.map((tag) => (
                    <div className="cc_row" key={tag.id}>
                        <input className="rd-field cc_grow" aria-label="Group Tag" placeholder="e.g. We Walk in Shadows" value={tag.text} onChange={(e) => row('groupTags', tag.id)({ text: e.target.value })} />
                        <RankSelect value={tag.rank} max={RULES.groupTagMax} label="Rank" onChange={(rank) => row('groupTags', tag.id)({ rank })} />
                        <Remove label="Remove this Group Tag" onClick={() => dispatch({ type: 'removeRow', list: 'groupTags', id: tag.id })} />
                    </div>
                ))}
                <div className="cc_chips" role="group" aria-label="Group Skills">
                    {SKILLS.map((s) => {
                        const on = character.group.skills.includes(s.key);
                        return (
                            <button
                                key={s.key}
                                type="button"
                                className={on ? 'cc_chip on' : 'cc_chip'}
                                aria-pressed={on}
                                disabled={!on && character.group.skills.length >= RULES.groupSkills}
                                onClick={() => dispatch({ type: 'toggleGroupSkill', key: s.key })}
                            >
                                {s.name}
                            </button>
                        );
                    })}
                </div>
            </Block>

            {/* ---- stats ------------------------------------------------------------------------ */}
            <Block
                title="Stats"
                note={`Stat Points: ${pools.stats.used} of ${pools.stats.total}${pools.stats.overflow ? ` · ${pools.stats.overflow} more at ${CP_COST.stat} CP each` : ''} · ${RULES.statMin} to ${RULES.statMax}`}
            >
                <div className="cc_stats">
                    {STATS.map((stat) => (
                        <label key={stat.key} className="cc_stat" title={stat.description}>
                            <span>{stat.name}</span>
                            <Stepper value={character.stats[stat.key]} min={RULES.statMin} max={RULES.statMax} label={stat.name} onChange={(value) => dispatch({ type: 'setStat', stat: stat.key, value })} />
                        </label>
                    ))}
                </div>
            </Block>

            {/* ---- skills ------------------------------------------------------------------------ */}
            <Block
                title="Skills"
                note={`Skill Points: ${pools.skills.used} of ${pools.skills.total}${pools.skills.discountedRanks ? ` (${pools.skills.discountedRanks} Group Skill ranks at 2 per point)` : ''}${pools.skills.overflow ? ` · ${pools.skills.overflow} more ranks at ${CP_COST.skill} CP each` : ''}`}
                onAdd={() => dispatch({ type: 'addRow', list: 'skills' })}
                addLabel="Add a Skill"
            >
                {summary.skills.map((skillRow) => {
                    const skill = SKILL_BY_KEY[skillRow.key];
                    const update = row('skills', skillRow.id);
                    return (
                        <div className="cc_row" key={skillRow.id}>
                            <select className="rd-field cc_skill" aria-label="Skill" value={skillRow.key} onChange={(e) => update({ key: e.target.value })}>
                                <option value="">Choose a Skill…</option>
                                {SKILL_GROUPS.map((group) => (
                                    <optgroup key={group.key} label={`${group.name} (${STAT_BY_KEY[group.stat].name})`}>
                                        {SKILLS.filter((s) => s.group === group.key).map((s) => (
                                            <option key={s.key} value={s.key}>{s.name}{s.psionic ? ' [Psionic]' : ''}</option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                            {skill?.specialty && (
                                <input className="rd-field cc_specialty" aria-label="Specialty" placeholder={skill.examples.split(',')[0]} title={`e.g. ${skill.examples}`} value={skillRow.specialty} onChange={(e) => update({ specialty: e.target.value })} />
                            )}
                            {skill?.chooseStat && (
                                <select className="rd-field cc_specialty" aria-label="Second Stat" value={skillRow.secondStat} onChange={(e) => update({ secondStat: e.target.value })}>
                                    <option value="">Logical + ?</option>
                                    {STATS.filter((s) => s.key !== 'logical').map((s) => (
                                        <option key={s.key} value={s.key}>Logical + {s.name}</option>
                                    ))}
                                </select>
                            )}
                            <RankSelect value={skillRow.rank} max={RULES.skillMax} label="Rank" onChange={(rank) => update({ rank })} />
                            <span className="cc_tn" title={skillRow.statKeys.every(Boolean) ? `Rank ${skillRow.rank} + ${skillRow.statKeys.map((k) => STAT_BY_KEY[k].name).join(' + ')}` : 'Choose a second Stat'}>
                                TN {skillRow.target ?? '—'}
                            </span>
                            {skillRow.group && <span className="cc_badge" title="Group Skill">G</span>}
                            <Remove label="Remove this Skill" onClick={() => dispatch({ type: 'removeRow', list: 'skills', id: skillRow.id })} />
                        </div>
                    );
                })}
            </Block>

            {/* ---- character points ------------------------------------------------------------------------ */}
            <Block title="Character Points" note={`${pools.cp.spent} of ${pools.cp.total} spent · ${pools.cp.left} left`}>
                <div className="cc_stats">
                    <label className="cc_stat" title={`${CP_COST.refresh} CP each`}>
                        <span>Extra Refresh</span>
                        <Stepper value={character.refreshBought} label="Extra Refresh" onChange={setNumber('refreshBought')} />
                    </label>
                    <label className="cc_stat" title={`${CP_COST.body} CP per +${RULES.bodyPerPurchase} Body`}>
                        <span>Extra Body (+{RULES.bodyPerPurchase})</span>
                        <Stepper value={character.bodyBought} label="Extra Body" onChange={setNumber('bodyBought')} />
                    </label>
                    <label className="cc_stat" title={`${CP_COST.incomeLimited} CP per rank: needs a job or similar`}>
                        <span>Income: Limited</span>
                        <Stepper value={character.incomeLimited} label="Limited Income" onChange={setNumber('incomeLimited')} />
                    </label>
                    <label className="cc_stat" title={`${CP_COST.incomeUnlimited} CP per rank: dividends, royalties`}>
                        <span>Income: Unlimited</span>
                        <Stepper value={character.incomeUnlimited} label="Unlimited Income" onChange={setNumber('incomeUnlimited')} />
                    </label>
                </div>
            </Block>

            {/* ---- gear ------------------------------------------------------------------------ */}
            <Block title="Gear" note={`${pools.cp.spend.gear} CP (each item's Character Creation cost)`}>
                <div className="cc_gear_search">
                    <input className="rd-field cc_grow" aria-label="Find gear" placeholder="Find gear in the catalog, e.g. gauss pistol" value={gearQuery} onChange={(e) => setGearQuery(e.target.value)} />
                    {gearMatches.length > 0 && (
                        <ul className="cc_gear_matches">
                            {gearMatches.map((item) => (
                                <li key={item.itemID}>
                                    <button type="button" onClick={() => { dispatch({ type: 'addGear', item }); setGearQuery(''); }}>
                                        {item.itemName} <small>{item.itemSize} · CR {item.CostRating} · CC {ccOf(Number(item.CostRating) || 0)}{item.campaign ? ` · ${item.campaign}` : ''}</small>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {character.gear.map((item) => (
                    <div className="cc_row" key={item.id}>
                        <span className="cc_grow">{item.name}</span>
                        <span className="cc_note">CR {item.cr} · CC {item.cc}{item.campaign ? ` · from ${item.campaign}` : ''}</span>
                        <Remove label="Remove this item" onClick={() => dispatch({ type: 'removeGear', id: item.id })} />
                    </div>
                ))}
            </Block>

            {/* ---- background ------------------------------------------------------------------------ */}
            <Block title="Background">
                <textarea className="rd-field cc_background" rows={6} placeholder="History, appearance, relationships, role in the group" value={character.background} onChange={set('background')} />
            </Block>
        </div>
    );
}
