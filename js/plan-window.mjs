/**
 * TakeOffEh — a window placed on the plan (docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 2a, Andy 2026-12-12):
 * where no elevation shows a face (a court, a party-wall return, a set without elevations), its windows are placed
 * on the plan, on the zone's edge, by their two jambs, and named by the architect's tag (W1, F1.A). Their height
 * and sill come later from a typed schedule, by tag (Phase 2b); the description writes them in Phase 2c.
 *
 * A plan window is a polygon of type "plan_window": vertices [jamb, jamb], both on a traced floor's edge (the
 * inside face: the cell is traced to the inside of the wall), and `win` = { host (the floor's id), tag }. No area:
 * it is in no area sum, as a door in a run is not.
 *   Click 1: a jamb, on the floor edge under the pointer (a drawing point near it, a jamb line, taken first),
 *            its position along a square edge on the quantum from line 1 / A.
 *   Click 2: the other jamb, on the same edge, held within its ends.
 * Its nodes stretch it along its edge, on the quantum (door-plan.mjs's dragNode).
 *
 * Pure: page points in, page points out (y down).
 */

import { hostAt, onCentreline } from "./door-plan.mjs";

var FLOORS = ["slab_foundation", "slab_above_grade"];

/** A sheet's traced floors as closed runs (the first vertex again at the end), the windows' hosts. */
export function floorRings(polygons) {
  return (polygons || [])
    .filter(function (p) {
      return (
        p.closed !== false &&
        (p.type || "area") === "area" &&
        FLOORS.indexOf(p.component) >= 0 &&
        p.vertices &&
        p.vertices.length >= 3
      );
    })
    .map(function (p) {
      return { id: p.id, vertices: p.vertices.concat([p.vertices[0]]) };
    });
}

/**
 * A jamb under the pointer: on the nearest floor edge within reach, at `snap` (a drawing's point) when one is
 * given, else the pointer's foot; along a square edge on the quantum. → { host, a, b, at } or null
 */
export function jambAt(rings, pt, reach, snap, lattice) {
  var h = hostAt(rings, pt, reach);
  if (!h) return null;
  return { host: h.id, a: h.a, b: h.b, at: clampTo(onCentreline(snap || pt, h.a, h.b, lattice), h.a, h.b) };
}

/** The second jamb: the pointer's foot on the first jamb's edge, on the quantum, within the edge's ends. */
export function secondJamb(first, pt, lattice) {
  return clampTo(onCentreline(pt, first.a, first.b, lattice), first.a, first.b);
}

/** A point on a–b's line kept between a and b. */
function clampTo(p, a, b) {
  var dx = b.x - a.x;
  var dy = b.y - a.y;
  var l2 = dx * dx + dy * dy;
  if (!l2) return { x: a.x, y: a.y };
  var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  if (t >= 0 && t <= 1) return p;
  return t < 0 ? { x: a.x, y: a.y } : { x: b.x, y: b.y };
}

/** A tag as typed: trimmed, its inner spaces kept; empty is null (untagged). */
export function tidyTag(text) {
  var t = String(text == null ? "" : text).trim();
  return t ? t : null;
}
