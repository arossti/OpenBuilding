/**
 * Take Off, Eh!'s empty panel (Andy 2026-12-10): the OpenBuilding.ca tools as a hypergraph, drawn in a drawing
 * set's own conventions, in place of the logo and two buttons. The nodes are detail callouts (number over code),
 * in the order a building passes through them (js/ob-apps.mjs APPS); the edges say what each tool hands on.
 * Two edges join more than two tools:
 * - OBJECTIVE and its Builders, one family: the shaded outline around them;
 * - everything a tool writes for ABCD: one manifold, Take Off's description and the family's files merging into
 *   ABCD, the model that holds them all.
 * A node, or its keynote, lit by the pointer or the keyboard lights its edges and its neighbours; a click opens the
 * tool in a new tab, but Take Off's own node, which asks for a PDF, and a Builder's, which opens in a popup over
 * the page (js/builder-popup.mjs).
 */

import { APPS, popupOnClick } from "./ob-apps.mjs";

const W = 880;
const TOP = 30; // the sheet starts here: nothing is drawn above the drawings coming in
const H = 540;

// Node centres and radii, in the viewBox
const POS = {
  ob: { x: 80, y: 210, r: 28 },
  takeoff: { x: 260, y: 210, r: 34 },
  objective: { x: 500, y: 150, r: 32 },
  materials: { x: 395, y: 312, r: 22 },
  assemblies: { x: 465, y: 312, r: 22 },
  sections: { x: 535, y: 312, r: 22 },
  openings: { x: 605, y: 312, r: 22 },
  obc: { x: 790, y: 150, r: 30 },
  abcd: { x: 790, y: 440, r: 36 }
};
const FAMILY = ["objective", "materials", "assemblies", "sections", "openings"];
const BUS_Y = 440;

/** A point `d` along the line from a to b, from a */
function along(a, b, d) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len };
}

/** An arrowhead whose tip is at (x, y), pointing along angle `ang` (radians) */
function head(x, y, ang) {
  const L = 8;
  const S = 3.6;
  const bx = x - L * Math.cos(ang);
  const by = y - L * Math.sin(ang);
  const nx = -Math.sin(ang) * S;
  const ny = Math.cos(ang) * S;
  return `<path class="eco-arrow" d="M${x} ${y}L${bx + nx} ${by + ny}L${bx - nx} ${by - ny}Z"/>`;
}

/** A file, as a drawing set draws a sheet: paper with its corner folded, its type across it; (x, y) its top centre */
function file(x, y, type) {
  const w = 26;
  const h = 32;
  const f = 7;
  const l = x - w / 2;
  const r = x + w / 2;
  return (
    `<g class="eco-file"><path class="eco-file-sheet" d="M${l} ${y}H${r - f}L${r} ${y + f}V${y + h}H${l}Z"/>` +
    `<path class="eco-file-fold" d="M${r - f} ${y}V${y + f}H${r}"/>` +
    `<text class="eco-file-type" x="${x}" y="${y + h / 2 + 5}" text-anchor="middle">${type}</text></g>`
  );
}

/** A straight edge between two nodes, its ends at their rims; arrows at `to` (and at `from` when both); its label
 * `at` a fraction of the way along, `dy` above the line */
function link(a, b, { both = false, label = "", dy = -7, at = 0.5 } = {}) {
  const pa = POS[a];
  const pb = POS[b];
  const s = along(pa, pb, pa.r + 4);
  const e = along(pb, pa, pb.r + 4);
  const ang = Math.atan2(e.y - s.y, e.x - s.x);
  let out = `<g class="eco-edge${both ? " eco-both" : ""}" data-ends="${a} ${b}"><path class="eco-line" d="M${s.x} ${s.y}L${e.x} ${e.y}"/>`;
  out += head(e.x, e.y, ang);
  if (both) out += head(s.x, s.y, ang + Math.PI);
  if (label) {
    const mx = s.x + (e.x - s.x) * at;
    const my = s.y + (e.y - s.y) * at + dy;
    const deg = (ang * 180) / Math.PI;
    out += `<text class="eco-elabel" x="${mx}" y="${my}" text-anchor="middle" transform="rotate(${deg} ${mx} ${my - dy})">${label}</text>`;
  }
  return out + "</g>";
}

