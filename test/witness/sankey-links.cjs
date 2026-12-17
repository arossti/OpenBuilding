// S16's Sankeys, node for node and link for link (docs/workplans/O5-SANKEY-ENGINES.md, T1), in the page (WebKit),
// against a served OB:
//   node test/witness/sankey-links.cjs [--record] [--only <regex on the case file>] [page URL]
// Every case study, Target and Reference, under each engine (Static, Monthly, Hourly), and three views of each:
// the heating Sankey, the cooling Sankey, and the heating Sankey with Show Emissions on (recorded as its emissions
// links; its nodes and energy links must be the heating view's). Each view's nodes (name, colour, hidden) and links
// (id, source and target node index, value, emissions flag) must equal the record in
// test/witness/sankey-links/baseline.json, exactly. Then one made-up model on case 02 that the case studies do
// not reach: fuel heating and fuel hot water, a second door, a sixth window, a fourth above-grade row and a
// third below-grade row.
//   --record writes the record instead of checking it. A change that moves a link on purpose re-records it in
//   the same PR, saying why. Recorded first on main e8cdb4c, before the links became a table.
const path = require("path");
const fs = require("fs");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const RECORD = args.includes("--record");
const onlyAt = args.indexOf("--only");
const ONLY = onlyAt >= 0 ? new RegExp(args[onlyAt + 1]) : null;
const URL_ = args.find((a, i) => /^https?:/.test(a) && i !== onlyAt + 1) || "http://localhost:8831/objectivepro.html";
const DIR = path.join(__dirname, "../../src/template/case-studies");
const BASELINE = path.join(__dirname, "sankey-links/baseline.json");
const ENGINES = ["Static", "Monthly", "Hourly"];
const MADE_UP = "02-residence-sb12-net-zero.csv";

// In the page: the three views of the model on screen, and what tells a settled engine
const READ = () => {
  const T = window.TEUI;
  const S = T.StateManager;
  const CI = T.ComputationIntegration;
  const ref = !!T.ReferenceToggle?.isReferenceMode?.();
  const snap = (d) => ({
    nodes: d.nodes.map((n) => [n.name, n.color, n.hidden ? 1 : 0]),
    links: d.links.map((l) => [l.id, l.source, l.target, l.value, l.isEmissions ? 1 : 0])
  });
  const s16 = T.SectionModules.sect16;
  let emissions;
  if (T.SankeyLinks) emissions = s16.buildSankeyData({ emissions: true });
  else {
    // a tree from before the table (main e8cdb4c, where the record was made): the instance adds the emissions links
    emissions = s16.buildSankeyData();
    const inst = T.sect16.sankeyInstance;
    const was = inst.showEmissions;
    inst.showEmissions = true;
    inst.updateEmissionsFlows(emissions);
    inst.showEmissions = was;
  }
  const heating = snap(s16.buildSankeyData());
  const withEmissions = snap(emissions);
  const method = CI.getState().getValueForModel(CI.getOnScreenModelId(), "radiantGains.utilizationMethod");
  const node = { "ISO 52016-1": "heating.iso52016", "ISO 52016-1 Hourly": "heating.hourly" }[method];
  const eng = node ? CI.getState().getValueForModel(CI.getOnScreenModelId(), node) : "static";
  return {
    ref,
    engine: S.getValue((ref ? "ref_" : "") + "engine") || "Static",
    ran: eng === "static" || eng === "Unavailable" || (!!eng && typeof eng === "object"),
    views: {
      heating,
      cooling: snap(T.CoolingSankey.getCoolingSankeyData()),
      // the heating Sankey with Show Emissions on: its emissions links, and whether the rest is the heating view's
      emissions: {
        nodes:
          JSON.stringify(withEmissions.nodes) === JSON.stringify(heating.nodes) ? "as heating" : withEmissions.nodes,
        links: [
          ...(JSON.stringify(withEmissions.links.filter((l) => !l[4])) === JSON.stringify(heating.links)
            ? []
            : [["THE ENERGY LINKS DIFFER FROM THE HEATING VIEW'S"]]),
          ...withEmissions.links.filter((l) => l[4])
        ]
      }
    }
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

async function open(b, file) {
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
  // the Sankey's own instance, as Refresh Sankey makes it (the tree before the table needs it for the emissions view)
  await p.evaluate(() => {
    const s16 = window.TEUI.SectionModules.sect16;
    s16.activateAndRender();
    s16.activateSankey();
  });
  return { ctx, p, errors };
}

const setEngine = (p, e) =>
  p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);

async function caseRuns(b, file) {
  const { ctx, p, errors } = await open(b, file);
  const runs = {};
  for (const model of ["target", "reference"]) {
    if (model === "reference") await p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
    for (const e of ENGINES) {
      await setEngine(p, e);
      const s = await settle(p, (s) => s.engine === e && s.ref === (model === "reference") && s.ran);
      runs[`${model} ${e}`] = s.views;
    }
  }
  await ctx.close();
  return { runs, errors };
}

// The made-up model: what no case study holds. Static, Target; then the same rows seen from the Reference.
async function madeUp(b) {
  const { ctx, p, errors } = await open(b, MADE_UP);
  await setEngine(p, "Static");
  await p.evaluate(() => {
    const S = window.TEUI.StateManager;
    const set = (id, v) => {
      S.setValue(id, v, "user-modified");
      S.setValue(`ref_${id}`, v, "user-modified");
    };
    set("d_113", "Gas");
    set("d_51", "Gas");
    set("d_73a", "2.1"); // a second door
    set("d_78a", "3.5"); // a sixth window
    set("e_78a", "SouthEast");
    set("d_87a", "40"); // a fourth above-grade row (a wall)
    set("cf_87a", "West");
    set("d_95a", "25"); // a third below-grade row (a wall)
    window.TEUI.Openings.applyVisibility?.("S10");
    window.TEUI.Openings.applyVisibility?.("S11");
  });
  const runs = {};
  let s = await settle(p, (s) => s.engine === "Static" && !s.ref);
  runs["target Static"] = s.views;
  await p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
  s = await settle(p, (s) => s.ref);
  runs["reference"] = s.views;
  await ctx.close();
  return { runs, errors };
}

// One line per node and per link, so a re-record reads as a diff
function write(out) {
  const lines = ["{"];
  const cases = Object.keys(out);
  cases.forEach((c, ci) => {
    lines.push(` ${JSON.stringify(c)}: {`);
    const runs = Object.keys(out[c]);
    runs.forEach((r, ri) => {
      lines.push(`  ${JSON.stringify(r)}: {`);
      const views = Object.keys(out[c][r]);
      views.forEach((v, vi) => {
        const d = out[c][r][v];
        lines.push(`   ${JSON.stringify(v)}: {`);
        if (typeof d.nodes === "string") lines.push(`    "nodes": ${JSON.stringify(d.nodes)},`);
        else {
          lines.push(`    "nodes": [`);
          d.nodes.forEach((n, i) => lines.push(`     ${JSON.stringify(n)}${i < d.nodes.length - 1 ? "," : ""}`));
          lines.push(`    ],`);
        }
        lines.push(`    "links": [`);
        d.links.forEach((l, i) => lines.push(`     ${JSON.stringify(l)}${i < d.links.length - 1 ? "," : ""}`));
        lines.push(`    ]`);
        lines.push(`   }${vi < views.length - 1 ? "," : ""}`);
      });
      lines.push(`  }${ri < runs.length - 1 ? "," : ""}`);
    });
    lines.push(` }${ci < cases.length - 1 ? "," : ""}`);
  });
  lines.push("}");
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, lines.join("\n") + "\n");
}

