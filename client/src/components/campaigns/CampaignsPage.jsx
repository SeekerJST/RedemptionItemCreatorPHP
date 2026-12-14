import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@svar-ui/react-core';
import {
    deleteCampaign,
    fetchCampaign,
    fetchCampaignList,
    inviteToCampaign,
    leaveCampaign,
    removeGear,
    removeMember,
    respondToInvite,
    reviewGear,
    revokeInvite,
    saveCampaign,
    setCharacterCampaign,
    submitGear,
} from '../../api/campaignsApi.js';
import { fetchCharacterList } from '../../api/charactersApi.js';
import { fetchItemList } from '../../api/itemCreatorApi.js';
import { clearHashQuery, pageHref, useHashQuery } from '../../hooks/useHashRoute.js';
import Panel from '../Panel.jsx';

/** One titled block, styled like the Character Creator's. */
function Block({ title, note, children }) {
    return (
        <section className="cc_block">
            <header>
                <h3 className="rd-heading">{title}</h3>
                {note && <span className="cc_note">{note}</span>}
            </header>
            {children}
        </section>
    );
}

const day = (value) => String(value ?? '').slice(0, 10);

/**
 * Tools › Campaigns. Panel.01: your campaigns and the invitations waiting for you. Panel.02: the
 * open campaign (its GM edits it, invites players, and can take players or characters out; a player
 * brings characters in or leaves). Panel.03: its gear list: what the GM approved, what's waiting for
 * review, and submitting gear you built.
 *
 * user: who's signed in (undefined while loading). onLogin(): opens the sign-in form.
 */
