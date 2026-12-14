# Change Log

Newest changes are at the top. See `docs/project_guide.md` for the project's purpose,
current state, and the reasoning behind recurring patterns.

## 2026-12-13 (2): Campaigns (branch `campaigns`)

- **Tools › Campaigns** (`#/campaigns`). Whoever starts a campaign is its GM. The GM invites players
  by email (a link that works 14 days; someone without an account signs up first, and the browser
  keeps the link meanwhile), withdraws invitations, and removes players. Players answer invitations
  on the page or from the link's banner, and can leave.
- **Gear list:** players submit gear they built; submitting saves a **frozen copy** (an item with no
  owner, so nobody can edit it) for the GM to approve or reject, with an optional note. The GM's own
  gear goes straight on. Approving a resubmitted item supersedes its old version; characters that
  took the old one keep it. Gear on the list opens read-only in the Gear Creator (`#/gear?item=`).
- **Characters:** one campaign at a time, set from the Character Creator's Campaign picker or the
  campaign's page; the GM can take one out. Everyone in the campaign can view its characters
  read-only (`#/character?view=`). A character's gear search also offers its campaign's gear list,
  and that gear keeps the campaign's name ("from ...").
- **API:** `itemcreator/campaigns/...` (`CampaignController`, `CampaignRepository`), migration 011,
  `db/schema.sql` regenerated. `getitem` now says `canEdit`; `characters/get` says `readOnly`,
  `ownerName` and `campaign`.
- Tests: the smoke test's Campaigns section (33 checks); `state.test.js` (campaign gear rows,
  `pageHref`).
- **Deploying:** run `db/migrations/011_campaigns.sql` on the server's database first.

## 2026-12-13: Deployed to the dev site

- **https://dev.silentspiritsgames.com** runs the app at the domain root (PHP 8.4, MySQL 8.4 DB
  `creatordev`). The DB was built from the new schema and lookups plus the errata (235) and the 182
  public catalog items; no users or private items were copied. Checked over HTTPS: the item list,
  scales, errata, the session check, Google sign-in's redirect (its own OAuth client), and PDF export.
- **`db/schema.sql`** (all 20 tables, through migration 010) and **`db/seed/lookups.sql`** (attributes,
  scales, sizes, item and limitation types, skills): a new DB no longer needs the old C# database.
- `.gitignore` covers downloaded Google OAuth client files (`/json/`, `client_secret_*.json`).

## 2026-10-18: Starships export for the Roll20 sheet

- **Gear JSON export gains `stats`** for starships: the Roll20 sheet's Starship-tab fields, resolved from
  the build (`domain/roll20Stats.js`), per `docs/roll20_import_contract.md` §4. The sheet's Import tab reads
  `stats` when the file has no top-level `attributes`. Other gear has no `stats` yet (weapons and armor,
  §5, wait on the sheet).
- What counts as a ship: at least Small, not sold per 10, with a Moderate or Major Drive that leaves the
  planet (not Ground, Sea or Air), or a crewed (Life Support) Space-scale hull. Ship guns, the Vigilance
  Missile/Range modules, missiles and ground vehicles are left out, since importing one would overwrite a
  ship's Body and Hull.
