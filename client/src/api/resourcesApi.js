// The site's reference material: the API's resources/ routes.

import { request } from './itemCreatorApi.js';

/**
 * Every errata entry, core book and supplements, in book order:
 * [{ id, section, pageStart, pageEnd, subject, type, text, addedOn, changes: [{ itemName, field, oldValue, newValue }] }].
 */
export const fetchErrata = (signal) => request('resources/errata', { signal }).then((response) => response.json());
