/**
 * OBJECTIVE 4.0 (objectivepro.html) — app entry + section router.
 *
 * The sidebar is OBJECTIVE's S01–S21, S22 ASHRAE 140 and S23 the Glossary
 * (schema/schema.md §9). Live: S01 Key Values, S02 PROJECT,
 * S17 Dependency Graph, S23 Glossary; the rest arrive in the port (P2: S11,
 * S12; P3: the others). The S01 heads-up display rides the masthead on every
 * section. The BEAM calculator's tabs are gone (Andy 2026-11-25: no legacy).
 *
 * Code names: js/objective/, app-objective, the op-* IDs, window.O4 (renamed from BEAM's, 2026-12-04).
 */

import { GLOSSARY } from "./objective/reference-data.mjs";
import { renderAshrae140Panel } from "./objective/ashrae140-notes.mjs";
import { StateManager } from "./shared/state-manager.mjs";
import { esc as escapeHtml } from "./shared/html-utils.mjs";
import { fillToolsMenu } from "./ob-apps.mjs";
import { fillDisclaimers } from "./ob-disclaimer.mjs";
import * as PdfBridge from "./objective/pdf-bridge-import.mjs";
import { initBuilders } from "./objective-builders.mjs";
import { initEngineMenu } from "./objective/engine-menu.mjs";
import { initShare, obcCsvRows, obcCsvImport } from "./shared/obc-objective-share.mjs";

// The OBC Matrix's rows 4 and 5 in OBJECTIVE's CSV, for V3's FileHandler (a classic script) to call.
window.TEUI.OBCMatrixCSV = { rows: obcCsvRows, importRows: obcCsvImport };

// ──────────────────────────────────────────────────────────────────────
// Section definitions — OBJECTIVE's S01–S21 (schema/schema.md §9.1), plus
// S22 ASHRAE 140 (notes and links, Andy 2026-12-11) and S23 the Glossary. Grouped for the sidebar; `v3` names the V3 section
// (#id in objectivepro.html's #op-v3-sections) each panel adopts at boot.
// S01 Key Values is not in the list: it is the masthead's dashboard, always
// on screen (renderHud), so the sections and the sidebar start at S02.
// ──────────────────────────────────────────────────────────────────────
const OBJECTIVE_TABS = [
  {
    group: "Project",
    tabs: [{ id: "project", num: 2, label: "PROJECT", v3: "buildingInfo" }]
  },
  {
    group: "Climate & Targets",
    tabs: [
      { id: "climate", num: 3, label: "Climate Calculations", v3: "climateCalculations" },
      { id: "actual-target", num: 4, label: "Actual vs. Target Energy & Carbon", v3: "actualTargetEnergy" },
      { id: "emissions", num: 5, label: "CO2e Emissions", v3: "emissions" },
      { id: "renewables", num: 6, label: "Renewable Energy", v3: "onSiteEnergy" }
    ]
  },
  {
    group: "Occupancy & Gains",
    tabs: [
      { id: "water", num: 7, label: "Water Use", v3: "waterUse" },
      { id: "iaq", num: 8, label: "Indoor Air Quality", v3: "indoorAirQuality" },
      { id: "occupant-gains", num: 9, label: "Occupant + Internal Gains", v3: "occupantInternalGains" },
      { id: "radiant-gains", num: 10, label: "Radiant Gains", v3: "envelopeRadiantGains" }
    ]
  },
  {
    group: "Envelope",
    tabs: [
      { id: "transmission", num: 11, label: "Transmission Losses", v3: "envelopeTransmissionLosses" },
      { id: "volume-surface", num: 12, label: "Volume and Surface Metrics", v3: "volumeSurfaceMetrics" }
    ]
  },
  {
    group: "Systems & Results",
    tabs: [
      { id: "mechanical", num: 13, label: "Mechanical Loads", v3: "mechanicalLoads" },
      { id: "tedi-teli", num: 14, label: "TEDI & TELI", v3: "tediSummary" },
      { id: "teui", num: 15, label: "TEUI", v3: "teuiSummary" }
    ]
  },
  {
    group: "Outputs",
    tabs: [
      { id: "sankey", num: 16, label: "Sankey Diagram", v3: "sankeyDiagram" },
      { id: "dependency-graph", num: 17, label: "Dependency Graph", v3: "dependencyDiagram" },
      { id: "optimize", num: 18, label: "Optimize", v3: "parallelCoordinates" },
      { id: "wombat", num: 19, label: "WOMBAT — 3D Thermal Topology", v3: "wombat" }
    ]
  },
  {
    group: "Notes & Compliance",
    tabs: [
      { id: "notes", num: 20, label: "Notes & Debug", v3: "notes" },
      { id: "f280", num: 21, label: "CSA F280 Compliance", v3: "f280Compliance" },
      { id: "ashrae140", num: 22, label: "ASHRAE 140" }
    ]
  },
  {
    group: "Reference",
    tabs: [{ id: "glossary", num: 23, label: "Glossary" }]
  }
];

const FLAT_TABS = OBJECTIVE_TABS.flatMap((g) => g.tabs);
const DEFAULT_TAB = "project";

// ──────────────────────────────────────────────────────────────────────
// App state — minimal for now
// ──────────────────────────────────────────────────────────────────────
const state = {
  activeTab: DEFAULT_TAB
};

// ──────────────────────────────────────────────────────────────────────
// Boot
// ──────────────────────────────────────────────────────────────────────
function boot() {
  syncView(); // before anything renders: the page launches in the view last chosen, Easy the first time
  StateManager.loadState();
  renderSidebar();
  renderHud(); // before the panels: it takes V3's Key Values out of #op-v3-sections, which the panels then clear
  renderContentShell();
  fillToolsMenu(document.getElementById("op-view-menu"), "objective");
  fillDisclaimers();
  wireActionBar();
  wireImportModal();
  wireKeyboard();
  wireGlossarySearch();
  wireFieldLinks();
  // On launch only the first section is open (Andy 2026-11-26, of S01; S02 now that S01 is the dashboard); the
  // sidebar opens a section, and it stays open until closed.
  for (const card of document.querySelectorAll(".op-v3-card")) setCardOpen(card, card.dataset.tabId === DEFAULT_TAB);
  syncToggleAll();
  setActiveTab(readInitialTabFromHash() || DEFAULT_TAB);
  showDisclaimerOnFirstLaunch();
  initBuilders();
  wireProjectName();
  wireUse();
  // File > Fill from / Save to OBC Matrix. "objective-ready" (js/objective-boot.js): after the default case
  // loads, so values the matrix saved for OBJECTIVE are not overwritten by it.
  initShare("objective", {
    fillButton: "op-fill-obc",
    saveButton: "op-save-obc",
    status: (msg, kind) => setStatus(msg, kind),
    ready: "objective-ready"
  });
}

