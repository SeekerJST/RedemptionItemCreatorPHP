// Saved characters: the API's characters/ routes (each character is its owner's).

import { request } from './itemCreatorApi.js';

const send = (path, method, body) =>
    request(`characters/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((response) =>
        response.status === 204 ? null : response.json()
    );

/** [{ characterID, name, updatedAt }]: the signed-in user's characters (empty when signed out). */
export const fetchCharacterList = (signal) => request('characters/list', { signal }).then((response) => response.json());

/** { characterID, name, character } */
export const fetchCharacter = (id) => request(`characters/get/${encodeURIComponent(id)}`).then((response) => response.json());

/** Creates the character (no id yet) or replaces the saved one. Resolves to { characterID, name }. */
export const saveCharacter = (character) =>
    character.id ? send(`save/${encodeURIComponent(character.id)}`, 'PUT', { characterID: character.id, character }) : send('save', 'POST', { character });

export const deleteCharacter = (id) => send(`delete/${encodeURIComponent(id)}`, 'DELETE');
