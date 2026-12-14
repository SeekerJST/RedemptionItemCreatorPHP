import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Starfield from 'react-starfield';
import { signOut } from './api/authApi.js';
import { deleteItem, downloadItemCsv, downloadItemPdf, fetchItem, saveFile, saveItem } from './api/itemCreatorApi.js';
import AccountPanel from './components/AccountPanel.jsx';
import CampaignsPage from './components/campaigns/CampaignsPage.jsx';
import InviteBanner from './components/campaigns/InviteBanner.jsx';
import CharacterPage from './components/character/CharacterPage.jsx';
import ErrataPage from './components/errata/ErrataPage.jsx';
import Inventory from './components/Inventory.jsx';
import NavBar from './components/NavBar.jsx';
import ItemEditor from './components/ItemEditor.jsx';
import Panel from './components/Panel.jsx';
import BuildSummary from './components/summary/BuildSummary.jsx';
import { exportFileName, itemExportText } from './domain/exportJson.js';
import { knownCategories } from './domain/inventory.js';
import { buildStatBlock } from './domain/statBlock.js';
import { createInitialItem, itemReducer, toApiItem } from './domain/item.js';
import { summarizeItem } from './domain/summary.js';
import { useAuth } from './hooks/useAuth.js';
import { clearHashQuery, useHashQuery, useHashRoute } from './hooks/useHashRoute.js';
import { useInventory } from './hooks/useInventory.js';
import { useOptionalSources } from './hooks/useOptionalSources.js';
import { useLookups } from './hooks/useLookups.js';
import './App.css';

