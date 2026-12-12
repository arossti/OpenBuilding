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
import { storeyAt, checkLevels, ruledOn } from "./shared/level-lines.mjs";
import { sayLevels } from "./shared/levels.mjs";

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
  recorded: function () {}, // a grid change took an undo step
  operators: null, // pageNum → Promise<{ ops, vpTx, OPS }>
  // level lines (TAKEOFF-PROJECTED-HOSTS.md Phase 1a): an elevation's top and bottom margins pull them
  storeys: function () {
    return [];
  }, // → shared/level-lines.mjs storeyLevels(project)
  levelPage: function () {
    return false;
  }, // pageNum → the page is an elevation or a section
  levelsChanged: function () {} // (pageNum, line): a level line was named or moved; the app arbitrates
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
  _syncMarginTitles();
}

/** An elevation's top and bottom margins pull level lines; a plan's, lettered grid lines. */
function _syncMarginTitles() {
  if (typeof document === "undefined") return;
  var lvl = _page && _hooks.levelPage(_page);
  ["top", "bottom"].forEach(function (side) {
    var el = document.querySelector(".grid-pull-" + side);
    if (el) el.title = lvl ? "Pull a level line (it names a storey)" : "Pull a lettered grid line";
  });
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
    lines: named(pageNum)
      .map(function (n) {
        var out = { name: n.name, fam: n.line.fam, pos: n.line.pos };
        if (n.line.label) out.label = n.line.label;
        if (n.line.dir) out.dir = n.line.dir;
        if (n.line.pick) out.pick = n.line.pick;
        return out;
      })
      .concat(
        g.lines
          .filter(function (l) {
            return l.fam === "lvl";
          })
          .map(function (l) {
            var out = { fam: "lvl", pos: l.pos, level_m: l.level_m };
            if (l.ruled) out.ruled = l.ruled;
            return out;
          })
      )
  };
}

export function loadGrid(pageNum, data) {
  if (!data || !data.lines) return;
  _loadRaw(pageNum, data);
  _saved[pageNum] = rawGrid(pageNum);
  _syncCornerChip();
}

function _loadRaw(pageNum, data) {
  _grids[pageNum] = {
    corner: data.corner || "bl",
    lines: data.lines.map(function (l) {
      return {
        id: _nextId++,
        fam: l.fam,
        pos: l.pos,
        dir: l.dir || null,
        pick: l.pick || null,
        label: l.label || null,
        level_m: l.fam === "lvl" && typeof l.level_m === "number" ? l.level_m : null,
        ruled: l.ruled || null
      };
    })
  };
}

export function reset() {
  closeCard();
  _grids = {};
  _saved = {};
  _undo = [];
  _redo = [];
  _targets = {};
  _drag = null;
  _anglePick = null;
}

/* ── Undo: each change a page's grid before and after ──── */

// Every change the grid makes (a line pulled, moved, removed, named, angled or
// squared, the corner cycled) is one step: its page's grid before and after,
// as the project keeps it. The app's ⌘Z order takes "grid" from the hook
// `recorded` and calls undo() / redo() here.
var _saved = {}; // pageNum → the grid as last committed
var _undo = [];
var _redo = [];
var EMPTY = JSON.stringify({ corner: "bl", lines: [] });

function rawGrid(pageNum) {
  var g = _grids[pageNum];
  if (!g) return EMPTY;
  return JSON.stringify({
    corner: g.corner,
    lines: g.lines.map(function (l) {
      var r = { fam: l.fam, pos: l.pos, dir: l.dir || null, pick: l.pick || null, label: l.label || null };
      if (l.fam === "lvl") {
        r.level_m = l.level_m;
        r.ruled = l.ruled || null;
      }
      return r;
    })
  });
}

function commit(pageNum) {
  var now = rawGrid(pageNum);
  var before = _saved[pageNum] || EMPTY;
  if (now !== before) {
    _undo.push({ page: pageNum, before: before, after: now });
    _redo = [];
    _saved[pageNum] = now;
    _hooks.recorded();
  }
  _hooks.changed(pageNum);
}

function restore(pageNum, state) {
  closeCard();
  _anglePick = null;
  _drag = null;
  _loadRaw(pageNum, JSON.parse(state));
  _saved[pageNum] = state;
  _syncCornerChip();
  _hooks.changed(pageNum);
  _hooks.redraw();
}

