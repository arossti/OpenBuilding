// ANSI/ASHRAE Standard 140-2023, Section 12 (Class II, the residential cases): a run of the case files on
// OBJECTIVE 4.0, for the calibration pass and then the verification agent's run (docs/workplans/O4-140.md §6).
//
//   node test/witness/ashrae140.cjs <cases dir> <out dir> [--url <page>] [--only <regex on case id>] [--jobs <n>]
//
// <cases dir> holds one O4 project CSV per case, named by its case id (L100A.csv, P150A.csv), as File ▸ Save
// writes it; a case whose inputs differ by site (infiltration is given per site, §12.2.1.7) may hold one file per
// site, L100A@CO.csv and L100A@LV.csv, which is taken before L100A.csv. The case files and <out dir> are PRIVATE (O4-140 Q8: their inputs are taken from the standard) and
// live outside this public repository: this script holds no input or result, only the case list (which cases,
// on which site), how to run a file and what to read.
//
// Each case runs once per site it reports (§12.2.1.1: heating on Colorado Springs, cooling on Las Vegas; the
// P-series cools on Colorado Springs; L302A-L324A heat only). A run is a fresh browser context: the page's
// start-up case lands, the case file is opened as the page's own Open does (FileHandler.processImportedCSV),
// then S03 is set to the site, province A140 (the test sites, built locally by tools/climate/tmy_sites.py,
// O4-140 Q13). It reads raw node values, never the page's formatted text:
//   heating  energy.ted.heating (d_127, floored at 0, Q12), its balance m_128 and the degree-day terms; under
//            S10 d_80 = "ISO 52016-1" (the default since tranche D) TED is the monthly ISO 52016-1 heating need,
//            read again from heating.iso52016 with its losses, gains, utilisation and time constant;
//   cooling  cooling.iso52016's sensible need with no free cooling and no recovery (its "none" run), and its
//            latent, which S13 i_122 = ASHRAE 140 holds at 0 (§12.2.1.13).
// kWh are reported in million Btu (§12.3), 1 MBtu = 293.07107 kWh. It also checks the import: every field of
// the file against what the page holds after the case is open, before S03 is moved to the site.
// Output: <out dir>/ashrae140-results.json (everything) and ashrae140-results.csv (one line per result, in the
// order §2.2 of the workplan lists them: 21 heating, then 17 cooling).
const { webkit } = require("playwright");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

// the software's name as the pages state it: js/shared/version.mjs holds the number
const OBJECTIVE_NAME = `OBJECTIVE ${/OBJECTIVE_VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "../../js/shared/version.mjs"), "utf8"))[1]}`;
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
const JOBS = parseInt(opt("jobs", "3"), 10);
const [IN_DIR, OUT_DIR] = args;
if (!IN_DIR || !OUT_DIR) {
  console.error("usage: node test/witness/ashrae140.cjs <cases dir> <out dir> [--url] [--only] [--jobs]");
  process.exit(2);
}

const KWH_PER_MBTU = 293.07107;
// S03's state and city for each test site (ClimateTestSites.js), and the name its reports carry
const SITE = { CO: ["CO", "Colorado Springs"], LV: ["NV", "Las Vegas"] };
const NAME = { CO: "Colorado Springs, CO", LV: "Las Vegas, NV" };
// The Class II cases (§12.2.2-12.2.3), in the order of the workplan's §2.2: which site each heats and cools on.
const CASES = [
  ["L100A", "CO", "LV"],
  ["L110A", "CO", "LV"],
  ["L120A", "CO", "LV"],
  ["L130A", "CO", "LV"],
  ["L140A", "CO", "LV"],
  ["L150A", "CO", "LV"],
  ["L155A", "CO", "LV"],
  ["L160A", "CO", "LV"],
  ["L170A", "CO", "LV"],
  ["L200A", "CO", "LV"],
  ["L202A", "CO", "LV"],
  ["L302A", "CO", null],
  ["L304A", "CO", null],
  ["L322A", "CO", null],
  ["L324A", "CO", null],
  ["L165A", "CO", "LV"],
  ["P100A", "CO", "CO"],
  ["P105A", "CO", "CO"],
  ["P110A", "CO", "CO"],
  ["P140A", "CO", "CO"],
  ["P150A", "CO", "CO"]
].map(([id, heat, cool]) => ({ id, heat, cool }));

// ---- CSV -----------------------------------------------------------------------------------------------------
function parseLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}
const csvRows = (text) =>
  text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.length)
    .map(parseLine);
