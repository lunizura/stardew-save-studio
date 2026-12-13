// Save model: wraps the parsed XML tree, exposes typed getters/setters,
// tracks a human-readable diff, and provides undo/redo via snapshots.
// Unknown nodes are never touched — round-trip fidelity is the core promise.
// v2: farmhands, appearance, wallet, bundles/quests/achievements/
// collections editors, snapshot for comparison, cached location index.

import { parseXml, serializeXml, XmlNode } from "./xml.mjs";
import { SKILLS, SEASONS, WEATHERS, FRIENDSHIP_STATUSES, levelFromXp, xpForLevel, clampInt, clampFloat, validateSave, maxPointsFor } from "./core.mjs";
import { NPCS, itemById, catalogById, professionById, CATEGORY_CODES, ACHIEVEMENTS, COOKING_RECIPES, CRAFTING_RECIPES, WALLET_ITEMS, bundleRoomForIndex } from "./data.mjs";

const UNDO_BYTE_CAP = 32 * 1024 * 1024;
const isNil = (node) => {
  const v = node?.attr("xsi:nil");
  return v !== null && v !== undefined && /^(true|1)$/i.test(v.trim());
};

export class SaveEditor {
  constructor(xmlText, fileName = "save") {
    this.fileName = fileName;
    this.originalText = xmlText;
    this.doc = parseXml(xmlText);
    this.root = this.doc.root;
    if (this.root.tag === "Farmer") this.kind = "info";
    else if (this.root.tag === "SaveGame") this.kind = "main";
    else throw new Error(`Unexpected root <${this.root.tag}> — expected <SaveGame> or <Farmer> (SaveGameInfo).`);
    if (this.kind === "main" && !this.root.child("player")) {
      throw new Error("SaveGame has no <player> element — this file looks truncated or is not a Stardew save.");
    }
    this.changes = [];
    this.undoStack = [];
    this.redoStack = [];
    this._farmhandIndex = -1; // -1 = host player
    this._labelPrefix = "";
    this._index = null; // cached location scan
  }
  get player() {
    if (this.kind === "info") return this.root;
    if (this._farmhandIndex >= 0) {
      const fh = this.farmhandNodes()[this._farmhandIndex];
      if (fh) return fh;
    }
    return this.root.child("player");
  }
  get isFarmhand() { return this._farmhandIndex >= 0; }
  serialize() { return serializeXml(this.doc); }
  get bytesChanged() { return this.serialize() !== this.originalText; }

  // ---- farmhands ----
  farmhandNodes() {
    if (this.kind !== "main") return [];
    const wrap = this.root.child("farmhands") || this.root.child("farmhand");
    if (!wrap) return [];
    if (wrap.tag === "farmhand") return wrap.childrenNamed("Farmer").length ? wrap.childrenNamed("Farmer") : [wrap];
    return wrap.childrenNamed("Farmer");
  }
  farmers() {
    const host = this.root.child("player");
    const list = [{ role: "host", index: -1, name: host ? this.getField(host, "name") : "?", uid: host ? this.getField(host, "UniqueMultiplayerID") : "" }];
    this.farmhandNodes().forEach((node, i) => list.push({
      role: "farmhand", index: i,
      name: this.getField(node, "name") || "(unclaimed)",
      uid: this.getField(node, "UniqueMultiplayerID"),
      homeLocation: this.getField(node, "homeLocation"),
      unclaimed: !this.getField(node, "name"),
    }));
    return list;
  }
  // A view sharing doc/changes/undo with this editor, editing a farmhand.
  forFarmhand(index) {
    const view = Object.create(SaveEditor.prototype);
    Object.assign(view, this);
    view._farmhandIndex = index;
    const name = this.farmers()[index + 1]?.name || `Farmhand ${index + 1}`;
    view._labelPrefix = `[${name}] `;
    // Share mutable stacks by reference (Object.assign copies references).
    view.changes = this.changes;
    view.undoStack = this.undoStack;
    view.redoStack = this.redoStack;
    return view;
  }
  forHost() {
    const view = Object.create(SaveEditor.prototype);
    Object.assign(view, this);
    view._farmhandIndex = -1;
    view._labelPrefix = "";
    view.changes = this.changes; view.undoStack = this.undoStack; view.redoStack = this.redoStack;
    return view;
  }

  // ---- undo/redo (byte-capped snapshots) ----
  snapshot() { return this.serialize(); }
  restore(text) {
    this.doc = parseXml(text);
    this.root = this.doc.root;
    this._index = null;
  }
  _trimUndo() {
    let total = this.undoStack.reduce((a, s) => a + s.text.length, 0);
    while (total > UNDO_BYTE_CAP && this.undoStack.length > 1) {
      total -= this.undoStack.shift().text.length;
    }
    if (this.undoStack.length > 100) this.undoStack.splice(0, this.undoStack.length - 100);
  }
  checkpoint() {
    this.undoStack.push({ text: this.serialize(), changes: [...this.changes] });
    this._trimUndo();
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
    this._trimUndo();
    this.restore(next.text);
    this.changes = next.changes;
    return true;
  }
  record(label, from, to) {
    if (String(from) === String(to)) return;
    this.changes.push({ label: this._labelPrefix + label, from: String(from), to: String(to) });
  }
  diffSummary() {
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
    if (isNil(el)) el.removeAttr("xsi:nil");
    el.setText(value);
    if (label) this.record(label, from, value);
    return from;
  }
  getInt(parent, tag, fallback = 0) {
    const raw = this.getField(parent, tag, "").trim();
    if (!/^[+-]?\d+$/.test(raw)) return fallback;
    const v = Number(raw);
    return Number.isSafeInteger(v) ? v : fallback;
  }
  getFloat(parent, tag, fallback = 0) {
    const v = parseFloat(this.getField(parent, tag, ""));
    return Number.isFinite(v) ? v : fallback;
  }
  getBool(parent, tag, fallback = false) {
    const raw = this.getField(parent, tag, "").trim().toLowerCase();
    if (raw === "true" || raw === "1") return true;
    if (raw === "false" || raw === "0") return false;
    return fallback;
  }

