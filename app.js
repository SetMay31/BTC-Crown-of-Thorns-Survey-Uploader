// Crown of Thorns Starfish (COTS) SCUBA Survey — single-page PWA
// One dive survey = shared metadata + N Crown of Thorns observations.
// Persists drafts to localStorage; syncs completed surveys to a Google Apps
// Script web app that writes one row per COTS to a single shared Sheet tab.
//
// Built to match the Sea Slug / Shark / EMP uploaders (Black Turtle
// Conservation). Substrate selection and the Hard Coral details flow are
// identical to the EMP Uploader.

/* =========================================================================
 *  REFERENCE DATA
 * ========================================================================= */

// Dive sites (Koh Tao / Koh Phangan area) — same list as the Sea Slug survey.
// Surveyors can append device-local custom sites via the picker's "+ Add new".
const DEFAULT_DIVE_SITES = [
  "Aow Leuk",
  "Aow Mao",
  "Buoyancy World",
  "BTD Reef",
  "Buddha Point",
  "Chalok Bay",
  "Chumphon Pinnacle",
  "Green Rock",
  "Hin Fai",
  "Hin Pee Wee",
  "Hin Wong Pinnacle",
  "HTMS Sattakut",
  "HTMS Suphairin",
  "Japanese Gardens",
  "Junkyard",
  "King Kong Rocks",
  "Laem Thian",
  "Lighthouse",
  "Mae Haad",
  "Mango Bay",
  "No Name Pinnacle",
  "Red Rock",
  "Sail Rock",
  "Shark Island",
  "Southwest Pinnacle",
  "Tanote Bay",
  "Tao Tong",
  "Twins",
  "White Rock",
];

// Site Region — habitat / zone type. Same fixed list as the Sea Slug survey.
// "Other (Please Specify)" reveals a free-text box folded into the stored value.
const SITE_REGION_OTHER = "Other (Please Specify)";
const SITE_REGIONS = [
  "Artificial Reef",
  "Caves",
  "Coral Reef",
  "Main Site",
  "Muck",
  "NA",
  "Pinnacle",
  "Reef Wall",
  "Reef Wall (North)",
  "Reef Wall (East)",
  "Reef Wall (South)",
  "Reef Wall (West)",
  "Rubble",
  "Sand",
  "Shipwreck",
  SITE_REGION_OTHER,
];

// Current — survey-level dropdown.
const CURRENT_OPTIONS = ["Absent", "Current", "Low", "Medium", "High", "NA"];

// Visibility — survey-level dropdown.
const VISIBILITY_OPTIONS = ["Low", "Average", "Good", "NA"];

// Behaviour codes per COTS (single select pills).
const BEHAVIOUR_OPTIONS = [
  ["F", "Feeding"],
  ["M", "Moving"],
  ["R", "Resting"],
  ["NA", "NA"],
];

// Removed (Y/N) per COTS (single select pills).
const REMOVED_OPTIONS = [
  ["Y", "Yes"],
  ["N", "No"],
];

// Substrate types — identical to the EMP Uploader. One selection per COTS.
// needsHC → opens the Hard Coral details modal (growth / health / genus).
// needsText → opens the "Other" free-text modal.
const SUBSTRATE_TYPES = [
  // Abiotic
  { code: "SI", name: "Silt", group: "abiotic" },
  { code: "SD", name: "Sand", group: "abiotic" },
  { code: "RB", name: "Rubble", group: "abiotic" },
  { code: "RC", name: "Rock", group: "abiotic" },
  { code: "AR", name: "Artificial Reef", group: "abiotic" },
  { code: "TR", name: "Trash", group: "abiotic" },
  // Biotic
  { code: "SC", name: "Soft Coral", group: "biotic" },
  { code: "SP", name: "Sponge", group: "biotic" },
  { code: "NIA", name: "Nutrient Indicator Algae", group: "biotic" },
  { code: "OTH", name: "Other", group: "biotic", needsText: true },
  { code: "HC", name: "Hard Coral", group: "biotic", needsHC: true },
];

// Hard Coral growth forms — identical to EMP.
const HC_GROWTH = [
  ["B", "Branching"],
  ["C", "Corymbose"],
  ["D", "Digitate"],
  ["E", "Encrusting"],
  ["F", "Foliose"],
  ["L", "Laminar"],
  ["M", "Massive"],
  ["R", "Solitary"],
  ["S", "Submassive"],
  ["T", "Tabulate"],
  ["U", "Unknown"],
];

// Coral genus codes grouped by Tax tier — identical to EMP. The HC modal
// narrows the genus picker by tier so the surveyor doesn't scroll one giant list.
const HC_GENUS_TIERS = {
  "Tax I":   ["ACRO", "POCI", "DUNC", "DIPL", "LOBO", "GONIO", "HYDN", "PAVO", "PECT", "MERU", "PACH", "GARD", "GALA", "PORI", "MONT", "STYL", "FIMB", "PLER"],
  "Tax II":  ["ASTR", "TURB", "CAUL", "DIPS", "PLES", "CYPH", "ECHINOPO", "OXYP", "FUNG", "DANA", "PLEU", "CTEN", "HERP", "POLY", "CYCL", "LITH", "PODA", "SAND"],
  "Tax III": ["ACAN", "ECHINOPH", "PSAM", "COSC", "LEPTA", "PSEU", "LEPTOS", "FAVI", "GONIA", "PARA", "PLAT", "LEPTOR", "TUBA", "CLAD"],
};

const HC_HEALTH = [
  ["H", "Healthy"],
  ["PBL", "Partially Bleached"],
  ["FBL", "Fully Bleached"],
  ["RKC", "Recently Killed Coral"],
  ["DC", "Dead Coral"],
];

// Exact Google Sheet column headers from the master "COT data" sheet, in order.
// Row objects are keyed by these strings so the Apps Script maps straight onto
// the sheet without any schema translation. The sheet's final "Calculation"
// column is intentionally omitted — it holds a formula the team maintains, so we
// never write to it.
const SHEET_HEADERS = [
  "Surveyor",
  "N. of surveyors",
  "Date (day 00)",
  "Date (month 00)",
  "Date (year 0000)",
  "Dive Site",
  "Location within dive site (Direction, type of environment)",
  "Current",
  "Visibility",
  "Temperature (C)",
  "Survey start time",
  "COT number",
  "Depth",
  "Substrate type",
  "Substrate growth form",
  "Substrate Health",
  "Substrate genus",
  "Length (cm)",
  "Length Central Disc (cm)",
  "N. of arms",
  "Behaviour (Feeding. Resting. Moving)",
  "Removed (Y/N)",
  "Comment",
];

/* =========================================================================
 *  STORAGE KEYS
 * ========================================================================= */

const LS_DRAFT = "cots:draft";
const LS_QUEUE = "cots:queue";
const LS_SETTINGS = "cots:settings";
const LS_CUSTOM_SITES = "cots:customDiveSites";

// Baked-in Apps Script Web App endpoint for the BTC team's shared master COTS
// Sheet ("COT data"). Deployed from apps-script.gs; can be overridden per-device
// in Settings ⚙. Leaving it blank just means sync is off until a URL is
// provided — exports still work.
const DEFAULT_SYNC_URL = "https://script.google.com/macros/s/AKfycbxv-K647AMxWChahvAKCdRqDPqgvp-0upeSjBrFI7UdQJi4JZXa9ZyRwtvPDb1QBeE/exec";

// Shared secret token sent in every submission payload. Must match the
// SYNC_SECRET constant in apps-script.gs. Rotate by regenerating, updating
// both files, redeploying the script and bumping the sw.js CACHE_VERSION.
const SYNC_SECRET = "c0f3a71b-5d28-46e9-8b14-2a7f9c3e6d40-cots1";

