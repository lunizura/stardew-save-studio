// Browser UI. Inlined into index.html by build.mjs along with the modules.
import { SKILLS, SEASONS, WEATHERS, FARM_TYPES, heartsFromPoints, pointsForHearts, maxHeartsFor, formatMoney, levelProgress } from "./core.mjs";
import { NPCS, ITEMS, ITEM_CATEGORIES, PROFESSIONS, BUNDLE_ROOMS, ACHIEVEMENT_NAMES, professionById } from "./data.mjs";
import { SaveEditor, mirrorToInfo } from "./save.mjs";
import { generateSampleSave, generateSampleInfo } from "./sample.mjs";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const QUALITY = ["Normal", "Silver", "Gold", "—", "Iridium"];

let editor = null;      // main SaveEditor
let infoEditor = null;  // SaveGameInfo SaveEditor (optional)
let originalName = "save";
let section = "farmer";

function toast(msg, kind = "ok") {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show " + kind;
  setTimeout(() => t.classList.remove("show"), 3400);
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/xml" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function loadFiles(files) {
  for (const file of files) {
    const text = await file.text();
    try {
      const ed = new SaveEditor(text, file.name);
      if (ed.kind === "info") { infoEditor = ed; toast(`Loaded ${file.name} (SaveGameInfo)`); }
      else { editor = ed; originalName = file.name; toast(`Loaded ${file.name}`); }
    } catch (e) {
      toast(`${file.name}: ${e.message}`, "err");
    }
  }
  render();
}
function loadSample() {
  editor = new SaveEditor(generateSampleSave(), "Robin_123456789 (sample)");
  infoEditor = new SaveEditor(generateSampleInfo(), "SaveGameInfo (sample)");
  originalName = "Robin_123456789";
  render();
  toast("Sample save loaded — edit anything, export works too");
}

// Wrap a mutation: checkpoint for undo, apply, re-render chrome + section.
function mutate(fn) {
  if (!editor) return;
  editor.checkpoint();
  fn(editor);
  render();
}

function render() {
  $("#landing").style.display = editor ? "none" : "block";
  $("#app").style.display = editor ? "grid" : "none";
  if (!editor) return;
  const s = editor.summary();
  $("#save-title").textContent = `${s.farmerName} · ${s.farmName} Farm`;
  $("#save-meta").textContent =
    `${s.season} ${s.dayOfMonth}, Year ${s.year} · ${formatMoney(s.money)} · game v${s.gameVersion}` +
    (infoEditor ? " · SaveGameInfo loaded" : " · no SaveGameInfo");
  const diff = editor.diffSummary();
  $("#diff-count").textContent = diff.length ? `${diff.length} change${diff.length > 1 ? "s" : ""}` : "no changes";
  $("#btn-undo").disabled = !editor.undoStack.length;
  $("#btn-redo").disabled = !editor.redoStack.length;
  document.querySelectorAll(".nav button").forEach((b) =>
    b.classList.toggle("active", b.dataset.section === section));
  const warnings = editor.validate();
  $("#warnings").innerHTML = warnings.map((w) =>
    `<div class="warn ${w.level}">${esc(w.message)}</div>`).join("");
  renderSection();
}

const field = (label, input, hint = "") =>
  `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ""}</label>`;
const num = (id, value, attrs = "") => `<input type="number" id="${id}" value="${esc(value)}" ${attrs}>`;
const text = (id, value) => `<input type="text" id="${id}" value="${esc(value)}">`;

