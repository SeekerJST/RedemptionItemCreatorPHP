<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Repository;

use PDO;

/**
 * Campaigns (migration 011): their members, email invitations, the GM-approved gear list, and
 * which characters are in them. Permission checks are the controller's; this is storage.
 */
final class CampaignRepository
{
    public const GEAR_PENDING = 'pending';
    public const GEAR_APPROVED = 'approved';
    public const GEAR_REJECTED = 'rejected';
    public const GEAR_WITHDRAWN = 'withdrawn';
    public const GEAR_SUPERSEDED = 'superseded';
    public const GEAR_REMOVED = 'removed';

    public function __construct(private PDO $db)
    {
    }

    // ---- campaigns -----------------------------------------------------------------

    /** @return list<array{campaignID: string, name: string, isGM: bool, gmName: string, memberCount: int}> the user's campaigns, by name */
    public function listFor(int $userId): array
    {
        $stmt = $this->db->prepare(
            'SELECT c.CampaignID, c.Name, c.GMUserID, gm.DisplayName AS GMName,
                    (SELECT COUNT(*) FROM campaign_members x WHERE x.CampaignID = c.CampaignID) AS MemberCount
               FROM campaigns c
               JOIN campaign_members m ON m.CampaignID = c.CampaignID AND m.UserID = ?
               JOIN users gm ON gm.UserID = c.GMUserID
              ORDER BY c.Name, c.CreatedAt'
        );
        $stmt->execute([$userId]);
        return array_map(static fn (array $r): array => [
            'campaignID' => (string) $r['CampaignID'],
            'name' => (string) $r['Name'],
            'isGM' => (int) $r['GMUserID'] === $userId,
            'gmName' => (string) $r['GMName'],
            'memberCount' => (int) $r['MemberCount'],
        ], $stmt->fetchAll());
    }

    /** @return ?array{campaignID: string, name: string, description: string, gmUserId: int, gmName: string} */
    public function find(string $campaignId): ?array
    {
        $stmt = $this->db->prepare(
            'SELECT c.CampaignID, c.Name, c.Description, c.GMUserID, gm.DisplayName AS GMName
               FROM campaigns c JOIN users gm ON gm.UserID = c.GMUserID
              WHERE c.CampaignID = ?'
        );
        $stmt->execute([$campaignId]);
        $r = $stmt->fetch();
        return $r === false ? null : [
            'campaignID' => (string) $r['CampaignID'],
            'name' => (string) $r['Name'],
            'description' => (string) ($r['Description'] ?? ''),
            'gmUserId' => (int) $r['GMUserID'],
            'gmName' => (string) $r['GMName'],
        ];
    }

    /** Creates a campaign with its GM as its first member. @return string the new CampaignID */
    public function create(int $gmUserId, string $name, string $description): string
    {
        $id = self::uuid();
        $this->transaction(function () use ($id, $gmUserId, $name, $description): void {
            $this->db->prepare('INSERT INTO campaigns (CampaignID, Name, Description, GMUserID) VALUES (?, ?, ?, ?)')
                ->execute([$id, $name, $description, $gmUserId]);
            $this->addMember($id, $gmUserId);
        });
        return $id;
    }

    public function update(string $campaignId, string $name, string $description): void
    {
        $this->db->prepare('UPDATE campaigns SET Name = ?, Description = ? WHERE CampaignID = ?')
            ->execute([$name, $description, $campaignId]);
    }

    /**
     * Deletes a campaign. Its members, invites and gear rows go with it (ON DELETE CASCADE), its
     * characters leave it (SET NULL), and its frozen gear copies are deleted. Characters keep their
     * own record of any gear they took from it.
     */
    public function delete(string $campaignId): void
    {
        $this->transaction(function () use ($campaignId): void {
            $copies = $this->column('SELECT ItemID FROM campaign_gear WHERE CampaignID = ?', [$campaignId]);
            $this->db->prepare('DELETE FROM campaigns WHERE CampaignID = ?')->execute([$campaignId]);
            foreach ($copies as $itemId) {
                $this->deleteItem($itemId);
            }
        });
    }

    // ---- members -------------------------------------------------------------------

    public function isMember(string $campaignId, int $userId): bool
    {
        return $this->column('SELECT 1 FROM campaign_members WHERE CampaignID = ? AND UserID = ?', [$campaignId, $userId]) !== [];
    }

