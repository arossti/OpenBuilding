/**
 * TakeOffEh — the trace as a BUILDING DESCRIPTION (ABCD G1 TOML)
 *
 * ABCD opens a description itself (File ▸ Open…, `artex-osx/src/description.rs`);
 * ABCD-BUILDING-GENERATION.md §9 is the schema and
 * `artex-osx/docs/becky/GREYSTONE.toml` the worked example. This writes one from a Take Off project, the
 * project JSON's shape (ProjectStore.getProject(), or a saved JSON), with no DOM, so
 * the page's button and `npm run trace-to-description` share it.
 *
 * Every building is written as ZONES, Christin's way; the
 * ring style ("1/A" corners, ring_openings, a gable [roof], [foundation]
 * walls, interior runs) was retired 2026-12-08 (Andy: "whatever works for
 * Christin we match with Greystone"). What the trace gives:
 * - [grid]: the grid pulled on the lowest floor sheet with one
 *   (js/grid-tool.mjs), its line positions on the quantum, the angled lines.
 * - [[storeys]]: one per floor polygon and level (js/shared/levels.mjs), bottom
 *   up; a plan on consecutive storeys of one height is built once and tagged.
 *   With no floors traced, the grid alone and the Storeys block's storeys.
 * - [[plans.*.zones]]: each floor polygon, its corners [x, y] on the quantum,
 *   ringed by its walls; the elevations' (and sections') windows and doors as
 *   points on the inside face, read on the sheet's own grid.
 * - [roof]: a flat lid from a roof plan; a pitched roof is not written yet.
 *
 * Every length is snapped ONCE onto the quantum (whole mm, imperial sheets too), where it is
 * written, and the largest snap is reported. Nothing is guessed silently:
 * what the trace lacks is written as a ❓ comment and listed in `warnings`.
 */

import { namesLines } from "./grid-tool.mjs";
import { productOf } from "./door-plan.mjs";
import { pitchOf, pitchLabel, degreesRefusal } from "./shared/pitch.mjs";
import { storeyLevels, viewLevels } from "./shared/level-lines.mjs";
import { tidySchedule, checkWindow, rowOf } from "./shared/window-schedule.mjs";
import { drawnSheet, replay as replayStair, traceClicks, footOf, toFrame, fromFrame } from "./shared/stair-draw.mjs";

var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
var INCH = 0.0254;
var FLOORS = ["slab_foundation", "slab_above_grade"];

// Products Take Off does not trace yet: the ids GREYSTONE.toml uses
// (ABCD has no generic window row yet).
var DEFAULT_PRODUCTS = {
  window: { id: "epal_dual_action_upvc", note: "❓ default: Take Off traces no window product yet" },
  door: { id: "generic_entry_door_barrier_free", note: "❓ default: Take Off traces no door product yet" }
};

/* ── small helpers ────────────────────────────────────── */

function bbox(v) {
  var xs = v.map(function (p) {
    return p.x;
  });
  var ys = v.map(function (p) {
    return p.y;
  });
  return {
    minx: Math.min.apply(null, xs),
    maxx: Math.max.apply(null, xs),
    miny: Math.min.apply(null, ys),
    maxy: Math.max.apply(null, ys)
  };
}

function centroid(v) {
  var x = 0;
  var y = 0;
  v.forEach(function (p) {
    x += p.x;
    y += p.y;
  });
  return { x: x / v.length, y: y / v.length };
}

function inside(pt, v) {
  var c = false;
  for (var i = 0, j = v.length - 1; i < v.length; j = i++) {
    if (v[i].y > pt.y !== v[j].y > pt.y && pt.x < ((v[j].x - v[i].x) * (pt.y - v[i].y)) / (v[j].y - v[i].y) + v[i].x)
      c = !c;
  }
  return c;
}

// inside, or within `tol` (page units) of an edge: a stair hole's corner on its floor's face is in it
function insideOrOn(pt, v, tol) {
  if (inside(pt, v)) return true;
  for (var i = 0, j = v.length - 1; i < v.length; j = i++) {
    var dx = v[i].x - v[j].x;
    var dy = v[i].y - v[j].y;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((pt.x - v[j].x) * dx + (pt.y - v[j].y) * dy) / l2)) : 0;
    if (Math.hypot(pt.x - v[j].x - t * dx, pt.y - v[j].y - t * dy) <= tol) return true;
  }
  return false;
}

/* ── stair holes (the Stair tool; ABCD BUILDING-GENERATION §9.13) ── */

/**
 * The stair regime a Part of the Code gives (Andy 2026-12-09: the OBC Part is
 * the regime's default, mirrored from the OBC Matrix's Part menu; "Part 11 can
 * inherit Private stairs even in a commercial building"; Parts 2 and 10 "both
 * private, a change of use inherits whatever was there before like Part 11").
 * Part 3 Public; Parts 2, 9, 10 and 11 Private. A NEW stair the code makes
 * Public in a Part 10 or 11 building says Public on the hole itself.
 */
export function regimeOfPart(part) {
  part = parseInt(part, 10);
  return part === 3 ? "Public" : part === 2 || part === 9 || part === 10 || part === 11 ? "Private" : null;
}

/** Andy's words (2026-12-09), the Stair tool's refusal while its storey has no height. */
export var STAIR_NO_HEIGHT = "You must set a Floor-to-Floor Height first";

/**
 * The traced floor a stair hole's point stands in, on its page's polygons
 * (a floor slab, building scope), or null. `tol` in page units.
 */
export function floorUnder(polygons, pt, tol) {
  return (
    (polygons || []).filter(function (p) {
      return (
        p.closed !== false &&
        FLOORS.indexOf(p.component) >= 0 &&
        p.scope !== "garage" &&
        p.vertices &&
        p.vertices.length >= 3 &&
        insideOrOn(pt, p.vertices, tol || 0)
      );
    })[0] || null
  );
}

/**
 * The traced area under a point that is no floor a stair can stand in, and why
 * (Andy 2026-12-19, clicking inside an untagged "Area 1": "I AM trying to draw
 * inside a slab"): "untagged" (no Tag yet), "garage" (a floor slab of the
 * garage's scope) or "tag" (another Tag). An untagged one is taken first: it is
 * the one the Stair tool can offer to tag. → { poly, idx, why } or null.
 */
export function areaUnder(polygons, pt, tol) {
  var found = null;
  (polygons || []).forEach(function (p, idx) {
    if (p.closed === false || (p.type || "area") !== "area" || !p.vertices || p.vertices.length < 3) return;
    if (!insideOrOn(pt, p.vertices, tol || 0)) return;
    var why = !p.component ? "untagged" : FLOORS.indexOf(p.component) >= 0 ? "garage" : "tag";
    if (!found || (why === "untagged" && found.why !== "untagged")) found = { poly: p, idx: idx, why: why };
  });
  return found;
}

/**
 * Whether a stair hole on `floor` has its storey's height, as the description
 * finds one: Take Off's Floor-to-floor, or (the floors given levels) a level
 * above each of the floor's, another floor's or the roof plan's. Andy
 * 2026-12-09: the drag is refused with STAIR_NO_HEIGHT while it has none
 * (ABCD builds on its own storey's height, so the refusal is Take Off's).
 * → null, or the refusal.
 */
export function stairHoleRefusal(project, floor) {
  var params = (project && project.params) || {};
  if (params.param_wall_height_m > 0) return null;
  var lv = floor && floor.levels_m && floor.levels_m.length ? floor.levels_m : null;
  if (lv) {
    var top = Math.max.apply(null, lv);
    var roof = roofLevelOf((project && project.pages) || []);
    var above = roof !== null && roof > top;
    ((project && project.pages) || []).forEach(function (page) {
      (page.polygons || []).forEach(function (p) {
        if (FLOORS.indexOf(p.component) < 0 || !p.levels_m) return;
        p.levels_m.forEach(function (l) {
          if (l > top) above = true;
        });
      });
    });
    if (above) return null;
  }
  return STAIR_NO_HEIGHT;
}

/**
 * The storey height a stair hole on `floor` climbs, in metres, as the
 * description finds it: with levels, from the floor's (lowest) level to the
 * next level above it, another floor's or the roof plan's, else Take Off's
 * Floor-to-floor; without levels, Floor-to-floor. null: none (the Stair tool
 * refuses the hole with STAIR_NO_HEIGHT).
 */
export function stairStoreyHeight(project, floor) {
  var params = (project && project.params) || {};
  var f2f = params.param_wall_height_m > 0 ? params.param_wall_height_m : null;
  var lv = floor && floor.levels_m && floor.levels_m.length ? floor.levels_m : null;
  if (!lv) return f2f;
  var base = Math.min.apply(null, lv);
  var next = null;
  var take = function (l) {
    if (l > base && (next === null || l < next)) next = l;
  };
  ((project && project.pages) || []).forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (FLOORS.indexOf(p.component) >= 0 && p.levels_m) p.levels_m.forEach(take);
    });
  });
  var roof = roofLevelOf((project && project.pages) || []);
  if (roof !== null) take(roof);
  return next !== null ? next - base : f2f;
}

function esc(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function q(s) {
  return '"' + esc(s) + '"';
}

/* ── lengths, on the quantum ──────────────────────────── */

// Whole millimetres, every sheet (Andy 2026-12-08: "whole mm as our back of
// house rule, Imperial is display"): `[building] units` tells ABCD which to show.
function quantumOf() {
  return { m: 0.001, label: "1 mm", imperial: false };
}

/** n quanta, said: 4250mm, -300mm, 0. */
function sayQ(n) {
  return n === 0 ? "0" : n + "mm";
}

/** A small length, finer than the quantum: tenths of a mm. */
export function sayFine(m) {
  return (m * 1000).toFixed(2) + " mm";
}

/* ── the assembly library ─────────────────────────────── */

/* ── the description ──────────────────────────────────── */

/**
 * @param project  the project JSON (pages, polygons, grid, calibration, params)
 * @param opts     { library: [assembly], imperial?: boolean, fallbackImperial?: boolean, fileName?: string }
 * @returns        { text, warnings, largest, gridLargest, quantum, refused, plans }
 */
export function toDescription(project, opts) {
  opts = opts || {};
  var lib = {};
  (opts.library || []).forEach(function (a) {
    lib[a.id] = a;
  });
  var pages = (project && project.pages) || [];
  var params = (project && project.params) || {};
  var warnings = [];
  function warn(s) {
    warnings.push(s);
  }

  // units: the caller's word, else the sheets' (a calibration's unit, a
  // detected scale label), else the caller's fallback (the app's toggle)
  var imperial = opts.imperial;
  if (imperial === undefined) {
    var said = pages
      .map(function (p) {
        var c = p.calibration || {};
        if (c.refUnit) return c.refUnit === "ft" || c.refUnit === "in";
        if (p.scale && p.scale.type) return p.scale.type === "imperial";
        return null;
      })
      .filter(function (v) {
        return v !== null;
      });
    imperial = said.length ? said.indexOf(true) >= 0 : !!opts.fallbackImperial;
  }
  var qu = quantumOf();
  // the units ABCD shows: the project's choice (Take Off's units pill), else the sheets'
  var units =
    params.param_units === "imperial" || params.param_units === "metric"
      ? params.param_units
      : imperial
        ? "imperial"
        : "metric";
  var largest = { snap: 0, what: "" };
  function snapN(m, what) {
    var n = Math.round(m / qu.m);
    var s = Math.abs(m - n * qu.m);
    if (s > largest.snap) largest = { snap: s, what: what };
    return n;
  }
  function say(m, what) {
    return sayQ(snapN(m, what), qu);
  }
  // The grid's own largest snap: its lines are dimensioned on the drawings, so
  // on a true scale they land near the quantum; one near half of it everywhere
  // means the scale is off (the retired page-grid export's check).
  var gridLargest = { snap: 0, what: "" };
  function gridSnap(m, what) {
    var s = Math.abs(m - Math.round(m / qu.m) * qu.m);
    if (s > gridLargest.snap) gridLargest = { snap: s, what: what };
    return m;
  }

  /* ── the floors: the storeys, bottom up ── */
  var floors = [];
  pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.closed === false || FLOORS.indexOf(p.component) < 0 || p.scope === "garage") return;
      if (!p.vertices || p.vertices.length < 3) return;
      floors.push({ page: page, poly: p });
    });
  });
  // no floors yet: the grid alone (Andy 2026-12-08), written below once read
  floors.sort(function (a, b) {
    var ga = a.poly.component === "slab_foundation" ? 0 : 1;
    var gb = b.poly.component === "slab_foundation" ? 0 : 1;
    return ga - gb || a.page.pageNum - b.page.pageNum;
  });
  // LEVELS (js/shared/levels.mjs): a floor polygon stands for one storey per
  // level, so a typical plan is traced once; the storeys go up by level.
  var leveled = floors.filter(function (f) {
    return f.poly.levels_m && f.poly.levels_m.length;
  });
  if (leveled.length && leveled.length < floors.length)
    return {
      refused:
        "Give every floor its level, or none: " +
        floors
          .filter(function (f) {
            return !(f.poly.levels_m && f.poly.levels_m.length);
          })
          .map(function (f) {
            return (f.poly.label || "a floor") + " (page " + f.page.pageNum + ")";
          })
          .join(", ") +
        " has none"
    };
  var byLevel = leveled.length > 0;
  if (byLevel) {
    var each = [];
    floors.forEach(function (f) {
      f.poly.levels_m.forEach(function (lv) {
        each.push({ page: f.page, poly: f.poly, level: lv });
      });
    });
    each.sort(function (a, b) {
      return a.level - b.level || a.page.pageNum - b.page.pageNum;
    });
    floors = each;
  }
  var topIdx = -1;
  if (!byLevel)
    floors.forEach(function (f, i) {
      if (f.poly.top_floor === true) topIdx = i;
    });
  if (topIdx >= 0 && topIdx < floors.length - 1) {
    warn(
      floors.length -
        1 -
        topIdx +
        " floor polygon(s) above the floor marked top floor are left out (" +
        floors
          .slice(topIdx + 1)
          .map(function (f) {
            return f.poly.label || "floor";
          })
          .join(", ") +
        ")"
    );
    floors = floors.slice(0, topIdx + 1);
  }
  var perPage = {};
  if (!byLevel) {
    floors.forEach(function (f) {
      perPage[f.page.pageNum] = (perPage[f.page.pageNum] || 0) + 1;
    });
    Object.keys(perPage).forEach(function (k) {
      if (perPage[k] > 1) warn("page " + k + " has " + perPage[k] + " floor polygons: each is read as its own storey");
    });
  }
  // two floors at one level are one storey's two zones: only zones say that
  var sharedLevel = false;
  floors.forEach(function (f, i) {
    if (byLevel && i && f.level === floors[i - 1].level) sharedLevel = true;
  });

  // the Storeys block says a count: the floors traced govern, and say so
  var block = storeyFields(params);
  if (floors.length && block.above + block.below > 0 && block.storeys() !== floors.length)
    warn(
      "the Storeys block says " +
        block.storeys() +
        " storeys (" +
        block.above +
        " above grade with the roof's level, " +
        block.below +
        " below); the floors traced make " +
        floors.length +
        ": the floors govern"
    );

  /* ── the grid ── */
  var gridPage = null;
  floors.forEach(function (f) {
    if (!gridPage && f.page.grid && f.page.grid.lines && f.page.grid.lines.length) gridPage = f.page;
  });
  if (!gridPage) {
    pages.forEach(function (p) {
      if (!gridPage && p.grid && p.grid.lines && p.grid.lines.length) gridPage = p;
    });
  }
  if (!gridPage)
    return {
      refused: floors.length
        ? "Pull the grid on a floor plan first: the ring is written by grid corners"
        : "Pull a grid or trace the floors first: there is nothing to describe"
    };

  var F = frameOf(gridPage);
  if (!F) return { refused: "The grid's page needs a scale, and the grid a square line 1 and line A" };
  // the grid, on the quantum: these positions ARE the description's
  var alongN = F.along.map(function (m, i) {
    return snapN(gridSnap(m, "line " + F.alongNames[i]), "grid line " + F.alongNames[i]);
  });
  var acrossN = F.across.map(function (m, i) {
    return snapN(gridSnap(m, "line " + F.acrossNames[i]), "grid line " + F.acrossNames[i]);
  });
  // the angled lines' traced points, as the grid's own
  F.angled.forEach(function (l, i) {
    (l.pick || []).forEach(function (p) {
      var f = F.toFrame(p);
      var nm = "angled " + (l.name || "S" + (i + 1));
      gridSnap(f.x, nm);
      gridSnap(f.y, nm);
    });
  });
  var dup = F.alongNames.concat(F.acrossNames).filter(function (n, i, a) {
    return a.indexOf(n) !== i;
  })[0];
  if (dup) return { refused: "Two grid lines on page " + gridPage.pageNum + " are named " + dup };
  if (!floors.length)
    return gridAlone(project, opts, {
      units: units,
      params: params,
      snapN: snapN,
      qu: qu,
      F: F,
      gridPage: gridPage,
      alongN: alongN,
      acrossN: acrossN,
      say: say,
      warn: warn,
      warnings: warnings,
      largest: function () {
        return largest;
      },
      gridLargest: gridLargest
    });
  var alongM = alongN.map(function (n) {
    return n * qu.m;
  });
  var acrossM = acrossN.map(function (n) {
    return n * qu.m;
  });

  // a coordinate in quanta, said as its grid line when it lies on one
  function coordSaid(n, ax) {
    var fam = ax === 0 ? alongN : acrossN;
    var k = fam.indexOf(n);
    if (k >= 0) return ax === 0 ? F.alongNames[k] : F.acrossNames[k];
    return sayQ(n, qu);
  }

  /* ── the assemblies, named ── */
  var asmNames = {}; // id → name
  var asmRows = []; // [name, id, note]
  function asm(base, id, note) {
    if (!id) return null;
    if (asmNames[id]) return asmNames[id];
    var name = base;
    var k = 2;
    var taken = function (n) {
      return asmRows.some(function (r) {
        return r[0] === n;
      });
    };
    while (taken(name)) name = base + "_" + k++;
    asmNames[id] = name;
    var a = lib[id];
    asmRows.push([name, id, note || (a ? a.name : "not in this page's assembly library")]);
    return name;
  }
  function missing(base, what) {
    var name = base;
    asmRows.push([name, "", "❓ " + what + ": no assembly picked in Take Off's Preset column"]);
    warn(what + ": no assembly picked");
    return name;
  }

  /* ── the exterior: its assembly, thickness and drawn line ── */
  var walls = [];
  pages.forEach(function (page) {
    var upm = page.calibration && page.calibration.pdfUnitsPerMetre;
    (page.polygons || []).forEach(function (p) {
      if (p.closed === false || p.scope === "garage" || (p.type || "area") !== "area") return;
      if (!isView(p, page) || !p.vertices || p.vertices.length < 3) return;
      if (!p.facing) {
        warn((p.label || "a wall") + " on page " + page.pageNum + " has no facing: its openings are not written");
        return;
      }
      if (!upm) {
        warn((p.label || "a wall") + " on page " + page.pageNum + ": the page has no scale");
        return;
      }
      walls.push({ page: page, poly: p, upm: upm, frame: p.component === "elevation_view" });
    });
  });
  var extIds = {};
  walls.forEach(function (w) {
    if (w.poly.assembly_preset) extIds[w.poly.assembly_preset] = true;
  });
  var extList = Object.keys(extIds);
  if (extList.length > 1)
    warn("the exterior walls carry " + extList.length + " assemblies: the ring takes the first (" + extList[0] + ")");
  var extId = extList[0] || null;
  if (extId && !lib[extId]) warn("exterior assembly " + extId + " is not in the assembly library");

  /* ── each floor's frame: its own sheet's grid, else the grid page's ── */
  floors.forEach(function (f, k) {
    var fr =
      f.page === gridPage ? F : f.page.grid && f.page.grid.lines && f.page.grid.lines.length ? frameOf(f.page) : null;
    if (!fr) {
      fr = F;
      if (f.page !== gridPage)
        warn(
          (f.poly.label || "floor " + (k + 1)) +
            " (page " +
            f.page.pageNum +
            ") has no grid of its own: read in page " +
            gridPage.pageNum +
            "'s grid"
        );
    }
    var upm = f.page.calibration && f.page.calibration.pdfUnitsPerMetre;
    if (!upm) return; // said by the zones writer: its page has no scale
    var frame = fr;
    f.toF = function (p) {
      var g = frame.toFrame(p);
      // a borrowed frame is in the grid page's units: rescale for this page's
      return frame.upm === upm ? g : { x: (g.x * frame.upm) / upm, y: (g.y * frame.upm) / upm };
    };
  });

  /* ── the plans, as ZONES ── */
  // Every building is written as ZONES, each floor its corners: Christin leads and Greystone follows; the ring style is retired
  // (Andy 2026-12-08: "whatever works for Christin we match with Greystone").
  return zonesDescription({
    project: project,
    opts: opts,
    units: units,
    params: params,
    pages: pages,
    floors: floors,
    byLevel: byLevel,
    why: sharedLevel ? "two floors share a level: one storey's two zones" : "every building, as Christin",
    qu: qu,
    F: F,
    gridPage: gridPage,
    alongN: alongN,
    acrossN: acrossN,
    coordSaid: coordSaid,
    snapN: snapN,
    say: say,
    warn: warn,
    warnings: warnings,
    largest: function () {
      return largest;
    },
    gridLargest: gridLargest,
    notWritten: [],
    asm: asm,
    missing: missing,
    asmRows: asmRows,
    asmNames: asmNames,
    extId: extId,
    lib: lib,
    walls: walls,
    alongM: alongM,
    acrossM: acrossM
  });
}

