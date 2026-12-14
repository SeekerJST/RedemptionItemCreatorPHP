import { useEffect, useState } from 'react';

/** The app's pages, by the key in the address (#/gear, #/errata), with the name the nav bar shows. */
export const PAGES = {
    gear: 'Gear Creator',
    character: 'Character Creator',
    campaigns: 'Campaigns',
    errata: 'Errata',
};

const DEFAULT_PAGE = 'gear';

/** "#/errata" -> 'errata'; anything unknown -> the Gear Creator. */
function pageFromHash(hash) {
    const key = String(hash ?? '').replace(/^#\/?/, '').split(/[/?]/)[0].toLowerCase();
    return key in PAGES ? key : DEFAULT_PAGE;
}

/** "#/character?view=abc" -> { view: 'abc' }. */
function queryFromHash(hash) {
    const query = String(hash ?? '').split('?')[1] ?? '';
    return Object.fromEntries(new URLSearchParams(query));
}

/** The address of a page, with optional parameters: pageHref('gear', { open: id }) -> '#/gear?open=...'. */
export function pageHref(page, params = {}) {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== '')).toString();
    return `#/${page}${query ? `?${query}` : ''}`;
}

/** Drops the current page's parameters from the address (after acting on one), without a new history entry. */
export function clearHashQuery() {
    const [path] = window.location.hash.split('?');
    if (path !== window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search + path);
    }
}

/**
 * The current page, from the address's #fragment, and the fragment's parameters (#/gear?open=...).
 * The fragment works from any folder (the app is deployed in a subfolder) and needs nothing from the
 * server; the browser's back and forward buttons move between pages.
 * @returns {string} a key of PAGES
 */
export function useHashRoute() {
    const [page, setPage] = useState(() => pageFromHash(window.location.hash));
    useEffect(() => {
        const update = () => setPage(pageFromHash(window.location.hash));
        window.addEventListener('hashchange', update);
        return () => window.removeEventListener('hashchange', update);
    }, []);
    useEffect(() => {
        document.title = `${PAGES[page]} · Redemption`;
    }, [page]);
    return page;
}

/** The address fragment's parameters ({ open: id } for #/gear?open=id), updated as it changes. */
export function useHashQuery() {
    const [query, setQuery] = useState(() => queryFromHash(window.location.hash));
    useEffect(() => {
        const update = () => setQuery(queryFromHash(window.location.hash));
        window.addEventListener('hashchange', update);
        return () => window.removeEventListener('hashchange', update);
    }, []);
    return query;
}
