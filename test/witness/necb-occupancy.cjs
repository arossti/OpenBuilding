// Witness: NECB 2020 Table A-8.4.3.2.(2)-A occupancy-density defaults & S09 manual override.
//
//   node test/witness/necb-occupancy.cjs
const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const ROOT = path.join(__dirname, "../..");
const PAGE = "objectivepro.html";
const SCRIPTS = [...fs.readFileSync(path.join(ROOT, PAGE), "utf8").matchAll(/<script src="(src\/[^"?]+)/g)].map(
  (m) => m[1]
);

function anything() {
  const f = function () {
    return anything();
  };
  return new Proxy(f, {
    get: (t, p) =>
      p === Symbol.toPrimitive
        ? () => ""
        : p === Symbol.iterator
          ? function* () {}
          : p === "length"
            ? 0
            : p === "then"
              ? undefined
              : p in t && p !== "name"
                ? t[p]
                : anything(),
    apply: () => anything(),
    construct: () => anything(),
    set: () => true
  });
}

function boot() {
  const noop = () => {};
  const console_ = {};
  for (const k of ["log", "warn", "info", "debug", "group", "groupEnd", "groupCollapsed", "table", "time", "timeEnd", "error"])
    console_[k] = noop;
  const bare = anything();
  const ready = [];
  let loading = "";
  const document_ = new Proxy(bare, {
    get: (t, p) =>
      p === "addEventListener"
        ? (type, fn) => {
            if (type === "DOMContentLoaded") ready.push({ file: loading, fn });
          }
        : t[p]
  });
  const ctx = vm.createContext({
    console: console_,
    document: document_,
    navigator: { userAgent: "node" },
    location: { href: "http://localhost/", search: "", hash: "" },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    fetch: () => Promise.resolve({ ok: false, status: 404 }),
    setTimeout: () => 0,
    clearTimeout: noop,
    requestAnimationFrame: noop,
    cancelAnimationFrame: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
    MutationObserver: function () {
      this.observe = noop;
      this.disconnect = noop;
    },
    ResizeObserver: function () {
      this.observe = noop;
      this.disconnect = noop;
    },
    Event: function (t) {
      this.type = t;
    },
    CustomEvent: function (t, o) {
      this.type = t;
      this.detail = o?.detail;
    },
    URLSearchParams,
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000000" },
    performance: { now: () => 0 }
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  for (const rel of SCRIPTS) {
    loading = rel;
    new vm.Script(fs.readFileSync(path.join(ROOT, rel), "utf8"), { filename: rel }).runInContext(ctx);
  }
  const T = ctx.window.TEUI;
  delete T.Clock;
  T.StateManager.initialize();
  T.FieldManager.initialize();
  T.USE_COMPUTATION_GRAPH = true;
  const CI = T.ComputationIntegration;
  assert(CI.initialize({ enableLogging: false, autoSync: true }), "CI.initialize failed");
  CI.enableAdapter();
  const graph = CI.getGraph();
  const legacy = new Map();
  for (const id of graph.getAllInputIds()) {
    const input = graph.getInput(id);
    if (input && input.legacyId) legacy.set(input.legacyId, id);
  }
  let recomputing = false;
  T.StateManager.addListener("*", (_new, _old, fieldId) => {
    if (recomputing || !CI.isInitialized()) return;
    const base = fieldId.indexOf("ref_") === 0 ? fieldId.slice(4) : fieldId;
    if (!legacy.get(base) && base !== "d_21") return;
    recomputing = true;
    try {
      CI.recomputeForInput(fieldId);
    } finally {
      recomputing = false;
    }
  });
  return T;
}

const T = boot();
const necb = T.NecbOccupancyData;
assert(necb, "NecbOccupancyData must be loaded on window.TEUI");
assert.strictEqual(necb.building_types.length, 34, "expected 34 NECB 2020 building types");
assert.strictEqual(Object.keys(necb.major_occupancy_map).length, 8, "expected 8 S02 major occupancies");

const SM = T.StateManager;
const CI = T.ComputationIntegration;
const st = CI.getState();
const targetId = st.getActiveModelId();
const refId = CI.getRefModelId();

// 1. Auto-populate Target from D-Business/Personal (25 m²/occ) × 2000 m² = 80
SM.setValue("d_12", "D-Business/Personal", "user-modified");
SM.setValue("h_15", "2000", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 80);
assert.strictEqual(String(SM.getValue("d_63")), "80");

// 2. Changing occupancy to E-Mercantile (30 m²/occ) updates default to ceil(2000/30) = 67
SM.setValue("d_12", "E-Mercantile", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 67);

// 3. Residential + explicit bedrooms (3 bd × 2 units × 2/bd = 12)
SM.setValue("d_12", "C-Residential", "user-modified");
SM.setValue("l_63", "3", "user-modified");
SM.setValue("m_63", "2", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 12);

// 4. Manual override ("500") stays pinned when h_15 changes
SM.setValue("d_63", "500", "user-modified");
SM.setValue("h_15", "4000", "user-modified");
assert.strictEqual(String(SM.getValue("d_63")), "500");

// 5. Explicit "0" (e.g. ASHRAE 140 L170A) stays pinned
SM.setValue("d_63", "0", "user-modified");
SM.setValue("h_15", "1000", "user-modified");
assert.strictEqual(String(SM.getValue("d_63")), "0");

// 6. Clearing d_63 to "" restores derived default
SM.setValue("d_63", "", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 12);
assert.strictEqual(String(SM.getValue("d_63")), "12");

// 7. Hemispheric isolation: editing ref_d_63 never alters Target d_63
SM.setValue("ref_d_63", "99", "user-modified");
assert.strictEqual(String(SM.getValue("d_63")), "12");
assert.strictEqual(String(SM.getValue("ref_d_63")), "99");
assert.strictEqual(String(st.getValueForModel(refId, "occupancy.occupants")), "99");

// 8. Tooltip documents NECB 2020 source and manual override
const d63Tip = T.TooltipManager?.getTooltip?.("d_63") || T.TooltipManager?.tooltipDefinitions?.d_63;
const d63Src = fs.readFileSync(path.join(ROOT, "src/core/TooltipManager.js"), "utf8");
assert(d63Src.includes("NECB 2020 Table A-8.4.3.2.(2)-A"), "TooltipManager must cite NECB 2020 Table A-8.4.3.2.(2)-A");
assert(d63Src.includes("override"), "TooltipManager must explain manual override");
void d63Tip;

console.log("necb-occupancy: ok (34 rows, 8 major occupancies, defaults + override + isolation + tooltip verified)");
