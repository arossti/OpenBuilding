// projected-faces.mjs
// The plan's walls drawn on an elevation (docs/workplans/TAKEOFF-PROJECTED-HOSTS.md, Phase 1b; Andy 2026-12-11:
// "a plan, extruded … should result in a byte-identical wall … Windows then map to these same walls via projective
// geometry"). For each view on an elevation sheet (for now each traced host, read as the view's frame: its facing,
// and which grid lines are its own), each storey's zone faces of that facing, from the zone's floor (its step
// included) to the storey's top, are mapped onto the page: along the face by the view's grid (description-export's
// anchor, inverted), up it by the view's level lines (Phase 1a), else by the host's bottom edge and its Level. The
// face nearest the viewer is solid, a recessed one dashed. The openings inside the view are checked against the
// faces: one whose centre is on no face is named. Pure: no DOM, so node can check it.

import { namedAnchor, sheetAnchor } from "./description-export.mjs";
import { storeysOf } from "./objective/inside-faces.mjs";
import { storeyLevels, storeyAt, checkLevels, ruledOn } from "./shared/level-lines.mjs";

var NORMAL = { North: [0, 1], South: [0, -1], East: [1, 0], West: [-1, 0] };
var VIEW_REACH = 2; // metres: a face this far past the view's own span still belongs to it
var LEVEL_REACH = 1.5; // metres: a level line this far above or below a view's frame belongs to it

/**
 * → { views: [{ label, facing, datum (how its levels were read), faces: [{ x0, x1, y0, y1, solid, storey, zone }],
 *   parapet: [{ x0, x1, y0, y1 }], openings, off: [labels of openings on no face], refused }], refused }
 * (page points, y down), or { refused } for the page as a whole.
 */
export function projectedFaces(project, pageNum) {
  var page = ((project && project.pages) || []).filter(function (p) {
    return p.pageNum === pageNum;
  })[0];
  if (!page) return { refused: "no such page" };
  var upm = page.calibration && page.calibration.pdfUnitsPerMetre;
  if (!upm) return { refused: "the sheet has no scale" };
  var params = (project && project.params) || {};
  var st = storeysOf(project, params);
  if (!st) return { refused: "no floor has a Level: the plan's walls need the storeys" };
  if (st.error) return { refused: st.error };
  if (!st.F) return { refused: "no plan has a grid: the plan's walls are placed by it" };
  var hosts = (page.polygons || []).filter(function (p) {
    return (
      p.closed !== false &&
      p.scope !== "garage" &&
      (p.type || "area") === "area" &&
      p.facing &&
      NORMAL[p.facing] &&
      (p.component === "wall_exterior" || (!p.component && page.classification === "elevation")) &&
      p.vertices &&
      p.vertices.length >= 3
    );
  });
  if (!hosts.length) return { refused: "no view on this sheet: trace its wall (its facing set) to frame it" };
  var levelLines = ((page.grid && page.grid.lines) || []).filter(function (l) {
    return l.fam === "lvl";
  });
  var storeys = storeyLevels(project);
  var chk = checkLevels(levelLines, upm, storeys);
  var badLine = {};
  chk.pairs.forEach(function (p) {
    if (!p.agree && !ruledOn(p)) badLine[p.upper.pos] = badLine[p.lower.pos] = true;
  });
  var parapetM = params.param_parapet_height_m > 0 ? params.param_parapet_height_m : 0;
  return {
    views: hosts.map(function (h) {
      return viewFaces(page, upm, st, h, levelLines, storeys, badLine, parapetM);
    })
  };
}

