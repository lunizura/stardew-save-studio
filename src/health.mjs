// Save health checker: structural + game-logic inconsistencies, each with
// an optional one-click fix. Fixes only run on explicit user action and go
// through the editor's diff/undo machinery wherever possible.

import { SKILLS, SEASONS, WEATHERS, FRIENDSHIP_STATUSES, levelFromXp, maxPointsFor } from "./core.mjs";
import { NPCS, ACHIEVEMENTS, catalogById, professionById } from "./data.mjs";
import { mirrorToInfo } from "./save.mjs";

const npcByName = new Map(NPCS.map((n) => [n.name, n]));

export function healthCheck(editor, infoEditor = null) {
  const issues = [];
  const add = (severity, category, message, fix = null, fixLabel = "Fix") => {
    issues.push({ id: `${category}-${issues.length}`, severity, category, message, fix, fixLabel });
  };
  const e = editor;
  const host = e.isFarmhand ? e.forHost() : e;

  // --- basic validation (money/date/health/season/XP) ---
  for (const w of e.validate()) {
    let fix = null;
    if (/Money is negative/.test(w.message)) fix = () => { e.money = 0; };
    else if (/Day of month/.test(w.message)) fix = () => { e.dayOfMonth = Math.min(28, Math.max(1, e.dayOfMonth || 1)); };
    else if (/Year must/.test(w.message)) fix = () => { e.year = 1; };
    else if (/Health \(/.test(w.message)) fix = () => { e.health = e.maxHealth; };
    else if (/Health is below/.test(w.message)) fix = () => { e.health = 1; };
    else if (/Energy \(/.test(w.message) || /Energy is negative/.test(w.message)) fix = () => { e.stamina = e.maxStamina; };
    else if (/not a valid season/.test(w.message)) fix = () => { e.season = "spring"; };
    else if (/Total money earned is less/.test(w.message)) fix = () => { e.totalMoneyEarned = e.money; };
    add(w.level === "error" ? "error" : w.level, "Farmer & world", w.message, fix);
  }
  if (e.money > 999999999) add("warn", "Farmer & world", "Money is above the 999,999,999g display cap.", () => { e.money = 999999999; }, "Clamp money");

  // --- stored level fields vs XP ---
  for (const skill of SKILLS) {
    const stored = e.storedLevel(skill.key);
    const derived = levelFromXp(e.getXp(skill.key));
    if (stored !== -1 && stored !== derived) {
      add("warn", "Skills", `${skill.name} stored level (${stored}) does not match XP-derived level (${derived}).`,
        () => e.setXp(skill.key, e.getXp(skill.key)), "Sync level field");
    }
    if (e.getXp(skill.key) < 0) add("error", "Skills", `${skill.name} XP is negative.`, () => e.setXp(skill.key, 0));
  }

  // --- professions ---
  {
    const ids = e.professionIds();
    const seen = new Set();
    const dupes = ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
    if (dupes.length) add("warn", "Skills", `Duplicate profession IDs: ${[...new Set(dupes)].join(", ")}.`,
      () => dedupeIntList(e.player.child("professions"), e, "Professions deduped"), "Remove duplicates");
    for (const id of ids) {
      const p = professionById(id);
      if (!p) { add("info", "Skills", `Profession ID ${id} is not a standard profession (Mastery/modded?) — preserved as-is.`); continue; }
      const lvl = e.getLevel(p.skill);
      if (lvl < p.level) add("warn", "Skills", `${p.name} is selected but ${p.skill} is only level ${lvl} (needs ${p.level}).`,
        () => e.setProfession(p.skill, p.level, null), `Remove ${p.name}`);
      if (p.level === 10 && p.parent !== undefined && !ids.includes(p.parent)) {
        add("warn", "Skills", `${p.name} requires the ${professionById(p.parent).name} branch, which is not selected.`,
          () => e.setProfession(p.skill, 10, null), `Remove ${p.name}`);
      }
    }
    // Two professions from same skill+level.
    const bySlot = new Map();
    for (const id of ids) {
      const p = professionById(id);
      if (!p) continue;
      const k = `${p.skill}:${p.level}`;
      if (bySlot.has(k)) add("error", "Skills", `Two ${p.skill} level-${p.level} professions selected (${professionById(bySlot.get(k)).name} + ${p.name}).`,
        () => e.setProfession(p.skill, p.level, bySlot.get(k)), "Keep first only");
      else bySlot.set(k, id);
    }
  }

  // --- friendships ---
  {
    const entries = e.friendshipEntries();
    const seen = new Set();
    for (const entry of entries) {
      if (seen.has(entry.name)) {
        add("warn", "Relationships", `Duplicate friendship entry for ${entry.name}.`,
          () => removeDuplicateFriendship(e, entry.name), "Remove duplicate");
      }
      seen.add(entry.name);
      const npc = npcByName.get(entry.name);
      if (!npc) add("info", "Relationships", `Friendship entry for unknown NPC "${entry.name}" (modded?) — preserved.`);
      if (!FRIENDSHIP_STATUSES.includes(entry.status)) {
        add("warn", "Relationships", `${entry.name} has invalid friendship status "${entry.status}".`,
          () => e.setFriendshipStatus(entry.name, "Friendly"), "Set Friendly");
      }
      const cap = maxPointsFor(npc || null, entry.status);
      if (entry.points > cap) {
        add("warn", "Relationships", `${entry.name} has ${entry.points} points, above the ${cap} cap for status ${entry.status} (decay will eat the excess).`,
          () => e.setFriendshipPoints(entry.name, cap), `Clamp to ${cap}`);
      }
      if (entry.points < 0) add("error", "Relationships", `${entry.name} has negative friendship points.`,
        () => e.setFriendshipPoints(entry.name, 0));
    }
    // Spouse field vs status.
    const spouse = e.spouse;
    const married = entries.filter((x) => x.status === "Married" || x.status === "Roommate");
    if (spouse && !married.some((x) => x.name === spouse)) {
      add("warn", "Relationships", `Spouse field says "${spouse}" but no Married/Roommate friendship status matches.`,
        () => { if (entries.some((x) => x.name === spouse)) e.setFriendshipStatus(spouse, spouse === "Krobus" ? "Roommate" : "Married"); },
        "Align status");
    }
    if (!spouse && married.length) {
      add("warn", "Relationships", `${married.map((x) => x.name).join(", ")} marked Married/Roommate but the spouse field is empty.`);
    }
    if (married.length > 1) add("warn", "Relationships", `Multiple Married/Roommate statuses: ${married.map((x) => x.name).join(", ")}.`);
  }

  // --- inventory ---
  {
    const slots = e.inventory();
    if (slots.length > Math.max(e.maxItems, 36)) {
      add("warn", "Inventory", `Backpack has ${slots.length} slots but maxItems is ${e.maxItems} — the game may hide overflow slots.`);
    }
    for (const s of slots) {
      if (s.empty) continue;
      if (s.stack < 1 || s.stack > 999) add("warn", "Inventory", `Slot ${s.index + 1} (${s.name}) stack ${s.stack} is outside 1–999.`,
        () => e.setItemStack(s.index, Math.min(999, Math.max(1, s.stack || 1))), "Clamp stack");
      if (![0, 1, 2, 4].includes(s.quality)) add("warn", "Inventory", `Slot ${s.index + 1} (${s.name}) quality ${s.quality} is invalid (valid: 0/1/2/4).`,
        () => e.setItemQuality(s.index, 0), "Set Normal");
      const known = catalogById(s.qualifiedId);
      if (known && known.name !== s.name && s.type === "Object") {
        add("info", "Inventory", `Slot ${s.index + 1} itemId ${s.qualifiedId} is ${known.name} in the catalog but named "${s.name}" in the save (renamed/modded?).`);
      }
    }
  }

  // --- achievements ---
  {
    const ids = e.achievementIds();
    const seen = new Set();
    const dupes = ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
    if (dupes.length) add("warn", "Progress", `Duplicate achievement IDs: ${[...new Set(dupes)].join(", ")}.`,
      () => dedupeIntList(e.player.child("achievements"), e, "Achievements deduped"), "Remove duplicates");
    for (const id of ids) if (!(id in ACHIEVEMENTS)) {
      add("info", "Progress", `Achievement ID ${id} is not in the verified table (platform/modded?) — preserved.`);
    }
  }

  // --- quests ---
  {
    const quests = e.quests();
    const seen = new Set();
    quests.forEach((q, i) => {
      if (q.completed) add("info", "Progress", `Completed quest "${q.title}" is still in the quest log.`,
        () => e.removeQuest(i), "Remove it");
      const key = `${q.id}:${q.title}`;
      if (q.id >= 0 && seen.has(key)) add("warn", "Progress", `Duplicate quest "${q.title}" (id ${q.id}).`,
        () => e.removeQuest(i), "Remove duplicate");
      seen.add(key);
      if (q.daysLeft < 0) add("warn", "Progress", `Quest "${q.title}" has negative daysLeft.`,
        () => e.setQuestField(i, "daysLeft", 0));
    });
  }

  // --- bundles ---
  {
    const bundles = host.bundles();
    if (bundles) {
      for (const b of bundles.entries) {
        if (!Number.isFinite(b.id)) add("error", "Progress", `Bundle key "${b.idRaw}" is not a number — left untouched.`);
        if (b.slots !== b.requirements.length && b.requirements.length) {
          add("warn", "Progress", `Bundle ${b.name} has ${b.slots} donation slots but ${b.requirements.length} requirements in bundleData.`);
        }
        if (b.donated > b.needed && b.needed < b.slots) {
          add("info", "Progress", `Bundle ${b.name} has ${b.donated} donations, more than the ${b.needed} needed.`);
        }
      }
      const completeRooms = bundles.areasComplete.filter(Boolean).length;
      if (bundles.entries.length && bundles.entries.every((b) => b.complete) && completeRooms < bundles.areasComplete.length) {
        add("info", "Progress", "All bundles look complete but not all rooms are marked complete — sleep in-game to let completion events fire; this editor does not write room flags.");
      }
    }
  }

  // --- animals / pets / children ---
  {
    const animals = host.animals();
    const names = new Map();
    for (const a of animals) {
      names.set(a.name, (names.get(a.name) || 0) + 1);
      if (a.friendship < 0 || a.friendship > 1000) add("warn", "Farm", `Animal ${a.name} friendship ${a.friendship} outside 0–1000.`,
        () => host.setAnimalFriendship(a.name, Math.min(1000, Math.max(0, a.friendship))), "Clamp");
      if (a.happiness < 0 || a.happiness > 255) add("warn", "Farm", `Animal ${a.name} happiness ${a.happiness} outside 0–255.`);
    }
    for (const [name, count] of names) if (count > 1) add("info", "Farm", `${count} animals share the name "${name}" — friendship edits by name hit the first match.`);
    for (const p of host.pets()) {
      if (p.friendship < 0 || p.friendship > 1000) add("warn", "Farm", `Pet ${p.name} friendship ${p.friendship} outside 0–1000.`,
        () => host.setPetFriendship(p.name, Math.min(1000, Math.max(0, p.friendship))), "Clamp");
    }
    const kids = host.children();
    if (kids.length > 2) add("warn", "Farm", `${kids.length} children found — vanilla allows at most 2 (modded?).`);
  }

  // --- farmhands / multiplayer ---
  if (host.kind === "main") {
    const farmers = host.farmers();
    const uids = new Map();
    for (const f of farmers) {
      if (f.uid) {
        if (uids.has(f.uid)) add("error", "Multiplayer", `Duplicate UniqueMultiplayerID ${f.uid} (${uids.get(f.uid)} and ${f.name}).`);
        uids.set(f.uid, f.name);
      }
      if (f.role === "farmhand" && f.unclaimed) add("info", "Multiplayer", `Farmhand slot ${f.index + 1} is unclaimed (no name) — editing it may block a real player joining.`);
    }
  }

  // --- weather / date / luck copies ---
  {
    const entries = host.weatherEntries();
    for (const { key, node } of entries) {
      const v = node.textContent.trim();
      if (/^\d+$/.test(v)) add("info", "Farmer & world", `Weather for ${key} uses legacy numeric format (${v}) — left untouched.`);
      else if (v && !WEATHERS.some((w) => w.id === v)) add("warn", "Farmer & world", `Weather for ${key} is "${v}", not a known 1.6 weather.`,
        () => host.setWeatherTomorrow("Sun", { allLocations: true }), "Set Sunny");
    }
    if (entries.length > 1 && !entries.some((x) => x.key === "Default")) {
      add("warn", "Farmer & world", "locationWeather has no Default entry — the farm's weather may fall back oddly.");
    }
    const pLuck = e.player.child("dailyLuck")?.textContent;
    const rLuck = host.root.child("dailyLuck")?.textContent;
    if (pLuck !== undefined && rLuck !== undefined && pLuck !== rLuck) {
      add("warn", "Farmer & world", `dailyLuck differs between player (${pLuck}) and root (${rLuck}).`,
        () => { e.dailyLuck = e.dailyLuck; }, "Sync both copies");
    }
    if (!SEASONS.includes(host.season)) add("error", "Farmer & world", `Season "${host.season}" is invalid.`, () => { host.season = "spring"; });
  }

  // --- duplicate dictionary keys (collections/recipes) ---
  for (const tag of ["basicShipped", "mineralsFound", "archaeologyFound", "fishCaught", "cookingRecipes", "craftingRecipes", "recipesCooked", "friendshipData"]) {
    const el = e.player.child(tag);
    if (!el) continue;
    const keys = el.childrenNamed("item").map((item) => {
      const k = item.child("key");
      return k?.children.find((c) => c.isElement)?.textContent ?? "";
    });
    const seen = new Set();
    const dupes = keys.filter((k) => k && (seen.has(k) ? true : (seen.add(k), false)));
    if (dupes.length && tag !== "friendshipData") {
      add("warn", "Collections", `${tag} has duplicate keys: ${[...new Set(dupes)].slice(0, 5).join(", ")}.`,
        () => dedupeDict(e, tag), "Remove duplicates (keep last)");
    }
  }

  // --- duplicate scalar fields / attributes ---
  {
    const names = e.player.childrenNamed("name");
    if (names.length > 1 && new Set(names.map((n) => n.textContent)).size > 1) {
      add("warn", "Structure", `Farmer has ${names.length} <name> fields with different values (${names.map((n) => `"${n.textContent}"`).join(", ")}).`,
        () => { e.farmerName = e.farmerName; }, "Sync to first");
    }
    let dupAttrNodes = 0;
    for (const node of e.root.walk(true)) {
      const seen = new Set();
      for (const a of node.attrs) {
        if (seen.has(a.name)) { dupAttrNodes++; break; }
        seen.add(a.name);
      }
      if (dupAttrNodes > 20) break;
    }
    if (dupAttrNodes) add("warn", "Structure", `${dupAttrNodes} element(s) have duplicate attributes (invalid XML the game may reject).`,
      () => dedupeAttrs(e), "Remove duplicate attributes");
    if (e.farmerName.includes("\uFFFD") || e.farmName.includes("\uFFFD")) {
      add("warn", "Structure", "Farmer/farm name contains replacement characters (�) — the file may have been decoded with the wrong encoding.");
    }
  }

  // --- SaveGameInfo mismatch ---
  if (infoEditor) {
    const mismatches = [];
    if (infoEditor.farmerName !== host.farmerName) mismatches.push(`name "${infoEditor.farmerName}" ≠ "${host.farmerName}"`);
    if (infoEditor.farmName !== host.farmName) mismatches.push(`farm "${infoEditor.farmName}" ≠ "${host.farmName}"`);
    if (infoEditor.money !== host.money) mismatches.push(`money ${infoEditor.money} ≠ ${host.money}`);
    if (infoEditor.totalMoneyEarned !== host.totalMoneyEarned) mismatches.push(`total earned ${infoEditor.totalMoneyEarned} ≠ ${host.totalMoneyEarned}`);
    if (mismatches.length) {
      add("warn", "SaveGameInfo", `SaveGameInfo does not match the main save: ${mismatches.join("; ")}.`,
        () => mirrorToInfo(host, infoEditor), "Mirror main → info");
    }
  } else if (host.kind === "main") {
    add("info", "SaveGameInfo", "No SaveGameInfo loaded — the load menu may show stale name/money until you sleep once in-game.");
  }

  return issues;
}

function dedupeIntList(el, editor, label) {
  if (!el) return;
  const seen = new Set();
  const before = el.childrenNamed("int").length;
  el.children = el.children.filter((c) => {
    if (c.tag !== "int") return true;
    const v = c.textContent.trim();
    if (seen.has(v)) return false;
    seen.add(v);
    return true;
  });
  editor.record(label, before, el.childrenNamed("int").length);
}
function dedupeDict(editor, tag) {
  const el = editor.player.child(tag);
  if (!el) return;
  const lastIndex = new Map();
  el.childrenNamed("item").forEach((item, i) => {
    const k = item.child("key")?.children.find((c) => c.isElement)?.textContent ?? "";
    lastIndex.set(k, i);
  });
  let i = -1;
  const before = el.childrenNamed("item").length;
  el.children = el.children.filter((c) => {
    if (c.tag !== "item") return true;
    i++;
    const k = c.child("key")?.children.find((x) => x.isElement)?.textContent ?? "";
    return lastIndex.get(k) === i;
  });
  editor.record(`${tag} deduped`, before, el.childrenNamed("item").length);
}
function removeDuplicateFriendship(editor, name) {
  const fd = editor.player.child("friendshipData");
  if (!fd) return;
  let kept = false;
  fd.children = fd.children.filter((c) => {
    if (c.tag !== "item") return true;
    const k = c.findPath(["key", "string"])?.textContent;
    if (k !== name) return true;
    if (!kept) { kept = true; return true; }
    return false;
  });
  editor.record(`Friendship duplicate removed: ${name}`, "2 entries", "1 entry");
}
function dedupeAttrs(editor) {
  let removed = 0;
  for (const node of editor.root.walk(true)) {
    const seen = new Set();
    node.attrs = node.attrs.filter((a) => {
      if (seen.has(a.name)) { removed++; return false; }
      seen.add(a.name);
      return true;
    });
  }
  editor.record("Duplicate attributes removed", removed, 0);
}

export function healthSummary(issues) {
  return {
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warn").length,
    infos: issues.filter((i) => i.severity === "info").length,
    fixable: issues.filter((i) => i.fix).length,
  };
}
