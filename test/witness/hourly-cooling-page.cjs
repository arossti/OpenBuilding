// O5-V9 tranche T3: the node `cooling.hourly` (src/sections/nodes/CoolingNodes.js), in the page (WebKit), against a
// served OB:
//   node test/witness/hourly-cooling-page.cjs [page URL, default http://localhost:8831/objectivepro.html]
// The engine's own checks are hourly-cooling.cjs (node, no browser). Here, on the default case and on a case study
// with seasonal shading (01):
//  1. null under Static and under Monthly, in both models;
//  2. under Hourly, each model's node equals HourlyBalance.coolingYear run here on that model's own building
//     (its thermostat, heat delivery, partitions, the heating year's months), figure for figure; the Target's and
//     the Reference's differ, each its own;
//  3. its shape is the monthly year's where the page reads it: the latent load is CoolingISO52016.latentLoad on the
//     hourly f_C; the rows are the monthly rows x one scale (ruling 3) and sum to the unmitigated need; mitigated =
//     unmitigated - recovered - free cooling; the free cooling potential is the monthly year's;
//  4. ruling 1: with a cooling system no window opens whatever S10's Venting says; "No Cooling" on the Target vents
//     as d_80b says (On: some heat leaves by the windows; Off: none), and the Reference's year does not move;
//  5. ruling 4: on case 01 (summer % 100 / 90 against winter 0) the node is the year with the summer % all year;
//  6. a value the year cannot use is named: the Target's d_80b as words, on a model with no cooling system; S14's
//     d_129 and m_129 then read Unavailable (T4), and the year's need again once it is mended.
//  7. S03's Capacitance (h_21, i_21; Andy 2026-12-17, "yes to the capacitance grey"): under Hourly both are greyed
//     with the reason on the cell, a change is kept and moves neither the year nor its rows; under Monthly it is
//     live and read, and the split Hourly takes is the monthly year's at the whole credit.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
const CASE_01 = path.join(__dirname, "../../src/template/case-studies/01-assembly-obc-sb10.csv");
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

// Both models' nodes, and for each an independent cooling year on its own building.
const READ = () => {
  const T = window.TEUI;
  const state = T.ComputationIntegration.getState();
  const models = state.getAllModels();
  const out = {};
  for (const kind of ["target", "reference"]) {
    const model = models.find((x) => x.modelType === kind);
    if (!model) continue;
    const g = (k) => state.getValueForModel(model.id, k);
    const node = g("cooling.hourly");
    const monthly = g("cooling.iso52016");
    const heating = g("heating.hourly");
    const r = {
      method: g("radiantGains.utilizationMethod"),
      system: g("mechanical.cooling.systemType"),
      d80b: g("radiantGains.hourly.venting"),
      node: node === undefined ? "undefined" : node,
      heatingTed: heating && typeof heating === "object" ? heating.ted : heating,
      monthly: monthly
        ? {
            sensible: monthly.sensible,
            rowsSensible: monthly.rowsSensible,
            freeCoolingPotential: monthly.freeCoolingPotential
          }
        : null
    };
    if (node && typeof node === "object" && monthly && monthly.b && heating && typeof heating === "object") {
      const b = monthly.b;
      const CS = T.ClimateStation;
      const sid = g("climate.station");
      const station = CS.request(sid);
      const solar = T.SolarISO52010.totals(CS.requestSolar(sid));
      const pr = T.Partitions.read(g("building.partitionRatio"));
      const opts = (venting) => ({
        control: { Operative: "operative", Air: "air" }[g("climate.thermostat.control")],
        heatingConvective: T.HeatDelivery.airShare(g("mechanical.heating.delivery")),
        partitionArea: T.Partitions.surface(pr.ratio, b.floorArea),
        wIn: monthly.wIn,
        heatingMonths: heating.months.map((m) => m.heat),
        venting
      });
      const pick = (c) => ({
        sensible: c.sensible,
        recovered: c.recovered,
        freeCooling: c.freeCooling,
        mitigatedSensible: c.mitigatedSensible,
        coolingDays: c.coolingDays,
        fC: c.fC,
        vented: c.runs.both.vented
      });
      const own = T.HourlyBalance.coolingYear(b, station, solar, opts(node.venting));
      r.own = pick(own);
      r.latent = T.CoolingISO52016.latentLoad(b, station.months, monthly.wIn, own.fC);
      // ruling 4, said another way: the summer % written into the winter column of every row with no geometry
      const summer = {
        ...b,
        glazing: b.glazing.map((x) => (x.shade ? x : { ...x, winterShading: x.summerShading }))
      };
      r.summerAllYear = pick(T.HourlyBalance.coolingYear(summer, station, solar, opts(node.venting)));
      r.seasonalRows = b.glazing.filter(
        (x) => x.A > 0 && !x.shade && (x.summerShading || 0) !== (x.winterShading || 0)
      ).length;
      r.wIn = monthly.wIn;
    }
    out[kind] = r;
  }
  return out;
};

