/**
 * TakeOffEh — the trace as a BUILDING DESCRIPTION (ABCD G1 TOML)
 *
 * ABCD's `artex-osx/tools/building_gen.py` turns a description into a Becky
 * script; its header is the schema and `artex-osx/docs/becky/GREYSTONE.toml`
 * the worked example. This writes one from a Take Off project, the
 * project JSON's shape (ProjectStore.getProject(), or a saved JSON), with no DOM, so
 * the page's button and `npm run trace-to-description` share it.
 *
 * What the trace gives (2026-12-04):
 * - [grid]: the grid pulled on a floor sheet (js/grid-tool.mjs), its line
 *   positions on the quantum.
 * - [[storeys]]: the floor polygons, the ground slab first, then the floors
 *   in page order up to the top floor (js/shared/top-floor.mjs). Each one's
 *   Preset is its slab.
 * - [plans.*].ring: each floor polygon (the slab, the ring's inside face),
 *   its edges read onto the grid lines just outside them, corner by corner
 *   ("1/A"), counter-clockwise from the lowest-left.
 * - walls: each floor sheet's polylines tagged Wall — interior, drawn on
 *   centrelines (js/wall-snap.mjs), as runs of a kind per Wi assembly; an end
 *   on another run's centreline or a ring's grid line meets it (T or L).
 * - doors: each run's plan doors (js/door-plan.mjs), centre `at` on the
 *   run's axis, width and height as traced, the product's id, `swing` and
 *   `hinge` in the run's travel order.
 * - ring_openings: every window and door inside a faced exterior wall,
 *   on the face of that facing (north is up on the plan). Where the wall's
 *   sheet has its own grid, each opening is read on it, line k being the
 *   face's grid line k; else from the wall's edges, a SECTION seen from
 *   inside (mirrored against its elevation), an ELEVATION from outside. Its
 *   storey is read from its height above the wall's foot.
 *   Storeys whose ring and openings are the same share one plan.
 * - [roof]: the roof plan's assembly, Roof Pitch as rise:12, and its overhang
 *   past the outside faces.
 * - [foundation].walls: the foundation walls (Wg, facing ground) under a
 *   slab on grade, Frost Wall Depth deep, with the ground slab's foundation
 *   assembly (Andy 2026-12-04: frost walls are foundation walls, and ABCD
 *   models the soil). ⚠ building_gen.py has no word for it yet.
 *
 * Every length is snapped ONCE onto the quantum (1/8" or 1 mm), where it is
 * written, and the largest snap is reported. Nothing is guessed silently:
 * what the trace lacks is written as a ❓ comment and listed in `warnings`.
 */

import { DOOR_PRODUCTS, productOf } from "./door-plan.mjs";
import { namesLines } from "./grid-tool.mjs";

var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
var INCH = 0.0254;
var FLOORS = ["slab_foundation", "slab_above_grade"];
// an interior run without an assembly: the 2x4 partition, GWB both sides
var DEFAULT_PARTITION = "wi_2xgypsum_13_89_w_stud";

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

