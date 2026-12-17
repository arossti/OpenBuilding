// O4-VENTING Phase 2: src/core/HourlyBalance.js (O4's `b` on ISO 52016-1's hourly network, V13 / V14)
// on a real station's year, in node:
//   node test/witness/hourly-balance.cjs [station id, default 6158355 Toronto City]
// A stand-in house (not a case study; Phase 3 runs those in the page). Checks:
//  1. energy closes every hour: heat - vented + gains = losses + the change in stored heat;
//  2. steady state (no sun, no gains, outdoors fixed): the heating lies between the conductance x the
//     mean radiant and x the air temperature (the operative set point, not the air, is held);
//  3. venting off never vents; venting on never lowers TED and vents some heat;
//  4. a heavier mass never vents more, nor needs more heat;
//  9. S10's Dirt takes its share off the sun through the glass, hourly and monthly.
// 12. The sun through the glass (plan item 3a): none of its radiant share on a window or door, the rest on the
//     massive elements by area; 2 % of the glass's sun leaves back through it.
// 15. SOL_OUT (the review of #258), one value for both balances: off the glass's sun only, never a door's or a
//     frame's, the monthly and the hourly alike.
// 16. S10's summer % on S03's cooling days (b.summerDays, centred on day 212), its winter % on the rest (the review
//     of #259); a row whose two differ, with no cooling days, refused by name.
// 17. The hourly product row reads WindowAngle.forWindow's cached hours (the review of #259), equal to hourly();
//     a refusal under it names HourlyBalance once.
// 18. The heating's convective share (opts.heatingConvective): 0.5 where not given; an air thermostat needs less
//     heat from an all-convective system (ASHRAE 140 §12.2.1.13); a share outside 0..1 refused by name.
// 19. Interior partitions (opts.partitionArea): one adiabatic element, its share of the capacity and the sun by
//     area, the building's capacity unchanged, energy closing every hour with it; a bad area refused by name.
// Prints the monthly ISO 52016-1 option's TED for the same house beside the hourly figures.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
for (const f of ["SolarISO52010", "WindowShading", "WindowAngle", "CoolingISO52016", "HourlyISO52016", "HourlyBalance"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/core/${f}.js`), "utf8"), ctx);
}
// S09's schedules (LightingSeason), for check 6
ctx.window.TEUI.ComputationNodes = {};
ctx.console = { log: () => {} };
vm.runInContext(fs.readFileSync(path.join(ROOT, "src/sections/nodes/InternalGainsNodes.js"), "utf8"), ctx);
ctx.console = console;
const T = ctx.window.TEUI;

const id = process.argv[2] || "6158355";
const base = path.join(ROOT, "climate/stations", id);
const meta = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
const bin = fs.readFileSync(`${base}.bin`);
const t = new Float32Array(8760);
for (let k = 0; k < 8760; k++) t[k] = bin.readInt16LE(2 * k) / 10;
const station = { meta, months: meta.months, hourly: { t } };
const solBuf = fs.readFileSync(`${base}.sol`);
const solar = T.SolarISO52010.hourly(
  meta,
  T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length))
);

const house = (typology) => ({
  setpoint: 24,
  heatingSetpoint: 22,
  floorArea: 150,
  typology,
  tbPercent: 10,
  fw: T.CoolingISO52016.F_W, // the ISO 52016-1 path, as the hourly balance always is
  // the ISO 52016-1 path's sun that leaves by the glass again: read by the MONTHLY balance only (b.solOut); the
  // hourly balance is always on that path and takes CoolingISO52016.SOL_OUT itself, as it takes F_W (check 15)
  solOut: T.CoolingISO52016.SOL_OUT,
  aSol: T.CoolingISO52016.A_SOL, // ISO's default, S10 d_82 unset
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
  ventLs: 40,
  hrvPercent: 75,
  leakLs: 10,
  internalKWh: 4000
});

let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};

// 1. Energy closure, every hour of the year (warm-up included), venting on.
{
  const b = house("Pt.9 Res. Stick Frame");
  const { model: m, hours } = T.HourlyBalance.build(b, station, solar);
  const z = m.zone;
  let old = new Float64Array(m.n).fill(20);
  let worst = 0;
  T.HourlyISO52016.runIdeal(m, hours, { venting: true }, (i, r) => {
    const h = hours[i];
    const th = r.theta;
    let stored = (z.C_int * (th[0] - old[0])) / h.dt;
    // the sun through the glass that reaches the room (what leaves by it again is off already, plan item 3a)
    let gains = r.heat - r.vent + h.phi_int + h.phi_sol_extra;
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
    worst = Math.max(worst, Math.abs(gains - losses - stored));
    old = th;
  });
  check(worst < 1e-6, `energy closes every hour (worst ${worst.toExponential(2)} W, ${m.n} nodes)`);
}

// 2. Steady state: no sun, no gains, 0 C outdoors and ground, 30 days.
{
  const b = house("Pt.9 Res. Stick Frame");
  const { model: m, hours } = T.HourlyBalance.build(b, station, solar);
  m.elements.forEach((e) => e.subtype === "GR" && (e.theta_gr = 0));
  const flat = hours.slice(0, 720).map((h) => ({
    ...h,
    theta_e: 0,
    theta_sup: 0,
    phi_int: 0,
    phi_sol_extra: 0,
    I_sol: h.I_sol.map(() => 0)
  }));
  m.zone.delta_theta_er = 0;
  let last = null;
  T.HourlyISO52016.runIdeal(m, flat, {}, (i, r) => (last = r));
  const UA = m.elements.reduce((s, e) => s + e.A * e.U, 0) + flat[0].H_ve;
  // The OPERATIVE temperature is held (V14): with half the heat convective the air sits above it and
  // the surfaces below, so each path's loss is U A times a temperature between the two.
  const lo = UA * Math.min(last.air, last.mrt);
  const hi = UA * Math.max(last.air, last.mrt);
  check(
    last.heat >= lo && last.heat <= hi,
    `steady state: heat ${last.heat.toFixed(1)} W within U·A x (mean radiant ${last.mrt.toFixed(2)} .. air ` +
      `${last.air.toFixed(2)} C) = ${lo.toFixed(1)} .. ${hi.toFixed(1)} W; U·A x the set point ` +
      `${(UA * b.heatingSetpoint).toFixed(1)} W`
  );
}

// 5. Q25: a single pane (U 5.90, above ISO's films) keeps its stated U, and is named; an opaque element is refused.
{
  const b = house("Pt.9 Res. Stick Frame");
  b.air = b.air.map((e) => (e.key === "windowSouth" ? { ...e, U: 5.8997 } : e));
  const { model: m, filmsYield } = T.HourlyBalance.build(b, station, solar);
  const w = m.elements.find((e) => e.name === "windowSouth");
  const R = 1 / (w.h_ci + w.h_ri) + w.R_c + 1 / (w.h_ce + w.h_re);
  const stated = 5.8997 * (1 + b.tbPercent / 100); // the element's U carries the thermal-bridge penalty
  check(
    Math.abs(1 / R - stated) < 1e-9 && filmsYield.length === 1 && filmsYield[0].name === "windowSouth",
    `single pane: U ${(1 / R).toFixed(4)} kept (stated 5.8997 x ${1 + b.tbPercent / 100} = ${stated.toFixed(4)}), R_c ${w.R_c}, films x${filmsYield[0]?.filmScale.toFixed(4)}; ` +
      `named: ${filmsYield.map((x) => x.name).join(", ")}`
  );
  const n = T.HourlyBalance.year(b, station, solar, { venting: false });
  check(
    n.filmsYield.length === 1 && n.ted > 0,
    `single pane: the year runs (TED ${n.ted.toFixed(0)} kWh), the window named`
  );
  const okHouse = T.HourlyBalance.build(house("Pt.9 Res. Stick Frame"), station, solar);
  check(okHouse.filmsYield.length === 0, "a double-glazed house: no window yields");
  let refused = null;
  try {
    const o = house("Pt.9 Res. Stick Frame");
    o.air = o.air.map((e) => (e.key === "wallNorth" ? { ...e, U: 6.5 } : e));
    T.HourlyBalance.build(o, station, solar);
  } catch (e) {
    refused = String(e.message);
  }
  check(!!refused && /wallNorth/.test(refused), `an opaque element with no room for its films is refused: ${refused}`);
}

// 6. S09's schedule (tranche 2): the year's internal gains keep their total and each month its share; the
//    lighting lands in the dark hours of schedule G.
{
  const LS = T.LightingSeason;
  const b = house("Pt.9 Res. Stick Frame");
  const lat = meta.lat;
  const parts = { lightingKWh: 600, receptacleKWh: 2400, occupantsKWh: 800, flatKWh: 200 };
  const season = LS.lightingSeason("G", lat, 120);
  b.internalHourly = { schedule: "G", lat, ...parts };
  b.internalMonthsKWh = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(
    (n, m) =>
      ((parts.receptacleKWh + parts.occupantsKWh + parts.flatKWh) * n) / 365 + parts.lightingKWh * season.monthly[m]
  );
  const { hours } = T.HourlyBalance.build(b, station, solar);
  const year = hours.slice(744);
  const total = year.reduce((s, h) => s + h.phi_int, 0) / 1000;
  const months = new Array(12).fill(0);
  year.forEach((h) => (months[h.month - 1] += h.phi_int / 1000));
  const worstMonth = Math.max(...months.map((v, m) => Math.abs(v - b.internalMonthsKWh[m])));
  check(
    Math.abs(total - 4000) < 1e-6 && worstMonth < 1e-6,
    `schedule G: the year's gains ${total.toFixed(3)} kWh (stated 4,000), each month's within ${worstMonth.toExponential(1)} kWh of S09's`
  );
  const noon = year.filter((h, k) => k % 24 === 12).reduce((s, h) => s + h.phi_int, 0);
  const nine = year.filter((h, k) => k % 24 === 20).reduce((s, h) => s + h.phi_int, 0);
  check(
    nine > noon,
    `schedule G: more gain in the hour ending 9 p.m. than at 1 p.m. (${(nine / 1000).toFixed(0)} vs ${(noon / 1000).toFixed(0)} kWh)`
  );
  const flat = T.HourlyBalance.year(house("Pt.9 Res. Stick Frame"), station, solar, { venting: false });
  const sched = T.HourlyBalance.year(b, station, solar, { venting: false });
  console.log(
    `  same house, TED flat gains (4,000 kWh) ${flat.ted.toFixed(0)} kWh; scheduled ${sched.ted.toFixed(0)} kWh`
  );
}

