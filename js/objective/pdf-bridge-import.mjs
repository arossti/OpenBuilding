// pdf-bridge-import.mjs
// OBJECTIVE side of the Take Off, Eh! bridge (Trust / Trust + Verify). Reads the
// parser's saved projects from IndexedDB, runs the shared aggregator
// (js/shared/polygon-map.mjs) and writes the results into OBJECTIVE's own
// fields — V3's StateManager on window.TEUI — then recalculates once.
//
// Andy 2026-11-25: "S11, S12, and 'Conditioned Area' as the sum in S02 of all
// interior plan spaces." V3_TARGETS below is that mapping. Walls, windows and
// doors reach S11 by the facing set on each wall in Take Off, Eh!, the openings
// as multiplier rows (roadmap §4 V4-7, ruled 2026-12-03): planOpenings.

import * as IDB from "../shared/indexed-db-store.mjs";
import { computeAllDimensions } from "../shared/polygon-map.mjs";
import { topFloor } from "../shared/top-floor.mjs";
import {
  storeysOf,
  uncoveredTops,
  storeyVolume,
  facesBehind,
  groundFloors,
  exposedFloors,
  faceUnder,
  headBelowFace
} from "./inside-faces.mjs";
import { isView, openingsOnWalls } from "../description-export.mjs";

// The geometry parameters the aggregator lifts polygons with, as entered in
// Take Off, Eh!'s sidebar (the project's params).
// (the roof pitch as rise:run, param_roof_rise2: Andy 2026-12-08, degrees replaced)
const PARAM_FIELDS = ["param_wall_height_m", "param_basement_height_m", "param_roof_rise2"];
// read too, but never required: most buildings have no frost walls
const OPTIONAL_PARAMS = ["param_frost_wall_depth_m", "param_north_arrow_deg"];

// OBJECTIVE field ← aggregated dimension. `dim` names a polygon-map
// dimension; `volume` multiplies one by V3's own typical floor-to-floor
// height (S12 g_106); `topFloor` is the top floor's inside area
// (js/shared/top-floor.mjs).
export const V3_TARGETS = [
  {
    field: "h_15",
    label: "S02 B.3 Conditioned Area (m\u00b2)",
    dim: "project_total_floor_area",
    note: "every interior plan space: foundation + above-grade floor plates"
  },
  // The ceiling is the top floor's inside area (V4-7, Andy 2026-12-03), not the
  // traced roof x pitch: that stays in Take Off for the sloped area and gables.
  {
    field: "d_85",
    label: "S11 B.4 Roof (m\u00b2)",
    topFloor: true,
    note: "the ceiling: the top floor's inside area"
  },
  {
    field: "d_86",
    label: "S11 B.5 Walls above grade (m\u00b2)",
    dim: "dim_exterior_wall_area",
    note: "net of the windows drawn in them"
  },
  { field: "d_94", label: "S11 B.9 Walls below grade (m\u00b2)", dim: "dim_foundation_wall_area" },
  { field: "d_95", label: "S11 B.10 Slab (m\u00b2)", dim: "dim_foundation_slab_floor_area" },
  {
    field: "d_105",
    label: "S12 B.13 Conditioned volume (m\u00b3)",
    volume: "project_total_floor_area",
    note: "floor plates \u00d7 S12's typical floor-to-floor height"
  }
];

// S11's rows (V3 keys): ten wall rows, forty window rows, twelve door rows.
const sfx = (base, n) =>
  Array.from(
    { length: n },
    (_, i) => base + (i < 26 ? "abcdefghijklmnopqrstuvwxyz"[i] : "a" + "abcdefghijklmnopqrstuvwxyz"[i - 26])
  );
const WALL_ROWS = ["86", ...sfx("87", 9)];

// the description's quantum in metres: whole mm on every sheet (Andy 2026-12-08)
const quantumM = () => 0.001;

function shoelace(v) {
  let a = 0;
  for (let i = 0; i < v.length; i++) {
    const j = (i + 1) % v.length;
    a += v[i].x * v[j].y - v[j].x * v[i].y;
  }
  return Math.abs(a) / 2;
}

function inside(pt, v) {
  let c = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    if (v[i].y > pt.y !== v[j].y > pt.y && pt.x < ((v[j].x - v[i].x) * (pt.y - v[i].y)) / (v[j].y - v[i].y) + v[i].x)
      c = !c;
  }
  return c;
}