  // ---- farmer ----
  get farmerName() { return this.getField(this.player, "name"); }
  set farmerName(v) {
    const names = this.player.childrenNamed("name");
    const from = this.farmerName;
    const secondFrom = names[1]?.textContent;
    for (const el of names) { if (isNil(el)) el.removeAttr("xsi:nil"); el.setText(v); }
    if (!names.length) this.setField(this.player, "name", v);
    this.record("Farmer name", from, v);
    if (secondFrom !== undefined && secondFrom !== from && secondFrom !== v) {
      this.record("Farmer name (duplicate field synced)", secondFrom, v);
    }
  }
  get farmName() { return this.getField(this.player, "farmName"); }
  set farmName(v) { this.setField(this.player, "farmName", v, "Farm name"); }
  get favoriteThing() { return this.getField(this.player, "favoriteThing"); }
  set favoriteThing(v) { this.setField(this.player, "favoriteThing", v, "Favorite thing"); }
  _allFarmerNodes() {
    if (this.kind !== "main") return [this.player];
    return [this.root.child("player"), ...this.farmhandNodes()].filter(Boolean);
  }
  get money() { return this.getInt(this.player, "money"); }
  set money(v) {
    // Multiplayer money is shared: keep every Farmer copy in sync.
    const value = clampInt(v, 0, 999999999, this.money);
    const from = this.money;
    for (const node of this._allFarmerNodes()) {
      if (node.child("money")) node.child("money").setText(value);
    }
    if (!this.player.child("money")) this.setField(this.player, "money", value);
    this.record("Money (g)", from, value);
  }
  get totalMoneyEarned() { return this.getInt(this.player, "totalMoneyEarned"); }
  set totalMoneyEarned(v) {
    const value = clampInt(v, 0, 2147483647, this.totalMoneyEarned);
    const from = this.totalMoneyEarned;
    for (const node of this._allFarmerNodes()) {
      if (node.child("totalMoneyEarned")) node.child("totalMoneyEarned").setText(value);
    }
    if (!this.player.child("totalMoneyEarned")) this.setField(this.player, "totalMoneyEarned", value);
    this.record("Total money earned (g)", from, value);
  }
  get maxHealth() { return this.getInt(this.player, "maxHealth", 100); }
  set maxHealth(v) { this.setField(this.player, "maxHealth", clampInt(v, 1, 9999, this.maxHealth), "Max health"); }
  get health() { return this.getInt(this.player, "health", this.maxHealth); }
  set health(v) { this.setField(this.player, "health", clampInt(v, 1, Math.max(1, this.maxHealth), this.health), "Health"); }
  get maxStamina() { return this.getInt(this.player, "maxStamina", 270); }
  set maxStamina(v) { this.setField(this.player, "maxStamina", clampInt(v, 1, 9999, this.maxStamina), "Max energy"); }
  get stamina() { return this.getFloat(this.player, "stamina", this.maxStamina); }
  set stamina(v) {
    const value = clampFloat(v, 0, Math.max(0, this.maxStamina), this.stamina);
    this.setField(this.player, "stamina", Number.isInteger(value) ? value : value.toFixed(1), "Energy");
  }
  get dailyLuck() {
    const el = this.player.child("dailyLuck") || this.root.child("dailyLuck");
    return el ? parseFloat(el.textContent) || 0 : 0;
  }
  set dailyLuck(v) {
    const value = clampFloat(v, -0.1, 0.125, this.dailyLuck);
    // Write every existing copy (player + root) so neither goes stale.
    let wrote = false;
    for (const parent of [this.player, this.root]) {
      if (parent?.child("dailyLuck")) { this.setField(parent, "dailyLuck", value.toFixed(3), wrote ? null : "Daily luck"); wrote = true; }
    }
    if (!wrote) this.setField(this.player, "dailyLuck", value.toFixed(3), "Daily luck");
  }
  get gameVersion() { return this.getField(this.root, "gameVersion", "unknown"); }
  get uniqueID() { return this.getField(this.root, "uniqueIDForThisGame"); }
  get spouse() {
    const el = this.player.child("spouse");
    return el && !isNil(el) ? el.textContent : "";
  }