// 7. The occupancies' schedules (S09-SCHEDULES S5, S7): each kind's year sums to 1; A (office) is the working
//    day's, its weekends in the weekly mean; H is flat; only G and J's lighting follows the dark.
{
  const LS = T.LightingSeason;
  const lat = meta.lat;
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  for (const id of ["A", "C", "G", "H", "J"]) {
    const W = LS.hourlyWeights(id, lat);
    const sums = ["lighting", "receptacle", "occupants"].map((k) => W[k].reduce((a, v) => a + v, 0));
    check(
      sums.every((v) => near(v, 1)),
      `schedule ${id}: each kind's year sums to 1 (${sums.map((v) => v.toFixed(12)).join(", ")})`
    );
  }
  const A = LS.hourlyWeights("A", lat);
  check(A.occupants[13] > A.occupants[1], "schedule A: more occupants in the hour ending 2 p.m. than 2 a.m.");
  const occA = LS.weeklyMean(LS.SCHEDULES.A.occupants);
  check(
    near(occA[9], (5 * 0.9) / 7),
    `schedule A: 10 a.m.'s occupants the weekly mean of 0.9 on weekdays, 0 at weekends (${occA[9].toFixed(4)})`
  );
  const H = LS.hourlyWeights("H", lat);
  check(near(H.lighting[0], 1 / 8760) && near(H.lighting[4380], 1 / 8760), "schedule H: flat, every hour 1/8760");
  const C = LS.hourlyWeights("C", lat);
  check(
    near(C.lighting[12], C.lighting[12 + 24 * 180]),
    "schedule C: the lighting does not follow the dark (noon in January = noon in July)"
  );
  const J = LS.hourlyWeights("J", lat);
  check(
    J.lighting[6] > J.lighting[6 + 24 * 180],
    "schedule J: the lighting follows the dark (the hour ending 7 a.m. lit in January, less in July)"
  );
  let refused = "";
  try {
    LS.hourlyWeights("J", NaN);
  } catch (e) {
    refused = String(e.message);
  }
  check(/latitude/.test(refused), `schedule J with no latitude is refused: ${refused}`);
  check(
    LS.scheduleFor("D-Business & Personal Services", "Off", "NECB by occupancy") === "A" &&
      LS.scheduleFor("B3-Detention Care & Treatment", "Off") === "J" &&
      LS.scheduleFor("C-Residential", "On") === null &&
      LS.scheduleFor("A-Assembly", "Off", "Flat") === null,
    "scheduleFor: D -> A, B3 -> J, F280 On and Flat -> none"
  );
}

