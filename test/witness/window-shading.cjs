#!/usr/bin/env node
// WindowShading.js against the geometry it is built from (node, no page):
//   - a bare window: no shadow, the whole sky and ground seen;
//   - an overhang's shade line: shaded height = D x tan(profile angle) - L, tan(profile) = tan(alt) / cos(gamma)
//     (the textbook projection; ASHRAE Fundamentals' sun-and-shade geometry), against the N x N sampled share;
//   - a fin's shadow width D x |tan(gamma)| - gap, on the side the sun stands;
//   - a reveal: the head and both jambs; the head shades with the sun square on, the jambs only off it;
//   - the diffuse: an overhang hides sky, never ground; fins hide both; deeper hides more;
//   - the parts: beam + sky + ground = SolarISO52010.hourly()'s total, every hour, at a station;
//   - a year: a south overhang shades more in summer than in winter; a bare window's % is 0;
//   - forWindow (the monthly ISO path): 12 months, its daily sums agree with seasonal(), cached, a facing refused.
//
//   node test/witness/window-shading.cjs [station id, default 6158355 Toronto]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
for (const f of ["SolarISO52010", "WindowShading"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/core/${f}.js`), "utf8"), ctx);
}
const T = ctx.window.TEUI;
const WS = T.WindowShading;

let failed = 0;
function check(ok, what) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
  if (!ok) failed++;
}
const N = 40;
const TOL = 1.5 / N; // the grid's resolution, both edges

// 1. bare
{
  const g = { W: 1.2, H: 1.5 };
  check(WS.obstructions(g).length === 0, "a bare window has no obstruction");
  check(WS.beamShaded(g, 30, 10, 0) === 0, "a bare window: no shadow");
  const d = WS.diffuseFactors(g);
  check(d.sky === 1 && d.ground === 1, "a bare window sees the whole sky and ground");
  let refused = null;
  try {
    WS.obstructions({ W: 0, H: 1 });
  } catch (e) {
    refused = e.message;
  }
  check(!!refused, `a window with no width is refused: ${refused}`);
}

// 2. overhang shade line, several suns
{
  const g = { W: 2, H: 1.5, overhang: { D: 0.762, L: 0.3048 } };
  let worst = 0;
  for (const [alt, gamma] of [
    [30, 0],
    [45, 0],
    [60, 0],
    [70, 0],
    [45, 30],
    [50, -40],
    [65, 55]
  ]) {
    const tanP = Math.tan((alt * Math.PI) / 180) / Math.cos((gamma * Math.PI) / 180);
    const want = Math.min(g.H, Math.max(0, g.overhang.D * tanP - g.overhang.L)) / g.H;
    const got = WS.beamShaded(g, alt, gamma, 0, N);
    worst = Math.max(worst, Math.abs(got - want));
  }
  check(worst <= TOL, `overhang: the shade line D tan(profile) - L, worst ${(100 * worst).toFixed(2)} % of the glass`);
  // the facing: the same sun relative to a west wall
  const w = WS.beamShaded(g, 45, -90 + 30, -90, N);
  const s = WS.beamShaded(g, 45, 30, 0, N);
  check(Math.abs(w - s) < 1e-12, "the shadow depends only on the sun relative to the wall's facing");
  check(WS.beamShaded(g, 45, 120, 0, N) === 0, "a sun behind the wall casts no shadow on the glass");
}

// 3. fins
{
  const g = {
    W: 1.0,
    H: 1.5,
    fins: { left: { D: 0.5, L: 0.1, below: 5, above: 5 }, right: { D: 0.5, L: 0.1, below: 5, above: 5 } }
  };
  let worst = 0;
  for (const gamma of [-60, -35, -10, 10, 35, 60]) {
    const want = Math.min(g.W, Math.max(0, 0.5 * Math.abs(Math.tan((gamma * Math.PI) / 180)) - 0.1)) / g.W;
    worst = Math.max(worst, Math.abs(WS.beamShaded(g, 20, gamma, 0, N) - want));
  }
  check(worst <= TOL, `fins: the shadow D |tan(gamma)| - gap, worst ${(100 * worst).toFixed(2)} %`);
  const onlyRight = { W: 1.0, H: 1.5, fins: { right: { D: 0.5, L: 0, below: 5, above: 5 } } };
  check(
    WS.beamShaded(onlyRight, 20, 40, 0, N) > 0.3 && WS.beamShaded(onlyRight, 20, -40, 0, N) === 0,
    "a right fin (seen from outside) shades when the sun stands to the right, not the left"
  );
}

// 4. reveal
{
  const R = 0.25;
  const g = { W: 1.2, H: 1.5, reveal: R };
  const head = WS.beamShaded(g, 40, 0, 0, N);
  const want = (R * Math.tan((40 * Math.PI) / 180)) / g.H;
  check(
    Math.abs(head - want) <= TOL,
    `reveal, sun square on: the head's shade ${(100 * head).toFixed(1)} % vs ${(100 * want).toFixed(1)} %`
  );
  const off = WS.beamShaded(g, 40, 45, 0, N);
  const tanP = Math.tan((40 * Math.PI) / 180) / Math.cos((45 * Math.PI) / 180);
  const hs = Math.min(g.H, R * tanP);
  const ws = Math.min(g.W, R * Math.tan((45 * Math.PI) / 180));
  const wantOff = (g.W * hs + ws * g.H - ws * hs) / (g.W * g.H);
  check(
    Math.abs(off - wantOff) <= TOL,
    `reveal, sun 45 deg off: head and jamb ${(100 * off).toFixed(1)} % vs ${(100 * wantOff).toFixed(1)} %`
  );
  check(
    Math.abs(WS.beamShaded(g, 40, 45, 0, N) - WS.beamShaded(g, 40, -45, 0, N)) < 1e-12,
    "a reveal shades alike with the sun left or right"
  );
  const d = WS.diffuseFactors(g);
  check(
    d.sky < 1 && d.ground < 1 && d.sky > 0.5,
    `a reveal hides some sky and ground: sky ${d.sky.toFixed(3)}, ground ${d.ground.toFixed(3)}`
  );
}

