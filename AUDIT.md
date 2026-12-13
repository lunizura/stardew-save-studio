# Audit — Stardew Save Studio v2.0.0 (2026-12-12)

Scope: round-trip fidelity, data correctness against public Stardew Valley
references, browser safety, and save-corruption risks. The editor edits real
save files, so the bias throughout is: **preserve unknown data, refuse to
synthesize unverified structures, and make every change visible in the diff.**

## Critical / high findings fixed

1. **XSS via bundle key.** A crafted bundle `<key><int>` payload reached
   `innerHTML` unescaped in the v1 Progress tab. Bundle IDs are now parsed as
   numbers (non-numeric keys are flagged by the health checker and rendered
   escaped), all save-derived strings go through `esc()`, and a CSP meta tag
   (`object-src 'none'`, `base-uri 'none'`, no external origins) is shipped.
2. **Wrong item ID: Rabbit's Foot.** v1 catalog had `(O)447`, which is Aged
   Roe. Rabbit's Foot is `(O)446`. Both are now in the catalog correctly.
   175/176 other v1 item IDs verified correct.
3. **NaN/Infinity money wipe.** `clampInt(NaN)` returned the minimum, turning
   money into −999,999,999. Non-finite input now returns the current value in
   every setter (money, XP, friendship, stack, …).
4. **Weather edited the wrong location.** v1's DFS found the last
   `locationWeather` entry (e.g. Ginger Island) instead of `Default`.
   Weather now targets `Default` (+ legacy root copy), with an explicit
   "all locations" option. Legacy numeric weather is still refused.
5. **`setProfession` deleted unknown children.** It rebuilt `<professions>`
   from scratch, dropping comments/modded nodes. It now edits in place,
   validates skill/level/branch before mutating, and drops an incompatible
   level-10 profession when the level-5 branch changes.
6. **Friendship caps were wrong.** Everyone could be set to 3,749 points.
   Caps are now 2,249 (pre-bouquet marriage candidate), 2,749 (dating /
   non-candidate / engaged), 3,749 (spouse/roommate only), and status
   downgrades clamp points.
7. **Achievement names ≠ ID order.** v1's name list implied
   `ACHIEVEMENT_NAMES[id]`; e.g. Full Shipment is ID 34, not index 29.
   v2 ships a verified ID→name table (39 entries) and preserves unknown IDs.
8. **Undo memory blow-up.** 100 full snapshots of a 13 MB save retained
   ~279 MB. Undo is now capped at 32 MiB total (and 100 entries).
9. **Deep-nesting stack overflow.** Recursive serialize/clone crashed on
   hostile nesting. Parser caps depth at 512; serialize/clone/walk are
   iterative.
10. **DOCTYPE internal subset corruption.** v1 misparsed subsets; v2 parses
    them quote/bracket-aware and **rejects ENTITY declarations** outright
    (billion-laughs class; real saves never contain them).

## Medium findings fixed

- **Raw-spelling fidelity.** Text/attribute raw forms, quote style,
  self-closing style (`<x/>` vs `<x />`), BOM, CRLF, comments, CDATA,
  processing instructions and namespaces round-trip byte-for-byte. Only
  edited nodes are re-encoded. Numeric/unknown entities and invalid code
  points are preserved literally instead of throwing or being rewritten.
- **CDATA/mixed-content scalars** are read and replaced correctly.
- **Silent changes.** Duplicate `<name>` sync is recorded; export shows a
  byte-difference indicator when bytes changed without recorded diff rows;
  no-op edits don't pollute undo; a throwing mutation rolls back.
- **`addItem` clone leakage.** Added objects are synthesized clean (catalog
  category code, no inherited price/edibility/modData/tileLocation).
  Equipment (tools/weapons/hats/boots) clones an existing same-type node or
  refuses. Stack/quality in the diff are the clamped values actually written.
  Full backpacks refuse beyond slot limits.
