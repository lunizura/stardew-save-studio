// Browser UI. Inlined into index.html by build.mjs along with the modules.
import { SKILLS, SEASONS, WEATHERS, FARM_TYPES, FRIENDSHIP_STATUSES, heartsFromPoints, pointsForHearts, maxHeartsFor, maxPointsFor, formatMoney, levelProgress, diffSnapshots } from "./core.mjs";
import { NPCS, CATALOG, CATALOG_CATEGORIES, PROFESSIONS, ACHIEVEMENTS, COOKING_RECIPES, CRAFTING_RECIPES, professionById, catalogById } from "./data.mjs";
import { SaveEditor, mirrorToInfo } from "./save.mjs";
import { assertSaveFileSize } from "./xml.mjs";
import { healthCheck, healthSummary } from "./health.mjs";
import { generateSampleSave, generateSampleInfo } from "./sample.mjs";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const QUALITY = ["Normal", "Silver", "Gold", "—", "Iridium"];
const SECTIONS = ["farmer", "appearance", "skills", "relationships", "inventory", "farm", "progress", "collections", "health", "compare", "backups", "export"];

const STRINGS = {
  en: {
    farmer: "Farmer", appearance: "Appearance", skills: "Skills", relationships: "Relationships",
    inventory: "Inventory", farm: "Farm & world", progress: "Progress", collections: "Collections",
    health: "Health check", compare: "Compare saves", backups: "Backups", export: "Review & export",
    editingFarmer: "Editing farmer", noChanges: "no changes", changes: "changes",
    searchVillagers: "Search villagers… ( / )", searchItems: "Search items…",
  },
  id: {
    farmer: "Petani", appearance: "Penampilan", skills: "Keahlian", relationships: "Hubungan",
    inventory: "Inventaris", farm: "Kebun & dunia", progress: "Kemajuan", collections: "Koleksi",
    health: "Cek kesehatan save", compare: "Bandingkan save", backups: "Cadangan", export: "Tinjau & ekspor",
    editingFarmer: "Petani yang diedit", noChanges: "tidak ada perubahan", changes: "perubahan",
    searchVillagers: "Cari warga… ( / )", searchItems: "Cari item…",
  },
};
let lang = "en";
try { lang = localStorage.getItem("sss-lang") === "id" ? "id" : "en"; } catch { /* private mode */ }
const t = (key) => STRINGS[lang][key] || STRINGS.en[key] || key;

let editor = null;          // host SaveEditor
let infoEditor = null;      // SaveGameInfo SaveEditor (optional)
let compareEditor = null;   // second save for comparison
let originalName = "save";
let section = "farmer";
let farmhandIndex = -1;
let inventoryShown = 120;
let animalsShown = 100;

function active() {
  if (!editor) return null;
  return farmhandIndex >= 0 ? editor.forFarmhand(farmhandIndex) : editor;
}
function toast(msg, kind = "ok") {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast show " + kind;
  setTimeout(() => el.classList.remove("show"), 3600);
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/xml" }));
  a.download = sanitizeFilename(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function sanitizeFilename(name) {
  const clean = String(name || "save").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").trim();
  return clean || "save";
}

// Encoding sniffing: BOM first, then XML declaration, then UTF-8.
// Real saves are UTF-8; this protects UTF-16 / legacy-encoded copies.
async function readSaveFile(file) {
  assertSaveFileSize(file.size); // reject oversized files before reading them into memory
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
  else if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) encoding = "utf-8";
  else {
    const head = new TextDecoder("ascii").decode(bytes.slice(0, 200));
    const m = head.match(/encoding\s*=\s*["']([^"']+)["']/i);
    if (m) encoding = m[1].toLowerCase();
  }
  let text;
  try { text = new TextDecoder(encoding).decode(buf); }
  catch { text = new TextDecoder("utf-8").decode(buf); encoding = "utf-8 (fallback)"; }
  if (encoding !== "utf-8") {
    // Re-declare as utf-8 so the exported file matches its bytes.
    text = text.replace(/(<\?xml[^>]*encoding\s*=\s*["'])[^"']+(["'])/i, "$1utf-8$2");
    toast(`${file.name}: decoded as ${encoding}; export will be UTF-8`);
  }
  if (text.includes("\uFFFD")) toast(`${file.name}: contains replacement characters — check the health tab`, "err");
  return text;
}

async function loadFiles(files, { compare = false } = {}) {
  for (const file of files) {
    try {
      const text = await readSaveFile(file);
      const ed = new SaveEditor(text, file.name);
      if (compare) {
        if (ed.kind !== "main") throw new Error("comparison needs a main save, not SaveGameInfo");
        compareEditor = ed;
        section = "compare";
        toast(`Comparison save loaded: ${file.name}`);
      } else if (ed.kind === "info") {
        infoEditor = ed;
        toast(`Loaded ${file.name} (SaveGameInfo)`);
      } else {
        editor = ed;
        originalName = file.name;
        farmhandIndex = -1;
        inventoryShown = 120; animalsShown = 100;
        toast(`Loaded ${file.name}`);
        autoSnapshot("loaded");
      }
    } catch (e) {
      toast(`${file.name}: ${e.message}`, "err");
    }
  }
  render();
}
function loadSample() {
  editor = new SaveEditor(generateSampleSave(), "Robin_123456789 (sample)");
  infoEditor = new SaveEditor(generateSampleInfo(), "SaveGameInfo (sample)");
  compareEditor = null;
  originalName = "Robin_123456789";
  farmhandIndex = -1;
  render();
  toast("Sample save loaded — edit anything, export works too");
}

// Wrap a mutation: checkpoint for undo, apply, roll back on throw,
// drop the checkpoint if nothing actually changed.
function mutate(fn) {
  if (!editor) return;
  const before = editor.serialize();
  const changesBefore = editor.changes.length;
  editor.undoStack.push({ text: before, changes: [...editor.changes] });
  editor._trimUndo();
  editor.redoStack = [];
  try {
    fn(active());
  } catch (e) {
    const prev = editor.undoStack.pop();
    editor.restore(prev.text);
    editor.changes = prev.changes;
    toast(e.message, "err");
    render();
    return;
  }
  if (editor.changes.length === changesBefore && editor.serialize() === before) {
    editor.undoStack.pop(); // no-op edit: don't pollute undo
  }
  render();
}
function confirmMutate(message, fn) {
  if (window.confirm(message)) mutate(fn);
}

function render() {
  $("#landing").style.display = editor ? "none" : "block";
  $("#app").style.display = editor ? "grid" : "none";
  $("#btn-lang").textContent = lang === "en" ? "Bahasa Indonesia" : "English";
  document.documentElement.lang = lang === "id" ? "id" : "en";
  if (!editor) return;
  const e = active();
  const s = e.summary();
  const hostSummary = editor.summary();
  $("#save-title").textContent = `${s.farmerName} · ${hostSummary.farmName} Farm`;
  $("#save-meta").textContent =
    `${hostSummary.season} ${hostSummary.dayOfMonth}, Year ${hostSummary.year} · ${formatMoney(s.money)} · game v${hostSummary.gameVersion}` +
    (infoEditor ? " · SaveGameInfo loaded" : " · no SaveGameInfo") +
    (farmhandIndex >= 0 ? " · editing farmhand (money is shared)" : "");
  const picker = $("#farmer-picker");
  picker.innerHTML = editor.farmers().map((f) =>
    `<option value="${f.index}" ${f.index === farmhandIndex ? "selected" : ""}>${esc(f.name)}${f.role === "host" ? " (host)" : " (farmhand)"}${f.unclaimed ? " — unclaimed" : ""}</option>`).join("");
  $("#farmer-picker-label").textContent = t("editingFarmer");
  const diff = editor.diffSummary();
  $("#diff-count").textContent = diff.length ? `${diff.length} ${t("changes")}` : t("noChanges");
  $("#btn-undo").disabled = !editor.undoStack.length;
  $("#btn-redo").disabled = !editor.redoStack.length;
  document.querySelectorAll(".nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.section === section);
    const label = t(b.dataset.section);
    const small = b.querySelector("small");
    b.textContent = label + " ";
    if (small) b.appendChild(small);
  });
  const warnings = e.validate();
  $("#warnings").innerHTML = warnings.map((w) =>
    `<div class="warn ${w.level}">${esc(w.message)}</div>`).join("");
  renderSection();
}

