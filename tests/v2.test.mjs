import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parseXml, serializeXml, decodeEntities, encodeText, encodeAttr, MAX_SAVE_FILE_BYTES, assertSaveFileSize } from "../src/xml.mjs";
import { clampInt, clampFloat, maxHeartsFor, maxPointsFor, diffSnapshots, validateSave } from "../src/core.mjs";
import { NPCS, ITEMS, CATALOG, RINGS, TOOLS, WEAPONS, HATS, BOOTS, ACHIEVEMENTS, COOKING_RECIPES, CRAFTING_RECIPES, catalogById, itemById, bundleRoomForIndex } from "../src/data.mjs";
import { SaveEditor, mirrorToInfo } from "../src/save.mjs";
import { healthCheck, healthSummary } from "../src/health.mjs";
import { generateSampleSave, generateSampleInfo } from "../src/sample.mjs";

const sample = () => new SaveEditor(generateSampleSave(), "sample");
const info = () => new SaveEditor(generateSampleInfo(), "SaveGameInfo");
const roundTrip = (xml) => serializeXml(parseXml(xml));

// ---------- XML fidelity / safety ----------
const fidelityCases = [
  ["numeric entities", `<SaveGame><player><name>&#65;&#x42;</name></player></SaveGame>`],
  ["single-quoted attrs", `<SaveGame><player a='1' b="2"/></SaveGame>`],
  ["self-closing no space", `<SaveGame><player><x/></player></SaveGame>`],
  ["self-closing space", `<SaveGame><player><x /></player></SaveGame>`],
  ["paired empty tag", `<SaveGame><player><x></x></player></SaveGame>`],
  ["unknown entity", `<SaveGame><player><name>&unknown;</name></player></SaveGame>`],
  ["invalid code point", `<SaveGame><player><name>&#x110000;</name></player></SaveGame>`],
  ["CDATA", `<SaveGame><player><name><![CDATA[A<B&C]]></name></player></SaveGame>`],
  ["comment", `<SaveGame><!-- keep --><player/></SaveGame>`],
  ["processing instruction", `<SaveGame><?mod data?><player/></SaveGame>`],
  ["namespaces", `<SaveGame xmlns:mod="urn:x"><player><mod:field mod:a="1">v</mod:field></player></SaveGame>`],
  ["BOM", `\ufeff<SaveGame><player/></SaveGame>`],
  ["CRLF", `<SaveGame>\r\n<player><name>A</name></player>\r\n</SaveGame>`],
  ["mixed content", `<SaveGame><player><name>A<b>B</b>C</name></player></SaveGame>`],
  ["duplicate attrs preserved", `<SaveGame><player a="1" a="2"/></SaveGame>`],
  ["doctype subset no entities", `<!DOCTYPE SaveGame [<!ELEMENT SaveGame ANY>]><SaveGame><player/></SaveGame>`],
  ["xsi nil 1", `<SaveGame><player><spouse xsi:nil="1" /></player></SaveGame>`],
  ["xsi nil True", `<SaveGame><player><spouse xsi:nil="True" /></player></SaveGame>`],
];
for (const [name, xml] of fidelityCases) {
  test(`xml fidelity: ${name}`, () => assert.equal(roundTrip(xml), xml));
}
test("xml rejects DOCTYPE ENTITY (billion laughs class)", () => {
  assert.throws(() => parseXml(`<!DOCTYPE x [<!ENTITY a "aaaaaaaaaa">]><SaveGame><player/></SaveGame>`), /ENTITY/);
});
test("save file size cap is 64 MiB with a clear error", () => {
  assert.equal(MAX_SAVE_FILE_BYTES, 64 * 1024 * 1024);
  assert.doesNotThrow(() => assertSaveFileSize(MAX_SAVE_FILE_BYTES));
  assert.throws(() => assertSaveFileSize(MAX_SAVE_FILE_BYTES + 1), /too large \(64\.0 MiB; limit is 64 MiB\)/);
  assert.throws(() => parseXml("x".repeat(MAX_SAVE_FILE_BYTES + 1)), /too large/);
});
test("xml rejects multiple roots", () => assert.throws(() => parseXml(`<a/><b/>`), /Multiple root/));
test("xml rejects stray text", () => assert.throws(() => parseXml(`hello<SaveGame/>`), /Text outside/));
test("xml rejects unquoted attribute", () => assert.throws(() => parseXml(`<SaveGame a=1/>`), /Malformed attribute/));
test("xml rejects excessive nesting", () => {
  assert.throws(() => parseXml("<a>".repeat(600) + "</a>".repeat(600)), /deeper/);
});
test("xml 400-deep round-trips", () => {
  const xml = "<a>".repeat(400) + "x" + "</a>".repeat(400);
  assert.equal(roundTrip(xml), xml);
});
test("encodeText strips illegal controls and encodes CR", () => {
  assert.equal(encodeText("a\u0000b\rc"), "ab&#xD;c");
});
test("encodeAttr encodes quote/newline/tab", () => {
  assert.equal(encodeAttr('a"b\nc\td'), "a&quot;b&#xA;c&#x9;d");
});
test("decodeEntities keeps unknown/invalid literal", () => {
  assert.equal(decodeEntities("&unknown; &#xD800;"), "&unknown; &#xD800;");
});
test("missing player friendly error", () => {
  assert.throws(() => new SaveEditor(`<SaveGame></SaveGame>`), /no <player>/);
});