// Walls, windows and doors by facing. A view's facing is set on it in Take
// Off's summary table (a traced host, or a view frame). With the floors' levels
// (`st`, inside-faces.mjs) a wall's area is the INSIDE faces it shows, as ABCD's
// topology has them (Andy 2026-12-05), not its outline on the elevation; a host
// its sheet's grid cannot place keeps its outline, and the faces no elevation
// shows (party walls) are counted apart.
// The openings are the building description's list of openings on their walls
// (TAKEOFF-PROJECTED-HOSTS Phase 3b; Andy 2026-12-12: "the window defined within
// its host wall … it needs an area, fundamentally"): an elevation's, or a window
// placed on the plan, once the two are matched and ruled, each storey's own,
// in whole mm (§7 Q5), its head below the top of the face it stands on (its
// storey's top; §7 Q3), the S10 `eh_`; planOpenings groups them into S11's rows.
// A plan window and an elevation window left unruled are neither, named: they
// are ruled at Take Off's Export (§7 Q7). An opening the list cannot place is
// read from its traced rectangle, on the whole mm, its head below its host's top
// edge, and named with why (§7 Q6); a view frame's is not read (a frame has no
// edge to measure from). Without the floors' levels, or where the description
// is refused, every opening is read from its rectangle so, and said.
export function envelopeByFacing(projectJson, st = null) {
  const byFacing = new Map();
  const unconfirmed = [];
  const notRead = [];
  const headFromHost = [];
  const fromRectangle = [];
  const faced = [];
  for (const page of (projectJson && projectJson.pages) || []) {
    const upm = page.calibration && page.calibration.pdfUnitsPerMetre;
    if (!upm) continue;
    for (const p of page.polygons || [])
      if (p.closed && p.scope !== "garage" && (p.type || "area") === "area" && p.facing && isView(p, page))
        faced.push({ key: p.id + "@" + page.pageNum, page, poly: p, upm });
  }
  const shown = st && !st.error && st.storeys.length ? { ...facesBehind(st, faced), st } : null;
  // the list of openings on their walls (Phase 3a): only with the floors' levels
  const L = shown ? openingsOnWalls(projectJson) : null;
  const listed = L && !L.refused ? L : null;
  const listNote = !shown
    ? null
    : listed
      ? null
      : `the building description cannot place the openings (${L.refused}): each read from its traced rectangle`;
  const inList = new Set();
  const disputed = new Set();
  const whyNot = new Map();
  if (listed) {
    for (const e of listed.openings) if (e.elevation) inList.add(e.elevation);
    for (const d of listed.disputes) disputed.add(d.elevation.src);
    for (const n of listed.notWritten) whyNot.set(n.src, n.why);
  }
  const mm = (m) => Math.round(m * 1000) / 1000; // whole mm (§7 Q5)
  const facingOf = (facing) => {
    const f = byFacing.get(facing) || { facing, wall: 0, outline: 0, openings: [] };
    byFacing.set(facing, f);
    return f;
  };
  for (const page of (projectJson && projectJson.pages) || []) {
    const upm = page.calibration && page.calibration.pdfUnitsPerMetre;
    const polys = (page.polygons || []).filter((p) => p.closed && p.scope !== "garage");
    if (!upm) continue;
    const walls = polys.filter((p) => (p.type || "area") === "area" && isView(p, page));
    const sheet = page.sheetId || "page " + page.pageNum;
    for (const w of walls) {
      if (!w.facing) {
        unconfirmed.push(`${w.label || "wall"} on page ${page.pageNum}`);
        continue;
      }
      const key = w.id + "@" + page.pageNum;
      const placed = shown && !shown.unanchoredKeys.includes(key);
      const frame = w.component === "elevation_view";
      if (frame && !placed) {
        notRead.push(
          `${w.label || "a view frame"} on ${sheet} (a view frame is read through the floors' Levels and its sheet's grid, named as the plan's)`
        );
        continue;
      }
      const f = facingOf(w.facing);
      const outline = frame ? 0 : shoelace(w.vertices) / (upm * upm);
      f.outline += outline;
      f.wall += placed ? shown.byWall.get(key) || 0 : outline;
      const wallTop = Math.min(...w.vertices.map((v) => v.y));
      for (const o of polys.filter((p) => p.type === "window" || p.type === "door")) {
        const c = {
          x: o.vertices.reduce((a, v) => a + v.x, 0) / o.vertices.length,
          y: o.vertices.reduce((a, v) => a + v.y, 0) / o.vertices.length
        };
        if (!inside(c, w.vertices)) continue;
        const src = o.id + "@" + page.pageNum;
        const what = `${o.label || o.type} on ${sheet}`;
        if (listed) {
          // on the list (written below, by its own facing), or one of an unruled pair (named below)
          if (inList.has(src) || disputed.has(src)) continue;
          const why = whyNot.get(src) || "not on the building description's list";
          if (frame) {
            notRead.push(`${what} (${why})`);
            continue;
          }
          fromRectangle.push(`${what} (${why})`);
        }
        const xs = o.vertices.map((v) => v.x);
        const ys = o.vertices.map((v) => v.y);
        let width = (Math.max(...xs) - Math.min(...xs)) / upm;
        // a curtain wall traced as wide as its inside face or wider fills the
        // face (2 quanta: the building description's `fills = "face"`)
        if (o.assembly_preset && placed) {
          const len = faceUnder(shown.st, { key, page, poly: w, upm }, o);
          if (len != null && width + 2 * quantumM() >= len) width = len;
        }
        // its head below its host's top edge; with the floors' levels and no list, below the top of its face
        let head = (Math.min(...ys) - wallTop) / upm;
        if (placed && !listed) {
          const hb = headBelowFace(shown.st, { key, page, poly: w, upm }, o);
          if (hb && hb.refused && frame) {
            notRead.push(`${what} (${hb.refused})`);
            continue;
          }
          if (hb && hb.refused) headFromHost.push(`${o.label || o.type} on ${sheet} (${hb.refused})`);
          else if (hb) head = hb.head;
        }
        f.openings.push({
          kind: o.type,
          label: o.label,
          w: mm(width),
          h: mm((Math.max(...ys) - Math.min(...ys)) / upm),
          head: mm(head),
          // a "same size as…" copy's family: the opening it was stamped from
          family: o.same_as || o.id
        });
      }
    }
  }
  // An inside face no elevation shows (Christin's west party wall on line 1) is
  // exterior wall all the same (Andy 2026-12-06: "yes to the party wall"; the
  // client's model and ABCD's take-off count it): its facing's row.
  if (shown)
    for (const [facing, a] of Object.entries(shown.unshown)) {
      if (a <= 0.005) continue;
      facingOf(facing).wall += a;
    }
  // the list's openings, each on its own facing, whatever drew it
  if (listed) {
    for (const e of listed.openings)
      facingOf(e.facing).openings.push({
        kind: e.kind,
        label: e.label,
        w: (e.fills && e.face_mm ? e.face_mm : e.width_mm) / 1000,
        h: e.height_mm / 1000,
        head: e.head_mm / 1000,
        family: e.family,
        source: e.source
      });
    for (const d of listed.disputes)
      notRead.push(
        `${d.tag} (${d.sheet}, on the plan) and ${d.elevation.label}, one opening on storey ${d.k + 1} that disagree: neither is read until it is ruled at Take Off's Export`
      );
    // a plan window the list could not write has no rectangle to read (an elevation's is read above)
    for (const n of listed.notWritten) if (/on the plan\)$/.test(n.what)) notRead.push(`${n.what} (${n.why})`);
  }
  return {
    facings: [...byFacing.values()].filter((f) => f.wall > 0),
    unconfirmed,
    notRead,
    headFromHost,
    fromRectangle,
    listNote,
    inside: shown ? { unanchored: shown.unanchored, unshown: shown.unshown } : null
  };
}