// 8. A Part 9 house on the NBC's day (S09-SCHEDULES T4.4): each kind's year sums to 1; the lighting keeps G's
//    months; within the day the hours are Table 9.36.6.4's (the house's peak, 1,305 W, in the hour from 7 p.m.).
{
  const LS = T.LightingSeason;
  const lat = meta.lat;
  check(
    LS.scheduleFor("C-Residential", "Off", "NECB by occupancy", "OBC SB12 3.1.1.2.C1", "") === "NBC-house" &&
      LS.scheduleFor("C-Residential", "Off", "NECB by occupancy", "NBC T1", "2") === "NBC-unit" &&
      LS.scheduleFor("C-Residential", "Off", "NECB by occupancy", "NBC T1", "1.5") === "refused" &&
      LS.scheduleFor("C-Residential", "Off", "NECB by occupancy", "NECB T1 (Z6)", "2") === "G" &&
      LS.scheduleFor("C-Residential", "Off", "Flat", "NBC T1", "1") === null,
    "scheduleFor: a Part 9 house the NBC's day (blank units a house, 2 dwelling units, 1.5 refused); NECB G; Flat"
  );
  const N = LS.hourlyWeights("NBC-house", lat);
  const G = LS.hourlyWeights("G", lat);
  const sums = ["lighting", "receptacle", "occupants"].map((k) => N[k].reduce((a, v) => a + v, 0));
  check(
    sums.every((v) => Math.abs(v - 1) < 1e-9),
    `NBC-house: each kind's year sums to 1`
  );
  const monthsOf = (w) => {
    const m = new Array(12).fill(0);
    const ends = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
    w.forEach((v, k) => (m[ends.findIndex((e) => Math.floor(k / 24) < e)] += v));
    return m;
  };
  const worst = Math.max(...monthsOf(N.lighting).map((v, i) => Math.abs(v - monthsOf(G.lighting)[i])));
  check(worst < 1e-12, `NBC-house: the lighting's months are G's (worst ${worst.toExponential(1)})`);
  const day0 = Array.from(N.receptacle.slice(0, 24));
  check(day0.indexOf(Math.max(...day0)) === 19, "NBC-house: the receptacles' peak in the hour from 7 p.m.");
}

// 9. S10's Dirt (Andy 2026-12-11): 5 % on every row takes exactly 5 % off the sun through the glass, in the
//    hourly balance and in the monthly ISO 52016-1 heating balance, and only reduces it.
{
  const dirty = (pct) => {
    const b = house("Pt.9 Res. Stick Frame");
    b.internalKWh = 0;
    b.glazing = b.glazing.map((g) => ({ ...g, dirt: pct }));
    return b;
  };
  const hourlySun = (b) => T.HourlyBalance.build(b, station, solar).hours.reduce((s, h) => s + h.phi_sol_extra, 0);
  const monthlySun = (b) => T.CoolingISO52016.heatingYear(b, station.months).months.reduce((s, x) => s + x.qgn, 0);
  const [h0, h5] = [hourlySun(dirty(0)), hourlySun(dirty(5))];
  // the monthly gains also hold the walls' absorbed sun and the sky loss, which dirt on the glass leaves alone:
  // the glass's share is what 100 % dirt removes
  const [m0, m5, m100] = [monthlySun(dirty(0)), monthlySun(dirty(5)), monthlySun(dirty(100))];
  check(Math.abs(h5 / h0 - 0.95) < 1e-12, `hourly: 5 % dirt passes 0.95 of the sun (${(h5 / h0).toFixed(6)})`);
  const glassShare = (m0 - m5) / (m0 - m100);
  check(
    Math.abs(glassShare - 0.05) < 1e-12,
    `monthly ISO: 5 % dirt takes 0.05 of the glass's sun (${glassShare.toFixed(6)})`
  );
  const ted = (pct) => T.CoolingISO52016.heatingYear(dirty(pct), station.months).ted;
  check(ted(5) >= ted(0), "monthly ISO: dirt never lowers the heating need");
}

// 3, 4. The year, each typology, venting off and on; the monthly ISO option beside it.
const rows = [];
for (const typ of ["Pt.9 Res. Stick Frame", "Pt.9 Small Mass Timber", "Pt.3 Concrete"]) {
  const b = house(typ);
  const t0 = Date.now();
  const off = T.HourlyBalance.year(b, station, solar, { venting: false });
  const on = T.HourlyBalance.year(b, station, solar, { venting: true });
  const ms = (Date.now() - t0) / 2;
  const monthly = T.CoolingISO52016.heatingYear(b, station.months).ted;
  rows.push({ typ, off, on, monthly, ms });
  console.log(
    `${typ.padEnd(24)} TED hourly vent off ${off.ted.toFixed(0)}, on ${on.ted.toFixed(0)} kWh ` +
      `(vented ${on.vented.toFixed(0)} kWh; ${off.hoursAboveLimit} h above ${b.setpoint} C with no venting); ` +
      `monthly ISO ${monthly.toFixed(0)} kWh; ${ms.toFixed(0)} ms a year`
  );
  check(off.vented === 0, `${typ}: venting off vents nothing`);
  check(on.ted >= off.ted - 1e-6 && on.vented > 0, `${typ}: venting on raises TED and vents heat`);
}
for (let i = 1; i < rows.length; i++) {
  const [a, b] = [rows[i - 1], rows[i]];
  check(
    b.on.vented <= a.on.vented + 1e-6 && b.on.ted <= a.on.ted + 1e-6,
    `heavier (${b.typ}) vents no more and needs no more heat than ${a.typ}`
  );
}
// 8. A window's own shade (WindowShading, Andy 2026-12-13): a bare geometry gives the unshaded sun to the kWh;
//    an overhang and a reveal raise the heating need; the winter % gives way to the geometry; refusals by name.
{
  const parts = T.SolarISO52010.hourlyParts(
    meta,
    T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length))
  );
  const withParts = { ...solar, parts };
  const run = (b) => T.HourlyBalance.year(b, station, withParts, { venting: false }).ted;
  const plain = run(house("Pt.9 Res. Stick Frame"));
  const bare = house("Pt.9 Res. Stick Frame");
  bare.glazing = bare.glazing.map((g) => ({ ...g, shade: { W: 1.2, H: 1.5 } }));
  const tBare = run(bare);
  check(Math.abs(tBare - plain) < 1e-6, `a bare geometry: TED ${tBare.toFixed(3)} = ${plain.toFixed(3)} kWh unshaded`);
  const shaded = house("Pt.9 Res. Stick Frame");
  shaded.glazing = shaded.glazing.map((g) =>
    g.orientation === "South" ? { ...g, shade: { W: 2, H: 1.5, reveal: 0.2, overhang: { D: 0.6, L: 0.3 } } } : g
  );
  const tShaded = run(shaded);
  check(tShaded > plain, `a south overhang and reveal raise TED: ${plain.toFixed(0)} -> ${tShaded.toFixed(0)} kWh`);
  const pct = house("Pt.9 Res. Stick Frame");
  pct.glazing = shaded.glazing.map((g) => (g.shade ? { ...g, winterShading: 60 } : g));
  check(Math.abs(run(pct) - tShaded) < 1e-6, "a row with a geometry ignores its winter % (the geometry governs)");
  const refusal = (mutate, solarIn) => {
    try {
      const b = house("Pt.9 Res. Stick Frame");
      mutate(b);
      T.HourlyBalance.build(b, station, solarIn);
    } catch (e) {
      return String(e.message);
    }
    return null;
  };
  const r1 = refusal(
    (b) => (b.glazing[0] = { ...b.glazing[0], orientation: "Average", shade: { W: 1, H: 1 } }),
    withParts
  );
  check(!!r1 && /g1/.test(r1) && /Average/.test(r1), `a geometry on an "Average" facing is refused: ${r1}`);
  const r2 = refusal((b) => (b.glazing[0] = { ...b.glazing[0], shade: { W: 1, H: 1 } }), solar);
  check(!!r2 && /g1/.test(r2) && /parts/.test(r2), `a geometry without the solar parts is refused: ${r2}`);
  const r3 = refusal(
    (b) => (b.glazing[0] = { ...b.glazing[0], shade: { W: 0, H: 1.5, overhang: { D: 0.6 } } }),
    withParts
  );
  check(!!r3 && /g1/.test(r3) && /W and H/.test(r3), `a geometry with no glass width is refused: ${r3}`);
}

