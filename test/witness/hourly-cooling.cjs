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
//  4. With cooling on, a flow and the cooling in one hour are solved together: the hour solved on the whole flow,
//     cooled to the set point; a bypass that would warm the cooled air stays shut; energy closes every hour.
//  5. A boost of 1: no extra flow, `both` is `hr`. A house with no recovery: none = hr, nothing recovered.
//  6. f_C and the cooling days: the `both` run's cooling / (it + the heating year's heating), by month.
//  7. The heating need is the heating year's with venting on, within 0.5 %, and the same in all three runs.
//  8. Venting on (a model with no cooling system): some heat is vented, and no more cooling is needed.
//  9. Refusals, each by name: no venting stated, no heating year, no boost, a boost with no indoor humidity, no
//     hourly humidity, a season that is none.
// 10. S10's summer % on every day of the cooling year (O5-V9 ruling 4), S03's cooling days unread.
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
// the heating year's need by month, as the page's heating reads it (venting on, S10's d_80b): f_C's heating
const heatingOf = (b) => HB.year(b, station, solar, { venting: true }).months.map((m) => m.heat);
const HEATING = heatingOf(house());
const OPTS = { venting: false, wIn: W_IN, heatingMonths: HEATING };

// 1. The three runs are year()'s, and the year's figures their differences.
const b = house();
const cy = HB.coolingYear(b, station, solar, OPTS);
{
  const yr = (extra) =>
    HB.year(b, station, solar, { venting: false, cooling: true, bypass: true, wIn: W_IN, season: "summer", ...extra });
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

  // 4. the year's own runs, cooling on: where an extra flow and the cooling act in one hour they are solved together
  // (the cooling lowers the air the flow meets), so the hour is the one solved on the whole flow and cooled by the
  // same power, at the set point; a flow that would only warm the cooled air stays shut
  const cooledOn = (h, old, Hve, cool) =>
    HI.solve(HI.matrix(m, Hve, h.dt), HI.rhs(m, { ...h, H_ve: Hve }, old, -cool, z.f_C_c), m.n);
  for (const [name, opts] of [
    ["hr", { bypass: true, cooling: true }],
    ["both", { bypass: true, boost: true, cooling: true }],
    ["none", { bypass: true, recovery: false, cooling: true }]
  ]) {
    let together = 0;
    let worst = 0;
    let offSet = 0;
    let shut = 0;
    let shutWrong = 0;
    const close = walk(opts, (i, r, h, old) => {
      if (!(r.cool > 0)) return;
      if (Math.abs(r.op - h.theta_C_set) > 1e-9) offSet++;
      const flows = r.bypass > 0 || r.boost > 0 || r.unrecovered !== 0;
      if (flows) {
        together++;
        const Hve = h.H_ve_bypass + (r.boost > 0 ? h.H_ve_boost : 0);
        worst = Math.max(worst, worstOf(cooledOn(h, old, Hve, r.cool), r.theta));
      } else if (h.theta_e < h.theta_C_set && h.H_ve_bypass > h.H_ve) {
        // cooled with the bypass shut and the outdoor air under the set point: the cooled air is under the outdoor air
        shut++;
        if (!(r.theta[0] <= h.theta_e + 1e-9)) shutWrong++;
      }
    });
    check(
      together > 0 && worst < 1e-8 && offSet === 0,
      `${name}: ${together} hours with a flow and cooling together, each the hour solved on the whole flow and cooled to the set point (worst ${worst.toExponential(1)} K)`
    );
    check(
      shutWrong === 0,
      `${name}: the bypass stays shut in ${shut} cooled hours, the cooled air under the outdoor air in each`
    );
    check(close < 1e-6, `${name}: energy closes every hour with cooling on (worst ${close.toExponential(2)} W)`);
  }
}

