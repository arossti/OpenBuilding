/**
 * TakeOffEh — PDF → DXF export (pure: no pdfjs, no DOM, no fetch)
 *
 * Turns one calibrated sheet's vectors into a DXF at true scale, with what the
 * PDF drew sorted onto layers a CAD (or ABCD's DXF-IN) can hide one by one:
 *
 *   WALLS          wall faces: long straight lines paired a wall's thickness apart
 *   LINES-HEAVY    the heaviest weight that is not a wall face (title block, cut lines)
 *   LINES-MEDIUM   the middle weights (doors, windows, casework, fixtures)
 *   LINES-LIGHT    the finest weights (furniture, grid, dimension lines)
 *   DASHES         short straight strokes in a row (hidden lines, dimension leaders)
 *   TEXT           glyphs: small marks clustered into words
 *   HATCH          small marks and squiggles packed into a band (insulation, tile)
 *   SOLID          dark filled regions that are not strokes (arrowheads, columns)
 *   POCHE-xxxxxx   neutral grey fills (the wall poché), one layer per grey
 *   FILL-xxxxxx    tinted fills (suite colours), one layer per colour
 *   MASK-WHITE     white fills (the plotter's knock-outs)
 *   SHEET          the sheet's border
 *
 * The sheets this was built on (CAD plots run through a PDF printer) have no
 * strokes at all: every line is a black FILLED outline of the stroke, its
 * edges staircased to the plotter's grid. So a dark, thin filled shape is read
 * back as a stroke: its width is 2·area / perimeter, and its centreline is the
 * average of its two long sides. True stroked paths keep their own centreline
 * and line width. Both kinds then meet the same layer rules.
 *
 * Fills are triangulated by some plotters; same-colour fills are merged by
 * cancelling the edges they share, so a wall's poché arrives as its outline.
 *
 * Coordinates arrive in canvas space at viewport scale 1 (PDF points, y down),
 * the space ScaleManager's pdfUnitsPerMetre is measured in. The writer flips y
 * and scales to real units: millimetres ($INSUNITS 4), or inches ($INSUNITS 1)
 * for a sheet calibrated in feet or inches.
 *
 * Entities written: LINE, LWPOLYLINE (closed flag 70 = 1). No HATCH or SOLID
 * entities: fills travel as closed outlines on their own layers.
 *
 * Consumed by js/app.mjs (browser, lib/pdf.min.mjs 4.9) and
 * schema/scripts/pdf-to-dxf.mjs (node, npm pdfjs-dist 5.x).
 */

// pdfjs 5.x inline DrawOPS (see geometry-walk.mjs).
var D_MOVE = 0;
var D_LINE = 1;
var D_CURVE = 2;
var D_QUAD = 3;
var D_CLOSE = 4;

var CURVE_STEPS = 8;

/* ── Defaults (canvas units = PDF points at scale 1) ──────────────────── */

export var DEFAULTS = {
  thinMax: 2.0, // a dark fill thinner than this (2·A/P) is an outlined stroke
  simplifyTol: 0.12, // staircase tolerance for kept outlines (pt)
  textMax: 14, // a glyph is no longer than this (pt)
  textMinMembers: 2, // a word has at least this many marks
  dashMax: 9, // a dash is a straight stroke no longer than this (pt)
  hatchMaxMark: 6, // a hatch mark is no longer than this (pt)
  hatchMinMarks: 12, // a pack of tiny marks this large is hatch
  wallMin: 0.07, // a wall is at least this thick (m)
  wallMax: 0.4, // and at most this thick (m)
  wallMinLength: 0.6, // a wall face is at least this long (m)
  dropLayers: [] // layers to leave out of the file
};

/* ── 1. The styled walk ───────────────────────────────────────────────── */

/**
 * Walk a pdf.js operator list, keeping what the default walk throws away:
 * the paint (fill / stroke), fill and stroke colours, and the line width.
 *
 * @returns {Array<Shape>} shape = { contours: [[{x,y}]], fill: "#rrggbb"|null,
 *   stroke: "#rrggbb"|null, lw: canvas units, curves: n }
 */