// The project's name in the row of controls IS S02's B.2 (h_14): each follows the other (Andy 2026-11-26). The row's
// field mirrors V3's own cell, as the HUD mirrors S01; an edit here is written into that cell and handed to
// V3's own edit handler, so it is stored exactly as an edit made in S02.
function wireProjectName() {
  const input = document.getElementById("op-project-name");
  const section = document.getElementById("buildingInfo");
  if (!input || !section) return;
  const cell = () => section.querySelector('[data-field-id="h_14"]');
  const follow = () => {
    const c = cell();
    if (!c || document.activeElement === input) return;
    const name = c.textContent.trim();
    if (input.value !== name) input.value = name;
  };
  new window.MutationObserver(follow).observe(section, { subtree: true, childList: true, characterData: true });
  section.addEventListener("input", follow);
  input.addEventListener("change", () => {
    const c = cell();
    if (!c) return;
    const name = input.value.trim();
    c.focus();
    c.textContent = name;
    c.dispatchEvent(new window.Event("input", { bubbles: true }));
    c.blur();
    const SM = window.TEUI?.StateManager;
    if (SM && SM.getValue("h_14") !== name) SM.setValue("h_14", name, "user-modified");
    input.value = name;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
  });
  follow();
}

// "Using this calculator" (V3's disclaimer modal): shown on the first launch, and from the View menu's
// Show Disclaimer after that.
const DISCLAIMER_SEEN = "objective4DisclaimerSeen";
function showDisclaimerOnFirstLaunch() {
  const el = document.getElementById("disclaimerModal");
  if (!el || !window.bootstrap) return;
  el.addEventListener("hidden.bs.modal", () => localStorage.setItem(DISCLAIMER_SEEN, "true"));
  if (!localStorage.getItem(DISCLAIMER_SEEN)) new window.bootstrap.Modal(el).show();
}

function wireGlossarySearch() {
  const input = document.getElementById("op-glossary-search");
  const body = document.getElementById("op-glossary-body");
  const count = document.getElementById("op-glossary-count");
  if (!input || !body || !count) return;
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    for (const tr of body.children) {
      const idx = Number(tr.dataset.glossaryIdx);
      const t = GLOSSARY[idx];
      const hay = [t.abbr, t.full, t.desc].filter(Boolean).join(" ").toLowerCase();
      const match = !q || hay.includes(q);
      tr.style.display = match ? "" : "none";
      if (match) shown++;
    }
    count.textContent = q ? `${shown} of ${GLOSSARY.length} terms` : `${GLOSSARY.length} terms`;
  });
}

// ──────────────────────────────────────────────────────────────────────
// Sidebar
// ──────────────────────────────────────────────────────────────────────
function renderSidebar() {
  const sb = document.getElementById("op-sidebar");
  const frag = document.createDocumentFragment();
  for (const group of OBJECTIVE_TABS) {
    const hdr = document.createElement("div");
    hdr.className = "op-tab-group-header";
    hdr.textContent = group.group;
    frag.appendChild(hdr);
    for (const tab of group.tabs) {
      const btn = document.createElement("button");
      btn.className = "op-tab-button";
      btn.dataset.tabId = tab.id;
      btn.innerHTML = `<span class="op-tab-num">S${pad2(tab.num)}</span>${escapeHtml(tab.label)}`;
      btn.title = `S${pad2(tab.num)} · ${tab.label}`;
      btn.addEventListener("click", () => setActiveTab(tab.id));
      frag.appendChild(btn);
    }
  }
  sb.replaceChildren(frag);
}

// ──────────────────────────────────────────────────────────────────────
// Content — ONE page: every section is a card in one container, all present
// (Andy 2026-11-26, as V3: the sidebar scrolls to a card, one + / − in the
// row of controls opens or closes them all, and the browser's Print prints the open ones).
// ──────────────────────────────────────────────────────────────────────
function renderContentShell() {
  const content = document.getElementById("op-content");
  const page = document.createElement("div");
  page.className = "op-onepage";
  for (const tab of FLAT_TABS) page.appendChild(sectionCard(tab));
  content.replaceChildren(page);
  document.getElementById("op-v3-sections")?.remove();
}

// A section's card (.bw-asm-group, the PROJECT form's): a radiused, collapsible
// header carrying the section's name and its subtitle, and a body holding V3's
// section (FieldManager renders into its .section-content on DOMContentLoaded,
// which this module runs before) and then anything of the page's own.
function sectionCard(tab) {
  const card = document.createElement("section");
  card.className = "bw-asm-group op-v3-card";
  card.id = `op-panel-${tab.id}`;
  card.dataset.tabId = tab.id;
  const sub = PANEL_SUBTITLES[tab.id];
  card.innerHTML = `
    <header class="bw-asm-group-header">
      <button class="bw-asm-toggle" type="button" aria-expanded="true" aria-label="Fold the section"><svg class="ob-icon" aria-hidden="true"><use href="graphics/icons.svg#lucide-chevron-right"></use></svg></button>
      <h3 class="bw-asm-group-name">S${pad2(tab.num)} ${escapeHtml(tab.label)}</h3>
      ${sub ? `<span class="op-card-subtitle">${escapeHtml(sub)}</span>` : ""}
    </header>
    <div class="bw-asm-group-body">${PANEL_BODIES[tab.id] || ""}</div>`;
  const v3 = tab.v3 && document.getElementById(tab.v3);
  if (v3) card.querySelector(".bw-asm-group-body").prepend(v3);
  card.querySelector(".bw-asm-group-header").addEventListener("click", () => {
    setCardOpen(card, card.querySelector(".bw-asm-group-body").hidden);
    syncToggleAll();
  });
  return card;
}

function setCardOpen(card, open) {
  const body = card.querySelector(".bw-asm-group-body");
  const btn = card.querySelector(".bw-asm-toggle");
  body.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
}

