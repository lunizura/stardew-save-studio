# ★ Stardew Save Studio

**Edit your Stardew Valley save entirely in your browser.** Farmer, skills,
professions, relationships, inventory, farm and world — with a diff review,
undo, validation warnings, and a one-click backup before export.

Your save file **never leaves your device**: zero backend, zero uploads,
zero tracking. Parsing and editing happen locally in the tab.

![Stardew Save Studio](docs/assets/screenshot.png)

![Skills and professions](docs/assets/skills.png)

## Try it

Open `index.html` in any modern browser (works from `file://`), or use the
GitHub Pages deployment. No save handy? Click **Try the sample save** —
a synthetic farm is generated in-browser so you can explore every editor
and even export.

## Features

- **Farmer** — name, farm name, favorite thing, money, total earned,
  health/energy (current + max), daily luck.
- **Skills & professions** — XP and level editing for all six skills
  (including hidden Luck), with stored level fields kept in sync;
  level 5/10 profession pickers for all 30 professions with correct IDs.
  Unknown profession IDs (e.g. 1.6 Mastery) are preserved.
- **Relationships** — all 34 giftable villagers: friendship points,
  hearts slider (250 pts/heart, correct caps per status), status,
  birthdays, search, "everyone 10 hearts".
- **Inventory** — every slot with stack + quality editing, remove,
  and add from a 176-item catalog (crops, artisan goods, fish, minerals,
  seeds, animal products, monster loot, valuables…). Added items clone an
  existing Object node from your save when possible, so fields stay
  game-shaped. Tools/weapons/hats are preserved untouched.
- **Farm & world** — season, day, year, tomorrow's weather, farm type
  (with the map-swap warning), animal friendship, pet viewer.
- **Progress viewers** — Community Center bundle completion, quest log,
  achievement IDs.
- **Safety** — automatic original-backup download, human-readable diff
  ("Money: 45,230 → 999,999") before export, validation warnings,
  full undo/redo (Ctrl+Z / Ctrl+Y), SaveGameInfo mirroring so the
  load menu matches.
- **Round-trip fidelity** — the parser preserves unknown and modded
  nodes, attribute order, comments and `xsi:nil` slots. Only fields you
  edit change. This is tested byte-for-byte.

## Finding your save

Each save is a folder like `Robin_123456789` containing the main file
(same name, no extension) and `SaveGameInfo`. Drop both into the editor.

| OS | Location |
|---|---|
| Windows | `%appdata%\StardewValley\Saves` |
| macOS | `~/.config/StardewValley/Saves` |
| Linux | `~/.config/StardewValley/Saves` |
| Android | `Android/data/com.chucklefish.stardewvalley/files/saves` (`.bin` extension — strip for PC, re-add for Android) |

After exporting, replace the files in the save folder **with the exact
same filenames**, then load the game and sleep once to let the world settle.
Always keep a backup of the whole save folder first.

## Honest limitations (v1)

- Bundles, quests and achievements are viewers, not editors — flipping
  donation flags without the game's room-completion logic can strand
  rewards, and the achievement ID table is only partially verified.
- Relationship *status* changes are cosmetic; marriage/roommate still
  needs the in-game event to move them into the farmhouse.
- Changing farm type swaps the map only; buildings keep coordinates.
- Date edits don't rerun overnight processing.
- Legacy (pre-1.6) numeric weather is detected and left untouched.
- Desktop editors (and my own
  [stardew-mastermenu](https://github.com/lunizura/stardew-mastermenu))
  go deeper in places; this one wins on "no install, works anywhere,
  nothing uploaded".

## Development

Vanilla JS modules in `src/`, inlined into a single `index.html` by
`build.mjs` (same pattern as gachaforge). Core logic is DOM-free and
tested in Node.

```sh
node build.mjs            # rebuild index.html
node --test tests/studio.test.mjs
```

## Roadmap

- Bundle donation editor with reward-trigger research
- Full achievement ID table from game data
- Tools/weapons/hats/rings in the item catalog
- Farmhand (multiplayer cabin) editing
- Appearance editor, wallet items (keys, club card, Qi gems)
- Cooking/crafting recipe unlocks

## Topics

`stardew-valley` `save-editor` `game-modding` `javascript` `web-tool` `privacy`

## License

MIT. Fan-made tool, not affiliated with ConcernedApe.
