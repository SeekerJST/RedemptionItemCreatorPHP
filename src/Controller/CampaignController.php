<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Controller;

use SilentSpirits\ItemCreator\Auth\UserRepository;
use SilentSpirits\ItemCreator\Http\HttpException;
use SilentSpirits\ItemCreator\Http\Request;
use SilentSpirits\ItemCreator\Http\Response;
use SilentSpirits\ItemCreator\Repository\CampaignRepository;
use SilentSpirits\ItemCreator\Repository\CharacterRepository;
use SilentSpirits\ItemCreator\Repository\ItemRepository;

/**
 * Campaigns, under .../itemcreator/campaigns/{action}.
 *
 * - The creator is the campaign's GM: they invite players by email, remove them, and approve gear.
 * - Players submit gear they built. Submitting saves a frozen copy; the GM approves or rejects it.
 *   The GM's own submissions go straight onto the list. A newer approved version of the same item
 *   supersedes the old one.
 * - A character is in at most one campaign. Everyone in the campaign can view its characters
 *   (CharacterController); only the owner edits them.
 *
 * A campaign someone isn't in is reported as missing. Anything that changes something takes a
 * confirmed account.
 */
final class CampaignController
{
    /** action (lowercase) => [HTTP method(s), controller method]. */
    public const ROUTES = [
        'list' => ['GET', 'list'],
        'get' => ['GET', 'get'],
        'save' => [['POST', 'PUT'], 'save'],
        'delete' => ['DELETE', 'delete'],
        'invite' => ['POST', 'invite'],
        'revokeinvite' => ['DELETE', 'revokeInvite'],
        'invitation' => ['GET', 'invitation'],
        'respond' => ['POST', 'respond'],
        'removemember' => ['DELETE', 'removeMember'],
        'leave' => ['POST', 'leave'],
        'submitgear' => ['POST', 'submitGear'],
        'reviewgear' => ['POST', 'reviewGear'],
        'removegear' => ['DELETE', 'removeGear'],
        'setcharacter' => ['POST', 'setCharacter'],
    ];

    private const MAX_NAME = 120;
    private const MAX_DESCRIPTION = 4000;
    private const MAX_NOTE = 500;
    private const INVITE_TTL = 14 * 86400;
    /** Invitations one account may send a day: enough for any table, too few to spam with. */
    private const MAX_INVITES_PER_DAY = 30;

    /**
     * @param \Closure(): CampaignRepository $campaigns
     * @param \Closure(): ItemRepository $items
     * @param \Closure(): CharacterRepository $characters
     */
    public function __construct(
        private \Closure $campaigns,
        private \Closure $items,
        private \Closure $characters,
        private AuthController $auth,
        private bool $allowWrites
    ) {
    }

    /** The user's campaigns and the invitations waiting for them (empty for nobody). */
    public function list(Request $request): Response
    {
        $user = $this->auth->currentUser();
        if ($user === null) {
            return Response::json(['campaigns' => [], 'invites' => []]);
        }
        $repo = ($this->campaigns)();
        return Response::json([
            'campaigns' => $repo->listFor($user['id']),
            // Invitations follow the email address, so only once it's confirmed as theirs.
            'invites' => $user['verified'] ? array_map([self::class, 'publicInvite'], $repo->invitesForEmail(UserRepository::normalEmail($user['email']))) : [],
        ]);
    }

    /** A campaign as its member sees it: members, characters, the gear list; the GM also gets invitations. */
    public function get(Request $request, string $id = ''): Response
    {
        $user = $this->auth->requireUser();
        $campaign = $this->memberOf($id, $user);
        $repo = ($this->campaigns)();
        $isGM = $campaign['gmUserId'] === $user['id'];
        return Response::json([
            'campaignID' => $campaign['campaignID'],
            'name' => $campaign['name'],
            'description' => $campaign['description'],
            'isGM' => $isGM,
            'gm' => ['userID' => $campaign['gmUserId'], 'displayName' => $campaign['gmName']],
            'members' => $repo->members($campaign['campaignID']),
            'invites' => $isGM ? $repo->pendingInvites($campaign['campaignID']) : [],
            'characters' => $repo->characters($campaign['campaignID']),
            'gear' => $repo->gear($campaign['campaignID'], $user['id'], $isGM),
        ]);
    }