/* =========================================================================
 *  STATE
 * ========================================================================= */

const state = {
  draft: null,
  queue: [],
  settings: { syncUrl: "", autoSync: true },
  current: "setup",
  expandedCots: null, // id of the COTS card currently expanded
};

function newDraft() {
  return {
    id: cryptoId(),
    createdAt: new Date().toISOString(),
    metadata: {
      numberOfSurveyors: "",
      surveyorNames: [],
      date: "", // ISO "YYYY-MM-DD"; split into DD/MM/YYYY for the Sheet
      diveSite: "",
      siteRegion: "",
      siteRegionOther: "",
      current: "",
      visibility: "",
      temperature: "",
    },
    cots: [],
    submitted: false,
  };
}

function newCots() {
  return {
    id: cryptoId(),
    time: "",
    depthFound: "",
    substrate: null,    // { code, growth?, health?, genus?, text? }
    length: "",         // whole cm
    centralDisc: "",    // whole cm
    arms: "",           // integer
    behaviour: "",      // F | M | R | NA
    removed: "",        // Y | N
    comment: "",        // optional free text
  };
}

function cryptoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/* =========================================================================
 *  PERSISTENCE
 * ========================================================================= */

function saveDraft() {
  if (state.draft) localStorage.setItem(LS_DRAFT, JSON.stringify(state.draft));
}
function loadDraft() {
  const raw = localStorage.getItem(LS_DRAFT);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (!d.cots) d.cots = [];
    if (!d.metadata) d.metadata = {};
    if (!Array.isArray(d.metadata.surveyorNames)) d.metadata.surveyorNames = [];
    if (typeof d.submitted !== "boolean") d.submitted = false;
    return d;
  } catch { return null; }
}
function clearDraft() {
  localStorage.removeItem(LS_DRAFT);
  state.draft = null;
}
function saveQueue() { localStorage.setItem(LS_QUEUE, JSON.stringify(state.queue)); }
function loadQueue() {
  const raw = localStorage.getItem(LS_QUEUE);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}
function loadCustomSites() {
  try { return JSON.parse(localStorage.getItem(LS_CUSTOM_SITES) || "[]"); }
  catch { return []; }
}
function saveCustomSites(list) {
  localStorage.setItem(LS_CUSTOM_SITES, JSON.stringify(list));
}
function getAllDiveSites() {
  const seen = new Set();
  const out = [];
  [...DEFAULT_DIVE_SITES, ...loadCustomSites()].forEach((s) => {
    const trimmed = (s || "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(trimmed);
  });
  return out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
function addCustomSite(name) {
  const trimmed = (name || "").trim();
  if (!trimmed) return false;
  const all = getAllDiveSites().map((s) => s.toLowerCase());
  if (all.includes(trimmed.toLowerCase())) return false;
  const custom = loadCustomSites();
  custom.push(trimmed);
  saveCustomSites(custom);
  return true;
}

function saveSettings() { localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings)); }
function loadSettings() {
  const defaults = { syncUrl: DEFAULT_SYNC_URL, autoSync: true };
  const raw = localStorage.getItem(LS_SETTINGS);
  if (!raw) return defaults;
  try { return { ...defaults, ...JSON.parse(raw) }; }
  catch { return defaults; }
}

/* =========================================================================
 *  ROUTING / RENDER
 * ========================================================================= */

const $app = () => document.getElementById("app");

function renderTpl(id) {
  const tpl = document.getElementById(id);
  const node = tpl.content.firstElementChild.cloneNode(true);
  $app().innerHTML = "";
  $app().appendChild(node);
  return node;
}

function go(screen) {
  state.current = screen;
  document.querySelectorAll("#survey-tabs .tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.screen === screen);
  });
  const tabs = document.getElementById("survey-tabs");
  tabs.classList.toggle("hidden", screen === "setup");
  if (screen === "setup") renderSetup();
  else if (screen === "info") renderInfo();
  else if (screen === "cots") renderCotsList();
  else if (screen === "review") renderReview();
}

/* =========================================================================
 *  DIVE SITE PICKER — strict <select> + "+ Add new site" affordance.
 *  Same pattern as the EMP / Shark / Sea Slug uploaders.
 * ========================================================================= */

function attachDiveSitePicker(select, initialValue) {
  if (!select || select.tagName !== "SELECT") return;

  function rebuildOptions(selectedValue) {
    const placeholder = select.querySelector('option[value=""]');
    select.innerHTML = "";
    if (placeholder) select.appendChild(placeholder);
    const sites = getAllDiveSites();
    if (selectedValue && !sites.includes(selectedValue)) sites.push(selectedValue);
    sites
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
      .forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s;
        select.appendChild(opt);
      });
    if (selectedValue) select.value = selectedValue;
  }
  rebuildOptions(initialValue || "");

  const host = select.closest("label") || select.parentNode;
  const addRow = document.createElement("div");
  addRow.className = "dive-site-add-row";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "dive-site-add";
  addBtn.textContent = "+ Add new site";

  const addForm = document.createElement("div");
  addForm.className = "dive-site-add-form hidden";
  const newInput = document.createElement("input");
  newInput.type = "text";
  newInput.maxLength = 60;
  newInput.placeholder = "New site name";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "primary";
  saveBtn.textContent = "Save";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "ghost";
  cancelBtn.textContent = "Cancel";
  addForm.append(newInput, saveBtn, cancelBtn);

  addBtn.addEventListener("click", () => {
    addBtn.classList.add("hidden");
    addForm.classList.remove("hidden");
    newInput.focus();
  });
  cancelBtn.addEventListener("click", () => {
    addForm.classList.add("hidden");
    addBtn.classList.remove("hidden");
    newInput.value = "";
  });
  function commitNew() {
    const name = newInput.value.trim();
    if (!name) return;
    const added = addCustomSite(name);
    rebuildOptions(name);
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    if (added) toast(`Added "${name}" to site list.`);
    else toast(`"${name}" is already in the site list — selected.`);
    addForm.classList.add("hidden");
    addBtn.classList.remove("hidden");
    newInput.value = "";
  }
  saveBtn.addEventListener("click", commitNew);
  newInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commitNew(); }
    if (e.key === "Escape") { cancelBtn.click(); }
  });

  addRow.append(addBtn, addForm);
  host.appendChild(addRow);
}

/* =========================================================================
 *  SETUP / INFO SHARED FIELD WIRING
 * ========================================================================= */

// Wire the native date picker and default to today. Stores ISO "YYYY-MM-DD"
// in m.date; the DD/MM/YYYY split happens only when building Sheet rows.
function setupDateFields(form, m) {
  const dateInp = form.querySelector('[name="date"]');
  if (!dateInp) return;
  if (!m.date) m.date = todayISO();
  dateInp.value = m.date;
}

function todayISO() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

// Split an ISO "YYYY-MM-DD" date into { dd, mm, yyyy } strings (blank if unset).
function splitDate(iso) {
  const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!mt) return { dd: "", mm: "", yyyy: "" };
  return { yyyy: mt[1], mm: mt[2], dd: mt[3] };
}

// Populate a fixed-list dropdown once (skips if already filled).
function fillSelect(sel, options, value) {
  if (sel && sel.options.length <= 1) {
    options.forEach((o) => sel.appendChild(new Option(o, o)));
  }
  if (sel) sel.value = value || "";
}

