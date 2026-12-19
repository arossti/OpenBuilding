/**
 * TakeOffEh — Polygon Measurement Tool
 */

import * as Viewer from "./canvas-viewer.mjs";
import * as ScaleManager from "./scale-manager.mjs";
import {
  POLY_COLORS,
  DEFAULT_DPI,
  M2_TO_FT2,
  AREA_EDGE,
  AREA_FILL,
  WIN_EDGE,
  DOOR_EDGE,
  DOOR_FILL,
  WIN_FILL,
  POLYLINE_EDGE,
  STAIR_EDGE,
  STAIR_REFUSED,
  STAIR_FILL
} from "./config.mjs";
import { leafEnd } from "./door-plan.mjs";

var _polygons = {};
var _activePolyId = null,
  _activePage = 0;
var _colorIdx = 0,
  _nextId = 1,
  _nextWinId = 1,
  _nextDoorId = 1,
  _nextLineId = 1,
  _nextStairId = 1;
// Ids are the time plus a counter: two polygons made in one millisecond (a
// script, or a stamp of copies) must not share one.
var _idSeq = 0;
function _newId(prefix) {
  return prefix + Date.now() + "_" + _idSeq++;
}
var _undoStack = []; // snapshots for undo
var _redoStack = [];
var _onUndoPushCallback = null;

/** Register a callback invoked whenever polygon undo state is pushed. */
// Openings — windows and doors — nest in the wall that contains them and net
// out of its area. A door is a window in every way but its tag and colour.
export function isOpening(type) {
  return type === "window" || type === "door";
}

export function onUndoPush(fn) {
  _onUndoPushCallback = fn;
}

function _pushUndo(pageNum) {
  var polys = _polygons[pageNum] || [];
  _undoStack.push({
    pageNum: pageNum,
    snapshot: JSON.parse(JSON.stringify(polys))
  });
  _redoStack = []; // clear redo on new action
  if (_undoStack.length > 50) _undoStack.shift();
  if (_onUndoPushCallback) _onUndoPushCallback();
}

export function undo() {
  if (_undoStack.length === 0) return false;
  var entry = _undoStack.pop();
  // Save current state to redo
  _redoStack.push({
    pageNum: entry.pageNum,
    snapshot: JSON.parse(JSON.stringify(_polygons[entry.pageNum] || []))
  });
  _polygons[entry.pageNum] = entry.snapshot;
  _activePolyId = null;
  return entry.pageNum;
}

export function redo() {
  if (_redoStack.length === 0) return false;
  var entry = _redoStack.pop();
  _undoStack.push({
    pageNum: entry.pageNum,
    snapshot: JSON.parse(JSON.stringify(_polygons[entry.pageNum] || []))
  });
  _polygons[entry.pageNum] = entry.snapshot;
  _activePolyId = null;
  return entry.pageNum;
}

export function canUndo() {
  return _undoStack.length > 0;
}
export function canRedo() {
  return _redoStack.length > 0;
}

export function startPolygon(pageNum, label, opts) {
  if (!_polygons[pageNum]) _polygons[pageNum] = [];
  _pushUndo(pageNum);
  opts = opts || {};
  var type = opts.type || "area";
  var mode = opts.mode || "net";
  var defaultLabel, id;
  if (type === "window") {
    defaultLabel = "Window " + _nextWinId++;
    id = _newId("win_");
  } else if (type === "door") {
    defaultLabel = "Door " + _nextDoorId++;
    id = _newId("door_");
  } else if (type === "polyline") {
    defaultLabel = "Line " + _nextLineId++;
    id = _newId("line_");
  } else {
    defaultLabel = "Area " + _nextId++;
    id = _newId("poly_");
  }
  _polygons[pageNum].push({
    id: id,
    label: label || defaultLabel,
    vertices: [],
    closed: false,
    type: type,
    mode: mode,
    color: POLY_COLORS[_colorIdx % POLY_COLORS.length],
    // Phase 4b.1 — bridge fields (null when not classified)
    component: opts.component || null,
    depth_m: opts.depth_m != null ? opts.depth_m : null,
    sheet_id: opts.sheet_id || null,
    sheet_class: opts.sheet_class || null,
    assembly_preset: opts.assembly_preset || null,
    // Phase 4b.5 — building vs garage scope (Q23 option B). Defaults to
    // "building"; user flips to "garage" via the Summary Table inline
    // select. Aggregator routes garage-scoped polygons to the garage_*
    // dim counterparts, reusing the same component taxonomy.
    scope: opts.scope === "garage" ? "garage" : "building",
    // "Same size as…" (V4-7): a stamped copy's link to the opening it copies
    // (the first of the family); OBJECTIVE's import groups a family unasked.
    same_as: opts.same_as || null,
    // C7 — wall-candidate positions from shrink-wrap, for edge-scrub
    // snap detents. `{vert: [...x-coords...], horiz: [...y-coords...]}`
    // when the polygon came from Auto-Detect; null for hand-drawn.
    _shrinkCandidates: null,
    _pageNum: pageNum
  });
  _colorIdx++;
  _activePolyId = id;
  _activePage = pageNum;
  return id;
}

export function addVertex(pt) {
  var poly = _getActivePoly();
  if (!poly || poly.closed) return;
  poly.vertices.push({ x: pt.x, y: pt.y });
}

export function closePolygon() {
  var poly = _getActivePoly();
  if (!poly) return;
  // Polylines "finalize" at ≥2 vertices; closed flag means "done drawing",
  // not geometrically closed. Areas/windows need ≥3 to form a polygon.
  var minVerts = poly.type === "polyline" ? 2 : 3;
  if (poly.vertices.length < minVerts) return;
  poly.closed = true;
  _activePolyId = null;
}

export function isNearFirstVertex(pt, thresholdPx) {
  var poly = _getActivePoly();
  if (!poly || poly.vertices.length < 3) return false;
  var first = poly.vertices[0];
  var scale = (DEFAULT_DPI * Viewer.getZoom()) / 72;
  var threshPdf = thresholdPx / scale;
  var dx = pt.x - first.x,
    dy = pt.y - first.y;
  return Math.sqrt(dx * dx + dy * dy) < threshPdf;
}

export function computeAreaPdf(vertices) {
  var n = vertices.length;
  if (n < 3) return 0;
  var area = 0;
  for (var i = 0; i < n; i++) {
    var j = (i + 1) % n;
    area += vertices[i].x * vertices[j].y;
    area -= vertices[j].x * vertices[i].y;
  }
  return Math.abs(area) / 2;
}

export function computePerimeterPdf(vertices, closed) {
  var perim = 0;
  for (var i = 0; i < vertices.length - 1; i++) {
    var dx = vertices[i + 1].x - vertices[i].x;
    var dy = vertices[i + 1].y - vertices[i].y;
    perim += Math.sqrt(dx * dx + dy * dy);
  }
  if (closed && vertices.length > 2) {
    var dx2 = vertices[0].x - vertices[vertices.length - 1].x;
    var dy2 = vertices[0].y - vertices[vertices.length - 1].y;
    perim += Math.sqrt(dx2 * dx2 + dy2 * dy2);
  }
  return perim;
}

/**
 * Ray-casting point-in-polygon test.
 */
