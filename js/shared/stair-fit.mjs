// stair-fit.mjs
// The stair that fits a HOLE, in plan only: a 2-D port of ABCD.EARTH's
// `stair::fit` (artex-osx/src/stair.rs; BUILDING-GENERATION §9.13), so Take Off
// can show the stair a hole will take before ABCD builds it (Andy 2026-12-09:
// "port the tread code to JS for the web app, noting the web app need only show
// a 2D variant, simplified").
//
// Ported as ABCD has it, in its order: the risers from the floor-to-floor
// (`risers`), the candidates (`splits`, `hole_trace`), the chain their clicks
// read as (`read` / `trace`, for the five-click and two-click traces the fit
// makes), the generator's treads and landings in plan (`generate`), the fit
// (every tread and landing inside the hole, the fewest flags, the earlier on a
// tie) and the refusal's words (`too_small`). On ABCD's lattice: 1/240 mm.
//
// Simplified: plan only (no slab thickness, no rails, no 3-D), OBC 2024 only,
// and the flags a hole's candidates can differ by (rise, run, width, nosing,
// flight height); the rail's flags are the same for every candidate of one
// sheet, so they never change the choice. ABCD stays the stair's maker: this
// only draws what it will make.

var UNIT = 240; // lattice units per mm (ABCD Lat::PER_MM)

// OBC 2024 [ABCD-STAIRS §1], mm: Table 9.8.4.1, 9.8.2.1., 9.8.4.2.(2), 9.8.3.3.
var LIMITS = {
  Private: {
    rise: { name: "Rise", min: 125, max: 200, clause: "Table 9.8.4.1" },
    run: { name: "Run", min: 255, max: 355, clause: "Table 9.8.4.1" },
    width: { name: "Width", min: 860, max: null, clause: "9.8.2.1." },
    nosing: { name: "Nosing", min: 0, max: 25, clause: "9.8.4.2.(2)" },
    flight: { name: "Flight height", min: null, max: 3700, clause: "9.8.3.3." }
  },
  Public: {
    rise: { name: "Rise", min: 125, max: 180, clause: "Table 9.8.4.1" },
    run: { name: "Run", min: 280, max: null, clause: "Table 9.8.4.1" },
    width: { name: "Width", min: 900, max: null, clause: "9.8.2.1." },
    nosing: { name: "Nosing", min: 0, max: 25, clause: "9.8.4.2.(2)" },
    flight: { name: "Flight height", min: null, max: 3700, clause: "9.8.3.3." }
  }
};

/** ABCD's built-in sheet (StairSheet::default): Private, run 255, width 1100, nosing 25. */
export var DEFAULT_SHEET = { regime: "Private", run: 255, width: 1100, nosing: 25 };

// Dir: P1 +x, P2 +y, N1 -x, N2 -y; left = a counter-clockwise quarter turn
var VEC = { P1: [1, 0], P2: [0, 1], N1: [-1, 0], N2: [0, -1] };
var LEFT = { P1: "P2", P2: "N1", N1: "N2", N2: "P1" };
function left(d) {
  return LEFT[d];
}
function right(d) {
  return left(left(left(d)));
}
function back(d) {
  return left(left(d));
}
function turned(d, side) {
  return side === "Left" ? left(d) : right(d);
}
function at(o, u, d, v, r) {
  var dv = VEC[d];
  var rv = VEC[r];
  return [o[0] + u * dv[0] + v * rv[0], o[1] + u * dv[1] + v * rv[1]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1];
}
function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1]];
}
function dominant(v) {
  if (Math.abs(v[0]) >= Math.abs(v[1])) return v[0] !== 0 ? (v[0] > 0 ? "P1" : "N1") : null;
  return v[1] > 0 ? "P2" : "N2";
}

/** The riser heights (lattice units, [0] = 0) for a floor-to-floor in mm: the fewest within the greatest rise. */
export function risers(sheet, f2fMm) {
  var f = Math.round(f2fMm * UNIT);
  if (!(f > 0)) return null;
  var max = LIMITS[sheet.regime].rise.max * UNIT;
  var n = Math.floor((f + max - 1) / max);
  var h = [];
  for (var i = 0; i <= n; i++) h.push(Math.floor((i * f) / n));
  return h;
}

