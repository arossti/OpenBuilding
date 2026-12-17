// O5-V9 tranche T2: HourlyBalance.coolingYear (src/core/HourlyBalance.js), the Hourly engine's cooling year, on a
// real station's year, in node:
//   node test/witness/hourly-cooling.cjs [station id, default 6158355 Toronto City]
// A stand-in house (hourly-balance.cjs's, with more ventilation and a summer boost), not a case study. Checks:
//  1. The three runs are year()'s: `hr` = the year with cooling and the bypass; `none` adds recovery off in the hot
//     hours; `both` adds the boost. sensible, recovered, freeCooling, mitigatedSensible are their differences.
//  2. The run with no recovery: the recovery is off only in an hour with the room above the cooling set point and
//     the outdoor air not below it, and that hour's temperatures are those of the hour solved on the whole flow.
//  3. The summer boost: only in an hour the outdoor air is cooler than the set point and drier than indoors, with
//     the room above the set point; never under the set point; at its cap the hour solved on both extra flows; the
//     bypass at its whole flow before the boost takes any.
//  4. Energy closes every hour with the bypass, the boost and the unrecovered heat.
//  5. A boost of 1: no extra flow, `both` is `hr`. A house with no recovery: none = hr, nothing recovered.
//  6. f_C and the cooling days: cooling / (cooling + heating) by month of the `both` run.
//  7. The heating need is the heating year's with venting on, within 0.5 %, and the same in all three runs.
//  8. Venting on (a model with no cooling system): some heat is vented, and no more cooling is needed.
//  9. Refusals, each by name: no venting stated, no boost, a boost with no indoor humidity, no hourly humidity.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
for (const f of [
  "SolarISO52010",
  "WindowShading",
  "WindowAngle",
  "CoolingISO52016",
  "HourlyISO52016",
  "HourlyBalance"
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/core/${f}.js`), "utf8"), ctx);
}
const T = ctx.window.TEUI;
const HB = T.HourlyBalance;
const HI = T.HourlyISO52016;

const id = process.argv[2] || "6158355";
const base = path.join(ROOT, "climate/stations", id);
const meta = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
const bin = fs.readFileSync(`${base}.bin`);
// the station's hours as ClimateStation.decode reads them: t (0.1 C), then w (0.01 g/kg)
const t = new Float32Array(8760);
const w = new Float32Array(8760);
for (let k = 0; k < 8760; k++) {
  t[k] = bin.readInt16LE(2 * k) / 10;
  w[k] = bin.readInt16LE(2 * (8760 + k)) / 100;
}
const station = { meta, months: meta.months, hourly: { t, w } };
const solBuf = fs.readFileSync(`${base}.sol`);
const solar = T.SolarISO52010.hourly(
  meta,
  T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length))
);
const W_IN = T.CoolingISO52016.F280_INDOOR_W; // 9.3 g/kg, S08's default basis

const house = (over = {}) => ({
  setpoint: 24,
  heatingSetpoint: 22,
  floorArea: 150,
  typology: "Pt.9 Res. Stick Frame",
  tbPercent: 10,
  fw: T.CoolingISO52016.F_W,
  solOut: T.CoolingISO52016.SOL_OUT,
  aSol: T.CoolingISO52016.A_SOL,
  air: [
    { key: "roof", tilt: "roof", opaque: true, A: 150, U: 0.15 },
    ...["North", "East", "South", "West"].map((o) => ({
      key: `wall${o}`,
      tilt: "wall",
      orientation: o,
      opaque: true,
      A: 40,
      U: 0.25
    })),
    { key: "doors", tilt: "wall", opaque: false, A: 4, U: 1.0 },
    { key: "windowSouth", tilt: "wall", opaque: false, A: 12, U: 1.4 },
    { key: "windowNorth", tilt: "wall", opaque: false, A: 4, U: 1.4 },
    { key: "windowEast", tilt: "wall", opaque: false, A: 4, U: 1.4 },
    { key: "windowWest", tilt: "wall", opaque: false, A: 4, U: 1.4 }
  ],
  ground: [{ key: "slab", type: "slabOnGrade", A: 150, U: 0.3 }],
  glazing: [
    { key: "g1", A: 12, shgc: 0.45, winterShading: 0, orientation: "South" },
    { key: "g2", A: 4, shgc: 0.45, winterShading: 0, orientation: "North" },
    { key: "g3", A: 4, shgc: 0.45, winterShading: 0, orientation: "East" },
    { key: "g4", A: 4, shgc: 0.45, winterShading: 0, orientation: "West" }
  ],
  ventLs: 120,
  hrvPercent: 85,
  boost: 2,
  leakLs: 10,
  internalKWh: 4000,
  ...over
});

let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
const refused = (fn) => {
  try {
    fn();
    return null;
  } catch (e) {
    return e.message;
  }
};
const k0 = (x) => x.toFixed(0);
const OPTS = { venting: false, wIn: W_IN };

// 1. The three runs are year()'s, and the year's figures their differences.
const b = house();
const cy = HB.coolingYear(b, station, solar, OPTS);
{
  const yr = (extra) =>
    HB.year(b, station, solar, { venting: false, cooling: true, bypass: true, wIn: W_IN, ...extra });
  const same = (a, c) => a.ted === c.ted && a.cooling === c.cooling && a.bypassed === c.bypassed;
  const none = yr({ recovery: false });
  const hr = yr({});
  const both = yr({ boost: true });
  check(same(cy.runs.hr, hr), `hr is the year with cooling and the bypass (cooling ${k0(hr.cooling)} kWh)`);
  check(
    same(cy.runs.none, none) && cy.runs.none.unrecovered === none.unrecovered,
    `none is that year with the recovery off in the hot hours too (cooling ${k0(none.cooling)} kWh)`
  );
  check(
    same(cy.runs.both, both) && cy.runs.both.boosted === both.boosted,
    `both is that year with the summer boost (cooling ${k0(both.cooling)} kWh)`
  );
  check(
    cy.sensible === none.cooling &&
      cy.recovered === none.cooling - hr.cooling &&
      cy.freeCooling === hr.cooling - both.cooling &&
      cy.mitigatedSensible === both.cooling,
    `sensible ${k0(cy.sensible)}, recovered ${k0(cy.recovered)}, free cooling ${k0(cy.freeCooling)}, mitigated ${k0(cy.mitigatedSensible)} kWh`
  );
  check(cy.recovered > 0, "the recovery kept in the hot hours saves cooling");
  check(cy.freeCooling > 0, "the summer boost saves cooling");
  check(
    Math.abs(cy.sensible - cy.recovered - cy.freeCooling - cy.mitigatedSensible) < 1e-9,
    "sensible - recovered - free cooling = mitigated"
  );
}

// 2, 3, 4. Hour by hour on the network: where each term acts, its cap, and the energy.
{
  const { model: m, hours } = HB.build(b, station, solar, { wIn: W_IN });
  const z = m.zone;
  const WARM = hours.length - 8760;
  const walk = (opts, onHour) => {
    let old = new Float64Array(m.n).fill(20);
    let worstClose = 0;
    HI.runIdeal(m, hours, opts, (i, r) => {
      const h = hours[i];
      const th = r.theta;
      let stored = (z.C_int * (th[0] - old[0])) / h.dt;
      let gains = r.heat - r.vent - r.cool - r.bypass - r.boost + r.unrecovered + h.phi_int + h.phi_sol_extra;
      let losses = h.H_ve * (th[0] - h.theta_sup) + z.H_tb * (th[0] - h.theta_e);
      m.elements.forEach((e, k) => {
        for (let p = 0; p < e.n_nodes; p++) {
          const j = m.first[k] + p;
          stored += (e.A * e.kappa_pl[p] * (th[j] - old[j])) / h.dt;
          gains += e.A * e.a_sol_pl[p] * h.I_sol[k];
        }
        const j1 = m.first[k];
        if (e.subtype === "GR") losses += (e.A * (th[j1] - e.theta_gr)) / e.R_gr_ve;
        else losses += e.A * ((e.h_ce + e.h_re) * (th[j1] - h.theta_e) + e.F_sk * e.h_re * z.delta_theta_er);
      });
      worstClose = Math.max(worstClose, Math.abs(gains - losses - stored));
      onHour(i, r, h, old);
      old = Float64Array.from(th);
    });
    return worstClose;
  };
  const solvedOn = (h, old, Hve) => HI.solve(HI.matrix(m, Hve, h.dt), HI.rhs(m, { ...h, H_ve: Hve }, old, 0, 0), m.n);
  const worstOf = (a, c) => {
    let x = 0;
    for (let j = 0; j < m.n; j++) x = Math.max(x, Math.abs(a[j] - c[j]));
    return x;
  };

  // 2. no recovery (no cooling in this walk, so the hour's temperatures are the flow's alone)
  let hot = 0;
  let wrongHot = 0;
  let worstHot = 0;
  let heatIn = 0;
  const closeNone = walk({ bypass: true, recovery: false }, (i, r, h, old) => {
    if (r.unrecovered === 0) return;
    hot++;
    if (h.theta_e < h.theta_C_set || r.bypass > 0) wrongHot++;
    if (r.unrecovered > 0) heatIn++;
    worstHot = Math.max(worstHot, worstOf(solvedOn(h, old, h.H_ve_bypass), r.theta));
  });
  check(
    hot > 0 && wrongHot === 0,
    `recovery off: ${hot} hours, each with the outdoor air at or above the cooling set point`
  );
  check(
    worstHot < 1e-8,
    `recovery off: the temperatures of the hour solved on the whole flow (worst ${worstHot.toExponential(1)} K); heat in on ${heatIn} of ${hot}`
  );
  check(closeNone < 1e-6, `recovery off: energy closes every hour (worst ${closeNone.toExponential(2)} W)`);

  // 3. the boost
  let boosted = 0;
  let wrongBoost = 0;
  let under = 0;
  let capped = 0;
  let worstCap = 0;
  let worstSplit = 0;
  let bypassShort = 0;
  const closeBoost = walk({ bypass: true, boost: true }, (i, r, h, old) => {
    const k = i < WARM ? 8760 - WARM + i : i - WARM;
    const qualifies = t[k] < b.setpoint && w[k] < W_IN;
    if (h.H_ve_boost > 0 !== qualifies) wrongBoost++;
    if (!(r.boost > 0)) return;
    boosted++;
    if (!qualifies || !(h.theta_e < h.theta_C_set)) wrongBoost++;
    if (r.op < h.theta_C_set - 1e-9) under++;
    // the bypass is at its whole flow, at the air the hour ends with, before the boost takes any
    const whole = (h.H_ve_bypass - h.H_ve) * (r.theta[0] - h.theta_e);
    if (Math.abs(r.bypass - whole) > 1e-6) bypassShort++;
    if (r.op > h.theta_C_set + 1e-6) {
      capped++;
      worstCap = Math.max(worstCap, worstOf(solvedOn(h, old, h.H_ve_bypass + h.H_ve_boost), r.theta));
      worstSplit = Math.max(worstSplit, Math.abs(r.boost - h.H_ve_boost * (r.theta[0] - h.theta_e)));
    }
  });
  check(
    boosted > 0 && wrongBoost === 0,
    `boost: ${boosted} hours, each with the outdoor air cooler than the set point and drier than ${W_IN} g/kg`
  );
  check(under === 0, "boost: never brings the room under the cooling set point");
  check(bypassShort === 0, "boost: the bypass is at its whole flow in every hour the boost takes heat");
  check(
    capped > 0 && worstCap < 1e-8 && worstSplit < 1e-6,
    `boost at its cap (${capped} hours): the temperatures of the hour solved on both extra flows (worst ${worstCap.toExponential(1)} K), each flow its own heat (worst ${worstSplit.toExponential(1)} W)`
  );
  check(closeBoost < 1e-6, `boost: energy closes every hour (worst ${closeBoost.toExponential(2)} W)`);

  // 4. the year's own run: cooling on, all three terms' accounts
  const closeYear = walk({ bypass: true, boost: true, cooling: true }, () => {});
  check(closeYear < 1e-6, `the cooling year's hours close with cooling on (worst ${closeYear.toExponential(2)} W)`);
}

// 5. A boost of 1, and a house with no recovery.
{
  const one = HB.coolingYear(house({ boost: 1 }), station, solar, { venting: false });
  check(
    one.runs.both === one.runs.hr && one.freeCooling === 0 && one.runs.hr.cooling === cy.runs.hr.cooling,
    "a boost of 1: no extra flow, both is hr, free cooling 0, and no indoor humidity is asked for"
  );
  const bare = HB.coolingYear(house({ hrvPercent: 0 }), station, solar, OPTS);
  check(
    bare.recovered === 0 && bare.runs.none.cooling === bare.runs.hr.cooling && bare.runs.hr.bypassed === 0,
    `a house with no heat recovery: none = hr (${k0(bare.sensible)} kWh), nothing recovered, nothing bypassed`
  );
}

// 6. f_C and the cooling days.
{
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const mo = cy.runs.both.months;
  const fC = mo.map((m) => (m.cool > 0 ? m.cool / (m.cool + m.heat) : 0));
  const days = fC.reduce((s, f, m) => s + f * DAYS[m], 0);
  check(
    cy.fC.length === 12 && cy.fC.every((f, m) => f === fC[m] && f >= 0 && f <= 1) && cy.coolingDays === days,
    `f_C by month from the both run; ${cy.coolingDays.toFixed(1)} cooling days`
  );
}

// 7. The heating need beside the heating year's. With venting on (S10's d_80b, the year the page's heating reads)
// the room is held at the same set point through the summer, and the two agree; a heating year with the windows
// shut and no cooling overheats, stores that heat, and needs less in the cool hours after (for the record).
{
  const vented = HB.year(b, station, solar, { venting: true });
  const shut = HB.year(b, station, solar, { venting: false });
  const ted = cy.runs.both.ted;
  const d = Math.abs(ted - vented.ted) / vented.ted;
  check(
    d < 5e-3,
    `heating ${ted.toFixed(1)} kWh in the cooling year, ${vented.ted.toFixed(1)} in the heating year with venting (${(100 * d).toFixed(2)} %)`
  );
  check(
    Math.abs(cy.runs.none.ted - ted) < 1e-6 * ted && Math.abs(cy.runs.hr.ted - ted) < 1e-6 * ted,
    "the three runs need the same heating: the recovery, its bypass and the boost act only with the room above the cooling set point"
  );
  console.log(
    `     heating with the windows shut and no cooling: ${shut.ted.toFixed(1)} kWh (the room overheats and stores it)`
  );
}

// 8. Venting on: a model with no cooling system (O5-V9 ruling 1).
{
  const v = HB.coolingYear(b, station, solar, { venting: true, wIn: W_IN });
  check(
    v.runs.both.vented > 0 && v.mitigatedSensible <= cy.mitigatedSensible && cy.runs.both.vented === 0,
    `venting on: ${k0(v.runs.both.vented)} kWh vented, ${k0(v.mitigatedSensible)} kWh of cooling still needed (windows closed: ${k0(cy.mitigatedSensible)})`
  );
}

// 9. Refusals, by name.
{
  const cases = [
    ["no venting stated", () => HB.coolingYear(b, station, solar, { wIn: W_IN }), /venting/],
    ["no summer boost", () => HB.coolingYear(house({ boost: undefined }), station, solar, OPTS), /summer boost/],
    ["a boost under 1", () => HB.coolingYear(house({ boost: 0.5 }), station, solar, OPTS), /summer boost/],
    ["a boost with no indoor humidity", () => HB.coolingYear(b, station, solar, { venting: false }), /indoor humidity/],
    [
      "a boost on a station with no hourly humidity",
      () => HB.coolingYear(b, { ...station, hourly: { t } }, solar, OPTS),
      /hourly humidity/
    ],
    ["no cooling set point", () => HB.coolingYear(house({ setpoint: undefined }), station, solar, OPTS), /set point/]
  ];
  for (const [what, fn, re] of cases) {
    const why = refused(fn);
    check(why !== null && re.test(why), `${what} is refused: ${why}`);
  }
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
