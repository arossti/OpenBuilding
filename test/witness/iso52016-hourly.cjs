// O4-VENTING Phase 2 (V12, Andy 2026-12-11): src/core/HourlyISO52016.js against the EPB Center's
// ISO 52016-1 workbook, hour by hour. The oracle is the workbook's stored hourly run, exported by
// tools/climate/iso52016_hourly_oracle.py and held locally (never in this repo):
//   node test/witness/iso52016-hourly.cjs ~/Documents/OpenBuilding/climate-data/oracles/iso52016_hourly_athens.json
// Checks every step (December warm-up included): heating/cooling load, operative, air and mean
// radiant temperatures; then the year's heating and cooling needs (the steps after the warm-up).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "src/core/HourlyISO52016.js"), "utf8"), ctx);
const H = ctx.window.TEUI.HourlyISO52016;

const file = process.argv[2];
if (!file) {
  console.error("usage: node test/witness/iso52016-hourly.cjs <oracle.json>");
  process.exit(2);
}
const o = JSON.parse(fs.readFileSync(file, "utf8"));
const K = Object.fromEntries(o.keys.map((k, i) => [k, i]));
const hours = o.hours.map((r) => ({
  dt: r[K.dt],
  month: r[K.month],
  theta_e: r[K.theta_e],
  theta_sup: r[K.theta_e],
  H_ve: r[K.H_ve],
  phi_int: r[K.phi_int],
  I_sol: r[K.I_sol],
  theta_H_set: r[K.theta_H_set],
  theta_C_set: r[K.theta_C_set]
}));
const m = H.model(o.zone, o.elements);
const WARM = 744;
const TOL_T = 1e-6; // degrees C
const TOL_P = 1e-3; // W: the macro pivots fully (Gauss-Jordan), this module partially; rounding differs at ~1e-7 of the load
const worst = { phi: [0, 0], op: [0, 0], air: [0, 0], mrt: [0, 0] };
let heat = [0, 0];
let cool = [0, 0];
const t0 = Date.now();
H.run(m, hours, (i, r) => {
  const w = o.hours[i];
  const d = {
    phi: Math.abs(r.phiHC - w[K.phi_HC]),
    op: Math.abs(r.op - w[K.theta_op]),
    air: Math.abs(r.air - w[K.theta_air]),
    mrt: Math.abs(r.mrt - w[K.theta_mrt])
  };
  for (const k in d) if (d[k] > worst[k][0]) worst[k] = [d[k], i + 1];
  if (i >= WARM) {
    if (r.phiHC > 0) heat[0] += r.phiHC;
    else cool[0] += r.phiHC;
    if (w[K.phi_HC] > 0) heat[1] += w[K.phi_HC];
    else cool[1] += w[K.phi_HC];
  }
});
const ms = Date.now() - t0;
const fmt = (k) => `${worst[k][0].toExponential(2)} (step ${worst[k][1]})`;
console.log(`${o.source}: ${o.elements.length} elements, ${m.n} nodes, ${hours.length} steps, ${ms} ms`);
console.log(`worst |d|: phi_HC ${fmt("phi")} W, op ${fmt("op")}, air ${fmt("air")}, mrt ${fmt("mrt")} C`);
console.log(
  `year: heating ${(heat[0] / 1000).toFixed(3)} kWh (workbook ${(heat[1] / 1000).toFixed(3)}), ` +
    `cooling ${(cool[0] / 1000).toFixed(3)} kWh (workbook ${(cool[1] / 1000).toFixed(3)})`
);
const ok = worst.phi[0] <= TOL_P && worst.op[0] <= TOL_T && worst.air[0] <= TOL_T && worst.mrt[0] <= TOL_T;
console.log(ok ? "ALL MATCH" : "MISMATCH");
process.exit(ok ? 0 : 1);
