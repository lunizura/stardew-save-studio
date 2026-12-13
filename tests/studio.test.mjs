import { test } from "node:test";
import assert from "node:assert/strict";
import { parseXml, serializeXml, decodeEntities, encodeText } from "../src/xml.mjs";
import { levelFromXp, xpForLevel, levelProgress, heartsFromPoints, pointsForHearts, maxHeartsFor, validateSave, XP_THRESHOLDS } from "../src/core.mjs";
import { NPCS, ITEMS, PROFESSIONS, itemById, professionById } from "../src/data.mjs";
import { SaveEditor, mirrorToInfo } from "../src/save.mjs";
import { generateSampleSave, generateSampleInfo } from "../src/sample.mjs";

const sample = () => new SaveEditor(generateSampleSave(), "sample");

// ---------- XML round-trip ----------
test("round-trips the sample save byte-for-byte", () => {
  const xml = generateSampleSave();
  assert.equal(serializeXml(parseXml(xml)), xml);
});
test("preserves unknown/modded nodes and attributes", () => {
  const e = sample();
  e.money = 1;
  assert.match(e.serialize(), /<someModdedField example="preserve-me">unknown nodes survive export<\/someModdedField>/);
});
test("preserves xsi:nil empty slots", () => {
  assert.match(sample().serialize(), /<Item xsi:nil="true" \/>/);
});
test("preserves comments, CDATA, entities", () => {
  const xml = `<SaveGame><!-- hi --><player><name>A &amp; B &lt;3</name><x><![CDATA[a<b]]></x></player></SaveGame>`;
  assert.equal(serializeXml(parseXml(xml)), xml);
});
test("entity decode/encode", () => {
  assert.equal(decodeEntities("a &amp; &#65; &#x42;"), "a & A B");
  assert.equal(encodeText("a & <b>"), "a &amp; &lt;b&gt;");
});
test("rejects mismatched tags", () => assert.throws(() => parseXml("<a><b></a>"), /Mismatched/));
test("rejects unclosed elements", () => assert.throws(() => parseXml("<a><b>"), /Unclosed/));
test("rejects non-save root", () => assert.throws(() => new SaveEditor("<html></html>"), /Unexpected root/));
test("attribute order preserved", () => {
  const xml = `<SaveGame><player a="1" b="2" c="3"/></SaveGame>`;
  assert.equal(serializeXml(parseXml(xml)), xml); // exact, incl. self-closing style
});

// ---------- core math ----------
for (const [xp, lvl] of [[0,0],[99,0],[100,1],[379,1],[380,2],[1299,3],[1300,4],[14999,9],[15000,10],[99999,10]]) {
  test(`levelFromXp(${xp}) = ${lvl}`, () => assert.equal(levelFromXp(xp), lvl));
}
test("xpForLevel thresholds", () => {
  assert.deepEqual(XP_THRESHOLDS.map((_, i) => xpForLevel(i)), XP_THRESHOLDS);
});
test("levelProgress bounds", () => {
  assert.equal(levelProgress(0), 0);
  assert.equal(levelProgress(15000), 1);
  assert.ok(levelProgress(240) > 0.49 && levelProgress(240) < 0.51);
});
for (const [pts, hearts] of [[0,0],[249,0],[250,1],[1999,7],[2000,8],[3749,14]]) {
  test(`heartsFromPoints(${pts}) = ${hearts}`, () => assert.equal(heartsFromPoints(pts), hearts));
}
test("pointsForHearts", () => assert.equal(pointsForHearts(10), 2500));
test("maxHearts rules", () => {
  const abigail = NPCS.find((n) => n.name === "Abigail");
  const robin = NPCS.find((n) => n.name === "Robin");
  assert.equal(maxHeartsFor(abigail, "Friendly"), 8);
  assert.equal(maxHeartsFor(abigail, "Dating"), 10);
  assert.equal(maxHeartsFor(abigail, "Married"), 14);
  assert.equal(maxHeartsFor(robin, "Friendly"), 10);
});
test("validateSave flags negative money and bad day", () => {
  const w = validateSave({ money: -5, totalMoneyEarned: 0, dayOfMonth: 29, year: 1, maxHealth: 100, maxStamina: 270, xp: {} });
  assert.ok(w.some((x) => x.level === "error" && /Money/.test(x.message)));
  assert.ok(w.some((x) => /Day/.test(x.message)));
});

