/**
 * The OBC Matrix (obcmatrix.html) — app entry + section router, after OBJECTIVE 4.0's (js/objective4.mjs).
 *
 * The OBC Matrix is V3's (src/obc/, verbatim: OBC.FieldManager renders each section, OBC.StateManager keeps the
 * values). This page gives it OBJECTIVE 4.0's shell: the sidebar of sections 01–10, one page of collapsible
 * cards (.bw-asm-group, as O4's), the row of controls over them, and O4's dark styling (obstyles.css §8b, the
 * .op-v3 rules; §8i, the matrix's own). V3's start-up is js/obc-boot.js.
 */

import { esc as escapeHtml } from "./shared/html-utils.mjs";
import { initShare } from "./shared/obc-objective-share.mjs";
import { initStamp } from "./obc-stamp.mjs";

// The matrix's sections, in V3's order; `v3` is the section's #id in obcmatrix.html's #op-v3-sections.
const OBC_TABS = [
  { id: "info", num: 1, label: "Building Information", v3: "buildingInfo" },
  { id: "occupancy", num: 2, label: "Building Occupancy", v3: "buildingOccupancy" },
  { id: "areas", num: 3, label: "Building Areas", v3: "buildingAreas" },
  { id: "firefighting", num: 4, label: "Firefighting & Life Safety Systems", v3: "firefightingSystems" },
  { id: "structural", num: 5, label: "Structural Requirements", v3: "structuralRequirements" },
  { id: "occupant-safety", num: 6, label: "Occupant Safety & Accessibility", v3: "occupantSafety" },
  { id: "fire-resistance", num: 7, label: "Fire Resistance & Spatial Separation", v3: "fireResistance" },
  { id: "plumbing", num: 8, label: "Plumbing Fixture Requirements", v3: "plumbingFixtures" },
  { id: "energy-sound", num: 9, label: "Energy, Sound and Alternative Solutions", v3: "energySoundComply" },
  { id: "notes", num: 10, label: "Notes", v3: "notes" }
];
const DEFAULT_TAB = "info";

const state = { activeTab: DEFAULT_TAB };
let spyQuietUntil = 0;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function boot() {
  renderSidebar();
  renderContentShell();
  wireActionBar();
  dressOaaToggle();
  wireScroll();
  syncToggleAll();
  setActiveTab(readHash() || DEFAULT_TAB);
  showDisclaimerOnFirstLaunch();
  initShare("obc", { fillButton: "obc-fill-objective", saveButton: "obc-save-objective", status: setStatus });
  // Section 01's Seal & Signature, once the matrix's start-up has drawn it (js/obc-boot.js, on DOMContentLoaded)
  const stamp = () => window.requestAnimationFrame(() => initStamp(setStatus));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", stamp, { once: true });
  else stamp();
}

function setStatus(msg) {
  const el = document.getElementById("beam-status-msg");
  if (el) el.textContent = msg;
}

// ── Sidebar: one group, its header the Part the matrix is for (js/obc-boot.js writes it) ──
function renderSidebar() {
  const sb = document.getElementById("beam-sidebar");
  const frag = document.createDocumentFragment();
  const hdr = document.createElement("div");
  hdr.className = "beam-tab-group-header";
  hdr.id = "obc-part-header";
  hdr.textContent = "Part 3 · Large Buildings";
  frag.appendChild(hdr);
  for (const tab of OBC_TABS) {
    const btn = document.createElement("button");
    btn.className = "beam-tab-button";
    btn.dataset.tabId = tab.id;
    btn.innerHTML = `<span class="beam-tab-num">${pad2(tab.num)}</span>${escapeHtml(tab.label)}`;
    btn.title = `Section ${pad2(tab.num)} · ${tab.label}`;
    btn.addEventListener("click", () => setActiveTab(tab.id));
    frag.appendChild(btn);
  }
  sb.replaceChildren(frag);
}

// ── Content: every section a card on one page, as O4 ──
function renderContentShell() {
  const content = document.getElementById("beam-content");
  const page = document.createElement("div");
  page.className = "op-onepage";
  for (const tab of OBC_TABS) page.appendChild(sectionCard(tab));
  content.replaceChildren(page);
  document.getElementById("op-v3-sections")?.remove();
}

// The card's title carries V3's #section-NN-title: Section 01 puts its OAA Mode switch beside it.
function sectionCard(tab) {
  const card = document.createElement("section");
  card.className = "bw-asm-group op-v3-card";
  card.id = `obc-panel-${tab.id}`;
  card.dataset.tabId = tab.id;
  card.innerHTML = `
    <header class="bw-asm-group-header">
      <button class="bw-asm-toggle" type="button" aria-expanded="true">▼</button>
      <h3 class="bw-asm-group-name" id="section-${pad2(tab.num)}-title">${pad2(tab.num)} ${escapeHtml(tab.label)}</h3>
    </header>
    <div class="bw-asm-group-body"></div>`;
  const v3 = document.getElementById(tab.v3);
  if (v3) card.querySelector(".bw-asm-group-body").append(v3);
  card.querySelector(".bw-asm-group-header").addEventListener("click", (e) => {
    if (e.target.closest(".oaa-mode-toggle")) return; // Section 01's switch lives in the header
    setCardOpen(card, card.querySelector(".bw-asm-group-body").hidden);
    syncToggleAll();
  });
  return card;
}

