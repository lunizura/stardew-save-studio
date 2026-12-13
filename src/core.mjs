// Pure game-math logic, shared by the browser app and node tests.

export const XP_THRESHOLDS = [0, 100, 380, 770, 1300, 2150, 3300, 4800, 6900, 10000, 15000];
export const MAX_LEVEL = 10;

export function levelFromXp(xp) {
  let level = 0;
  for (let i = 0; i < XP_THRESHOLDS.length; i++) {
    if (xp >= XP_THRESHOLDS[i]) level = i;
  }
  return Math.min(level, MAX_LEVEL);
}
export function xpForLevel(level) {
  return XP_THRESHOLDS[Math.max(0, Math.min(level, MAX_LEVEL))];
}
// Progress 0..1 toward next level (1 at max).
export function levelProgress(xp) {
  const level = levelFromXp(xp);
  if (level >= MAX_LEVEL) return 1;
  const cur = XP_THRESHOLDS[level], next = XP_THRESHOLDS[level + 1];
  return Math.max(0, Math.min(1, (xp - cur) / (next - cur)));
}

export const POINTS_PER_HEART = 250;
export function heartsFromPoints(points) {
  return Math.max(0, Math.floor(points / POINTS_PER_HEART));
}
export function pointsForHearts(hearts) { return hearts * POINTS_PER_HEART; }
export function maxHeartsFor(npc, status) {
  if (status === "Married" || status === "Roommate") return 14;
  if (npc && npc.marriageCandidate) return (status === "Dating" || status === "Engaged") ? 10 : 8;
  return 10;
}
// Hard point caps (wiki Friendship): points can drift 249 past the last
// full heart. Spouse/roommate 3749, dating/non-candidate 2749,
// pre-bouquet marriage candidate 2249.
export function maxPointsFor(npc, status) {
  return maxHeartsFor(npc, status) * POINTS_PER_HEART + (POINTS_PER_HEART - 1);
}
export const FRIENDSHIP_STATUSES = ["Friendly", "Dating", "Engaged", "Married", "Divorced", "Roommate"];

export const SKILLS = [
  { key: "farming", name: "Farming", xpIndex: 0, levelField: "farmingLevel" },
  { key: "fishing", name: "Fishing", xpIndex: 1, levelField: "fishingLevel" },
  { key: "foraging", name: "Foraging", xpIndex: 2, levelField: "foragingLevel" },
  { key: "mining", name: "Mining", xpIndex: 3, levelField: "miningLevel" },
  { key: "combat", name: "Combat", xpIndex: 4, levelField: "combatLevel" },
  { key: "luck", name: "Luck", xpIndex: 5, levelField: "luckLevel", hidden: true },
];

export const SEASONS = ["spring", "summer", "fall", "winter"];
export const WEATHERS = [
  { id: "Sun", name: "Sunny" }, { id: "Rain", name: "Rain" },
  { id: "Storm", name: "Storm" }, { id: "Wind", name: "Windy" },
  { id: "Snow", name: "Snow" }, { id: "Festival", name: "Festival" },
  { id: "Wedding", name: "Wedding" }, { id: "GreenRain", name: "Green Rain" },
];
export const FARM_TYPES = [
  "Standard", "Riverland", "Forest", "Hill-top", "Wilderness",
  "Four Corners", "Beach", "Meadowlands",
];

export function formatMoney(n) {
  return Number(n || 0).toLocaleString("en-US") + "g";
}
// Non-finite input returns `fallback` (callers pass the current value) —
// never `min`: NaN money must not become -999,999,999.
export function clampInt(v, min, max, fallback = null) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback === null ? min : fallback;
  return Math.max(min, Math.min(max, n));
}
export function clampFloat(v, min, max, fallback = null) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback === null ? min : fallback;
  return Math.max(min, Math.min(max, n));
}
export const INT32_MAX = 2147483647;