export function walkStyled(operatorList, vpTx, OPS) {
  var gs = { ctm: [1, 0, 0, 1, 0, 0], fill: "#000000", stroke: "#000000", lw: 1 };
  var stack = [];
  var shapes = [];
  var pending = []; // contours of the path being built (4.x paints in a later op)
  var pendingCurves = 0;
  var cur = null;
  var cx = 0;
  var cy = 0;
  var sx = 0;
  var sy = 0;

  var PAINT_FILL = {};
  var PAINT_STROKE = {};
  [OPS.fill, OPS.eoFill].forEach(function (k) {
    PAINT_FILL[k] = true;
  });
  [OPS.stroke, OPS.closeStroke].forEach(function (k) {
    PAINT_STROKE[k] = true;
  });
  [OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].forEach(function (k) {
    PAINT_FILL[k] = true;
    PAINT_STROKE[k] = true;
  });

  function m(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5]
    ];
  }
  function tp(x, y) {
    var c = gs.ctm;
    var px = c[0] * x + c[2] * y + c[4];
    var py = c[1] * x + c[3] * y + c[5];
    return { x: vpTx[0] * px + vpTx[2] * py + vpTx[4], y: vpTx[1] * px + vpTx[3] * py + vpTx[5] };
  }
  function lwScale() {
    var t = m(vpTx, gs.ctm);
    return Math.sqrt(Math.abs(t[0] * t[3] - t[1] * t[2]));
  }
  function endContour() {
    if (cur && cur.length >= 2) pending.push(cur);
    cur = null;
  }
  function moveTo(x, y) {
    endContour();
    cx = x;
    cy = y;
    sx = x;
    sy = y;
    cur = [tp(x, y)];
  }
  function lineTo(x, y) {
    if (!cur) cur = [tp(cx, cy)];
    cur.push(tp(x, y));
    cx = x;
    cy = y;
  }
  function curveTo(x1, y1, x2, y2, x3, y3) {
    if (!cur) cur = [tp(cx, cy)];
    var x0 = cx;
    var y0 = cy;
    for (var s = 1; s <= CURVE_STEPS; s++) {
      var t = s / CURVE_STEPS;
      var u = 1 - t;
      var a = u * u * u;
      var b = 3 * u * u * t;
      var c = 3 * u * t * t;
      var d = t * t * t;
      cur.push(tp(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3));
    }
    cx = x3;
    cy = y3;
    pendingCurves++;
  }
  function closePath() {
    if (cur && cur.length >= 2) {
      var first = cur[0];
      var last = cur[cur.length - 1];
      if (first.x !== last.x || first.y !== last.y) cur.push({ x: first.x, y: first.y });
    }
    endContour();
    cx = sx;
    cy = sy;
  }
  function rect(x, y, w, h) {
    moveTo(x, y);
    lineTo(x + w, y);
    lineTo(x + w, y + h);
    lineTo(x, y + h);
    closePath();
  }
  function paint(op) {
    endContour();
    var isFill = !!PAINT_FILL[op];
    var isStroke = !!PAINT_STROKE[op];
    if ((isFill || isStroke) && pending.length) {
      shapes.push({
        contours: pending,
        fill: isFill ? gs.fill : null,
        stroke: isStroke ? gs.stroke : null,
        lw: isStroke ? Math.max(gs.lw, 0) * lwScale() : 0,
        curves: pendingCurves
      });
    }
    pending = [];
    pendingCurves = 0;
  }

  var fnArray = operatorList.fnArray;
  var argsArray = operatorList.argsArray;
  for (var i = 0; i < fnArray.length; i++) {
    var fn = fnArray[i];
    var args = argsArray[i];
    if (fn === OPS.save) {
      stack.push({ ctm: gs.ctm.slice(), fill: gs.fill, stroke: gs.stroke, lw: gs.lw });
    } else if (fn === OPS.restore) {
      if (stack.length) gs = stack.pop();
    } else if (fn === OPS.transform) {
      gs.ctm = m(gs.ctm, args);
    } else if (fn === OPS.setLineWidth) {
      gs.lw = args[0];
    } else if (fn === OPS.setGState) {
      (args[0] || []).forEach(function (kv) {
        if (kv[0] === "LW") gs.lw = kv[1];
      });
    } else if (fn === OPS.setFillRGBColor) {
      gs.fill = hexOf(args);
    } else if (fn === OPS.setStrokeRGBColor) {
      gs.stroke = hexOf(args);
    } else if (fn === OPS.setFillGray) {
      gs.fill = hexOf([args[0] * 255, args[0] * 255, args[0] * 255]);
    } else if (fn === OPS.setStrokeGray) {
      gs.stroke = hexOf([args[0] * 255, args[0] * 255, args[0] * 255]);
    } else if (fn === OPS.constructPath) {
      if (Array.isArray(args[0])) {
        walkV4(args[0], args[1]);
      } else {
        walkV5(args[1]);
        paint(args[0]);
      }
    } else if (fn === OPS.rectangle) {
      rect(args[0], args[1], args[2], args[3]);
    } else if (fn === OPS.moveTo) {
      moveTo(args[0], args[1]);
    } else if (fn === OPS.lineTo) {
      lineTo(args[0], args[1]);
    } else if (fn === OPS.closePath) {
      closePath();
    } else if (PAINT_FILL[fn] || PAINT_STROKE[fn] || fn === OPS.endPath) {
      if (fn === OPS.closeStroke || fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) closePath();
      paint(fn);
    }
  }
  return shapes;

  function walkV4(subOps, coords) {
    var ci = 0;
    for (var s = 0; s < subOps.length; s++) {
      var op = subOps[s];
      if (op === OPS.moveTo) {
        moveTo(coords[ci], coords[ci + 1]);
        ci += 2;
      } else if (op === OPS.lineTo) {
        lineTo(coords[ci], coords[ci + 1]);
        ci += 2;
      } else if (op === OPS.curveTo) {
        curveTo(coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3], coords[ci + 4], coords[ci + 5]);
        ci += 6;
      } else if (op === OPS.curveTo2) {
        // "v": the first control point is the current point
        curveTo(cx, cy, coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3]);
        ci += 4;
      } else if (op === OPS.curveTo3) {
        // "y": the second control point is the end point
        curveTo(coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3], coords[ci + 2], coords[ci + 3]);
        ci += 4;
      } else if (op === OPS.rectangle) {
        rect(coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3]);
        ci += 4;
      } else if (op === OPS.closePath) {
        closePath();
      }
    }
  }
  function walkV5(bufWrap) {
    var buf = bufWrap && bufWrap.length === 1 ? bufWrap[0] : bufWrap;
    if (!buf || typeof buf.length !== "number") return;
    var j = 0;
    while (j < buf.length) {
      var op = buf[j++];
      if (op === D_MOVE) {
        moveTo(buf[j], buf[j + 1]);
        j += 2;
      } else if (op === D_LINE) {
        lineTo(buf[j], buf[j + 1]);
        j += 2;
      } else if (op === D_CURVE) {
        curveTo(buf[j], buf[j + 1], buf[j + 2], buf[j + 3], buf[j + 4], buf[j + 5]);
        j += 6;
      } else if (op === D_QUAD) {
        // raise the quadratic to a cubic
        var qx = buf[j];
        var qy = buf[j + 1];
        var ex = buf[j + 2];
        var ey = buf[j + 3];
        curveTo(
          cx + (2 / 3) * (qx - cx),
          cy + (2 / 3) * (qy - cy),
          ex + (2 / 3) * (qx - ex),
          ey + (2 / 3) * (qy - ey),
          ex,
          ey
        );
        j += 4;
      } else if (op === D_CLOSE) {
        closePath();
      } else {
        return; // unknown opcode: stop before reading coords out of step
      }
    }
  }
}

function hexOf(args) {
  if (typeof args[0] === "string") return args[0].toLowerCase();
  function h(v) {
    var n = Math.max(0, Math.min(255, Math.round(v)));
    return (n < 16 ? "0" : "") + n.toString(16);
  }
  return "#" + h(args[0]) + h(args[1]) + h(args[2]);
}

