<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Controller;

use SilentSpirits\ItemCreator\Http\HttpException;
use SilentSpirits\ItemCreator\Http\Request;
use SilentSpirits\ItemCreator\Http\Response;
use SilentSpirits\ItemCreator\Repository\CampaignRepository;
use SilentSpirits\ItemCreator\Repository\CharacterRepository;

/**
 * The Character Creator's saved characters, under .../itemcreator/characters/{action}. Every
 * character belongs to the account that saved it, and only its owner (or an admin) changes it.
 * The other members of its campaign may view it read-only; to anyone else it's reported as
 * missing. Saving takes a confirmed account. The campaign a character is in is set through
 * campaigns/setcharacter, not by saving.
 *
 * The character itself is the client's JSON (client/src/character/rules.js), stored whole; the
 * server checks only its size and shape. The rules are the client's.
 */
final class CharacterController
{
    /** action (lowercase) => [HTTP method(s), controller method]. */
    public const ROUTES = [
        'list' => ['GET', 'list'],
        'get' => ['GET', 'get'],
        'save' => [['POST', 'PUT'], 'save'],
        'delete' => ['DELETE', 'delete'],
    ];

    private const MAX_BYTES = 200000;
    private const MAX_NAME = 120;

    /**
     * @param \Closure(): CharacterRepository $characters
     * @param ?\Closure(): CampaignRepository $campaigns who else may view a character (its campaign's members)
     */
    public function __construct(private \Closure $characters, private AuthController $auth, private ?\Closure $campaigns = null)
    {
    }

    /** The signed-in user's characters (an empty list for nobody). */
    public function list(Request $request): Response
    {
        $user = $this->auth->currentUser();
        return Response::json($user === null ? [] : ($this->characters)()->listFor($user['id']));
    }

    /**
     * The owner's character, or (read-only) a character in a campaign the user is also in.
     * readOnly says which; ownerName and campaign say whose and where.
     */
    public function get(Request $request, string $id = ''): Response
    {
        $user = $this->auth->requireUser();
        $character = $id !== '' ? ($this->characters)()->find($id) : null;
        $isOwner = $character !== null && ($character['ownerUserId'] === $user['id'] || $user['role'] === 'admin');
        $inSameCampaign = $character !== null && $character['campaignID'] !== null && $this->campaigns !== null
            && ($this->campaigns)()->isMember($character['campaignID'], $user['id']);
        if (!$isOwner && !$inSameCampaign) {
            throw HttpException::notFound("No character with ID '$id'.");
        }
        return Response::json([
            'characterID' => $character['characterID'],
            'name' => $character['name'],
            'character' => $character['data'],
            'readOnly' => !$isOwner,
            'ownerName' => $character['ownerName'],
            'campaign' => $character['campaignID'] !== null ? ['campaignID' => $character['campaignID'], 'name' => $character['campaignName']] : null,
        ]);
    }

    /** Body: { characterID?: string, character: {...} }. No ID: a new character. */
    public function save(Request $request, string $id = ''): Response
    {
        $user = $this->auth->requireVerifiedUser();
        $body = $request->jsonPayload('character');
        $data = $body['character'] ?? null;
        if (!is_array($data) || ($data !== [] && array_keys($data) === range(0, count($data) - 1))) {
            throw HttpException::badRequest('Send the character as an object under "character".');
        }
        if (strlen((string) json_encode($data)) > self::MAX_BYTES) {
            throw HttpException::badRequest('That character is too large to save.');
        }
        $name = trim((string) ($data['name'] ?? ''));
        if ($name === '') {
            throw HttpException::badRequest('Give the character a name to save it.');
        }
        $name = mb_substr($name, 0, self::MAX_NAME);
        unset($data['id'], $data['dirty']);

        $repo = ($this->characters)();
        $characterId = (string) ($body['characterID'] ?? $id);
        if ($characterId === '') {
            $characterId = $repo->create($user['id'], $name, $data);
            return Response::json(['characterID' => $characterId, 'name' => $name], 201);
        }
        $this->owned($characterId, $user);
        $repo->update($characterId, $name, $data);
        return Response::json(['characterID' => $characterId, 'name' => $name]);
    }

    public function delete(Request $request, string $id = ''): Response
    {
        $this->owned($id, $this->auth->requireVerifiedUser());
        ($this->characters)()->delete($id);
        return Response::noContent();
    }

    /**
     * The character if this user may use it; otherwise a 404 (someone else's isn't revealed).
     *
     * @param array{id: int, role: string} $user
     * @return array{characterID: string, ownerUserId: int, ownerName: string, campaignID: ?string, campaignName: ?string, name: string, data: array<mixed>}
     */
    private function owned(string $id, array $user): array
    {
        $character = $id !== '' ? ($this->characters)()->find($id) : null;
        if ($character === null || ($character['ownerUserId'] !== $user['id'] && $user['role'] !== 'admin')) {
            throw HttpException::notFound("No character with ID '$id'.");
        }
        return $character;
    }
}
