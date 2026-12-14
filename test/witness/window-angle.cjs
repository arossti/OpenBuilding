// src/core/WindowAngle.js: a window's solar transmittance by the sun's angle (EnergyPlus's simple glazing
// system, WindowManager.cc TransAndReflAtPhi; the integration plan's item 4), in node:
//   node test/witness/window-angle.cjs [station id, default 6158355 Toronto]
// Checks:
//  1. the ten curves as EnergyPlus writes them, at three angles; tau = 1 at the normal, 0 at grazing;
//  2. the 28 cells join: tau is continuous across every U and SHGC threshold (so the blends take their
//     arguments in EnergyPlus's order: a swapped corner would jump at a cell's edge);
//  3. the cells pick the curve the glazing is: a single clear pane is A, a clear double E, a low-e triple J;
//  4. the hemispherical mean, against an independent fine sum, and as EnergyPlus's own 10-degree average;
//  5. a station's year: the hourly sun after angle is the normal sun x tau, hour by hour; the monthly factor is
//     below 1, lower for a south window in June than in December, and a shade's sun is never raised;
//  6. refusals by name.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
for (const f of ["SolarISO52010", "WindowShading", "WindowAngle"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/core/${f}.js`), "utf8"), ctx);
}
const T = ctx.window.TEUI;
const WA = T.WindowAngle;

let failed = 0;
function check(ok, what) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
  if (!ok) failed++;
}

// 1. the curves, from EnergyPlus's coefficients written out again here (not read from the module)
{
  const EP = {
    A: [3.36, -3.85, 1.49, 0.01],
    B: [2.83, -2.42, 0.04, 0.55],
    C: [2.45, -1.58, -0.64, 0.77],
    D: [2.85, -2.58, 0.4, 0.35],
    E: [1.51, 2.49, -5.87, 2.88],
    F: [1.21, 3.14, -6.37, 3.03],
    G: [1.09, 3.54, -6.84, 3.23],
    H: [0.98, 3.83, -7.13, 3.33],
    I: [0.79, 3.93, -6.86, 3.15],
    J: [0.08, 6.02, -8.84, 3.74]
  };
  let worst = 0;
  for (const c of [0.2, 0.5, 0.8]) {
    const got = WA.curvesAt(c);
    for (const [k, [b, cc, d, e]] of Object.entries(EP)) {
      worst = Math.max(worst, Math.abs(got[k] - (b * c + cc * c ** 2 + d * c ** 3 + e * c ** 4)));
    }
  }
  check(worst < 1e-12, `the ten curves are EnergyPlus's (worst ${worst.toExponential(1)})`);
  check(WA.tau(1, 2, 0.5) === 1 && WA.tau(0, 2, 0.5) === 0, "tau is 1 at the normal and 0 at grazing");
  // curve A at 60 degrees: 3.36 x 0.5 - 3.85 x 0.25 + 1.49 x 0.125 + 0.01 x 0.0625 = 0.904375
  check(
    Math.abs(WA.tau(0.5, 5.9, 0.86) - 0.904375) < 1e-12,
    `a single clear pane at 60 degrees: ${WA.tau(0.5, 5.9, 0.86)}`
  );
}

// 2. the cells join
{
  const Us = [0.6, 1.0, 1.4195, 1.5, 1.7034, 2.5, 3.4068, 4.0, 4.5424, 5.8];
  const Ss = [0.1, 0.25, 0.27, 0.3, 0.33, 0.35, 0.4, 0.45, 0.48, 0.5, 0.52, 0.55, 0.58, 0.6, 0.62, 0.65, 0.8];
  const eps = 1e-9;
  let worst = 0;
  let where = "";
  for (const cs of [0.3, 0.5, 0.7, 0.9]) {
    for (const U of Us) {
      for (const S of Ss) {
        for (const [a, b] of [
          [WA.tau(cs, U - eps, S), WA.tau(cs, U + eps, S)],
          [WA.tau(cs, U, S - eps), WA.tau(cs, U, S + eps)]
        ]) {
          if (Math.abs(a - b) > worst) {
            worst = Math.abs(a - b);
            where = `U ${U}, SHGC ${S}, cos ${cs}`;
          }
        }
      }
    }
  }
  check(
    worst < 1e-6,
    `the 28 cells join at every threshold (worst jump ${worst.toExponential(1)}${where ? ` at ${where}` : ""})`
  );
}

// 3. the cells pick the glazing's curve
{
  const c = 0.5;
  const t = WA.curvesAt(c);
  check(WA.tau(c, 5.9, 0.86) === t.A, "U 5.9, SHGC 0.86 (a single clear pane): curve A");
  check(WA.tau(c, 2.8, 0.76) === t.E, "U 2.8, SHGC 0.76 (a clear double): curve E");
  check(WA.tau(c, 0.6, 0.3) === t.J, "U 0.6, SHGC 0.30 (a low-e triple): curve J");
  check(WA.tau(c, 2.0, 0.4) === t.FGHI, "U 2.0, SHGC 0.40 (a low-e double): the F-G-H-I mean");
}

// 4. the hemispherical mean
{
  const cases = [
    [5.9, 0.86],
    [2.8, 0.76],
    [1.6, 0.43],
    [0.6, 0.3]
  ];
  let worst = 0;
  let worstEp = 0;
  const out = [];
  for (const [U, S] of cases) {
    const h = WA.hemispherical(U, S);
    // an independent midpoint sum, 20,000 strips
    const n = 20000;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const p = ((i + 0.5) * Math.PI) / 2 / n;
      m += WA.tau(Math.cos(p), U, S) * Math.cos(p) * Math.sin(p);
    }
    m *= (2 * Math.PI) / 2 / n;
    worst = Math.max(worst, Math.abs(h - m));
    // EnergyPlus's DiffuseAverage: the trapezoid over 0..90 in 10-degree steps of tau x sin(2 phi)
    let ep = 0;
    const d = (10 * Math.PI) / 180;
    for (let i = 0; i < 9; i++) {
      const p0 = i * d;
      const p1 = (i + 1) * d;
      ep += 0.5 * d * (WA.tau(Math.cos(p0), U, S) * Math.sin(2 * p0) + WA.tau(Math.cos(p1), U, S) * Math.sin(2 * p1));
    }
    worstEp = Math.max(worstEp, Math.abs(h - ep));
    out.push(`U ${U} g ${S}: ${h.toFixed(3)}`);
  }
  check(worst < 1e-6, `hemispherical mean = a fine sum (worst ${worst.toExponential(1)}): ${out.join("; ")}`);
  check(worstEp < 0.01, `and within 0.01 of EnergyPlus's 10-degree trapezoid (worst ${worstEp.toFixed(4)})`);
}