const field = (label, input, hint = "") =>
  `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ""}</label>`;
const num = (id, value, attrs = "") => `<input type="number" id="${id}" value="${esc(value)}" ${attrs}>`;
const text = (id, value) => `<input type="text" id="${id}" value="${esc(value)}">`;
const rgbToHex = (c) => c ? "#" + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("") : "#000000";
const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return { r: 0, g: 0, b: 0 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

function renderSection() {
  const el = $("#section");
  const e = active();
  if (!e) return;

  if (section === "farmer") {
    const wallet = e.wallet();
    el.innerHTML = `<h2>${t("farmer")}</h2>
      ${farmhandIndex >= 0 ? `<div class="warn">You are editing a farmhand. Money and total earned are shared with the host in multiplayer; world fields (date/weather) stay on the host.</div>` : ""}
      <div class="grid2">
      ${field("Farmer name", text("f-name", e.farmerName))}
      ${field("Farm name", text("f-farm", e.farmName))}
      ${field("Favorite thing", text("f-fav", e.favoriteThing))}
      ${field("Money (g)", num("f-money", e.money))}
      ${field("Total money earned (g)", num("f-total", e.totalMoneyEarned))}
      ${field("Daily luck (−0.1 … 0.125)", `<input type="number" id="f-luck" step="0.001" min="-0.1" max="0.125" value="${e.dailyLuck}">`, "0.1 = very lucky day; +0.025 max with Special Charm")}
      ${field("Health", num("f-health", e.health))}
      ${field("Max health", num("f-maxhealth", e.maxHealth))}
      ${field("Energy", num("f-stamina", Math.round(e.stamina)))}
      ${field("Max energy", num("f-maxstamina", e.maxStamina))}
      ${field("Qi Gems", num("f-qi", e.qiGems, 'min="0"'))}
      ${field("Golden Walnuts (save-wide)", num("f-walnuts", editor.goldenWalnuts, 'min="0"'))}
      ${field("House upgrade level (0–3)", num("f-house", e.houseUpgradeLevel, 'min="0" max="3"'), "Changing this without the Robin event can desync the farmhouse interior.")}
      ${field("Spouse field", text("f-spouse", e.spouse), "Cosmetic alone: marriage also needs friendship status + the in-game event. Health check flags mismatches.")}
      </div>
      <div class="row">
        <button class="btn" id="f-heal">Full heal + energy</button>
        <button class="btn" id="f-rich">+100,000g</button>
        <button class="btn" id="f-lucky">Max luck day</button>
      </div>
      <h3>Wallet / Special Items &amp; Powers</h3>
      <p class="hint">Toggling a key/power here sets the save flag only; some unlocks also check mail/events in-game.</p>
      <div class="check-grid">${wallet.map((w) =>
        `<label><input type="checkbox" data-wallet="${esc(w.field)}" ${w.value ? "checked" : ""}> ${esc(w.name)}${w.present ? "" : " <small>(not in save yet)</small>"}</label>`).join("")}</div>`;
    const bind = (id, fn) => $(id).addEventListener("change", (ev) => mutate(() => fn(ev.target.value)));
    bind("#f-name", (v) => e.farmerName = v);
    bind("#f-farm", (v) => e.farmName = v);
    bind("#f-fav", (v) => e.favoriteThing = v);
    bind("#f-money", (v) => e.money = +v);
    bind("#f-total", (v) => e.totalMoneyEarned = +v);
    bind("#f-luck", (v) => e.dailyLuck = +v);
    bind("#f-health", (v) => e.health = +v);
    bind("#f-maxhealth", (v) => e.maxHealth = +v);
    bind("#f-stamina", (v) => e.stamina = +v);
    bind("#f-maxstamina", (v) => e.maxStamina = +v);
    bind("#f-qi", (v) => e.qiGems = +v);
    bind("#f-walnuts", (v) => editor.goldenWalnuts = +v);
    bind("#f-house", (v) => e.houseUpgradeLevel = +v);
    bind("#f-spouse", (v) => e.setSpouse(v.trim()));
    $("#f-heal").onclick = () => mutate(() => { e.health = e.maxHealth; e.stamina = e.maxStamina; });
    $("#f-rich").onclick = () => mutate(() => { e.money = e.money + 100000; e.totalMoneyEarned = e.totalMoneyEarned + 100000; });
    $("#f-lucky").onclick = () => mutate(() => e.dailyLuck = 0.125);
    el.querySelectorAll("[data-wallet]").forEach((i) => i.onchange = () =>
      mutate(() => e.setWallet(i.dataset.wallet, i.checked)));
  }

  if (section === "appearance") {
    const a = e.appearance();
    el.innerHTML = `<h2>${t("appearance")}</h2>
      <p class="hint">Legacy appearance IDs + colours. Equipped shirt/pants items (1.4+) are separate inventory-style
      nodes and are preserved; if the game prefers those, change clothes in-game too. No sprite preview (game assets).</p>
      <div class="grid2">
      ${field("Hair style ID", num("a-hair", a.hair, 'min="0" max="200"'), "Vanilla creation range is roughly 0–73; out-of-range values are preserved.")}
      ${field("Skin tone ID", num("a-skin", a.skin, 'min="0" max="60"'), "Vanilla range roughly 0–23.")}
      ${field("Accessory ID (−1 = none)", num("a-accessory", a.accessory, 'min="-1" max="200"'))}
      ${field("Facial hair ID (−1 = none)", num("a-facialHair", a.facialHair, 'min="-1" max="60"'))}
      ${field("Shirt ID (legacy)", num("a-shirt", a.shirt, 'min="0" max="1000"'))}
      ${field("Pants style ID", num("a-pants", a.pants, 'min="0" max="200"'))}
      ${field("Gender", `<select id="a-gender"><option value="false" ${!a.isMale ? "selected" : ""}>Female</option><option value="true" ${a.isMale ? "selected" : ""}>Male</option></select>`)}
      ${field("Hair colour", `<input type="color" id="a-hairColor" value="${rgbToHex(a.hairColor)}">`)}
      ${field("Pants colour", `<input type="color" id="a-pantsColor" value="${rgbToHex(a.pantsColor)}">`)}
      ${field("Eye colour", `<input type="color" id="a-eyeColor" value="${rgbToHex(a.eyeColor)}">`)}
      </div>`;
    for (const f of ["hair", "skin", "accessory", "facialHair", "shirt", "pants"]) {
      $("#a-" + f).onchange = (ev) => mutate(() => e.setAppearanceField(f, +ev.target.value));
    }
    $("#a-gender").onchange = (ev) => mutate(() => e.setGender(ev.target.value === "true"));
    $("#a-hairColor").onchange = (ev) => mutate(() => e.setAppearanceColor("hairstyleColor", hexToRgb(ev.target.value)));
    $("#a-pantsColor").onchange = (ev) => mutate(() => e.setAppearanceColor("pantsColor", hexToRgb(ev.target.value)));
    $("#a-eyeColor").onchange = (ev) => mutate(() => e.setAppearanceColor("newEyeColor", hexToRgb(ev.target.value)));
  }

  if (section === "skills") {
    const profIds = e.professionIds();
    el.innerHTML = `<h2>${t("skills")} &amp; professions</h2>
      <div class="row"><button class="btn" id="sk-max">Max all skills (level 10)</button></div>`
      + SKILLS.map((skill) => {
      const xp = e.getXp(skill.key), level = e.getLevel(skill.key);
      const profs = PROFESSIONS.filter((p) => p.skill === skill.key);
      const picker = (lvl) => {
        const opts = profs.filter((p) => p.level === lvl);
        if (!opts.length) return "";
        const current = opts.find((p) => profIds.includes(p.id));
        return `<div class="prof"><span>L${lvl}</span><select data-prof="${skill.key}:${lvl}" ${level < lvl ? "disabled" : ""}>
          <option value="">— none —</option>
          ${opts.map((p) => `<option value="${p.id}" ${current?.id === p.id ? "selected" : ""}>${p.name}</option>`).join("")}
          </select><small>${current ? esc(current.desc) : (level < lvl ? `reach level ${lvl} to choose` : "")}</small></div>`;
      };
      return `<div class="skill">
        <div class="skill-head"><strong>${skill.name}${skill.hidden ? " (hidden)" : ""}</strong>
          <span class="lvl">Lv ${level}</span>
          <div class="bar"><i style="width:${Math.round(levelProgress(xp) * 100)}%"></i></div>
          <label>XP <input type="number" data-xp="${skill.key}" value="${xp}" min="0"></label>
          <label>Level <input type="number" data-level="${skill.key}" value="${level}" min="0" max="10"></label>
        </div>${picker(5)}${picker(10)}</div>`;
    }).join("") + `<p class="hint">Setting a level sets XP to that level's threshold and syncs the stored level fields.
      Changing the level-5 branch removes an incompatible level-10 profession. Unknown profession IDs (e.g. 1.6 Mastery) are preserved.</p>`;
    el.querySelectorAll("[data-xp]").forEach((i) => i.onchange = () => mutate(() => e.setXp(i.dataset.xp, +i.value)));
    el.querySelectorAll("[data-level]").forEach((i) => i.onchange = () => mutate(() => e.setLevel(i.dataset.level, +i.value)));
    el.querySelectorAll("[data-prof]").forEach((i) => i.onchange = () => {
      const [skill, lvl] = i.dataset.prof.split(":");
      mutate(() => e.setProfession(skill, +lvl, i.value === "" ? null : +i.value));
    });
    $("#sk-max").onclick = () => confirmMutate("Set every skill to level 10? Professions stay as chosen.", () => {
      for (const s of SKILLS) e.setLevel(s.key, 10);
    });
  }

  if (section === "relationships") {
    const entries = new Map(e.friendshipEntries().map((x) => [x.name, x]));
    const rows = NPCS.map((npc) => {
      const entry = entries.get(npc.name);
      const points = entry?.points ?? 0;
      const status = entry?.status ?? "Friendly";
      const hearts = heartsFromPoints(points);
      const max = maxHeartsFor(npc, status);
      const cap = maxPointsFor(npc, status);
      const heartStr = "♥".repeat(Math.min(hearts, max)) + "♡".repeat(Math.max(0, max - hearts));
      return `<tr data-npc="${esc(npc.name)}">
        <td><strong>${esc(npc.name)}</strong><small>${npc.birthdaySeason} ${npc.birthdayDay}${npc.marriageCandidate ? " · marriage candidate" : ""}${entry ? "" : " · not met"}</small></td>
        <td class="hearts" title="${hearts}/${max} hearts">${heartStr}</td>
        <td><input type="number" data-points="${esc(npc.name)}" value="${points}" min="0" max="${cap}"></td>
        <td><input type="range" data-hearts="${esc(npc.name)}" min="0" max="${max}" value="${Math.min(hearts, max)}"></td>
        <td><select data-status="${esc(npc.name)}" ${entry ? "" : "disabled"}>
          ${FRIENDSHIP_STATUSES.map((s) => `<option ${s === status ? "selected" : ""}>${s}</option>`).join("")}
        </select></td></tr>`;
    }).join("");
    el.innerHTML = `<h2>${t("relationships")}</h2>
      <div class="row"><input type="search" id="npc-search" placeholder="${t("searchVillagers")}">
      <button class="btn" id="all-friends">Everyone: max hearts for status</button></div>
      <p class="hint">250 points = 1 heart. Caps: 2,249 pre-bouquet marriage candidate · 2,749 dating / non-candidate ·
      3,749 spouse/roommate. Status changes are cosmetic here — marriage/roommate also needs the in-game event to move them in,
      and spouse/roommate decay (−20/day) never stops.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Villager</th><th>Hearts</th><th>Points</th><th>Set hearts</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
    $("#npc-search").oninput = (ev) => {
      const q = ev.target.value.toLowerCase();
      el.querySelectorAll("tbody tr").forEach((tr) =>
        tr.style.display = tr.dataset.npc.toLowerCase().includes(q) ? "" : "none");
    };
    el.querySelectorAll("[data-points]").forEach((i) => i.onchange = () =>
      mutate(() => e.setFriendshipPoints(i.dataset.points, +i.value)));
    el.querySelectorAll("[data-hearts]").forEach((i) => i.onchange = () =>
      mutate(() => e.setFriendshipPoints(i.dataset.hearts, pointsForHearts(+i.value))));
    el.querySelectorAll("[data-status]").forEach((i) => {
      i.onchange = () => {
        const warn = ["Married", "Roommate", "Divorced"].includes(i.value)
          ? `Set ${i.dataset.status} status to ${i.value}? This does not run the wedding/divorce event or move anyone into the farmhouse.`
          : null;
        if (warn) confirmMutate(warn, () => e.setFriendshipStatus(i.dataset.status, i.value));
        else mutate(() => e.setFriendshipStatus(i.dataset.status, i.value));
        render();
      };
    });
    $("#all-friends").onclick = () => confirmMutate("Max every villager's friendship to their status cap?", () => e.maxAllFriendships());
  }

  if (section === "inventory") {
    const slots = e.inventory();
    const shown = slots.slice(0, inventoryShown);
    el.innerHTML = `<h2>${t("inventory")} <small>(${slots.filter((s) => !s.empty).length}/${slots.length} slots, backpack ${e.maxItems})</small></h2>
      <div class="slots">${shown.map((s) => s.empty
        ? `<div class="slot empty"><span>${s.index + 1}</span>empty</div>`
        : `<div class="slot">
            <strong>${esc(s.name)}</strong><small>${esc(s.type)} · ${esc(s.qualifiedId)}${s.known ? "" : " · not in catalog (preserved)"}</small>
            <label>Stack <input type="number" data-stack="${s.index}" value="${s.stack}" min="1" max="999"></label>
            <label>Quality <select data-quality="${s.index}">
              ${[0,1,2,4].map((q) => `<option value="${q}" ${q === s.quality ? "selected" : ""}>${QUALITY[q]}</option>`).join("")}
            </select></label>
            <button class="btn danger" data-remove="${s.index}">Remove</button>
          </div>`).join("")}</div>
      ${slots.length > inventoryShown ? `<div class="row"><button class="btn" id="inv-more">Show more slots (${slots.length - inventoryShown} hidden)</button></div>` : ""}
      <h3>Add item</h3>
      <div class="row">
        <input type="search" id="item-search" placeholder="${t("searchItems")} (${CATALOG.length})">
        <select id="item-cat"><option value="">all categories</option>
          ${CATALOG_CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select>
        <input type="number" id="item-stack" value="1" min="1" max="999" title="stack">
        <select id="item-quality">${[0,1,2,4].map((q) => `<option value="${q}">${QUALITY[q]}</option>`).join("")}</select>
      </div>
      <div id="item-results" class="item-results"></div>
      <p class="hint">Objects/rings are synthesized with catalog category codes. Tools, weapons, hats and boots are added by
      cloning an existing node of the same type from your save (never invented from scratch) — if none exists, the editor
      refuses and tells you. Items marked <em>unverified ID</em> come from secondary ID lists; keep a backup.</p>`;
    el.querySelectorAll("[data-stack]").forEach((i) => i.onchange = () => mutate(() => e.setItemStack(+i.dataset.stack, +i.value)));
    el.querySelectorAll("[data-quality]").forEach((i) => i.onchange = () => mutate(() => e.setItemQuality(+i.dataset.quality, +i.value)));
    el.querySelectorAll("[data-remove]").forEach((i) => i.onclick = () => mutate(() => e.removeItem(+i.dataset.remove)));
    const more = $("#inv-more");
    if (more) more.onclick = () => { inventoryShown += 240; renderSection(); };
    const drawItems = () => {
      const q = $("#item-search").value.toLowerCase();
      const cat = $("#item-cat").value;
      const hits = CATALOG.filter((i) => (!cat || i.category === cat) && (i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q))).slice(0, 60);
      $("#item-results").innerHTML = hits.map((i) =>
        `<button class="chip" data-add="${esc(i.id)}">${esc(i.name)} <small>${esc(i.id)} · ${esc(i.category)}${i.unverified ? " · unverified ID" : ""}</small></button>`).join("")
        || `<p class="hint">No matches.</p>`;
      el.querySelectorAll("[data-add]").forEach((b) => b.onclick = () =>
        mutate(() => e.addItem(b.dataset.add, +$("#item-stack").value, +$("#item-quality").value)));
    };
    let debounce = null;
    $("#item-search").oninput = () => { clearTimeout(debounce); debounce = setTimeout(drawItems, 120); };
    $("#item-cat").onchange = drawItems;
    drawItems();
  }

  if (section === "farm") {
    const animals = editor.animals();
    const pets = editor.pets();
    const horses = editor.horses();
    const kids = editor.children();
    const shownAnimals = animals.slice(0, animalsShown);
    el.innerHTML = `<h2>${t("farm")}</h2><div class="grid2">
      ${field("Season", `<select id="w-season">${SEASONS.map((s) => `<option ${s === editor.season ? "selected" : ""}>${s}</option>`).join("")}</select>`)}
      ${field("Day (1–28)", num("w-day", editor.dayOfMonth, 'min="1" max="28"'))}
      ${field("Year", num("w-year", editor.year, 'min="1"'))}
      ${field("Weather tomorrow", `<select id="w-weather">${WEATHERS.map((w) => `<option value="${w.id}" ${w.id === editor.weatherTomorrow ? "selected" : ""}>${w.name}</option>`).join("")}</select>`, editor.weatherTomorrow ? `current: ${esc(editor.weatherTomorrow)} (Default location)` : "not set in save")}
      ${field("Farm type", `<select id="w-farm">${FARM_TYPES.map((f, i) => `<option value="${i}" ${i === editor.whichFarm ? "selected" : ""}>${f}</option>`).join("")}</select>`, "⚠ swaps the map only — buildings/objects keep coordinates and may end up out of bounds")}
      </div>
      <label><input type="checkbox" id="w-weather-all"> Apply weather to every location (incl. Ginger Island)</label>
      <p class="hint">Changing the date does not rerun overnight processing (crops, mail, decay). Sleep in-game to settle the world.
      Legacy numeric weather is detected and left untouched.</p>
      <h3>Animals (${animals.length})</h3>
      ${animals.length ? `<div class="row"><input type="search" id="animal-search" placeholder="Search animals…">
        <button class="btn" id="animals-max">All animals: 1000 friendship</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Age (days)</th><th>Happiness</th><th>Friendship /1000</th></tr></thead>
        <tbody>${shownAnimals.map((a) => `<tr data-animal-row="${esc(a.name.toLowerCase())}"><td><strong>${esc(a.name)}</strong></td><td>${esc(a.type)}</td><td>${a.age}</td><td>${a.happiness}/255</td>
        <td><input type="number" data-animal="${esc(a.name)}" value="${a.friendship}" min="0" max="1000"></td></tr>`).join("")}</tbody></table></div>
        ${animals.length > animalsShown ? `<div class="row"><button class="btn" id="animals-more">Show more animals (${animals.length - animalsShown} hidden)</button></div>` : ""}`
        : `<p class="hint">No farm animals found in this save.</p>`}
      <h3>Pets (${pets.length})</h3>
      ${pets.length ? pets.map((p) => `<div class="row"><strong>${esc(p.name)}</strong> the ${esc(p.type)}
        <label>Friendship <input type="number" data-pet="${esc(p.name)}" value="${p.friendship}" min="0" max="1000"></label>
        <span class="hint">${(p.friendship / 200).toFixed(1)} / 5 hearts</span>
        <label>Rename <input type="text" data-rename-pet="${esc(p.name)}" value="${esc(p.name)}"></label></div>`).join("")
        : `<p class="hint">No pet found. Species/breed swaps are not offered (unverified save format).</p>`}
      <h3>Horses (${horses.length})</h3>
      ${horses.length ? horses.map((h) => `<div class="row"><strong>${esc(h.name)}</strong>
        <label>Rename <input type="text" data-rename-horse="${esc(h.name)}" value="${esc(h.name)}"></label></div>`).join("")
        : `<p class="hint">No horse found.</p>`}
      <h3>Children (${kids.length})</h3>
      ${kids.length ? kids.map((k) => `<div class="row"><strong>${esc(k.name)}</strong>
        <span class="hint">age stage ${k.age}, ${k.daysOld} days old — rename only; adding/removing children is not offered.</span>
        <label>Rename <input type="text" data-rename-child="${esc(k.name)}" value="${esc(k.name)}"></label></div>`).join("")
        : `<p class="hint">No children found.</p>`}`;
    $("#w-season").onchange = (ev) => mutate(() => editor.season = ev.target.value);
    $("#w-day").onchange = (ev) => mutate(() => editor.dayOfMonth = +ev.target.value);
    $("#w-year").onchange = (ev) => mutate(() => editor.year = +ev.target.value);
    $("#w-weather").onchange = (ev) => mutate(() => {
      if (!editor.setWeatherTomorrow(ev.target.value, { allLocations: $("#w-weather-all").checked })) {
        toast("Legacy numeric weather in this save — left untouched", "err");
      }
    });
    $("#w-farm").onchange = (ev) => mutate(() => editor.whichFarm = +ev.target.value);
    el.querySelectorAll("[data-animal]").forEach((i) => i.onchange = () =>
      mutate(() => editor.setAnimalFriendship(i.dataset.animal, +i.value)));
    const animalSearch = $("#animal-search");
    if (animalSearch) animalSearch.oninput = () => {
      const q = animalSearch.value.toLowerCase();
      el.querySelectorAll("[data-animal-row]").forEach((tr) =>
        tr.style.display = tr.dataset.animalRow.includes(q) ? "" : "none");
    };
    const animalsMax = $("#animals-max");
    if (animalsMax) animalsMax.onclick = () => confirmMutate("Set every animal's friendship to 1000?", () => {
      for (const a of editor.animals()) editor.setAnimalFriendship(a.name, 1000);
    });
    const animalsMore = $("#animals-more");
    if (animalsMore) animalsMore.onclick = () => { animalsShown += 200; renderSection(); };
    el.querySelectorAll("[data-pet]").forEach((i) => i.onchange = () =>
      mutate(() => editor.setPetFriendship(i.dataset.pet, +i.value)));
    for (const kind of ["pet", "horse", "child"]) {
      el.querySelectorAll(`[data-rename-${kind}]`).forEach((i) => i.onchange = () =>
        mutate(() => editor.renameNpc(kind, i.dataset["rename" + kind[0].toUpperCase() + kind.slice(1)], i.value.trim())));
    }
  }

  if (section === "progress") {
    const bundles = editor.bundles();
    const quests = e.quests();
    const achIds = e.achievementIds();
    const rooms = bundles ? [...new Set(bundles.entries.map((b) => b.room))] : [];
    el.innerHTML = `<h2>${t("progress")}</h2>
      <h3>Community Center bundles</h3>
      ${bundles ? `<p class="hint">${bundles.entries.filter((b) => b.complete).length}/${bundles.entries.length} bundles complete ·
        rooms marked complete: ${bundles.areasComplete.filter(Boolean).length}/${bundles.areasComplete.length} ·
        plaque stars: ${bundles.stars}.
        Editing donation flags does <strong>not</strong> write room-completion flags or grant rewards — completing a bundle here can
        skip the Junimo-note reward moment. Safest: “fill all but one”, then donate the last item in-game.</p>
        ${rooms.map((room) => `<div class="card"><strong>${esc(room)}</strong>
          ${bundles.entries.filter((b) => b.room === room).map((b) => `
            <div style="margin-top:12px"><strong>${esc(b.name)}</strong>
            <small> #${esc(b.idRaw)} · ${b.donated}/${b.needed} needed (${b.slots} slots)${b.complete ? " · complete ✓" : ""}${b.reward ? ` · reward ${esc(b.reward)}` : ""}</small>
            <div class="bundle-slots">${b.bools.map((v, i) => {
              const req = b.requirements[i];
              const label = req ? (req.itemId === "-1" ? `${formatMoney(req.count)}` : `${catalogById(`(O)${req.itemId}`)?.name || "item " + req.itemId} ×${req.count}${req.quality ? " q" + req.quality : ""}`) : `slot ${i + 1}`;
              return `<label><input type="checkbox" data-bundle="${b.id}:${i}" ${v ? "checked" : ""}> ${esc(label)}</label>`;
            }).join("")}</div>
            <div class="row">
              <button class="btn" data-bundle-fill="${b.id}">Fill all but one</button>
              <button class="btn" data-bundle-complete="${b.id}">Complete</button>
              <button class="btn danger" data-bundle-clear="${b.id}">Clear</button>
            </div></div>`).join("")}
        </div>`).join("")}`
        : `<p class="hint">No Community Center data found (Joja route, or not started).</p>`}
      <h3>Quest log (${quests.length})</h3>
      <p class="hint">Removing a story quest can break its chain. “Complete + collect” removes the quest and adds the money
      reward only — it does not trigger follow-up quests or mail.</p>
      ${quests.length ? quests.map((q) => `<div class="card"><strong>${esc(q.title)}</strong>
        <small>${esc(q.type)} · id ${q.id}${q.daily ? " · daily" : ""}${q.completed ? " · completed" : ""}</small>
        <p>${esc(q.objective)}</p><p class="hint">${esc(q.description)}</p>
        <div class="row">
          <label>Days left <input type="number" data-quest-days="${q.index}" value="${q.daysLeft}" min="0"></label>
          <label>Reward (g) <input type="number" data-quest-reward="${q.index}" value="${q.moneyReward}" min="0"></label>
          <label><input type="checkbox" data-quest-cancel="${q.index}" ${q.canBeCancelled ? "checked" : ""}> cancellable</label>
          <button class="btn" data-quest-collect="${q.index}">Complete + collect reward</button>
          <button class="btn danger" data-quest-remove="${q.index}">Remove quest</button>
        </div></div>`).join("")
        : `<p class="hint">No active quests.</p>`}
      <div class="card"><strong>Add delivery quest</strong>
        <p class="hint">Clones an existing ItemDeliveryQuest from this save. Story quests are never synthesized.</p>
        <div class="row">
          <input type="text" id="q-target" placeholder="Target NPC (e.g. Jodi)">
          <input type="text" id="q-item" placeholder="Item ID (e.g. 190)">
          <input type="number" id="q-number" value="1" min="1" title="count">
          <input type="number" id="q-reward" value="350" min="0" title="reward g">
          <button class="btn" id="q-add">Add quest</button>
        </div></div>
      <h3>Achievements</h3>
      <p class="hint">Verified ID table only. Adding an ID here does not grant the Steam/platform achievement by itself;
      removing one may re-unlock retroactively in-game. Unknown IDs in the save are preserved.</p>
      <div class="check-grid">${Object.entries(ACHIEVEMENTS).map(([id, name]) =>
        `<label><input type="checkbox" data-ach="${id}" ${achIds.includes(+id) ? "checked" : ""}> ${esc(name)} <small>#${id}</small></label>`).join("")}</div>
      ${achIds.filter((id) => !(id in ACHIEVEMENTS)).length ? `<p class="hint">Unknown achievement IDs preserved: <span class="mono">${achIds.filter((id) => !(id in ACHIEVEMENTS)).join(", ")}</span></p>` : ""}
      <div class="row"><input type="number" id="ach-custom" placeholder="Custom achievement ID">
        <button class="btn" id="ach-add">Add custom ID</button></div>`;
    el.querySelectorAll("[data-bundle]").forEach((i) => i.onchange = () => {
      const [id, slot] = i.dataset.bundle.split(":").map(Number);
      mutate(() => editor.setBundleSlot(id, slot, i.checked));
    });
    el.querySelectorAll("[data-bundle-fill]").forEach((b) => b.onclick = () =>
      mutate(() => editor.setBundleComplete(+b.dataset.bundleFill, true, { leaveOne: true })));
    el.querySelectorAll("[data-bundle-complete]").forEach((b) => b.onclick = () =>
      confirmMutate("Complete this bundle in the save? Room flags/rewards are not granted here and the Junimo-note reward moment may be skipped.", () =>
        editor.setBundleComplete(+b.dataset.bundleComplete, true)));
    el.querySelectorAll("[data-bundle-clear]").forEach((b) => b.onclick = () =>
      confirmMutate("Clear all donations in this bundle?", () => editor.setBundleComplete(+b.dataset.bundleClear, false)));
    el.querySelectorAll("[data-quest-days]").forEach((i) => i.onchange = () =>
      mutate(() => e.setQuestField(+i.dataset.questDays, "daysLeft", +i.value)));
    el.querySelectorAll("[data-quest-reward]").forEach((i) => i.onchange = () =>
      mutate(() => e.setQuestField(+i.dataset.questReward, "moneyReward", +i.value)));
    el.querySelectorAll("[data-quest-cancel]").forEach((i) => i.onchange = () =>
      mutate(() => e.setQuestField(+i.dataset.questCancel, "canBeCancelled", i.checked)));
    el.querySelectorAll("[data-quest-remove]").forEach((b) => b.onclick = () =>
      confirmMutate("Remove this quest? Story quest chains can break.", () => e.removeQuest(+b.dataset.questRemove)));
    el.querySelectorAll("[data-quest-collect]").forEach((b) => b.onclick = () =>
      confirmMutate("Remove this quest and add its money reward? Follow-up quests/mail will not trigger.", () =>
        e.removeQuest(+b.dataset.questCollect, { collectReward: true })));
    $("#q-add").onclick = () => mutate(() => e.addDeliveryQuest({
      target: $("#q-target").value.trim(), itemId: $("#q-item").value.trim(),
      number: +$("#q-number").value, reward: +$("#q-reward").value,
    }));
    el.querySelectorAll("[data-ach]").forEach((i) => i.onchange = () =>
      mutate(() => e.setAchievement(+i.dataset.ach, i.checked)));
    $("#ach-add").onclick = () => {
      const id = +$("#ach-custom").value;
      if (!Number.isInteger(id) || id < 0) { toast("Enter a non-negative achievement ID", "err"); return; }
      confirmMutate(`Add unverified achievement ID ${id}?`, () => e.setAchievement(id, true));
    };
  }

  if (section === "collections") {
    const c = e.collections();
    const recipeList = (kind, all, known) => `
      <div class="row"><input type="search" id="recipe-search-${kind}" placeholder="Search ${kind} recipes…">
      <button class="btn" id="unlock-${kind}">Unlock all ${kind} recipes</button>
      <span class="hint">${Object.keys(known).length}/${all.length} known</span></div>
      <div class="check-grid" id="recipe-grid-${kind}">${all.map((name) => {
        const v = known[name];
        return `<label data-recipe-row="${esc(name.toLowerCase())}">
          <input type="checkbox" data-recipe="${kind}:${esc(name)}" ${v !== undefined ? "checked" : ""}> ${esc(name)}
          ${v !== undefined ? `<small>${v > 0 ? `made ×${v}` : "learned"}</small>` : ""}</label>`;
      }).join("")}</div>`;
    const countTable = (title, tag, map) => `
      <h3>${title} (${Object.keys(map).length} kinds)</h3>
      ${Object.keys(map).length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th>Count</th><th></th></tr></thead>
      <tbody>${Object.entries(map).slice(0, 200).map(([id, count]) => `<tr>
        <td>${esc(catalogById(`(O)${id}`)?.name || "Item " + id)} <small>(O)${esc(id)}</small></td>
        <td><input type="number" data-collect="${tag}:${esc(id)}" value="${count}" min="0"></td>
        <td><button class="btn danger" data-collect-remove="${tag}:${esc(id)}">Remove</button></td></tr>`).join("")}</tbody></table></div>
      ${Object.keys(map).length > 200 ? `<p class="hint">Showing first 200 kinds.</p>` : ""}` : `<p class="hint">Nothing recorded yet.</p>`}
      <div class="row"><input type="text" id="add-${tag}" placeholder="Item ID (e.g. 24)">
      <input type="number" id="add-${tag}-count" value="1" min="0">
      <button class="btn" data-collect-add="${tag}">Add / set</button></div>`;
    el.innerHTML = `<h2>${t("collections")}</h2>
      <p class="hint">Recipe value 0 = learned, ≥1 = times made. Museum donations are stored elsewhere and are not edited here.
      Fish counts keep any extra save data (e.g. max size) untouched.</p>
      <div class="row"><button class="btn primary" id="unlock-all-recipes">Unlock ALL recipes (cooking + crafting)</button></div>
      <h3>Cooking recipes</h3>${recipeList("cooking", COOKING_RECIPES, c.cookingRecipes)}
      <h3>Crafting recipes</h3>${recipeList("crafting", CRAFTING_RECIPES, c.craftingRecipes)}
      ${countTable("Shipped items", "basicShipped", c.shipped)}
      ${countTable("Fish caught", "fishCaught", c.fish)}
      ${countTable("Minerals found", "mineralsFound", c.minerals)}
      ${countTable("Artifacts found", "archaeologyFound", c.artifacts)}
      ${countTable("Recipes cooked (by dish ID)", "recipesCooked", c.recipesCooked)}`;
    $("#unlock-all-recipes").onclick = () =>
      confirmMutate("Unlock every cooking and crafting recipe?", () => e.unlockAllRecipes("both"));
    for (const kind of ["cooking", "crafting"]) {
      $("#unlock-" + kind).onclick = () =>
        confirmMutate(`Unlock all ${kind} recipes?`, () => e.unlockAllRecipes(kind));
      $("#recipe-search-" + kind).oninput = (ev) => {
        const q = ev.target.value.toLowerCase();
        el.querySelectorAll(`#recipe-grid-${kind} [data-recipe-row]`).forEach((row) =>
          row.style.display = row.dataset.recipeRow.includes(q) ? "" : "none");
      };
    }
    el.querySelectorAll("[data-recipe]").forEach((i) => i.onchange = () => {
      const [kind, ...rest] = i.dataset.recipe.split(":");
      const name = rest.join(":");
      const tag = kind === "cooking" ? "cookingRecipes" : "craftingRecipes";
      mutate(() => {
        if (i.checked) e.setDictValue(tag, name, e.collections()[tag][name] ?? 0, { label: `${kind} recipe learned: ${name}` });
        else e.removeDictEntry(tag, name, { label: `${kind} recipe forgotten: ${name}` });
      });
    });
    el.querySelectorAll("[data-collect]").forEach((i) => i.onchange = () => {
      const [tag, id] = i.dataset.collect.split(":");
      mutate(() => e.setDictValue(tag, id, +i.value, { keyTag: "int", label: `${tag}: item ${id}` }));
    });
    el.querySelectorAll("[data-collect-remove]").forEach((b) => b.onclick = () => {
      const [tag, id] = b.dataset.collectRemove.split(":");
      mutate(() => e.removeDictEntry(tag, id, { keyTag: "int", label: `${tag}: item ${id}` }));
    });
    el.querySelectorAll("[data-collect-add]").forEach((b) => b.onclick = () => {
      const tag = b.dataset.collectAdd;
      const id = $("#add-" + tag).value.trim();
      if (!/^\d+$/.test(id)) { toast("Enter a numeric item ID", "err"); return; }
      mutate(() => e.setDictValue(tag, id, +$("#add-" + tag + "-count").value, { keyTag: "int", label: `${tag}: item ${id}` }));
    });
  }

  if (section === "health") {
    const issues = healthCheck(e, infoEditor);
    const sum = healthSummary(issues);
    el.innerHTML = `<h2>${t("health")}</h2>
      <p>${sum.errors} errors · ${sum.warnings} warnings · ${sum.infos} notes · ${sum.fixable} one-click fixes available.</p>
      <div class="row"><button class="btn primary" id="health-fix-all" ${sum.fixable ? "" : "disabled"}>Apply all safe fixes</button>
      <button class="btn" id="health-recheck">Re-check</button></div>
      ${issues.length ? issues.map((issue, i) => `<div class="warn ${issue.severity === "error" ? "error" : issue.severity === "info" ? "info" : ""}">
        <strong>${esc(issue.category)}:</strong> ${esc(issue.message)}
        ${issue.fix ? `<button class="btn" data-health-fix="${i}" style="margin-left:8px">${esc(issue.fixLabel)}</button>` : ""}
      </div>`).join("") : `<p class="hint">No inconsistencies found. This save looks healthy.</p>`}`;
    el.querySelectorAll("[data-health-fix]").forEach((b) => b.onclick = () =>
      mutate(() => issues[+b.dataset.healthFix].fix()));
    $("#health-recheck").onclick = () => renderSection();
    $("#health-fix-all").onclick = () => confirmMutate("Apply every one-click fix? Each fix is recorded in the diff and undoable as one step.", () => {
      for (let round = 0; round < 5; round++) {
        const fixable = healthCheck(active(), infoEditor).filter((i) => i.fix);
        if (!fixable.length) break;
        for (const issue of fixable) {
          try { issue.fix(); } catch { /* stale closure after earlier fix; next round rechecks */ }
        }
      }
    });
  }

  if (section === "compare") {
    let body = `<p class="hint">Load a second main save to diff it against the current one (typed comparison, not raw XML).
      Nothing is edited in the comparison save.</p>
      <div class="row"><button class="btn primary" id="compare-open">Choose comparison save…</button>
      ${compareEditor ? `<button class="btn" id="compare-clear">Clear comparison</button>` : ""}</div>`;
    if (compareEditor) {
      const a = editor.dataSnapshot();
      const b = compareEditor.dataSnapshot();
      const rows = diffSnapshots(a, b);
      const sameGame = editor.uniqueID && editor.uniqueID === compareEditor.uniqueID;
      body += `<p>Current: <strong>${esc(editor.farmerName)}</strong> (${esc(originalName)}) →
        Comparison: <strong>${esc(compareEditor.farmerName)}</strong> (${esc(compareEditor.fileName)}).
        ${sameGame ? "Same uniqueIDForThisGame — same farm." : "<strong>Different uniqueIDForThisGame — these look like different farms.</strong>"}</p>`;
      if (!rows.length) body += `<p class="hint">No typed differences found.</p>`;
      else {
        const groups = [...new Set(rows.map((r) => r.group))];
        body += groups.map((g) => `<h3>${esc(g)}</h3>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Field</th><th>Current</th><th>Comparison</th></tr></thead>
          <tbody>${rows.filter((r) => r.group === g).map((r) =>
            `<tr><td>${esc(r.label)}</td><td>${esc(r.from)}</td><td><strong>${esc(r.to)}</strong></td></tr>`).join("")}</tbody></table></div>`).join("");
      }
    }
    el.innerHTML = `<h2>${t("compare")}</h2>${body}`;
    $("#compare-open").onclick = () => $("#compare-input").click();
    const clear = $("#compare-clear");
    if (clear) clear.onclick = () => { compareEditor = null; render(); };
  }

  if (section === "backups") {
    const snaps = listSnapshots();
    el.innerHTML = `<h2>${t("backups")}</h2>
      <p class="hint">Snapshots live in this browser's localStorage on this device only. Large saves may exceed the
      browser quota (~5 MB) — download backups for anything important. Restoring replaces the current editor state (undoable).</p>
      <div class="row">
        <button class="btn primary" id="snap-current">Snapshot current edited save</button>
        <button class="btn" id="snap-original">Snapshot original loaded save</button>
      </div>
      ${snaps.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Name</th><th>Size</th><th></th></tr></thead>
      <tbody>${snaps.map((s, i) => `<tr><td>${esc(new Date(s.when).toLocaleString())}</td><td>${esc(s.name)}</td>
        <td>${Math.round(s.text.length / 1024)} KB</td>
        <td><button class="btn" data-snap-restore="${i}">Restore</button>
        <button class="btn" data-snap-download="${i}">Download</button>
        <button class="btn danger" data-snap-delete="${i}">Delete</button></td></tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">No snapshots yet.</p>`}`;
    $("#snap-current").onclick = () => { saveSnapshot(originalName + " (edited)", editor.serialize()); renderSection(); };
    $("#snap-original").onclick = () => { saveSnapshot(originalName + " (original)", editor.originalText); renderSection(); };
    el.querySelectorAll("[data-snap-restore]").forEach((b) => b.onclick = () => {
      const snap = listSnapshots()[+b.dataset.snapRestore];
      if (!snap) return;
      confirmMutate(`Restore snapshot "${snap.name}"? Current edits stay undoable.`, () => {
        editor.restore(snap.text);
        editor.record("Restored snapshot", originalName, snap.name);
      });
    });
    el.querySelectorAll("[data-snap-download]").forEach((b) => b.onclick = () => {
      const snap = listSnapshots()[+b.dataset.snapDownload];
      if (snap) download(sanitizeFilename(snap.name), snap.text);
    });
    el.querySelectorAll("[data-snap-delete]").forEach((b) => b.onclick = () => {
      const snaps2 = listSnapshots();
      snaps2.splice(+b.dataset.snapDelete, 1);
      writeSnapshots(snaps2);
      renderSection();
    });
  }

  if (section === "export") {
    const diff = editor.diffSummary();
    const issues = healthCheck(e, infoEditor);
    const sum = healthSummary(issues);
    const bytesChanged = editor.bytesChanged;
    el.innerHTML = `<h2>${t("export")}</h2>
      ${diff.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Change</th><th>From</th><th>To</th></tr></thead>
        <tbody>${diff.map((c) => `<tr><td>${esc(c.label)}</td><td>${esc(c.from)}</td><td><strong>${esc(c.to)}</strong></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="hint">No recorded changes.${bytesChanged ? " <strong>But the serialized bytes differ from the original</strong> (a silent change — check the health tab)." : " The exported file would be byte-for-byte identical to the original."}</p>`}
      ${sum.errors ? `<div class="warn error">Health check found ${sum.errors} error(s). Export will ask for confirmation.</div>` : ""}
      <div class="grid2">
      ${field("Export filename", text("x-name", originalName), "PC saves have no extension. Keep the exact original filename.")}
      ${field("Export preset", `<select id="x-preset">
        <option value="pc">PC / macOS / Linux (exact filename)</option>
        <option value="android">Android (.bin extension)</option>
        <option value="backup">Timestamped backup copy</option>
      </select>`, "Android: place in Android/data/com.chucklefish.stardewvalley/files/saves/<folder>/ and keep SaveGameInfo alongside.")}
      </div>
      <div class="row">
        <button class="btn primary" id="x-main">Download edited save</button>
        ${infoEditor ? `<button class="btn" id="x-info">Download SaveGameInfo (mirrored)</button>` : ""}
        <button class="btn" id="x-backup">Download original backup</button>
      </div>
      <ol class="steps">
        <li>Keep the backup somewhere safe.</li>
        <li>Replace the main file in your save folder with the edited one — <strong>same filename</strong> (PC: no extension; Android: <code>.bin</code>).</li>
        ${infoEditor ? `<li>Replace <code>SaveGameInfo</code> too, so the load menu matches.</li>` : `<li>No SaveGameInfo was loaded; the load menu may show stale name/money until you sleep once in-game.</li>`}
        <li>Load the game and sleep once to let the world settle (bundle rooms, mail, decay).</li>
      </ol>
      <p class="hint">Everything happens locally in your browser. Your save is never uploaded anywhere.</p>`;
    const exportName = () => {
      const base = sanitizeFilename($("#x-name").value || originalName);
      const preset = $("#x-preset").value;
      if (preset === "android") return base.endsWith(".bin") ? base : base + ".bin";
      if (preset === "backup") return `${base}.backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`;
      return base;
    };
    $("#x-main").onclick = () => {
      if (sum.errors && !window.confirm(`Health check found ${sum.errors} error(s). Export anyway?`)) return;
      const name = exportName();
      if (name !== originalName && $("#x-preset").value === "pc" &&
          !window.confirm(`Filename "${name}" differs from the original "${originalName}". The game only loads the exact folder-matching name. Download anyway?`)) return;
      autoSnapshot("before export");
      download(name, editor.serialize());
      toast("Edited save downloaded");
    };
    const infoBtn = $("#x-info");
    if (infoBtn) infoBtn.onclick = () => {
      infoEditor.checkpoint();
      mirrorToInfo(editor, infoEditor);
      download("SaveGameInfo", infoEditor.serialize());
      toast("SaveGameInfo downloaded");
    };
    $("#x-backup").onclick = () => download(originalName + ".backup", editor.originalText);
  }
}

// ---- backup snapshots (localStorage) ----
const SNAP_KEY = "sss-snapshots-v1";
function listSnapshots() {
  try { return JSON.parse(localStorage.getItem(SNAP_KEY) || "[]"); } catch { return []; }
}
function writeSnapshots(snaps) {
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(snaps)); return true; }
  catch { toast("Snapshot storage is full — delete old snapshots or download backups instead", "err"); return false; }
}
function saveSnapshot(name, text) {
  const snaps = listSnapshots();
  snaps.unshift({ name, when: Date.now(), text });
  while (snaps.length > 10) snaps.pop();
  if (writeSnapshots(snaps)) toast("Snapshot saved in this browser");
}
function autoSnapshot(reason) {
  if (!editor) return;
  const text = editor.originalText;
  if (text.length > 2_000_000) return; // don't blow the quota on huge saves
  const snaps = listSnapshots();
  if (snaps.some((s) => s.text === text)) return;
  snaps.unshift({ name: `${originalName} (${reason})`, when: Date.now(), text });
  while (snaps.length > 10) snaps.pop();
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(snaps)); } catch { /* quota: skip silently */ }
}