async function open(b) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  const warnings = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  const def = p.waitForResponse((r) => /src\/template\/case-studies\/.+\.csv/.test(r.url()), { timeout: 60000 });
  await p.goto(URL_, { waitUntil: "load" });
  await p.waitForFunction(
    () => window.TEUI?.ComputationIntegration?.isInitialized?.() && window.TEUI?.HourlyBalance?.coolingYear,
    null,
    { timeout: 60000 }
  );
  await def;
  return { p, errors, warnings };
}

// until both models read the same twice running, and `ok` holds
async function settle(p, ok = () => true, what = "") {
  let last = null;
  let same = 0;
  let snap = null;
  for (let i = 0; i < 240; i++) {
    await p.waitForTimeout(250);
    snap = await p.evaluate(READ);
    const key = JSON.stringify(snap);
    same = key === last ? same + 1 : 0;
    last = key;
    if (same >= 4 && ok(snap)) return snap;
  }
  throw new Error(`never settled${what ? ` (${what})` : ""}: ${JSON.stringify(snap).slice(0, 400)}`);
}

const near = (a, c, tol = 1e-9) => Math.abs(a - c) <= tol * Math.max(1, Math.abs(a), Math.abs(c));
const k0 = (x) => (typeof x === "number" ? x.toFixed(0) : String(x));
const isYear = (m) => m && m.node && typeof m.node === "object";

// the node against the independent year: its sensible figures, f_C, the days; the latent; the rows
function sameYear(m) {
  const n = m.node;
  const o = m.own;
  return (
    n.sensible === o.sensible &&
    n.recovered === o.recovered &&
    n.freeCooling === o.freeCooling &&
    n.coolingDays === o.coolingDays &&
    n.months.fC.every((f, i) => f === o.fC[i]) &&
    near(n.mitigated - n.latent.total, o.mitigatedSensible)
  );
}
function sameShape(m) {
  const n = m.node;
  const scale = m.monthly.sensible > 0 ? n.sensible / m.monthly.sensible : 0;
  const rowsScaled = Object.entries(m.monthly.rowsSensible).every(([k, v]) => near(n.rowsSensible[k], v * scale));
  const sum = Object.values(n.rows).reduce((s, v) => s + v, 0);
  return {
    latent: ["vent", "leak", "people", "total"].every((k) => near(n.latent[k], m.latent[k])),
    rowsScaled: rowsScaled && Object.keys(n.rowsSensible).length === Object.keys(m.monthly.rowsSensible).length,
    rowsSum: near(sum, n.unmitigated, 1e-9) && near(n.unmitigated, n.sensible + n.latent.total),
    mitigated: near(n.mitigated, n.unmitigated - n.recovered - n.freeCooling),
    potential: n.freeCoolingPotential === m.monthly.freeCoolingPotential,
    scale
  };
}

