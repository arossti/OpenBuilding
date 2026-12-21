// O4-VENTING Phase 3a: the hourly heating balance (src/core/HourlyBalance.js, ISO 52016-1 hourly) measured on the
// case studies, in the page, with no change to src/ and no value moved for anyone using it:
//
//   node test/witness/hourly-phase3.cjs [--url <page>] [--only <regex on file name>] [--json <out file>] [--jobs <n>]
//                                       [--glass "South=0.48,West=0.37"] [--internal <kWh/yr>]   (sensitivities: below)
//   node test/witness/hourly-phase3.cjs --cases <140 cases dir> --json <out file, outside this repo> [...]   (Phase 3b)
//
// Per case, a fresh browser context: the page loads, HourlyISO52016.js and HourlyBalance.js are added with
// addScriptTag (no page loads them yet), and TEUI.CoolingISO52016.annual is wrapped so the year it returns carries
// its building `b` (`__b`). The case CSV is opened as the page's own Open does. Then, per model (Target, Reference):
//   - today: d_80, TED d_127, the monthly ISO 52016-1 need (heating.iso52016.ted), S05's typology;
//   - hourly, on the case's station (its .bin and .sol): HourlyBalance.year(b) venting off, venting on, and venting
//     on with no ventilation (d_128's twin); TED, vented, hours above the venting limit;
//   - effective utilisation (goal 4), hourly: a second year with no internal gains and no sun through the glass
//     (internal gains 0 by schedule, month and year, every glazing A 0; the sun on opaque elements stays, in both runs). Over the months the run
//     with gains needs heat: usable = heat(no gains) - heat; gains = internal + solar through the glass;
//     utilisation = sum(usable) / sum(gains).
// The bill ratio under each heating method, for the Target (h_10 / k_10): the Monthly engine (the Engine menu) sets
// S10 d_80 to "ISO 52016-1", so TED takes heating.iso52016.ted (EnergyNodes isoHeating), and the wrap replaces that
// need (and tedEnvelope) with the hourly year's, off then on; TEUI.Calculator.calculateAll() carries it through the
// page's own wiring to h_10. The
// monthly ISO run is the wrap passing through. Nothing else in heating.iso52016 changes (its utilisation, months).
// 09 and 10 have no bill ratio (their TEUI nets out renewables, O4-140 §0).
//
// Phase 3b, --cases <dir>: the 21 ASHRAE 140 Class II heating cases instead (the operator's private kit, O4-140 Q8:
// the files and the figures stay private, so --json must name a file outside this repo). Each case's <id>@CO.csv
// (else <id>.csv) is opened as above, S03 is moved to Colorado Springs (CO, as ashrae140.cjs places it;
// src/core/ClimateTestSites.js, on main since 2026-12-15), and the hourly year is run for the Target, venting OFF (Class II
// heating: no window opening, §12.2.1.14). No bill ratio, no recalculation through d_80.
// --cooling with --cases: the 17 Class II COOLING cases instead (§12.2.1.1: the L cases cool on Las Vegas, <id>@LV.csv;
// the P cases on Colorado Springs, <id>@CO.csv), each the Target's hourly cooling year as 140 runs it (§12.2.1.14:
// heating OFF, no venting), cooled to S03's cooling set point (h_24) on the operative temperature (V14; 140's
// thermostat senses the air), beside the monthly ISO sensible need (cooling.iso52016's, as ashrae140.cjs reads it).
const { webkit } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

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
// --glass "South=0.48,West=0.37,East=0.35,North=0.37": a sensitivity, not a method: every glazing row's SHGC on that
// facing is multiplied by its factor before the ISO balances see it (the monthly and the hourly; S10's own rows and the
// degree-day path are untouched). Used to set PHPP's solar reduction factors beside O4's (O4-140 §0, Phase 3a). "*=0.81"
// takes every facing not named.
// --internal <kWh/yr>: the ISO balances' internal gains replaced by this figure, flat all year (a sensitivity, as
// --glass: PHPP's internal heat gains beside S09's).
// --internal-wm2 <W/m²>: the same, per case: this many W/m² of the conditioned floor area (h_15), all year
// (PHPP's residential 2.4 W/m² across every case study, O4-140 Q23 (b)). Not with --internal.
// --set "f_76=0.443,radiantGains.row77.shgc=0.437": the case file's Target values replaced before it is opened, as if
// the file said so (a sensitivity on an input; ids as the file's header names them, cell or node form).
const SET = (opt("set", "") || "")
  .split(",")
  .filter(Boolean)
  .map((kv) => kv.split("="))
  .map(([k, v]) => [k.trim(), v.trim()]);