// Populate the Site Region dropdown + wire the "Other" free-text reveal.
function setupRegionField(form, m, onChange) {
  const sel = form.querySelector('[name="siteRegion"]');
  const otherInput = form.querySelector('[name="siteRegionOther"]');
  fillSelect(sel, SITE_REGIONS, m.siteRegion);
  if (otherInput) otherInput.value = m.siteRegionOther || "";
  function syncOther() {
    const show = sel && sel.value === SITE_REGION_OTHER;
    const wrap = otherInput && otherInput.closest(".region-other-wrap");
    if (wrap) wrap.classList.toggle("hidden", !show);
  }
  syncOther();
  if (sel) sel.addEventListener("change", () => { syncOther(); if (onChange) onChange(); });
  if (otherInput && onChange) otherInput.addEventListener("input", onChange);
}

// Number of surveyors → render that many first-name inputs.
//
// Editing the count is NON-DESTRUCTIVE: existing names are preserved for the
// positions that remain (7→6 keeps the first 6; 5→6 keeps 5 + one blank box).
// We never drop names while the count box is mid-edit (e.g. momentarily blank),
// and only trim the trailing extras once a new number is committed (on change).
function setupSurveyorNames(form, m, onChange) {
  const numInput = form.querySelector('[name="numberOfSurveyors"]');
  const namesWrap = form.querySelector(".surveyor-names");
  if (!numInput || !namesWrap) return;
  if (!Array.isArray(m.surveyorNames)) m.surveyorNames = [];

  // Clamped count, or null while the box is blank/invalid mid-edit.
  function parseCount() {
    const raw = parseInt(numInput.value, 10);
    if (isNaN(raw)) return null;
    return Math.max(0, Math.min(20, raw));
  }

  function render() {
    const n = parseCount();
    // While blank, keep showing the boxes we already have (don't erase).
    const visible = n == null ? m.surveyorNames.length : n;
    // Grow the backing array if needed; never shrink here.
    while (m.surveyorNames.length < visible) m.surveyorNames.push("");

    namesWrap.innerHTML = "";
    if (visible === 0) { namesWrap.classList.add("hidden"); return; }
    namesWrap.classList.remove("hidden");
    for (let i = 0; i < visible; i++) {
      const label = document.createElement("label");
      label.className = "surveyor-name-field";
      const span = document.createElement("span");
      span.textContent = `Surveyor ${i + 1} — first name`;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.maxLength = 40;
      inp.placeholder = "e.g. Seth";
      inp.value = m.surveyorNames[i] || "";
      inp.addEventListener("input", () => {
        m.surveyorNames[i] = inp.value;
        if (onChange) onChange();
      });
      label.append(span, inp);
      namesWrap.appendChild(label);
    }
  }

  // Once a real number is committed, drop any trailing names beyond it.
  function commitCount() {
    const n = parseCount();
    if (n == null) return;
    if (m.surveyorNames.length > n) m.surveyorNames.length = n;
    render();
    if (onChange) onChange();
  }

  numInput.addEventListener("input", () => { render(); if (onChange) onChange(); });
  numInput.addEventListener("change", commitCount);
  render();
}

/* =========================================================================
 *  SETUP SCREEN
 * ========================================================================= */

function renderSetup() {
  const node = renderTpl("tpl-setup");
  const form = node.querySelector("#setup-form");
  const resumeBtn = node.querySelector("#resume-btn");

  const existing = loadDraft();
  const m = existing ? existing.metadata : newDraft().metadata;

  if (existing) {
    resumeBtn.classList.remove("hidden");
    resumeBtn.addEventListener("click", () => {
      state.draft = existing;
      saveDraft();
      go("cots");
    });
  }

  form.querySelector('[name="numberOfSurveyors"]').value = m.numberOfSurveyors || "";
  form.querySelector('[name="temperature"]').value = m.temperature || "";

  setupSurveyorNames(form, m);
  setupDateFields(form, m);
  attachDiveSitePicker(form.querySelector('[name="diveSite"]'), m.diveSite || "");
  setupRegionField(form, m);
  fillSelect(form.querySelector('[name="current"]'), CURRENT_OPTIONS, m.current);
  fillSelect(form.querySelector('[name="visibility"]'), VISIBILITY_OPTIONS, m.visibility);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const count = Math.max(0, Math.min(20, parseInt((fd.get("numberOfSurveyors") || "").toString(), 10) || 0));
    const meta = {
      numberOfSurveyors: (fd.get("numberOfSurveyors") || "").toString().trim(),
      surveyorNames: m.surveyorNames.slice(0, count).map((s) => (s || "").trim()),
      date: (fd.get("date") || "").toString(),
      diveSite: (fd.get("diveSite") || "").toString(),
      siteRegion: (fd.get("siteRegion") || "").toString(),
      siteRegionOther: (fd.get("siteRegionOther") || "").toString().trim(),
      current: (fd.get("current") || "").toString(),
      visibility: (fd.get("visibility") || "").toString(),
      temperature: (fd.get("temperature") || "").toString().trim(),
    };
    const err = metadataError(meta);
    if (err) { toast(err); return; }

    if (!state.draft) state.draft = newDraft();
    state.draft.metadata = meta;
    saveDraft();
    go("cots");
  });
}

// Returns an error string if required metadata is missing, else null.
function metadataError(meta) {
  if (!meta.numberOfSurveyors || parseInt(meta.numberOfSurveyors, 10) < 1)
    return "Enter the number of surveyors.";
  if (!meta.surveyorNames.length || meta.surveyorNames.some((n) => !n))
    return "Enter every surveyor's first name.";
  if (!meta.date) return "Choose the survey date.";
  if (!meta.diveSite) return "Choose a dive site.";
  if (!meta.siteRegion) return "Choose a site region.";
  if (meta.siteRegion === SITE_REGION_OTHER && !meta.siteRegionOther)
    return "Specify the site region (you chose Other).";
  if (!meta.current) return "Choose the current.";
  if (!meta.visibility) return "Choose the visibility.";
  if (meta.temperature === "") return "Enter the water temperature.";
  return null;
}

/* =========================================================================
 *  INFO SCREEN (auto-saving metadata editor)
 * ========================================================================= */

function renderInfo() {
  if (!state.draft) return go("setup");
  const node = renderTpl("tpl-info");
  const form = node.querySelector("#info-form");
  const savedIndicator = node.querySelector("#info-saved");
  const m = state.draft.metadata;

  form.querySelector('[name="numberOfSurveyors"]').value = m.numberOfSurveyors || "";
  form.querySelector('[name="temperature"]').value = m.temperature || "";

  let savedTimer = null;
  function flashSaved() {
    if (!savedIndicator) return;
    savedIndicator.textContent = "Saved ✓";
    savedIndicator.classList.add("flash");
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => {
      savedIndicator.textContent = "Changes save automatically.";
      savedIndicator.classList.remove("flash");
    }, 1400);
  }

  function persist() {
    const fd = new FormData(form);
    m.numberOfSurveyors = (fd.get("numberOfSurveyors") || "").toString().trim();
    m.date = (fd.get("date") || "").toString();
    m.diveSite = (fd.get("diveSite") || "").toString();
    m.siteRegion = (fd.get("siteRegion") || "").toString();
    m.siteRegionOther = (fd.get("siteRegionOther") || "").toString().trim();
    m.current = (fd.get("current") || "").toString();
    m.visibility = (fd.get("visibility") || "").toString();
    m.temperature = (fd.get("temperature") || "").toString().trim();
    // surveyorNames are mutated directly by their widgets.
    saveDraft();
    flashSaved();
  }

  setupSurveyorNames(form, m, persist);
  setupDateFields(form, m);
  attachDiveSitePicker(form.querySelector('[name="diveSite"]'), m.diveSite || "");
  setupRegionField(form, m, persist);
  fillSelect(form.querySelector('[name="current"]'), CURRENT_OPTIONS, m.current);
  fillSelect(form.querySelector('[name="visibility"]'), VISIBILITY_OPTIONS, m.visibility);

  form.querySelector('[name="temperature"]').addEventListener("input", persist);
  form.querySelector('[name="date"]').addEventListener("change", persist);
  form.querySelector('[name="diveSite"]').addEventListener("change", persist);
  form.querySelector('[name="current"]').addEventListener("change", persist);
  form.querySelector('[name="visibility"]').addEventListener("change", persist);
}

