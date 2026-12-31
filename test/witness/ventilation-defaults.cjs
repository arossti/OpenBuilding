// Witness: #386 Canadian code-default ventilation (OBC/NBC Table 9.32.3.3 & Art. 6.3.1.1.(2) /
// ASHRAE 62.1-2016) with independent engineer overrides, Reference isolation, and tooltip parity.
//
//   node test/witness/ventilation-defaults.cjs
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
  const document_ = new Proxy(bare, {
    get: (t, p) =>
      p === "addEventListener"
        ? noop
        : p === "querySelector"
          ? () => null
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
const SM = T.StateManager;
const CI = T.ComputationIntegration;
const st = CI.getState();
const targetId = st.getActiveModelId();
const refId = CI.getRefModelId();

// Seed Reference baseline explicitly to verify isolation
SM.setValue("ref_l_118", "3.50", "default");
SM.setValue("ref_d_119", "8.33", "default");

// 1. Part 3 Office: NECB derives 80 occ; OBC/NBC Art. 6.3.1.1.(2) (ASHRAE 62.1) = 800 L/s
//    -> l_118 = 0.48 ACH, d_119 = 10.00 L/s/person, compliance pass = "✓".
SM.setValue("d_12", "D-Business/Personal", "user-modified");
SM.setValue("d_13", "OBC SB10 5.5-6 Z6", "user-modified");
SM.setValue("h_15", "2000", "user-modified");
SM.setValue("d_105", "6000", "user-modified");
SM.setValue("d_103", "4", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 80);
assert.strictEqual(Number(SM.getValue("l_118")), 0.48);
assert.strictEqual(Number(SM.getValue("d_119")), 10);
assert.strictEqual(st.getValueForModel(targetId, "mechanical.ventilation.ach"), 0.48);
assert.strictEqual(st.getValueForModel(targetId, "mechanical.ventilation.ratePerPerson"), 10);
assert.strictEqual(st.getValueForModel(targetId, "compliance.ventRate.pass"), "✓");

// 2. Part 9 house: OBC Table 9.32.3.3 (3 bd × 1 unit = 22 L/s) trumps ASHRAE 62.1.
//    2×3×1 = 6 NBC/OBC occ -> l_118 = 0.15 ACH, d_119 = 3.67 L/s/person, pass = "✓".
SM.setValue("d_12", "C-Residential", "user-modified");
SM.setValue("d_13", "OBC SB12 3.1.1.2.C4", "user-modified");
SM.setValue("h_15", "200", "user-modified");
SM.setValue("d_105", "540", "user-modified");
SM.setValue("d_103", "2", "user-modified");
SM.setValue("l_63", "3", "user-modified");
SM.setValue("m_63", "1", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "occupancy.occupants"), 6);
assert.strictEqual(st.getValueForModel(targetId, "ventilation.requiredOutdoorAir"), 22);
assert.strictEqual(Number(SM.getValue("l_118")), 0.15);
assert.strictEqual(Number(SM.getValue("d_119")), 3.67);
assert.strictEqual(st.getValueForModel(targetId, "compliance.ventRate.pass"), "✓");

// 3. Changing Part 9 occupants (6 -> 4): required stays 22 L/s and ACH stays 0.15,
//    while equivalent L/s/person updates to ceil_2dp(22 / 4) = 5.50.
SM.setValue("d_63", "4", "user-modified");
assert.strictEqual(st.getValueForModel(targetId, "ventilation.requiredOutdoorAir"), 22);
assert.strictEqual(Number(SM.getValue("l_118")), 0.15);
assert.strictEqual(Number(SM.getValue("d_119")), 5.5);
assert.strictEqual(st.getValueForModel(targetId, "compliance.ventRate.pass"), "✓");

// 4. Independent overrides (including "0") stay pinned when upstream inputs move;
//    clearing back to "" restores the code default.
SM.setValue("l_118", "0", "user-modified");
SM.setValue("d_105", "800", "user-modified");
assert.strictEqual(Number(SM.getValue("l_118")), 0);
assert.strictEqual(Number(SM.getValue("d_119")), 5.5);

SM.setValue("d_119", "12.50", "user-modified");
SM.setValue("d_63", "8", "user-modified");
assert.strictEqual(Number(SM.getValue("l_118")), 0);
assert.strictEqual(Number(SM.getValue("d_119")), 12.5);

SM.setValue("d_105", "540", "user-modified");
SM.setValue("d_63", "4", "user-modified");
SM.setValue("l_118", "", "default");
SM.setValue("d_119", "", "default");
assert.strictEqual(Number(SM.getValue("l_118")), 0.15);
assert.strictEqual(Number(SM.getValue("d_119")), 5.5);

// 5. Reference isolation: Target defaults never overwrite Reference l_118 / d_119.
assert.strictEqual(String(SM.getValue("ref_l_118")), "3.50");
assert.strictEqual(String(SM.getValue("ref_d_119")), "8.33");
assert.strictEqual(String(st.getValueForModel(refId, "mechanical.ventilation.ach")), "3.50");
assert.strictEqual(String(st.getValueForModel(refId, "mechanical.ventilation.ratePerPerson")), "8.33");

// 6. Tooltips cite OBC/NBC Table 9.32.3.3, Art. 6.3.1.1.(2), ASHRAE 62.1, CSA-F326, NECB 2020, and override.
const l118Tip = T.TooltipManager.getTooltip("l_118").message;
const d119Tip = T.TooltipManager.getTooltip("d_119").message;
for (const [id, msg] of [["l_118", l118Tip], ["d_119", d119Tip]]) {
  for (const needle of [
    "OBC 2024 / NBC 2025 Table 9.32.3.3",
    "Art. 6.3.1.1.(2)",
    "ASHRAE 62.1",
    "CSA-F326",
    "NECB 2020",
    "override",
  ]) {
    assert(msg.includes(needle), `${id} tooltip missing "${needle}"`);
  }
}

console.log("ventilation-defaults: ok (Part 3, Part 9, occupant scaling, independent overrides, Reference isolation, tooltips verified)");