const INTERNAL_ARG = opt("internal", null);
const INTERNAL = INTERNAL_ARG === null ? null : parseFloat(INTERNAL_ARG);
const INTERNAL_WM2_ARG = opt("internal-wm2", null);
const INTERNAL_WM2 = INTERNAL_WM2_ARG === null ? null : parseFloat(INTERNAL_WM2_ARG);
if (INTERNAL !== null && INTERNAL_WM2 !== null) throw new Error("--internal and --internal-wm2: one or the other");
// --reveal <m> --window <W>x<H>: a sensitivity on the hourly balance only: every window row on a vertical compass
// facing takes a reveal of this depth (WindowShading.js), on glass of W x H m where the row states no glass of its
// own (a row with an overhang keeps its own W x H and overhang, and gains the reveal). Doors and rows on
// "Average", "Skylight" or "Garage" take none (said per case). The monthly balances and S10 are untouched.
const REVEAL_ARG = opt("reveal", null);
const REVEAL = REVEAL_ARG === null ? null : parseFloat(REVEAL_ARG);
const WINDOW_ARG = opt("window", null);
const WINDOW = WINDOW_ARG ? WINDOW_ARG.split("x").map(parseFloat) : null;
if (REVEAL !== null && !(REVEAL >= 0)) throw new Error(`--reveal ${REVEAL_ARG}: a depth in m`);
if (REVEAL !== null && !(WINDOW && WINDOW[0] > 0 && WINDOW[1] > 0))
  throw new Error("--reveal needs --window <W>x<H> (m)");
const GLASS = Object.fromEntries(
  (opt("glass", "") || "")
    .split(",")
    .filter(Boolean)
    .map((kv) => kv.split("="))
    .map(([k, v]) => [k.trim(), parseFloat(v)])
);
const ROOT = path.join(__dirname, "..", "..");
const CASES_DIR = path.join(ROOT, "src/template/case-studies");
const KWH_PER_MBTU = 293.07107;
const NO_BILL_RATIO = /^(09|10)-/;
const CASES_140 = opt("cases", null);
const COOLING_140 = args.includes("--cooling");
// --control air | operative: the hourly thermostat. The 140 runs (--cases) hold the AIR temperature by default, as
// ASHRAE 140 §12.2.1.13 specifies ("The thermostat senses only the air temperature"; Andy 2026-12-13: "yes use air
// control for 140 runs"); the case studies keep O4's operative control (V14).
const CONTROL = opt("control", CASES_140 ? "air" : "operative");
if (!["air", "operative"].includes(CONTROL)) throw new Error(`--control ${CONTROL}: air | operative`);
// The share of the heating that goes to the room air (HourlyBalance's opts.heatingConvective, ISO 52016-1's f_H_c)
// and the interior partitions' surface facing the room, both faces (opts.partitionArea), are each model's own, as
// its file states them and the page reads them: S13 M.1.7 Heat Delivery (d_113b) and S05 E.3.8 Partitions +
// Demising (d_42b, a ratio to the floor), since 2026-12-17. A case study that states neither runs on the page's
// defaults (Radiant Slab's 0.5, no partitions), as before. A 140 case file (--cases) must state both: §12.2.1.13
// states a "100% convective air system" (Forced Air) and Table 12-3 1,024 ft2 of interior walls, one side, whose
// mass §12.2.1.6 says shall be modelled; a file with neither column would run on the page's defaults, which are not
// the tests', so it is refused by name. From 2026-12-16 to 12-17 the 140 runs forced 1 and 190.26 m2 here.
// --heating-convective <0..1> and --partitions <m2, both faces> replace what the file states, in both models (a
// sensitivity, as --glass).
// Before 2026-12-16 the 140 runs had neither (0.5, no partitions): every heating case read above the reference
// programs' mean (+10.1 % on average); with both, -0.8 % (O4-140 §0).
const numOpt = (name, fallback, lo, hi) => {
  const raw = opt(name, null);
  if (raw === null) return fallback;
  const v = Number(raw);
  if (!(Number.isFinite(v) && v >= lo && v <= hi)) throw new Error(`--${name} ${raw}: a number from ${lo} to ${hi}`);
  return v;
};
const HEATING_CONVECTIVE = numOpt("heating-convective", undefined, 0, 1);
const PARTITIONS = numOpt("partitions", undefined, 0, 1e6);
// what a 140 case file must state unless the flag replaces it: [the flag's value, the field, what it is]
const STATED_140 = [
  [
    HEATING_CONVECTIVE,
    "d_113b",
    "S13 M.1.7 Heat Delivery (the tests state Forced Air, §12.2.1.13): --heating-convective 1 replaces it"
  ],
  [
    PARTITIONS,
    "d_42b",
    "S05 E.3.8 Partitions + Demising (the tests' interior walls, §12.2.1.6): --partitions <m2> replaces it"
  ]
];
// the year's options, as HourlyBalance.year takes them (a share or an area not given is the model's own: HOURLY)
const YEAR_OPTS = {
  control: CONTROL,
  ...(HEATING_CONVECTIVE === undefined ? {} : { heatingConvective: HEATING_CONVECTIVE }),
  ...(PARTITIONS === undefined ? {} : { partitionArea: PARTITIONS })
};
if (COOLING_140) args.splice(args.indexOf("--cooling"), 1);
if (COOLING_140 && !CASES_140) throw new Error("--cooling needs --cases <140 cases dir>");
// A window whose U is above ISO's films (the 140 cases' single panes) keeps its stated U in HourlyBalance itself
// (O4-140 Q25, built 2026-12-11; the flag --films-yield that measured it is retired): each is named in filmsYield.
// Class II heating cases (§12.2.2-12.2.3), all heated on Colorado Springs (§12.2.1.1)
const HEATING_140 = [
  "L100A",
  "L110A",
  "L120A",
  "L130A",
  "L140A",
  "L150A",
  "L155A",
  "L160A",
  "L165A",
  "L170A",
  "L200A",
  "L202A",
  "L302A",
  "L304A",
  "L322A",
  "L324A",
  "P100A",
  "P105A",
  "P110A",
  "P140A",
  "P150A"
];
const CO_140 = ["CO", "Colorado Springs"];
const LV_140 = ["NV", "Las Vegas"];
// Class II cooling cases (§12.2.2-12.2.3) and their site (§12.2.1.1)
const COOLING_140_CASES = [
  ...["L100A", "L110A", "L120A", "L130A", "L140A", "L150A", "L155A", "L160A", "L165A", "L170A", "L200A", "L202A"].map(
    (id) => `${id}@LV.csv`
  ),
  ...["P100A", "P105A", "P110A", "P140A", "P150A"].map((id) => `${id}@CO.csv`)
];
const SITE_140 = (file) => (/@LV\.csv$/.test(file) ? LV_140 : CO_140);
if (CASES_140) {
  if (!JSON_OUT) throw new Error("--cases needs --json <file outside this repo> (the 140 figures are private)");
  const rel = path.relative(ROOT, path.resolve(JSON_OUT));
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) throw new Error(`--json ${JSON_OUT}: inside this repo`);
}
const DIR = CASES_140 ? path.resolve(CASES_140) : CASES_DIR;