function node(app) {
  const p = POS[app.id];
  const small = !!app.parent;
  const here = app.id === "takeoff";
  const cls =
    "eco-node" + (small ? " eco-node-sub" : "") + (here ? " eco-here" : "") + (app.id === "abcd" ? " eco-end" : "");
  const href = here ? "#" : app.href;
  const attrs = here
    ? `href="#" role="button" aria-label="Take Off, Eh! (this app): open a construction PDF"`
    : app.parent
      ? `href="${href}" aria-label="${app.name}: ${app.role}"`
      : `href="${href}" target="_blank" rel="noopener" aria-label="${app.name}: ${app.role}"`;
  const nameY = p.y + p.r + (small ? 13 : 17);
  let g = `<a class="${cls}" data-id="${app.id}" ${attrs}>`;
  if (app.id === "abcd") g += `<circle class="eco-ring2" cx="${p.x}" cy="${p.y}" r="${p.r + 4}"/>`;
  g += `<circle class="eco-ring" cx="${p.x}" cy="${p.y}" r="${p.r}"/>`;
  g += `<path class="eco-split" d="M${p.x - p.r} ${p.y}H${p.x + p.r}"/>`;
  g += `<text class="eco-num" x="${p.x}" y="${p.y - (small ? 6 : 9)}" text-anchor="middle">${app.num}</text>`;
  g += `<text class="eco-code" x="${p.x}" y="${p.y + (small ? 12 : 17)}" text-anchor="middle">${app.code}</text>`;
  g += `<text class="eco-name" x="${p.x}" y="${nameY}" text-anchor="middle">${app.short || app.name}</text>`;
  if (here) g += `<text class="eco-tag" x="${p.x}" y="${nameY + 13}" text-anchor="middle">YOU ARE HERE</text>`;
  if (app.external) {
    g += `<text class="eco-url" x="${p.x}" y="${nameY + 12}" text-anchor="middle">${app.href.replace("https://", "")}</text>`;
  }
  return g + "</a>";
}

/** The sheet's border, with its zones (numbers across, letters down), as a drawing's frame has them */
function frame() {
  let f = `<g class="eco-frame" aria-hidden="true"><rect x="4" y="${TOP + 4}" width="${W - 8}" height="${H - TOP - 8}"/>`;
  const cols = 6;
  const rows = 4;
  for (let i = 1; i < cols; i++) f += `<path d="M${(W / cols) * i} ${TOP + 4}v6M${(W / cols) * i} ${H - 10}v6"/>`;
  const rowH = (H - TOP) / rows;
  for (let i = 1; i < rows; i++) f += `<path d="M4 ${TOP + rowH * i}h6M${W - 10} ${TOP + rowH * i}h6"/>`;
  for (let i = 0; i < cols; i++)
    f += `<text x="${(W / cols) * (i + 0.5)}" y="${TOP + 15}" text-anchor="middle">${i + 1}</text>`;
  for (let i = 0; i < rows; i++)
    f += `<text x="13" y="${TOP + rowH * (i + 0.5) + 3}" text-anchor="middle">${"ABCD"[i]}</text>`;
  return f + "</g>";
}