    /** Body: { campaignID?, name, description? }. No ID: a new campaign, run by its creator. */
    public function save(Request $request, string $id = ''): Response
    {
        $user = $this->writer();
        $body = $request->jsonPayload('campaign');
        $name = trim(preg_replace('/\s+/u', ' ', (string) ($body['name'] ?? '')) ?? '');
        if ($name === '' || mb_strlen($name) > self::MAX_NAME) {
            throw HttpException::badRequest('Give the campaign a name of 1 to ' . self::MAX_NAME . ' characters.');
        }
        $description = trim((string) ($body['description'] ?? ''));
        if (mb_strlen($description) > self::MAX_DESCRIPTION) {
            throw HttpException::badRequest('That description is too long.');
        }

        $repo = ($this->campaigns)();
        $campaignId = (string) ($body['campaignID'] ?? $id);
        if ($campaignId === '') {
            $campaignId = $repo->create($user['id'], $name, $description);
            return Response::json(['campaignID' => $campaignId, 'name' => $name], 201);
        }
        $this->gmOf($campaignId, $user);
        $repo->update($campaignId, $name, $description);
        return Response::json(['campaignID' => $campaignId, 'name' => $name]);
    }

    public function delete(Request $request, string $id = ''): Response
    {
        $this->gmOf($id, $this->writer());
        ($this->campaigns)()->delete($id);
        return Response::noContent();
    }

    // ---- invitations ---------------------------------------------------------------

    /** Body: { campaignID, email }. Emails the invitation; inviting the same address again renews it. */
    public function invite(Request $request): Response
    {
        $user = $this->writer();
        $body = $request->jsonPayload('invite');
        $campaign = $this->gmOf((string) ($body['campaignID'] ?? ''), $user);
        $email = UserRepository::normalEmail((string) ($body['email'] ?? ''));
        if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw HttpException::badRequest('Enter a valid email address.');
        }
        $repo = ($this->campaigns)();
        $already = $repo->memberWithEmail($campaign['campaignID'], $email);
        if ($already !== null) {
            throw HttpException::badRequest("$already is already in this campaign.");
        }
        if ($repo->recentInvitesBy($user['id'], 86400) >= self::MAX_INVITES_PER_DAY) {
            throw HttpException::tooManyRequests('You\'ve sent a lot of invitations today. Try again tomorrow.', 3600);
        }

        $invite = $repo->invite($campaign['campaignID'], $email, $user['id'], self::INVITE_TTL);
        $this->auth->mail($email, "{$user['displayName']} invited you to {$campaign['name']}",
            "Hello,\n\n{$user['displayName']} has invited you to join their Redemption campaign \"{$campaign['name']}\" on SilentSpirits Games.\n\n"
            . "To accept or decline, open this link within 14 days (you'll be asked to sign in, or to create an account if you don't have one):\n"
            . $this->auth->link('invite=' . $invite['token'])
            . "\n\nIf you don't know {$user['displayName']}, you can ignore this email.");

