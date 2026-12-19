// stair-draw.mjs
// A stair DRAWN from landing to landing (Andy 2026-12-19): the first click is a
// square the stair's own width a side, the clearance before the first riser, at
// 0 above the finished floor; the cursor then pulls treads out of it and carries
// the next landing square, and the top landing drops where the risers run out.
//
// The rule set, whole:
//   1. A stair is squares and treads. Every landing is a square the stair's
//      width a side; a half-turn landing is two of them side by side.
//   2. Treads pull out of a square's edge toward the cursor, along the axis the
//      cursor is further along. The next square rides under the cursor.
//   3. A cursor in the lane beside the flight folds the stair back into a U: a
//      half landing (two squares, no step between them), and the top landing
//      under the cursor. Beyond that lane it bends once instead: a square at the
//      corner, then treads across (an L; a C when pulled back again).
//   4. The risers are the storey's (floor-to-floor, fewest within the greatest
//      rise). When they run out the top landing drops there, however far the
//      cursor is. A flight taller than the code allows takes a landing of its own.
//   5. A square shown with risers left is an intermediate landing: a click pins
//      it, and the rest of the stair turns about it the same way; the lane beside
//      it makes it a half landing. It never turns back over the flight it came
//      by, and no part may lie over another.
//
// What it makes is ABCD's `Chain` (stair.rs: the first flight's direction, the
// risers of every flight but the last, the landing after each), and what it
// draws is that chain through the generator ported in stair-fit.mjs. So the
// drawing is the stair ABCD would build from the same chain.
//
// Everything here is in the stair's OWN frame, whole millimetres, the start
// square at [0, w] x [0, w]. A stair at 45 degrees is the same stair in a frame
// turned by a spread of 1/2: the page (or ABCD's Thing) holds the frame.

import { risers, generate, UNIT, LIMITS, VEC, left, right, back, at, dot, sub, dominant } from "./stair-fit.mjs";

/** The drawn stair's sheet: Private, run 255, width 915 (its landings are 915 squares), nosing 25. */
export var DRAW_SHEET = { regime: "Private", run: 255, width: 915, nosing: 25 };

var STRAIGHT = { kind: "Straight" };

/**
 * A drawn stair's whole sheet from what its row says: `stair` = { run_m,
 * width_m } (each null for unsaid), `regime` its own or its Part's (null:
 * Private). A run unsaid is the regime's least, a width unsaid the drawn
 * stair's 915: a drawn stair is made of its run and width, so it always says both.
 */
export function drawnSheet(stair, regime) {
  regime = regime === "Public" ? "Public" : "Private";
  stair = stair || {};
  return {
    regime: regime,
    run: stair.run_m > 0 ? Math.round(stair.run_m * 1000) : LIMITS[regime].run.min,
    width: stair.width_m > 0 ? Math.round(stair.width_m * 1000) : DRAW_SHEET.width,
    nosing: DRAW_SHEET.nosing
  };
}

/** A stair not yet started: its sheet and its storey's risers. → state, or { error }. */
export function begin(sheet, f2fMm) {
  sheet = Object.assign({}, DRAW_SHEET, sheet || {});
  var h = risers(sheet, f2fMm);
  if (!h) return { error: "You must set a Floor-to-Floor Height first" };
  return { sheet: sheet, h: h, start: null, lead: [], landings: [], pivot: null, heading: null };
}

// A square as the flight that reaches it sees it: `p` the corner at the riser
// face on the flight's left, `e` the way the flight came. It covers [0, w] along
// e and [0, w] to e's right.
function startSquare(w, d) {
  return { p: { P1: [0, w], P2: [0, 0], N1: [w, 0], N2: [w, w] }[d], e: d };
}
function centre(s, w) {
  return at(s.p, w / 2, s.e, w / 2, right(s.e));
}
function squareRect(s, w) {
  var q = at(s.p, w, s.e, w, right(s.e));
  return {
    min: [Math.min(s.p[0], q[0]), Math.min(s.p[1], q[1])],
    max: [Math.max(s.p[0], q[0]), Math.max(s.p[1], q[1])]
  };
}

// The flight that leaves a square by a turn: its first riser's face and its way
// (the generator's own origins, for a landing w along and w across, 2w for a half turn)
function leave(s, turn, sheet) {
  var w = sheet.width;
  var r = right(s.e);
  if (turn.kind === "Straight") return { origin: at(s.p, w, s.e, 0, r), dir: s.e };
  if (turn.kind === "Quarter")
    return turn.side === "Right" ? { origin: at(s.p, w, s.e, w, r), dir: r } : { origin: s.p.slice(), dir: left(s.e) };
  return { origin: at(s.p, -sheet.nosing, s.e, turn.side === "Right" ? 2 * w : 0, r), dir: back(s.e) };
}