/* ── ZONES: every building's plans (the ZONES form) ── */

// an edge this close to square is squared (Christin's real skews are 0.46° and
// more; a trace snapped to the sheet's vectors is square to well under this)
var SQUARE_TOL = (0.25 * Math.PI) / 180;

/**
 * Each storey's height from the levels: the next level less its own; the top
 * one's from the roof plan's level, else Floor-to-floor (the Wall Height), else the storey below's.
 * → { heights: [m], how: [text] } or { error }
 */
export function levelHeights(levels, roofLevel, wallHeight, warn) {
  var heights = [];
  var how = [];
  for (var k = 0; k + 1 < levels.length; k++) {
    heights.push(levels[k + 1] - levels[k]);
    how.push("to the next level");
  }
  var top = levels[levels.length - 1];
  if (roofLevel != null && roofLevel > top) {
    heights.push(roofLevel - top);
    how.push("to the roof plan's level");
  } else if (wallHeight > 0) {
    heights.push(wallHeight);
    how.push("❓ Take Off's Floor-to-floor: give the roof plan its level");
    warn("the top storey's height is Floor-to-floor: give the roof plan its level");
  } else if (heights.length) {
    heights.push(heights[heights.length - 1]);
    how.push("❓ the storey below's: give the roof plan its level");
    warn("the top storey's height is the storey below's: give the roof plan its level");
  } else {
    return { error: "One level and no roof level: give the roof plan its level, or set Floor-to-floor" };
  }
  if (roofLevel != null && roofLevel <= top) warn("the roof plan's level is not above the top floor's: not used");
  return { heights: heights, how: how };
}

/** The roof plan's level (a roof_plan polygon's first), or null. */
export function roofLevelOf(pages) {
  var lv = null;
  pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (lv === null && p.component === "roof_plan" && p.levels_m && p.levels_m.length) lv = p.levels_m[0];
    });
  });
  return lv;
}

/**
 * The ground storey over a basement (Take Off's Basement Height set): the
 * first storey whose floor is not a slab on the ground, when every storey
 * below it is one (Christin: the sous-sol on its slab, RDC the ground storey).
 * Its level is the description's datum (z = 0); -1 when there is no basement,
 * so the lowest storey is the ground storey (Greystone's slab on grade).
 */
export function groundStorey(components, basement) {
  if (!(basement > 0)) return -1;
  var k = 0;
  while (k < components.length && components[k] === "slab_foundation") k++;
  return k > 0 && k < components.length ? k : -1;
}

/** The most common value (ties: the first). */
function modeOf(a) {
  var best = a[0];
  var n = 0;
  a.forEach(function (v) {
    var c = a.filter(function (x) {
      return x === v;
    }).length;
    if (c > n) {
      n = c;
      best = v;
    }
  });
  return best;
}

/**
 * A floor polygon (frame metres) as a zone's floor: repeated and straight-on
 * corners dropped, the edges within SQUARE_TOL of the grid squared (a corner's
 * x is shared with its neighbour's along a vertical edge, its y along a
 * horizontal one), each coordinate on the quantum; counter-clockwise from the
 * lowest-left (y, then x). A coordinate within `known.reach` quanta of one
 * of `known` [xs, ys] (the storeys below's) takes that one.
 * → { pts: [[xN, yN]], squared, moved (m), skewed (edges left at an angle), shared }
 */
function floorOf(raw, qu, snapN, what, known) {
  var v = [];
  raw.forEach(function (p) {
    var l = v[v.length - 1];
    if (!l || Math.hypot(p.x - l.x, p.y - l.y) > qu.m) v.push({ x: p.x, y: p.y });
  });
  if (v.length > 1 && Math.hypot(v[0].x - v[v.length - 1].x, v[0].y - v[v.length - 1].y) <= qu.m) v.pop();
  // a corner on a straight line (within half a quantum) is no corner
  var changed = true;
  while (changed && v.length > 3) {
    changed = false;
    for (var i = 0; i < v.length; i++) {
      var a = v[(i + v.length - 1) % v.length];
      var b = v[i];
      var c = v[(i + 1) % v.length];
      var len = Math.hypot(c.x - a.x, c.y - a.y);
      if (len && Math.abs((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / len < qu.m / 2) {
        v.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  // square the near-square edges: union-find on each corner's x and y
  var n = v.length;
  var parent = [];
  for (i = 0; i < 2 * n; i++) parent.push(i); // 2i: corner i's x, 2i+1: its y
  function find(k) {
    while (parent[k] !== k) k = parent[k] = parent[parent[k]];
    return k;
  }
  var squared = 0;
  var skewed = 0;
  for (i = 0; i < n; i++) {
    var j = (i + 1) % n;
    var dx = v[j].x - v[i].x;
    var dy = v[j].y - v[i].y;
    var ang = Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy)));
    if (ang > SQUARE_TOL) {
      skewed++;
      continue;
    }
    if (ang > 0) squared++;
    var ax = Math.abs(dx) > Math.abs(dy) ? 1 : 0; // along x: the y's are one
    parent[find(2 * i + ax)] = find(2 * j + ax);
  }
  var sums = {};
  for (i = 0; i < 2 * n; i++) {
    var r = find(i);
    var val = i % 2 ? v[i >> 1].y : v[i >> 1].x;
    sums[r] = sums[r] || { s: 0, c: 0 };
    sums[r].s += val;
    sums[r].c++;
  }
  var moved = 0;
  var pts = v.map(function (p, k) {
    var X = sums[find(2 * k)];
    var Y = sums[find(2 * k + 1)];
    var x = X.s / X.c;
    var y = Y.s / Y.c;
    moved = Math.max(moved, Math.abs(x - p.x), Math.abs(y - p.y));
    return [snapN(x, what), snapN(y, what)];
  });
  // the storeys below: a coordinate within `known.reach` quanta of one already
  // written takes it (Christin's sheets are not registered to each other: the
  // same corner reads 1 mm apart on A102 and A103), so the floors stack true
  var shared = 0;
  if (known) {
    pts.forEach(function (p) {
      var hit = false;
      [0, 1].forEach(function (ax) {
        var best = null;
        known[ax].forEach(function (v) {
          var d = Math.abs(v - p[ax]);
          if (d && d <= known.reach && (best === null || d < Math.abs(best - p[ax]))) best = v;
        });
        if (best !== null) {
          p[ax] = best;
          hit = true;
        }
      });
      if (hit) shared++;
    });
  }
  // on the quantum: drop what became repeated or straight
  var out = [];
  pts.forEach(function (p) {
    var l = out[out.length - 1];
    if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p);
  });
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  for (i = out.length - 1; i >= 0 && out.length > 3; i--) {
    var A = out[(i + out.length - 1) % out.length];
    var B = out[i];
    var C = out[(i + 1) % out.length];
    if ((C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0]) === 0) out.splice(i, 1);
  }
  var area2 = 0;
  for (i = 0; i < out.length; i++) {
    j = (i + 1) % out.length;
    area2 += out[i][0] * out[j][1] - out[j][0] * out[i][1];
  }
  if (area2 < 0) out.reverse();
  var start = 0;
  out.forEach(function (p, k) {
    var s = out[start];
    if (p[1] < s[1] || (p[1] === s[1] && p[0] < s[0])) start = k;
  });
  out = out.slice(start).concat(out.slice(0, start));
  return { pts: out, squared: squared, moved: moved, skewed: skewed, shared: shared, area2: Math.abs(area2) };
}

/**
 * The description said as ZONES: one zone per floor polygon, its floor its
 * corners, one storey per level (several floors at a level: several zones).
 * Floors only, so far (Andy's order, 2026-12-05: the floors stack first, then
 * the walls and the roof, then openings and interior walls).
 */