// 5. A boost of 1, and a house with no recovery.
{
  const one = HB.coolingYear(house({ boost: 1 }), station, solar, { venting: false, heatingMonths: HEATING });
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
  const fC = mo.map((m, i) => (m.cool > 0 ? m.cool / (m.cool + HEATING[i]) : 0));
  const days = fC.reduce((s, f, m) => s + f * DAYS[m], 0);
  check(
    cy.fC.length === 12 && cy.fC.every((f, m) => f === fC[m] && f >= 0 && f <= 1) && cy.coolingDays === days,
    `f_C by month: the both run's cooling against the heating year's heating; ${cy.coolingDays.toFixed(1)} cooling days`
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
  const v = HB.coolingYear(b, station, solar, { ...OPTS, venting: true });
  check(
    v.runs.both.vented > 0 && v.mitigatedSensible <= cy.mitigatedSensible && cy.runs.both.vented === 0,
    `venting on: ${k0(v.runs.both.vented)} kWh vented, ${k0(v.mitigatedSensible)} kWh of cooling still needed (windows closed: ${k0(cy.mitigatedSensible)})`
  );
}

// 10. S10's summer % all year (ruling 4): a row whose summer and winter % differ takes the summer % on every day of
// the cooling year, whatever S03's cooling days, so the year is that of the house with the summer % in both columns;
// the hourly year on its own (the heating year) keeps the winter % outside the cooling days.
{
  const shaded = (winter, days) =>
    house({
      boost: 1,
      ...(days === undefined ? {} : { summerDays: days }),
      glazing: house().glazing.map((g) => ({ ...g, winterShading: winter, summerShading: 80 }))
    });
  const seasonal = shaded(0, 120);
  const o = { venting: false, heatingMonths: heatingOf(seasonal) };
  const a = HB.coolingYear(seasonal, station, solar, o);
  const same = HB.coolingYear(shaded(80), station, solar, o);
  const noDays = HB.coolingYear(shaded(0), station, solar, o);
  check(
    a.sensible === same.sensible && a.mitigatedSensible === same.mitigatedSensible && a.sensible === noDays.sensible,
    `summer 80 %, winter 0: the cooling year is the year with 80 % all year (${k0(a.sensible)} kWh), S03's cooling days unread`
  );
  const calendar = HB.year(seasonal, station, solar, { venting: false, cooling: true, bypass: true });
  const sun = (r) => r.months.reduce((t, m) => t + m.gainsSolar, 0);
  check(
    calendar.cooling > a.runs.hr.cooling &&
      sun(calendar) > sun(a.runs.hr) &&
      a.runs.hr.months[0].gainsSolar < calendar.months[0].gainsSolar,
    `the year by S03's 120 cooling days takes more sun (${k0(sun(calendar))} against ${k0(sun(a.runs.hr))} kWh) and more cooling (${k0(calendar.cooling)} against ${k0(a.runs.hr.cooling)} kWh)`
  );
  const heatYear = heatingOf(seasonal).reduce((t, q) => t + q, 0);
  check(
    a.runs.both.ted > heatYear * 1.01,
    `its own heating (${k0(a.runs.both.ted)} kWh, the summer % through the winter) is not the heating year's (${k0(heatYear)} kWh): f_C takes the heating year's`
  );
}

// 9. Refusals, by name.
{
  const cases = [
    ["no venting stated", () => HB.coolingYear(b, station, solar, { ...OPTS, venting: undefined }), /venting/],
    ["no heating year", () => HB.coolingYear(b, station, solar, { ...OPTS, heatingMonths: undefined }), /heating year/],
    [
      "a heating year of 11 months",
      () => HB.coolingYear(b, station, solar, { ...OPTS, heatingMonths: HEATING.slice(1) }),
      /heating year/
    ],
    ["a season that is none", () => HB.year(b, station, solar, { season: "winter" }), /season/],
    ["no summer boost", () => HB.coolingYear(house({ boost: undefined }), station, solar, OPTS), /summer boost/],
    ["a boost under 1", () => HB.coolingYear(house({ boost: 0.5 }), station, solar, OPTS), /summer boost/],
    [
      "a boost with no indoor humidity",
      () => HB.coolingYear(b, station, solar, { ...OPTS, wIn: undefined }),
      /indoor humidity/
    ],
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