export function pointInPolygon(pt, vertices) {
  var inside = false;
  for (var i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    var xi = vertices[i].x,
      yi = vertices[i].y;
    var xj = vertices[j].x,
      yj = vertices[j].y;
    if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Arithmetic-mean centroid of a polygon.
 */
export function centroid(vertices) {
  var cx = 0,
    cy = 0;
  for (var i = 0; i < vertices.length; i++) {
    cx += vertices[i].x;
    cy += vertices[i].y;
  }
  return { x: cx / vertices.length, y: cy / vertices.length };
}

/**
 * Build wall-to-window association map for a page.
 * Windows are assigned to the smallest wall polygon whose boundary
 * contains the window's centroid. Unmatched windows are orphans.
 */
export function buildAssociationMap(pageNum) {
  var polys = _polygons[pageNum] || [];
  var walls = [],
    windowEntries = [];

  // Partition closed polygons — polyIdx is the raw array index for delete/rename.
  // Polylines are linear features (no area), so they don't participate in the
  // wall/window association.
  for (var i = 0; i < polys.length; i++) {
    if (!polys[i].closed) continue;
    if (
      polys[i].type === "polyline" ||
      polys[i].type === "plan_door" ||
      polys[i].type === "plan_window" ||
      polys[i].type === "stair_hole"
    )
      continue;
    var m = getMeasurement(pageNum, i);
    if (!m) continue;
    var entry = { measurement: m, polyIdx: i, vertices: polys[i].vertices };
    if (isOpening(polys[i].type)) {
      windowEntries.push(entry);
    } else {
      entry.children = [];
      walls.push(entry);
    }
  }

  var orphanWindows = [];

  for (var w = 0; w < windowEntries.length; w++) {
    var win = windowEntries[w];
    var winCenter = centroid(win.vertices);
    var bestWall = null;
    var bestArea = Infinity;

    for (var a = 0; a < walls.length; a++) {
      if (pointInPolygon(winCenter, walls[a].vertices)) {
        var wallArea = walls[a].measurement.areaPdf || Infinity;
        if (wallArea < bestArea) {
          bestArea = wallArea;
          bestWall = walls[a];
        }
      }
    }

    if (bestWall) {
      bestWall.children.push({ measurement: win.measurement, polyIdx: win.polyIdx });
    } else {
      orphanWindows.push({ measurement: win.measurement, polyIdx: win.polyIdx });
    }
  }

  return { walls: walls, orphanWindows: orphanWindows };
}

export function getMeasurement(pageNum, polyIdx) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return null;
  var poly = polys[polyIdx];
  if (!poly.closed) return null;
  var calibrated = ScaleManager.isCalibrated(pageNum);

  // Shared bridge fields — null when the polygon has not been classified.
  var bridge = {
    component: poly.component || null,
    depth_m: poly.depth_m != null ? poly.depth_m : null,
    sheet_id: poly.sheet_id || null,
    sheet_class: poly.sheet_class || null,
    assembly_preset: poly.assembly_preset || null,
    scope: poly.scope === "garage" ? "garage" : "building",
    facing: poly.facing || null
  };

  if (poly.type === "plan_door") {
    // A door in a run (js/door-plan.mjs): its width, hinge to strike.
    var wPdf = computePerimeterPdf(poly.vertices, false);
    var wM = ScaleManager.pdfToMetres(pageNum, wPdf);
    return {
      id: poly.id,
      label: poly.label,
      type: "plan_door",
      mode: "net",
      widthM: wM,
      calibrated: calibrated,
      door: poly.door || null,
      component: null,
      scope: bridge.scope
    };
  }

  if (poly.type === "plan_window") {
    // A window on the plan (js/plan-window.mjs): its width, jamb to jamb; no area of its own.
    var jPdf = computePerimeterPdf(poly.vertices, false);
    return {
      id: poly.id,
      label: poly.label,
      type: "plan_window",
      mode: "net",
      widthM: ScaleManager.pdfToMetres(pageNum, jPdf),
      calibrated: calibrated,
      win: poly.win || null,
      component: null,
      scope: bridge.scope
    };
  }

  if (poly.type === "stair_hole") {
    // A stair hole: the rectangle a stair must fit in, [foot's corner, far
    // corner]. Its sides, never an area: it is no floor and no opening.
    var pa = poly.vertices[0];
    var pb = poly.vertices[1] || pa;
    return {
      id: poly.id,
      label: poly.label,
      type: "stair_hole",
      mode: "net",
      drawn: !!(poly.stair && poly.stair.drawn),
      xM: ScaleManager.pdfToMetres(pageNum, Math.abs(pb.x - pa.x)),
      yM: ScaleManager.pdfToMetres(pageNum, Math.abs(pb.y - pa.y)),
      calibrated: calibrated,
      component: null,
      scope: bridge.scope
    };
  }

  if (poly.type === "polyline") {
    // Polylines are linear — length only, no area.
    var lenPdf = computePerimeterPdf(poly.vertices, false);
    var lenM = ScaleManager.pdfToMetres(pageNum, lenPdf);
    return {
      id: poly.id,
      label: poly.label,
      type: "polyline",
      mode: poly.mode || "net",
      lengthM: lenM,
      lengthFt: lenM !== null ? lenM / 0.3048 : null,
      vertexCount: poly.vertices.length,
      perimPdf: lenPdf,
      calibrated: calibrated,
      component: bridge.component,
      depth_m: bridge.depth_m,
      sheet_id: bridge.sheet_id,
      sheet_class: bridge.sheet_class,
      assembly_preset: bridge.assembly_preset,
      scope: bridge.scope
    };
  }

  var areaPdf = computeAreaPdf(poly.vertices);
  var perimPdf = computePerimeterPdf(poly.vertices, true);
  var areaM2 = ScaleManager.pdfAreaToM2(pageNum, areaPdf);
  var perimM = ScaleManager.pdfToMetres(pageNum, perimPdf);
  return {
    id: poly.id,
    label: poly.label,
    type: poly.type || "area",
    mode: poly.mode || "net",
    areaM2: areaM2,
    areaFt2: areaM2 !== null ? areaM2 * M2_TO_FT2 : null,
    perimeterM: perimM,
    vertexCount: poly.vertices.length,
    areaPdf: areaPdf,
    perimPdf: perimPdf,
    calibrated: calibrated,
    facing: bridge.facing,
    component: bridge.component,
    depth_m: bridge.depth_m,
    sheet_id: bridge.sheet_id,
    sheet_class: bridge.sheet_class,
    assembly_preset: bridge.assembly_preset,
    scope: bridge.scope
  };
}

export function getAllMeasurements(pageNum) {
  var polys = _polygons[pageNum] || [];
  var results = [];
  for (var i = 0; i < polys.length; i++) {
    var m = getMeasurement(pageNum, i);
    if (m) results.push(m);
  }
  return results;
}

var _netAreaCache = {}; // populated per draw cycle, keyed by polygon id

export function draw(ctx, pageNum) {
  var polys = _polygons[pageNum] || [];

  // Build net-area cache for walls with child windows
  _netAreaCache = {};
  var assoc = buildAssociationMap(pageNum);
  for (var w = 0; w < assoc.walls.length; w++) {
    var wall = assoc.walls[w];
    if (wall.children.length > 0 && wall.measurement.areaM2 !== null) {
      var netM2 = wall.measurement.areaM2;
      var netFt2 = wall.measurement.areaFt2;
      for (var c = 0; c < wall.children.length; c++) {
        var child = wall.children[c];
        if (child.measurement.areaM2 !== null) {
          if (child.measurement.mode !== "add") {
            netM2 -= child.measurement.areaM2;
            netFt2 -= child.measurement.areaFt2;
          } else {
            netM2 += child.measurement.areaM2;
            netFt2 += child.measurement.areaFt2;
          }
        }
      }
      _netAreaCache[wall.measurement.id] = { netM2: netM2, netFt2: netFt2 };
    }
  }

  for (var i = 0; i < polys.length; i++) _drawPoly(ctx, polys[i]);
}

function _drawPoly(ctx, poly) {
  var verts = poly.vertices;
  if (verts.length === 0) return;
  if (poly.type === "plan_door") {
    // no label on the plan (Andy 2026-12-11: ~60 doors a sheet were illegible); its name stays in the list
    drawPlanDoor(ctx, verts[0], verts[1], (poly.door && poly.door.toward) || null, { nodes: true });
    return;
  }
  if (poly.type === "plan_window") {
    // no tag on the plan (Andy 2026-12-11, #218: labels on areas or zones only); an untagged one is red
    drawPlanWindow(ctx, verts[0], verts[1], { nodes: true, untagged: !(poly.win && poly.win.tag) });
    return;
  }
  if (poly.type === "stair_hole") {
    var fit = _stairFitter ? _stairFitter(poly, poly._pageNum, verts[0], verts[1]) : null;
    // a stair drawn landing to landing draws itself; a hole draws its rectangle and the stair fitted to it
    if (poly.stair && poly.stair.drawn)
      drawDrawnStair(ctx, verts[0], verts[1], { label: poly.label, nodes: true, fit: fit });
    else drawStairHole(ctx, verts[0], verts[1], { label: poly.label, size: _stairSize(poly), nodes: true, fit: fit });
    return;
  }

  ctx.save();

  // Edge colour: cyan for areas, gold for windows, red for polylines (no fill).
  var isWindow = poly.type === "window";
  var isDoor = poly.type === "door";
  var isPolyline = poly.type === "polyline";
  var edgeColor = isPolyline ? POLYLINE_EDGE : isDoor ? DOOR_EDGE : isWindow ? WIN_EDGE : AREA_EDGE;
  var fillColor = isDoor ? DOOR_FILL : isWindow ? WIN_FILL : AREA_FILL;
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = 3;

  ctx.beginPath();
  var p0 = Viewer.pdfToCanvas(verts[0]);
  ctx.moveTo(p0.x, p0.y);
  for (var i = 1; i < verts.length; i++) {
    var pi = Viewer.pdfToCanvas(verts[i]);
    ctx.lineTo(pi.x, pi.y);
  }
  // Polylines never geometrically close or fill — they are linear features.
  if (poly.closed && !isPolyline) {
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
  }
  ctx.stroke();

  // Vertex handles
  for (var j = 0; j < verts.length; j++) {
    var pj = Viewer.pdfToCanvas(verts[j]);
    ctx.beginPath();
    ctx.arc(pj.x, pj.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = j === 0 && !poly.closed && verts.length >= 3 ? "#00ff00" : edgeColor;
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // the pill labels AREAS and ZONES only (Andy 2026-12-11: "label areas or zones only because this is
  // illegible", ~110 runs a sheet); a run draws its line, its name and length stay in the list
  if (poly.closed && verts.length > 0 && !isPolyline) {
    var cx = 0,
      cy = 0;
    for (var k = 0; k < verts.length; k++) {
      cx += verts[k].x;
      cy += verts[k].y;
    }
    var center = Viewer.pdfToCanvas({ x: cx / verts.length, y: cy / verts.length });

    // Measurement text — walls with children show net area.
    var line2 = "",
      line3 = "";
    var areaPdf = computeAreaPdf(verts);
    var areaM2 = ScaleManager.pdfAreaToM2(poly._pageNum || 0, areaPdf);
    var netOverride = _netAreaCache[poly.id];
    if (areaM2 !== null) {
      var displayM2 = netOverride && !isWindow ? netOverride.netM2 : areaM2;
      var displayFt2 = netOverride && !isWindow ? netOverride.netFt2 : areaM2 * M2_TO_FT2;
      line2 = displayM2.toFixed(1) + " m\u00B2" + (netOverride && !isWindow ? " net" : "");
      line3 = displayFt2.toFixed(1) + " ft\u00B2";
    } else {
      line2 = "(uncalibrated)";
    }

    // Background pill — large, high-contrast, 3 lines
    var line1 = poly.label;
    ctx.font = "bold 24px Helvetica Neue, sans-serif";
    var w1 = ctx.measureText(line1).width;
    ctx.font = "20px Helvetica Neue, sans-serif";
    var w2 = ctx.measureText(line2).width;
    var w3 = line3 ? ctx.measureText(line3).width : 0;
    var maxW = Math.max(w1, w2, w3);
    var pillW = maxW + 20;
    var pillH = line3 ? 80 : 58;
    var pillTop = center.y - pillH / 2 - 2;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.beginPath();
    ctx.roundRect(center.x - pillW / 2, pillTop, pillW, pillH, 6);
    ctx.fill();

    // Line 1: label — white
    ctx.font = "bold 24px Helvetica Neue, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    var y1 = pillTop + 22;
    ctx.fillText(line1, center.x, y1);

    // Line 2: metric measurement — cyan for areas, gold for windows.
    ctx.font = "20px Helvetica Neue, sans-serif";
    ctx.fillStyle = isDoor ? DOOR_EDGE : isWindow ? WIN_EDGE : AREA_EDGE;
    var y2 = y1 + 24;
    ctx.fillText(line2, center.x, y2);

    // Line 3: imperial measurement — lighter variant.
    if (line3) {
      ctx.fillStyle = isWindow ? "rgba(255, 215, 0, 0.65)" : "rgba(0, 229, 255, 0.65)";
      var y3 = y2 + 22;
      ctx.fillText(line3, center.x, y3);
    }
  }

  ctx.restore();
}

/**
 * A door as a North American plan draws it: the leaf square to the wall from
 * the hinge, the quarter arc its strike edge sweeps, the opening on the run.
 * Page points in; `o` = { label, nodes (draw the stretch handles), preview }.
 */
export function drawPlanDoor(ctx, hinge, strike, toward, o) {
  o = o || {};
  if (!hinge || !strike || !toward) return;
  var h = Viewer.pdfToCanvas(hinge);
  var s = Viewer.pdfToCanvas(strike);
  var l = Viewer.pdfToCanvas(leafEnd(hinge, strike, toward));
  var r = Math.hypot(s.x - h.x, s.y - h.y);
  if (r < 1) return;
  ctx.save();
  ctx.globalAlpha = o.preview ? 0.75 : 1;
  ctx.strokeStyle = DOOR_EDGE;
  // the opening, on the run
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(h.x, h.y);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // the arc, strike to leaf, the quarter turn
  var a1 = Math.atan2(s.y - h.y, s.x - h.x);
  var a2 = Math.atan2(l.y - h.y, l.x - h.x);
  var d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(h.x, h.y, r, a1, a2, d < 0);
  ctx.stroke();
  // the leaf, square to the wall
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(h.x, h.y);
  ctx.lineTo(l.x, l.y);
  ctx.stroke();
  if (o.nodes) {
    [h, s].forEach(function (p, i) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? DOOR_EDGE : "#fff";
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    });
  }
  if (o.label) {
    var mx = h.x + (s.x - h.x) * 0.55 + (l.x - h.x) * 0.55;
    var my = h.y + (s.y - h.y) * 0.55 + (l.y - h.y) * 0.55;
    ctx.font = "bold 12px Helvetica Neue, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var tw = ctx.measureText(o.label).width;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(mx - tw / 2 - 4, my - 9, tw + 8, 18);
    ctx.fillStyle = DOOR_EDGE;
    ctx.fillText(o.label, mx, my);
  }
  ctx.restore();
}

/**
 * Add a stair hole (the Stair tool, Andy 2026-12-09: a stair is said by the
 * hole it fits in, ABCD chooses the stair): [foot, far], the FIRST corner
 * clicked the foot of the first run, the second its opposite. The order is the
 * meaning, so the two points are kept as clicked. Returns its index.
 */
export function addStairHole(pageNum, foot, far) {
  if (!_polygons[pageNum]) _polygons[pageNum] = [];
  _pushUndo(pageNum);
  _polygons[pageNum].push({
    id: _newId("stair_"),
    label: "Stair " + _nextStairId++,
    vertices: [
      { x: foot.x, y: foot.y },
      { x: far.x, y: far.y }
    ],
    closed: true,
    type: "stair_hole",
    mode: "net",
    color: STAIR_EDGE,
    component: null,
    depth_m: null,
    sheet_id: null,
    sheet_class: null,
    assembly_preset: null,
    scope: "building",
    same_as: null,
    // its own settings, each null for unsaid: regime "Private" | "Public" (null: by the OBC Part), run_m, width_m
    stair: { regime: null, run_m: null, width_m: null },
    _shrinkCandidates: null,
    _pageNum: pageNum
  });
  return _polygons[pageNum].length - 1;
}

/**
 * Add a stair drawn landing to landing (Andy 2026-12-19; js/shared/stair-draw.mjs):
 * [foot, far], the end of its first riser and its last click, with what was
 * clicked between in `drawn` = { axis, start, body, back, pins, sheet } (one stored before
 * the foot was the first click has no `body`, and its first point is its start
 * landing's corner). It is a stair_hole that says its own stair: every rule of
 * a hole's row holds for it (`said` = { run_m, width_m }; a width unsaid is the
 * project's Stair Width). Returns its index.
 */
export function addDrawnStair(pageNum, start, far, drawn, said) {
  var idx = addStairHole(pageNum, start, far);
  var p = _polygons[pageNum][idx];
  p.stair = { regime: null, run_m: said.run_m, width_m: said.width_m, drawn: drawn };
  return idx;
}

/**
 * A stair drawn landing to landing, as its fit gives it in page points
 * (`o.fit` = { start, top, landings, treads (each four corners), walk, text,
 * error, whole, note (said of a stair in hand) }): the clearance squares at its foot and its top dashed, its
 * landings filled, its treads, the walking line. `o` = { label, nodes, preview }.
 */
export function drawDrawnStair(ctx, start, far, o) {
  o = o || {};
  if (!start) return;
  var fit = o.fit || null;
  var edge = fit && fit.error ? STAIR_REFUSED : STAIR_EDGE;
  var quad = function (q) {
    ctx.beginPath();
    q.forEach(function (pt, i) {
      var c = Viewer.pdfToCanvas(pt);
      if (i) ctx.lineTo(c.x, c.y);
      else ctx.moveTo(c.x, c.y);
    });
    ctx.closePath();
  };
  ctx.save();
  ctx.globalAlpha = o.preview ? 0.8 : 1;
  ctx.strokeStyle = edge;
  var box = null; // the stair's extent on the canvas, for its label
  var grow = function (q) {
    q.forEach(function (pt) {
      var c = Viewer.pdfToCanvas(pt);
      box = box
        ? [Math.min(box[0], c.x), Math.min(box[1], c.y), Math.max(box[2], c.x), Math.max(box[3], c.y)]
        : [c.x, c.y, c.x, c.y];
    });
  };
  if (fit && fit.start) {
    [fit.start, fit.top].forEach(function (q) {
      if (!q) return;
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 2;
      quad(q);
      ctx.stroke();
      grow(q);
    });
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    (fit.landings || []).forEach(function (q) {
      ctx.fillStyle = STAIR_FILL;
      quad(q);
      ctx.fill();
      ctx.stroke();
      grow(q);
    });
    (fit.treads || []).forEach(function (q) {
      quad(q);
      ctx.stroke();
      grow(q);
    });
    var wk = (fit.walk || []).map(function (pt) {
      return Viewer.pdfToCanvas(pt);
    });
    if (wk.length > 1) {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wk[0].x, wk[0].y, 5, 0, Math.PI * 2);
      ctx.fillStyle = edge;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(wk[0].x, wk[0].y);
      for (var wi = 1; wi < wk.length; wi++) ctx.lineTo(wk[wi].x, wk[wi].y);
      if (fit.whole) {
        // the way up ends in an arrow at the top of a whole stair
        var we = wk[wk.length - 1];
        var wp = wk[wk.length - 2];
        var wa = Math.atan2(we.y - wp.y, we.x - wp.x);
        ctx.moveTo(we.x - 14 * Math.cos(wa - 0.45), we.y - 14 * Math.sin(wa - 0.45));
        ctx.lineTo(we.x, we.y);
        ctx.lineTo(we.x - 14 * Math.cos(wa + 0.45), we.y - 14 * Math.sin(wa + 0.45));
      }
      ctx.stroke();
    }
  }
  if (o.nodes) {
    // the start corner's node filled, the last click's white (as a door's hinge and strike)
    [start, far].forEach(function (pt, i) {
      if (!pt) return;
      var c = Viewer.pdfToCanvas(pt);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? STAIR_EDGE : "#fff";
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    });
  }
  var said = fit ? fit.error || fit.note || fit.text : null;
  var text = [o.label, said].filter(Boolean).join(" \u00B7 ");
  if (text) {
    var a = Viewer.pdfToCanvas(start);
    var mx = box ? (box[0] + box[2]) / 2 : a.x;
    var my = box ? box[1] - 18 : a.y - 18;
    ctx.globalAlpha = 1;
    ctx.font = "bold 16px Helvetica Neue, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var tw = ctx.measureText(text).width;
    // kept whole on the sheet: a refusal said at a click near its edge is still read
    var cw = ctx.canvas.width / (ctx.getTransform().a || 1);
    mx = Math.max(tw / 2 + 8, Math.min(cw - tw / 2 - 8, mx));
    my = Math.max(14, my);
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(mx - tw / 2 - 6, my - 12, tw + 12, 24);
    ctx.fillStyle = fit && fit.error ? STAIR_REFUSED : STAIR_EDGE;
    ctx.fillText(text, mx, my);
  }
  ctx.restore();
}

/** A stair hole's settings: { regime, run_m, width_m } merged in (null clears one). */
export function setStairHole(pageNum, polyIdx, settings) {
  var p = (_polygons[pageNum] || [])[polyIdx];
  if (!p || p.type !== "stair_hole") return;
  _pushUndo(pageNum);
  p.stair = Object.assign({ regime: null, run_m: null, width_m: null }, p.stair || {}, settings);
}

// The page's stair fitter (app.mjs): (poly, pageNum, foot, far) → the stair a
// hole takes, in page points ({ treads, landings, walk, text } or { error }), or null
var _stairFitter = null;
export function setStairFitter(fn) {
  _stairFitter = fn;
}

// A stair hole's sides, long × short in mm, for its label (null without a scale)
function _stairSize(poly) {
  if (poly.stair && poly.stair.drawn) return null; // a drawn stair says its stair, not a hole's sides
  var a = poly.vertices[0];
  var b = poly.vertices[1];
  if (!a || !b || poly._pageNum == null) return null;
  var x = ScaleManager.pdfToMetres(poly._pageNum, Math.abs(b.x - a.x));
  var y = ScaleManager.pdfToMetres(poly._pageNum, Math.abs(b.y - a.y));
  if (x === null || y === null) return null;
  return Math.round(Math.max(x, y) * 1000) + " \u00D7 " + Math.round(Math.min(x, y) * 1000) + " mm";
}

/**
 * A stair hole: its rectangle, and an arrow from the foot's corner up the
 * longer side (ABCD lays the first run along it; a square: along x), on the
 * side the far corner is. Page points in; `o` = { label, nodes, preview }.
 */
export function drawStairHole(ctx, foot, far, o) {
  o = o || {};
  if (!foot || !far) return;
  var a = Viewer.pdfToCanvas(foot);
  var b = Viewer.pdfToCanvas(far);
  var w = b.x - a.x;
  var h = b.y - a.y;
  if (Math.abs(w) < 1 && Math.abs(h) < 1) return;
  ctx.save();
  ctx.globalAlpha = o.preview ? 0.75 : 1;
  ctx.fillStyle = STAIR_FILL;
  ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(w), Math.abs(h));
  ctx.strokeStyle = STAIR_EDGE;
  ctx.lineWidth = 3;
  if (o.preview) ctx.setLineDash([8, 5]);
  ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(w), Math.abs(h));
  ctx.setLineDash([]);
  var fit = o.fit && !o.fit.error ? o.fit : null;
  if (fit) {
    // the stair ABCD will make (js/shared/stair-fit.mjs, its fit in 2-D): treads, landings, the way up
    var box = function (r) {
      var p = Viewer.pdfToCanvas(r[0]);
      var q = Viewer.pdfToCanvas(r[1]);
      return [Math.min(p.x, q.x), Math.min(p.y, q.y), Math.abs(q.x - p.x), Math.abs(q.y - p.y)];
    };
    ctx.lineWidth = 1.5;
    fit.landings.forEach(function (r) {
      var bx = box(r);
      ctx.fillStyle = STAIR_FILL;
      ctx.fillRect(bx[0], bx[1], bx[2], bx[3]);
      ctx.strokeRect(bx[0], bx[1], bx[2], bx[3]);
    });
    fit.treads.forEach(function (r) {
      var bx = box(r);
      ctx.strokeRect(bx[0], bx[1], bx[2], bx[3]);
    });
    var wk = fit.walk.map(function (p) {
      return Viewer.pdfToCanvas(p);
    });
    if (wk.length > 1) {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wk[0].x, wk[0].y, 5, 0, Math.PI * 2);
      ctx.fillStyle = STAIR_EDGE;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(wk[0].x, wk[0].y);
      for (var wi = 1; wi < wk.length; wi++) ctx.lineTo(wk[wi].x, wk[wi].y);
      var we = wk[wk.length - 1];
      var wp = wk[wk.length - 2];
      var wa = Math.atan2(we.y - wp.y, we.x - wp.x);
      ctx.moveTo(we.x - 14 * Math.cos(wa - 0.45), we.y - 14 * Math.sin(wa - 0.45));
      ctx.lineTo(we.x, we.y);
      ctx.lineTo(we.x - 14 * Math.cos(wa + 0.45), we.y - 14 * Math.sin(wa + 0.45));
      ctx.stroke();
    }
  }
  // no stair yet (no fit): the run's arrow, from the foot along the longer side, a quarter in
  var alongX = Math.abs(far.x - foot.x) >= Math.abs(far.y - foot.y);
  var inset = 0.25;
  var s = alongX ? { x: a.x, y: a.y + h * inset } : { x: a.x + w * inset, y: a.y };
  var e = alongX ? { x: a.x + w * 0.85, y: s.y } : { x: s.x, y: a.y + h * 0.85 };
  var ang = Math.atan2(e.y - s.y, e.x - s.x);
  if (!fit) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
    ctx.moveTo(e.x - 16 * Math.cos(ang - 0.45), e.y - 16 * Math.sin(ang - 0.45));
    ctx.lineTo(e.x, e.y);
    ctx.lineTo(e.x - 16 * Math.cos(ang + 0.45), e.y - 16 * Math.sin(ang + 0.45));
    ctx.stroke();
  }
  if (o.nodes) {
    // the foot's node filled, the far corner's white (as a door's hinge and strike)
    [a, b].forEach(function (p, i) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? STAIR_EDGE : "#fff";
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    });
  }
  if (o.label || o.fit) {
    var said = o.fit ? (o.fit.error ? "no stair fits" : o.fit.text) : o.size;
    var text = [o.label, said].filter(Boolean).join(" \u00B7 ");
    var mx = (a.x + b.x) / 2;
    var my = (a.y + b.y) / 2;
    ctx.font = "bold 18px Helvetica Neue, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var tw = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(mx - tw / 2 - 6, my - 13, tw + 12, 26);
    ctx.fillStyle = o.fit && o.fit.error ? STAIR_REFUSED : STAIR_EDGE;
    ctx.fillText(text, mx, my);
  }
  ctx.restore();
}