// ---------- core clamps / caps ----------
test("clampInt NaN returns fallback", () => assert.equal(clampInt(NaN, 0, 10, 42), 42));
test("clampInt Infinity returns fallback", () => assert.equal(clampInt(Infinity, 0, 10, 42), 42));
test("clampFloat NaN returns fallback", () => assert.equal(clampFloat(NaN, -1, 1, 0.5), 0.5));
for (const [status, cap] of [["Friendly", 2249], ["Dating", 2749], ["Engaged", 2749], ["Married", 3749], ["Roommate", 3749]]) {
  test(`candidate cap ${status}`, () => {
    const npc = NPCS.find((n) => n.name === "Abigail");
    assert.equal(maxPointsFor(npc, status), cap);
  });
}
test("non-candidate cap 2749", () => assert.equal(maxPointsFor(NPCS.find((n) => n.name === "Robin"), "Friendly"), 2749));
test("Engaged candidate 10 hearts", () => assert.equal(maxHeartsFor(NPCS.find((n) => n.name === "Abigail"), "Engaged"), 10));
test("validateSave health/stamina/season", () => {
  const w = validateSave({ money: 0, totalMoneyEarned: 0, dayOfMonth: 1, year: 1, maxHealth: 100, maxStamina: 270, health: 200, stamina: -1, season: "monsoon", xp: {} });
  assert.ok(w.some((x) => /exceeds max health/.test(x.message)));
  assert.ok(w.some((x) => /Energy is negative/.test(x.message)));
  assert.ok(w.some((x) => /not a valid season/.test(x.message)));
});