function zonesDescription(c) {
  var qu = c.qu;
  var warn = c.warn;
  var snapN = c.snapN;
  var params = c.params;
  var floors = c.floors;

  // the storeys: the floors at each level, or each floor its own
  var levels = [];
  var groups = [];
  floors.forEach(function (f) {
    if (c.byLevel && groups.length && f.level === levels[levels.length - 1]) groups[groups.length - 1].push(f);
    else {
      groups.push([f]);
      levels.push(f.level);
    }
  });
  var heights;
  var how;
  if (c.byLevel) {
    var lh = levelHeights(levels, roofLevelOf(c.pages), params.param_wall_height_m, warn);
    if (lh.error) return { refused: lh.error };
    heights = lh.heights;
    how = lh.how;
  } else if (params.param_wall_height_m > 0) {
    heights = groups.map(function () {
      return params.param_wall_height_m;
    });
    how = groups.map(function () {
      return "Take Off's Floor-to-floor";
    });
    warn("the floors have no levels: every storey is Floor-to-floor, stacked from the first");
  } else {
    return { refused: "Give the floors their levels (the summary table's Level), or set Floor-to-floor" };
  }
  var levelN = c.byLevel
    ? levels.map(function (lv, k) {
        return snapN(lv, "level " + (k + 1));
      })
    : null;
  var heightN = heights.map(function (h, k) {
    return snapN(h, "storey " + (k + 1) + "'s height");
  });

  // each floor polygon read once (a typical plan stands at several levels),
  // bottom up, each sharing the coordinates of the floors under it
  var read = {};
  var known = [[], []];
  known.reach = 2; // quanta: 1/4" or 2 mm
  var sharedAll = 0;
  var bad = null;
  floors.forEach(function (f) {
    if (bad || read[f.poly.id]) return;
    if (!f.toF) {
      bad = (f.poly.label || "a floor") + " (page " + f.page.pageNum + "): its page has no scale";
      return;
    }
    var what = (f.poly.label || "floor") + " (" + (f.page.sheetId || "page " + f.page.pageNum) + ")";
    var fl = floorOf(f.poly.vertices.map(f.toF), qu, snapN, what, known);
    if (fl.pts.length < 3) bad = what + ": no area left on the quantum";
    read[f.poly.id] = fl;
    sharedAll += fl.shared;
    fl.pts.forEach(function (p) {
      if (known[0].indexOf(p[0]) < 0) known[0].push(p[0]);
      if (known[1].indexOf(p[1]) < 0) known[1].push(p[1]);
    });
  });
  if (bad) return { refused: bad };
  if (sharedAll)
    warn(
      sharedAll +
        " corner(s) of the upper floors took the storey below's coordinate (within " +
        sayFine(known.reach * qu.m, qu) +
        "): the sheets are not registered to each other"
    );

  // the slabs
  var slabOfFloor = function (f, k) {
    var id = f.poly.assembly_preset;
    var base = f.poly.component === "slab_foundation" ? "slab_ground" : "slab_upper";
    var mk = "?" + base;
    return id
      ? c.asm(base, id)
      : c.asmNames[mk] ||
          (c.asmNames[mk] = c.missing(base, "the " + (base === "slab_ground" ? "ground" : "upper") + " slab"));
  };
  // a floor's STEP (Andy 2026-12-11, ABCD §9.19): a stepped area of its storey, a zone whose floor stands
  // `step` from the storey's level, signed; said on the floor, never inferred from a level near the storey's
  for (var fi = 0; fi < floors.length; fi++) {
    var sp = floors[fi].poly.step_m;
    if (sp == null) continue;
    var fname = (floors[fi].poly.label || "a floor") + " (page " + floors[fi].page.pageNum + ")";
    if (typeof sp !== "number" || !isFinite(sp)) return { refused: fname + ": its step (step_m) is not a number" };
    if (sp !== 0 && !c.byLevel)
      return { refused: fname + ": a step is measured from its storey's level: give the floors their levels" };
  }
  var storeys = groups.map(function (g, k) {
    var zones = g.map(function (f, i) {
      var what = (f.poly.label || "floor") + " (" + (f.page.sheetId || "page " + f.page.pageNum) + ")";
      // the reader puts the storey's floor number (k + 1) for {floor}: 101, 201, …
      return {
        f: f,
        fl: read[f.poly.id],
        step: f.poly.step_m ? snapN(f.poly.step_m, what + "'s step") : 0,
        slab: slabOfFloor(f, k),
        number: "{floor}" + (i < 9 ? "0" : "") + (i + 1),
        ring: i ? "x{floor}_" + (i + 1) : "x{floor}",
        openings: []
      };
    });
    return {
      zones: zones,
      sheet: g
        .map(function (f) {
          return f.page.sheetId || "page " + f.page.pageNum;
        })
        .filter(function (s, i, a) {
          return a.indexOf(s) === i;
        })
        .join(", ")
    };
  });

  // the interior runs and their doors (Andy 2026-12-11, the Huntsville MURB; the desktop's format, ABCD's zone reader): each
  // wall_interior polyline on a floor's sheet is a run of the zone whose floor holds its midpoint, of a kind per
  // traced type (its label less its count), every kind a partition for now (a partition cuts no zone: the suites
  // are not zones yet, demising on Andy's word); each plan door an opening on its host run, on its segment exactly
  var runKinds = interiorRuns(c, storeys, warn);

  // the windows, from the elevations, each a point on its zone's inside face
  var base = levelN
    ? levelN
    : heightN.map(function (h, k) {
        return heightN.slice(0, k).reduce(function (a, b) {
          return a + b;
        }, 0);
      });
  var groundK = levelN
    ? groundStorey(
        groups.map(function (g) {
          return g[0].poly.component;
        }),
        params.param_basement_height_m
      )
    : -1;
  // a step up stays under its storey's top; a step down stays over the storey below's level (ABCD refuses both)
  for (var sk = 0; sk < storeys.length; sk++) {
    for (var zi = 0; zi < storeys[sk].zones.length; zi++) {
      var zs = storeys[sk].zones[zi];
      var zname = (zs.f.poly.label || "a floor") + " (" + storeys[sk].sheet + ")";
      if (zs.step >= heightN[sk])
        return {
          refused:
            zname +
            ": its step " +
            sayFine(zs.step * qu.m, qu) +
            " reaches its storey's top (" +
            sayFine(heightN[sk] * qu.m, qu) +
            " high)"
        };
      if (zs.step < 0 && sk > 0 && base[sk] + zs.step <= base[sk - 1])
        return {
          refused: zname + ": its step " + sayFine(zs.step * qu.m, qu) + " reaches the level of the storey below"
        };
    }
  }
  zoneOpenings(c, storeys, base, heightN, groundK < 0 ? 0 : groundK);
  // the windows placed on the plan, by their schedule rows; one an elevation also shows is one opening (Phase 2c)
  var disputes = planWindows(c, storeys, heightN);
  // every opening on its wall, as resolved, before the writer groups storeys and sills (Phase 3a)
  var onWalls = wallOpenings(storeys, heightN);
  var nOpen = storeys.reduce(function (t, s) {
    return (
      t +
      s.zones.reduce(function (u, z) {
        return u + z.openings.length;
      }, 0)
    );
  }, 0);
  storeys.forEach(function (s) {
    s.zones.forEach(function (z) {
      z.openings.sort(function (a, b) {
        return a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.sill - b.sill;
      });
    });
    s.geomKey = JSON.stringify(
      s.zones.map(function (z) {
        return [
          z.fl.pts,
          z.slab,
          z.f.poly.label || "",
          z.step,
          z.runs.map(function (r) {
            return [r.kind, r.pts];
          }),
          z.doors.map(function (d) {
            return [d.wall, d.at, d.width, d.height, d.swing, d.hinge];
          })
        ];
      })
    );
  });
  // storeys on one floor whose windows differ by mere quanta of tracing are
  // ONE plan, the lowest's (Andy 2026-12-06: "values that differ by mere mm
  // are the same"; the floors' own 2-quantum rule)
  var alike = {};
  storeys.forEach(function (s, k) {
    for (var j = 0; j < k; j++) {
      var t = storeys[j];
      if (t.like !== undefined || t.geomKey !== s.geomKey || !sameOpenings(t, s, known.reach)) continue;
      s.zones.forEach(function (z, i) {
        z.openings = t.zones[i].openings.map(function (o) {
          return Object.assign({}, o, { at: o.at.slice() });
        });
      });
      s.like = j;
      (alike[j] = alike[j] || []).push(k + 1);
      return;
    }
  });
  Object.keys(alike).forEach(function (j) {
    warn(
      "storey " +
        alike[j].join(", ") +
        "'s windows lie within " +
        sayFine(known.reach * qu.m, qu) +
        " of storey " +
        (+j + 1) +
        "'s: written as its plan"
    );
  });
  storeys.forEach(function (s) {
    s.key = JSON.stringify([
      s.geomKey,
      s.zones.map(function (z) {
        return z.openings.map(function (o) {
          return [o.at, o.width, o.height, o.sill, o.kind || "", o.fills || false];
        });
      })
    ]);
  });
  // storeys alike but for their windows: said where (the desktop's ask, 12-05)
  var differ = {};
  storeys.forEach(function (s, k) {
    storeys.forEach(function (t, j) {
      if (j > k && s.like === undefined && t.like === undefined && s.geomKey === t.geomKey && s.key !== t.key) {
        differ[s.geomKey] = differ[s.geomKey] || [];
        [k, j].forEach(function (x) {
          if (differ[s.geomKey].indexOf(x) < 0) differ[s.geomKey].push(x);
        });
      }
    });
  });
  Object.keys(differ).forEach(function (g) {
    warn(
      "storeys " +
        differ[g]
          .sort(function (a, b) {
            return a - b;
          })
          .map(function (k) {
            return k + 1;
          })
          .join(", ") +
        " share a floor but not their windows: each different set is its own plan"
    );
  });
  var plans = [];
  storeys.forEach(function (s, k) {
    var p = plans.filter(function (x) {
      return x.key === s.key;
    })[0];
    if (!p) {
      p = { key: s.key, storeys: [], first: s };
      plans.push(p);
    }
    p.storeys.push(k);
    s.plan = p;
  });
  var shared = 0;
  plans.forEach(function (p) {
    var k = p.storeys[0];
    if (p.storeys.length > 1) p.name = shared++ ? "typical_" + shared : "typical";
    else if (k === 0) p.name = "ground";
    else if (k === storeys.length - 1) p.name = "top";
    else p.name = "level_" + k;
  });

  // the stair holes, each under the plan of the floor its foot stands in, its
  // two corners as clicked: the foot's, then the opposite (ABCD §9.13)
  var holes = {};
  var nHoles = 0;
  var nDrawn = 0;
  c.pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.type !== "stair_hole" || !p.vertices || p.vertices.length < 2) return;
      var what = (p.label || "a stair") + " (" + (page.sheetId || "page " + page.pageNum) + ")";
      var upm = page.calibration && page.calibration.pdfUnitsPerMetre;
      var tol = upm ? upm * 0.05 : 0;
      var under = floorUnder(page.polygons, p.vertices[0], tol);
      var f = under
        ? floors.filter(function (g) {
            return g.poly === under && g.toF;
          })[0]
        : null;
      if (!f) {
        warn(what + ": its foot is in no traced floor of the description on its sheet: not written");
        return;
      }
      var st = p.stair || {};
      var pts;
      var sheet = null;
      var how = null; // a drawn stair said as it was drawn: { foot, way, body, back, pull, on }
      if (st.drawn) {
        // a stair drawn landing to landing (js/shared/stair-draw.mjs): made again from its clicks on its
        // storey's height. It is written AS IT WAS DRAWN (its first click, the way it climbs, the side of
        // its width, its pulls), which ABCD's own port of the rule set reads (stair::draw), so ABCD keeps
        // it a drawn stair. One stored before the foot was the first click, or on a frame turned off the
        // description's axes, is written as the clicks ABCD's Stair tool reads (`trace`).
        var hgt = stairStoreyHeight({ params: params, pages: c.pages }, f.poly);
        if (!upm || !hgt) {
          warn(what + ": " + (upm ? STAIR_NO_HEIGHT : "its sheet has no scale") + ": not written");
          return;
        }
        var own = st.regime === "Private" || st.regime === "Public" ? st.regime : regimeOfPart(params.param_obc_part);
        sheet = drawnSheet(st, own, params.param_stair_width_m);
        var mm = 1000 / upm; // mm to a page unit
        var v0 = p.vertices[0]; // its foot: the first riser's end
        var last = toFrame(st.drawn.axis, [(p.vertices[1].x - v0.x) * mm, -(p.vertices[1].y - v0.y) * mm]);
        var made = replayStair(sheet, Math.round(hgt * 1000), st.drawn, last);
        if (made.error || !made.route) {
          warn(what + ": " + made.error + ": not written");
          return;
        }
        var foot = footOf(sheet, st.drawn); // the foot in the stair's frame: its clicks are frame points
        // a point said from the foot in the stair's frame, as the description's frame reads it (metres)
        var inDesc = function (off) {
          var o = fromFrame(st.drawn.axis, off);
          return f.toF({ x: v0.x + o[0] / mm, y: v0.y - o[1] / mm });
        };
        var onQ = function (g) {
          return [snapN(g.x, what), snapN(g.y, what)];
        };
        pts = traceClicks(sheet, made.route.chain, made.risers).map(function (q) {
          return onQ(inDesc([q[0] - foot[0], q[1] - foot[1]]));
        });
        // the way it climbs and the side of its width, in the description's frame: a metre along the
        // stair's way and a metre to its left, read from the foot. The way is said on an axis; a frame
        // turned off the description's axes is no drawn row.
        var g0 = inDesc([0, 0]);
        var along = inDesc([1000, 0]);
        var left = inDesc([0, 1000]);
        var wx = along.x - g0.x;
        var wy = along.y - g0.y;
        var onAxis = Math.abs(wx) < 1e-9 || Math.abs(wy) < 1e-9;
        if (st.drawn.body && onAxis) {
          var way = Math.abs(wx) > Math.abs(wy) ? (wx > 0 ? "+x" : "-x") : wy > 0 ? "+y" : "-y";
          // the description's left of the way is the way turned a quarter counter-clockwise: (-wy, wx)
          var sameHand = (left.x - g0.x) * -wy + (left.y - g0.y) * wx > 0;
          var madeOn = st.drawn.sheet || {};
          how = {
            foot: onQ(g0),
            way: way,
            body: (st.drawn.body === "Left") === sameHand ? "left" : "right",
            back: !!st.drawn.back,
            pull: (st.drawn.pins || []).concat([last]).map(function (c) {
              return onQ(inDesc(c));
            }),
            // the run and width its clicks were made on, where its row now says another
            on:
              (madeOn.run > 0 && madeOn.run !== sheet.run) || (madeOn.width > 0 && madeOn.width !== sheet.width)
                ? { run: madeOn.run || sheet.run, width: madeOn.width || sheet.width }
                : null
          };
        }
        nDrawn++;
      } else {
        if (!insideOrOn(p.vertices[1], f.poly.vertices, tol))
          warn(what + ": its far corner is outside " + (f.poly.label || "its floor") + ": written as traced");
        pts = p.vertices.slice(0, 2).map(function (v) {
          var g = f.toF(v);
          return [snapN(g.x, what), snapN(g.y, what)];
        });
        if (pts[0][0] === pts[1][0] || pts[0][1] === pts[1][1]) {
          warn(what + ": no width on the quantum: not written");
          return;
        }
        nHoles++;
      }
      var regime = st.regime === "Private" || st.regime === "Public" ? st.regime : null;
      var whose = regime ? "its own" : null;
      if (!regime) {
        regime = regimeOfPart(params.param_obc_part);
        whose = regime ? "Part " + params.param_obc_part + "'s" : null;
        if (!regime)
          warn(
            what +
              ": no regime (" +
              (params.param_obc_part ? "Part " + params.param_obc_part + " gives none" : "no OBC Part set") +
              "): set it on the stair, else ABCD's built-in sheet"
          );
      }
      var dial = function (m, key) {
        return m > 0 ? sayQ(snapN(m, what + "'s " + key), qu) : null;
      };
      (holes[f.poly.id] = holes[f.poly.id] || []).push({
        id: p.id,
        label: p.label || "Stair",
        pts: pts,
        drawn: !!sheet,
        as: how,
        on:
          how && how.on
            ? {
                run: sayQ(snapN(how.on.run / 1000, what + "'s drawn run"), qu),
                width: sayQ(snapN(how.on.width / 1000, what + "'s drawn width"), qu)
              }
            : null,
        regime: regime,
        how: whose,
        // a drawn stair is made of its run and width: its row always says both
        run: dial(sheet ? sheet.run / 1000 : st.run_m, "run"),
        width: dial(sheet ? sheet.width / 1000 : st.width_m, "width")
      });
    });
  });
  if (nDrawn)
    warn(
      nDrawn +
        " drawn stair(s): each written as it was drawn (its first click, the way it climbs, the side of its width, its pulls), with its run and width, so ABCD keeps it a drawn stair"
    );
  if (nHoles)
    warn(
      nHoles +
        " stair hole(s): ABCD chooses each stair (straight, U, L) from its storey's floor-to-floor; a run or width unsaid is the regime's from ABCD's sheet"
    );
  // a name stands once in a script, and `{floor}` makes it one per storey: the architect's
  // ESC. 001 on every plan stays ESC. 001; only two holes on floors sharing a storey (a
  // level) are told apart, (2), (3) … A floor with no levels shares every storey.
  var stairName = {};
  var named = [];
  var levelsOf = function (k) {
    var g = floors.filter(function (f) {
      return f.poly.id === k;
    })[0];
    return g && g.poly.levels_m && g.poly.levels_m.length ? g.poly.levels_m : null;
  };
  var share = function (a, b) {
    return (
      !a ||
      !b ||
      a.some(function (l) {
        return b.some(function (m) {
          return Math.abs(l - m) < 1e-6;
        });
      })
    );
  };
  Object.keys(holes).forEach(function (k) {
    var lv = levelsOf(k);
    holes[k].forEach(function (h) {
      var taken = function (nm) {
        return named.some(function (x) {
          return x.nm === nm && share(x.lv, lv);
        });
      };
      var nm = h.label;
      var n = 2;
      while (taken(nm)) nm = h.label + " (" + n++ + ")";
      named.push({ lv: lv, nm: nm });
      stairName[h.id] = nm + " · {floor}";
    });
  });

  // a hole drawn once on a floor that stands at several levels is a stair from each to the
  // next: nothing stands over the top storey, so its own plan carries none (the architect's
  // "3e au 7e" plan: one stair for the 3e to the 6e). A hole on the top storey's own floor
  // is said there, and written. Where the top storey shares its plan, the plan's stairs are
  // its stairs too, and the warning says how to leave them out.
  var noStairs = {};
  plans.forEach(function (p) {
    if (p.storeys.indexOf(storeys.length - 1) < 0) return;
    p.first.zones.forEach(function (z) {
      var hs = holes[z.f.poly.id];
      var lv = z.f.poly.levels_m;
      if (!hs || !lv || lv.length < 2) return;
      var names = hs
        .map(function (h) {
          return h.label;
        })
        .join(", ");
      if (p.storeys.length === 1) {
        noStairs[p.name + "|" + z.f.poly.id] = true;
        warn(
          names +
            ": not written on the top storey: drawn once on a floor at " +
            lv.length +
            " levels, a hole is a stair from each level to the next, and no storey stands over the top (a stair to the roof: trace its hole on the top storey's own floor)"
        );
      } else
        warn(
          names +
            ": the top storey shares the plan " +
            p.name +
            ", so ABCD builds a stair there too, up to the roof: give the top storey its own floor to leave it out"
        );
    });
  });

  // the openings on square faces as a matrix per unit and wall line; the rest stay the zones' rows
  var mx = openingsMatrix(storeys, groundK < 0 ? 0 : groundK, heightN, known.reach);
  if (mx.entries.length) {
    var stays = [];
    if (mx.stay.fills) stays.push(mx.stay.fills + " fill their face");
    if (mx.stay.skewed) stays.push(mx.stay.skewed + " on a face off square");
    if (mx.stay.shared) stays.push(mx.stay.shared + " on a line two zones share");
    if (mx.stay.stepped) stays.push(mx.stay.stepped + " on a stepped zone");
    warn(
      mx.cells +
        " opening(s) in " +
        mx.entries.length +
        " matrix entries ([[openings]])" +
        (mx.colsMerged ? "; " + mx.colsMerged + " centre(s) one column with their stack's" : "") +
        (mx.sillsMerged ? "; " + mx.sillsMerged + " sill(s) one with their unit's" : "") +
        " (within " +
        sayFine(known.reach * qu.m, qu) +
        ")" +
        (stays.length ? "; the zones' rows keep " + stays.join(", ") : "")
    );
  }
  if (mx.twice.length)
    warn("two rows of one entry name one storey (its cells differ in sill or height): " + mx.twice.join("; "));

  // what the zones form does not write yet
  var later = {};
  var roofPoly = null;
  c.pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.component === "roof_plan" && !roofPoly) roofPoly = p;
    });
  });
  // the roof, on the top storey's rings (`[roof]` on a ZONES plan)
  var roof = roofPoly ? roofOf(c, storeys[storeys.length - 1], warn) : null;
  if (!roofPoly && c.params.param_parapet_height_m > 0)
    warn("Parapet Height: not written: no roof plan is traced (a parapet stands on a flat roof's ring)");
  var laterList = Object.keys(later);
  if (laterList.length)
    warn("zones are written as floors and windows, so far: not yet written: " + laterList.join(", "));

  /* ── write ── */
  var out = [];
  var w = function (s) {
    out.push(s);
  };
  var project = c.project;
  var name = (c.opts.fileName || project.fileName || "building").replace(/\.pdf$/i, "");
  var slug = name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "building";
  w("# " + name + ": the building's DESCRIPTION (ABCD G1), traced in Take Off, Eh!. Open it in ABCD: File ▸ Open…");
  w("# Every traced length is on the " + qu.label + " quantum; the largest snap is {LARGEST}.");
  w("# The plans are said as ZONES: " + c.why + ".");
  w(
    "# Each zone's floor is its traced polygon, counter-clockwise: x to the right from line " +
      c.F.alongNames[0] +
      ", y up the sheet from line " +
      c.F.acrossNames[0] +
      "."
  );
  w(
    "# FLOORS, each ringed by its walls (`x{floor}`), " +
      (roof ? "a " + roof.shape + " roof, " : "") +
      "and " +
      (nOpen ? nOpen + " OPENING(S)" : "no openings (none traced in a faced elevation wall)") +
      (mx.entries.length
        ? ": on a square face, a cell of a matrix on its wall line ([[openings]], at the end); else a point on its zone's inside face."
        : ": each window or door a point on its zone's inside face.")
  );
  w("{WARNINGS}");
  w("");
  w("[building]");
  w("name = " + q(name));
  w("script = " + q(slug + ".becky"));
  w("quantum = " + q(qu.label));
  var typical = modeOf(heightN);
  var ground = levelN
    ? groundStorey(
        groups.map(function (g) {
          return g[0].poly.component;
        }),
        params.param_basement_height_m
      )
    : -1;
  var datum = levelN ? levelN[ground < 0 ? 0 : ground] : 0;
  w(
    "storey_height = " +
      q(sayQ(typical, qu)) +
      "   # " +
      (c.byLevel ? "the most common; each storey says its own height" : how[0])
  );
  if (ground >= 0)
    w(
      "datum = " +
        q(sayQ(datum, qu)) +
        "   # z = 0: the ground storey's level (" +
        storeys[ground].sheet +
        "), the storeys under it on the ground's slab"
    );
  storeyKeys(w, c.params, c.say, c.units);
  w('grid_extension = "' + (qu.imperial ? "10'" : "3000mm") + '"');
  // a plan on consecutive storeys of one height is built once and tagged to
  // the rest (`typical = "tag"`, ABCD #1143); the roof's storey
  // stands on its own, as ABCD reads it
  var tagged = [];
  for (var tk = 0; tk < storeys.length; tk++) {
    var tl = tk;
    while (
      tl + 1 < storeys.length - (roof ? 1 : 0) &&
      storeys[tl + 1].plan === storeys[tk].plan &&
      heightN[tl + 1] === heightN[tk]
    )
      tl++;
    if (tl > tk) tagged.push("storeys " + (tk + 1) + " to " + (tl + 1));
    tk = tl;
  }
  if (tagged.length) w('typical = "tag"                   # built once, tagged to each storey: ' + tagged.join("; "));
  w("save_to = " + q("~/Documents/" + slug + ".art"));
  w("notes = '''");
  w(name + ", generated by Take Off, Eh! from its trace (" + (project.fileName || "the drawing") + ").");
  w("'''");
  w("");
  writeGrid(w, c);
  w("");
  var asmAt = out.length;
  w("");
  // the rings' kind: undressed (the app's own wall) until an exterior assembly is picked
  w("[kinds.exterior]");
  if (c.extId) w("assembly = " + q(c.asm("exterior", c.extId)) + "   # the faced walls' Preset");
  else w('note = "the exterior walls, undressed: no assembly picked in Take Off\'s Preset column"');
  w("");
  // the interior runs' kinds: one per traced type, a partition each, undressed (Andy 2026-12-11)
  runKinds.forEach(function (k) {
    w("[kinds." + k.name + "]");
    w('use = "partition"');
    w("note = " + q(k.type + ": undressed, no assembly picked"));
    w("");
  });
  if (roof) {
    if (roof.shape === "flat") {
      w("# the roof: a flat lid on the top storey's rings, at the roof plan's level (its area the top floor's");
      w("# inside area, as Take Off, Eh! and OBJECTIVE count a ceiling)");
    } else {
      w("# the roof: " + roof.why);
    }
    w("[roof]");
    w("shape = " + q(roof.shape));
    if (roof.rise2) {
      w("pitch = " + q(pitchLabel(roof.rise2)) + "              # Roof Pitch as typed: rise in 12");
      w("eave = " + roof.eave + "                    # " + roof.eaveSaid);
    }
    if (roof.overhang)
      w(
        "overhang = " +
          q(roof.overhang.said) +
          "   # typed " +
          roof.overhang.typed +
          ", on the whole mm: horizontal, from the wall's outside face"
      );
    if (roof.parapet)
      w(
        "parapet = " +
          q(roof.parapet) +
          "   # Parapet Height: the ring's walls above the roof, outside the envelope (no cell, no take-off area)"
      );
    if (roofPoly.assembly_preset) w("assembly = " + q(c.asm("roof_asm", roofPoly.assembly_preset)));
    w("");
  }

  w(
    "# ── the storeys, bottom up" +
      (c.byLevel ? ": each at its level, z = its level less the " + (ground >= 0 ? "datum" : "first's") : "") +
      " ──"
  );
  storeys.forEach(function (s, k) {
    w("[[storeys]]");
    w("plan = " + q(s.plan.name));
    w("slab = " + q(s.zones[0].slab));
    if (levelN) w("level = " + q(sayQ(levelN[k], qu)) + "   # z " + sayQ(levelN[k] - datum, qu));
    w("height = " + q(sayQ(heightN[k], qu)) + "   # " + how[k]);
    w("sheet = " + q(s.sheet));
  });
  w("");

  plans.forEach(function (p) {
    w(
      "# ═══ " +
        p.name +
        ": storey " +
        p.storeys
          .map(function (k) {
            return k + 1;
          })
          .join(", ") +
        " (" +
        p.first.sheet +
        ") ═══"
    );
    p.first.zones.forEach(function (z) {
      var fl = z.fl;
      var m2 = fl.area2 * qu.m * qu.m * 0.5;
      w("[[plans." + p.name + ".zones]]");
      w("number = " + q(z.number));
      w("name = " + q(z.f.poly.label || "Floor"));
      w(
        "note = " +
          q(
            fl.pts.length +
              " corners, " +
              m2.toFixed(2) +
              " m²" +
              (fl.skewed ? ", " + fl.skewed + " edge(s) off square" : "") +
              (fl.squared ? ", " + fl.squared + " squared (" + sayFine(fl.moved, qu) + " at most)" : "") +
              (fl.shared ? ", " + fl.shared + " on the storey below's coordinates" : "")
          )
      );
      var said = fl.pts.map(function (pt) {
        return "[" + q(c.coordSaid(pt[0], 0)) + ", " + q(c.coordSaid(pt[1], 1)) + "]";
      });
      var lines = [];
      for (var i = 0; i < said.length; i += 4) lines.push(said.slice(i, i + 4).join(", "));
      w("floor = [" + (lines.length > 1 ? "\n  " + lines.join(",\n  ") + ",\n]" : lines[0] + "]"));
      if (z.step)
        w(
          "step = " + q(sayQ(z.step, qu)) + "   # its floor from the storey's level; its walls rise to the storey's top"
        );
      w("slab = " + q(z.slab));
      w(
        "ring = { name = " +
          q(z.ring) +
          " }           # the exterior walls: a ring on the floor's edge, its storey's height"
      );
      if (z.runs.length) {
        w("runs = [");
        z.runs.forEach(function (r) {
          w(
            "  { name = " +
              q(r.name) +
              ", kind = " +
              q(r.kind) +
              ", points = [" +
              r.pts
                .map(function (pt) {
                  return "[" + q(c.coordSaid(pt[0], 0)) + ", " + q(c.coordSaid(pt[1], 1)) + "]";
                })
                .join(", ") +
              "], note = " +
              q(r.note) +
              " },"
          );
        });
        w("]");
      }
      var rowsLeft = z.openings.filter(function (o) {
        return !o.matrix;
      });
      if (rowsLeft.length || z.doors.length) {
        w("openings = [");
        rowsLeft.forEach(function (o) {
          var parts = [
            "wall = " + q(z.ring),
            "at = [" + q(sayQ(o.at[0], qu)) + ", " + q(sayQ(o.at[1], qu)) + "]",
            "width = " + q(sayQ(o.width, qu)),
            "height = " + q(sayQ(o.height, qu)),
            "sill = " + q(sayQ(o.sill, qu)),
            "kind = " + q(o.kind || "window")
          ];
          if (o.product) parts.push("product = " + q(productName(c, o.product)));
          if (o.fills) parts.push('fills = "face"');
          parts.push("note = " + q(o.note));
          w("  { " + parts.join(", ") + " },");
        });
        z.doors.forEach(function (d) {
          w(
            "  { " +
              [
                "wall = " + q(d.wall),
                "at = [" + q(sayQ(d.at[0], qu)) + ", " + q(sayQ(d.at[1], qu)) + "]",
                "width = " + q(sayQ(d.width, qu)),
                "height = " + q(sayQ(d.height, qu)),
                'sill = "0"',
                'kind = "door"',
                "swing = " + d.swing,
                "hinge = " + q(d.hinge),
                "product = " + q(d.product),
                "note = " + q(d.note)
              ].join(", ") +
              " },"
          );
        });
        w("]");
      }
      w("");
    });
    p.first.zones.forEach(function (z) {
      if (noStairs[p.name + "|" + z.f.poly.id]) return;
      (holes[z.f.poly.id] || []).forEach(function (h) {
        w("[[plans." + p.name + ".stairs]]");
        w("name = " + q(stairName[h.id]));
        var pair = function (pt) {
          return "[" + q(sayQ(pt[0], qu)) + ", " + q(sayQ(pt[1], qu)) + "]";
        };
        if (h.as) {
          w("foot = " + pair(h.as.foot) + "   # drawn landing to landing: its first click");
          w("way = " + q(h.as.way) + "   # the way its first flight climbs");
          w("body = " + q(h.as.body) + "   # the side of that way its width is taken to");
          if (h.as.back) w("back = true   # the first click is the start landing's back corner");
          w("pull = [" + h.as.pull.map(pair).join(", ") + "]   # each pinned landing's click, then the last");
          if (h.on)
            w(
              "drawn_on = { run = " +
                q(h.on.run) +
                ", width = " +
                q(h.on.width) +
                " }   # the run and width its clicks were made on"
            );
        } else if (h.drawn)
          w(
            "trace = [" +
              h.pts
                .map(function (pt) {
                  return "[" + q(sayQ(pt[0], qu)) + ", " + q(sayQ(pt[1], qu)) + "]";
                })
                .join(", ") +
              "]   # drawn landing to landing: the first run's foot, each run's end, each landing's side"
          );
        else
          w(
            "hole = [[" +
              q(sayQ(h.pts[0][0], qu)) +
              ", " +
              q(sayQ(h.pts[0][1], qu)) +
              "], [" +
              q(sayQ(h.pts[1][0], qu)) +
              ", " +
              q(sayQ(h.pts[1][1], qu)) +
              "]]   # the foot's corner, then the opposite corner"
          );
        if (h.regime) w("regime = " + q(h.regime) + "   # " + h.how);
        if (h.run) w("run = " + q(h.run));
        if (h.width) w("width = " + q(h.width));
        w("");
      });
    });
  });

  if (mx.entries.length) {
    w("# ═══ the openings: a matrix per unit and wall line (" + mx.cells + " on square faces) ═══");
    w("# `line` is the wall's line in plan (the zone's inside face); each column a unit's centre along it;");
    w("# each row a sill on its storeys (0 the ground, -1 the first below); `skip`: columns with no unit there.");
    mx.entries.forEach(function (e) {
      var saidCols = e.columns.map(function (v) {
        return q(sayQ(v, qu));
      });
      w("[[openings]]");
      w("line = { " + (e.ax === 0 ? "y" : "x") + " = " + q(sayQ(e.line, qu)) + " }");
      w("kind = " + q(e.kind));
      if (e.product) w("product = " + q(productName(c, e.product)));
      w("width = " + q(sayQ(e.width, qu)));
      w("height = " + q(sayQ(e.height, qu)));
      var cl = [];
      for (var i = 0; i < saidCols.length; i += 8) cl.push(saidCols.slice(i, i + 8).join(", "));
      w("columns = [" + (cl.length > 1 ? "\n  " + cl.join(",\n  ") + ",\n]" : cl[0] + "]"));
      w("rows = [");
      e.rows.forEach(function (r) {
        var parts = ["storeys = [" + r.storeys.join(", ") + "]", "sill = " + q(sayQ(r.sill, qu))];
        if (r.height !== e.height) parts.push("height = " + q(sayQ(r.height, qu)));
        if (r.skip.length)
          parts.push(
            "skip = [" +
              r.skip
                .map(function (v) {
                  return q(sayQ(v, qu));
                })
                .join(", ") +
              "]"
          );
        w("  { " + parts.join(", ") + " },");
      });
      w("]");
      w(
        "note = " +
          q(
            (e.preset ? "curtain wall: " : "") +
              e.unit +
              ", " +
              e.facing +
              ", " +
              e.sheet +
              (e.preset ? " (" + e.preset + ")" : "")
          )
      );
      w("");
    });
  }

  var largest = c.largest();
  var text = finishText(out, asmAt, c.asmRows, c.warnings, largest, qu, c.gridLargest);
  return {
    text: text,
    warnings: c.warnings,
    largest: largest,
    gridLargest: c.gridLargest,
    quantum: qu,
    refused: null,
    plans: plans.length,
    zones: true,
    matrix: { entries: mx.entries.length, cells: mx.cells },
    disputes: disputes,
    openings: onWalls,
    notWritten: c.notWritten
  };
}