function rgbOf(hex) {
  var n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ── 2. Geometry helpers ──────────────────────────────────────────────── */

function signedArea(c) {
  var a = 0;
  for (var i = 0, n = c.length; i < n; i++) {
    var p = c[i];
    var q = c[(i + 1) % n];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function perimeter(c, closed) {
  var s = 0;
  var n = c.length;
  for (var i = 0; i < n - 1; i++) s += dist(c[i], c[i + 1]);
  if (closed && n > 2) s += dist(c[n - 1], c[0]);
  return s;
}

function dist(p, q) {
  var dx = p.x - q.x;
  var dy = p.y - q.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function bboxOf(pts) {
  var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    if (p.x < b.x0) b.x0 = p.x;
    if (p.y < b.y0) b.y0 = p.y;
    if (p.x > b.x1) b.x1 = p.x;
    if (p.y > b.y1) b.y1 = p.y;
  }
  return b;
}

function dedupe(c) {
  var out = [];
  for (var i = 0; i < c.length; i++) {
    var p = c[i];
    var q = out[out.length - 1];
    if (!q || Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.y - q.y) > 1e-6) out.push(p);
  }
  if (out.length > 2) {
    var f = out[0];
    var l = out[out.length - 1];
    if (Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.y - l.y) < 1e-6) out.pop();
  }
  return out;
}

/** Douglas–Peucker on an open chain (iterative). */
export function simplify(pts, tol) {
  var n = pts.length;
  if (n <= 2) return pts.slice();
  var keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  var stack = [[0, n - 1]];
  var tol2 = tol * tol;
  while (stack.length) {
    var seg = stack.pop();
    var a = pts[seg[0]];
    var b = pts[seg[1]];
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    var best = -1;
    var bestD = tol2;
    for (var i = seg[0] + 1; i < seg[1]; i++) {
      var p = pts[i];
      var d2;
      if (len2 === 0) {
        d2 = (p.x - a.x) * (p.x - a.x) + (p.y - a.y) * (p.y - a.y);
      } else {
        var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        var ex = a.x + t * dx - p.x;
        var ey = a.y + t * dy - p.y;
        d2 = ex * ex + ey * ey;
      }
      if (d2 > bestD) {
        bestD = d2;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([seg[0], best], [best, seg[1]]);
    }
  }
  var out = [];
  for (var k = 0; k < n; k++) if (keep[k]) out.push(pts[k]);
  return out;
}

/** Douglas–Peucker on a closed ring: split at the two farthest-apart vertices. */
function simplifyRing(c, tol) {
  if (c.length <= 3) return c.slice();
  var tips = farthestPair(c);
  var a = tips[0];
  var b = tips[1];
  var c1 = slice(c, a, b);
  var c2 = slice(c, b, a);
  var s1 = simplify(c1, tol);
  var s2 = simplify(c2, tol);
  return s1.concat(s2.slice(1, -1));
}

function slice(c, from, to) {
  var out = [];
  var n = c.length;
  for (var i = from; ; i = (i + 1) % n) {
    out.push(c[i]);
    if (i === to) break;
  }
  return out;
}

function farthestPair(c) {
  var a = farthestFrom(c, c[0]);
  var b = farthestFrom(c, c[a]);
  return a < b ? [a, b] : [b, a];
}

function farthestFrom(c, p) {
  var best = 0;
  var bd = -1;
  for (var i = 0; i < c.length; i++) {
    var dx = c[i].x - p.x;
    var dy = c[i].y - p.y;
    var d = dx * dx + dy * dy;
    if (d > bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function cumLen(pts) {
  var out = [0];
  for (var i = 1; i < pts.length; i++) out.push(out[i - 1] + dist(pts[i - 1], pts[i]));
  return out;
}

function pointAt(pts, cum, s) {
  var n = pts.length;
  if (s <= 0) return pts[0];
  if (s >= cum[n - 1]) return pts[n - 1];
  var lo = 0;
  var hi = n - 1;
  while (hi - lo > 1) {
    var mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  var seg = cum[hi] - cum[lo] || 1;
  var t = (s - cum[lo]) / seg;
  return { x: pts[lo].x + t * (pts[hi].x - pts[lo].x), y: pts[lo].y + t * (pts[hi].y - pts[lo].y) };
}

/**
 * The centreline of an outlined stroke: split the outline at its two tips,
 * simplify both sides past the stroke's own width (which removes the
 * staircase and the caps' rounding), then average the sides by arc length.
 * The round caps reach w/2 past the true end; the ends are pulled back by it.
 */
function centreline(c, w) {
  if (c.length < 3) return c.slice();
  var tips = farthestPair(c);
  var tol = Math.max(0.6 * w, 0.2);
  var sideA = simplify(slice(c, tips[0], tips[1]), tol);
  var sideB = simplify(slice(c, tips[1], tips[0]), tol).reverse();
  var ca = cumLen(sideA);
  var cb = cumLen(sideB);
  var la = ca[ca.length - 1] || 1;
  var lb = cb[cb.length - 1] || 1;
  var ts = [];
  ca.forEach(function (s) {
    ts.push(s / la);
  });
  cb.forEach(function (s) {
    ts.push(s / lb);
  });
  ts.sort(function (p, q) {
    return p - q;
  });
  var mid = [];
  var last = -1;
  ts.forEach(function (t) {
    if (t - last < 1e-4) return;
    last = t;
    var p = pointAt(sideA, ca, t * la);
    var q = pointAt(sideB, cb, t * lb);
    mid.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  });
  // A true sausage has two sides a stroke-width apart all the way along. A
  // network of joined strokes (a bed, a stair) does not: give up on it.
  var lim = 1.5 * w + 2 * tol;
  for (var i = 0; i < sideA.length; i++) {
    if (distToChain(sideA[i], sideB) > lim) return null;
  }
  for (var j = 0; j < sideB.length; j++) {
    if (distToChain(sideB[j], sideA) > lim) return null;
  }
  mid = simplify(mid, Math.max(0.25 * w, 0.08));
  return trimEnds(mid, w / 2);
}

function distToChain(p, c) {
  var bd = Infinity;
  for (var i = 0; i < c.length - 1; i++) {
    var d = distToSeg(p, c[i], c[i + 1]);
    if (d < bd) bd = d;
  }
  return c.length === 1 ? dist(p, c[0]) : bd;
}

function distToSeg(p, a, b) {
  var dx = b.x - a.x;
  var dy = b.y - a.y;
  var l2 = dx * dx + dy * dy;
  var t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var ex = a.x + t * dx - p.x;
  var ey = a.y + t * dy - p.y;
  return Math.sqrt(ex * ex + ey * ey);
}

function trimEnds(pts, d) {
  if (pts.length < 2 || d <= 0) return pts;
  var out = pts.slice();
  var a = out[0];
  var b = out[1];
  var lab = dist(a, b);
  var total = perimeter(out, false);
  if (total <= 3 * d) return out;
  if (lab > 2 * d) out[0] = { x: a.x + ((b.x - a.x) * d) / lab, y: a.y + ((b.y - a.y) * d) / lab };
  var n = out.length;
  var y = out[n - 1];
  var x = out[n - 2];
  var lxy = dist(x, y);
  if (lxy > 2 * d) out[n - 1] = { x: y.x + ((x.x - y.x) * d) / lxy, y: y.y + ((x.y - y.y) * d) / lxy };
  return out;
}

/** The midline between a stroked ring's outer and inner outlines. */
function ringMidline(outer, inner, w) {
  var tol = Math.max(0.6 * w, 0.2);
  var o = simplifyRing(outer, tol);
  var ii = simplifyRing(inner, tol);
  var lim = 1.5 * w + 2 * tol;
  var out = [];
  for (var k = 0; k < o.length; k++) {
    var q = nearestOnRing(ii, o[k]);
    if (dist(o[k], q) > lim) return null;
    out.push({ x: (o[k].x + q.x) / 2, y: (o[k].y + q.y) / 2 });
  }
  for (var m = 0; m < ii.length; m++) {
    if (dist(ii[m], nearestOnRing(o, ii[m])) > lim) return null;
  }
  return simplifyRing(out, Math.max(0.25 * w, 0.08));
}

function nearestOnRing(r, p) {
  var best = null;
  var bd = Infinity;
  for (var i = 0, n = r.length; i < n; i++) {
    var a = r[i];
    var b = r[(i + 1) % n];
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var q = { x: a.x + t * dx, y: a.y + t * dy };
    var d = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

function contains(b, a) {
  return a.x0 >= b.x0 && a.y0 >= b.y0 && a.x1 <= b.x1 && a.y1 <= b.y1;
}

function pointInRing(p, r) {
  var inside = false;
  for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
    var a = r[i];
    var b = r[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/* ── 3. Fills: merge same-colour pieces by their shared edges ─────────── */

/**
 * Union of a colour's fill pieces where they share edges exactly (plotters
 * triangulate fills). Edges seen twice, either way round, are interior and
 * cancel; what remains is chained into closed outlines. A piece that does
 * not chain cleanly is kept as drawn.
 */
function mergeFills(contours) {
  var Q = 1000; // key precision: 0.001 pt
  function key(p) {
    return Math.round(p.x * Q) + "," + Math.round(p.y * Q);
  }
  // Undirected: a plotter's two triangles may run the shared edge either way.
  var edges = new Map();
  var pts = new Map();
  contours.forEach(function (c) {
    var r = dedupe(c);
    for (var i = 0, n = r.length; i < n; i++) {
      var a = key(r[i]);
      var b = key(r[(i + 1) % n]);
      if (a === b) continue;
      pts.set(a, r[i]);
      pts.set(b, r[(i + 1) % n]);
      var k = a < b ? a + "|" + b : b + "|" + a;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  });
  var adj = new Map();
  function link(a, b) {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push(b);
  }
  edges.forEach(function (count, k) {
    if (count % 2 === 0) return; // interior: drawn twice
    var parts = k.split("|");
    link(parts[0], parts[1]);
    link(parts[1], parts[0]);
  });
  function take(a, b) {
    var l = adj.get(a);
    var i = l.indexOf(b);
    if (i >= 0) l.splice(i, 1);
  }
  var rings = [];
  adj.forEach(function (list, start) {
    while (list.length) {
      var ring = [pts.get(start)];
      var k = list[0];
      take(start, k);
      take(k, start);
      var guard = 0;
      while (k !== start && guard++ < 1e6) {
        ring.push(pts.get(k));
        var next = adj.get(k);
        if (!next || !next.length) break;
        var nk = next[0];
        take(k, nk);
        take(nk, k);
        k = nk;
      }
      if (ring.length >= 3) rings.push(ring);
    }
  });
  return rings;
}

/**
 * A plotter may paint one region twice (a second, inset pass cut into other
 * triangles). Merge each fill on its own; where two fills of a colour cover
 * the same box, keep the one that merged into the fewest outlines.
 */
function keepDistinctFills(buckets) {
  var merged = buckets
    .filter(function (b) {
      return b.length;
    })
    .map(function (b) {
      var rings = mergeFills(b)
        .map(function (r) {
          return simplifyRing(dedupe(r), 0.02);
        })
        .filter(function (r) {
          return r.length >= 3;
        });
      var nv = 0;
      rings.forEach(function (r) {
        nv += r.length;
      });
      return { rings: rings, bbox: bboxOf([].concat.apply([], b)), nv: nv };
    })
    .filter(function (m) {
      return m.rings.length;
    });
  merged.sort(function (a, b) {
    return a.rings.length - b.rings.length || a.nv - b.nv;
  });
  var kept = [];
  merged.forEach(function (m) {
    var dup = kept.some(function (k) {
      return (
        Math.abs(k.bbox.x0 - m.bbox.x0) <= 1 &&
        Math.abs(k.bbox.y0 - m.bbox.y0) <= 1 &&
        Math.abs(k.bbox.x1 - m.bbox.x1) <= 1 &&
        Math.abs(k.bbox.y1 - m.bbox.y1) <= 1
      );
    });
    if (!dup) kept.push(m);
  });
  return kept.map(function (k) {
    return k.rings;
  });
}

/* ── 4. Classification ────────────────────────────────────────────────── */

function luminance(hex) {
  var c = rgbOf(hex);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function isNeutral(hex) {
  var c = rgbOf(hex);
  return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) <= 8;
}

function fillLayer(hex) {
  var h = hex.slice(1).toUpperCase();
  if (h === "FFFFFF") return "MASK-WHITE";
  return (isNeutral(hex) ? "POCHE-" : "FILL-") + h;
}

/**
 * Sort a page's shapes into layered items.
 * @returns {{items: Array<{layer, pts:[{x,y}], closed}>, weights}}
 */
export function classify(shapes, opts) {
  var o = Object.assign({}, DEFAULTS, opts || {});
  var strokes = []; // { pts, closed, w, curved, bbox, len }
  var solids = []; // { rings, curved, bbox }
  var fillsByColour = new Map();

  shapes.forEach(function (s) {
    if (s.stroke) {
      s.contours.forEach(function (c) {
        var r = dedupe(c);
        if (r.length < 2) return;
        var closed = c.length > 2 && c[0].x === c[c.length - 1].x && c[0].y === c[c.length - 1].y;
        var pts = closed ? simplifyRing(r, 0.05) : simplify(r, 0.05);
        strokes.push(strokeItem(pts, closed, s.lw, s.curves > 0));
      });
    }
    if (!s.fill) return;
    var dark = luminance(s.fill) < 96;
    if (!dark) {
      if (!fillsByColour.has(s.fill)) fillsByColour.set(s.fill, []);
      var bucket = [];
      fillsByColour.get(s.fill).push(bucket);
      s.contours.forEach(function (c) {
        // a hairline sliver is the plotter's seam between triangles, not a fill
        var r = dedupe(c);
        if (r.length < 3) return;
        var p = perimeter(r, true);
        if (p > 0 && (2 * Math.abs(signedArea(r))) / p < 0.25) return;
        bucket.push(r);
      });
      return;
    }
    readDarkFill(s, o, strokes, solids);
  });

  var items = [];
  // Fills, merged per colour.
  var poche = [];
  fillsByColour.forEach(function (buckets, hex) {
    var layer = fillLayer(hex);
    keepDistinctFills(buckets).forEach(function (rings) {
      rings.forEach(function (r) {
        items.push({ layer: layer, pts: r, closed: true });
        if (layer.indexOf("POCHE-") === 0) poche.push({ ring: r, bbox: bboxOf(r) });
      });
    });
  });

  // Weights: the heaviest class carries most of the long-line length.
  var weights = weightClasses(strokes);

  // Text: small marks clustered into words.
  var marks = strokes
    .map(function (s, i) {
      return { kind: "s", i: i, bbox: s.bbox, curved: s.curved, len: s.len, straight: s.pts.length === 2 };
    })
    .concat(
      solids.map(function (s, i) {
        return { kind: "f", i: i, bbox: s.bbox, curved: s.curved, len: s.len, straight: false };
      })
    );
  var rep = findRepeats(marks, strokes, o);
  var textSet = findText(marks, rep.all, o);
  var hatchSet = findHatch(marks, textSet, poche, o);
  rep.hatch.forEach(function (i) {
    hatchSet.add(i);
  });
  var dashSet = findDashes(marks, textSet, hatchSet, rep.dash, o);

  var wallPairs = findWallPairs(strokes, weights, o);

  marks.forEach(function (mk, idx) {
    var layer = null;
    if (textSet.has(idx)) layer = "TEXT";
    else if (hatchSet.has(idx)) layer = "HATCH";
    else if (dashSet.has(idx)) layer = "DASHES";
    if (mk.kind === "s") {
      var s = strokes[mk.i];
      if (
        !layer &&
        o.pageWidth &&
        (s.bbox.x1 - s.bbox.x0 > 0.75 * o.pageWidth || s.bbox.y1 - s.bbox.y0 > 0.75 * o.pageHeight)
      ) {
        layer = "SHEET"; // the sheet's own border
      }
      if (!layer && wallPairs.has(mk.i)) layer = "WALLS";
      if (!layer) layer = s.w >= weights.heavy ? "LINES-HEAVY" : s.w >= weights.medium ? "LINES-MEDIUM" : "LINES-LIGHT";
      items.push({ layer: layer, pts: s.pts, closed: s.closed, w: s.w });
    } else {
      var f = solids[mk.i];
      f.rings.forEach(function (r) {
        items.push({ layer: layer || "SOLID", pts: r, closed: true });
      });
    }
  });

  var drop = {};
  o.dropLayers.forEach(function (l) {
    drop[l] = true;
  });
  items = items.filter(function (it) {
    return !drop[it.layer] && it.pts.length >= 2;
  });
  return { items: items, weights: weights };
}

function strokeItem(pts, closed, w, curved) {
  if (!closed && pts.length > 2) {
    // a chain that never strays a stroke-width from its chord is a straight line
    var a = pts[0];
    var b = pts[pts.length - 1];
    var straight = dist(a, b) > 0;
    for (var i = 1; straight && i < pts.length - 1; i++) {
      if (distToSeg(pts[i], a, b) > Math.max(w, 0.15)) straight = false;
    }
    if (straight) pts = [a, b];
  }
  return { pts: pts, closed: closed, w: w, curved: curved, bbox: bboxOf(pts), len: perimeter(pts, closed) };
}

/** A dark fill is either an outlined stroke (thin) or a solid region. */
function readDarkFill(s, o, strokes, solids) {
  var rings = s.contours.map(dedupe).filter(function (r) {
    return r.length >= 3;
  });
  if (!rings.length) return;
  var A = 0;
  var P = 0;
  rings.forEach(function (r) {
    A += signedArea(r);
    P += perimeter(r, true);
  });
  A = Math.abs(A);
  if (A < 1e-9) {
    // same-winding nest or degenerate: fall back to the sum of the parts
    rings.forEach(function (r) {
      A += Math.abs(signedArea(r));
    });
  }
  var w = P > 0 ? (2 * A) / P : 0;
  var bb = bboxOf([].concat.apply([], rings));
  var span = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
  var curved = s.curves > 0;

  if (w <= o.thinMax && span >= 2.5 * w) {
    if (rings.length === 2) {
      var b0 = bboxOf(rings[0]);
      var b1 = bboxOf(rings[1]);
      var outer = contains(b0, b1) ? 0 : contains(b1, b0) ? 1 : -1;
      var mid = outer >= 0 ? ringMidline(rings[outer], rings[1 - outer], w) : null;
      if (mid) {
        strokes.push(strokeItem(mid, true, w, curved));
        return;
      }
    }
    rings.forEach(function (r) {
      var a = Math.abs(signedArea(r));
      var p = perimeter(r, true);
      var wi = p > 0 ? (2 * a) / p : w;
      var bi = bboxOf(r);
      if (Math.max(bi.x1 - bi.x0, bi.y1 - bi.y0) < 2.5 * wi) {
        // a dot: keep as a tiny solid
        solids.push({ rings: [simplifyRing(r, o.simplifyTol)], curved: curved, bbox: bi, len: 0 });
        return;
      }
      var cl = centreline(r, wi);
      if (cl) {
        strokes.push(strokeItem(cl, false, wi, curved));
      } else {
        // joined strokes: keep the outline itself, a stroke-width wide
        var ring = simplifyRing(r, Math.max(0.3 * wi, o.simplifyTol));
        var item = strokeItem(ring, true, wi, curved);
        item.outline = true;
        strokes.push(item);
      }
    });
    return;
  }
  solids.push({
    rings: rings.map(function (r) {
      return simplifyRing(r, o.simplifyTol);
    }),
    curved: curved,
    bbox: bb,
    len: span
  });
}

/**
 * Line-weight classes from the sheet itself: the length-weighted widths of the
 * long strokes. The heaviest width carrying at least a tenth of the line work
 * is the heavy pen and the next such width the medium pen; the cuts sit
 * halfway between them, and at four fifths of the medium pen.
 */
function weightClasses(strokes) {
  var bins = new Map();
  var total = 0;
  strokes.forEach(function (s) {
    if (s.len < 20) return;
    var k = Math.round(s.w * 20) / 20; // 0.05 pt
    bins.set(k, (bins.get(k) || 0) + s.len);
    total += s.len;
  });
  var ws = Array.from(bins.keys()).sort(function (a, b) {
    return a - b;
  });
  var hist = ws.map(function (w) {
    return [w, Math.round(bins.get(w))];
  });
  // Pens are the peaks: a bin heavier than its neighbours, carrying (with
  // them, since a plotted pen wobbles by a bin) a tenth of the line work.
  function at(w) {
    return bins.get(Math.round(w * 20) / 20) || 0;
  }
  var major = [];
  ws.forEach(function (w) {
    var m = at(w);
    if (m < at(w - 0.05) || m < at(w + 0.05)) return;
    if (m + at(w - 0.05) + at(w + 0.05) >= 0.1 * total) major.push({ w: w });
  });
  if (major.length >= 2) {
    var heavy = major[major.length - 1].w;
    var medium = major[major.length - 2].w;
    return { heavy: (heavy + medium) / 2, medium: 0.8 * medium, hist: hist };
  }
  if (major.length === 1) return { heavy: Infinity, medium: 0.8 * major[0].w, hist: hist };
  return { heavy: Infinity, medium: -Infinity, hist: hist };
}

/**
 * Wall faces: long straight runs, medium weight or heavier, with a parallel
 * partner a wall's thickness away (wallMin–wallMax, real) along at least half
 * the shorter one. Partitions are drawn this way, as two faces with nothing
 * between them; casework and furniture rarely pair at those spacings. Runs
 * are polyline SEGMENTS, so a wall drawn as one closed outline pairs too. A
 * stroke is a wall face when most of its long segments pair.
 */
export function findWallPairs(strokes, weights, o) {
  var out = new Set();
  if (!o.pdfUnitsPerMetre) return out;
  var ppm = o.pdfUnitsPerMetre;
  var minLen = o.wallMinLength * ppm;
  var lo = o.wallMin * ppm;
  var hi = o.wallMax * ppm;
  var segs = [];
  var longLen = new Map();
  strokes.forEach(function (s, i) {
    if (s.w < weights.medium || s.len < minLen) return;
    var n = s.pts.length;
    var m = s.closed ? n : n - 1;
    for (var k = 0; k < m; k++) {
      var a = s.pts[k];
      var b = s.pts[(k + 1) % n];
      var l = dist(a, b);
      if (l < minLen) continue;
      segs.push({ i: i, a: a, b: b, len: l, bbox: bboxOf([a, b]) });
      longLen.set(i, (longLen.get(i) || 0) + l);
    }
  });
  var partners = segs.map(function () {
    return [];
  });
  var reach = 3 * hi; // partners are looked for this far, to see a lattice
  var g = grid(segs, Math.max(reach, 20));
  segs.forEach(function (sa, ci) {
    var a = sa.a;
    var la = sa.len;
    var ux = (sa.b.x - a.x) / la;
    var uy = (sa.b.y - a.y) / la;
    g.near(sa.bbox, reach, function (cj) {
      if (cj <= ci) return;
      var sb = segs[cj];
      if (sb.i === sa.i && strokes[sa.i].outline) return; // a stroke's own two sides
      var vx = (sb.b.x - sb.a.x) / sb.len;
      var vy = (sb.b.y - sb.a.y) / sb.len;
      if (Math.abs(ux * vx + uy * vy) < 0.995) return; // not parallel
      var mx = (sb.a.x + sb.b.x) / 2 - a.x;
      var my = (sb.a.y + sb.b.y) / 2 - a.y;
      var side = mx * -uy + my * ux;
      var off = Math.abs(side);
      if (off < lo || off > reach) return;
      var t0 = (sb.a.x - a.x) * ux + (sb.a.y - a.y) * uy;
      var t1 = (sb.b.x - a.x) * ux + (sb.b.y - a.y) * uy;
      var ov = Math.min(la, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
      if (ov < 0.5 * Math.min(la, sb.len)) return;
      partners[ci].push({ j: cj, side: side > 0 ? 1 : -1, off: off });
      partners[cj].push({ j: ci, side: side > 0 ? -1 : 1, off: off });
    });
  });
  // A run in a regular lattice of parallels is one of a series (stair treads,
  // shelving), not a wall face; nor is a run whose only partners are those.
  // A lattice repeats its spacing d: partners at d on both sides and one at
  // 2d, or d, 2d and 3d on one side. A layered wall (an ICF band's faces at
  // 5, 17 and 22 pt) does not.
  var series = partners.map(function (ps) {
    function has(side, v) {
      return ps.some(function (p) {
        return p.side === side && Math.abs(p.off - v) <= 0.1 * v;
      });
    }
    return ps.some(function (p) {
      var d = p.off;
      var s = p.side;
      if (has(-s, d) && (has(s, 2 * d) || has(-s, 2 * d))) return true;
      return has(s, 2 * d) && has(s, 3 * d);
    });
  });
  var paired = new Map();
  segs.forEach(function (sg, ci) {
    if (series[ci]) return;
    var ok = partners[ci].some(function (p) {
      return p.off <= hi && !series[p.j];
    });
    if (ok) paired.set(sg.i, (paired.get(sg.i) || 0) + sg.len);
  });
  paired.forEach(function (len, i) {
    if (len >= 0.5 * longLen.get(i)) out.add(i);
  });
  return out;
}

/** Spatial hash over mark bboxes. */
function grid(marks, cell) {
  var g = new Map();
  marks.forEach(function (mk, idx) {
    var b = mk.bbox;
    for (var gx = Math.floor(b.x0 / cell); gx <= Math.floor(b.x1 / cell); gx++) {
      for (var gy = Math.floor(b.y0 / cell); gy <= Math.floor(b.y1 / cell); gy++) {
        var k = gx + "," + gy;
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(idx);
      }
    }
  });
  return {
    near: function (b, pad, fn) {
      var seen = new Set();
      for (var gx = Math.floor((b.x0 - pad) / cell); gx <= Math.floor((b.x1 + pad) / cell); gx++) {
        for (var gy = Math.floor((b.y0 - pad) / cell); gy <= Math.floor((b.y1 + pad) / cell); gy++) {
          var list = g.get(gx + "," + gy);
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            if (seen.has(list[i])) continue;
            seen.add(list[i]);
            fn(list[i]);
          }
        }
      }
    }
  };
}

function gap(a, b) {
  var dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
  var dy = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
  return Math.sqrt(dx * dx + dy * dy);
}

function span(b) {
  return Math.max(b.x1 - b.x0, b.y1 - b.y0);
}

function unionFind(n) {
  var p = new Int32Array(n);
  for (var i = 0; i < n; i++) p[i] = i;
  function find(x) {
    while (p[x] !== x) {
      p[x] = p[p[x]];
      x = p[x];
    }
    return x;
  }
  return {
    find: find,
    join: function (a, b) {
      a = find(a);
      b = find(b);
      if (a !== b) p[a] = b;
    }
  };
}

/**
 * Text: marks no longer than a glyph, linked to neighbours of a similar size
 * within about half a glyph; a cluster is a word if it holds a curved mark
 * (lettering is drawn with curves; line work on a plot is not) and enough
 * members. Straight dashes rarely pass: a dash's neighbours are other dashes,
 * and a cluster of dashes holds no curve.
 */
function findText(marks, repeated, o) {
  var small = [];
  marks.forEach(function (mk, idx) {
    var limit = mk.kind === "f" && mk.curved ? 3 * o.textMax : o.textMax;
    if (span(mk.bbox) <= limit && !repeated.has(idx)) small.push(idx);
  });
  var uf = unionFind(marks.length);
  var g = grid(
    small.map(function (i) {
      return marks[i];
    }),
    o.textMax
  );
  small.forEach(function (idx, si) {
    var a = marks[idx];
    var sa = Math.max(span(a.bbox), 1);
    g.near(a.bbox, sa * 0.6, function (sj) {
      if (sj <= si) return;
      var jdx = small[sj];
      var b = marks[jdx];
      var sb = Math.max(span(b.bbox), 1);
      var ratio = sa > sb ? sa / sb : sb / sa;
      if (ratio > 3) return;
      if (gap(a.bbox, b.bbox) <= 0.6 * Math.max(sa, sb)) uf.join(idx, jdx);
    });
  });
  var groups = new Map();
  small.forEach(function (idx) {
    var r = uf.find(idx);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(idx);
  });
  var out = new Set();
  groups.forEach(function (members) {
    if (members.length < o.textMinMembers) return;
    var curved = members.some(function (i) {
      return marks[i].curved;
    });
    if (!curved) return;
    members.forEach(function (i) {
      out.add(i);
    });
  });
  return out;
}

/**
 * Repeats: a mark with at least three marks of its own size close by. A plot
 * draws hatch (insulation ticks, tile) and dashed lines as rows of identical
 * marks; lettering rarely repeats a glyph three times in reach. A straight
 * repeat whose neighbours lie along its own direction is a dash; any other
 * repeat is hatch.
 */
function findRepeats(marks, strokes, o) {
  var hatch = new Set();
  var dash = new Set();
  var all = new Set();
  var g = grid(marks, o.textMax);
  marks.forEach(function (mk, idx) {
    var b = mk.bbox;
    var sp = span(b);
    if (sp < 0.2 || sp > o.textMax) return;
    var w = b.x1 - b.x0;
    var h = b.y1 - b.y0;
    var cx = (b.x0 + b.x1) / 2;
    var cy = (b.y0 + b.y1) / 2;
    var R = Math.max(4 * sp, 3);
    var dir = null;
    if (mk.kind === "s" && mk.straight) {
      var p = strokes[mk.i].pts;
      var len = dist(p[0], p[1]) || 1;
      dir = { x: (p[1].x - p[0].x) / len, y: (p[1].y - p[0].y) / len };
    }
    var n = 0;
    var along = 0;
    g.near({ x0: cx, y0: cy, x1: cx, y1: cy }, R, function (j) {
      if (j === idx) return;
      var c = marks[j].bbox;
      if (Math.abs(c.x1 - c.x0 - w) > 0.15 || Math.abs(c.y1 - c.y0 - h) > 0.15) return;
      var dx = (c.x0 + c.x1) / 2 - cx;
      var dy = (c.y0 + c.y1) / 2 - cy;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > R || d === 0) return;
      n++;
      if (dir && Math.abs((dx * dir.x + dy * dir.y) / d) > 0.9) along++;
    });
    if (n < 3) return;
    all.add(idx);
    if (!dir || along < n / 2) hatch.add(idx);
    else dash.add(idx);
  });
  return { hatch: hatch, dash: dash, all: all };
}

/**
 * Hatch: marks inside a poché outline that are not long straight lines, and
 * dense packs of tiny marks (an insulation band is hundreds of short strokes
 * laid end to end).
 */
function findHatch(marks, textSet, poche, o) {
  var out = new Set();
  var pg = grid(poche, 50);
  var uf = unionFind(marks.length);
  var tiny = [];
  marks.forEach(function (mk, idx) {
    if (textSet.has(idx)) return;
    var cx = (mk.bbox.x0 + mk.bbox.x1) / 2;
    var cy = (mk.bbox.y0 + mk.bbox.y1) / 2;
    // only small marks: a window frame sits in the wall band too
    if (span(mk.bbox) <= 2 * o.hatchMaxMark && poche.length) {
      var inside = false;
      pg.near({ x0: cx, y0: cy, x1: cx, y1: cy }, 0, function (pi) {
        if (inside) return;
        var pb = poche[pi].bbox;
        if (cx < pb.x0 || cx > pb.x1 || cy < pb.y0 || cy > pb.y1) return;
        if (pointInRing({ x: cx, y: cy }, poche[pi].ring)) inside = true;
      });
      if (inside) {
        out.add(idx);
        return;
      }
    }
    if (span(mk.bbox) <= o.hatchMaxMark && !mk.straight) tiny.push(idx);
  });
  var g = grid(
    tiny.map(function (i) {
      return marks[i];
    }),
    o.hatchMaxMark
  );
  tiny.forEach(function (idx, ti) {
    g.near(marks[idx].bbox, 0.3, function (tj) {
      if (tj <= ti) return;
      if (gap(marks[idx].bbox, marks[tiny[tj]].bbox) <= 0.3) uf.join(idx, tiny[tj]);
    });
  });
  var groups = new Map();
  tiny.forEach(function (idx) {
    var r = uf.find(idx);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(idx);
  });
  groups.forEach(function (members) {
    if (members.length < o.hatchMinMarks) return;
    members.forEach(function (i) {
      out.add(i);
    });
  });
  return out;
}

/**
 * Dashes: straight strokes no longer than a dash, in a row along their own
 * direction (findRepeats), plus the short straight strokes that continue such
 * a row (a dimension line's last dash is often shorter).
 */
function findDashes(marks, textSet, hatchSet, rowDashes, o) {
  var out = new Set();
  rowDashes.forEach(function (i) {
    if (!textSet.has(i) && !hatchSet.has(i) && marks[i].len <= o.dashMax) out.add(i);
  });
  return out;
}

/* ── 5. The DXF writer ────────────────────────────────────────────────── */

var LAYER_COLOURS = {
  WALLS: 7,
  "LINES-HEAVY": 7,
  SHEET: 8,
  "LINES-MEDIUM": 4,
  "LINES-LIGHT": 8,
  DASHES: 9,
  TEXT: 3,
  HATCH: 252,
  SOLID: 7,
  "MASK-WHITE": 255
};

/**
 * @param {Array} items  from classify()
 * @param {Object} o  { pdfUnitsPerMetre, imperial, pageHeight }
 * @returns {string} DXF text (AC1015, LINE + LWPOLYLINE)
 */
export function writeDxf(items, o) {
  var insunits = o.imperial ? 1 : 4;
  var perMetre = o.imperial ? 1 / 0.0254 : 1000;
  var k = perMetre / o.pdfUnitsPerMetre; // real units per canvas unit
  var H = o.pageHeight;
  var dp = o.imperial ? 4 : 3;
  function X(p) {
    return num(p.x * k);
  }
  function Y(p) {
    return num((H - p.y) * k);
  }
  function num(v) {
    var s = v.toFixed(dp);
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s === "-0" ? "0" : s;
  }

  var layers = [];
  var seen = {};
  var ext = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  items.forEach(function (it) {
    if (!seen[it.layer]) {
      seen[it.layer] = true;
      layers.push(it.layer);
    }
    it.pts.forEach(function (p) {
      var x = p.x * k;
      var y = (H - p.y) * k;
      if (x < ext.x0) ext.x0 = x;
      if (y < ext.y0) ext.y0 = y;
      if (x > ext.x1) ext.x1 = x;
      if (y > ext.y1) ext.y1 = y;
    });
  });
  layers.sort(layerOrder);

  var handle = 0x100;
  function h() {
    return (handle++).toString(16).toUpperCase();
  }
  var out = [];
  function g(code, v) {
    out.push(code, v);
  }

  g(0, "SECTION");
  g(2, "HEADER");
  g(9, "$ACADVER");
  g(1, "AC1015");
  g(9, "$INSUNITS");
  g(70, insunits);
  g(9, "$MEASUREMENT");
  g(70, o.imperial ? 0 : 1);
  g(9, "$EXTMIN");
  g(10, num(isFinite(ext.x0) ? ext.x0 : 0));
  g(20, num(isFinite(ext.y0) ? ext.y0 : 0));
  g(30, 0);
  g(9, "$EXTMAX");
  g(10, num(isFinite(ext.x1) ? ext.x1 : 0));
  g(20, num(isFinite(ext.y1) ? ext.y1 : 0));
  g(30, 0);
  g(0, "ENDSEC");

  g(0, "SECTION");
  g(2, "TABLES");
  g(0, "TABLE");
  g(2, "LTYPE");
  g(5, h());
  g(70, 1);
  g(0, "LTYPE");
  g(5, h());
  g(2, "CONTINUOUS");
  g(70, 0);
  g(3, "Solid line");
  g(72, 65);
  g(73, 0);
  g(40, 0);
  g(0, "ENDTAB");
  g(0, "TABLE");
  g(2, "LAYER");
  g(5, h());
  g(70, layers.length + 1);
  ["0"].concat(layers).forEach(function (name) {
    g(0, "LAYER");
    g(5, h());
    g(2, name);
    g(70, 0);
    g(62, layerColour(name));
    g(6, "CONTINUOUS");
  });
  g(0, "ENDTAB");
  g(0, "ENDSEC");

  g(0, "SECTION");
  g(2, "ENTITIES");
  items.forEach(function (it) {
    var pts = it.pts;
    if (pts.length === 2 && !it.closed) {
      g(0, "LINE");
      g(5, h());
      g(8, it.layer);
      g(10, X(pts[0]));
      g(20, Y(pts[0]));
      g(30, 0);
      g(11, X(pts[1]));
      g(21, Y(pts[1]));
      g(31, 0);
      return;
    }
    g(0, "LWPOLYLINE");
    g(5, h());
    g(8, it.layer);
    g(90, pts.length);
    g(70, it.closed ? 1 : 0);
    pts.forEach(function (p) {
      g(10, X(p));
      g(20, Y(p));
    });
  });
  g(0, "ENDSEC");
  g(0, "EOF");

  var lines = new Array(out.length);
  for (var i = 0; i < out.length; i += 2) {
    var code = String(out[i]);
    lines[i] = code.length >= 3 ? code : ("  " + code).slice(-3);
    lines[i + 1] = String(out[i + 1]);
  }
  return lines.join("\r\n") + "\r\n";
}

var ORDER = ["WALLS", "LINES-HEAVY", "LINES-MEDIUM", "LINES-LIGHT", "DASHES", "SOLID", "TEXT", "HATCH"];
function layerOrder(a, b) {
  var ia = ORDER.indexOf(a);
  var ib = ORDER.indexOf(b);
  ia = ia < 0 ? ORDER.length : ia;
  ib = ib < 0 ? ORDER.length : ib;
  return ia - ib || (a < b ? -1 : a > b ? 1 : 0);
}

function layerColour(name) {
  if (LAYER_COLOURS[name]) return LAYER_COLOURS[name];
  if (name.indexOf("POCHE-") === 0) return 8;
  if (name.indexOf("FILL-") === 0) return 51;
  return 7;
}

/* ── 6. One call ──────────────────────────────────────────────────────── */

/**
 * @param {{fnArray, argsArray}} operatorList
 * @param {Array<number>} vpTx  viewport transform at scale 1
 * @param {Object} OPS  pdfjs OPS
 * @param {Object} o  { pdfUnitsPerMetre, imperial, pageHeight, ...DEFAULTS overrides }
 * @returns {{dxf: string, stats: Object}}
 */
export function exportDxf(operatorList, vpTx, OPS, o) {
  var shapes = walkStyled(operatorList, vpTx, OPS);
  var res = classify(shapes, o);
  var dxf = writeDxf(res.items, o);
  var layers = {};
  res.items.forEach(function (it) {
    var L = layers[it.layer] || (layers[it.layer] = { entities: 0, vertices: 0 });
    L.entities++;
    L.vertices += it.pts.length;
  });
  return {
    dxf: dxf,
    items: res.items,
    stats: { shapes: shapes.length, layers: layers, weights: res.weights, bytes: dxf.length }
  };
}