// 9. Mechanical cooling to S03's cooling set point (h_24, b.setpoint), opts.cooling: off by default (TED and the
//    year as before); on, the operative never ends an hour above the set point and the energy closes; heating off
//    (ASHRAE 140's separate cooling run) heats nothing; no set point is refused by name.
{
  const b = house("Pt.9 Res. Stick Frame");
  const base = T.HourlyBalance.year(b, station, solar, { venting: false });
  const off = T.HourlyBalance.year(b, station, solar, { venting: false, cooling: false });
  const on = T.HourlyBalance.year(b, station, solar, { venting: false, cooling: true });
  const coolRun = T.HourlyBalance.year(b, station, solar, { venting: false, cooling: true, heating: false });
  check(base.cooling === 0 && off.ted === base.ted, `cooling off by default: no cooling, TED unchanged (${base.ted.toFixed(1)} kWh)`);
  check(on.cooling > 0, `cooling on: ${on.cooling.toFixed(0)} kWh removed at ${b.setpoint} C`);
  check(on.ted >= base.ted - 1e-6, `cooling on never lowers the heating need (${base.ted.toFixed(0)} -> ${on.ted.toFixed(0)} kWh)`);
  check(coolRun.ted === 0 && coolRun.cooling > 0, `heating off: no heating, cooling ${coolRun.cooling.toFixed(0)} kWh`);
  const { model: m, hours } = T.HourlyBalance.build(b, station, solar);
  let worst = -Infinity;
  T.HourlyISO52016.runIdeal(m, hours, { cooling: true }, (i, r) => (worst = Math.max(worst, r.op - hours[i].theta_C_set)));
  check(worst < 1e-6, `cooling on: the operative never ends an hour above the set point (worst ${worst.toExponential(1)} K)`);
  let ventCool = 0;
  T.HourlyISO52016.runIdeal(m, hours, { cooling: true, venting: true }, (i, r) => r.vent > 0 && r.cool > 0 && ventCool++);
  check(ventCool === 0, "venting first: an hour that vents to the set point needs no cooling");
  let r = null;
  try {
    T.HourlyBalance.year({ ...b, setpoint: undefined }, station, solar, { cooling: true });
  } catch (e) {
    r = e.message;
  }
  check(!!r && /h_24/.test(r), `cooling with no set point is refused: ${r}`);
}

// 10. The building's thermal capacity is the monthly balance's, C_m (S05's typology) x floor area, for every
//     typology (Andy 2026-12-13): C_int plus the elements' kappa, per m2 of floor, equals CM_PER_AREA's value.
for (const typ of ["Very Light Framing", "Pt.9 Res. Stick Frame", "Pt.9 Small Mass Timber", "Pt.3 Concrete"]) {
  const b = house(typ);
  const { model: m } = T.HourlyBalance.build(b, station, solar);
  const C = m.zone.C_int + m.elements.reduce((s, e) => s + e.A * e.kappa_pl.reduce((a, k) => a + k, 0), 0);
  const cm = T.CoolingISO52016.cmPerArea(typ);
  check(Math.abs(C / b.floorArea - cm) < 1e-6 * cm, `${typ}: hourly capacity ${(C / b.floorArea / 1000).toFixed(1)} kJ/m2K of floor = monthly C_m ${cm / 1000}`);
}
{
  let r = null;
  try {
    T.HourlyBalance.build({ ...house("Pt.9 Res. Stick Frame"), floorArea: 0 }, station, solar);
  } catch (e) {
    r = e.message;
  }
  check(!!r && /floor area/.test(r), `no floor area is refused: ${r}`);
}

// 11. The thermostat (opts.control): operative by default (V14), as before; "air" (ASHRAE 140 §12.2.1.13) holds the
//     air node at the set points, never ends an hour below heating or above cooling; an unknown control is refused.
{
  const b = house("Pt.9 Res. Stick Frame");
  const op = T.HourlyBalance.year(b, station, solar, { venting: false });
  const opNamed = T.HourlyBalance.year(b, station, solar, { venting: false, control: "operative" });
  const air = T.HourlyBalance.year(b, station, solar, { venting: false, control: "air" });
  check(op.ted === opNamed.ted, `control: operative by default (TED ${op.ted.toFixed(1)} kWh)`);
  check(air.ted > 0 && air.ted !== op.ted, `control air: TED ${air.ted.toFixed(0)} kWh (operative ${op.ted.toFixed(0)})`);
  const { model: m, hours } = T.HourlyBalance.build(b, station, solar);
  let lo = Infinity;
  let hi = -Infinity;
  T.HourlyISO52016.runIdeal(m, hours, { control: "air", cooling: true }, (i, r) => {
    lo = Math.min(lo, r.air - hours[i].theta_H_set);
    hi = Math.max(hi, r.air - hours[i].theta_C_set);
  });
  check(lo > -1e-6 && hi < 1e-6, `control air: the air stays between the set points (${lo.toExponential(1)}, ${hi.toExponential(1)} K)`);
  let r = null;
  try {
    T.HourlyBalance.year(b, station, solar, { control: "mean radiant" });
  } catch (e) {
    r = e.message;
  }
  check(!!r && /control/.test(r), `an unknown control is refused: ${r}`);
}

