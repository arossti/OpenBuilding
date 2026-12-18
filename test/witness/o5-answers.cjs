// O5's answers: every graph id's value, Target and Reference, for each case study under each engine, computed in
// Node with no page and no browser (docs/workplans/O5-RECORDER.md; ABCD-O5 §6 W3). The record is
// test/witness/o5-answers/<case>.<engine>.json: what the Rust engine in ABCD.EARTH is checked against.
//
//   node test/witness/o5-answers.cjs [--only <regex on "case.engine">]   a fresh run must equal the record, exactly
//   node test/witness/o5-answers.cjs --record [--only …] [--dirty]       write the record
//   node test/witness/o5-answers.cjs --page [--browser chrome] [--list] [--report <file>] [--only …] [page URL]
//                                    the record against the served page (python3 schema/scripts/nocache-serve.py 8831)
//
// A change to src/ that moves a value re-records it in the same PR, saying why. --record refuses a working tree
// whose engine files differ from HEAD (the commit it writes into each file must be the one that was run); --dirty
// records anyway and says so in the file, for work in progress only.
//
// How a run is made, the same in Node and in the page:
//   1. a fresh start (a new context here, a new page there), the graph registered as objectivepro.html's scripts
//      and ComputationIntegration.createGraph() order it;
//   2. the case file through FileHandler.processImportedCSV, as File > Load Sample does;
//   3. each model put under the engine as the Engine menu does it (js/objective/engine-menu.mjs choose): F280 Mode
//      Off where the engine has none, S10's method (d_80) kept if it is one of the engine's, else the engine's first
//      (Static: "NRC 40%"), then the engine; the Target first, then the Reference. What that changed from the file
//      is the file's "set";
//   4. recalculated until every station file has landed and a further Calculator.calculateAll() moves nothing
//      ("passes": how many it took after the last file landed).
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "../..");
const PAGE = "objectivepro.html";
const CASES = path.join(ROOT, "src/template/case-studies");
const OUT = path.join(__dirname, "o5-answers");
const ENGINES = ["Static", "Monthly", "Hourly"];
// what a run reads: a difference from HEAD in any of these is a different engine or a different case
const ENGINE_PATHS = [PAGE, "src", "climate"];
const MAX_PASSES = 12;
// an array this long is an hourly year: kept as its count, sum, extremes and ends, never whole
const HOURLY = 8760;

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const valueOf = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
const ONLY = valueOf("--only") ? new RegExp(valueOf("--only")) : null;
const BROWSER = valueOf("--browser") || "webkit";
const URL_ =
  args.find((a, i) => /^https?:/.test(a) && !["--only", "--report"].includes(args[i - 1])) ||
  "http://localhost:8831/objectivepro.html";

// ---------------------------------------------------------------------------------------------------------------
// A value as the record holds it. Runs in Node and, as text, in the page: it must name nothing outside itself.
// ---------------------------------------------------------------------------------------------------------------
function encodeValue(v, hourly, where, found) {
  const enc = (x, at) => {
    if (x === undefined || x === null) return null;
    if (typeof x === "number") return Number.isFinite(x) ? x : String(x); // "NaN", "Infinity", "-Infinity"
    if (typeof x === "string" || typeof x === "boolean") return x;
    if (typeof x === "function") throw new Error(`${at} is a function`);
    if (Array.isArray(x) || ArrayBuffer.isView(x)) {
      if (x.length >= hourly) {
        let sum = 0;
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < x.length; i++) {
          if (typeof x[i] !== "number") throw new Error(`${at}[${i}] is not a number in an hourly array`);
          sum += x[i];
          if (x[i] < min) min = x[i];
          if (x[i] > max) max = x[i];
        }
        found.push(at);
        return {
          n: x.length,
          sum: enc(sum, at),
          min: enc(min, at),
          max: enc(max, at),
          first: enc(x[0], at),
          last: enc(x[x.length - 1], at)
        };
      }
      const out = [];
      for (let i = 0; i < x.length; i++) out.push(enc(x[i], `${at}[${i}]`));
      return out;
    }
    if (typeof x === "object") {
      const out = {};
      for (const k of Object.keys(x)) out[k] = enc(x[k], `${at}.${k}`);
      return out;
    }
    throw new Error(`${at} is a ${typeof x}`);
  };
  return enc(v, where);
}