function setCardOpen(card, open) {
  card.querySelector(".bw-asm-group-body").hidden = !open;
  const btn = card.querySelector(".bw-asm-toggle");
  btn.textContent = open ? "▼" : "▶";
  btn.setAttribute("aria-expanded", String(open));
}

function anyCardOpen() {
  return [...document.querySelectorAll(".op-v3-card > .bw-asm-group-body")].some((b) => !b.hidden);
}
function syncToggleAll() {
  const btn = document.getElementById("op-toggle-all");
  if (!btn) return;
  const open = anyCardOpen();
  btn.textContent = open ? "−" : "+";
  btn.title = open ? "Collapse every section" : "Expand every section";
  btn.setAttribute("aria-expanded", String(open));
}
function toggleAllCards() {
  const open = !anyCardOpen();
  for (const card of document.querySelectorAll(".op-v3-card")) setCardOpen(card, open);
  syncToggleAll();
  scrollToCard(state.activeTab);
}

// ── The sidebar follows the page, and opens a section ──
function markActive(tabId) {
  state.activeTab = tabId;
  for (const btn of document.querySelectorAll(".beam-tab-button")) {
    const on = btn.dataset.tabId === tabId;
    btn.classList.toggle("active", on);
    if (on) btn.scrollIntoView({ block: "nearest" });
  }
  if (location.hash !== `#${tabId}`) history.replaceState(null, "", `#${tabId}`);
}
function setActiveTab(tabId) {
  if (!OBC_TABS.some((t) => t.id === tabId)) tabId = DEFAULT_TAB;
  const card = document.getElementById(`obc-panel-${tabId}`);
  if (card.querySelector(".bw-asm-group-body").hidden) {
    setCardOpen(card, true);
    syncToggleAll();
  }
  scrollToCard(tabId);
  markActive(tabId);
}
function scrollToCard(tabId) {
  spyQuietUntil = Date.now() + 200;
  if (tabId === DEFAULT_TAB) document.getElementById("beam-content").scrollTop = 0;
  else document.getElementById(`obc-panel-${tabId}`).scrollIntoView({ block: "start" });
}
function updateActiveFromScroll() {
  if (Date.now() < spyQuietUntil) return;
  const content = document.getElementById("beam-content");
  const line = content.getBoundingClientRect().top + 60;
  let current = DEFAULT_TAB;
  for (const card of content.querySelectorAll(".op-v3-card")) {
    if (card.getBoundingClientRect().top > line) break;
    current = card.dataset.tabId;
  }
  markActive(current);
}
function readHash() {
  const id = (location.hash || "").replace(/^#/, "");
  return OBC_TABS.some((t) => t.id === id) ? id : null;
}
function wireScroll() {
  window.addEventListener("hashchange", () => setActiveTab(readHash() || state.activeTab));
  const content = document.getElementById("beam-content");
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
}

// ── The row of controls: Part / Edit / View (wired by js/obc-boot.js) and + / − ──
function wireActionBar() {
  document.getElementById("op-toggle-all")?.addEventListener("click", toggleAllCards);
  // As O4's menu bar: with one menu open, the pointer crossing to another opens that one.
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
}

// Section 01's OAA Mode switch (OBC-Section01.js puts it beside the card's title) takes the form of O4's two-way
// switches, Easy / Expert's: "Smart [pill] Manual", the chosen word lit. V3's two buttons stay and still do the
// work (Section 01 listens for their clicks); the pill clicks the one it points to and follows their state, and
// V3's indicator line becomes the switch's tooltip.
function dressOaaToggle() {
  const header = document.querySelector("#obc-panel-info > .bw-asm-group-header");
  if (!header) return;
  const dress = () => {
    const toggle = header.querySelector(".oaa-mode-toggle");
    if (!toggle || toggle.dataset.dressed) return;
    const smart = toggle.querySelector(".mode-smart");
    const manual = toggle.querySelector(".mode-manual");
    const indicator = toggle.querySelector(".mode-indicator");
    if (!smart || !manual) return;
    toggle.dataset.dressed = "1";
    smart.textContent = "Smart";
    manual.textContent = "Manual";
    const pill = document.createElement("input");
    pill.type = "checkbox";
    pill.className = "op-pill op-view-pill";
    pill.setAttribute("role", "switch");
    pill.setAttribute("aria-label", "Manual OAA entry");
    manual.before(pill);
    pill.addEventListener("change", () => (pill.checked ? manual : smart).click());
    const sync = () => {
      pill.checked = manual.classList.contains("active");
      const tip = (indicator?.textContent || "").replace(/^[^A-Za-z]+/, "").trim();
      toggle.title = `OAA Mode: ${tip}`;
    };
    new window.MutationObserver(sync).observe(manual, { attributes: true, attributeFilter: ["class"] });
    sync();
  };
  dress();
  new window.MutationObserver(dress).observe(header, { childList: true, subtree: true });
}

const DISCLAIMER_SEEN = "obcMatrixDisclaimerSeen";
function showDisclaimerOnFirstLaunch() {
  const el = document.getElementById("disclaimerModal");
  if (!el || !window.bootstrap) return;
  el.addEventListener("hidden.bs.modal", () => localStorage.setItem(DISCLAIMER_SEEN, "true"));
  if (!localStorage.getItem(DISCLAIMER_SEEN)) new window.bootstrap.Modal(el).show();
}

window.OBCMatrix = { state, setActiveTab, TABS: OBC_TABS };

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
