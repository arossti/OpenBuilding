// levels.mjs
// A floor's LEVELS: the height of its top above the drawings' datum, as the
// sections and elevations print them (Christin: RDC 10 000, 2e 13 200, 3e au
// 7e 16 100 … 27 700, toiture 30 700). One floor polygon stands for one
// storey per level, so a typical plan ("3e au 7e étage") is traced once and
// given five. A roof plan's level is the top storey's ceiling.
//
// Stored on the polygon as `levels_m`, metres, low to high. Typed in Take
// Off's summary table, in the drawing's words:
// - metric: "10 000" or "10000" (an integer is millimetres), "10.000" or
//   "100.00" (a decimal is metres), "10000mm", "10 m";
// - imperial: 100'-0", 108'-6 1/2", 8'-1 1/8", 97" (a foot or inch mark);
// several separated by commas or semicolons.

var INCH = 0.0254;

function one(t, imperial) {
  var s = t.trim();
  if (!s) return null;
  var neg = s.charAt(0) === "-";
  if (neg || s.charAt(0) === "+") s = s.slice(1).trim();
  var v = null;
  var m;
  if (s.indexOf("'") >= 0 || s.indexOf('"') >= 0) {
    // feet and inches: 108'-6 1/2", 108'6", 97"
    m = s.match(/^(?:(\d+)\s*')?\s*-?\s*(?:(\d+)?\s*(?:(\d+)\/(\d+))?\s*"?)?$/);
    if (!m || (!m[1] && !m[2] && !m[3])) return NaN;
    var inches = (m[1] ? Number(m[1]) * 12 : 0) + (m[2] ? Number(m[2]) : 0) + (m[3] ? Number(m[3]) / Number(m[4]) : 0);
    v = inches * INCH;
  } else if ((m = s.match(/^([\d\s]+(?:\.\d+)?)\s*(mm|m)?$/i))) {
    var num = m[1].replace(/\s+/g, "");
    if (!/^\d+(\.\d+)?$/.test(num)) return NaN;
    var unit = m[2] ? m[2].toLowerCase() : num.indexOf(".") >= 0 ? "m" : "mm";
    if (imperial && !m[2]) return NaN; // an imperial sheet says its marks
    v = unit === "mm" ? Number(num) / 1000 : Number(num);
  } else {
    return NaN;
  }
  return neg ? -v : v;
}

/** "10 000, 13 200" → { levels: [10, 13.2] } or { error } (an empty text → []). */
export function parseLevels(text, imperial) {
  var parts = String(text || "")
    .split(/[,;]/)
    .map(function (s) {
      return s.trim();
    })
    .filter(Boolean);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var v = one(parts[i], imperial);
    if (v === null) continue;
    if (!isFinite(v))
      return {
        error: "“" + parts[i] + "” is not a level: " + (imperial ? "say 100'-0\"" : "say 10 000 (mm) or 10.000 (m)")
      };
    out.push(v);
  }
  out.sort(function (a, b) {
    return a - b;
  });
  for (i = 1; i < out.length; i++) if (out[i] === out[i - 1]) return { error: "a level is listed twice" };
  return { levels: out };
}

/** [10, 13.2] → "10 000, 13 200" (mm), or feet and inches to 1/8". */
export function sayLevels(levels, imperial) {
  return (levels || [])
    .map(function (m) {
      if (!imperial) {
        var mm = Math.round(m * 1000 * 100) / 100;
        var neg = mm < 0;
        var s = String(Math.abs(mm));
        var dot = s.indexOf(".");
        var whole = dot < 0 ? s : s.slice(0, dot);
        whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
        return (neg ? "-" : "") + whole + (dot < 0 ? "" : s.slice(dot));
      }
      var n = Math.round((Math.abs(m) / INCH) * 8);
      var ft = Math.floor(n / 96);
      var rem = n - ft * 96;
      var inch = Math.floor(rem / 8);
      var e = rem - inch * 8;
      var f = "";
      if (e) {
        var den = 8;
        while (e % 2 === 0) {
          e /= 2;
          den /= 2;
        }
        f = " " + e + "/" + den;
      }
      return (m < 0 ? "-" : "") + ft + "'-" + inch + f + '"';
    })
    .join(", ");
}