// the cursor as a flight sees it: u along it from its first riser, v across it from its left edge
function seen(f, c) {
  var o = sub(c, f.origin);
  return { u: dot(o, VEC[f.dir]), v: dot(o, VEC[right(f.dir)]) };
}

function sum(a) {
  return a.reduce(function (x, y) {
    return x + y;
  }, 0);
}

// R risers from riser s as the fewest flights the code's flight height allows, split evenly
function parts(st, R, s) {
  var max = LIMITS[st.sheet.regime].flight.max * UNIT;
  for (var m = 1; ; m++) {
    var out = [];
    var ok = true;
    var i0 = s;
    for (var i = 0; i < m; i++) {
      var k = Math.floor(R / m) + (i < R % m ? 1 : 0);
      if (st.h[i0 + k] - st.h[i0] > max) ok = false;
      out.push(k);
      i0 += k;
    }
    if (ok || Math.floor(R / (m + 1)) < 2) return out;
  }
}

// One leg: the flights the cursor's reach `u` pulls out of R risers, the next
// square riding under the cursor. → { flights, left } (left 0: the top), or null
// (no tread yet). A flight one tread short of whole is made whole: no landing
// stands one riser below the next.
function leg(st, R, s, u) {
  var w = st.sheet.width;
  var run = st.sheet.run;
  var plan = parts(st, R, s);
  var out = [];
  var len = 0;
  var used = 0;
  for (var i = 0; i < plan.length; i++) {
    var whole = plan[i] - 1;
    var reach = Math.floor((u - w / 2 - len) / run);
    if (reach < 1) break;
    if (reach >= whole - 1) {
      out.push(plan[i]);
      used += plan[i];
      len += whole * run + w;
      continue;
    }
    out.push(reach + 1);
    used += reach + 1;
    break;
  }
  return out.length ? { flights: out, left: R - used } : null;
}

// where a leg's last flight ends, from the leg's first riser (its straight landings between)
function legEnd(st, flights) {
  return sum(flights) * st.sheet.run - flights.length * st.sheet.run + (flights.length - 1) * st.sheet.width;
}

function landing(turn, w) {
  return { turn: turn, along: w, across: turn.kind === "Half" ? 2 * w : w };
}

// which lane the cursor is in, as a flight sees it: 0 its own, 1 the lane beside it, 2 beyond
function laneOf(v, w) {
  return v >= 0 && v <= w ? 0 : v >= -w && v <= 2 * w ? 1 : 2;
}

/**
 * The way the first flight leaves the start square, held once a tread has been
 * pulled out that way and until the cursor is back in the square. `prev` the
 * heading held so far (null: none). → a Dir, or null (none held yet). Held, so
 * that a cursor brought back beside the square folds the stair into a U and
 * does not start another stair the other way; not held before a tread, so the
 * click that set the square's turn decides nothing.
 */
export function heading(st, c, prev) {
  var w = st.sheet.width;
  if (c[0] >= 0 && c[0] <= w && c[1] >= 0 && c[1] <= w) return null;
  if (prev) return prev;
  var d = dominant(sub(c, [w / 2, w / 2]));
  var u = seen(leave(startSquare(w, d), STRAIGHT, st.sheet), c).u;
  return u - w / 2 >= st.sheet.run ? d : null;
}

/**
 * ⭐ The stair the cursor asks for. `st` from begin() or pin(), its `heading`
 * the first flight's way if one is held; `c` the cursor in the stair's frame,
 * mm. → { none: why } (nothing to draw yet), or
 * { chain, complete, risers (the storey's), left (still to climb), layout, flags, name,
 *   refused: why | null, hint: what to do next | null }. A route with `left`
 *   > 0 and no hint ends in an intermediate landing: pin() makes it the next pivot.
 */