/* =========================================================================
 *  COTS SCREEN — collapsible list of per-COTS cards
 * ========================================================================= */

function renderCotsList() {
  if (!state.draft) return go("setup");
  const node = renderTpl("tpl-cots");

  const countPill = node.querySelector("#cots-count");
  const list = node.querySelector("#cots-list");
  const addBtn = node.querySelector("#add-cots");

  function refreshCount() {
    const n = state.draft.cots.length;
    countPill.textContent = `${n} COTS`;
  }
  refreshCount();

  function renderList() {
    list.innerHTML = "";
    if (state.draft.cots.length === 0) {
      const hint = document.createElement("div");
      hint.className = "empty-hint";
      hint.textContent = "No COTS logged yet. Tap “+ Add a COTS” when you spot your first Crown of Thorns.";
      list.appendChild(hint);
      return;
    }
    state.draft.cots.forEach((c, idx) => {
      list.appendChild(buildCotsCard(c, idx, () => {
        refreshCount();
        renderList();
      }));
    });
  }
  renderList();

  addBtn.addEventListener("click", () => {
    const c = newCots();
    state.draft.cots.push(c);
    state.expandedCots = c.id;
    saveDraft();
    refreshCount();
    renderList();
  });

  node.querySelector("#no-cots").addEventListener("click", openNoCotsModal);
}

/* =========================================================================
 *  "NO COTS SPOTTED" — submit one summary row
 *  Per-COTS columns are recorded as "NA".
 * ========================================================================= */

function openNoCotsModal() {
  if (!state.draft) return;
  if (state.draft.submitted) { toast("This survey has already been submitted."); return; }
  const metaErr = metadataError(state.draft.metadata);
  if (metaErr) { toast(metaErr + " (fill the Info tab first)."); return; }
  if (state.draft.cots.length > 0) {
    toast("You have COTS logged — submit those via Review, or remove them first.");
    return;
  }

  const node = renderModal("tpl-nocots-modal");
  const timeInp = node.querySelector("#nocots-time");
  const now = new Date();
  timeInp.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  node.querySelector('[data-action="cancel"]').addEventListener("click", () => closeModal(node));
  node.querySelector('[data-action="confirm"]').addEventListener("click", () => {
    const time = timeInp.value;
    const comment = (node.querySelector("#nocots-comment").value || "").trim();
    closeModal(node);
    submitNoCotsSurvey(time, comment);
  });
}

// Build the single "no COTS" row — every per-COTS column is "NA".
function buildNoCotsRow(draft, time, comment) {
  return [{
    ...baseMetaRow(draft.metadata),
    "Survey start time": time || "",
    "COT number": "",
    "Depth": "NA",
    "Substrate type": "NA",
    "Substrate growth form": "NA",
    "Substrate Health": "NA",
    "Substrate genus": "NA",
    "Length (cm)": "NA",
    "Length Central Disc (cm)": "NA",
    "N. of arms": "NA",
    "Behaviour (Feeding. Resting. Moving)": "NA",
    "Removed (Y/N)": "NA",
    "Comment": comment || "",
    surveyId: draft.id,
  }];
}

async function submitNoCotsSurvey(time, comment) {
  if (!state.draft || state.draft.submitted) return;
  const rows = buildNoCotsRow(state.draft, time, comment);
  const payload = { rows, headers: SHEET_HEADERS };

  state.queue.push({ id: state.draft.id, queuedAt: new Date().toISOString(), payload });
  saveQueue();
  updateQueuePill();

  state.draft.submitted = true;
  state.draft.noCots = true;
  saveDraft();

  if (!state.settings.syncUrl) {
    toast("Queued ‘no COTS’ survey locally — will push when a Sheets URL is set.");
    go("review");
    return;
  }
  try {
    await flushQueue();
    toast("Submitted ‘no COTS’ survey to Google Sheets ✓");
  } catch (e) {
    toast(`Sync failed (${e.message}). Queued, will retry when online.`);
  }
  go("review");
}

/* =========================================================================
 *  COTS CARDS
 * ========================================================================= */

function buildCotsCard(cots, idx, onChange) {
  const card = document.createElement("div");
  card.className = "shark-card" + (state.expandedCots === cots.id ? " open" : "");

  const head = document.createElement("div");
  head.className = "shark-card-head";

  const num = document.createElement("div");
  num.className = "shark-card-num";
  num.textContent = idx + 1;
  head.appendChild(num);

  const summary = document.createElement("div");
  summary.className = "shark-card-summary";
  const title = document.createElement("div");
  title.className = "shark-card-title";
  title.textContent = `COTS ${idx + 1}`;
  const meta = document.createElement("div");
  meta.className = "shark-card-meta";
  meta.textContent = buildCotsSummary(cots);
  const incompleteBadge = document.createElement("span");
  incompleteBadge.className = "incomplete-badge";
  incompleteBadge.textContent = "Incomplete";
  summary.append(title, meta, incompleteBadge);
  head.appendChild(summary);

  function refreshIncomplete() {
    const missing = cotsMissingFields(cots);
    incompleteBadge.classList.toggle("hidden", missing.length === 0);
    incompleteBadge.title = missing.length ? `Missing: ${missing.join(", ")}` : "";
  }
  refreshIncomplete();

  const chev = document.createElement("div");
  chev.className = "shark-card-chev";
  chev.textContent = state.expandedCots === cots.id ? "▾" : "▸";
  head.appendChild(chev);

  head.addEventListener("click", () => {
    state.expandedCots = state.expandedCots === cots.id ? null : cots.id;
    onChange();
  });
  card.appendChild(head);

  if (state.expandedCots === cots.id) {
    card.appendChild(buildCotsBody(cots, idx, () => {
      meta.textContent = buildCotsSummary(cots);
      refreshIncomplete();
    }, () => {
      const i = state.draft.cots.findIndex((x) => x.id === cots.id);
      if (i >= 0) state.draft.cots.splice(i, 1);
      if (state.expandedCots === cots.id) state.expandedCots = null;
      saveDraft();
      onChange();
    }, () => {
      state.expandedCots = null;
      onChange();
    }));
  }

  return card;
}

function buildCotsSummary(c) {
  const bits = [];
  if (c.time) bits.push(c.time);
  if (c.substrate) bits.push(formatSubstrateValue(c.substrate));
  if (c.depthFound) bits.push(`${c.depthFound} m`);
  if (c.length) bits.push(`${c.length} cm`);
  if (c.arms) bits.push(`${c.arms} arms`);
  if (c.behaviour) bits.push(c.behaviour);
  if (c.removed) bits.push(c.removed === "Y" ? "Removed" : "Left");
  return bits.length ? bits.join(" · ") : "Tap to fill in details";
}