/**
 * A window product's name in [assemblies] (its id; the window schedule's Product column, Andy 2026-12-12). With the
 * Opening Builder's library given (`opts.openings`, [{ id, label }]), a product it lacks is said once, never
 * swapped for another.
 */
function productName(c, id) {
  var lib = c.opts && c.opts.openings;
  var hit = (lib || []).filter(function (o) {
    return o.id === id;
  })[0];
  c.productSaid = c.productSaid || {};
  if (lib && !hit && !c.productSaid[id]) {
    c.productSaid[id] = true;
    c.warn("window product " + id + " is not in the Opening Builder's library");
  }
  return c.asm(id, id, hit ? hit.label : "an Opening Builder window" + (lib ? " not in its library" : ""));
}

/**
 * Every opening on its wall (TAKEOFF-PROJECTED-HOSTS Phase 3, §8.2; Andy 2026-12-12: "the window defined within
 * its host wall … it needs an area, fundamentally"), whatever drew it: an elevation's window or door, or a window
 * placed on the plan, once the two are matched and ruled (2c). One entry per opening per storey, each storey its
 * own resolution (the description writes a storey within 2 mm of the one below as its plan; the list keeps both).
 * Every length a whole number of mm, the lattice's one form (ABCD-EXACTNESS §D.2):
 *   { kind, storey (0 the lowest), zone ("{floor}01"…), facing (square to the sheet), ax (0: the face runs along
 *     x), line (the face's line across ax), at [x, y], width_mm, height_mm, sill_mm (from its zone's floor),
 *     head_mm (below the top of its face: its storey's top less its zone's step), square, ends [lo, hi] along ax,
 *     face_mm (the face's length), fills (a curtain wall filling its face), source ("elevation" | "plan" | "both"),
 *     elevation (its polygon's "id@page") / plan (the plan windows' "id@page"s), ruled ({ by } when the user ruled between them), label, unit,
 *     family, preset, product (an Opening Builder window's id, from the window schedule, or ""), sheet }
 * Read it with `openingsOnWalls`; what was not written is `notWritten` [{ src, what, why }], the unruled pairs
 * `disputes`.
 */
function wallOpenings(storeys, heightN) {
  var list = [];
  storeys.forEach(function (s, k) {
    s.zones.forEach(function (zn) {
      zn.openings.forEach(function (o) {
        var step = zn.step || 0;
        list.push({
          kind: o.kind || "window",
          storey: k,
          zone: zn.number,
          facing: o.facing,
          ax: o.ax,
          line: o.at[1 - o.ax],
          at: o.at.slice(),
          width_mm: o.width,
          height_mm: o.height,
          sill_mm: o.sill,
          head_mm: heightN[k] - step - o.sill - o.height,
          square: o.square,
          ends: o.ends.slice(),
          face_mm: o.faceLen,
          fills: !!o.fills,
          source: o.plan ? "plan" : o.agrees ? "both" : "elevation",
          elevation: o.plan ? (o.ruled && o.ruled.elevation) || null : o.src,
          plan: o.plan ? [o.plan] : o.agrees ? o.agrees.slice() : o.ruled ? [o.ruled.plan] : null,
          ruled: o.ruled ? o.ruled.by : null,
          label: o.label,
          unit: o.unit,
          family: o.family,
          preset: o.preset || "",
          product: o.product || "",
          sheet: o.sheet
        });
      });
    });
  });
  return list;
}

/**
 * The openings on their walls, as the building description resolves them (Phase 3a): `toDescription`'s own
 * resolution, so the description and OBJECTIVE read one list. Returns { openings, notWritten, disputes } or
 * { refused } (a project the description refuses gives no list).
 */
export function openingsOnWalls(project, opts) {
  var r = toDescription(project, opts || {});
  if (r.refused) return { refused: r.refused };
  if (!r.openings) return { refused: "no floors traced: the description writes the grid alone" };
  return { openings: r.openings, notWritten: r.notWritten, disputes: r.disputes };
}

/**
 * The zones' windows, from the faced exterior walls traced on elevations (and
 * sections, seen from inside): each window a POINT, its centre on the inside
 * face of its storey's zone, in the frame (the desktop's form, 2026-12-05:
 * `{ wall = "x{floor}", at = [x, y], width, height, sill, kind = "window" }`).
 * - Along the face: the wall's own sheet's grid (lines named as the plan's, or
 *   all of the plan's family), never its edges: a zone's faces are not the
 *   elevation's outline.
 * - Up: the wall's bottom edge is at its Level (the summary table), else the
 *   ground storey's; a window is in the storey its sill stands in.
 * - Across: the zone edge facing the wall's way under the window's centre.
 *   On a BUILDING elevation (the wall spans most of the storey) the OUTERMOST
 *   such edge, as the elevation shows it (A202's east columns in the east
 *   wall's recesses, not on the court's wall the wing hides). On a court's or a
 *   terrace's view, the one whose extent the wall's own best matches, a square
 *   edge first; only where none is under the window, an edge off square,
 *   facing the plan direction nearest its outward normal (as inside-faces.mjs
 *   reads it), the point on the edge itself (Christin's stair tower, 2.5°
 *   off). Square first keeps a courtyard's window off a long, slightly angled
 *   street face (line 8).
 * - A head within 2 quanta over its storey's top is at the top.
 * - A door (the door tool on an elevation) is written `kind = "door"`.
 * - A curtain wall is a window with a glazed wall assembly (its Preset; Andy
 *   2026-12-05): written with NO product (the glazed rows are wall
 *   assemblies, not Opening-library products), `note = "curtain wall: …"`, and
 *   `fills = "face"` when traced as wide as its inside face or wider.
 * Fills each zone's `openings`; returns how many were written.
 */
/**
 * The interior runs and the doors in them (Andy 2026-12-11, the Huntsville MURB; the desktop's format for ABCD's zone
 * reader). Each `wall_interior` polyline on a storey's floor sheet becomes a run in the `runs` of the zone whose
 * floor holds its midpoint: { name = "i{floor}_n", kind, points, note }, on the floor's frame and quantum. Its kind
 * is its traced type (the label less its count), every kind a partition for now: a partition cuts no zone, so the
 * suites are not zones yet (demising on Andy's word). Each plan door becomes an opening of the same zone on its
 * host run: `at` the hinge-strike midpoint landed exactly on the run's segment, `width` hinge to strike, `height`
 * the door's own, `swing` 0 to the run's right in the segment's travel (point k to k+1, y up), 1 to its left,
 * `hinge` "start" when the hinge is the jamb nearer point k. A door that leaves no wall at a jamb is said and
 * dropped (ABCD refuses the whole file for one). Fills each zone's `runs` and `doors`; returns the kinds.
 */
