/**
 * Sharing the fields OBJECTIVE 4.0 and the OBC Matrix have in common, to speed the filling of either
 * (Andy 2026-12-02). Each app's File menu: "Fill from …" and "Save to …".
 *
 *  - Each app keeps a snapshot of its shareable values in this browser (localStorage SNAPSHOT[app]), refreshed as
 *    the user edits, so the other app can read it at any time.
 *  - Fill from X reads X's snapshot and writes the paired fields here, after one question naming them. A field is
 *    never blanked: an empty value or one this app cannot take (a dropdown without that choice) is left out.
 *  - Save to X leaves the values for X (localStorage INBOX[X]). If X is open in another tab it fills them at once;
 *    if not, it fills them the next time it opens (OBJECTIVE after its start-up, which loads the default case).
 *
 * The pairs are Andy's rulings of 2026-12-02. Areas are not shared yet ("areas are fussy and mean different
 * things"): conditioned area is not gross area. Reporting year is not the submission date. OBJECTIVE's S21 F280
 * certification and designer address are not the OBC's practice (F280 is often done by a non-OAA member).
 */

export const APPS = {
  objective: { name: "OBJECTIVE", snapshot: "OpenBuilding_Share_OBJECTIVE", inbox: "OpenBuilding_Inbox_OBJECTIVE" },
  obc: { name: "OBC Matrix", snapshot: "OpenBuilding_Share_OBCMatrix", inbox: "OpenBuilding_Inbox_OBCMatrix" }
};

// OBC 2.14 Major Occupancy is O4 S02 B.1's, one level finer: each OBC division belongs to one O4 group.
const OBC_TO_O4_OCCUPANCY = {
  A1: "A-Assembly",
  A2: "A-Assembly",
  A3: "A-Assembly",
  A4: "A-Assembly",
  B1: "B1-Detention",
  B2: "B2-Care and Treatment",
  B3: "B3-Detention Care & Treatment",
  C: "C-Residential",
  D: "D-Business & Personal Services",
  E: "E-Mercantile",
  F1: "F-Industrial",
  F2: "F-Industrial",
  F3: "F-Industrial"
};
// O4 → OBC only where the group is one division; A and F leave the OBC's choice of division to the user.
const O4_TO_OBC_OCCUPANCY = { B1: "B1", B2: "B2", B3: "B3", C: "C", D: "D", E: "E" };

/**
 * `objective` / `obc`: each app's field. `from`: the apps a value may come from. `to*`: how a value is written in
 * the other app (null: not written).
 */
export const PAIRS = [
  { key: "projectName", label: "Name of project", objective: "h_14", obc: "c_7", from: ["objective", "obc"] },
  { key: "address", label: "Building address", objective: "f280_address", obc: "c_8", from: ["objective", "obc"] },
  { key: "practice", label: "Name of practice (certifier)", objective: "i_16", obc: "c_3", from: ["objective", "obc"] },
  { key: "licence", label: "OAA licence number", objective: "i_17", obc: "c_12", from: ["objective", "obc"] },
  {
    key: "occupancy",
    label: "Major occupancy",
    objective: "d_12",
    obc: "d_14",
    from: ["objective", "obc"],
    toObjective: (v) => OBC_TO_O4_OCCUPANCY[v] || null,
    toObc: (v) => O4_TO_OBC_OCCUPANCY[String(v).split("-")[0]] || null
  },
  {
    key: "compliance",
    label: "Compliance path (reference standard)",
    objective: "d_13",
    obc: "e_82",
    from: ["objective", "obc"]
  },
  {
    key: "climateZone",
    label: "Climate zone",
    objective: "j_19",
    obc: "f_83",
    from: ["objective"],
    toObc: (v) => (isFinite(parseFloat(v)) ? `ZONE ${parseFloat(v)}` : null)
  },
  { key: "storeys", label: "Storeys above grade", objective: "d_103", obc: "d_36", from: ["objective", "obc"] },
  { key: "occupants", label: "Occupants", objective: "d_63", obc: "i_62", from: ["obc"] }
];

const blank = (v) => v === null || v === undefined || String(v).trim() === "";

// ── Each app's reading and writing of its own fields ──────────────────────────────────────────────────────────
const field = (id) => document.querySelector(`[data-field-id="${id}"]`);
const selectOf = (id) => {
  const el = field(id);
  return el && (el.tagName === "SELECT" ? el : el.querySelector("select"));
};
// A dropdown takes only one of its own choices.
const accepts = (id, value) => {
  const sel = selectOf(id);
  return !sel || [...sel.options].some((o) => o.value === String(value));
};

const ADAPTERS = {
  objective: {
    read(id) {
      const v = window.TEUI?.StateManager?.getValue(id);
      return blank(v) ? null : String(v);
    },
    accepts,
    // O4's own import path (the one its Reference standard copy uses): validated, displayed, then recalculated.
    write(values) {
      const T = window.TEUI;
      const FH = T?.FileHandler;
      if (!FH?.updateStateFromImportData) return false;
      T.StateManager.muteListeners();
      try {
        FH.updateStateFromImportData(values, 0, true);
        FH.syncPostImportUI();
      } finally {
        T.StateManager.unmuteListeners();
      }
      FH.calculator?.calculateAll?.();
      return true;
    }
  },
  obc: {
    read(id) {
      const SM = window.OBC?.StateManager;
      if (!SM) return null;
      // The occupant total is a sum, "50" by default on an empty matrix: shared only once a floor's load is typed.
      if (id === "i_62" && !["i_59", "i_60", "i_61"].some((f) => !blank(SM.getValue(f)))) return null;
      const v = SM.getValue(id);
      return blank(v) || SM.getState(id) === "default" ? null : String(v);
    },
    accepts,
    // As the user would: a dropdown changes (V3's own change handlers record it), a text field is typed.
    write(values) {
      const SM = window.OBC?.StateManager;
      if (!SM) return false;
      for (const [id, value] of Object.entries(values)) {
        const sel = selectOf(id);
        if (sel) {
          sel.value = value;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          continue;
        }
        const el = field(id);
        if (el) {
          el.textContent = value;
          el.classList.remove("default");
          el.classList.add("user-modified");
        }
        SM.setValue(id, value, "user-modified");
      }
      return true;
    }
  }
};