function check(flags, rule, value) {
  if ((rule.min !== null && value < rule.min) || (rule.max !== null && value > rule.max))
    flags.push({ what: rule.name, value: value, clause: rule.clause });
}
function checkUnits(flags, rule, units) {
  var above = rule.max !== null && units > rule.max * UNIT;
  var below = rule.min !== null && units < rule.min * UNIT;
  if (above || below) check(flags, rule, above ? Math.ceil(units / UNIT) : Math.floor(units / UNIT));
}

// a rectangle from two plan corners (lattice units)
function rect(a, b) {
  return { min: [Math.min(a[0], b[0]), Math.min(a[1], b[1])], max: [Math.max(a[0], b[0]), Math.max(a[1], b[1])] };
}

/**
 * The traced clicks as ABCD reads them (stair::read + trace), for the two
 * shapes the fit makes: two clicks (a straight run) or five (run, landing
 * length, landing side, the next run). → { origin, chain } or null.
 */
function traceOf(pts, sheet, n) {
  var start = dominant(sub(pts[1], pts[0]));
  if (!start) return null;
  var leadRisers = function (len) {
    return Math.floor(len / Math.max(sheet.run, 1)) + 1;
  };
  var k = leadRisers(Math.abs(dot(sub(pts[1], pts[0]), VEC[start])));
  if (pts.length === 2) {
    if (k < 2) return null; // a stair needs a tread
    if (k < n) return null; // short of the floor above: not a whole stair
    return { origin: pts[0], chain: { start: start, lead: [], landings: [] } };
  }
  var v0 = sub(pts[2], pts[1]);
  // the landing's length along the run (a landing click to the side, or back, is no shape the fit makes)
  if (dominant(v0) !== start) return null;
  var along = Math.max(Math.abs(dot(v0, VEC[start])), sheet.width);
  var v = sub(pts[3], pts[2]);
  var s = dot(v, VEC[left(start)]);
  var side = s > 0 ? "Left" : "Right";
  var next = dominant(sub(pts[4], pts[3]));
  var turn;
  if (next === turned(start, side)) turn = { kind: "Quarter", side: side };
  else if (next === back(start)) turn = { kind: "Half", side: side };
  else return null;
  var minAcross = turn.kind === "Half" ? 2 * sheet.width : sheet.width;
  var last = leadRisers(Math.abs(dot(sub(pts[4], pts[3]), VEC[next])));
  if (k >= n || k + last < n) return null; // over budget, or short of the floor above
  var origin = side === "Left" ? at(pts[0], 0, start, sheet.width, left(start)) : pts[0];
  return {
    origin: origin,
    chain: {
      start: start,
      lead: [k],
      landings: [{ turn: turn, along: along, across: Math.max(Math.abs(s), minAcross) }]
    }
  };
}

/** The generator's plan (stair::generate): treads and landings in lattice units from the origin, and the flags. */
function generate(sheet, chain, h) {
  var n = h.length - 1;
  var lead = chain.lead.reduce(function (a, b) {
    return a + b;
  }, 0);
  var counts = chain.lead.concat([n - lead]);
  var lim = LIMITS[sheet.regime];
  var run = sheet.run * UNIT;
  var w = sheet.width * UNIT;
  var nos = sheet.nosing * UNIT;
  var flags = [];
  for (var i = 0; i + 1 < h.length; i++) checkUnits(flags, lim.rise, h[i + 1] - h[i]);
  check(flags, lim.run, sheet.run);
  check(flags, lim.width, sheet.width);
  check(flags, lim.nosing, sheet.nosing);
  var treads = [];
  var landings = [];
  var flights = [];
  var walk = []; // the walking line: each flight's centreline, foot to top, bottom to top
  var origin = [0, 0];
  var dir = chain.start;
  var s = 0;
  counts.forEach(function (k, f) {
    flights.push({ origin: origin, dir: dir, first: s, risers: k });
    checkUnits(flags, lim.flight, h[s + k] - h[s]);
    var r = right(dir);
    walk.push(at(origin, -nos, dir, w / 2, r), at(origin, (k - 1) * run, dir, w / 2, r));
    for (var j = 1; j < k; j++) {
      treads.push(rect(at(origin, (j - 1) * run - nos, dir, 0, r), at(origin, j * run, dir, w, r)));
    }
    var a0 = (k - 1) * run;
    var l = chain.landings[f];
    if (l) {
      var la = l.along * UNIT;
      var ld = l.across * UNIT;
      var v0;
      var v1;
      if (l.turn.kind === "Straight") {
        // a straight landing is the stair's own width across (stair.rs: `Turn::Straight => (0, w)`)
        v0 = 0;
        v1 = w;
      } else if (l.turn.side === "Right") {
        v0 = 0;
        v1 = ld;
      } else {
        v0 = w - ld;
        v1 = w;
      }
      landings.push(rect(at(origin, a0 - nos, dir, v0, r), at(origin, a0 + la, dir, v1, r)));
      if (l.turn.kind === "Straight") {
        origin = at(origin, a0 + la, dir, 0, r);
      } else if (l.turn.kind === "Quarter" && l.turn.side === "Right") {
        origin = at(origin, a0 + la, dir, ld, r);
        dir = right(dir);
      } else if (l.turn.kind === "Quarter") {
        origin = at(origin, a0 + la - w, dir, w - ld, r);
        dir = left(dir);
      } else if (l.turn.side === "Right") {
        origin = at(origin, a0 - nos, dir, ld, r);
        dir = back(dir);
      } else {
        origin = at(origin, a0 - nos, dir, 2 * w - ld, r);
        dir = back(dir);
      }
    }
    s += k;
  });
  return { treads: treads, landings: landings, flights: flights, walk: walk, flags: flags };
}

