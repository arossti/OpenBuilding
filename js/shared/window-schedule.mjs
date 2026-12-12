// window-schedule.mjs
// The window schedule (docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 2b, Andy 2026-12-12): typed from the
// architect's schedule in Take Off's Project Data, one row per tag, { tag, width_m, height_m, sill_m, product, preset }
// (product: an Opening Builder window's id, picked from its published library; preset: a curtain wall, the Assembly
// Builder's glazed wall assembly, for a tag that is no product; at most one of the two, "" when none is said). A window
// placed on the plan (js/plan-window.mjs) takes its height and sill from its tag's row; its width is the row's,
// checked against its jambs. A plan window whose tag is not in the schedule is refused by name: nothing is guessed.
// Kept in the project as `scheduleData.windows`. Pure: no DOM, so node can check it.

export var WIDTH_REACH_MM = 2; // whole mm: 2 quanta (the description's 1 mm); a wider difference is said

/** A schedule as kept: rows with a tag, their lengths numbers or null. */
export function tidySchedule(rows) {
  return (rows || [])
    .map(function (r) {
      var n = function (v) {
        return typeof v === "number" && isFinite(v) ? v : null;
      };
      return {
        tag: String((r && r.tag) || "").trim(),
        width_m: n(r && r.width_m),
        height_m: n(r && r.height_m),
        sill_m: n(r && r.sill_m),
        product: typeof (r && r.product) === "string" ? r.product.trim() : "",
        preset: typeof (r && r.preset) === "string" ? r.preset.trim() : ""
      };
    })
    .filter(function (r) {
      return r.tag;
    })
    .map(function (r) {
      // a curtain wall is a wall assembly, never a product: the two do not stand together
      if (r.preset) r.product = "";
      return r;
    });
}

/**
 * The windows of the Opening Builder's library, as its published page carries it (between OPEN-START and OPEN-END:
 * ABCD's seed openings.json), for the schedule's Product column. html: the page's text → [{ id, label }], or [].
 */
export function windowProducts(html) {
  var m = String(html || "").match(/\/\*OPEN-START\*\/([\s\S]*?)\/\*OPEN-END\*\//);
  if (!m) return [];
  var lib = JSON.parse(m[1].trim().replace(/;$/, ""));
  return (lib.openings || [])
    .filter(function (o) {
      return o.class === "Window";
    })
    .map(function (o) {
      return { id: o.id, label: o.name };
    });
}

/**
 * The curtain walls of the Assembly Builder's library (its walls named curtain, as Take Off's elevation windows
 * offer them), for the schedule's Product column. assemblies: [{ id, name, cls }] → [{ id, label }].
 */
export function curtainWalls(assemblies) {
  return (assemblies || [])
    .filter(function (a) {
      return a.cls === "Wall" && /curtain/i.test(a.id + " " + a.name);
    })
    .map(function (a) {
      return { id: a.id, label: String(a.name || a.id).trim() };
    });
}

/** The row of a tag (exact, as the architect wrote it), or null. */
export function rowOf(schedule, tag) {
  if (!tag) return null;
  return (
    (schedule || []).filter(function (r) {
      return r.tag === tag;
    })[0] || null
  );
}

/** What a row still lacks for its windows to be written: ["width", "height", "sill"] (empty when whole). */
export function rowLacks(row) {
  var out = [];
  if (!(row.width_m > 0)) out.push("width");
  if (!(row.height_m > 0)) out.push("height");
  if (row.sill_m == null) out.push("sill");
  return out;
}

/**
 * A plan window read against the schedule. widthM: its jambs' width (m), or null when its sheet has no scale.
 * say(m): a length in the panel's units (default whole mm), for the width's difference.
 * → { state: "untagged" | "missing" | "incomplete" | "unscaled" | "width" | "ok", row, off (m, traced − schedule),
 *     said }. Only "ok" can be written: an unscaled sheet's jambs are unchecked, so nothing is taken for granted.
 */
export function checkWindow(schedule, tag, widthM, say) {
  if (!tag) return { state: "untagged", row: null, said: "untagged: type its tag" };
  var row = rowOf(schedule, tag);
  if (!row) return { state: "missing", row: null, said: tag + " is not in the window schedule" };
  var lacks = rowLacks(row);
  if (lacks.length) return { state: "incomplete", row: row, said: tag + "'s row has no " + lacks.join(", ") };
  if (widthM == null)
    return { state: "unscaled", row: row, said: tag + ": its sheet has no scale, so its width cannot be checked" };
  var off = widthM - row.width_m;
  // in whole mm, as the jambs are kept: 1.683 − 1.681 is 2 mm, not 0.0020000000000000018 m
  var offMm = Math.round(Math.abs(off) * 1000);
  if (offMm > WIDTH_REACH_MM)
    return {
      state: "width",
      row: row,
      off: off,
      said:
        "its jambs are " +
        (say ? say(offMm / 1000) : offMm + " mm") +
        " " +
        (off > 0 ? "wider" : "narrower") +
        " than " +
        tag +
        "'s"
    };
  return { state: "ok", row: row, off: off, said: tag };
}

/**
 * The tags placed on plans that the schedule lacks, and each row's count of plan windows.
 * windows: [{ tag }] → { missing: { tag: count }, used: { tag: count } }
 */
export function scheduleUse(schedule, windows) {
  var missing = {};
  var used = {};
  (windows || []).forEach(function (w) {
    if (!w.tag) return;
    if (rowOf(schedule, w.tag)) used[w.tag] = (used[w.tag] || 0) + 1;
    else missing[w.tag] = (missing[w.tag] || 0) + 1;
  });
  return { missing: missing, used: used };
}