// the share of a year's sun through the glass that left by the glass again (checks 12 and 15)
const share = (hs) => {
  const inRoom = hs.reduce((t, x) => t + x.phi_sol_extra, 0);
  const left = hs.reduce((t, x) => t + x.phi_sol_out, 0);
  return left / (inRoom + left);
};

// 12. The sun through the glass (plan item 3a, Andy 2026-12-14): its radiant share reaches no window or door and
//     the massive elements by area; 2 % of the glass's sun leaves back through it, so none of that reaches the room.
{
  const b = house("Pt.9 Res. Stick Frame");
  const { model: m, hours } = T.HourlyBalance.build(b, station, solar);
  const z = m.zone;
  const H = T.HourlyISO52016;
  check(Math.abs(share(hours) - 0.02) < 1e-12, `2 % of the glass's sun leaves by it again (${(100 * share(hours)).toFixed(4)} %)`);
  const sum = z.sol_share.reduce((s, x) => s + x, 0);
  const onW = m.elements.filter((e, k) => e.subtype === "W" && z.sol_share[k] !== 0).length;
  check(Math.abs(sum - 1) < 1e-12 && onW === 0, `the radiant sun: shares sum to ${sum.toFixed(12)}, ${onW} on a window or door`);
  // one hour's right-hand side with the sun through the glass alone, less the same hour without it
  const sunny = hours.reduce((best, x) => (x.phi_sol_extra > best.phi_sol_extra ? x : best), hours[0]);
  const h = { ...sunny, phi_int: 0, I_sol: sunny.I_sol.map(() => 0) };
  const old = new Float64Array(m.n).fill(20);
  const lit = H.rhs(m, h, old, 0, 0);
  const dark = H.rhs(m, { ...h, phi_sol_extra: 0 }, old, 0, 0);
  let reached = lit[0] - dark[0];
  let onPanes = 0;
  let offArea = 0;
  const massive = m.elements.filter((e) => e.subtype !== "W").reduce((s, e) => s + e.A, 0);
  const rad = (1 - z.f_sol_c) * h.phi_sol_extra;
  m.elements.forEach((e, k) => {
    const j = m.first[k] + e.n_nodes - 1;
    const d = (lit[j] - dark[j]) * e.A;
    reached += d;
    if (e.subtype === "W") onPanes += Math.abs(d);
    else offArea = Math.max(offArea, Math.abs(d / e.A - rad / massive));
  });
  check(h.phi_sol_extra > 0, `the hour has sun through the glass (${h.phi_sol_extra.toFixed(0)} W)`);
  check(
    Math.abs(reached - h.phi_sol_extra) < 1e-6 && onPanes === 0 && offArea < 1e-9,
    `the hour's sun reaches the room whole (${(reached / h.phi_sol_extra).toFixed(6)}), ${onPanes} W on the panes, by area within ${offArea.toExponential(1)} W/m2`
  );
  // the months say what reached the room and what left, and the two make the sun through the glass
  const y = T.HourlyBalance.year(b, station, solar, { venting: false });
  const inRoom = y.months.reduce((t, mo) => t + mo.gainsSolar, 0);
  const out = y.months.reduce((t, mo) => t + mo.solarOut, 0);
  check(
    Math.abs(out / (inRoom + out) - 0.02) < 1e-12,
    `the year's sun: ${inRoom.toFixed(0)} kWh reach the room, ${out.toFixed(0)} kWh leave (${((100 * out) / (inRoom + out)).toFixed(2)} %)`
  );
  // a wrong share is refused by name, never run
  const refused = (zone) => {
    try {
      H.model({ ...z, ...zone }, m.elements);
      return null;
    } catch (e) {
      return e.message;
    }
  };
  const s1 = refused({ sol_share: z.sol_share.slice(1) });
  const s2 = refused({ sol_share: z.sol_share.map((x) => x * 0.9) });
  check(!!s1 && /sol_share/.test(s1), `a sol_share short of an element is refused: ${s1}`);
  check(!!s2 && /sol_share/.test(s2), `a sol_share not summing to 1 is refused: ${s2}`);
}

// 15. SOL_OUT on the glass alone (the review of #258), monthly and hourly: a typed window keeps 1 - SOL_OUT of its
//     sun; a door all of its own (its SHGC is an opaque door's sol-air share); a product its frame's whole and its
//     glass's less SOL_OUT; the two balances take the same share off each row.
{
  const ISO = T.CoolingISO52016;
  const OUT = ISO.SOL_OUT;
  const product = { g: 0.5, share: 0.75, uf: 1.2, alpha: 0.6, ug: 1.1 };
  // the hourly balance takes a product's glass at the sun's angle (WindowAngle.js, #259): it needs the solar parts
  const parts = T.SolarISO52010.hourlyParts(
    meta,
    T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length))
  );
  const withParts = { ...solar, parts };
  const rows = {
    typed: { key: "g1", A: 12, shgc: 0.45, winterShading: 0, orientation: "South" },
    door: { key: "d1", A: 2, shgc: 0.3, winterShading: 0, orientation: "South", door: true },
    product: { key: "p1", A: 3, shgc: 0.6, winterShading: 0, orientation: "South", product }
  };
  const withRow = (row, solOut) => ({ ...house("Pt.9 Res. Stick Frame"), glazing: row ? [row] : [], solOut });
  const qgn = (b) => ISO.heatingYear(b, station.months).months.reduce((t, x) => t + x.qgn, 0);
  const bare = qgn(withRow(null, 0));
  for (const [kind, row] of Object.entries(rows)) {
    const want = ISO.solarFactor(row, { aSol: 0.6 }, ISO.F_W, OUT) / ISO.solarFactor(row, { aSol: 0.6 }, ISO.F_W, 0);
    const monthly = (qgn(withRow(row, OUT)) - bare) / (qgn(withRow(row, 0)) - bare);
    const hs = T.HourlyBalance.build(withRow(row, OUT), station, withParts).hours;
    const hourly = 1 - share(hs);
    // hourly, a product's glass is at its angle and its frame at normal incidence: SOL_OUT of the glass's sun alone
    let hourlyWant = want;
    if (row.product) {
      const ang = T.WindowAngle.hourly(row.orientation, product.ug, product.g, parts);
      const glassOnly = product.g * product.share;
      const frame = ISO.solarFactor(row, { aSol: 0.6 }, 1, 0) - glassOnly;
      let G = 0;
      let F = 0;
      hs.forEach((h, j) => {
        const k = j < 744 ? 8760 - 744 + j : j - 744;
        G += glassOnly * ang.sun[k];
        F += frame * ang.open[k];
      });
      hourlyWant = 1 - (OUT * G) / (G + F);
    }
    check(
      Math.abs(monthly - want) < 1e-12 && Math.abs(hourly - hourlyWant) < 1e-12,
      `a ${kind} row keeps ${want.toFixed(6)} of its sun monthly (${monthly.toFixed(6)}), ${hourlyWant.toFixed(6)} hourly (${hourly.toFixed(6)})`
    );
  }
  check(
    Math.abs(ISO.solarFactor(rows.door, { aSol: 0.6 }, ISO.F_W, OUT) - 0.3) < 1e-12,
    "the door keeps all of its sun"
  );
}