// The + / − at the far right of the row of controls: − closes every card, + opens them all.
function anyCardOpen() {
  return [...document.querySelectorAll(".op-v3-card > .bw-asm-group-body")].some((b) => !b.hidden);
}
function syncToggleAll() {
  const btn = document.getElementById("op-toggle-all");
  if (!btn) return;
  const open = anyCardOpen();
  btn.textContent = open ? "\u2212" : "+";
  btn.title = open ? "Collapse every section" : "Expand every section";
  btn.setAttribute("aria-expanded", String(open));
}
function toggleAllCards() {
  const open = !anyCardOpen();
  for (const card of document.querySelectorAll(".op-v3-card")) setCardOpen(card, open);
  syncToggleAll();
  scrollToCard(state.activeTab); // the section being read stays at the top
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// Per-section subtitle (shown in the card's header, beside the name) and the page's own body, under V3's.
const PANEL_SUBTITLES = {
  project: "Building information: occupancy, standards, service life, energy prices and project data",
  climate: "The weather station, degree days, design temperatures and the ground",
  "actual-target": "Utility bills against the Target, by fuel: energy, emissions and primary energy",
  emissions: "Operational carbon (B6) each year and over the service life; embodied carbon (A1-3)",
  renewables: "Photovoltaics, wind, offsite renewables and the loads kept out of the TEUI",
  water: "Water use, hot water demand, its system and drain water heat recovery",
  iaq: "Radon, CO2, TVOC and indoor humidity against guidance limits",
  "occupant-gains": "Occupants, plug, lighting and equipment loads, and the heat they give off",
  "radiant-gains": "Solar gains through each window and door: orientation, SHGC and shading",
  transmission: "The envelope: walls by facing, their hosted windows and doors, roofs and their skylights",
  "volume-surface": "Volumes, surface areas and their ratios",
  mechanical: "Heating, cooling and ventilation systems, their efficiencies and their loads",
  "tedi-teli": "Thermal energy demand and loss intensities, heating and cooling",
  teui: "Total energy use: the TEUI, peak loads, energy cost and the reduction from Reference",
  sankey: "Where the energy goes: the building's flows as a diagram",
  "dependency-graph": "Which value depends on which: every field and its links",
  optimize: "The paths between the Reference and Target configurations",
  wombat: "The building's thermal topology, drawn in 3D",
  notes: "Project notes and the QC report",
  f280: "Residential heat loss and heat gain to CSA F280, with the designer's certification",
  ashrae140: "How OBJECTIVE meets Standard 140's tests, and where each control lives",
  glossary: `${GLOSSARY.length} terms: OBJECTIVE's own and the building-science vocabulary`
};

const PANEL_BODIES = {
  ashrae140: renderAshrae140Panel(),
  glossary: renderGlossaryPanel()
};

function renderGlossaryPanel() {
  // Full-term column only shown when distinct from the abbr. Inline search field
  // filters rows on abbr / full / description.
  const rows = GLOSSARY.map((t, i) => {
    const showFull = t.full && t.full !== t.abbr ? `<span class="op-ref-dim">${escapeHtml(t.full)}</span>` : "";
    return `<tr data-glossary-idx="${i}">
      <td class="op-ref-term"><strong>${escapeHtml(t.abbr)}</strong>${t.source ? ` <span class="op-gl-src">${escapeHtml(t.source)}</span>` : ""}${showFull ? "<br>" + showFull : ""}</td>
      <td class="op-ref-desc">${escapeHtml(t.desc) || '<span class="op-ref-dim">—</span>'}</td>
    </tr>`;
  }).join("");
  return `
    <div class="op-ref-pane">
      <div class="op-ref-controls">
        <div class="op-ref-search-wrap">
          <svg class="ob-icon ob-icon-em op-ref-search-icon" aria-hidden="true"><use href="graphics/icons.svg#lucide-search" /></svg>
          <input type="search" id="op-glossary-search" placeholder="Search terms, abbreviations, descriptions…" autocomplete="off" spellcheck="false" />
        </div>
        <span id="op-glossary-count" class="op-ref-count">${GLOSSARY.length} terms</span>
      </div>
      <table class="op-ref-table op-glossary-table">
        <thead>
          <tr>
            <th style="width: 240px">Term</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody id="op-glossary-body">${rows}</tbody>
      </table>
    </div>
  `;
}

// ──────────────────────────────────────────────────────────────────────
// S01 Key Values — the masthead's dashboard, always on screen (Andy
// 2026-11-29: "retire S01 as its own section, and move it into the
// dashboard, always visible"). It is V3's own section (#keyValues), moved
// whole: Section01.js finds its cells by field ID wherever they are, so the
// numbers ease, the bars fill and each column's caption ("Reference 100%
// (Baseline)", "Targeted (Design) 49% Reduction", …) is V3's, as before.
// ──────────────────────────────────────────────────────────────────────
function renderHud() {
  const hud = document.getElementById("op-hud");
  const v3 = document.getElementById("keyValues");
  if (!hud || !v3) return;
  hud.replaceChildren(v3);
}

// A link to a field (S22's, .op-field-link: href = its section, data-field = its ID): opens the section, brings
// the field to the middle of the pane and marks it for a moment. The value stays in its own section.
function wireFieldLinks() {
  document.getElementById("op-content").addEventListener("click", (e) => {
    const link = e.target.closest("a.op-field-link");
    if (!link) return;
    e.preventDefault();
    const tabId = link.getAttribute("href").slice(1);
    setActiveTab(tabId);
    const cell = document.querySelector(`#op-panel-${tabId} [data-field-id="${link.dataset.field}"]`);
    if (!cell) return;
    const target = cell.closest("td") || cell;
    target.scrollIntoView({ block: "center" });
    target.classList.remove("op-field-flash");
    void target.offsetWidth; // restart the mark on a second click
    target.classList.add("op-field-flash");
    setTimeout(() => target.classList.remove("op-field-flash"), 1600);
  });
}

// ──────────────────────────────────────────────────────────────────────
// Section routing — the sidebar's S01–S23 are anchors into the one page: a
// click opens the card and scrolls to it; scrolling marks the card at the top.
// ──────────────────────────────────────────────────────────────────────
let spyQuietUntil = 0; // a jump's own scroll events do not re-mark the sidebar
let pendingAnchor = null; // the #section the page was opened at, until the page has filled in above it

function markActive(tabId) {
  if (state.activeTab === tabId && document.querySelector(".op-tab-button.active")) return;
  state.activeTab = tabId;
  for (const btn of document.querySelectorAll(".op-tab-button")) {
    const on = btn.dataset.tabId === tabId;
    btn.classList.toggle("active", on);
    if (on) btn.scrollIntoView({ block: "nearest" });
  }
  if (location.hash !== `#${tabId}`) {
    history.replaceState(null, "", `#${tabId}`);
  }
}
function setActiveTab(tabId) {
  if (!FLAT_TABS.some((t) => t.id === tabId)) tabId = DEFAULT_TAB;
  const card = document.getElementById(`op-panel-${tabId}`);
  if (card.querySelector(".bw-asm-group-body").hidden) {
    setCardOpen(card, true);
    syncToggleAll();
  }
  scrollToCard(tabId);
  markActive(tabId);
}
function scrollToCard(tabId) {
  spyQuietUntil = Date.now() + 200;
  if (tabId === DEFAULT_TAB) document.getElementById("op-content").scrollTop = 0;
  else document.getElementById(`op-panel-${tabId}`).scrollIntoView({ block: "start" });
}
// The active section is the last card whose top has reached the top of the pane.
function updateActiveFromScroll() {
  if (Date.now() < spyQuietUntil || pendingAnchor) return;
  const content = document.getElementById("op-content");
  const line = content.getBoundingClientRect().top + 60;
  let current = DEFAULT_TAB;
  for (const card of content.querySelectorAll(".op-v3-card")) {
    if (card.getBoundingClientRect().top > line) break;
    current = card.dataset.tabId;
  }
  markActive(current);
}
function readInitialTabFromHash() {
  const id = (location.hash || "").replace(/^#/, "");
  return id && FLAT_TABS.some((t) => t.id === id) ? id : null;
}
function wireKeyboard() {
  window.addEventListener("hashchange", () => setActiveTab(readInitialTabFromHash() || state.activeTab));
  const content = document.getElementById("op-content");
  let queued = false;
  content.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        updateActiveFromScroll();
      });
    },
    { passive: true }
  );
  // A page opened at #section: the sections above it fill in after boot (V3's renders, then the default
  // case), so return to the anchor once they have, unless the reader has moved on.
  const opened = readInitialTabFromHash();
  if (opened && opened !== DEFAULT_TAB) {
    pendingAnchor = opened;
    const release = () => (pendingAnchor = null);
    for (const ev of ["wheel", "touchmove", "keydown", "pointerdown"]) {
      document.addEventListener(ev, release, { passive: true, once: true });
    }
    for (const ms of [800, 2600]) {
      setTimeout(() => {
        if (pendingAnchor) scrollToCard(pendingAnchor);
        if (ms === 2600) release();
      }, ms);
    }
  }
}