/**
 * A window as a plan draws it: two lines along the wall between its jambs (the glazing) and a tick square to the
 * wall at each jamb, drawn in screen pixels so it reads at any zoom. Page points in; `o` = { nodes, preview,
 * untagged (drawn red: its tag is still to type) }.
 */
export function drawPlanWindow(ctx, a, b, o) {
  o = o || {};
  if (!a || !b) return;
  var p = Viewer.pdfToCanvas(a);
  var q = Viewer.pdfToCanvas(b);
  var l = Math.hypot(q.x - p.x, q.y - p.y);
  if (l < 1) return;
  var n = { x: -(q.y - p.y) / l, y: (q.x - p.x) / l };
  ctx.save();
  ctx.globalAlpha = o.preview ? 0.75 : 1;
  ctx.strokeStyle = o.untagged ? STAIR_REFUSED : WIN_EDGE;
  ctx.lineWidth = 1.5;
  [-3, 3].forEach(function (d) {
    ctx.beginPath();
    ctx.moveTo(p.x + n.x * d, p.y + n.y * d);
    ctx.lineTo(q.x + n.x * d, q.y + n.y * d);
    ctx.stroke();
  });
  ctx.lineWidth = 2;
  [p, q].forEach(function (c) {
    ctx.beginPath();
    ctx.moveTo(c.x - n.x * 7, c.y - n.y * 7);
    ctx.lineTo(c.x + n.x * 7, c.y + n.y * 7);
    ctx.stroke();
  });
  if (o.nodes) {
    [p, q].forEach(function (c) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    });
  }
  ctx.restore();
}