// ── S11's opening rows: multipliers (roadmap §4 V4-7, ruled 2026-12-03) ──
// One row per (facing, W, H, head below the top of its face), its quantity the
// count. Openings on one facing whose W and H are each within 1" of the most
// common size form a size group, every one compared to that size (never to a
// neighbour, so 3/4" steps cannot chain). A group of more than one traced size
// is the user's question: merge[id] true writes it at the common size, false
// keeps a row per traced size. Exact traces, and a family of "same size as…"
// copies (Take Off's stamp: they share `family`), pass without a question.
// coarse drops the height key (fewer rows). Nothing is dropped silently: what
// S11 has no row for comes back in `overflow`.
export const S11_ROWS = { wall: 10, window: 39, door: 12 };
const TOL = 0.0254 + 1e-6; // 1"

// Greedy clusters of `items` by `keyOf` (an array of numbers): the most common
// key among those left seeds a cluster of every item within TOL of it on every
// axis. Ties go to the larger count, then the first traced.
function clusterByMode(items, keyOf) {
  const left = items.slice();
  const out = [];
  while (left.length) {
    const counts = new Map();
    for (const it of left) {
      const k = keyOf(it).join("x");
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    let modeKey = null;
    let best = 0;
    for (const [k, c] of counts)
      if (c > best) {
        best = c;
        modeKey = k;
      }
    const mode = modeKey.split("x").map(Number);
    const inGroup = (it) => keyOf(it).every((v, i) => Math.abs(v - mode[i]) <= TOL);
    out.push({ mode, items: left.filter(inGroup) });
    for (let i = left.length - 1; i >= 0; i--) if (inGroup(left[i])) left.splice(i, 1);
  }
  return out;
}

const area = (items) => items.reduce((a, o) => a + o.w * o.h, 0);

// The plan the preview starts from: the user's choices, and, until they rule on
// coarse, the height key kept unless keeping it leaves openings out that
// grouping by size alone would fit (`coarseOffered` says the choice matters).
export function planEnvelope(env, choices = {}) {
  const fine = planOpenings(env, { ...choices, coarse: false });
  const rough = planOpenings(env, { ...choices, coarse: true });
  const left = (p) => p.overflow.filter((o) => o.kind !== "wall").reduce((n, o) => n + o.openings, 0);
  const offered = left(fine) > 0;
  let plan;
  if (typeof choices.coarse === "boolean") plan = choices.coarse ? rough : fine;
  else plan = offered && left(rough) < left(fine) ? rough : fine;
  return { ...plan, coarseOffered: offered || plan === rough };
}

export function planOpenings(env, { merge = {}, coarse = false } = {}) {
  const groups = []; // the size questions
  const rows = []; // { facing, kind, w, h, head, count, traced }
  const facings = env.facings.slice(0, S11_ROWS.wall);
  for (const f of facings) {
    for (const kind of ["window", "door"]) {
      const ops = f.openings.filter((o) => o.kind === kind);
      for (const g of clusterByMode(ops, (o) => [o.w, o.h])) {
        const [w, h] = g.mode;
        const sizes = new Set(g.items.map((o) => `${o.w}x${o.h}`));
        const id = `${f.facing}|${kind}|${w}x${h}`;
        let units; // [{ w, h, items }]
        // a family of stamped copies is one size by the user's own act: no question
        const families = new Set(g.items.map((o) => o.family));
        if (sizes.size > 1 && families.size > 1) {
          const ws = g.items.map((o) => o.w);
          const hs = g.items.map((o) => o.h);
          groups.push({
            id,
            facing: f.facing,
            kind,
            count: g.items.length,
            w,
            h,
            wRange: [Math.min(...ws), Math.max(...ws)],
            hRange: [Math.min(...hs), Math.max(...hs)],
            sizes: sizes.size,
            traced: area(g.items),
            asOne: g.items.length * w * h,
            merged: merge[id] !== false
          });
        }
        if (sizes.size > 1 && families.size > 1 && merge[id] === false) {
          const exact = new Map();
          for (const o of g.items) {
            const k = `${o.w}x${o.h}`;
            if (!exact.has(k)) exact.set(k, { w: o.w, h: o.h, items: [] });
            exact.get(k).items.push(o);
          }
          units = [...exact.values()];
        } else units = [{ w, h, items: g.items }];
        for (const u of units) {
          const byHead = coarse ? [{ mode: [null], items: u.items }] : clusterByMode(u.items, (o) => [o.head]);
          for (const b of byHead)
            rows.push({
              facing: f.facing,
              kind,
              w: u.w,
              h: u.h,
              head: b.mode[0],
              count: b.items.length,
              traced: area(b.items)
            });
        }
      }
    }
  }
  const need = { window: 0, door: 0 };
  for (const r of rows) need[r.kind]++;
  const overflow = [];
  for (const kind of ["window", "door"]) {
    const extra = rows.filter((r) => r.kind === kind).slice(S11_ROWS[kind]);
    if (extra.length)
      overflow.push({
        kind,
        rows: extra.length,
        openings: extra.reduce((n, r) => n + r.count, 0),
        area: extra.reduce((a, r) => a + r.w * r.h * r.count, 0)
      });
  }
  const extraWalls = env.facings.slice(S11_ROWS.wall);
  if (extraWalls.length)
    overflow.push({
      kind: "wall",
      rows: extraWalls.length,
      openings: extraWalls.reduce((n, f) => n + f.openings.length, 0),
      area: extraWalls.reduce((a, f) => a + f.wall, 0)
    });
  return { rows, groups, need, overflow, coarse };
}

function v3() {
  return window.TEUI || {};
}

// The model on screen (Andy: Reference and Target are independent; a feature
// reads and writes the model shown): the Target's ids, or the Reference's
// ref_ ids while the Reference is shown. Trust in each model in turn fills both.
// A plan facing as the compass reads it: turned by the drawing's north arrow
// (Take Off's North Arrow, clockwise from the sheet's up; Andy 2026-12-07), to
// the nearest of S10's eight. Christin, 45°: North -> NorthWest, East ->
// NorthEast, South -> SouthEast, West -> SouthWest. No arrow: as drawn.
const COMPASS = ["North", "NorthEast", "East", "SouthEast", "South", "SouthWest", "West", "NorthWest"];
export function compassFacing(facing, arrowDeg) {
  const a = Number(arrowDeg);
  const k = COMPASS.indexOf(facing);
  if (!a || k < 0) return facing;
  const bearing = (((k * 45 - a) % 360) + 360) % 360;
  return COMPASS[Math.round(bearing / 45) % 8];
}

function onScreen(SM) {
  if (!SM || !window.TEUI?.ReferenceToggle?.isReferenceMode?.()) return SM;
  return {
    getValue: (id) => SM.getValue("ref_" + id),
    setValue: (id, v, how) => SM.setValue("ref_" + id, v, how),
    muteListeners: () => SM.muteListeners?.(),
    unmuteListeners: () => SM.unmuteListeners?.()
  };
}

function readParams(project) {
  const fromProject = (project && project.projectJson && project.projectJson.params) || {};
  const params = {};
  for (const key of [...PARAM_FIELDS, ...OPTIONAL_PARAMS]) {
    if (fromProject[key] != null && fromProject[key] !== "") params[key] = fromProject[key];
  }
  return params;
}

// The North Arrow as Take Off's panel shows it (Andy 2026-12-08: CAD's angle,
// 90 = north up the sheet); the kept value is clockwise from the sheet's up.
function northShown(kept) {
  const a = (((90 - Number(kept)) % 360) + 360) % 360;
  return a > 180 ? a - 360 : a;
}

function num(v) {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function listProjects() {
  return IDB.listProjects();
}

// The S11 envelope row's text, for a plan of its openings.
export function envelopeSummary(env, plan) {
  if (!env.facings.length) return "No wall has a facing yet: set each in Take Off, Eh!'s summary table.";
  const n = (kind) => plan.rows.filter((r) => r.kind === kind).reduce((a, r) => a + r.count, 0);
  const parts = [
    env.facings.map((f) => `${f.facing}: wall ${f.wall.toFixed(2)} m², ${f.openings.length} opening(s)`).join(" · "),
    ` — ${n("window")} window(s) in ${plan.need.window} row(s) of S11's ${S11_ROWS.window}, ` +
      `${n("door")} door(s) in ${plan.need.door} row(s) of its ${S11_ROWS.door}: one row per facing, size` +
      (plan.coarse ? "" : " and height below the top of its face") +
      ", its quantity the count."
  ];
  for (const o of plan.overflow)
    parts.push(
      ` NOT WRITTEN: ${o.rows} ${o.kind} row(s) more than S11 has` +
        (o.kind === "wall"
          ? ` (${o.area.toFixed(2)} m² of wall and its ${o.openings} opening(s)).`
          : `, ${o.openings} ${o.kind}(s), ${o.area.toFixed(2)} m².`)
    );
  if (env.inside) {
    parts.push(" Wall areas: the plans' inside faces each elevation shows (ABCD's), not the elevations' outlines.");
    const un = Object.entries(env.inside.unshown).filter(([, a]) => a > 0.005);
    if (un.length)
      parts.push(
        ` Inside faces no elevation shows (party walls, or a face not traced), written as their facing's wall: ` +
          un.map(([f, a]) => `${f} ${a.toFixed(2)} m²`).join(", ") +
          "."
      );
    if (env.inside.unanchored.length)
      parts.push(
        ` Placed by their outline (no grid on their sheet, named as the plan's): ${env.inside.unanchored.join(", ")}.`
      );
  }
  if (env.unconfirmed.length) parts.push(` Not imported (no facing set): ${env.unconfirmed.join(", ")}.`);
  if (env.notRead.length) parts.push(` Not read: ${env.notRead.join("; ")}.`);
  if (env.headFromHost.length)
    parts.push(` Heads (eh_) from their host's top edge, not their face's: ${env.headFromHost.join("; ")}.`);
  if (env.listNote) parts.push(` Openings: ${env.listNote}.`);
  if (env.fromRectangle && env.fromRectangle.length)
    parts.push(
      ` Read from their traced rectangles, heads from their host's top edge (the building description cannot place them on a face: pull the grid on the elevation, its lines named as the plan's): ${env.fromRectangle.join("; ")}.`
    );
  return parts.join("");
}

export async function buildPreview(projectUuid, choices = {}) {
  const project = await IDB.getProject(projectUuid);
  if (!project) throw new Error("project not found: " + projectUuid);
  const params = readParams(project);
  const dims = computeAllDimensions({ projectJson: project.projectJson, params });
  const SM = onScreen(v3().StateManager);
  const f2f = num(SM?.getValue("g_106"));
  // the storeys by their levels (Christin): the roof, the volume and the walls from them
  const st = storeysOf(project.projectJson, params);
  const byLevels = st && !st.error && st.storeys.length ? st : null;

  const note = (t) =>
    byLevels && byLevels.ground > 0 && t.field === "d_95"
      ? "the floors facing ground: the basement's, and the ground storey's where no basement is under it (Fg)"
      : byLevels && t.volume
        ? "each storey's area \u00d7 its own height, by the levels (a basement's included)"
        : byLevels && t.topFloor
          ? "every storey's top with no storey over it"
          : t.note;
  const rows = V3_TARGETS.map((t) => {
    const agg = t.topFloor
      ? byLevels
        ? roofAgg(byLevels)
        : topFloorAgg(project.projectJson)
      : t.volume && byLevels
        ? volumeAgg(byLevels)
        : t.field === "d_95" && byLevels && byLevels.ground > 0
          ? slabAgg(byLevels)
          : dims[t.dim || t.volume] || { value: null, contributors: [], warnings: [] };
    let value = agg.value;
    let summary = buildSummary(agg);
    if (t.volume && value != null && !byLevels) {
      if (f2f && f2f > 0) {
        value = value * f2f;
        summary = `${summary} \u00d7 ${f2f} m (S12 floor-to-floor)`;
      } else {
        value = null;
        summary = "S12's typical floor-to-floor height (g_106) is blank";
      }
    }
    const current = SM ? num(SM.getValue(t.field)) : null;
    return {
      dimId: t.field,
      label: t.label,
      current,
      computed: value != null ? Number(value.toFixed(2)) : null,
      summary: note(t) ? `${t.label}: ${note(t)}. ${summary}` : `${t.label}. ${summary}`,
      contributors: agg.contributors || [],
      warnings: agg.warnings || [],
      hasValue: value != null,
      missingParams: extractMissingParams(agg),
      assemblyPresets: uniquePresets(agg.contributors || [])
    };
  });

  // the floors over outside air (d_87), by the levels only: a soffit needs a storey's place over the one below
  if (byLevels) {
    const agg = exposedAgg(byLevels);
    const i86 = rows.findIndex((r) => r.dimId === "d_86");
    rows.splice(i86 + 1, 0, {
      dimId: "d_87",
      label: "S11 B.6 Floor exposed (m\u00b2)",
      current: SM ? num(SM.getValue("d_87")) : null,
      computed: Number(agg.value.toFixed(2)),
      summary: `S11 B.6 Floor exposed (m\u00b2): each storey above the ground storey where no storey is under it. ${buildSummary(agg)}`,
      contributors: agg.contributors,
      warnings: agg.warnings || [],
      hasValue: true,
      missingParams: [],
      assemblyPresets: []
    });
  }

  const env = envelopeByFacing(project.projectJson, byLevels);
  if (env.facings.length) {
    const i86 = rows.findIndex((r) => r.dimId === "d_86");
    if (i86 >= 0) rows.splice(i86, 1);
  }
  // Frost walls: shown, never written (Andy 2026-12-04: out of d_94, which is
  // basement walls; the building description carries them to ABCD).
  const frost = dims.dim_frost_wall_area;
  if (frost && frost.value != null)
    rows.push({
      dimId: "frost_walls",
      label: "Frost walls (m\u00b2)",
      current: null,
      computed: Number(frost.value.toFixed(2)),
      summary: `Frost walls: ${buildSummary(frost)}. Kept for the building description (ABCD models the soil); not in OBJECTIVE's S11 B.9 (d_94), which is basement walls.`,
      contributors: frost.contributors || [],
      warnings: [],
      hasValue: false,
      infoOnly: true,
      missingParams: [],
      assemblyPresets: uniquePresets(frost.contributors || [])
    });

  const plan = planEnvelope(env, choices);
  const wallTotal = env.facings.reduce((a, f) => a + f.wall, 0);
  rows.push({
    dimId: "s11_envelope",
    label: "S11 walls, windows, doors by facing",
    current: null,
    computed: env.facings.length ? Number(wallTotal.toFixed(2)) : null,
    summary:
      envelopeSummary(env, plan) +
      (Number(params.param_north_arrow_deg)
        ? ` Facings turned by the North Arrow (${northShown(params.param_north_arrow_deg)}°, as Take Off shows it): ` +
          env.facings
            .map((f) => `${f.facing} \u2192 ${compassFacing(f.facing, params.param_north_arrow_deg)}`)
            .join(", ") +
          "."
        : ""),
    contributors: [],
    warnings: [],
    hasValue: env.facings.length > 0,
    missingParams: [],
    assemblyPresets: [],
    envelope: env,
    plan
  });

  return {
    project,
    params,
    rows,
    paramsComplete: PARAM_FIELDS.every((k) => params[k] != null && params[k] !== "")
  };
}

// Writes each chosen row into OBJECTIVE as a user entry (so Reset, back to the
// last loaded project, undoes it), then one full recalculation, as V3's
// importer does after an import.
export async function applyImport(projectUuid, fieldIdsToApply, choices = {}) {
  const preview = await buildPreview(projectUuid, choices);
  const T = v3();
  if (!T.StateManager) throw new Error("OBJECTIVE's engine is not loaded");
  const chosen = new Set(fieldIdsToApply);
  const SM = onScreen(T.StateManager);
  let applied = 0;
  let overflow = [];
  // Muted, as V3's FileHandler imports: each setValue would otherwise
  // recompute and restamp the page (hundreds of S11 fields, ~40 s).
  SM.muteListeners?.();
  try {
    for (const row of preview.rows) {
      if (!chosen.has(row.dimId) || !row.hasValue) continue;
      if (row.dimId === "s11_envelope") {
        applied += writeEnvelope(SM, row.envelope, row.plan, preview.params.param_north_arrow_deg);
        overflow = row.plan.overflow;
      } else {
        SM.setValue(row.dimId, String(row.computed), "user-modified");
        applied++;
      }
    }
  } finally {
    SM.unmuteListeners?.();
  }
  if (applied && T.Calculator?.calculateAll) T.Calculator.calculateAll();
  return { applied, overflow, project: preview.project };
}

// The roof by the levels: every storey's top with no storey over it (Andy
// 2026-12-05: the RDC's 22.85 m² past the 2e is roof, as in ABCD's take-off).
function roofAgg(st) {
  const tops = uncoveredTops(st).filter((u) => u.area > 0.005);
  const name = (k) => `${st.storeys[k].sheets.join(", ")} at ${st.storeys[k].level}`;
  return {
    value: tops.reduce((a, u) => a + u.area, 0),
    warnings: st.warnings,
    contributors: tops.map((u) => ({
      summary:
        (u.k === st.storeys.length - 1
          ? `the top storey (${name(u.k)}), whole`
          : `${name(u.k)}: its top past the storey over it`) + ` ${u.area.toFixed(2)} m²`,
      sheets: st.storeys[u.k].sheets
    }))
  };
}

// The slab (S11 B.10, Fg) by the levels, under a basement: the basement's floor,
// and each part of the storeys up to the ground's with no storey under it (Andy
// 2026-12-06: "Unless that floor has no basement under it and the basement plan
// shows as unexcavated, then it must be treated as an Fg"; Christin's RDC over
// the unexcavated block between 1.8 and 3, 26.45 m²). One row, their sum, its
// parts said (Andy: two rows or a sum).
function slabAgg(st) {
  const parts = groundFloors(st).filter((u) => u.area > 0.005);
  const name = (k) => `${st.storeys[k].sheets.join(", ")} at ${st.storeys[k].level}`;
  return {
    value: parts.reduce((a, u) => a + u.area, 0),
    warnings: st.warnings,
    contributors: parts.map((u) => ({
      summary:
        (u.k === 0 ? `the lowest storey (${name(u.k)}), whole` : `${name(u.k)}: where no storey is under it`) +
        ` ${u.area.toFixed(2)} m²`,
      sheets: st.storeys[u.k].sheets
    }))
  };
}

// The floors over outside air (S11 B.6, d_87) by the levels: each storey above
// the ground storey where no storey is under it (Christin: the 2e past the RDC,
// 6.01 m², ABCD's soffit). None: 0, said.
function exposedAgg(st) {
  const parts = exposedFloors(st).filter((u) => u.area > 0.005);
  const name = (k) => `${st.storeys[k].sheets.join(", ")} at ${st.storeys[k].level}`;
  return {
    value: parts.reduce((a, u) => a + u.area, 0),
    warnings: parts.length
      ? st.warnings
      : [...st.warnings, "every storey above the ground storey stands on the one below"],
    contributors: parts.map((u) => ({
      summary: `${name(u.k)}: where no storey is under it ${u.area.toFixed(2)} m²`,
      sheets: st.storeys[u.k].sheets
    }))
  };
}

// The conditioned volume by the levels: each storey's area x its own height,
// the basement's included (Andy 2026-12-05: Christin's basement is conditioned).
function volumeAgg(st) {
  return {
    value: storeyVolume(st),
    warnings: st.warnings,
    contributors: st.storeys.map((s) => ({
      summary: `${s.sheets.join(", ")} at ${s.level}: ${s.area.toFixed(2)} m² \u00d7 ${s.height.toFixed(2)} m`,
      sheets: s.sheets
    }))
  };
}

// The top floor as an aggregate row: its area, its sheet, how it was chosen.
function topFloorAgg(projectJson) {
  const top = topFloor(projectJson);
  if (!top) return { value: null, contributors: [], warnings: ["no floor area tagged in Take Off, Eh!"] };
  if (top.areaM2 == null)
    return { value: null, contributors: [], warnings: [`the top floor's sheet (page ${top.pageNum}) has no scale`] };
  const where = top.sheetId || `page ${top.pageNum}`;
  return {
    value: top.areaM2,
    warnings: [],
    contributors: [
      {
        summary:
          `${top.polygon.label || "floor"} on ${where}` +
          (top.explicit
            ? ", marked top floor in Take Off, Eh!"
            : ", the last floor sheet's (the default: move it in Take Off's summary table)"),
        sheets: top.sheetId ? [top.sheetId] : []
      }
    ]
  };
}

function buildSummary(agg) {
  if (!agg.contributors || agg.contributors.length === 0) {
    if (agg.warnings && agg.warnings.length) {
      // Missing-param warnings are actionable (user can type the value); sheet-class
      // hints are background noise. Surface the former when both are present.
      const missing = agg.warnings.find((w) => /required param missing/i.test(w));
      if (missing) return missing;
      return agg.warnings[0];
    }
    return "no polygons feeding this dim";
  }
  if (agg.contributors.length === 1) return agg.contributors[0].summary;
  // Multi-contributor (e.g. interior-footing polylines + slab-perimeter cross-feed
  // both feeding continuous_footings). Keep each contributor visible so the user
  // can see the component breakdown instead of a single collapsed count.
  return agg.contributors.map((c) => c.summary).join(" + ");
}

function extractMissingParams(agg) {
  const missing = new Set();
  for (const w of agg.warnings || []) {
    const m = w.match(/required param missing: (\S+)/);
    if (m) missing.add(m[1]);
  }
  return Array.from(missing);
}

function uniquePresets(contributors) {
  const s = new Set();
  for (const c of contributors) for (const p of c.assembly_presets || []) s.add(p);
  return Array.from(s);
}

// The model's own RSI for a wall above grade, and for a window and a door its
// U-value (S11 g_) with its S10 twin's SHGC (f_) and winter and summer shading
// (g_, h_), read before Trust writes: each the first row of its kind with an
// area (a wall row: its type "walls", B.5's row 86 by default), else that
// kind's first row; a window by its facing's own row first. → { wall, window:
// { u, shgc, winter, summer }, door, byFacing(planFacing, compass) } as the
// model says them (null: blank).
function keptValues(SM, OPEN) {
  const val = (id) => {
    const v = SM.getValue(id);
    return v == null || v === "" ? null : v;
  };
  const area = (id) => num(val(id)) > 0;
  const walls = WALL_ROWS.filter((r) => (val(`c_${r}`) || (r === "86" ? "walls" : "")) === "walls");
  const wall = walls.find((r) => area(`d_${r}`)) || walls[0] || "86";
  const said = (o) =>
    o ? { u: val(`g_${o.s11}`), shgc: val(`f_${o.s10}`), winter: val(`g_${o.s10}`), summer: val(`h_${o.s10}`) } : {};
  const opening = (kind) => {
    const rows = OPEN.filter((o) => o.kind === kind);
    return said(rows.find((x) => area(`d_${x.s10}`)) || rows[0]);
  };
  // a window of a facing takes that facing's own row first, as the shading
  // differs by facing: the first window row with an area that SAYS the facing
  // (its e_, compass-turned: a model Trust wrote, or the owner's NorthWest),
  // else S10's row of that name (windowNorth …), where it has an area
  const windows = OPEN.filter((o) => o.kind === "window" && area(`d_${o.s10}`));
  const byFacing = (planFacing, compass) => {
    const o = windows.find((x) => val(`e_${x.s10}`) === compass) || windows.find((x) => x.id === "window" + planFacing);
    return o ? said(o) : null;
  };
  return { wall: val(`f_${wall}`), window: opening("window"), door: opening("door"), byFacing };
}

// S11 from the walls' facings: one wall row per facing (gross area; S11 nets
// out what it hosts), then one row per planned group of windows or doors
// (planOpenings), hosted in its facing's wall, its quantity the count.
// Written the way S11 itself does it (Section11.js applyOpeningGeometry): the
// host, W, H and quantity on the S11 row; the area (W × H × Q) and the facing
// on its S10 twin, which is where an opening's area lives; a window's head
// below the top of its face as its overhang's height (eh_, F280 Annex A; its
// depth ed_ is the user's). Every opening row is cleared first, its applied product (ca_) too. Each row
// written takes the RSI (a wall, f_) or U-value (a window or door, g_) the
// model had for its kind before, and a window or door its SHGC and shading too
// (Andy 2026-12-06): a new row is never left on a default. Returns the count of rows written.
function writeEnvelope(SM, env, plan, arrowDeg) {
  const turned = (f) => compassFacing(f, arrowDeg);
  const set = (id, v) => SM.setValue(id, String(v), "user-modified");
  const OPEN = (window.TEUI && window.TEUI.Openings && window.TEUI.Openings.ALL) || [];
  const kept = keptValues(SM, OPEN);
  let n = 0;
  WALL_ROWS.forEach((r) => set(`d_${r}`, 0));
  for (const o of OPEN) {
    set(`ch_${o.s11}`, "");
    set(`dl_${o.s11}`, "");
    set(`dh_${o.s11}`, "");
    set(`dq_${o.s11}`, 1);
    set(`d_${o.s10}`, 0);
    // a product applied from the Opening Builder (its U, glass and frame) was the old row's: the row written here is
    // another opening, given the kind's U and SHGC below, so the link goes (the arc review, 2026-12-14)
    set(`ca_${o.s11}`, "");
    if (o.kind !== "door") {
      set(`eh_${o.s10}`, "");
      set(`ed_${o.s10}`, "");
      // its fins (S10 G and D), the user's as the overhang's depth is: cleared with the row
      set(`fg_${o.s10}`, "");
      set(`fd_${o.s10}`, "");
    }
  }
  const free = { window: OPEN.filter((o) => o.kind === "window"), door: OPEN.filter((o) => o.kind === "door") };
  const hostOf = new Map();
  env.facings.slice(0, WALL_ROWS.length).forEach((f, i) => {
    const wallRow = WALL_ROWS[i];
    hostOf.set(f.facing, wallRow);
    set(`c_${wallRow}`, "walls");
    set(`cf_${wallRow}`, turned(f.facing));
    set(`d_${wallRow}`, f.wall.toFixed(2));
    if (kept.wall != null) set(`f_${wallRow}`, kept.wall);
    n++;
  });
  for (const r of plan.rows) {
    const o = free[r.kind].shift();
    if (!o) continue; // counted in plan.overflow, which the preview and the status show
    set(`ch_${o.s11}`, hostOf.get(r.facing));
    set(`dl_${o.s11}`, r.w);
    set(`dh_${o.s11}`, r.h);
    set(`dq_${o.s11}`, r.count);
    set(`d_${o.s10}`, +(r.w * r.h * r.count).toFixed(4));
    set(`e_${o.s10}`, turned(r.facing));
    const k = (r.kind === "window" && kept.byFacing(r.facing, turned(r.facing))) || kept[r.kind];
    if (k.u != null) set(`g_${o.s11}`, k.u);
    if (k.shgc != null) set(`f_${o.s10}`, k.shgc);
    if (k.winter != null) set(`g_${o.s10}`, k.winter);
    if (k.summer != null) set(`h_${o.s10}`, k.summer);
    if (r.kind === "window" && r.head != null) set(`eh_${o.s10}`, r.head);
    n++;
  }
  return n;
}
