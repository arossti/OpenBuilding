// inside-faces.mjs
// OBJECTIVE's envelope from the floors' INSIDE faces, as ABCD's topology has
// them (Andy 2026-12-05, Christin): each storey the floor polygon(s) at its
// level, its height to the next level (the roof plan's for the top), read in
// the frame of each sheet's own grid, the way the building description reads
// them (js/description-export.mjs).
// - roof: every storey's top with no storey over it (the top floor, and the
//   RDC past the 2e: Andy's ruling, ABCD BUILDING-GENERATION §8.0 item 3);
// - volume: each storey's area x its own height, the basement's included;
// - walls: each faced exterior wall on an elevation takes the inside faces it
//   shows (its facing, its span on its sheet's grid, its storeys); a face no
//   elevation shows (a party wall) is counted apart (`unshown`), and the
//   bridge writes it as its facing's wall (Andy 2026-12-06). A view frame
//   (Take Off's `elevation_view`, docs/workplans/TAKEOFF-PROJECTED-HOSTS.md
//   Phase 1d) shows every storey's faces in its span: it is drawn loosely, so
//   it clips nothing. Up the face: the view's level lines, else a host's
//   bottom edge at its Level, as the building description reads them.
// Floors without levels: null, and the bridge keeps its older readings.
// Pure: no DOM, so node can check it.

import { frameOf, namedAnchor, sheetAnchor, levelHeights, roofLevelOf, groundStorey } from "../description-export.mjs";
import { storeyLevels, viewLevels } from "../shared/level-lines.mjs";

const FLOORS = ["slab_foundation", "slab_above_grade"];
const NORMAL = { North: [0, 1], South: [0, -1], East: [1, 0], West: [-1, 0] };
const EPS = 1e-9;

function signedArea(r) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    a += r[i].x * r[j].y - r[j].x * r[i].y;
  }
  return a / 2;
}

// the x-intervals of a set of rings on the line y (each ring even-odd, the set unioned)
function intervals(rings, y) {
  const all = [];
  for (const r of rings) {
    const xs = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      if (a.y <= y !== b.y <= y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) all.push([xs[k], xs[k + 1]]);
  }
  all.sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const iv of all) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push(iv.slice());
  }
  return out;
}

const lengthOf = (ivs) => ivs.reduce((s, iv) => s + iv[1] - iv[0], 0);

function overlap(a, b) {
  let s = 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    s += Math.max(0, Math.min(a[i][1], b[j][1]) - Math.max(a[i][0], b[j][0]));
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return s;
}

// The area of A not under B, exactly: between consecutive event heights (every
// corner, every crossing of two edges) each cross-section's length is linear
// in y, so its value at the strip's middle times the strip's height is the
// strip's area. With B empty: the area of A's union.
export function areaNotUnder(A, B) {
  const edges = [];
  const ys = [];
  for (const r of A.concat(B))
    for (let i = 0; i < r.length; i++) {
      edges.push([r[i], r[(i + 1) % r.length]]);
      ys.push(r[i].y);
    }
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const [p, p2] = edges[i];
      const [q, q2] = edges[j];
      const rx = p2.x - p.x;
      const ry = p2.y - p.y;
      const sx = q2.x - q.x;
      const sy = q2.y - q.y;
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < EPS) continue;
      const t = ((q.x - p.x) * sy - (q.y - p.y) * sx) / den;
      const u = ((q.x - p.x) * ry - (q.y - p.y) * rx) / den;
      if (t > EPS && t < 1 - EPS && u > EPS && u < 1 - EPS) ys.push(p.y + t * ry);
    }
  ys.sort((a, b) => a - b);
  let area = 0;
  for (let k = 0; k + 1 < ys.length; k++) {
    const h = ys[k + 1] - ys[k];
    if (h < EPS) continue;
    const y = (ys[k] + ys[k + 1]) / 2;
    const a = intervals(A, y);
    area += h * (lengthOf(a) - (B.length ? overlap(a, intervals(B, y)) : 0));
  }
  return area;
}

