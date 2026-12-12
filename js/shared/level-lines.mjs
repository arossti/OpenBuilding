// level-lines.mjs
// Take Off's level lines on an elevation (docs/workplans/TAKEOFF-PROJECTED-HOSTS.md, Phase 1a; Andy 2026-12-11):
// a horizontal line snapped to the level line the architect drew, named by the STOREY it marks (L1, L2 … from the
// lowest, and Roof), never by the drawing's figure, so no datum arithmetic. It keeps the storey's level (`level_m`),
// so a storey added later does not rename it. Two level lines of one view measure a storey's height on the sheet;
// where that differs from the storeys' own levels (the floors' Levels, read or typed) by more than 2 quanta, the
// user arbitrates which is right before the lines are used (Andy: "some form of arbitration should derive which is
// correct before proceeding"). Pure: no DOM, so node can check it.

var FLOORS = ["slab_foundation", "slab_above_grade"];
var SAME = 1e-6; // metres: two levels that are one level
export var LEVEL_REACH = 0.002; // metres: 2 quanta (the description's 1 mm), a disagreement past it is arbitrated

/**
 * The storeys a level line can name: each floor level (the floors' Levels, from every plan), lowest first, then the
 * roof plan's level when it is above them. → [{ level, name ("L1" …, "Roof"), floors: ["label (sheet)"], roof }]
 */
export function storeyLevels(project) {
  var byLevel = [];
  var roof = null;
  var add = function (lv, label) {
    var s = byLevel.filter(function (x) {
      return Math.abs(x.level - lv) <= SAME;
    })[0];
    if (!s) byLevel.push((s = { level: lv, floors: [], roof: false }));
    if (s.floors.indexOf(label) < 0) s.floors.push(label);
  };
  ((project && project.pages) || []).forEach(function (page) {
    var sheet = page.sheetId || "page " + page.pageNum;
    var named = function (p, what) {
      var l = p.label || what;
      return l.indexOf("(" + sheet + ")") >= 0 ? l : l + " (" + sheet + ")";
    };
    (page.polygons || []).forEach(function (p) {
      if (!p.levels_m || !p.levels_m.length) return;
      if (FLOORS.indexOf(p.component) >= 0)
        p.levels_m.forEach(function (lv) {
          if (typeof lv === "number" && isFinite(lv)) add(lv, named(p, "a floor"));
        });
      else if (p.component === "roof_plan" && roof === null && typeof p.levels_m[0] === "number")
        roof = { level: p.levels_m[0], label: named(p, "the roof plan") };
    });
  });
  byLevel.sort(function (a, b) {
    return a.level - b.level;
  });
  byLevel.forEach(function (s, i) {
    s.name = "L" + (i + 1);
  });
  if (roof && (!byLevel.length || roof.level > byLevel[byLevel.length - 1].level + SAME))
    byLevel.push({ level: roof.level, name: "Roof", floors: [roof.label], roof: true });
  return byLevel;
}

/** The storey at a level, or null. */
export function storeyAt(storeys, level) {
  if (typeof level !== "number") return null;
  return (
    storeys.filter(function (s) {
      return Math.abs(s.level - level) <= SAME;
    })[0] || null
  );
}

/**
 * The level lines of one sheet, read against the storeys. lines: [{ id, pos (page y, down), level_m, ruled }],
 * upm: page units per metre. A sheet may hold several views: going down the page the levels fall, and where a
 * level does not fall a new view begins (two elevations stacked). Each pair of neighbouring lines in a view is
 * measured: `measured` the sheet's height between them, `said` the storeys', `off` measured − said.
 * → { pairs: [{ upper, lower, measured, said, off, agree }], unnamed: [line] (no storey picked, or its storey gone) }
 */
export function checkLevels(lines, upm, storeys) {
  var named = [];
  var unnamed = [];
  lines.forEach(function (l) {
    if (storeyAt(storeys, l.level_m)) named.push(l);
    else unnamed.push(l);
  });
  named.sort(function (a, b) {
    return a.pos - b.pos;
  });
  var pairs = [];
  for (var i = 0; i + 1 < named.length; i++) {
    var up = named[i];
    var lo = named[i + 1];
    if (!(lo.level_m < up.level_m - SAME)) continue; // a new view begins
    var measured = (lo.pos - up.pos) / upm;
    var said = up.level_m - lo.level_m;
    var off = measured - said;
    pairs.push({ upper: up, lower: lo, measured: measured, said: said, off: off, agree: Math.abs(off) <= LEVEL_REACH });
  }
  return { pairs: pairs, unnamed: unnamed };
}

/** A pair's disagreement already ruled on by the user (the same `off` on either line's ruling). */
export function ruledOn(pair) {
  return [pair.upper, pair.lower].some(function (l) {
    return (
      l.ruled &&
      Math.abs(l.ruled.off - pair.off) <= 1e-4 &&
      l.ruled.with === (l === pair.upper ? pair.lower : pair.upper).level_m
    );
  });
}

/**
 * The level the elevation gives the storey of `line` (one line of `pair`), from the other line's: on the
 * quantum (1 mm). Refused when it would leave its storey's place among the storeys.
 * → { level } or { error }
 */
export function levelFromElevation(pair, line, storeys) {
  var other = line === pair.upper ? pair.lower : pair.upper;
  var raw = line === pair.upper ? other.level_m + pair.measured : other.level_m - pair.measured;
  var level = Math.round(raw * 1000) / 1000;
  var i = storeys.indexOf(storeyAt(storeys, line.level_m));
  var below = i > 0 ? storeys[i - 1].level : -Infinity;
  var above = i >= 0 && i + 1 < storeys.length ? storeys[i + 1].level : Infinity;
  if (!(level > below + SAME && level < above - SAME))
    return { error: "the elevation would put it past the storey " + (level <= below ? "below" : "above") };
  return { level: level };
}

var VIEW_REACH = 1.5; // metres: a level line this far above or below a view's frame belongs to it

/**
 * One view's vertical scale (Phase 1c): of a sheet's level lines (`fam: "lvl"`), those within 1.5 m of the view's
 * top and foot (page y, down) that name a storey and are in no unruled disagreement (an unruled line stays red and
 * is not used). The lowest is the datum. → { datum (the line), name (its storey's), zOf(y) → level (m),
 * yOf(level) → page y }, or null when the view has none.
 */
export function viewLevels(lines, upm, storeys, top, foot) {
  var lvl = (lines || []).filter(function (l) {
    return l.fam === "lvl";
  });
  if (!lvl.length) return null;
  var bad = {};
  checkLevels(lvl, upm, storeys).pairs.forEach(function (p) {
    if (!p.agree && !ruledOn(p)) bad[p.upper.pos] = bad[p.lower.pos] = true;
  });
  var mine = lvl.filter(function (l) {
    return (
      l.pos >= top - VIEW_REACH * upm && l.pos <= foot + VIEW_REACH * upm && storeyAt(storeys, l.level_m) && !bad[l.pos]
    );
  });
  if (!mine.length) return null;
  var datum = mine.reduce(function (a, b) {
    return b.level_m < a.level_m ? b : a;
  });
  return {
    datum: datum,
    name: storeyAt(storeys, datum.level_m).name,
    zOf: function (y) {
      return datum.level_m + (datum.pos - y) / upm;
    },
    yOf: function (z) {
      return datum.pos - (z - datum.level_m) * upm;
    }
  };
}