function buildCotsBody(cots, idx, onUpdate, onDelete, onSave) {
  const body = document.createElement("div");
  body.className = "shark-card-body";

  function field(labelText, build) {
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = labelText;
    label.appendChild(span);
    label.appendChild(build());
    return label;
  }
  function persist() { saveDraft(); onUpdate(); }

  const grid = document.createElement("div");
  grid.className = "shark-grid";

  // Time + "same as previous"
  const timeLabel = document.createElement("label");
  const timeSpan = document.createElement("span");
  timeSpan.textContent = "Time *";
  const timeInput = document.createElement("input");
  timeInput.type = "time";
  timeInput.value = cots.time || "";
  timeInput.addEventListener("change", () => { cots.time = timeInput.value; persist(); });
  timeLabel.append(timeSpan, timeInput);

  // "Same as previous card" — only when a previous COTS has a time recorded.
  const prev = state.draft.cots[idx - 1];
  if (prev && prev.time) {
    const sameRow = document.createElement("label");
    sameRow.className = "same-prev-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!cots.time && cots.time === prev.time;
    const txt = document.createElement("span");
    txt.textContent = `Same time as previous (${prev.time})`;
    cb.addEventListener("change", () => {
      if (cb.checked) { cots.time = prev.time; timeInput.value = prev.time; }
      persist();
    });
    sameRow.append(cb, txt);
    timeLabel.appendChild(sameRow);
  }
  grid.appendChild(timeLabel);

  // Depth Found (m) — a decimal text field (so comma keyboards work); the
  // comma is normalised to a point and the value is forced to nearest 0.1 on blur.
  grid.appendChild(field("Depth Found (m) *", () => {
    const inp = document.createElement("input");
    inp.type = "text";
    inp.inputMode = "decimal";
    inp.autocomplete = "off";
    inp.placeholder = "e.g. 6.6";
    inp.value = cots.depthFound || "";
    inp.addEventListener("focus", () => setTimeout(() => inp.select(), 0));
    inp.addEventListener("input", () => {
      // Store as point-decimal even while the field still shows a comma.
      cots.depthFound = inp.value.replace(",", ".");
      persist();
    });
    inp.addEventListener("blur", () => {
      const v = roundTo1(inp.value);
      if (v !== null) { inp.value = v; cots.depthFound = v; persist(); }
    });
    return inp;
  }));

  body.appendChild(grid);

  // Substrate found on — EMP-style button grid, single selection per COTS.
  body.appendChild(buildSubstrateField(cots, persist));

  // Measurements grid — Length, Central Disc, No. Arms (all whole numbers)
  const measGrid = document.createElement("div");
  measGrid.className = "shark-grid";

  measGrid.appendChild(field("Length (cm) *", () => intInput(cots, "length", "e.g. 28", persist)));
  measGrid.appendChild(field("Central Disc Length (cm) *", () => intInput(cots, "centralDisc", "e.g. 9", persist)));
  measGrid.appendChild(field("No. Arms *", () => intInput(cots, "arms", "e.g. 15", persist)));
  body.appendChild(measGrid);

  // Behaviour — single-select pills (F / M / R / NA)
  body.appendChild(buildPillField("Behaviour *", BEHAVIOUR_OPTIONS, cots.behaviour, 4, (code) => {
    cots.behaviour = code;
    persist();
  }));

  // Removed (Y/N) — single-select pills
  body.appendChild(buildPillField("Removed *", REMOVED_OPTIONS, cots.removed, 2, (code) => {
    cots.removed = code;
    persist();
  }));

  // Comment (optional)
  const commentLabel = document.createElement("label");
  const commentSpan = document.createElement("span");
  commentSpan.textContent = "Comment";
  const commentArea = document.createElement("textarea");
  commentArea.rows = 2;
  commentArea.maxLength = 800;
  commentArea.placeholder = "Optional — anything worth noting about this COTS.";
  commentArea.value = cots.comment || "";
  commentArea.addEventListener("input", () => { cots.comment = commentArea.value; persist(); });
  commentLabel.append(commentSpan, commentArea);
  body.appendChild(commentLabel);

  // Card actions — Delete (left) + Save COTS (right)
  const actions = document.createElement("div");
  actions.className = "shark-card-actions";
  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "shark-delete-btn";
  delBtn.textContent = "Delete this COTS";
  delBtn.addEventListener("click", () => {
    if (!confirm("Delete this COTS? This removes it from the draft on this device.")) return;
    onDelete();
    toast("COTS removed.");
  });
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "primary shark-save-btn";
  saveBtn.textContent = "Save COTS";
  saveBtn.addEventListener("click", () => {
    if (typeof onSave === "function") onSave();
    toast("COTS saved.");
  });
  actions.append(delBtn, saveBtn);
  body.appendChild(actions);

  return body;
}

/* ---- whole-number input bound to a cots field ---- */

function intInput(cots, key, placeholder, persist) {
  const inp = document.createElement("input");
  inp.type = "number";
  inp.step = "1";
  inp.min = "0";
  inp.inputMode = "numeric";
  inp.placeholder = placeholder;
  inp.value = cots[key] || "";
  inp.addEventListener("focus", () => setTimeout(() => inp.select(), 0));
  inp.addEventListener("input", () => { cots[key] = inp.value; persist(); });
  inp.addEventListener("blur", () => {
    const v = roundToInt(inp.value);
    if (v !== null) { inp.value = v; cots[key] = v; persist(); }
  });
  return inp;
}

/* ---- pill single-select field (Behaviour / Removed) ---- */

function buildPillField(labelText, options, selected, cols, onSelect) {
  const wrap = document.createElement("div");
  wrap.className = "slug-subfield";
  const span = document.createElement("span");
  span.className = "field-label";
  span.textContent = labelText;
  wrap.appendChild(span);

  const group = document.createElement("div");
  group.className = "pill-group";
  group.style.setProperty("--pill-cols", String(cols));

  options.forEach(([code, name]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pill-btn" + (selected === code ? " selected" : "");
    b.textContent = code === name ? code : `${code} — ${name}`;
    b.addEventListener("click", () => {
      group.querySelectorAll(".pill-btn").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      onSelect(code);
    });
    group.appendChild(b);
  });

  wrap.appendChild(group);
  return wrap;
}

/* ---- Substrate field (single select per COTS) ---- */

function buildSubstrateField(cots, persist) {
  const wrap = document.createElement("div");
  wrap.className = "slug-subfield";
  const span = document.createElement("span");
  span.className = "field-label";
  span.textContent = "Substrate found on *";
  wrap.appendChild(span);

  const grid = document.createElement("div");
  grid.className = "substrate-buttons";

  const current = document.createElement("div");
  current.className = "sub-current";
  function refreshCurrent() {
    current.textContent = cots.substrate
      ? `Selected: ${formatSubstrateValue(cots.substrate)}`
      : "Tap a substrate code";
  }

  SUBSTRATE_TYPES.forEach((sub) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sub-btn " + (sub.code === "HC" ? "hc" : sub.group);
    if (cots.substrate && cots.substrate.code === sub.code) b.classList.add("selected");
    b.innerHTML = `<span class="code">${sub.code}</span><span class="name">${sub.name}</span>`;
    b.addEventListener("click", () => {
      const commit = (val) => {
        cots.substrate = val;
        grid.querySelectorAll(".sub-btn").forEach((x) => x.classList.remove("selected"));
        if (val) b.classList.add("selected");
        refreshCurrent();
        persist();
      };
      if (sub.needsHC) {
        openHCModal((details) => { if (details) commit({ code: "HC", ...details }); });
      } else if (sub.needsText) {
        openOTHModal((text) => { if (text !== null) commit({ code: "OTH", text }); });
      } else {
        commit({ code: sub.code });
      }
    });
    grid.appendChild(b);
  });

  wrap.appendChild(grid);
  refreshCurrent();
  wrap.appendChild(current);
  return wrap;
}

/* ---- shared little helpers ---- */

// Round a numeric string to nearest 0.1. Returns the formatted string, or
// null for blank / non-numeric input. (6 → "6.0", 6.57 → "6.6", 6.54 → "6.5")
function roundTo1(raw) {
  // Accept comma decimals (some keyboards use ",") and normalise to a point.
  const s = (raw || "").toString().trim().replace(",", ".");
  if (!s) return null;
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return Math.max(0, n).toFixed(1);
}

// Round a numeric string to the nearest whole number (>= 0). Blank/NaN → null.
function roundToInt(raw) {
  const s = (raw || "").toString().trim().replace(",", ".");
  if (!s) return null;
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return String(Math.max(0, Math.round(n)));
}