- Mapping, checked against the sheet's HTML: Body is the full track (Large default 50 + purchases), the
  current Body/Fuel bars are percentages (100); Power Slots counts **Major** slots only (the sheet's label),
  up to 12, and the Moderate slots go in `starshipPowerSlotsModerate` (no sheet field yet; the sheet side
  is working out its slot checkboxes); Missile Salvo defaults to the launcher count; the Weapon Multiplier is the resolved 2x + upgrades; one weapon row per turret; Plasma is
  Exotic with its Bleed; Maneuver rides on the Drive that carries it; an Ansible's Tangle is the comms
  Resource; Anti-Missiles, Links, Cargo, Hangars and Modifiers ("Gunnery +1") go to Capabilities; Evasive
  and Counter Missile Margins are left to the sheet (they're roll results). Tags are `Equipment`, or
  `Free` for free tags.
- Corrections to the hand-made `docs/corsair_sheet.json`: Body 110 (not 30), 6 Major Power Slots (not
  10), Main Battery 4x (not 2), no Gunnery Task (the Corsair has a Gunnery +1 Modifier instead).
- Tests (`roll20Stats.test.js`): the Corsair field by field, the Redemption-class Frigate, which catalog
  items count as ships, and the export carrying `stats`.

## 2026-10-09 (4): Character Creator (first version)

- **Tools › Character Creator** (`#/character`), following the core rulebook's Commissioning chapter
  (pp154-164): Concept and Trouble Tags; race from a dropdown of the 11 playable races (Racial Tag rules
  and the opening of each race's write-up, with page numbers) or typed in; [Psionic] and Personal Tags
  (8 Tag Points, leftovers to Refresh); the group's Tags and up to 3 Group Skills; Stats (10 points, 3 to 7);
  Skills (25 points, the 2-for-1 Group Skill discount up to rank 4 on the first 10 points, specialties,
  Profession's chosen Stat); Character Points (35 + XP) for anything past the pools, Refresh, Body, Income,
  and gear from the catalog at its Character Creation cost (following the Decisive Action switch).
- **XP and Bonus Points** block near the top: XP earned in play, plus bonus Character, Tag, Stat and
  Skill Points a GM can grant beyond the starting pools; each grows its pool. (The Roll20 export carries
  XP and bonus Character Points as the sheet's XP; the sheet has no bonus pools, so the export says so.)
- **Panel.03** shows the pools, Detection / Discern / Initiative, Refresh, Body, Strain, each Skill's
  Target Number, and the rule checks.
- **Saved to the account** (`itemcreator/characters/...`, migration 010), private to its owner; saving
  needs a confirmed account. Anyone can build one and **Export for Roll20**: the sheet's own JSON
  (`{ name, attributes, repeating }`, its field names), for the sheet's planned import tab.
- Tests: the book's sample characters Hans and Victor (two printed figures are book typos: Hans's
  Stealth TN and Victor's Initiative); the smoke test covers saving, ownership, and deleting.

## 2026-10-09 (3): Site menus and the Errata page

- **Nav bar menus:** Tools (Gear Creator; Character Creator and System Generator shown as coming soon) and
  Resources (Errata). The breadcrumb names the page. Pages have their own address (`#/gear`, `#/errata`),
  so back/forward and bookmarks work; the Gear Creator keeps its open item while another page shows.
- **Resources › Errata:** Panel.01 lists the Core Rulebook (by section: Combat, Item Creation, Gear,
  Psionics), the Deployment Companion and Decisive Action, with counts; Panel.02 shows the chosen book's
  errata in page order, each with its type, date added, and a was → now table of its changes.
- **API:** `itemcreator/resources/errata` (`ResourceController`, `ErrataRepository`). `db/seed/import_errata.php`
  loads `docs/errata.sql` into the database (235 entries, 435 changes); run it after each errata change.

## 2026-10-09 (2): Sign in with Google

- **[Sign in with Google]** on the sign-in and create-account panels (shown when config.php has a Google
  client). The server runs the OAuth code flow with PKCE, a state, and a nonce (`src/Auth/GoogleSignIn.php`;
  routes `auth/google/start` and `auth/google/callback`). A Google account is matched by its Google ID, then
  by email (linking an existing account), else a new, already confirmed account with no password is made.
  Such accounts can set a password in Profile. Cancelled or failed sign-ins come back with a message.
- **`db/migrations/009_user_identities.sql`:** links external accounts to users (applied locally).
- `auth/me` also lists the sign-in providers that are set up. Smoke test: Google redirect and state checks.

## 2026-10-09: Decisive Action in the catalog and the app; optional-content switch

- **Decisive Action's 61 items are in the catalog** (`equipment_catalog.md`, `db/seed/catalog.json`), each
  with its errata; every one matches its printed (or errata) CR. Page numbers were checked against the
  PDF (they had been one page high). The catalog now has 182 costed items, and the app prices every one
  exactly (catalog parity test).
- **Optional content:** a "Decisive Action" switch at the top of the Inventory panel, off by default and
  remembered in the browser. Off, its catalog items are hidden, its attributes and implementations
  aren't offered in the editor, and an open item that uses them gets a warning in Panel 3.
- **Rules engine:** Area by size steps (20 BP each; Hyperspace's first step free), Attack (1x), Gravitic
  (+5, must buy Area) and Pyre (+70, Battlefield only) attacks, Grav Blades, Psi-Resonant Materials,
  Lamellar Matrix, Anomalous / Arboreal / Force Field Link / Recording / Hyperspace Portal, box launchers,
  Shohan Artificial Ecology, Regeneration power (Force Field and Mechanical use a slot), Weapon Links
  carrying self-powered weapons, and a Magazine counting as a big gun's ammunition.
- **Sold per 10:** items carry a group size ("Sold per 10" in Panel 2); Panel 3 shows the per-10 CR, and
  such items are their own charge (no Ammunition, Fuel or Charge needed).
- **Rulings 2026-10-08/09** from the review: the Haven Carrier is the core Lilith plus its refit; the
  Marauder FF takes the core Marauder errata; Auxiliary Armor and Phantom Mk. 3 follow PJ's build sheets;
  and fixes to the Entry Tools, Chem Kit, Scout Mech, Flare Rifle, Disguise Kit, White Noise Generator,
  Plasma Torch, TK-Tac HK, Syren, Farstrider, Prometheus, and the drones. All in the errata files.
- **`db/migrations/008_decisive_action.sql`:** attributes Attack (1x), Grav Blades, Psi-Resonant Materials;
  `item.Source` and `item.GroupSize` (applied locally; the catalog re-imported).
- The smoke test's email lookup no longer depends on file times (two emails in the same second could swap).

## 2026-10-03 (2): Accounts

- **Sign-up, sign-in, and profiles** (email + password). [Login] in the nav bar opens an account panel:
  sign in, create an account, or reset a forgotten password. New accounts get an email with a link
  to confirm the address (48 hours); reset links last an hour. Signed in, the bar shows your name,
  [Profile] (display name, change password, resend the confirmation), and [Logout].
- **Saving takes a confirmed account,** and each saved item is its creator's: only they (or an
  admin) see it in the Inventory or can open, change, or delete it. The catalog stays public to all.
  [Save]'s tooltip says why when it's disabled.
- **Security:** bcrypt passwords; single-use emailed tokens stored hashed; same answers whether or
  not an email has an account; 5 failed sign-ins per email (20 per IP) per 15 minutes; every
  request that changes something must carry the `X-SSGS-Request` header (blocks cross-site forgery).
- **Email** goes through PHPMailer (vendored in `lib/phpmailer/`) and the no-reply mailbox, set in
  `config.php`'s `mail` block. Locally the `log` transport writes emails to files instead.
- **`db/migrations/007_users_and_ownership.sql`:** `users`, `user_tokens`, `login_attempts`, and
  `item.OwnerUserID` (applied locally). `allow_writes` is now just a site-wide read-only switch.
- **Smoke test:** 79 checks, now signing in as its own throwaway accounts, with checks for ownership,
  the CSRF header, and every account route.

## 2026-10-03: Navigation bar; PDF box and Panel 2 touches

- **Navigation bar** (`components/NavBar.jsx`): the top bar now spans the three panels (1,713px, lined up with
  them): the SilentSpirits logo, **Redemption › Gear Creator**, and **[Login]** on the right ([Profile] and
  [Logout] when signed in). There's no login yet, so [Login] is disabled with a tooltip; the component takes
  the user and handlers so the site's accounts can plug in. Links go to the site root until its pages exist.
- **PDF:** the Size / CR / CC box hangs from the name bar as in the book: rounded at the bottom left, and its
  border flares out into the bar at the top.
- **Panel 2:** 3px of right padding, so the sections' scrollbar sits beside the gold frame.

## 2026-10-02 (5): Weapon Links use a Power Slot

- **A Weapon Link powers the weapon it carries,** so it uses 1 Power Slot of its grade per Link by default
  (ruling 2026-10-02; errata entry added). The Standard Powered Armor now shows the book's "3 Moderate (2 used)".
- **Kavacha-class A-350 Marine Engagement Suit:** its two Weapon Links put it at 4 slots on a 3-slot Coil, so its
  Coil is rank 2 (6 Moderate, 4 used) and [High Security] drops to rank 2: 297 BP, CR 4 unchanged (PJ).
- **Resistance Lumber Mech:** its two Minor Weapon Links now use 2 of its Ground Drive's Minor slots: 3 Minor (2 used),
  3 Moderate (0 used). A new errata entry replaces the 2026-09-28 one (0 / 1 used).
- The catalog's Power notes for the 9 items with Weapon or Psi Links now say what the app counts.
- All four errata documents, the catalog, and catalog.json regenerated; re-imported locally.

## 2026-10-02 (4): Psi Links use a Power Slot

- **A Psi Link draws 1 Power Slot** while a Psionic casts through it, plus 1 per committed effect (the psionics
  rules, p275, not an item-creation change, so no errata). The slot's grade is the effect's Scale, picked in
  play, so the app counts 1 **Minor** slot per Psi Link, which any slot can power; committed effects aren't
  counted. The catalog's psionic items now show the book's "1 used" (Personal Psi Link: 3 Moderate, 1 used).
- **Stat blocks count Power Slots as the book does:** a lower-grade load counts against the higher-grade slot
  that powers it (`slotsAsPrinted()`), so "3 Moderate (1 used)", not "0 Minor (1 used)".

## 2026-10-02 (3): PDF export

- **[Export PDF]** in Panel 3: a stat block in the corebook's Chapter 11 layout. The client builds it with the
  rules engine (`domain/statBlock.js`): the name, description, Size / CR / CC (CC from CR, as the catalog does),
  and the book's sections (COMBAT, POWER, CAPABILITIES, EFFECTS, SOFTWARE) of "Label: value" entries, worded as
  the book prints them (e.g. "Attacks:" with one attack per line, free Counters unprinted, default Body unprinted).
- **`exportitemtopdf`** (POST): `ItemPdfExporter` checks every field and lays it out (black name bar, the box,
  grey section bands, bold labels) with **Dompdf 3.1.6**, vendored in `lib/dompdf/` (no Composer). Fonts:
  Andada Pro and Asimovian in `lib/pdf-fonts/` (OFL), Aerovias Brasil NF from `Fonts/` when present. One page
  is about 28 KB and renders in under half a second once the font cache is warm.
- **Deploying:** `lib/` and `Fonts/` go up with `src/` (README).
- Tests: 431 client (stat blocks for the catalog, worded as the book); smoke test 55 (PDF attachment, bad
  section, missing name, POST only).

## 2026-10-02 (2): JSON export

- **[Export JSON]** in Panel 3, next to [Export CSV]: the item as one self-describing file
  (`domain/exportJson.js`): `format: "redemption-item"`, `version: 1`, the item as the API saves it plus each
  attribute row's name (`attribute`, since AttributeName is a database ID), and the computed totals (BP, Cost
  Rating, Power Slots, rule checks). Built in the browser; no API call. It loads back into the same item.
- Both exports name the file after the item, with characters a file name can't hold replaced (`saveFile()`
  in `api/itemCreatorApi.js` does the browser download for both).

## 2026-10-02: The Redemption theme

- **`client/src/styles/theme.css`**: the corebook's look (via the Roll20 sheet), shared for the rest of the site:
  navy/gold/slate/ivory colors, fonts as custom properties, and `rd-` classes. `.rd-panel` draws the gold
  cut-corner frame with gradients (not the sheet's solid gold layer), so panels stay see-through.
- **Fonts:** Aerovias Brasil NF for the title (from `Fonts/`, now gitignored, bundled by Vite; the dev server is
  allowed to read it), Asimovian for headings (standing in for Galexica until it's licensed for the web), Oswald
  for buttons, Share Tech Mono for figures, Andada Pro (the book's body font) for descriptions.
- **App:** panels, title banner, headings, fields, gold/ember/slate buttons, the inventory tree, rule checks, and
  SVAR's grids and sidebar editor in the theme. The black-to-violet sky and starfield are unchanged; `#root` now
  wraps the panels so the sky spans the page (removing Vite's starter `index.css` rules had collapsed it).
- Not yet: the fixed 1,900px layout still runs off narrower windows.

## 2026-09-30: Catalog export, parity, and import

- **Export:** `docs/catalog_tools/costs.py` helpers now return the catalog text **and** the row in the app's
  terms; `gen_catalog_json.py` writes `db/seed/catalog.json` (103 items as API-shaped JSON, with sub-rows,
  categories, descriptions, and the catalog's rows for checking). The Firearms' Kinetic attacks are marked
  **Kinetic (self-powered)** in the catalog (errata p210); their BP and CR are unchanged.
- **Parity test** (`client/src/domain/catalog.test.js`): every item, built with the app's rules, costs what the
  catalog says row by row, at the same CR, and breaks no rule. All 103 pass. Only expected warnings may appear.
- **Pricing:** `npm run price-catalog` stores the app's BuildPoints, PowerSlots, and CostRating in the JSON, and
  refuses if parity fails.
- **Import:** `db/seed/import_catalog.php` loads the catalog as public items with fixed IDs from their names
  (re-importing replaces them). `ItemRepository::import()` is seed-only. Imported locally: 103 items, 23
  categories; all 103 read back through the API still match the catalog.
- **Rulings 2026-09-30** (errata entries added, all errata documents regenerated):
  - An item with no Power Supply or Drive of its own draws on its host: a note, not a shortfall.
  - A One-Time Use item's attacks need no feed.
  - Drives need no Fuel with a Coil, Environmental, or Hyperspace Tap supply; new **Biological** Drive type.
  - Software (Tasks, no Computer): "Requires a Minor/Moderate/Major Computer to run" by size; Tiny-Medium
    programs carry at most 2 Tasks.
  - Minor Modifiers: Engineering, Science, and Profession take a specialty; **Other…** takes any target.
- **Also:** Kinetic attacks can share an item's Ammunition (a weapon's modes); an Attack Multiplier can be rank 0
  (2x) to carry a 2x attack's implementation; the exporter nests Maneuver under the Drive of its grade.
- The Havenite Lilith Carrier's Engineering Modifier is Engineering (Starship) +3 (PJ, 2026-09-30; errata entry added).
- Tests: 420 client (206 of them catalog parity); smoke test 51.

## 2026-09-29 (6): The remaining rules gaps

- **Free sub-rows from an Attack's implementation** (spec §5.3, errata p210): Plasma's first Counter (Shields),
  Tse's and Hyperspace's first Counter (Armor), and Hyperspace's Area cost 0. A second one costs in full.
- **Counter implementations:** Armor, Shields, Disabling, Strike, Missiles, Detection, Strain (raise), Strain
  (lower), and plain Counter. The Strain direction doesn't change the cost.
- **Power Supply implementations:** Fusion and Antimatter need Fuel, Coil needs Charge; Environmental and
  Hyperspace Tap need nothing. Minimum sizes per errata p216: Moderate on Small, Major on Large, or Medium for
  a Coil or Hyperspace Tap.
- **Fuel grade** (errata p217): the best Fuel on the item must reach each fuelled Drive's and Power Supply's grade.
- **Regeneration implementations:** Biological, Force Field, Mechanical, Strain. Force Field Regeneration must
  be Major and sit under a Force Field.
- **Resource: Duration.** **Link types:** Data, Psi, Weapon, Refueling (draws 1 slot of its grade per Link).
- **Drive types** for the catalog: Air, Ground, Sea, Reaction, Reactionless, Gravitic (no grade restrictions).
- **Frigate fixture** now follows the catalog's Redemption: 1,416 BP, CR 10, Major 7 of 9, with Plasma's free
  Counter and Bleed. The new fuel check flagged the Workbench version's Moderate Fuel.
- **System Breakdown:** a sub-row whose parent is shown elsewhere (Regeneration on a Force Field) now stands at
  the top level, "…, on Force Field", instead of hanging under the row before it.
- Not done: Terran vs Shohan Force Fields (§9 #16) need the faction field, still out of scope.
- Tests: 209 client; smoke test 51. Checked in Chrome with a seeded item (removed afterwards).

## 2026-09-29 (5): Plasma's free Bleed

- **Bleed under a Plasma Attack** is free up to `floor(m / 2)` at the Attack's scale; ranks above that cost the
  difference between the full Bleed and the free Bleed (spec §5.3, ruling 2026-09-27). A Bleed at another
  magnitude, or under a non-Plasma Attack, costs in full, as before.
- `withRelations()` now gives each row its **siblings** (the parent's other sub-rows), so a Bleed can see the
  Multiplier that makes its Attack Plasma.
- Tests: 200 client, including the Plasma Carbine built through `summarizeItem()`: 115 BP, CR 2, Bleed 10,
  no power, one Moderate limitation slot. It now matches the catalog.

## 2026-09-29 (4): Self-powered Plasma

- **Plasma (self-powered)** (`plasmaSelfPowered`, ruling 2026-09-29): needs special ammunition (an Ammunition
  Resource) instead of 2 Power Slots per mount. The requirement is built in as a **Moderate limitation**: it
  counts toward the Moderate cap (validation and Panel 2's limit counts) but refunds no BP.
- **Plain Plasma always draws its 2 slots per mount,** even with Ammunition (the Light Plasma Cannon uses both).
  Before, a Plasma Attack with an Ammunition sub-row drew no power.
- **Plasma Carbine** (catalog): self-powered Plasma replaces its Prerequisite (special ammunition) limitation, and
  its bought Bleed drops a rank (Minor 3: 2 free + 1 bought). 115 BP, CR 2 unchanged. Errata entries added
  (p211 rule, p232 item) and all four errata documents updated.
- Tests: 195 client.

## 2026-09-29 (3): Self-powered Kinetic weapons; Abilities

- **Kinetic splits in two** (errata p210, ruling 2026-09-29): **Kinetic** is a built-in or slaved rail
  weapon and needs Ammunition plus a Power Slot; **Kinetic (self-powered)** (`kineticSelfPowered`) is a hand
  weapon and needs Ammunition only. Both get the 10% multiplier discount. Before, any Attack with an
  Ammunition sub-row drew no power.
- **`db/migrations/006_skill_abilities.sql`:** `skills.SkillType` (`Skill`/`Ability`), adds the Abilities
  Detection, Discern, and Initiative, and removes the stray `Skills ` row. Safe to run twice. Applied locally;
  **still needs running on Dreamhost.** The Minor Modifier picker lists Skills and Abilities in two groups.
- Tests: 192 client; smoke test still 51 checks.

## 2026-09-29 (2): Categories, descriptions, and read-only public items

- **`db/migrations/005_item_description.sql`:** `item.Category` (`VARCHAR(100)`) and `item.Description`
  (`TEXT`). Safe to run twice. Applied locally; **still needs running on Dreamhost.** `IsPublic` already
  existed; the migration documents how it's now used.
- **Public items are read-only.** `updateitem`/`deleteitem` return 403 for `IsPublic = 1`; `createitem`
  always saves 0 and the API ignores a client's `IsPublic`. `getitem` and `getallitems` report it.
- **Panel 1:** the Inventory is an expandable tree by category (group, then subgroup; Uncategorized
  last). The open item's branch expands itself; public items show a lock.
- **Panel 2:** a Category field (suggests existing categories) and a [Copy] button. A public item loads
  read-only: fields locked, no sidebar editor or dragging, [Save]/[Delete]/[+]/[+>] disabled, and a note
  under the toolbar. [Copy] makes an unsaved private copy named "… (copy)".
- **Panel 3:** renamed **Build Summary**, with a Description field under the title.
- **CSV export:** Category and Description lines in the header block.
- Tests: 191 client (new `inventory.test.js`, read-only and Copy in `item.test.js`); smoke test 51 checks
  (description, category, and a public item refusing update and delete). Checked in Chrome with seeded
  public and private items, which were removed afterwards.

## 2026-09-29: Multi-skill Modifiers

- **Modifier grade = breadth** (ruling 2026-09-28, `item_creation_rules.md` §5.20): Minor covers 1 skill,
  Moderate 2, Major 3+ or a class of skills. 10 / 20 / 30 BP per rank. The editor now offers the grade.
- **Panel 3:** a Minor Modifier keeps the skill dropdown; Moderate and Major get a free-text field (like
  Tasks), e.g. "Melee, Heavy Weapons". The text is saved in `itemmodifier.ModifierName` (`varchar(100)`),
  so no migration. A row keeps its text if its grade changes, so switching back restores it.
- **Validation:** the +4-per-skill cap also counts listed skills named in the free text.
- `toApiItem()` takes the Modifier text from the summary; its `defaultSkill` argument is gone.
- Tests: 182 (new `summary.test.js`); the Frigate fixture's Modifiers are now explicitly Minor.

## 2026-09-25 (2): One Run starts the API and the UI; GitHub

- **`dev/start.mjs`:** `npm run dev` (and so Run in Visual Studio) starts the PHP API on 5135 and
  Vite together. Stopping Vite stops PHP; an API already listening on 5135 is reused. `npm run dev:ui`
  starts only Vite. Verified: the API answers through Vite's proxy, and killing Vite stops PHP.
- **`RedemptionItemCreatorPHP.sln`:** both projects, with the client first so it's the default
  startup project. Before, the projects were opened directly, with no solution file.
- **GitHub:** `origin` is https://github.com/SeekerJST/RedemptionItemCreatorPHP. Its initial commit
  (GPL-3.0 `LICENSE`) was merged in.

## 2026-09-25: Phase 4: save and load

Phase 4 of `implementation_plan.md` is done. Details are under "Phase 4 results" there.

- **`db/migrations/004_itemattribute_subrows.sql`:** nullable `ParentAttributeID`, `Implementation`, and
  `SortOrder` on `itemattribute`. Safe to run twice. Applied locally; **still needs running on Dreamhost.**
  `SortOrder` wasn't in the plan: row ids stop matching the editor's order once rows are dragged.
- **API:** `Item.php`/`ItemRepository` read and write `parentId`, `Implementation`, and the row order.
  A `parentId` that matches no row, or a sub-row nested two deep, is a 400.
- **`getallitems`** lists private items too while `allow_writes` is on (see Decisions in `project_guide.md`).
- **CSV export:** a new Implementation column; each sub-row follows its parent, marked `> `.
- **Client:** [New], [Save] (create, then update), and [Delete] work. The Inventory panel lists saved items
  and loads one on click. Deleting, or leaving an item with unsaved edits, asks first on an inline line
  (no browser dialog).
- **Verified:** the smoke test (40 checks, 8 new); 178 client tests (6 new); load, edit, save, new, and
  delete in Chrome.

## 2026-09-24 (2): Phase 3: Attack remodel, implementations, filtered sub-rows

Phase 3 of `implementation_plan.md` is done. Details are under "Phase 3 results" there.

- **`db/migrations/003_attack_remodel.sql`:**
  - Removes the `Attack (Kinetic/Plasma/...)` variants and old attack cost rows.
  - Adds Attack Multiplier and Anti-Missile; Attack and Attack (Melee) keep their IDs with the new meaning.
  - Deletes the test items on its first run only. Two bugs were caught while testing it: a second
    run re-created Attack (Melee) with a new ID, and every run would have deleted all items.
    Both are fixed and re-tested.
- **Rules:** database attack names map to the new rules. The `legacyAttack` stop-gap is removed. An Attack
  Multiplier must be a sub-row.
- **UI:**
  - An Implementation/Type field (Tse only under Melee), shown in names like "Attack Multiplier (Plasma)".
  - The sub-row Attribute list is filtered to the parent's allowed children.
  - [+>] starts a sensible child and is only enabled where a sub-row can go.
  - Sub-rows are one level deep: a nesting drag snaps back.
- **Verified:** the Frigate through the app's own code (1,471 BP, CR 10, no issues); the new UI in Chrome;
  the PHP smoke test (updated for the removed attribute ID 29); 172 tests.
- **Phase 4 needs** an `Implementation` column as well as `ParentAttributeID`.

## 2026-09-24: Phase 2: totals and validation in the UI

Phase 2 of `implementation_plan.md` is done. Details are under "Phase 2 results" there.

- **Validation** (`domain/rules/validate.js`): the §9 checks that don't depend on faction or setting. These cover:
  - grades and ranks, and allowed one-level sub-rows
  - Melee + Area, Tse only under Melee, Kinetic needs ammunition
  - power shortfalls
  - Body on Tiny items, Force Field/Power Supply/Artificial Ecology size limits
  - Shrouded Hull on Space Armor, Maneuver needs a Drive (warns if it's not at the largest
    Drive's grade), Light Sail can't take Maneuver
  - feeds: Magazine for Launchers, Tangle for an Ansible, Fuel for Drives
  - Task TN and task limits
  - Modifiers at most +4 per skill (summed), limitation caps
  - a warning to choose a size
- **Panel 3:** a "Rule checks" list with red/amber row highlights. Cost Rating uses the rules (negative
  to -2, "—" without a size). Power Slots are per grade, with "from higher" / "short".
- **Grids and editor:** Grade/Scale and Power display columns. The editor offers only the grades an
  attribute comes in, labels Rank by meaning, and re-shapes live when the Attribute changes.
- **Cleanups:**
  - Summary is keyed by rule name instead of AttributeIDs, and the unused constants are removed.
  - The client no longer fetches `attributescale`.
  - The per-row Modifier cap is replaced by the per-skill validation.
- **Tests:** 172, including a validation test per check and the Frigate with zero issues.
  Mutation-checked.
- **Verified in Chrome:**
  - the Moderate Force Field with no power, then with a Major supply ("1 from higher")
  - the Power Supply size error, which clears at Large
  - a disallowed sub-row, flagged and highlighted
  - the live editor re-shaping

## 2026-09-23 (9): Rulings on the Phase 1 items

- **Melee attacks need no feed** (no Power Slot, no ammunition).
- **The plain "Communication" attribute stays,** at 5 / 15 / 30, alongside the book's implementations.
- **Gravity Control draws power like an Attack at its own scale:** a Major Gravity Control needs a
  Major Power Slot. The code already did this; its comment and the spec ("the item's scale") are
  corrected.
- **The starter Area row (20 BP) is fine for now.**
- Recorded in the code comments, the rules spec (§5.14, §5.22, and the rulings table), and the plan.

## 2026-09-23 (8): Phase 1: rules engine and tests

Phase 1 of `implementation_plan.md` is done.

- **Rules engine** in `client/src/domain/rules/`: one entry per attribute from
  `item_creation_rules.md`, giving cost, grades (grade vs combat scale), what Rank means, power
  provided/used, and allowed sub-rows. Also the shared cost curves, sizes, Cost Rating (floor both
  ways, never below -2), and the power budget (a slot powers its own grade or lower).
  - Includes the new Attack model: Attack (2x, Rank = mounts), Attack (Melee), Attack Multiplier
    (Energy, Kinetic, Plasma, Flare, Hyperspace, Tse), and Anti-Missile (1x). The database's pre-split
    attack attributes map to a `legacyAttack` rule until the Phase 3 migration.
  - Resource types (Ammunition, Fuel, Magazine, Charge, Tangle) plus the plain Resource.
    Launchers are bought in increments of 4.
- **Tests (Vitest, `npm test`): 151 passing.**
  - Every cost table in the spec.
  - CR: the book's Huge example, under-budget, the -2 floor, and the catalog items.
  - Power: including the "1/0 Moderate" Force Field case and a Major supply powering it.
  - The database-name mapping.
  - **The Redemption-class Frigate**: all 22 attribute rows match the book, 1,471 BP / CR 10,
    Major 8 of 9 slots.
  - A planted wrong value (the old Battlefield Armor base) makes the tests fail as it should.
- **Costs in the app now come from the rules,** not the `attributescale` formula column. Checked
  against the real database with the app's own summary code. Costs that changed as a result:
  - Moderate Armor 40 → 50
  - Regeneration now whole numbers (Minor rank 3 = 20)
  - Computer Major rank 3: 18 → 60
  - Hypercomms 30 → 25
  - Kinetic 4x: 36 → 37
  - Shrouded Hull rank 2: 240 → 130
  - Launchers per increment of 4
  - Area 20 at any grade
- **Body** is now sized by the item's size (e.g. Huge: +50 Body per purchase), and Body rows add
  up instead of the last one winning.
- **Removed** `domain/formula.js` (the DB formula evaluator) and the scale-based Body constant; nothing
  uses them now.
- **Four items to rule on,** listed in the plan under "Phase 1 results": melee feed, plain
  Communication, Gravity Control's power grade, and the starter row now costing 20 BP.

## 2026-09-23 (7): "Free" tags confirmed

- Decision: "Free" is the RPG's term for a tag that can be used without spending Action
  Points, which is why it costs double (10 BP per rank instead of 5). The label and the
  cost rule stay as they are.
- Corrected the code comment in `client/src/domain/constants.js`, which had guessed
  "free-form". Removed from the open rules questions; recorded under Decisions.

## 2026-09-23 (6): New attribute rows start at rank 1

- Decision: new attribute rows (the starter row, [+], and [+>] sub-rows) start at rank 1
  instead of 0. At rank 0, formula attributes still cost their formula at N=0, often more
  than rank 1 (Attack Minor: 20 at rank 0, 10 at rank 1).
- Changed in `newRow.attributes` (`client/src/domain/item.js`). Removed from the open rules
  questions; recorded under Decisions.

## 2026-09-23 (5): Fractional costs round to the nearest whole number

- Decision: a formula cost with a fraction rounds to the nearest whole number, halves up
  (2.5 → 3). Previously the row showed 12.5 while the total truncated it to 12.
- Rounding happens once, in `attributeCost()` (`client/src/domain/costs.js`), so the grid
  row, the totals, and the CSV export all use the same number. The separate truncation in
  `summary.js` and `item.js` is gone.
- Affects only Regeneration Minor and Major today. For example, Minor ranks 1-4 now cost
  3/8/18/33 (raw 2.5/7.5/17.5/32.5).
- Removed from the open rules questions; recorded under Decisions.

## 2026-09-23 (4): Bleed (Moderate) formula fixed

- **New `db/migrations/002_fix_bleed_moderate_formula.sql`.** Bleed Moderate was
  `(20+([N]-1)*[N]*5/2)`: the `/2` was inside the parentheses, so its base was 20 instead
  of 10, overcharging by 10 BP at every rank. Now `(20+([N]-1)*[N]*5)/2`.
  - Confirmed against the rules spreadsheet: Bleed = base + N(N-1)*5/2, with base 5/10/20
    for Minor/Moderate/Major. All three scales now match it at ranks 1-5 and 10.
  - Applied to the local DB. Nothing is deployed to Dreamhost yet, so its DB will be created
    fresh from the schema file, which will include this fix. The migration matches on
    attribute, scale, and the old text (not the row ID), so a second run changes nothing.
- **Open rules questions:** the formula typo is resolved. The fractional-cost question is
  narrowed to the two formulas that actually produce fractions (Regeneration Minor and Major).
- The planned sub-row migration is now 003.

## 2026-09-23 (3): React refactor and attribute sub-rows

- **Git:** the project is now a repository. Baseline commit `6da8bda`, refactor `da56c04`,
  sub-rows `cf6e513`.
- **Refactor** (behavior kept, verified in Chrome against the old app's numbers).
  The 1,850-line `App.jsx` was split into:
  - `domain/`: pure logic. Rules constants, a safe formula evaluator replacing `eval()`
    (checked against `eval` on every formula in the DB), row costs, a pure `summarizeItem()`,
    the item reducer, and the API payload.
  - `components/`: `EditableGrid` (one grid + sidebar editor wrapper instead of three
    copies), plus the Panel 2 and Panel 3 pieces.
  - `api/itemCreatorApi.js`, `hooks/useLookups.js`. `App.jsx` is now layout only.
  - React state owns the rows and the grids display them; totals are derived, not pushed
    around by grid events. This removed ~40 `useState` calls and the ref/closure workarounds.
  - ESLint went from 15+ errors to 0. Removed the dead code (the old tag/attribute field UI,
    `addSystem`, the unused attack state, stub handlers).
- **Bugs fixed on the way:**
  - A new attribute row with no System crashed the whole BP calculation, which then
    silently stopped updating.
  - Deleting Armor, Body, or Force Field left its old value in the summary.
  - Power slot "used" concatenated strings (`"0" + 1` = `"01"`).
  - Limitation counts missed the starter row (number `1` vs string `'1'`).
  - Modifiers left on the default skill were missing from the export.
  - Save threw a ReferenceError (`Tasks`). [Save]/[Delete] are now disabled until they're wired to the API.
  - The CSV export now POSTs the item instead of putting it in the URL.
- **Attribute sub-rows** (any attribute, any depth; BP counts toward totals):
  - The [+>] button adds a sub-row under the selected row.
  - Sub-rows can be edited in the sidebar, collapsed/expanded, dragged to reorder or
    reparent, and are deleted along with their parent.
  - The System Breakdown indents them and uses the parent's system when they have none.
  - The export sends `parentId`. The API doesn't store it yet (next step 1).
- **Why sub-rows were hard before:** SVAR 2.3's `add-row`/`update-row`/`delete-row` only
  work on top-level rows. Owning the rows in React state sidesteps that.
- **SVAR 2.3 bugs found and worked around** (details in the project guide):
  - Re-init uses `_select` instead of `select`, so clicks stop selecting rows.
  - A re-init mid-drag destroys the dragged row.
  - An instant drag can throw inside SVAR's drag code (it doesn't happen with a normal mouse drag).
- **Dependencies:**
  - Removed `axios` and `@svar-ui/svelte-core` (unused).
  - Declared `@svar-ui/react-editor`, which was imported but not listed.
  - Pinned all SVAR packages to one 2.3.x version: npm had pulled in a 2.7 editor plus
    three copies of `react-core`.
- **Docs:** project guide updated (client file map, React notes, current state, decisions,
  next steps) and a new "Open rules questions" section (formula typo, fractional costs,
  rank 0, the "Free" tag label, blank rows).

## 2026-09-23 (2): Note on the data grid for the React rework

- Recorded in the project guide (next step 5): consider a different data grid
  implementation. The goal is attribute rows with sub-rows (e.g. an Attack with
  attack-multiplier and Ammo sub-rows), which has been hard to do with the current
  SVAR grid. No code changes; deferred to the React rework.
- Also noted:
  - Existing tree-mode scaffolding in `App.jsx`.
  - The `=`/`===` bug at `App.jsx:739`.
  - Sub-rows will need a parent column in `itemattribute` and matching API changes,
    since the DB currently stores attributes flat.

## 2026-09-23: Attribute Rank is saved

- **New `db/migrations/001_itemattribute_rank.sql`** adds `itemattribute.Rank INT NULL`
  (after `AttributeScaleID`). Applied to the local DB. It still needs to be run on Dreamhost.
  - Nullable because rows saved earlier have no rank; they come back as `"Rank": null`.
    Verified by loading a C#-era item.
  - Decision: Rank will never be non-numeric, so INT rather than VARCHAR.
- **API:** attribute `Rank` now round-trips.
  - `Item::fromArray()` accepts `4` or `"4"` and returns a 400 naming the field
    (`attributeList[0].Rank`) for anything non-numeric.
  - Responses always return a number or `null`. Before, it was echoed back as a string and never saved.
  - `ItemRepository` reads and writes the column. `Rank` is a MySQL 8 reserved word too,
    and it's covered by the existing backtick quoting in `insertRows()`.
- `TagRank` is unchanged (already an INT column; still sent to the client as a string).
- **Smoke test:** 32 checks. New: Rank `"4"` saves and comes back as `4`; a non-numeric Rank is a 400.
- **Docs:** project guide updated (file map, things to know, current state, and next
  steps, renumbered with Rank removed).

## 2026-09-22 (2)

- **Added `docs/`:** `project_guide.md` (purpose, stack, file map, things to know, current
  state, decisions, next steps) and this change log.
- **Recorded decisions:**
  - Login will come with the site revamp.
  - Writes are needed before then to get items into the DB, either with `allow_writes` on
    or by writing rows directly. Still open.
  - Adding a `Rank` column to `itemattribute` is approved.
  - All items having `IsPublic = 0` is intentional: they were disabled during testing
    and interview demos.

## 2026-09-22 (1): PHP port of the API

- **New project `RedemptionItemCreatorPHP`:** a PHP reimplementation of the RoutingTest2
  ASP.NET Core API, with the React client copied over.
  - Plain PHP 8.0+ and PDO with no Composer, so it runs as-is on Dreamhost.
  - Layout: `public/` (web root), `src/`, `config/`, `client/`, `dev/`, `tests/`.
  - Same routes as the C# API (`itemcreator/{action}`), so the React needed no API changes.
- **Verified against the C# API, running both side by side:**
  - All six read endpoints return byte-identical JSON.
  - CSV export matches, apart from the fixes below.
  - Items the C# saved load correctly.
  - New `tests/smoke.php` (30 checks) covers create/read/update/export/delete, rollback,
    and validation errors.
  - The built React app loads all lookups from PHP in Chrome with no console errors.
- **Bugs fixed relative to the C# version:**
  - Table-name case: `Item`/`ITEM` would fail on Linux MySQL. Everything is lowercase now.
  - Create/update/delete are transactional. Failed saves used to leave partial rows behind.
  - An empty attribute list generated invalid SQL.
  - Error signaling: `"fail"` vs `null` / `"failed"` mismatches meant errors were reported as success.
  - An unknown `itemSize` was stored as 0, which hid the item from joins. It's now a 400,
    and sizes are looked up in `itemsize` instead of being hard-coded.
  - CSV fields containing commas are now quoted properly. Header rows no longer have
    stray spaces after the commas.
  - Updating or deleting a missing ID now returns 404. The update used to create orphan child rows.
- **Now saved:** `CostRating` → `item.CostRating`, `AttributeSystem` → `itemattribute.System`.
  Both columns existed but the C# never wrote to them.
- **API additions:**
  - Item JSON can be sent as the request body (the `?Item=` query parameter still works).
  - `POST` for CSV export, to avoid URL length limits.
  - RFC 7807 error bodies; 404/405 (with `Allow` header) for bad routes.
  - `allow_writes` and `debug` config flags.
- **Client changes:**
  - Vite now proxies to PHP on :5135. Dropped the .NET dev-cert/HTTPS setup.
  - `base: './'` so the app works from a subfolder of the site.
  - Build output goes to `public/`, with a `prebuild` step that clears old assets.
  - Removed the dead `weatherforecast` template code from `App.jsx`.
- **Implementation notes:**
  - `System` is a MySQL 8 reserved word, so inserted column names are quoted.
  - `TagFree BIT(1)` needs typed binds (`PDO::PARAM_INT`).
- Added `README.md`, `api.http`, `.gitignore`, and `config/config.example.php`.

## 2026-05-20: RoutingTest2 (C#), attribute BP calculation

- The last commit in the C# original: attribute Build Point calculation logic in the React client.

## 2025-11-25: RoutingTest2 (C#), initial commit

- React + ASP.NET Core (.NET 8) item creator started in `F:\Projects\RoutingTest2`
  as a skills-currency and job-search project, using MySqlConnector and Newtonsoft.Json.