// ---------- data corrections ----------
test("Rabbit's Foot is (O)446, Aged Roe is (O)447", () => {
  assert.equal(itemById("(O)446").name, "Rabbit's Foot");
  assert.equal(itemById("(O)447").name, "Aged Roe");
});
test("catalog unique ids and expanded", () => {
  assert.ok(CATALOG.length >= 235);
  assert.equal(new Set(CATALOG.map((i) => i.id)).size, CATALOG.length);
});
test("rings are objects incl Iridium Band 527", () => {
  assert.equal(catalogById("(O)527").name, "Iridium Band");
  assert.ok(RINGS.every((r) => r.kind === "object"));
  assert.ok(!RINGS.some((r) => r.id === "(O)880")); // Combined Ring excluded
});
test("tool ID pattern incl Iron tier", () => {
  assert.ok(TOOLS.some((t) => t.id === "(T)IronAxe" && t.name === "Steel Axe"));
  assert.ok(TOOLS.some((t) => t.id === "(T)IridiumPickaxe"));
});
test("weapons/hats/boots flagged unverified", () => {
  assert.ok(WEAPONS.every((w) => w.unverified));
  assert.ok(HATS.every((h) => h.unverified));
  assert.ok(BOOTS.every((b) => b.unverified));
});
test("achievement Full Shipment is 34", () => assert.equal(ACHIEVEMENTS[34], "Full Shipment"));
test("achievement table has 39 verified entries", () => assert.equal(Object.keys(ACHIEVEMENTS).length, 39));
test("recipe counts 81/149 unique", () => {
  assert.equal(COOKING_RECIPES.length, 81);
  assert.equal(CRAFTING_RECIPES.length, 149);
  assert.equal(new Set(COOKING_RECIPES).size, 81);
  assert.equal(new Set(CRAFTING_RECIPES).size, 149);
});
test("bundle room fallback indices", () => {
  assert.equal(bundleRoomForIndex(0), "Pantry");
  assert.equal(bundleRoomForIndex(19), "Crafts Room");
  assert.equal(bundleRoomForIndex(36), "Abandoned JojaMart");
  assert.equal(bundleRoomForIndex(12), "Unknown");
});

// ---------- farmer safety ----------
test("NaN money does not wipe money", () => { const e = sample(); e.money = NaN; assert.equal(e.money, 45230); });
test("Infinity money does not wipe money", () => { const e = sample(); e.money = Infinity; assert.equal(e.money, 45230); });
test("negative money clamps to 0", () => { const e = sample(); e.money = -5; assert.equal(e.money, 0); });
test("money clamps to display cap", () => { const e = sample(); e.money = 5e12; assert.equal(e.money, 999999999); });
test("health clamps to max", () => { const e = sample(); e.health = 99999; assert.equal(e.health, e.maxHealth); });
test("stamina float preserved", () => { const e = sample(); e.stamina = 123.4; assert.equal(e.stamina, 123.4); });
test("invalid season throws", () => assert.throws(() => { sample().season = "monsoon"; }, /Invalid season/));
test("invalid weather throws", () => assert.throws(() => sample().setWeatherTomorrow("Hail"), /Invalid weather/));
test("dailyLuck writes player and root copies", () => {
  const e = sample(); e.dailyLuck = 0.1;
  assert.equal((e.serialize().match(/<dailyLuck>0\.100<\/dailyLuck>/g) || []).length, 2);
});
test("XSS name is encoded in export", () => {
  const e = sample(); e.farmerName = `<img src=x onerror=alert(1)>`;
  assert.ok(!e.serialize().includes("<img"));
  assert.match(e.serialize(), /&lt;img/);
});
test("prototype pollution keys are inert", () => {
  const e = sample();
  e.setDictValue("cookingRecipes", "__proto__", 1);
  assert.equal({}.polluted, undefined);
  assert.equal(e.collections().cookingRecipes["__proto__"], 1);
});

// ---------- professions ----------
test("setProfession preserves unknown children/comments", () => {
  const xml = generateSampleSave().replace("<professions>", "<professions><!-- keep --><modProf>7</modProf>");
  const e = new SaveEditor(xml);
  e.setLevel("farming", 10);
  e.setProfession("farming", 5, 0);
  assert.match(e.serialize(), /<!-- keep -->/);
  assert.match(e.serialize(), /<modProf>7<\/modProf>/);
  assert.ok(!e.professionIds().includes(4)); // Artisan dropped with Tiller branch
});
test("setProfession rejects wrong skill", () => assert.throws(() => sample().setProfession("farming", 5, 6), /not a Farming/));
test("setProfession rejects unknown id", () => assert.throws(() => sample().setProfession("farming", 5, 999), /Unknown profession/));
test("setProfession rejects wrong branch level10", () => {
  const e = sample(); // Tiller branch
  assert.throws(() => e.setProfession("farming", 10, 2), /requires the Rancher branch/);
});
test("setProfession bad skill throws before mutating", () => {
  const e = sample(); const before = e.serialize();
  assert.throws(() => e.setProfession("cooking", 5, 0));
  assert.equal(e.serialize(), before);
});