function formatSubstrateValue(val) {
  if (!val) return "";
  if (val.code === "HC") return `HC ${val.growth} ${val.health} ${val.genus}`;
  if (val.code === "OTH") return `OTH: ${val.text}`;
  return val.code;
}

function cotsMissingFields(c) {
  const missing = [];
  if (!c.time) missing.push("time");
  if (!c.depthFound) missing.push("depth");
  if (!c.substrate) missing.push("substrate");
  if (!c.length) missing.push("length");
  if (!c.centralDisc) missing.push("central disc length");
  if (!c.arms) missing.push("no. arms");
  if (!c.behaviour) missing.push("behaviour");
  if (!c.removed) missing.push("removed");
  return missing;
}

/* =========================================================================
 *  MODALS — HC details, OTH text
 * ========================================================================= */

function makeCodeButton(code, name) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "code-btn";
  const codeEl = document.createElement("span");
  codeEl.className = "code-btn-code";
  codeEl.textContent = code;
  const nameEl = document.createElement("span");
  nameEl.className = "code-btn-name";
  nameEl.textContent = name;
  b.append(codeEl, nameEl);
  return b;
}

function openHCModal(onClose) {
  const node = renderModal("tpl-hc-modal");
  let growth = null;
  let health = null;

  const growthWrap = node.querySelector('[data-group="growth"]');
  HC_GROWTH.forEach(([code, name]) => {
    const b = makeCodeButton(code, name);
    b.addEventListener("click", () => {
      growth = code;
      growthWrap.querySelectorAll("button").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
    });
    growthWrap.appendChild(b);
  });

  const healthWrap = node.querySelector('[data-group="health"]');
  HC_HEALTH.forEach(([code, name]) => {
    const b = makeCodeButton(code, name);
    b.addEventListener("click", () => {
      health = code;
      healthWrap.querySelectorAll("button").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
    });
    healthWrap.appendChild(b);
  });

  const tier = node.querySelector("#hc-genus-tier");
  const genus = node.querySelector("#hc-genus");
  function fillGenusForTier(tierName) {
    if (!tierName || !HC_GENUS_TIERS[tierName]) {
      genus.innerHTML = '<option value="">← Pick tier first</option>';
      genus.disabled = true;
      return;
    }
    genus.innerHTML = '<option value="">— Genus —</option>';
    const codes = [...HC_GENUS_TIERS[tierName]].sort();
    codes.forEach((code) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = code;
      genus.appendChild(opt);
    });
    genus.disabled = false;
  }
  tier.addEventListener("change", () => fillGenusForTier(tier.value));

  node.querySelector('[data-action="cancel"]').addEventListener("click", () => {
    closeModal(node); onClose(null);
  });
  node.querySelector('[data-action="confirm"]').addEventListener("click", () => {
    if (!growth) { toast("Pick a growth form."); return; }
    if (!health) { toast("Pick a health status."); return; }
    const genusValue = (genus.value || "").trim();
    if (!genusValue) { toast("Pick a genus code."); return; }
    closeModal(node);
    onClose({ growth, health, genus: genusValue });
  });
}

function openOTHModal(onClose) {
  const node = renderModal("tpl-oth-modal");
  const inp = node.querySelector("#oth-text");
  setTimeout(() => inp.focus(), 50);
  inp.addEventListener("input", () => {
    const pos = inp.selectionStart;
    const upper = inp.value.toUpperCase();
    if (upper !== inp.value) {
      inp.value = upper;
      try { inp.setSelectionRange(pos, pos); } catch (_) {}
    }
  });
  node.querySelector('[data-action="cancel"]').addEventListener("click", () => {
    closeModal(node); onClose(null);
  });
  node.querySelector('[data-action="confirm"]').addEventListener("click", () => {
    if (!inp.value.trim()) { toast("Describe the substrate found on."); return; }
    closeModal(node);
    onClose(inp.value.trim().toUpperCase());
  });
}

/* =========================================================================
 *  REVIEW / SUBMIT
 * ========================================================================= */

function renderReview() {
  if (!state.draft) return go("setup");
  const node = renderTpl("tpl-review");
  const sum = node.querySelector("#review-summary");
  const m = state.draft.metadata;

  const metaList = document.createElement("dl");
  metaList.className = "review-meta";
  [
    ["Surveyors", `${m.numberOfSurveyors || "—"} (${(m.surveyorNames || []).filter(Boolean).join(", ") || "—"})`],
    ["Date", (() => { const d = splitDate(m.date); return d.dd ? `${d.dd}/${d.mm}/${d.yyyy}` : "—"; })()],
    ["Dive Site", m.diveSite],
    ["Site Region", m.siteRegion === SITE_REGION_OTHER ? `Other: ${m.siteRegionOther}` : m.siteRegion],
    ["Current", m.current],
    ["Visibility", m.visibility],
    ["Temperature (°C)", m.temperature],
    ["COTS Logged", String(state.draft.cots.length)],
  ].forEach(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = (v === "" || v === undefined || v === null) ? "—" : v;
    metaList.append(dt, dd);
  });
  sum.appendChild(metaList);

  const block = document.createElement("div");
  block.className = "review-block";
  const h4 = document.createElement("h4");
  h4.textContent = "Crown of Thorns ";
  const badge = document.createElement("span");
  const status = reviewStatus();
  badge.className = "review-status " + status.kind;
  badge.textContent = status.label;
  h4.appendChild(badge);
  block.appendChild(h4);

  if (status.notes) {
    const p = document.createElement("p");
    p.className = "muted small";
    p.textContent = status.notes;
    p.style.margin = "4px 0 0";
    block.appendChild(p);
  }

  if (state.draft.cots.length > 0) {
    const mini = document.createElement("div");
    mini.className = "shark-mini-list";
    state.draft.cots.forEach((c, i) => {
      const row = document.createElement("div");
      row.className = "shark-mini";
      const numEl = document.createElement("span");
      numEl.className = "shark-mini-num";
      numEl.textContent = `#${i + 1}`;
      const wrap = document.createElement("div");
      wrap.style.flex = "1";
      const wTitle = document.createElement("div");
      wTitle.textContent = `COTS ${i + 1}`;
      wTitle.style.fontWeight = "600";
      const wDetail = document.createElement("div");
      wDetail.className = "shark-mini-detail";
      wDetail.textContent = buildCotsSummary(c);
      wrap.append(wTitle, wDetail);
      const missing = cotsMissingFields(c);
      if (missing.length) {
        const warn = document.createElement("div");
        warn.className = "shark-mini-warn";
        warn.textContent = `Missing: ${missing.join(", ")}`;
        wrap.appendChild(warn);
      }
      row.append(numEl, wrap);
      mini.appendChild(row);
    });
    block.appendChild(mini);
  }
  sum.appendChild(block);

  // Prominent, on-screen list of everything blocking submission.
  const blockers = submissionBlockers();
  if (!state.draft.submitted && blockers.length) {
    const panel = document.createElement("div");
    panel.className = "submit-blockers";
    const ph = document.createElement("h4");
    ph.textContent = "Can’t submit yet — finish these first:";
    panel.appendChild(ph);
    const ul = document.createElement("ul");
    blockers.forEach((b) => {
      const li = document.createElement("li");
      li.textContent = b.text;
      if (b.type === "cots") {
        li.classList.add("clickable");
        li.addEventListener("click", () => {
          state.expandedCots = b.id;
          go("cots");
        });
      }
      ul.appendChild(li);
    });
    panel.appendChild(ul);
    const actions = node.querySelector(".review-actions.all-actions");
    actions.parentNode.insertBefore(panel, actions);
  }

  const submitBtn = node.querySelector("#submit-all");
  const metaErr = metadataError(m);
  const incompleteCount = state.draft.cots.filter((c) => cotsMissingFields(c).length > 0).length;
  const noCots = state.draft.cots.length === 0;
  submitBtn.disabled = state.draft.submitted || !!metaErr || incompleteCount > 0 || noCots;
  if (state.draft.submitted) {
    submitBtn.textContent = "ALREADY SUBMITTED";
    submitBtn.title = "This draft has already been submitted. Reset to start a new survey.";
  } else if (metaErr) {
    submitBtn.title = metaErr;
  } else if (noCots) {
    submitBtn.title = "Add at least one COTS, or use “No COTS spotted this survey”.";
  } else if (incompleteCount > 0) {
    submitBtn.title = `${incompleteCount} COTS still missing required fields.`;
  } else {
    submitBtn.title = `Submit ${state.draft.cots.length} COTS row${state.draft.cots.length === 1 ? "" : "s"} to the Sheet.`;
  }
  submitBtn.addEventListener("click", submitSurvey);

  node.querySelector("#download-csv").addEventListener("click", downloadCSV);
  node.querySelector("#copy-tsv").addEventListener("click", copyTSV);
  node.querySelector("#export-json").addEventListener("click", exportJSON);
  node.querySelector("#discard-all").addEventListener("click", () => {
    if (confirm("Reset all data for this survey? This wipes the entire draft and cannot be undone.")) {
      clearDraft();
      toast("All data reset");
      go("setup");
    }
  });
}

