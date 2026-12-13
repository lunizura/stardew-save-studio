// Inline src modules into template.html -> index.html (single file, file:// friendly).
import { readFileSync, writeFileSync } from "node:fs";

const order = ["xml", "core", "data", "save", "health", "sample", "app"];
let bundle = "";
for (const name of order) {
  let src = readFileSync(new URL(`./src/${name}.mjs`, import.meta.url), "utf8");
  src = src
    .replace(/^import[\s\S]*?from\s+"[^"]+";\s*$/gm, "")
    .replace(/^export\s+(?=(class|function|const|let)\s)/gm, "")
    .replace(/^export\s*\{[^}]*\};?\s*$/gm, "");
  bundle += `\n// ---- src/${name}.mjs ----\n` + src;
}
const template = readFileSync(new URL("./template.html", import.meta.url), "utf8");
if (!template.includes("/*__BUNDLE__*/")) throw new Error("template placeholder missing");
writeFileSync(new URL("./index.html", import.meta.url), template.replace("/*__BUNDLE__*/", () => bundle));
console.log(`index.html written (${(template.length + bundle.length) / 1024 | 0} KB)`);
