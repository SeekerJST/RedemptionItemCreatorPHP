<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Repository;

use PDO;

/** Saved characters (table `characters`, migration 010). Each belongs to one account. */
final class CharacterRepository
{
    private const JSON_FLAGS = JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;

    public function __construct(private PDO $db)
    {
    }

    /**
     * @return list<array{characterID: string, name: string, updatedAt: string, campaignID: ?string, campaignName: ?string}>
     *         the owner's characters, by name, with the campaign each is in
     */
    public function listFor(int $ownerUserId): array
    {
        $stmt = $this->db->prepare(
            'SELECT ch.CharacterID, ch.Name, ch.UpdatedAt, ch.CampaignID, c.Name AS CampaignName
               FROM characters ch LEFT JOIN campaigns c ON c.CampaignID = ch.CampaignID
              WHERE ch.OwnerUserID = ? ORDER BY ch.Name, ch.CreatedAt'
        );
        $stmt->execute([$ownerUserId]);
        return array_map(static fn (array $r): array => [
            'characterID' => (string) $r['CharacterID'],
            'name' => (string) $r['Name'],
            'updatedAt' => (string) $r['UpdatedAt'],
            'campaignID' => $r['CampaignID'] !== null ? (string) $r['CampaignID'] : null,
            'campaignName' => $r['CampaignName'] !== null ? (string) $r['CampaignName'] : null,
        ], $stmt->fetchAll());
    }

    /** @return ?array{characterID: string, ownerUserId: int, ownerName: string, campaignID: ?string, campaignName: ?string, name: string, data: array<mixed>} */
    public function find(string $characterId): ?array
    {
        $stmt = $this->db->prepare(
            'SELECT ch.CharacterID, ch.OwnerUserID, u.DisplayName AS OwnerName, ch.CampaignID, c.Name AS CampaignName, ch.Name, ch.Data
               FROM characters ch
               JOIN users u ON u.UserID = ch.OwnerUserID
               LEFT JOIN campaigns c ON c.CampaignID = ch.CampaignID
              WHERE ch.CharacterID = ?'
        );
        $stmt->execute([$characterId]);
        $row = $stmt->fetch();
        if ($row === false) {
            return null;
        }
        return [
            'characterID' => (string) $row['CharacterID'],
            'ownerUserId' => (int) $row['OwnerUserID'],
            'ownerName' => (string) $row['OwnerName'],
            'campaignID' => $row['CampaignID'] !== null ? (string) $row['CampaignID'] : null,
            'campaignName' => $row['CampaignName'] !== null ? (string) $row['CampaignName'] : null,
            'name' => (string) $row['Name'],
            'data' => (array) json_decode((string) $row['Data'], true),
        ];
    }

    /**
     * @param array<mixed> $data
     * @return string the new CharacterID
     */
    public function create(int $ownerUserId, string $name, array $data): string
    {
        $id = self::uuid();
        $this->db->prepare('INSERT INTO characters (CharacterID, OwnerUserID, Name, Data) VALUES (?, ?, ?, ?)')
            ->execute([$id, $ownerUserId, $name, json_encode($data, self::JSON_FLAGS)]);
        return $id;
    }

    /** @param array<mixed> $data */
    public function update(string $characterId, string $name, array $data): void
    {
        $this->db->prepare('UPDATE characters SET Name = ?, Data = ? WHERE CharacterID = ?')
            ->execute([$name, json_encode($data, self::JSON_FLAGS), $characterId]);
    }

    public function delete(string $characterId): void
    {
        $this->db->prepare('DELETE FROM characters WHERE CharacterID = ?')->execute([$characterId]);
    }

    private static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