// Every reason the survey can't be submitted yet, as a flat list.
function submissionBlockers() {
  const d = state.draft;
  const out = [];
  const metaErr = metadataError(d.metadata);
  if (metaErr) out.push({ type: "meta", text: `Survey Info — ${metaErr}` });
  if (d.cots.length === 0) {
    out.push({ type: "nocots", text: "No COTS added — add at least one, or use “No COTS spotted this survey” on the COTS tab." });
  }
  d.cots.forEach((c, i) => {
    const miss = cotsMissingFields(c);
    if (miss.length) out.push({ type: "cots", id: c.id, idx: i, text: `COTS ${i + 1} — missing ${miss.join(", ")} (tap to fix)` });
  });
  return out;
}

function reviewStatus() {
  const n = state.draft.cots.length;
  if (state.draft.submitted) {
    return { kind: "complete", label: "Submitted", notes: "This survey has been submitted. Reset to start a new one." };
  }
  const metaErr = metadataError(state.draft.metadata);
  if (metaErr) {
    return { kind: "partial", label: "Check Info", notes: metaErr + " Fix it on the Info tab." };
  }
  if (n === 0) {
    return { kind: "nodata", label: "No COTS", notes: "Add at least one COTS on the COTS tab, or submit a ‘No COTS spotted’ survey." };
  }
  const incomplete = state.draft.cots.filter((c) => cotsMissingFields(c).length > 0).length;
  if (incomplete > 0) {
    return {
      kind: "partial",
      label: "Incomplete",
      notes: `${n} COTS logged · ${incomplete} with missing required fields. Fill them in on the COTS tab.`,
    };
  }
  return { kind: "complete", label: "Complete", notes: `${n} COTS ready to submit.` };
}

/* =========================================================================
 *  PAYLOAD / ROW BUILDING
 *  Rows are keyed by the exact Sheet header strings (SHEET_HEADERS).
 * ========================================================================= */

function joinSurveyors(m) {
  // Periods between names to match the Sheet convention, e.g. "Seth. Tereza".
  // Defensively cap at the stated surveyor count so a stray trailing name can't
  // leak in if the count box was edited without committing.
  const count = parseInt(m.numberOfSurveyors, 10);
  const names = Number.isFinite(count) ? (m.surveyorNames || []).slice(0, count) : (m.surveyorNames || []);
  return names.map((s) => (s || "").trim()).filter(Boolean).join(". ");
}

// The shared survey-level columns common to every row.
function baseMetaRow(m) {
  const d = splitDate(m.date);
  return {
    "Surveyor": joinSurveyors(m),
    "N. of surveyors": m.numberOfSurveyors || "",
    "Date (day 00)": d.dd,
    "Date (month 00)": d.mm,
    "Date (year 0000)": d.yyyy,
    "Dive Site": m.diveSite || "",
    "Location within dive site (Direction, type of environment)":
      m.siteRegion === SITE_REGION_OTHER ? (m.siteRegionOther || "Other") : (m.siteRegion || ""),
    "Current": m.current || "",
    "Visibility": m.visibility || "",
    "Temperature (C)": m.temperature || "",
  };
}

function buildRows(draft) {
  const base = baseMetaRow(draft.metadata);
  return draft.cots.map((c) => {
    const sub = c.substrate || {};
    const isHC = sub.code === "HC";
    return {
      ...base,
      "Survey start time": c.time || "",
      "COT number": "", // left blank per the team's current convention
      "Depth": c.depthFound || "",
      "Substrate type": sub.code === "OTH" ? `OTH: ${sub.text || ""}` : (sub.code || ""),
      // The sheet records "NA" (not blank) in the coral columns for non-HC rows.
      "Substrate growth form": isHC ? (sub.growth || "") : "NA",
      "Substrate Health": isHC ? (sub.health || "") : "NA",
      "Substrate genus": isHC ? (sub.genus || "") : "NA",
      "Length (cm)": c.length || "",
      "Length Central Disc (cm)": c.centralDisc || "",
      "N. of arms": c.arms || "",
      "Behaviour (Feeding. Resting. Moving)": c.behaviour || "",
      "Removed (Y/N)": c.removed || "",
      "Comment": c.comment || "",
      // surveyId rides along for traceability but isn't a sheet column.
      surveyId: draft.id,
    };
  });
}

/* =========================================================================
 *  SUBMIT / SYNC
 * ========================================================================= */

async function submitSurvey() {
  if (!state.draft) return;
  if (state.draft.submitted) { toast("This survey has already been submitted."); return; }

  const metaErr = metadataError(state.draft.metadata);
  if (metaErr) { toast(metaErr); return; }
  if (state.draft.cots.length === 0) { toast("Add at least one COTS before submitting."); return; }

  const incomplete = state.draft.cots
    .map((c, i) => ({ idx: i + 1, missing: cotsMissingFields(c) }))
    .filter((x) => x.missing.length > 0);
  if (incomplete.length > 0) {
    toast(`COTS ${incomplete[0].idx} is missing: ${incomplete[0].missing.join(", ")}.`);
    return;
  }

  const rows = buildRows(state.draft);
  const payload = { rows, headers: SHEET_HEADERS };

  state.queue.push({ id: state.draft.id, queuedAt: new Date().toISOString(), payload });
  saveQueue();
  updateQueuePill();

  state.draft.submitted = true;
  saveDraft();
  renderReview();

  if (!state.settings.syncUrl) {
    toast(`Queued ${rows.length} COTS row${rows.length === 1 ? "" : "s"} locally — add a Sheets URL in Settings to push.`);
    return;
  }

  try {
    await flushQueue();
    toast(`Submitted ${rows.length} COTS row${rows.length === 1 ? "" : "s"} to Google Sheets ✓`);
  } catch (e) {
    toast(`Sync failed (${e.message}). Rows queued, will retry when online.`);
  }
}