// 5. diffuse
{
  const o1 = WS.diffuseFactors({ W: 2, H: 1.5, overhang: { D: 0.5, L: 0.3 } });
  const o2 = WS.diffuseFactors({ W: 2, H: 1.5, overhang: { D: 1.0, L: 0.3 } });
  check(o1.ground === 1 && o2.ground === 1, "an overhang hides no ground");
  check(o2.sky < o1.sky && o1.sky < 1, `a deeper overhang hides more sky: ${o1.sky.toFixed(3)} > ${o2.sky.toFixed(3)}`);
  const f = WS.diffuseFactors({
    W: 1,
    H: 1.5,
    fins: { left: { D: 0.5, below: 5, above: 5 }, right: { D: 0.5, below: 5, above: 5 } }
  });
  check(f.sky < 1 && f.ground < 1, `fins hide sky and ground: ${f.sky.toFixed(3)}, ${f.ground.toFixed(3)}`);
}

// 6. a station's year
{
  const id = process.argv[2] || "6158355";
  const base = path.join(ROOT, "climate/stations", id);
  const meta = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
  const buf = fs.readFileSync(`${base}.sol`);
  const sol = T.SolarISO52010.unpack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const total = T.SolarISO52010.hourly(meta, sol);
  const parts = T.SolarISO52010.hourlyParts(meta, sol);
  let worst = 0;
  for (const [key] of T.SolarISO52010.SURFACES) {
    for (let k = 0; k < 8760; k++) {
      const p = parts[key];
      worst = Math.max(worst, Math.abs(p.beam[k] + p.sky[k] + p.ground[k] - total[key][k]));
    }
  }
  check(
    worst < 1e-9,
    `beam + sky + ground = hourly()'s total, every hour and surface (worst ${worst.toExponential(1)} W/m²)`
  );
  const summer = WS.summerOf(120);
  const bare = WS.seasonal({ W: 1.2, H: 1.5 }, "sol_S", 0, parts, summer);
  check(Math.abs(bare.winter) < 1e-9 && Math.abs(bare.summer) < 1e-9, "a bare window's shading %: 0 winter and summer");
  const s = WS.seasonal({ W: 2, H: 1.5, overhang: { D: 0.762, L: 0.3048 } }, "sol_S", 0, parts, summer);
  check(
    s.summer > s.winter && s.winter > 0,
    `a south overhang at ${meta.name || id}: summer ${s.summer.toFixed(1)} % > winter ${s.winter.toFixed(1)} %`
  );
  check(summer(212) && !summer(1) && !summer(151) && summer(213), "summer: 120 cooling days centred on day 212");
  // the monthly ISO path's months (forWindow): the same sums, cut by month; seasons agree with seasonal()
  const geom = { W: 2, H: 1.5, overhang: { D: 0.762, L: 0.3048 } };
  const r = WS.forWindow(id, parts, "South", geom);
  check(r.months.length === 12 && r.months.every((p) => p >= 0 && p <= 100), "forWindow: 12 monthly %, each 0..100");
  check(r.months[6] > r.months[0], `forWindow: July ${r.months[6].toFixed(1)} % > January ${r.months[0].toFixed(1)} %`);
  const again = (take) => WS.percentOver(r.days, take);
  check(
    Math.abs(again((d) => !summer(d)) - s.winter) < 1e-9 && Math.abs(again(summer) - s.summer) < 1e-9,
    "forWindow's daily sums give seasonal()'s winter and summer %"
  );
  check(WS.forWindow(id, parts, "South", geom) === r, "forWindow: cached by station, facing and geometry");
  let refused = "";
  try {
    WS.forWindow(id, parts, "Average", geom);
  } catch (e) {
    refused = e.message;
  }
  check(/compass facing/.test(refused), `forWindow refuses an "Average" facing by name`);
}

console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exit(failed ? 1 : 0);