// ---- command palette ----
function paletteActions() {
  const actions = SECTIONS.map((s) => ({ label: `Go to ${t(s)}`, run: () => { section = s; render(); } }));
  if (editor) {
    actions.push(
      { label: "Full heal + energy", run: () => mutate(() => { const e = active(); e.health = e.maxHealth; e.stamina = e.maxStamina; }) },
      { label: "Max luck day", run: () => mutate(() => active().dailyLuck = 0.125) },
      { label: "Max all friendships", run: () => confirmMutate("Max every villager's friendship?", () => active().maxAllFriendships()) },
      { label: "Unlock all recipes", run: () => confirmMutate("Unlock every recipe?", () => active().unlockAllRecipes("both")) },
      { label: "Snapshot current save", run: () => { saveSnapshot(originalName + " (edited)", editor.serialize()); } },
      { label: "Undo", run: () => { if (editor.undo()) render(); } },
      { label: "Redo", run: () => { if (editor.redo()) render(); } },
    );
  }
  actions.push(
    { label: "Load sample save", run: loadSample },
    { label: lang === "en" ? "Bahasa Indonesia" : "English", run: toggleLang },
  );
  return actions;
}
function openPalette() {
  $("#palette").classList.add("open");
  const input = $("#palette-input");
  input.value = "";
  drawPalette("");
  input.focus();
}
function closePalette() { $("#palette").classList.remove("open"); }
function drawPalette(q) {
  const hits = paletteActions().filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  $("#palette-list").innerHTML = hits.map((a, i) =>
    `<button type="button" data-palette="${i}" class="${i === 0 ? "active" : ""}">${esc(a.label)}</button>`).join("")
    || `<p class="hint">No commands match.</p>`;
  $("#palette-list").querySelectorAll("[data-palette]").forEach((b) => b.onclick = () => {
    closePalette();
    hits[+b.dataset.palette].run();
  });
  return hits;
}
function toggleLang() {
  lang = lang === "en" ? "id" : "en";
  try { localStorage.setItem("sss-lang", lang); } catch { /* ignore */ }
  render();
}

