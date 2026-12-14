import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button } from '@svar-ui/react-core';
import { fetchCampaign, fetchCampaignList, setCharacterCampaign } from '../../api/campaignsApi.js';
import { deleteCharacter, fetchCharacter, fetchCharacterList, saveCharacter } from '../../api/charactersApi.js';
import { fetchItemList, saveFile } from '../../api/itemCreatorApi.js';
import { toRoll20 } from '../../character/roll20Export.js';
import { createCharacter, summarizeCharacter } from '../../character/rules.js';
import { characterReducer } from '../../character/state.js';
import { exportFileName } from '../../domain/exportJson.js';
import { clearHashQuery, pageHref, useHashQuery } from '../../hooks/useHashRoute.js';
import { useOptionalSources } from '../../hooks/useOptionalSources.js';
import Panel from '../Panel.jsx';
import CharacterEditor from './CharacterEditor.jsx';
import CharacterSummary from './CharacterSummary.jsx';

/**
 * Tools › Character Creator: Panel.01 lists the signed-in user's characters, Panel.02 builds one
 * (core rulebook pp154-164), Panel.03 sums it up. Saving takes a confirmed account; anyone can
 * build a character and export it for Roll20.
 *
 * Campaigns: a saved character can join one of its owner's campaigns, and then its gear search
 * also offers that campaign's gear list. Another player's character in a shared campaign opens
 * read-only (#/character?view=<id>, from the Campaigns page).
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
    /** Someone else's character, open read-only: { ownerName }; null for your own. */
    const [viewing, setViewing] = useState(null);
    /** The campaign the open character is in: { campaignID, name } or null. */
    const [campaign, setCampaign] = useState(null);
    const [campaignGear, setCampaignGear] = useState([]);
    const [myCampaigns, setMyCampaigns] = useState([]);

    // The user's campaigns, for the picker.
    useEffect(() => {
        const controller = new AbortController();
        fetchCampaignList(controller.signal)
            .then((found) => setMyCampaigns(found.campaigns ?? []))
            .catch(() => setMyCampaigns([]));
        return () => controller.abort();
    }, [user?.id, version]);

    // The open character's campaign gear list (approved gear), offered alongside the catalog.
    useEffect(() => {
        if (!campaign?.campaignID) {
            setCampaignGear([]);
            return undefined;
        }
        const controller = new AbortController();
        fetchCampaign(campaign.campaignID, controller.signal)
            .then((found) =>
                setCampaignGear(
                    found.gear
                        .filter((gear) => gear.status === 'approved')
                        .map((gear) => ({ itemID: gear.itemID, itemName: gear.itemName, itemSize: gear.itemSize, CostRating: gear.CostRating, groupSize: gear.groupSize, source: null, campaign: found.name }))
                )
            )
            .catch(() => setCampaignGear([]));
        return () => controller.abort();
    }, [campaign?.campaignID]);

    const gearChoices = useMemo(() => [...campaignGear, ...catalog], [campaignGear, catalog]);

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
            setViewing(null);
            setCampaign(null);
            dispatch({ type: 'new' });
        });

    const open = (id) =>
        unlessUnsaved(() =>
            run('Loading...', async () => {
                const saved = await fetchCharacter(id);
                dispatch({ type: 'load', characterID: saved.characterID, character: saved.character });
                setViewing(saved.readOnly ? { ownerName: saved.ownerName } : null);
                setCampaign(saved.campaign ?? null);
                return saved.readOnly ? `Viewing ${saved.ownerName}'s ${saved.name}.` : `Loaded ${saved.name}.`;
            })
        );

    // #/character?character=<id> (your own) or ?view=<id> (someone else's), from the Campaigns page.
    const query = useHashQuery();
    const linked = query.character || query.view;
    const openedLink = useRef(null);
    useEffect(() => {
        if (linked && linked !== openedLink.current) {
            openedLink.current = linked;
            clearHashQuery();
            open(linked);
        }
        // Only a new link should open anything; `open` changes every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linked]);

    const moveToCampaign = (campaignID) =>
        run('Moving...', async () => {
            await setCharacterCampaign(character.id, campaignID || null);
            const target = myCampaigns.find((c) => c.campaignID === campaignID) ?? null;
            setCampaign(target && { campaignID: target.campaignID, name: target.name });
            setVersion((v) => v + 1);
            return target ? `${character.name} joined ${target.name}: its gear list is in the gear search.` : `${character.name} isn't in a campaign now.`;
        });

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
    if (viewing) saveHint = `This is ${viewing.ownerName}'s character: only they can change it`;
    else if (!user) saveHint = 'Sign in ([Login], top right) to save characters';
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
                                        <span className="inventory_meta">
                                            {entry.campaignName ? `${entry.campaignName} · ` : ''}Saved {String(entry.updatedAt).slice(0, 10)}
                                        </span>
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
                    <Button type="primary" disabled={busy || !character.id || viewing !== null} onClick={remove} title={viewing ? saveHint : character.id ? 'Delete this character' : 'Only a saved character can be deleted'}>[Delete]</Button>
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
                {viewing ? (
                    <div className="toolbar_message readonly" role="status">
                        {viewing.ownerName}'s character{campaign ? ` in ${campaign.name}` : ''}: read-only. [New] starts one of your own.
                    </div>
                ) : (
                    character.id &&
                    user?.verified &&
                    (myCampaigns.length > 0 || campaign) && (
                        <label className="cc_row cc_campaign">
                            <span>Campaign</span>
                            <select className="rd-field cc_grow" disabled={busy || character.dirty} value={campaign?.campaignID ?? ''} title={character.dirty ? 'Save the character first' : 'A character is in one campaign at a time'} onChange={(e) => moveToCampaign(e.target.value)}>
                                <option value="">None</option>
                                {myCampaigns.map((c) => (
                                    <option key={c.campaignID} value={c.campaignID}>{c.name}</option>
                                ))}
                            </select>
                            {campaign && <a href={pageHref('campaigns', { campaign: campaign.campaignID })}>Open campaign</a>}
                        </label>
                    )
                )}
                <fieldset className="cc_lock" disabled={viewing !== null}>
                    <CharacterEditor character={character} dispatch={dispatch} summary={summary} catalog={gearChoices} sources={sources} />
                </fieldset>
            </Panel>

            <Panel title="Panel.03" size="large">
                <CharacterSummary character={character} summary={summary} errors={errors} />
            </Panel>
        </>
    );
}