// ──────────────────────────────────────────────────────────────────────
// The row of controls over the sections, beside the sidebar: the File /
// Edit / View menus, the two switches, the project's name and + / − (Andy
// 2026-11-29). Open, Save and Load Sample
// are V3's: FileHandler wires #import-data-btn / #excel-file-input /
// #export-data-btn, and fills #sample-project-list (the File menu's Load
// Sample flyout) with OBJECTIVE's case studies.
// ──────────────────────────────────────────────────────────────────────
// Reset returns every value to the last project loaded or imported (V3's
// "Reset Imported", StateManager.revertToLastImportedState).
// The model on screen (the Reference Port): V3's ReferenceToggle switches every section, the engine restamps
// the values and the inputs; the body's .reference-mode class (set there) carries the whole Reference look.
function showModel(mode) {
  const RT = window.TEUI && window.TEUI.ReferenceToggle;
  if (!RT || !RT.switchMode) return;
  RT.switchMode(mode);
  syncModelToggle();
}
function syncModelToggle() {
  const RT = window.TEUI && window.TEUI.ReferenceToggle;
  const mode = RT && RT.getCurrentMode ? RT.getCurrentMode() : "target";
  const pill = document.getElementById("op-model-switch");
  if (pill) pill.checked = mode === "reference";
  document.querySelectorAll(".op-model-label").forEach((l) => l.classList.toggle("active", l.dataset.model === mode));
}

// Easy / Expert (docs/workplans/REFERENCE-MODEL-EXPLAINED.md, "Easy and Expert modes"): how much of each section
// shows. DISPLAY ONLY: the class op-easy on <html> is all there is to it, so no input, no calculation and no
// saved file can change with the view. The page launches in Easy (Andy 2026-11-26); the choice is remembered in
// this browser, never in the project file. What Easy hides is obstyles.css §8e, one section at a time.
const VIEW_KEY = "objective4View";
function currentView() {
  return localStorage.getItem(VIEW_KEY) === "expert" ? "expert" : "easy";
}
function showView(view) {
  const v = view === "expert" ? "expert" : "easy";
  localStorage.setItem(VIEW_KEY, v);
  syncView();
}
function syncView() {
  const v = currentView();
  document.documentElement.classList.toggle("op-easy", v === "easy");
  const pill = document.getElementById("op-view-switch");
  if (pill) pill.checked = v === "expert";
  document.querySelectorAll(".op-view-label").forEach((l) => l.classList.toggle("active", l.dataset.view === v));
  syncHelp();
}

// Interactive help (the View menu's Show Help / Hide Help): V3's Help button, the popovers TooltipManager puts
// on the fields (hover or focus). Each
// view has its own setting, ON in Easy and OFF in Expert until the user changes it (Andy 2026-11-27), kept in
// this browser. TooltipManager holds the one switch; this sets it to the view's setting whenever the view or
// the setting changes. A popover made later takes the manager's state as it is then.
const HELP_KEY = "objective4Help";
const HELP_DEFAULT = { easy: true, expert: false };
function helpSettings() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(HELP_KEY));
  } catch {
    stored = null;
  }
  const s = { ...HELP_DEFAULT };
  for (const v of Object.keys(s)) if (stored && typeof stored[v] === "boolean") s[v] = stored[v];
  return s;
}
function toggleHelp() {
  const s = helpSettings();
  const v = currentView();
  s[v] = !s[v];
  localStorage.setItem(HELP_KEY, JSON.stringify(s));
  syncHelp();
}
function syncHelp() {
  const v = currentView();
  const on = helpSettings()[v];
  const TM = window.TEUI && window.TEUI.TooltipManager;
  if (TM && TM.isEnabled() !== on) {
    if (on) TM.enableTooltips();
    else TM.disableTooltips();
  }
  const btn = document.getElementById("op-help-toggle");
  if (!btn) return;
  btn.setAttribute("aria-pressed", String(on));
  const label = btn.querySelector(".op-help-label");
  if (label) label.textContent = on ? "Hide Help" : "Show Help";
  const name = v === "expert" ? "Expert" : "Easy";
  btn.title = on
    ? `Interactive help is on in ${name} view: rest the pointer on a field to read about it. Click to turn it off.`
    : `Interactive help is off in ${name} view. Click to turn it on: rest the pointer on a field to read about it.`;
}