  // ---- appearance ----
  appearance() {
    const p = this.player;
    const color = (tag) => {
      const el = p.child(tag);
      if (!el) return null;
      return { r: this.getInt(el, "R"), g: this.getInt(el, "G"), b: this.getInt(el, "B"), a: this.getInt(el, "A", 255) };
    };
    return {
      hair: this.getInt(p, "hair"), skin: this.getInt(p, "skin"),
      accessory: this.getInt(p, "accessory", -1), facialHair: this.getInt(p, "facialHair", -1),
      shirt: this.getInt(p, "shirt"), pants: this.getInt(p, "pants", this.getInt(p, "shoes")),
      isMale: this.getBool(p, "isMale", true),
      hairColor: color("hairstyleColor"), pantsColor: color("pantsColor"), eyeColor: color("newEyeColor"),
    };
  }
  setAppearanceField(field, value) {
    const ranges = { hair: [0, 200], skin: [0, 60], accessory: [-1, 200], facialHair: [-1, 60], shirt: [0, 1000], pants: [0, 200] };
    if (!(field in ranges)) throw new Error(`Unknown appearance field ${field}`);
    const [lo, hi] = ranges[field];
    const current = this.appearance()[field];
    this.setField(this.player, field, clampInt(value, lo, hi, current), `Appearance: ${field}`);
  }
  setGender(isMale) {
    this.setField(this.player, "isMale", isMale ? "true" : "false", "Appearance: gender");
  }
  setSpouse(name) {
    const el = this.player.ensurePath(["spouse"]);
    const from = this.spouse;
    if (!name) { el.setAttr("xsi:nil", "true"); el.setText(""); el.selfClosing = true; }
    else { el.removeAttr("xsi:nil"); el.setText(name); }
    this.record("Spouse field", from || "(none)", name || "(none)");
  }
  setAppearanceColor(tag, { r, g, b, a = 255 }) {
    if (!["hairstyleColor", "pantsColor", "newEyeColor"].includes(tag)) throw new Error(`Unknown color ${tag}`);
    const el = this.player.ensurePath([tag]);
    const from = `${this.getInt(el, "R")},${this.getInt(el, "G")},${this.getInt(el, "B")}`;
    const R = clampInt(r, 0, 255, 0), G = clampInt(g, 0, 255, 0), B = clampInt(b, 0, 255, 0), A = clampInt(a, 0, 255, 255);
    for (const [t, v] of [["R", R], ["G", G], ["B", B], ["A", A]]) {
      const c = el.ensurePath([t]); c.setText(v);
    }
    // PackedValue = A<<24 | B<<16 | G<<8 | R (signed 32-bit in save).
    const packed = ((A << 24) | (B << 16) | (G << 8) | R) | 0;
    el.ensurePath(["PackedValue"]).setText(packed);
    this.record(`Appearance: ${tag}`, from, `${R},${G},${B}`);
  }

  // ---- wallet / special items ----
  wallet() {
    return WALLET_ITEMS.map(({ field, name }) => ({
      field, name, present: !!this.player.child(field), value: this.getBool(this.player, field),
    }));
  }
  setWallet(field, value) {
    const item = WALLET_ITEMS.find((w) => w.field === field);
    if (!item) throw new Error(`Unknown wallet field ${field}`);
    this.setField(this.player, field, value ? "true" : "false", `Wallet: ${item.name}`);
  }
  get qiGems() { return this.getInt(this.player, "qiGems"); }
  set qiGems(v) { this.setField(this.player, "qiGems", clampInt(v, 0, 999999, this.qiGems), "Qi Gems"); }
  get goldenWalnuts() { return this.getInt(this.root, "goldenWalnuts"); }
  set goldenWalnuts(v) { this.setField(this.root, "goldenWalnuts", clampInt(v, 0, 999999, this.goldenWalnuts), "Golden Walnuts"); }
  get houseUpgradeLevel() { return this.getInt(this.player, "houseUpgradeLevel"); }
  set houseUpgradeLevel(v) { this.setField(this.player, "houseUpgradeLevel", clampInt(v, 0, 3, this.houseUpgradeLevel), "House upgrade level"); }

