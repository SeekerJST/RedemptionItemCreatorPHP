import { STATS } from '../../character/data/skills.js';

/** A pool's use as a small bar: used of total, red when over. */
function Pool({ label, used, total, overflow = 0, unit = 'points' }) {
    const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
    return (
        <div className="cc_pool">
            <div className="cc_pool_label">
                <span>{label}</span>
                <span className="rd-number">
                    {used} / {total}
                    {overflow > 0 && <span className="cc_over"> +{overflow} {unit} from CP</span>}
                </span>
            </div>
            <div className="cc_bar" aria-hidden="true">
                <div style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

/** Panel 3 of the Character Creator: the pools, Abilities, Tracks, Target Numbers, and checks. */
export default function CharacterSummary({ character, summary, errors }) {
    const { pools, abilities, tracks } = summary;
    const warnings = summary.issues.length - errors;
    const cpRows = [
        ['Stats', pools.cp.spend.stats],
        ['Skills', pools.cp.spend.skills],
        ['Tags', pools.cp.spend.tags],
        ['Refresh', pools.cp.spend.refresh],
        ['Body', pools.cp.spend.body],
        ['Income', pools.cp.spend.income],
        ['Gear', pools.cp.spend.gear],
    ].filter(([, cp]) => cp > 0);

    return (
        <div className="cc_summary">
            <h2 className="rd-heading">{character.name || 'New character'}</h2>
            <p className="cc_tagline">
                {summary.raceName && <span>[{summary.race?.tag ?? summary.raceName}]</span>}
                {character.concept && <span> [{character.concept} 3]</span>}
                {character.trouble && <span> [{character.trouble} 2]</span>}
            </p>

            <h3 className="rd-heading">Points</h3>
            <Pool label="Tag Points" used={pools.tags.used} total={pools.tags.total} overflow={pools.tags.overflow} unit="ranks" />
            <Pool label="Stat Points" used={pools.stats.used} total={pools.stats.total} overflow={pools.stats.overflow} unit="ranks" />
            <Pool label="Skill Points" used={pools.skills.used} total={pools.skills.total} overflow={pools.skills.overflow} unit="ranks" />
            <Pool label="Character Points" used={pools.cp.spent} total={pools.cp.total} />
            {cpRows.length > 0 && (
                <p className="cc_cp_rows">
                    {cpRows.map(([label, cp]) => (
                        <span key={label}>{label} {cp}</span>
                    ))}
                </p>
            )}

            <h3 className="rd-heading">Stats and Abilities</h3>
            <table className="cc_table">
                <tbody>
                    <tr>
                        {STATS.map((stat) => (
                            <th key={stat.key} title={stat.name}>{stat.abbr}</th>
                        ))}
                    </tr>
                    <tr>
                        {STATS.map((stat) => (
                            <td key={stat.key} className="rd-number">{character.stats[stat.key]}</td>
                        ))}
                    </tr>
                </tbody>
            </table>
            <p className="cc_abilities">
                <span title="Kinesthetic + Logical + Spatial">Detection <b className="rd-number">{abilities.detection}</b></span>
                <span title="Interpersonal + Verbal + Introspection">Discern <b className="rd-number">{abilities.discern}</b></span>
                <span title="Detection / 3, rounded up">Initiative <b className="rd-number">{abilities.initiative}</b></span>
            </p>

            <h3 className="rd-heading">Tracks</h3>
            <p className="cc_abilities">
                <span>Refresh <b className="rd-number">{tracks.refresh}</b></span>
                <span>Body <b className="rd-number">{tracks.body}</b></span>
                <span>Strain <b className="rd-number">{tracks.strain}</b></span>
                {(tracks.incomeLimited > 0 || tracks.incomeUnlimited > 0) && (
                    <span>
                        Income <b className="rd-number">{[tracks.incomeLimited && `Limited ${tracks.incomeLimited}`, tracks.incomeUnlimited && `Unlimited ${tracks.incomeUnlimited}`].filter(Boolean).join(', ')}</b>
                    </span>
                )}
            </p>

            {summary.skills.length > 0 && (
                <>
                    <h3 className="rd-heading">Target Numbers</h3>
                    <table className="cc_table cc_tns">
                        <tbody>
                            {summary.skills
                                .filter((row) => row.key)
                                .map((row) => (
                                    <tr key={row.id}>
                                        <td>{row.label}{row.group ? ' (Group)' : ''}</td>
                                        <td className="rd-number">{row.rank}</td>
                                        <td className="rd-number"><b>{row.target ?? '—'}</b></td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </>
            )}

            <h3 className="rd-heading">Checks</h3>
            {summary.issues.length === 0 ? (
                <p className="cc_ok">✓ Ready: the character follows the creation rules.</p>
            ) : (
                <>
                    <p className="cc_note">{errors} error{errors === 1 ? '' : 's'}, {warnings} note{warnings === 1 ? '' : 's'}</p>
                    <ul className="cc_issues">
                        {summary.issues.map((issue, i) => (
                            <li key={i} className={issue.severity}>{issue.message}</li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}