const cases = COOLING_140
  ? COOLING_140_CASES.filter((f) => !ONLY || new RegExp(ONLY).test(f))
  : CASES_140
    ? HEATING_140.filter((id) => !ONLY || new RegExp(ONLY).test(id)).map(
        (id) => [`${id}@CO.csv`, `${id}.csv`].find((f) => fs.existsSync(path.join(DIR, f))) || `${id}@CO.csv`
      )
    : fs
        .readdirSync(CASES_DIR)
        .filter((f) => f.endsWith(".csv") && (!ONLY || new RegExp(ONLY).test(f)))
        .sort();

// ---- in the page ---------------------------------------------------------------------------------------------
// The wrap: pass (the monthly year, carrying b), or "off" / "on" (the heating need replaced by the hourly year's).
const WRAP = ([glass, internal, internalWm2, reveal, win, yo]) => {
  const T = window.TEUI;
  const ISO = T.CoolingISO52016;
  const f = ISO.annual;
  window.__P3 = { mode: "pass", station: null, solar: null, calls: 0, own: {} };
  ISO.annual = function (b0, ...rest) {
    const b = Object.keys(glass).length
      ? { ...b0, glazing: b0.glazing.map((g) => ({ ...g, shgc: g.shgc * (glass[g.orientation] ?? glass["*"] ?? 1) })) }
      : { ...b0 };
    if (reveal !== null) {
      const COMPASS = ["North", "NorthEast", "East", "SouthEast", "South", "SouthWest", "West", "NorthWest"];
      b.glazing = b.glazing.map((g) =>
        g.A > 0 && !/^glazing73/.test(g.key) && COMPASS.includes(g.orientation)
          ? { ...g, shade: { ...(g.shade || { W: win[0], H: win[1] }), reveal } }
          : g
      );
      b.revealSkipped = b.glazing
        .filter((g) => g.A > 0 && !/^glazing73/.test(g.key) && !g.shade)
        .map((g) => g.orientation);
    }
    b.internalKWhS09 = b0.internalKWh;
    if (internal !== null) b.internalKWh = internal;
    if (internalWm2 !== null) b.internalKWh = (internalWm2 * b.floorArea * 8760) / 1000;
    const y = f.apply(this, [b, ...rest]);
    const P = window.__P3;
    P.calls++;
    y.__b = b;
    if (P.mode !== "pass" && P.solar && y.heating && !y.heating.unavailable) {
      const venting = P.mode === "on";
      const H = T.HourlyBalance;
      // --control: the bill columns carry the same thermostat as the printed years (before 2026-12-14 they ran
      // operative whatever --control said); and the Target's own heat delivery and partitions (P.own, set from
      // HOURLY's Target before the bill columns are run): the bill ratio is the Target's (h_10 / k_10)
      const full = H.year(b, P.station, P.solar, { venting, ...yo, ...P.own });
      const env = H.year(b, P.station, P.solar, { venting, ventilation: false, ...yo, ...P.own });
      y.heating = { ...y.heating, ted: full.ted, tedEnvelope: env.ted, __hourly: P.mode };
    }
    return y;
  };
};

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
  const model = (m) => {
    const iso = state.getValueForModel(ID[m], "heating.iso52016");
    return {
      method: state.getValueForModel(ID[m], "radiantGains.utilizationMethod"),
      ted: num(m, "energy.ted.heating"),
      tedEnvelope: num(m, "energy.ted.envelope"),
      isoMonthlyTed: iso && typeof iso === "object" ? iso.ted : null,
      isoMonthlyCooling: (() => {
        const c = state.getValueForModel(ID[m], "cooling.iso52016");
        return c && typeof c === "object" && Number.isFinite(c.sensible) ? c.sensible : null;
      })(),
      isoMonthlyUtilisation: iso && typeof iso === "object" ? iso.utilisation : null,
      // the monthly balance's own terms, kWh: losses, gains (glazing, internal, opaque sun less sky) and need
      isoMonths:
        iso && typeof iso === "object" && iso.months
          ? iso.months.map((x) => ({ qht: x.qht, qgn: x.qgn, need: x.need, gain: x.gain, sky: x.sky }))
          : null,
      hourlyMode: iso && typeof iso === "object" ? iso.__hourly || null : null,
      typology: state.getValueForModel(ID[m], "building.typologySelection"),
      // today's degree-day form, TED = TEL - eta x e_80: the losses i_97 + i_98 + i_103 + m_121 and S10's
      // heating-season gains e_80, so any TED can be read back as the NRC factor that would give it
      tel:
        num(m, "transmissionLoss.thermalBridgePenalty.heatLoss") +
        num(m, "transmissionLoss.components.subtotalHeatLoss") +
        num(m, "airTightness.heatLoss") +
        num(m, "ventilation.netHeatLoss"),
      e80: num(m, "radiantGains.totalGains"),
      e80Solar: num(m, "radiantGains.subtotal.heatingGain"),
      e80Internal: num(m, "internal.heatingGains"),
      coolingDays: num(m, "climate.coolingDays"),
      // S09's internal gains as the ISO balances take them (CoolingNodes' internalKWh), by part, kWh/yr
      internalParts: {
        plug: num(m, "energy.plugLoads.subtotal"),
        occupantsSensible: num(m, "internal.occupants.sensibleAnnual"),
        dhwLosses: num(m, "waterHeating.systemLosses")
      },
      occupants: num(m, "occupancy.occupants"),
      occupiedHours: num(m, "occupancy.occupiedHours"),
      // S03: the heating set point h_23 and the cooling set point h_24, the venting limit (V5)
      heatingSetpoint: num(m, "climate.heating.setpoint"),
      ventingLimit: num(m, "climate.cooling.setpoint"),
      teui: num(m, "keyValues.target.teui")
    };
  };
  return {
    project: T.StateManager.getValue("h_14"),
    station: state.getValueForModel(ID.target, "climate.station"),
    city: state.getValueForModel(ID.target, "climate.location.city"),
    h10: num("target", "keyValues.target.teui"),
    k10: num("target", "keyValues.actual.teui"),
    target: model("target"),
    reference: model("reference")
  };
};