// 13. A row whose product states its glass (the integration plan's item 4, Andy 2026-12-14): its glass takes the sun at
//     its angle (WindowAngle.js) in place of F_W, its frame the sun at normal incidence, hour by hour, under its own
//     shade where it has one; a product without its glass's Ug, or with no solar parts, is refused by name.
{
  const parts = T.SolarISO52010.hourlyParts(
    meta,
    T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length))
  );
  const withParts = { ...solar, parts };
  const WA = T.WindowAngle;
  const ISO = T.CoolingISO52016;
  const product = { g: 0.5, share: 0.75, uf: 1.2, alpha: 0.6, ug: 1.1 };
  const geom = { W: 1.2, H: 1.5, overhang: { D: 0.6, L: 0.2 } };
  let worst = 0;
  for (const shade of [null, geom]) {
    const b = house("Pt.9 Res. Stick Frame");
    const without = { ...b, glazing: b.glazing.filter((g) => g.key !== "g1") };
    b.glazing[0] = { ...b.glazing[0], dirt: 5, product, ...(shade ? { shade } : {}) };
    const a = T.HourlyBalance.build(b, station, withParts).hours;
    const o = T.HourlyBalance.build(without, station, withParts).hours;
    const g = b.glazing[0];
    const sh = shade ? T.WindowShading.hourly(shade, "sol_S", 0, parts) : undefined;
    const ang = WA.hourly("South", product.ug, product.g, parts, sh);
    const glassOnly = product.g * product.share * 0.95;
    const frame = ISO.solarFactor(g, b, 1, 0) - glassOnly;
    for (let j = 744; j < a.length; j++) {
      const k = j - 744;
      // the glass less the sun that leaves by it again (SOL_OUT, #258), the frame whole
      const want = g.A * (glassOnly * (1 - ISO.SOL_OUT) * ang.sun[k] + frame * ang.open[k]);
      worst = Math.max(worst, Math.abs(a[j].phi_sol_extra - o[j].phi_sol_extra - want));
    }
  }
  check(worst < 1e-6, `a product's glass at its angle, its frame at normal incidence, bare and under an overhang (worst ${worst.toExponential(1)} W)`);
  const b = house("Pt.9 Res. Stick Frame");
  const flat = T.HourlyBalance.year(b, station, withParts, { venting: false }).ted;
  b.glazing[0] = { ...b.glazing[0], product };
  const angled = T.HourlyBalance.year(b, station, withParts, { venting: false }).ted;
  console.log(`  TED with g1 on F_W at its SHGC ${flat.toFixed(0)} kWh; on its product at the angle ${angled.toFixed(0)} kWh`);
  const refused = (mutate, sol) => {
    const c = house("Pt.9 Res. Stick Frame");
    mutate(c);
    try {
      T.HourlyBalance.build(c, station, sol);
      return null;
    } catch (e) {
      return e.message;
    }
  };
  const r1 = refused((c) => (c.glazing[0] = { ...c.glazing[0], product: { ...product, ug: undefined } }), withParts);
  const r2 = refused((c) => (c.glazing[0] = { ...c.glazing[0], product }), solar);
  check(!!r1 && /g1/.test(r1) && /Ug/.test(r1), `a product without its glass's Ug is refused: ${r1}`);
  check(!!r2 && /g1/.test(r2) && /parts/.test(r2), `a product without the solar parts is refused: ${r2}`);
}

// 14. yearSet (the review of #254): the year, the no-gains twin and the no-ventilation year from ONE build, each
//     equal to year() on the building so changed; and the time each takes.
{
  const b = house("Pt.9 Res. Stick Frame");
  const t0 = Date.now();
  const set = T.HourlyBalance.yearSet(b, station, solar);
  const tSet = Date.now() - t0;
  const t1 = Date.now();
  const year = T.HourlyBalance.year(b, station, solar);
  const noGains = T.HourlyBalance.year(
    {
      ...b,
      internalKWh: 0,
      internalMonthsKWh: new Array(12).fill(0),
      internalHourly: undefined,
      glazing: b.glazing.map((g) => ({ ...g, A: 0 }))
    },
    station,
    solar
  );
  const envelope = T.HourlyBalance.year(b, station, solar, { ventilation: false });
  const tThree = Date.now() - t1;
  let worst = 0;
  for (const [a, c] of [
    [set.year, year],
    [set.noGains, noGains],
    [set.envelope, envelope]
  ]) {
    worst = Math.max(worst, Math.abs(a.ted - c.ted), Math.abs(a.vented - c.vented));
    a.months.forEach((m, i) => (worst = Math.max(worst, Math.abs(m.heat - c.months[i].heat))));
  }
  check(worst < 1e-9, `yearSet = year() three times, to ${worst.toExponential(1)} kWh (${tSet} ms against ${tThree} ms)`);
}

