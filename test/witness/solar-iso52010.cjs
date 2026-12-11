// O4-VENTING Phase 1 (V3, Andy 2026-12-11): the JS port of ISO 52010-1 / Perez (src/core/SolarISO52010.js)
// against every station's hourly solar (climate/stations/<id>.sol). Node only, no browser:
//   node test/witness/solar-iso52010.cjs
// 1. CWEC 2020 stations: the port's monthly sums equal the station table's sol_* (rounded to 0.01 kWh/m²).
// 2. Every station (NASA POWER and the local ASHRAE 140 test sites too): the port equals the Python
//    (tools/climate/solar_hourly.py) on the same .sol, month by month, to 1e-6 kWh/m².
// At a POWER station the table is the 20-year mean and the .sol a composite typical year, so check 1 does
// not apply there; the spread is reported, not tested.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "../..");
const DIR = path.join(ROOT, "climate/stations");
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "src/core/SolarISO52010.js"), "utf8"), ctx);
const S = ctx.window.TEUI.SolarISO52010;

const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".json") && fs.existsSync(path.join(DIR, f.replace(/\.json$/, ".sol"))))
  .map((f) => path.join(DIR, f));
const py = JSON.parse(
  execFileSync("python3", ["-I", path.join(ROOT, "tools/climate/solar_hourly.py"), ...files], {
    maxBuffer: 64 << 20
  }).toString()
);

let fails = 0;
let worstTable = 0;
let worstPy = 0;
let powerSpread = 0;
let cwec = 0;
for (const f of files) {
  const st = JSON.parse(fs.readFileSync(f, "utf8"));
  if (!Number.isFinite(st.tz)) {
    console.log(`FAIL ${st.id}: no tz in its .json`);
    fails++;
    continue;
  }
  const buf = fs.readFileSync(f.replace(/\.json$/, ".sol"));
  const sol = S.unpack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const js = S.monthly(st, sol);
  for (const [key] of S.SURFACES) {
    for (let m = 0; m < 12; m++) {
      const dPy = Math.abs(js[key][m] - py[st.id][key][m]);
      worstPy = Math.max(worstPy, dPy);
      if (dPy > 1e-6) {
        console.log(`FAIL ${st.id} ${key}[${m}]: JS ${js[key][m]} vs Python ${py[st.id][key][m]}`);
        fails++;
      }
      const dTable = Math.abs(js[key][m] - st.months[key][m]);
      if (st.source === "CWEC 2020") {
        worstTable = Math.max(worstTable, dTable);
        if (dTable > 0.005 + 1e-9) {
          console.log(`FAIL ${st.id} ${key}[${m}]: JS ${js[key][m].toFixed(4)} vs table ${st.months[key][m]}`);
          fails++;
        }
      } else if (st.source.startsWith("NASA POWER")) {
        powerSpread = Math.max(powerSpread, dTable);
      }
    }
  }
  if (st.source === "CWEC 2020") cwec++;
}
console.log(
  `${files.length} stations (${cwec} CWEC). JS vs Python: worst ${worstPy.toExponential(2)} kWh/m². ` +
    `JS vs table at CWEC: worst ${worstTable.toFixed(4)}. POWER typical year vs its 20-year table: ` +
    `worst ${powerSpread.toFixed(1)} kWh/m² in a month (reported, not tested).`
);
console.log(fails ? `${fails} FAIL` : "ALL MATCH");
process.exit(fails ? 1 : 0);
