/**
 * A roof's pitch as ABCD.EARTH holds it (Andy 2026-12-08: "build the pitch
 * field, replace degrees"): X:12 in half-steps, kept as the whole number
 * `rise2` (the rise in twelve, doubled), so 4:12 is 8 and 6½:12 is 13. Read
 * exactly, never rounded: a value off the half-step or a run other than 12 is
 * refused. A port of ABCD's `architecture.rs` `parse_pitch2`,
 * `parse_pitch_spoken` and `pitch_label` (ABCD-MAGIC W4). Degrees are a
 * read-only readout, never a stored value.
 */

/** The steepest pitch, 48:12 (ABCD's PITCH_CAP2): past it the plane is a wall. */
export var PITCH_CAP2 = 96;

/** What the field's tooltip says. */
export var PITCH_TIP =
  'Rise in 12, as ABCD.EARTH\'s protractor takes it: 4:12, 6½:12, 6.5, "six in twelve". A rise:run is exact (rational), ' +
  "as ABCD keeps it; the degrees beside it are a readout only.";

var WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
  "twenty one",
  "twenty two",
  "twenty three",
  "twenty four"
];

function numberWord(w) {
  var i = WORDS.indexOf(w.trim());
  return i < 0 ? null : i;
}

/** A rise alone (`4`, `6½`, `6.5`), as rise2; null if not one (ABCD's parse_pitch2, the rise part). */
function riseOf(t) {
  t = t.replace(/−/g, "-").trim();
  var half = 0;
  if (t.endsWith("½")) {
    half = 1;
    t = t.slice(0, -1).trim();
  }
  var neg = t.startsWith("-");
  if (neg) t = t.slice(1);
  var m = /^(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m) return null;
  var whole = m[1] || "";
  var frac = (m[2] || "").replace(/0+$/, "");
  if (whole === "" && frac === "" && !half) return null;
  var f;
  if (frac === "") f = 0;
  else if (frac === "5" && !half) f = 1;
  else return null;
  var r2 = 2 * (whole === "" ? 0 : parseInt(whole, 10)) + f + half;
  return neg ? -r2 : r2;
}

/**
 * A typed or spoken pitch, read EXACTLY as rise2, or null. `4`, `4:12`,
 * `4/12`, `4 in 12`, `4in12`, `6½:12`, `6.5`, `six and a half in twelve` are
 * the protractor's forms; a run other than 12 is refused, never rescaled.
 */
export function parsePitch2(text) {
  if (text == null) return null;
  var raw = String(text).trim();
  if (!raw) return null;
  var r2;
  var lone = riseOf(raw);
  if (lone !== null) r2 = lone;
  else {
    var t = " " + raw.toLowerCase().replace(/[-/:]/g, " ") + " ";
    var halfSaid = t.indexOf(" and a half ") >= 0;
    t = t.replace(" and a half ", " ");
    ["pitch", "pitched", "roof", "slope", "the", "an", "a", "of", "at", "about"].forEach(function (f) {
      t = t.split(" " + f + " ").join(" ");
    });
    var words = t.split(/\s+/).filter(Boolean);
    if (words.length === 1 && words[0].indexOf("in") >= 0) words = words[0].replace("in", " in ").split(/\s+/);
    var parts = words.filter(function (w) {
      return ["in", "on", "to", "over", "by"].indexOf(w) < 0;
    });
    if (parts.length < 2) return null;
    var runWord = parts[parts.length - 1];
    var run = numberWord(runWord);
    if (run === null) run = /^\d+$/.test(runWord) ? parseInt(runWord, 10) : null;
    if (run !== 12) return null;
    var riseText = parts.slice(0, -1).join(" ");
    var half = halfSaid;
    if (riseText.endsWith("½")) {
      half = true;
      riseText = riseText.slice(0, -1).trim();
    }
    var n = numberWord(riseText);
    r2 = n !== null ? 2 * n : riseOf(riseText);
    if (r2 === null) return null;
    if (half) r2 += 1;
  }
  return Math.abs(r2) <= PITCH_CAP2 ? r2 : null;
}

/** rise2 said as ABCD says it: 4:12, 6½:12, ½:12. */
export function pitchLabel(rise2) {
  var a = Math.abs(rise2);
  var sign = rise2 < 0 ? "−" : "";
  var w = Math.floor(a / 2);
  if (a % 2) return sign + (w ? w : "") + "½:12";
  return sign + w + ":12";
}

/** The plan-to-slope factor, √(rise² + run²) / run: 4:12 is √10 / 3. */
export function pitchFactor2(rise2) {
  return Math.sqrt(rise2 * rise2 + 576) / 24;
}

/** The readout: the pitch's angle in degrees (display only). */
export function pitchDegrees(rise2) {
  return (Math.atan2(rise2, 24) * 180) / Math.PI;
}

/** A project's stored pitch: { rise2 } when said as a rise, { degrees } when only an old degree value is kept, else {}. */
export function pitchOf(params) {
  params = params || {};
  var r = params.param_roof_rise2;
  if (r !== null && r !== undefined && r !== "" && isFinite(Number(r))) return { rise2: Number(r) };
  var d = params.param_roof_pitch_deg;
  if (d !== null && d !== undefined && d !== "" && isFinite(Number(d))) return { degrees: Number(d) };
  return {};
}

/** What a reader says when a project keeps its pitch in degrees only. */
export function degreesRefusal(deg) {
  return "Roof Pitch is kept in degrees (" + (+deg).toFixed(2) + "°): type it as rise:run (4:12)";
}