function interiorRuns(c, storeys, warn) {
  var qu = c.qu;
  var snapN = c.snapN;
  var kinds = [];
  var said = {};
  var say = function (key, text) {
    if (said[key]) return;
    said[key] = true;
    warn(text);
  };
  var kindOf = function (label) {
    var type = (label || "").replace(/\s+\d+\s*$/, "").trim() || "partition";
    var k = kinds.filter(function (x) {
      return x.type === type;
    })[0];
    if (k) return k.name;
    var base =
      type
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "partition";
    if (/^[0-9]/.test(base)) base = "k_" + base;
    var name = base;
    var n = 2;
    while (
      name === "exterior" ||
      kinds.some(function (x) {
        return x.name === name;
      })
    )
      name = base + "_" + n++;
    kinds.push({ name: name, type: type });
    return name;
  };
  var reach = INCH / qu.m; // a door's node within an inch of its run's line is on it
  var used = {};
  var dressed = {};
  var nRuns = 0;
  var nDoors = 0;
  storeys.forEach(function (s, k) {
    var n = 0;
    s.zones.forEach(function (zn) {
      zn.runs = [];
      zn.doors = [];
    });
    var pages = [];
    s.zones.forEach(function (zn) {
      if (pages.indexOf(zn.f.page) < 0) pages.push(zn.f.page);
    });
    pages.forEach(function (page) {
      used[page.pageNum] = true;
      var sheet = page.sheetId || "page " + page.pageNum;
      var zs = s.zones.filter(function (zn) {
        return zn.f.page === page;
      });
      var toF = zs[0].f.toF;
      var byId = {};
      (page.polygons || []).forEach(function (p) {
        if (p.type !== "polyline" || p.component !== "wall_interior" || p.closed === false) return;
        if (!p.vertices || p.vertices.length < 2) return;
        var what = (p.label || "a run") + " (" + sheet + ")";
        var pts = [];
        p.vertices.forEach(function (v) {
          var g = toF(v);
          var q2 = [snapN(g.x, what), snapN(g.y, what)];
          var l = pts[pts.length - 1];
          if (!l || l[0] !== q2[0] || l[1] !== q2[1]) pts.push(q2);
        });
        // a corner on a straight line is no corner
        for (var i = pts.length - 2; i > 0; i--) {
          var a = pts[i - 1];
          var b = pts[i];
          var e = pts[i + 1];
          if ((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) === 0) pts.splice(i, 1);
        }
        if (pts.length < 2) return void say(p.id, what + ": no length on the quantum: not written");
        var mid = halfway(pts);
        var host =
          zs.filter(function (zn) {
            return inside(
              { x: mid[0], y: mid[1] },
              zn.fl.pts.map(function (pt) {
                return { x: pt[0], y: pt[1] };
              })
            );
          })[0] ||
          zs.filter(function (zn) {
            return onRing(zn.fl.pts, [Math.round(mid[0]), Math.round(mid[1])]);
          })[0];
        if (!host) return void say(p.id, what + ": its midpoint is in no zone of its storey: not written");
        if (p.assembly_preset) dressed[p.id] = true;
        n++;
        var run = { name: "i{floor}_" + n, kind: kindOf(p.label), pts: pts, note: (p.label || "run") + ", " + sheet };
        host.runs.push(run);
        byId[p.id] = { run: run, zone: host };
        if (!said["n" + p.id]) nRuns++;
        said["n" + p.id] = true;
      });
      (page.polygons || []).forEach(function (p) {
        if (p.type !== "plan_door" || !p.door || !p.vertices || p.vertices.length !== 2) return;
        var what = (p.label || "a door") + " (" + sheet + ")";
        var hr = byId[p.door.host];
        if (!hr) return void say(p.id, what + ": its host run is not written: not written");
        if (!(p.door.height_m > 0)) return void say(p.id, what + ": no height (door.height_m): not written");
        // a swing needs a door product (ABCD: its `opens` says which way is out), named in [assemblies] by its id
        if (!p.door.product) return void say(p.id, what + ": no product (door.product): not written");
        var std = productOf(p.door.product);
        if (!std)
          say("?" + p.door.product, "door product " + p.door.product + " is not one of Take Off's standard doors");
        var tw = p.door.toward;
        if (!tw || (!tw.x && !tw.y)) return void say(p.id, what + ": no swing side (door.toward): not written");
        var H = toF(p.vertices[0]);
        var S = toF(p.vertices[1]);
        var h = [H.x / qu.m, H.y / qu.m];
        var st = [S.x / qu.m, S.y / qu.m];
        var m = [(h[0] + st[0]) / 2, (h[1] + st[1]) / 2];
        var pts = hr.run.pts;
        var seg = -1;
        var bestD = Infinity;
        for (var i = 0; i + 1 < pts.length; i++) {
          var d0 = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]];
          var l2 = d0[0] * d0[0] + d0[1] * d0[1];
          var t = Math.max(0, Math.min(1, ((m[0] - pts[i][0]) * d0[0] + (m[1] - pts[i][1]) * d0[1]) / l2));
          var dist = Math.hypot(m[0] - pts[i][0] - t * d0[0], m[1] - pts[i][1] - t * d0[1]);
          if (dist < bestD) {
            bestD = dist;
            seg = i;
          }
        }
        var a = pts[seg];
        var d = [pts[seg + 1][0] - a[0], pts[seg + 1][1] - a[1]];
        var L = Math.hypot(d[0], d[1]);
        var off = function (pt) {
          return Math.abs((pt[0] - a[0]) * d[1] - (pt[1] - a[1]) * d[0]) / L;
        };
        if (off(h) > reach || off(st) > reach)
          return void say(p.id, what + ": not on its run's line (" + hr.run.note + "): not written");
        var th = ((h[0] - a[0]) * d[0] + (h[1] - a[1]) * d[1]) / L;
        var ts = ((st[0] - a[0]) * d[0] + (st[1] - a[1]) * d[1]) / L;
        var width = Math.round(Math.abs(ts - th));
        if (!width) return void say(p.id, what + ": no width on the quantum: not written");
        var along = Math.round((th + ts) / 2);
        var at;
        if (d[0] === 0 || d[1] === 0) {
          var ax = d[0] !== 0 ? 0 : 1;
          at = [0, 0];
          at[ax] = a[ax] + Math.sign(d[ax]) * along;
          at[1 - ax] = a[1 - ax];
        } else {
          at = [Math.round(a[0] + (d[0] * along) / L), Math.round(a[1] + (d[1] * along) / L)];
        }
        // ABCD refuses an opening that leaves no wall at a jamb, and one refused row fails the file
        if (!(2 * along > width && 2 * along + width < 2 * L))
          return void say(
            p.id,
            what +
              ": " +
              sayFine(width * qu.m, qu) +
              " wide, it reaches the end of its run's face (" +
              hr.run.note +
              "): not written"
          );
        var P1 = toF({ x: p.vertices[0].x + tw.x, y: p.vertices[0].y + tw.y });
        var tf = [P1.x - H.x, P1.y - H.y];
        var door = {
          wall: hr.run.name,
          at: at,
          width: width,
          height: snapN(p.door.height_m, what + "'s height"),
          swing: tf[0] * d[1] - tf[1] * d[0] > 0 ? 0 : 1, // the right of travel d is (d.y, -d.x)
          hinge: th < ts ? "start" : "end",
          product: c.asm(p.door.product, p.door.product, std ? std.label : "a door product Take Off does not know"),
          note: (p.label || "door") + ", " + sheet
        };
        hr.zone.doors.push(door);
        if (!said["n" + p.id]) nDoors++;
        said["n" + p.id] = true;
      });
    });
  });
  var stray = 0;
  c.pages.forEach(function (page) {
    if (used[page.pageNum]) return;
    (page.polygons || []).forEach(function (p) {
      if ((p.type === "polyline" && p.component === "wall_interior") || p.type === "plan_door") stray++;
    });
  });
  if (stray) warn(stray + " interior run(s) and door(s) on sheets with no floor of the description: not written");
  var nDressed = Object.keys(dressed).length;
  if (nDressed)
    warn(nDressed + " interior run(s) have an assembly picked: written undressed (every run is a partition, so far)");
  if (nRuns)
    warn(
      nRuns +
        " interior run(s) in " +
        kinds.length +
        " kind(s), every one a partition (cutting no zone), and " +
        nDoors +
        " door(s) in them, as the zones' runs and openings"
    );
  return kinds;
}

/** The point halfway along a polyline's length. */
function halfway(pts) {
  var len = 0;
  for (var i = 0; i + 1 < pts.length; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  var left = len / 2;
  for (i = 0; i + 1 < pts.length; i++) {
    var l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (left <= l && l > 0)
      return [
        pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * left) / l,
        pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * left) / l
      ];
    left -= l;
  }
  return pts[pts.length - 1].slice();
}

function zoneOpenings(c, storeys, base, heightN, groundK) {
  var qu = c.qu;
  var warn = c.warn;
  var snapN = c.snapN;
  var NORMAL = { North: [0, 1], South: [0, -1], East: [1, 0], West: [-1, 0] };
  var n = 0;
  var hosted = {};
  var clamped = [];
  // a storey reaches down to its lowest zone's floor (a step down: the Huntsville MURB's lower lobby)
  var low = base.map(function (lv, j) {
    return (
      lv +
      storeys[j].zones.reduce(function (m, zn) {
        return Math.min(m, zn.step || 0);
      }, 0)
    );
  });
  var levels = storeyLevels(c.project);
  (c.walls || []).forEach(function (w) {
    var wlabel =
      (w.poly.label || (w.frame ? "a view frame" : "a wall")) +
      " (" +
      (w.page.sheetId || "page " + w.page.pageNum) +
      ")";
    var openings = (w.page.polygons || []).filter(function (o) {
      return (
        (o.type === "window" || o.type === "door") &&
        o.vertices &&
        o.vertices.length >= 3 &&
        !hosted[o.id + "@" + w.page.pageNum] &&
        inside(centroid(o.vertices), w.poly.vertices)
      );
    });
    if (!openings.length) return;
    // an opening not written is named in the list's `notWritten` (Phase 3a), as the warning says it
    var dropAll = function (why) {
      openings.forEach(function (o) {
        c.notWritten.push({ src: o.id + "@" + w.page.pageNum, what: (o.label || o.type) + " on " + wlabel, why: why });
      });
    };
    var nrm = NORMAL[w.poly.facing];
    if (!nrm) {
      warn(wlabel + ": facing " + w.poly.facing + " is not a plan direction: its windows are not written");
      dropAll("its view's facing " + w.poly.facing + " is not a plan direction");
      return;
    }
    var ax = nrm[0] ? 1 : 0; // the face runs along x (north, south) or y (east, west)
    var famM = ax === 0 ? c.alongM : c.acrossM;
    var famNames = ax === 0 ? c.F.alongNames : c.F.acrossNames;
    var fromInside = w.page.classification === "section";
    var lowLeft = (w.poly.facing === "South" || w.poly.facing === "East") !== fromInside;
    var anchor =
      namedAnchor(w.page, w.upm, famM, famNames, lowLeft, w.poly) || sheetAnchor(w.page, w.upm, famM, lowLeft);
    if (!anchor || anchor.refused) {
      warn(
        wlabel +
          ": " +
          (anchor ? anchor.refused : "its sheet has no grid") +
          ": its " +
          openings.length +
          " opening(s) are not written (pull the grid on the elevation, its lines named as the plan's)"
      );
      dropAll(anchor ? anchor.refused : "its sheet has no grid");
      return;
    }
    if (anchor.left)
      warn(
        wlabel +
          ": line " +
          anchor.left.name +
          " stands " +
          sayFine(Math.abs(anchor.left.off), qu) +
          " from where the plan's grid puts it: read on the other lines (the drawings disagree)"
      );
    var b = bbox(w.poly.vertices);
    var wa = [anchor.at(b.minx), anchor.at(b.maxx)].sort(function (x, y) {
      return x - y;
    });
    // up the face: the view's level lines (Phase 1c), else a traced host's bottom edge at its Level; a view frame
    // is drawn loosely, so it has no level of its own
    var lv = viewLevels(w.page.grid && w.page.grid.lines, w.upm, levels, b.miny, b.maxy);
    if (w.frame && !lv) {
      warn(
        wlabel +
          ": a view frame is placed by its view's level lines and it has none (pull one from the sheet's top or bottom margin, named by its storey): its " +
          openings.length +
          " opening(s) are not written"
      );
      dropAll("a view frame without its view's level lines");
      return;
    }
    var bottom = w.poly.levels_m && w.poly.levels_m.length ? w.poly.levels_m[0] : base[groundK] * qu.m;
    if (lv && !w.frame && Math.abs(lv.zOf(b.maxy) - bottom) > 2 * qu.m)
      warn(
        wlabel +
          ": its bottom edge stands " +
          sayFine(Math.abs(lv.zOf(b.maxy) - bottom), qu) +
          (lv.zOf(b.maxy) > bottom ? " above " : " below ") +
          "its Level by the view's level line " +
          lv.name +
          ": its openings are read by the level line"
      );
    var zOf = lv
      ? lv.zOf
      : function (y) {
          return bottom + (b.maxy - y) / w.upm;
        };
    // a host stays within the plan (Andy 2026-12-11: "can't be larger than the elevation, in fact it must be
    // smaller for the topology to be coherent as we take wall areas from the interior or plan dimension"):
    // its ends at the zones' outermost faces, its foot on the lowest zone's floor, its head at the top storey's top
    var past = [];
    var span = [Infinity, -Infinity];
    storeys.forEach(function (st) {
      st.zones.forEach(function (zn) {
        zn.fl.pts.forEach(function (p) {
          span[0] = Math.min(span[0], p[ax] * qu.m);
          span[1] = Math.max(span[1], p[ax] * qu.m);
        });
      });
    });
    var ends = ax === 0 ? ["west", "east"] : ["south", "north"];
    // a view frame is loose by design: only a traced host is held to the plan
    if (span[0] - wa[0] > 2 * qu.m) past.push(sayFine(span[0] - wa[0], qu) + " past the " + ends[0] + " face");
    if (wa[1] - span[1] > 2 * qu.m) past.push(sayFine(wa[1] - span[1], qu) + " past the " + ends[1] + " face");
    var foot = low[0] * qu.m;
    var head = (base[base.length - 1] + heightN[heightN.length - 1]) * qu.m;
    var hostFoot = zOf(b.maxy);
    var top = zOf(b.miny);
    if (foot - hostFoot > 2 * qu.m) past.push(sayFine(foot - hostFoot, qu) + " under the lowest floor");
    if (top - head > 2 * qu.m) past.push(sayFine(top - head, qu) + " over the top storey's top");
    if (past.length && !w.frame)
      warn(
        wlabel +
          ": the host passes the plan, " +
          past.join(", ") +
          ": draw it within the zones' faces, from the lowest floor to the top storey's top"
      );
    openings.forEach(function (o) {
      hosted[o.id + "@" + w.page.pageNum] = true;
      var door = o.type === "door";
      var what = (o.label || (door ? "door" : "window")) + " on " + wlabel;
      var ob = bbox(o.vertices);
      var z = zOf(ob.maxy);
      var k = -1;
      low.forEach(function (lv, j) {
        if (lv * qu.m <= z + qu.m) k = j;
      });
      var src = o.id + "@" + w.page.pageNum;
      if (k < 0 || z >= (base[k] + heightN[k]) * qu.m) {
        warn(what + ": its sill is in no storey: not written");
        c.notWritten.push({ src: src, what: what, why: "its sill is in no storey" });
        return;
      }
      var mid = anchor.at((ob.minx + ob.maxx) / 2);
      // a BUILDING elevation (its wall spans most of the storey's extent) shows
      // the outermost face under a window; a view of a court or a terrace takes
      // the face its own extent matches (the desktop, 2026-12-06: A202's east
      // columns are in the east wall's recesses, not on the court's wall)
      var ext = [Infinity, -Infinity];
      storeys[k].zones.forEach(function (zn) {
        zn.fl.pts.forEach(function (p) {
          ext[0] = Math.min(ext[0], p[ax] * qu.m);
          ext[1] = Math.max(ext[1], p[ax] * qu.m);
        });
      });
      var building = Math.min(wa[1], ext[1]) - Math.max(wa[0], ext[0]) >= BUILDING_VIEW * (ext[1] - ext[0]);
      var out = nrm[1 - ax]; // + or −: which way along the across axis is outward
      var best = null;
      storeys[k].zones.forEach(function (zn) {
        // a zone stepped up holds no opening under its floor
        if ((base[k] + (zn.step || 0)) * qu.m > z + 2 * qu.m) return;
        var pts = zn.fl.pts;
        pts.forEach(function (p, i) {
          var q2 = pts[(i + 1) % pts.length];
          var dx = q2[0] - p[0];
          var dy = q2[1] - p[1];
          // counter-clockwise: the outside is to the right of travel; an edge off
          // square takes the plan direction nearest its outward normal
          if (dx === 0 && dy === 0) return;
          var square = dx === 0 || dy === 0;
          var faces = Math.abs(dy) > Math.abs(dx) ? [Math.sign(dy), 0] : [0, Math.sign(-dx)];
          if (faces[0] !== nrm[0] || faces[1] !== nrm[1]) return;
          var lo = Math.min(p[ax], q2[ax]) * qu.m;
          var hi = Math.max(p[ax], q2[ax]) * qu.m;
          if (mid < lo - qu.m || mid > hi + qu.m) return;
          var over = Math.max(0, Math.min(hi, wa[1]) - Math.max(lo, wa[0]));
          var score = over / (Math.max(hi, wa[1]) - Math.min(lo, wa[0]));
          // the point on the edge under the window's centre (a square edge: its own line)
          var t = Math.min(1, Math.max(0, (mid / qu.m - p[ax]) / (q2[ax] - p[ax])));
          var across = Math.round(p[1 - ax] + t * (q2[1 - ax] - p[1 - ax]));
          var cand = {
            zone: zn,
            across: across,
            score: score,
            square: square,
            lo: lo,
            hi: hi,
            len: Math.hypot(dx, dy) * qu.m
          };
          var better = building
            ? !best || out * across > out * best.across || (across === best.across && square && !best.square)
            : !best || (square && !best.square) || (square === best.square && score > best.score);
          if (better) best = cand;
        });
      });
      if (!best) {
        warn(what + ": storey " + (k + 1) + "'s floor has no " + w.poly.facing + " face under it: not written");
        c.notWritten.push({
          src: src,
          what: what,
          why: "storey " + (k + 1) + "'s floor has no " + w.poly.facing + " face under it"
        });
        return;
      }
      var at = [0, 0];
      at[ax] = snapN(mid, what);
      at[1 - ax] = best.across;
      var rec = {
        at: at,
        width: snapN((ob.maxx - ob.minx) / w.upm, what),
        height: snapN((ob.maxy - ob.miny) / w.upm, what),
        sill: snapN(z - (base[k] + best.zone.step) * qu.m, what),
        note:
          (o.label || (door ? "door" : "window")) +
          ", " +
          w.poly.facing +
          ", " +
          (w.page.sheetId || "page " + w.page.pageNum)
      };
      if (door) rec.kind = "door";
      // its source, for a plan window's match and its ruling (Phase 2c): not written
      rec.src = src;
      // for the list of openings on their walls (Phase 3a): a "same size as…" copy's family, its face's length
      rec.family = o.same_as || o.id;
      rec.faceLen = Math.round(best.len / qu.m);
      // for the matrix: the unit's name (the tag less its storey), its face
      // (square or not, and its ends along the line, in quanta), where it was read
      rec.unit = (o.label || (door ? "door" : "window")).replace(/\s*\([^)]*\)\s*$/, "") || (door ? "door" : "window");
      rec.ax = ax;
      rec.square = best.square;
      rec.ends = [Math.round(best.lo / qu.m), Math.round(best.hi / qu.m)];
      rec.facing = w.poly.facing;
      rec.sheet = w.page.sheetId || "page " + w.page.pageNum;
      rec.label = (o.label || (door ? "door" : "window")) + " on " + rec.sheet;
      rec.preset = o.assembly_preset || "";
      // a door's threshold within 2 quanta of its floor is on it
      if (door && rec.sill !== 0 && Math.abs(rec.sill) <= 2) rec.sill = 0;
      // a head within 2 quanta over its storey's top is at the top (the floors' rule)
      // a stepped zone's walls rise from its floor to the storey's top
      if (best.zone.step) rec.stepped = true;
      var over = rec.sill + rec.height - (heightN[k] - best.zone.step);
      if (over > 0 && over <= 2) {
        rec.height -= over;
        clamped.push(what);
      } else if (over > 2) warn(what + ": its head is " + sayFine(over * qu.m, qu) + " over its storey's top");
      // a curtain wall is a window with NO product (the glazed rows are wall
      // assemblies, not Opening-library products: ABCD §8.3); one traced as
      // wide as its inside face or wider FILLS it (the `fills` key)
      if (o.assembly_preset) rec.note = "curtain wall: " + rec.note + " (" + o.assembly_preset + ")";
      if (o.assembly_preset && rec.width * qu.m + 2 * qu.m >= best.len) {
        rec.fills = true;
        rec.note += ", fills its face (" + sayFine(best.len, qu) + " inside)";
      } else if (best.square && (mid - (rec.width * qu.m) / 2 <= best.lo || mid + (rec.width * qu.m) / 2 >= best.hi)) {
        // inside its face: said, never moved (§8.3); ABCD refuses it
        warn(
          what +
            ": " +
            sayFine(rec.width * qu.m, qu) +
            " wide, it reaches its face's end (" +
            sayFine(best.len, qu) +
            ")"
        );
      }
      best.zone.openings.push(rec);
      n++;
    });
  });
  if (clamped.length)
    warn(
      clamped.length +
        " head(s) within " +
        sayFine(2 * qu.m, qu) +
        " over their storey's top are at the top (" +
        clamped.slice(0, 3).join("; ") +
        (clamped.length > 3 ? "; …" : "") +
        ")"
    );
  return n;
}

