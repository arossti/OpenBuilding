// The house CSV's round trip and the graph's declared reads, in the page (WebKit), against a served OB:
//   node test/witness/csv-round-trip.cjs [page URL, default http://localhost:8831/objectivepro.html] [csv files...]
// The files default to every case study (src/template/case-studies). For each: open it (A), export (B), open B in a
// fresh page, export again (C). It FAILS on
//  - a column of A missing from B (a field the export drops),
//  - B and C differing (the export is not a fixed point),
//  - a key result (KEYS, Target and Reference) moved between A and B (the arc review of 2026-12-14: j_115 / j_116
//    exported to 2 dp moved F280 review cases 10 and 12's Reference d_117),
//  - a graph compute reading an input it does not declare (every compute's inputs are wrapped in a Proxy; the same
//    review: d_135 read heating.iso52016 through isoHeating), and
//  - a page error.
// A value of A that B writes differently is listed, not failed: d_116 "Cooling" becomes its current option on import.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const URL_ = args[0] && /^https?:/.test(args[0]) ? args.shift() : "http://localhost:8831/objectivepro.html";
const DIR = path.join(__dirname, "../../src/template/case-studies");
const files = args.length
  ? args
  : fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith(".csv"))
      .sort()
      .map((f) => path.join(DIR, f));
const KEYS = ["h_10", "k_10", "d_127", "h_127", "d_117", "d_80", "g_80", "i_80", "d_129", "m_129"];

async function open(b) {
  const p = await (await b.newContext()).newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
  await p.goto(URL_);
  await p.waitForFunction(
    () => window.TEUI?.ComputationSystem?.graph && window.TEUI.FileHandler && window.TEUI.StateManager,
    null,
    { timeout: 60000 }
  );
  await p.waitForTimeout(4000);
  await p.evaluate(() => {
    const { graph } = window.TEUI.ComputationSystem;
    window.__undeclared = {};
    for (const id of graph.getAllNodeIds()) {
      const n = graph.getNode(id);
      if (!n || typeof n.compute !== "function" || n.__wrapped) continue;
      const deps = new Set(n.dependencies || []);
      const f = n.compute;
      n.compute = function (inputs) {
        const px = new Proxy(inputs, {
          get(t, k) {
            if (typeof k === "string" && !deps.has(k) && !(k in Object.prototype))
              (window.__undeclared[id] ||= {})[k] = 1;
            return t[k];
          }
        });
        return f.call(this, px);
      };
      n.__wrapped = true;
    }
    URL.createObjectURL = (blob) => ((window.__blob = blob), "blob:x");
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
  });
  return { p, errors };
}

// open a CSV and wait until the key results stop moving
async function load(p, text) {
  await p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), text);
  let last = "";
  for (let i = 0; i < 40; i++) {
    await p.waitForTimeout(500);
    const now = await p.evaluate(
      (K) =>
        JSON.stringify(
          K.map((k) => [window.TEUI.StateManager.getValue(k), window.TEUI.StateManager.getValue("ref_" + k)])
        ),
      KEYS
    );
    if (now === last && i > 4) break;
    last = now;
  }
  return JSON.parse(last);
}

const exportCsv = (p) =>
  p.evaluate(async () => {
    window.__blob = null;
    window.TEUI.FileHandler.exportToCSV();
    return window.__blob ? await window.__blob.text() : null;
  });

// header name -> cell id: the graph's legacy ids and the exporter's own names (FieldRegistry)
const namesOf = (p) =>
  p.evaluate(() => {
    const m = {};
    const { graph } = window.TEUI.ComputationSystem;
    for (const id of graph.getAllInputIds()) if (graph.getInput(id)?.legacyId) m[id] = graph.getInput(id).legacyId;
    for (const id of graph.getAllNodeIds()) if (graph.getNode(id)?.legacyId) m[id] = graph.getNode(id).legacyId;
    for (const [fid, fd] of Object.entries(window.TEUI.FieldManager.getAllFields())) {
      if (fd?.semanticPath) m[fd.semanticPath] = fid;
      const sp = window.TEUI.FieldRegistry?.toSemantic(fid);
      if (sp) m[sp] = fid;
    }
    for (const fid of window.TEUI.FileHandler.csvFieldIds()) {
      const sp = window.TEUI.FieldRegistry?.toSemantic(fid);
      if (sp) m[sp] = fid;
    }
    return m;
  });

function parse(text, names) {
  const rows = [];
  let row = [],
    cell = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      (row.push(cell), rows.push(row), (row = []), (cell = ""));
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  const ids = rows[0].map((h) => {
    const k = h.split(":")[0].trim();
    return names[k] || k;
  });
  const side = (r) => Object.fromEntries(ids.map((id, i) => [id, (rows[r] || [])[i] ?? ""]));
  return { ids, t: side(1), r: side(2) };
}

const same = (a, b) =>
  a === b || (a !== "" && b !== "" && isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)));

(async () => {
  const b = await webkit.launch();
  let fails = 0,
    names = null;
  const undeclared = {};
  for (const f of files) {
    const A = fs.readFileSync(f, "utf8");
    const one = await open(b);
    names ||= await namesOf(one.p);
    const resA = await load(one.p, A);
    const B = await exportCsv(one.p);
    Object.assign(undeclared, await one.p.evaluate(() => window.__undeclared));
    await one.p.context().close();
    const two = await open(b);
    const resB = await load(two.p, B);
    const C = await exportCsv(two.p);
    Object.assign(undeclared, await two.p.evaluate(() => window.__undeclared));
    await two.p.context().close();

    const a = parse(A, names),
      bb = parse(B, names),
      c = parse(C, names);
    const lost = [],
      changed = [];
    for (const id of a.ids) {
      if (!id || id === "s18_notes") continue;
      for (const s of ["t", "r"]) {
        const va = a[s][id];
        if (va === "" || va === undefined) continue;
        if (!bb.ids.includes(id)) lost.push(`${s}:${id}=${va}`);
        else if (!same(va, bb[s][id])) changed.push(`${s}:${id} ${va} -> ${bb[s][id]}`);
      }
    }
    const bc = bb.ids.filter((id) => ["t", "r"].some((s) => !same(bb[s][id], c[s][id])));
    const moved = KEYS.map((k, i) =>
      JSON.stringify(resA[i]) === JSON.stringify(resB[i])
        ? null
        : `${k} ${JSON.stringify(resA[i])} -> ${JSON.stringify(resB[i])}`
    ).filter(Boolean);
    const errors = [...one.errors, ...two.errors];
    const bad = lost.length + bc.length + moved.length + errors.length;
    if (bad) fails++;
    console.log(
      `${bad ? "FAIL" : "PASS"}  ${path.basename(f)}: h_10 ${resA[0].join(" / ")}` +
        (lost.length ? `; lost ${lost.slice(0, 5).join(", ")}` : "") +
        (bc.length ? `; B != C ${bc.slice(0, 5).join(", ")}` : "") +
        (moved.length ? `; moved ${moved.join(", ")}` : "") +
        (errors.length ? `; errors ${errors.slice(0, 2).join(" / ")}` : "") +
        (changed.length ? `  (written anew: ${changed.slice(0, 3).join(", ")})` : "")
    );
  }
  const reads = Object.entries(undeclared).map(([id, ks]) => `${id} reads ${Object.keys(ks).join(", ")}`);
  if (reads.length) fails++;
  console.log(`${reads.length ? "FAIL" : "PASS"}  undeclared reads: ${reads.join("; ") || "none"}`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
