# ★ Stardew Save Studio

**Edit your Stardew Valley save entirely in your browser.** Farmer, appearance,
skills, professions, relationships, inventory, bundles, quests, achievements,
collections, farmhands, farm and world — with a health checker, save
comparison, diff review, undo, backups, and export presets.

Your save file **never leaves your device**: zero backend, zero uploads,
zero tracking. Parsing and editing happen locally in the tab. Installable as
a PWA and works offline after the first load; `index.html` also works
straight from `file://`.

![Stardew Save Studio](docs/assets/screenshot.png)

![Skills and professions](docs/assets/skills.png)

![Progress: bundles, quests, achievements](docs/assets/progress.png)

## Try it

Open `index.html` in any modern browser, or use the GitHub Pages deployment.
No save handy? Click **Try the sample save** — a synthetic farm (with a
farmhand, bundles, collections and equipment) is generated in-browser so you
can explore every editor and even export. Deep links: `#sample`,
`#sample-skills`, `#sample-progress`, `#sample-health`, …

## Features

- **Farmer** — name, farm name, favorite thing, money, total earned,
  health/energy (current + max), daily luck, Qi Gems, Golden Walnuts, house
  upgrade level, spouse field, and wallet / Special Items & Powers toggles
  (Rusty Key, Club Card, Skull Key, Dwarvish Translation Guide, …).
- **Appearance** — hair/skin/accessory/facial-hair/shirt/pants IDs, gender,
  and hair/pants/eye colours with correct `PackedValue` sync.
- **Skills & professions** — XP and level editing for all six skills
  (including hidden Luck), stored level fields kept in sync, level 5/10
  profession pickers for all 30 professions with branch enforcement.
  Unknown profession IDs (e.g. 1.6 Mastery) are preserved.
- **Relationships** — all 34 giftable villagers: points, hearts slider
  (250 pts/heart), status, birthdays, search, "max everyone" bulk action.
  Correct caps: 2,249 pre-bouquet candidate · 2,749 dating/non-candidate ·
  3,749 spouse/roommate.
- **Inventory** — every slot with stack + quality editing, remove, and add
  from a 239-item catalog: crops, artisan goods, fish, minerals, seeds,
  animal products, monster loot, valuables, **30 rings**, tools, weapons,
  hats and boots. Objects/rings are synthesized cleanly; equipment clones an
  existing same-type node from your save or refuses (never invented).
  Secondary-source IDs are flagged "unverified ID" in the UI.
- **Farm & world** — season, day, year, tomorrow's weather (Default location,
  optional all-locations incl. Ginger Island), farm type with map-swap
  warning, animal friendship + bulk max, pet friendship/rename, horse and
  children rename.
- **Progress editors** — Community Center bundles read from your save's own
  `bundleData` (remix-safe, choice bundles handled): per-slot donation
  toggles, "fill all but one", complete/clear with reward warnings. Quest
  log: remove, complete + collect reward, days/reward/cancellable editing,
  add delivery quests by cloning a template. Achievements: verified
  ID→name table (39 entries), unknown IDs preserved.
- **Collections** — shipped items, fish caught, minerals, artifacts,
  recipes cooked (editable counts), plus cooking (81) and crafting (149)
  recipe unlocks with search and bulk unlock.
- **Farmhands** — switch between host and existing multiplayer farmhands in
  the sidebar; shared money stays in sync across all Farmer copies.
- **Health checker** — XP vs stored level, friendship caps, duplicate
  entries, spouse/status mismatch, bundle slot counts, duplicate
  attributes/dictionary keys, SaveGameInfo drift, and more, with one-click
  fixes recorded in the diff.
- **Save comparison** — load a second save and diff it typed (farmer, world,
  skills, friendships, inventory, collections, progress), with a
  same-farm identity check.
- **Backups** — localStorage snapshots with timestamps (restore/download/
  delete), auto-snapshot on load/export for smaller saves, plus original
  backup download.
