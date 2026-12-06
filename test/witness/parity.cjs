// Every [data-field-id] on OBJECTIVE 4.0's page against V3's answers, every Load Sample case V3 has (O4_ONLY below are not V3's).
//
// V3's answers are frozen in test/witness/v3-answers/ (one file per case, plus source.json saying where they were
// read): O4 needs no V3 to check itself against (Andy 2026-12-01, the self-sufficiency PR).
//
//   node test/witness/parity.cjs [ours URL]          compare (default http://localhost:8831/objectivepro.html)
//   node test/witness/parity.cjs freeze <V3 URL>     read V3's page twice per case and write the fixture
//                                                     (andy-rnd main: node test/static-server.cjs 8791)
const { webkit } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const FIXTURE = path.join(__dirname, "v3-answers");
// Case studies born in O4, with no V3 answer to hold them to (Andy 2026-12-06, the Montréal MURB: "We can jump
// right to a V4 (O4) case study here, no need to use V3"). Named here, so a V3 case that loses its fixture
// still fails.
const O4_ONLY = ["13-murb-nbc-montreal.csv"];
const cases = fs
  .readdirSync("src/template/case-studies")
  .filter((f) => f.endsWith(".csv") && !O4_ONLY.includes(f))
  .sort();

async function read(browser, url, file) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(3500);
  await page.evaluate(async (f) => {
    const r = await fetch(`src/template/case-studies/${f}`);
    window.TEUI.FileHandler.processImportedCSV(await r.text(), { replaceNotes: true });
  }, file);
  await page.waitForTimeout(4500);
  const vals = await page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll("[data-field-id]")) {
      const id = el.dataset.fieldId;
      const ctl = el.matches("input,select") ? el : el.querySelector("input,select");
      const v = ctl ? (ctl.type === "checkbox" ? String(ctl.checked) : ctl.value) : el.textContent.trim();
      if (!(id in out)) out[id] = v;
    }
    return out;
  });
  await ctx.close();
  return { vals, errors };
}

// Three cases at a time.
async function each(fn) {
  const q = [...cases];
  await Promise.all([0, 1, 2].map(async () => { while (q.length) await fn(q.shift()); }));
}

const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

async function freeze(v3) {
  const browser = await webkit.launch();
  let bad = 0;
  fs.mkdirSync(FIXTURE, { recursive: true });
  await each(async (file) => {
    // Read twice: an answer that differs between two loads of the same case is not one to freeze.
    const [a, b] = [await read(browser, v3, file), await read(browser, v3, file)];
    const unstable = Object.keys(a.vals).filter((id) => a.vals[id] !== b.vals[id]);
    const errors = [...a.errors, ...b.errors];
    if (unstable.length || errors.length) {
      bad++;
      console.log(`${file}: NOT FROZEN` + (unstable.length ? `  UNSTABLE ${unstable.slice(0, 8).join(", ")}` : "") +
        (errors.length ? `  ERRORS ${errors.slice(0, 3).join(" | ")}` : ""));
      return;
    }
    fs.writeFileSync(path.join(FIXTURE, file.replace(/\.csv$/, ".json")), JSON.stringify(sorted(a.vals), null, 1) + "\n");
    console.log(`${file}: ${Object.keys(a.vals).length} fields frozen`);
  });
  await browser.close();
  if (bad) return console.log(`FAILED: ${bad} case(s) not frozen; source.json left as it was`);
  // Where the answers came from: the page and, when it is served from a git checkout next to this one, its commit.
  let commit = null;
  try {
    commit = execSync("git -C ../andy-rnd rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {}
  const source = {
    what: "V3's answers: every [data-field-id] on V3's page after File > Load Sample of each case, read in WebKit",
    url: v3,
    andyRndCommit: commit,
    playwright: require("playwright/package.json").version,
    frozen: new Date().toISOString().slice(0, 10),
    cases: cases.length,
  };
  fs.writeFileSync(path.join(FIXTURE, "source.json"), JSON.stringify(source, null, 2) + "\n");
  console.log(`ALL FROZEN: ${cases.length} cases in ${path.relative(process.cwd(), FIXTURE)}/`);
}

async function compare(ours) {
  const browser = await webkit.launch();
  let bad = 0;
  await each(async (file) => {
    const fx = path.join(FIXTURE, file.replace(/\.csv$/, ".json"));
    if (!fs.existsSync(fx)) {
      bad++;
      return console.log(`${file}: NO FIXTURE (${path.relative(process.cwd(), fx)})`);
    }
    const v3 = JSON.parse(fs.readFileSync(fx, "utf8"));
    const a = await read(browser, ours, file);
    const ids = Object.keys(v3);
    // S21 rounds its mirrored numbers for display since 2026-11-26 (Section21.js displayText): there, ours
    // must be V3's value rounded to the places we show (0.149 for 0.14947683109118085), exactly.
    const same = (id) => a.vals[id] === v3[id] ||
      (id.startsWith("f280.") && /^-?\d+\.\d+$/.test(a.vals[id] || "") && /^-?\d+(\.\d+)?$/.test(v3[id] || "") &&
        Number(v3[id]).toFixed(a.vals[id].split(".")[1].length) === a.vals[id]);
    const rounded = ids.filter((id) => a.vals[id] !== v3[id] && same(id)).length;
    const diff = ids.filter((id) => !same(id));
    const extra = Object.keys(a.vals).filter((id) => !(id in v3));
    if (diff.length || a.errors.length) bad++;
    console.log(`${file}: ${ids.length - diff.length} / ${ids.length}` + (extra.length ? ` (+${extra.length} only here)` : "") +
      (rounded ? ` (${rounded} of S21's rounded for display)` : "") +
      (diff.length ? `  DIFF ${diff.slice(0, 8).map((id) => `${id}: ${a.vals[id]} vs ${v3[id]}`).join("; ")}` : "") +
      (a.errors.length ? `  ERRORS ${a.errors.slice(0, 3).join(" | ")}` : ""));
  });
  await browser.close();
  console.log(bad ? `FAILED: ${bad} case(s)` : "ALL MATCH");
}

const [cmd, arg] = process.argv.slice(2);
(cmd === "freeze"
  ? arg
    ? freeze(arg)
    : Promise.resolve(console.log("usage: parity.cjs freeze <V3 URL>"))
  : compare(cmd || "http://localhost:8831/objectivepro.html")
).catch((e) => {
  console.error(e);
  process.exit(2);
});