// ── Snapshots and the inbox ───────────────────────────────────────────────────────────────────────────────────
function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

export function snapshot(app) {
  const values = {};
  for (const p of PAIRS) {
    if (!p.from.includes(app)) continue;
    const v = ADAPTERS[app].read(p[app]);
    if (v !== null) values[p.key] = v;
  }
  return { app, at: new Date().toISOString(), values };
}

export function publish(app) {
  localStorage.setItem(APPS[app].snapshot, JSON.stringify(snapshot(app)));
}

// What the values from `source` would change in `app`: [{ pair, id, value }], plus what was left out and why.
function plan(app, source) {
  const changes = [];
  const skipped = [];
  const conv = app === "objective" ? "toObjective" : "toObc";
  for (const p of PAIRS) {
    if (!(p.key in source.values) || !p.from.includes(source.app)) continue;
    const raw = source.values[p.key];
    const value = p[conv] ? p[conv](raw) : raw;
    const id = p[app];
    if (blank(value)) {
      skipped.push(`${p.label}: "${raw}" has no single match here`);
      continue;
    }
    if (!ADAPTERS[app].accepts(id, value)) {
      skipped.push(`${p.label}: "${value}" is not one of this app's choices`);
      continue;
    }
    if (ADAPTERS[app].read(id) === String(value)) continue;
    changes.push({ pair: p, id, value: String(value) });
  }
  return { changes, skipped };
}

function apply(app, changes) {
  const values = Object.fromEntries(changes.map((c) => [c.id, c.value]));
  const ok = ADAPTERS[app].write(values);
  if (ok) publish(app);
  return ok;
}

function listing(changes, skipped) {
  const lines = changes.map((c) => `• ${c.pair.label}: ${c.value}`);
  if (skipped.length) lines.push("", "Left as they are:", ...skipped.map((s) => `• ${s}`));
  return lines.join("\n");
}

const other = (app) => (app === "objective" ? "obc" : "objective");

// ── The menu items ────────────────────────────────────────────────────────────────────────────────────────────
export function fillFrom(app, status) {
  const src = other(app);
  const source = readJSON(APPS[src].snapshot);
  if (!source?.values) {
    status(`Nothing from ${APPS[src].name} in this browser yet: open it once first`);
    return;
  }
  const { changes, skipped } = plan(app, source);
  if (!changes.length) {
    window.alert(
      `${APPS[app].name} already matches ${APPS[src].name} in every shared field.` +
        (skipped.length ? `\n\n${listing([], skipped)}` : "")
    );
    return;
  }
  const n = changes.length;
  if (!window.confirm(`Fill ${n} field${n === 1 ? "" : "s"} from ${APPS[src].name}?\n\n${listing(changes, skipped)}`)) {
    return;
  }
  if (apply(app, changes)) status(`Filled ${n} field${n === 1 ? "" : "s"} from ${APPS[src].name}`);
}

export function saveTo(app, status) {
  const dst = other(app);
  const snap = snapshot(app);
  localStorage.setItem(APPS[app].snapshot, JSON.stringify(snap));
  const n = Object.keys(snap.values).length;
  if (!n) {
    status(`Nothing to save to ${APPS[dst].name}: the shared fields are empty`);
    return;
  }
  localStorage.setItem(APPS[dst].inbox, JSON.stringify(snap));
  status(`Saved ${n} field${n === 1 ? "" : "s"} for ${APPS[dst].name}: they fill in there when it opens`);
}

// Values another app saved for this one: filled without asking (the user asked, in the other app).
function receive(app, status) {
  const box = readJSON(APPS[app].inbox);
  if (!box?.values) return;
  localStorage.removeItem(APPS[app].inbox);
  const { changes } = plan(app, box);
  if (changes.length && apply(app, changes)) {
    const n = changes.length;
    status(`Filled ${n} field${n === 1 ? "" : "s"} saved from ${APPS[box.app].name}`);
  }
}

/**
 * Wire an app's two menu items and its snapshot. `ready`: the event after which the page's values are its own
 * (OBJECTIVE's start-up loads the default case first); without it, the page is ready on DOMContentLoaded.
 */
export function initShare(app, { fillButton, saveButton, status, ready }) {
  document.getElementById(fillButton)?.addEventListener("click", () => fillFrom(app, status));
  document.getElementById(saveButton)?.addEventListener("click", () => saveTo(app, status));
  let queued = null;
  const refresh = () => {
    window.clearTimeout(queued);
    queued = window.setTimeout(() => publish(app), 400);
  };
  const start = () => {
    receive(app, status);
    publish(app);
    for (const ev of ["change", "focusout"]) document.addEventListener(ev, refresh, true);
    // and whenever the user leaves for another tab (as to the other app), whatever changed the values (an edit, a
    // file opened, a sample loaded)
    window.addEventListener("pagehide", () => publish(app));
    document.addEventListener("visibilitychange", () => document.hidden && publish(app));
    window.addEventListener("storage", (e) => {
      if (e.key === APPS[app].inbox && e.newValue) receive(app, status);
    });
  };
  if (ready) document.addEventListener(ready, () => window.requestAnimationFrame(start), { once: true });
  else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.requestAnimationFrame(start), { once: true });
  } else window.requestAnimationFrame(start);
}