/**
 * Edit ▸ Copy Grids (Andy 2026-12-09): one page's grid pasted onto another, its
 * typed names and 1/A corner with it, so a line is the same line on every sheet
 * (no redraw, no drift between lines). A set's sheets need not register (Christin's
 * A101 plan sits 2.79 pt right of A100's on the paper): each family is moved
 * whole, never a line alone, by the one offset that sets the most of its square
 * lines on this sheet's own lines (its drawn grid, ICF cores, wall centres and
 * faces), when at least half of them and two agree; else it stands where it was.
 * Replaces the page's grid; one undo step.
 * → null (nothing to copy), or { lines, shift: { num, let } (page points; null:
 *   this sheet's lines not read yet), on, of (square lines on this sheet's lines) }.
 */
var REG_REACH = 6; // page points: the furthest a family is moved to its sheet (2 mm on paper)
var REG_TOL = 0.25; // page points: a line on a sheet's line

export function copyGrid(fromPage, toPage) {
  var src = _grids[fromPage];
  if (!src || !src.lines.length || fromPage === toPage) return null;
  closeCard();
  _anglePick = null;
  _drag = null;
  _loadRaw(toPage, JSON.parse(rawGrid(fromPage)));
  var t = _targets[toPage];
  var shift = null;
  if (t && t !== "pending") {
    shift = { num: _register(_grids[toPage].lines, "num", t.v), let: _register(_grids[toPage].lines, "let", t.h) };
    _shiftGrid(_grids[toPage].lines, shift.num, shift.let);
  }
  if (toPage === _page) _syncCornerChip();
  commit(toPage);
  _hooks.redraw();
  var on = linesOnSheet(toPage, REG_TOL);
  return { lines: src.lines.length, shift: shift, on: on ? on.on : null, of: on ? on.of : null };
}

// The one offset that sets the most of a family's square lines on the sheet's
// lines; of offsets setting as many, the one leaving them nearest their lines.
function _register(lines, fam, targets) {
  var sq = lines.filter(function (l) {
    return l.fam === fam && !l.dir;
  });
  if (!sq.length || !targets || !targets.length) return 0;
  function fit(off) {
    var n = 0;
    var res = 0;
    sq.forEach(function (l) {
      var d = Infinity;
      targets.forEach(function (c) {
        d = Math.min(d, Math.abs(c.pos - (l.pos + off)));
      });
      if (d <= REG_TOL) {
        n++;
        res += d;
      }
    });
    return { off: off, n: n, res: res };
  }
  var best = fit(0);
  sq.forEach(function (l) {
    targets.forEach(function (c) {
      var off = c.pos - l.pos;
      if (Math.abs(off) > REG_REACH) return;
      var f = fit(off);
      if (f.n > best.n || (f.n === best.n && f.res < best.res - 1e-6)) best = f;
    });
  });
  return best.n >= Math.max(2, Math.ceil(sq.length / 2)) ? best.off : 0;
}

// Move a page's grid by dx (its numbered lines) and dy (its lettered lines). An
// angled line moves by both: its picks with them, its anchor along its centre line.
function _shiftGrid(lines, dx, dy) {
  if (!dx && !dy) return;
  lines.forEach(function (l) {
    if (!l.dir) {
      l.pos += l.fam === "num" ? dx : dy;
      return;
    }
    l.pos += l.fam === "num" ? dx - (dy * l.dir.x) / l.dir.y : dy - (dx * l.dir.y) / l.dir.x;
    if (l.pick)
      l.pick = l.pick.map(function (q) {
        return { x: q.x + dx, y: q.y + dy };
      });
  });
}

/**
 * How many of a page's square lines lie on a line the sheet draws (its grid,
 * ICF cores, wall centres and faces: the snap targets), within `tol` page
 * points: { on, of }, or null while the targets are prepared.
 */
export function linesOnSheet(pageNum, tol) {
  var t = _targets[pageNum];
  if (!t || t === "pending") return null;
  var square = ((_grids[pageNum] || {}).lines || []).filter(function (l) {
    return !l.dir;
  });
  var on = square.filter(function (l) {
    return (l.fam === "num" ? t.v : t.h).some(function (c) {
      return Math.abs(c.pos - l.pos) <= tol;
    });
  }).length;
  return { on: on, of: square.length };
}