// The model on screen at Targeted Use (S02's S.2, d_14): what is read only against utility bills is not shown,
// in either view (Andy 2026-11-27: "IF S.2 = Utility Bills, show, Else Off in Expert and Easy modes"). The
// class op-targeted-use on <html> says so; the test is the engine's own (BuildingInfoNodes.js
// `building.isTargetMode`: anything but "Utility Bills"), made on the S.2 the reader sees, so it is the Target's
// in the Target and the Reference's in the Reference. What it hides is obstyles.css §8f.
function syncUse() {
  const select = document.querySelector('#buildingInfo select[data-field-id="d_14"]');
  if (!select) return;
  document.documentElement.classList.toggle("op-targeted-use", select.value !== "Utility Bills");
}
function wireUse() {
  // S.2 changes by the reader's hand, by a file or a sample, by Copy from Target, and with the model on screen
  // (V3 restamps the select without an event): look again after each, once V3 has finished writing.
  const later = () => [0, 150, 600, 1500].forEach((ms) => setTimeout(syncUse, ms));
  document.addEventListener("change", (e) => {
    if (e.target && e.target.matches && e.target.matches('select[data-field-id="d_14"]')) syncUse();
  });
  const SM = window.TEUI && window.TEUI.StateManager;
  if (SM && SM.addListener) for (const id of ["d_14", "ref_d_14"]) SM.addListener(id, later);
  new window.MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  later();
  setTimeout(syncUse, 4000); // the default project arrives a few seconds after the page
}

function handleReset() {
  const SM = window.TEUI?.StateManager;
  if (!SM?.revertToLastImportedState) return;
  if (!window.confirm("Return every value to the last project you loaded or imported?")) return;
  SM.revertToLastImportedState();
  setStatus("Values returned to the last loaded project.", "ready");
}

function handleNewProject() {
  const ok = window.confirm(
    "Start a fresh project?\n\n" +
      "This clears all inputs across every tab. Use Save first if you want to keep the current project."
  );
  if (!ok) return;
  StateManager.clear();
  // Reload to re-render every tab from blank state without further wiring.
  location.reload();
}

function wireActionBar() {
  const handlers = {
    "op-new-project": handleNewProject,
    "op-import-takeoffeh": handleImportTakeOffEh,
    "op-trust-takeoffeh": handleTrustTakeOffEh,
    "op-reset": handleReset,
    "op-toggle-all": toggleAllCards,
    "op-model-target": () => showModel("target"),
    "op-model-reference": () => showModel("reference"),
    "op-view-easy": () => showView("easy"),
    "op-view-expert": () => showView("expert"),
    "op-help-toggle": toggleHelp
  };
  for (const [id, fn] of Object.entries(handlers)) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  }
  const pill = document.getElementById("op-model-switch");
  if (pill) pill.addEventListener("change", () => showModel(pill.checked ? "reference" : "target"));
  // V3's own switches (S01's Key Values toggle, a file import) change the mode too: follow the body's class
  syncModelToggle();
  new window.MutationObserver(syncModelToggle).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  const viewPill = document.getElementById("op-view-switch");
  if (viewPill) viewPill.addEventListener("change", () => showView(viewPill.checked ? "expert" : "easy"));
  // another tab of this browser changed the view: follow it
  window.addEventListener("storage", (e) => {
    if (e.key === VIEW_KEY || e.key === HELP_KEY) syncView();
  });
  wireMenus();
  initEngineMenu(setStatus);
}

// The File / Edit / View menus are Bootstrap's dropdowns; this adds what a menu bar does beyond them. With one
// menu open, the pointer crossing to another opens that one. A flyout (File > Load Sample) opens while the
// pointer rests on its item (obstyles.css), and by a click on it or the right arrow key (the class `open`),
// closing on the left arrow key, when the pointer moves to another item, and with its menu.
function wireMenus() {
  const bar = document.querySelector(".op-menubar");
  if (!bar || !window.bootstrap) return;
  const toggles = [...bar.querySelectorAll(".op-menu-btn")];
  const menuOf = (t) => window.bootstrap.Dropdown.getOrCreateInstance(t);
  for (const t of toggles) {
    t.addEventListener("mouseenter", () => {
      const open = toggles.find((o) => o !== t && o.classList.contains("show"));
      if (!open) return;
      menuOf(open).hide();
      menuOf(t).show();
    });
  }
  const setFlyout = (host, open) => {
    host.classList.toggle("open", open);
    host.querySelector(".op-submenu-toggle")?.setAttribute("aria-expanded", String(open));
  };
  // A flyout opens level with its item; one that would run past the bottom of the window is lifted to fit,
  // and scrolls when it is taller than the window. In a narrow window it opens inside its menu (obstyles.css),
  // where it keeps the menu's last items on screen instead.
  const fitFlyout = (flyout) => {
    flyout.style.top = "";
    flyout.style.maxHeight = "";
    const r = flyout.getBoundingClientRect();
    if (!r.height) return;
    const room = window.innerHeight - 8;
    if (window.getComputedStyle(flyout).position === "static") {
      const below = flyout.closest(".dropdown-menu").getBoundingClientRect().bottom - r.bottom;
      flyout.style.maxHeight = `${Math.max(120, room - r.top - below)}px`;
      return;
    }
    const lift = Math.min(Math.max(0, r.bottom - room), Math.max(0, r.top - 8));
    if (lift) flyout.style.top = `${-5 - lift}px`;
    flyout.style.maxHeight = `${room - (r.top - lift)}px`;
  };
  for (const host of bar.querySelectorAll(".op-submenu-host")) {
    const toggle = host.querySelector(".op-submenu-toggle");
    const flyout = host.querySelector(".op-submenu");
    if (!toggle || !flyout) continue;
    // V3 writes the flyout's rows as plain links: as menu items the arrow keys reach them
    const asItems = () => flyout.querySelectorAll("a").forEach((a) => a.classList.add("dropdown-item"));
    new window.MutationObserver(asItems).observe(flyout, { childList: true });
    asItems();
    host.addEventListener("mouseenter", () => fitFlyout(flyout));
    toggle.addEventListener("click", (e) => {
      e.stopPropagation(); // or Bootstrap takes the click for a choice and closes the menu
      setFlyout(host, !host.classList.contains("open"));
      fitFlyout(flyout);
    });
    toggle.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight") return;
      e.preventDefault();
      e.stopPropagation();
      setFlyout(host, true);
      fitFlyout(flyout);
      flyout.querySelector(".dropdown-item")?.focus();
    });
    flyout.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft") return;
      e.preventDefault();
      e.stopPropagation();
      setFlyout(host, false);
      toggle.focus();
    });
    const menu = host.closest(".dropdown-menu");
    menu?.addEventListener("mouseover", (e) => {
      const item = e.target.closest(".dropdown-item");
      if (item && !host.contains(item)) setFlyout(host, false);
    });
    menu?.parentElement.addEventListener("hidden.bs.dropdown", () => setFlyout(host, false));
  }
}