function renderSection() {
  const el = $("#section");
  const e = editor;
  if (section === "farmer") {
    el.innerHTML = `<h2>Farmer</h2><div class="grid2">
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
      </div>
      <div class="row">
        <button class="btn" id="f-heal">Full heal + energy</button>
        <button class="btn" id="f-rich">+100,000g</button>
        <button class="btn" id="f-lucky">Max luck day</button>
      </div>`;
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
    $("#f-heal").onclick = () => mutate(() => { e.health = e.maxHealth; e.stamina = e.maxStamina; });
    $("#f-rich").onclick = () => mutate(() => { e.money = e.money + 100000; e.totalMoneyEarned = e.totalMoneyEarned + 100000; });
    $("#f-lucky").onclick = () => mutate(() => e.dailyLuck = 0.125);
  }

  if (section === "skills") {
    const profIds = e.professionIds();
    el.innerHTML = `<h2>Skills &amp; professions</h2>` + SKILLS.map((skill) => {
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
    }).join("") + `<p class="hint">Setting a level sets XP to that level's threshold and syncs the stored level fields. Unknown profession IDs (e.g. 1.6 Mastery) are preserved.</p>`;
    el.querySelectorAll("[data-xp]").forEach((i) => i.onchange = () => mutate(() => e.setXp(i.dataset.xp, +i.value)));
    el.querySelectorAll("[data-level]").forEach((i) => i.onchange = () => mutate(() => e.setLevel(i.dataset.level, +i.value)));
    el.querySelectorAll("[data-prof]").forEach((i) => i.onchange = () => {
      const [skill, lvl] = i.dataset.prof.split(":");
      mutate(() => e.setProfession(skill, +lvl, i.value === "" ? null : +i.value));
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
      const heartStr = "♥".repeat(Math.min(hearts, max)) + "♡".repeat(Math.max(0, max - hearts));
      return `<tr data-npc="${esc(npc.name)}">
        <td><strong>${esc(npc.name)}</strong><small>${npc.birthdaySeason} ${npc.birthdayDay}${npc.marriageCandidate ? " · marriage candidate" : ""}${entry ? "" : " · not met"}</small></td>
        <td class="hearts" title="${hearts}/${max} hearts">${heartStr}</td>
        <td><input type="number" data-points="${esc(npc.name)}" value="${points}" min="0" max="3749"></td>
        <td><input type="range" data-hearts="${esc(npc.name)}" min="0" max="${max}" value="${Math.min(hearts, max)}"></td>
        <td><select data-status="${esc(npc.name)}" ${entry ? "" : "disabled"}>
          ${["Friendly","Dating","Engaged","Married","Divorced","Roommate"].map((s) =>
            `<option ${s === status ? "selected" : ""}>${s}</option>`).join("")}
        </select></td></tr>`;
    }).join("");
    el.innerHTML = `<h2>Relationships</h2>
      <div class="row"><input type="search" id="npc-search" placeholder="Search villagers… ( / )">
      <button class="btn" id="all-friends">Everyone: 10 hearts</button></div>
      <p class="hint">250 points = 1 heart. Status changes are cosmetic here — marriage/roommate also needs the in-game event to move them in.</p>
      <table class="tbl"><thead><tr><th>Villager</th><th>Hearts</th><th>Points</th><th>Set hearts</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
    $("#npc-search").oninput = (ev) => {
      const q = ev.target.value.toLowerCase();
      el.querySelectorAll("tbody tr").forEach((tr) =>
        tr.style.display = tr.dataset.npc.toLowerCase().includes(q) ? "" : "none");
    };
    el.querySelectorAll("[data-points]").forEach((i) => i.onchange = () =>
      mutate(() => e.setFriendshipPoints(i.dataset.points, +i.value)));
    el.querySelectorAll("[data-hearts]").forEach((i) => i.onchange = () =>
      mutate(() => e.setFriendshipPoints(i.dataset.hearts, pointsForHearts(+i.value))));
    el.querySelectorAll("[data-status]").forEach((i) => i.onchange = () =>
      mutate(() => e.setFriendshipStatus(i.dataset.status, i.value)));
    $("#all-friends").onclick = () => mutate(() => {
      for (const npc of NPCS) e.setFriendshipPoints(npc.name, pointsForHearts(maxHeartsFor(npc, entries.get(npc.name)?.status)));
    });
  }

  if (section === "inventory") {
    const slots = e.inventory();
    el.innerHTML = `<h2>Inventory <small>(${slots.filter((s) => !s.empty).length}/${slots.length} slots, backpack ${e.maxItems})</small></h2>
      <div class="slots">${slots.map((s) => s.empty
        ? `<div class="slot empty"><span>${s.index + 1}</span>empty</div>`
        : `<div class="slot">
            <strong>${esc(s.name)}</strong><small>${esc(s.type)}${s.known ? "" : " · not in catalog (preserved)"}</small>
            <label>Stack <input type="number" data-stack="${s.index}" value="${s.stack}" min="1" max="999"></label>
            <label>Quality <select data-quality="${s.index}">
              ${[0,1,2,4].map((q) => `<option value="${q}" ${q === s.quality ? "selected" : ""}>${QUALITY[q]}</option>`).join("")}
            </select></label>
            <button class="btn danger" data-remove="${s.index}">Remove</button>
          </div>`).join("")}</div>
      <h3>Add item</h3>
      <div class="row">
        <input type="search" id="item-search" placeholder="Search ${ITEMS.length} items…">
        <select id="item-cat"><option value="">all categories</option>
          ${ITEM_CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select>
        <input type="number" id="item-stack" value="1" min="1" max="999" title="stack">
        <select id="item-quality">${[0,1,2,4].map((q) => `<option value="${q}">${QUALITY[q]}</option>`).join("")}</select>
      </div>
      <div id="item-results" class="item-results"></div>
      <p class="hint">Added items clone an existing Object node from your save when possible, so fields stay game-shaped. Tools/weapons/hats aren't in the catalog yet — existing ones are preserved untouched.</p>`;
    el.querySelectorAll("[data-stack]").forEach((i) => i.onchange = () => mutate(() => e.setItemStack(+i.dataset.stack, +i.value)));
    el.querySelectorAll("[data-quality]").forEach((i) => i.onchange = () => mutate(() => e.setItemQuality(+i.dataset.quality, +i.value)));
    el.querySelectorAll("[data-remove]").forEach((i) => i.onclick = () => mutate(() => e.removeItem(+i.dataset.remove)));
    const drawItems = () => {
      const q = $("#item-search").value.toLowerCase();
      const cat = $("#item-cat").value;
      const hits = ITEMS.filter((i) => (!cat || i.category === cat) && i.name.toLowerCase().includes(q)).slice(0, 60);
      $("#item-results").innerHTML = hits.map((i) =>
        `<button class="chip" data-add="${i.id}">${esc(i.name)} <small>${i.category}</small></button>`).join("")
        || `<p class="hint">No matches.</p>`;
      el.querySelectorAll("[data-add]").forEach((b) => b.onclick = () =>
        mutate(() => e.addItem(b.dataset.add, +$("#item-stack").value, +$("#item-quality").value)));
    };
    $("#item-search").oninput = drawItems;
    $("#item-cat").onchange = drawItems;
    drawItems();
  }

  if (section === "farm") {
    const animals = e.animals();
    const pets = e.pets();
    el.innerHTML = `<h2>Farm &amp; world</h2><div class="grid2">
      ${field("Season", `<select id="w-season">${SEASONS.map((s) => `<option ${s === e.season ? "selected" : ""}>${s}</option>`).join("")}</select>`)}
      ${field("Day (1–28)", num("w-day", e.dayOfMonth, 'min="1" max="28"'))}
      ${field("Year", num("w-year", e.year, 'min="1"'))}
      ${field("Weather tomorrow", `<select id="w-weather">${WEATHERS.map((w) => `<option value="${w.id}" ${w.id === e.weatherTomorrow ? "selected" : ""}>${w.name}</option>`).join("")}</select>`, e.weatherTomorrow ? `current: ${esc(e.weatherTomorrow)}` : "not set in save")}
      ${field("Farm type", `<select id="w-farm">${FARM_TYPES.map((f, i) => `<option value="${i}" ${i === e.whichFarm ? "selected" : ""}>${f}</option>`).join("")}</select>`, "⚠ swaps the map only — buildings/objects keep coordinates and may end up out of bounds")}
      </div>
      <p class="hint">Changing the date does not rerun overnight processing (crops, mail, decay). Sleep in-game to settle the world.</p>
      <h3>Animals (${animals.length})</h3>
      ${animals.length ? `<table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Age (days)</th><th>Happiness</th><th>Friendship /1000</th></tr></thead>
        <tbody>${animals.map((a) => `<tr><td><strong>${esc(a.name)}</strong></td><td>${esc(a.type)}</td><td>${a.age}</td><td>${a.happiness}/255</td>
        <td><input type="number" data-animal="${esc(a.name)}" value="${a.friendship}" min="0" max="1000"></td></tr>`).join("")}</tbody></table>`
        : `<p class="hint">No farm animals found in this save.</p>`}
      <h3>Pets (${pets.length})</h3>
      ${pets.length ? pets.map((p) => `<p>${esc(p.name)} the ${esc(p.type)} — friendship ${p.friendship}/1000 (${(p.friendship / 200).toFixed(1)} hearts)</p>`).join("")
        : `<p class="hint">No pet found.</p>`}`;
    $("#w-season").onchange = (ev) => mutate(() => e.season = ev.target.value);
    $("#w-day").onchange = (ev) => mutate(() => e.dayOfMonth = +ev.target.value);
    $("#w-year").onchange = (ev) => mutate(() => e.year = +ev.target.value);
    $("#w-weather").onchange = (ev) => mutate(() => {
      if (!e.setWeatherTomorrow(ev.target.value)) toast("Legacy numeric weather in this save — left untouched", "err");
    });
    $("#w-farm").onchange = (ev) => mutate(() => e.whichFarm = +ev.target.value);
    el.querySelectorAll("[data-animal]").forEach((i) => i.onchange = () =>
      mutate(() => e.setAnimalFriendship(i.dataset.animal, +i.value)));
  }

  if (section === "progress") {
    const bundles = e.bundles();
    const quests = e.quests();
    const ach = e.achievementIds();
    el.innerHTML = `<h2>Progress</h2>
      <h3>Community Center bundles</h3>
      ${bundles ? `<p class="hint">${bundles.entries.filter((b) => b.complete).length}/${bundles.entries.length} bundles complete ·
        rooms complete: ${bundles.areasComplete.filter(Boolean).length}/${bundles.areasComplete.length}.
        Viewer only in v1 — flipping donation flags without the room-completion logic can strand rewards.</p>
        <div class="grid2">${Object.entries(BUNDLE_ROOMS).map(([room, names]) =>
          `<div class="card"><strong>${room}</strong><ul>${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>`).join("")}</div>
        <details><summary>Raw bundle slots</summary><p class="mono">${bundles.entries.map((b) =>
          `#${b.id}: ${b.donated}/${b.slots}${b.complete ? " ✓" : ""}`).join(" · ")}</p></details>`
        : `<p class="hint">No Community Center data found (Joja route, or not started).</p>`}
      <h3>Quest log (${quests.length})</h3>
      ${quests.length ? quests.map((q) => `<div class="card"><strong>${esc(q.title)}</strong>
        <small>${esc(q.type)}${q.daily ? " · daily" : ""}${q.completed ? " · completed" : ""}${q.daysLeft ? ` · ${q.daysLeft}d left` : ""}${q.moneyReward ? ` · ${formatMoney(q.moneyReward)}` : ""}</small>
        <p>${esc(q.objective)}</p><p class="hint">${esc(q.description)}</p></div>`).join("")
        : `<p class="hint">No active quests.</p>`}
      <h3>Achievements</h3>
      <p class="hint">${ach.length} achievement IDs in save: <span class="mono">${ach.join(", ") || "none"}</span>.
      ID→name mapping is only partially verified (Full Shipment = 34), so this stays a viewer until the full table is confirmed against game data.</p>
      <details><summary>All ${ACHIEVEMENT_NAMES.length} achievement names</summary>
      <p>${ACHIEVEMENT_NAMES.map(esc).join(" · ")}</p></details>`;
  }

  if (section === "export") {
    const diff = e.diffSummary();
    el.innerHTML = `<h2>Review &amp; export</h2>
      ${diff.length ? `<table class="tbl"><thead><tr><th>Change</th><th>From</th><th>To</th></tr></thead>
        <tbody>${diff.map((c) => `<tr><td>${esc(c.label)}</td><td>${esc(c.from)}</td><td><strong>${esc(c.to)}</strong></td></tr>`).join("")}</tbody></table>`
        : `<p class="hint">No changes yet — the exported file would be a faithful re-serialization of the original.</p>`}
      <div class="row">
        <button class="btn primary" id="x-main">Download edited save</button>
        ${infoEditor ? `<button class="btn" id="x-info">Download SaveGameInfo (mirrored)</button>` : ""}
        <button class="btn" id="x-backup">Download original backup</button>
      </div>
      <ol class="steps">
        <li>Keep the backup somewhere safe.</li>
        <li>Replace the main file in your save folder with the edited one — <strong>same filename, no extension</strong>.</li>
        ${infoEditor ? `<li>Replace <code>SaveGameInfo</code> too, so the load menu matches.</li>` : `<li>No SaveGameInfo was loaded; the load menu may show stale name/money until you sleep once in-game.</li>`}
        <li>Load the game and sleep once to let the world settle.</li>
      </ol>
      <p class="hint">Everything happens locally in your browser. Your save is never uploaded anywhere.</p>`;
    $("#x-main").onclick = () => { download(originalName, e.serialize()); toast("Edited save downloaded"); };
    const infoBtn = $("#x-info");
    if (infoBtn) infoBtn.onclick = () => { mirrorToInfo(e, infoEditor); download("SaveGameInfo", infoEditor.serialize()); toast("SaveGameInfo downloaded"); };
    $("#x-backup").onclick = () => download(originalName + ".backup", e.originalText);
  }
}

// ---- chrome wiring ----
document.querySelectorAll(".nav button").forEach((b) =>
  b.onclick = () => { section = b.dataset.section; render(); });
$("#btn-undo").onclick = () => { if (editor?.undo()) render(); };
$("#btn-redo").onclick = () => { if (editor?.redo()) render(); };
$("#btn-sample").onclick = loadSample;
$("#btn-sample2")?.addEventListener("click", loadSample);
const fileInput = $("#file-input");
$("#btn-open").onclick = () => fileInput.click();
fileInput.onchange = () => loadFiles([...fileInput.files]);
for (const ev of ["dragover", "dragenter"]) document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
for (const ev of ["dragleave", "drop"]) document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.remove("dragging"); });
document.addEventListener("drop", (e) => loadFiles([...e.dataTransfer.files]));
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (editor?.undo()) render(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); if (editor?.redo()) render(); }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    const s = $("#npc-search") || $("#item-search");
    if (s) { e.preventDefault(); s.focus(); }
  }
  const sections = ["farmer", "skills", "relationships", "inventory", "farm", "progress", "export"];
  if (e.altKey && /^[1-7]$/.test(e.key)) { section = sections[+e.key - 1]; render(); }
});
render();
if (location.hash === "#sample") loadSample();
if (location.hash === "#sample-skills") { loadSample(); section = "skills"; render(); }
if (location.hash === "#sample-relationships") { loadSample(); section = "relationships"; render(); }