/**
 * Add a window on the plan, whole (js/plan-window.mjs): [jamb, jamb] and win = { host (the floor's id), tag }.
 * Returns its index.
 */
export function addPlanWindow(pageNum, a, b, win) {
  if (!_polygons[pageNum]) _polygons[pageNum] = [];
  _pushUndo(pageNum);
  _polygons[pageNum].push({
    id: _newId("pwin_"),
    label: "Window " + _nextWinId++,
    vertices: [
      { x: a.x, y: a.y },
      { x: b.x, y: b.y }
    ],
    closed: true,
    type: "plan_window",
    mode: "net",
    color: WIN_EDGE,
    component: null,
    depth_m: null,
    sheet_id: null,
    sheet_class: null,
    assembly_preset: null,
    scope: "building",
    same_as: null,
    win: { host: win.host, tag: win.tag || null },
    _shrinkCandidates: null,
    _pageNum: pageNum
  });
  return _polygons[pageNum].length - 1;
}

/** A plan window's tag, typed in the sidebar (null: untagged). */
export function setWindowTag(pageNum, polyIdx, tag) {
  var p = (_polygons[pageNum] || [])[polyIdx];
  if (!p || p.type !== "plan_window") return;
  _pushUndo(pageNum);
  p.win = { host: p.win ? p.win.host : null, tag: tag || null };
}