function viewFaces(page, upm, st, host, levelLines, storeys, badLine, parapetM) {
  var F = st.F;
  var facing = host.facing;
  var nrm = NORMAL[facing];
  var ax = nrm[0] ? 1 : 0; // the face runs along the frame's x (North, South) or y (East, West)
  var axKey = ax === 0 ? "x" : "y";
  var across = ax === 0 ? "y" : "x";
  var out = nrm[1 - ax]; // + or −: which way along the across axis is outward
  var famM = ax === 0 ? F.along : F.across;
  var famNames = ax === 0 ? F.alongNames : F.acrossNames;
  var fromInside = page.classification === "section";
  var lowLeft = (facing === "South" || facing === "East") !== fromInside;
  var view = { label: host.label || "a wall", facing: facing, faces: [], parapet: [], openings: 0, off: [] };
  var anchor = namedAnchor(page, upm, famM, famNames, lowLeft, host) || sheetAnchor(page, upm, famM, lowLeft);
  if (!anchor || anchor.refused) {
    view.refused = anchor ? anchor.refused : "its sheet has no grid";
    return view;
  }
  var xs = host.vertices.map(function (v) {
    return v.x;
  });
  var ys = host.vertices.map(function (v) {
    return v.y;
  });
  var span = [anchor.at(Math.min.apply(null, xs)), anchor.at(Math.max.apply(null, xs))].sort(function (a, b) {
    return a - b;
  });
  // the vertical: the view's level lines (named, not left unruled), else the host's bottom edge and its Level
  var top = Math.min.apply(null, ys);
  var foot = Math.max.apply(null, ys);
  var mine = levelLines.filter(function (l) {
    return (
      l.pos >= top - LEVEL_REACH * upm &&
      l.pos <= foot + LEVEL_REACH * upm &&
      storeyAt(storeys, l.level_m) &&
      !badLine[l.pos]
    );
  });
  var yOf;
  if (mine.length) {
    var datum = mine.reduce(function (a, b) {
      return b.level_m < a.level_m ? b : a;
    });
    yOf = function (z) {
      return datum.pos - (z - datum.level_m) * upm;
    };
    view.datum = "level line " + storeyAt(storeys, datum.level_m).name;
  } else {
    var bottom = host.levels_m && host.levels_m.length ? host.levels_m[0] : st.storeys[st.ground].level;
    yOf = function (z) {
      return foot - (z - bottom) * upm;
    };
    view.datum = "the host's bottom edge (no level line on the view)";
  }
  // each storey's zone faces of this facing, within the view's span
  st.storeys.forEach(function (s, k) {
    var edges = [];
    s.zones.forEach(function (zn) {
      var r = zn.ring;
      for (var i = 0; i < r.length; i++) {
        var a = r[i];
        var b = r[(i + 1) % r.length];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        var nx = dy / len;
        var ny = -dx / len;
        var f = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? "East" : "West") : ny > 0 ? "North" : "South";
        if (f !== facing) continue;
        var lo = Math.min(a[axKey], b[axKey]);
        var hi = Math.max(a[axKey], b[axKey]);
        if (hi < span[0] - VIEW_REACH || lo > span[1] + VIEW_REACH) continue;
        edges.push({ lo: lo, hi: hi, at: (a[across] + b[across]) / 2, zone: zn });
      }
    });
    edges.forEach(function (e) {
      // solid: no face of this storey over its span stands further out
      var solid = !edges.some(function (o) {
        return o !== e && Math.min(o.hi, e.hi) - Math.max(o.lo, e.lo) > 1e-3 && out * o.at > out * e.at + 1e-3;
      });
      var x = [anchor.page(e.lo), anchor.page(e.hi)].sort(function (p, q) {
        return p - q;
      });
      view.faces.push({
        x0: x[0],
        x1: x[1],
        y0: yOf(s.level + s.height),
        y1: yOf(s.level + e.zone.step),
        solid: solid,
        storey: k,
        zone: e.zone.label
      });
      if (parapetM && k === st.storeys.length - 1 && solid)
        view.parapet.push({ x0: x[0], x1: x[1], y0: yOf(s.level + s.height + parapetM), y1: yOf(s.level + s.height) });
    });
  });
  // the openings inside the view: each centre on a face, or named
  (page.polygons || []).forEach(function (o) {
    if ((o.type !== "window" && o.type !== "door") || !o.vertices || o.vertices.length < 3) return;
    var c = centre(o.vertices);
    if (!inside(c, host.vertices)) return;
    view.openings++;
    var on = view.faces.some(function (f) {
      return c.x >= f.x0 - 1 && c.x <= f.x1 + 1 && c.y >= f.y0 - 1 && c.y <= f.y1 + 1;
    });
    if (!on) view.off.push(o.label || o.type);
  });
  return view;
}

function centre(v) {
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
