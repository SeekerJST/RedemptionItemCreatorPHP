<?php
declare(strict_types=1);

/*
 * End-to-end smoke test against a running API. Creates, reads, updates,
 * exports, and deletes a throwaway item, then checks the error paths.
 *
 *   php -S localhost:5135 -t public dev/router.php     (in one terminal)
 *   php tests/smoke.php [http://localhost:5135]        (in another)
 *
 * Needs allow_writes => true in config/config.php, and its database settings: the test creates
 * its own throwaway accounts (smoke-*@example.invalid) directly in the database, signs in as
 * them, and removes them at the end. It also flips IsPublic on its own item (no API route can
 * publish one). The account checks read the emailed links from the mail log, so the server
 * must use mail transport 'log' (the local default).
 */
$base = rtrim($argv[1] ?? 'http://localhost:5135', '/') . '/itemcreator';
$failures = 0;

/** Cookie jars, one per account the test acts as ('anon' has none). as() switches between them. */
$jars = ['anon' => []];
$as = 'anon';
function as_(string $who): void
{
    global $jars, $as;
    $jars[$who] ??= [];
    $as = $who;
}

/**
 * A request as the current account (its session cookie), with the X-SSGS-Request header that
 * requests changing something need, unless $csrfHeader is false.
 *
 * @return array{0: int, 1: string, 2: array<string, string>} status, body, headers
 */
function call(string $method, string $url, ?string $body = null, bool $csrfHeader = true): array
{
    global $jars, $as;
    $header = "Content-Type: application/json\r\n" . ($csrfHeader ? "X-SSGS-Request: 1\r\n" : '');
    if ($jars[$as] !== []) {
        $header .= 'Cookie: ' . implode('; ', array_map(static fn ($k, $v) => "$k=$v", array_keys($jars[$as]), $jars[$as])) . "\r\n";
    }
    $context = stream_context_create(['http' => [
        'method' => $method,
        'header' => $header,
        'content' => $body ?? '',
        'ignore_errors' => true, // return 4xx/5xx bodies instead of failing
        'follow_location' => 0, // see redirects (Sign in with Google) rather than following them
    ]]);
    $responseBody = (string) @file_get_contents($url, false, $context);

    $status = 0;
    $headers = [];
    foreach ($http_response_header ?? [] as $line) {
        if (preg_match('#^HTTP/\S+ (\d+)#', $line, $m)) {
            $status = (int) $m[1];
        } elseif (strpos($line, ':') !== false) {
            [$name, $value] = explode(':', $line, 2);
            $headers[strtolower(trim($name))] = trim($value);
            if (strcasecmp(trim($name), 'Set-Cookie') === 0 && $as !== 'anon') {
                [$pair] = explode(';', trim($value), 2);
                [$k, $v] = array_pad(explode('=', $pair, 2), 2, '');
                if ($v === '' || stripos($value, 'expires=Thu, 01 Jan 1970') !== false || preg_match('/expires=[^;]*19[0-9]{2}/i', $value)) {
                    unset($jars[$as][$k]);
                } else {
                    $jars[$as][$k] = $v;
                }
            }
        }
    }
    return [$status, $responseBody, $headers];
}

/**
 * The newest logged email to $to that contains $containing, as text ('' if none), from the server's
 * mail log. File times only resolve to the second, so emails sent in the same second can't be told
 * apart by age: $containing picks the one wanted (e.g. 'reset=').
 */
function lastMail(string $to, string $containing = ''): string
{
    global $mailDir;
    $files = glob($mailDir . '/*.txt') ?: [];
    usort($files, static fn ($a, $b) => filemtime($b) <=> filemtime($a) ?: strcmp($b, $a));
    foreach ($files as $file) {
        $text = (string) file_get_contents($file);
        if (stripos($text, "To: $to\n") === 0 && ($containing === '' || strpos($text, $containing) !== false)) {
            return $text;
        }
    }
    return '';
}

function check(string $label, bool $ok, string $extra = ''): void
{
    global $failures;
    echo ($ok ? '  ok   ' : '  FAIL ') . $label . ($ok || $extra === '' ? '' : "\n         $extra") . "\n";
    if (!$ok) {
        $failures++;
    }
}

