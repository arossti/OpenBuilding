// O4-VENTING Phase 4: S10's solar gain factors computed from each case's own station, measured on the case
// studies in the page, with no change to src/ and no value moved for anyone using it (Andy 2026-12-11: "yes
// measure the station factors"; §4.5, V10):
//
//   node test/witness/station-factors.cjs [--url <page>] [--only <regex on file name>] [--json <out file>]
//                                         [--reduce "1,0.85"] [--jobs <n>]
//
// S10's table path: a row's heating gain is A x factor x SHGC / 0.5 x (1 - winter shading) x (1 - dirt)
// (RadiantGainsNodes.js), so a factor is kWh per m² of window at SHGC 0.5 over the heating season. Here, per case:
//   - its station (S03, the Target's climate.station): the hourly sun on each facing (SolarISO52010.hourly, the
//     .sol file, as HourlyBalance takes it), summed over the HEATING SEASON as S09 counts it: the days outside the
//     cooling season, S03's m_19 days centred on the middle of 1 June to 30 September (InternalGainsNodes'
//     lightingSeason, a part day counted in part);
//   - the station factor = 0.5 x that sum x a reduction (--reduce, each value a variant: 1 = the sun as it falls
//     on the facing; 0.85 = PHPP's angle-of-incidence factor; the reveals' self-shading and the frame are NOT in
//     it: the frame is in the SHGC, ruled whole-window, and no case states its reveals);
//   - "Average" (a door row's default) = the mean of the eight verticals, "Skylight" = the horizontal;
//   - the page's own table (RadiantGains.GAIN_FACTORS, both tiers) is set to the station factors in place, then
//     TEUI.Calculator.calculateAll() carries them to TED and h_10 through the page's own wiring; the table is put
//     back after.
// Read per variant, for the Target: S10's heating-season solar gain (i_79), all heating-season gains (e_80),
// TED (d_127), the bill ratio h_10 / k_10, and the Reference's TEUI. 09 and 10 have no bill ratio (O4-140 §0).
const { webkit } = require("playwright");
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const URL = opt("url", "http://localhost:8831/objectivepro.html");
const ONLY = opt("only", null);
const JSON_OUT = opt("json", null);
const JOBS = parseInt(opt("jobs", "3"), 10);
const REDUCE = opt("reduce", "1,0.85")
  .split(",")
  .map((v) => parseFloat(v));
if (REDUCE.some((v) => !(v > 0 && v <= 1))) throw new Error("--reduce: each value in (0, 1]");
const ROOT = path.join(__dirname, "..", "..");
const CASES_DIR = path.join(ROOT, "src/template/case-studies");
const NO_BILL_RATIO = /^(09|10)-/;
const cases = fs
  .readdirSync(CASES_DIR)
  .filter((f) => f.endsWith(".csv") && (!ONLY || new RegExp(ONLY).test(f)))
  .sort();

