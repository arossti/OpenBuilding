// O5-V9 tranche T4: the page's cooling readers take the engine's own year (window.TEUI.CoolingYear.of: the hourly
// year under the Hourly engine, the monthly balance's under any other). In the page (WebKit), every case study:
//   node test/witness/cooling-readers.cjs [--url <ours, default http://localhost:8831/objectivepro.html>]
//                                         [--main <a served build to compare with, e.g. the release tag>]
//                                         [--only <regex on file name>] [--json <out file>]
// Per case and per engine (Monthly, Hourly), both models:
//  1. the identities on our page: d_129 is the cooling year's unmitigated need (its rows sum to it), d_123 its
//     recovered heat, h_124 its free cooling, m_129 = d_129 - h_124 - d_123 = its mitigated need, m_124 its cooling
//     days (0 with no cooling system); the year is cooling.hourly under Hourly, cooling.iso52016 under Monthly;
//  2. with --main: under Monthly no field on the page differs from main's, Target or Reference on screen; under
//     Hourly the heating figures (HEATING below) do not differ, and the fields that do are listed and counted.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const URL_ = opt("url", "http://localhost:8831/objectivepro.html");
const MAIN = opt("main", null);
const ONLY = opt("only", null) ? new RegExp(opt("only")) : null;
const JSON_OUT = opt("json", null);
const DIR = path.join(__dirname, "../../src/template/case-studies");
const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".csv") && !/-f280\.csv$/.test(f) && (!ONLY || ONLY.test(f)))
  .sort();
// the heating side, which V9 does not touch: TED and its intensity, the usable gains and utilisation, the heat-loss
// column of S11 and S12, the heating system's demand and S14's heating rows
const HEATING = [
  "d_127",
  "h_127",
  "d_128",
  "h_128",
  "d_126",
  "h_126",
  "d_131",
  "h_131",
  "g_80",
  "i_80",
  "i_81",
  "i_82",
  ...[85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 97, 98, 101, 102, 103, 104].map((r) => `i_${r}`),
  "m_121",
  "d_114",
  "d_115",
  "f_115",
  "h_115"
];
// (l_114 is the cooling's sink energy and d_132 the envelope's heat GAIN: cooling figures, and they move)

let fails = 0;
const check = (ok, what) => {
  if (!ok) {
    fails++;
    console.log(`FAIL  ${what}`);
  }
  return ok;
};

const STATE = () => {
  const T = window.TEUI;
  const state = T.ComputationIntegration.getState();
  const out = {};
  for (const kind of ["target", "reference"]) {
    const model = state.getAllModels().find((x) => x.modelType === kind);
    if (!model) continue;
    const g = (k) => state.getValueForModel(model.id, k);
    const pick = (y) =>
      y && typeof y === "object"
        ? {
            unmitigated: y.unmitigated,
            mitigated: y.mitigated,
            recovered: y.recovered,
            freeCooling: y.freeCooling,
            coolingDays: y.coolingDays,
            rows: Object.values(y.rows).reduce((s, v) => s + v, 0)
          }
        : y === undefined
          ? "undefined"
          : y;
    out[kind] = {
      method: g("radiantGains.utilizationMethod"),
      system: g("mechanical.cooling.systemType"),
      hourly: pick(g("cooling.hourly")),
      monthly: pick(g("cooling.iso52016")),
      d129: g("energy.ced.unmitigated"),
      m129: g("energy.ced.mitigated"),
      d123: g("ventilation.energyRecoveredCooling"),
      h124: g("cooling.freeCoolingLimit"),
      m124: g("cooling.daysActiveCooling"),
      ted: g("energy.ted") ?? T.StateManager.getValue(kind === "target" ? "d_127" : "ref_d_127")
    };
  }
  return out;
};
const FIELDS = () => {
  const out = {};
  for (const el of document.querySelectorAll("[data-field-id]")) {
    const id = el.dataset.fieldId;
    const ctl = el.matches("input,select") ? el : el.querySelector("input,select");
    const v = ctl ? (ctl.type === "checkbox" ? String(ctl.checked) : ctl.value) : el.textContent.trim();
    if (!(id in out)) out[id] = v;
  }
  return out;
};