// Shaped like the object App.jsx builds, quirks included: string PowerSlots,
// grid bookkeeping keys, a comma inside a tag name, and a blank limit row.
$item = [
    'itemID' => null,
    'itemName' => 'Smoke Test Blaster',
    'itemSize' => 'SMALL',
    'CostRating' => 2,
    'category' => 'Weapons: Firearms',
    'description' => 'A test blaster, with "quotes" and, commas.',
    'IsPublic' => true, // a client can't publish an item: ignored
    'modifierList' => [['modifierID' => 'Modifier_2', 'modifierName' => 'Firearms']],
    'taskList' => [['taskID' => 'Task_3', 'taskName' => 'Hacking']],
    'attributeList' => [
        ['id' => 1, 'AttributeName' => 3, 'Scale' => '1', 'Rank' => '4', 'BuildPoints' => 36, 'PowerSlots' => '0', '$level' => 0, 'AttributeSystem' => 'Weapons'],
        ['id' => 2, 'AttributeName' => 20, 'Scale' => '2', 'Rank' => '2', 'BuildPoints' => 20, 'PowerSlots' => 0, 'data' => [], 'AttributeSystem' => 'Modifiers'],
        ['id' => 3, 'AttributeName' => 26, 'Scale' => '1', 'Rank' => '18', 'BuildPoints' => 36, 'PowerSlots' => 1, 'AttributeSystem' => 'Tasks'],
        // Sub-rows of the Attack (row 1), listed after other rows and out of id order, as a
        // drag leaves them: the order must survive a save, and the export must regroup them.
        ['id' => 5, 'parentId' => 1, 'AttributeName' => 24, 'Scale' => '1', 'Rank' => 2, 'Implementation' => 'ammunition', 'BuildPoints' => 10, 'PowerSlots' => 0, 'AttributeSystem' => 'Weapons'],
        ['id' => 4, 'parentId' => 1, 'AttributeName' => 40, 'Scale' => '1', 'Rank' => 2, 'Implementation' => 'kinetic', 'BuildPoints' => 27, 'PowerSlots' => 0, 'AttributeSystem' => 'Weapons'],
    ],
    'limitList' => [
        ['id' => 1, 'LimitDesc' => 'No Far Range', 'LimitScale' => '2', 'BuildPoints' => -20],
        ['id' => 2, 'LimitDesc' => '', 'LimitScale' => 1, 'BuildPoints' => 0],
    ],
    'tagList' => [['id' => 1, 'TagDesc' => 'Harder, Better, Faster, Stronger', 'TagRank' => 1, 'TagFree' => false, 'BuildPoints' => 5]],
];