    /** @return list<array{userID: int, displayName: string, isGM: bool}> the GM first, then by name */
    public function members(string $campaignId): array
    {
        $stmt = $this->db->prepare(
            'SELECT u.UserID, u.DisplayName, (c.GMUserID = u.UserID) AS IsGM
               FROM campaign_members m
               JOIN users u ON u.UserID = m.UserID
               JOIN campaigns c ON c.CampaignID = m.CampaignID
              WHERE m.CampaignID = ?
              ORDER BY IsGM DESC, u.DisplayName'
        );
        $stmt->execute([$campaignId]);
        return array_map(static fn (array $r): array => [
            'userID' => (int) $r['UserID'],
            'displayName' => (string) $r['DisplayName'],
            'isGM' => (bool) $r['IsGM'],
        ], $stmt->fetchAll());
    }

    /** The display name of the member whose account has this email, or null. */
    public function memberWithEmail(string $campaignId, string $email): ?string
    {
        $names = $this->column(
            'SELECT u.DisplayName FROM campaign_members m JOIN users u ON u.UserID = m.UserID WHERE m.CampaignID = ? AND u.Email = ?',
            [$campaignId, $email]
        );
        return $names === [] ? null : (string) $names[0];
    }

    public function addMember(string $campaignId, int $userId): void
    {
        $this->db->prepare('INSERT IGNORE INTO campaign_members (CampaignID, UserID) VALUES (?, ?)')->execute([$campaignId, $userId]);
    }

    /**
     * Takes a player out: their characters leave the campaign and their pending submissions are
     * withdrawn. Gear the GM already approved stays on the list (it's the campaign's copy).
     */
    public function removeMember(string $campaignId, int $userId): void
    {
        $this->transaction(function () use ($campaignId, $userId): void {
            $this->db->prepare('DELETE FROM campaign_members WHERE CampaignID = ? AND UserID = ?')->execute([$campaignId, $userId]);
            $this->db->prepare('UPDATE characters SET CampaignID = NULL WHERE CampaignID = ? AND OwnerUserID = ?')->execute([$campaignId, $userId]);
            $pending = $this->column('SELECT GearID FROM campaign_gear WHERE CampaignID = ? AND SubmittedByUserID = ? AND Status = ?', [$campaignId, $userId, self::GEAR_PENDING]);
            foreach ($pending as $gearId) {
                $this->closeSubmission($gearId, self::GEAR_WITHDRAWN, null);
            }
        });
    }

    // ---- invites -------------------------------------------------------------------

    /**
     * Invites an email address, or renews an invitation it already has (a new link, a new expiry;
     * the old link stops working). @return array{inviteID: string, token: string, renewed: bool}
     */
    public function invite(string $campaignId, string $email, int $invitedBy, int $ttlSeconds): array
    {
        $token = bin2hex(random_bytes(32));
        $existing = $this->column('SELECT InviteID FROM campaign_invites WHERE CampaignID = ? AND Email = ? AND Status = ?', [$campaignId, $email, 'pending']);
        if ($existing !== []) {
            $this->db->prepare('UPDATE campaign_invites SET TokenHash = ?, InvitedByUserID = ?, CreatedAt = UTC_TIMESTAMP(), ExpiresAt = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND) WHERE InviteID = ?')
                ->execute([hash('sha256', $token), $invitedBy, $ttlSeconds, $existing[0]]);
            return ['inviteID' => (string) $existing[0], 'token' => $token, 'renewed' => true];
        }
        $id = self::uuid();
        $this->db->prepare('INSERT INTO campaign_invites (InviteID, CampaignID, Email, TokenHash, InvitedByUserID, CreatedAt, ExpiresAt) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))')
            ->execute([$id, $campaignId, $email, hash('sha256', $token), $invitedBy, $ttlSeconds]);
        return ['inviteID' => $id, 'token' => $token, 'renewed' => false];
    }

    /** How many invitations this user sent in the last $windowSeconds (renewals count too). */
    public function recentInvitesBy(int $userId, int $windowSeconds): int
    {
        $stmt = $this->db->prepare('SELECT COUNT(*) FROM campaign_invites WHERE InvitedByUserID = ? AND CreatedAt > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND)');
        $stmt->execute([$userId, $windowSeconds]);
        return (int) $stmt->fetchColumn();
    }

