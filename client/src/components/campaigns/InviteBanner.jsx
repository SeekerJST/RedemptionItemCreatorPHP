import { useEffect, useState } from 'react';
import { fetchInvitation, respondToInvite } from '../../api/campaignsApi.js';
import { pageHref } from '../../hooks/useHashRoute.js';

/**
 * Under the nav bar while a campaign invitation link (?invite=...) is waiting for an answer: who's
 * inviting you to what, and [Accept] / [Decline] once you're signed in with a confirmed email.
 * Someone without an account is offered sign-in or sign-up; the link waits for them (useAuth keeps
 * it in this browser).
 *
 * token: the link's token. user: the signed-in user (undefined while loading). onAccount(mode): opens
 * the account panel. onDone(): the invitation is answered or no longer valid.
 */
export default function InviteBanner({ token, user, onAccount, onDone }) {
    const [invite, setInvite] = useState(null);
    const [problem, setProblem] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let live = true;
        fetchInvitation(token)
            .then((found) => live && setInvite(found))
            .catch((e) => live && setProblem(e.message));
        return () => {
            live = false;
        };
    }, [token]);

    const answer = async (accept) => {
        setBusy(true);
        try {
            const result = await respondToInvite({ token }, accept);
            onDone(result.message);
            if (accept && result.campaignID) {
                window.location.hash = pageHref('campaigns', { campaign: result.campaignID });
            }
        } catch (e) {
            setProblem(e.message);
        } finally {
            setBusy(false);
        }
    };

    if (problem) {
        return (
            <p className="nav_notice error" role="alert">
                {problem}{' '}
                <button type="button" className="account_link" onClick={() => onDone(null)}>Dismiss</button>
            </p>
        );
    }
    if (!invite || user === undefined) {
        return null;
    }

    let action;
    if (!user) {
        action = (
            <>
                <button type="button" className="account_link" onClick={() => onAccount('signIn')}>Sign in</button> or{' '}
                <button type="button" className="account_link" onClick={() => onAccount('register')}>create an account</button> to answer.
            </>
        );
    } else if (!user.verified) {
        action = <>Confirm your email first (see [Profile]); this invitation will wait for you.</>;
    } else {
        action = (
            <>
                <button type="button" className="rd-button" disabled={busy} onClick={() => answer(true)}>[Accept]</button>{' '}
                <button type="button" className="rd-button" disabled={busy} onClick={() => answer(false)}>[Decline]</button>
            </>
        );
    }

    return (
        <p className="nav_notice ok invite_banner" role="status">
            <strong>{invite.gmName}</strong> invited you to join the campaign <strong>{invite.campaignName}</strong>. {action}
        </p>
    );
}
