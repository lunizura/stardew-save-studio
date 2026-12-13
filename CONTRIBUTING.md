# Contributing

- Core logic lives in `src/` as DOM-free ES modules; `node build.mjs`
  inlines them into `index.html`. Commit the rebuilt `index.html`.
- Run `node --test tests/studio.test.mjs` before opening a PR.
- New save fields: verify element names/IDs against the wiki or a real
  save, add a round-trip test, and never strip unknown nodes.
- Item/NPC/profession data changes need a source link in the PR.
