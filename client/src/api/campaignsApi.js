// Campaigns: the API's campaigns/ routes (see src/Controller/CampaignController.php).

import { request } from './itemCreatorApi.js';

const send = (path, method, body) =>
    request(`campaigns/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(
        (response) => (response.status === 204 ? null : response.json())
    );
const id = encodeURIComponent;

/** { campaigns: [{ campaignID, name, isGM, gmName, memberCount }], invites: [{ inviteID, campaignID, campaignName, gmName, expiresAt }] } */
export const fetchCampaignList = (signal) => request('campaigns/list', { signal }).then((response) => response.json());

/** { campaignID, name, description, isGM, gm, members, invites (GM only), characters, gear } */
export const fetchCampaign = (campaignID, signal) => request(`campaigns/get/${id(campaignID)}`, { signal }).then((response) => response.json());

/** Starts a campaign (no campaignID) or renames / redescribes it. Resolves to { campaignID, name }. */
export const saveCampaign = ({ campaignID, name, description }) =>
    campaignID ? send(`save/${id(campaignID)}`, 'PUT', { campaignID, name, description }) : send('save', 'POST', { name, description });
export const deleteCampaign = (campaignID) => send(`delete/${id(campaignID)}`, 'DELETE');

/** Resolves to { inviteID, message }. */
export const inviteToCampaign = (campaignID, email) => send('invite', 'POST', { campaignID, email });
export const revokeInvite = (inviteID) => send(`revokeinvite/${id(inviteID)}`, 'DELETE');
/** What an emailed link is for: { inviteID, campaignID, campaignName, gmName, expiresAt }. */
export const fetchInvitation = (token) => request(`campaigns/invitation/${id(token)}`).then((response) => response.json());
/** Answers an invitation by { token } (an emailed link) or { inviteID } (one listed on the account). Resolves to { campaignID, message }. */
export const respondToInvite = (which, accept) => send('respond', 'POST', { ...which, accept });

export const removeMember = (campaignID, userID) => send(`removemember/${id(campaignID)}/${id(userID)}`, 'DELETE');
export const leaveCampaign = (campaignID) => send('leave', 'POST', { campaignID });

/** Submits one of the user's own items. Resolves to { gearID, status, message }. */
export const submitGear = (campaignID, itemID) => send('submitgear', 'POST', { campaignID, itemID });
export const reviewGear = (gearID, approve, note) => send('reviewgear', 'POST', { gearID, approve, note });
export const removeGear = (gearID) => send(`removegear/${id(gearID)}`, 'DELETE');

/** Moves a character into a campaign, or out of one (campaignID null). */
export const setCharacterCampaign = (characterID, campaignID) => send('setcharacter', 'POST', { characterID, campaignID });