// Validation warnings for a plain-object snapshot of editable fields.
export function validateSave(s) {
  const warnings = [];
  if (s.money < 0) warnings.push({ level: "error", message: "Money is negative — the game may behave oddly." });
  if (s.money > 999999999) warnings.push({ level: "warn", message: "Money is above 999,999,999g, beyond what the HUD displays cleanly." });
  if (s.totalMoneyEarned < s.money) warnings.push({ level: "warn", message: "Total money earned is less than current money — achievement tracking may look inconsistent." });
  if (s.dayOfMonth < 1 || s.dayOfMonth > 28) warnings.push({ level: "error", message: "Day of month must be 1–28." });
  if (s.year < 1) warnings.push({ level: "error", message: "Year must be at least 1." });
  if (s.maxHealth < 1) warnings.push({ level: "error", message: "Max health must be at least 1." });
  if (s.maxStamina < 1) warnings.push({ level: "error", message: "Max energy must be at least 1." });
  if (s.health !== undefined && s.health > s.maxHealth) warnings.push({ level: "warn", message: `Health (${s.health}) exceeds max health (${s.maxHealth}).` });
  if (s.health !== undefined && s.health < 1) warnings.push({ level: "warn", message: "Health is below 1 — you may pass out on load." });
  if (s.stamina !== undefined && s.stamina > s.maxStamina) warnings.push({ level: "warn", message: `Energy (${Math.round(s.stamina)}) exceeds max energy (${s.maxStamina}).` });
  if (s.stamina !== undefined && s.stamina < 0) warnings.push({ level: "warn", message: "Energy is negative." });
  if (s.season !== undefined && !SEASONS.includes(s.season)) warnings.push({ level: "error", message: `Season "${s.season}" is not a valid season.` });
  if (s.money > INT32_MAX) warnings.push({ level: "error", message: "Money exceeds the game's 32-bit integer range." });
  for (const skill of SKILLS) {
    const xp = s.xp?.[skill.key];
    if (xp !== undefined && xp < 0) warnings.push({ level: "error", message: `${skill.name} XP is negative.` });
    if (xp !== undefined && xp > XP_THRESHOLDS[MAX_LEVEL]) warnings.push({ level: "info", message: `${skill.name} XP exceeds level 10 threshold (harmless; level stays 10).` });
  }
  return warnings;
}

// ---- save comparison (pure; snapshots built by save.mjs) ----
export function diffSnapshots(a, b) {
  const rows = [];
  const scalar = (label, va, vb) => { if (String(va) !== String(vb)) rows.push({ group: "Farmer & world", label, from: va, to: vb }); };
  scalar("Farmer name", a.farmerName, b.farmerName);
  scalar("Farm name", a.farmName, b.farmName);
  scalar("Date", `${a.season} ${a.dayOfMonth}, Year ${a.year}`, `${b.season} ${b.dayOfMonth}, Year ${b.year}`);
  scalar("Money (g)", a.money, b.money);
  scalar("Total money earned (g)", a.totalMoneyEarned, b.totalMoneyEarned);
  for (const s of SKILLS) {
    if (a.xp[s.key] !== b.xp[s.key]) rows.push({ group: "Skills", label: `${s.name} XP`, from: a.xp[s.key], to: b.xp[s.key] });
  }
  const setDiff = (group, label, sa, sb) => {
    for (const x of sb) if (!sa.has(x)) rows.push({ group, label: `${label} added`, from: "—", to: x });
    for (const x of sa) if (!sb.has(x)) rows.push({ group, label: `${label} removed`, from: x, to: "—" });
  };
  setDiff("Skills", "Profession ID", new Set(a.professions), new Set(b.professions));
  const mapDiff = (group, ma, mb, fmt = (v) => v) => {
    const keys = new Set([...Object.keys(ma), ...Object.keys(mb)]);
    for (const k of [...keys].sort()) {
      if (ma[k] === undefined) rows.push({ group, label: k, from: "—", to: fmt(mb[k]) });
      else if (mb[k] === undefined) rows.push({ group, label: k, from: fmt(ma[k]), to: "—" });
      else if (ma[k] !== mb[k]) rows.push({ group, label: k, from: fmt(ma[k]), to: fmt(mb[k]) });
    }
  };
  mapDiff("Relationships (points)", a.friendships, b.friendships);
  mapDiff("Inventory (total stack)", a.inventory, b.inventory);
  mapDiff("Collections", a.collections, b.collections);
  setDiff("Progress", "Achievement ID", new Set(a.achievements), new Set(b.achievements));
  setDiff("Progress", "Quest", new Set(a.quests), new Set(b.quests));
  if (a.bundlesComplete !== b.bundlesComplete) rows.push({ group: "Progress", label: "Bundles complete", from: a.bundlesComplete, to: b.bundlesComplete });
  if (a.animals !== b.animals) rows.push({ group: "Farm", label: "Animals", from: a.animals, to: b.animals });
  return rows;
}