// the first flight's risers of n, the most even split first, a tie to the larger
function splits(n) {
  var k = [];
  for (var i = 2; i <= n - 2; i++) k.push(i);
  k.sort(function (a, b) {
    return Math.abs(2 * a - n) - Math.abs(2 * b - n) || b - a;
  });
  return k;
}

// one candidate's clicks (stair::hole_trace), plan mm
function holeTrace(layout, k1, n, sheet, corner, d, side, la, ld) {
  var run = sheet.run;
  var s = turned(d, side);
  var off = layout === "straight" && side === "Left" ? sheet.width : 0;
  var p0 = at(corner, sheet.nosing, d, off, s);
  if (layout === "straight") return [p0, at(p0, (n - 1) * run, d, 0, s)];
  var a = at(p0, (k1 - 1) * run, d, 0, s);
  var b = at(a, la, d, 0, s);
  var c = at(b, 0, d, ld, s);
  var last = (n - k1 - 1) * run;
  var end = layout === "U" ? at(c, -last, d, 0, s) : at(c, 0, d, last, s);
  return [p0, a, b, c, end];
}

// a candidate as the stair it makes, placed: its flags and slabs, and their box (lattice units)
function holeStair(pts, sheet, h) {
  var t = traceOf(pts, sheet, h.length - 1);
  if (!t) return null;
  var m = generate(sheet, t.chain, h);
  var o = [t.origin[0] * UNIT, t.origin[1] * UNIT];
  var move = function (r) {
    return { min: [o[0] + r.min[0], o[1] + r.min[1]], max: [o[0] + r.max[0], o[1] + r.max[1]] };
  };
  m.treads = m.treads.map(move);
  m.landings = m.landings.map(move);
  m.walk = m.walk.map(function (p) {
    return [o[0] + p[0], o[1] + p[1]];
  });
  var b = [
    [Infinity, Infinity],
    [-Infinity, -Infinity]
  ];
  m.treads.concat(m.landings).forEach(function (r) {
    for (var k = 0; k < 2; k++) {
      b[0][k] = Math.min(b[0][k], r.min[k]);
      b[1][k] = Math.max(b[1][k], r.max[k]);
    }
  });
  m.box = b;
  m.origin = o;
  return m;
}

var LAYOUTS = ["straight", "U", "L"];

/**
 * ⭐ The stair a hole takes (stair::fit). `hole` = [foot, far], plan mm (x
 * right, y up), the foot the corner the first run starts at; `sheet` =
 * { regime, run, width, nosing }; `f2fMm` the storey's floor-to-floor.
 * → { layout, trace (mm), risers, flights [k…], rise (mm), treads and
 *     landings (plan mm rectangles {min, max}), flags } or { error }.
 */