// Both models' values by graph id, from a settled TEUI. Runs in Node and, as text, in the page.
function readModels(T, encodeValue, hourly) {
  const CI = T.ComputationIntegration;
  const g = CI.getGraph();
  const st = CI.getState();
  const ids = [...g.getAllInputIds(), ...g.getAllNodeIds()].sort();
  const models = { target: st.getActiveModelId(), reference: CI.getRefModelId() };
  const out = { ids: ids.length, hourly: [] };
  for (const [name, modelId] of Object.entries(models)) {
    out[name] = {};
    for (const id of ids)
      out[name][id] = encodeValue(st.getValueForModel(modelId, id), hourly, `${name} ${id}`, out.hourly);
  }
  const SM = T.StateManager;
  const stationOf = (p) => T.ClimateStation.stationFor(SM.getValue(`${p}d_19`), SM.getValue(`${p}h_19`));
  out.station = { target: stationOf(""), reference: stationOf("ref_") };
  return out;
}

// Each model under the engine, as js/objective/engine-menu.mjs choose() sets it; returns what it changed.
// `model` limits it to one (the page clicks the menu per model instead; this is Node's).
function setEngine(T, engine) {
  const E = T.Engines;
  const SM = T.StateManager;
  const changed = {};
  for (const [model, p] of [
    ["target", ""],
    ["reference", "ref_"]
  ]) {
    const was = {
      f280_mode: SM.getValue(`${p}f280_mode`),
      d_80: SM.getValue(`${p}d_80`),
      engine: SM.getValue(`${p}engine`)
    };
    const methods = E.ENGINES[engine].methods;
    const method = was.d_80 || "NRC 40%";
    const next = methods.includes(method) ? method : engine === "Static" ? "NRC 40%" : methods[0];
    if (!E.ENGINES[engine].f280 && was.f280_mode === "On") SM.setValue(`${p}f280_mode`, "Off", "user-modified");
    if (next !== method) SM.setValue(`${p}d_80`, next, "user-modified");
    SM.setValue(`${p}engine`, engine, "user-modified");
    const now = {
      f280_mode: SM.getValue(`${p}f280_mode`),
      d_80: SM.getValue(`${p}d_80`),
      engine: SM.getValue(`${p}engine`)
    };
    changed[model] = {};
    for (const k of Object.keys(now)) if (now[k] !== was[k]) changed[model][k] = [was[k] ?? null, now[k]];
  }
  return changed;
}

// ---------------------------------------------------------------------------------------------------------------
// Node: the page's scripts with no page
// ---------------------------------------------------------------------------------------------------------------
const SCRIPTS = [...fs.readFileSync(path.join(ROOT, PAGE), "utf8").matchAll(/<script src="(src\/[^"?]+)/g)].map(
  (m) => m[1]
);
const COMPILED = SCRIPTS.map((f) => new vm.Script(fs.readFileSync(path.join(ROOT, f), "utf8"), { filename: f }));

// A document that answers anything: the scripts touch it as they load, and no section is ever rendered.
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

