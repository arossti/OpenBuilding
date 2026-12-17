// The heating rows follow the engine (docs/workplans/O5-SANKEY-ENGINES.md, T2; Andy 2026-12-17: "heating rows
// follow the engine"), in the page (WebKit), against a served OB:
//   node test/witness/heating-rows.cjs [--only <regex on the case file>] [page URL]
// Every case study, Target and Reference, under each engine (Static, Monthly, Hourly). For the model on screen:
//  Monthly and Hourly
//   1  the loss rows sum to the engine's losses:   S11 i_98 + i_97, S12 i_103, S13 m_121
//   2  the gain rows sum to the engine's gains:    S10 e_80 = S09 i_71 + S10 i_79 + i_82b
//   3  the unusable gains are the engine's:        S10 i_82 = gains - usable, never below zero
//   4  S12's rows are S11's:                       i_101 + i_102 = i_97 + i_98, and i_104 = S14 d_131 (TEL)
//   5  S09's kinds sum to its total:               i_64 + i_65 + i_66 + i_67 + i_69 = i_71
//   6  S13's row adds:                             d_121 - h_121 = m_121
//  every engine
//   7  S16's heating Sankey closes: into the Building node = out of it (Static: where TED is not floored at 0)
//   8  no row reads Unavailable
// Tolerance: 1e-6 of the figure, and 0.001 kWh.
const path = require("path");
const fs = require("fs");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const onlyAt = args.indexOf("--only");
const ONLY = onlyAt >= 0 ? new RegExp(args[onlyAt + 1]) : null;
const URL_ = args.find((a, i) => /^https?:/.test(a) && i !== onlyAt + 1) || "http://localhost:8831/objectivepro.html";
const DIR = path.join(__dirname, "../../src/template/case-studies");
const ENGINES = ["Static", "Monthly", "Hourly"];

const READ = () => {
  const T = window.TEUI;
  const CI = T.ComputationIntegration;
  const id = CI.getOnScreenModelId();
  const get = (k) => CI.getState().getValueForModel(id, k);
  const ref = !!T.ReferenceToggle?.isReferenceMode?.();
  const method = get("radiantGains.utilizationMethod");
  const node = { "ISO 52016-1": "heating.iso52016", "ISO 52016-1 Hourly": "heating.hourly" }[method];
  const year = node ? get(node) : "static";
  const cells = {};
  for (const [k, g] of Object.entries({
    i_98: "transmissionLoss.components.subtotalHeatLoss",
    i_97: "transmissionLoss.thermalBridgePenalty.heatLoss",
    i_101: "envelope.airFacing.totalHeatLoss",
    i_102: "envelope.groundFacing.totalHeatLoss",
    i_103: "airTightness.heatLoss",
    i_104: "envelope.total.heatLoss",
    d_121: "ventilation.grossHeatLoss",
    h_121: "ventilation.energyRecovered",
    m_121: "ventilation.netHeatLoss",
    d_131: "energy.tel.heatloss",
    i_64: "internal.occupants.heatingGain",
    i_65: "internal.plugLoads.heatingGain",
    i_66: "internal.lighting.heatingGain",
    i_67: "internal.equipment.heatingGain",
    i_69: "internal.dhwLosses.heatingGain",
    i_71: "internal.heatingGains",
    i_79: "radiantGains.subtotal.heatingGain",
    i_82b: "radiantGains.opaque.heatingGain",
    e_80: "radiantGains.totalGains",
    i_80: "radiantGains.usableGains",
    i_82: "radiantGains.unusableGains",
    m_128: "energy.ted.balance",
    d_127: "energy.ted.heating"
  })) {
    cells[k] = get(g);
  }
  const d = T.SectionModules.sect16.buildSankeyData();
  const b = d.nodes.findIndex((n) => n.name === "Building");
  const sum = (links) => links.reduce((s, l) => s + l.value, 0);
  return {
    ref,
    engine: T.StateManager.getValue((ref ? "ref_" : "") + "engine") || "Static",
    ran: year === "static" || year === "Unavailable" || (!!year && typeof year === "object"),
    year:
      year && typeof year === "object"
        ? {
            losses: year.losses,
            gains: year.gains,
            usable: year.usable,
            ted: year.ted,
            carried: year.utilisationCarried
          }
        : year,
    cells,
    sankey: { in: sum(d.links.filter((l) => l.target === b)), out: sum(d.links.filter((l) => l.source === b)) }
  };
};