/**
 * The storeys, bottom up, from the floors' levels: { storeys: [{ level, height,
 * rings (frame m, counter-clockwise), zones ([{ ring, step, label }]), area, component, sheets }], F (the grid
 * page's frame), ground (the ground storey's index), warnings }, or null when
 * no floor carries a level.
 */
export function storeysOf(projectJson, params = {}) {
  const pages = (projectJson && projectJson.pages) || [];
  const floors = [];
  for (const page of pages)
    for (const p of page.polygons || []) {
      if (p.closed === false || p.scope === "garage" || !FLOORS.includes(p.component)) continue;
      if (!p.vertices || p.vertices.length < 3 || !(p.levels_m && p.levels_m.length)) continue;
      floors.push({ page, poly: p });
    }
  if (!floors.length) return null;
  const warnings = [];
  const gridPage =
    floors.map((f) => f.page).find((pg) => pg.grid && pg.grid.lines && pg.grid.lines.length) ||
    pages.find((pg) => pg.grid && pg.grid.lines && pg.grid.lines.length) ||
    null;
  const F = gridPage ? frameOf(gridPage) : null;
  const byLevel = new Map();
  for (const f of floors) {
    const upm = f.page.calibration && f.page.calibration.pdfUnitsPerMetre;
    if (!upm) {
      warnings.push(`${f.poly.label || "a floor"} (page ${f.page.pageNum}) has no scale: left out`);
      continue;
    }
    const own = f.page.grid && f.page.grid.lines && f.page.grid.lines.length ? frameOf(f.page) : null;
    let toF;
    if (own) toF = own.toFrame;
    else if (F)
      toF = (p) => {
        const g = F.toFrame(p);
        return { x: (g.x * F.upm) / upm, y: (g.y * F.upm) / upm };
      };
    else toF = (p) => ({ x: p.x / upm, y: -p.y / upm });
    let ring = f.poly.vertices.map(toF);
    if (signedArea(ring) < 0) ring = ring.reverse();
    for (const lv of f.poly.levels_m) {
      const key = Math.round(lv * 1000);
      if (!byLevel.has(key))
        byLevel.set(key, { level: lv, rings: [], zones: [], component: f.poly.component, sheets: [] });
      const s = byLevel.get(key);
      s.rings.push(ring);
      // each zone kept with its step (#217) for Take Off's projected faces; the rings above are what is computed
      s.zones.push({ ring, step: Number(f.poly.step_m) || 0, label: f.poly.label || "a floor" });
      const sheet = f.page.sheetId || `page ${f.page.pageNum}`;
      if (!s.sheets.includes(sheet)) s.sheets.push(sheet);
    }
  }
  const storeys = [...byLevel.values()].sort((a, b) => a.level - b.level);
  if (!storeys.length) return null;
  const lh = levelHeights(
    storeys.map((s) => s.level),
    roofLevelOf(pages),
    Number(params.param_wall_height_m) || 0,
    (w) => warnings.push(w)
  );
  if (lh.error) return { error: lh.error, warnings };
  storeys.forEach((s, k) => {
    s.height = lh.heights[k];
    s.area = areaNotUnder(s.rings, []);
  });
  const ground = groundStorey(
    storeys.map((s) => s.component),
    Number(params.param_basement_height_m) || 0
  );
  // the storeys a level line can name (Take Off's level lines carry their storey's level)
  return { storeys, F, ground: ground < 0 ? 0 : ground, warnings, levels: storeyLevels(projectJson) };
}

/** Each storey's top with no storey over it: [{ storey k, area }], the top storey whole. */
export function uncoveredTops(st) {
  return st.storeys.map((s, k) => ({
    k,
    area: k + 1 < st.storeys.length ? areaNotUnder(s.rings, st.storeys[k + 1].rings) : s.area
  }));
}