        return Response::json([
            'inviteID' => $invite['inviteID'],
            'message' => ($invite['renewed'] ? 'We sent a new invitation to ' : 'We sent an invitation to ') . $email . '.',
        ], 201);
    }

    public function revokeInvite(Request $request, string $inviteId = ''): Response
    {
        $user = $this->writer();
        $repo = ($this->campaigns)();
        $invite = $inviteId !== '' ? $repo->findInvite($inviteId) : null;
        if ($invite === null) {
            throw HttpException::notFound('No such invitation.');
        }
        $this->gmOf($invite['campaignID'], $user);
        $repo->closeInvite($inviteId, 'revoked');
        return Response::noContent();
    }

    /**
     * What an emailed invitation link is for (the campaign and who's asking), so the page can show
     * it before the reader signs in. The token itself is the permission.
     */
    public function invitation(Request $request, string $token = ''): Response
    {
        $invite = ($this->campaigns)()->findInviteByToken($token !== '' ? $token : (string) $request->queryParam('token'));
        if ($invite === null || $invite['status'] !== 'pending' || $invite['expired']) {
            throw HttpException::notFound('That invitation has expired or was already answered. Ask the GM for a new one.');
        }
        return Response::json(self::publicInvite($invite));
    }

    /**
     * Body: { token } (from the email link) or { inviteID } (one listed for the user's own email),
     * plus { accept: bool }. Accepting adds the user to the campaign.
     */
    public function respond(Request $request): Response
    {
        $user = $this->auth->requireVerifiedUser();
        $body = $request->jsonPayload('respond');
        $repo = ($this->campaigns)();
        if (isset($body['token'])) {
            // Whoever holds the emailed link may answer it, even from an account with another address.
            $invite = $repo->findInviteByToken((string) $body['token']);
        } else {
            $invite = $repo->findInvite((string) ($body['inviteID'] ?? ''));
            if ($invite !== null && $invite['email'] !== UserRepository::normalEmail($user['email'])) {
                $invite = null;
            }
        }
        if ($invite === null || $invite['status'] !== 'pending' || $invite['expired']) {
            throw HttpException::notFound('That invitation has expired or was already answered. Ask the GM for a new one.');
        }

        $accept = (bool) ($body['accept'] ?? false);
        $repo->closeInvite($invite['inviteID'], $accept ? 'accepted' : 'declined');
        if ($accept) {
            $repo->addMember($invite['campaignID'], $user['id']);
            return Response::json(['campaignID' => $invite['campaignID'], 'message' => "You've joined {$invite['campaignName']}."]);
        }
        return Response::json(['campaignID' => null, 'message' => 'Invitation declined.']);
    }

    // ---- members -------------------------------------------------------------------

    /** The GM takes a player out: DELETE campaigns/removemember/{campaignID}/{userID}. */
    public function removeMember(Request $request, string $campaignId = '', string $userId = ''): Response
    {
        $campaign = $this->gmOf($campaignId, $this->writer());
        $target = (int) $userId;
        if ($target === $campaign['gmUserId']) {
            throw HttpException::badRequest('The GM can\'t be removed. Delete the campaign instead.');
        }
        ($this->campaigns)()->removeMember($campaign['campaignID'], $target);
        return Response::noContent();
    }

    /** Body: { campaignID }. A player leaves; their characters leave with them. */
    public function leave(Request $request): Response
    {
        $user = $this->auth->requireUser();
        $campaign = $this->memberOf((string) ($request->jsonPayload('leave')['campaignID'] ?? ''), $user);
        if ($campaign['gmUserId'] === $user['id']) {
            throw HttpException::badRequest('You run this campaign. Delete it instead of leaving.');
        }
        ($this->campaigns)()->removeMember($campaign['campaignID'], $user['id']);
        return Response::json(['message' => "You've left {$campaign['name']}."]);
    }

    // ---- gear ----------------------------------------------------------------------

    /**
     * Body: { campaignID, itemID }. Submits one of the user's own items: a frozen copy goes to the
     * GM for approval (the GM's own go straight onto the list). Resubmitting the same item replaces
     * a submission that's still waiting.
     */
    public function submitGear(Request $request): Response
    {
        $user = $this->writer();
        $this->assertWritesAllowed();
        $body = $request->jsonPayload('submitGear');
        $campaign = $this->memberOf((string) ($body['campaignID'] ?? ''), $user);
        $itemId = (string) ($body['itemID'] ?? '');
        $items = ($this->items)();
        $item = $itemId !== '' ? $items->find($itemId) : null;
        if ($item === null || $item->isPublic || $item->ownerUserId !== $user['id']) {
            throw HttpException::badRequest('Submit gear you built and saved yourself. (Catalog gear is already available to every character.)');
        }
        $item->assertSavable();

        $isGM = $campaign['gmUserId'] === $user['id'];
        $copyId = $items->createFrozenCopy($item);
        $gearId = ($this->campaigns)()->submitGear($campaign['campaignID'], $copyId, $itemId, $user['id'], $isGM);
        return Response::json([
            'gearID' => $gearId,
            'status' => $isGM ? CampaignRepository::GEAR_APPROVED : CampaignRepository::GEAR_PENDING,
            'message' => $isGM
                ? "$item->itemName is on {$campaign['name']}'s gear list."
                : "$item->itemName is waiting for the GM's approval. Later changes to your item won't reach the campaign unless you submit it again.",
        ], 201);
    }

    /** Body: { gearID, approve: bool, note? }. The GM approves or rejects a pending submission. */
    public function reviewGear(Request $request): Response
    {
        $user = $this->writer();
        $body = $request->jsonPayload('reviewGear');
        $repo = ($this->campaigns)();
        $gear = $repo->findGear((string) ($body['gearID'] ?? ''));
        if ($gear === null) {
            throw HttpException::notFound('No such submission.');
        }
        $this->gmOf($gear['campaignID'], $user);
        if ($gear['status'] !== CampaignRepository::GEAR_PENDING) {
            throw HttpException::badRequest('That submission was already reviewed or withdrawn.');
        }
        $note = trim((string) ($body['note'] ?? ''));
        $note = $note === '' ? null : mb_substr($note, 0, self::MAX_NOTE);
        if ((bool) ($body['approve'] ?? false)) {
            $repo->approve($gear['gearID'], $note);
        } else {
            $repo->closeSubmission($gear['gearID'], CampaignRepository::GEAR_REJECTED, $note);
        }
        return Response::noContent();
    }

    /**
     * DELETE campaigns/removegear/{gearID}. The GM takes gear off the list (or rejects it unseen);
     * a player withdraws their own submission while it's still waiting.
     */
    public function removeGear(Request $request, string $gearId = ''): Response
    {
        $user = $this->writer();
        $repo = ($this->campaigns)();
        $gear = $gearId !== '' ? $repo->findGear($gearId) : null;
        $campaign = $gear !== null ? $repo->find($gear['campaignID']) : null;
        if ($gear === null || $campaign === null || !$repo->isMember($campaign['campaignID'], $user['id'])) {
            throw HttpException::notFound('No such gear.');
        }
        $isGM = $campaign['gmUserId'] === $user['id'];
        if ($gear['status'] === CampaignRepository::GEAR_PENDING && ($isGM || $gear['submittedBy'] === $user['id'])) {
            $repo->closeSubmission($gearId, $isGM && $gear['submittedBy'] !== $user['id'] ? CampaignRepository::GEAR_REJECTED : CampaignRepository::GEAR_WITHDRAWN, null);
        } elseif ($gear['status'] === CampaignRepository::GEAR_APPROVED && $isGM) {
            $repo->closeSubmission($gearId, CampaignRepository::GEAR_REMOVED, null);
        } else {
            throw HttpException::forbidden($isGM ? 'That gear isn\'t on the list.' : 'Only the GM can take gear off the list.');
        }
        return Response::noContent();
    }

    // ---- characters ----------------------------------------------------------------

    /**
     * Body: { characterID, campaignID: string|null }. The owner moves their character into a
     * campaign they're in, or out (null); the GM may also take a character out of their campaign.
     */
    public function setCharacter(Request $request): Response
    {
        $user = $this->writer();
        $body = $request->jsonPayload('setCharacter');
        $characterId = (string) ($body['characterID'] ?? '');
        $character = $characterId !== '' ? ($this->characters)()->find($characterId) : null;
        $target = isset($body['campaignID']) && $body['campaignID'] !== '' ? (string) $body['campaignID'] : null;
        $repo = ($this->campaigns)();

        $isOwner = $character !== null && $character['ownerUserId'] === $user['id'];
        $current = $character !== null && $character['campaignID'] !== null ? $repo->find($character['campaignID']) : null;
        $isCurrentGM = $current !== null && $current['gmUserId'] === $user['id'];
        if ($character === null || !($isOwner || ($isCurrentGM && $target === null))) {
            throw HttpException::notFound("No character with ID '$characterId'.");
        }
        if ($target !== null) {
            $this->memberOf($target, $user);
        }
        $repo->setCharacterCampaign($characterId, $target);
        return Response::json(['characterID' => $characterId, 'campaignID' => $target]);
    }

    // ---- internals -----------------------------------------------------------------

    /**
     * The campaign, if the user is in it; otherwise a 404 (one they're not in isn't revealed).
     *
     * @param array{id: int} $user
     * @return array{campaignID: string, name: string, description: string, gmUserId: int, gmName: string}
     */
    private function memberOf(string $campaignId, array $user): array
    {
        $repo = ($this->campaigns)();
        $campaign = $campaignId !== '' ? $repo->find($campaignId) : null;
        if ($campaign === null || !$repo->isMember($campaignId, $user['id'])) {
            throw HttpException::notFound("No campaign with ID '$campaignId'.");
        }
        return $campaign;
    }

    /**
     * The campaign, if the user runs it. A member who isn't the GM gets a 403; anyone else a 404.
     *
     * @param array{id: int} $user
     * @return array{campaignID: string, name: string, description: string, gmUserId: int, gmName: string}
     */
    private function gmOf(string $campaignId, array $user): array
    {
        $campaign = $this->memberOf($campaignId, $user);
        if ($campaign['gmUserId'] !== $user['id']) {
            throw HttpException::forbidden('Only the campaign\'s GM can do that.');
        }
        return $campaign;
    }

    /** @return array{id: int, email: string, displayName: string, role: string, verified: bool, passwordHash: ?string} */
    private function writer(): array
    {
        return $this->auth->requireVerifiedUser();
    }

    private function assertWritesAllowed(): void
    {
        if (!$this->allowWrites) {
            throw HttpException::forbidden('Saving is disabled on this server.');
        }
    }

    /**
     * An invitation as its recipient sees it (not the email it went to).
     *
     * @param array<string, mixed> $invite
     * @return array<string, mixed>
     */
    private static function publicInvite(array $invite): array
    {
        return [
            'inviteID' => $invite['inviteID'],
            'campaignID' => $invite['campaignID'],
            'campaignName' => $invite['campaignName'],
            'gmName' => $invite['gmName'],
            'expiresAt' => $invite['expiresAt'],
        ];
    }
}
