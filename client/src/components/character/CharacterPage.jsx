import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { Button } from '@svar-ui/react-core';
import { deleteCharacter, fetchCharacter, fetchCharacterList, saveCharacter } from '../../api/charactersApi.js';
import { fetchItemList, saveFile } from '../../api/itemCreatorApi.js';
import { toRoll20 } from '../../character/roll20Export.js';
import { createCharacter, summarizeCharacter } from '../../character/rules.js';
import { characterReducer } from '../../character/state.js';
import { exportFileName } from '../../domain/exportJson.js';
import { useOptionalSources } from '../../hooks/useOptionalSources.js';
import Panel from '../Panel.jsx';
import CharacterEditor from './CharacterEditor.jsx';
import CharacterSummary from './CharacterSummary.jsx';

/**
 * Tools › Character Creator: Panel.01 lists the signed-in user's characters, Panel.02 builds one
 * (core rulebook pp154-164), Panel.03 sums it up. Saving takes a confirmed account; anyone can
 * build a character and export it for Roll20.
 */
export default function CharacterPage({ user, onLogin }) {
    const [character, dispatch] = useReducer(characterReducer, undefined, createCharacter);
    const summary = useMemo(() => summarizeCharacter(character), [character]);
    const [list, setList] = useState({ items: null, error: null });
    const [version, setVersion] = useState(0);
    const [catalog, setCatalog] = useState([]);
    const { sources } = useOptionalSources();
    const [status, setStatus] = useState(null);
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);

    // The user's characters, reloaded on sign-in/out and after saving or deleting.
    useEffect(() => {
        const controller = new AbortController();
        fetchCharacterList(controller.signal)
            .then((items) => setList({ items, error: null }))
            .catch((e) => e.name !== 'AbortError' && setList({ items: null, error: e.message }));
        return () => controller.abort();
    }, [user?.id, version]);

    // The gear catalog, for buying gear with Character Points.
    useEffect(() => {
        const controller = new AbortController();
        fetchItemList(controller.signal).then(setCatalog).catch(() => {});
        return () => controller.abort();
    }, [user?.id]);

    const run = async (busyText, work) => {
        setConfirm(null);
        setBusy(true);
        setStatus({ kind: 'busy', text: busyText });
        try {
            setStatus({ kind: 'ok', text: await work() });
        } catch (e) {
            setStatus({ kind: 'error', text: e.message });
        } finally {
            setBusy(false);
        }
    };

    const unlessUnsaved = useCallback(
        (action) => (character.dirty ? setConfirm({ message: 'This character has unsaved changes.', actionLabel: 'Discard changes', run: action }) : action()),
        [character.dirty]
    );

    const startNew = () =>
        unlessUnsaved(() => {
            setConfirm(null);
            setStatus(null);
            dispatch({ type: 'new' });
        });

    const open = (id) =>
        unlessUnsaved(() =>
            run('Loading...', async () => {
                const saved = await fetchCharacter(id);
                dispatch({ type: 'load', characterID: saved.characterID, character: saved.character });
                return `Loaded ${saved.name}.`;
            })
        );

    const save = () =>
        run('Saving...', async () => {
            const saved = await saveCharacter(character);
            dispatch({ type: 'saved', characterID: saved.characterID });
            setVersion((v) => v + 1);
            return `Saved ${saved.name}.`;
        });

    const remove = () =>
        setConfirm({
            message: `Delete ${character.name || 'this character'} permanently?`,
            actionLabel: 'Delete',
            run: () =>
                run('Deleting...', async () => {
                    await deleteCharacter(character.id);
                    dispatch({ type: 'new' });
                    setVersion((v) => v + 1);
                    return `Deleted ${character.name}.`;
                }),
        });

    const exportRoll20 = () => {
        const sheet = toRoll20(character);
        saveFile(new Blob([JSON.stringify(sheet, null, 2)], { type: 'application/json' }), exportFileName(character.name || 'character', 'json').replace(/\.json$/, '.roll20.json'));
        setStatus({ kind: 'ok', text: sheet.notes.length ? `Exported. ${sheet.notes.join(' ')}` : 'Exported for Roll20.' });
    };

    let saveHint = null;
    if (!user) saveHint = 'Sign in ([Login], top right) to save characters';
    else if (!user.verified) saveHint = 'Confirm your email to save characters: see [Profile]';
    else if (!character.name.trim()) saveHint = 'Give the character a name to save it';

    const errors = summary.issues.filter((issue) => issue.severity === 'error').length;

    return (
        <>
            <Panel title="Panel.01" size="small">
                <div className="inventory">
                    <p>Characters</p>
                    {!user && (
                        <p className="inventory_note">
                            <button type="button" className="account_link" onClick={onLogin}>Sign in</button> to save characters and see them here. You can build and export one without an account.
                        </p>
                    )}
                    {user && list.error && <p role="alert" className="inventory_note">Couldn't load your characters: {list.error}</p>}
                    {user && list.items?.length === 0 && <p className="inventory_note">No saved characters yet.</p>}
                    {user && list.items?.length > 0 && (
                        <ul className="inventory_list">
                            {list.items.map((entry) => (
                                <li key={entry.characterID}>
                                    <button
                                        type="button"
                                        className={entry.characterID === character.id ? 'inventory_item current' : 'inventory_item'}
                                        aria-current={entry.characterID === character.id ? 'true' : undefined}
                                        onClick={() => open(entry.characterID)}
                                    >
                                        <span className="inventory_name">{entry.name}</span>
                                        <span className="inventory_meta">Saved {String(entry.updatedAt).slice(0, 10)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Panel>

            <Panel title="Panel.02" size="large" className="editor_panel">
                <div className="cc_toolbar">
                    <Button type="primary" disabled={busy} onClick={startNew} title="Start a new character">[New]</Button>
                    <Button type="primary" disabled={busy || saveHint !== null} onClick={save} title={saveHint ?? 'Save this character to your account'}>[Save]</Button>
                    <Button type="primary" disabled={busy || !character.id} onClick={remove} title={character.id ? 'Delete this character' : 'Only a saved character can be deleted'}>[Delete]</Button>
                    <Button type="primary" disabled={busy} onClick={exportRoll20} title="Download the character as JSON for the Roll20 sheet's import">[Export for Roll20]</Button>
                </div>
                {confirm ? (
                    <div className="toolbar_message confirm" role="alertdialog" aria-label={confirm.message}>
                        {confirm.message}&nbsp;
                        <Button type="danger" onClick={confirm.run}>[{confirm.actionLabel}]</Button>&nbsp;
                        <Button onClick={() => setConfirm(null)}>[Cancel]</Button>
                    </div>
                ) : (
                    status && (
                        <div className={`toolbar_message ${status.kind}`} role={status.kind === 'error' ? 'alert' : 'status'}>
                            {status.text}
                        </div>
                    )
                )}
                <CharacterEditor character={character} dispatch={dispatch} summary={summary} catalog={catalog} sources={sources} />
            </Panel>

            <Panel title="Panel.03" size="large">
                <CharacterSummary character={character} summary={summary} errors={errors} />
            </Panel>
        </>
    );
}