(async () => {
  const b = await webkit.launch();
  const { p, errors, warnings } = await open(b);
  const set = (k, v) => p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  const menu = (e) => p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);
  const toggle = () => p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
  // the Engine menu sets the model on screen: the Reference's, then the Target's
  const engine = async (e) => {
    await toggle();
    await menu(e);
    await settle(p);
    await toggle();
    await menu(e);
  };
  const hourlyBoth = (s) => isYear(s.target) && isYear(s.reference);

  // 1. Static (the default case as it opens), then Monthly
  const start = await settle(p, (s) => s.target && s.reference && s.target.monthly !== null, "start");
  check(
    start.target.node === null && start.reference.node === null,
    `Static (${start.target.method}): cooling.hourly is null in both models`
  );
  await engine("Monthly");
  const monthly = await settle(
    p,
    (s) => s.target.method === "ISO 52016-1" && s.reference.method === "ISO 52016-1",
    "monthly"
  );
  check(monthly.target.node === null && monthly.reference.node === null, "Monthly: null in both models");

  // 2, 3. Hourly
  await engine("Hourly");
  const h = await settle(p, hourlyBoth, "hourly");
  for (const kind of ["target", "reference"]) {
    const m = h[kind];
    check(
      sameYear(m),
      `Hourly, ${kind}: the node is coolingYear on its own building (sensible ${k0(m.node.sensible)}, recovered ${k0(m.node.recovered)}, ${k0(m.node.coolingDays)} cooling days)`
    );
    const sh = sameShape(m);
    check(sh.latent, `${kind}: the latent load is latentLoad on the hourly f_C (${k0(m.node.latent.total)} kWh)`);
    check(
      sh.rowsScaled && sh.rowsSum,
      `${kind}: the rows are the monthly rows x ${sh.scale.toFixed(4)} and sum to the unmitigated need (${k0(m.node.unmitigated)} kWh)`
    );
    check(sh.mitigated, `${kind}: mitigated ${k0(m.node.mitigated)} = unmitigated - recovered - free cooling`);
    check(sh.potential, `${kind}: the free cooling potential is the monthly year's`);
  }
  check(
    h.target.node.sensible !== h.reference.node.sensible,
    `the Target's year and the Reference's differ, each its own (${k0(h.target.node.sensible)}, ${k0(h.reference.node.sensible)} kWh)`
  );

  // 4. ruling 1
  check(
    h.target.system !== "No Cooling" && h.target.node.venting === false && h.target.node.vented === 0,
    `${h.target.system}: no window opens (S10's Venting says ${h.target.d80b})`
  );
  await set("d_80b", "Off");
  const off = await settle(p, hourlyBoth, "venting off, cooled");
  check(
    off.target.node.sensible === h.target.node.sensible && off.target.node.venting === false,
    "with a cooling system S10's Venting Off leaves the cooling year where it was"
  );
  await set("d_116", "No Cooling");
  const noneOff = await settle(p, (s) => hourlyBoth(s) && s.target.system === "No Cooling", "no cooling, venting off");
  check(
    noneOff.target.node.venting === false && noneOff.target.node.vented === 0 && sameYear(noneOff.target),
    `No Cooling, Venting Off: no window opens (${k0(noneOff.target.node.sensible)} kWh still needed)`
  );
  await set("d_80b", "On");
  const noneOn = await settle(p, (s) => hourlyBoth(s) && s.target.node.venting === true, "no cooling, venting on");
  check(
    noneOn.target.node.vented > 0 &&
      noneOn.target.node.mitigated < noneOff.target.node.mitigated &&
      sameYear(noneOn.target),
    `No Cooling, Venting On: ${k0(noneOn.target.node.vented)} kWh leaves by the windows, ${k0(noneOn.target.node.sensible)} kWh still needed`
  );
  check(
    noneOn.reference.node.sensible === h.reference.node.sensible && noneOn.reference.system === h.reference.system,
    "the Reference's year does not move with the Target's cooling system"
  );

  // 6. a value the year cannot use
  const warned = warnings.length;
  await set("d_80b", "ajar");
  const bad = await settle(p, (s) => s.target.node === "Unavailable", "d_80b as words");
  check(
    bad.target.node === "Unavailable" && warnings.slice(warned).some((w) => /d_80b/.test(w) && w.includes('"ajar"')),
    `No Cooling with d_80b "ajar": Unavailable, the field named in the console`
  );
  check(isYear(bad.reference), "the Reference keeps its year");
  // T4: the page's cooling totals say so too, never the rows' quiet 0
  const shown = await p.evaluate(() => ({
    d129: window.TEUI.StateManager.getValue("d_129"),
    m129: window.TEUI.StateManager.getValue("m_129"),
    ref: window.TEUI.StateManager.getValue("ref_d_129")
  }));
  check(
    shown.d129 === "Unavailable" && shown.m129 === "Unavailable" && shown.ref !== "Unavailable",
    `S14's d_129 and m_129 read Unavailable with it (${shown.d129}, ${shown.m129}); the Reference's d_129 stands (${shown.ref})`
  );
  await set("d_80b", "On");
  const mended = await settle(p, hourlyBoth, "d_80b mended");
  const after = await p.evaluate(() => window.TEUI.StateManager.getValue("d_129"));
  check(
    Math.abs(parseFloat(String(after).replace(/,/g, "")) - mended.target.node.unmitigated) < 0.01,
    `d_80b On again: d_129 is the year's unmitigated need (${after})`
  );
  check(errors.length === 0, `no page error (${errors.slice(0, 2).join(" | ")})`);
  await p.context().close();

  // 5. ruling 4, on case 01: summer % 100 / 90 against winter 0
  const two = await open(b);
  await settle(two.p, (s) => s.target && s.target.monthly !== null, "start 2");
  await two.p.evaluate(
    (csv) => window.TEUI.FileHandler.processImportedCSV(csv, { replaceNotes: true }),
    fs.readFileSync(CASE_01, "utf8")
  );
  await settle(two.p, (s) => s.target && s.target.monthly !== null, "case 01");
  await two.p.evaluate(() => document.querySelector('#op-engine-menu [data-engine="Hourly"]').click());
  const c1 = await settle(two.p, (s) => isYear(s.target), "case 01 hourly");
  const t = c1.target;
  check(
    t.seasonalRows > 0 &&
      t.node.sensible === t.summerAllYear.sensible &&
      near(t.node.mitigated - t.node.latent.total, t.summerAllYear.mitigatedSensible) &&
      sameYear(t),
    `case 01 (${t.seasonalRows} rows whose summer and winter % differ): the node is the year with the summer % all year (sensible ${k0(t.node.sensible)}, mitigated ${k0(t.node.mitigated - t.node.latent.total)} kWh)`
  );
  // 7. S03's Capacitance (h_21, i_21) is the monthly cooling's: under Hourly greyed, kept, and it moves nothing
  const greys = () =>
    two.p.evaluate(() =>
      ["h_21", "i_21"].map((id) => {
        const cell = document.querySelector(`td[data-field-id="${id}"]`);
        return { id, greyed: cell.classList.contains("disabled-input"), why: cell.title };
      })
    );
  const set2 = (k, v) => two.p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  const grey = await greys();
  check(
    grey.every((g) => g.greyed && /Hourly engine/.test(g.why)),
    `case 01 under Hourly: h_21 and i_21 are greyed, the reason on the cell`
  );
  const nRows = Object.keys(t.node.rows).length;
  await set2("h_21", "Static");
  const st = await settle(two.p, (s) => isYear(s.target), "h_21 Static under Hourly");
  const kept = await two.p.evaluate(() => window.TEUI.StateManager.getValue("h_21"));
  check(
    kept === "Static" &&
      st.target.node.sensible === t.node.sensible &&
      st.target.monthly.sensible === t.monthly.sensible &&
      JSON.stringify(st.target.node.rows) === JSON.stringify(t.node.rows),
    `h_21 Static under Hourly: kept, and the year, the monthly split and the ${nRows} rows stand to the last figure`
  );
  await two.p.evaluate(() => document.querySelector('#op-engine-menu [data-engine="Monthly"]').click());
  const mo = await settle(
    two.p,
    (s) => s.target.method === "ISO 52016-1" && s.target.monthly !== null,
    "case 01 monthly"
  );
  const greyMo = await greys();
  check(
    !greyMo[0].greyed && greyMo[1].greyed && greyMo.every((g) => g.why === ""),
    "under Monthly h_21 is live, and at Static its i_21 is greyed as before"
  );
  await set2("h_21", "Capacitance");
  const cap = await settle(two.p, (s) => s.target.monthly !== null, "h_21 Capacitance under Monthly");
  check(
    cap.target.monthly.sensible < mo.target.monthly.sensible && !(await greys())[1].greyed,
    `under Monthly it is read: the cooling ${k0(mo.target.monthly.sensible)} kWh at Static, ${k0(cap.target.monthly.sensible)} at Capacitance`
  );
  check(
    cap.target.monthly.sensible === t.monthly.sensible,
    "the split Hourly takes is the monthly year's at the whole credit"
  );
  check(two.errors.length === 0, `no page error on case 01 (${two.errors.slice(0, 2).join(" | ")})`);

  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