    /** @return list<array{inviteID: string, email: string, expiresAt: string, expired: bool}> a campaign's pending invitations */
    public function pendingInvites(string $campaignId): array
    {
        $stmt = $this->db->prepare(
            'SELECT InviteID, Email, ExpiresAt, ExpiresAt <= UTC_TIMESTAMP() AS Expired
               FROM campaign_invites WHERE CampaignID = ? AND Status = ? ORDER BY CreatedAt'
        );
        $stmt->execute([$campaignId, 'pending']);
        return array_map(static fn (array $r): array => [
            'inviteID' => (string) $r['InviteID'],
            'email' => (string) $r['Email'],
            'expiresAt' => (string) $r['ExpiresAt'],
            'expired' => (bool) $r['Expired'],
        ], $stmt->fetchAll());
    }

    /** @return list<array<string, mixed>> live invitations to this email address, newest first */
    public function invitesForEmail(string $email): array
    {
        $stmt = $this->db->prepare(
            self::INVITE_SELECT . ' WHERE i.Email = ? AND i.Status = ? AND i.ExpiresAt > UTC_TIMESTAMP() ORDER BY i.CreatedAt DESC'
        );
        $stmt->execute([$email, 'pending']);
        return array_map([self::class, 'inviteRow'], $stmt->fetchAll());
    }

    /** @return ?array<string, mixed> an invitation by its ID */
    public function findInvite(string $inviteId): ?array
    {
        $stmt = $this->db->prepare(self::INVITE_SELECT . ' WHERE i.InviteID = ?');
        $stmt->execute([$inviteId]);
        $r = $stmt->fetch();
        return $r === false ? null : self::inviteRow($r);
    }

    /** @return ?array<string, mixed> an invitation by the token from its email link */
    public function findInviteByToken(string $token): ?array
    {
        if (!preg_match('/^[0-9a-f]{64}$/', $token)) {
            return null;
        }
        $stmt = $this->db->prepare(self::INVITE_SELECT . ' WHERE i.TokenHash = ?');
        $stmt->execute([hash('sha256', $token)]);
        $r = $stmt->fetch();
        return $r === false ? null : self::inviteRow($r);
    }

    /** Closes a pending invitation (accepted, declined, revoked). @return bool false if it wasn't pending */
    public function closeInvite(string $inviteId, string $status): bool
    {
        $stmt = $this->db->prepare('UPDATE campaign_invites SET Status = ?, RespondedAt = UTC_TIMESTAMP() WHERE InviteID = ? AND Status = ?');
        $stmt->execute([$status, $inviteId, 'pending']);
        return $stmt->rowCount() === 1;
    }

    private const INVITE_SELECT =
        'SELECT i.InviteID, i.CampaignID, i.Email, i.Status, i.ExpiresAt, i.ExpiresAt <= UTC_TIMESTAMP() AS Expired,
                c.Name AS CampaignName, gm.DisplayName AS GMName
           FROM campaign_invites i
           JOIN campaigns c ON c.CampaignID = i.CampaignID
           JOIN users gm ON gm.UserID = c.GMUserID';

    /** @param array<string, mixed> $r */
    private static function inviteRow(array $r): array
    {
        return [
            'inviteID' => (string) $r['InviteID'],
            'campaignID' => (string) $r['CampaignID'],
            'campaignName' => (string) $r['CampaignName'],
            'gmName' => (string) $r['GMName'],
            'email' => (string) $r['Email'],
            'status' => (string) $r['Status'],
            'expiresAt' => (string) $r['ExpiresAt'],
            'expired' => (bool) $r['Expired'],
        ];
    }

    // ---- gear ----------------------------------------------------------------------

