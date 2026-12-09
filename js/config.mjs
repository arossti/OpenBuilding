/**
 * TakeOffEh — Configuration & Constants
 */

export var VERSION = "0.1.0";
export var STEP = 1;

/* ── Rendering ────────────────────────────────────────── */

export var DEFAULT_DPI = 150;
export var MEASURE_DPI = 300;
export var THUMB_WIDTH = 180;
export var SNAP_RADIUS_PX = 8;

/* ── Sheet classification prefixes ────────────────────── */

export var SHEET_PREFIXES = {
  A0: "general",
  A1: "site",
  A2: "plan",
  A3: "plan",
  A4: "elevation",
  A5: "section",
  A6: "detail",
  A7: "interior",
  A8: "schedule",
  A9: "3d",
  S: "structural",
  M: "mechanical",
  E: "electrical",
  P: "plumbing"
};

// National CAD Standard sheet types, for undotted hundreds numbers (A100,
// A-201): the digit after the discipline letter. 4 is large-scale views
// (enlarged plans, wall sections), read here as detail.
export var SHEET_TYPES_NCS = {
  0: "general",
  1: "plan",
  2: "elevation",
  3: "section",
  4: "detail",
  5: "detail",
  6: "schedule",
  9: "3d"
};

/* ── Scale patterns (regex) ───────────────────────────── */

export var SCALE_PATTERNS = [
  {
    regex: /[Ss]cale[\s:]*1\s*:\s*(\d+)/,
    type: "metric",
    extract: function (m) {
      return parseInt(m[1], 10);
    }
  },
  {
    regex: /\b1\s*:\s*(\d+)\b/,
    type: "metric",
    extract: function (m) {
      return parseInt(m[1], 10);
    }
  },
  {
    regex: /(\d+)\/(\d+)"\s*=\s*1'-0"/,
    type: "imperial",
    extract: function (m) {
      return (12 * parseInt(m[2], 10)) / parseInt(m[1], 10);
    }
  },
  {
    regex: /\bN\.?T\.?S\.?\b|NOT\s+TO\s+SCALE/i,
    type: "nts",
    extract: function () {
      return null;
    }
  }
];

/* ── Polygon colours ──────────────────────────────────── */

export var POLY_COLORS = ["#e63946", "#457b9d", "#2a9d8f", "#e9c46a", "#f4a261", "#264653", "#a8dadc", "#6a0572"];

/* ── Type-specific colours ────────────────────────────── */

export var AREA_EDGE = "#00e5ff";
export var AREA_FILL = "rgba(0, 229, 255, 0.08)";
export var WIN_EDGE = "#ffd700";
export var WIN_FILL = "rgba(255, 215, 0, 0.08)";
// Door — orange: an opening like a window (nests in its wall, nets out of it).
export var DOOR_EDGE = "#ff8c42";
export var DOOR_FILL = "rgba(255, 140, 66, 0.10)";
// Polyline — red, no fill. Used for linear features (interior walls,
// interior footings) whose length × a PROJECT-level param gives an area
// or volume. See PDF-BEAMweb-BRIDGE.md §3.1 / §3.2.
export var POLYLINE_EDGE = "#e63946";
// A stair hole (the Stair tool): the rectangle a stair must fit in, ABCD's to fill
export var STAIR_EDGE = "#b388ff";
export var STAIR_FILL = "rgba(179, 136, 255, 0.35)";
export var STAIR_REFUSED = "#ff6b6b"; // a hole no stair fits: its label and its panel row
export var POLYLINE_FILL = "rgba(230, 57, 70, 0.08)"; // unused — polylines do not close

/* ── Unit conversion ──────────────────────────────────── */

export var UNITS = {
  m: { label: "metres", toM: 1 },
  mm: { label: "millimetres", toM: 0.001 },
  ft: { label: "feet", toM: 0.3048 },
  in: { label: "inches", toM: 0.0254 }
};

export var M2_TO_FT2 = 10.7639;

/* ── Common drawing scales ────────────────────────────── */

export var METRIC_SCALES = [
  { label: "1:1", ratio: 1 },
  { label: "1:2", ratio: 2 },
  { label: "1:5", ratio: 5 },
  { label: "1:10", ratio: 10 },
  { label: "1:20", ratio: 20 },
  { label: "1:25", ratio: 25 },
  { label: "1:48", ratio: 48 },
  { label: "1:50", ratio: 50 },
  { label: "1:75", ratio: 75 },
  { label: "1:100", ratio: 100 },
  { label: "1:125", ratio: 125 },
  { label: "1:150", ratio: 150 },
  { label: "1:200", ratio: 200 },
  { label: "1:250", ratio: 250 },
  { label: "1:300", ratio: 300 },
  { label: "1:400", ratio: 400 },
  { label: "1:500", ratio: 500 },
  { label: "1:600", ratio: 600 },
  { label: "1:750", ratio: 750 },
  { label: "1:1000", ratio: 1000 },
  { label: "1:1250", ratio: 1250 },
  { label: "1:1500", ratio: 1500 },
  { label: "1:2000", ratio: 2000 },
  { label: "1:2500", ratio: 2500 },
  { label: "1:5000", ratio: 5000 }
];

export var IMPERIAL_SCALES = [
  { label: "1\" = 1' (1:12)", ratio: 12 },
  { label: "3/4\" = 1' (1:16)", ratio: 16 },
  { label: "1/2\" = 1' (1:24)", ratio: 24 },
  { label: "3/8\" = 1' (1:32)", ratio: 32 },
  { label: "1/4\" = 1' (1:48)", ratio: 48 },
  { label: "3/16\" = 1' (1:64)", ratio: 64 },
  { label: "1/8\" = 1' (1:96)", ratio: 96 },
  { label: "3/32\" = 1' (1:128)", ratio: 128 },
  { label: "1/16\" = 1' (1:192)", ratio: 192 }
];

/* ── Classification enum ──────────────────────────────── */

export var CLASS = {
  PLAN: "plan",
  SECTION: "section",
  ELEVATION: "elevation",
  SCHEDULE: "schedule",
  DETAIL: "detail",
  SITE: "site",
  GENERAL: "general",
  STRUCTURAL: "structural",
  OTHER: "other"
};
