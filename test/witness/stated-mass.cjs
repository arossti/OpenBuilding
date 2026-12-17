#!/usr/bin/env node
// S05's stated thermal mass (d_42, Andy 2026-12-14; the review of #255). In node:
//  1. CoolingISO52016.statedMass, the one check: kJ/m²K above 10 and at most 1000, else refused by name
//     (blank, words, 10, J/m²K typed as kJ);
//  2. cmOf: a class typology takes its class; "Modelled Value" its stated mass; "Modelled Value" with none is
//     refused, never the default class in its place;
//  3. the monthly and the hourly balances under "Modelled Value" at 260 kJ/m²K equal Pt.3 Concrete's (260),
//     to 0 kWh, and a different stated mass moves them.
// With --page [port] (the working tree served, default 8831), in the page:
//  4. S05 i_42 shows the mass in use; a stated mass that will not do reads Unavailable in i_42, the ISO year and
//     every node that reads the year (S10-S13's cooling rows, latent, cooling days...), never 0;
//  5. d_42 survives an export and its re-import; a file without d_42 (a case study saved before it) leaves it at
//     165 in both models and in the next export, never the previous project's: the graph's reset
//     (ComputationIntegration.resetGraphState) gives the Target its default, the import the Reference its own.
//
//   node test/witness/stated-mass.cjs [--page [port]]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
for (const f of ["SolarISO52010", "WindowShading", "CoolingISO52016", "HourlyISO52016", "HourlyBalance"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/core/${f}.js`), "utf8"), ctx);
}
ctx.window.TEUI.ComputationNodes = {};
ctx.console = { log: () => {} };
vm.runInContext(fs.readFileSync(path.join(ROOT, "src/sections/nodes/InternalGainsNodes.js"), "utf8"), ctx);
ctx.console = console;
const T = ctx.window.TEUI;
const ISO = T.CoolingISO52016;

let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};

// 1. The one check.
{
  for (const [raw, cm] of [
    ["165", 165000],
    ["260", 260000],
    ["1,000", 1000000],
    [" 80 ", 80000],
    [370, 370000]
  ]) {
    const r = ISO.statedMass(raw);
    check(r.cm === cm && !r.why, `d_42 "${raw}" → ${cm / 1000} kJ/m²K`);
  }
  for (const [raw, word] of [
    ["", /not a number/],
    [undefined, /not a number/],
    ["abc", /not a number/],
    ["165 kJ", /not a number/],
    ["10", /not above C_int's 10/],
    ["-5", /not above/],
    ["1000.5", /above 1000.*J\/m²K/],
    ["165000", /above 1000.*J\/m²K/]
  ]) {
    const r = ISO.statedMass(raw);
    check(!!r.why && /d_42/.test(r.why) && word.test(r.why) && r.cm === undefined, `d_42 "${raw}" refused: ${r.why}`);
  }
}

// 2. cmOf.
{
  check(ISO.cmOf({ typology: "Pt.3 Concrete" }) === 260000, "a class typology takes its class (Pt.3 Concrete 260)");
  check(
    ISO.cmOf({ typology: "Pt.9 Res. Stick Frame", cmStated: 999000 }) === 110000,
    "a class typology ignores a stated mass (Stick Frame 110)"
  );
  check(ISO.cmOf({ typology: "Modelled Value", cmStated: 80000 }) === 80000, '"Modelled Value" takes its stated mass');
  let why = null;
  try {
    ISO.cmOf({ typology: "Modelled Value" });
  } catch (e) {
    why = e.message;
  }
  check(!!why && /d_42/.test(why), `"Modelled Value" with no stated mass is refused: ${why}`);
}

// 3. The balances, monthly and hourly, on a stand-in house in Toronto.
{
  const base = path.join(ROOT, "climate/stations/6158355");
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
  const house = (typology, cmStated) => ({
    setpoint: 24,
    heatingSetpoint: 22,
    floorArea: 150,
    typology,
    ...(cmStated ? { cmStated } : {}),
    tbPercent: 10,
    fw: ISO.F_W,
    aSol: ISO.A_SOL,
    solOut: ISO.SOL_OUT ?? 0,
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
      { key: "windowSouth", tilt: "wall", opaque: false, A: 12, U: 1.4 }
    ],
    ground: [{ key: "slab", type: "slabOnGrade", A: 150, U: 0.3 }],
    glazing: [{ key: "g1", A: 12, shgc: 0.45, winterShading: 0, orientation: "South" }],
    ventLs: 40,
    hrvPercent: 75,
    leakLs: 10,
    internalKWh: 4000
  });
  const monthly = (b) => ISO.heatingYear(b, station.months).ted;
  const hourly = (b) => T.HourlyBalance.year(b, station, solar).ted;
  const concrete = house("Pt.3 Concrete");
  const stated = house("Modelled Value", 260000);
  const light = house("Modelled Value", 80000);
  const dm = Math.abs(monthly(stated) - monthly(concrete));
  const dh = Math.abs(hourly(stated) - hourly(concrete));
  check(dm === 0, `monthly TED: "Modelled Value" 260 = Pt.3 Concrete (${monthly(concrete).toFixed(1)} kWh)`);
  check(dh === 0, `hourly TED: "Modelled Value" 260 = Pt.3 Concrete (${hourly(concrete).toFixed(1)} kWh)`);
  check(
    monthly(light) > monthly(stated) && hourly(light) > hourly(stated),
    `a lighter stated mass (80) needs more heat: monthly ${monthly(light).toFixed(0)}, hourly ${hourly(light).toFixed(0)} kWh`
  );
  let why = null;
  try {
    T.HourlyBalance.year(house("Modelled Value"), station, solar);
  } catch (e) {
    why = e.message;
  }
  check(!!why && /d_42/.test(why), `the hourly balance refuses "Modelled Value" with no stated mass: ${why}`);
}

const pageAt = process.argv.indexOf("--page");
if (pageAt < 0) {
  console.log(fails ? `${fails} FAILED` : "ALL PASS (node; --page for the page's checks)");
  process.exit(fails ? 1 : 0);
}

// 4-5. In the page.
(async () => {
  const port = Number(process.argv[pageAt + 1]) || 8831;
  const { webkit } = require(path.join(ROOT, "node_modules/playwright"));
  const browser = await webkit.launch();
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await page.goto(`http://localhost:${port}/objectivepro.html`, { waitUntil: "load" });
  await page.waitForFunction(() => window.TEUI?.ComputationIntegration?.isInitialized?.(), null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const set = (pairs) =>
    page.evaluate((p) => {
      for (const [k, v] of p) window.TEUI.StateManager.setValue(k, v, "user-modified");
    }, pairs);
  const settle = () => page.waitForTimeout(2500);
  const read = () =>
    page.evaluate(() => {
      const T = window.TEUI;
      const st = T.ComputationIntegration.getState();
      const id = st.getAllModels().find((m) => m.modelType === "target").id;
      const readers = T.ComputationIntegration.getGraph().getImmediateDownstream("cooling.iso52016");
      const v = (n) => st.getValueForModel(id, n);
      return {
        i42: T.StateManager.getValue("i_42"),
        d42: T.StateManager.getValue("d_42"),
        refD42: T.StateManager.getValue("ref_d_42"),
        d82: T.StateManager.getValue("d_82"),
        year: v("cooling.iso52016") === "Unavailable" ? "Unavailable" : typeof v("cooling.iso52016"),
        readers: readers.map((n) => [n, v(n)]),
        ted: T.StateManager.getValue("d_127")
      };
    });

  // 4. In use, and refused.
  await set([
    ["d_39", "Modelled Value"],
    ["d_42", "260"]
  ]);
  await settle();
  let r = await read();
  check(+r.i42 === 260, `i_42 shows the stated 260 under "Modelled Value" (${r.i42})`);
  check(r.year === "object", "the ISO year runs on the stated mass");
  for (const bad of ["abc", "", "165000"]) {
    await set([["d_42", bad]]);
    await settle();
    r = await read();
    const zeroed = r.readers.filter(([, x]) => x !== "Unavailable");
    check(r.i42 === "Unavailable", `d_42 "${bad}": i_42 Unavailable`);
    check(r.year === "Unavailable", `d_42 "${bad}": the ISO year Unavailable`);
    check(
      zeroed.length === 0,
      `d_42 "${bad}": all ${r.readers.length} readers of the year Unavailable${zeroed.length ? `; not: ${JSON.stringify(zeroed)}` : ""}`
    );
  }

  // 5. The round trip, and a file without d_42.
  const exportCsv = async () => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(() => window.TEUI.FileHandler.exportToCSV())
    ]);
    return fs.readFileSync(await download.path(), "utf8");
  };
  // the d_42 column of a file's Target and Reference rows (rows 2 and 3; its header "id: label")
  const d42Of = (text) => {
    const rows = [];
    let row = [""];
    let quoted = false;
    for (let i = 0; i < text.length && rows.length < 3; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') ((row[row.length - 1] += c), i++);
        else if (c === '"') quoted = false;
        else row[row.length - 1] += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") row.push("");
      else if (c === "\n") (rows.push(row), (row = [""]));
      else if (c !== "\r") row[row.length - 1] += c;
    }
    const at = rows[0].findIndex((h) => /^(d_42|building\.statedThermalMass):/.test(h));
    return at < 0 ? null : [rows[1][at], rows[2][at]];
  };
  await set([
    ["d_42", "50"],
    ["ref_d_42", "70"],
    ["d_82", "0.3"] // S10's opaque absorptance, first saved with d_42
  ]);
  await settle();
  const csv = await exportCsv();
  check(String(d42Of(csv)) === "50,70", `the CSV carries d_42, Target and Reference (${d42Of(csv)})`);
  const caseCsv = fs.readFileSync(path.join(ROOT, "src/template/case-studies/02-residence-sb12-net-zero.csv"), "utf8");
  check(d42Of(caseCsv) === null, "case 02's file has no d_42 (saved before it)");
  await page.evaluate((c) => window.TEUI.FileHandler.processImportedCSV(c, { replaceNotes: true }), caseCsv);
  await page.waitForTimeout(4000);
  r = await read();
  check(
    String(r.d42) === "165" && String(r.refD42) === "165",
    `a file without d_42 leaves 165 in both models (${r.d42}, ${r.refD42})`
  );
  check(String(r.d82) === "0.6", `and S10's d_82 its default 0.6, never the last project's 0.3 (${r.d82})`);
  const after = await exportCsv();
  check(
    String(d42Of(after)) === "165,165",
    `and its next export writes 165, never the last project's (${d42Of(after)})`
  );
  await page.evaluate((c) => window.TEUI.FileHandler.processImportedCSV(c, { replaceNotes: true }), csv);
  await page.waitForTimeout(4000);
  r = await read();
  check(
    String(r.d42) === "50" && +r.i42 === 50 && String(r.refD42) === "70",
    `the exported file reopens at d_42 50 / 70 (${r.d42}, i_42 ${r.i42}, Reference ${r.refD42})`
  );
  check(String(r.d82) === "0.3", `and d_82 at 0.3 (${r.d82})`);
  check(errs.length === 0, `no page errors${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