/**
 * The floors facing ground (Fg), up to the ground storey: [{ storey k, area }],
 * the lowest storey whole, each storey above it where no storey is under it
 * (a ground storey over an unexcavated part of the basement).
 */
export function groundFloors(st) {
  return st.storeys.slice(0, st.ground + 1).map((s, k) => ({
    k,
    area: k
      ? areaNotUnder(
          s.rings,
          st.storeys.slice(0, k).flatMap((b) => b.rings)
        )
      : s.area
  }));
}

/** Each storey's area x its own height, summed: the conditioned volume (m³). */
export function storeyVolume(st) {
  return st.storeys.reduce((v, s) => v + s.area * s.height, 0);
}

/**
 * The floors over outside air (S11 B.6, d_87), above the ground storey: [{
 * storey k, area }], each storey's part with no storey under it (Christin: the
 * 2e past the RDC, 6.01 m², ABCD's soffit).
 */
export function exposedFloors(st) {
  return st.storeys
    .map((s, k) => ({
      k,
      area:
        k > st.ground
          ? areaNotUnder(
              s.rings,
              st.storeys.slice(0, k).flatMap((b) => b.rings)
            )
          : 0
    }))
    .filter((u) => u.k > st.ground);
}

// A storey's ring edges, each with its facing (counter-clockwise: the outside
// is right of travel; the nearest plan direction) and its span on that
// facing's axis (the frame's x for North / South, y for East / West).
// Each with its zone's step (#217), for a reader that needs it; OBJECTIVE's walls do not (facesBehind).
// A storey's exterior faces: each zone's ring edges, less the stretches another zone of the same storey
// shares (one edge laid on another, facing the other way). OBJECTIVE is one zone, so the line between two
// zones of a storey (the Huntsville MURB's ground floor: +600 / 0 / -1400) is inside the building, not exterior wall;
// before, it was counted from both sides (the Huntsville MURB: 2 x 44.48 m x 3.372 m = 299.98 m², Andy 2026-12-15).
function* faceEdges(s) {
  const zones = s.zones && s.zones.length ? s.zones : s.rings.map((ring) => ({ ring, step: 0 }));
  const edges = [];
  zones.forEach(({ ring: r, step }, z) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len >= 1e-6) edges.push({ z, a, b, len, step: step || 0 });
    }
  });
  const TOL = 0.002; // 2 mm: two zones' rings share coordinates within 2 quanta
  for (const e of edges) {
    const ux = (e.b.x - e.a.x) / e.len;
    const uy = (e.b.y - e.a.y) / e.len;
    // the stretches of e (0..len along it) that another zone's edge lies on, running the other way
    const covered = [];
    for (const f of edges) {
      if (f.z === e.z) continue;
      const fx = (f.b.x - f.a.x) / f.len;
      const fy = (f.b.y - f.a.y) / f.len;
      if (ux * fx + uy * fy > -0.9999) continue;
      const off = (q) => Math.abs((q.x - e.a.x) * uy - (q.y - e.a.y) * ux);
      if (off(f.a) > TOL || off(f.b) > TOL) continue;
      const t = (q) => (q.x - e.a.x) * ux + (q.y - e.a.y) * uy;
      const lo = Math.max(0, Math.min(t(f.a), t(f.b)));
      const hi = Math.min(e.len, Math.max(t(f.a), t(f.b)));
      if (hi - lo > TOL) covered.push([lo, hi]);
    }
    covered.sort((p, q) => p[0] - q[0]);
    const pieces = [];
    let at = 0;
    for (const [lo, hi] of covered) {
      if (lo - at > TOL) pieces.push([at, lo]);
      at = Math.max(at, hi);
    }
    if (e.len - at > TOL) pieces.push([at, e.len]);
    const nx = uy;
    const ny = -ux;
    const facing = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? "East" : "West") : ny > 0 ? "North" : "South";
    const ax = facing === "North" || facing === "South" ? "x" : "y";
    for (const [t0, t1] of pieces) {
      const p = { x: e.a.x + ux * t0, y: e.a.y + uy * t0 };
      const q = { x: e.a.x + ux * t1, y: e.a.y + uy * t1 };
      yield { facing, lo: Math.min(p[ax], q[ax]), hi: Math.max(p[ax], q[ax]), len: t1 - t0, step: e.step };
    }
  }
}