/** Undo the last grid change: its page number, or null when there is none. */
export function undo() {
  var h = _undo.pop();
  if (!h) return null;
  restore(h.page, h.before);
  _redo.push(h);
  return h.page;
}

/** Redo the last undone grid change: its page number, or null. */
export function redo() {
  var h = _redo.pop();
  if (!h) return null;
  restore(h.page, h.after);
  _undo.push(h);
  return h.page;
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
  // names the sequence gives are reserved, so a line named by position skips them
  function reserve(seq) {
    Object.keys(seq).forEach(function (i) {
      typed[seq[i]] = true;
    });
    return seq;
  }
  var seq = reserve(bySequence(sqNums, typed));
  sqNums.forEach(function (l, i) {
    out.push({ line: l, name: l.label || seq[i] || next(num), index: i, first: sqNums[0] });
  });
  k = 0;
  seq = reserve(bySequence(sqLets, typed));
  sqLets.forEach(function (l, i) {
    out.push({ line: l, name: l.label || seq[i] || next(rowDesignation), index: i, first: sqLets[0] });
  });
  k = 0;
  // every name given so far is taken: an in-between name never repeats one
  out.forEach(function (n) {
    typed[n.name] = true;
  });
  lines
    .filter(function (l) {
      return l.dir;
    })
    .forEach(function (l) {
      var nm = l.label || between(l, out, typed) || next(ang);
      typed[nm] = true;
      out.push({ line: l, name: nm, index: -1, first: null });
    });
  return out;
}

/**
 * An angled line wholly between two neighbouring square lines of its family,
 * across the grid's span (from the other family's first square line to its
 * last), takes the in-between name: 2.1 between 2 and 3, B.1 between B and C
 * (Andy 2026-12-08); else null, and it is S1, S2 … A line that crosses one of
 * its family, or a grid with too few lines to say, gets no in-between name.
 */
function between(l, named, taken) {
  var own = named.filter(function (n) {
    return n.index >= 0 && n.line.fam === l.fam;
  });
  var other = named.filter(function (n) {
    return n.index >= 0 && n.line.fam !== l.fam;
  });
  if (own.length < 2 || other.length < 2) return null;
  var p = l.pick ? l.pick[0] : _size ? anchor(l) : null;
  if (!p) return null;
  var d = l.dir;
  var span = other.map(function (n) {
    return n.line.pos;
  });
  var lo = Math.min.apply(null, span);
  var hi = Math.max.apply(null, span);
  // where the line stands on its family's axis at either end of the span
  function at(v) {
    return l.fam === "num" ? p.x + ((v - p.y) * d.x) / d.y : p.y + ((v - p.x) * d.y) / d.x;
  }
  var c0 = Math.min(at(lo), at(hi));
  var c1 = Math.max(at(lo), at(hi));
  var sorted = own.slice().sort(function (a, b) {
    return a.line.pos - b.line.pos;
  });
  for (var i = 0; i + 1 < sorted.length; i++) {
    if (!(sorted[i].line.pos < c0 && c1 < sorted[i + 1].line.pos)) continue;
    var a = sorted[i];
    var b = sorted[i + 1];
    var base;
    // after the lower of two consecutive numbers or letters (6.1 between 7 and
    // 6 on a sheet numbered 7 6 5), else after the earlier in the naming order
    var na = stepOf(a.name);
    var nb = stepOf(b.name);
    if (na && nb && na.kind === nb.kind && Math.abs(na.v - nb.v) === 1) base = na.v < nb.v ? a.name : b.name;
    else base = a.index < b.index ? a.name : b.name;
    if (base.indexOf(".") >= 0) return null; // 1.7.1 is no name
    for (var k = 1; k <= 9; k++) {
      var nm = base + "." + k;
      if (!taken[nm] && NAME_RE.test(nm)) return nm;
    }
    return null;
  }
  return null;
}

// A typed name in a sequence: a whole number (7) or one letter (C); dotted
// names (1.7, B.6) are between lines and say nothing of the step.
function stepOf(name) {
  if (/^\d+$/.test(name)) return { kind: "n", v: Number(name) };
  if (/^[A-Z]$/.test(name)) return { kind: "l", v: name.charCodeAt(0) - 65 };
  return null;
}