// ──────────────────────────────────────────────────────────────────────
// TakeOffEh import modal
// ──────────────────────────────────────────────────────────────────────
// Reads saved TakeOffEh projects from IndexedDB, runs the bridge aggregator
// against the user's current param_* values, and previews the proposed
// changes in a modal. Only rows the user checks are written on Apply.

const importModalState = {
  projects: [],
  activeUuid: null,
  preview: null,
  // the user's rulings on S11's opening rows (PdfBridge.planEnvelope):
  // merge[groupId] = false keeps a size group's traced sizes; coarse = true
  // drops the height key
  choices: { merge: {} }
};

async function handleImportTakeOffEh() {
  openImportModal();
  try {
    importModalState.projects = await PdfBridge.listProjects();
  } catch (err) {
    console.error("[OBJECTIVE] failed to read TakeOffEh projects:", err);
    renderImportEmpty(
      "Could not read saved Take Off, Eh! projects from IndexedDB. Open the Take Off, Eh! tab, load a PDF, then try again."
    );
    return;
  }
  if (importModalState.projects.length === 0) {
    renderImportEmpty(
      "No Take Off, Eh! projects found. Open the Take Off, Eh! tab, load a drawing, tag some polygons, then return here."
    );
    return;
  }
  importModalState.activeUuid = importModalState.projects[0].uuid;
  await refreshImportPreview();
}

// Trust: one-click apply of every computable OBJECTIVE field (S02's
// Conditioned Area, S11's envelope areas, S12's volume — PdfBridge.V3_TARGETS)
// from the most recently saved Take Off, Eh! project. Skips the review modal entirely.
// Trust + Verify (the modal) stays available anytime — users can always
// re-open it to audit what landed.
async function handleTrustTakeOffEh() {
  let projects;
  try {
    projects = await PdfBridge.listProjects();
  } catch (err) {
    console.error("[OBJECTIVE] Trust: failed to read TakeOffEh projects:", err);
    setStatus("Trust: could not read Take Off, Eh! sessions from IndexedDB.", "error");
    return;
  }
  if (projects.length === 0) {
    setStatus("Trust: no saved Take Off, Eh! session found. Use Take Off, Eh! first.", "warning");
    return;
  }
  const project = projects[0];
  let preview;
  try {
    preview = await PdfBridge.buildPreview(project.uuid);
  } catch (err) {
    console.error("[OBJECTIVE] Trust: preview failed:", err);
    setStatus(`Trust: preview failed · ${err.message}`, "error");
    return;
  }
  const dimIds = preview.rows.filter((r) => r.hasValue).map((r) => r.dimId);
  if (dimIds.length === 0) {
    setStatus(
      "Trust: nothing to import from the latest Take Off, Eh! session. Tag its floor plans, roof, walls and foundation there first.",
      "warning"
    );
    return;
  }
  try {
    const result = await PdfBridge.applyImport(project.uuid, dimIds);
    const left = overflowNote(result.overflow);
    setStatus(
      `Trust: ${result.applied} value${result.applied === 1 ? "" : "s"} into the ${window.TEUI?.ReferenceToggle?.isReferenceMode?.() ? "Reference" : "Target"}'s S02 / S11 / S12 from ${project.pdfFileName}${left} · Trust + Verify to review`,
      left ? "warning" : "ready"
    );
  } catch (err) {
    console.error("[OBJECTIVE] Trust apply failed:", err);
    setStatus(`Trust: apply failed · ${err.message}`, "error");
  }
}

function openImportModal() {
  document.getElementById("bw-pdf-import-backdrop").classList.add("visible");
  document.getElementById("bw-pdf-import-modal").classList.add("visible");
  document.getElementById("bw-pdf-import-apply").disabled = true;
  document.getElementById("bw-pdf-import-hint").textContent = "";
  document.getElementById("bw-pdf-import-body").innerHTML =
    '<p class="bw-pdf-import-empty">Loading saved Take Off, Eh! projects\u2026</p>';
}

function closeImportModal() {
  document.getElementById("bw-pdf-import-backdrop").classList.remove("visible");
  document.getElementById("bw-pdf-import-modal").classList.remove("visible");
  importModalState.projects = [];
  importModalState.activeUuid = null;
  importModalState.preview = null;
  importModalState.choices = { merge: {} };
}

// What S11 had no row for, for a status line ("" when everything fit).
function overflowNote(overflow) {
  if (!overflow || !overflow.length) return "";
  return (
    " · NOT WRITTEN (S11 has no more rows): " +
    overflow
      .map((o) =>
        o.kind === "wall"
          ? `${o.rows} wall(s), ${o.area.toFixed(2)} m²`
          : `${o.openings} ${o.kind}(s), ${o.area.toFixed(2)} m²`
      )
      .join(", ")
  );
}

