# Benchmarks — synthetic 10 MiB save

Method: `node scripts/benchmark.mjs` inflates the sample save with repeated
locations/characters/objects to ~10.4 MiB, then times parse, serialize,
undo checkpoint, cached location index, inventory, bundles, health check
and undo. Numbers are relative only — the VM/CI CPU is shared. Re-run
locally for your machine.

## Before (v1, measured 2026-12-12, ~10.1 MB synthetic)

| Operation | v1 |
|---|---:|
| Parse | 1,244 ms |
| Serialize | 546 ms |
| Undo checkpoint | 488 ms |
| `animals()` (full-tree scan) | 502 ms |
| `inventory()` ×20 | 3 ms |
| Undo (restore) | ~1,993 ms (separate run) |

v1 also retained up to 100 full snapshots regardless of size
(~279 MB for 20 checkpoints of a 13.3 MB save).

## After (v2.0.0, same class of synthetic save, 10.39 MiB)

| Operation | v2 |
|---|---:|
| Parse | ~1,023–1,111 ms |
| Serialize (byte-identical) | ~255–471 ms |
| Undo checkpoint | ~184–484 ms |
| `animals()` first call (index build) | ~14–34 ms |
| `animals()` / `pets()` cached | ~0.1 ms |
| `inventory()` ×20 | ~1.6 ms |
| `bundles()` | ~1.4–2.6 ms |
| `healthCheck()` (on demand) | ~133–222 ms |
| Undo | ~594–1,409 ms |

## What changed

- **Cached location index:** animals/pets/horses/children/Community Center
  are found by targeted traversal of `<locations>` once, then cached
  (invalidated on restore). `animals()` went from a ~500 ms full-tree scan
  to ~14–34 ms cold and ~0.1 ms warm.
- **Entity-decode fast path:** text/attribute values without `&` skip entity
  decoding entirely.
- **Map lookups** for catalog/profession/item IDs instead of linear scans.
- **Undo byte cap:** 32 MiB total across the stack (plus 100-entry cap),
  so huge saves cannot retain hundreds of MB.
- **Render caps:** inventory slots and animal rows render in pages
  (120/100 at a time) with search; item/recipe results are capped and
  debounced. Full virtualisation was unnecessary at these row counts.
- Health check runs on demand (health/export sections), not on every render.
