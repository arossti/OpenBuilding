/**
 * TakeOffEh — a door in an interior run, as a plan draws it (2026-12-04).
 *
 * Andy: "the classic NA style, an arc with a leaf/panel line at 90º (spread 1)
 * from the wall it is placed on"; placed "at the hinge side when tracing PDFs,
 * and then a user will need to choose a swing direction, so at minimum this is
 * a 2-click placement"; "a user should be able to pull nodes of a door to
 * stretch its width".
 *
 * A plan door is a polygon of type "plan_door": vertices [hinge, strike], both
 * on its run's centreline, and `door` = { host (the run's id), toward (the unit
 * normal, page points, into the side the leaf swings to), product, height_m }.
 *   Click 1: the hinge, on the run under the pointer, its position along the run
 *            on the quantum from line 1 / A.
 *   Click 2: a point in the quarter the door swings into. Its component ALONG
 *            the run sets the strike jamb's side, ACROSS it the swing side. The
 *            width is the product's; pulling a node stretches it.
 * The building description writes swing and hinge against the run's travel
 * (js/description-export.mjs), so they follow the run, not the page.
 *
 * Pure: page points in, page points out (y down).
 */

import { onLattice } from "./wall-snap.mjs";

// ABCD's standard products (its seed openings.json), so a traced door imports
// as the same product: 914 mm (3'-0"), 2032 (6'-8"), 2134 (7'), on the whole-mm lattice.
export var DOOR_PRODUCTS = [
  {
    id: "generic_interior_door_wood",
    name: "wood_door",
    label: 'Interior 36" × 6\'-8" (wood)',
    width_m: 0.914,
    height_m: 2.032
  },
  {
    id: "generic_interior_door_hollow_metal",
    name: "metal_door",
    label: "Exterior 36\" × 7' (hollow metal)",
    width_m: 0.914,
    height_m: 2.134
  }
];

export function productOf(id) {
  return (
    DOOR_PRODUCTS.filter(function (p) {
      return p.id === id;
    })[0] || null
  );
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}
function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}
function unit(a, b) {
  var dx = b.x - a.x;
  var dy = b.y - a.y;
  var l = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / l, y: dy / l };
}

/**
 * The run segment nearest a point, within reach.
 * @param runs  [{ id, vertices }] (interior runs on the sheet)
 * @returns     { id, seg, a, b, foot, d } or null
 */
export function hostAt(runs, pt, reach) {
  var best = null;
  (runs || []).forEach(function (r) {
    var v = r.vertices || [];
    for (var i = 0; i + 1 < v.length; i++) {
      var a = v[i];
      var b = v[i + 1];
      var ab = sub(b, a);
      var l2 = dot(ab, ab);
      if (!l2) continue;
      var t = Math.max(0, Math.min(1, dot(sub(pt, a), ab) / l2));
      var foot = { x: a.x + t * ab.x, y: a.y + t * ab.y };
      var d = Math.sqrt(dot(sub(pt, foot), sub(pt, foot)));
      if (d <= reach && (!best || d < best.d)) best = { id: r.id, seg: i, a: a, b: b, foot: foot, d: d };
    }
  });
  return best;
}

/**
 * A point on the segment a–b's centreline: the pointer's foot, its position
 * along a square run put on the quantum lattice (wall-snap.mjs's latticeOf).
 */
export function onCentreline(pt, a, b, lattice) {
  var u = unit(a, b);
  var t = dot(sub(pt, a), u);
  var p = { x: a.x + t * u.x, y: a.y + t * u.y };
  if (!lattice) return p;
  if (Math.abs(a.y - b.y) < 1e-6) return { x: onLattice(p.x, lattice.x, lattice.q), y: a.y };
  if (Math.abs(a.x - b.x) < 1e-6) return { x: a.x, y: onLattice(p.y, lattice.y, lattice.q) };
  return p;
}

/** A width in page points, on the quantum when there is one. */
export function widthOnQuantum(widthPt, lattice) {
  return lattice ? Math.max(1, Math.round(widthPt / lattice.q)) * lattice.q : widthPt;
}

/**
 * The door from its hinge (on a–b's centreline) and a point in the quarter it
 * swings into.
 * @returns { hinge, strike, toward }
 */
export function placeDoor(hinge, a, b, pointer, widthPt) {
  var u = unit(a, b);
  var n = { x: -u.y, y: u.x };
  var rel = sub(pointer, hinge);
  var s = dot(rel, u) >= 0 ? 1 : -1;
  var side = dot(rel, n) >= 0 ? 1 : -1;
  return {
    hinge: { x: hinge.x, y: hinge.y },
    strike: { x: hinge.x + s * widthPt * u.x, y: hinge.y + s * widthPt * u.y },
    toward: { x: side * n.x, y: side * n.y }
  };
}

/** The leaf's free end: the hinge, out along `toward` by the door's width. */
export function leafEnd(hinge, strike, toward) {
  var w = Math.sqrt(dot(sub(strike, hinge), sub(strike, hinge)));
  return { x: hinge.x + toward.x * w, y: hinge.y + toward.y * w };
}

/**
 * Where a dragged node lands: on its run's segment (the one through the door),
 * on the quantum, never onto the other node.
 * @param door   the plan_door polygon
 * @param idx    0 = the hinge, 1 = the strike
 * @param run    the host's vertices, or null (then the door's own line)
 */
export function dragNode(door, idx, pt, run, lattice) {
  var h = door.vertices[0];
  var s = door.vertices[1];
  var a = h;
  var b = s;
  if (run) {
    var host = hostAt([{ id: "", vertices: run }], { x: (h.x + s.x) / 2, y: (h.y + s.y) / 2 }, Infinity);
    if (host) {
      a = host.a;
      b = host.b;
    }
  }
  var p = onCentreline(pt, a, b, lattice);
  var other = door.vertices[1 - idx];
  var q = lattice ? lattice.q : 1e-3;
  if (Math.abs(p.x - other.x) < q / 2 && Math.abs(p.y - other.y) < q / 2) return door.vertices[idx];
  return p;
}