export function fitHole(hole, sheet, f2fMm) {
  sheet = Object.assign({}, DEFAULT_SHEET, sheet || {});
  var h = risers(sheet, f2fMm);
  if (!h) return { error: "You must set a Floor-to-Floor Height first" };
  var n = h.length - 1;
  var foot = hole[0];
  var far = hole[1];
  var size = [Math.abs(far[0] - foot[0]), Math.abs(far[1] - foot[1])];
  if (!size[0] || !size[1]) return { error: "a stair's hole is a rectangle: the foot's corner, then the opposite one" };
  var lo = [Math.min(foot[0], far[0]) * UNIT, Math.min(foot[1], far[1]) * UNIT];
  var hi = [Math.max(foot[0], far[0]) * UNIT, Math.max(foot[1], far[1]) * UNIT];
  var axes = size[0] >= size[1] ? [0, 1] : [1, 0];
  var best = null;
  LAYOUTS.forEach(function (layout) {
    axes.forEach(function (a) {
      var d = a === 0 ? (far[0] > foot[0] ? "P1" : "N1") : far[1] > foot[1] ? "P2" : "N2";
      var side = dot(sub(far, foot), VEC[left(d)]) > 0 ? "Left" : "Right";
      var ks = layout === "straight" ? [n] : splits(n);
      ks.forEach(function (k1) {
        var la = size[a] - sheet.nosing - (k1 - 1) * sheet.run;
        var ld = layout === "U" ? size[1 - a] : sheet.width;
        var pts = holeTrace(layout, k1, n, sheet, foot, d, side, la, ld);
        var m = holeStair(pts, sheet, h);
        if (!m) return;
        var inside = [0, 1].every(function (k) {
          return lo[k] <= m.box[0][k] && m.box[1][k] <= hi[k];
        });
        if (inside && (!best || m.flags.length < best.m.flags.length)) best = { layout: layout, pts: pts, m: m };
      });
    });
  });
  if (!best) return { error: tooSmall(size, n, sheet, h) };
  var mm = function (r) {
    return { min: [r.min[0] / UNIT, r.min[1] / UNIT], max: [r.max[0] / UNIT, r.max[1] / UNIT] };
  };
  return {
    layout: best.layout,
    trace: best.pts,
    risers: n,
    flights: best.m.flights.map(function (f) {
      return f.risers;
    }),
    rise: h[n] / UNIT / n,
    treads: best.m.treads.map(mm),
    landings: best.m.landings.map(mm),
    walk: best.m.walk.map(function (p) {
      return [p[0] / UNIT, p[1] / UNIT];
    }),
    flags: best.m.flags
  };
}

// why no stair fits (stair::too_small): per layout, Too Short / Too Narrow by how much; then the code's least
function tooSmall(size, n, sheet, h) {
  var w = sheet.width;
  var short = function (layout) {
    var ks = layout === "straight" ? [n] : splits(n);
    var least = null;
    ks.forEach(function (k1) {
      var ld = layout === "U" ? 2 * w : w;
      var pts = holeTrace(layout, k1, n, sheet, [0, 0], "P1", "Left", w, ld);
      var m = holeStair(pts, sheet, h);
      if (!m) return;
      var need = [(m.box[1][0] - m.box[0][0]) / UNIT, (m.box[1][1] - m.box[0][1]) / UNIT];
      [0, 1].forEach(function (a) {
        var by = [Math.max(need[0] - size[a], 0), Math.max(need[1] - size[1 - a], 0)];
        if (!least || by[0] + by[1] < least[0] + least[1]) least = by;
      });
    });
    return least;
  };
  var said = [];
  LAYOUTS.forEach(function (l) {
    var by = short(l);
    if (!by) return;
    var why = [];
    if (by[0] > 0) why.push("Too Short by " + by[0] + " mm");
    if (by[1] > 0) why.push("Too Narrow by " + by[1] + " mm");
    said.push(l + ": " + why.join(" and "));
  });
  var lim = LIMITS[sheet.regime];
  var least = Object.assign({}, sheet, {
    run: Math.min(sheet.run, lim.run.min),
    width: Math.min(w, lim.width.min)
  });
  var atLeast =
    "the code's least (run " +
    least.run +
    " mm [" +
    lim.run.clause +
    "], width " +
    least.width +
    " mm [" +
    lim.width.clause +
    "])";
  var code;
  if (least.run === sheet.run && least.width === w) code = "that is " + atLeast;
  else {
    var f = fitHole(
      [
        [0, 0],
        [size[0], size[1]]
      ],
      least,
      h[n] / UNIT
    );
    code = f.error ? "none fits at " + atLeast + " either" : "at " + atLeast + " a " + f.layout + " stair fits";
  }
  return (
    "no stair fits a hole of " +
    size[0] +
    " × " +
    size[1] +
    " mm (" +
    n +
    " risers, run " +
    sheet.run +
    " mm, width " +
    w +
    " mm) — " +
    said.join("; ") +
    " · " +
    code
  );
}

// The generator's own parts, for the drawn stair (js/shared/stair-draw.mjs): one lattice, one set of limits
export { UNIT, LIMITS, VEC, left, right, back, at, dot, sub, dominant, generate };