export function route(st, c) {
  var sheet = st.sheet;
  var w = sheet.width;
  var n = st.h.length - 1;
  var s = sum(st.lead);
  var R = n - s;
  var start = st.start;
  var turn = null; // the turn at the pinned landing
  var fA;
  var A = null;
  var B = null;
  var corner = null; // the turn at the end of this pull's first leg (false: it takes none)
  var hint = null;
  if (!st.pivot) {
    start = st.heading || dominant(sub(c, [w / 2, w / 2]));
    if (!start) return { none: "pull away from the landing to bring out the treads" };
    fA = leave(startSquare(w, start), STRAIGHT, sheet);
  } else {
    var e = st.pivot.e;
    var off = sub(c, centre(st.pivot, w));
    var along = dot(off, VEC[e]);
    var lat = dot(off, VEC[right(e)]);
    var side = lat > 0 ? "Right" : "Left";
    if (Math.abs(lat) <= w / 2) {
      // its own lane: straight on, never back
      if (Math.abs(along) <= w / 2) return { none: "pull away from the landing to bring out the next flight" };
      if (along < 0) return { none: "a stair cannot turn back over itself: move to one side of it" };
      turn = STRAIGHT;
    } else if (Math.abs(lat) <= (3 * w) / 2 && along <= w / 2) {
      // the lane beside it, beside the landing or behind it: the landing is a half
      // landing, two squares with no step between, and the flight returns beside the last
      turn = { kind: "Half", side: side };
      corner = false;
    } else if (Math.abs(lat) <= (3 * w) / 2) turn = STRAIGHT;
    else {
      var D = dominant(off);
      turn = D === e ? STRAIGHT : { kind: "Quarter", side: side };
    }
    fA = leave(st.pivot, turn, sheet);
  }
  var sv = seen(fA, c);
  var lane = laneOf(sv.v, w);
  var toSide = sv.v > w ? "Right" : "Left";
  // (a first flight folds only once it is held: the cursor has pulled a tread out its way)
  if (corner === null && lane === 1 && R >= 4 && (st.pivot || st.heading)) {
    // the lane beside the flight folds the stair back: a half landing, then the
    // top landing under the cursor. The first flight's risers from where the cursor is.
    var k1 = Math.round((R + (sv.u + w / 2 + sheet.nosing) / sheet.run) / 2);
    k1 = Math.max(2, Math.min(R - 2, k1));
    A = { flights: [k1], left: R - k1 };
    B = { flights: [R - k1], left: 0 };
    corner = { kind: "Half", side: toSide };
  } else {
    A = leg(st, R, s, sv.u);
    if (!A && corner === false) hint = "pull back along the stair to bring out the return flight";
    else if (!A) return { none: "pull further: a tread is " + sheet.run + " mm" };
    else if (A.left > 0 && corner === null && lane === 2) {
      // beyond the lane beside it: a square at the corner, then treads across
      var cs = { p: at(fA.origin, legEnd(st, A.flights), fA.dir, 0, right(fA.dir)), e: fA.dir };
      var t2 = { kind: "Quarter", side: toSide };
      var got = leg(st, A.left, s + sum(A.flights), seen(leave(cs, t2, sheet), c).u);
      if (got) {
        B = got;
        corner = t2;
      }
    }
  }
  // the chain: the pinned flights, then this pull's, a landing after each but the last of a whole stair
  var lead = st.lead.slice();
  var lands = st.landings.slice();
  if (turn) lands[lands.length - 1] = landing(turn, w);
  var rest = R;
  var add = function (g) {
    g.flights.forEach(function (k, i) {
      lead.push(k);
      if (i < g.flights.length - 1) lands.push(landing(STRAIGHT, w));
    });
    rest = g.left;
  };
  if (A) add(A);
  if (B) {
    lands.push(landing(corner, w));
    add(B);
  }
  var complete = rest === 0;
  if (complete) lead.pop();
  else if (!hint) lands.push(landing(STRAIGHT, w));
  var chain = { start: start, lead: lead, landings: lands };
  var lay = layout(st, chain, complete);
  return {
    chain: chain,
    complete: complete,
    risers: n,
    left: rest,
    layout: lay,
    flags: lay.flags,
    name: nameOf(chain),
    hint: hint,
    refused: crosses(lay, sheet.nosing) ? "a stair cannot lie over itself: no storey has the headroom" : null
  };
}

/** A route's intermediate landing pinned: the state the rest of the stair is drawn from. */
export function pin(st, r) {
  if (!r || r.none || r.refused || r.hint || r.complete) return st;
  return Object.assign({}, st, {
    start: r.chain.start,
    lead: r.chain.lead,
    landings: r.chain.landings,
    pivot: r.layout.end,
    heading: null
  });
}

/**
 * A chain as the generator draws it, in the stair's frame, mm: { start (the
 * clearance square at 0), treads, landings, walk, top (the clearance square at
 * the floor above, a whole stair's) or null, end (the last square, as a pivot),
 * flags }. An unfinished chain is drawn as far as its last landing.
 */