// ---- test accounts: A owns the items, B is someone else, C hasn't confirmed their email ----
$config = require __DIR__ . '/../config/config.php';
$db = $config['db'];
$pdo = new PDO(
    sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $db['host'], $db['port'] ?? 3306, $db['name']),
    $db['user'],
    $db['pass'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
);
$mailDir = $config['mail']['log_dir'] ?? (sys_get_temp_dir() . '/itemcreator-mail');
$cleanUp = static function () use ($pdo): void {
    // Campaign gear copies have no owner: find them through the smoke GM's campaigns.
    $pdo->exec("DELETE i FROM item i JOIN campaign_gear g ON g.ItemID = i.ItemID JOIN campaigns c ON c.CampaignID = g.CampaignID
                  JOIN users u ON u.UserID = c.GMUserID WHERE u.Email LIKE 'smoke-%@example.invalid'");
    $pdo->exec("DELETE i FROM item i JOIN users u ON u.UserID = i.OwnerUserID WHERE u.Email LIKE 'smoke-%@example.invalid'");
    $pdo->exec("DELETE FROM login_attempts WHERE Email LIKE 'smoke-%@example.invalid'");
    $pdo->exec("DELETE FROM users WHERE Email LIKE 'smoke-%@example.invalid'");
};
$cleanUp(); // leftovers from an interrupted run
$password = 'smoke test password';
foreach (['a' => true, 'b' => true, 'c' => false] as $who => $verified) {
    $pdo->prepare('INSERT INTO users (Email, DisplayName, PasswordHash, EmailVerifiedAt) VALUES (?, ?, ?, ' . ($verified ? 'UTC_TIMESTAMP()' : 'NULL') . ')')
        ->execute(["smoke-$who@example.invalid", 'Smoke ' . strtoupper($who), password_hash($password, PASSWORD_DEFAULT)]);
    as_($who);
    call('POST', "$base/auth/login", json_encode(['email' => "smoke-$who@example.invalid", 'password' => $password]));
}

echo "Lookups\n";
[$status, $body] = call('GET', "$base/getitemsizes/");
$sizes = json_decode($body, true);
check('getitemsizes returns an ID => name map', $status === 200 && is_array($sizes) && in_array('SMALL', $sizes, true), $body);
foreach (['getitemsizesds', 'getskillsds', 'getitemattributesds', 'getattributescaleds', 'getallitems'] as $action) {
    [$status, $body] = call('GET', "$base/$action/");
    check("$action returns a JSON array", $status === 200 && is_array(json_decode($body, true)), "HTTP $status $body");
}

echo "Create\n";
as_('anon');
[$status] = call('POST', "$base/createitem", json_encode($item));
check('saving an item takes a signed-in account (401)', $status === 401, "HTTP $status");
as_('c');
[$status, $body] = call('POST', "$base/createitem", json_encode($item));
check('... with a confirmed email (403)', $status === 403 && strpos($body, 'Confirm your email') !== false, "HTTP $status $body");
as_('a');
[$status] = call('POST', "$base/createitem", json_encode($item), false);
check('a change without the X-SSGS-Request header is refused (403)', $status === 403, "HTTP $status");
[$status, $body] = call('POST', "$base/createitem", json_encode($item));
$created = json_decode($body, true);
$id = $created['itemID'] ?? null;
check('createitem returns 201 with a new itemID', $status === 201 && is_string($id) && strlen($id) === 36, "HTTP $status $body");
if ($id === null) {
    exit("Can't continue without an item.\n");
}

echo "Read\n";
[$status, $body] = call('GET', "$base/getitem/$id");
$read = json_decode($body, true);
[, $body] = call('GET', "$base/getallitems");
check('getallitems lists your own private item', in_array($id, array_column(json_decode($body, true) ?? [], 'itemID'), true), $body);
as_('b');
[, $listB] = call('GET', "$base/getallitems");
[$statusB] = call('GET', "$base/getitem/$id");
as_('anon');
[, $listAnon] = call('GET', "$base/getallitems");
as_('a');
check("someone else's private item isn't listed, signed in or not",
    !in_array($id, array_column(json_decode($listB, true) ?? [], 'itemID'), true) && !in_array($id, array_column(json_decode($listAnon, true) ?? [], 'itemID'), true));
check("someone else's private item is a 404, not a 403 (it doesn't leak that it exists)", $statusB === 404, "HTTP $statusB");
check('getitem returns the item',$status === 200 && ($read['itemName'] ?? null) === 'Smoke Test Blaster', "HTTP $status $body");
check('size comes back by name', ($read['itemSize'] ?? null) === 'SMALL');
check('CostRating is saved', ($read['CostRating'] ?? null) === 2);
check('category is saved', ($read['category'] ?? null) === 'Weapons: Firearms', $body);
check('description is saved', ($read['description'] ?? null) === 'A test blaster, with "quotes" and, commas.', $body);
check('a new item is private even if the client says IsPublic', ($read['IsPublic'] ?? null) === false, $body);
check('attributes round-trip, with AttributeSystem', count($read['attributeList'] ?? []) === 5 && $read['attributeList'][0]['AttributeSystem'] === 'Weapons', $body);
check('attributes come back in the saved order, not id order', array_column($read['attributeList'] ?? [], 'id') === [1, 2, 3, 5, 4], $body);
check('parentId round-trips (null for top-level rows)', array_column($read['attributeList'] ?? [], 'parentId') === [null, null, null, 1, 1], $body);
check('Implementation round-trips (null when not set)', array_column($read['attributeList'] ?? [], 'Implementation') === [null, null, null, 'ammunition', 'kinetic'], $body);
check('PowerSlots "0" string is stored as a number', ($read['attributeList'][0]['PowerSlots'] ?? null) === 0);
check('attribute Rank "4" is saved and comes back as the integer 4', ($read['attributeList'][0]['Rank'] ?? null) === 4, $body);
check('TagFree comes back as a boolean', ($read['tagList'][0]['TagFree'] ?? null) === false, $body);
check('modifier/task IDs keep their prefixes', ($read['modifierList'][0]['modifierID'] ?? null) === 'Modifier_2' && ($read['taskList'][0]['taskID'] ?? null) === 'Task_3');

echo "Update\n";
$update = $read;
$update['itemName'] = 'Smoke Test Blaster Mk II';
$update['description'] = 'Now with more blast.';
$update['itemSize'] = 'medium'; // size names match case-insensitively
$update['tagList'] = [];
$update['attributeList'] = array_slice($update['attributeList'], 0, 1);
[$status, $body] = call('PUT', "$base/updateitem/$id", json_encode($update));
check('updateitem returns 200', $status === 200, "HTTP $status $body");
[, $body] = call('GET', "$base/getitem/$id");
$reread = json_decode($body, true);
check('update replaced name, size, and child rows',
    ($reread['itemName'] ?? null) === 'Smoke Test Blaster Mk II'
    && ($reread['itemSize'] ?? null) === 'MEDIUM'
    && ($reread['description'] ?? null) === 'Now with more blast.'
    && count($reread['attributeList']) === 1
    && $reread['tagList'] === [], $body);
as_('b');
[$status] = call('PUT', "$base/updateitem/$id", json_encode($update));
[$statusDelete] = call('DELETE', "$base/deleteitem/$id");
as_('a');
check("someone else's private item can't be updated or deleted (404)", $status === 404 && $statusDelete === 404, "HTTP $status / $statusDelete");
[, $body] = call('GET', "$base/getitem/$id");
check('... and is unchanged', (json_decode($body, true)['itemName'] ?? null) === 'Smoke Test Blaster Mk II', $body);
[$status] = call('PUT', "$base/updateitem/not-$id", json_encode($update));
check('updateitem rejects a URL ID that differs from the body', $status === 400);

echo "Export\n";
[$status, $body, $headers] = call('POST', "$base/exportitemtocvs/download", json_encode($item));
check('POST export returns a CSV attachment', $status === 200 && strpos($headers['content-disposition'] ?? '', 'Smoke Test Blaster.csv') !== false, "HTTP $status $body");
check('commas in names are quoted', strpos($body, '"Harder, Better, Faster, Stronger",1,False,5') !== false, $body);
check('Modifier/Task rows are qualified with their names', strpos($body, 'Modifier - Firearms') !== false && strpos($body, 'Task - Hacking') !== false, $body);
check('attribute header has an Implementation column', strpos($body, "System,Attribute Name,Implementation,Scale,Rank,Build Points,Power Slots\n") !== false, $body);
check('sub-rows follow their parent, marked and with their implementation',
    strpos($body, "Weapons,Attack,,Minor,4,36,0\nWeapons,> Resource,Ammunition,Minor,2,10,0\nWeapons,> Attack Multiplier,Kinetic,Minor,2,27,0\nModifiers,") !== false, $body);
check('the category and description frame the Cost Rating', strpos($body, "Item Size,SMALL\nCategory,Weapons: Firearms\nCost Rating,2\nDescription,\"A test blaster, with \"\"quotes\"\" and, commas.\"\n") !== false, $body);
check('blank limit rows are skipped', substr_count($body, 'No Far Range') === 1 && strpos($body, ",Minor,0\n") === false, $body);
[$status, $getBody] = call('GET', "$base/exportitemtocvs/download?item=" . rawurlencode(json_encode($item)));
check('GET ?item= export (the C# contract) matches POST', $status === 200 && $getBody === $body);

echo "PDF export\n";
$statBlock = [
    'name' => 'Smoke Test Blaster', 'description' => 'A test blaster, with "quotes" & <angle brackets>.',
    'category' => 'Weapons: Firearms', 'size' => 'Small', 'cr' => 2, 'cc' => 3,
    'sections' => [
        ['title' => 'COMBAT', 'entries' => [['label' => 'Attack', 'value' => 'Energy Ranged (Firefight) 4x'], ['label' => 'Body Track', 'value' => '10']]],
        ['title' => 'EFFECTS', 'entries' => [['label' => 'Tags', 'value' => '[Harder, Better, Faster, Stronger]']]],
    ],
];
[$status, $body, $headers] = call('POST', "$base/exportitemtopdf/download", json_encode($statBlock));
check('exportitemtopdf returns a PDF attachment', $status === 200 && strpos($headers['content-type'] ?? '', 'application/pdf') === 0
    && strncmp($body, '%PDF-', 5) === 0 && strpos($headers['content-disposition'] ?? '', 'Smoke Test Blaster.pdf') !== false, "HTTP $status " . substr($body, 0, 200));
[$status, $body] = call('POST', "$base/exportitemtopdf/download", json_encode(['name' => 'X', 'sections' => [['title' => 'NONSENSE', 'entries' => []]]]));
check('a stat block section the book does not have is a 400', $status === 400 && strpos($body, 'COMBAT') !== false, "HTTP $status $body");
[$status] = call('POST', "$base/exportitemtopdf/download", json_encode(['sections' => []]));
check('a stat block without a name is a 400', $status === 400);
[$status, , $headers] = call('GET', "$base/exportitemtopdf/download");
check('exportitemtopdf takes POST only', $status === 405 && ($headers['allow'] ?? '') === 'POST');

echo "Public (read-only) items\n";
$setPublic = static fn (int $flag) => $pdo->prepare('UPDATE item SET IsPublic = ? WHERE ItemID = ?')->execute([$flag, $id]);
$setPublic(1);
[, $body] = call('GET', "$base/getitem/$id");
check('getitem reports IsPublic', (json_decode($body, true)['IsPublic'] ?? null) === true, $body);
[, $body] = call('GET', "$base/getallitems");
$listed = array_column(json_decode($body, true) ?? [], 'IsPublic', 'itemID');
check('getallitems reports IsPublic', ($listed[$id] ?? null) === true, $body);
$categories = array_column(json_decode($body, true) ?? [], 'category', 'itemID');
check('getallitems reports the category', ($categories[$id] ?? null) === 'Weapons: Firearms', $body);
[$status, $body] = call('PUT', "$base/updateitem/$id", json_encode($update));
check('updating a public item is a 403', $status === 403 && strpos($body, 'read-only') !== false, "HTTP $status $body");
[$status] = call('DELETE', "$base/deleteitem/$id");
check('deleting a public item is a 403', $status === 403);
[$status] = call('GET', "$base/getitem/$id");
check('the public item is still there', $status === 200);
$setPublic(0);

echo "Delete\n";
[$status] = call('DELETE', "$base/deleteitem/$id");
check('deleteitem returns 204', $status === 204);
[$status] = call('GET', "$base/getitem/$id");
check('deleted item is gone (404)', $status === 404);
[$status] = call('DELETE', "$base/deleteitem/$id");
check('deleting again is a 404', $status === 404);

echo "Validation\n";
[$status] = call('POST', "$base/createitem", '{not json');
check('malformed JSON is a 400', $status === 400);
[$status, $body] = call('POST', "$base/createitem", json_encode(['itemName' => 'X', 'itemSize' => 'GARGANTUAN']));
check('unknown size is a 400 naming the valid sizes', $status === 400 && strpos($body, 'COLOSSAL') !== false, $body);
[$status] = call('POST', "$base/createitem", json_encode(['itemName' => 'X', 'itemSize' => 'SMALL', 'attributeList' => [['id' => 1, 'AttributeName' => 'lots']]]));
check('non-numeric attribute ID is a 400', $status === 400);
[$status, $body] = call('POST', "$base/createitem", json_encode(['itemName' => 'X', 'itemSize' => 'SMALL', 'attributeList' => [['id' => 1, 'AttributeName' => 5, 'Rank' => 'high']]]));
check('non-numeric attribute Rank is a 400', $status === 400 && strpos($body, 'attributeList[0].Rank') !== false, $body);
[$status, $body] = call('POST', "$base/createitem", json_encode(['itemName' => 'X', 'itemSize' => 'SMALL', 'attributeList' => [
    ['id' => 1, 'AttributeName' => 3], ['id' => 2, 'parentId' => 9, 'AttributeName' => 40],
]]));
check('a parentId matching no row is a 400', $status === 400 && strpos($body, 'attributeList[1].parentId') !== false, $body);
[$status, $body] = call('POST', "$base/createitem", json_encode(['itemName' => 'X', 'itemSize' => 'SMALL', 'attributeList' => [
    ['id' => 1, 'AttributeName' => 3], ['id' => 2, 'parentId' => 1, 'AttributeName' => 40], ['id' => 3, 'parentId' => 2, 'AttributeName' => 40],
]]));
check('sub-rows nested two deep are a 400', $status === 400 && strpos($body, 'two levels deep') !== false, $body);
[$status, , $headers] = call('GET', "$base/createitem");
check('wrong method is a 405 with Allow', $status === 405 && ($headers['allow'] ?? '') === 'POST');
[$status] = call('GET', "$base/nosuchaction");
check('unknown action is a 404', $status === 404);

echo "Characters\n";
as_('anon');
[$status, $body] = call('GET', "$base/characters/list");
check('characters/list: nobody signed in gets an empty list', $status === 200 && json_decode($body, true) === [], "HTTP $status $body");
[$status] = call('POST', "$base/characters/save", json_encode(['character' => ['name' => 'Smoke Hero']]));
check('saving a character takes a signed-in account (401)', $status === 401, "HTTP $status");
as_('c');
[$status] = call('POST', "$base/characters/save", json_encode(['character' => ['name' => 'Smoke Hero']]));
check('... with a confirmed email (403)', $status === 403, "HTTP $status");
as_('a');
[$status, $body] = call('POST', "$base/characters/save", json_encode(['character' => ['name' => 'Smoke Hero', 'concept' => 'Testing Everything', 'stats' => ['logical' => 7]]]));
$characterId = json_decode($body, true)['characterID'] ?? '';
check('characters/save creates a character (201)', $status === 201 && strlen($characterId) === 36, "HTTP $status $body");
[$status, $body] = call('GET', "$base/characters/list");
check('it shows in its owner\'s list', in_array($characterId, array_column(json_decode($body, true) ?? [], 'characterID'), true), $body);
[$status, $body] = call('PUT', "$base/characters/save/$characterId", json_encode(['characterID' => $characterId, 'character' => ['name' => 'Smoke Hero II', 'concept' => 'Testing Everything']]));
[$status2, $body2] = call('GET', "$base/characters/get/$characterId");
$loaded = json_decode($body2, true);
check('characters/save updates it; characters/get returns the whole character',
    $status === 200 && $status2 === 200 && ($loaded['name'] ?? '') === 'Smoke Hero II' && ($loaded['character']['concept'] ?? '') === 'Testing Everything', "HTTP $status / $status2 $body2");
[$status] = call('POST', "$base/characters/save", json_encode(['character' => ['name' => '   ']]));
check('a character needs a name (400)', $status === 400, "HTTP $status");
as_('b');
[$statusGet] = call('GET', "$base/characters/get/$characterId");
[$statusPut] = call('PUT', "$base/characters/save/$characterId", json_encode(['characterID' => $characterId, 'character' => ['name' => 'Stolen']]));
[$statusDelete] = call('DELETE', "$base/characters/delete/$characterId");
[, $listB] = call('GET', "$base/characters/list");
check("someone else's character is a 404 to get, save or delete, and isn't listed",
    $statusGet === 404 && $statusPut === 404 && $statusDelete === 404 && !in_array($characterId, array_column(json_decode($listB, true) ?? [], 'characterID'), true),
    "HTTP $statusGet / $statusPut / $statusDelete");
as_('a');
[$status] = call('DELETE', "$base/characters/delete/$characterId");
[$statusGone] = call('GET', "$base/characters/get/$characterId");
check('characters/delete removes it (204, then 404)', $status === 204 && $statusGone === 404, "HTTP $status / $statusGone");

echo "Campaigns\n";
$json = static fn (string $body): array => (array) json_decode($body, true);
as_('anon');
[$status, $body] = call('GET', "$base/campaigns/list");
check('campaigns/list: nobody signed in gets nothing', $status === 200 && $json($body) === ['campaigns' => [], 'invites' => []], "HTTP $status $body");
as_('c');
[$status] = call('POST', "$base/campaigns/save", json_encode(['name' => 'Smoke Campaign']));
check('starting a campaign takes a confirmed email (403)', $status === 403, "HTTP $status");
as_('a');
[$status, $body] = call('POST', "$base/campaigns/save", json_encode(['name' => '  Smoke   Campaign ', 'description' => 'Testing']));
$campaignId = $json($body)['campaignID'] ?? '';
check('campaigns/save starts a campaign (201), its name tidied', $status === 201 && strlen($campaignId) === 36 && ($json($body)['name'] ?? '') === 'Smoke Campaign', "HTTP $status $body");
[, $body] = call('GET', "$base/campaigns/list");
$mine = array_values(array_filter($json($body)['campaigns'] ?? [], static fn ($c) => $c['campaignID'] === $campaignId));
check('it lists for its creator, who is its GM', count($mine) === 1 && $mine[0]['isGM'] === true && $mine[0]['memberCount'] === 1, $body);
as_('b');
[$status] = call('GET', "$base/campaigns/get/$campaignId");
check("someone not in it gets a 404", $status === 404, "HTTP $status");
[$status] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'smoke-c@example.invalid']));
check('... and can\'t invite to it (404)', $status === 404, "HTTP $status");