/**
 * The windows placed on the plan (TAKEOFF-PROJECTED-HOSTS Phase 2c, §4.3, §4.4), for faces no elevation shows:
 * each `plan_window` [jamb, jamb] on its floor's edge, written on every storey its floor stands on as an elevation
 * window is (a point on its zone's inside face; the matrix takes it on a square face), its width, height and sill
 * its tag's row in the window schedule (2b). One the schedule cannot give whole is said by name and not written.
 * Where an elevation shows the same opening (the same storey and face line, the two overlapping along the face and
 * up it), the two check each other: within 2 quanta in centre, width, sill and height they are one, the
 * elevation's; otherwise the user rules which is right (Andy 2026-12-11, §7 Q4: "Disagreements need
 * user-arbitration in some form of dialogue"), kept on the plan window as `win.ruled` = { by: "plan" |
 * "elevation", against: [the elevation windows' "id@page"] }. Unruled, neither is written, and said.
 * Returns the disputes still unruled: [{ page, id, tag, sheet, k, plan: rec, elevation: rec }].
 */
function planWindows(c, storeys, heightN) {
  var qu = c.qu;
  var warn = c.warn;
  var snapN = c.snapN;
  var REACH = 2; // quanta
  var FACING = { "1,0": "East", "-1,0": "West", "0,1": "North", "0,-1": "South" };
  var schedule = tidySchedule(c.project && c.project.scheduleData && c.project.scheduleData.windows);
  // a row's curtain wall the assembly library lacks is written as named, and said (as a product the Opening
  // Builder lacks is); with no library given (node), nothing is checked
  if (c.opts && c.opts.library)
    schedule.forEach(function (row) {
      if (row.preset && !c.lib[row.preset])
        warn(
          "the window schedule's " + row.tag + " names the curtain wall " + row.preset + ", not in the assembly library"
        );
    });
  var disputes = [];
  c.pages.forEach(function (page) {
    var sheet = page.sheetId || "page " + page.pageNum;
    (page.polygons || []).forEach(function (p) {
      if (p.type !== "plan_window" || !p.vertices || p.vertices.length !== 2) return;
      var tag = (p.win && p.win.tag) || null;
      var what = (tag || p.label || "a window") + " (" + sheet + ", on the plan)";
      var upm = page.calibration && page.calibration.pdfUnitsPerMetre;
      var src = p.id + "@" + page.pageNum;
      var drop = function (why) {
        c.notWritten.push({ src: src, what: what, why: why });
      };
      if (!upm) {
        warn(what + ": its sheet has no scale: not written");
        drop("its sheet has no scale");
        return;
      }
      var jambs = Math.hypot(p.vertices[1].x - p.vertices[0].x, p.vertices[1].y - p.vertices[0].y) / upm;
      var chk = checkWindow(schedule, tag, jambs);
      if (chk.state !== "ok" && chk.state !== "width") {
        warn(what + ": " + chk.said + ": not written");
        drop(chk.said);
        return;
      }
      if (chk.state === "width") warn(what + ": " + chk.said + ": written at the schedule's width");
      var row = chk.row;
      // its floor's zone on every storey the floor stands on (a typical plan: several)
      var hits = [];
      storeys.forEach(function (s, k) {
        s.zones.forEach(function (zn) {
          if (zn.f.page === page && p.win && zn.f.poly.id === p.win.host) hits.push({ k: k, zn: zn });
        });
      });
      if (!hits.length) {
        warn(what + ": its floor is no storey's traced floor: not written");
        drop("its floor is no storey's traced floor");
        return;
      }
      var fl = hits[0].zn.fl;
      var A = hits[0].zn.f.toF(p.vertices[0]);
      var B = hits[0].zn.f.toF(p.vertices[1]);
      var M = [(A.x + B.x) / 2 / qu.m, (A.y + B.y) / 2 / qu.m];
      // the floor's edge as written (squared, on the quantum) nearest its jambs' midpoint
      var e = null;
      fl.pts.forEach(function (a, i) {
        var b = fl.pts[(i + 1) % fl.pts.length];
        var d = [b[0] - a[0], b[1] - a[1]];
        var L2 = d[0] * d[0] + d[1] * d[1];
        if (!L2) return;
        var t = Math.min(1, Math.max(0, ((M[0] - a[0]) * d[0] + (M[1] - a[1]) * d[1]) / L2));
        var off = Math.hypot(a[0] + t * d[0] - M[0], a[1] + t * d[1] - M[1]);
        if (!e || off < e.off) e = { a: a, b: b, d: d, t: t, off: off };
      });
      // the jambs stand on the trace; writing the floor moved its corners by up to fl.moved
      if (!e || e.off > fl.moved / qu.m + REACH) {
        warn(
          what +
            ": it stands " +
            sayFine((e ? e.off : 0) * qu.m, qu) +
            " off its floor's edge as written: not written (move it onto the edge)"
        );
        drop("it stands " + sayFine((e ? e.off : 0) * qu.m, qu) + " off its floor's edge as written");
        return;
      }
      var nrm = Math.abs(e.d[1]) > Math.abs(e.d[0]) ? [Math.sign(e.d[1]), 0] : [0, Math.sign(-e.d[0])];
      var facing = FACING[nrm.join(",")];
      var ax = nrm[0] ? 1 : 0; // the face runs along x (north, south) or y (east, west)
      var at = [0, 0];
      at[ax] = snapN((e.a[ax] + e.t * e.d[ax]) * qu.m, what);
      at[1 - ax] = Math.round(e.a[1 - ax] + e.t * e.d[1 - ax]);
      var square = e.d[0] === 0 || e.d[1] === 0;
      var lo = Math.min(e.a[ax], e.b[ax]);
      var hi = Math.max(e.a[ax], e.b[ax]);
      var width = snapN(row.width_m, what + "'s width");
      var height = snapN(row.height_m, what + "'s height");
      var sill = snapN(row.sill_m, what + "'s sill");
      var ruled = p.win.ruled || null;
      hits.forEach(function (h) {
        var k = h.k;
        var zn = h.zn;
        var rec = {
          at: at.slice(),
          width: width,
          height: height,
          sill: sill,
          note: tag + ", " + facing + ", " + sheet + " (on the plan)",
          unit: tag,
          ax: ax,
          square: square,
          ends: [lo, hi],
          facing: facing,
          // one matrix entry for a tag across the plan sheets (A203's storeys and A204's): the note says where
          sheet: "the plans",
          preset: "",
          plan: src,
          // the schedule's product (an Opening Builder window), written as the opening's `product`
          product: row.product || "",
          family: "tag " + tag,
          faceLen: Math.round(Math.hypot(e.d[0], e.d[1])),
          label: tag + " on " + sheet + "'s plan"
        };
        // a tag the schedule makes a curtain wall: written as an elevation's is (Andy 2026-12-12)
        if (row.preset) asCurtain(rec, row.preset, qu);
        if (zn.step) rec.stepped = true;
        var over = rec.sill + rec.height - (heightN[k] - zn.step);
        if (over > 0 && over <= REACH) rec.height -= over;
        else if (over > REACH)
          warn(what + ": its head is " + sayFine(over * qu.m, qu) + " over storey " + (k + 1) + "'s top");
        if (!rec.fills && square && (2 * rec.at[ax] - rec.width <= 2 * lo || 2 * rec.at[ax] + rec.width >= 2 * hi))
          warn(what + ": " + sayFine(rec.width * qu.m, qu) + " wide, it reaches its face's end");
        // the elevation's window on the same face line of this storey, overlapping it along the face and up it
        var floorOf = function (z) {
          return z.step || 0;
        };
        var mine = { lo: rec.at[ax] - rec.width / 2, hi: rec.at[ax] + rec.width / 2 };
        var up = [zn.step + rec.sill, zn.step + rec.sill + rec.height];
        var twin = null;
        storeys[k].zones.forEach(function (z) {
          z.openings.forEach(function (o) {
            if (o.plan || o.kind === "door" || o.facing !== facing || o.ax !== ax) return;
            if (Math.abs(o.at[1 - ax] - rec.at[1 - ax]) > REACH) return;
            var oz = [floorOf(z) + o.sill, floorOf(z) + o.sill + o.height];
            if (o.at[ax] + o.width / 2 <= mine.lo || o.at[ax] - o.width / 2 >= mine.hi) return;
            if (oz[1] <= up[0] || oz[0] >= up[1]) return;
            var dist = Math.abs(o.at[ax] - rec.at[ax]);
            if (!twin || dist < twin.dist) twin = { o: o, z: z, dist: dist, oz: oz };
          });
        });
        if (!twin) {
          zn.openings.push(rec);
          return;
        }
        var o = twin.o;
        var same =
          twin.dist <= REACH &&
          Math.abs(o.width - rec.width) <= REACH &&
          Math.abs(twin.oz[0] - up[0]) <= REACH &&
          Math.abs(o.height - rec.height) <= REACH;
        // one opening: the elevation's numbers, the schedule's product (an elevation's window carries none; a
        // curtain wall is a wall assembly, never a product)
        var takeProduct = function () {
          if (rec.product && !o.preset && !o.product) o.product = rec.product;
        };
        if (same) {
          o.note += "; the plan's " + tag + " agrees";
          o.agrees = (o.agrees || []).concat(src);
          takeProduct();
          return;
        }
        var by = ruled && (ruled.against || []).indexOf(o.src) >= 0 ? ruled.by : null;
        if (by === "elevation") {
          o.ruled = { by: "elevation", plan: src };
          takeProduct();
          return;
        }
        twin.z.openings.splice(twin.z.openings.indexOf(o), 1);
        if (by === "plan") {
          rec.ruled = { by: "plan", elevation: o.src };
          zn.openings.push(rec);
          return;
        }
        disputes.push({ page: page.pageNum, id: p.id, tag: tag, sheet: sheet, k: k, plan: rec, elevation: o });
        warn(
          what +
            " and " +
            o.label +
            " are one opening on storey " +
            (k + 1) +
            " and disagree: neither is written until it is ruled on (Export asks)"
        );
      });
    });
  });
  // a schedule row's product, or its curtain wall, is its tag's (Andy 2026-12-12: "apply it to every window of the
  // tag"): an elevation's window takes its tag's row by its unit (its label less the storey in brackets: "W1 (L2)"
  // is W1); a window whose label names no row takes none. A window traced as a curtain wall keeps its own preset
  // where the schedule says otherwise, and the difference is said.
  var differ = {};
  storeys.forEach(function (st) {
    st.zones.forEach(function (zn) {
      zn.openings.forEach(function (o) {
        if (o.kind === "door" || o.plan) return;
        var row = rowOf(schedule, o.unit);
        if (!row) return;
        var said = null;
        if (row.preset && !o.preset) asCurtain(o, row.preset, qu);
        else if (row.preset && o.preset !== row.preset) said = "traced as the curtain wall " + o.preset;
        else if (row.product && o.preset) said = "traced as the curtain wall " + o.preset;
        else if (row.product && !o.product) o.product = row.product;
        if (said) {
          var key = row.tag + "|" + said;
          differ[key] = differ[key] || { tag: row.tag, said: said, gives: row.preset || row.product, n: 0 };
          differ[key].n++;
        }
      });
    });
  });
  Object.keys(differ).forEach(function (k) {
    var d = differ[k];
    warn(
      d.n +
        " window(s) of " +
        d.tag +
        " " +
        d.said +
        ", where the schedule gives " +
        d.tag +
        " " +
        d.gives +
        ": written as traced"
    );
  });
  return disputes;
}

/**
 * A window the schedule makes a curtain wall (its row's preset, the Assembly Builder's glazed wall): written as an
 * elevation's curtain wall is, with NO product (ABCD §8.3), its note "curtain wall: …", and `fills` when it is as
 * wide as its face or wider (within 2 quanta).
 */
function asCurtain(o, preset, qu) {
  o.preset = preset;
  o.product = "";
  o.note = "curtain wall: " + o.note + " (" + preset + ")";
  if (o.faceLen && o.width + 2 >= o.faceLen) {
    o.fills = true;
    o.note += ", fills its face (" + sayFine(o.faceLen * qu.m, qu) + " inside)";
  }
}

/**
 * The roof over the top storey (Andy 2026-12-08): flat with no pitch; with a
 * pitch (rise:run as typed, `pitch.mjs`), a GABLE when one is traced on an
 * elevation (`roof_gable`, its facing set), its eave the longest face of the
 * top ring square to the gable's facing (`eave` = that face's index, as the
 * floor is written: the ring is never turned); a HIP when no gable is traced
 * and Take Off asked and was told so (`param_roof_shape = "hip"`). Each
 * gable's own rise:run is checked against the pitch. A pitch kept only in
 * degrees, a pitched roof with neither, gables on both axes, or a pitched roof
 * over several rings: not written, and said. Returns null or
 * { shape, rise2?, eave?, eaveSaid?, why?, overhang?, parapet? } (a parapet: a flat roof's, on one ring).
 */