function renderImportEmpty(msg) {
  document.getElementById("bw-pdf-import-body").innerHTML = `<p class="bw-pdf-import-empty">${escapeHtml(msg)}</p>`;
  document.getElementById("bw-pdf-import-apply").disabled = true;
}

async function refreshImportPreview() {
  const body = document.getElementById("bw-pdf-import-body");
  body.innerHTML = '<p class="bw-pdf-import-empty">Computing dimensions\u2026</p>';
  const preview = await PdfBridge.buildPreview(importModalState.activeUuid, importModalState.choices);
  importModalState.preview = preview;
  body.innerHTML = renderImportBody(preview);
  wireImportBody();
}

// S11's opening rows, under the table: one question per size group (traced
// sizes within 1" of a common one), and, when the rows outrun S11's, the
// coarser grouping. Re-planned in place on each answer; nothing re-read.
function renderEnvelopePlan(row) {
  if (!row || !row.plan) return "";
  const { plan } = row;
  const m = (v) => `${v.toFixed(3)} m`;
  const rng = ([a, b]) => (a === b ? m(a) : `${m(a)} – ${m(b)}`);
  const qs = plan.groups
    .map((g) => {
      const diff = g.asOne - g.traced;
      const name = `bw-env-g-${g.id.replace(/[^A-Za-z0-9]/g, "_")}`;
      return `
      <div class="bw-pdf-import-group" data-group-id="${escapeHtml(g.id)}">
        <div><strong>${escapeHtml(g.facing)}: ${g.count} ${g.kind}s, ${g.sizes} traced sizes within 1″ — same size?</strong></div>
        <div class="bw-pdf-import-summary">W ${rng(g.wRange)} · H ${rng(g.hRange)} · as traced ${g.traced.toFixed(2)} m² · as one size (${g.w.toFixed(3)} × ${g.h.toFixed(3)} m) ${g.asOne.toFixed(2)} m² · difference ${diff >= 0 ? "+" : ""}${diff.toFixed(2)} m²</div>
        <label><input type="radio" name="${name}" value="yes" ${g.merged ? "checked" : ""} /> Same size</label>
        <label><input type="radio" name="${name}" value="no" ${g.merged ? "" : "checked"} /> Keep separate</label>
      </div>`;
    })
    .join("");
  const coarse = plan.coarseOffered
    ? `<label class="bw-pdf-import-group"><input type="checkbox" id="bw-env-coarse" ${plan.coarse ? "checked" : ""} /> Group by size only: one row per facing and size, the height below the top of its face dropped (S11 has ${PdfBridge.S11_ROWS.window} window and ${PdfBridge.S11_ROWS.door} door rows)</label>`
    : "";
  if (!qs && !coarse) return "";
  return `<div class="bw-pdf-import-envplan">${qs}${coarse}</div>`;
}

function replanEnvelope() {
  const row = importModalState.preview?.rows.find((r) => r.dimId === "s11_envelope");
  if (!row) return;
  row.plan = PdfBridge.planEnvelope(row.envelope, importModalState.choices);
  row.summary = PdfBridge.envelopeSummary(row.envelope, row.plan);
  const tr = document.querySelector('tr[data-dim-id="s11_envelope"] .bw-pdf-import-summary');
  if (tr) tr.textContent = row.summary;
  const box = document.querySelector(".bw-pdf-import-envplan");
  if (box) box.outerHTML = renderEnvelopePlan(row) || "<div class='bw-pdf-import-envplan'></div>";
  wireEnvelopePlan();
}

function wireEnvelopePlan() {
  for (const g of document.querySelectorAll(".bw-pdf-import-group[data-group-id]"))
    for (const r of g.querySelectorAll("input[type=radio]"))
      r.addEventListener("change", () => {
        importModalState.choices.merge[g.dataset.groupId] = r.value === "yes";
        replanEnvelope();
      });
  document.getElementById("bw-env-coarse")?.addEventListener("change", (e) => {
    importModalState.choices.coarse = e.target.checked;
    replanEnvelope();
  });
}

function renderImportBody(preview) {
  const { project, rows, paramsComplete } = preview;
  const picker = renderImportPicker(project.uuid);
  const paramWarn = paramsComplete
    ? ""
    : '<div class="bw-pdf-import-warn">One or more geometry parameters (wall height, basement height, roof pitch) are blank in Take Off, Eh!. Rows that need them cannot import until they are entered in its sidebar.</div>';

  const hasApplicable = rows.some((r) => r.hasValue);
  if (!hasApplicable) {
    return (
      picker +
      paramWarn +
      '<p class="bw-pdf-import-empty">Nothing in this project maps to OBJECTIVE yet. Tag its floor plans (foundation / above-grade slab), roof plan, exterior walls and perimeter in Take Off, Eh! and try again.</p>'
    );
  }

  const tableRows = rows.map(renderImportRow).join("");
  return `
    ${picker}
    ${paramWarn}
    <table class="bw-pdf-import-table">
      <thead>
        <tr>
          <th style="width:24px;"><input type="checkbox" id="bw-pdf-import-all" checked /></th>
          <th>Dimension</th>
          <th class="num">Current</th>
          <th class="num">Computed</th>
          <th>Source</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
    ${renderEnvelopePlan(rows.find((r) => r.dimId === "s11_envelope"))}
  `;
}

function renderImportPicker(activeUuid) {
  if (importModalState.projects.length <= 1) {
    const p = importModalState.projects[0];
    return `<div class="bw-pdf-import-picker"><label>Project</label><span>${escapeHtml(p.pdfFileName)} \u00b7 saved ${formatRelativeTime(p.updatedAt)}</span></div>`;
  }
  const options = importModalState.projects
    .map((p) => {
      const sel = p.uuid === activeUuid ? " selected" : "";
      return `<option value="${p.uuid}"${sel}>${escapeHtml(p.pdfFileName)} \u00b7 ${formatRelativeTime(p.updatedAt)}</option>`;
    })
    .join("");
  return `<div class="bw-pdf-import-picker"><label>Project</label><select id="bw-pdf-import-project">${options}</select></div>`;
}