export function layout(st, chain, complete) {
  var sheet = st.sheet;
  var w = sheet.width;
  var sq = startSquare(w, chain.start);
  var o = leave(sq, STRAIGHT, sheet).origin;
  var m = generate(sheet, chain, st.h);
  var pt = function (p) {
    return [o[0] + p[0] / UNIT, o[1] + p[1] / UNIT];
  };
  var box = function (r) {
    return { min: pt(r.min), max: pt(r.max) };
  };
  var drawn = complete ? m.flights.length : chain.lead.length;
  var treads = 0;
  for (var i = 0; i < drawn; i++) treads += m.flights[i].risers - 1;
  var f = m.flights[drawn - 1];
  var end = { p: at(pt(f.origin), (f.risers - 1) * sheet.run, f.dir, 0, right(f.dir)), e: f.dir };
  return {
    start: squareRect(sq, w),
    treads: m.treads.slice(0, treads).map(box),
    landings: m.landings.map(box),
    walk: m.walk.slice(0, 2 * drawn).map(pt),
    top: complete ? squareRect(end, w) : null,
    end: end,
    // an unfinished stair's last flight is not drawn, so its height is not yet a finding
    flags: m.flags.filter(function (g) {
      return complete || g.what !== LIMITS[sheet.regime].flight.name;
    })
  };
}

// Two parts lie over one another when they share more than a nosing each way:
// a tread's nosing over the tread or landing below it is the stair's own lap.
function crosses(lay, nosing) {
  var all = [lay.start].concat(lay.treads, lay.landings, lay.top ? [lay.top] : []);
  for (var i = 0; i < all.length; i++)
    for (var j = i + 1; j < all.length; j++) {
      var x = Math.min(all[i].max[0], all[j].max[0]) - Math.max(all[i].min[0], all[j].min[0]);
      var y = Math.min(all[i].max[1], all[j].max[1]) - Math.max(all[i].min[1], all[j].min[1]);
      if (x > nosing && y > nosing) return true;
    }
  return false;
}

// the shape's name, by its turns (stair.rs: straight one flight, L a quarter turn, U a half, C two quarters one way)
function nameOf(chain) {
  var turns = chain.landings
    .map(function (l) {
      return l.turn;
    })
    .filter(function (t) {
      return t.kind !== "Straight";
    });
  if (!turns.length) return "Straight";
  if (turns.length === 1) return turns[0].kind === "Half" ? "U" : "L";
  if (turns.length === 2 && turns[0].kind === "Quarter" && turns[1].kind === "Quarter")
    return turns[0].side === turns[1].side ? "C" : "Z";
  return turns.length + " turns";
}

/**
 * The frame the start square revolves to about the first click: its diagonal
 * toward the cursor, at quarter turns, and at the eighths between when
 * `diagonals`. → the frame's x axis as a whole-number pair [a, b] (its y axis is
 * [-b, a]), or null with the cursor on the click. The eighths are chosen by
 * (|x| + |y|)² against 2x² and 2y²: no angle is measured.
 */
export function frameToward(dx, dy, diagonals) {
  if (!dx && !dy) return null;
  var sx = dx >= 0 ? 1 : -1;
  var sy = dy >= 0 ? 1 : -1;
  var g = [sx, sy];
  if (diagonals) {
    var q = (Math.abs(dx) + Math.abs(dy)) * (Math.abs(dx) + Math.abs(dy));
    if (q < 2 * dx * dx) g = [sx, 0];
    else if (q < 2 * dy * dy) g = [0, sy];
  }
  // the diagonal turned back an eighth is the x axis: (gx + gy, gy - gx), halved when both are even
  var a = g[0] + g[1];
  var b = g[1] - g[0];
  return a % 2 === 0 && b % 2 === 0 ? [a / 2, b / 2] : [a, b];
}

/** A frame's spread from the plan's x axis, as [numerator, denominator]: 0, 1/2 or 1 for the eight frames. */
export function spreadOf(axis) {
  var q = axis[0] * axis[0] + axis[1] * axis[1];
  var num = axis[1] * axis[1];
  return num === 0 ? [0, 1] : num === q ? [1, 1] : [num, q];
}

// The frame's one root: the length of its axis pair, 1 for a frame on the plan's
// axes. It is taken to read the cursor in a turned frame and to draw one; the
// stair in its frame is whole millimetres.
function axisLength(axis) {
  return Math.sqrt(axis[0] * axis[0] + axis[1] * axis[1]);
}