function roofOf(c, top, warn) {
  var params = c.params;
  var pt = pitchOf(params);
  // whole mm in the file (Andy 2026-12-12: "yes to the overhang"), the length as typed in its comment
  var overhang = null;
  if (params.param_roof_overhang_m > 0) {
    var ohMM = Math.round(params.param_roof_overhang_m * 1000);
    var typed = sayTyped(params.param_roof_overhang_m, c.units);
    var exact = Math.round(params.param_roof_overhang_m * 1e7) / 1e4; // mm to a thousandth
    var inches = /"$/.test(typed); // an inch figure says its exact mm too; a typed mm figure says itself
    if (ohMM > 0)
      overhang = { said: sayQ(ohMM), typed: inches && exact !== ohMM ? typed + ", " + exact + " mm" : typed };
    else warn("Roof Overhang " + typed + " is less than half a mm: not written");
  }
  if (pt.rise2 === undefined && pt.degrees !== undefined) {
    warn("the roof is not written: " + degreesRefusal(pt.degrees));
    return null;
  }
  // Parapet Height (Andy 2026-12-09): ABCD builds it on one ring under a flat roof, and refuses it elsewhere
  var parapetM = params.param_parapet_height_m > 0 ? params.param_parapet_height_m : null;
  if (!(pt.rise2 > 0)) {
    if (parapetM && top.zones.length !== 1) {
      warn(
        "Parapet Height: not written: a parapet stands on one ring under a flat roof, and the top storey has " +
          top.zones.length +
          " rings"
      );
      parapetM = null;
    }
    return parapetM ? { shape: "flat", parapet: sayQ(Math.round(parapetM * 1000)) } : { shape: "flat" };
  }
  if (parapetM)
    warn("Parapet Height: not written: a parapet stands on a flat roof, and Roof Pitch makes this one pitched");
  var rise2 = pt.rise2;
  var NORMAL = { North: [0, 1], South: [0, -1], East: [1, 0], West: [-1, 0] };
  var gables = [];
  c.pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.component !== "roof_gable" || !p.vertices || p.vertices.length < 3) return;
      var where = (p.label || "a gable") + " (" + (page.sheetId || "page " + page.pageNum) + ")";
      if (!NORMAL[p.facing]) {
        warn(
          where + ": " + (p.facing ? "facing " + p.facing + " is not a plan direction" : "no facing") + ": not read"
        );
        return;
      }
      gables.push({ p: p, where: where });
    });
  });
  var label = pitchLabel(rise2);
  var shape;
  if (gables.length) {
    shape = "gable";
    if (params.param_roof_shape === "hip")
      warn("a gable is traced, so the roof is a gable (the hip answered earlier is set aside)");
  } else if (params.param_roof_shape === "hip") {
    // held (the desktop, 2026-12-08): ABCD's roof verb takes "hip", but what its
    // `eave` does on a hip is not yet checked in the app
    warn(
      "the hip roof (Roof Pitch " + label + ", as answered) is not written yet: ABCD has still to check a hip's eave"
    );
    return null;
  } else {
    warn(
      "the roof is not written: Roof Pitch " +
        label +
        " and no gable traced. Trace the gable on the elevation that shows it (tag it Roof \u2014 gable end, set its facing), or answer Take Off's question: a hip roof?"
    );
    return null;
  }
  if (top.zones.length !== 1) {
    warn(
      "the " +
        shape +
        " roof is not written: the top storey has " +
        top.zones.length +
        " rings (one eave is said for one ring)"
    );
    return null;
  }
  // the gables' axis: their facings' normal (East / West: x)
  var axes = gables
    .map(function (g) {
      return NORMAL[g.p.facing][0] !== 0 ? 0 : 1;
    })
    .filter(function (v, i, a) {
      return a.indexOf(v) === i;
    });
  if (axes.length > 1) {
    warn(
      "the gable roof is not written: gables face both ways (" +
        gables
          .map(function (g) {
            return g.where + " " + g.p.facing;
          })
          .join("; ") +
        ")"
    );
    return null;
  }
  // each gable's own rise:run, against the typed pitch (a check, never a value)
  gables.forEach(function (g) {
    var b = bbox(g.p.vertices);
    var traced = (24 * (b.maxy - b.miny)) / (b.maxx - b.minx); // rise in 12, the triangle's
    if (Math.abs(traced - rise2 / 2) > 0.25)
      warn(g.where + " rises " + traced.toFixed(2) + ":12 as traced, against Roof Pitch " + label);
  });
  // the eave: the longest face of the top ring square to the gables' facing
  // (a hip: its longest face); the face as the floor is written, k to k + 1
  var pts = top.zones[0].fl.pts;
  var best = -1;
  var bestLen = -1;
  var FACE = function (dx, dy) {
    return Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? "East" : "West") : dx > 0 ? "South" : "North";
  };
  pts.forEach(function (p, i) {
    var q2 = pts[(i + 1) % pts.length];
    var dx = q2[0] - p[0];
    var dy = q2[1] - p[1];
    if (dx !== 0 && dy !== 0) return;
    var normalAxis = dx === 0 ? 0 : 1; // an edge along y faces along x
    if (shape === "gable" && normalAxis === axes[0]) return;
    var len = Math.abs(dx) + Math.abs(dy);
    if (len > bestLen) {
      best = i;
      bestLen = len;
    }
  });
  if (best < 0) {
    warn("the " + shape + " roof is not written: the top ring has no square face to be its eave");
    return null;
  }
  var a = pts[best];
  var b2 = pts[(best + 1) % pts.length];
  var said = function (pt2) {
    return "(" + c.coordSaid(pt2[0], 0) + ", " + c.coordSaid(pt2[1], 1) + ")";
  };
  return {
    shape: shape,
    rise2: rise2,
    eave: best,
    eaveSaid:
      "face " +
      best +
      ", " +
      said(a) +
      " to " +
      said(b2) +
      ", the " +
      FACE(b2[0] - a[0], b2[1] - a[1]) +
      " wall" +
      (shape === "gable"
        ? ": square to the gable" +
          (gables.length > 1 ? "s" : "") +
          " (" +
          gables
            .map(function (g) {
              return g.where + ", " + g.p.facing;
            })
            .join("; ") +
          ")"
        : ": the longest face (no gable traced: a hip, as answered)"),
    why:
      shape === "gable"
        ? "a gable on the top storey's ring, " + label + ", rising from the eave below and its opposite face"
        : "a hip on the top storey's ring, " + label + " on every side",
    overhang: overhang
  };
}

/** A typed length as typed, for a comment: inches on the sixteenth in an imperial project (16"), else mm to a tenth. */
function sayTyped(m, units) {
  if (units === "imperial") {
    var sixteenths = (m / 0.0254) * 16;
    var n = Math.round(sixteenths);
    if (Math.abs(sixteenths - n) < 1e-6) {
      var whole = Math.floor(n / 16);
      var f = n % 16;
      var g = 16;
      while (f && f % 2 === 0) {
        f /= 2;
        g /= 2;
      }
      return (whole ? whole : "") + (f ? (whole ? " " : "") + f + "/" + g : "") + '"';
    }
  }
  var mm = Math.round(m * 10000) / 10;
  return mm + "mm";
}

/**
 * The question the export asks first (Andy 2026-12-08: "Take Off, Eh! could
 * logically surmise a Hip roof is wanted, but can ask"): a roof plan, a typed
 * pitch, no gable traced and nothing answered yet. Null when there is nothing to ask.
 */
export function roofQuestion(project) {
  var params = (project && project.params) || {};
  var pt = pitchOf(params);
  if (!(pt.rise2 > 0) || params.param_roof_shape) return null;
  var roofPlan = false;
  var gable = false;
  ((project && project.pages) || []).forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.component === "roof_plan") roofPlan = true;
      if (p.component === "roof_gable") gable = true;
    });
  });
  if (!roofPlan || gable) return null;
  return (
    "Roof Pitch is " +
    pitchLabel(pt.rise2) +
    " and no gable is traced on an elevation.\n\nIs the roof a HIP (" +
    pitchLabel(pt.rise2) +
    " on every side)?\n\nOK: a hip roof (kept in the project).\nCancel: not yet; trace the gable on the elevation that shows it (the roof is not written until then)."
  );
}

/** Whether the lattice point `at` lies on one of the ring's edges, corners included. */
function onRing(pts, at) {
  return pts.some(function (p, i) {
    var q2 = pts[(i + 1) % pts.length];
    var cross = (q2[0] - p[0]) * (at[1] - p[1]) - (q2[1] - p[1]) * (at[0] - p[0]);
    return (
      cross === 0 &&
      at[0] >= Math.min(p[0], q2[0]) &&
      at[0] <= Math.max(p[0], q2[0]) &&
      at[1] >= Math.min(p[1], q2[1]) &&
      at[1] <= Math.max(p[1], q2[1])
    );
  });
}

/** The most common value of a cluster, a tie going to the lowest storey's. */
function clusterRep(cl) {
  return cl.slice().sort(function (a, b) {
    return b.n - a.n || a.k - b.k || a.v - b.v;
  })[0].v;
}

/**
 * Values within `reach` of their neighbours, as clusters (each value with its
 * count `n` and lowest storey `k`), and the map from each value to its
 * cluster's representative (`clusterRep`).
 */
function clusterOf(cells, get, reach) {
  var vals = {};
  cells.forEach(function (c) {
    var v = get(c);
    var e = vals[v] || (vals[v] = { v: v, n: 0, k: c.k });
    e.n++;
    e.k = Math.min(e.k, c.k);
  });
  var sorted = Object.keys(vals)
    .map(function (x) {
      return vals[x];
    })
    .sort(function (a, b) {
      return a.v - b.v;
    });
  var clusters = [];
  sorted.forEach(function (v) {
    var cl = clusters[clusters.length - 1];
    if (cl && v.v - cl[0].v <= reach) cl.push(v);
    else clusters.push([v]);
  });
  var rep = {};
  var merged = 0;
  clusters.forEach(function (cl) {
    var r = clusterRep(cl);
    cl.forEach(function (v) {
      rep[v.v] = r;
      if (v.v !== r) merged += v.n;
    });
  });
  return { rep: rep, merged: merged };
}

/**
 * The openings as a MATRIX per unit and wall line (Andy 2026-12-08, "yes to
 * both"; the form ABCD BUILDING-GENERATION §9.9 gives, the desktop's reader on
 * Description-Import-Openings): one `[[openings]]` entry per unit (its width,
 * kind and curtain-wall preset; its tags, as many as were traced, ride the
 * note: Greystone's are serials, "Window 7 S2") on one square wall line (`line = { x | y }`, the zone's inside
 * face), its COLUMNS the units' centres along the line, its ROWS a sill (and a
 * height where the unit's differs) per set of storeys, numbered 0 the ground,
 * -1 the first below, `skip` the columns a row has no unit in.
 * - One column per window stack: centres traced within `reach` quanta on
 *   different storeys are one number, the commonest (a tie: the lowest
 *   storey's), unless that would take a jamb to its face's end.
 * - Sills likewise (the 7e's 249 against the 3e's 250), unless the head would
 *   pass the storey's top. Widths and heights are never merged: the areas stand.
 * - Left as the zone's rows (the reader takes both): a curtain wall that fills
 *   its face, an opening on a face off square (ruling 2: the reader names them,
 *   it does not place them yet), and one on a line two zones' rings share.
 * Marks each opening it takes (`o.matrix`); returns { entries, cells, … }.
 */
function openingsMatrix(storeys, groundK, heightN, reach) {
  var byKey = {};
  var entries = [];
  var stay = { fills: 0, skewed: 0, shared: 0, stepped: 0 };
  storeys.forEach(function (s, k) {
    s.zones.forEach(function (z) {
      z.openings.forEach(function (o) {
        if (o.fills) return void stay.fills++;
        if (!o.square) return void stay.skewed++;
        if (o.stepped) return void stay.stepped++;
        var others = s.zones.some(function (zn) {
          return zn !== z && onRing(zn.fl.pts, o.at);
        });
        if (others) return void stay.shared++;
        o.matrix = true;
        var line = o.at[1 - o.ax];
        var key = JSON.stringify([
          o.ax,
          line,
          o.kind || "window",
          o.width,
          o.facing,
          o.sheet,
          o.preset,
          o.product || ""
        ]);
        var e = byKey[key];
        if (!e) {
          e = byKey[key] = {
            ax: o.ax,
            line: line,
            kind: o.kind || "window",
            width: o.width,
            tags: [],
            facing: o.facing,
            sheet: o.sheet,
            preset: o.preset,
            product: o.product || "",
            cells: []
          };
          entries.push(e);
        }
        if (e.tags.indexOf(o.unit) < 0) e.tags.push(o.unit);
        e.cells.push({ k: k, along: o.at[o.ax], sill: o.sill, height: o.height, ends: o.ends });
      });
    });
  });
  // the unit as the note says it: its tag, or its tags (a few named, more counted)
  entries.forEach(function (e) {
    var t = e.tags;
    e.unit = t.length <= 3 ? t.join(" / ") : t[0] + " … " + t[t.length - 1] + " (" + t.length + " tags)";
  });

  var cellsN = 0;
  var colsMerged = 0;
  var sillsMerged = 0;
  var twice = [];
  entries.forEach(function (e) {
    var w = e.width;
    // the jambs leave the wall at each end of the face (twice the centre, so an odd width stays whole)
    var fits = function (col, c) {
      return 2 * col - w > 2 * c.ends[0] && 2 * col + w < 2 * c.ends[1];
    };
    var cols = clusterOf(
      e.cells,
      function (c) {
        return c.along;
      },
      reach
    );
    e.cells.forEach(function (c) {
      var r = cols.rep[c.along];
      c.col = r !== c.along && !fits(r, c) && fits(c.along, c) ? c.along : r;
    });
    // two units of one storey in one column: each keeps its own
    var seen = {};
    e.cells.forEach(function (c) {
      var id = c.k + "@" + c.col;
      if (seen[id]) seen[id].push(c);
      else seen[id] = [c];
    });
    Object.keys(seen).forEach(function (id) {
      if (seen[id].length > 1)
        seen[id].forEach(function (c) {
          c.col = c.along;
        });
    });
    e.cells.forEach(function (c) {
      if (c.col !== c.along) colsMerged++;
    });
    var sills = clusterOf(
      e.cells,
      function (c) {
        return c.sill;
      },
      reach
    );
    e.cells.forEach(function (c) {
      var r = sills.rep[c.sill];
      c.sillW = r + c.height <= heightN[c.k] ? r : c.sill;
      if (c.sillW !== c.sill) sillsMerged++;
    });
    // the unit's height: the commonest; a row of another height says its own
    e.height = clusterRep(
      Object.values(
        e.cells.reduce(function (m, c) {
          var x = m[c.height] || (m[c.height] = { v: c.height, n: 0, k: c.k });
          x.n++;
          x.k = Math.min(x.k, c.k);
          return m;
        }, {})
      )
    );
    e.columns = e.cells
      .map(function (c) {
        return c.col;
      })
      .filter(function (v, i, a) {
        return a.indexOf(v) === i;
      })
      .sort(function (a, b) {
        return a - b;
      });
    // a row: one sill and height, the same columns, on each of its storeys
    var perStorey = {};
    e.cells.forEach(function (c) {
      var g = (perStorey[c.k] = perStorey[c.k] || {});
      var hk = c.sillW + "|" + c.height;
      (g[hk] = g[hk] || { sill: c.sillW, height: c.height, cols: [] }).cols.push(c.col);
    });
    var rows = {};
    e.rows = [];
    Object.keys(perStorey)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .forEach(function (k) {
        var groups = Object.keys(perStorey[k]).map(function (hk) {
          return perStorey[k][hk];
        });
        if (groups.length > 1) twice.push(e.unit + " on storey " + (k - groundK));
        groups.forEach(function (g) {
          g.cols.sort(function (a, b) {
            return a - b;
          });
          var rk = g.sill + "|" + g.height + "|" + g.cols.join(",");
          var row = rows[rk];
          if (!row) {
            row = rows[rk] = {
              storeys: [],
              sill: g.sill,
              height: g.height,
              skip: e.columns.filter(function (v) {
                return g.cols.indexOf(v) < 0;
              })
            };
            e.rows.push(row);
          }
          row.storeys.push(k - groundK);
        });
      });
    cellsN += e.cells.length;
  });
  entries.sort(function (a, b) {
    return (
      a.facing.localeCompare(b.facing) ||
      a.line - b.line ||
      a.unit.localeCompare(b.unit) ||
      a.columns[0] - b.columns[0] ||
      a.width - b.width
    );
  });
  return {
    entries: entries,
    cells: cellsN,
    colsMerged: colsMerged,
    sillsMerged: sillsMerged,
    stay: stay,
    twice: twice
  };
}

/** Whether storey b's openings are storey a's, each within `reach` quanta (matched one to one). */
function sameOpenings(a, b, reach) {
  return a.zones.every(function (za, i) {
    var ob = b.zones[i].openings;
    if (za.openings.length !== ob.length) return false;
    var used = [];
    return za.openings.every(function (o) {
      for (var m = 0; m < ob.length; m++) {
        var p = ob[m];
        if (used[m] || (o.kind || "") !== (p.kind || "") || !!o.fills !== !!p.fills) continue;
        var d = [o.at[0] - p.at[0], o.at[1] - p.at[1], o.width - p.width, o.height - p.height, o.sill - p.sill];
        if (
          d.every(function (v) {
            return Math.abs(v) <= reach;
          })
        ) {
          used[m] = true;
          return true;
        }
      }
      return false;
    });
  });
}

// a faced wall spanning this share of its storey's extent is a building
// elevation (A200 to A202), not a court's or a terrace's view (A203, A204)
var BUILDING_VIEW = 0.75;

/**
 * An elevation's grid read by its lines' NAMES (typed as the plan's: 1.7, B.6),
 * so the elevation needs only the lines it shows; at least two. null when
 * fewer than two of its vertical lines carry a plan name.
 * - `wall` (the host polygon, optional): on a sheet of several views, which
 *   repeat names (A204's B.6 to D twice), only the lines of ITS view are read:
 *   those within VIEW_REACH of its outline and nearer it than any other faced
 *   wall on the sheet.
 * - Every drawn line is traced, so one may disagree with the plan (Christin's E,
 *   253 mm from D in plan, 876 on A204): when the lines fit but for ONE, and at
 *   least three are left, that one is left out and named in `left`
 *   ({ name, off } metres), for the caller to say.
 */