// ---- in the page ---------------------------------------------------------------------------------------------
const READ = () => {
  const T = window.TEUI;
  const state = T.ComputationIntegration.getState();
  const all = state.getAllModels();
  const ID = {
    target: (all.find((x) => x.modelType === "target") || {}).id || state.getActiveModelId(),
    reference: (all.find((x) => x.modelType === "reference") || {}).id
  };
  const num = (m, k) => {
    const v = state.getValueForModel(ID[m], k);
    if (v === "Unavailable" || v === null || v === undefined || v === "") return null;
    const n = parseFloat(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  // the rows' facings and areas, and the factor each row now takes (m_73...)
  const rows = T.Openings.ALL.map((o) => ({
    row: o.s10,
    orientation: state.getValueForModel(ID.target, `radiantGains.row${o.s10}.orientation`),
    area: num("target", `radiantGains.row${o.s10}.area`),
    factor: num("target", `radiantGains.row${o.s10}.gainFactor`)
  })).filter((r) => r.area > 0);
  return {
    project: T.StateManager.getValue("h_14"),
    station: state.getValueForModel(ID.target, "climate.station"),
    city: state.getValueForModel(ID.target, "climate.location.city"),
    zone: num("target", "climate.zone"),
    method: state.getValueForModel(ID.target, "radiantGains.utilizationMethod"),
    coolingDays: num("target", "climate.coolingDays"),
    solar: num("target", "radiantGains.subtotal.heatingGain"),
    e80: num("target", "radiantGains.totalGains"),
    ted: num("target", "energy.ted.heating"),
    h10: num("target", "keyValues.target.teui"),
    k10: num("target", "keyValues.actual.teui"),
    refTeui: num("reference", "keyValues.target.teui"),
    rows
  };
};

// The station's heating-season sun on each facing, kWh/m² (S09's season: the days outside m_19, centred on
// 1 June - 30 September; COOLING_SEASON_MID as InternalGainsNodes has it)
const SEASON_SUN = async ([id, coolingDays]) => {
  const T = window.TEUI;
  const station = T.ClimateStation.get(id);
  if (!station) throw new Error(`station ${id} is not loaded`);
  const r = await fetch(`climate/stations/${id}.sol`);
  if (!r.ok) throw new Error(`climate/stations/${id}.sol: HTTP ${r.status}`);
  const S = T.SolarISO52010;
  const h = S.hourly(station.meta, S.unpack(await r.arrayBuffer()));
  const MID = (151 + 273) / 2;
  const cd = Math.max(0, Math.min(365, coolingDays));
  const lo = MID - cd / 2;
  const hi = MID + cd / 2;
  const out = {};
  for (const key of Object.keys(h)) {
    let s = 0;
    for (let k = 0; k < 8760; k++) {
      const d = Math.floor(k / 24); // day d+1 spans [d, d+1]
      const cooled = Math.max(0, Math.min(d + 1, hi) - Math.max(d, lo));
      s += h[key][k] * (1 - cooled);
    }
    out[key] = s / 1000;
  }
  return out;
};

// The table set to these factors (both tiers), recalculated; null puts the saved table back
const SET_TABLE = (factors) => {
  const T = window.TEUI;
  const G = T.ComputationNodes.RadiantGains.GAIN_FACTORS;
  if (!window.__SF) window.__SF = JSON.parse(JSON.stringify(G));
  for (const tier of ["northern", "southern"]) Object.assign(G[tier], factors || window.__SF[tier]);
  T.Calculator.calculateAll();
};

const FACING = {
  North: "sol_N",
  NorthEast: "sol_NE",
  East: "sol_E",
  SouthEast: "sol_SE",
  South: "sol_S",
  SouthWest: "sol_SW",
  West: "sol_W",
  NorthWest: "sol_NW",
  Skylight: "sol_H"
};

async function runCase(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
  const defaultCase = page.waitForResponse((r) => /src\/template\/case-studies\/.+\.csv/.test(r.url()), {
    timeout: 60000
  });
  await page.goto(URL, { waitUntil: "load" });
  await page.waitForFunction(() => window.TEUI?.ComputationIntegration?.isInitialized?.(), null, { timeout: 60000 });
  await defaultCase;
  await page.addScriptTag({ path: path.join(ROOT, "src/core/SolarISO52010.js") });
  const settle = async (isOurs, what) => {
    let last = null;
    let same = 0;
    let snap = null;
    for (let i = 0; i < 200; i++) {
      await page.waitForTimeout(150);
      snap = await page.evaluate(READ);
      const key = JSON.stringify([snap.project, snap.h10, snap.ted, snap.solar, snap.refTeui]);
      same = key === last ? same + 1 : 0;
      last = key;
      if (same >= 6 && isOurs(snap)) return snap;
    }
    throw new Error(`${file} ${what}: the figures never settled: ${JSON.stringify(snap)}`);
  };
  await settle(() => true, "start-up");
  const text = fs.readFileSync(path.join(CASES_DIR, file), "utf8");
  await page.evaluate((csv) => window.TEUI.FileHandler.processImportedCSV(csv, { replaceNotes: true }), text);
  const today = await settle((s) => s.project !== null && s.ted !== null, "import");
  const sun = await page.evaluate(SEASON_SUN, [today.station, today.coolingDays]);
  const verticals = ["sol_N", "sol_NE", "sol_E", "sol_SE", "sol_S", "sol_SW", "sol_W", "sol_NW"];
  const variants = [];
  for (const k of REDUCE) {
    const factors = {};
    for (const [facing, key] of Object.entries(FACING)) factors[facing] = 0.5 * sun[key] * k;
    factors.Average = (0.5 * k * verticals.reduce((s, v) => s + sun[v], 0)) / verticals.length;
    await page.evaluate(SET_TABLE, factors);
    const r = await settle((s) => s.ted !== null, `reduce ${k}`);
    const wrong = r.rows.filter(
      (row) => row.orientation !== "Garage" && Math.abs(row.factor - factors[row.orientation]) > 0.01
    );
    if (wrong.length)
      throw new Error(`${file} reduce ${k}: rows did not take the station factor: ${JSON.stringify(wrong)}`);
    variants.push({ reduce: k, factors, ...r });
  }
  await page.evaluate(SET_TABLE, null);
  const back = await settle((s) => s.ted !== null, "table restored");
  if (Math.abs(back.ted - today.ted) > 0.01)
    throw new Error(`${file}: TED ${back.ted} after the table was restored, ${today.ted} before`);
  await ctx.close();
  return { file, sun, today, variants, page_errors: errors };
}

(async () => {
  const browser = await webkit.launch();
  const results = [];
  const queue = cases.slice();
  await Promise.all(
    Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
      while (queue.length) {
        const f = queue.shift();
        try {
          results.push(await runCase(browser, f));
        } catch (e) {
          results.push({ file: f, error: String(e && e.message ? e.message : e) });
        }
      }
    })
  );
  await browser.close();
  results.sort((a, b) => a.file.localeCompare(b.file));
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
  const f0 = (v) => (v === null || v === undefined ? "—" : Math.round(v).toLocaleString("en-CA"));
  const f2 = (v) => (v === null || v === undefined ? "—" : v.toFixed(2));
  const ratio = (r, file) => (NO_BILL_RATIO.test(file) || !r.k10 ? null : r.h10 / r.k10);
  for (const r of results) {
    if (r.error) {
      console.log(`${r.file}: ERROR ${r.error}`);
      continue;
    }
    const t = r.today;
    console.log(`\n${r.file}  ${t.city} (${t.station}), zone ${t.zone}, ${t.method}, cooling days ${t.coolingDays}`);
    console.log(
      `  season sun kWh/m²: N ${f0(r.sun.sol_N)} E ${f0(r.sun.sol_E)} S ${f0(r.sun.sol_S)} W ${f0(r.sun.sol_W)} H ${f0(r.sun.sol_H)}`
    );
    const line = (label, v) =>
      console.log(
        `  ${label.padEnd(12)} solar ${f0(v.solar).padStart(9)}  e80 ${f0(v.e80).padStart(9)}  TED ${f0(v.ted).padStart(9)}  bills ${f2(ratio(v, r.file))}  Ref TEUI ${f2(v.refTeui)}`
      );
    line("table", t);
    for (const v of r.variants) line(`station x${v.reduce}`, v);
    if (r.page_errors.length) console.log(`  page errors: ${r.page_errors.length}`);
  }
})();