as_('a');
[$status] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'not an email']));
check('invite: a bad email is a 400', $status === 400, "HTTP $status");
[$status, $body] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'Smoke-B@example.invalid']));
check('the GM invites a player by email (201)', $status === 201, "HTTP $status $body");
as_('b');
[, $body] = call('GET', "$base/campaigns/list");
$invites = array_values(array_filter($json($body)['invites'] ?? [], static fn ($i) => $i['campaignID'] === $campaignId));
check('the invitation shows on the invitee\'s account, with the campaign and GM', count($invites) === 1 && $invites[0]['campaignName'] === 'Smoke Campaign' && $invites[0]['gmName'] === 'Smoke A' && !isset($invites[0]['email']), $body);
as_('c');
[$status] = call('POST', "$base/campaigns/respond", json_encode(['inviteID' => $invites[0]['inviteID'] ?? '', 'accept' => true]));
check('someone else can\'t answer it by ID', $status === 403 || $status === 404, "HTTP $status");
as_('b');
[$status, $body] = call('POST', "$base/campaigns/respond", json_encode(['inviteID' => $invites[0]['inviteID'] ?? '', 'accept' => true]));
[$status2, $body2] = call('GET', "$base/campaigns/get/$campaignId");
$campaign = $json($body2);
check('accepting joins the campaign; a player sees it but not its invitations',
    $status === 200 && $status2 === 200 && count($campaign['members'] ?? []) === 2 && ($campaign['isGM'] ?? null) === false && ($campaign['invites'] ?? null) === [], "HTTP $status $body / $status2 $body2");