async function settle(p, ok) {
  let last = null;
  let same = 0;
  let s = null;
  for (let i = 0; i < 480; i++) {
    await p.waitForTimeout(250);
    s = await p.evaluate(READ);
    const k = JSON.stringify(s);
    same = k === last ? same + 1 : 0;
    last = k;
    if (same >= 5 && ok(s)) return s;
  }
  throw new Error(`never settled: ${JSON.stringify(s).slice(0, 300)}`);
}

const near = (a, b) => Math.abs(a - b) <= Math.max(0.001, 1e-6 * Math.max(Math.abs(a), Math.abs(b)));

function check(s, engine) {
  const fails = [];
  const c = s.cells;
  const bad = Object.entries(c).filter(([, v]) => typeof v !== "number" || !Number.isFinite(v));
  if (bad.length) return [`8 not a number: ${bad.map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(", ")}`];
  const want = (n, what, a, b) => {
    if (!near(a, b)) fails.push(`${n} ${what}: ${a.toFixed(3)} against ${b.toFixed(3)}`);
  };
  if (engine !== "Static") {
    const y = s.year;
    if (!y || typeof y !== "object") return [`the ${engine} year did not run: ${JSON.stringify(y)}`];
    want(1, "loss rows = the engine's losses", c.i_98 + c.i_97 + c.i_103 + c.m_121, y.losses);
    want(2, "e_80 = the engine's gains", c.e_80, y.gains);
    want(2, "i_71 + i_79 + i_82b = e_80", c.i_71 + c.i_79 + c.i_82b, c.e_80);
    want(3, "i_82 = gains - usable", c.i_82, y.gains - y.usable);
    if (c.i_82 < -0.001) fails.push(`3 i_82 is below zero: ${c.i_82.toFixed(3)}`);
    want(4, "i_101 + i_102 = i_97 + i_98", c.i_101 + c.i_102, c.i_97 + c.i_98);
    want(4, "i_104 = d_131", c.i_104, c.d_131);
    want(5, "S09's kinds = i_71", c.i_64 + c.i_65 + c.i_66 + c.i_67 + c.i_69, c.i_71);
    want(6, "d_121 - h_121 = m_121", c.d_121 - c.h_121, c.m_121);
    want(7, "the Sankey closes", s.sankey.in, s.sankey.out);
  } else if (c.m_128 >= 0) {
    // a balance below zero is floored (TED 0, gains to spare): the diagram is then open by the surplus, as it was
    want(7, "the Sankey closes", s.sankey.in, s.sankey.out);
  }
  return fails;
}

(async () => {
  const files = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".csv") && !/-f280\.csv$/.test(f) && (!ONLY || ONLY.test(f)))
    .sort();
  const b = await webkit.launch();
  let failed = 0;
  let runs = 0;
  for (const file of files) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
    await p.goto(URL_, { waitUntil: "load" });
    await p.waitForFunction(
      () =>
        window.TEUI?.ComputationIntegration?.isInitialized?.() &&
        window.TEUI?.CoolingSankey &&
        document.querySelector('[data-dropdown-id="dd_d_80"]'),
      null,
      { timeout: 120000 }
    );
    await p.waitForTimeout(3500);
    await p.evaluate(
      (t) => window.TEUI.FileHandler.processImportedCSV(t, { replaceNotes: true }),
      fs.readFileSync(path.join(DIR, file), "utf8")
    );
    await p.waitForTimeout(4500);
    const line = [];
    for (const model of ["target", "reference"]) {
      if (model === "reference") await p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
      for (const e of ENGINES) {
        await p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);
        const s = await settle(p, (s) => s.engine === e && s.ref === (model === "reference") && s.ran);
        const fails = check(s, e);
        runs++;
        if (fails.length) {
          failed++;
          console.log(`  FAIL ${file} ${model} ${e}\n    ${fails.join("\n    ")}`);
        }
        const gap = s.sankey.out ? ((s.sankey.out - s.sankey.in) / s.sankey.out) * 100 : 0;
        line.push(
          `${model[0].toUpperCase()} ${e[0]} ${gap.toFixed(1)}%${s.year && s.year.carried ? " (carried)" : ""}`
        );
      }
    }
    if (errors.length) {
      failed++;
      console.log(`  FAIL ${file}: page errors: ${errors.join(" | ")}`);
    }
    console.log(`${file.slice(0, 2)}  Sankey gap: ${line.join("  ")}`);
    await ctx.close();
  }
  await b.close();
  console.log(failed ? `\n${failed} FAILED of ${runs} runs` : `\nALL PASS: ${runs} runs`);
  process.exit(failed ? 1 : 0);
})();
