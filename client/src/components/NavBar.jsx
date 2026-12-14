import { useEffect, useRef, useState } from 'react';
import { Button } from '@svar-ui/react-core';
import logo from '../../icons/SSGSLogo.png';
import { PAGES } from '../hooks/useHashRoute.js';

/**
 * Where the bar's links go. The logo goes to the current SilentSpirits Games site, which what we're
 * building here will eventually replace. Redemption's own page doesn't exist yet, so it points at
 * the site root for now; change it here when it does.
 */
const NAV_LINKS = {
    home: 'https://www.silentspiritsgames.com/',
    redemption: '/',
};

/**
 * The bar's menus. A `page` entry opens one of this app's pages (useHashRoute); one with no page
 * isn't built yet and shows disabled.
 */
const MENUS = {
    tools: {
        label: 'Tools',
        entries: [
            { page: 'gear', label: PAGES.gear },
            { page: 'character', label: PAGES.character },
            { page: 'campaigns', label: PAGES.campaigns },
            { label: 'System Generator', note: 'Coming soon' },
        ],
    },
    resources: {
        label: 'Resources',
        entries: [{ page: 'errata', label: PAGES.errata }],
    },
};

/**
 * The site's navigation bar, across the top of the panels:
 *   [SilentSpirits logo] Redemption › <page>      [Tools ▾] [Resources ▾]  [Login] or name [Profile] [Logout]
 *
 * page: the current page's key (PAGES). user: the signed-in user ({ displayName, verified }), null
 * for nobody, or undefined while that's still loading (no account buttons yet).
 *
 * The bar is clipped to its cut-corner frame, so a menu opens just below it, as a sibling.
 */
export default function NavBar({ page = 'gear', user = null, onLogin, onLogout, onProfile }) {
    const [open, setOpen] = useState(null); // { key, left } of the open menu, or null
    const barRef = useRef(null);

    // Close an open menu on Escape or a click anywhere else.
    useEffect(() => {
        if (!open) return undefined;
        const close = (event) => {
            if (event.type === 'keydown' ? event.key === 'Escape' : !event.target.closest?.('.nav_menu, .nav_menu_button')) {
                setOpen(null);
            }
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', close);
        };
    }, [open]);

    const toggle = (key) => (event) => {
        const bar = barRef.current?.getBoundingClientRect();
        const button = event.currentTarget.getBoundingClientRect();
        setOpen((current) => (current?.key === key ? null : { key, left: button.left - (bar?.left ?? 0) }));
    };

    return (
        <div className="nav_wrap">
            <nav ref={barRef} className="rd-panel nav_bar" aria-label="Site">
                <div className="nav_left">
                    <a href={NAV_LINKS.home} className="nav_logo" title="SilentSpirits Games">
                        <img src={logo} alt="SilentSpirits Games" />
                    </a>
                    <a href={NAV_LINKS.redemption} className="rd-title nav_game">Redemption</a>
                    <span className="nav_separator" aria-hidden="true">›</span>
                    <span className="nav_tool" aria-current="page">{PAGES[page] ?? PAGES.gear}</span>
                </div>
                <div className="nav_right">
                    {Object.entries(MENUS).map(([key, menu]) => (
                        <button
                            key={key}
                            type="button"
                            className="nav_menu_button"
                            aria-haspopup="true"
                            aria-expanded={open?.key === key}
                            onClick={toggle(key)}
                        >
                            {menu.label} <span aria-hidden="true">▾</span>
                        </button>
                    ))}
                    {user === undefined ? null : user ? (
                        <>
                            <span className="nav_user">{user.displayName}</span>
                            {!user.verified && (
                                <span className="nav_unverified" title="Confirm your email to save items: see [Profile]">unconfirmed</span>
                            )}
                            <Button type="primary" onClick={onProfile}>[Profile]</Button>
                            <Button type="primary" onClick={onLogout}>[Logout]</Button>
                        </>
                    ) : (
                        <Button type="primary" title="Sign in, or create an account" onClick={onLogin}>
                            [Login]
                        </Button>
                    )}
                </div>
            </nav>
            {open && (
                <ul className="rd-panel nav_menu" style={{ left: open.left }} aria-label={MENUS[open.key].label}>
                    {MENUS[open.key].entries.map((entry) => (
                        <li key={entry.label}>
                            {entry.page ? (
                                <a
                                    href={`#/${entry.page}`}
                                    className={entry.page === page ? 'current' : undefined}
                                    aria-current={entry.page === page ? 'page' : undefined}
                                    onClick={() => setOpen(null)}
                                >
                                    {entry.label}
                                </a>
                            ) : (
                                <span className="nav_menu_disabled" title={entry.note}>
                                    {entry.label} <small>{entry.note}</small>
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