// The station's year and its sun, for HourlyBalance
const LOAD_SUN = async (id) => {
  const T = window.TEUI;
  const station = T.ClimateStation.get(id);
  if (!station) throw new Error(`station ${id} is not loaded`);
  const r = await fetch(`climate/stations/${id}.sol`);
  if (!r.ok) throw new Error(`climate/stations/${id}.sol: HTTP ${r.status}`);
  const S = T.SolarISO52010;
  window.__P3.station = station;
  const sol = S.unpack(await r.arrayBuffer());
  window.__P3.solar = S.hourly(station.meta, sol);
  // the parts, for a window's own shade (WindowShading, through HourlyBalance)
  window.__P3.solar.parts = S.hourlyParts(station.meta, sol);
  return { months: station.months.t_mean.length };
};

// Per model: the hourly year off / on / on with no ventilation, and the no-gains twins for utilisation
const HOURLY = ([cooling140, yo]) => {
  const T = window.TEUI;
  const state = T.ComputationIntegration.getState();
  const all = state.getAllModels();
  const ID = {
    target: (all.find((x) => x.modelType === "target") || {}).id || state.getActiveModelId(),
    reference: (all.find((x) => x.modelType === "reference") || {}).id
  };
  const { station, solar } = window.__P3;
  const H = T.HourlyBalance;
  const out = {};
  for (const m of ["target", "reference"]) {
    const y = state.getValueForModel(ID[m], "cooling.iso52016");
    const b = y && y.__b;
    if (!b) {
      out[m] = { error: "no building (cooling.iso52016 carries no __b)" };
      continue;
    }
    // the heating's share to the room air and the interior walls' surface: the flag's, else the model's own (S13
    // d_113b, S05 d_42b), read as the page's hourly node reads them and refused by name as it refuses them
    const own = { ...yo };
    const stated = {};
    if (own.heatingConvective === undefined) {
      stated.delivery = state.getValueForModel(ID[m], "mechanical.heating.delivery");
      own.heatingConvective = T.HeatDelivery.airShare(stated.delivery);
      if (own.heatingConvective === undefined) {
        out[m] = {
          error: `S13's Heat Delivery (d_113b) is "${stated.delivery}": ${T.HeatDelivery.values().join(", ")}`
        };
        continue;
      }
    }
    if (own.partitionArea === undefined) {
      stated.partitionRatio = state.getValueForModel(ID[m], "building.partitionRatio");
      const read = T.Partitions.read(stated.partitionRatio);
      if (read.why) {
        out[m] = { error: read.why };
        continue;
      }
      own.partitionArea = T.Partitions.surface(read.ratio, b.floorArea);
    }
    try {
      // every path HourlyBalance reads the internal gains by: S09's schedule, then by month, then the annual figure
      // (before 2026-12-14 only internalKWh was zeroed, so the twin kept the gains: utilisation = the glass's share)
      const noGains = {
        ...b,
        internalKWh: 0,
        internalMonthsKWh: new Array(12).fill(0),
        internalHourly: undefined,
        glazing: b.glazing.map((g) => ({ ...g, A: 0 }))
      };
      const eff = (withG, without) => {
        let usable = 0;
        let gains = 0;
        withG.months.forEach((mo, i) => {
          if (!(mo.heat > 0)) return;
          usable += without.months[i].heat - mo.heat;
          gains += mo.gainsInternal + mo.gainsSolar;
        });
        return { usable, gains, utilisation: gains > 0 ? usable / gains : null };
      };
      const run = (venting) => {
        const r = H.year(b, station, solar, { venting, ...own });
        const ng = H.year(noGains, station, solar, { venting, ...own });
        return {
          ted: r.ted,
          vented: r.vented,
          filmsYield: r.filmsYield,
          hoursAboveLimit: r.hoursAboveLimit,
          tedEnvelope: H.year(b, station, solar, { venting, ventilation: false, ...own }).ted,
          monthsHeat: r.months.map((x) => x.heat),
          monthsVent: r.months.map((x) => x.vent),
          monthsHeatNoGains: ng.months.map((x) => x.heat),
          monthsGainsInternal: r.months.map((x) => x.gainsInternal),
          monthsGainsSolar: r.months.map((x) => x.gainsSolar),
          gainsInternal: r.months.reduce((s, x) => s + x.gainsInternal, 0),
          gainsSolar: r.months.reduce((s, x) => s + x.gainsSolar, 0),
          ...eff(r, ng)
        };
      };
      out[m] = {
        typology: b.typology,
        floorArea: b.floorArea,
        // what the years ran on, and what the model stated where no flag replaced it
        heatingConvective: own.heatingConvective,
        partitionArea: own.partitionArea,
        ...stated,
        internalKWh: b.internalKWh,
        internalKWhS09: b.internalKWhS09,
        // the window rows with a geometry (their own overhang, or --reveal's), and those --reveal could not take
        shaded: b.glazing.filter((g) => g.A > 0 && g.shade).map((g) => g.orientation),
        revealSkipped: b.revealSkipped || [],
        off: run(false),
        on: run(true),
        // 140's cooling run (§12.2.1.14): heating OFF, no venting, cooled to S03's h_24
        ...(cooling140
          ? {
              cooling140: H.year(b, station, solar, { venting: false, cooling: true, heating: false, ...own }).cooling
            }
          : {})
      };
    } catch (e) {
      out[m] = { error: String(e && e.message ? e.message : e) };
    }
  }
  return out;
};

