<?php
declare(strict_types=1);

/*
 * Loads the errata into the database (tables `errata` and `errata_change`) for the site's
 * Errata page.
 *
 *   php db/seed/import_errata.php [path/to/errata.sql]
 *
 * docs/errata.sql is generated from docs/catalog_tools/errata_data.py (gen_errata.py) and drops
 * and recreates both tables, so this replaces whatever was there. Run it again after every
 * errata change. Needs config/config.php's db settings.
 */

use SilentSpirits\ItemCreator\Database;

$root = dirname(__DIR__, 2);
require $root . '/src/bootstrap.php';

$path = $argv[1] ?? $root . '/docs/errata.sql';
$sql = @file_get_contents($path);
if ($sql === false) {
    fwrite(STDERR, "Can't read $path\n");
    exit(1);
}

$config = require $root . '/config/config.php';
$db = Database::connect($config['db']);

// One statement at a time, so a failure names the statement (comments dropped first).
$sql = preg_replace('/^--.*$/m', '', str_replace("\r\n", "\n", $sql)) ?? $sql;
$statements = preg_split('/;\s*\n(?=\s*(?:SET|DROP|CREATE|INSERT)\b|\s*$)/', $sql) ?: [];
$run = 0;
foreach ($statements as $statement) {
    $statement = trim($statement, " \n;");
    if ($statement === '') {
        continue;
    }
    try {
        $db->exec($statement);
        $run++;
    } catch (PDOException $e) {
        fwrite(STDERR, 'Failed: ' . substr($statement, 0, 80) . "...\n  " . $e->getMessage() . "\n");
        exit(1);
    }
}
$entries = (int) $db->query('SELECT COUNT(*) FROM errata')->fetchColumn();
$changes = (int) $db->query('SELECT COUNT(*) FROM errata_change')->fetchColumn();
echo "Ran $run statements: $entries errata entries, $changes changes.\n";