export default function CampaignsPage({ user, onLogin }) {
    const [list, setList] = useState({ campaigns: null, invites: [], error: null });
    const [version, setVersion] = useState(0);
    const [openId, setOpenId] = useState(null); // a campaign's ID, 'new', or null
    const [campaign, setCampaign] = useState(null);
    const [status, setStatus] = useState(null);
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);
    const query = useHashQuery();
    const handledOpen = useRef(null);

    // #/campaigns?campaign=<id> (after accepting an invitation) opens that campaign.
    useEffect(() => {
        if (query.campaign && query.campaign !== handledOpen.current) {
            handledOpen.current = query.campaign;
            setOpenId(query.campaign);
            setVersion((v) => v + 1); // the list too: it just gained this campaign
            clearHashQuery();
        }
    }, [query.campaign]);

    useEffect(() => {
        const controller = new AbortController();
        fetchCampaignList(controller.signal)
            .then((found) => setList({ ...found, error: null }))
            .catch((e) => e.name !== 'AbortError' && setList({ campaigns: null, invites: [], error: e.message }));
        return () => controller.abort();
    }, [user?.id, version]);

    useEffect(() => {
        if (!openId || openId === 'new' || !user?.id) {
            setCampaign(null);
            return undefined;
        }
        const controller = new AbortController();
        fetchCampaign(openId, controller.signal)
            .then(setCampaign)
            .catch((e) => {
                if (e.name !== 'AbortError') {
                    setCampaign(null);
                    setStatus({ kind: 'error', text: e.message });
                }
            });
        return () => controller.abort();
    }, [openId, user?.id, version]);

    /** Runs an API call with the buttons disabled; its message (or error) goes in the status line. */
    const run = useCallback(async (work) => {
        setConfirm(null);
        setBusy(true);
        setStatus({ kind: 'busy', text: 'Working...' });
        try {
            const text = await work();
            setStatus(text ? { kind: 'ok', text } : null);
            setVersion((v) => v + 1);
        } catch (e) {
            setStatus({ kind: 'error', text: e.message });
        } finally {
            setBusy(false);
        }
    }, []);

    const answerInvite = (invite, accept) =>
        run(async () => {
            const result = await respondToInvite({ inviteID: invite.inviteID }, accept);
            if (accept) setOpenId(invite.campaignID);
            return result.message;
        });

    const canWrite = user?.verified === true;

    return (
        <>
            <Panel title="Panel.01" size="small">
                <div className="inventory">
                    <p>Campaigns</p>
                    {!user && (
                        <p className="inventory_note">
                            <button type="button" className="account_link" onClick={onLogin}>Sign in</button> to run a campaign or join one.
                        </p>
                    )}
                    {user && !user.verified && <p className="inventory_note">Confirm your email (see [Profile]) to start or join a campaign.</p>}
                    {user && list.error && <p role="alert" className="inventory_note">Couldn't load your campaigns: {list.error}</p>}
                    {list.invites.length > 0 && (
                        <div className="camp_invites">
                            <p className="inventory_note">Invitations</p>
                            {list.invites.map((invite) => (
                                <div key={invite.inviteID} className="camp_invite">
                                    <span>
                                        <strong>{invite.campaignName}</strong>, run by {invite.gmName}
                                    </span>
                                    <span>
                                        <button type="button" className="rd-button" disabled={busy} onClick={() => answerInvite(invite, true)}>[Accept]</button>{' '}
                                        <button type="button" className="rd-button" disabled={busy} onClick={() => answerInvite(invite, false)}>[Decline]</button>
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                    {user && list.campaigns?.length === 0 && <p className="inventory_note">You're not in any campaigns yet.</p>}
                    {list.campaigns?.length > 0 && (
                        <ul className="inventory_list">
                            {list.campaigns.map((entry) => (
                                <li key={entry.campaignID}>
                                    <button
                                        type="button"
                                        className={entry.campaignID === openId ? 'inventory_item current' : 'inventory_item'}
                                        aria-current={entry.campaignID === openId ? 'true' : undefined}
                                        onClick={() => {
                                            setStatus(null);
                                            setOpenId(entry.campaignID);
                                        }}
                                    >
                                        <span className="inventory_name">{entry.name}</span>
                                        <span className="inventory_meta">
                                            {entry.isGM ? 'You run it' : `GM: ${entry.gmName}`} · {entry.memberCount} {entry.memberCount === 1 ? 'member' : 'members'}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {canWrite && (
                        <p>
                            <button type="button" className="rd-button" onClick={() => { setStatus(null); setOpenId('new'); }}>[New campaign]</button>
                        </p>
                    )}
                </div>
            </Panel>

            <Panel title="Panel.02" size="large" className="editor_panel">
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
                {openId === 'new' && canWrite && (
                    <CampaignForm
                        busy={busy}
                        onSave={(fields) =>
                            run(async () => {
                                const saved = await saveCampaign(fields);
                                setOpenId(saved.campaignID);
                                return `Started ${saved.name}. Invite your players below.`;
                            })
                        }
                    />
                )}
                {openId !== 'new' && !campaign && (
                    <p className="cc_note camp_empty">
                        A campaign gathers a GM's players, their characters, and the gear the GM allows. Open one from Panel.01, or start
                        your own with [New campaign]: you'll be its GM.
                    </p>
                )}
                {campaign && (
                    <CampaignDetails
                        key={campaign.campaignID}
                        campaign={campaign}
                        user={user}
                        busy={busy}
                        run={run}
                        setConfirm={setConfirm}
                        version={version}
                        onGone={() => {
                            setOpenId(null);
                            setCampaign(null);
                        }}
                    />
                )}
            </Panel>

            <Panel title="Panel.03" size="large">
                {campaign ? (
                    <GearList campaign={campaign} user={user} busy={busy} run={run} setConfirm={setConfirm} version={version} />
                ) : (
                    <p className="cc_note camp_empty">The open campaign's gear list shows here.</p>
                )}
            </Panel>
        </>
    );
}

/** Name and description, for a new campaign or (by its GM) an existing one. */
function CampaignForm({ campaign = null, busy, onSave, onDelete }) {
    const [name, setName] = useState(campaign?.name ?? '');
    const [description, setDescription] = useState(campaign?.description ?? '');
    const changed = campaign === null || name.trim() !== campaign.name || description.trim() !== campaign.description;
    return (
        <form
            className="camp_form"
            onSubmit={(event) => {
                event.preventDefault();
                onSave({ campaignID: campaign?.campaignID, name, description });
            }}
        >
            <h2 className="rd-heading">{campaign ? campaign.name : 'New campaign'}</h2>
            {!campaign && <p className="cc_note">You'll be its GM: you invite the players and approve the gear they build for it.</p>}
            <label className="cc_field">
                <span>Name</span>
                <input className="rd-field" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="cc_field">
                <span>Description</span>
                <textarea className="rd-field camp_description" maxLength={4000} rows={3} value={description} placeholder="The setting, the schedule, house rules..." onChange={(e) => setDescription(e.target.value)} />
            </label>
            <p className="account_actions">
                <button type="submit" className="rd-button" disabled={busy || !name.trim() || !changed}>{campaign ? '[Save]' : '[Start campaign]'}</button>
                {onDelete && (
                    <button type="button" className="rd-button" disabled={busy} onClick={onDelete}>[Delete campaign]</button>
                )}
            </p>
        </form>
    );
}

/** Panel.02 for an open campaign: details, members and invitations, characters. */
function CampaignDetails({ campaign, user, busy, run, setConfirm, version, onGone }) {
    const [email, setEmail] = useState('');
    const [myCharacters, setMyCharacters] = useState([]);
    const [bringId, setBringId] = useState('');
    const isGM = campaign.isGM;

    useEffect(() => {
        const controller = new AbortController();
        fetchCharacterList(controller.signal).then(setMyCharacters).catch(() => {});
        return () => controller.abort();
    }, [user?.id, version]);

    const available = myCharacters.filter((c) => c.campaignID !== campaign.campaignID);

    return (
        <div className="camp_details">
            {isGM ? (
                <CampaignForm
                    campaign={campaign}
                    busy={busy}
                    onSave={(fields) => run(async () => `Saved ${(await saveCampaign(fields)).name}.`)}
                    onDelete={() =>
                        setConfirm({
                            message: `Delete ${campaign.name}? Its players' characters leave it, and its gear list is gone (characters keep gear they took).`,
                            actionLabel: 'Delete',
                            run: () =>
                                run(async () => {
                                    await deleteCampaign(campaign.campaignID);
                                    onGone();
                                    return `Deleted ${campaign.name}.`;
                                }),
                        })
                    }
                />
            ) : (
                <>
                    <h2 className="rd-heading">{campaign.name}</h2>
                    <p className="cc_note">GM: {campaign.gm.displayName}</p>
                    {campaign.description && <p className="camp_text">{campaign.description}</p>}
                </>
            )}

            <Block title="Players" note={`${campaign.members.length} in the campaign`}>
                <ul className="camp_rows">
                    {campaign.members.map((member) => (
                        <li key={member.userID}>
                            <span>
                                {member.displayName}
                                {member.isGM && <span className="cc_note"> (GM)</span>}
                                {member.userID === user?.id && !member.isGM && <span className="cc_note"> (you)</span>}
                            </span>
                            {isGM && !member.isGM && (
                                <button
                                    type="button"
                                    className="rd-button"
                                    disabled={busy}
                                    onClick={() =>
                                        setConfirm({
                                            message: `Remove ${member.displayName} from ${campaign.name}? Their characters leave the campaign.`,
                                            actionLabel: 'Remove',
                                            run: () =>
                                                run(async () => {
                                                    await removeMember(campaign.campaignID, member.userID);
                                                    return `Removed ${member.displayName}.`;
                                                }),
                                        })
                                    }
                                >
                                    [Remove]
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
                {!isGM && (
                    <p className="account_actions">
                        <button
                            type="button"
                            className="rd-button"
                            disabled={busy}
                            onClick={() =>
                                setConfirm({
                                    message: `Leave ${campaign.name}? Your characters leave with you.`,
                                    actionLabel: 'Leave',
                                    run: () =>
                                        run(async () => {
                                            const result = await leaveCampaign(campaign.campaignID);
                                            onGone();
                                            return result.message;
                                        }),
                                })
                            }
                        >
                            [Leave campaign]
                        </button>
                    </p>
                )}
            </Block>

            {isGM && (
                <Block title="Invite players" note="They get an email with a link; it works for 14 days">
                    <form
                        className="cc_row"
                        onSubmit={(event) => {
                            event.preventDefault();
                            run(async () => {
                                const result = await inviteToCampaign(campaign.campaignID, email);
                                setEmail('');
                                return result.message;
                            });
                        }}
                    >
                        <input className="rd-field cc_grow" type="email" required aria-label="Email address to invite" placeholder="player@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                        <button type="submit" className="rd-button" disabled={busy || !email.trim()}>[Invite]</button>
                    </form>
                    {campaign.invites.length > 0 && (
                        <ul className="camp_rows">
                            {campaign.invites.map((invite) => (
                                <li key={invite.inviteID}>
                                    <span>
                                        {invite.email} <span className="cc_note">{invite.expired ? 'expired: invite again to renew' : `until ${day(invite.expiresAt)}`}</span>
                                    </span>
                                    <button type="button" className="rd-button" disabled={busy} onClick={() => run(async () => { await revokeInvite(invite.inviteID); return `Withdrew the invitation to ${invite.email}.`; })}>
                                        [Withdraw]
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Block>
            )}

            <Block title="Characters" note="Everyone in the campaign can view them; only their owners edit them">
                {campaign.characters.length === 0 && <p className="cc_note">No characters yet.</p>}
                <ul className="camp_rows">
                    {campaign.characters.map((character) => {
                        const mine = character.ownerUserId === user?.id;
                        return (
                            <li key={character.characterID}>
                                <a href={pageHref('character', mine ? { character: character.characterID } : { view: character.characterID })}>{character.name}</a>
                                <span className="cc_note">{mine ? 'yours' : character.ownerName}</span>
                                {(mine || isGM) && (
                                    <button
                                        type="button"
                                        className="rd-button"
                                        disabled={busy}
                                        onClick={() =>
                                            run(async () => {
                                                await setCharacterCampaign(character.characterID, null);
                                                return `${character.name} left ${campaign.name}.`;
                                            })
                                        }
                                    >
                                        [Take out]
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {available.length > 0 && (
                    <form
                        className="cc_row"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const chosen = available.find((c) => c.characterID === bringId);
                            run(async () => {
                                await setCharacterCampaign(bringId, campaign.campaignID);
                                setBringId('');
                                return `${chosen?.name ?? 'Your character'} joined ${campaign.name}.`;
                            });
                        }}
                    >
                        <select className="rd-field cc_grow" aria-label="Bring one of your characters into the campaign" value={bringId} onChange={(e) => setBringId(e.target.value)}>
                            <option value="">Bring one of your characters...</option>
                            {available.map((c) => (
                                <option key={c.characterID} value={c.characterID}>
                                    {c.name}
                                    {c.campaignName ? ` (now in ${c.campaignName})` : ''}
                                </option>
                            ))}
                        </select>
                        <button type="submit" className="rd-button" disabled={busy || !bringId}>[Bring in]</button>
                    </form>
                )}
            </Block>
        </div>
    );
}

const STATUS_LABELS = { pending: 'Waiting for the GM', rejected: 'Not approved' };

/** Panel.03: the campaign's gear list, the GM's review queue, and submitting your own gear. */
function GearList({ campaign, user, busy, run, setConfirm, version }) {
    const [myItems, setMyItems] = useState([]);
    const [submitId, setSubmitId] = useState('');
    const [notes, setNotes] = useState({});
    const isGM = campaign.isGM;

    useEffect(() => {
        const controller = new AbortController();
        fetchItemList(controller.signal)
            .then((items) => setMyItems(items.filter((item) => !item.IsPublic)))
            .catch(() => {});
        return () => controller.abort();
    }, [user?.id, version]);

    const approved = campaign.gear.filter((g) => g.status === 'approved');
    const pending = campaign.gear.filter((g) => g.status === 'pending');
    const rejected = campaign.gear.filter((g) => g.status === 'rejected');
    const byWhom = (gear) => (gear.submittedBy ? (gear.submittedBy.userID === user?.id ? 'you' : gear.submittedBy.displayName) : 'a former player');
    const facts = (gear) => [gear.category, gear.itemSize, gear.CostRating != null ? `CR ${gear.CostRating}` : null].filter(Boolean).join(' · ');

    const review = (gear, approve) =>
        run(async () => {
            await reviewGear(gear.gearID, approve, notes[gear.gearID] ?? '');
            return approve ? `${gear.itemName} is on the gear list.` : `${gear.itemName} wasn't approved.`;
        });

    return (
        <div className="camp_gear">
            <h2 className="rd-heading">Gear list</h2>
            <p className="cc_note">
                Characters in {campaign.name} can take this gear as well as the catalog's. Players build gear in the Gear Creator and submit
                it here; {isGM ? 'you approve it' : 'the GM approves it'}. The list keeps the version that was approved.
            </p>

            <Block title="On the list" note={approved.length ? `${approved.length} items` : null}>
                {approved.length === 0 && <p className="cc_note">Nothing yet.</p>}
                <ul className="camp_rows">
                    {approved.map((gear) => (
                        <li key={gear.gearID}>
                            <span>
                                <a href={pageHref('gear', { item: gear.itemID })} title="Open it in the Gear Creator (read-only)">{gear.itemName}</a>
                                <span className="cc_note"> {facts(gear)} · from {byWhom(gear)}</span>
                            </span>
                            {isGM && (
                                <button
                                    type="button"
                                    className="rd-button"
                                    disabled={busy}
                                    onClick={() =>
                                        setConfirm({
                                            message: `Take ${gear.itemName} off the list? Characters that already have it keep it.`,
                                            actionLabel: 'Take off',
                                            run: () => run(async () => { await removeGear(gear.gearID); return `${gear.itemName} is off the list.`; }),
                                        })
                                    }
                                >
                                    [Take off]
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            </Block>

            {pending.length > 0 && (
                <Block title={STATUS_LABELS.pending} note={isGM ? 'Open one to check it, then approve or not' : null}>
                    <ul className="camp_rows">
                        {pending.map((gear) => (
                            <li key={gear.gearID} className="camp_review">
                                <span>
                                    <a href={pageHref('gear', { item: gear.itemID })} title="Open it in the Gear Creator (read-only)">{gear.itemName}</a>
                                    <span className="cc_note"> {facts(gear)} · from {byWhom(gear)}, {day(gear.submittedAt)}</span>
                                </span>
                                {isGM ? (
                                    <span className="cc_row">
                                        <input
                                            className="rd-field cc_grow"
                                            aria-label={`A note to ${byWhom(gear)} about ${gear.itemName}`}
                                            placeholder="Note (optional)"
                                            maxLength={500}
                                            value={notes[gear.gearID] ?? ''}
                                            onChange={(e) => setNotes((all) => ({ ...all, [gear.gearID]: e.target.value }))}
                                        />
                                        <button type="button" className="rd-button" disabled={busy} onClick={() => review(gear, true)}>[Approve]</button>
                                        <button type="button" className="rd-button" disabled={busy} onClick={() => review(gear, false)}>[Reject]</button>
                                    </span>
                                ) : (
                                    gear.submittedBy?.userID === user?.id && (
                                        <button type="button" className="rd-button" disabled={busy} onClick={() => run(async () => { await removeGear(gear.gearID); return `Withdrew ${gear.itemName}.`; })}>
                                            [Withdraw]
                                        </button>
                                    )
                                )}
                            </li>
                        ))}
                    </ul>
                </Block>
            )}

            {rejected.length > 0 && (
                <Block title={STATUS_LABELS.rejected}>
                    <ul className="camp_rows">
                        {rejected.map((gear) => (
                            <li key={gear.gearID}>
                                <span>
                                    {gear.itemName} <span className="cc_note">{day(gear.reviewedAt)}</span>
                                    {gear.reviewNote && <span className="camp_text"> The GM says: {gear.reviewNote}</span>}
                                </span>
                            </li>
                        ))}
                    </ul>
                </Block>
            )}

            <Block title="Submit gear you built" note={isGM ? 'Yours go straight onto the list' : 'Later edits to your item need submitting again'}>
                {myItems.length === 0 ? (
                    <p className="cc_note">
                        Build and save an item in the <a href={pageHref('gear')}>Gear Creator</a> first.
                    </p>
                ) : (
                    <form
                        className="cc_row"
                        onSubmit={(event) => {
                            event.preventDefault();
                            run(async () => {
                                const result = await submitGear(campaign.campaignID, submitId);
                                setSubmitId('');
                                return result.message;
                            });
                        }}
                    >
                        <select className="rd-field cc_grow" aria-label="One of your items" value={submitId} onChange={(e) => setSubmitId(e.target.value)}>
                            <option value="">Choose one of your items...</option>
                            {myItems.map((item) => (
                                <option key={item.itemID} value={item.itemID}>
                                    {item.itemName}
                                    {item.category ? ` (${item.category})` : ''}
                                </option>
                            ))}
                        </select>
                        <button type="submit" className="rd-button" disabled={busy || !submitId}>{isGM ? '[Add to list]' : '[Submit]'}</button>
                    </form>
                )}
            </Block>
        </div>
    );
}
