/**
 * TakeOffEh — Grid Tool
 *
 * Grid lines pulled from the viewer's margins, as a design program pulls
 * guides from its rulers (Andy, 2026-12-03): four small triangles, one at the
 * centre of each margin. The left and right triangles pull NUMBERED lines
 * (vertical: 1, 2, 3 …); the top and bottom triangles pull LETTERED lines
 * (horizontal: A, B, C … Z, then AA, BB …, ABCD's row_designation).
 *
 * Names follow POSITION, counted from the 1/A corner (default bottom-left as
 * the plan reads on screen; the corner chip cycles it). A line dropped between
 * A and B becomes B and the old B becomes C; the bubble renames itself while
 * it is dragged. A line may instead be NAMED as the sheet names it (B.6, 1.7):
 * a named line keeps its name and takes no slot, so B.6 between B and C
 * leaves C as C (Christin, 2026-12-05).
 *
 * A bubble can be grabbed in any tool: drag it to move the line, off the page
 * to delete it. Double-click a bubble for its line's card: its name, and
 * Angle (two clicks on the sheet give its direction; ABCD sets its exact
 * spread) or Square. A sheet may have several angled lines (Christin: its
 * party walls and street face are each off square).
 *
 * Snapping, on a vector sheet: the sheet's own drawn grid lines, then poché
 * core centres, then wall centres (between paired wall faces), then wall
 * faces, all from the DXF classifier (js/dxf-export.mjs). Positions are kept
 * as placed; distances are shown from line 1 / A on the quantum (1/8" or
 * 1 mm) and written as the sheet would say them.
 *
 * Coordinates: canvas space at viewport scale 1 (PDF points, y down), the
 * space of every other Take Off tool.
 */

import { walkStyled, classify } from "./dxf-export.mjs";

var CANVAS_PER_PT = 150 / 72; // canvas-viewer's render DPI / 72
var ANGLED_PREFIX = "S"; // the angled line's bubble: S1 (G1 refuses a family line's name)
var BUBBLE_R = 18; // bubble radius, page points: a 1/2" plotted bubble
var BUBBLE_INSET = 30; // bubble centre from the page edge, page points
var SNAP_PX = 10; // snap reach, screen pixels

var _grids = {}; // pageNum → { corner, lines: [{ id, fam, pos, dir, pick, label }] }
var _nextId = 1;
var _page = 0;
var _size = null; // { width, height } of the page at scale 1
var _drag = null; // { line, isNew, snap, startedOn }
var _anglePick = null; // { line, p1 }
var _lastDown = { id: 0, t: 0 };
var _targets = {}; // pageNum → { v: [{pos, kind, rank}], h: [...] } | "pending"

// Supplied by the app.
var _hooks = {
  redraw: function () {},
  toPdf: function () {
    return null;
  },
  zoom: function () {
    return 1;
  },
  calibration: function () {
    return null;
  }, // → { pdfUnitsPerMetre, imperial }
  status: function () {},
  changed: function () {},
  operators: null // pageNum → Promise<{ ops, vpTx, OPS }>
};

export function init(hooks) {
  Object.keys(hooks).forEach(function (k) {
    _hooks[k] = hooks[k];
  });
  _bindMargins();
}

/* ── Page state ───────────────────────────────────────── */

export function setPage(pageNum, size) {
  _page = pageNum;
  _size = size;
  _anglePick = null;
  closeCard();
  _prepareTargets(pageNum);
  _syncCornerChip();
}

/** The page's scale changed: rebuild its snap targets (wall thickness is real). */
export function invalidate(pageNum) {
  delete _targets[pageNum];
  if (pageNum === _page) _prepareTargets(pageNum);
}

function grid(pageNum) {
  if (!_grids[pageNum]) _grids[pageNum] = { corner: "bl", lines: [] };
  return _grids[pageNum];
}

/** The page's grid as saved in the project JSON. */
export function getGrid(pageNum) {
  var g = _grids[pageNum];
  if (!g || !g.lines.length) return null;
  return {
    corner: g.corner,
    lines: named(pageNum).map(function (n) {
      var out = { name: n.name, fam: n.line.fam, pos: n.line.pos };
      if (n.line.label) out.label = n.line.label;
      if (n.line.dir) out.dir = n.line.dir;
      if (n.line.pick) out.pick = n.line.pick;
      return out;
    })
  };
}

export function loadGrid(pageNum, data) {
  if (!data || !data.lines) return;
  _grids[pageNum] = {
    corner: data.corner || "bl",
    lines: data.lines.map(function (l) {
      return {
        id: _nextId++,
        fam: l.fam,
        pos: l.pos,
        dir: l.dir || null,
        pick: l.pick || null,
        label: l.label || null
      };
    })
  };
  _syncCornerChip();
}

export function reset() {
  closeCard();
  _grids = {};
  _targets = {};
  _drag = null;
  _anglePick = null;
}

/* ── Naming: by position from the 1/A corner ──────────── */

/** ABCD's row scheme: A…Z, then AA, BB … (a doubled bubble, never AB). */
export function rowDesignation(j) {
  var letter = String.fromCharCode(65 + (j % 26));
  return new Array(Math.floor(j / 26) + 2).join(letter);
}

/**
 * The lines in naming order with their names. Numbers count from the
 * corner's side (left or right); letters from its edge (bottom or top).
 */