// 16. The seasons of S10's shading %
{
  const b = house("Pt.9 Res. Stick Frame");
  b.summerDays = 120;
  b.glazing[1] = { ...b.glazing[1], winterShading: 10, summerShading: 50 };
  const without = { ...b, glazing: b.glazing.filter((g) => g.key !== "g2") };
  const a = T.HourlyBalance.build(b, station, solar).hours;
  const o = T.HourlyBalance.build(without, station, solar).hours;
  const g = b.glazing[1];
  const ISO = T.CoolingISO52016;
  const factor = ISO.solarFactor(g, b, ISO.F_W, ISO.SOL_OUT);
  const summer = T.WindowShading.summerOf(120);
  let worst = 0;
  let summerHours = 0;
  for (let j = 744; j < a.length; j++) {
    const k = j - 744;
    const isSummer = summer(Math.floor(k / 24) + 1);
    if (isSummer) summerHours++;
    const want = g.A * factor * (isSummer ? 0.5 : 0.9) * solar.sol_N[k];
    worst = Math.max(worst, Math.abs(a[j].phi_sol_extra - o[j].phi_sol_extra - want));
  }
  check(worst < 1e-6 && summerHours === 120 * 24, `the summer % on S03's ${summerHours / 24} cooling days, the winter % on the rest (worst ${worst.toExponential(1)} W)`);
  let why = null;
  try {
    T.HourlyBalance.build({ ...b, summerDays: undefined }, station, solar);
  } catch (e) {
    why = e.message;
  }
  check(!!why && /g2/.test(why) && /m_19/.test(why), `summer and winter % differ with no cooling days: refused (${why})`);
  const same = house("Pt.9 Res. Stick Frame");
  same.glazing[1] = { ...same.glazing[1], winterShading: 30, summerShading: 30 };
  let ok = true;
  try {
    T.HourlyBalance.build(same, station, solar);
  } catch {
    ok = false;
  }
  check(ok, "a row whose two % agree needs no cooling days");
}

// 17. One cache for the angle, one name on a refusal
{
  const parts = T.SolarISO52010.hourlyParts(meta, T.SolarISO52010.unpack(solBuf.buffer.slice(solBuf.byteOffset, solBuf.byteOffset + solBuf.length)));
  const WA = T.WindowAngle;
  const first = WA.forWindow("x", parts, "South", 1.1, 0.5);
  const again = WA.forWindow("x", parts, "South", 1.1, 0.5);
  const direct = WA.hourly("South", 1.1, 0.5, parts);
  let worst = 0;
  for (let k = 0; k < 8760; k++) worst = Math.max(worst, Math.abs(first.hours.sun[k] - direct.sun[k]));
  check(first === again && worst === 0, "forWindow's hours are hourly()'s, and a second call is the cached one");
  const b = house("Pt.9 Res. Stick Frame");
  b.glazing[0] = { ...b.glazing[0], product: { g: 0.5, share: 0.75, uf: 1.2, alpha: 0.6, ug: 1.1 }, shade: { W: 0, H: 1.5 } };
  let why = "";
  try {
    T.HourlyBalance.build(b, { ...station, id: "x" }, { ...solar, parts });
  } catch (e) {
    why = e.message;
  }
  check((why.match(/HourlyBalance:/g) || []).length === 1 && /g1/.test(why), `a product row's shade refused, named once: ${why}`);
}

// 18. The heating's convective share (opts.heatingConvective, f_H_c): 0.5 where not given, as before; under an air
//     thermostat a 100 % convective system (ASHRAE 140 §12.2.1.13) needs less heat than one half radiant, which
//     warms the surfaces above the air it holds; a share outside 0..1 is refused by name.
{
  const b = house("Pt.9 Res. Stick Frame");
  const Y = (o) => T.HourlyBalance.year(b, station, solar, { venting: false, control: "air", ...o });
  const dflt = Y({});
  const half = Y({ heatingConvective: 0.5 });
  const conv = Y({ heatingConvective: 1 });
  const rad = Y({ heatingConvective: 0 });
  check(dflt.ted === half.ted, `heating convective: 0.5 where not given (TED ${dflt.ted.toFixed(1)} kWh)`);
  check(
    conv.ted < half.ted && half.ted < rad.ted,
    `air thermostat: all convective ${conv.ted.toFixed(0)} < half ${half.ted.toFixed(0)} < all radiant ${rad.ted.toFixed(0)} kWh`
  );
  const { model: m } = T.HourlyBalance.build(b, station, solar, { heatingConvective: 1 });
  check(m.zone.f_H_c === 1 && m.zone.f_C_c === 1, "f_H_c is the share given; the cooling stays all convective");
  for (const bad of [1.2, -0.1, "1", null]) {
    let r = null;
    try {
      T.HourlyBalance.build(b, station, solar, { heatingConvective: bad });
    } catch (e) {
      r = e.message;
    }
    check(!!r && /heatingConvective/.test(r), `a convective share of ${JSON.stringify(bad)} is refused: ${r}`);
  }
}