/**
 * Names for a family's untyped square lines (in naming order) that carry on
 * the sequence the sheet's typed names run in. A north elevation reads
 * 8 7 6 … from its left: a line pulled left of 7 is 8, not 1 (Christin's
 * A200). The typed whole numbers (or single letters) must run one way; each
 * untyped line counts on from the nearest typed one before it, else back
 * from the nearest after it. A name already typed, taken, or before 1 / A
 * is no name, and the line is named by position as before. → { i: name }.
 */
function bySequence(lines, typed) {
  var steps = lines.map(function (l) {
    return l.label ? stepOf(l.label) : null;
  });
  var known = [];
  steps.forEach(function (s, i) {
    if (s) known.push({ i: i, s: s });
  });
  if (known.length < 2) return {};
  var kind = known[0].s.kind;
  for (var j = 1; j < known.length; j++) {
    if (known[j].s.kind !== kind) return {};
  }
  var dir = Math.sign(known[1].s.v - known[0].s.v);
  for (j = 1; j < known.length; j++) {
    if (Math.sign(known[j].s.v - known[j - 1].s.v) !== dir) return {};
  }
  if (!dir) return {};
  function say(v) {
    return kind === "n" ? String(v) : rowDesignation(v);
  }
  function untyped(from, to) {
    var n = 0;
    for (var u = from; u < to; u++) {
      if (!lines[u].label) n++;
    }
    return n;
  }
  var out = {};
  var taken = {};
  lines.forEach(function (l, i) {
    if (l.label) return;
    var before = null;
    var after = null;
    for (var a = i - 1; a >= 0 && !before; a--) {
      if (steps[a]) before = { i: a, s: steps[a] };
    }
    for (var b = i + 1; b < lines.length && !after; b++) {
      if (steps[b]) after = { i: b, s: steps[b] };
    }
    // the steps are the untyped lines between: a dotted line (7.1) is not one
    var v = before ? before.s.v + dir * untyped(before.i + 1, i + 1) : after.s.v - dir * untyped(i, after.i);
    var min = kind === "n" ? 1 : 0;
    if (kind === "l" && v > 25) return;
    var name = say(v);
    if (v < min || typed[name] || taken[name]) return;
    taken[name] = true;
    out[i] = name;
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
  drawLevels(ctx, pageNum);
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

/* ── Level lines (TAKEOFF-PROJECTED-HOSTS.md Phase 1a) ── */

/** The page's level lines as level-lines.mjs reads them. */
export function levelLines(pageNum) {
  var g = _grids[pageNum];
  return g
    ? g.lines.filter(function (l) {
        return l.fam === "lvl";
      })
    : [];
}

/** Each level line's state: "ok", or "bad" (no storey, or a disagreement not yet ruled on). */
function levelStates(pageNum, extra) {
  var lines = levelLines(pageNum).slice();
  if (extra && extra.fam === "lvl" && lines.indexOf(extra) < 0) lines.push(extra);
  var storeys = _hooks.storeys();
  var cal = _hooks.calibration(pageNum);
  var bad = {};
  if (cal && cal.pdfUnitsPerMetre) {
    var chk = checkLevels(lines, cal.pdfUnitsPerMetre, storeys);
    chk.pairs.forEach(function (p) {
      if (!p.agree && !ruledOn(p)) bad[p.upper.id] = bad[p.lower.id] = true;
    });
  }
  return {
    lines: lines,
    storeys: storeys,
    name: function (l) {
      var s = storeyAt(storeys, l.level_m);
      return s ? s.name : "?";
    },
    bad: function (l) {
      return !storeyAt(storeys, l.level_m) || !!bad[l.id];
    }
  };
}

function drawLevels(ctx, pageNum) {
  var st = levelStates(pageNum, _drag && _drag.line);
  if (!st.lines.length) return;
  var k = CANVAS_PER_PT;
  var px = 1 / Math.max(_hooks.zoom(), 0.05);
  st.lines.forEach(function (l) {
    var e = ends(l);
    if (!e) return;
    var active = _drag && _drag.line === l;
    var colour = active ? "#ffb000" : st.bad(l) ? "#ff5252" : "#8bc34a";
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.min(8, Math.max(1, (active ? 2.5 : 1.5) * px));
    ctx.setLineDash([12 * px, 4 * px]);
    ctx.beginPath();
    ctx.moveTo(e[0].x * k, e[0].y * k);
    ctx.lineTo(e[1].x * k, e[1].y * k);
    ctx.stroke();
    ctx.setLineDash([]);
    e.forEach(function (p) {
      bubble(ctx, p, st.name(l), colour, active);
    });
  });
}

/** The readout beside a level line: its storey, and the sheet against the storeys to its neighbours. */
function describeLevel(pageNum, line) {
  var st = levelStates(pageNum, line);
  var out = ["Level line " + st.name(line)];
  var cal = _hooks.calibration(pageNum);
  if (!cal || !cal.pdfUnitsPerMetre) return out.concat(["set the page's scale"]);
  checkLevels(st.lines, cal.pdfUnitsPerMetre, st.storeys).pairs.forEach(function (p) {
    if (p.upper !== line && p.lower !== line) return;
    out.push(
      st.name(p.lower) +
        "→" +
        st.name(p.upper) +
        "  " +
        said(p.measured * cal.pdfUnitsPerMetre, cal) +
        (p.agree ? ", as the storeys say" : "; the storeys say " + said(p.said * cal.pdfUnitsPerMetre, cal))
    );
  });
  return out;
}

/** The user's ruling on a level line's disagreement: { by: "storeys", off, with } kept on the line. */
export function ruleLevel(pageNum, line, ruling) {
  line.ruled = ruling;
  commit(pageNum);
  _hooks.redraw();
}

export function removeLevelLine(pageNum, line) {
  var g = _grids[pageNum];
  if (!g || g.lines.indexOf(line) < 0) return;
  g.lines.splice(g.lines.indexOf(line), 1);
  commit(pageNum);
  _hooks.redraw();
}

/** A storey's level retyped (the elevation ruled right): every page's level lines naming it follow. */
export function retypeLevel(from, to) {
  Object.keys(_grids).forEach(function (pg) {
    var hit = false;
    _grids[pg].lines.forEach(function (l) {
      if (l.fam === "lvl" && typeof l.level_m === "number" && Math.abs(l.level_m - from) <= 1e-6) {
        l.level_m = to;
        l.ruled = null;
        hit = true;
      }
    });
    if (hit) commit(+pg);
  });
  _hooks.redraw();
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
 * A length in page points, for the eye: to 1/8" or 1 mm, in the sheet's
 * units (the description itself is whole mm), written: 16'-5", 23'-2 1/2", 4250 mm.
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
  // 0 — drawn grid lines: a CENTRE LINE, a long dash and a short dash
  // repeating along one axis over a good part of the page (centreLines).
  // Whether the sheet draws it with a PDF dash pattern (DASHES) or as short
  // strokes on any layer (Christin: 35.4 + 7.1 pt dashes on LINES-MEDIUM).
  centreLines(items, W, H).forEach(function (c) {
    push(c.vert ? v : h, c.pos, "drawn grid", 0, c.lo, c.hi);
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

/**
 * The sheet's centre lines, square to the page: each axis-aligned stroke
 * piece (a 2-point open item, any layer but text and fills) gathered by its
 * line (within 0.3 pt). A line is a centre line when it repeats TWO dash
 * lengths, long and short (the long at least 4 mm on the paper and twice the
 * short, each at least four times, a piece within 6 % of its length), and the long dashes recur at
 * a steady period (most steps a whole number of periods, within 6 %), over at
 * least 30 % of the page. A uniformly dashed line, a dimension or a hatch
 * repeats one length; a wall's faces are long and few. The grid is the
 * pattern most of those lines share; shorter lines in that same pattern
 * (three long dashes or more) are grid lines too.
 * → [{ vert, pos, lo, hi, n, dash: [long, short, period] }]
 */
export function centreLines(items, W, H) {
  var lines = { v: [], h: [] };
  items.forEach(function (it) {
    if (it.closed || it.pts.length !== 2) return;
    if (it.layer === "TEXT" || it.layer === "SOLID" || it.layer.indexOf("POCHE-") === 0) return;
    var a = it.pts[0];
    var b = it.pts[1];
    var vert = Math.abs(a.x - b.x) < 0.3;
    if (!vert && Math.abs(a.y - b.y) >= 0.3) return;
    var lo = vert ? Math.min(a.y, b.y) : Math.min(a.x, b.x);
    var hi = vert ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
    if (hi - lo < 0.5) return;
    (vert ? lines.v : lines.h).push({ c: vert ? (a.x + b.x) / 2 : (a.y + b.y) / 2, lo: lo, hi: hi, len: hi - lo });
  });
  var runs = [];
  [
    ["v", true, H],
    ["h", false, W]
  ].forEach(function (f) {
    var ps = lines[f[0]].sort(function (p, q) {
      return p.c - q.c;
    });
    // runs of pieces on one line: each within 0.3 pt of the run's first
    var i = 0;
    while (i < ps.length) {
      var j = i;
      while (j < ps.length && ps[j].c - ps[i].c <= 0.3) j++;
      runs.push({ vert: f[1], span: f[2], run: ps.slice(i, j) });
      i = j;
    }
  });
  // 1: the long centre lines, any pattern
  var found = [];
  runs.forEach(function (r) {
    var c = centreLine(r.run, r.span);
    if (c) {
      found.push({ vert: r.vert, pos: c.pos, lo: c.lo, hi: c.hi, n: r.run.length, dash: c.dash });
      r.done = true;
    }
  });
  // 2: the sheet's GRID is the pattern most of them share (Christin: 35.43 +
  // 7.08 pt at 56.70; its property and hidden lines have their own patterns)
  var best = null;
  found.forEach(function (c) {
    var same = found.filter(function (d) {
      return near(d.dash[0], c.dash[0]) && near(d.dash[1], c.dash[1]);
    }).length;
    if (!best || same > best.same) best = { dash: c.dash, same: same };
  });
  if (!best || best.same < 2) return [];
  var out = found.filter(function (d) {
    return near(d.dash[0], best.dash[0]) && near(d.dash[1], best.dash[1]);
  });
  // 3: the short lines in that pattern (Christin's 1.7 crosses a third of
  // the plan): three long dashes or more, at its period
  runs.forEach(function (r) {
    if (r.done || r.run.length < 6) return;
    var c = pattern(r.run, best.dash[0], best.dash[1]);
    if (!c || !near(c.dash[2], best.dash[2])) return;
    var lo = Infinity;
    var hi = -Infinity;
    r.run.forEach(function (p) {
      lo = Math.min(lo, p.lo);
      hi = Math.max(hi, p.hi);
    });
    out.push({ vert: r.vert, pos: c.pos, lo: lo, hi: hi, n: r.run.length, dash: c.dash });
  });
  return out;
}

function median(a) {
  var s = a.slice().sort(function (p, q) {
    return p - q;
  });
  return s[s.length >> 1];
}

function centreLine(run, span) {
  if (run.length < 8) return null;
  var lo = Infinity;
  var hi = -Infinity;
  run.forEach(function (p) {
    lo = Math.min(lo, p.lo);
    hi = Math.max(hi, p.hi);
  });
  if (hi - lo < 0.3 * span) return null;
  // the two dash lengths: each common length (four pieces or more) tried as
  // the long dash, with each common length under half of it as the short,
  // commonest first; the first pair that passes is the line's (a few odd
  // pieces where it meets a bubble or a wall do not decide it)
  var lens = run.map(function (p) {
    return p.len;
  });
  var common = [];
  lens
    .slice()
    .sort(function (p, q) {
      return p - q;
    })
    .forEach(function (l) {
      if (
        common.some(function (c) {
          return near(l, c.l);
        })
      )
        return;
      var n = lens.filter(function (m) {
        return near(m, l);
      }).length;
      if (n >= 4) common.push({ l: l, n: n });
    });
  common.sort(function (p, q) {
    return q.n - p.n;
  });
  for (var a = 0; a < common.length; a++) {
    for (var b = 0; b < common.length; b++) {
      if (common[b].l > common[a].l / 2) continue;
      var ok = pattern(run, common[a].l, common[b].l);
      if (ok) return { pos: ok.pos, lo: lo, hi: hi, dash: ok.dash };
    }
  }
  return null;
}

function len(p) {
  return p.len;
}

function near(l, m) {
  return Math.abs(l - m) <= 0.06 * m;
}

// a centre line's long dash is centimetres on the paper (Christin's 12.5 mm);
// a siding, shingle or hatch texture repeats dashes of a millimetre or two
var MIN_LONG_DASH = (4 / 25.4) * 72; // 4 mm on the paper, in points

/** Long dashes of length L and short of S, alternating at a steady period: the line's position, or null. */
function pattern(run, L, S) {
  if (L < MIN_LONG_DASH) return null;
  var longs = run.filter(function (p) {
    return near(p.len, L);
  });
  var shorts = run.filter(function (p) {
    return near(p.len, S);
  });
  // long and short alternate: about as many of each
  if (shorts.length < 0.5 * longs.length || shorts.length > 2 * longs.length) return null;
  // a steady period: the long dashes' steps, most a whole number of periods
  var starts = longs
    .map(function (p) {
      return p.lo;
    })
    .sort(function (p, q) {
      return p - q;
    });
  var steps = [];
  for (var k = 1; k < starts.length; k++) if (starts[k] - starts[k - 1] > 0.5) steps.push(starts[k] - starts[k - 1]);
  if (steps.length < 3) return null;
  var P = median(steps);
  if (P < L) return null;
  var steady = steps.filter(function (d) {
    var m = Math.round(d / P);
    return m >= 1 && Math.abs(d - m * P) <= 0.06 * P;
  }).length;
  if (steady < 0.6 * steps.length) return null;
  return {
    pos: median(
      longs.concat(shorts).map(function (p) {
        return p.c;
      })
    ),
    dash: [median(longs.map(len)), median(shorts.map(len)), P]
  };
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
  commit(_page);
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
  if (fam === "let" && _hooks.levelPage(_page)) {
    if (!_hooks.storeys().length) {
      _hooks.status("Give the floors their Levels first (the summary table): a level line names a storey", "error");
      return;
    }
    fam = "lvl";
  }
  var line = { id: _nextId++, fam: fam, pos: 0, dir: null, level_m: null, ruled: null };
  _drag = { line: line, isNew: true };
  _follow(e);
  _bindDragWindow();
}

function startMove(line, e) {
  var name = line.fam === "lvl" ? levelStates(_page).name(line) : nameOf(_page, line);
  _drag = { line: line, isNew: false, was: line.pos, name: name, downX: e.clientX, downY: e.clientY };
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
  var r = (line.fam === "lvl" ? describeLevel(_page, line) : describe(_page, line)) || [];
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
        _hooks.status((d.line.fam === "lvl" ? "Level line " : "Grid ") + name + " removed", "ready");
        commit(_page);
      }
      _hooks.redraw();
      return;
    }
    if (d.isNew) g.lines.push(d.line);
    if (d.line.fam === "lvl") {
      // a new level line names its storey first; a moved one is read against the storeys again
      d.line.ruled = null;
      commit(_page);
      _hooks.redraw();
      if (d.isNew) openCard(d.line, e);
      else _hooks.levelsChanged(_page, d.line);
      return;
    }
    var desc = describe(_page, d.line) || [];
    _hooks.status(desc.join(" · ") + (d.snap ? " · on the " + d.snap.kind : ""), "ready");
    commit(_page);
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
    commit(_page);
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
  _anglePick = null;
  var err = angleThrough(ap.line, ap.p1, p);
  if (err) {
    _hooks.status(err, "error");
    _hooks.redraw();
    return;
  }
  _hooks.status(sayAngled(ap.line), "ready");
  commit(_page);
  _hooks.redraw();
}

/** The family a direction belongs to: a numbered line runs more up-and-down than across. */
function famOf(dx, dy) {
  return Math.abs(dy) >= Math.abs(dx) ? "num" : "let";
}

/**
 * Angle `line` through two page points (snapped), or say why not → error | null.
 * Its pos is where it crosses the page's centre line across its family.
 */
function angleThrough(line, p1, p2) {
  var dx = p2.x - p1.x;
  var dy = p2.y - p1.y;
  var len = Math.hypot(dx, dy);
  if (len < 1) return "The two points are the same: angle cancelled";
  var d = { x: dx / len, y: dy / len };
  // Keep each family on its side of the diagonal
  if (famOf(d.x, d.y) !== line.fam)
    return (
      "That direction belongs to the other family: pull a " +
      (line.fam === "num" ? "lettered" : "numbered") +
      " line for it"
    );
  if (line.fam === "num" && d.y < 0) d = { x: -d.x, y: -d.y };
  if (line.fam === "let" && d.x < 0) d = { x: -d.x, y: -d.y };
  if (line.fam === "num") line.pos = p1.x + ((_size.height / 2 - p1.y) * d.x) / d.y;
  else line.pos = p1.y + ((_size.width / 2 - p1.x) * d.y) / d.x;
  line.dir = d;
  line.pick = [p1, p2]; // the two snapped points the description writes
  return null;
}

function sayAngled(line) {
  var d = line.dir;
  var deg = (Math.atan2(line.fam === "num" ? d.x : d.y, line.fam === "num" ? d.y : d.x) * 180) / Math.PI;
  return (
    "Grid " +
    nameOf(_page, line) +
    " angled " +
    Math.abs(deg).toFixed(2) +
    "° off square, outside the " +
    (line.fam === "num" ? "numbering" : "lettering") +
    " (ABCD sets its exact spread)"
  );
}

/**
 * The Angled Gridline tool (Andy 2026-12-08): a new grid line through two
 * snapped points, its family by its direction. A square pair of points makes
 * a square line. One undo step. → { ok, name } or { error }.
 */
export function addAngledLine(pageNum, p1, p2) {
  if (pageNum !== _page || !_size) return { error: "Open page " + pageNum + " first" };
  var dx = p2.x - p1.x;
  var dy = p2.y - p1.y;
  if (Math.hypot(dx, dy) < 1) return { error: "The two points are the same: no line drawn" };
  var line = { id: _nextId++, fam: famOf(dx, dy), pos: 0, dir: null, pick: null, label: null };
  var square = line.fam === "num" ? Math.abs(dx) < 1e-6 : Math.abs(dy) < 1e-6;
  if (square) line.pos = line.fam === "num" ? p1.x : p1.y;
  else angleThrough(line, p1, p2);
  grid(pageNum).lines.push(line);
  commit(pageNum);
  _syncCornerChip();
  var name = nameOf(pageNum, line);
  _hooks.status(square ? "Grid " + name + " drawn square to the sheet" : sayAngled(line), "ready");
  _hooks.redraw();
  return { ok: true, name: name };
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
    commit(pageNum);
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
  if (line.fam === "lvl") return openLevelCard(line, e);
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
    commit(_page);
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

/** A level line's card: the storey it marks, picked from the storeys the floors' Levels make. */
function openLevelCard(line, e) {
  var wrap = document.getElementById("viewer-wrap");
  if (!wrap) return;
  var r = wrap.getBoundingClientRect();
  var storeys = _hooks.storeys();
  var cal = _hooks.calibration(_page);
  var card = document.createElement("div");
  card.className = "grid-card";
  card.style.left = Math.max(4, e.clientX - r.left + 12) + "px";
  card.style.top = Math.max(4, e.clientY - r.top + 12) + "px";
  var label = document.createElement("label");
  label.textContent = "Level line";
  var pick = document.createElement("select");
  pick.title = "The storey this line marks, as the floors' Levels make them (not the drawing's figure)";
  var none = document.createElement("option");
  none.value = "";
  none.textContent = "the storey it marks…";
  pick.appendChild(none);
  storeys.forEach(function (s) {
    var o = document.createElement("option");
    o.value = String(s.level);
    o.textContent = s.name + ", " + sayLevels([s.level], !!(cal && cal.imperial)) + ": " + s.floors[0];
    if (storeyAt([s], line.level_m)) o.selected = true;
    pick.appendChild(o);
  });
  label.appendChild(pick);
  card.appendChild(label);
  var remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";
  card.appendChild(remove);
  pick.addEventListener("change", function () {
    if (!pick.value) return;
    line.level_m = +pick.value;
    line.ruled = null;
    commit(_page);
    closeCard();
    _hooks.redraw();
    _hooks.status("Level line " + storeyAt(storeys, line.level_m).name + " placed", "ready");
    _hooks.levelsChanged(_page, line);
  });
  remove.addEventListener("click", function () {
    closeCard();
    removeLevelLine(_page, line);
    _hooks.status("Level line removed", "ready");
  });
  pick.addEventListener("keydown", function (ev) {
    ev.stopPropagation();
    if (ev.key === "Escape") closeCard();
  });
  ["mousedown", "click", "dblclick", "wheel"].forEach(function (t) {
    card.addEventListener(t, function (ev) {
      ev.stopPropagation();
    });
  });
  wrap.appendChild(card);
  _card = card;
  setTimeout(function () {
    pick.focus();
  }, 0);
  function away(ev) {
    if (!_card || _card.contains(ev.target)) return;
    window.removeEventListener("mousedown", away, true);
    closeCard();
    _hooks.redraw();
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

/* ── The description's grid section (ABCD G1) ── */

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

function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function isBusy() {
  return !!(_drag || _anglePick);
}