// The Engine, as a user picks it from the menu bar (2026-12-15): Monthly runs S10's "ISO 52016-1"
const SET_ENGINE = (engine) => {
  const item = document.querySelector(`#op-engine-menu [data-engine="${engine}"]`);
  if (!item) throw new Error(`the Engine menu offers no "${engine}"`);
  item.click();
};

// S03 to a test site, as a user picks it (ashrae140.cjs's PLACE): the state, then the city its list now offers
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

// the Target row (line 2) of a case file with --set's values in place; refuses an id the header does not have
function withSet(text, file) {
  if (!SET.length) return text;
  const lines = text.split(/\r?\n/);
  const cells = (line) => {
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
  };
  const quote = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const ids = cells(lines[0].replace(/^\uFEFF/, "")).map((h) => h.split(":")[0].trim());
  const target = cells(lines[1]);
  for (const [id, v] of SET) {
    const i = ids.indexOf(id);
    if (i < 0) throw new Error(`${file}: --set ${id}: the file has no such field`);
    target[i] = v;
  }
  lines[1] = target.map(quote).join(",");
  return lines.join("\n");
}

async function runCase(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  const defaultCase = page.waitForResponse((r) => /src\/template\/case-studies\/.+\.csv/.test(r.url()), {
    timeout: 60000
  });
  await page.goto(URL, { waitUntil: "load" });
  await page.waitForFunction(
    () => window.TEUI?.ComputationIntegration?.isInitialized?.() && window.TEUI?.CoolingISO52016?.annual,
    null,
    { timeout: 60000 }
  );
  await defaultCase;
  for (const f of ["SolarISO52010", "WindowShading", "HourlyISO52016", "HourlyBalance"]) {
    await page.addScriptTag({ path: path.join(ROOT, `src/core/${f}.js`) });
  }
  await page.evaluate(WRAP, [GLASS, INTERNAL, INTERNAL_WM2, REVEAL, WINDOW, YEAR_OPTS]);
  const settle = async (isOurs, what) => {
    let last = null;
    let same = 0;
    let snap = null;
    for (let i = 0; i < 200; i++) {
      await page.waitForTimeout(150);
      snap = await page.evaluate(READ);
      const key = JSON.stringify([snap.project, snap.h10, snap.target, snap.reference]);
      same = key === last ? same + 1 : 0;
      last = key;
      if (same >= 6 && isOurs(snap)) return snap;
    }
    throw new Error(`${file} ${what}: the figures never settled: ${JSON.stringify(snap)}`);
  };
  await settle(() => true, "start-up");
  const text = withSet(fs.readFileSync(path.join(DIR, file), "utf8"), file);
  if (CASES_140) {
    // a 140 case file states the tests' heat delivery and interior walls, or the flag replaces them: never the
    // page's defaults in their place
    const ids = text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)[0]
      .split(",")
      .map((h) => h.replace(/^"|"$/g, "").split(":")[0].trim());
    for (const [flag, id, what] of STATED_140) {
      if (flag === undefined && !ids.includes(id)) throw new Error(`${file} states no ${id}, ${what}`);
    }
  }
  await page.evaluate((csv) => window.TEUI.FileHandler.processImportedCSV(csv, { replaceNotes: true }), text);
  let today = await settle(
    (s) => s.target.isoMonthlyTed !== null && s.reference.isoMonthlyTed !== null && s.project !== null,
    "import"
  );
  if (CASES_140) {
    const site = SITE_140(file);
    await page.evaluate(PLACE, [site[0], null]);
    await page.waitForTimeout(300);
    await page.evaluate(PLACE, site);
    today = await settle((s) => s.city === site[1] && s.target.isoMonthlyTed !== null, site[1]);
  }
  await page.evaluate(LOAD_SUN, today.station);
  const hourly = await page.evaluate(HOURLY, [COOLING_140, YEAR_OPTS]);
  if (CASES_140) {
    const t = hourly.target;
    const r140 = {
      file,
      case: file.replace(/(@CO|@LV)?\.csv$/, ""),
      station: today.station,
      city: today.city,
      ted_kWh: { today: today.target.ted, isoMonthly: today.target.isoMonthlyTed, hourlyOff: t.off && t.off.ted },
      MBtu: {
        today: today.target.ted / KWH_PER_MBTU,
        isoMonthly: today.target.isoMonthlyTed / KWH_PER_MBTU,
        hourlyOff: t.off ? t.off.ted / KWH_PER_MBTU : null,
        ...(COOLING_140
          ? {
              isoMonthlyCooling: today.target.isoMonthlyCooling / KWH_PER_MBTU,
              hourlyCooling: Number.isFinite(t.cooling140) ? t.cooling140 / KWH_PER_MBTU : null
            }
          : {})
      },
      today: { target: today.target },
      hourly: { target: t },
      filmsYield: t.off ? t.off.filmsYield : null,
      page_errors: errors
    };
    await ctx.close();
    return r140;
  }

  // the Target's bill ratio under the monthly ISO option, then the hourly year off and on, on the Target's own heat
  // delivery and partitions (as HOURLY ran them)
  if (hourly.target && !hourly.target.error) {
    await page.evaluate((own) => (window.__P3.own = own), {
      heatingConvective: hourly.target.heatingConvective,
      partitionArea: hourly.target.partitionArea
    });
  }
  const recalc = async (mode, what) => {
    await page.evaluate((m) => {
      window.__P3.mode = m;
      window.TEUI.Calculator.calculateAll();
    }, mode);
    return settle(
      (s) => s.target.method === "ISO 52016-1" && s.target.hourlyMode === (mode === "pass" ? null : mode),
      what
    );
  };
  await page.evaluate(SET_ENGINE, "Monthly");
  const isoMonthly = await recalc("pass", "monthly ISO");
  const hourlyOff = await recalc("off", "hourly, venting off");
  const hourlyOn = await recalc("on", "hourly, venting on");
  await ctx.close();
  const ratio = (s) => (s.h10 && s.k10 ? s.h10 / s.k10 : null);
  return {
    file,
    project: today.project,
    station: today.station,
    city: today.city,
    k10: today.k10,
    billRatio: NO_BILL_RATIO.test(file)
      ? null
      : {
          today: ratio(today),
          isoMonthly: ratio(isoMonthly),
          hourlyOff: ratio(hourlyOff),
          hourlyOn: ratio(hourlyOn)
        },
    h10: { today: today.h10, isoMonthly: isoMonthly.h10, hourlyOff: hourlyOff.h10, hourlyOn: hourlyOn.h10 },
    // TED as the page carried each through (d_127), to check the wrap reached it
    tedCarried: { isoMonthly: isoMonthly.target.ted, hourlyOff: hourlyOff.target.ted, hourlyOn: hourlyOn.target.ted },
    // the NRC factor each TED implies in today's degree-day form: (TEL - TED) / e_80, the Target's
    impliedEta: (() => {
      const { tel, e80 } = today.target;
      const eta = (ted) => (e80 > 0 && typeof ted === "number" ? (tel - ted) / e80 : null);
      const t = hourly.target;
      return {
        today: eta(today.target.ted),
        isoMonthly: eta(today.target.isoMonthlyTed),
        hourlyOff: eta(t.off && t.off.ted),
        hourlyOn: eta(t.on && t.on.ted)
      };
    })(),
    today: { target: today.target, reference: today.reference },
    hourly,
    page_errors: errors
  };
}