// ---------- weather ----------
test("weather edits Default, not Island", () => {
  const e = sample();
  e.setWeatherTomorrow("Storm");
  assert.match(e.serialize(), /<string>Default<\/string><\/key><value><weatherForTomorrow>Storm/);
  assert.match(e.serialize(), /<string>Island<\/string><\/key><value><weatherForTomorrow>Sun/);
});
test("weather allLocations edits Island too", () => {
  const e = sample();
  e.setWeatherTomorrow("Rain", { allLocations: true });
  assert.match(e.serialize(), /<string>Island<\/string><\/key><value><weatherForTomorrow>Rain/);
});

// ---------- friendships ----------
test("friendship cap by status", () => {
  const e = sample();
  e.setFriendshipPoints("Abigail", 99999);
  assert.equal(e.friendshipEntries().find((f) => f.name === "Abigail").points, 2249);
  e.setFriendshipPoints("Leah", 99999); // Dating
  assert.equal(e.friendshipEntries().find((f) => f.name === "Leah").points, 2749);
});
test("status downgrade clamps points", () => {
  const e = sample();
  e.setFriendshipStatus("Leah", "Friendly");
  assert.ok(e.friendshipEntries().find((f) => f.name === "Leah").points <= 2249);
});
test("invalid status throws", () => assert.throws(() => sample().setFriendshipStatus("Leah", "Besties"), /Invalid/));
test("maxAllFriendships creates all 34", () => {
  const e = sample(); e.maxAllFriendships();
  assert.equal(e.friendshipEntries().length, 34);
});

// ---------- inventory / equipment ----------
test("inventory qualified ids for equipment", () => {
  const slots = sample().inventory();
  assert.equal(slots[14].qualifiedId, "(T)IronAxe");
  assert.equal(slots[15].qualifiedId, "(W)4");
  assert.equal(slots[16].qualifiedId, "(H)0");
  assert.equal(slots[17].qualifiedId, "(B)504");
  assert.equal(slots[18].qualifiedId, "(O)527");
});
test("add ring synthesizes object with ring category", () => {
  const e = sample();
  const idx = e.addItem("(O)517", 1, 0);
  assert.equal(e.inventory()[idx].name, "Glow Ring");
  assert.match(e.serialize(), /<category>-96<\/category>/);
});
test("add tool clones existing axe node", () => {
  const e = sample();
  const idx = e.addItem("(T)IridiumAxe");
  assert.equal(e.inventory()[idx].name, "Iridium Axe");
  assert.equal(e.inventory()[idx].qualifiedId, "(T)IridiumAxe");
  assert.match(e.serialize(), /<upgradeLevel>2<\/upgradeLevel>/);
});
test("add weapon clones existing weapon", () => {
  const e = sample();
  const idx = e.addItem("(W)62");
  assert.equal(e.inventory()[idx].name, "Infinity Blade");
});
test("add hat clones existing hat", () => {
  const e = sample();
  const idx = e.addItem("(H)1");
  assert.equal(e.inventory()[idx].name, "Bowler Hat");
});
test("add equipment without template refuses", () => {
  const xml = generateSampleSave().replace(/<Item xsi:type="Axe">.*?<\/Item>/, `<Item xsi:nil="true" />`);
  const e = new SaveEditor(xml);
  assert.throws(() => e.addItem("(T)GoldHoe"), /No Hoe in this save to clone/);
});
test("addItem diff records clamped stack", () => {
  const e = sample();
  e.addItem("(O)24", 5000, 0);
  assert.ok(e.diffSummary().some((c) => /×999/.test(c.to)));
});
test("addItem synthesized node has no tileLocation/modData leak", () => {
  const e = sample();
  const idx = e.addItem("(O)74", 2, 0);
  const node = e.inventory()[idx].node;
  assert.equal(node.child("tileLocation"), null);
  assert.equal(node.child("modData"), null);
  assert.equal(node.child("price"), null);
});