function median(a) {
  var s = a.slice().sort(function (p, q) {
    return p - q;
  });
  var m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function esc(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function q(s) {
  return '"' + esc(s) + '"';
}

/* ── lengths, on the quantum ──────────────────────────── */

function quantumOf(imperial) {
  return imperial ? { m: INCH / 8, label: '1/8"', imperial: true } : { m: 0.001, label: "1 mm", imperial: false };
}

/** n quanta, said: 16'-5", 29'-5 1/2", 4250mm, 0 (grid-tool.mjs's words). */
function sayQ(n, qu) {
  if (n === 0) return "0";
  var neg = n < 0;
  n = Math.abs(n);
  var s;
  if (!qu.imperial) {
    s = n + "mm";
  } else {
    var ft = Math.floor(n / 96);
    var rem = n - ft * 96;
    var inch = Math.floor(rem / 8);
    var frac = rem - inch * 8;
    var f = "";
    if (frac) {
      var num = frac;
      var den = 8;
      while (num % 2 === 0) {
        num /= 2;
        den /= 2;
      }
      f = " " + num + "/" + den;
    }
    s = ft + "'-" + inch + f + '"';
  }
  return neg ? "-" + s : s;
}

/** Exact millimetres (a library thickness), written as building_gen reads them. */
function sayMm(m) {
  return String(Number((m * 1000).toFixed(4))) + "mm";
}

/** A small length, finer than the quantum: 3/64", 1 21/32", or tenths of a mm. */
export function sayFine(m, qu) {
  if (!qu.imperial) return (m * 1000).toFixed(2) + " mm";
  var n = Math.round((Math.abs(m) / INCH) * 64);
  if (!n) return m ? 'under 1/64"' : '0"';
  var whole = Math.floor(n / 64);
  var num = n - whole * 64;
  var den = 64;
  while (num && num % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  var frac = num ? num + "/" + den : "";
  return (whole ? whole + (frac ? " " + frac : "") : frac || "0") + '"';
}

/* ── the assembly library ─────────────────────────────── */

/** Total thickness and the inside face → core centre depth, from layers listed outside first. */
function layerDepths(a) {
  if (!a || !a.layers || !a.layers.length) return null;
  var t = 0;
  a.layers.forEach(function (l) {
    t += l.thickness_mm || 0;
  });
  var first = -1;
  var last = -1;
  a.layers.forEach(function (l, i) {
    if (l.role === "core") {
      if (first < 0) first = i;
      last = i;
    }
  });
  var drawn = null;
  if (first >= 0) {
    var after = 0;
    var core = 0;
    a.layers.forEach(function (l, i) {
      if (i > last) after += l.thickness_mm || 0;
      else if (i >= first) core += l.thickness_mm || 0;
    });
    drawn = (after + core / 2) / 1000;
  }
  return { t: t / 1000, drawn: drawn };
}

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
  var qu = quantumOf(imperial);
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
      var ext = p.component === "wall_exterior" || (!p.component && page.classification === "elevation");
      if (!ext || !p.vertices || p.vertices.length < 3) return;
      if (!p.facing) {
        warn((p.label || "a wall") + " on page " + page.pageNum + " has no facing: its openings are not written");
        return;
      }
      if (!upm) {
        warn((p.label || "a wall") + " on page " + page.pageNum + ": the page has no scale");
        return;
      }
      walls.push({ page: page, poly: p, upm: upm });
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
  var extDepth = extId ? layerDepths(lib[extId]) : null;
  if (extId && !lib[extId])
    warn("exterior assembly " + extId + " is not in the assembly library: its thickness is measured");

  /* ── the rings ── */
  // read each floor polygon onto the grid lines just outside its edges
  var storeys = [];
  var offsets = []; // every edge's measured inside face → grid line, metres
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
    if (!upm) {
      storeys.push({ floor: f, error: "its page has no scale" });
      return;
    }
    var frame = fr;
    var toF = function (p) {
      var g = frame.toFrame(p);
      // a borrowed frame is in the grid page's units: rescale for this page's
      return frame.upm === upm ? g : { x: (g.x * frame.upm) / upm, y: (g.y * frame.upm) / upm };
    };
    f.toF = toF;
    var pts = f.poly.vertices.map(toF);
    var r = ringOf(pts, alongM, acrossM, qu, F.alongNames, F.acrossNames);
    if (r.error) {
      storeys.push({ floor: f, error: r.error, offGrid: true });
      return;
    }
    r.offsets.forEach(function (o) {
      offsets.push(o);
    });
    storeys.push({ floor: f, ring: r, toF: toF });
  });
  // A floor off the grid (skewed, sawtooth, notched), or two at one level:
  // the plans are said as ZONES, each floor its corners (building_gen's G2)
  var offRing = storeys.filter(function (s) {
    return s.offGrid;
  });
  if (offRing.length || sharedLevel) {
    return zonesDescription({
      project: project,
      opts: opts,
      params: params,
      pages: pages,
      floors: floors,
      byLevel: byLevel,
      why: offRing.length
        ? (offRing[0].floor.poly.label || "a floor") +
          " (" +
          (offRing[0].floor.page.sheetId || "page " + offRing[0].floor.page.pageNum) +
          "): " +
          offRing[0].error
        : "two floors share a level: one storey's two zones",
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
  var bad = storeys.filter(function (s) {
    return s.error;
  });
  if (bad.length)
    return {
      refused: (bad[0].floor.poly.label || "a floor") + " (page " + bad[0].floor.page.pageNum + "): " + bad[0].error
    };

  // the drawn line: the inside face to the core centre (the grid line)
  var drawn;
  var drawnSaid;
  var drawnSource;
  var measuredDrawn = median(offsets);
  if (extDepth && extDepth.drawn) {
    drawn = extDepth.drawn;
    drawnSaid = sayMm(drawn);
    drawnSource = "the exterior assembly's: its inside face to its core's centre";
  } else {
    drawn = snapN(measuredDrawn, "the drawn line") * qu.m;
    drawnSaid = sayQ(Math.round(drawn / qu.m), qu);
    drawnSource = "❓ MEASURED on the floor plans (median of the ring's edges): pick the exterior assembly";
    warn("the exterior's drawn line is measured (" + drawnSaid + "): pick the exterior walls' assembly");
  }
  var spread = Math.max.apply(
    null,
    offsets.map(function (o) {
      return Math.abs(o - drawn);
    })
  );
  if (spread > INCH)
    warn(
      "a floor edge lies " +
        sayFine(spread, qu) +
        " off the drawn line from its grid line: the slab is written on the grid, the trace is not"
    );

  // the slab (the ring's inside face) per storey: building_gen's own rule
  storeys.forEach(function (s) {
    s.slab = slabOf(s.ring.corners, alongM, acrossM, drawn);
    s.faces = s.slab.map(function (p0, i) {
      var p1 = s.slab[(i + 1) % s.slab.length];
      var ax = p0.y === p1.y ? 0 : 1; // 0: the face runs along x
      var dx = p1.x - p0.x;
      var dy = p1.y - p0.y;
      // outward of a counter-clockwise travel: (dy, -dx); to the page (y down)
      var px = dy * F.sx;
      var py = -dx * F.sy;
      var facing = Math.abs(py) > Math.abs(px) ? (py < 0 ? "North" : "South") : px > 0 ? "East" : "West";
      return {
        i: i,
        p0: p0,
        p1: p1,
        ax: ax,
        len: Math.abs(ax === 0 ? dx : dy),
        u: (ax === 0 ? dx : dy) > 0 ? 1 : -1,
        facing: facing
      };
    });
  });

  /* ── the interior runs: each floor sheet's polylines tagged Wall — interior ── */
  // Drawn on centrelines (js/wall-snap.mjs); each kind is an assembly (Wi), its
  // thickness the library row's. An end drawn on another run's centreline or a
  // ring's grid line is a T or an L (building_gen.py's junction rule).
  var kinds = []; // { name, id, t, use, missing }
  function kindFor(id) {
    var k = kinds.filter(function (x) {
      return x.id === (id || null);
    })[0];
    if (k) return k;
    var a = id ? lib[id] : null;
    var dflt = !id ? lib[DEFAULT_PARTITION] : null;
    var row = a || dflt;
    var use = row && /demising|party/i.test(row.name) ? "demising" : "partition";
    var base = use;
    var n = 2;
    while (
      kinds.some(function (x) {
        return x.name === base;
      })
    )
      base = use + "_" + n++;
    var d = row ? layerDepths(row) : null;
    k = { name: base, id: id || null, t: d ? d.t : null, use: use, row: row, dflt: !id };
    kinds.push(k);
    if (!id) warn("interior runs without an assembly take " + (dflt ? dflt.name : "a 2x4 partition") + ": pick theirs");
    else if (!a) warn("interior assembly " + id + " is not in the assembly library: its thickness is unknown");
    return k;
  }
  storeys.forEach(function (s, k) {
    s.walls = [];
    var n = 0;
    (s.floor.page.polygons || []).forEach(function (p) {
      if (p.type !== "polyline" || p.component !== "wall_interior" || p.closed === false) return;
      if (!p.vertices || p.vertices.length < 2) return;
      var what = (p.label || "a run") + " (page " + s.floor.page.pageNum + ")";
      var pts = [];
      p.vertices.forEach(function (v) {
        var g = s.toF(v);
        var q = [snapN(g.x, what), snapN(g.y, what)];
        var l = pts[pts.length - 1];
        if (!l || l[0] !== q[0] || l[1] !== q[1]) pts.push(q);
      });
      // a corner on a straight line is no corner
      for (var i = pts.length - 2; i > 0; i--) {
        var a = pts[i - 1];
        var b = pts[i];
        var c = pts[i + 1];
        if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) pts.splice(i, 1);
      }
      if (pts.length < 2) {
        warn(what + " has no length: not written");
        return;
      }
      for (i = 0; i + 1 < pts.length; i++) {
        if (pts[i][0] !== pts[i + 1][0] && pts[i][1] !== pts[i + 1][1]) {
          warn(what + " runs at an angle: not written (draw it with Ortho on)");
          return;
        }
      }
      n++;
      s.walls.push({
        name: "w" + n,
        id: p.id,
        kind: kindFor(p.assembly_preset),
        pts: pts,
        note: p.label || "run " + n
      });
    });
    if (k > 0 && !s.walls.length && storeys[0].walls && storeys[0].walls.length)
      warn((s.floor.page.sheetId || "page " + s.floor.page.pageNum) + " has no interior runs");
  });

  /* ── the doors in the interior runs: each floor sheet's plan doors ── */
  // js/door-plan.mjs: vertices [hinge, strike] on the run's centreline, and
  // door.toward the side the leaf swings to. A row says swing and hinge in the
  // run's travel order (the desktop's names, 12-04): swing 0 = the run's right
  // (the side its thickness does not grow to), 1 = its left; hinge "start" |
  // "end" = the hinged jamb. `face` would be the segment of a bent run.
  var reachQ = Math.round(INCH / qu.m); // a door's node within an inch of the line is on it
  storeys.forEach(function (s) {
    s.doors = [];
    var byId = {};
    s.walls.forEach(function (x, i) {
      byId[x.id] = { run: x, i: i };
    });
    (s.floor.page.polygons || []).forEach(function (p) {
      if (p.type !== "plan_door" || !p.door || !p.vertices || p.vertices.length !== 2) return;
      var what = (p.label || "a door") + " (page " + s.floor.page.pageNum + ")";
      var host = byId[p.door.host];
      if (!host) {
        warn(what + ": its run is not an interior wall on this floor: not written");
        return;
      }
      var x = host.run;
      var H = s.toF(p.vertices[0]);
      var S = s.toF(p.vertices[1]);
      var h = [snapN(H.x, what), snapN(H.y, what)];
      var st = [snapN(S.x, what), snapN(S.y, what)];
      var seg = -1;
      var ax = 0;
      for (var i = 0; i + 1 < x.pts.length && seg < 0; i++) {
        var a = x.pts[i];
        var b = x.pts[i + 1];
        var mv = a[1] === b[1] ? 0 : 1; // the axis the segment runs along
        var fx = 1 - mv;
        var mid = (h[mv] + st[mv]) / 2;
        if (
          Math.abs(h[fx] - a[fx]) <= reachQ &&
          Math.abs(st[fx] - a[fx]) <= reachQ &&
          mid >= Math.min(a[mv], b[mv]) &&
          mid <= Math.max(a[mv], b[mv])
        ) {
          seg = i;
          ax = mv;
        }
      }
      if (seg < 0) {
        warn(what + " is not on its run's centreline (" + x.note + "): not written");
        return;
      }
      var a0 = x.pts[seg];
      var b0 = x.pts[seg + 1];
      var width = Math.abs(st[ax] - h[ax]);
      if (!width) {
        warn(what + " has no width: not written");
        return;
      }
      var twice = h[ax] + st[ax];
      if (twice % 2) warn(what + ": its centre falls between two quanta (an odd width): `at` is half a quantum short");
      var at = Math.floor(twice / 2);
      if (Math.min(h[ax], st[ax]) < Math.min(a0[ax], b0[ax]) || Math.max(h[ax], st[ax]) > Math.max(a0[ax], b0[ax]))
        warn(what + " runs past the end of its run (" + x.note + ")");
      var t = b0[ax] > a0[ax] ? 1 : -1; // the run's travel along the axis
      // the swing side, in the description's frame (y up): toward, through the page's frame
      var tw = p.door.toward || { x: 0, y: 0 };
      var P0 = s.toF(p.vertices[0]);
      var P1 = s.toF({ x: p.vertices[0].x + tw.x, y: p.vertices[0].y + tw.y });
      var tf = [P1.x - P0.x, P1.y - P0.y];
      var right = ax === 0 ? [0, -t] : [t, 0]; // the right of +x is -y, of +y is +x
      var prod = productOf(p.door.product) || DOOR_PRODUCTS[0];
      if (p.door.product && !productOf(p.door.product))
        warn(what + ": product " + p.door.product + " is not one of the standard doors: " + prod.id + " written");
      var hm = p.door.height_m != null ? p.door.height_m : prod.height_m;
      s.doors.push({
        wall: x.name,
        wi: host.i,
        seg: seg,
        bent: x.pts.length > 2,
        at: at,
        width: width,
        height: snapN(hm, what + " height"),
        product: prod,
        swing: tf[0] * right[0] + tf[1] * right[1] > 0 ? 0 : 1,
        hinge: (h[ax] - st[ax]) * t < 0 ? "start" : "end",
        note: p.label || "door"
      });
    });
    s.doors.sort(function (a, b) {
      return a.wi - b.wi || a.at - b.at;
    });
  });

  /* ── storey height ── */
  // Floor-to-floor, or the levels: never an elevation's wall (Andy
  // 2026-12-08: the plan and the storey's height build the ring; an elevation
  // places openings; "fallbacks quietly mask error")
  var nStoreys = storeys.length;
  var storeyH;
  var storeyHow;
  if (params.param_wall_height_m > 0) {
    storeyH = snapN(params.param_wall_height_m, "the storey height") * qu.m;
    storeyHow = "Take Off's Floor-to-floor";
  } else if (!byLevel) {
    return { refused: "Set Floor-to-floor (the storey height), or give the floors their levels" };
  }
  // levels: each storey its own height, the storey height the most common
  var levelN = null;
  var heightN = null;
  var heightHow = null;
  if (byLevel) {
    var lh = levelHeights(
      storeys.map(function (s) {
        return s.floor.level;
      }),
      roofLevelOf(pages),
      params.param_wall_height_m,
      warn
    );
    if (lh.error) return { refused: lh.error };
    levelN = storeys.map(function (s, k) {
      return snapN(s.floor.level, "level " + (k + 1));
    });
    heightN = lh.heights.map(function (h, k) {
      return snapN(h, "storey " + (k + 1) + "'s height");
    });
    heightHow = lh.how;
    storeyH = modeOf(heightN) * qu.m;
    storeyHow = "the most common; each storey says its own height";
    if (
      heightN.some(function (h) {
        return h !== heightN[0];
      }) &&
      walls.length
    )
      warn("the storeys differ in height: openings are placed by the storey height, not yet by level");
  }

  /* ── the openings, per storey ── */
  var extT = extDepth ? extDepth.t : null;
  var measuredT = [];
  var perStorey = storeys.map(function () {
    return [];
  });
  var hosted = {};
  var anchored = []; // walls whose openings are read on their own sheet's grid
  var offLength = {}; // walls already warned off their face's length
  var offGrid = {}; // walls already warned off their sheet's grid
  walls.forEach(function (w) {
    var b = bbox(w.poly.vertices);
    var len = (b.maxx - b.minx) / w.upm;
    var fromInside = w.page.classification === "section";
    // a grid pulled on the wall's own sheet anchors its openings (Andy 2026-12-04: "the same
    // interior corner method ... or the same grid"): no mirroring rule, no wall edge
    var family = w.poly.facing === "East" || w.poly.facing === "West" ? acrossM : alongM;
    // the view's reading: from outside, south and east run low to high left to right; from inside, reversed
    var lowLeft = (w.poly.facing === "South" || w.poly.facing === "East") !== fromInside;
    var anchor = sheetAnchor(w.page, w.upm, family, lowLeft);
    if (anchor && anchor.flipped)
      warn(
        (w.poly.label || "a wall") +
          " (page " +
          w.page.pageNum +
          "): its grid reads the other way from " +
          (fromInside ? "a section seen from inside" : "an elevation seen from outside") +
          "; the spacings decided"
      );
    if (anchor && anchor.refused) {
      warn((w.poly.label || "a wall") + " (page " + w.page.pageNum + "): " + anchor.refused + "; read from its edges");
      anchor = null;
    }
    if (anchor) anchored.push(w.poly.label || "a wall");
    // the face of this facing on the lowest storey (rings that differ are matched per storey below)
    var openings = (w.page.polygons || []).filter(function (o) {
      return (o.type === "window" || o.type === "door") && o.vertices && o.vertices.length >= 3;
    });
    openings.forEach(function (o) {
      if (hosted[o.id + "@" + w.page.pageNum]) return;
      if (!inside(centroid(o.vertices), w.poly.vertices)) return;
      hosted[o.id + "@" + w.page.pageNum] = true;
      var ob = bbox(o.vertices);
      var z0 = (b.maxy - ob.maxy) / w.upm;
      var h = (ob.maxy - ob.miny) / w.upm;
      var k = Math.floor((z0 + qu.m) / storeyH);
      if (k >= nStoreys) {
        warn((o.label || o.type) + " on page " + w.page.pageNum + " is above the top storey: not written");
        return;
      }
      var st = storeys[k];
      var cands = st.faces.filter(function (f) {
        return f.facing === w.poly.facing;
      });
      if (!cands.length) {
        warn((o.label || o.type) + ": the ring has no " + w.poly.facing + " face on storey " + (k + 1));
        return;
      }
      // more than one face of a facing: the one whose length the wall matches
      var face = cands.sort(function (a, c) {
        return Math.abs(a.len - len) - Math.abs(c.len - len);
      })[0];
      var s0;
      var s1;
      if (fromInside) {
        // seen from inside: the face's first corner is on the sheet's right
        s0 = (b.maxx - ob.maxx) / w.upm;
        s1 = (b.maxx - ob.minx) / w.upm;
        if (Math.abs(len - face.len) > INCH && !offLength[w.page.pageNum + "/" + w.poly.id]) {
          offLength[w.page.pageNum + "/" + w.poly.id] = true;
          warn(
            w.poly.label +
              " (page " +
              w.page.pageNum +
              ") is " +
              sayFine(Math.abs(len - face.len), qu) +
              " off its face's inside length"
          );
        }
      } else {
        // seen from outside: the first corner on the left, past it the corner's
        // own thickness (the perpendicular wall's)
        var over = (len - face.len) / 2;
        measuredT.push(over);
        var t = extT !== null ? extT : over;
        s0 = (ob.minx - b.minx) / w.upm - t;
        s1 = (ob.maxx - b.minx) / w.upm - t;
      }
      var a0 = face.p0[face.ax === 0 ? "x" : "y"];
      var lo = Math.min(a0 + face.u * s0, a0 + face.u * s1);
      var what = (o.label || o.type) + " (page " + w.page.pageNum + ")";
      if (anchor) {
        var ca = anchor.at(ob.minx);
        var cb = anchor.at(ob.maxx);
        var glo = Math.min(ca, cb);
        if (Math.abs(glo - lo) > INCH && !offGrid[w.page.pageNum + "/" + w.poly.id]) {
          offGrid[w.page.pageNum + "/" + w.poly.id] = true;
          warn(
            what +
              ": its wall's edges and its sheet's grid disagree by " +
              sayFine(Math.abs(glo - lo), qu) +
              "; the grid is used"
          );
        }
        lo = glo;
        s0 = 0;
        s1 = Math.abs(cb - ca);
      }
      perStorey[k].push({
        kind: o.type,
        face: face.i,
        from: snapN(lo, what),
        width: snapN(s1 - s0, what),
        height: snapN(h, what),
        sill: snapN(z0 - k * storeyH, what),
        note: o.label || o.type
      });
    });
  });
  if (!walls.length) warn("no faced exterior wall: no ring openings are written");

  /* ── plans: storeys whose ring and openings are the same share one ── */
  storeys.forEach(function (s, k) {
    perStorey[k].sort(function (a, b) {
      return a.face - b.face || a.from - b.from || a.sill - b.sill;
    });
    s.openings = perStorey[k];
    s.key = JSON.stringify([
      s.ring.names,
      s.walls.map(function (x) {
        return [x.kind.name, x.pts];
      }),
      s.doors.map(function (d) {
        return [d.wall, d.seg, d.at, d.width, d.height, d.product.id, d.swing, d.hinge];
      }),
      s.openings.map(function (o) {
        return [o.kind, o.face, o.from, o.width, o.height, o.sill];
      })
    ]);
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
    else if (k === nStoreys - 1) p.name = "top";
    else p.name = "level_" + k;
  });

  /* ── the slabs, the roof, the frost walls ── */
  storeys.forEach(function (s, k) {
    var id = s.floor.poly.assembly_preset;
    var base = s.floor.poly.component === "slab_foundation" ? "slab_ground" : "slab_upper";
    s.slabName = id
      ? asm(base, id)
      : asmNames["?" + base] ||
        (asmNames["?" + base] = missing(base, "the " + (k === 0 ? "ground" : "upper") + " slab"));
  });
  // a storey's walls stop under the next floor: the upper slab's thickness
  var upper = storeys[1] && storeys[1].floor.poly.assembly_preset;
  var upperD = upper ? layerDepths(lib[upper]) : null;
  var wallH = upperD ? storeyH - upperD.t : storeyH;

  var roofPoly = null;
  var roofPage = null;
  pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (!roofPoly && p.component === "roof_plan" && p.closed !== false && p.vertices && p.vertices.length >= 3) {
        roofPoly = p;
        roofPage = page;
      }
    });
  });

  var exteriorName = extId ? asm("exterior", extId) : missing("exterior", "the exterior walls");
  var thickness = extDepth ? extDepth.t : measuredT.length ? median(measuredT) : null;

  /* ── write ── */
  var out = [];
  var w = function (s) {
    out.push(s);
  };
  var name = (opts.fileName || project.fileName || "building").replace(/\.pdf$/i, "");
  var slug = name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "building";
  w("# " + name + ": the building's DESCRIPTION (ABCD G1), traced in Take Off, Eh!. Turn it into a Becky script with");
  w("#     python3 artex-osx/tools/building_gen.py <this file>");
  w("# Every traced length is on the " + qu.label + " quantum; the largest snap is " + "{LARGEST}" + ".");
  w(
    "# North is up on the plan sheets. " +
      (anchored.length
        ? "Openings on " + anchored.join(", ") + " are read on their sheet's own grid; the rest from the wall's edges"
        : "Openings are read from their wall's edges") +
      " (a wall section seen from inside, an elevation from outside)."
  );
  w("{WARNINGS}");
  w("");
  w("[building]");
  w("name = " + q(name));
  w("script = " + q(slug + ".becky"));
  w("quantum = " + q(qu.label));
  w("storey_height = " + q(sayQ(Math.round(storeyH / qu.m), qu)) + "   # " + storeyHow);
  var ringGround = levelN
    ? groundStorey(
        storeys.map(function (s) {
          return s.floor.poly.component;
        }),
        params.param_basement_height_m
      )
    : -1;
  var ringDatum = levelN ? levelN[ringGround < 0 ? 0 : ringGround] : 0;
  if (ringGround >= 0)
    w(
      "datum = " +
        q(sayQ(ringDatum, qu)) +
        "   # z = 0: the ground storey's level (" +
        (storeys[ringGround].floor.page.sheetId || "page " + storeys[ringGround].floor.page.pageNum) +
        "), the storeys under it on the ground's slab"
    );
  if (upperD) {
    w(
      "wall_height = " +
        q(
          Math.abs(wallH / qu.m - Math.round(wallH / qu.m)) < 1e-6 ? sayQ(Math.round(wallH / qu.m), qu) : sayMm(wallH)
        ) +
        "   # a storey's walls stop under the next floor: the storey less the upper slab (" +
        sayMm(upperD.t) +
        ")"
    );
  } else {
    w(
      "wall_height = " +
        q(sayQ(Math.round(storeyH / qu.m), qu)) +
        "   # ❓ the upper slab has no assembly: the storey height"
    );
  }
  w("top_wall_height = " + q(sayQ(Math.round(storeyH / qu.m), qu)) + "   # the top storey's walls carry the roof");
  storeyKeys(w, params, say);
  w('grid_extension = "10\'"');
  w("save_to = " + q("~/Documents/" + slug + ".art"));
  w("notes = '''");
  w(name + ", generated by Take Off, Eh! from its trace (" + (project.fileName || "the drawing") + ").");
  w("'''");
  w("");
  writeGrid(w, { qu: qu, F: F, gridPage: gridPage, alongN: alongN, acrossN: acrossN, say: say, warn: warn });
  w("");

  // assemblies: written after every name is known
  var asmAt = out.length;
  w("");
  w("[kinds.exterior]");
  w("assembly = " + q(exteriorName));
  if (thickness !== null) {
    w(
      "thickness = " +
        q(sayMm(thickness)) +
        (extDepth
          ? "   # the library row's, exactly"
          : "   # ❓ MEASURED on the elevations: pick the exterior assembly")
    );
  } else {
    w(
      "thickness = " +
        q(sayMm(drawn * 2)) +
        "   # ❓ unknown: no exterior assembly and no elevation; twice the drawn line"
    );
    warn("the exterior's thickness is unknown: pick the exterior walls' assembly");
  }
  w("drawn_line = " + q(drawnSaid) + "   # " + drawnSource);
  kinds.forEach(function (k) {
    var an = k.row
      ? asm(k.name, k.row.id, k.dflt ? "❓ default: no assembly picked in Take Off" : null)
      : missing(k.name, "the " + k.name + " runs");
    w("[kinds." + k.name + "]");
    w("assembly = " + q(an));
    w(
      "thickness = " +
        q(k.t !== null ? sayMm(k.t) : "122.65mm") +
        (k.t !== null ? "   # the library row's, exactly" : "   # ❓ unknown: a 2x4 partition's")
    );
    w("use = " + q(k.use) + (k.use === "demising" ? "   # mints a zone" : ""));
  });
  w("");

  w("# ── the storeys, bottom up ──");
  storeys.forEach(function (s, k) {
    w("[[storeys]]");
    w("plan = " + q(s.plan.name));
    w("slab = " + q(s.slabName));
    if (levelN) {
      w("level = " + q(sayQ(levelN[k], qu)) + "   # z " + sayQ(levelN[k] - ringDatum, qu));
      w("height = " + q(sayQ(heightN[k], qu)) + "   # " + heightHow[k]);
    }
    w("sheet = " + q(s.floor.page.sheetId || "page " + s.floor.page.pageNum));
  });
  w("");

  if (roofPoly) {
    var roofId = roofPoly.assembly_preset;
    var roofName = roofId ? asm("roof_asm", roofId) : missing("roof_asm", "the roof");
    var deg = params.param_roof_pitch_deg;
    w("[roof]");
    w('shape = "gable"   # ❓ Take Off does not trace the roof\'s shape');
    if (deg > 0) {
      var rise = Math.tan((deg * Math.PI) / 180) * 12;
      var r2 = Math.round(rise * 2) / 2;
      if (Math.abs(rise - r2) < 0.02) w("pitch = " + q(r2 + ":12") + "   # Roof Pitch " + deg + "°");
      else {
        w("pitch = " + q(Number(rise.toFixed(3)) + ":12") + "   # ❓ Roof Pitch " + deg + "° is no half-inch rise");
        warn("Roof Pitch " + deg + "° is no half-inch rise in 12");
      }
    } else {
      w('pitch = "4:12"   # ❓ Roof Pitch is not set');
      warn("Roof Pitch is not set");
    }
    w("assembly = " + q(roofName));
    var rupm = roofPage.calibration && roofPage.calibration.pdfUnitsPerMetre;
    var top = storeys[storeys.length - 1];
    if (rupm && thickness !== null) {
      var rb = bbox(roofPoly.vertices);
      var sb = { minx: Infinity, maxx: -Infinity, miny: Infinity, maxy: -Infinity };
      top.slab.forEach(function (p) {
        sb.minx = Math.min(sb.minx, p.x);
        sb.maxx = Math.max(sb.maxx, p.x);
        sb.miny = Math.min(sb.miny, p.y);
        sb.maxy = Math.max(sb.maxy, p.y);
      });
      var ox = ((rb.maxx - rb.minx) / rupm - (sb.maxx - sb.minx) - 2 * thickness) / 2;
      var oy = ((rb.maxy - rb.miny) / rupm - (sb.maxy - sb.miny) - 2 * thickness) / 2;
      if (Math.abs(ox - oy) > INCH)
        warn("the roof overhangs " + sayFine(ox, qu) + " and " + sayFine(oy, qu) + ": written as their mean");
      w("overhang = " + q(say((ox + oy) / 2, "the roof's overhang")) + "   # the roof plan past the outside faces");
      w("overhang_on = false");
    } else {
      w("# ❓ overhang: needs the roof page's scale and the exterior's thickness");
    }
    w("");
  }

  var slabGround = storeys[0].floor.poly.component === "slab_foundation" ? storeys[0].floor.poly : null;
  var frost = params.param_frost_wall_depth_m;
  var basement = params.param_basement_height_m;
  if (slabGround && frost > 0 && !(basement > 0)) {
    var fid = slabGround.foundation_preset;
    var fname = fid ? asm("foundation", fid) : missing("foundation", "the foundation walls");
    // the page's library rows say `cls`, a builder file's `class`
    var fcls = fid && lib[fid] ? lib[fid]["class"] || lib[fid].cls : null;
    if (fcls && fcls !== "Foundation")
      warn("the foundation walls' assembly " + fid + " is a " + fcls + " row, not a Foundation (Wg) row");
    var per = 0;
    storeys[0].slab.forEach(function (p, i, a) {
      var n = a[(i + 1) % a.length];
      per += Math.abs(n.x - p.x) + Math.abs(n.y - p.y);
    });
    w("# ── below grade: the FOUNDATION WALLS (Wg, walls facing ground; Andy 2026-12-04: frost walls are");
    w("#    foundation walls). Under the ground storey's ring, slab to footing; ABCD's HFT solver models the");
    w("#    soil. ⚠ building_gen.py has no word for them yet. ──");
    w("[foundation]");
    w(
      "walls = { depth = " +
        q(say(frost, "Frost Wall Depth")) +
        ", assembly = " +
        q(fname) +
        " }   # under the ring: " +
        (per / (imperial ? 0.3048 : 1)).toFixed(2) +
        (imperial ? " ft" : " m") +
        " of slab edge"
    );
    w("");
  } else if (slabGround && !(basement > 0)) {
    w("# ❓ no Frost Wall Depth: a slab on grade's frost walls are not written");
    w("");
  }

  plans.forEach(function (p) {
    var s = p.first;
    var used = p.storeys
      .map(function (k) {
        return storeys[k].floor.page.sheetId || "page " + storeys[k].floor.page.pageNum;
      })
      .join(", ");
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
        used +
        ") ═══"
    );
    w("[plans." + p.name + "]");
    w(
      "ring = [" +
        s.ring.names
          .map(function (n) {
            return q(n);
          })
          .join(", ") +
        "]"
    );
    // the plan's window: the commonest height and sill
    var wins = s.openings.filter(function (o) {
      return o.kind === "window";
    });
    var common = null;
    if (wins.length) {
      var count = {};
      wins.forEach(function (o) {
        var k = o.height + "/" + o.sill;
        count[k] = (count[k] || 0) + 1;
      });
      var best = Object.keys(count).sort(function (a, b) {
        return count[b] - count[a];
      })[0];
      common = { height: +best.split("/")[0], sill: +best.split("/")[1] };
      asm("window", "?window");
      w(
        "window = { height = " +
          q(sayQ(common.height, qu)) +
          ", sill = " +
          q(sayQ(common.sill, qu)) +
          ', product = "window" }'
      );
    }
    if (
      s.openings.some(function (o) {
        return o.kind === "door";
      })
    )
      asm("door", "?door");
    if (s.walls.length) {
      w("walls = [");
      s.walls.forEach(function (x) {
        var c = x.pts.map(function (p) {
          return [coordSaid(p[0], 0), coordSaid(p[1], 1)];
        });
        var geo;
        if (c.length === 2 && x.pts[0][0] === x.pts[1][0])
          geo = "x = " + q(c[0][0]) + ", y = [" + q(c[0][1]) + ", " + q(c[1][1]) + "]";
        else if (c.length === 2) geo = "y = " + q(c[0][1]) + ", x = [" + q(c[0][0]) + ", " + q(c[1][0]) + "]";
        else
          geo =
            "points = [" +
            c
              .map(function (p) {
                return "[" + q(p[0]) + ", " + q(p[1]) + "]";
              })
              .join(", ") +
            "]";
        w("  { name = " + q(x.name) + ", kind = " + q(x.kind.name) + ", " + geo + ", note = " + q(x.note) + " },");
      });
      w("]");
    }
    if (s.doors.length) {
      w("doors = [");
      s.doors.forEach(function (d) {
        var row =
          "{ wall = " +
          q(d.wall) +
          (d.bent ? ", face = " + d.seg : "") +
          ", at = " +
          q(sayQ(d.at, qu)) +
          ", width = " +
          q(sayQ(d.width, qu)) +
          ", height = " +
          q(sayQ(d.height, qu)) +
          ", product = " +
          q(asm(d.product.name, d.product.id, d.product.label)) +
          ", swing = " +
          d.swing +
          ", hinge = " +
          q(d.hinge) +
          ", note = " +
          q(d.note) +
          " }";
        if (d.bent) {
          // building_gen.py places doors on straight runs only (yet)
          warn(d.note + " is on a bent run (" + d.wall + "): written as a comment until ABCD takes doors there");
          w("  # " + row + ",");
        } else w("  " + row + ",");
      });
      w("]");
    }
    w("ring_openings = [");
    s.openings.forEach(function (o) {
      var parts = [];
      if (o.kind === "door") parts.push('kind = "door"');
      parts.push("face = " + o.face);
      parts.push("from = " + q(sayQ(o.from, qu)));
      parts.push("width = " + q(sayQ(o.width, qu)));
      var own = o.kind === "door" || !common || o.height !== common.height || o.sill !== common.sill;
      if (own) {
        parts.push("height = " + q(sayQ(o.height, qu)));
        if (o.sill) parts.push("sill = " + q(sayQ(o.sill, qu)));
      }
      if (o.kind === "door") parts.push('product = "door"');
      parts.push("note = " + q(o.note + " (" + s.faces[o.face].facing + ")"));
      w("  { " + parts.join(", ") + " },");
    });
    w("]");
    w("");
  });

  var text = finishText(out, asmAt, asmRows, warnings, largest, qu, gridLargest);
  return {
    text: text,
    warnings: warnings,
    largest: largest,
    gridLargest: gridLargest,
    quantum: qu,
    refused: null,
    plans: plans.length
  };
}