    /**
     * A campaign's gear rows, newest first, for the viewer: the GM sees everything still open or
     * on the list; a player sees the approved list and their own submissions.
     *
     * @return list<array<string, mixed>>
     */
    public function gear(string $campaignId, int $viewerId, bool $viewerIsGM): array
    {
        $stmt = $this->db->prepare(
            'SELECT g.GearID, g.ItemID, g.SourceItemID, g.SubmittedByUserID, u.DisplayName AS SubmittedByName, g.Status,
                    g.ReviewNote, g.SubmittedAt, g.ReviewedAt, i.ItemName, i.Category, s.SizeName, i.CostRating, i.GroupSize
               FROM campaign_gear g
               JOIN item i ON i.ItemID = g.ItemID
               LEFT JOIN itemsize s ON s.ItemSizeID = i.ItemSize
               LEFT JOIN users u ON u.UserID = g.SubmittedByUserID
              WHERE g.CampaignID = ?
                AND (g.Status IN (?, ?) OR g.SubmittedByUserID = ?)
              ORDER BY i.Category, i.ItemName, g.SubmittedAt DESC'
        );
        // The GM's view: the list plus everything waiting on them. A player's: the list plus their own.
        $stmt->execute([$campaignId, self::GEAR_APPROVED, $viewerIsGM ? self::GEAR_PENDING : self::GEAR_APPROVED, $viewerId]);
        return array_map(static fn (array $r): array => [
            'gearID' => (string) $r['GearID'],
            'itemID' => (string) $r['ItemID'],
            'sourceItemID' => $r['SourceItemID'] !== null ? (string) $r['SourceItemID'] : null,
            'submittedBy' => $r['SubmittedByUserID'] !== null ? ['userID' => (int) $r['SubmittedByUserID'], 'displayName' => (string) $r['SubmittedByName']] : null,
            'status' => (string) $r['Status'],
            'reviewNote' => $r['ReviewNote'] !== null ? (string) $r['ReviewNote'] : null,
            'submittedAt' => (string) $r['SubmittedAt'],
            'reviewedAt' => $r['ReviewedAt'] !== null ? (string) $r['ReviewedAt'] : null,
            'itemName' => (string) $r['ItemName'],
            'category' => (string) $r['Category'],
            'itemSize' => $r['SizeName'],
            'CostRating' => $r['CostRating'],
            'groupSize' => $r['GroupSize'] !== null ? (int) $r['GroupSize'] : null,
        ], $stmt->fetchAll());
    }

    /** @return ?array{gearID: string, campaignID: string, itemID: string, sourceItemID: ?string, submittedBy: ?int, status: string} */
    public function findGear(string $gearId): ?array
    {
        $stmt = $this->db->prepare('SELECT GearID, CampaignID, ItemID, SourceItemID, SubmittedByUserID, Status FROM campaign_gear WHERE GearID = ?');
        $stmt->execute([$gearId]);
        $r = $stmt->fetch();
        return $r === false ? null : [
            'gearID' => (string) $r['GearID'],
            'campaignID' => (string) $r['CampaignID'],
            'itemID' => (string) $r['ItemID'],
            'sourceItemID' => $r['SourceItemID'] !== null ? (string) $r['SourceItemID'] : null,
            'submittedBy' => $r['SubmittedByUserID'] !== null ? (int) $r['SubmittedByUserID'] : null,
            'status' => (string) $r['Status'],
        ];
    }