(async () => {
  const browser = await webkit.launch();
  const queue = [...cases];
  const done = {};
  await Promise.all(
    Array.from({ length: Math.max(1, JOBS) }, async () => {
      while (queue.length) {
        const f = queue.shift();
        try {
          done[f] = await runCase(browser, f);
        } catch (e) {
          done[f] = { file: f, failed: String(e && e.message ? e.message : e) };
        }
        const r = done[f];
        if (r.failed) console.log(`${f}: FAILED ${r.failed}`);
        else if (CASES_140) {
          const m = r.MBtu;
          console.log(
            `${r.case}: MBtu today ${m.today?.toFixed(2)}, ISO monthly ${m.isoMonthly?.toFixed(2)}, hourly (venting ` +
              `off) ${m.hourlyOff === null ? r.hourly.target.error : m.hourlyOff.toFixed(2)}` +
              (r.page_errors.length ? ` · ${r.page_errors.length} page error(s)` : "")
          );
        } else {
          const t = r.hourly.target;
          console.log(
            `${f}: TED today ${r.today.target.ted?.toFixed(0)} (${r.today.target.method}), ISO monthly ` +
              `${r.today.target.isoMonthlyTed?.toFixed(0)}, hourly off ${t.off ? t.off.ted.toFixed(0) : t.error}, ` +
              `on ${t.on ? t.on.ted.toFixed(0) : "-"}` +
              (t.shaded && t.shaded.length ? ` · geometry on ${t.shaded.length} row(s)` : "") +
              (t.revealSkipped && t.revealSkipped.length ? ` · no reveal on ${t.revealSkipped.join(", ")}` : "") +
              (r.page_errors.length ? ` · ${r.page_errors.length} page error(s)` : "")
          );
        }
      }
    })
  );
  const version = browser.version();
  await browser.close();

  const rows = cases.map((f) => done[f]);
  const n = (v, d = 0) => (typeof v === "number" ? v.toFixed(d) : "-");
  const pct = (v) => (typeof v === "number" ? `${(100 * v).toFixed(0)}%` : "-");
  if (CASES_140) console.log("\n(140: the figures are in the --json file; compare them privately)");
  else {
    console.log("\nTarget. Bill ratio h_10/k_10: today | monthly ISO | hourly off | hourly on");
    console.log(
      "TED kWh: d_127 today | monthly ISO | hourly off | hourly on; vented on; utilisation off/on; hours>limit"
    );
  }
  for (const r of CASES_140 ? [] : rows) {
    if (r.failed) {
      console.log(`${r.file}: FAILED`);
      continue;
    }
    const b = r.billRatio;
    const t = r.hourly.target;
    console.log(
      [
        r.file.replace(/\.csv$/, "").padEnd(36),
        b ? [b.today, b.isoMonthly, b.hourlyOff, b.hourlyOn].map((v) => n(v, 2)).join(" ") : "  (no bill ratio)  ",
        "|",
        [r.today.target.ted, r.today.target.isoMonthlyTed, t.off?.ted, t.on?.ted].map((v) => n(v)).join(" "),
        "| vent",
        n(t.on?.vented),
        "| eta",
        [r.impliedEta.today, r.impliedEta.isoMonthly, r.impliedEta.hourlyOff, r.impliedEta.hourlyOn].map(pct).join(" "),
        "|",
        n(t.on?.hoursAboveLimit),
        "|",
        r.today.target.typology
      ].join(" ")
    );
  }

  if (JSON_OUT) {
    const git = (cmd) => {
      try {
        return execSync(`git ${cmd}`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      } catch (e) {
        return null;
      }
    };
    const meta = {
      what: CASES_140
        ? COOLING_140
          ? "The hourly cooling balance (140's cooling run: heating off, no venting) on the ASHRAE 140 Class II cooling cases (PRIVATE)"
          : "O4-VENTING Phase 3b: the hourly heating balance on the ASHRAE 140 Class II heating cases (PRIVATE)"
        : "O4-VENTING Phase 3a: the hourly heating balance on the case studies (no src change)",
      glass: GLASS,
      internal: INTERNAL,
      internalWm2: INTERNAL_WM2,
      set: SET,
      control: CONTROL,
      heating_convective: HEATING_CONVECTIVE ?? "each model's own (S13 d_113b)",
      partitions_m2: PARTITIONS ?? "each model's own (S05 d_42b x 2 x the floor area)",
      run_at: new Date().toISOString(),
      commit: git("rev-parse HEAD"),
      branch: git("rev-parse --abbrev-ref HEAD"),
      working_tree_changes: (git("status --porcelain --untracked-files=no") || "").split("\n").filter(Boolean),
      page: URL,
      browser: `WebKit ${version} (Playwright)`
    };
    fs.mkdirSync(path.dirname(path.resolve(JSON_OUT)), { recursive: true });
    fs.writeFileSync(JSON_OUT, JSON.stringify({ meta, cases: rows }, null, 2) + "\n");
    console.log(`-> ${JSON_OUT}`);
  }
  // A case that failed (a file refused, a page that would not load) fails the run: its figures are not in the output.
  const failed = rows.filter((r) => r.failed);
  if (failed.length) {
    console.log(`\n${failed.length} of ${rows.length} FAILED: ${failed.map((r) => r.file).join(", ")}`);
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