function start() {
  const said = { errors: [], alerts: [], fetched: [] };
  const noop = () => {};
  const console_ = {};
  for (const k of ["log", "warn", "info", "debug", "group", "groupEnd", "groupCollapsed", "table", "time", "timeEnd"])
    console_[k] = noop;
  console_.error = (...a) =>
    said.errors.push(
      a
        .map((x) => String((x && x.stack) || x))
        .join(" ")
        .slice(0, 600)
    );

  // the page's start-up listeners, kept by the script that added them
  const ready = [];
  let loading = "";
  const bare = anything();
  const document_ = new Proxy(bare, {
    get: (t, p) =>
      p === "addEventListener"
        ? (type, fn) => {
            if (type === "DOMContentLoaded") ready.push({ file: loading, fn });
          }
        : t[p]
  });

  // timers on the run's own clock: a debounce or a delay runs when the run is drained, in order, with no waiting
  const timers = [];
  let clock = 0;
  let timerId = 0;
  const setTimeout_ = (fn, ms = 0, ...a) => {
    timers.push({ id: ++timerId, at: clock + (Number(ms) || 0), fn: () => fn(...a) });
    return timerId;
  };
  const clearTimeout_ = (id) => {
    const i = timers.findIndex((t) => t.id === id);
    if (i >= 0) timers.splice(i, 1);
  };

  // a station's files, from the tree
  const fetch_ = (p) => {
    const rel = String(p).split("?")[0];
    said.fetched.push(rel);
    let buf;
    try {
      buf = fs.readFileSync(path.join(ROOT, rel));
    } catch (e) {
      return Promise.resolve({ ok: false, status: 404 });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => JSON.parse(buf.toString("utf8")),
      text: async () => buf.toString("utf8"),
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    });
  };

  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k)
  };
  const win = {
    TEUI: {},
    console: console_,
    document: document_,
    localStorage: storage,
    sessionStorage: storage,
    navigator: {},
    location: { search: "", href: "", hash: "" },
    setTimeout: setTimeout_,
    clearTimeout: clearTimeout_,
    setInterval: noop,
    clearInterval: noop,
    requestAnimationFrame: noop,
    addEventListener: noop,
    removeEventListener: noop,
    fetch: fetch_,
    alert: (m) => void said.alerts.push(String(m)),
    confirm: () => true,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    CustomEvent: function () {},
    performance
  };
  win.window = win;
  win.globalThis = win;
  win.self = win;
  vm.createContext(win);
  SCRIPTS.forEach((f, i) => {
    loading = f;
    COMPILED[i].runInContext(win);
  });
  const T = win.TEUI;
  // the page's clock (the status line's timing) is chrome, and reads the page as it starts
  delete T.Clock;

  // js/objective-boot.js's start-up, less the page: no section rendered, no default case
  T.StateManager.initialize();
  T.FieldManager.initialize(); // the sections' fields, which the import validates against
  const fileHandler = ready.find((r) => /\/FileHandler\.js$/.test(r.file));
  if (!fileHandler)
    throw new Error("FileHandler.js adds no DOMContentLoaded listener any more: how is TEUI.FileHandler made?");
  fileHandler.fn();
  if (T.ReferenceValues && T.ReferenceManager) T.ReferenceManager.initialize();
  T.USE_COMPUTATION_GRAPH = true;
  const CI = T.ComputationIntegration;
  if (!CI.initialize({ enableLogging: false, autoSync: true }))
    throw new Error("ComputationIntegration.initialize() refused");
  CI.enableAdapter();
  // the listener objective-boot.js wireGraph adds: an input set through the StateManager recomputes what reads it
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

  // everything a fetch or a timer started, run to the end
  const drain = async () => {
    for (let quiet = 0, steps = 0; quiet < 3; steps++) {
      if (steps > 20000) throw new Error("the run never went quiet: a timer re-arms itself");
      await new Promise((r) => setImmediate(r));
      if (timers.length) {
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = timers.shift();
        clock = t.at;
        t.fn();
        quiet = 0;
      } else quiet++;
    }
  };
  return { T, said, drain };
}

async function runInNode(file, engine) {
  const { T, said, drain } = start();
  T.FileHandler.processImportedCSV(fs.readFileSync(path.join(CASES, file), "utf8"), { replaceNotes: true });
  await drain();
  const set = setEngine(T, engine);
  await drain();
  // to the fixed point: one calculateAll() after a change does not settle the two models' cross-reads
  let last = null;
  let passes = 0;
  let got = null;
  let before = null;
  for (;;) {
    const fetched = said.fetched.length;
    got = readModels(T, encodeValue, HOURLY);
    const now = JSON.stringify([got.target, got.reference]);
    if (now === last && fetched === said.fetched.length) break;
    if (passes >= MAX_PASSES) throw new Error(`${file} ${engine}: still moving after ${MAX_PASSES} recalculations`);
    if (flag("--moved") && before) {
      const moved = [
        ...leaves(before.target, got.target, "target", []),
        ...leaves(before.reference, got.reference, "reference", [])
      ];
      console.log(`  recalculation ${passes} moved ${moved.length}`);
      for (const [at, a, b] of moved.slice(0, 40)) console.log(`    ${at}: ${show(a)} -> ${show(b)}`);
    }
    before = got;
    last = now;
    T.Calculator.calculateAll();
    await drain();
    passes++;
  }
  if (said.alerts.length) throw new Error(`${file} ${engine}: the page would alert: ${said.alerts.join(" | ")}`);
  if (said.errors.length) throw new Error(`${file} ${engine}: console.error: ${said.errors.slice(0, 3).join(" | ")}`);
  return { ...got, set, passes: passes - 1, fetched: [...new Set(said.fetched)] };
}