/**
 * A plan window's ruling where it and an elevation's window are one opening and disagree (TAKEOFF-PROJECTED-HOSTS
 * Phase 2c, §4.3): { by: "plan" | "elevation", against: [the elevation windows' "id@page"] }, or null. A retyped
 * tag clears it (setWindowTag): the row it was ruled on is another.
 */
export function ruleWindow(pageNum, polyIdx, ruled) {
  var p = (_polygons[pageNum] || [])[polyIdx];
  if (!p || p.type !== "plan_window") return;
  p.win = { host: p.win ? p.win.host : null, tag: p.win ? p.win.tag : null };
  if (ruled) p.win.ruled = { by: ruled.by, against: ruled.against.slice() };
}

/**
 * Add a door in a run, whole (js/door-plan.mjs): [hinge, strike] and
 * door = { host, toward, product, height_m }. Returns its index.
 */
export function addPlanDoor(pageNum, hinge, strike, door) {
  if (!_polygons[pageNum]) _polygons[pageNum] = [];
  _pushUndo(pageNum);
  _polygons[pageNum].push({
    id: _newId("pdoor_"),
    label: "Door " + _nextDoorId++,
    vertices: [
      { x: hinge.x, y: hinge.y },
      { x: strike.x, y: strike.y }
    ],
    closed: true,
    type: "plan_door",
    mode: "net",
    color: DOOR_EDGE,
    component: null,
    depth_m: null,
    sheet_id: null,
    sheet_class: null,
    assembly_preset: null,
    scope: "building",
    same_as: null,
    door: {
      host: door.host,
      toward: { x: door.toward.x, y: door.toward.y },
      product: door.product || null,
      height_m: door.height_m != null ? door.height_m : null
    },
    _shrinkCandidates: null,
    _pageNum: pageNum
  });
  return _polygons[pageNum].length - 1;
}

/** A door's product (its height with it), set from the sidebar. */
export function setDoorProduct(pageNum, polyIdx, product, height_m) {
  var p = (_polygons[pageNum] || [])[polyIdx];
  if (!p || !p.door) return;
  _pushUndo(pageNum);
  p.door.product = product;
  p.door.height_m = height_m;
}

export function deletePolygon(pageNum, polyIdx) {
  var polys = _polygons[pageNum];
  if (polys && polys[polyIdx]) {
    _pushUndo(pageNum);
    polys.splice(polyIdx, 1);
  }
}

