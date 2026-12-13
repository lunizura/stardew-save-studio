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
  if (npc && npc.marriageCandidate) return status === "Dating" ? 10 : 8;
  return 10;
}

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
export function clampInt(v, min, max) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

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
  for (const skill of SKILLS) {
    const xp = s.xp?.[skill.key];
    if (xp !== undefined && xp < 0) warnings.push({ level: "error", message: `${skill.name} XP is negative.` });
    if (xp !== undefined && xp > XP_THRESHOLDS[MAX_LEVEL]) warnings.push({ level: "info", message: `${skill.name} XP exceeds level 10 threshold (harmless; level stays 10).` });
  }
  return warnings;
}