[$status] = call('POST', "$base/campaigns/respond", json_encode(['inviteID' => $invites[0]['inviteID'] ?? '', 'accept' => true]));
check('an answered invitation can\'t be used again (404)', $status === 404, "HTTP $status");
[$status] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'smoke-c@example.invalid']));
check('a player can\'t invite (403)', $status === 403, "HTTP $status");
as_('a');
[$status, $body] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'smoke-b@example.invalid']));
check('inviting someone already in it is a 400', $status === 400 && strpos($body, 'Smoke B') !== false, "HTTP $status $body");
[$status, $body] = call('POST', "$base/campaigns/invite", json_encode(['campaignID' => $campaignId, 'email' => 'smoke-e@example.invalid']));
$inviteE = $json($body)['inviteID'] ?? '';
$mail = lastMail('smoke-e@example.invalid', 'invite=');
if ($mail !== '' && preg_match('/invite=([0-9a-f]{64})/', $mail, $m)) {
    as_('anon');
    [$status, $body] = call('GET', "$base/campaigns/invitation/{$m[1]}");
    check('an emailed invitation link says what it\'s for, before signing in', $status === 200 && ($json($body)['campaignName'] ?? '') === 'Smoke Campaign', "HTTP $status $body");
    as_('a');
} else {
    echo "  skip the emailed invitation link (the server's mail transport isn't 'log')\n";
}
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
check('the GM sees invitations still waiting', in_array('smoke-e@example.invalid', array_column($json($body)['invites'] ?? [], 'email'), true), $body);
[$status] = call('DELETE', "$base/campaigns/revokeinvite/$inviteE");
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
check('the GM revokes one (204), and it\'s gone', $status === 204 && !in_array('smoke-e@example.invalid', array_column($json($body)['invites'] ?? [], 'email'), true), "HTTP $status $body");