export default function App() {
    const { lookups, error } = useLookups();
    const { user, setUser, providers, notice, resetToken, clearLink, inviteToken, clearInvite } = useAuth();
    const page = useHashRoute();
    const [inviteNotice, setInviteNotice] = useState(null);
    // A tool stays mounted once visited, so its unsaved work survives a trip to another page.
    const [visited, setVisited] = useState(() => new Set([page]));
    useEffect(() => setVisited((pages) => (pages.has(page) ? pages : new Set([...pages, page]))), [page]);
    /** The account panel's form ('signIn', 'register', 'forgot', 'reset', 'profile'), or null when closed. */
    const [account, setAccount] = useState(resetToken ? 'reset' : null);

    const closeAccount = () => {
        setAccount(null);
        clearLink();
    };
    const logout = async () => {
        closeAccount();
        try {
            await signOut();
        } finally {
            setUser(null);
        }
    };

    return (
        <div>
            <Starfield starCount={1000} starColor={[255, 255, 255]} speedFactor={0.01} backgroundColor="black" />
            <header className="panel_header">
                <NavBar
                    page={page}
                    user={user}
                    onLogin={() => setAccount('signIn')}
                    onProfile={() => setAccount('profile')}
                    onLogout={logout}
                />
                {notice && (
                    <p className={`nav_notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
                        {notice.text}{' '}
                        <button type="button" className="account_link" onClick={clearLink}>Dismiss</button>
                    </p>
                )}
                {inviteToken && (
                    <InviteBanner
                        token={inviteToken}
                        user={user}
                        onAccount={setAccount}
                        onDone={(message) => {
                            clearInvite();
                            setInviteNotice(message);
                        }}
                    />
                )}
                {inviteNotice && (
                    <p className="nav_notice ok" role="status">
                        {inviteNotice}{' '}
                        <button type="button" className="account_link" onClick={() => setInviteNotice(null)}>Dismiss</button>
                    </p>
                )}
                {account && (
                    <AccountPanel
                        mode={account}
                        user={user}
                        resetToken={resetToken}
                        providers={providers}
                        onMode={setAccount}
                        onUserChange={setUser}
                        onClose={closeAccount}
                    />
                )}
            </header>

            <div className="panel_body">
                {/* The Gear Creator stays mounted (just hidden) on other pages, so an unsaved item survives a visit to the errata. */}
                <div className="page" hidden={page !== 'gear'}>
                    {lookups ? (
                        <GearCreator lookups={lookups} user={user} />
                    ) : (
                        <Panel title="Panel.02" size="large">
                            <p role={error ? 'alert' : 'status'}>
                                {error ? `Couldn't load item data: ${error}` : 'Loading item data...'}
                            </p>
                        </Panel>
                    )}
                </div>
                {visited.has('character') && (
                    <div className="page" hidden={page !== 'character'}>
                        <CharacterPage user={user} onLogin={() => setAccount('signIn')} />
                    </div>
                )}
                {page === 'campaigns' && (
                    <div className="page">
                        <CampaignsPage user={user} onLogin={() => setAccount('signIn')} />
                    </div>
                )}
                {page === 'errata' && (
                    <div className="page">
                        <ErrataPage />
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * The three panels, once the reference data has loaded.
 * user: who's signed in (see useAuth); saving takes a signed-in account with a confirmed email.
 */
function GearCreator({ lookups, user }) {
    const [item, dispatch] = useReducer(itemReducer, undefined, createInitialItem);
    // Optional content (Decisive Action): off by default; hides its gear and picker entries.
    const { sources, setSource } = useOptionalSources();
    const summary = useMemo(() => summarizeItem(item, lookups, { sources }), [item, lookups, sources]);
    // Reloaded when someone signs in or out: the list includes the signed-in user's own items.
    const inventory = useInventory(user?.id ?? null);
    const [status, setStatus] = useState(null);
    /** A pending question before something that would lose work: { message, actionLabel, run }. */
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);

    const categories = useMemo(() => knownCategories(inventory.items ?? []), [inventory.items]);

    const apiItem = () => toApiItem(item, summary);
    const exportCsv = () => downloadItemCsv(apiItem(), exportFileName(item.name, 'csv'));
    const exportJson = () =>
        saveFile(
            new Blob([itemExportText(item, summary, lookups.attributes)], { type: 'application/json' }),
            exportFileName(item.name, 'json')
        );
    const exportPdf = () => downloadItemPdf(buildStatBlock(item, summary, lookups), exportFileName(item.name, 'pdf'));

    /** Runs an API call with the toolbar disabled, reporting failures in the status line. */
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

    /** Asks first if there are unsaved edits that `action` would throw away. */
    const unlessUnsaved = (actionLabel, action) => {
        if (item.dirty) {
            setConfirm({ message: 'This item has unsaved changes.', actionLabel, run: action });
        } else {
            action();
        }
    };

    const save = () =>
        run('Saving...', async () => {
            const saved = await saveItem(apiItem());
            dispatch({ type: 'saved', itemId: saved.itemID });
            inventory.refresh();
            return `Saved "${saved.itemName}".`;
        });

    const remove = () =>
        setConfirm({
            message: `Delete "${item.name || 'this item'}" permanently?`,
            actionLabel: 'Delete',
            run: () =>
                run('Deleting...', async () => {
                    await deleteItem(item.itemId);
                    dispatch({ type: 'newItem' });
                    inventory.refresh();
                    return `Deleted "${item.name}".`;
                }),
        });

    /** An editable, unsaved copy of the open item (the way to change a public one). */
    const copy = () => {
        setConfirm(null);
        dispatch({ type: 'copyItem' });
        setStatus({ kind: 'ok', text: `Copied "${item.name}". Save to keep your copy.` });
    };

    const startNew = () =>
        unlessUnsaved('Discard changes', () => {
            setConfirm(null);
            setStatus(null);
            dispatch({ type: 'newItem' });
        });

    const open = (itemId) =>
        unlessUnsaved('Discard changes', () =>
            run('Loading...', async () => {
                const saved = await fetchItem(itemId);
                dispatch({ type: 'loadItem', apiItem: saved });
                return saved.canEdit === false && !saved.IsPublic
                    ? `Loaded "${saved.itemName}", a campaign's approved copy: read-only. [Copy] makes your own.`
                    : `Loaded "${saved.itemName}".`;
            })
        );

    // #/gear?item=<itemID> (a link from the Campaigns page) opens that item, once.
    const { item: linkedItem } = useHashQuery();
    const openedLink = useRef(null);
    useEffect(() => {
        if (linkedItem && linkedItem !== openedLink.current) {
            openedLink.current = linkedItem;
            clearHashQuery();
            open(linkedItem);
        }
        // Only a new link should open anything; `open` changes every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linkedItem]);

    let saveHint = null;
    if (!user) {
        saveHint = 'Sign in ([Login], top right) to save items';
    } else if (!user.verified) {
        saveHint = 'Confirm your email to save items: see [Profile]';
    } else if (!item.name.trim()) {
        saveHint = 'Give the item a name to save it';
    } else if (!item.size) {
        saveHint = 'Choose an item size to save it';
    }

    return (
        <>
            <Panel title="Panel.01" size="small">
                <Inventory
                    items={inventory.items}
                    error={inventory.error}
                    currentId={item.itemId}
                    onOpen={open}
                    sources={sources}
                    onSourceChange={setSource}
                />
            </Panel>
            <Panel title="Panel.02" size="large" className="editor_panel">
                <ItemEditor
                    item={item}
                    dispatch={dispatch}
                    summary={summary}
                    lookups={lookups}
                    sources={sources}
                    categories={categories}
                    toolbar={{
                        onNew: startNew,
                        onSave: save,
                        onCopy: copy,
                        onDelete: remove,
                        canCopy: item.itemId != null,
                        canDelete: item.itemId != null,
                        saveHint,
                        busy,
                    }}
                    status={status}
                    confirm={confirm && { ...confirm, onConfirm: confirm.run }}
                    onCancelConfirm={() => setConfirm(null)}
                />
            </Panel>
            <Panel title="Panel.03" size="large">
                <BuildSummary
                    item={item}
                    dispatch={dispatch}
                    summary={summary}
                    skills={lookups.skills}
                    exports={[
                        { label: '[Export CSV]', title: 'A spreadsheet of the item', run: exportCsv },
                        { label: '[Export JSON]', title: 'The whole item as data, for another tool or to import later', run: exportJson },
                        { label: '[Export PDF]', title: 'A printable stat block, as the corebook lays them out', run: exportPdf },
                    ]}
                />
            </Panel>
        </>
    );
}