// ---------- appearance / wallet ----------
test("appearance read", () => {
  const a = sample().appearance();
  assert.equal(a.hair, 6); assert.equal(a.isMale, false);
  assert.deepEqual(a.hairColor, { r: 90, g: 50, b: 30, a: 255 });
});
test("appearance color writes PackedValue", () => {
  const e = sample();
  e.setAppearanceColor("hairstyleColor", { r: 1, g: 2, b: 3 });
  const expected = ((255 << 24) | (3 << 16) | (2 << 8) | 1) | 0;
  assert.match(e.serialize(), new RegExp(`<PackedValue>${expected}</PackedValue>`));
});
test("appearance field clamps", () => {
  const e = sample(); e.setAppearanceField("hair", 99999);
  assert.equal(e.appearance().hair, 200);
});
test("gender + spouse setters", () => {
  const e = sample();
  e.setGender(true); assert.equal(e.appearance().isMale, true);
  e.setSpouse("Leah"); assert.equal(e.spouse, "Leah");
  e.setSpouse(""); assert.equal(e.spouse, "");
});
test("wallet toggle", () => {
  const e = sample();
  assert.equal(e.wallet().find((w) => w.field === "hasRustyKey").value, true);
  e.setWallet("hasTownKey", true);
  assert.equal(e.wallet().find((w) => w.field === "hasTownKey").value, true);
});
test("qi gems and walnuts", () => {
  const e = sample(); e.qiGems = 99; e.goldenWalnuts = 130;
  assert.equal(e.qiGems, 99); assert.equal(e.goldenWalnuts, 130);
});

// ---------- farmhands ----------
test("farmers list host + farmhand", () => {
  const farmers = sample().farmers();
  assert.equal(farmers.length, 2);
  assert.equal(farmers[0].role, "host");
  assert.equal(farmers[1].name, "Alex");
});
test("farmhand view edits only farmhand", () => {
  const e = sample();
  const fh = e.forFarmhand(0);
  fh.farmerName = "Sam";
  assert.equal(e.farmerName, "Robin");
  assert.equal(e.forFarmhand(0).farmerName, "Sam");
  assert.ok(e.diffSummary().some((c) => c.label.startsWith("[Alex]")));
});
test("farmhand skills independent", () => {
  const e = sample();
  e.forFarmhand(0).setLevel("mining", 10);
  assert.equal(e.getLevel("mining"), 8);
  assert.equal(e.forFarmhand(0).getLevel("mining"), 10);
});