function named(pageNum, extra) {
  var g = grid(pageNum);
  var lines = g.lines.slice();
  if (extra && lines.indexOf(extra) < 0) lines.push(extra);
  var fromRight = g.corner === "br" || g.corner === "tr";
  var fromTop = g.corner === "tl" || g.corner === "tr";
  var nums = lines.filter(function (l) {
    return l.fam === "num";
  });
  var lets = lines.filter(function (l) {
    return l.fam === "let";
  });
  nums.sort(function (a, b) {
    return fromRight ? b.pos - a.pos : a.pos - b.pos;
  });
  // canvas y grows downward: "from the bottom" is descending y
  lets.sort(function (a, b) {
    return fromTop ? a.pos - b.pos : b.pos - a.pos;
  });
  // An angled line takes no slot in its family's numbering or lettering
  // (ABCD letters `across` by position): A, B (angled), C reads A, S1, B.
  // Nor does a NAMED line: A, B, B.6 (named), C reads A, B, B.6, C. A name
  // by position skips the names typed on the sheet, so the angled party wall
  // named 1 makes the square lines 2, 3 … (Christin).
  // `index` counts every square line of the family (the distances read by it).
  var typed = {};
  lines.forEach(function (l) {
    if (l.label) typed[l.label] = true;
  });
  function next(say) {
    while (typed[say(k)]) k++;
    return say(k++);
  }
  function num(i) {
    return String(i + 1);
  }
  function ang(i) {
    return ANGLED_PREFIX + (i + 1);
  }
  function square(l) {
    return !l.dir;
  }
  var sqNums = nums.filter(square);
  var sqLets = lets.filter(square);
  var out = [];
  var k = 0;
  sqNums.forEach(function (l, i) {
    out.push({ line: l, name: l.label || next(num), index: i, first: sqNums[0] });
  });
  k = 0;
  sqLets.forEach(function (l, i) {
    out.push({ line: l, name: l.label || next(rowDesignation), index: i, first: sqLets[0] });
  });
  k = 0;
  lines
    .filter(function (l) {
      return l.dir;
    })
    .forEach(function (l) {
      out.push({ line: l, name: l.label || next(ang), index: -1, first: null });
    });
  return out;
}

function nameOf(pageNum, line) {
  var n = named(pageNum, line).filter(function (x) {
    return x.line === line;
  })[0];
  return n ? n.name : "?";
}

/* ── Geometry of a line on the page ───────────────────── */

/**
 * A numbered line is vertical at x = pos; a lettered line horizontal at
 * y = pos. An angled line passes through the point at pos (on the page's
 * centre line across its family) in direction dir.
 */
function anchor(line) {
  return line.fam === "num" ? { x: line.pos, y: _size.height / 2 } : { x: _size.width / 2, y: line.pos };
}

function direction(line) {
  if (line.dir) return line.dir;
  return line.fam === "num" ? { x: 0, y: 1 } : { x: 1, y: 0 };
}

/** The line's two ends, inset to where its bubbles sit. */
function ends(line) {
  var a = anchor(line);
  var d = direction(line);
  var W = _size.width;
  var H = _size.height;
  var m = BUBBLE_INSET;
  // Clip the infinite line to the inset page rectangle.
  var ts = [];
  if (Math.abs(d.x) > 1e-9) {
    ts.push((m - a.x) / d.x, (W - m - a.x) / d.x);
  }
  if (Math.abs(d.y) > 1e-9) {
    ts.push((m - a.y) / d.y, (H - m - a.y) / d.y);
  }
  var inside = ts
    .map(function (t) {
      return { t: t, x: a.x + t * d.x, y: a.y + t * d.y };
    })
    .filter(function (p) {
      return p.x >= m - 1e-6 && p.x <= W - m + 1e-6 && p.y >= m - 1e-6 && p.y <= H - m + 1e-6;
    })
    .sort(function (p, q) {
      return p.t - q.t;
    });
  if (inside.length < 2) return null;
  return [inside[0], inside[inside.length - 1]];
}

/* ── Drawing ──────────────────────────────────────────── */