// Gear: B builds a gun and submits it; A (the GM) reviews it.
as_('b');
$gun = $item;
$gun['itemName'] = 'Smoke Campaign Gun';
[, $body] = call('POST', "$base/createitem", json_encode($gun));
$gunId = $json($body)['itemID'] ?? '';
[, $catalog] = call('GET', "$base/getallitems");
$publicId = '';
foreach ($json($catalog) as $row) {
    if ($row['IsPublic']) {
        $publicId = $row['itemID'];
        break;
    }
}
[$status] = call('POST', "$base/campaigns/submitgear", json_encode(['campaignID' => $campaignId, 'itemID' => $publicId]));
check('catalog gear can\'t be submitted (400)', $publicId === '' || $status === 400, "HTTP $status");
[$status, $body] = call('POST', "$base/campaigns/submitgear", json_encode(['campaignID' => $campaignId, 'itemID' => $gunId]));
$gearId = $json($body)['gearID'] ?? '';
check('a player submits gear they built: it waits for the GM (201, pending)', $status === 201 && ($json($body)['status'] ?? '') === 'pending', "HTTP $status $body");
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
$row = array_values(array_filter($json($body)['gear'] ?? [], static fn ($g) => $g['gearID'] === $gearId))[0] ?? [];
$copyId = $row['itemID'] ?? '';
check('the submitter sees it pending; the list holds a copy, not their item', ($row['status'] ?? '') === 'pending' && $copyId !== '' && $copyId !== $gunId, $body);
[$status] = call('GET', "$base/getitem/$copyId");
$frozen = $gun;
$frozen['itemID'] = $copyId;
$frozen['itemName'] = 'Sneaky Edit';
[$statusPut] = call('PUT', "$base/updateitem/$copyId", json_encode($frozen));
check('the submitter can open the copy but not edit it (200, 404)', $status === 200 && $statusPut === 404, "HTTP $status / $statusPut");
[$status] = call('POST', "$base/campaigns/reviewgear", json_encode(['gearID' => $gearId, 'approve' => true]));
check('a player can\'t approve gear (403)', $status === 403, "HTTP $status");
as_('a');
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
check('the GM sees it waiting', in_array($gearId, array_column(array_filter($json($body)['gear'] ?? [], static fn ($g) => $g['status'] === 'pending'), 'gearID'), true), $body);
[$status] = call('POST', "$base/campaigns/reviewgear", json_encode(['gearID' => $gearId, 'approve' => true, 'note' => 'Looks fair.']));
check('the GM approves it (204)', $status === 204, "HTTP $status");
[$status] = call('POST', "$base/campaigns/reviewgear", json_encode(['gearID' => $gearId, 'approve' => false]));
check('it can\'t be reviewed twice (400)', $status === 400, "HTTP $status");