// A view read on its sheet's grid: its span along its facing's axis (m, the
// frame's), its bottom and top (m), `zOf` (a page y to a level, m) and the
// anchor that placed it; null when the sheet's grid does not place it. Up the
// face: the view's level lines (Take Off's `viewLevels`), else a host's bottom
// edge at its Level (blank: the ground storey's). A view frame has no height
// of its own (bottom and top unbounded), and no `zOf` without a level line.
function readWall(st, w) {
  const F = st.F;
  const nrm = NORMAL[w.poly.facing];
  if (!nrm || !F) return null;
  const ax = nrm[0] ? 1 : 0;
  const famM = ax === 0 ? F.along : F.across;
  const famNames = ax === 0 ? F.alongNames : F.acrossNames;
  const fromInside = w.page.classification === "section";
  const lowLeft = (w.poly.facing === "South" || w.poly.facing === "East") !== fromInside;
  const anchor =
    namedAnchor(w.page, w.upm, famM, famNames, lowLeft, w.poly) || sheetAnchor(w.page, w.upm, famM, lowLeft);
  if (!anchor || anchor.refused) return null;
  const xs = w.poly.vertices.map((v) => v.x);
  const ysPage = w.poly.vertices.map((v) => v.y);
  const span = [anchor.at(Math.min(...xs)), anchor.at(Math.max(...xs))].sort((a, b) => a - b);
  const head = Math.min(...ysPage);
  const foot = Math.max(...ysPage);
  const frame = w.poly.component === "elevation_view";
  const lv = viewLevels(w.page.grid && w.page.grid.lines, w.upm, st.levels || [], head, foot);
  if (frame)
    return {
      w,
      frame,
      facing: w.poly.facing,
      ax,
      span,
      bottom: -Infinity,
      top: Infinity,
      anchor,
      zOf: lv ? lv.zOf : null
    };
  const level = w.poly.levels_m && w.poly.levels_m.length ? w.poly.levels_m[0] : st.storeys[st.ground].level;
  const zOf = lv ? lv.zOf : (y) => level + (foot - y) / w.upm;
  return { w, frame, facing: w.poly.facing, ax, span, bottom: zOf(foot), top: zOf(head), anchor, zOf };
}

/**
 * An opening's head below the top of the face it stands on (S10 `eh_`, the
 * overhang's height, F280 Annex A; Andy 2026-12-11, TAKEOFF-PROJECTED-HOSTS
 * §7 Q3): the top of the storey its sill is in (a stepped zone's walls rise to
 * its storey's top; the top storey's is the roof's level). → { head } (m), or
 * { refused } with the reason; null when its view's grid does not place it.
 */
export function headBelowFace(st, w, o) {
  const r = readWall(st, w);
  if (!r) return null;
  if (!r.zOf) return { refused: "its view frame has no level line" };
  const ys = o.vertices.map((v) => v.y);
  const sill = r.zOf(Math.max(...ys));
  // a storey reaches down to its lowest zone's floor (a step down), as the description reads it
  let s = null;
  for (const t of st.storeys) {
    const low = t.level + Math.min(0, ...(t.zones || []).map((z) => z.step || 0));
    if (low <= sill + 0.001 && sill < t.level + t.height - 0.001) s = t;
  }
  if (!s) return { refused: "its sill is in no storey" };
  return { head: s.level + s.height - r.zOf(Math.min(...ys)) };
}