export function deleteLastPolygon(pageNum) {
  var polys = _polygons[pageNum];
  if (polys && polys.length > 0) {
    _pushUndo(pageNum);
    polys.pop();
    _activePolyId = null;
  }
}

export function renamePolygon(pageNum, polyIdx, newLabel) {
  var polys = _polygons[pageNum];
  if (polys && polys[polyIdx]) polys[polyIdx].label = newLabel;
}

// Mutate the bridge-relevant metadata on an existing polygon. Used by the
// inline Tag / Preset selects in the sidebar + Summary Table so a user can
// re-classify a polygon without re-drawing it.
export function setComponent(pageNum, polyIdx, component) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  var was = polys[polyIdx].component || null;
  polys[polyIdx].component = component || null;
  // An assembly belongs to its element type: a re-tag clears it, so a wall's
  // assembly never rides along onto a slab (or onto a tag that takes none).
  if (was !== (component || null) || !_componentCarriesPreset(component)) {
    polys[polyIdx].assembly_preset = null;
    polys[polyIdx].foundation_preset = null;
  }
}

// A basement slab's foundation walls (its perimeter x the basement height):
// their own assembly, beside the slab's.
export function setFoundationPreset(pageNum, polyIdx, preset) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].foundation_preset = preset || null;
}

export function setAssemblyPreset(pageNum, polyIdx, preset) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].assembly_preset = preset || null;
}

// Per-polygon depth (m). Currently meaningful only for `pad_pier` polygons,
// where it multiplies the plan area into a volume via the sumAreaTimesDepth
// aggregator in polygon-map.mjs. Stored as a Number (not string) so the
// aggregator can read directly; null when unset.
export function setDepth(pageNum, polyIdx, depth_m) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  if (depth_m === null || depth_m === undefined || depth_m === "") {
    polys[polyIdx].depth_m = null;
    return;
  }
  var n = Number(depth_m);
  polys[polyIdx].depth_m = isFinite(n) && n > 0 ? n : null;
}

// Component tags whose aggregator consumes `depth_m`. Only `pad_pier` today
// (plan-area × depth → volume). Extending this set tomorrow means adding a
// depth-consuming aggregator path in polygon-map.mjs, not just listing the
// tag here.
var _DEPTH_BEARING_COMPONENTS = {
  pad_pier: true
};

export function componentCarriesDepth(component) {
  return !!(component && _DEPTH_BEARING_COMPONENTS[component]);
}

// Per-polygon scope override: "building" or "garage". Anything else
// (null, undefined, "") normalises to "building" so legacy polygons
// round-trip without code changes elsewhere.
// A wall's facing (North … NorthWest), set in Take Off's summary table. Its
// windows and doors take the same facing (they nest in it).
export function setFacing(pageNum, polyIdx, facing) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].facing = facing || null;
}

export function setTopFloor(pageNum, polyIdx, on) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].top_floor = on === true;
}

// A floor's levels (or a roof plan's): its top above the drawings' datum, one
// storey per level (js/shared/levels.mjs). Metres, low to high; empty clears.
export function setLevels(pageNum, polyIdx, levels) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].levels_m = Array.isArray(levels) && levels.length ? levels.slice() : null;
}

/** A floor's step from its storey's level, signed metres (null or 0: none); ABCD §9.19, Andy 2026-12-11. */
export function setStep(pageNum, polyIdx, step) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].step_m = typeof step === "number" && step !== 0 ? step : null;
}

export function setScope(pageNum, polyIdx, scope) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx].scope = scope === "garage" ? "garage" : "building";
}

var _ASSEMBLY_BEARING_COMPONENTS = {
  wall_exterior: true,
  elevation_view: true,
  wall_party: true,
  wall_interior: true,
  exterior_perimeter: true,
  // Andy 2026-12-04: slabs, floors (interior / adiabatic too) and the roof take
  // an assembly; a basement slab also its foundation walls (foundation_preset)
  slab_foundation: true,
  slab_above_grade: true,
  roof_plan: true
};

export function componentCarriesPreset(component) {
  return _componentCarriesPreset(component);
}

function _componentCarriesPreset(component) {
  return !!(component && _ASSEMBLY_BEARING_COMPONENTS[component]);
}

export function getPolygons(pageNum) {
  return _polygons[pageNum] || [];
}
/** The vertices of the polygon being drawn, or null. */
export function activeVertices() {
  var poly = _getActivePoly();
  return poly ? poly.vertices : null;
}

export function isDrawing() {
  return _activePolyId !== null;
}

/* ── Vertex dragging ──────────────────────────────────── */

var _dragState = null; // { pageNum, polyIdx, vertIdx }

/**
 * Hit-test: find a vertex near the given PDF coordinate.
 * @param {number} pageNum
 * @param {Object} pt — {x, y} in PDF coords
 * @param {number} radiusPdf — search radius in PDF points
 * @returns {Object|null} — { polyIdx, vertIdx, poly } or null
 */
export function hitTestVertex(pageNum, pt, radiusPdf, opts) {
  var polys = _polygons[pageNum] || [];
  // a door's nodes first: they sit on runs, whose vertices are often near
  var order = polys
    .map(function (p, i) {
      return i;
    })
    .sort(function (a, b) {
      var first = function (t) {
        return t === "plan_door" || t === "plan_window" ? 0 : 1;
      };
      return first(polys[a].type) - first(polys[b].type) || a - b;
    });
  for (var oi = 0; oi < order.length; oi++) {
    var i = order[oi];
    if (!polys[i].closed) continue;
    if (opts && opts.skipPolylines && polys[i].type === "polyline") continue;
    var verts = polys[i].vertices;
    for (var j = 0; j < verts.length; j++) {
      var dx = verts[j].x - pt.x;
      var dy = verts[j].y - pt.y;
      if (Math.sqrt(dx * dx + dy * dy) < radiusPdf) {
        return { polyIdx: i, vertIdx: j, poly: polys[i] };
      }
    }
  }
  return null;
}

/**
 * Hit-test: find an edge near the given PDF coordinate.
 * Returns the edge (defined by the index of its first vertex) and
 * the closest point on that edge.
 * @param {number} pageNum
 * @param {Object} pt — {x, y} in PDF coords
 * @param {number} radiusPdf — search radius in PDF points
 * @returns {Object|null} — { polyIdx, edgeIdx, point: {x,y} } or null
 */
export function hitTestEdge(pageNum, pt, radiusPdf, opts) {
  var polys = _polygons[pageNum] || [];
  var best = null;
  var bestDist = radiusPdf;

  for (var i = 0; i < polys.length; i++) {
    // a door's or a stair hole's two points are no edges to insert a vertex on
    if (
      !polys[i].closed ||
      polys[i].type === "plan_door" ||
      polys[i].type === "plan_window" ||
      polys[i].type === "stair_hole"
    )
      continue;
    if (opts && opts.skipPolylines && polys[i].type === "polyline") continue;
    var verts = polys[i].vertices;
    var n = verts.length;
    for (var j = 0; j < n; j++) {
      var k = (j + 1) % n;
      var proj = _projectPointOnSegment(pt, verts[j], verts[k]);
      if (proj.distance < bestDist) {
        bestDist = proj.distance;
        best = { polyIdx: i, edgeIdx: j, point: { x: proj.x, y: proj.y } };
      }
    }
  }
  return best;
}

function _projectPointOnSegment(pt, a, b) {
  var dx = b.x - a.x,
    dy = b.y - a.y;
  var len2 = dx * dx + dy * dy;
  if (len2 === 0) {
    var d = Math.sqrt(Math.pow(pt.x - a.x, 2) + Math.pow(pt.y - a.y, 2));
    return { x: a.x, y: a.y, distance: d };
  }
  var t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len2));
  var px = a.x + t * dx,
    py = a.y + t * dy;
  return { x: px, y: py, distance: Math.sqrt(Math.pow(pt.x - px, 2) + Math.pow(pt.y - py, 2)) };
}