var VIEW_REACH = 2; // metres

export function namedAnchor(page, upm, famM, famNames, forward, wall) {
  var g = page.grid;
  if (!g || !g.lines) return null;
  var mine = wall ? viewOf(page, upm, wall) : null;
  var pairs = [];
  g.lines.forEach(function (l) {
    if (l.fam !== "num" || l.dir || !l.name) return;
    if (mine && !mine(l.pos)) return;
    var k = famNames.indexOf(l.name);
    if (k >= 0) pairs.push([l.pos, famM[k], l.name]);
  });
  if (pairs.length < 2) return null;
  function fit(sign, ps) {
    var origin = 0;
    ps.forEach(function (p) {
      origin += p[1] - (sign * p[0]) / upm;
    });
    origin /= ps.length;
    var worst = 0;
    ps.forEach(function (p) {
      worst = Math.max(worst, Math.abs(origin + (sign * p[0]) / upm - p[1]));
    });
    return { worst: worst, origin: origin, sign: sign };
  }
  function both(ps) {
    var a = fit(forward ? 1 : -1, ps);
    var b = fit(forward ? -1 : 1, ps);
    var use = a.worst <= b.worst ? a : b;
    use.flipped = use === b;
    return use;
  }
  var use = both(pairs);
  var left = null;
  if (use.worst > INCH && pairs.length >= 4) {
    var fits = [];
    pairs.forEach(function (p, i) {
      var rest = pairs.slice(0, i).concat(pairs.slice(i + 1));
      var u = both(rest);
      if (u.worst <= INCH) fits.push({ use: u, p: p });
    });
    if (fits.length === 1) {
      use = fits[0].use;
      var p = fits[0].p;
      left = { name: p[2], off: use.origin + (use.sign * p[0]) / upm - p[1] };
    }
  }
  if (use.worst > INCH) return { refused: "its named grid lines are spaced unlike the plan's" };
  return {
    flipped: use.flipped,
    left: left,
    at: function (x) {
      return use.origin + (use.sign * x) / upm;
    },
    // the inverse: a frame position (m) to the page's x (Take Off draws the plan's faces on the elevation)
    page: function (v) {
      return (v - use.origin) * use.sign * upm;
    }
  };
}

/**
 * A view on an elevation: a traced host (`wall_exterior`, or an area left untagged on an elevation), or a view frame
 * (`elevation_view`, docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 1c): a rectangle drawn loosely round one view,
 * saying its facing, its exterior walls' Preset and which openings and grid lines are its own. A host is the wall as
 * the elevation draws it; a frame is not the wall at all: the plan's faces are, up to the view's level lines.
 */
export function isView(p, page) {
  return (
    p.component === "elevation_view" ||
    p.component === "wall_exterior" ||
    (!p.component && page.classification === "elevation")
  );
}

/** Whether a vertical line at page x belongs to the view of `wall` (see namedAnchor). */
function viewOf(page, upm, wall) {
  var reach = VIEW_REACH * upm;
  var span = function (p) {
    var b = bbox(p.vertices);
    return [b.minx, b.maxx];
  };
  var gap = function (s, x) {
    return x < s[0] ? s[0] - x : x > s[1] ? x - s[1] : 0;
  };
  var own = span(wall);
  var others = (page.polygons || [])
    .filter(function (p) {
      return (
        p !== wall &&
        p.facing &&
        (p.component === "wall_exterior" || p.component === "elevation_view") &&
        p.vertices &&
        p.vertices.length >= 3
      );
    })
    .map(span);
  return function (x) {
    var d = gap(own, x);
    return (
      d <= reach &&
      others.every(function (s) {
        return gap(s, x) >= d;
      })
    );
  };
}

/** The [assemblies] table spliced in at asmAt, the largest snap and the warnings filled in. */
function finishText(out, asmAt, asmRows, warnings, largest, qu, gridLargest) {
  // the assemblies table, now every name is known
  var asmLines = ["[assemblies]"];
  asmRows.forEach(function (r) {
    var id = r[1];
    var note = r[2];
    if (id === "?window" || id === "?door") {
      var d = DEFAULT_PRODUCTS[r[0]];
      id = d.id;
      note = d.note;
    }
    asmLines.push(r[0] + " = { id = " + q(id) + ", note = " + q(note) + " }");
  });
  out.splice.apply(out, [asmAt, 0].concat(asmLines));

  var text = out.join("\n") + "\n";
  text = text.replace(
    "{LARGEST}",
    sayFine(largest.snap, qu) +
      (largest.what ? " (" + largest.what + ")" : "") +
      "; the grid's, " +
      sayFine(gridLargest.snap, qu) +
      (gridLargest.what ? " (" + gridLargest.what + ")" : "") +
      (gridLargest.snap > 0.4 * qu.m ? ": near half the quantum, check the scale" : "")
  );
  text = text.replace(
    "{WARNINGS}\n",
    warnings.length
      ? warnings
          .map(function (s) {
            return "# ⚠ " + s;
          })
          .join("\n") + "\n"
      : ""
  );
  return text;
}

/**
 * Take Off's Storeys block (Andy 2026-12-08: ABCD's Settings > Project), read
 * from the project's params: counts, and lengths in metres (Floor-to-floor is
 * the Wall Height).
 */
export function storeyFields(params) {
  // Above Grade Storeys counts the roof's level, as ABCD's does (Andy
  // 2026-12-08): 8 storeys under a roof are 9; `storeys` is the count built.
  params = params || {};
  function num(v) {
    var n = Number(v);
    return v === null || v === undefined || v === "" || !isFinite(n) ? null : n;
  }
  return {
    groundFloor: num(params.param_ground_floor),
    above: Math.max(0, Math.round(num(params.param_storeys_above) || 0)),
    below: Math.max(0, Math.round(num(params.param_storeys_below) || 0)),
    asl: num(params.param_datum_asl_m),
    f2f: num(params.param_wall_height_m),
    groundLevel: num(params.param_ground_level_m),
    grade: params.param_average_grade_on ? num(params.param_average_grade_m) : null,
    atypical: params.param_atypical && typeof params.param_atypical === "object" ? params.param_atypical : {},
    storeys: function () {
      return this.above > 0 ? this.above - 1 + this.below : 0;
    }
  };
}

/**
 * [building]'s keys from the Storeys block that ABCD's project settings take
 * and the description had no word for (agreed with the ABCD reader,
 * 2026-12-08): the ground storey's number, the datum above sea level, the
 * average grade below the ground storey's finished floor (positive down).
 */
function storeyKeys(w, params, say, units) {
  var f = storeyFields(params);
  if (units) w("units = " + q(units) + "   # display only: every length here is whole mm");
  if (f.groundFloor === 0 || f.groundFloor === 1)
    w("ground_floor = " + f.groundFloor + "   # the ground storey's number");
  if (f.asl !== null) w("datum_asl = " + q(say(f.asl, "the datum above sea level")) + "   # Level 0 above sea level");
  if (f.grade !== null)
    w("average_grade = " + q(say(f.grade, "the average grade")) + "   # below the ground storey's floor, down");
}

/**
 * The storeys the Storeys block makes, when no floor is traced: Below Grade
 * under the ground storey, Above Grade from it up, each Floor-to-floor high
 * unless it is atypical; the ground storey at Ground Level. Levels and heights
 * on the quantum, each height the next level less its own. → { rows, groundAt,
 * storeyN } (rows: [{ num, levelN, heightN }]) or null.
 */
function blockStoreys(params, snapN, warn) {
  var f = storeyFields(params);
  if (!f.above && !f.below) return null;
  if (f.above < 2) {
    warn(
      "Above Grade Storeys counts the ground storey and the roof's level, as ABCD does, so at least 2: the storeys are not written"
    );
    return null;
  }
  var n = f.storeys();
  if (!(f.f2f > 0)) {
    warn("the Storeys block's storeys need a Floor-to-floor: not written");
    return null;
  }
  var gf = f.groundFloor === 1 ? 1 : 0;
  var rows = [];
  for (var j = 0; j < n; j++) {
    var number = j - f.below + gf;
    var h = f.atypical[String(number)] > 0 ? Number(f.atypical[String(number)]) : f.f2f;
    rows.push({ num: number, heightN: snapN(h, "storey " + number + "'s height"), atypical: h !== f.f2f });
  }
  Object.keys(f.atypical).forEach(function (k) {
    var kn = Number(k);
    if (kn < rows[0].num || kn > rows[n - 1].num) warn("atypical floor " + k + " is not one of the storeys: left out");
  });
  rows[f.below].levelN = snapN(f.groundLevel || 0, "the ground level");
  for (j = f.below + 1; j < n; j++) rows[j].levelN = rows[j - 1].levelN + rows[j - 1].heightN;
  for (j = f.below - 1; j >= 0; j--) rows[j].levelN = rows[j + 1].levelN - rows[j].heightN;
  return { rows: rows, groundAt: f.below, storeyN: snapN(f.f2f, "the storey height") };
}

/**
 * No floors traced yet: the description is the grid alone, [building] and
 * [grid] (Andy 2026-12-08: the grid's one way to ABCD, areas or not).
 */
function gridAlone(project, opts, c) {
  var out = [];
  var w = function (s) {
    out.push(s);
  };
  var qu = c.qu;
  var name = (opts.fileName || project.fileName || "building").replace(/\.pdf$/i, "");
  var st = blockStoreys(c.params, c.snapN, c.warn);
  w(
    "# " +
      name +
      ": the building's DESCRIPTION (ABCD G1), traced in Take Off, Eh!: the grid" +
      (st ? " and the Storeys block's storeys" : " alone") +
      ", no floors traced yet."
  );
  w("# Every traced length is on the " + qu.label + " quantum; the largest snap is {LARGEST}.");
  w("{WARNINGS}");
  w("");
  var f = storeyFields(c.params);
  w("[building]");
  w("name = " + q(name));
  w("quantum = " + q(qu.label));
  if (st) {
    w("storey_height = " + q(sayQ(st.storeyN, qu)) + "   # the Storeys block's Floor-to-floor");
    w("datum = " + q(sayQ(st.rows[st.groundAt].levelN, qu)) + "   # z = 0: the ground storey's level");
  } else if (f.f2f > 0) {
    w("storey_height = " + q(c.say(f.f2f, "the storey height")) + "   # the Storeys block's Floor-to-floor");
  }
  storeyKeys(w, c.params, c.say, c.units);
  w("");
  writeGrid(w, c);
  if (st) {
    w("");
    w("# ── the storeys, bottom up, from the Storeys block (no floors traced yet) ──");
    st.rows.forEach(function (r) {
      w("[[storeys]]");
      w("level = " + q(sayQ(r.levelN, qu)) + "   # storey " + r.num + (r.atypical ? ", atypical" : ""));
      w("height = " + q(sayQ(r.heightN, qu)));
    });
  }
  var largest = c.largest();
  var text = finishText(out, out.length, [], c.warnings, largest, qu, c.gridLargest).replace("[assemblies]\n", "");
  return {
    text: text,
    warnings: c.warnings,
    largest: largest,
    gridLargest: c.gridLargest,
    quantum: qu,
    refused: null,
    plans: 0,
    storeys: st ? st.rows.length : 0,
    gridAlone: true
  };
}

/** The [grid] table: line positions from 1/A, and the angled lines. */
function writeGrid(w, c) {
  var qu = c.qu;
  var F = c.F;
  var gridPage = c.gridPage;
  var alongN = c.alongN;
  var acrossN = c.acrossN;
  var say = c.say;
  var warn = c.warn;
  w("[grid]");
  w(
    "along  = [" +
      alongN
        .map(function (n) {
          return q(sayQ(n, qu));
        })
        .join(", ") +
      "]   # lines " +
      F.alongNames[0] +
      ".." +
      F.alongNames[alongN.length - 1] +
      ", from page " +
      gridPage.pageNum
  );
  w(
    "across = [" +
      acrossN
        .map(function (n) {
          return q(sayQ(n, qu));
        })
        .join(", ") +
      "]   # lines " +
      F.acrossNames[0] +
      ".." +
      F.acrossNames[acrossN.length - 1]
  );
  // a line named as the sheet names it (B.6): the family's names, in order
  namesLines(
    F.alongNames.map(function (n) {
      return { name: n };
    }),
    F.acrossNames.map(function (n) {
      return { name: n };
    })
  ).forEach(w);
  F.angled.forEach(function (l, i) {
    var nm = l.name || "S" + (i + 1);
    if (!l.pick || l.pick.length < 2) {
      warn("angled grid line " + nm + " has no traced points: not written");
      return;
    }
    var a = F.toFrame(l.pick[0]);
    var b = F.toFrame(l.pick[1]);
    // said from its lower point, up the sheet, whichever end was picked first
    if (b.y < a.y || (b.y === a.y && b.x < a.x)) {
      var t = a;
      a = b;
      b = t;
    }
    w("");
    w("[[grid.angled]]");
    w("name = " + q(nm));
    // a coordinate on a square line is said by the line's name (ABCD reads "E", "B.6")
    var at = function (v, ns, names) {
      var n = Math.round(v / qu.m);
      var i = ns.indexOf(n);
      return i >= 0 && names[i] ? names[i] : say(v, "angled " + nm);
    };
    w("through = [" + q(at(a.x, alongN, F.alongNames)) + ", " + q(at(a.y, acrossN, F.acrossNames)) + "]");
    w("direction = [" + q(say(b.x - a.x, "angled direction")) + ", " + q(say(b.y - a.y, "angled direction")) + "]");
  });
}

export function rowDesignation(j) {
  var letter = LETTERS[j % 26];
  return new Array(Math.floor(j / 26) + 2).join(letter);
}

/**
 * A wall sheet's own grid as a ruler (Andy 2026-12-04: read from "the gridline
 * intersection lower left, whether that be 1/A or 6/F"). The sheet's square
 * vertical lines, left to right, are the face's grid lines in plan order or
 * reversed, whatever the sheet named them. Which: the view's reading
 * (`forward`: the face's low end on the sheet's left), confirmed by the
 * spacings; the other order only when only it fits.
 * → { at(x) } (a sheet x → the plan coordinate), null without a grid, or
 * { refused } when the lines cannot be the face's; `flipped` when the
 * spacings overruled the view.
 */
export function sheetAnchor(page, upm, family, forward) {
  var g = page.grid;
  if (!g || !g.lines) return null;
  var xs = g.lines
    .filter(function (l) {
      return l.fam === "num" && !l.dir;
    })
    .map(function (l) {
      return l.pos;
    })
    .sort(function (a, b) {
      return a - b;
    });
  if (!xs.length) return null;
  if (xs.length !== family.length)
    return { refused: "its sheet's grid has " + xs.length + " vertical lines and the plan's family " + family.length };
  if (xs.length === 1) return { refused: "one grid line gives no direction" };
  function fit(fwd) {
    var fam = fwd ? family : family.slice().reverse();
    var sign = fwd ? 1 : -1;
    var origin = 0;
    xs.forEach(function (x, k) {
      origin += fam[k] - (sign * x) / upm;
    });
    origin /= xs.length;
    var worst = 0;
    xs.forEach(function (x, k) {
      worst = Math.max(worst, Math.abs(origin + (sign * x) / upm - fam[k]));
    });
    return { worst: worst, origin: origin, sign: sign };
  }
  var a = fit(forward);
  var b = fit(!forward);
  var use = a.worst <= INCH ? a : b.worst <= INCH ? b : null;
  if (!use) return { refused: "its sheet's grid lines are spaced unlike the plan's" };
  return {
    flipped: use === b,
    at: function (x) {
      return use.origin + (use.sign * x) / upm;
    },
    page: function (v) {
      return (v - use.origin) * use.sign * upm;
    }
  };
}

/** A sheet's grid frame: x right, y up the page, from its lowest-left square lines (null without them or a scale). */
export function frameOf(page) {
  var g = page.grid;
  var upm = page.calibration && page.calibration.pdfUnitsPerMetre;
  if (!upm) return null;
  var sq = g.lines.filter(function (l) {
    return !l.dir;
  });
  var nums = sq.filter(function (l) {
    return l.fam === "num";
  });
  var lets = sq.filter(function (l) {
    return l.fam === "let";
  });
  if (!nums.length || !lets.length) return null;
  // The frame is the PAGE's, x to its right and y up it, from the lowest-left
  // square lines, whatever the 1/A corner: the corner says the NAMES (which
  // `along_names` / `across_names` carry), never the geometry. Read from the
  // corner, a 1/A at the top left or bottom right mirrored the building
  // (Christin: A at the north, 1 at the west).
  nums.sort(function (a, b) {
    return a.pos - b.pos;
  });
  lets.sort(function (a, b) {
    return b.pos - a.pos; // page y grows down: the lowest line first
  });
  var sx = 1;
  var sy = -1;
  var ox = nums[0].pos;
  var oy = lets[0].pos;
  return {
    page: page,
    upm: upm,
    sx: sx,
    sy: sy,
    ox: ox,
    oy: oy,
    along: nums.map(function (l) {
      return ((l.pos - ox) * sx) / upm;
    }),
    across: lets.map(function (l) {
      return ((l.pos - oy) * sy) / upm;
    }),
    // the names as the grid tool gave them (a line named as the sheet names
    // it, B.6, keeps it); a grid saved without names: by position
    alongNames: nums.map(function (l, i) {
      return l.name || String(i + 1);
    }),
    acrossNames: lets.map(function (l, i) {
      return l.name || rowDesignation(i);
    }),
    angled: g.lines.filter(function (l) {
      return l.dir;
    }),
    toFrame: function (p) {
      return { x: ((p.x - ox) * sx) / upm, y: ((p.y - oy) * sy) / upm };
    }
  };
}