// ---------------------------------------------------------------------------------------------------------------
// The record
// ---------------------------------------------------------------------------------------------------------------
const git = (...a) => execFileSync("git", ["-C", ROOT, ...a], { encoding: "utf8" }).trim();

function source() {
  const commit = git("rev-parse", "HEAD");
  const dirty = git("status", "--porcelain", "--", ...ENGINE_PATHS);
  if (dirty && !flag("--dirty"))
    throw new Error(
      `the engine's files differ from HEAD, so no commit names what would be recorded:\n${dirty}\n(--dirty records anyway and says so)`
    );
  const tags = git("tag", "--points-at", commit).split("\n").filter(Boolean);
  return {
    repo: "arossti/OpenBuilding",
    commit,
    ...(tags.length ? { tag: tags.join(" ") } : {}),
    ...(dirty ? { dirty: true } : {}),
    recorded: new Date().toISOString().slice(0, 10),
    node: process.versions.node,
    v8: process.versions.v8
  };
}

const one = (v) => JSON.stringify(v);
// one graph id a line, sorted, so a re-record is a diff a person can read
function fileText(src, file, engine, run) {
  if (run.station.target !== run.station.reference)
    throw new Error(
      `${file} ${engine}: the Target's station is ${run.station.target} and the Reference's ${run.station.reference}; the record holds one`
    );
  const map = (m) =>
    Object.keys(m)
      .map((id) => `${one(id)}: ${one(m[id])}`)
      .join(",\n");
  return (
    "{\n" +
    `"source": ${one(src)},\n` +
    `"case": ${one(file)},\n` +
    `"engine": ${one(engine.toLowerCase())},\n` +
    `"station": ${one(run.station.target)},\n` +
    `"ids": ${run.ids},\n` +
    `"passes": ${run.passes},\n` +
    `"set": ${one(run.set)},\n` +
    `"hourly": ${one([...new Set(run.hourly)].sort())},\n` +
    `"target": {\n${map(run.target)}\n},\n` +
    `"reference": {\n${map(run.reference)}\n}\n` +
    "}\n"
  );
}

const nameOf = (file, engine) => `${file.replace(/\.csv$/, "")}.${engine.toLowerCase()}`;
const runsWanted = () => {
  const out = [];
  for (const file of fs
    .readdirSync(CASES)
    .filter((f) => f.endsWith(".csv"))
    .sort())
    for (const engine of ENGINES) if (!ONLY || ONLY.test(nameOf(file, engine))) out.push([file, engine]);
  if (!out.length) throw new Error("no case and engine match --only");
  return out;
};

// every leaf that differs between two recorded values: [path, a, b]
function leaves(a, b, at, out) {
  if (
    a !== null &&
    b !== null &&
    typeof a === "object" &&
    typeof b === "object" &&
    Array.isArray(a) === Array.isArray(b)
  ) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      leaves(a[k] ?? null, b[k] ?? null, at ? `${at}.${k}` : k, out);
    return out;
  }
  if (a !== b) out.push([at, a, b]);
  return out;
}
const rel = (a, b) =>
  typeof a === "number" && typeof b === "number" ? Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b)) : Infinity;
const show = (v) => (one(v) ?? "undefined").slice(0, 48);