/**
 * Insert a new vertex on an edge of a closed polygon.
 * @param {number} pageNum
 * @param {number} polyIdx
 * @param {number} edgeIdx — index of the first vertex of the edge
 * @param {Object} pt — {x, y} position for the new vertex
 * @returns {number} — the index of the newly inserted vertex
 */
export function insertVertex(pageNum, polyIdx, edgeIdx, pt) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return -1;
  _pushUndo(pageNum);
  var insertIdx = edgeIdx + 1;
  polys[polyIdx].vertices.splice(insertIdx, 0, { x: pt.x, y: pt.y });
  return insertIdx;
}

/**
 * Start dragging a vertex. Saves undo state.
 */
export function startDrag(pageNum, polyIdx, vertIdx) {
  _pushUndo(pageNum);
  var v = ((_polygons[pageNum] || [])[polyIdx] || { vertices: [] }).vertices[vertIdx];
  _dragState = { pageNum: pageNum, polyIdx: polyIdx, vertIdx: vertIdx, from: v ? { x: v.x, y: v.y } : null };
}

/**
 * Move the dragged vertex to a new position.
 */
export function moveDrag(pt) {
  if (!_dragState) return;
  var polys = _polygons[_dragState.pageNum];
  if (!polys || !polys[_dragState.polyIdx]) return;
  polys[_dragState.polyIdx].vertices[_dragState.vertIdx] = { x: pt.x, y: pt.y };
}

/**
 * End the drag. If the dragged vertex is near another vertex on the
 * same polygon, merge them (remove the dragged vertex).
 * @param {number} mergeRadiusPdf — distance threshold for merge
 * @returns {boolean} — true if a merge occurred
 */
export function endDrag(mergeRadiusPdf) {
  if (!_dragState) return false;
  mergeRadiusPdf = mergeRadiusPdf || 5;

  var polys = _polygons[_dragState.pageNum];
  var poly = polys && polys[_dragState.polyIdx];
  var merged = false;

  // A stamped copy reshaped by hand is no longer the same size as its source.
  var moved = poly && _dragState.from && poly.vertices[_dragState.vertIdx];
  if (poly && poly.same_as && moved && (moved.x !== _dragState.from.x || moved.y !== _dragState.from.y))
    poly.same_as = null;

  if (poly && poly.vertices.length > 3) {
    var dragVert = poly.vertices[_dragState.vertIdx];
    var n = poly.vertices.length;

    for (var i = 0; i < n; i++) {
      if (i === _dragState.vertIdx) continue;
      var other = poly.vertices[i];
      var dx = dragVert.x - other.x;
      var dy = dragVert.y - other.y;
      if (Math.sqrt(dx * dx + dy * dy) < mergeRadiusPdf) {
        // Remove the dragged vertex — it collapses onto the other one
        poly.vertices.splice(_dragState.vertIdx, 1);
        merged = true;
        break;
      }
    }
  }

  _dragState = null;
  return merged;
}

export function isDragging() {
  return _dragState !== null;
}

/** What is being dragged: { pageNum, polyIdx, vertIdx, poly } or null. */
export function dragTarget() {
  if (!_dragState) return null;
  var poly = (_polygons[_dragState.pageNum] || [])[_dragState.polyIdx] || null;
  return { pageNum: _dragState.pageNum, polyIdx: _dragState.polyIdx, vertIdx: _dragState.vertIdx, poly: poly };
}

/* ── C7 edge drag (shrink-wrap candidate snap) ────────── */

var _edgeDragState = null; // { pageNum, polyIdx, edgeIdx, origin, axis, v1Idx, v2Idx }

/**
 * Classify a closed-polygon edge as "horizontal" (constant y), "vertical"
 * (constant x), or null (diagonal). Orthogonality tolerance is 0.5 pt to
 * match shrinkWrapBuilding's orthogonal-segment filter.
 */
export function edgeOrientation(poly, edgeIdx) {
  if (!poly || !poly.closed) return null;
  var verts = poly.vertices;
  var n = verts.length;
  if (n < 3 || edgeIdx < 0 || edgeIdx >= n) return null;
  var a = verts[edgeIdx];
  var b = verts[(edgeIdx + 1) % n];
  var dx = Math.abs(b.x - a.x);
  var dy = Math.abs(b.y - a.y);
  if (dy < 0.5 && dx >= 1) return "horizontal";
  if (dx < 0.5 && dy >= 1) return "vertical";
  return null;
}

/** Attach shrink-wrap wall-candidate arrays to an existing polygon. */
export function setShrinkCandidates(pageNum, polyIdx, candidates) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return;
  polys[polyIdx]._shrinkCandidates = candidates || null;
}

export function getShrinkCandidates(pageNum, polyIdx) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return null;
  return polys[polyIdx]._shrinkCandidates || null;
}

/**
 * Start dragging a whole edge perpendicular to itself. Both endpoints
 * move together. Only meaningful for orthogonal edges — caller should
 * check `edgeOrientation()` first. Saves undo state.
 */
export function startEdgeDrag(pageNum, polyIdx, edgeIdx) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) return false;
  var poly = polys[polyIdx];
  var orient = edgeOrientation(poly, edgeIdx);
  if (!orient) return false;
  var v1Idx = edgeIdx;
  var v2Idx = (edgeIdx + 1) % poly.vertices.length;
  var origin = orient === "horizontal" ? poly.vertices[v1Idx].y : poly.vertices[v1Idx].x;
  _pushUndo(pageNum);
  _edgeDragState = {
    pageNum: pageNum,
    polyIdx: polyIdx,
    edgeIdx: edgeIdx,
    axis: orient, // "horizontal" (move in y) | "vertical" (move in x)
    v1Idx: v1Idx,
    v2Idx: v2Idx,
    origin: origin
  };
  return true;
}

/**
 * Free-follow the pointer during edge drag. Updates both endpoints'
 * perpendicular coord to the pointer position; preserves the other
 * coord on each vertex (keeps the edge axis-aligned).
 */
export function moveEdgeDrag(pt) {
  if (!_edgeDragState) return;
  var polys = _polygons[_edgeDragState.pageNum];
  var poly = polys && polys[_edgeDragState.polyIdx];
  if (!poly) return;
  var v1 = poly.vertices[_edgeDragState.v1Idx];
  var v2 = poly.vertices[_edgeDragState.v2Idx];
  if (_edgeDragState.axis === "horizontal") {
    v1.y = pt.y;
    v2.y = pt.y;
  } else {
    v1.x = pt.x;
    v2.x = pt.x;
  }
}

/**
 * End the edge drag. If the polygon has shrink-wrap candidates, snap the
 * edge's perpendicular coord to the nearest candidate — unconditionally.
 * The edge-drag metaphor is "scrub through wall detents," so the edge
 * always settles on a detent. (If the user wants free placement, they
 * click-insert-vertex instead and drag that vertex.) When the polygon
 * has no candidates, leave the free-drag position.
 *
 * @returns {{snapped: boolean, to: number|null}}
 */
export function endEdgeDrag() {
  if (!_edgeDragState) return { snapped: false, to: null };

  var polys = _polygons[_edgeDragState.pageNum];
  var poly = polys && polys[_edgeDragState.polyIdx];
  var result = { snapped: false, to: null };

  if (poly) {
    var v1 = poly.vertices[_edgeDragState.v1Idx];
    var v2 = poly.vertices[_edgeDragState.v2Idx];
    var cands =
      poly._shrinkCandidates && _edgeDragState.axis === "horizontal"
        ? poly._shrinkCandidates.horiz
        : poly._shrinkCandidates && _edgeDragState.axis === "vertical"
          ? poly._shrinkCandidates.vert
          : null;

    if (cands && cands.length > 0) {
      var cur = _edgeDragState.axis === "horizontal" ? v1.y : v1.x;
      var bestDist = Infinity;
      var bestVal = null;
      for (var i = 0; i < cands.length; i++) {
        var d = Math.abs(cands[i] - cur);
        if (d < bestDist) {
          bestDist = d;
          bestVal = cands[i];
        }
      }
      if (bestVal != null) {
        if (_edgeDragState.axis === "horizontal") {
          v1.y = bestVal;
          v2.y = bestVal;
        } else {
          v1.x = bestVal;
          v2.x = bestVal;
        }
        result.snapped = true;
        result.to = bestVal;
      }
    }
  }

  _edgeDragState = null;
  return result;
}

