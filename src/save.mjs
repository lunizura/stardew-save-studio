// Save model: wraps the parsed XML tree, exposes typed getters/setters,
// tracks a human-readable diff, and provides undo/redo via snapshots.
// Unknown nodes are never touched — round-trip fidelity is the core promise.

import { parseXml, serializeXml, XmlNode } from "./xml.mjs";
import { SKILLS, levelFromXp, xpForLevel, clampInt, validateSave } from "./core.mjs";
import { NPCS, itemById, professionById } from "./data.mjs";

export class SaveEditor {
  constructor(xmlText, fileName = "save") {
    this.fileName = fileName;
    this.originalText = xmlText;
    this.doc = parseXml(xmlText);
    this.root = this.doc.root;
    if (this.root.tag === "Farmer") this.kind = "info";
    else if (this.root.tag === "SaveGame") this.kind = "main";
    else throw new Error(`Unexpected root <${this.root.tag}> — expected <SaveGame> or <Farmer> (SaveGameInfo).`);
    this.changes = []; // {label, from, to}
    this.undoStack = [];
    this.redoStack = [];
  }
  get player() { return this.kind === "info" ? this.root : this.root.child("player"); }
  serialize() { return serializeXml(this.doc); }

  snapshot() { return this.serialize(); }
  restore(text) {
    this.doc = parseXml(text);
    this.root = this.doc.root;
  }
  // Call before a mutation batch; UI groups one user action per checkpoint.
  checkpoint() {
    this.undoStack.push({ text: this.serialize(), changes: [...this.changes] });
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
  }
  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push({ text: this.serialize(), changes: [...this.changes] });
    this.restore(prev.text);
    this.changes = prev.changes;
    return true;
  }
  redo() {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push({ text: this.serialize(), changes: [...this.changes] });
    this.restore(next.text);
    this.changes = next.changes;
    return true;
  }
  record(label, from, to) {
    if (String(from) === String(to)) return;
    this.changes.push({ label, from: String(from), to: String(to) });
  }
  diffSummary() {
    // Collapse repeated edits of the same field: first from, last to.
    const byLabel = new Map();
    for (const c of this.changes) {
      if (byLabel.has(c.label)) byLabel.get(c.label).to = c.to;
      else byLabel.set(c.label, { ...c });
    }
    return [...byLabel.values()].filter((c) => c.from !== c.to);
  }

  // ---- scalar helpers ----
  getField(parent, tag, fallback = "") {
    const el = parent?.child(tag);
    return el ? el.textContent : fallback;
  }
  setField(parent, tag, value, label) {
    const el = parent.ensurePath([tag]);
    const from = el.textContent;
    el.setText(value);
    if (label) this.record(label, from, value);
    return from;
  }
  getInt(parent, tag, fallback = 0) {
    const v = parseInt(this.getField(parent, tag, ""), 10);
    return Number.isFinite(v) ? v : fallback;
  }
  getFloat(parent, tag, fallback = 0) {
    const v = parseFloat(this.getField(parent, tag, ""));
    return Number.isFinite(v) ? v : fallback;
  }

  // ---- farmer ----
  get farmerName() { return this.getField(this.player, "name"); }
  set farmerName(v) {
    // <name> appears twice in a serialized Farmer; update every direct occurrence.
    const from = this.farmerName;
    for (const el of this.player.childrenNamed("name")) el.setText(v);
    if (!this.player.child("name")) this.setField(this.player, "name", v);
    this.record("Farmer name", from, v);
  }
  get farmName() { return this.getField(this.player, "farmName"); }
  set farmName(v) { this.setField(this.player, "farmName", v, "Farm name"); }
  get favoriteThing() { return this.getField(this.player, "favoriteThing"); }
  set favoriteThing(v) { this.setField(this.player, "favoriteThing", v, "Favorite thing"); }
  get money() { return this.getInt(this.player, "money"); }
  set money(v) { this.setField(this.player, "money", clampInt(v, -999999999, 999999999), "Money (g)"); }
  get totalMoneyEarned() { return this.getInt(this.player, "totalMoneyEarned"); }
  set totalMoneyEarned(v) { this.setField(this.player, "totalMoneyEarned", clampInt(v, 0, 2147483647), "Total money earned (g)"); }
  get maxHealth() { return this.getInt(this.player, "maxHealth", 100); }
  set maxHealth(v) { this.setField(this.player, "maxHealth", clampInt(v, 1, 9999), "Max health"); }
  get health() { return this.getInt(this.player, "health", this.maxHealth); }
  set health(v) { this.setField(this.player, "health", clampInt(v, 1, 9999), "Health"); }
  get maxStamina() { return this.getInt(this.player, "maxStamina", 270); }
  set maxStamina(v) { this.setField(this.player, "maxStamina", clampInt(v, 1, 9999), "Max energy"); }
  get stamina() { return this.getFloat(this.player, "stamina", this.maxStamina); }
  set stamina(v) { this.setField(this.player, "stamina", clampInt(v, 0, 9999), "Energy"); }
  get dailyLuck() {
    const el = this.player.child("dailyLuck") || this.root.child("dailyLuck");
    return el ? parseFloat(el.textContent) || 0 : 0;
  }
  set dailyLuck(v) {
    const parent = this.player.child("dailyLuck") ? this.player : (this.root.child("dailyLuck") ? this.root : this.player);
    const clamped = Math.max(-0.1, Math.min(0.125, Number(v) || 0));
    this.setField(parent, "dailyLuck", clamped.toFixed(3), "Daily luck");
  }
  get gameVersion() { return this.getField(this.root, "gameVersion", "unknown"); }

  // ---- skills ----
  xpList() {
    const el = this.player.child("experiencePoints");
    const ints = el ? el.childrenNamed("int").map((i) => parseInt(i.textContent, 10) || 0) : [];
    while (ints.length < 6) ints.push(0);
    return ints;
  }
  getXp(skillKey) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    return this.xpList()[skill.xpIndex];
  }
  setXp(skillKey, xp) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    const from = this.getXp(skillKey);
    const value = clampInt(xp, 0, 999999);
    const el = this.player.ensurePath(["experiencePoints"]);
    while (el.childrenNamed("int").length < 6) el.children.push(new XmlNode("int"));
    el.childrenNamed("int")[skill.xpIndex].setText(value);
    // Keep the denormalized *Level int in sync — the game reads both.
    this.setField(this.player, skill.levelField, levelFromXp(value));
    this.record(`${skill.name} XP`, from, value);
  }
  setLevel(skillKey, level) { this.setXp(skillKey, xpForLevel(clampInt(level, 0, 10))); }
  getLevel(skillKey) { return levelFromXp(this.getXp(skillKey)); }

  // ---- professions ----
  professionIds() {
    const el = this.player.child("professions");
    return el ? el.childrenNamed("int").map((i) => parseInt(i.textContent, 10)).filter(Number.isFinite) : [];
  }
  setProfession(skillKey, level, professionId) {
    // Replace any existing profession for this skill+level, keep unknown IDs (>29 mastery etc).
    const ids = this.professionIds();
    const kept = ids.filter((id) => {
      const p = professionById(id);
      return !(p && p.skill === skillKey && p.level === level);
    });
    const from = ids.filter((id) => { const p = professionById(id); return p && p.skill === skillKey && p.level === level; })
      .map((id) => professionById(id).name).join(", ") || "none";
    if (professionId !== null && professionId !== undefined) kept.push(professionId);
    const el = this.player.ensurePath(["professions"]);
    el.children = kept.map((id) => { const n = new XmlNode("int"); n.setText(id); return n; });
    const skill = SKILLS.find((s) => s.key === skillKey);
    this.record(`${skill.name} level ${level} profession`, from,
      professionId != null ? professionById(professionId)?.name ?? professionId : "none");
  }

  // ---- world ----
  get season() { return (this.getField(this.root, "currentSeason", "spring") || "spring").toLowerCase(); }
  set season(v) { this.setField(this.root, "currentSeason", v, "Season"); }
  get dayOfMonth() { return this.getInt(this.root, "dayOfMonth", 1); }
  set dayOfMonth(v) { this.setField(this.root, "dayOfMonth", clampInt(v, 1, 28), "Day of month"); }
  get year() { return this.getInt(this.root, "year", 1); }
  set year(v) { this.setField(this.root, "year", clampInt(v, 1, 999), "Year"); }
  get whichFarm() { return this.getInt(this.root, "whichFarm", 0); }
  set whichFarm(v) { this.setField(this.root, "whichFarm", clampInt(v, 0, 7), "Farm type"); }
  weatherNode() {
    // weatherForTomorrow may be at root or nested in locationWeather; search shallowly.
    const direct = this.root.child("weatherForTomorrow");
    if (direct) return direct;
    const lw = this.root.child("locationWeather");
    if (lw) {
      const stack = [lw];
      while (stack.length) {
        const n = stack.pop();
        if (n.tag === "weatherForTomorrow") return n;
        stack.push(...n.children.filter((c) => c.isElement));
      }
    }
    return null;
  }
  get weatherTomorrow() {
    const el = this.weatherNode();
    return el ? el.textContent : "";
  }
  setWeatherTomorrow(v) {
    const el = this.weatherNode() || this.root.ensurePath(["weatherForTomorrow"]);
    const from = el.textContent;
    // Pre-1.6 saves store legacy ints; only write strings when existing value is non-numeric or absent.
    if (from !== "" && /^\d+$/.test(from.trim())) {
      this.record("Weather tomorrow (skipped: legacy numeric encoding)", from, from);
      return false;
    }
    el.setText(v);
    this.record("Weather tomorrow", from || "(unset)", v);
    return true;
  }

  // ---- friendships ----
  friendshipEntries() {
    const fd = this.player.child("friendshipData");
    if (!fd) return [];
    return fd.childrenNamed("item").map((item) => {
      const name = item.findPath(["key", "string"])?.textContent ?? "";
      const fr = item.findPath(["value", "Friendship"]);
      return {
        name,
        points: fr ? this.getInt(fr, "Points") : 0,
        status: fr ? this.getField(fr, "Status", "Friendly") : "Friendly",
        node: fr,
      };
    }).filter((e) => e.name);
  }
  setFriendshipPoints(name, points) {
    const entry = this.friendshipEntries().find((e) => e.name === name);
    const value = clampInt(points, 0, 3749);
    if (entry?.node) {
      this.setField(entry.node, "Points", value, `Friendship: ${name} (points)`);
    } else {
      // Create a minimal entry for an NPC not yet met.
      const fd = this.player.ensurePath(["friendshipData"]);
      const item = new XmlNode("item");
      const key = new XmlNode("key"); const ks = new XmlNode("string"); ks.setText(name); key.children.push(ks);
      const val = new XmlNode("value"); const fr = new XmlNode("Friendship");
      for (const [tag, v] of [["Points", value], ["GiftsThisWeek", 0], ["TalkedToToday", "false"], ["GiftsToday", 0], ["Status", "Friendly"]]) {
        const n = new XmlNode(tag); n.setText(v); fr.children.push(n);
      }
      val.children.push(fr); item.children.push(key, val); fd.children.push(item);
      this.record(`Friendship: ${name} (points)`, "not met", value);
    }
  }
  setFriendshipStatus(name, status) {
    const entry = this.friendshipEntries().find((e) => e.name === name);
    if (!entry?.node) return;
    this.setField(entry.node, "Status", status, `Friendship: ${name} (status)`);
  }

  // ---- inventory ----
  inventory() {
    const itemsEl = this.player.child("items");
    if (!itemsEl) return [];
    return itemsEl.childrenNamed("Item").map((node, index) => {
      const nil = node.attr("xsi:nil") === "true";
      if (nil) return { index, empty: true, node };
      const itemId = this.getField(node, "itemId", "");
      const psi = this.getField(node, "parentSheetIndex", "");
      const qualified = itemId ? `(O)${itemId}` : (psi ? `(O)${psi}` : "");
      const known = itemById(qualified);
      return {
        index, empty: false, node,
        type: node.attr("xsi:type") || "Object",
        name: this.getField(node, "name", known?.name || "Unknown item"),
        itemId, parentSheetIndex: psi, qualifiedId: qualified,
        stack: this.getInt(node, "Stack", this.getInt(node, "stack", 1)),
        quality: this.getInt(node, "quality", 0),
        known: !!known,
      };
    });
  }
  get maxItems() { return this.getInt(this.player, "maxItems", 12); }
  setItemStack(index, stack) {
    const slot = this.inventory()[index];
    if (!slot || slot.empty) return;
    const value = clampInt(stack, 1, 999);
    // Both <Stack> and <stack> may exist; edit whichever are present.
    let touched = false;
    for (const tag of ["Stack", "stack"]) {
      const el = slot.node.child(tag);
      if (el) { el.setText(value); touched = true; }
    }
    if (!touched) this.setField(slot.node, "Stack", value);
    this.record(`Inventory slot ${index + 1} (${slot.name}) stack`, slot.stack, value);
  }
  setItemQuality(index, quality) {
    const slot = this.inventory()[index];
    if (!slot || slot.empty) return;
    const value = [0, 1, 2, 4].includes(quality) ? quality : 0;
    this.setField(slot.node, "quality", value, `Inventory slot ${index + 1} (${slot.name}) quality`);
  }
  removeItem(index) {
    const slot = this.inventory()[index];
    if (!slot || slot.empty) return;
    const nil = new XmlNode("Item");
    nil.setAttr("xsi:nil", "true");
    const itemsEl = this.player.child("items");
    const itemNodes = itemsEl.childrenNamed("Item");
    const pos = itemsEl.children.indexOf(itemNodes[index]);
    itemsEl.children[pos] = nil;
    this.record(`Inventory slot ${index + 1}`, slot.name, "(removed)");
  }
  addItem(qualifiedId, stack = 1, quality = 0) {
    const known = itemById(qualifiedId);
    if (!known) throw new Error(`Unknown item ${qualifiedId}`);
    const itemsEl = this.player.ensurePath(["items"]);
    const slots = this.inventory();
    const emptyIdx = slots.findIndex((s) => s.empty);
    // Clone an existing Object node from this save when possible (safest);
    // otherwise synthesize a minimal Object.
    const template = slots.find((s) => !s.empty && s.type === "Object")?.node;
    const node = template ? template.clone() : synthesizeObjectNode();
    const unqualified = qualifiedId.replace(/^\(O\)/, "");
    const set = (tag, v) => { const el = node.ensurePath([tag]); el.setText(v); };
    set("name", known.name);
    set("itemId", unqualified);
    set("parentSheetIndex", unqualified);
    set("Stack", clampInt(stack, 1, 999));
    if (node.child("stack")) set("stack", clampInt(stack, 1, 999));
    set("quality", [0, 1, 2, 4].includes(quality) ? quality : 0);
    // Clear preserved-item fields that would make it a flavored variant.
    for (const tag of ["preserve", "preservedParentSheetIndex"]) {
      const el = node.child(tag);
      if (el) el.setText(tag === "preserve" ? "None" : "-1");
    }
    if (emptyIdx >= 0) {
      const itemNodes = itemsEl.childrenNamed("Item");
      itemsEl.children[itemsEl.children.indexOf(itemNodes[emptyIdx])] = node;
      this.record(`Inventory slot ${emptyIdx + 1}`, "(empty)", `${known.name} ×${stack}`);
      return emptyIdx;
    }
    itemsEl.children.push(node);
    this.record("Inventory", `${slots.length} slots`, `added ${known.name} ×${stack} (new slot)`);
    return slots.length;
  }

  // ---- viewers ----
  quests() {
    const ql = this.player.child("questLog");
    if (!ql) return [];
    return ql.childrenNamed("Quest").map((q) => ({
      title: this.getField(q, "_questTitle") || this.getField(q, "questTitle") || "(untitled)",
      objective: this.getField(q, "_currentObjective"),
      description: this.getField(q, "_questDescription"),
      completed: this.getField(q, "completed") === "true",
      daily: this.getField(q, "dailyQuest") === "true",
      daysLeft: this.getInt(q, "daysLeft"),
      moneyReward: this.getInt(q, "moneyReward"),
      type: q.attr("xsi:type") || "Quest",
    }));
  }
  achievementIds() {
    const el = this.player.child("achievements");
    return el ? el.childrenNamed("int").map((i) => parseInt(i.textContent, 10)).filter(Number.isFinite) : [];
  }
  bundles() {
    // Donation state lives in the CommunityCenter location.
    const locations = this.root.child("locations");
    if (!locations) return null;
    const cc = locations.childrenNamed("GameLocation").find((l) => l.attr("xsi:type") === "CommunityCenter");
    if (!cc) return null;
    const bundlesEl = cc.child("bundles");
    const entries = bundlesEl ? bundlesEl.childrenNamed("item").map((item) => {
      const id = item.findPath(["key", "int"])?.textContent ?? "?";
      const bools = item.findPath(["value", "ArrayOfBoolean"])?.childrenNamed("boolean")
        .map((b) => b.textContent === "true") ?? [];
      return { id, donated: bools.filter(Boolean).length, slots: bools.length, complete: bools.length > 0 && bools.every(Boolean) };
    }) : [];
    const areas = cc.findPath(["areasComplete", "ArrayOfBoolean"])?.childrenNamed("boolean")
      .map((b) => b.textContent === "true") ?? [];
    return { entries, areasComplete: areas };
  }
  animals() {
    const out = [];
    const stack = [this.root];
    while (stack.length) {
      const n = stack.pop();
      if (n.tag === "FarmAnimal") {
        out.push({
          name: this.getField(n, "name"),
          type: this.getField(n, "type"),
          friendship: this.getInt(n, "friendshipTowardFarmer"),
          happiness: this.getInt(n, "happiness"),
          age: this.getInt(n, "age"),
          node: n,
        });
      }
      stack.push(...n.children.filter((c) => c.isElement));
    }
    return out;
  }
  setAnimalFriendship(name, points) {
    const a = this.animals().find((x) => x.name === name);
    if (!a) return;
    this.setField(a.node, "friendshipTowardFarmer", clampInt(points, 0, 1000), `Animal friendship: ${name}`);
  }
  pets() {
    const out = [];
    const stack = [this.root];
    while (stack.length) {
      const n = stack.pop();
      const t = n.attr?.("xsi:type");
      if (n.tag === "NPC" && ["Cat", "Dog", "Turtle"].includes(t)) {
        out.push({ name: this.getField(n, "name"), type: t, friendship: this.getInt(n, "friendshipTowardFarmer"), node: n });
      }
      stack.push(...n.children.filter((c) => c.isElement));
    }
    return out;
  }

  validate() {
    const xp = {};
    for (const s of SKILLS) xp[s.key] = this.getXp(s.key);
    return validateSave({
      money: this.money, totalMoneyEarned: this.totalMoneyEarned,
      dayOfMonth: this.dayOfMonth, year: this.year,
      maxHealth: this.maxHealth, maxStamina: this.maxStamina, xp,
    });
  }
  summary() {
    return {
      kind: this.kind, fileName: this.fileName, gameVersion: this.gameVersion,
      farmerName: this.farmerName, farmName: this.farmName,
      money: this.money, season: this.season, dayOfMonth: this.dayOfMonth, year: this.year,
      levels: Object.fromEntries(SKILLS.map((s) => [s.key, this.getLevel(s.key)])),
    };
  }
}

function synthesizeObjectNode() {
  const node = new XmlNode("Item");
  node.setAttr("xsi:type", "Object");
  const fields = {
    category: -2, hasBeenInInventory: "true", name: "", parentSheetIndex: 0, itemId: "",
    specialItem: "false", isRecipe: "false", quality: 0, Stack: 1, stack: 1,
    bigCraftable: "false", setNull: "false", destroy: "false",
  };
  for (const [tag, v] of Object.entries(fields)) {
    const el = new XmlNode(tag); el.setText(v); node.children.push(el);
  }
  return node;
}

// Mirror farmer fields into a SaveGameInfo editor so the load menu matches.
export function mirrorToInfo(main, info) {
  if (!info) return;
  info.farmerName = main.farmerName;
  info.farmName = main.farmName;
  info.money = main.money;
  info.totalMoneyEarned = main.totalMoneyEarned;
}

export { NPCS };