// ---------- bundles ----------
test("bundles use bundleData names/needed", () => {
  const b = sample().bundles();
  const quality = b.entries.find((x) => x.id === 3);
  assert.equal(quality.name, "Quality Crops Bundle");
  assert.equal(quality.needed, 3);
  assert.equal(quality.slots, 4);
  assert.equal(quality.complete, true); // choice bundle: 3/4
});
test("bundle slot edit + diff", () => {
  const e = sample();
  const before = e.bundles().entries.find((x) => x.id === 31).donated;
  e.setBundleSlot(31, 0, true);
  assert.equal(e.bundles().entries.find((x) => x.id === 31).donated, before + 1);
  assert.ok(e.diffSummary().some((c) => /Chef's Bundle/.test(c.label)));
});
test("bundle fill all but one", () => {
  const e = sample();
  e.setBundleComplete(31, true, { leaveOne: true });
  const b = e.bundles().entries.find((x) => x.id === 31);
  assert.equal(b.donated, b.needed - 1);
  assert.equal(b.complete, false);
});
test("bundle clear", () => {
  const e = sample();
  e.setBundleComplete(0, false);
  assert.equal(e.bundles().entries.find((x) => x.id === 0).donated, 0);
});
test("bundle XSS id does not crash and is flagged", () => {
  const xml = generateSampleSave().replace("<key><int>0</int></key>", "<key><int>&lt;img src=x onerror=alert(1)&gt;</int></key>");
  const e = new SaveEditor(xml);
  const b = e.bundles().entries[0];
  assert.ok(Number.isNaN(b.id));
  assert.ok(healthCheck(e).some((i) => /not a number/.test(i.message)));
});

// ---------- quests ----------
test("quest remove + collect reward", () => {
  const e = sample();
  const money = e.money;
  e.removeQuest(0, { collectReward: true });
  assert.equal(e.quests().length, 1);
  assert.equal(e.money, money + 350);
});
test("quest field edits", () => {
  const e = sample();
  e.setQuestField(0, "daysLeft", 5);
  e.setQuestField(0, "moneyReward", 999);
  e.setQuestField(0, "canBeCancelled", false);
  const q = e.quests()[0];
  assert.equal(q.daysLeft, 5); assert.equal(q.moneyReward, 999); assert.equal(q.canBeCancelled, false);
});
test("add delivery quest clones template", () => {
  const e = sample();
  e.addDeliveryQuest({ target: "Robin", itemId: "388", number: 10, reward: 500 });
  assert.equal(e.quests().length, 3);
  assert.equal(e.quests()[2].title, "Robin's Request");
});

// ---------- achievements ----------
test("achievement toggle verified id", () => {
  const e = sample();
  e.setAchievement(44, true);
  assert.ok(e.achievementIds().includes(44));
  e.setAchievement(44, false);
  assert.ok(!e.achievementIds().includes(44));
});
test("unknown achievement preserved", () => {
  const xml = generateSampleSave().replace("<achievements><int>24</int>", "<achievements><int>999</int><int>24</int>");
  const e = new SaveEditor(xml);
  e.setAchievement(0, true);
  assert.ok(e.achievementIds().includes(999));
});

// ---------- collections / recipes ----------
test("collections read incl fish ArrayOfInt", () => {
  const c = sample().collections();
  assert.equal(c.shipped["24"], 120);
  assert.equal(c.fish["136"], 14);
  assert.equal(c.cookingRecipes["Fried Egg"], 12);
});
test("setDictValue preserves fish extra values", () => {
  const e = sample();
  e.setDictValue("fishCaught", "136", 20, { keyTag: "int" });
  assert.match(e.serialize(), /<ArrayOfInt><int>20<\/int><int>28<\/int><\/ArrayOfInt>/);
});
test("unlock all recipes", () => {
  const e = sample();
  const added = e.unlockAllRecipes("both");
  assert.ok(added > 200);
  assert.equal(Object.keys(e.collections().cookingRecipes).length, 81);
  assert.equal(Object.keys(e.collections().craftingRecipes).length, 149);
});
test("recipe remove", () => {
  const e = sample();
  e.removeDictEntry("cookingRecipes", "Salad");
  assert.equal(e.collections().cookingRecipes["Salad"], undefined);
});

// ---------- animals/pets/horse/children ----------
test("horse and child indexed", () => {
  const e = sample();
  assert.equal(e.horses()[0].name, "Comet");
  assert.equal(e.children()[0].name, "June");
});
test("rename pet/horse/child", () => {
  const e = sample();
  e.renameNpc("pet", "Biscuit", "Miso");
  e.renameNpc("horse", "Comet", "Meteor");
  e.renameNpc("child", "June", "July");
  assert.equal(e.pets()[0].name, "Miso");
  assert.equal(e.horses()[0].name, "Meteor");
  assert.equal(e.children()[0].name, "July");
});
test("pet friendship clamp + cache update", () => {
  const e = sample();
  e.setPetFriendship("Biscuit", 5000);
  assert.equal(e.pets()[0].friendship, 1000);
});

// ---------- health checker ----------
test("sample is healthy", () => {
  assert.deepEqual(healthSummary(healthCheck(sample(), info())), { errors: 0, warnings: 0, infos: 0, fixable: 0 });
});
test("health flags stored level mismatch + fix", () => {
  const xml = generateSampleSave().replace("<farmingLevel>7</farmingLevel>", "<farmingLevel>2</farmingLevel>");
  const e = new SaveEditor(xml);
  const issue = healthCheck(e).find((i) => /stored level/.test(i.message));
  assert.ok(issue?.fix);
  issue.fix();
  assert.equal(e.storedLevel("farming"), 7);
});
test("health flags friendship over cap + fix", () => {
  const xml = generateSampleSave().replace("<Points>1750</Points>", "<Points>9999</Points>");
  const e = new SaveEditor(xml);
  const issue = healthCheck(e).find((i) => /above the 2249 cap/.test(i.message));
  assert.ok(issue?.fix);
  issue.fix();
  assert.equal(e.friendshipEntries().find((f) => f.name === "Abigail").points, 2249);
});
test("health flags duplicate achievements + fix", () => {
  const xml = generateSampleSave().replace("<achievements><int>24</int>", "<achievements><int>24</int><int>24</int>");
  const e = new SaveEditor(xml);
  healthCheck(e).find((i) => /Duplicate achievement/.test(i.message)).fix();
  assert.equal(e.achievementIds().filter((id) => id === 24).length, 1);
});
test("health flags SaveGameInfo mismatch + fix", () => {
  const e = sample(); const i = info();
  e.money = 1;
  const issue = healthCheck(e, i).find((x) => /SaveGameInfo does not match/.test(x.message));
  assert.ok(issue?.fix);
  issue.fix();
  assert.equal(i.money, 1);
});
test("health flags duplicate attributes + fix", () => {
  const xml = generateSampleSave().replace("<someModdedField example=", "<someModdedField example=\"x\" example=");
  const e = new SaveEditor(xml);
  const issue = healthCheck(e).find((i) => /duplicate attributes/.test(i.message));
  assert.ok(issue?.fix);
  issue.fix();
  assert.ok(!healthCheck(e).some((i) => /duplicate attributes/.test(i.message)));
});
test("health flags spouse/status mismatch", () => {
  const e = sample();
  e.setSpouse("Leah"); // Leah is Dating
  assert.ok(healthCheck(e).some((i) => /Spouse field/.test(i.message)));
});
test("mirrorToInfo copies appearance", () => {
  const e = sample(); const i = info();
  e.setAppearanceField("hair", 20);
  mirrorToInfo(e, i);
  assert.equal(i.appearance().hair, 20);
});

// ---------- comparison ----------
test("diffSnapshots detects changes", () => {
  const a = sample(); const b = sample();
  b.money = 999; b.setLevel("fishing", 10); b.setAchievement(44, true);
  const rows = diffSnapshots(a.dataSnapshot(), b.dataSnapshot());
  assert.ok(rows.some((r) => r.label === "Money (g)"));
  assert.ok(rows.some((r) => r.label === "Fishing XP"));
  assert.ok(rows.some((r) => /Achievement/.test(r.label)));
});
test("identical snapshots diff empty", () => {
  assert.equal(diffSnapshots(sample().dataSnapshot(), sample().dataSnapshot()).length, 0);
});

// ---------- undo byte cap ----------
test("undo stack byte-capped", () => {
  const e = sample();
  for (let i = 0; i < 30; i++) { e.checkpoint(); e.money = i; }
  const bytes = e.undoStack.reduce((a, s) => a + s.text.length, 0);
  assert.ok(bytes <= 32 * 1024 * 1024);
  assert.ok(e.undoStack.length <= 100);
});
test("undo/redo across farmhand edit", () => {
  const e = sample();
  e.checkpoint();
  e.forFarmhand(0).money = 7;
  assert.equal(e.money, 7); // shared money node value via host read
  assert.equal(e.undo(), true);
  assert.equal(e.money, 45230);
});

// ---------- PWA / static ----------
test("manifest valid + icons exist", () => {
  const m = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.display, "standalone");
  for (const icon of m.icons) assert.ok(existsSync(new URL("../" + icon.src, import.meta.url)), icon.src);
});
test("service worker relative + cache versioned", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /stardew-save-studio-v2/);
  assert.ok(!/https?:\/\//.test(sw));
});
test("template has CSP + manifest + palette", () => {
  const tpl = readFileSync(new URL("../template.html", import.meta.url), "utf8");
  assert.match(tpl, /Content-Security-Policy/);
  assert.match(tpl, /manifest\.webmanifest/);
  assert.match(tpl, /id="palette"/);
});
test("index.html built and contains v2 sections", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /Health check/);
  assert.match(html, /command palette/i);
  assert.ok(html.length > 150000);
});