async function flushQueue() {
  if (!state.settings.syncUrl) return;
  if (!navigator.onLine) throw new Error("Offline");
  while (state.queue.length > 0) {
    const item = state.queue[0];
    const body = { ...item.payload, secret: SYNC_SECRET };
    const res = await fetch(state.settings.syncUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json().catch(() => ({}));
    if (data && data.ok === false) throw new Error(data.error || "Apps Script error");
    state.queue.shift();
    saveQueue();
    updateQueuePill();
  }
}

/* =========================================================================
 *  PENDING SYNC QUEUE MODAL
 * ========================================================================= */

function relativeTime(iso) {
  if (!iso) return "queued";
  const ms = Date.now() - new Date(iso).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return "just now";
  const mm = Math.floor(s / 60);
  if (mm < 60) return `${mm} min ago`;
  const h = Math.floor(mm / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

function summarizeQueueItem(item) {
  const rows = (item.payload && item.payload.rows) || [];
  const site = rows[0] && rows[0]["Dive Site"];
  const date = rows[0] ? `${rows[0]["Date (day 00)"]}/${rows[0]["Date (month 00)"]}/${rows[0]["Date (year 0000)"]}` : "";
  return {
    title: site ? `${site} · ${date}`.trim() : "COTS survey",
    detail: `${rows.length} COTS row${rows.length === 1 ? "" : "s"}`,
  };
}

function removeQueueItem(idx) {
  const item = state.queue[idx];
  if (state.draft && item && item.id === state.draft.id) {
    state.draft.submitted = false;
    saveDraft();
  }
  state.queue.splice(idx, 1);
  saveQueue();
  updateQueuePill();
}

function openQueueModal() {
  const node = renderModal("tpl-queue-modal");
  const list = node.querySelector("#queue-list");
  const emptyHint = node.querySelector("#queue-empty-hint");
  const syncHint = node.querySelector("#queue-sync-hint");
  const retryBtn = node.querySelector("#queue-retry-btn");

  function render() {
    list.innerHTML = "";
    if (state.queue.length === 0) {
      emptyHint.classList.remove("hidden");
      retryBtn.disabled = true;
      syncHint.textContent = "";
      return;
    }
    emptyHint.classList.add("hidden");

    state.queue.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = "queue-item";
      const top = document.createElement("div");
      top.className = "queue-item-top";
      const titleWrap = document.createElement("div");
      titleWrap.className = "queue-item-title-wrap";
      const summary = summarizeQueueItem(item);
      const title = document.createElement("div");
      title.className = "queue-item-title";
      title.textContent = summary.title;
      const detail = document.createElement("div");
      detail.className = "queue-item-detail muted small";
      detail.textContent = `${summary.detail} · ${relativeTime(item.queuedAt)}`;
      titleWrap.append(title, detail);
      top.appendChild(titleWrap);

      const rmBtn = document.createElement("button");
      rmBtn.className = "queue-item-remove";
      rmBtn.textContent = "Remove";
      rmBtn.title = "Drop this submission and re-enable the survey for re-submission";
      rmBtn.addEventListener("click", () => {
        if (!confirm(`Remove this queued submission?\n\n${summary.title}\n${summary.detail}`)) return;
        removeQueueItem(idx);
        render();
        if (state.current === "review") renderReview();
      });
      top.appendChild(rmBtn);
      card.appendChild(top);
      list.appendChild(card);
    });

    if (!state.settings.syncUrl) {
      syncHint.textContent = "No Sheets sync URL set in Settings — Retry won't push anywhere yet.";
      retryBtn.disabled = true;
    } else if (!navigator.onLine) {
      syncHint.textContent = "Offline — Retry will fail until the device is back online.";
      retryBtn.disabled = false;
    } else {
      syncHint.textContent = "";
      retryBtn.disabled = false;
    }
  }
  render();

  node.querySelector('[data-action="close"]').addEventListener("click", () => closeModal(node));
  retryBtn.addEventListener("click", async () => {
    retryBtn.disabled = true;
    retryBtn.textContent = "Retrying…";
    try {
      await flushQueue();
      toast("Queue flushed ✓");
      closeModal(node);
      if (state.current === "review") renderReview();
    } catch (e) {
      retryBtn.disabled = false;
      retryBtn.textContent = "Retry now";
      toast(`Retry failed (${e.message})`);
      render();
    }
  });
}

function openSettings() {
  const node = renderModal("tpl-settings");
  node.querySelector("#sync-url").value = state.settings.syncUrl || "";
  node.querySelector("#auto-sync").checked = !!state.settings.autoSync;
  node.querySelector('[data-action="cancel"]').addEventListener("click", () => closeModal(node));
  node.querySelector('[data-action="save"]').addEventListener("click", () => {
    state.settings.syncUrl = node.querySelector("#sync-url").value.trim();
    state.settings.autoSync = node.querySelector("#auto-sync").checked;
    saveSettings();
    closeModal(node);
    toast("Settings saved");
    updateQueuePill();
  });
}

function renderModal(tplId) {
  const tpl = document.getElementById(tplId);
  const node = tpl.content.firstElementChild.cloneNode(true);
  document.body.appendChild(node);
  return node;
}
function closeModal(node) {
  if (node && node.parentNode) node.parentNode.removeChild(node);
}

/* =========================================================================
 *  EXPORTS — JSON / CSV / TSV
 * ========================================================================= */

function exportJSON() {
  if (!state.draft && state.queue.length === 0) return;
  const data = state.draft
    ? { rows: buildRows(state.draft), headers: SHEET_HEADERS }
    : state.queue;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  downloadBlob(blob, `crown-of-thorns-survey-${stampForFilename()}.json`);
}

function downloadCSV() {
  if (!state.draft) return;
  const csv = surveyToDelimited(",");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, `crown-of-thorns-survey-${stampForFilename()}.csv`);
}

async function copyTSV() {
  if (!state.draft) return;
  const tsv = surveyToDelimited("\t");
  try {
    await navigator.clipboard.writeText(tsv);
    toast("Copied as TSV — paste into Sheets.");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = tsv;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast("Copied to clipboard."); }
    catch { toast("Could not copy — select and copy manually."); }
    ta.remove();
  }
}

function surveyToDelimited(sep) {
  const cols = SHEET_HEADERS;
  const rows = buildRows(state.draft);
  const lines = [cols.map(csvEscape).join(sep)];
  rows.forEach((r) => {
    lines.push(cols.map((c) => csvEscape(r[c] === undefined ? "" : r[c])).join(sep));
  });
  return lines.join("\n");
}

function csvEscape(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\t\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function stampForFilename() {
  const m = state.draft?.metadata || {};
  const date = m.date || new Date().toISOString().slice(0, 10);
  const loc = (m.diveSite || "survey").replace(/[^a-z0-9]+/gi, "_");
  return `${date}-${loc}`;
}

/* =========================================================================
 *  UI HELPERS
 * ========================================================================= */

function updateQueuePill() {
  const el = document.getElementById("queue-count");
  if (el) el.textContent = state.queue.length;
}

function updateNetStatus() {
  const dot = document.getElementById("net-status");
  if (!dot) return;
  dot.classList.toggle("offline", !navigator.onLine);
  dot.title = navigator.onLine ? "Online" : "Offline — submissions will queue";
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

/* =========================================================================
 *  BOOT
 * ========================================================================= */

function boot() {
  state.queue = loadQueue();
  state.settings = loadSettings();
  state.draft = loadDraft();
  updateQueuePill();
  updateNetStatus();

  document.querySelectorAll("#survey-tabs .tab").forEach((b) => {
    b.addEventListener("click", () => {
      if (!state.draft) return go("setup");
      go(b.dataset.screen);
    });
  });
  document.getElementById("settings-btn").addEventListener("click", openSettings);
  document.getElementById("queue-count").addEventListener("click", openQueueModal);

  window.addEventListener("online", () => {
    updateNetStatus();
    if (state.settings.autoSync && state.queue.length > 0) flushQueue().catch(() => {});
  });
  window.addEventListener("offline", updateNetStatus);

  go(state.draft ? "cots" : "setup");

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", boot);