function svgMarkup() {
  const to = POS.takeoff;
  const tx = to.x + to.r * Math.SQRT1_2; // the description leaves Take Off at its lower right
  const ty = to.y + to.r * Math.SQRT1_2;
  const drop = 320; // and falls to the manifold here, clear of Take Off's name
  const fx = 500; // the family's file falls from the outline's foot
  const hullFoot = 372;
  const abcdIn = POS.abcd.x - POS.abcd.r - 8;

  let s = `<svg class="eco-svg" viewBox="0 ${TOP} ${W} ${H - TOP}" role="group" aria-label="The OpenBuilding.ca tools and what each hands on">`;
  s += frame();

  // OBJECTIVE's family: one hyperedge, the outline around OBJECTIVE and its four Builders
  s += `<g class="eco-edge eco-hull" data-ends="${FAMILY.join(" ")}">`;
  s += `<path class="eco-hull-path" d="M452 102H548Q566 102 574 118L644 280Q652 298 652 316V352Q652 ${hullFoot} 632 ${hullFoot}H368Q348 ${hullFoot} 348 352V316Q348 298 356 280L426 118Q434 102 452 102Z"/>`;
  s += `<text class="eco-elabel eco-hull-label" x="640" y="366" text-anchor="end">OBJECTIVE + BUILDERS</text></g>`;

  // The drawings come in at Take Off from the sheet's top edge, a PDF; a page goes out at its foot, a DXF
  // (Andy 2026-12-10), as well as into ABCD
  s += `<g class="eco-edge" data-ends="takeoff"><path class="eco-line" d="M${to.x} 88V${to.y - to.r - 4}"/>`;
  s += head(to.x, to.y - to.r - 4, Math.PI / 2);
  s += file(to.x, 52, "PDF") + "</g>";
  const ox = to.x - to.r * Math.SQRT1_2; // the DXF leaves Take Off at its lower left
  const oy = to.y + to.r * Math.SQRT1_2;
  const dxfX = 186; // left of Take Off's name, which the line must not cross
  const dxfY = H - 48;
  s += `<g class="eco-edge" data-ends="takeoff"><path class="eco-line" d="M${ox} ${oy}L${dxfX + 10} ${oy + 8}Q${dxfX} ${oy + 10.5} ${dxfX} ${oy + 20}V${dxfY - 4}"/>`;
  s += head(dxfX, dxfY - 4, Math.PI / 2);
  s += file(dxfX, dxfY, "DXF") + "</g>";

  s += link("ob", "takeoff");
  s += link("takeoff", "objective", { label: "the envelope", at: 0.36 });
  s += link("objective", "obc", { both: true, label: "shared fields" });

  // Into ABCD: one hyperedge, many tails, one head
  s += `<g class="eco-edge eco-bus" data-ends="takeoff ${FAMILY.join(" ")} abcd">`;
  s += `<path class="eco-line" d="M${tx} ${ty}L${drop - 8} ${ty + drop - 8 - tx}Q${drop} ${ty + drop - tx} ${drop} ${ty + drop - tx + 12}V${BUS_Y - 10}Q${drop} ${BUS_Y} ${drop + 10} ${BUS_Y}H${abcdIn}"/>`;
  s += `<path class="eco-line" d="M${fx} ${hullFoot}V${BUS_Y}"/>`;
  s += `<circle class="eco-dot" cx="${fx}" cy="${BUS_Y}" r="3"/>`;
  s += head(abcdIn, BUS_Y, 0);
  s += `<text class="eco-elabel" x="${drop + 8}" y="${BUS_Y - 46}">description (TOML)</text>`;
  s += `<text class="eco-elabel" x="${drop + 8}" y="${BUS_Y - 34}">page (DXF)</text>`;
  s += `<text class="eco-elabel" x="${fx + 8}" y="${BUS_Y - 34}">project (CSV)</text>`;
  s += `<text class="eco-elabel" x="${fx + 8}" y="${BUS_Y - 22}">library (.art)</text>`;
  s += `<text class="eco-elabel eco-bus-label" x="${abcdIn - 6}" y="${BUS_Y + 16}" text-anchor="end">ONE MODEL HOLDS EVERY FILE</text>`;
  s += "</g>";

  for (const app of APPS) s += node(app);
  // Every line carries a flow: a short dash travelling it, source to head (animated by flow() below)
  s = s.replace(/<path class="eco-line" d="([^"]+)"\/>/g, '$&<path class="eco-flow" d="$1"/>');
  return s + "</svg>";
}

function notesMarkup() {
  const item = (app) => {
    const here = app.id === "takeoff";
    const name = here
      ? `<span class="eco-note-name">${app.name}</span> <span class="eco-note-here">this app</span>`
      : app.parent
        ? `<a class="eco-note-name" href="${app.href}">${app.name}</a>`
        : `<a class="eco-note-name" href="${app.href}" target="_blank" rel="noopener">${app.name}</a>`;
    return `<span class="eco-note-num">${app.num}</span><div class="eco-note-body">${name}<p>${app.role}</p></div>`;
  };
  let html = "";
  for (const app of APPS.filter((a) => !a.parent)) {
    html += `<li class="eco-note" data-id="${app.id}">${item(app)}`;
    const kids = APPS.filter((a) => a.parent === app.id);
    if (kids.length) {
      html += `<ol class="eco-notes-sub">`;
      for (const k of kids) html += `<li class="eco-note" data-id="${k.id}">${item(k)}</li>`;
      html += `</ol>`;
    }
    html += "</li>";
  }
  return html;
}