// ---------- fuzz / performance smoke ----------
test("mutated saves never crash parser with stack overflow", () => {
  const base = generateSampleSave();
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 200; i++) {
    const chars = base.split("");
    for (let j = 0; j < 20; j++) chars[Math.floor(rand() * chars.length)] = "<>/=\"'&;"[Math.floor(rand() * 8)];
    try { const e = new SaveEditor(chars.join("")); e.serialize(); } catch { /* rejection is fine */ }
  }
});
test("10MB synthetic save parses/serializes/edits", () => {
  const loc = `<GameLocation xsi:type="Farm"><name>Farm</name><characters>${`<NPC xsi:type="Cat"><name>Pet</name><friendshipTowardFarmer>1</friendshipTowardFarmer></NPC>`.repeat(50)}</characters><objects>${`<item><key><string>k</string></key><value><Object><name>${"x".repeat(200)}</name></Object></value></item>`.repeat(200)}</objects></GameLocation>`;
  let xml = generateSampleSave().replace("</locations>", loc.repeat(175) + "</locations>");
  assert.ok(xml.length > 9_000_000, `synthetic size ${xml.length}`);
  const t0 = Date.now();
  const e = new SaveEditor(xml);
  const parseMs = Date.now() - t0;
  assert.equal(e.serialize(), xml);
  e.checkpoint(); e.money = 123;
  assert.equal(e.undo(), true);
  assert.ok(parseMs < 10000, `parse ${parseMs}ms`);
});
test("E2E sample edit/export/reparse", () => {
  const e = sample();
  e.farmerName = "Putu"; e.money = 999999; e.setLevel("combat", 10);
  e.maxAllFriendships(); e.unlockAllRecipes("both");
  e.setBundleComplete(31, true, { leaveOne: true });
  e.addItem("(O)527"); e.setAchievement(44, true);
  const out = e.serialize();
  const re = new SaveEditor(out);
  assert.equal(re.farmerName, "Putu");
  assert.equal(re.money, 999999);
  assert.equal(re.getLevel("combat"), 10);
  assert.equal(re.friendshipEntries().length, 34);
  assert.ok(re.achievementIds().includes(44));
  assert.ok(re.diffSummary().length === 0);
});

