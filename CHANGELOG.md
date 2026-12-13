# Changelog

## 2.0.0 — 2026-12-12
- Audit + overkill pass. See AUDIT.md and BENCHMARKS.md.
- Fixed: bundle-key XSS, Rabbit's Foot item ID (446, was Aged Roe 447),
  NaN/Infinity money wipe, weather editing the wrong location,
  setProfession deleting unknown children, friendship caps
  (2249/2749/3749), achievement ID table (Full Shipment = 34),
  undo memory blow-up (32 MiB cap), deep-nesting crash,
  DOCTYPE ENTITY rejection, encoding sniffing (UTF-16/legacy → UTF-8 export).
- XML fidelity: raw text/attribute spelling, quote and self-closing style,
  BOM/CRLF/comments/CDATA/namespaces round-trip byte-for-byte.
- New editors: bundles (bundleData-driven, choice bundles, fill-all-but-one),
  quests (remove/complete+collect/tweak/add delivery), achievements
  (verified IDs), collections + cooking/crafting recipes (81/149),
  appearance + colours, wallet/Special Items, Qi Gems, Golden Walnuts,
  farmhand switching, pet/horse/children rename, spouse field.
- Catalog expanded to 239 items: 30 rings, tools, weapons, hats, boots
  (equipment clones an existing same-type node or refuses; secondary-source
  IDs flagged unverified).
- Save health checker with one-click fixes, save comparison mode,
  localStorage backup snapshots, export presets (PC/Android .bin/backup),
  command palette (Ctrl+K), EN/ID toggle, PWA manifest + service worker
  offline + generated icons.
- Performance: cached location index (animals ~500 ms → ~0.1 ms warm on a
  10 MiB synthetic save), entity-decode fast path, render pagination.
- 284 Node tests (was 63).

## 0.1.0 — 2026-12-12
- Initial release: in-browser Stardew Valley save editor.
- Farmer, skills/professions, relationships, inventory (176-item catalog),
  farm/world, animal friendship editors; bundles/quests/achievements viewers.
- Round-trip-safe XML parser with byte-for-byte preservation tests.
- Diff review, undo/redo, validation warnings, backup download,
  SaveGameInfo mirroring, built-in sample save.
- 63 Node tests.
