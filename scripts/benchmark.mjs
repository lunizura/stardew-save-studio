// Synthetic 10MB-save benchmark. Relative numbers only (shared CI/VM CPUs).
import { SaveEditor } from "../src/save.mjs";
import { healthCheck } from "../src/health.mjs";
import { generateSampleSave } from "../src/sample.mjs";

const loc = `<GameLocation xsi:type="Farm"><name>Farm</name><characters>${`<NPC xsi:type="Cat"><name>Pet</name><friendshipTowardFarmer>1</friendshipTowardFarmer></NPC>`.repeat(50)}</characters><objects>${`<item><key><string>k</string></key><value><Object><name>${"x".repeat(200)}</name></Object></value></item>`.repeat(200)}</objects></GameLocation>`;
const xml = generateSampleSave().replace("</locations>", loc.repeat(175) + "</locations>");
const time = (label, fn) => {
  const t0 = performance.now();
  const out = fn();
  console.log(`${label}: ${(performance.now() - t0).toFixed(1)} ms`);
  return out;
};
console.log(`synthetic save: ${(xml.length / 1048576).toFixed(2)} MiB`);
const e = time("parse", () => new SaveEditor(xml));
time("serialize (byte-identical check)", () => { if (e.serialize() !== xml) throw new Error("round-trip mismatch"); });
time("checkpoint (undo snapshot)", () => e.checkpoint());
time("animals() first (cached index build)", () => e.animals());
time("animals() cached", () => e.animals());
time("pets() cached", () => e.pets());
time("inventory() x20", () => { for (let i = 0; i < 20; i++) e.inventory(); });
time("bundles()", () => e.bundles());
time("healthCheck()", () => healthCheck(e));
time("undo()", () => e.undo());