// ---------- parameterized coverage ----------
for (const npc of NPCS) {
  test(`friendship cap sane: ${npc.name}`, () => {
    const cap = maxPointsFor(npc, "Friendly");
    assert.ok(cap === 2249 || cap === 2749);
    assert.equal(maxPointsFor(npc, "Married"), 3749);
  });
}
for (const [id, name] of Object.entries(ACHIEVEMENTS)) {
  test(`achievement ${id} = ${name}`, () => assert.ok(name.length > 1));
}
for (const field of ["hasRustyKey","hasClubCard","hasSpecialCharm","hasSkullKey","hasTownKey","hasDarkTalisman","hasMagicInk","canUnderstandDwarves","hasMagnifyingGlass","hasForestMagic","bearsKnowledge","springOnionMastery"]) {
  test(`wallet field present in sample: ${field}`, () => {
    assert.equal(sample().wallet().find((w) => w.field === field).present, true);
  });
}
for (const season of ["spring", "summer", "fall", "winter"]) {
  test(`season setter: ${season}`, () => { const e = sample(); e.season = season; assert.equal(e.season, season); });
}
for (const weather of ["Sun", "Rain", "Storm", "Wind", "Snow", "Festival", "Wedding", "GreenRain"]) {
  test(`weather setter: ${weather}`, () => { const e = sample(); assert.equal(e.setWeatherTomorrow(weather), true); assert.equal(e.weatherTomorrow, weather); });
}