- **Encoding.** Files are read as bytes with BOM/XML-declaration sniffing
  (UTF-16 and legacy encodings decode, export re-declares UTF-8) instead of
  forced UTF-8 `file.text()`. Replacement characters are flagged.
- **Malformed XML** (multiple roots, stray text, unquoted attributes,
  mismatched tags, missing `<player>`) now errors clearly instead of being
  silently dropped or crashing cryptically.
- **Validation gaps:** health/stamina vs max, invalid season/weather/status,
  profession level/branch rules, int32 money, strict integer parsing
  (`12abc` no longer reads as 12), export confirmation when health errors exist.
- **SaveGameInfo:** identity/mismatch is health-checked; mirroring also copies
  appearance/house/spouse fields already present in the info file.
- **Legacy/qualified IDs:** `xsi:nil="1"/"True"` recognised and stripped on
  edit; qualified `(O)…`/`(T)…` item IDs parsed without double-prefixing;
  dailyLuck dual copies (player + root) kept in sync.
- **Export filename:** sanitized, preset-aware (PC exact name / Android
  `.bin` / timestamped backup), with a warning when the PC name differs from
  the original.

## Data verification notes

- All 30 profession IDs, branches and XP thresholds verified.
- 34 giftable NPCs, 12 marriage candidates, birthdays verified.
- Rings (30) verified as `(O)` objects; Combined Ring excluded (container
  format). Tools follow the verified `(T)[Copper|Iron|Gold|Iridium]<Tool>`
  pattern (Steel tier = `Iron` prefix). Weapons (5), hats (2) and boots (1)
  come from secondary ID lists and are **flagged "unverified ID" in the UI**;
  full hat/boot tables could not be verified from public sources and were
  not guessed.
- Cooking (81) and crafting (149 Perfection-counted) recipe name keys
  transcribed from 1.6.15-checked lists, including `Wild Seeds (Sp)`-style
  keys. Bundle definitions are read from the save's own `bundleData`
  (remix-safe); choice bundles complete at `needed < slots`.
- Season/day/weather strings and farm-type order verified; numeric
  `whichFarm` mapping is order-inferred, and the UI warns map swaps strand
  buildings.

## Honest residuals

- **No real-save corpus.** Verification uses the synthetic sample, mutated
  fuzz inputs (200 seeded mutations), and a 10 MiB synthetic save. A real
  1.6 save from each platform (PC/Android/console-export) has not been
  round-tripped yet — do that before promoting the tool widely.
- **Bundle room flags are not written.** Donation editing does not set
  `areasComplete`/plaque stars or grant rewards; "fill all but one" +
  in-game final donation is the safe path. `areasComplete` boolean order is
  unverified and therefore never assumed.
- **Quest completion is remove + money only.** No follow-up quests, mail or
  friendship rewards are triggered. Story quests are never synthesized;
  delivery quests clone an existing template.
- **Achievement editing does not grant platform achievements**, and removing
  an ID may re-unlock retroactively.
- **Appearance** edits legacy IDs/colours; equipped shirt/pants item nodes
  may take precedence in-game. No sprite preview (game assets/licensing).
- **Farmhands:** existing farmhands only — no creating/deleting farmhands or
  cabins. Unclaimed slots are flagged. Money/total-earned copies are kept in
  sync across all Farmer nodes.
- **Spouse/children/pet species:** spouse field + status are editable with
  warnings but no wedding/divorce event runs; children are rename-only;
  pet species/breed swaps are not offered.
- **Collections:** museum donations live elsewhere and are not edited.
  Fish `ArrayOfInt` extras (max size) are preserved; 1.6 string-keyed fish
  entries are read tolerantly.
- **PWA** needs http(s) (GitHub Pages); `file://` works without the service
  worker. localStorage snapshots are quota-limited (~5 MB) and skip saves
  over 2 MB for auto-snapshots.
- **i18n** covers navigation and major chrome (EN/ID); deep editor strings
  remain English.
- Duplicate attributes are preserved on load (fidelity) and flagged/fixable
  in the health checker rather than rejected.
