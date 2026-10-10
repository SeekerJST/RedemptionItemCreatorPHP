import { useEffect, useMemo, useState } from 'react';
import { fetchErrata } from '../../api/resourcesApi.js';
import Panel from '../Panel.jsx';

/**
 * The books the errata cover, in book order. The core rulebook's errata come in four sections;
 * each supplement's errata are one section named after it, with the supplement's own page numbers.
 */
const ERRATA_BOOKS = [
    { key: 'core', label: 'Core Rulebook', sections: ['Combat', 'Item Creation', 'Gear', 'Psionics'] },
    { key: 'deploymentCompanion', label: 'Deployment Companion', sections: ['Deployment Companion'] },
    { key: 'decisiveAction', label: 'Decisive Action', sections: ['Decisive Action'] },
];

const TYPE_LABELS = { rule: 'Rule', stat: 'Stat block', clarification: 'Clarification', replacement: 'Replacement', typo: 'Typo' };

/** "p. 226", "pp. 105–106". */
const pages = (entry) => (entry.pageEnd ? `pp. ${entry.pageStart}–${entry.pageEnd}` : `p. ${entry.pageStart}`);

/**
 * Resources › Errata: Panel.01 lists the books (and the core book's sections); Panel.02 shows the
 * chosen one's errata in book order, with each change as a was → now table.
 */
export default function ErrataPage() {
    const [state, setState] = useState({ entries: null, error: null });
    /** { book } or { book, section }: what Panel.02 shows. */
    const [choice, setChoice] = useState({ book: 'core' });
    const [expanded, setExpanded] = useState(() => new Set(['core']));

    useEffect(() => {
        const controller = new AbortController();
        fetchErrata(controller.signal)
            .then((entries) => setState({ entries, error: null }))
            .catch((e) => e.name !== 'AbortError' && setState({ entries: null, error: e.message }));
        return () => controller.abort();
    }, []);

    const countBy = useMemo(() => {
        const counts = new Map();
        for (const entry of state.entries ?? []) counts.set(entry.section, (counts.get(entry.section) ?? 0) + 1);
        return counts;
    }, [state.entries]);

    const book = ERRATA_BOOKS.find((b) => b.key === choice.book) ?? ERRATA_BOOKS[0];
    const sections = choice.section ? [choice.section] : book.sections;
    const shown = (state.entries ?? []).filter((entry) => sections.includes(entry.section));
    const title = choice.section && book.sections.length > 1 ? `${book.label}: ${choice.section}` : book.label;

    const toggle = (key) =>
        setExpanded((keys) => {
            const next = new Set(keys);
            if (!next.delete(key)) next.add(key);
            return next;
        });

    return (
        <>
            <Panel title="Panel.01" size="small">
                <div className="inventory errata_books" role="navigation" aria-label="Errata by book">
                    <p>Errata</p>
                    <ul className="inventory_tree">
                        {ERRATA_BOOKS.map((b) => {
                            const total = b.sections.reduce((n, s) => n + (countBy.get(s) ?? 0), 0);
                            const current = choice.book === b.key && !choice.section;
                            const hasSections = b.sections.length > 1;
                            return (
                                <li key={b.key} className="inventory_node depth-0">
                                    <button
                                        type="button"
                                        className={current ? 'inventory_group current' : 'inventory_group'}
                                        aria-current={current ? 'true' : undefined}
                                        aria-expanded={hasSections ? expanded.has(b.key) : undefined}
                                        onClick={() => {
                                            setChoice({ book: b.key });
                                            if (hasSections) toggle(b.key);
                                        }}
                                    >
                                        {hasSections && <span className="inventory_twisty" aria-hidden="true">{expanded.has(b.key) ? '▾' : '▸'}</span>}{' '}
                                        {b.label}
                                        <span className="inventory_count"> ({total})</span>
                                    </button>
                                    {hasSections && expanded.has(b.key) && (
                                        <ul className="inventory_list">
                                            {b.sections.map((s) => {
                                                const on = choice.book === b.key && choice.section === s;
                                                return (
                                                    <li key={s}>
                                                        <button
                                                            type="button"
                                                            className={on ? 'inventory_item current' : 'inventory_item'}
                                                            aria-current={on ? 'true' : undefined}
                                                            onClick={() => setChoice({ book: b.key, section: s })}
                                                        >
                                                            <span className="inventory_name">{s}</span>
                                                            <span className="inventory_meta">{countBy.get(s) ?? 0} entries</span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </Panel>

            <Panel title="Panel.02" size="large" className="errata_panel">
                <div className="errata_entries">
                    <h2 className="rd-heading errata_title">{title}</h2>
                    {state.error && <p role="alert">Couldn't load the errata: {state.error}</p>}
                    {!state.error && state.entries === null && <p role="status">Loading the errata...</p>}
                    {state.entries && shown.length === 0 && <p>No errata for this book yet.</p>}
                    {shown.map((entry) => (
                        <ErrataEntry key={entry.id} entry={entry} showSection={!choice.section && book.sections.length > 1} />
                    ))}
                </div>
            </Panel>
        </>
    );
}

function ErrataEntry({ entry, showSection }) {
    const items = entry.changes.filter((c) => c.itemName);
    return (
        <article className="errata_entry">
            <header>
                <span className="errata_page">{pages(entry)}</span>
                <span className="errata_subject">{entry.subject}</span>
                <span className={`errata_type ${entry.type}`}>{TYPE_LABELS[entry.type] ?? entry.type}</span>
                {showSection && <span className="errata_section">{entry.section}</span>}
                <span className="errata_added">{entry.addedOn ? `Added ${entry.addedOn}` : 'Original errata'}</span>
            </header>
            <p>{entry.text}</p>
            {entry.changes.length > 0 && (
                <table className="errata_changes">
                    <thead>
                        <tr>
                            {items.length > 0 && <th>Item</th>}
                            <th>Change</th>
                            <th>Was</th>
                            <th>Now</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entry.changes.map((c, i) => (
                            <tr key={i}>
                                {items.length > 0 && <td>{c.itemName ?? ''}</td>}
                                <td>{c.field}</td>
                                <td className="errata_old">{c.oldValue ?? '—'}</td>
                                <td>{c.newValue}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </article>
    );
}