/* ── ZONES: floors off the grid (building_gen.py's G2 vocabulary) ── */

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
  var storeys = groups.map(function (g, k) {
    var zones = g.map(function (f, i) {
      // building_gen puts the storey's floor number (k + 1) for {floor}: 101, 201, …
      return {
        f: f,
        fl: read[f.poly.id],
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
  var nOpen = zoneOpenings(c, storeys, base, heightN, groundK < 0 ? 0 : groundK);
  storeys.forEach(function (s) {
    s.zones.forEach(function (z) {
      z.openings.sort(function (a, b) {
        return a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.sill - b.sill;
      });
    });
    s.geomKey = JSON.stringify(
      s.zones.map(function (z) {
        return [z.fl.pts, z.slab, z.f.poly.label || ""];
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

  // what the zones form does not write yet
  var later = {};
  var roofPoly = null;
  c.pages.forEach(function (page) {
    (page.polygons || []).forEach(function (p) {
      if (p.type === "polyline" && p.component === "wall_interior") later["the interior runs"] = true;
      if (p.type === "plan_door") later["the plan doors"] = true;
      if (p.component === "roof_plan" && !roofPoly) roofPoly = p;
    });
  });
  // the roof: flat on the top storey's rings (building_gen's `[roof]` on a ZONES
  // plan); a pitched one is not said in zones yet
  var pitch = params.param_roof_pitch_deg;
  if (roofPoly && pitch > 0) later["the roof (Roof Pitch " + pitch + "°: zones take a flat roof only, so far)"] = true;
  var flatRoof = roofPoly && !(pitch > 0);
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
  w("# " + name + ": the building's DESCRIPTION (ABCD G1), traced in Take Off, Eh!. Turn it into a Becky script with");
  w("#     python3 artex-osx/tools/building_gen.py <this file>");
  w("# Every traced length is on the " + qu.label + " quantum; the largest snap is {LARGEST}.");
  w("# The plans are said as ZONES (building_gen's G2): " + c.why + ".");
  w(
    "# Each zone's floor is its traced polygon, counter-clockwise: x to the right from line " +
      c.F.alongNames[0] +
      ", y up the sheet from line " +
      c.F.acrossNames[0] +
      "."
  );
  w(
    "# FLOORS, each ringed by its walls (`x{floor}`), " +
      (flatRoof ? "a flat roof, " : "") +
      "and " +
      (nOpen ? nOpen + " OPENING(S)" : "no openings (none traced in a faced elevation wall)") +
      ": each window or door a point on its zone's inside face."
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
  storeyKeys(w, c.params, c.say);
  w('grid_extension = "' + (qu.imperial ? "10'" : "3000mm") + '"');
  // a plan on consecutive storeys of one height is built once and tagged to
  // the rest (building_gen's `typical = "tag"`, ABCD #1143); the roof's storey
  // stands on its own, as building_gen reads it
  var tagged = [];
  for (var tk = 0; tk < storeys.length; tk++) {
    var tl = tk;
    while (
      tl + 1 < storeys.length - (flatRoof ? 1 : 0) &&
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
  if (flatRoof) {
    w("# the roof: a flat lid on the top storey's rings, at the roof plan's level (its area the top floor's");
    w("# inside area, as Take Off, Eh! and OBJECTIVE count a ceiling)");
    w("[roof]");
    w('shape = "flat"');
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
      w("slab = " + q(z.slab));
      w(
        "ring = { name = " +
          q(z.ring) +
          " }           # the exterior walls: a ring on the floor's edge, its storey's height"
      );
      if (z.openings.length) {
        w("openings = [");
        z.openings.forEach(function (o) {
          var parts = [
            "wall = " + q(z.ring),
            "at = [" + q(sayQ(o.at[0], qu)) + ", " + q(sayQ(o.at[1], qu)) + "]",
            "width = " + q(sayQ(o.width, qu)),
            "height = " + q(sayQ(o.height, qu)),
            "sill = " + q(sayQ(o.sill, qu)),
            "kind = " + q(o.kind || "window")
          ];
          if (o.fills) parts.push('fills = "face"');
          parts.push("note = " + q(o.note));
          w("  { " + parts.join(", ") + " },");
        });
        w("]");
      }
      w("");
    });
  });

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
    zones: true
  };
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
function zoneOpenings(c, storeys, base, heightN, groundK) {
  var qu = c.qu;
  var warn = c.warn;
  var snapN = c.snapN;
  var NORMAL = { North: [0, 1], South: [0, -1], East: [1, 0], West: [-1, 0] };
  var n = 0;
  var hosted = {};
  var clamped = [];
  (c.walls || []).forEach(function (w) {
    var wlabel = (w.poly.label || "a wall") + " (" + (w.page.sheetId || "page " + w.page.pageNum) + ")";
    var nrm = NORMAL[w.poly.facing];
    if (!nrm) {
      warn(wlabel + ": facing " + w.poly.facing + " is not a plan direction: its windows are not written");
      return;
    }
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
    var bottom = w.poly.levels_m && w.poly.levels_m.length ? w.poly.levels_m[0] : base[groundK] * qu.m;
    openings.forEach(function (o) {
      hosted[o.id + "@" + w.page.pageNum] = true;
      var door = o.type === "door";
      var what = (o.label || (door ? "door" : "window")) + " on " + wlabel;
      var ob = bbox(o.vertices);
      var z = bottom + (b.maxy - ob.maxy) / w.upm;
      var k = -1;
      base.forEach(function (lv, j) {
        if (lv * qu.m <= z + qu.m) k = j;
      });
      if (k < 0 || z >= (base[k] + heightN[k]) * qu.m) {
        warn(what + ": its sill is in no storey: not written");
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
        return;
      }
      var at = [0, 0];
      at[ax] = snapN(mid, what);
      at[1 - ax] = best.across;
      var rec = {
        at: at,
        width: snapN((ob.maxx - ob.minx) / w.upm, what),
        height: snapN((ob.maxy - ob.miny) / w.upm, what),
        sill: snapN(z - base[k] * qu.m, what),
        note:
          (o.label || (door ? "door" : "window")) +
          ", " +
          w.poly.facing +
          ", " +
          (w.page.sheetId || "page " + w.page.pageNum)
      };
      if (door) rec.kind = "door";
      // a door's threshold within 2 quanta of its floor is on it
      if (door && rec.sill !== 0 && Math.abs(rec.sill) <= 2) rec.sill = 0;
      // a head within 2 quanta over its storey's top is at the top (the floors' rule)
      var over = rec.sill + rec.height - heightN[k];
      if (over > 0 && over <= 2) {
        rec.height -= over;
        clamped.push(what);
      } else if (over > 2) warn(what + ": its head is " + sayFine(over * qu.m, qu) + " over its storey's top");
      // a curtain wall is a window with NO product (the glazed rows are wall
      // assemblies, not Opening-library products: ABCD §8.3); one traced as
      // wide as its inside face or wider FILLS it (building_gen's `fills`)
      if (o.assembly_preset) rec.note = "curtain wall: " + rec.note + " (" + o.assembly_preset + ")";
      if (o.assembly_preset && rec.width * qu.m + 2 * qu.m >= best.len) {
        rec.fills = true;
        rec.note += ", fills its face (" + sayFine(best.len, qu) + " inside)";
      } else if (best.square && (mid - (rec.width * qu.m) / 2 <= best.lo || mid + (rec.width * qu.m) / 2 >= best.hi)) {
        // inside its face: said, never moved (§8.3); building_gen refuses it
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
    }
  };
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
      return p !== wall && p.facing && p.component === "wall_exterior" && p.vertices && p.vertices.length >= 3;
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
function storeyKeys(w, params, say) {
  var f = storeyFields(params);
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
  storeyKeys(w, c.params, c.say);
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
    // a coordinate on a square line is said by the line's name (building_gen reads "E", "B.6")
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
 * A floor polygon (frame metres) read onto the grid: each edge lies just
 * inside a grid line of its axis; the corners are those lines' crossings,
 * counter-clockwise from the lowest-left.
 */
function ringOf(pts, along, across, qu, alongNames, acrossNames) {
  // drop repeated and collinear vertices
  var v = [];
  pts.forEach(function (p) {
    var l = v[v.length - 1];
    if (!l || Math.hypot(p.x - l.x, p.y - l.y) > qu.m) v.push(p);
  });
  if (v.length > 1 && Math.hypot(v[0].x - v[v.length - 1].x, v[0].y - v[v.length - 1].y) <= qu.m) v.pop();
  var area2 = 0;
  for (var i = 0; i < v.length; i++) {
    var j = (i + 1) % v.length;
    area2 += v[i].x * v[j].y - v[j].x * v[i].y;
  }
  if (area2 < 0) v.reverse();
  // each edge: its axis (0 = along x, the fixed coordinate y) and position
  var edges = [];
  for (i = 0; i < v.length; i++) {
    var a = v[i];
    var b = v[(i + 1) % v.length];
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var ang = Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy)));
    if (ang > (2 * Math.PI) / 180)
      return { error: "an edge is not square to the grid (angled rings are not taken yet)" };
    var fixedY = Math.abs(dx) > Math.abs(dy);
    var pos = fixedY ? (a.y + b.y) / 2 : (a.x + b.x) / 2;
    var dir = fixedY ? (dx > 0 ? 1 : -1) : dy > 0 ? 1 : -1;
    var last = edges[edges.length - 1];
    if (last && last.fixedY === fixedY) {
      last.pos = (last.pos + pos) / 2; // a jog under a quantum: one edge
      continue;
    }
    edges.push({ fixedY: fixedY, pos: pos, dir: dir });
  }
  if (edges.length > 2 && edges[0].fixedY === edges[edges.length - 1].fixedY) {
    edges[0].pos = (edges[0].pos + edges.pop().pos) / 2;
  }
  if (edges.length < 4 || edges.length % 2) return { error: "the floor is not a closed ring of square edges" };
  // outward of a counter-clockwise travel: along +x it is -y; along +y it is +x
  var offsets = [];
  var lines = [];
  for (i = 0; i < edges.length; i++) {
    var e = edges[i];
    var fam = e.fixedY ? across : along;
    var out = e.fixedY ? -e.dir : e.dir; // the outward sign on the fixed axis
    var best = null;
    fam.forEach(function (L, k) {
      var d = (L - e.pos) * out; // > 0: the line is outside the edge
      if (d > -0.05 && (!best || Math.abs(d) < Math.abs(best.d))) best = { k: k, d: d, L: L };
    });
    if (!best) return { error: "an edge has no grid line outside it" };
    offsets.push(best.d);
    lines.push({ fixedY: e.fixedY, k: best.k, L: best.L });
  }
  var corners = [];
  for (i = 0; i < lines.length; i++) {
    var p = lines[(i + lines.length - 1) % lines.length];
    var c = lines[i];
    var xk = p.fixedY ? c.k : p.k;
    var yk = p.fixedY ? p.k : c.k;
    corners.push({ xk: xk, yk: yk, x: along[xk], y: across[yk] });
  }
  // start at the lowest-left corner
  var start = 0;
  corners.forEach(function (c, k) {
    var s = corners[start];
    if (c.y < s.y || (c.y === s.y && c.x < s.x)) start = k;
  });
  corners = corners.slice(start).concat(corners.slice(0, start));
  return {
    corners: corners,
    offsets: offsets,
    names: corners.map(function (c) {
      return alongNames[c.xk] + "/" + acrossNames[c.yk];
    })
  };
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

/** building_gen.py's Plan: each ring edge moved in (left of travel) by the drawn line. */
function slabOf(corners, along, across, drawn) {
  var n = corners.length;
  var edges = [];
  for (var i = 0; i < n; i++) {
    var a = corners[i];
    var b = corners[(i + 1) % n];
    if (a.x === b.x) edges.push({ ax: 0, v: b.y > a.y ? a.x - drawn : a.x + drawn });
    else edges.push({ ax: 1, v: b.x > a.x ? a.y + drawn : a.y - drawn });
  }
  var slab = [];
  for (i = 0; i < n; i++) {
    var e0 = edges[(i + n - 1) % n];
    var e1 = edges[i];
    slab.push(e0.ax === 0 ? { x: e0.v, y: e1.v } : { x: e1.v, y: e0.v });
  }
  return slab;
}