const quote = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
// A case file: the header's field ids and the Target row (the Reference row plays no part in 140)
function caseFile(text) {
  const [head, target] = csvRows(text);
  return { ids: head.map((h) => h.split(":")[0].trim()), target };
}

// ---- what a run reads (in the page): the Target, raw ---------------------------------------------------------
const READ = () => {
  const T = window.TEUI;
  const state = T.ComputationIntegration.getState();
  const id = state.getActiveModelId();
  const raw = (k) => state.getValueForModel(id, k);
  const num = (k) => {
    const v = raw(k);
    if (v === "Unavailable" || v === null || v === undefined || v === "") return null;
    const n = parseFloat(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  const iso = raw("cooling.iso52016");
  const heat = raw("heating.iso52016");
  return {
    project: T.StateManager.getValue("h_14"),
    city: raw("climate.location.city"),
    heating: {
      // S10 d_80: "ISO 52016-1" (the default since tranche D) makes TED the monthly ISO 52016-1 heating need
      method: raw("radiantGains.utilizationMethod"),
      ted_kWh: num("energy.ted.heating"),
      balance_kWh: num("energy.ted.balance"),
      // the monthly balance itself (heating.iso52016), whatever d_80 says: its losses and gains over the months
      // with a need, the year's utilisation, and the time constant the mass gives (h)
      iso:
        heat && typeof heat === "object"
          ? {
              need_kWh: heat.ted,
              losses_kWh: heat.losses,
              gains_kWh: heat.gains,
              utilisation: heat.utilisation,
              tau_h: heat.months && heat.months[0] ? heat.months[0].tau : null
            }
          : (heat ?? null),
      terms_kWh: {
        thermal_bridges: num("transmissionLoss.thermalBridgePenalty.heatLoss"),
        components: num("transmissionLoss.components.subtotalHeatLoss"),
        air_leakage: num("airTightness.heatLoss"),
        ventilation_net: num("ventilation.netHeatLoss"),
        usable_gains: num("radiantGains.usableGains")
      }
    },
    cooling: iso
      ? {
          sensible_kWh: iso.sensible,
          latent_kWh: iso.latent ? iso.latent.total : null,
          unmitigated_kWh: iso.unmitigated,
          cooling_days: iso.coolingDays,
          // the monthly ISO 52016-1 heating need the cooling balance splits the seasons by (f_C); the same
          // figure as heating.iso.need_kWh, and TED itself under d_80 = "ISO 52016-1"
          iso_heating_need_kWh: iso.months && iso.months.heating ? iso.months.heating.reduce((s, v) => s + v, 0) : null
        }
      : null,
    // what the result rests on, so the report can state it (S140outNotes)
    settings: {
      hdd18: num("climate.heating.degreedays"),
      heating_setpoint_C: num("climate.heating.setpoint"),
      cooling_setpoint_C: num("climate.cooling.setpoint"),
      days_cooling_s03: num("climate.coolingDays"),
      latent_method: raw("cooling.latentMethod"),
      thermal_bridge_percent: num("transmissionLoss.thermalBridgePenalty"),
      ventilation_Ls: num("ventilation.volumetricRate"),
      conditioned_area_m2: num("building.conditionedFloorArea"),
      // S05: the mass class the ISO time constant takes (CoolingISO52016 CM_PER_AREA)
      typology: raw("building.typologySelection"),
      internal_gains_kWh: num("internal.total.annual"),
      internal_gains_heating_kWh: num("internal.heatingGains"),
      solar_gains_heating_kWh: num("radiantGains.subtotal.heatingGain"),
      gains_utilisation: raw("radiantGains.utilizationFactor"),
      // S12 infiltration: natural ACH = ACH50 / N (MEASURED), so a fixed ACH enters as ACH × N
      airtightness_method: raw("airTightness.method"),
      ach50: num("airTightness.measuredAch50"),
      n_factor: num("airTightness.nFactor"),
      climate_zone: num("climate.zone")
    }
  };
};

// every field of the file against what the page holds after the import
const ECHO = ({ ids, target }) => {
  const SM = window.TEUI.StateManager;
  const same = (a, b) => {
    const x = String(a ?? "").trim();
    const y = String(b ?? "").trim();
    if (x === y) return true;
    const nx = Number(x.replace(/,/g, ""));
    const ny = Number(y.replace(/,/g, ""));
    return (
      x !== "" &&
      y !== "" &&
      Number.isFinite(nx) &&
      Number.isFinite(ny) &&
      Math.abs(nx - ny) <= 1e-9 * Math.max(1, Math.abs(nx))
    );
  };
  // the file's location as the page reads it: an old file's A140 site is its state and city now (ClimateTestSites.rename)
  const at = (id) => target[ids.indexOf(id)];
  const read = window.TEUI.ClimateTestSites?.rename({ d_19: at("d_19"), h_19: at("h_19") }) || {};
  const diffs = [];
  ids.forEach((id, i) => {
    if (i === 0 && !/^[a-z]+_\w+$/.test(id)) return;
    const t = SM.getValue(id);
    const file = id in read ? read[id] : target[i];
    if (!same(file, t)) diffs.push({ field: id, file, page: t ?? null });
  });
  return diffs;
};

// S03 to a test site, as a user picks it: the state, then the city its list now offers
const PLACE = ([state, city]) => {
  const pick = (id, value) => {
    const s = document.querySelector(`select[data-field-id="${id}"], [data-field-id="${id}"] select`);
    if (!s) throw new Error(`S03 has no ${id} select`);
    if (![...s.options].some((o) => o.value === value))
      throw new Error(`S03 ${id} offers no "${value}" (are the ASHRAE 140 test sites built?)`);
    s.value = value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  };
  if (city === null) return pick("d_19", state);
  pick("h_19", city);
};

async function runSite(browser, c, site, text) {
  const file = caseFile(text);
  const want = (f) => file.target[file.ids.indexOf(f)];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  // the page loads its default case 1.5 s after start (js/objective-boot.js): let it land first
  const defaultCase = page.waitForResponse((r) => /src\/template\/case-studies\/.+\.csv/.test(r.url()), {
    timeout: 60000
  });
  await page.goto(URL, { waitUntil: "load" });
  await page.waitForFunction(
    () => window.TEUI?.ComputationIntegration?.isInitialized?.() && window.TEUI?.FileHandler?.processImportedCSV,
    null,
    { timeout: 60000 }
  );
  await defaultCase;
  const settle = async (isOurs, what) => {
    let last = null;
    let same = 0;
    let snap = null;
    for (let i = 0; i < 200; i++) {
      await page.waitForTimeout(150);
      snap = await page.evaluate(READ);
      const key = JSON.stringify([
        snap.project,
        snap.city,
        snap.heating.balance_kWh,
        snap.cooling && snap.cooling.sensible_kWh
      ]);
      same = key === last ? same + 1 : 0;
      last = key;
      if (same >= 6 && isOurs(snap)) return snap;
    }
    throw new Error(
      `${c.id} ${what}: the figures never settled (the page shows "${snap && snap.project}", ${snap && snap.city})`
    );
  };
  const project = want("h_14");
  await settle(() => true, "start-up");
  await page.evaluate((csv) => window.TEUI.FileHandler.processImportedCSV(csv), text);
  await settle((s) => project === undefined || s.project === project, "import");
  const echo = await page.evaluate(ECHO, file);
  await page.evaluate(PLACE, [SITE[site][0], null]);
  await page.waitForTimeout(300);
  await page.evaluate(PLACE, SITE[site]);
  const snap = await settle((s) => s.city === SITE[site][1] && !!s.cooling, NAME[site]);
  await ctx.close();
  // what Class II fixes, checked rather than assumed: a case file that breaks one is named, never run quietly
  const st = snap.settings;
  const checks = [];
  if (st.latent_method !== "ASHRAE140")
    checks.push(`S13 i_122 is "${st.latent_method}", not ASHRAE 140 (§12.2.1.13: no latent)`);
  if (st.thermal_bridge_percent !== 0)
    checks.push(`thermal bridge penalty ${st.thermal_bridge_percent} %, not 0 (none beyond those specified)`);
  if (snap.cooling && snap.cooling.latent_kWh) checks.push(`latent ${snap.cooling.latent_kWh.toFixed(1)} kWh, not 0`);
  return {
    site: NAME[site],
    ...snap,
    checks,
    import: { fields_in_file: file.ids.length, fields_differing: echo },
    page_errors: errors
  };
}

(async () => {
  const git = (cmd) => {
    try {
      return execSync(`git ${cmd}`, {
        cwd: path.join(__dirname, "..", ".."),
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"]
      }).trim();
    } catch (e) {
      return null;
    }
  };
  const cases = CASES.filter((c) => !ONLY || new RegExp(ONLY).test(c.id));
  // the file a case runs on a site: its own for that site, else the case's
  const fileFor = (c, site) =>
    [`${c.id}@${site}.csv`, `${c.id}.csv`].map((f) => path.join(IN_DIR, f)).find((f) => fs.existsSync(f));
  const missing = cases.filter((c) => [c.heat, c.cool].some((s) => s && !fileFor(c, s))).map((c) => c.id);
  const runs = [];
  for (const c of cases) {
    if (missing.includes(c.id)) continue;
    const sites = [c.heat, c.cool].filter((s, i, a) => s && a.indexOf(s) === i);
    for (const site of sites) runs.push({ c, site });
  }
  const browser = await webkit.launch();
  const done = {};
  const queue = [...runs];
  await Promise.all(
    Array.from({ length: Math.max(1, JOBS) }, async () => {
      while (queue.length) {
        const { c, site } = queue.shift();
        const file = fileFor(c, site);
        const text = fs.readFileSync(file, "utf8");
        let r;
        try {
          r = await runSite(browser, c, site, text);
        } catch (e) {
          r = { site: NAME[site], failed: String(e && e.message ? e.message : e) };
        }
        r.case_file = path.basename(file);
        r.sha256 = crypto.createHash("sha256").update(text).digest("hex");
        (done[c.id] = done[c.id] || {})[site] = r;
        console.log(
          r.failed
            ? `${c.id} @ ${site}: FAILED ${r.failed}`
            : `${c.id} @ ${site}: TED ${r.heating.ted_kWh} kWh (balance ${r.heating.balance_kWh})` +
                ` · cooling ${r.cooling.sensible_kWh.toFixed(1)} kWh sensible, ${r.cooling.latent_kWh} latent` +
                ` · ${r.import.fields_differing.length} field(s) differ` +
                (r.checks.length ? ` · ${r.checks.length} CHECK(S): ${r.checks.join("; ")}` : "") +
                (r.page_errors.length ? ` · ${r.page_errors.length} page error(s)` : "")
        );
      }
    })
  );
  const version = browser.version();
  await browser.close();

  // one line per result, heating then cooling, in the case list's order
  const mbtu = (kWh) => (typeof kWh === "number" ? +(kWh / KWH_PER_MBTU).toFixed(3) : null);
  const results = [];
  for (const kind of ["heating", "cooling"]) {
    for (const c of cases) {
      const site = kind === "heating" ? c.heat : c.cool;
      if (!site) continue;
      const r = done[c.id] && done[c.id][site];
      const kWh = !r || r.failed ? null : kind === "heating" ? r.heating.ted_kWh : r.cooling.sensible_kWh;
      results.push({
        case: c.id,
        result: kind,
        site: NAME[site],
        kWh: kWh === null ? null : +kWh.toFixed(2),
        MBtu: mbtu(kWh),
        note: missing.includes(c.id) ? "no case file" : r && r.failed ? r.failed : r.checks.join("; ")
      });
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const meta = {
    what: `ANSI/ASHRAE Standard 140-2023 Section 12 (Class II): a run of the case files on ${OBJECTIVE_NAME}`,
    run_at: new Date().toISOString(),
    software: `${OBJECTIVE_NAME} (objectivepro.html)`,
    repository: git("config --get remote.origin.url"),
    commit: git("rev-parse HEAD"),
    branch: git("rev-parse --abbrev-ref HEAD"),
    tag: git("describe --tags --exact-match"),
    working_tree_changes: (git("status --porcelain --untracked-files=no") || "").split("\n").filter(Boolean),
    page: URL,
    browser: `WebKit ${version} (Playwright)`,
    case_inputs: path.resolve(IN_DIR),
    cases_missing: missing,
    kWh_per_MBtu: KWH_PER_MBTU
  };
  fs.writeFileSync(
    path.join(OUT_DIR, "ashrae140-results.json"),
    JSON.stringify({ meta, results, runs: done }, null, 2) + "\n"
  );
  const head = ["case", "result", "site", "kWh", "MBtu", "note"];
  fs.writeFileSync(
    path.join(OUT_DIR, "ashrae140-results.csv"),
    [head.join(","), ...results.map((r) => head.map((h) => quote(r[h] ?? "")).join(","))].join("\n") + "\n"
  );
  const failed = Object.values(done)
    .flatMap((d) => Object.values(d))
    .filter((r) => r.failed).length;
  console.log(
    `${results.filter((r) => r.MBtu !== null).length} of ${results.length} results` +
      (missing.length ? `; no case file for ${missing.join(", ")}` : "") +
      (failed ? `; ${failed} run(s) FAILED` : "") +
      ` -> ${path.join(OUT_DIR, "ashrae140-results.csv")}`
  );
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
