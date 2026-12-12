/**
 * TakeOffEh — where a polyline's next vertex lands (PR 2 of the trace to
 * the building description, 2026-12-04).
 *
 * Andy: "an ortho constraint lock should be on by default as this Take Off
 * tool is not exact, and so since we're translating to a model in ABCD that
 * IS topologically exact, we might need ... the drawing of polylines to snap
 * into some discrete grid". So a wall run is drawn on CENTRELINES, as the
 * building description writes it (ABCD G1), and each vertex is
 * placed, axis by axis:
 *   1. ortho: the axis across the segment keeps the previous vertex's value
 *      (Shift releases it for one click);
 *   2. otherwise, within reach, the best of: a grid line on this sheet;
 *      another run's centreline, so an end lands ON it and the description
 *      reads a T or an L (ABCD's junction rule); the sheet's own
 *      drawn grid, a poché core or a wall's centre (js/grid-tool.mjs's
 *      snapTargets), rounded onto the quantum;
 *   3. otherwise the quantum lattice from line 1 / A (whole mm).
 * Without a grid on the sheet there is no lattice: steps 1 and 2 only.
 *
 * Pure: page points in, page points out (y down).
 */

/**
 * @param raw  the pointer, page points
 * @param o    { prev: {x,y}|null, ortho: bool, reach: page points,
 *               grid: page.grid | null, runs: [[{x,y}…]] (other runs on the sheet),
 *               sheet: { v: [{pos, rank, from, to}], h: [...] } | null,
 *               quantumPt: the quantum in page points | null }
 * @returns    { x, y, how: { x: string, y: string } }
 */
export function snapWallPoint(raw, o) {
  var reach = o.reach;
  var lines = ((o.grid && o.grid.lines) || []).filter(function (l) {
    return !l.dir;
  });
  var lattice = latticeOf(o.grid, o.quantumPt);
  var out = { x: raw.x, y: raw.y, how: { x: "free", y: "free" } };
  var lock = null; // the axis held by ortho
  if (o.prev && o.ortho) {
    lock = Math.abs(raw.x - o.prev.x) >= Math.abs(raw.y - o.prev.y) ? "y" : "x";
    out[lock] = o.prev[lock];
    out.how[lock] = "ortho";
  }
  ["x", "y"].forEach(function (ax) {
    if (ax === lock) return;
    var other = ax === "x" ? "y" : "x";
    var at = out[other]; // where along the other axis the vertex stands
    var best = null;
    function offer(pos, rank, how, exact) {
      var d = Math.abs(pos - raw[ax]);
      if (d > reach) return;
      if (!best || rank < best.rank || (rank === best.rank && d < best.d))
        best = { pos: pos, rank: rank, how: how, exact: exact, d: d };
    }
    // 0: a grid line of this sheet (a ring stands on them)
    lines.forEach(function (l) {
      if (l.fam === "lvl") return; // a level line marks a storey on an elevation, never a wall's place
      if ((ax === "x") === (l.fam === "num")) offer(l.pos, 0, "grid", true);
    });
    // 1: another run's centreline across this axis, where it spans
    (o.runs || []).forEach(function (run) {
      for (var i = 0; i + 1 < run.length; i++) {
        var a = run[i];
        var b = run[i + 1];
        if (a[ax] !== b[ax]) continue;
        var lo = Math.min(a[other], b[other]);
        var hi = Math.max(a[other], b[other]);
        if (at >= lo - reach && at <= hi + reach) offer(a[ax], 1, "run", true);
      }
      // a run's end, for lining up
      [run[0], run[run.length - 1]].forEach(function (p) {
        if (Math.abs(p[other] - at) <= reach) offer(p[ax], 1, "run end", true);
      });
    });
    // 2: the sheet's own drawn grid, cores and wall centres (faces never)
    var list = o.sheet ? (ax === "x" ? o.sheet.v : o.sheet.h) : [];
    (list || []).forEach(function (t) {
      if (t.rank > 2) return;
      if (t.from !== undefined && (at < t.from - reach || at > t.to + reach)) return;
      offer(t.pos, 2, t.rank === 0 ? "sheet grid" : t.rank === 1 ? "core" : "wall centre", false);
    });
    if (best) {
      out[ax] = best.exact || !lattice ? best.pos : onLattice(best.pos, lattice[ax], lattice.q);
      out.how[ax] = best.how;
    } else if (lattice) {
      out[ax] = onLattice(raw[ax], lattice[ax], lattice.q);
      out.how[ax] = "quantum";
    }
  });
  return out;
}

/**
 * The quantum lattice from line 1 / A, whichever corner names them:
 * { x, y, q } in page points, or null without a quantum or a square grid.
 */
export function latticeOf(grid, quantumPt) {
  if (!quantumPt) return null;
  var lines = ((grid && grid.lines) || []).filter(function (l) {
    return !l.dir;
  });
  var nums = lines.filter(function (l) {
    return l.fam === "num";
  });
  var lets = lines.filter(function (l) {
    return l.fam === "let";
  });
  if (!nums.length || !lets.length) return null;
  var corner = (grid && grid.corner) || "bl";
  var fromRight = corner === "br" || corner === "tr";
  var fromTop = corner === "tl" || corner === "tr";
  var ox = nums.reduce(
    function (m, l) {
      return fromRight ? Math.max(m, l.pos) : Math.min(m, l.pos);
    },
    fromRight ? -Infinity : Infinity
  );
  var oy = lets.reduce(
    function (m, l) {
      return fromTop ? Math.min(m, l.pos) : Math.max(m, l.pos);
    },
    fromTop ? Infinity : -Infinity
  );
  return { x: ox, y: oy, q: quantumPt };
}

export function onLattice(v, origin, q) {
  return origin + Math.round((v - origin) / q) * q;
}
