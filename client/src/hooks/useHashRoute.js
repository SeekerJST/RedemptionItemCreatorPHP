import { useEffect, useState } from 'react';

/** The app's pages, by the key in the address (#/gear, #/errata), with the name the nav bar shows. */
export const PAGES = {
    gear: 'Gear Creator',
    character: 'Character Creator',
    errata: 'Errata',
};

const DEFAULT_PAGE = 'gear';

/** "#/errata" -> 'errata'; anything unknown -> the Gear Creator. */
function pageFromHash(hash) {
    const key = String(hash ?? '').replace(/^#\/?/, '').split(/[/?]/)[0].toLowerCase();
    return key in PAGES ? key : DEFAULT_PAGE;
}

/**
 * The current page, from the address's #fragment. The fragment works from any folder (the app is
 * deployed in a subfolder) and needs nothing from the server; the browser's back and forward
 * buttons move between pages.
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