/**
 * Set the flows going: each a dash of 12 travelling its line at one slow speed, so a long line takes longer, and
 * each starting a little after the one before, in the order the work passes. A two-way edge (the shared fields)
 * carries one each way. Nothing moves for a reader who asks for reduced motion.
 */
function flow(svg) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const SPEED = 38; // viewBox units a second
  const DASH = 12;
  let i = 0;
  for (const path of [...svg.querySelectorAll(".eco-flow")]) {
    const len = path.getTotalLength();
    const runs = [false];
    if (path.closest(".eco-both")) {
      const back = path.cloneNode();
      path.after(back);
      runs.push(true);
    }
    const paths = [path, path.nextElementSibling?.classList.contains("eco-flow") ? path.nextElementSibling : null];
    runs.forEach((rev, k) => {
      const el = paths[k];
      if (!el || !el.animate) return;
      el.style.strokeDasharray = `${DASH} ${len}`;
      const from = rev ? -len : len + DASH;
      const to = rev ? DASH : 0;
      el.animate([{ strokeDashoffset: from }, { strokeDashoffset: to }], {
        duration: ((len + DASH) / SPEED) * 1000,
        delay: (i++ % 6) * 700,
        iterations: Infinity,
        fill: "backwards"
      });
    });
  }
}

/**
 * Draw the map into `mapHost` and its keynotes into `notesHost` (an <ol>). `onOpenPdf` runs when Take Off's own
 * node is chosen.
 */
export function renderEcosystemMap(mapHost, notesHost, { onOpenPdf } = {}) {
  if (!mapHost) return;
  mapHost.innerHTML = svgMarkup();
  flow(mapHost.querySelector("svg"));
  if (notesHost) notesHost.innerHTML = notesMarkup();
  const root = mapHost.closest(".eco") || mapHost;
  const edges = [...mapHost.querySelectorAll(".eco-edge")];

  // A standards chip is lit only when it is the one under the pointer (Andy 2026-12-10: "individually"); its
  // tool, and that tool's other chips, stand out with it as neighbours
  const light = (id, source) => {
    const near = new Set([id]);
    for (const e of edges) {
      const ends = e.dataset.ends.split(" ");
      const on = ends.includes(id);
      e.classList.toggle("is-lit", on);
      if (on) ends.forEach((n) => near.add(n));
    }
    root.querySelectorAll("[data-id]").forEach((el) => {
      const lit = el.classList.contains("eco-std") ? el === source : el.dataset.id === id;
      el.classList.toggle("is-lit", lit);
      el.classList.toggle("is-near", !lit && near.has(el.dataset.id));
    });
    root.classList.add("eco-focus");
  };
  const unlight = () => {
    root.classList.remove("eco-focus");
    root.querySelectorAll(".is-lit, .is-near").forEach((el) => el.classList.remove("is-lit", "is-near"));
  };

  root.querySelectorAll("[data-id]").forEach((el) => {
    el.addEventListener("mouseenter", () => light(el.dataset.id, el));
    el.addEventListener("mouseleave", unlight);
    el.addEventListener("focusin", () => light(el.dataset.id, el));
    el.addEventListener("focusout", unlight);
  });
  // The Builders open in a popup over Take Off, from their node or their keynote
  for (const app of APPS.filter((a) => a.parent)) {
    root
      .querySelectorAll(`[data-id="${app.id}"] a, a[data-id="${app.id}"]`)
      .forEach((a) => popupOnClick(a, app, app.href));
  }
  const here = mapHost.querySelector('.eco-node[data-id="takeoff"]');
  here?.addEventListener("click", (e) => {
    e.preventDefault();
    onOpenPdf?.();
  });
}