async function recordOrCheck(write) {
  const src = write ? source() : null;
  if (write) fs.mkdirSync(OUT, { recursive: true });
  let bad = 0;
  let bytes = 0;
  const t0 = Date.now();
  for (const [file, engine] of runsWanted()) {
    const t = Date.now();
    const run = await runInNode(file, engine);
    const out = path.join(OUT, `${nameOf(file, engine)}.json`);
    const head = `${nameOf(file, engine).padEnd(48)} ${run.ids} ids  ${run.passes} passes  ${((Date.now() - t) / 1000).toFixed(1)} s`;
    if (write) {
      const text = fileText(src, file, engine, run);
      JSON.parse(text);
      fs.writeFileSync(out, text);
      bytes += text.length;
      console.log(
        `${head}  ${(text.length / 1024).toFixed(0)} KB${run.hourly.length ? `  hourly: ${[...new Set(run.hourly)].length}` : ""}`
      );
      continue;
    }
    if (!fs.existsSync(out)) {
      console.log(`${head}  NO RECORD`);
      bad++;
      continue;
    }
    const was = JSON.parse(fs.readFileSync(out, "utf8"));
    const diff = [
      ...leaves(was.target, run.target, "target", []),
      ...leaves(was.reference, run.reference, "reference", []),
      ...leaves(was.set, run.set, "set", []),
      ...leaves(
        { station: was.station, ids: was.ids, passes: was.passes },
        { station: run.station.target, ids: run.ids, passes: run.passes },
        "",
        []
      )
    ];
    console.log(`${head}  ${diff.length ? `${diff.length} MOVED` : "as recorded"}`);
    for (const [at, a, b] of diff.slice(0, 12)) console.log(`    ${at}: recorded ${show(a)}, now ${show(b)}`);
    if (diff.length > 12) console.log(`    … and ${diff.length - 12} more`);
    if (diff.length) bad++;
  }
  const took = `${((Date.now() - t0) / 1000).toFixed(0)} s`;
  if (write)
    console.log(
      `recorded at ${src.commit.slice(0, 7)}${src.dirty ? " (DIRTY)" : ""}: ${(bytes / 1048576).toFixed(1)} MB, ${took}`
    );
  else console.log(bad ? `${bad} RUNS DIFFER FROM THE RECORD (${took})` : `ALL AS RECORDED (${took})`);
  return bad;
}

// ---------------------------------------------------------------------------------------------------------------
// The page against the record
// ---------------------------------------------------------------------------------------------------------------
// A difference this small is the last digits of a number that passed through Math.log, exp, pow or a trigonometric
// function: Node, Chrome and Safari do not round those alike (docs/workplans/O5-RECORDER.md §3). Counted and listed
// by id, never failed; anything larger, or any text, type or missing value, fails. Relative to the larger of the
// two, or 1e-10 outright: a month's need of 0.0000159 kWh is what is left of two large numbers taken from each
// other, and its own last digits are the large numbers' (case 03 F280, the Reference's June).
const LAST_DIGITS = 1e-9;
const LAST_DIGITS_OUTRIGHT = 1e-10;