// ---------- data integrity ----------
test("34 NPCs, unique names", () => {
  assert.equal(NPCS.length, 34);
  assert.equal(new Set(NPCS.map((n) => n.name)).size, 34);
});
test("12 marriage candidates", () => assert.equal(NPCS.filter((n) => n.marriageCandidate).length, 12));
test("item catalog size and unique ids", () => {
  assert.ok(ITEMS.length >= 170);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
});
test("known item ids", () => {
  assert.equal(itemById("(O)388").name, "Wood");
  assert.equal(itemById("(O)709").name, "Hardwood");
  assert.equal(itemById("(O)74").name, "Prismatic Shard");
});
test("30 professions, ids 0-29", () => {
  assert.equal(PROFESSIONS.length, 30);
  assert.deepEqual(PROFESSIONS.map((p) => p.id).sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i));
});
test("profession branches consistent", () => {
  for (const p of PROFESSIONS.filter((p) => p.level === 10)) {
    const parent = professionById(p.parent);
    assert.equal(parent.level, 5);
    assert.equal(parent.skill, p.skill);
  }
  assert.equal(professionById(4).name, "Artisan");
  assert.equal(professionById(16).name, "Botanist");
});

// ---------- save model ----------
test("sample summary", () => {
  const s = sample().summary();
  assert.equal(s.farmerName, "Robin");
  assert.equal(s.farmName, "Studio");
  assert.equal(s.money, 45230);
  assert.equal(s.season, "fall");
  assert.equal(s.levels.farming, 7);
  assert.equal(s.levels.mining, 8);
});
test("farmer name updates both <name> occurrences", () => {
  const e = sample();
  e.farmerName = "Putu";
  assert.equal((e.serialize().match(/<name>Putu<\/name>/g) || []).length, 2);
});
test("money edit + diff", () => {
  const e = sample();
  e.money = 999999;
  assert.equal(e.money, 999999);
  assert.deepEqual(e.diffSummary(), [{ label: "Money (g)", from: "45230", to: "999999" }]);
});
test("diff collapses repeated edits", () => {
  const e = sample();
  e.money = 1; e.money = 2; e.money = 45230;
  assert.equal(e.diffSummary().length, 0);
});
test("daily luck clamps to [-0.1, 0.125]", () => {
  const e = sample();
  e.dailyLuck = 5; assert.equal(e.dailyLuck, 0.125);
  e.dailyLuck = -5; assert.equal(e.dailyLuck, -0.1);
});
test("setLevel sets XP threshold and level field", () => {
  const e = sample();
  e.setLevel("combat", 10);
  assert.equal(e.getXp("combat"), 15000);
  assert.match(e.serialize(), /<combatLevel>10<\/combatLevel>/);
});
test("setXp syncs level field down", () => {
  const e = sample();
  e.setXp("farming", 0);
  assert.equal(e.getLevel("farming"), 0);
  assert.match(e.serialize(), /<farmingLevel>0<\/farmingLevel>/);
});
test("profession replace keeps other skills and unknown ids", () => {
  const e = sample();
  e.setProfession("farming", 10, 4);
  assert.ok(e.professionIds().includes(4));
  assert.ok(e.professionIds().includes(1));
  e.setProfession("farming", 5, 0);
  assert.ok(e.professionIds().includes(0) && !e.professionIds().includes(1));
  e.setProfession("farming", 10, null);
  assert.ok(!e.professionIds().includes(4));
});
test("weather edit", () => {
  const e = sample();
  assert.equal(e.weatherTomorrow, "Rain");
  assert.equal(e.setWeatherTomorrow("Storm"), true);
  assert.equal(e.weatherTomorrow, "Storm");
});
test("legacy numeric weather left untouched", () => {
  const e = new SaveEditor(generateSampleSave().replaceAll("<weatherForTomorrow>Rain</weatherForTomorrow>", "<weatherForTomorrow>1</weatherForTomorrow>"));
  assert.equal(e.setWeatherTomorrow("Storm"), false);
  assert.equal(e.weatherTomorrow, "1");
});
test("date and farm edits clamp", () => {
  const e = sample();
  e.dayOfMonth = 99; assert.equal(e.dayOfMonth, 28);
  e.year = 0; assert.equal(e.year, 1);
  e.whichFarm = 99; assert.equal(e.whichFarm, 7);
});
test("friendship read/edit/create", () => {
  const e = sample();
  assert.equal(e.friendshipEntries().find((f) => f.name === "Leah").status, "Dating");
  e.setFriendshipPoints("Abigail", 2000);
  assert.equal(e.friendshipEntries().find((f) => f.name === "Abigail").points, 2000);
  e.setFriendshipPoints("Wizard", 1000);
  assert.equal(e.friendshipEntries().find((f) => f.name === "Wizard").points, 1000);
  e.setFriendshipPoints("Abigail", 99999);
  assert.equal(e.friendshipEntries().find((f) => f.name === "Abigail").points, 2249); // pre-bouquet candidate cap
});
test("inventory read", () => {
  const slots = sample().inventory();
  assert.equal(slots.length, 24);
  assert.equal(slots[0].name, "Parsnip");
  assert.equal(slots[0].quality, 2);
  assert.equal(slots[6].empty, true);
});
test("stack edit writes both Stack and stack", () => {
  const e = sample();
  e.setItemStack(1, 999);
  assert.match(e.serialize(), /<Stack>999<\/Stack><stack>999<\/stack>/);
});
test("quality edit rejects 3", () => {
  const e = sample();
  e.setItemQuality(0, 3);
  assert.equal(e.inventory()[0].quality, 0);
  e.setItemQuality(0, 4);
  assert.equal(e.inventory()[0].quality, 4);
});
test("remove item leaves nil slot, count stable", () => {
  const e = sample();
  e.removeItem(0);
  assert.equal(e.inventory().length, 24);
  assert.equal(e.inventory()[0].empty, true);
});
test("add item fills first empty slot by cloning", () => {
  const e = sample();
  const idx = e.addItem("(O)74", 5, 0);
  assert.equal(idx, 6);
  const slot = e.inventory()[6];
  assert.equal(slot.name, "Prismatic Shard");
  assert.equal(slot.stack, 5);
  assert.equal(slot.itemId, "74");
});
test("add unknown item throws", () => assert.throws(() => sample().addItem("(O)99999"), /Unknown item/));
test("quests viewer", () => {
  const q = sample().quests();
  assert.equal(q.length, 2);
  assert.equal(q[0].title, "Jodi's Request");
  assert.equal(q[0].moneyReward, 350);
});
test("bundles viewer", () => {
  const b = sample().bundles();
  assert.equal(b.entries.length, 30);
  assert.equal(b.entries.filter((x) => x.complete).length, 11);
  assert.deepEqual(b.areasComplete, [true, true, false, false, false, false]);
});
test("animals and pets", () => {
  const e = sample();
  assert.equal(e.animals().length, 3);
  assert.equal(e.pets()[0].name, "Biscuit");
  e.setAnimalFriendship("Mochi", 1000);
  assert.equal(e.animals().find((a) => a.name === "Mochi").friendship, 1000);
});
test("achievements read", () => assert.deepEqual(sample().achievementIds(), [24, 27, 34]));
test("undo/redo", () => {
  const e = sample();
  e.checkpoint(); e.money = 1;
  e.checkpoint(); e.money = 2;
  assert.equal(e.undo(), true); assert.equal(e.money, 1);
  assert.equal(e.undo(), true); assert.equal(e.money, 45230);
  assert.equal(e.redo(), true); assert.equal(e.money, 1);
  assert.equal(e.diffSummary().length, 1);
});
test("export re-parses after many edits", () => {
  const e = sample();
  e.farmerName = "Putu"; e.money = 123456; e.setLevel("fishing", 10);
  e.setProfession("fishing", 10, 8); e.addItem("(O)268", 50, 4);
  e.setFriendshipPoints("Abigail", 2500); e.season = "winter"; e.dayOfMonth = 28;
  const again = new SaveEditor(e.serialize());
  assert.equal(again.farmerName, "Putu");
  assert.equal(again.getLevel("fishing"), 10);
  assert.ok(again.professionIds().includes(8));
  assert.equal(again.season, "winter");
});
test("SaveGameInfo kind + mirror", () => {
  const main = sample();
  const info = new SaveEditor(generateSampleInfo(), "SaveGameInfo");
  assert.equal(info.kind, "info");
  main.farmerName = "Putu"; main.money = 777;
  mirrorToInfo(main, info);
  assert.equal(info.farmerName, "Putu");
  assert.equal(info.money, 777);
});
test("validate() on sample is clean", () => {
  assert.deepEqual(sample().validate().filter((w) => w.level === "error"), []);
});
test("sample generator deterministic", () => {
  assert.equal(generateSampleSave(), generateSampleSave());
});