/**
 * The inside face an opening on a faced wall stands on: the length (m) of
 * the ring edge of its wall's facing, on the storey its sill is in, that its
 * span overlaps best; null when the wall's grid does not place it or no face
 * is under it. Trust sizes a curtain wall traced as wide as its face or wider
 * to the face, the building description's `fills = "face"`.
 */
export function faceUnder(st, w, o) {
  const r = readWall(st, w);
  if (!r) return null;
  if (!r.zOf) return null;
  const xs = o.vertices.map((v) => v.x);
  const sill = r.zOf(Math.max(...o.vertices.map((v) => v.y)));
  const s = st.storeys.find((t) => sill >= t.level - 0.01 && sill < t.level + t.height - 0.01);
  if (!s) return null;
  const span = [r.anchor.at(Math.min(...xs)), r.anchor.at(Math.max(...xs))].sort((a, b) => a - b);
  let best = null;
  for (const e of faceEdges(s)) {
    if (e.facing !== r.facing) continue;
    const over = Math.min(e.hi, span[1]) - Math.max(e.lo, span[0]);
    if (over <= 0.001) continue;
    const score = over / (Math.max(e.hi, span[1]) - Math.min(e.lo, span[0]));
    if (!best || score > best.score) best = { score, len: e.len };
  }
  return best ? best.len : null;
}

/**
 * The inside faces each faced wall shows. walls: [{ key, page, poly, upm }]
 * (exterior walls on elevations or sections, a facing each). → { byWall:
 * Map key → m², unanchored: [labels], unanchoredKeys, unshown: { facing → m² } }. A wall's
 * span is its outline on its sheet's grid (lines named as the plan's, else all
 * of the plan's family); its height from its Level (blank: the ground
 * storey's) up. Each storey's face goes to the wall of its facing whose span
 * best matches the face's (a courtyard elevation takes the courtyard's face).
 */
export function facesBehind(st, walls) {
  const read = [];
  const unanchored = [];
  for (const w of walls) {
    const r = readWall(st, w);
    if (r) read.push(r);
    else unanchored.push(w);
  }
  const byWall = new Map();
  const unshown = {};
  st.storeys.forEach((s, k) => {
    if (k < st.ground) return; // below grade: the basement walls, d_94
    const z1 = s.level + s.height;
    for (const { facing, lo, hi, len } of faceEdges(s)) {
      // every face its storey's whole height, level to level, its floor's edge included: OBJECTIVE is one zone, so
      // a facing's wall is contiguous from the lowest floor to the roof, with no gap between levels, whatever a
      // zone's step (Andy 2026-12-12: "the 'wall area' per level OBJECTIVE consumes must include its floor, the
      // area its floor occupies, as OBJECTIVE considers a 'ONE ZONE' model … so no horizontal gaps between levels")
      const z0 = s.level;
      let best = null;
      for (const rw of read) {
        if (rw.facing !== facing) continue;
        // which storeys a view shows: those its height reaches (a frame: all); the face is counted whole, never
        // clipped by a host's height (Phase 1d, TAKEOFF-PROJECTED-HOSTS §3.6: the plan's faces are the wall)
        if (Math.min(z1, rw.top) - Math.max(z0, rw.bottom) <= 0.01) continue;
        const over = Math.min(hi, rw.span[1]) - Math.max(lo, rw.span[0]);
        if (over <= 0.001) continue;
        const score = over / (Math.max(hi, rw.span[1]) - Math.min(lo, rw.span[0]));
        if (!best || score > best.score) best = { rw, score };
      }
      if (best) byWall.set(best.rw.w.key, (byWall.get(best.rw.w.key) || 0) + len * (z1 - z0));
      else unshown[facing] = (unshown[facing] || 0) + len * (z1 - z0);
    }
  });
  return {
    byWall,
    unanchored: unanchored.map((w) => w.poly.label || "a wall"),
    unanchoredKeys: unanchored.map((w) => w.key),
    unshown
  };
}