function differences(want, got) {
  const diffs = [];
  for (const kind of ["nodes", "links"]) {
    const w = want[kind];
    const g = got[kind];
    if (typeof w === "string" || typeof g === "string") {
      if (w !== g)
        diffs.push(`${kind}: ${JSON.stringify(g).slice(0, 80)}, the record has ${JSON.stringify(w).slice(0, 80)}`);
      continue;
    }
    if (w.length !== g.length) diffs.push(`${kind}: ${g.length}, the record has ${w.length}`);
    for (let i = 0; i < Math.max(w.length, g.length); i++) {
      if (JSON.stringify(w[i]) !== JSON.stringify(g[i])) {
        diffs.push(`${kind}[${i}] ${JSON.stringify(g[i])}, the record has ${JSON.stringify(w[i])}`);
      }
    }
  }
  return diffs;
}

(async () => {
  const b = await webkit.launch();
  const files = fs
    .readdirSync(DIR)
    .filter((f) => /^\d\d-.*\.csv$/.test(f) && !/-f280\.csv$/.test(f) && (!ONLY || ONLY.test(f)))
    .sort();
  const record = RECORD && ONLY && fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : {};
  const baseline = RECORD ? null : JSON.parse(fs.readFileSync(BASELINE, "utf8"));
  let fails = 0;
  let views = 0;
  const jobs = files.map((f) => [f, () => caseRuns(b, f)]);
  if (!ONLY || ONLY.test("made-up")) jobs.push(["made-up", () => madeUp(b)]);
  for (const [name, job] of jobs) {
    const { runs, errors } = await job();
    if (errors.length) {
      fails++;
      console.log(`FAIL  ${name}: page errors: ${errors.join(" | ")}`);
    }
    if (RECORD) {
      record[name] = runs;
      write(record);
      console.log(`recorded  ${name}: ${Object.keys(runs).length} runs`);
      continue;
    }
    for (const [run, got] of Object.entries(runs)) {
      for (const view of Object.keys(got)) {
        views++;
        const want = baseline[name]?.[run]?.[view];
        const diffs = want ? differences(want, got[view]) : ["not in the record"];
        if (diffs.length) {
          fails++;
          console.log(`FAIL  ${name}, ${run}, ${view}: ${diffs.length} differ`);
          diffs.slice(0, 6).forEach((d) => console.log(`        ${d}`));
        }
      }
    }
    console.log(`${name}: checked`);
  }
  await b.close();
  if (RECORD) return console.log(`\nwritten: ${path.relative(process.cwd(), BASELINE)}`);
  console.log(fails ? `\n${fails} FAILED` : `\nALL MATCH: ${views} views, node for node and link for link`);
  process.exit(fails ? 1 : 0);
})();