function renderImportRow(row) {
  const currentStr = row.current != null ? Number(row.current).toFixed(2) : "\u2014";
  // an info-only row (frost walls) shows its value but is never written
  const computedStr = row.hasValue || row.infoOnly ? Number(row.computed).toFixed(2) : "\u2014";
  const deltaClass =
    row.hasValue && row.current != null && Number(row.current) !== row.computed ? "delta overwrite" : "delta";
  const checked = row.hasValue ? "checked" : "";
  const disabled = row.hasValue ? "" : "disabled";
  const skipped = row.hasValue ? "" : "skipped";

  let sourceHtml = `<div class="bw-pdf-import-summary">${escapeHtml(row.summary)}</div>`;
  const sheets = collectSheets(row.contributors);
  if (sheets.length) sourceHtml += `<div class="bw-pdf-import-sheets">sheets: ${renderSheetLinks(sheets)}</div>`;
  if (row.assemblyPresets && row.assemblyPresets.length)
    sourceHtml += `<div class="bw-pdf-import-sheets">preset: ${escapeHtml(row.assemblyPresets.join(", "))}</div>`;
  if (row.missingParams && row.missingParams.length)
    sourceHtml += `<div class="bw-pdf-import-warn-inline">missing: ${escapeHtml(row.missingParams.join(", "))}</div>`;

  return `
    <tr class="${skipped}" data-dim-id="${row.dimId}">
      <td><input type="checkbox" class="bw-pdf-import-row-cb" ${checked} ${disabled} data-dim-id="${row.dimId}" /></td>
      <td><span class="bw-pdf-import-dim">${escapeHtml(row.label || row.dimId)}</span></td>
      <td class="num">${currentStr}</td>
      <td class="num ${deltaClass}">${computedStr}</td>
      <td>${sourceHtml}</td>
    </tr>
  `;
}

function collectSheets(contributors) {
  const s = new Set();
  for (const c of contributors) for (const sh of c.sheets || []) s.add(sh);
  return Array.from(s);
}

// Render sheet IDs as deep links into the TakeOffEh app. target="takeoffeh-tab"
// is a named browsing-context so the same Parser tab gets navigated and focused
// when the user clicks multiple sheet refs — avoids a new tab per click.
// Parser reads #sheet=X on load and on hashchange; see _applySheetHash in app.mjs.
function renderSheetLinks(sheets) {
  return sheets
    .map((s) => {
      const encoded = encodeURIComponent(s);
      return `<a href="takeoffeh.html#sheet=${encoded}" target="takeoffeh-tab" class="bw-sheet-link">${escapeHtml(s)}</a>`;
    })
    .join(", ");
}

function formatRelativeTime(iso) {
  if (!iso) return "just now";
  const d = new Date(iso);
  const now = Date.now();
  const deltaMin = Math.round((now - d.getTime()) / 60000);
  if (deltaMin < 1) return "just now";
  if (deltaMin < 60) return `${deltaMin}m ago`;
  if (deltaMin < 1440) return `${Math.round(deltaMin / 60)}h ago`;
  return d.toLocaleString();
}

function wireImportBody() {
  const projectSel = document.getElementById("bw-pdf-import-project");
  if (projectSel) {
    projectSel.addEventListener("change", (e) => {
      importModalState.activeUuid = e.target.value;
      refreshImportPreview();
    });
  }

  const allCb = document.getElementById("bw-pdf-import-all");
  if (allCb) {
    allCb.addEventListener("change", () => {
      const rows = document.querySelectorAll(".bw-pdf-import-row-cb:not(:disabled)");
      for (const cb of rows) cb.checked = allCb.checked;
      updateApplyButton();
    });
  }

  const rowCbs = document.querySelectorAll(".bw-pdf-import-row-cb");
  for (const cb of rowCbs) cb.addEventListener("change", updateApplyButton);
  wireEnvelopePlan();
  updateApplyButton();
}

function updateApplyButton() {
  const applyBtn = document.getElementById("bw-pdf-import-apply");
  const hint = document.getElementById("bw-pdf-import-hint");
  const checked = document.querySelectorAll(".bw-pdf-import-row-cb:checked");
  applyBtn.disabled = checked.length === 0;
  hint.textContent = checked.length ? `${checked.length} dimension${checked.length === 1 ? "" : "s"} selected` : "";
}

async function applyImportSelection() {
  const checked = document.querySelectorAll(".bw-pdf-import-row-cb:checked");
  const dimIds = Array.from(checked).map((cb) => cb.dataset.dimId);
  if (dimIds.length === 0) return;
  try {
    const result = await PdfBridge.applyImport(importModalState.activeUuid, dimIds, importModalState.choices);
    const left = overflowNote(result.overflow);
    setStatus(
      `Imported ${result.applied} value${result.applied === 1 ? "" : "s"} into S02 / S11 / S12 from Take Off, Eh! · ${result.project.pdfFileName}${left}`,
      left ? "warning" : "ready"
    );
    closeImportModal();
  } catch (err) {
    console.error("[OBJECTIVE] TakeOffEh import failed:", err);
    setStatus(`Take Off, Eh! import failed: ${err.message}`, "error");
  }
}

function wireImportModal() {
  document.getElementById("bw-pdf-import-close").addEventListener("click", closeImportModal);
  document.getElementById("bw-pdf-import-cancel").addEventListener("click", closeImportModal);
  document.getElementById("bw-pdf-import-backdrop").addEventListener("click", closeImportModal);
  document.getElementById("bw-pdf-import-apply").addEventListener("click", applyImportSelection);
}

// ──────────────────────────────────────────────────────────────────────
// Status helpers
// ──────────────────────────────────────────────────────────────────────
// O4's messages go to the heads-up console (#feedback-area, Andy 2026-12-05), as the engine's do: one place, one
// look. FileHandler.showStatus draws it: the kind's colour, info and success cleared after 5 s. The message is
// text, never HTML. Kinds: busy (info), ready (success), warning, error.
const STATUS_KIND = { busy: "info", ready: "success" };
function setStatus(msg, kind = "info") {
  window.TEUI?.FileHandler?.showStatus(msg, STATUS_KIND[kind] || kind);
}

// ──────────────────────────────────────────────────────────────────────
// Global for debugging: window.O4.*
// Mirrors OBJECTIVE's window.TEUI.* namespace so algorithms port cleanly.
// ──────────────────────────────────────────────────────────────────────
window.O4 = {
  state,
  setActiveTab,
  TABS: OBJECTIVE_TABS,
  FLAT_TABS,
  version: "0.0.1-alpha"
};

// ──────────────────────────────────────────────────────────────────────
// Start
// ──────────────────────────────────────────────────────────────────────
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