- **Export presets** — PC exact filename, Android `.bin`, timestamped
  backup copy; filename sanitization and mismatch warnings; SaveGameInfo
  mirroring (including appearance).
- **UX** — command palette (Ctrl+K), keyboard shortcuts, EN/ID language
  toggle for navigation/chrome, mobile layout, PWA install + offline.

## Safety & round-trip fidelity

The parser preserves unknown/modded nodes, namespaces, comments, CDATA,
processing instructions, attribute order and quote style, self-closing
style, BOM and CRLF — byte-for-byte for everything you don't edit. Only
edited nodes are re-encoded. DOCTYPE ENTITY declarations are rejected,
nesting is depth-capped, save-derived text is HTML-escaped everywhere, and
a CSP ships with the page. NaN/Infinity can never wipe a value. Undo is
byte-capped so huge saves can't eat memory. See [AUDIT.md](AUDIT.md) for
the full audit and honest residuals, and [BENCHMARKS.md](BENCHMARKS.md)
for 10 MiB-save performance.

## Finding your save

Each save is a folder like `Robin_123456789` containing the main file
(same name, no extension) and `SaveGameInfo`. Drop both into the editor.

| OS | Location |
|---|---|
| Windows | `%appdata%\StardewValley\Saves` |
| macOS | `~/.config/StardewValley/Saves` |
| Linux | `~/.config/StardewValley/Saves` |
| Android | `Android/data/com.chucklefish.stardewvalley/files/saves` (files end in `.bin`; use the Android export preset) |

After exporting, replace the files in the save folder **with the exact
same filenames**, then load the game and sleep once to let the world settle
(bundle rooms, mail, decay). Always keep a backup of the whole save folder
first. On Android, back up the whole save folder before replacing anything,
and make sure the game is fully closed while you swap files.

## Honest limitations

- Bundle donation editing does not write room-completion flags or grant
  rewards; "fill all but one" then donate in-game is the safe path.
- Quest "complete + collect" is remove + money only; no follow-up quests,
  mail or friendship rewards trigger. Story quests are never synthesized.
- Achievement editing does not grant Steam/platform achievements.
- Relationship status / spouse field changes don't run wedding, divorce or
  move-in events.
- Appearance edits legacy IDs/colours; equipped shirt/pants items may win
  in-game. No sprite preview.
- Farmhands: existing only, no creating/deleting farmhands or cabins.
- Children rename-only; pet species/breed swaps not offered.
- Museum donations are stored elsewhere and not edited.
- Changing farm type swaps the map only; date edits don't rerun overnight
  processing; legacy numeric weather is left untouched.
- Weapons/hats/boots catalog IDs are secondary-source and flagged
  unverified; equipment adding needs an existing same-type node to clone.

## Development

Vanilla JS modules in `src/`, inlined into a single `index.html` by
`build.mjs`. Core logic is DOM-free and tested in Node (284 tests).

```sh
node build.mjs                                  # rebuild index.html
node --test tests/studio.test.mjs tests/v2.test.mjs
node scripts/benchmark.mjs                      # 10 MiB synthetic benchmark
```

## Topics

`stardew-valley` `save-editor` `game-modding` `javascript` `web-tool` `privacy` `pwa`

## Related tools by lunizura

Part of a small ecosystem of free, open-source tools — if this one helped, these might too:

| Tool | What it does |
| :--- | :--- |
| **stardew-save-studio** | Edit Stardew Valley saves entirely in the browser — skills, relationships, inventory, bundles |
| [gachaforge](https://github.com/lunizura/gachaforge) | Monte Carlo gacha pity simulator for Honkai: Star Rail, Umamusume, Genshin and custom banners |
| [binscope](https://github.com/lunizura/binscope) | Zero-dependency binary triage toolkit for game files and mods: parsing, strings, diffing, carving |
| [glbdiff](https://github.com/lunizura/glbdiff) | Semantic diff for glTF/GLB 3D assets — see what actually changed between model versions |

## License

MIT. Fan-made tool, not affiliated with ConcernedApe.