/** A plan offset from the start corner (mm, y up) as the stair's frame reads it, to the whole millimetre. */
export function toFrame(axis, d) {
  var l = axisLength(axis);
  return [Math.round((d[0] * axis[0] + d[1] * axis[1]) / l), Math.round((d[1] * axis[0] - d[0] * axis[1]) / l)];
}

/** A point of the stair's frame as a plan offset from the start corner (mm, y up). */
export function fromFrame(axis, q) {
  var l = axisLength(axis);
  return [(q[0] * axis[0] - q[1] * axis[1]) / l, (q[0] * axis[1] + q[1] * axis[0]) / l];
}

/**
 * A drawn stair made again from what was clicked: `drawn` = { start (the first
 * flight's way), pins (each pinned landing's click, frame mm) }, `last` the
 * final click. → { route, risers, error }: the stair as it stands on this sheet
 * and storey, the storey's risers, and why it is not a whole stair (null: it is one). A stair is kept
 * as its clicks, so a changed storey height, run or width makes it again.
 */
export function replay(sheet, f2fMm, drawn, last) {
  var st = begin(sheet, f2fMm);
  if (st.error) return { route: null, error: st.error };
  st.heading = (drawn && drawn.start) || null;
  var pins = (drawn && drawn.pins) || [];
  var risers = st.h.length - 1;
  var r;
  for (var i = 0; i < pins.length; i++) {
    r = route(st, pins[i]);
    // it reaches the floor above before its later landings
    if (!r.none && r.complete) return { route: r, risers: risers, error: r.refused };
    if (r.none || r.refused || r.hint)
      return {
        route: r.none ? null : r,
        risers: risers,
        error: "its landing " + (i + 1) + " no longer stands: draw it again"
      };
    st = pin(st, r);
  }
  r = route(st, last);
  if (r.none) return { route: null, risers: risers, error: r.none };
  return {
    route: r,
    risers: risers,
    error:
      r.refused ||
      r.hint ||
      (r.complete ? null : "it stops " + r.left + " risers short of the floor above: pull its far node further")
  };
}

/** A whole stair in a line: "U 7 + 6 · 13 R @ 192.3 mm · 1 flag". */
export function said(r, f2fMm) {
  var n = r.risers;
  var flights = r.chain.lead.slice();
  if (r.complete) flights.push(n - sum(r.chain.lead));
  // a rise shown to a tenth of a millimetre
  var rise = (Math.round((f2fMm / n) * 10) / 10).toFixed(1);
  return (
    r.name +
    (flights.length > 1 ? " " + flights.join(" + ") : "") +
    " \u00B7 " +
    n +
    " R @ " +
    rise +
    " mm" +
    (r.flags.length ? " \u00B7 " + r.flags.length + " flag" + (r.flags.length > 1 ? "s" : "") : "")
  );
}

/**
 * A whole stair's chain as the clicks ABCD's Stair tool reads (stair.rs `read`,
 * the description's `trace`): the foot of the first run on the stair's OUTER
 * edge, each run's end, a straight landing's length, a turn's side. Frame mm.
 * A run's end is clicked half a tread past its last riser: ABCD counts a run's
 * whole treads, so a point moved by the description's quantum reads the same.
 */
export function traceClicks(sheet, chain, n) {
  var w = sheet.width;
  var run = sheet.run;
  var d = chain.start;
  var o = leave(startSquare(w, d), STRAIGHT, sheet).origin;
  var first = chain.landings.filter(function (l) {
    return l.turn.kind !== "Straight";
  })[0];
  // a left turn first: the outer edge is the flight's right, a width from its origin
  var p = first && first.turn.side === "Left" ? at(o, 0, d, w, right(d)) : o;
  var pts = [p];
  var flights = chain.lead.concat([n - sum(chain.lead)]);
  var half = Math.floor(run / 2);
  flights.forEach(function (k, i) {
    p = at(p, (k - 1) * run + half, d, 0, right(d));
    pts.push(p);
    var l = chain.landings[i];
    if (!l) return;
    if (l.turn.kind === "Straight") {
      p = at(p, l.along, d, 0, right(d));
    } else {
      var to = l.turn.side === "Right" ? right(d) : left(d);
      p = at(p, 0, d, l.across, to);
      d = l.turn.kind === "Half" ? back(d) : to;
    }
    pts.push(p);
  });
  return pts;
}