    /**
     * Records a submission of $copyItemId (already saved, frozen) from $sourceItemId. An earlier
     * pending submission of the same item is withdrawn (this one replaces it). The GM's own
     * submissions are approved at once. @return string the new GearID
     */
    public function submitGear(string $campaignId, string $copyItemId, string $sourceItemId, int $userId, bool $approve): string
    {
        $id = self::uuid();
        $this->transaction(function () use ($id, $campaignId, $copyItemId, $sourceItemId, $userId, $approve): void {
            $earlier = $this->column('SELECT GearID FROM campaign_gear WHERE CampaignID = ? AND SourceItemID = ? AND Status = ?', [$campaignId, $sourceItemId, self::GEAR_PENDING]);
            foreach ($earlier as $gearId) {
                $this->closeSubmission($gearId, self::GEAR_WITHDRAWN, null);
            }
            $this->db->prepare('INSERT INTO campaign_gear (GearID, CampaignID, ItemID, SourceItemID, SubmittedByUserID, Status) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([$id, $campaignId, $copyItemId, $sourceItemId, $userId, self::GEAR_PENDING]);
            if ($approve) {
                $this->approve($id, null);
            }
        });
        return $id;
    }

    /**
     * Approves a pending submission. An approved earlier version of the same item is superseded:
     * it leaves the list, though characters that took it keep it.
     */
    public function approve(string $gearId, ?string $note): void
    {
        $gear = $this->findGear($gearId);
        if ($gear === null) {
            return;
        }
        if ($gear['sourceItemID'] !== null) {
            $this->db->prepare('UPDATE campaign_gear SET Status = ? WHERE CampaignID = ? AND SourceItemID = ? AND Status = ? AND GearID <> ?')
                ->execute([self::GEAR_SUPERSEDED, $gear['campaignID'], $gear['sourceItemID'], self::GEAR_APPROVED, $gearId]);
        }
        $this->db->prepare('UPDATE campaign_gear SET Status = ?, ReviewNote = ?, ReviewedAt = UTC_TIMESTAMP() WHERE GearID = ?')
            ->execute([self::GEAR_APPROVED, $note, $gearId]);
    }

    /**
     * Closes a submission without approving it (rejected, withdrawn) or takes approved gear off
     * the list (removed). A copy nobody could have equipped (it was never approved) is deleted.
     */
    public function closeSubmission(string $gearId, string $status, ?string $note): void
    {
        $gear = $this->findGear($gearId);
        if ($gear === null) {
            return;
        }
        $this->db->prepare('UPDATE campaign_gear SET Status = ?, ReviewNote = COALESCE(?, ReviewNote), ReviewedAt = UTC_TIMESTAMP() WHERE GearID = ?')
            ->execute([$status, $note, $gearId]);
        if ($gear['status'] === self::GEAR_PENDING && $status !== self::GEAR_REJECTED) {
            // Withdrawn before review: nobody saw or equipped it. (A rejected copy stays, so the
            // player can still see what the GM's note is about.)
            $this->deleteItem($gear['itemID']);
        }
    }

    /**
     * May this user open this item because of a campaign? The GM of its campaign and its
     * submitter always; other members once it has been on the list (approved, superseded or
     * removed: characters may still carry it).
     */
    public function maySeeGearItem(string $itemId, int $userId): bool
    {
        return $this->column(
            'SELECT 1 FROM campaign_gear g
               JOIN campaigns c ON c.CampaignID = g.CampaignID
               JOIN campaign_members m ON m.CampaignID = g.CampaignID AND m.UserID = ?
              WHERE g.ItemID = ?
                AND (c.GMUserID = ? OR g.SubmittedByUserID = ? OR g.Status IN (?, ?, ?))
              LIMIT 1',
            [$userId, $itemId, $userId, $userId, self::GEAR_APPROVED, self::GEAR_SUPERSEDED, self::GEAR_REMOVED]
        ) !== [];
    }

    // ---- characters ----------------------------------------------------------------

    /** @return list<array{characterID: string, name: string, ownerUserId: int, ownerName: string}> by name */
    public function characters(string $campaignId): array
    {
        $stmt = $this->db->prepare(
            'SELECT ch.CharacterID, ch.Name, ch.OwnerUserID, u.DisplayName
               FROM characters ch JOIN users u ON u.UserID = ch.OwnerUserID
              WHERE ch.CampaignID = ? ORDER BY ch.Name'
        );
        $stmt->execute([$campaignId]);
        return array_map(static fn (array $r): array => [
            'characterID' => (string) $r['CharacterID'],
            'name' => (string) $r['Name'],
            'ownerUserId' => (int) $r['OwnerUserID'],
            'ownerName' => (string) $r['DisplayName'],
        ], $stmt->fetchAll());
    }

    public function setCharacterCampaign(string $characterId, ?string $campaignId): void
    {
        $this->db->prepare('UPDATE characters SET CampaignID = ? WHERE CharacterID = ?')->execute([$campaignId, $characterId]);
    }

    // ---- internals -----------------------------------------------------------------

    /** Deletes an item row and its children (a campaign's frozen copy; no owner can do it). */
    private function deleteItem(string $itemId): void
    {
        foreach (['itemattribute', 'itemlimit', 'itemmodifier', 'itemtag', 'itemtask'] as $table) {
            $this->db->prepare("DELETE FROM $table WHERE ItemID = ?")->execute([$itemId]);
        }
        $this->db->prepare('DELETE FROM item WHERE ItemID = ? AND OwnerUserID IS NULL AND IsPublic = 0')->execute([$itemId]);
    }

    /**
     * @param list<mixed> $params
     * @return list<mixed> the first column of every row
     */
    private function column(string $sql, array $params): array
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_COLUMN);
    }

    /** Runs $work in a transaction, or inside the caller's if one is open. */
    private function transaction(callable $work): void
    {
        if ($this->db->inTransaction()) {
            $work();
            return;
        }
        $this->db->beginTransaction();
        try {
            $work();
            $this->db->commit();
        } catch (\Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    private static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