// ---- chrome wiring ----
document.querySelectorAll(".nav button").forEach((b) =>
  b.onclick = () => { section = b.dataset.section; render(); });
$("#farmer-picker").onchange = (ev) => { farmhandIndex = +ev.target.value; render(); };
$("#btn-undo").onclick = () => { if (editor?.undo()) render(); };
$("#btn-redo").onclick = () => { if (editor?.redo()) render(); };
$("#btn-sample").onclick = loadSample;
$("#btn-sample2")?.addEventListener("click", loadSample);
$("#btn-lang").onclick = toggleLang;
$("#btn-palette").onclick = openPalette;
const fileInput = $("#file-input");
$("#btn-open").onclick = () => fileInput.click();
$("#btn-open2")?.addEventListener("click", () => fileInput.click());
fileInput.onchange = () => loadFiles([...fileInput.files]);
$("#compare-input").onchange = (ev) => loadFiles([...ev.target.files], { compare: true });
for (const ev of ["dragover", "dragenter"]) document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
for (const ev of ["dragleave", "drop"]) document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.remove("dragging"); });
document.addEventListener("drop", (e) => loadFiles([...e.dataTransfer.files]));
$("#palette").addEventListener("click", (e) => { if (e.target.id === "palette") closePalette(); });
$("#palette-input").addEventListener("input", (e) => drawPalette(e.target.value));
$("#palette-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const hits = drawPalette(e.target.value);
    if (hits[0]) { closePalette(); hits[0].run(); }
  }
  if (e.key === "Escape") closePalette();
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); if (editor?.undo()) render(); }
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z")) {
    e.preventDefault(); if (editor?.redo()) render();
  }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    const s = $("#npc-search") || $("#item-search") || $("#animal-search");
    if (s) { e.preventDefault(); s.focus(); }
  }
  if (e.altKey && /^[1-9]$/.test(e.key)) { section = SECTIONS[+e.key - 1]; render(); }
});

// PWA: progressive enhancement only — file:// and offline-after-load both work.
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* offline is a bonus, not a requirement */ });
}

render();
const hashSection = location.hash.replace("#sample-", "").replace("#", "");
if (location.hash.startsWith("#sample")) {
  loadSample();
  if (SECTIONS.includes(hashSection)) { section = hashSection; render(); }
}