async function page() {
  const pw = require(path.join(ROOT, "node_modules/playwright"));
  const b = BROWSER === "chrome" ? await pw.chromium.launch({ channel: "chrome" }) : await pw[BROWSER].launch();
  const version = b.version();
  const READ = `(() => { const encodeValue = ${encodeValue.toString()}; return (${readModels.toString()})(window.TEUI, encodeValue, ${HOURLY}); })()`;
  const settled = async (p) => {
    let last = null;
    let same = 0;
    let got = null;
    for (let i = 0; i < 600; i++) {
      await p.waitForTimeout(400);
      got = await p.evaluate(READ);
      const now = one([got.target, got.reference]);
      same = now === last ? same + 1 : 0;
      last = now;
      if (same >= 5) return got;
    }
    throw new Error("the page never settled");
  };
  const byCase = new Map();
  for (const [file, engine] of runsWanted()) byCase.set(file, [...(byCase.get(file) || []), engine]);
  let bad = 0;
  const lastDigits = new Map(); // graph id -> the times it moved (a run and a model), the largest relative difference
  const report = {
    what: "the record (Node) against the served page: per run, the values (graph id and model) equal exactly, equal but for the last digits, and different; per id, the times it moved (a run and a model) and the largest relative difference",
    browser: `${BROWSER} ${version}`,
    node: `${process.versions.node} (V8 ${process.versions.v8})`,
    runs: {},
    ids: {}
  };
  const t0 = Date.now();
  for (const [file, engines] of byCase) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
    await p.goto(URL_, { waitUntil: "load" });
    await p.waitForFunction(
      () =>
        window.TEUI?.ComputationIntegration?.isInitialized?.() &&
        document.querySelector('[data-dropdown-id="dd_d_80"]') &&
        document.querySelector("#op-engine-menu [data-engine]"),
      null,
      { timeout: 120000 }
    );
    await p.waitForTimeout(3500); // the default case study loads 1.5 s after the page
    const csv = fs.readFileSync(path.join(CASES, file), "utf8");
    for (const engine of engines) {
      const out = path.join(OUT, `${nameOf(file, engine)}.json`);
      const was = JSON.parse(fs.readFileSync(out, "utf8"));
      if (await p.evaluate(() => window.TEUI.ReferenceToggle.isReferenceMode()))
        throw new Error("the page is in Reference mode before the import");
      await p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t, { replaceNotes: true }), csv);
      await settled(p);
      // the Engine menu, on the Target and then on the Reference, and back to the Target
      const click = (e) =>
        p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), engine);
      await click();
      await p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
      await click();
      await p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
      const got = await settled(p);
      // by graph id and model: equal, in the last digits only, or different
      const real = [];
      const count = { equal: 0, lastDigits: 0, differ: 0 };
      let largest = 0;
      for (const model of ["target", "reference"]) {
        for (const id of new Set([...Object.keys(was[model]), ...Object.keys(got[model])])) {
          const diff = leaves(was[model][id] ?? null, got[model][id] ?? null, "", []);
          if (!diff.length) {
            count.equal++;
            continue;
          }
          let worst = 0;
          let failed = false;
          for (const [at, x, y] of diff) {
            const r = rel(x, y);
            if (r <= LAST_DIGITS || (Number.isFinite(r) && Math.abs(x - y) <= LAST_DIGITS_OUTRIGHT))
              worst = Math.max(worst, r);
            else {
              failed = true;
              real.push([`${model} ${id}${at ? ` .${at}` : ""}`, x, y]);
            }
          }
          if (failed) {
            count.differ++;
            continue;
          }
          count.lastDigits++;
          largest = Math.max(largest, worst);
          const seen = lastDigits.get(id) || { times: 0, largest: 0 };
          lastDigits.set(id, { times: seen.times + 1, largest: Math.max(seen.largest, worst) });
        }
      }
      report.runs[nameOf(file, engine)] = { ...count, largest };
      console.log(
        `${nameOf(file, engine).padEnd(48)} ${got.ids === was.ids ? "" : `IDS ${got.ids} vs ${was.ids}  `}` +
          `${count.differ ? `${count.differ} DIFFER` : "equal"}: ${count.equal} exactly` +
          `${count.lastDigits ? `, ${count.lastDigits} in the last digits (largest ${largest.toExponential(1)})` : ""}`
      );
      for (const [at, x, y] of real.slice(0, 15)) console.log(`    ${at}: recorded ${show(x)}, page ${show(y)}`);
      if (real.length > 15) console.log(`    … and ${real.length - 15} more`);
      if (count.differ || got.ids !== was.ids) bad++;
    }
    if (errors.length) {
      console.log(`    page errors: ${errors.slice(0, 3).join(" | ")}`);
      bad++;
    }
    await ctx.close();
  }
  await b.close();
  const worst = [...lastDigits.entries()].sort((x, y) => y[1].largest - x[1].largest || (x[0] < y[0] ? -1 : 1));
  if (worst.length) {
    console.log(
      `${worst.length} ids differ from ${BROWSER} ${version} in the last digits only (largest ${worst[0][1].largest.toExponential(1)}, ${worst[0][0]})`
    );
    if (flag("--list"))
      for (const [id, w] of worst)
        console.log(`    ${w.largest.toExponential(1)}  ${String(w.times).padStart(3)} times  ${id}`);
  }
  // the measurement, kept: per run how many of its values (graph id and model) equal the record exactly and how
  // many in the last digits only, and per id the largest relative difference over the runs it moved in
  if (valueOf("--report")) {
    report.ids = Object.fromEntries(worst.map(([id, w]) => [id, w]));
    const lines = (o) =>
      Object.keys(o)
        .map((k) => `${one(k)}: ${one(o[k])}`)
        .join(",\n");
    fs.writeFileSync(
      valueOf("--report"),
      `{\n"what": ${one(report.what)},\n"browser": ${one(report.browser)},\n"node": ${one(report.node)},\n` +
        `"runs": {\n${lines(report.runs)}\n},\n"ids": {\n${lines(report.ids)}\n}\n}\n`
    );
  }
  console.log(
    bad
      ? `${bad} RUNS DIFFER FROM THE PAGE (${((Date.now() - t0) / 1000).toFixed(0)} s)`
      : `THE PAGE AGREES (${((Date.now() - t0) / 1000).toFixed(0)} s)`
  );
  return bad;
}

(flag("--page") ? page() : recordOrCheck(flag("--record"))).then(
  (bad) => process.exit(bad ? 1 : 0),
  (e) => {
    console.error(String((e && e.stack) || e));
    process.exit(2);
  }
);
