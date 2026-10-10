<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Repository;

use PDO;

/**
 * The published errata (tables `errata` and `errata_change`, loaded from docs/errata.sql by
 * db/seed/import_errata.php). Read-only: the errata are edited in docs/catalog_tools/errata_data.py
 * and regenerated, never through the API.
 */
final class ErrataRepository
{
    public function __construct(private PDO $db)
    {
    }

    /**
     * Every entry in book order (core sections first, then the supplements), each with its
     * machine-readable changes.
     *
     * @return list<array<string, mixed>>
     */
    public function all(): array
    {
        $changes = [];
        foreach ($this->db->query('SELECT ErrataID, ItemName, FieldName, OldValue, NewValue FROM errata_change ORDER BY ErrataChangeID') as $row) {
            $changes[(int) $row['ErrataID']][] = [
                'itemName' => $row['ItemName'],
                'field' => (string) $row['FieldName'],
                'oldValue' => $row['OldValue'],
                'newValue' => (string) $row['NewValue'],
            ];
        }
        $entries = [];
        foreach ($this->db->query('SELECT * FROM errata ORDER BY ErrataID') as $row) {
            $id = (int) $row['ErrataID'];
            $entries[] = [
                'id' => $id,
                'section' => (string) $row['Section'],
                'pageStart' => (int) $row['PageStart'],
                'pageEnd' => $row['PageEnd'] !== null ? (int) $row['PageEnd'] : null,
                'subject' => (string) $row['Subject'],
                'type' => (string) $row['ErrataType'],
                'text' => (string) $row['ErrataText'],
                'addedOn' => $row['AddedOn'],
                'changes' => $changes[$id] ?? [],
            ];
        }
        return $entries;
    }
}