as_('b');
$gun['itemID'] = $gunId;
$gun['itemName'] = 'Smoke Campaign Gun Mk II';
call('PUT', "$base/updateitem/$gunId", json_encode($gun));
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
$names = array_column(array_filter($json($body)['gear'] ?? [], static fn ($g) => $g['status'] === 'approved'), 'itemName');
check('editing your own item doesn\'t change the approved copy', $names === ['Smoke Campaign Gun'], json_encode($names));
[, $body] = call('POST', "$base/campaigns/submitgear", json_encode(['campaignID' => $campaignId, 'itemID' => $gunId]));
$gearId2 = $json($body)['gearID'] ?? '';
as_('a');
call('POST', "$base/campaigns/reviewgear", json_encode(['gearID' => $gearId2, 'approve' => true]));
[, $body] = call('GET', "$base/campaigns/get/$campaignId");
$approved = array_values(array_filter($json($body)['gear'] ?? [], static fn ($g) => $g['status'] === 'approved'));
check('approving a resubmission replaces the old version on the list', array_column($approved, 'itemName') === ['Smoke Campaign Gun Mk II'], $body);
$aGun = $item;
$aGun['itemName'] = 'Smoke GM Gun';
[, $body] = call('POST', "$base/createitem", json_encode($aGun));
[$status, $body] = call('POST', "$base/campaigns/submitgear", json_encode(['campaignID' => $campaignId, 'itemID' => $json($body)['itemID'] ?? '']));
check('the GM\'s own gear goes straight onto the list', $status === 201 && ($json($body)['status'] ?? '') === 'approved', "HTTP $status $body");

// Characters: B brings one in; A can view it, not change it.
as_('b');
[, $body] = call('POST', "$base/characters/save", json_encode(['character' => ['name' => 'Smoke Victor']]));
$victorId = $json($body)['characterID'] ?? '';
[$status] = call('POST', "$base/campaigns/setcharacter", json_encode(['characterID' => $victorId, 'campaignID' => $campaignId]));
[, $body] = call('GET', "$base/characters/list");
$listed = array_values(array_filter($json($body), static fn ($c) => $c['characterID'] === $victorId))[0] ?? [];
check('a player brings their character into the campaign', $status === 200 && ($listed['campaignName'] ?? '') === 'Smoke Campaign', "HTTP $status $body");
as_('a');
[$status, $body] = call('GET', "$base/characters/get/$victorId");
[$statusPut] = call('PUT', "$base/characters/save/$victorId", json_encode(['characterID' => $victorId, 'character' => ['name' => 'GM Edit']]));
[, $campaignBody] = call('GET', "$base/campaigns/get/$campaignId");
check('the rest of the campaign can view it read-only (200, readOnly; a save is a 404)',
    $status === 200 && ($json($body)['readOnly'] ?? null) === true && ($json($body)['ownerName'] ?? '') === 'Smoke B' && $statusPut === 404
    && in_array($victorId, array_column($json($campaignBody)['characters'] ?? [], 'characterID'), true), "HTTP $status / $statusPut $body");
[$status] = call('POST', "$base/campaigns/setcharacter", json_encode(['characterID' => $victorId, 'campaignID' => null]));
as_('b');
[, $body] = call('GET', "$base/characters/list");
$listed = array_values(array_filter($json($body), static fn ($c) => $c['characterID'] === $victorId))[0] ?? [];
check('the GM can take a character out of the campaign', $status === 200 && array_key_exists('campaignID', $listed) && $listed['campaignID'] === null, "HTTP $status $body");
call('POST', "$base/campaigns/setcharacter", json_encode(['characterID' => $victorId, 'campaignID' => $campaignId]));

as_('a');
$bId = (int) $pdo->query("SELECT UserID FROM users WHERE Email = 'smoke-b@example.invalid'")->fetchColumn();
[$status] = call('DELETE', "$base/campaigns/removemember/$campaignId/$bId");
as_('b');
[$statusGet] = call('GET', "$base/campaigns/get/$campaignId");
[$statusCopy] = call('GET', "$base/getitem/" . ($approved[0]['itemID'] ?? ''));
[, $body] = call('GET', "$base/characters/list");
$listed = array_values(array_filter($json($body), static fn ($c) => $c['characterID'] === $victorId))[0] ?? [];
check('the GM removes a player: they lose the campaign and its gear copies, and their character leaves it',
    $status === 204 && $statusGet === 404 && $statusCopy === 404 && array_key_exists('campaignID', $listed) && $listed['campaignID'] === null, "HTTP $status / $statusGet / $statusCopy");
as_('a');
[$status] = call('DELETE', "$base/campaigns/delete/$campaignId");
[$statusGone] = call('GET', "$base/campaigns/get/$campaignId");
$copiesLeft = (int) $pdo->query('SELECT COUNT(*) FROM item WHERE OwnerUserID IS NULL AND IsPublic = 0 AND ItemID IN (' . $pdo->quote((string) ($approved[0]['itemID'] ?? '')) . ', ' . $pdo->quote($copyId) . ')')->fetchColumn();
check('the GM deletes the campaign (204, then 404), and its gear copies go with it', $status === 204 && $statusGone === 404 && $copiesLeft === 0, "HTTP $status / $statusGone, copies left $copiesLeft");