export function isEdgeDragging() {
  return _edgeDragState !== null;
}

/* ── C7d / C7e oculus: offset all edges one step inward or outward ── */

/**
 * For a polygon with shrink-wrap candidates, move every orthogonal edge
 * one detent in the given direction ("inward" toward centroid, or
 * "outward" away). Non-orthogonal edges and polygons without candidates
 * are skipped. The polygon record updates in-place; undo captures the
 * whole offset as one step.
 *
 * Direction is defined per-edge by the sign of (centroid − edge) on the
 * relevant axis — "inward" snaps to the next candidate on the centroid
 * side; "outward" snaps to the next candidate on the far side. Works
 * for arbitrary orthogonal polygons, not just the shrink-wrap rectangle.
 *
 * @returns {{edgesMoved: number, edgesSkipped: number, reason: string|null}}
 */
function _offsetOneStep(pageNum, polyIdx, direction) {
  var polys = _polygons[pageNum];
  if (!polys || !polys[polyIdx]) {
    return { edgesMoved: 0, edgesSkipped: 0, reason: "no polygon" };
  }
  var poly = polys[polyIdx];
  if (!poly.closed) {
    return { edgesMoved: 0, edgesSkipped: 0, reason: "polygon not closed" };
  }
  if (!poly._shrinkCandidates) {
    return { edgesMoved: 0, edgesSkipped: 0, reason: "no candidates on polygon" };
  }
  var inward = direction === "inward";

  var verts = poly.vertices;
  var n = verts.length;
  var cx = 0,
    cy = 0;
  for (var c = 0; c < n; c++) {
    cx += verts[c].x;
    cy += verts[c].y;
  }
  cx /= n;
  cy /= n;

  // Compute each edge's target (x or y) BEFORE mutating, so adjacent
  // edges don't see a partially-offset polygon when reading their
  // endpoints. Then apply all updates in one pass.
  var updates = []; // {vIdx, axis: "x"|"y", value}
  var moved = 0;
  var skipped = 0;

  for (var e = 0; e < n; e++) {
    var orient = edgeOrientation(poly, e);
    if (!orient) {
      skipped += 1;
      continue;
    }
    var v1Idx = e;
    var v2Idx = (e + 1) % n;
    var axisKey = orient === "horizontal" ? "y" : "x";
    var cur = verts[v1Idx][axisKey];
    var centroidOnAxis = axisKey === "y" ? cy : cx;
    // centroidSign is +1 when centroid is at a larger coord than the
    // edge, −1 when smaller, 0 when on-axis. "Inward" follows this
    // sign; "outward" flips it.
    var centroidSign = centroidOnAxis > cur ? 1 : centroidOnAxis < cur ? -1 : 0;
    if (centroidSign === 0) {
      skipped += 1;
      continue;
    }
    var stepSign = inward ? centroidSign : -centroidSign;
    var cands = orient === "horizontal" ? poly._shrinkCandidates.horiz : poly._shrinkCandidates.vert;
    if (!cands || cands.length === 0) {
      skipped += 1;
      continue;
    }
    // Next candidate strictly in step direction, closest to cur.
    // Candidates are sorted ascending from shrink-wrap's _clusterPositions.
    var target = null;
    if (stepSign > 0) {
      for (var i = 0; i < cands.length; i++) {
        if (cands[i] > cur + 0.5) {
          target = cands[i];
          break;
        }
      }
    } else {
      for (var j = cands.length - 1; j >= 0; j--) {
        if (cands[j] < cur - 0.5) {
          target = cands[j];
          break;
        }
      }
    }
    if (target == null) {
      skipped += 1;
      continue;
    }
    updates.push({ vIdx: v1Idx, axis: axisKey, value: target });
    updates.push({ vIdx: v2Idx, axis: axisKey, value: target });
    moved += 1;
  }

  if (moved === 0) {
    var noun = inward ? "inner" : "outer";
    return { edgesMoved: 0, edgesSkipped: skipped, reason: "no edge had an " + noun + " detent to advance to" };
  }

  _pushUndo(pageNum);
  for (var u = 0; u < updates.length; u++) {
    verts[updates[u].vIdx][updates[u].axis] = updates[u].value;
  }
  return { edgesMoved: moved, edgesSkipped: skipped, reason: null };
}

/** C7d — tighten all orthogonal edges one detent inward. */
export function tightenOneStep(pageNum, polyIdx) {
  return _offsetOneStep(pageNum, polyIdx, "inward");
}

/** C7e — loosen all orthogonal edges one detent outward. */
export function loosenOneStep(pageNum, polyIdx) {
  return _offsetOneStep(pageNum, polyIdx, "outward");
}

/**
 * Find the index of the first polygon on `pageNum` that has shrink-wrap
 * candidates (i.e. was placed by Auto-Detect). Used by UI shortcuts
 * that target "the detected polygon" without an explicit selection.
 */
export function findDetectedPolyIdx(pageNum) {
  var polys = _polygons[pageNum] || [];
  for (var i = 0; i < polys.length; i++) {
    if (polys[i]._shrinkCandidates) return i;
  }
  return -1;
}

function _getActivePoly() {
  if (!_activePolyId) return null;
  var polys = _polygons[_activePage] || [];
  for (var i = 0; i < polys.length; i++) {
    if (polys[i].id === _activePolyId) return polys[i];
  }
  return null;
}

export function reset() {
  _polygons = {};
  _activePolyId = null;
  _colorIdx = 0;
  _nextId = 1;
  _nextWinId = 1;
  _nextDoorId = 1;
  _nextLineId = 1;
  _nextStairId = 1;
  _undoStack = [];
  _redoStack = [];
}

/**
 * Load polygons from a saved project (import).
 * Replaces current polygons for the given page and resets counters.
 */
export function loadPolygons(pageNum, polygons) {
  _polygons[pageNum] = (polygons || []).map(function (p) {
    return {
      id: p.id || "poly_" + Date.now(),
      label: p.label || "Area",
      vertices: p.vertices || [],
      closed: p.closed !== false,
      type: p.type || "area",
      mode: p.mode || "net",
      color: POLY_COLORS[_colorIdx++ % POLY_COLORS.length],
      component: p.component || null,
      depth_m: p.depth_m != null ? p.depth_m : null,
      sheet_id: p.sheet_id || null,
      sheet_class: p.sheet_class || null,
      assembly_preset: p.assembly_preset || null,
      scope: p.scope === "garage" ? "garage" : "building",
      facing: p.facing || null,
      top_floor: p.top_floor === true,
      levels_m: Array.isArray(p.levels_m) && p.levels_m.length ? p.levels_m.slice() : null,
      step_m: p.step_m != null ? p.step_m : null,
      same_as: p.same_as || null,
      foundation_preset: p.foundation_preset || null,
      door: p.door || null,
      win: p.win || null,
      stair: p.stair || null,
      _shrinkCandidates: p._shrinkCandidates || null,
      _pageNum: pageNum
    };
  });
  // Update counters to avoid ID collisions
  var areaCount = 0,
    winCount = 0,
    doorCount = 0,
    lineCount = 0,
    stairCount = 0;
  for (var i = 0; i < _polygons[pageNum].length; i++) {
    var t = _polygons[pageNum][i].type;
    if (t === "window" || t === "plan_window") winCount++;
    else if (t === "door" || t === "plan_door") doorCount++;
    else if (t === "polyline") lineCount++;
    else if (t === "stair_hole") stairCount++;
    else areaCount++;
  }
  if (areaCount >= _nextId) _nextId = areaCount + 1;
  if (winCount >= _nextWinId) _nextWinId = winCount + 1;
  if (doorCount >= _nextDoorId) _nextDoorId = doorCount + 1;
  if (lineCount >= _nextLineId) _nextLineId = lineCount + 1;
  if (stairCount >= _nextStairId) _nextStairId = stairCount + 1;
}