// 19. Interior partitions (opts.partitionArea, both faces): none where not given, as before; one adiabatic element
//     that takes its share of the capacity and of the sun by area; the building's capacity is unchanged; energy
//     closes every hour with it; an area that is not a number >= 0 is refused by name.
{
  const b = house("Pt.9 Res. Stick Frame");
  const none = T.HourlyBalance.build(b, station, solar);
  const zero = T.HourlyBalance.build(b, station, solar, { partitionArea: 0 });
  const withP = T.HourlyBalance.build(b, station, solar, { partitionArea: 150 });
  check(
    none.model.elements.length === zero.model.elements.length && !none.model.elements.some((e) => e.subtype === "AD"),
    "partitions: none where not given, none at 0"
  );
  const part = withP.model.elements.filter((e) => e.subtype === "AD");
  check(part.length === 1 && part[0].A === 150 && part[0].F_sk === 0, "partitions: one adiabatic element of the area given, no sky");
  const cap = (m) => m.zone.C_int + m.elements.reduce((s, e) => s + e.A * e.kappa_pl.reduce((a, k) => a + k, 0), 0);
  check(
    Math.abs(cap(withP.model) - cap(none.model)) < 1e-6 * cap(none.model),
    `partitions: the building's capacity is unchanged (${(cap(withP.model) / 1e6).toFixed(3)} MJ/K)`
  );
  const sh = withP.model.zone.sol_share;
  const k = withP.model.elements.findIndex((e) => e.subtype === "AD");
  const massive = withP.model.elements.filter((e) => e.subtype !== "W").reduce((s, e) => s + e.A, 0);
  check(
    Math.abs(sh.reduce((s, x) => s + x, 0) - 1) < 1e-12 && Math.abs(sh[k] - 150 / massive) < 1e-12,
    `partitions: ${(100 * sh[k]).toFixed(1)} % of the radiant sun, their share of the massive surface`
  );
  check(
    Math.abs(withP.model.zone.A_tot - none.model.zone.A_tot - 150) < 1e-9,
    "partitions: the room's surface (A_tot) grows by their area"
  );
  // energy closes: over a settled year the heat put in equals the heat lost, so the adiabatic element keeps none
  const yN = T.HourlyBalance.year(b, station, solar, { venting: false, control: "air", heatingConvective: 1 });
  const yP = T.HourlyBalance.year(b, station, solar, { venting: false, control: "air", heatingConvective: 1, partitionArea: 150 });
  check(
    Number.isFinite(yP.ted) && yP.ted > 0 && Math.abs(yP.ted - yN.ted) < 0.2 * yN.ted,
    `partitions: TED ${yN.ted.toFixed(0)} -> ${yP.ted.toFixed(0)} kWh (air thermostat, convective heating)`
  );
  // energy closes every hour with them (check 1's balance; an adiabatic element has no outdoor side to lose by)
  let worst = 0;
  {
    const opts = { control: "air", heatingConvective: 1, partitionArea: 150 };
    const { model: m, hours } = T.HourlyBalance.build(b, station, solar, opts);
    const z = m.zone;
    let old = new Float64Array(m.n).fill(20);
    T.HourlyISO52016.runIdeal(m, hours, { venting: true, control: "air" }, (i, r) => {
      const h = hours[i];
      const th = r.theta;
      let stored = (z.C_int * (th[0] - old[0])) / h.dt;
      let gains = r.heat - r.vent + h.phi_int + h.phi_sol_extra;
      let losses = h.H_ve * (th[0] - h.theta_sup) + z.H_tb * (th[0] - h.theta_e);
      m.elements.forEach((e, j0) => {
        for (let p = 0; p < e.n_nodes; p++) {
          const j = m.first[j0] + p;
          stored += (e.A * e.kappa_pl[p] * (th[j] - old[j])) / h.dt;
          gains += e.A * e.a_sol_pl[p] * h.I_sol[j0];
        }
        const j1 = m.first[j0];
        if (e.subtype === "GR") losses += (e.A * (th[j1] - e.theta_gr)) / e.R_gr_ve;
        else if (e.subtype !== "AD") losses += e.A * ((e.h_ce + e.h_re) * (th[j1] - h.theta_e) + e.F_sk * e.h_re * z.delta_theta_er);
      });
      worst = Math.max(worst, Math.abs(gains - losses - stored));
      old = th;
    });
  }
  check(worst < 1e-6, `partitions: energy closes every hour with them, losing nothing by them (worst ${worst.toExponential(1)} W)`);
  for (const bad of [-1, "150", NaN]) {
    let r = null;
    try {
      T.HourlyBalance.build(b, station, solar, { partitionArea: bad });
    } catch (e) {
      r = e.message;
    }
    check(!!r && /partitionArea/.test(r), `a partition area of ${String(bad)} is refused: ${r}`);
  }
}

// 20. The heat recovery's bypass (opts.bypass, O5-V9): off by default (the year as before, no `bypass` in its
//     months); on, it takes heat only in an hour when the room is above the cooling set point and the outdoor air
//     below it, never brings the room under the set point, and at its cap leaves the hour's temperatures those of
//     the same hour solved with no recovery; the energy closes every hour with it; cooling never rises by it; a
//     house with no recovery bypasses nothing.
{
  const b = { ...house("Pt.9 Res. Stick Frame"), ventLs: 120, hrvPercent: 85 };
  const HB = T.HourlyBalance;
  const HI = T.HourlyISO52016;
  const base = HB.year(b, station, solar, { venting: false, cooling: true });
  const off = HB.year(b, station, solar, { venting: false, cooling: true, bypass: false });
  const on = HB.year(b, station, solar, { venting: false, cooling: true, bypass: true });
  check(
    off.ted === base.ted && off.cooling === base.cooling && base.bypassed === undefined && !("bypass" in base.months[0]),
    `bypass off by default: the year as before (cooling ${base.cooling.toFixed(0)} kWh)`
  );
  check(
    on.bypassed > 0 && on.cooling < base.cooling,
    `bypass on: ${on.bypassed.toFixed(0)} kWh leaves by the bypass, cooling ${base.cooling.toFixed(0)} -> ${on.cooling.toFixed(0)} kWh`
  );
  check(on.ted >= base.ted - 1e-6, `bypass on never lowers the heating need (${base.ted.toFixed(1)} -> ${on.ted.toFixed(1)} kWh)`);
  const { model: m, hours } = HB.build(b, station, solar);
  const z = m.zone;
  let old = new Float64Array(m.n).fill(20);
  let wrongHour = 0;
  let under = 0;
  let capped = 0;
  let worstCap = 0;
  let worstClose = 0;
  HI.runIdeal(m, hours, { bypass: true }, (i, r) => {
    const h = hours[i];
    const th = r.theta;
    if (r.bypass > 0) {
      if (!(h.theta_e < h.theta_C_set)) wrongHour++;
      if (r.op < h.theta_C_set - 1e-9) under++;
      if (r.op > h.theta_C_set + 1e-6) {
        // at the cap: the hour solved on the whole ventilation flow, from the same start
        capped++;
        const full = HI.solve(HI.matrix(m, h.H_ve_bypass, h.dt), HI.rhs(m, { ...h, H_ve: h.H_ve_bypass }, old, 0, 0), m.n);
        for (let j = 0; j < m.n; j++) worstCap = Math.max(worstCap, Math.abs(full[j] - th[j]));
      }
    }
    let stored = (z.C_int * (th[0] - old[0])) / h.dt;
    let gains = r.heat - r.vent - r.bypass + h.phi_int + h.phi_sol_extra;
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
    old = Float64Array.from(th);
  });
  check(wrongHour === 0, "bypass: only in an hour with the outdoor air below the cooling set point");
  check(under === 0, "bypass: never brings the room under the cooling set point");
  check(
    capped > 0 && worstCap < 1e-8,
    `bypass at its cap (${capped} hours): the temperatures of the hour solved with no recovery (worst ${worstCap.toExponential(1)} K)`
  );
  check(worstClose < 1e-6, `bypass: energy closes every hour (worst ${worstClose.toExponential(2)} W)`);
  const none = HB.year({ ...b, hrvPercent: 0 }, station, solar, { venting: false, cooling: true, bypass: true });
  const noneOff = HB.year({ ...b, hrvPercent: 0 }, station, solar, { venting: false, cooling: true });
  check(
    none.bypassed === 0 && none.cooling === noneOff.cooling,
    "a house with no heat recovery bypasses nothing: its cooling as without the option"
  );
  // for the record (no check: the recovery kept in the hot hours saves cooling, and kept in the cool ones stores heat)
  console.log(`     cooling: recovery all year ${base.cooling.toFixed(0)}, bypassed ${on.cooling.toFixed(0)}, no recovery at all ${none.cooling.toFixed(0)} kWh`);
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