echo "Accounts\n";
as_('d');
$email = 'smoke-d@example.invalid';
[$status, $body] = call('GET', "$base/auth/me");
$me = json_decode($body, true);
check('auth/me: nobody signed in', $status === 200 && array_key_exists('user', $me ?? []) && $me['user'] === null && is_array($me['providers'] ?? null), $body);
if (in_array('google', $me['providers'] ?? [], true)) {
    [$status, , $headers] = call('GET', "$base/auth/google/start");
    $location = $headers['location'] ?? '';
    check('auth/google/start sends the browser to Google, with PKCE and a state',
        $status === 302 && strpos($location, 'https://accounts.google.com/') === 0
        && strpos($location, 'code_challenge_method=S256') !== false && strpos($location, 'state=') !== false
        && strpos($location, rawurlencode('/itemcreator/auth/google/callback')) !== false, "HTTP $status $location");
    [$status, , $headers] = call('GET', "$base/auth/google/callback?state=not-the-state&code=x");
    check("a Google callback whose state doesn't match is turned away", $status === 302 && strpos($headers['location'] ?? '', 'signin_error=expired') !== false, "HTTP $status");
}
[$status, $body] = call('POST', "$base/auth/register", json_encode(['email' => 'not an email', 'password' => 'long enough pass', 'displayName' => 'D']));
check('register rejects a bad email (400)', $status === 400, "HTTP $status $body");
[$status, $body] = call('POST', "$base/auth/register", json_encode(['email' => $email, 'password' => 'short', 'displayName' => 'D']));
check('register rejects a short password (400)', $status === 400 && strpos($body, 'at least') !== false, "HTTP $status $body");
[$status, $body] = call('POST', "$base/auth/register", json_encode(['email' => strtoupper($email), 'password' => 'smoke register pass', 'displayName' => 'Smoke D']));
check('register: 202 and a confirmation email', $status === 202 && preg_match('/verify=([0-9a-f]{64})/', lastMail($email, 'verify='), $m) === 1, "HTTP $status $body");
$token = $m[1] ?? '';
[$status, $body] = call('POST', "$base/auth/register", json_encode(['email' => 'smoke-a@example.invalid', 'password' => 'smoke register pass', 'displayName' => 'X']));
check('register answers the same for an email that already has an account', $status === 202 && lastMail('smoke-a@example.invalid', 'already have one') !== '', "HTTP $status $body");
[$status, $body] = call('POST', "$base/auth/verifyemail", json_encode(['token' => $token]));
$user = json_decode($body, true)['user'] ?? [];
check('verifyemail confirms the email and signs in', $status === 200 && ($user['verified'] ?? false) === true && ($user['email'] ?? '') === $email && !isset($user['passwordHash']), "HTTP $status $body");
[$status] = call('POST', "$base/auth/verifyemail", json_encode(['token' => $token]));
check('a confirmation link works once', $status === 400, "HTTP $status");
[$status, $body] = call('POST', "$base/auth/updateprofile", json_encode(['displayName' => '  Smoke   Dee  ']));
check('updateprofile changes the display name (tidied)', $status === 200 && (json_decode($body, true)['user']['displayName'] ?? '') === 'Smoke Dee', "HTTP $status $body");
[$status] = call('POST', "$base/auth/changepassword", json_encode(['currentPassword' => 'wrong', 'newPassword' => 'smoke changed pass']));
check('changepassword needs the current password', $status === 400, "HTTP $status");
[$status] = call('POST', "$base/auth/changepassword", json_encode(['currentPassword' => 'smoke register pass', 'newPassword' => 'smoke changed pass']));
check('changepassword', $status === 200, "HTTP $status");
[$status, $body] = call('POST', "$base/auth/logout", '{}');
[, $me] = call('GET', "$base/auth/me");
check('logout ends the session', $status === 200 && array_key_exists('user', json_decode($me, true) ?? []) && json_decode($me, true)['user'] === null, $me);
[$status] = call('POST', "$base/auth/login", json_encode(['email' => $email, 'password' => 'smoke register pass']));
check('the old password no longer works (401)', $status === 401, "HTTP $status");
[$status, $body] = call('POST', "$base/auth/forgotpassword", json_encode(['email' => 'smoke-nobody@example.invalid']));
check('forgotpassword answers the same for an unknown email', $status === 202, "HTTP $status");
[$status] = call('POST', "$base/auth/forgotpassword", json_encode(['email' => $email]));
check('forgotpassword: 202 and a reset email', $status === 202 && preg_match('/reset=([0-9a-f]{64})/', lastMail($email, 'reset='), $m) === 1, "HTTP $status");
[$status, $body] = call('POST', "$base/auth/resetpassword", json_encode(['token' => $m[1] ?? '', 'password' => 'smoke reset pass!']));
check('resetpassword sets the password and signs in', $status === 200 && (json_decode($body, true)['user']['email'] ?? '') === $email, "HTTP $status $body");
call('POST', "$base/auth/logout", '{}');
[$status] = call('POST', "$base/auth/login", json_encode(['email' => $email, 'password' => 'smoke reset pass!']));
check('signing in with the new password works', $status === 200, "HTTP $status");
call('POST', "$base/auth/logout", '{}');
$statuses = [];
for ($i = 0; $i < 6; $i++) {
    [$statuses[]] = call('POST', "$base/auth/login", json_encode(['email' => $email, 'password' => 'not the password']));
}
check('five wrong passwords, then 429 with Retry-After', array_slice($statuses, 0, 5) === [401, 401, 401, 401, 401] && $statuses[5] === 429, implode(',', $statuses));
[$status] = call('POST', "$base/auth/login", json_encode(['email' => $email, 'password' => 'smoke reset pass!']));
check('... and the right password is refused too until it passes', $status === 429, "HTTP $status");

$cleanUp();

echo $failures === 0 ? "\nAll checks passed.\n" : "\n$failures check(s) failed.\n";
exit($failures === 0 ? 0 : 1);