export function draw(ctx, pageNum) {
  if (pageNum !== _page || !_size) return;
  var k = CANVAS_PER_PT;
  var list = named(pageNum, _drag && _drag.line);
  ctx.save();
  list.forEach(function (n) {
    var e = ends(n.line);
    if (!e) return;
    var active = _drag && _drag.line === n.line;
    var picking = _anglePick && _anglePick.line === n.line;
    var colour = active || picking ? "#ffb000" : n.line.dir ? "#e040fb" : "#00bcd4";
    ctx.strokeStyle = colour;
    // about 1.5 screen pixels at the zoom it is drawn at (dash-dot, a centre line)
    var px = 1 / Math.max(_hooks.zoom(), 0.05);
    ctx.lineWidth = Math.min(8, Math.max(1, (active ? 2.5 : 1.5) * px));
    ctx.setLineDash([24 * px, 6 * px, 4 * px, 6 * px]);
    ctx.beginPath();
    ctx.moveTo(e[0].x * k, e[0].y * k);
    ctx.lineTo(e[1].x * k, e[1].y * k);
    ctx.stroke();
    ctx.setLineDash([]);
    e.forEach(function (p) {
      bubble(ctx, p, n.name, colour, active);
    });
  });
  if (_drag && _drag.readout) readout(ctx, _drag);
  if (_anglePick && _anglePick.p1) {
    var p = _anglePick.p1;
    ctx.fillStyle = "#ffb000";
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function bubble(ctx, p, name, colour, active) {
  var k = CANVAS_PER_PT;
  var r = BUBBLE_R * k;
  ctx.fillStyle = active ? "rgba(255,176,0,0.18)" : "rgba(10,14,20,0.82)";
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.min(6, Math.max(1.5, 1.5 / Math.max(_hooks.zoom(), 0.05)));
  ctx.beginPath();
  ctx.arc(p.x * k, p.y * k, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  var fs = name.length > 3 ? r * 0.62 : name.length > 2 ? r * 0.8 : r * 1.05;
  ctx.font = "600 " + fs + "px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, p.x * k, p.y * k + 0.5);
}

function readout(ctx, drag) {
  var k = CANVAS_PER_PT;
  var lines = drag.readout;
  var at = drag.cursor || anchor(drag.line);
  var fs = 11 / (_hooks.zoom() || 1);
  ctx.font = "500 " + fs + "px system-ui, -apple-system, sans-serif";
  var w = 0;
  lines.forEach(function (s) {
    w = Math.max(w, ctx.measureText(s).width);
  });
  var pad = fs * 0.5;
  var x = at.x * k + fs * 1.5;
  var y = at.y * k + fs * 1.5;
  ctx.fillStyle = "rgba(10,14,20,0.9)";
  ctx.fillRect(x, y, w + 2 * pad, lines.length * fs * 1.3 + pad);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  lines.forEach(function (s, i) {
    ctx.fillText(s, x + pad, y + pad * 0.6 + i * fs * 1.3);
  });
}

/* ── Distances, written as the sheet says them ────────── */

/**
 * A length in page points, snapped once to the quantum (1/8" or 1 mm) and
 * written in the sheet's units: 16'-5", 23'-2 1/2", 4250 mm.
 */
export function said(pdfLength, cal) {
  if (!cal || !cal.pdfUnitsPerMetre) return null;
  var m = Math.abs(pdfLength) / cal.pdfUnitsPerMetre;
  if (!cal.imperial) return Math.round(m * 1000) + " mm";
  var eighths = Math.round((m / 0.0254) * 8);
  var ft = Math.floor(eighths / 96);
  var rem = eighths - ft * 96;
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
  return ft + "'-" + inch + f + '"';
}

/** Distance between two parallel lines of a family (perpendicular). */
function spacing(a, b) {
  var d = direction(a);
  var pa = anchor(a);
  var pb = anchor(b);
  // perpendicular offset of b's anchor from a's line
  return Math.abs((pb.x - pa.x) * -d.y + (pb.y - pa.y) * d.x);
}

function describe(pageNum, line) {
  var cal = _hooks.calibration(pageNum);
  var list = named(pageNum, line);
  var me = list.filter(function (n) {
    return n.line === line;
  })[0];
  if (!me) return null;
  var fam = list.filter(function (n) {
    return n.line.fam === line.fam && !n.line.dir;
  });
  var out = ["Grid " + me.name];
  if (line.dir) {
    out.push("angled, outside the " + (line.fam === "num" ? "numbering" : "lettering"));
    return out;
  }
  if (!cal) {
    out.push("set the page's scale for distances");
    return out;
  }
  var first = fam[0];
  if (me.index > 0) {
    var prev = fam[me.index - 1];
    out.push(prev.name + "→" + me.name + "  " + said(spacing(prev.line, line), cal));
    if (me.index > 1) out.push(first.name + "→" + me.name + "  " + said(spacing(first.line, line), cal));
  }
  if (me.index < fam.length - 1) {
    var next = fam[me.index + 1];
    out.push(me.name + "→" + next.name + "  " + said(spacing(line, next.line), cal));
  }
  return out;
}

/* ── Snap targets from the sheet's vectors ────────────── */

function _prepareTargets(pageNum) {
  if (_targets[pageNum] || !_hooks.operators) return;
  _targets[pageNum] = "pending";
  _hooks
    .operators(pageNum)
    .then(function (r) {
      var cal = _hooks.calibration(pageNum);
      var shapes = walkStyled(r.ops, r.vpTx, r.OPS);
      var res = classify(shapes, {
        pdfUnitsPerMetre: cal ? cal.pdfUnitsPerMetre : null,
        pageWidth: r.width,
        pageHeight: r.height
      });
      _targets[pageNum] = snapTargets(res.items, r.width, r.height, cal);
    })
    .catch(function (err) {
      console.warn("[Grid] no vector snaps for page " + pageNum, err);
      _targets[pageNum] = { v: [], h: [] };
    });
}

/**
 * Positions a grid line may snap to, per orientation (v: x positions for
 * numbered lines, h: y positions for lettered lines), best kind first:
 *   0 the sheet's drawn grid line (a long run of collinear dashes)
 *   1 a poché core's centre
 *   2 a wall's centre (midway between paired wall faces)
 *   3 a wall face
 */
export function snapTargets(items, W, H, cal) {
  var v = [];
  var h = [];
  function push(list, pos, kind, rank, from, to) {
    list.push({ pos: pos, kind: kind, rank: rank, from: from, to: to });
  }
  // 0 — drawn grid lines: a centre line (dash-dot: long and short dashes, at
  // least 3:1) on one axis spanning a good part of the page. A uniformly
  // dashed line is a dimension or extension line, not a grid.
  var chains = { v: new Map(), h: new Map() };
  items.forEach(function (it) {
    if (it.layer !== "DASHES" || it.pts.length !== 2) return;
    var a = it.pts[0];
    var b = it.pts[1];
    var vert = Math.abs(a.x - b.x) < 0.3;
    var horiz = Math.abs(a.y - b.y) < 0.3;
    if (!vert && !horiz) return;
    var key = Math.round(((vert ? a.x + b.x : a.y + b.y) / 2) * 2) / 2;
    var map = vert ? chains.v : chains.h;
    var c = map.get(key) || { lo: Infinity, hi: -Infinity, n: 0, lens: [] };
    var lo = vert ? Math.min(a.y, b.y) : Math.min(a.x, b.x);
    var hi = vert ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
    c.lo = Math.min(c.lo, lo);
    c.hi = Math.max(c.hi, hi);
    c.lens.push(hi - lo);
    c.n++;
    map.set(key, c);
  });
  function centreLine(c, span) {
    if (c.n < 6 || c.hi - c.lo < 0.3 * span) return false;
    // a centre line repeats its short dash: a quarter of its dashes at most a
    // third of its longest (a dimension line has one short dash, at its end)
    var longest = Math.max.apply(null, c.lens);
    var shorts = c.lens.filter(function (l) {
      return l <= longest / 3;
    }).length;
    return shorts >= 0.25 * c.n && shorts < c.n;
  }
  chains.v.forEach(function (c, x) {
    if (centreLine(c, H)) push(v, x, "drawn grid", 0, c.lo, c.hi);
  });
  chains.h.forEach(function (c, y) {
    if (centreLine(c, W)) push(h, y, "drawn grid", 0, c.lo, c.hi);
  });
  // 1 — poché cores: an elongated grey fill's centre line.
  items.forEach(function (it) {
    if (it.layer.indexOf("POCHE-") !== 0) return;
    var b = box(it.pts);
    var w = b.x1 - b.x0;
    var hh = b.y1 - b.y0;
    if (hh > 4 * w) push(v, (b.x0 + b.x1) / 2, "core", 1, b.y0, b.y1);
    else if (w > 4 * hh) push(h, (b.y0 + b.y1) / 2, "core", 1, b.x0, b.x1);
  });
  // 2, 3 — wall faces, and the centre between faces a wall's thickness apart.
  var faces = { v: [], h: [] };
  items.forEach(function (it) {
    if (it.layer !== "WALLS") return;
    var n = it.pts.length;
    var m = it.closed ? n : n - 1;
    for (var i = 0; i < m; i++) {
      var a = it.pts[i];
      var b = it.pts[(i + 1) % n];
      if (Math.abs(a.x - b.x) < 0.3 && Math.abs(a.y - b.y) > 10) {
        faces.v.push({ pos: (a.x + b.x) / 2, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) });
      } else if (Math.abs(a.y - b.y) < 0.3 && Math.abs(a.x - b.x) > 10) {
        faces.h.push({ pos: (a.y + b.y) / 2, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) });
      }
    }
  });
  var lo = cal && cal.pdfUnitsPerMetre ? 0.07 * cal.pdfUnitsPerMetre : 3;
  var hi = cal && cal.pdfUnitsPerMetre ? 0.4 * cal.pdfUnitsPerMetre : 30;
  [
    ["v", v],
    ["h", h]
  ].forEach(function (pair) {
    var fs = faces[pair[0]].sort(function (p, q) {
      return p.pos - q.pos;
    });
    fs.forEach(function (f, i) {
      push(pair[1], f.pos, "wall face", 3, f.lo, f.hi);
      for (var j = i + 1; j < fs.length && fs[j].pos - f.pos <= hi; j++) {
        var g = fs[j];
        var d = g.pos - f.pos;
        var ov = Math.min(f.hi, g.hi) - Math.max(f.lo, g.lo);
        if (d >= lo && ov > 0.5 * Math.min(f.hi - f.lo, g.hi - g.lo)) {
          push(pair[1], (f.pos + g.pos) / 2, "wall centre", 2, Math.max(f.lo, g.lo), Math.min(f.hi, g.hi));
        }
      }
    });
  });
  return { v: v, h: h };
}

function box(pts) {
  var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  pts.forEach(function (p) {
    b.x0 = Math.min(b.x0, p.x);
    b.y0 = Math.min(b.y0, p.y);
    b.x1 = Math.max(b.x1, p.x);
    b.y1 = Math.max(b.y1, p.y);
  });
  return b;
}

/** The page's snap targets ({ v, h }), or null while they are prepared. */
export function sheetTargets(pageNum) {
  var t = _targets[pageNum];
  return t && t !== "pending" ? t : null;
}

/** The best target within reach of a position, or null. */
function snapPos(fam, pos) {
  var t = _targets[_page];
  if (!t || t === "pending") return null;
  var list = fam === "num" ? t.v : t.h;
  var reach = SNAP_PX / (_hooks.zoom() * CANVAS_PER_PT);
  var best = null;
  list.forEach(function (c) {
    var d = Math.abs(c.pos - pos);
    if (d > reach) return;
    // a better kind wins inside the reach; within a kind, the nearer
    if (!best || c.rank < best.rank || (c.rank === best.rank && d < Math.abs(best.pos - pos))) best = c;
  });
  return best;
}

/* ── Pulling and moving ───────────────────────────────── */

function _bindMargins() {
  if (typeof document === "undefined") return; // node: the writer only
  var wrap = document.getElementById("viewer-wrap");
  if (!wrap) return;
  [
    ["left", "num"],
    ["right", "num"],
    ["top", "let"],
    ["bottom", "let"]
  ].forEach(function (s) {
    var el = document.createElement("div");
    el.className = "grid-pull grid-pull-" + s[0];
    el.title = s[1] === "num" ? "Pull a numbered grid line" : "Pull a lettered grid line";
    el.addEventListener("mousedown", function (e) {
      if (e.button !== 0 || !_size) return;
      e.preventDefault();
      e.stopPropagation();
      startPull(s[1], e);
    });
    wrap.appendChild(el);
  });
  var chip = document.createElement("button");
  chip.type = "button";
  chip.className = "grid-corner";
  chip.title = "The 1/A corner: click to move it";
  chip.addEventListener("mousedown", function (e) {
    e.stopPropagation();
  });
  chip.addEventListener("click", function (e) {
    e.stopPropagation();
    cycleCorner();
  });
  wrap.appendChild(chip);
  _syncCornerChip();
}

var CORNERS = ["bl", "tl", "tr", "br"];
var CORNER_GLYPH = { bl: "↙", tl: "↖", tr: "↗", br: "↘" };

function cycleCorner() {
  if (!_page) return;
  var g = grid(_page);
  g.corner = CORNERS[(CORNERS.indexOf(g.corner) + 1) % 4];
  _syncCornerChip();
  _hooks.changed(_page);
  _hooks.redraw();
  _hooks.status(
    "1/A corner: " + { bl: "bottom left", tl: "top left", tr: "top right", br: "bottom right" }[g.corner],
    "ready"
  );
}

function _syncCornerChip() {
  if (typeof document === "undefined") return;
  var chip = document.querySelector(".grid-corner");
  if (!chip) return;
  var c = _page ? grid(_page).corner : "bl";
  chip.textContent = "1/A " + CORNER_GLYPH[c];
  chip.className = "grid-corner grid-corner-" + c;
}

export function startPull(fam, e) {
  var line = { id: _nextId++, fam: fam, pos: 0, dir: null };
  _drag = { line: line, isNew: true };
  _follow(e);
  _bindDragWindow();
}

function startMove(line, e) {
  _drag = { line: line, isNew: false, was: line.pos, name: nameOf(_page, line), downX: e.clientX, downY: e.clientY };
  _follow(e);
  _bindDragWindow();
}

function _follow(e) {
  var p = _hooks.toPdf(e);
  if (!p || !_drag) return;
  var line = _drag.line;
  var raw;
  if (line.dir) {
    // an angled line moves across itself
    var d = line.dir;
    var a = anchor(line);
    // offset of the pointer across the line, along its normal (-d.y, d.x)
    var off = (p.x - a.x) * -d.y + (p.y - a.y) * d.x;
    // moving the line by that offset moves its crossing of the page's centre
    // line by off / d.y (numbered) or off / d.x (lettered)
    raw = line.fam === "num" ? line.pos - off / d.y : line.pos + off / d.x;
  } else {
    raw = line.fam === "num" ? p.x : p.y;
  }
  _drag.off = !_onPage(p);
  // Off the sheet the line holds its place (and its name) until released.
  var s = line.dir || _drag.off ? null : snapPos(line.fam, raw);
  var before = line.pos;
  if (!_drag.off || _drag.isNew) line.pos = s ? s.pos : raw;
  if (line.pick && line.pos !== before) {
    // an angled line moved across itself carries its traced points along
    var dx = line.fam === "num" ? line.pos - before : 0;
    var dy = line.fam === "let" ? line.pos - before : 0;
    line.pick = line.pick.map(function (q) {
      return { x: q.x + dx, y: q.y + dy };
    });
  }
  _drag.snap = s;
  _drag.cursor = p;
  if (_drag.downX !== undefined && Math.hypot(e.clientX - _drag.downX, e.clientY - _drag.downY) > 4) _drag.moved = true;
  var r = describe(_page, line) || [];
  if (s) r.push("snap: " + s.kind);
  if (_drag.off) r = [_drag.isNew ? "release on the sheet to place" : "release here to delete"];
  _drag.readout = r;
  _hooks.redraw();
}

function _onPage(p) {
  return p.x >= 0 && p.y >= 0 && p.x <= _size.width && p.y <= _size.height;
}

function _bindDragWindow() {
  function move(e) {
    _follow(e);
  }
  function up(e) {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    _follow(e);
    var d = _drag;
    _drag = null;
    if (!d) return;
    // A press that became a drag is not half of a double-click.
    if (!d.isNew && Math.hypot(e.clientX - d.downX, e.clientY - d.downY) > 4) _lastDown = { id: 0, t: 0 };
    if (!d.isNew && !d.off && d.line.pos === d.was && !d.moved) {
      _hooks.redraw();
      return; // a click on a bubble, not a move
    }
    var g = grid(_page);
    if (d.off) {
      if (!d.isNew) {
        var name = d.name; // as it was when grabbed
        g.lines.splice(g.lines.indexOf(d.line), 1);
        _hooks.status("Grid " + name + " removed", "ready");
        _hooks.changed(_page);
      }
      _hooks.redraw();
      return;
    }
    if (d.isNew) g.lines.push(d.line);
    var desc = describe(_page, d.line) || [];
    _hooks.status(desc.join(" · ") + (d.snap ? " · on the " + d.snap.kind : ""), "ready");
    _hooks.changed(_page);
    _hooks.redraw();
  }
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

/* ── Clicks on the sheet ──────────────────────────────── */

/**
 * Offered every left mouse-down on the sheet before the active tool sees it.
 * Returns true when the grid took it: a bubble grabbed, or a click of the
 * angled-line pick.
 */
export function handleMouseDown(e, pt, snapPt) {
  if (_anglePick) {
    _pickAngle(snapPt || pt);
    return true;
  }
  if (!_size || pageIsEmpty()) return false;
  var hit = hitBubble(pt);
  if (!hit) return false;
  var now = Date.now();
  if (_lastDown.id === hit.id && now - _lastDown.t < 400) {
    _lastDown = { id: 0, t: 0 };
    openCard(hit, e);
    return true;
  }
  _lastDown = { id: hit.id, t: now };
  startMove(hit, e);
  return true;
}

function pageIsEmpty() {
  return !_grids[_page] || !_grids[_page].lines.length;
}

function hitBubble(pt) {
  if (!_size || !_grids[_page]) return null;
  var r = BUBBLE_R * 1.1;
  var found = null;
  _grids[_page].lines.forEach(function (l) {
    var e = ends(l);
    if (!e) return;
    e.forEach(function (p) {
      if (Math.hypot(p.x - pt.x, p.y - pt.y) <= r) found = l;
    });
  });
  return found;
}

function toggleAngle(line) {
  var name = nameOf(_page, line);
  if (line.dir) {
    line.dir = null;
    line.pick = null;
    _hooks.status("Grid " + name + " squared: it is " + nameOf(_page, line) + " now", "ready");
    _hooks.changed(_page);
    _hooks.redraw();
    return;
  }
  _anglePick = { line: line, p1: null };
  _hooks.status("Angle grid " + name + ": click two points along the angled face (Esc cancels)", "busy");
  _hooks.redraw();
}

function _pickAngle(p) {
  var ap = _anglePick;
  if (!ap.p1) {
    ap.p1 = p;
    _hooks.redraw();
    return;
  }
  var dx = p.x - ap.p1.x;
  var dy = p.y - ap.p1.y;
  var len = Math.hypot(dx, dy);
  _anglePick = null;
  if (len < 1) {
    _hooks.status("The two points are the same: angle cancelled", "error");
    _hooks.redraw();
    return;
  }
  var d = { x: dx / len, y: dy / len };
  var line = ap.line;
  // Keep each family on its side of the diagonal: a numbered line runs more
  // up-and-down than across, a lettered line the reverse.
  if (line.fam === "num" ? Math.abs(d.y) < Math.abs(d.x) : Math.abs(d.x) < Math.abs(d.y)) {
    _hooks.status(
      "That direction belongs to the other family: pull a " +
        (line.fam === "num" ? "lettered" : "numbered") +
        " line for it",
      "error"
    );
    _hooks.redraw();
    return;
  }
  if (line.fam === "num" && d.y < 0) d = { x: -d.x, y: -d.y };
  if (line.fam === "let" && d.x < 0) d = { x: -d.x, y: -d.y };
  // The line passes through the first point: pos is where it crosses the
  // page's centre line across its family.
  if (line.fam === "num") line.pos = ap.p1.x + ((_size.height / 2 - ap.p1.y) * d.x) / d.y;
  else line.pos = ap.p1.y + ((_size.width / 2 - ap.p1.x) * d.y) / d.x;
  line.dir = d;
  line.pick = [ap.p1, p]; // the two snapped points the description writes
  var deg = (Math.atan2(line.fam === "num" ? d.x : d.y, line.fam === "num" ? d.y : d.x) * 180) / Math.PI;
  _hooks.status(
    "Grid " +
      nameOf(_page, line) +
      " angled " +
      Math.abs(deg).toFixed(2) +
      "° off square, outside the " +
      (line.fam === "num" ? "numbering" : "lettering") +
      " (ABCD sets its exact spread)",
    "ready"
  );
  _hooks.changed(_page);
  _hooks.redraw();
}

/* ── A line's name, typed (B.6, 1.7) ─────────────────── */

var NAME_RE = /^[A-Za-z0-9][A-Za-z0-9.'-]{0,4}$/;

/**
 * Name a line as the sheet names it, or "" to name it by position again.
 * → { ok, name } or { error }.
 */
function nameLine(pageNum, line, text) {
  var t = String(text || "").trim();
  if (!t) {
    line.label = null;
    return { ok: true, name: nameOf(pageNum, line) };
  }
  if (!NAME_RE.test(t)) return { error: "A grid line's name: up to 5 letters, digits, . ' or - (B.6, 1.7, 7.1)" };
  var was = line.label;
  line.label = t;
  var clash = named(pageNum).filter(function (n) {
    return n.name === t && n.line !== line;
  })[0];
  if (clash) {
    line.label = was;
    return { error: "Another line on this sheet is " + t + ": name that one first, or pick another name" };
  }
  return { ok: true, name: t };
}

/**
 * Name the line now called `current` on a page (the card, or a script):
 * nameGridLine(3, "C", "B.6"). "" gives it back its name by position.
 */
export function nameGridLine(pageNum, current, text) {
  var n = named(pageNum).filter(function (x) {
    return x.name === current;
  })[0];
  if (!n) return { error: "No grid line " + current + " on page " + pageNum };
  var r = nameLine(pageNum, n.line, text);
  if (r.ok) {
    _hooks.changed(pageNum);
    _hooks.redraw();
  }
  return r;
}

/** Angle the line now called `current` through two page points (a script's pick). */
export function angleGridLine(pageNum, current, p1, p2) {
  var n = named(pageNum).filter(function (x) {
    return x.name === current;
  })[0];
  if (!n) return { error: "No grid line " + current + " on page " + pageNum };
  if (pageNum !== _page) return { error: "Open page " + pageNum + " first" };
  _anglePick = { line: n.line, p1: p1 };
  _pickAngle(p2);
  return n.line.dir ? { ok: true, name: nameOf(pageNum, n.line) } : { error: "Not angled: see the status line" };
}

/* ── The line's card: double-click a bubble ───────────── */

var _card = null;

function closeCard() {
  if (_card && _card.parentNode) _card.parentNode.removeChild(_card);
  _card = null;
}

function openCard(line, e) {
  closeCard();
  if (typeof document === "undefined") return;
  var wrap = document.getElementById("viewer-wrap");
  if (!wrap) return;
  var r = wrap.getBoundingClientRect();
  var name = nameOf(_page, line);
  var card = document.createElement("div");
  card.className = "grid-card";
  card.style.left = Math.max(4, e.clientX - r.left + 12) + "px";
  card.style.top = Math.max(4, e.clientY - r.top + 12) + "px";
  var label = document.createElement("label");
  label.textContent = "Grid line";
  var input = document.createElement("input");
  input.type = "text";
  input.value = line.label || "";
  input.placeholder = line.label ? "" : name;
  input.title =
    "As the sheet names it (B.6, 1.7): it keeps the name and the lines around it keep theirs. Empty: by position.";
  label.appendChild(input);
  card.appendChild(label);
  var angle = document.createElement("button");
  angle.type = "button";
  angle.textContent = line.dir ? "Square" : "Angle";
  angle.title = line.dir
    ? "Square it again: it rejoins its family's order"
    : "Angle it: then click two points along the angled face";
  card.appendChild(angle);
  function apply() {
    var t = input.value.trim();
    if (t === (line.label || "")) return true;
    var res = nameLine(_page, line, t);
    if (res.error) {
      _hooks.status(res.error, "error");
      input.select();
      return false;
    }
    _hooks.status(
      t ? "Grid " + name + " is named " + res.name : "Grid " + name + " is named by position: " + res.name,
      "ready"
    );
    _hooks.changed(_page);
    _hooks.redraw();
    return true;
  }
  input.addEventListener("keydown", function (ev) {
    ev.stopPropagation();
    if (ev.key === "Enter") {
      if (apply()) closeCard();
    } else if (ev.key === "Escape") closeCard();
  });
  angle.addEventListener("click", function () {
    if (!apply()) return;
    closeCard();
    toggleAngle(line);
  });
  ["mousedown", "click", "dblclick", "wheel"].forEach(function (t) {
    card.addEventListener(t, function (ev) {
      ev.stopPropagation();
    });
  });
  wrap.appendChild(card);
  _card = card;
  setTimeout(function () {
    input.focus();
    input.select();
  }, 0);
  // a press anywhere else applies the name and closes the card
  function away(ev) {
    if (!_card || _card.contains(ev.target)) return;
    window.removeEventListener("mousedown", away, true);
    apply();
    closeCard();
  }
  window.addEventListener("mousedown", away, true);
}

/** Esc: leave the angle pick. Returns true when it was active. */
export function cancel() {
  if (_card) {
    closeCard();
    return true;
  }
  if (!_anglePick) return false;
  _anglePick = null;
  _hooks.status("Angle cancelled", "ready");
  _hooks.redraw();
  return true;
}

/* ── The description's grid section (ABCD G1, building_gen.py) ── */

/**
 * The page's grid as the building description's [building] quantum and
 * [grid] section. Positions, never bays: each line's distance from line 1
 * (along) or line A (across), snapped ONCE here onto the quantum (1/8" or
 * 1 mm) and written as said. Lengths are in the app's frame: x along lines
 * 1..n, y across A.., origin at 1/A; the sheet's rotation and the 1/A corner
 * stay here. An angled line is written as [[grid.angled]]: a point on it and
 * a direction (run, rise) on the quantum; ABCD derives its exact spread.
 *
 * @returns {{ text, largest: {snap, what}, refused: string|null }}
 */
export function toToml(pageNum, meta) {
  var cal = _hooks.calibration(pageNum);
  var list = named(pageNum);
  if (!cal) return { refused: "Set this page's scale first: the grid's lengths need it" };
  // the square lines, in order: the angled line is outside both families
  var nums = list.filter(function (n) {
    return n.line.fam === "num" && !n.line.dir;
  });
  var lets = list.filter(function (n) {
    return n.line.fam === "let" && !n.line.dir;
  });
  if (!nums.length || !lets.length) return { refused: "The grid needs at least a square line 1 and line A" };
  var g = grid(pageNum);
  // the PAGE's frame, x right and y up, from the lowest-left square lines: the
  // 1/A corner says the names, never the geometry (from the corner, a 1/A at
  // the top left or bottom right mirrored the building)
  nums.sort(function (a, b) {
    return a.line.pos - b.line.pos;
  });
  lets.sort(function (a, b) {
    return b.line.pos - a.line.pos;
  });
  var sx = 1;
  var sy = -1; // page y grows down
  var ox = nums[0].line.pos;
  var oy = lets[0].line.pos;
  var q = quantum(cal);
  var largest = { snap: 0, what: "" };
  // a page length → the app frame's length, on the quantum, written as said
  function len(pdf, what) {
    var m = pdf / cal.pdfUnitsPerMetre;
    var n = Math.round(m / q.m);
    var snap = Math.abs(m - n * q.m);
    if (snap > largest.snap) largest = { snap: snap, what: what };
    return sayQ(n, q);
  }
  var out = [];
  out.push("# Grid traced in Take Off, Eh! from " + (meta.fileName || "the sheet") + ", page " + pageNum + ".");
  out.push(
    "# 1/A corner: " +
      { bl: "bottom left", tl: "top left", tr: "top right", br: "bottom right" }[g.corner] +
      " (it names the lines); x to the right from the leftmost square numbered line, y up from the lowest lettered line"
  );
  var along = nums
    .filter(function (n) {
      return !n.line.dir;
    })
    .map(function (n) {
      return '"' + esc(len((n.line.pos - ox) * sx, "line " + n.name)) + '"';
    });
  var across = lets
    .filter(function (n) {
      return !n.line.dir;
    })
    .map(function (n) {
      return '"' + esc(len((n.line.pos - oy) * sy, "line " + n.name)) + '"';
    });
  // which bubbles the lists hold: the angled line takes no slot in them
  // (ABCD letters by position) and is written apart, in [[grid.angled]]
  function names(arr, square) {
    return arr
      .filter(function (n) {
        return !n.line.dir === square;
      })
      .map(function (n) {
        return n.name;
      })
      .join(", ");
  }
  var angledNames = names(list, false);
  out.push(
    "# along: " +
      names(nums, true) +
      " · across: " +
      names(lets, true) +
      (angledNames ? " · angled: " + angledNames : "")
  );
  var body = [];
  body.push("[building]");
  body.push('quantum = "' + esc(q.label) + '"');
  body.push("");
  body.push("[grid]");
  body.push("along = [" + along.join(", ") + "]");
  body.push("across = [" + across.join(", ") + "]");
  // lines named as the sheet names them (B.6, 1.7): the names, in order, when
  // they are not the positions' own (building_gen names by position otherwise)
  namesLines(nums, lets).forEach(function (l) {
    body.push(l);
  });
  list
    .filter(function (n) {
      return n.line.dir;
    })
    .forEach(function (n) {
      var a = anchor(n.line);
      var d = n.line.dir;
      // the two snapped points it was traced through (else two on the line)
      var e = n.line.pick || [a, { x: a.x + d.x * 100, y: a.y + d.y * 100 }];
      var run = (e[1].x - e[0].x) * sx;
      var rise = (e[1].y - e[0].y) * sy;
      body.push("");
      body.push("[[grid.angled]]");
      body.push('name = "' + n.name + '"');
      body.push(
        'through = ["' +
          esc(len((e[0].x - ox) * sx, "angled " + n.name)) +
          '", "' +
          esc(len((e[0].y - oy) * sy, "angled " + n.name)) +
          '"]'
      );
      body.push('direction = ["' + esc(lenSigned(run, len)) + '", "' + esc(lenSigned(rise, len)) + '"]');
    });
  out.push(
    "# Largest snap onto the " +
      q.label +
      " quantum: " +
      sayFine(largest.snap, cal) +
      (largest.what ? " (" + largest.what + ")" : "") +
      "."
  );
  return { text: out.concat([""], body).join("\n") + "\n", largest: largest, refused: null, quantum: q };
}

/** `along_names` / `across_names` lines, when a family's names are not its positions' own. */
export function namesLines(nums, lets) {
  var out = [];
  [
    [
      "along_names",
      nums,
      function (i) {
        return String(i + 1);
      }
    ],
    ["across_names", lets, rowDesignation]
  ].forEach(function (f) {
    var names = f[1].map(function (n) {
      return n.name;
    });
    var own = names.every(function (nm, i) {
      return nm === f[2](i);
    });
    if (!own)
      out.push(
        f[0] +
          " = [" +
          names
            .map(function (nm) {
              return '"' + esc(nm) + '"';
            })
            .join(", ") +
          "]"
      );
  });
  return out;
}

function lenSigned(pdf, len) {
  var s = len(Math.abs(pdf), "angled direction");
  return pdf < 0 && s !== "0" ? "-" + s : s;
}

function quantum(cal) {
  return cal.imperial ? { m: 0.0254 / 8, label: '1/8"', imperial: true } : { m: 0.001, label: "1 mm", imperial: false };
}

/** n quanta, said: 16'-5", 29'-5 1/2", 4250mm, 0. */
function sayQ(n, q) {
  if (n === 0) return "0";
  var neg = n < 0;
  n = Math.abs(n);
  var s;
  if (!q.imperial) {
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

/** A snap, finer than the quantum: in 1/64" or tenths of a mm. */
function sayFine(m, cal) {
  if (!cal.imperial) return (m * 1000).toFixed(2) + " mm";
  return Math.round((m / 0.0254) * 64) + '/64"';
}

function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function isBusy() {
  return !!(_drag || _anglePick);
}