  // ---- skills ----
  xpList() {
    const el = this.player.child("experiencePoints");
    const ints = el ? el.childrenNamed("int").map((i) => {
      const raw = i.textContent.trim();
      return /^[+-]?\d+$/.test(raw) ? Number(raw) : 0;
    }) : [];
    while (ints.length < 6) ints.push(0);
    return ints;
  }
  getXp(skillKey) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    return this.xpList()[skill.xpIndex];
  }
  setXp(skillKey, xp) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    if (!skill) throw new Error(`Unknown skill ${skillKey}`);
    const from = this.getXp(skillKey);
    const value = clampInt(xp, 0, 999999, from);
    const el = this.player.ensurePath(["experiencePoints"]);
    while (el.childrenNamed("int").length < 6) {
      const n = new XmlNode("int"); n.setText(0); el.children.push(n);
    }
    el.childrenNamed("int")[skill.xpIndex].setText(value);
    this.setField(this.player, skill.levelField, levelFromXp(value));
    this.record(`${skill.name} XP`, from, value);
  }
  setLevel(skillKey, level) { this.setXp(skillKey, xpForLevel(clampInt(level, 0, 10, this.getLevel(skillKey)))); }
  getLevel(skillKey) { return levelFromXp(this.getXp(skillKey)); }
  storedLevel(skillKey) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    return this.getInt(this.player, skill.levelField, -1);
  }

  // ---- professions (in-place edit; unknown children preserved) ----
  professionIds() {
    const el = this.player.child("professions");
    return el ? el.childrenNamed("int").map((i) => parseInt(i.textContent, 10)).filter(Number.isFinite) : [];
  }
  setProfession(skillKey, level, professionId) {
    const skill = SKILLS.find((s) => s.key === skillKey);
    if (!skill) throw new Error(`Unknown skill ${skillKey}`);
    if (professionId !== null && professionId !== undefined) {
      const p = professionById(professionId);
      if (!p) throw new Error(`Unknown profession ID ${professionId}`);
      if (p.skill !== skillKey || p.level !== level) throw new Error(`${p.name} is not a ${skill.name} level-${level} profession`);
      if (level === 10 && p.parent !== undefined && !this.professionIds().includes(p.parent)) {
        throw new Error(`${p.name} requires the ${professionById(p.parent).name} branch at level 5 first`);
      }
    }
    const el = this.player.ensurePath(["professions"]);
    const isReplaced = (node) => {
      if (node.tag !== "int") return false;
      const p = professionById(parseInt(node.textContent, 10));
      if (!p || p.skill !== skillKey) return false;
      if (p.level === level) return true;
      // Changing/removing the level-5 branch drops incompatible level-10s.
      if (level === 5 && p.level === 10 && p.parent !== professionId) return true;
      return false;
    };
    const fromNames = el.children.filter(isReplaced)
      .map((n) => professionById(parseInt(n.textContent, 10))?.name).filter(Boolean).join(", ") || "none";
    el.children = el.children.filter((n) => !isReplaced(n));
    if (professionId !== null && professionId !== undefined) {
      const n = new XmlNode("int"); n.setText(professionId); el.children.push(n);
    }
    this.record(`${skill.name} level ${level} profession`, fromNames,
      professionId != null ? professionById(professionId).name : "none");
  }

  // ---- world ----
  get season() { return (this.getField(this.root, "currentSeason", "spring") || "spring").toLowerCase(); }
  set season(v) {
    if (!SEASONS.includes(v)) throw new Error(`Invalid season ${v}`);
    this.setField(this.root, "currentSeason", v, "Season");
  }
  get dayOfMonth() { return this.getInt(this.root, "dayOfMonth", 1); }
  set dayOfMonth(v) { this.setField(this.root, "dayOfMonth", clampInt(v, 1, 28, this.dayOfMonth), "Day of month"); }
  get year() { return this.getInt(this.root, "year", 1); }
  set year(v) { this.setField(this.root, "year", clampInt(v, 1, 999, this.year), "Year"); }
  get whichFarm() { return this.getInt(this.root, "whichFarm", 0); }
  set whichFarm(v) { this.setField(this.root, "whichFarm", clampInt(v, 0, 7, this.whichFarm), "Farm type"); }
  weatherEntries() {
    // 1.6: <locationWeather> dict keyed by location context ("Default",
    // "Island", ...). Legacy: root <weatherForTomorrow>.
    const out = [];
    const direct = this.root.child("weatherForTomorrow");
    if (direct) out.push({ key: "(root)", node: direct });
    const lw = this.root.child("locationWeather");
    if (lw) {
      for (const item of lw.childrenNamed("item")) {
        const key = item.findPath(["key", "string"])?.textContent ?? "?";
        const val = item.child("value");
        const node = val ? (val.child("weatherForTomorrow") || val.children.find((c) => c.isElement)) : null;
        if (node) out.push({ key, node });
      }
    }
    return out;
  }
  weatherNode() {
    const entries = this.weatherEntries();
    return (entries.find((e) => e.key === "Default") || entries[0])?.node || null;
  }
  get weatherTomorrow() {
    const el = this.weatherNode();
    return el ? el.textContent.trim() : "";
  }
  setWeatherTomorrow(v, { allLocations = false } = {}) {
    if (!WEATHERS.some((w) => w.id === v)) throw new Error(`Invalid weather ${v}`);
    const entries = this.weatherEntries();
    const targets = allLocations ? entries : entries.filter((e) => e.key === "Default" || e.key === "(root)");
    if (!targets.length && entries.length) targets.push(entries[0]);
    if (!targets.length) {
      const el = this.root.ensurePath(["weatherForTomorrow"]);
      el.setText(v);
      this.record("Weather tomorrow", "(unset)", v);
      return true;
    }
    let wrote = false;
    for (const { key, node } of targets) {
      const from = node.textContent.trim();
      if (from !== "" && /^\d+$/.test(from)) continue; // legacy numeric: refuse
      node.setText(v);
      this.record(allLocations ? `Weather tomorrow (${key})` : "Weather tomorrow", from || "(unset)", v);
      wrote = true;
    }
    return wrote;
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
    const npc = NPCS.find((n) => n.name === name) || null;
    const cap = maxPointsFor(npc, entry?.status || "Friendly");
    const value = clampInt(points, 0, cap, entry?.points ?? 0);
    if (entry?.node) {
      this.setField(entry.node, "Points", value, `Friendship: ${name} (points)`);
    } else {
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
    if (!FRIENDSHIP_STATUSES.includes(status)) throw new Error(`Invalid friendship status ${status}`);
    const entry = this.friendshipEntries().find((e) => e.name === name);
    if (!entry?.node) return;
    this.setField(entry.node, "Status", status, `Friendship: ${name} (status)`);
    // Keep points within the new status cap.
    const npc = NPCS.find((n) => n.name === name) || null;
    const cap = maxPointsFor(npc, status);
    if (entry.points > cap) this.setFriendshipPoints(name, cap);
  }
  maxAllFriendships() {
    const entries = new Map(this.friendshipEntries().map((e) => [e.name, e]));
    for (const npc of NPCS) {
      this.setFriendshipPoints(npc.name, maxPointsFor(npc, entries.get(npc.name)?.status || "Friendly"));
    }
  }

  // ---- inventory ----
  inventory() {
    const itemsEl = this.player.child("items");
    if (!itemsEl) return [];
    return itemsEl.childrenNamed("Item").map((node, index) => {
      if (isNil(node)) return { index, empty: true, node };
      const type = node.attr("xsi:type") || "Object";
      const rawId = this.getField(node, "itemId", "");
      const psi = this.getField(node, "parentSheetIndex", "");
      let qualified = "";
      if (rawId) qualified = rawId.startsWith("(") ? rawId : `${typePrefix(type)}${rawId}`;
      else if (psi) qualified = `(O)${psi}`;
      const known = catalogById(qualified);
      return {
        index, empty: false, node, type,
        name: this.getField(node, "name", known?.name || "Unknown item"),
        itemId: rawId, parentSheetIndex: psi, qualifiedId: qualified,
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
    const value = clampInt(stack, 1, 999, slot.stack);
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
    nil.selfClosing = true;
    const itemsEl = this.player.child("items");
    const itemNodes = itemsEl.childrenNamed("Item");
    itemsEl.children[itemsEl.children.indexOf(itemNodes[index])] = nil;
    this.record(`Inventory slot ${index + 1}`, slot.name, "(removed)");
  }
  addItem(qualifiedId, stack = 1, quality = 0) {
    const known = catalogById(qualifiedId);
    if (!known) throw new Error(`Unknown item ${qualifiedId}`);
    const itemsEl = this.player.ensurePath(["items"]);
    const slots = this.inventory();
    const emptyIdx = slots.findIndex((s) => s.empty);
    if (emptyIdx === -1 && slots.length >= Math.max(this.maxItems, 36)) {
      throw new Error(`Backpack is full (${slots.length} slots) — remove something first.`);
    }
    const stackValue = known.kind === "object" ? clampInt(stack, 1, 999, 1) : 1;
    const qualityValue = known.kind === "object" && [0, 1, 2, 4].includes(quality) ? quality : 0;
    let node;
    if (known.kind === "object") {
      node = synthesizeObjectNode(known, stackValue, qualityValue);
    } else {
      // Equipment: clone an existing node of the same xsi:type so class
      // fields stay game-shaped; refuse to synthesize from scratch.
      const template = slots.find((s) => !s.empty && s.type === known.xmlType)?.node
        || slots.find((s) => !s.empty && typePrefix(s.type) === qualifiedId.slice(0, qualifiedId.indexOf(")") + 1))?.node;
      if (!template) {
        throw new Error(`No ${known.xmlType} in this save to clone — add one ${known.category} in-game first, then this editor can duplicate/convert it safely.`);
      }
      node = template.clone();
      const unqualified = qualifiedId.replace(/^\([A-Z]+\)/, "");
      const set = (tag, v) => node.ensurePath([tag]).setText(v);
      set("name", known.name);
      set("itemId", unqualified);
      if (node.child("parentSheetIndex") && /^\d+$/.test(unqualified)) set("parentSheetIndex", unqualified);
      for (const tag of ["modData", "tileLocation"]) {
        node.children = node.children.filter((c) => c.tag !== tag);
      }
    }
    if (emptyIdx >= 0) {
      const itemNodes = itemsEl.childrenNamed("Item");
      itemsEl.children[itemsEl.children.indexOf(itemNodes[emptyIdx])] = node;
      this.record(`Inventory slot ${emptyIdx + 1}`, "(empty)", `${known.name} ×${stackValue}`);
      return emptyIdx;
    }
    itemsEl.children.push(node);
    this.record("Inventory", `${slots.length} slots`, `added ${known.name} ×${stackValue} (new slot)`);
    return slots.length;
  }

  // ---- generic dictionary helpers (collections/recipes) ----
  dictEntries(parentTag, keyTag = "string") {
    const el = this.player.child(parentTag);
    if (!el) return [];
    return el.childrenNamed("item").map((item) => {
      const key = item.findPath(["key", keyTag])?.textContent ?? "";
      const valEl = item.child("value");
      const intEl = valEl?.child("int");
      const arrEl = valEl?.child("ArrayOfInt");
      let value = 0, extra = [];
      if (intEl) value = parseInt(intEl.textContent, 10) || 0;
      else if (arrEl) {
        const ints = arrEl.childrenNamed("int").map((i) => parseInt(i.textContent, 10) || 0);
        value = ints[0] ?? 0; extra = ints.slice(1);
      }
      return { key, value, extra, node: item, valueNode: valEl };
    }).filter((e) => e.key !== "");
  }
  setDictValue(parentTag, key, value, { keyTag = "string", label } = {}) {
    const entries = this.dictEntries(parentTag, keyTag);
    const existing = entries.find((e) => e.key === String(key));
    const v = clampInt(value, 0, 999999999, existing?.value ?? 0);
    if (existing) {
      const intEl = existing.valueNode?.child("int");
      const arrEl = existing.valueNode?.child("ArrayOfInt");
      if (intEl) intEl.setText(v);
      else if (arrEl) { const first = arrEl.childrenNamed("int")[0]; if (first) first.setText(v); }
      else if (existing.valueNode) { const n = new XmlNode("int"); n.setText(v); existing.valueNode.children.push(n); }
      this.record(label || `${parentTag}: ${key}`, existing.value, v);
    } else {
      const parent = this.player.ensurePath([parentTag]);
      const item = new XmlNode("item");
      const k = new XmlNode("key"); const kk = new XmlNode(keyTag); kk.setText(key); k.children.push(kk);
      const val = new XmlNode("value"); const vi = new XmlNode("int"); vi.setText(v); val.children.push(vi);
      item.children.push(k, val); parent.children.push(item);
      this.record(label || `${parentTag}: ${key}`, "—", v);
    }
  }
  removeDictEntry(parentTag, key, { keyTag = "string", label } = {}) {
    const parent = this.player.child(parentTag);
    if (!parent) return false;
    const entry = this.dictEntries(parentTag, keyTag).find((e) => e.key === String(key));
    if (!entry) return false;
    parent.children = parent.children.filter((c) => c !== entry.node);
    this.record(label || `${parentTag}: ${key}`, entry.value, "(removed)");
    return true;
  }
  collections() {
    const byId = (tag) => Object.fromEntries(this.dictEntries(tag, "int").map((e) => [e.key, e.value]));
    const fish = {};
    for (const e of this.dictEntries("fishCaught", "int")) fish[e.key] = e.value;
    for (const e of this.dictEntries("fishCaught", "string")) fish[e.key] = e.value;
    return {
      shipped: byId("basicShipped"),
      minerals: byId("mineralsFound"),
      artifacts: byId("archaeologyFound"),
      fish,
      cookingRecipes: Object.fromEntries(this.dictEntries("cookingRecipes").map((e) => [e.key, e.value])),
      craftingRecipes: Object.fromEntries(this.dictEntries("craftingRecipes").map((e) => [e.key, e.value])),
      recipesCooked: byId("recipesCooked"),
    };
  }
  unlockAllRecipes(kind = "both") {
    let added = 0;
    if (kind === "cooking" || kind === "both") {
      const known = new Set(Object.keys(this.collections().cookingRecipes));
      for (const name of COOKING_RECIPES) if (!known.has(name)) { this.setDictValue("cookingRecipes", name, 0, { label: `Cooking recipe learned: ${name}` }); added++; }
    }
    if (kind === "crafting" || kind === "both") {
      const known = new Set(Object.keys(this.collections().craftingRecipes));
      for (const name of CRAFTING_RECIPES) if (!known.has(name)) { this.setDictValue("craftingRecipes", name, 0, { label: `Crafting recipe learned: ${name}` }); added++; }
    }
    return added;
  }

  // ---- quests ----
  quests() {
    const ql = this.player.child("questLog");
    if (!ql) return [];
    return ql.childrenNamed("Quest").map((q, index) => ({
      index, node: q,
      id: this.getInt(q, "id", -1),
      title: this.getField(q, "_questTitle") || this.getField(q, "questTitle") || "(untitled)",
      objective: this.getField(q, "_currentObjective"),
      description: this.getField(q, "_questDescription"),
      completed: this.getBool(q, "completed"),
      daily: this.getBool(q, "dailyQuest"),
      canBeCancelled: this.getBool(q, "canBeCancelled"),
      daysLeft: this.getInt(q, "daysLeft"),
      moneyReward: this.getInt(q, "moneyReward"),
      type: q.attr("xsi:type") || "Quest",
    }));
  }
  removeQuest(index, { collectReward = false } = {}) {
    const q = this.quests()[index];
    if (!q) return false;
    const ql = this.player.child("questLog");
    ql.children = ql.children.filter((c) => c !== q.node);
    this.record(`Quest removed: ${q.title}`, q.completed ? "completed" : "active", "(removed)");
    if (collectReward && q.moneyReward > 0) {
      this.money = this.money + q.moneyReward;
      this.totalMoneyEarned = this.totalMoneyEarned + q.moneyReward;
    }
    return true;
  }
  setQuestField(index, field, value) {
    const q = this.quests()[index];
    if (!q) return;
    if (field === "daysLeft") this.setField(q.node, "daysLeft", clampInt(value, 0, 999, q.daysLeft), `Quest ${q.title}: days left`);
    else if (field === "moneyReward") this.setField(q.node, "moneyReward", clampInt(value, 0, 999999999, q.moneyReward), `Quest ${q.title}: reward (g)`);
    else if (field === "canBeCancelled") this.setField(q.node, "canBeCancelled", value ? "true" : "false", `Quest ${q.title}: cancellable`);
    else throw new Error(`Quest field ${field} is not editable`);
  }
  addDeliveryQuest({ target, itemId, number = 1, title, reward = 0 }) {
    const template = this.quests().find((q) => q.type === "ItemDeliveryQuest")?.node;
    if (!template) throw new Error("No ItemDeliveryQuest in this save to clone — accept a delivery quest in-game first.");
    const node = template.clone();
    const set = (tag, v) => node.ensurePath([tag]).setText(v);
    set("target", target);
    set("item", itemId);
    set("number", clampInt(number, 1, 999, 1));
    set("_questTitle", title || `${target}'s Request`);
    set("questTitle", title || `${target}'s Request`);
    set("_currentObjective", `Bring ${target} ${number} × item ${itemId}.`);
    set("moneyReward", clampInt(reward, 0, 999999999, 0));
    set("completed", "false");
    set("accepted", "true");
    set("daysLeft", 2);
    const ql = this.player.ensurePath(["questLog"]);
    ql.children.push(node);
    this.record("Quest added", "—", title || `${target}'s Request`);
  }

  // ---- achievements ----
  achievementIds() {
    const el = this.player.child("achievements");
    return el ? el.childrenNamed("int").map((i) => parseInt(i.textContent, 10)).filter(Number.isFinite) : [];
  }
  setAchievement(id, unlocked) {
    const el = this.player.ensurePath(["achievements"]);
    const name = ACHIEVEMENTS[id] || `Achievement #${id}`;
    const existing = el.childrenNamed("int").filter((i) => parseInt(i.textContent, 10) === id);
    if (unlocked && !existing.length) {
      const n = new XmlNode("int"); n.setText(id); el.children.push(n);
      this.record(`Achievement: ${name}`, "locked", "unlocked");
    } else if (!unlocked && existing.length) {
      el.children = el.children.filter((c) => !existing.includes(c));
      this.record(`Achievement: ${name}`, "unlocked", "locked");
    }
  }

  // ---- bundles ----
  bundleDefinitions() {
    // bundleData: "Room/index" -> "Name/Reward/Requirements/color[/count...]"
    const defs = new Map();
    let bd = this.root.child("bundleData");
    if (!bd) {
      for (const n of this.root.walk(true)) if (n.tag === "bundleData") { bd = n; break; }
    }
    if (!bd) return defs;
    for (const item of bd.childrenNamed("item")) {
      const key = item.findPath(["key", "string"])?.textContent ?? "";
      const val = item.findPath(["value", "string"])?.textContent ?? "";
      const [room, idxStr] = key.split("/");
      const parts = val.split("/");
      const reqRaw = (parts[2] || "").trim().split(/\s+/).filter(Boolean);
      const requirements = [];
      for (let i = 0; i + 2 < reqRaw.length + 1 && i + 2 <= reqRaw.length - 1; i += 3) {
        requirements.push({ itemId: reqRaw[i], count: Number(reqRaw[i + 1]) || 1, quality: Number(reqRaw[i + 2]) || 0 });
      }
      const needed = parts[4] !== undefined && parts[4] !== "" ? Number(parts[4]) : requirements.length;
      defs.set(Number(idxStr), {
        index: Number(idxStr), room, name: parts[0] || `Bundle ${idxStr}`,
        reward: parts[1] || "", requirements, needed: Number.isFinite(needed) && needed > 0 ? needed : requirements.length,
      });
    }
    return defs;
  }
  communityCenter() {
    return this.index().communityCenter;
  }
  bundles() {
    const cc = this.communityCenter();
    if (!cc) return null;
    const defs = this.bundleDefinitions();
    const bundlesEl = cc.child("bundles");
    const entries = bundlesEl ? bundlesEl.childrenNamed("item").map((item) => {
      const idRaw = item.findPath(["key", "int"])?.textContent ?? "";
      const id = /^[+-]?\d+$/.test(idRaw.trim()) ? Number(idRaw) : NaN;
      const boolEls = item.findPath(["value", "ArrayOfBoolean"])?.childrenNamed("boolean") ?? [];
      const bools = boolEls.map((b) => b.textContent.trim() === "true");
      const def = defs.get(id);
      const donated = bools.filter(Boolean).length;
      const needed = def?.needed ?? bools.length;
      return {
        id, idRaw, boolEls, bools, donated, slots: bools.length, needed,
        name: def?.name || `Bundle #${idRaw}`,
        room: def?.room || bundleRoomForIndex(id),
        requirements: def?.requirements || [],
        reward: def?.reward || "",
        complete: bools.length > 0 && donated >= needed,
      };
    }) : [];
    const areas = cc.findPath(["areasComplete", "ArrayOfBoolean"])?.childrenNamed("boolean")
      .map((b) => b.textContent.trim() === "true") ?? [];
    return { entries, areasComplete: areas, stars: this.getInt(cc, "numberOfStarsOnPlaque", -1) };
  }
  setBundleSlot(id, slot, donated) {
    const b = this.bundles()?.entries.find((e) => e.id === id);
    if (!b || !b.boolEls[slot]) return false;
    const from = b.donated;
    b.boolEls[slot].setText(donated ? "true" : "false");
    const now = this.bundles().entries.find((e) => e.id === id);
    this.record(`Bundle: ${b.name}`, `${from}/${b.needed}`, `${now.donated}/${b.needed}`);
    return true;
  }
  setBundleComplete(id, complete, { leaveOne = false } = {}) {
    const b = this.bundles()?.entries.find((e) => e.id === id);
    if (!b) return false;
    const target = complete ? Math.min(b.slots, leaveOne ? Math.max(0, b.needed - 1) : b.needed) : 0;
    let done = 0;
    b.boolEls.forEach((el, i) => {
      const want = i < target;
      if (want) done++;
      el.setText(want ? "true" : "false");
    });
    this.record(`Bundle: ${b.name}`, `${b.donated}/${b.needed}`, `${done}/${b.needed}`);
    return true;
  }

  // ---- cached location index (animals/pets/horse/children/CC) ----
  index() {
    if (this._index) return this._index;
    const idx = { animals: [], pets: [], horses: [], children: [], communityCenter: null, locations: [] };
    const locations = this.root.child("locations");
    const locNodes = locations ? locations.childrenNamed("GameLocation") : [];
    idx.locations = locNodes;
    for (const loc of locNodes) {
      if (loc.attr("xsi:type") === "CommunityCenter") idx.communityCenter = loc;
      // characters: pets/horse/children
      const chars = loc.child("characters");
      if (chars) {
        for (const npc of chars.childrenNamed("NPC")) {
          const t = npc.attr("xsi:type");
          const entry = { name: this.getField(npc, "name"), type: t, friendship: this.getInt(npc, "friendshipTowardFarmer"), node: npc, location: this.getField(loc, "name") };
          if (["Cat", "Dog", "Turtle"].includes(t)) idx.pets.push(entry);
          else if (t === "Horse") idx.horses.push(entry);
          else if (t === "Child") idx.children.push({ ...entry, age: this.getInt(npc, "age"), daysOld: this.getInt(npc, "daysOld") });
        }
      }
      // buildings -> indoors -> farmAnimals
      const buildings = loc.child("buildings");
      if (buildings) {
        for (const b of buildings.childrenNamed("Building")) {
          const indoors = b.child("indoors");
          const fa = indoors?.child("farmAnimals");
          if (!fa) continue;
          for (const item of fa.childrenNamed("item")) {
            const n = item.findPath(["value", "FarmAnimal"]);
            if (!n) continue;
            idx.animals.push({
              name: this.getField(n, "name"), type: this.getField(n, "type"),
              friendship: this.getInt(n, "friendshipTowardFarmer"),
              happiness: this.getInt(n, "happiness"), age: this.getInt(n, "age"), node: n,
            });
          }
        }
      }
    }
    // Fallback: saves with unusual structure — one full walk.
    if (!locNodes.length && this.kind === "main") {
      for (const n of this.root.walk(true)) {
        if (n.tag === "FarmAnimal") idx.animals.push({ name: this.getField(n, "name"), type: this.getField(n, "type"), friendship: this.getInt(n, "friendshipTowardFarmer"), happiness: this.getInt(n, "happiness"), age: this.getInt(n, "age"), node: n });
        if (n.tag === "GameLocation" && n.attr("xsi:type") === "CommunityCenter") idx.communityCenter = n;
      }
    }
    this._index = idx;
    return idx;
  }
  animals() { return this.index().animals; }
  pets() { return this.index().pets; }
  horses() { return this.index().horses; }
  children() { return this.index().children; }
  setAnimalFriendship(name, points) {
    const a = this.animals().find((x) => x.name === name);
    if (!a) return;
    const value = clampInt(points, 0, 1000, a.friendship);
    this.setField(a.node, "friendshipTowardFarmer", value, `Animal friendship: ${name}`);
    a.friendship = value;
  }
  setPetFriendship(name, points) {
    const p = this.pets().find((x) => x.name === name);
    if (!p) return;
    const value = clampInt(points, 0, 1000, p.friendship);
    this.setField(p.node, "friendshipTowardFarmer", value, `Pet friendship: ${name}`);
    p.friendship = value;
  }
  renameNpc(kind, oldName, newName) {
    const list = kind === "pet" ? this.pets() : kind === "horse" ? this.horses() : kind === "child" ? this.children() : this.animals();
    const entry = list.find((x) => x.name === oldName);
    if (!entry || !newName) return false;
    this.setField(entry.node, "name", newName, `${kind} name`);
    entry.name = newName;
    return true;
  }

  validate() {
    const xp = {};
    for (const s of SKILLS) xp[s.key] = this.getXp(s.key);
    return validateSave({
      money: this.money, totalMoneyEarned: this.totalMoneyEarned,
      dayOfMonth: this.dayOfMonth, year: this.year, season: this.season,
      maxHealth: this.maxHealth, maxStamina: this.maxStamina,
      health: this.health, stamina: this.stamina, xp,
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
  // Plain-data snapshot for save comparison.
  dataSnapshot() {
    const host = this.isFarmhand ? this.forHost() : this;
    const collections = {};
    const c = this.collections();
    collections["Shipped kinds"] = Object.keys(c.shipped).length;
    collections["Fish kinds"] = Object.keys(c.fish).length;
    collections["Minerals"] = Object.keys(c.minerals).length;
    collections["Artifacts"] = Object.keys(c.artifacts).length;
    collections["Cooking recipes known"] = Object.keys(c.cookingRecipes).length;
    collections["Crafting recipes known"] = Object.keys(c.craftingRecipes).length;
    const inventory = {};
    for (const s of this.inventory()) {
      if (s.empty) continue;
      const key = `${s.name} (q${s.quality})`;
      inventory[key] = (inventory[key] || 0) + s.stack;
    }
    return {
      farmerName: this.farmerName, farmName: this.farmName,
      season: host.season, dayOfMonth: host.dayOfMonth, year: host.year,
      money: this.money, totalMoneyEarned: this.totalMoneyEarned,
      xp: Object.fromEntries(SKILLS.map((s) => [s.key, this.getXp(s.key)])),
      professions: this.professionIds(),
      friendships: Object.fromEntries(this.friendshipEntries().map((e) => [e.name, e.points])),
      inventory, collections,
      achievements: this.achievementIds(),
      quests: this.quests().map((q) => q.title),
      bundlesComplete: host.bundles()?.entries.filter((b) => b.complete).length ?? 0,
      animals: host.animals().length,
    };
  }
}

function typePrefix(xmlType) {
  const map = {
    Object: "(O)", BigCraftable: "(BC)", Boots: "(B)", Hat: "(H)", Furniture: "(F)",
    MeleeWeapon: "(W)", Ring: "(O)", Clothing: "(S)",
    Axe: "(T)", Hoe: "(T)", Pickaxe: "(T)", WateringCan: "(T)", FishingRod: "(T)",
    MilkPail: "(T)", Shears: "(T)", Pan: "(T)", Wand: "(T)",
  };
  return map[xmlType] || "(O)";
}

function synthesizeObjectNode(known, stack, quality) {
  const node = new XmlNode("Item");
  node.setAttr("xsi:type", "Object");
  const unqualified = known.id.replace(/^\(O\)/, "");
  const fields = {
    category: CATEGORY_CODES[known.category] ?? -2,
    hasBeenInInventory: "true", name: known.name,
    parentSheetIndex: /^\d+$/.test(unqualified) ? unqualified : 0,
    itemId: unqualified, specialItem: "false", isRecipe: "false",
    quality, Stack: stack, stack,
    bigCraftable: "false", setNull: "false", destroy: "false",
    preserve: "None", preservedParentSheetIndex: -1,
  };
  for (const [tag, v] of Object.entries(fields)) {
    const el = new XmlNode(tag); el.setText(v); node.children.push(el);
  }
  return node;
}

// Mirror farmer fields into a SaveGameInfo editor so the load menu matches.
// Only fields already present in the info file are written (plus name/money
// essentials), to avoid inventing structure the game didn't write.
export function mirrorToInfo(main, info) {
  if (!info) return;
  info.farmerName = main.farmerName;
  info.farmName = main.farmName;
  info.money = main.money;
  info.totalMoneyEarned = main.totalMoneyEarned;
  const copyIfPresent = (tag) => {
    if (info.player.child(tag) && main.player.child(tag)) {
      info.player.child(tag).children = main.player.child(tag).clone().children;
      info.player.child(tag).attrs = main.player.child(tag).attrs.map((a) => ({ ...a }));
    }
  };
  for (const tag of ["favoriteThing", "hair", "skin", "accessory", "facialHair", "shirt", "hairstyleColor", "pantsColor", "newEyeColor", "houseUpgradeLevel", "spouse"]) {
    copyIfPresent(tag);
  }
}

export { NPCS };