// One case on one page: { Monthly: { state, target (fields), reference (fields) }, Hourly: … }
async function run(browser, url, file, withState) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  const def = p.waitForResponse((r) => /src\/template\/case-studies\/.+\.csv/.test(r.url()), { timeout: 60000 });
  await p.goto(url, { waitUntil: "load" });
  await p.waitForFunction(
    () => window.TEUI?.ComputationIntegration?.isInitialized?.() && window.TEUI?.FileHandler,
    null,
    { timeout: 60000 }
  );
  await def;
  const settle = async () => {
    let last = null;
    let same = 0;
    for (let i = 0; i < 240; i++) {
      await p.waitForTimeout(250);
      const key = JSON.stringify(await p.evaluate(FIELDS));
      same = key === last ? same + 1 : 0;
      last = key;
      if (same >= 5) return;
    }
    throw new Error(`${file} on ${url}: never settled`);
  };
  await settle();
  await p.evaluate(
    (csv) => window.TEUI.FileHandler.processImportedCSV(csv, { replaceNotes: true }),
    fs.readFileSync(path.join(DIR, file), "utf8")
  );
  await settle();
  const menu = (e) => p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);
  const toggle = () => p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
  const out = { errors };
  for (const engine of ["Monthly", "Hourly"]) {
    // the menu sets the model on screen: the Reference's first, read there, then the Target's
    await toggle();
    await menu(engine);
    await settle();
    const reference = await p.evaluate(FIELDS);
    await toggle();
    await menu(engine);
    await settle();
    out[engine] = { reference, target: await p.evaluate(FIELDS), state: withState ? await p.evaluate(STATE) : null };
  }
  await ctx.close();
  return out;
}

const near = (a, b, tol) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol;

(async () => {
  const browser = await webkit.launch();
  const moved = {}; // field id -> the cases whose Hourly page differs from main's
  const record = [];
  for (const file of files) {
    const id = file.slice(0, 2);
    const [ours, main] = await Promise.all([
      run(browser, URL_, file, true),
      MAIN ? run(browser, MAIN, file, false) : null
    ]);
    check(ours.errors.length === 0, `${id}: page errors ${ours.errors.slice(0, 2).join(" | ")}`);
    const line = [];
    for (const engine of ["Monthly", "Hourly"]) {
      for (const kind of ["target", "reference"]) {
        const s = ours[engine].state[kind];
        const y = engine === "Hourly" ? s.hourly : s.monthly;
        const what = `${id} ${engine} ${kind}`;
        if (!check(y && typeof y === "object", `${what}: no cooling year (${JSON.stringify(y)})`)) continue;
        check(
          engine === "Hourly" ? s.monthly && typeof s.monthly === "object" : s.hourly === null,
          `${what}: cooling.hourly is ${JSON.stringify(s.hourly)} under ${s.method}`
        );
        const tol = 1e-3 + 1e-9 * Math.abs(y.unmitigated);
        check(
          near(s.d129, y.unmitigated, tol) && near(y.rows, y.unmitigated, tol),
          `${what}: d_129 ${s.d129} is not the year's unmitigated ${y.unmitigated} (rows ${y.rows})`
        );
        check(near(s.d123, y.recovered, tol), `${what}: d_123 ${s.d123} is not the year's recovered ${y.recovered}`);
        check(
          near(s.h124, y.freeCooling, 0.006),
          `${what}: h_124 ${s.h124} is not the year's free cooling ${y.freeCooling}`
        );
        check(
          near(s.m129, Math.max(0, s.d129 - s.h124 - s.d123), tol) && near(s.m129, y.mitigated, 0.02),
          `${what}: m_129 ${s.m129} is not d_129 - h_124 - d_123, the year's mitigated ${y.mitigated}`
        );
        check(
          s.m124 === (s.system === "No Cooling" ? 0 : Math.round(y.coolingDays)),
          `${what}: m_124 ${s.m124} against ${y.coolingDays} cooling days (${s.system})`
        );
        if (kind === "target") line.push(`${engine} d_129 ${Math.round(s.d129)} m_129 ${Math.round(s.m129)}`);
        if (!main) continue;
        const a = ours[engine][kind];
        const b = main[engine][kind];
        const differ = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
        if (engine === "Monthly") {
          check(
            differ.length === 0,
            `${what}: ${differ.length} fields differ from main under Monthly: ${differ
              .slice(0, 8)
              .map((k) => `${k} ${b[k]} -> ${a[k]}`)
              .join(", ")}`
          );
        } else {
          const heat = differ.filter((k) => HEATING.includes(k));
          check(
            heat.length === 0,
            `${what}: heating figures differ from main under Hourly: ${heat.map((k) => `${k} ${b[k]} -> ${a[k]}`).join(", ")}`
          );
          for (const k of differ) (moved[k] = moved[k] || new Set()).add(id);
          line.push(`${kind} ${differ.length} of ${Object.keys(a).length} fields moved`);
        }
        record.push({ file, engine, kind, differ: Object.fromEntries(differ.map((k) => [k, [b[k], a[k]]])) });
      }
    }
    console.log(`${id}: ${line.join("; ")}`);
  }
  await browser.close();
  if (MAIN) {
    const ids = Object.keys(moved).sort();
    console.log(`\nUnder Hourly ${ids.length} fields differ from main on at least one case:`);
    console.log(ids.map((k) => `${k} (${moved[k].size})`).join(", "));
    console.log(`Of the ${HEATING.length} heating figures watched, ${HEATING.filter((k) => moved[k]).length} differ.`);
  }
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(record, null, 1));
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