// 5. a station's year
{
  const id = process.argv[2] || "6158355";
  const base = path.join(ROOT, "climate/stations", id);
  const meta = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
  const buf = fs.readFileSync(`${base}.sol`);
  const sol = T.SolarISO52010.unpack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const parts = T.SolarISO52010.hourlyParts(meta, sol);
  const [U, S] = [1.6, 0.43];
  const th = WA.hemispherical(U, S);
  const r = WA.hourly("South", U, S, parts);
  const p = parts.sol_S;
  let worst = 0;
  for (let k = 0; k < 8760; k++) {
    const alt = (parts.sun.alt[k] * Math.PI) / 180;
    const cs = Math.cos(alt) * Math.cos((parts.sun.az[k] * Math.PI) / 180); // a south wall: tilt 90, azimuth 0
    const want = (p.beam[k] > 0 ? p.beam[k] * WA.tau(cs, U, S) : 0) + (p.sky[k] + p.ground[k]) * th;
    worst = Math.max(worst, Math.abs(r.sun[k] - want), Math.abs(r.open[k] - (p.beam[k] + p.sky[k] + p.ground[k])));
  }
  check(
    worst < 1e-9,
    `hourly: the sun after angle is beam x tau + diffuse x the hemispherical mean (worst ${worst.toExponential(1)} W/m2)`
  );
  const south = WA.monthly("South", U, S, parts);
  const sky = WA.monthly("Skylight", U, S, parts);
  const avg = WA.monthly("Average", U, S, parts);
  const fmt = (a) => a.map((x) => x.toFixed(3)).join(" ");
  console.log(`  South    ${fmt(south)}\n  Skylight ${fmt(sky)}\n  Average  ${fmt(avg)}`);
  check(
    [...south, ...sky, ...avg].every((x) => x > 0.5 && x < 1),
    "every monthly factor lies in (0.5, 1)"
  );
  check(
    south[5] < south[11],
    `a south window loses more to angle in June (${south[5].toFixed(3)}) than in December (${south[11].toFixed(3)})`
  );
  check(
    sky[5] > sky[11],
    `a skylight loses less in June (${sky[5].toFixed(3)}) than in December (${sky[11].toFixed(3)})`
  );
  const geom = { W: 1.2, H: 1.5, overhang: { D: 0.6, L: 0.2 } };
  const shade = T.WindowShading.hourly(geom, "sol_S", 0, parts);
  const rs = WA.hourly("South", U, S, parts, shade);
  let raised = 0;
  for (let k = 0; k < 8760; k++) if (rs.sun[k] > shade.sun[k] + 1e-9 || rs.open[k] > shade.sun[k] + 1e-6) raised++;
  check(raised === 0, `with an overhang, the sun after angle never exceeds the shaded sun (${raised} hours)`);
}

// 6. refusals
{
  const refused = (f) => {
    try {
      f();
      return null;
    } catch (e) {
      return e.message;
    }
  };
  const a = refused(() => WA.tau(0.5, 0, 0.5));
  const b = refused(() => WA.tau(0.5, 2, 1.2));
  const c = refused(() => WA.hourly("Up", 2, 0.5, {}));
  check(!!a && /U/.test(a), `no U is refused: ${a}`);
  check(!!b && /SHGC/.test(b), `an SHGC above 1 is refused: ${b}`);
  check(!!c && /facing/.test(c), `an unknown facing is refused: ${c}`);
}

console.log(failed ? `${failed} FAILED` : "ALL PASS");
