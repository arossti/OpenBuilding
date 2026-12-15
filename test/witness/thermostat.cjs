// S03 B.1.5 Thermostat Senses (l_23, the integration plan's item 5, 2026-12-14), in the page (WebKit), against a
// served OB:  node test/witness/thermostat.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. the default case: Operative, greyed under S10's default method (only the hourly method reads it);
//  2. S10 "ISO 52016-1 Hourly": B.1.5 opens; Air on the Target moves the Target's TED, never the Reference's, and
//     the Reference keeps Operative (Reference and Target are independent); Operative again gives the same TED;
//  3. a value neither Operative nor Air makes TED Unavailable, the field named in the console (no quiet fallback);
//  4. the house CSV carries Air into a fresh page, the same TED; a file whose Target says "air" (hand-edited) is
//     kept as the file's, refused by name and shown marked, never the previous project's Air (the review of #264);
//     a file without the column opens Operative.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

async function open(b) {
  const p = await (await b.newContext()).newPage();
  const errors = [];
  const warnings = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await p.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
  await p.goto(`${URL_}#climate`);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && document.querySelector('[data-dropdown-id="dd_l_23"]'),
    null,
    {
      timeout: 60000
    }
  );
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

const read = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const select = document.querySelector('[data-dropdown-id="dd_l_23"]');
    return {
      ted: SM.getValue("d_127"),
      refTed: SM.getValue("ref_d_127"),
      sensed: SM.getValue("l_23"),
      refSensed: SM.getValue("ref_l_23"),
      shown: select.value,
      greyed: select.disabled,
      title: document.querySelector('td[data-field-id="l_23"]').title, // on the cell: Firefox hides a disabled one's
      marked: !!select.querySelector("option[data-refused]")
    };
  });

// wait until the Target's TED has settled
async function settle(p) {
  let last = null;
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(500);
    const now = await read(p);
    if (last && now.ted === last.ted && i > 6) return now;
    last = now;
  }
  return last;
}

(async () => {
  const b = await webkit.launch();
  const { p, errors, warnings } = await open(b);
  const set = (k, v) => p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  const choose = async (v) => {
    await p.selectOption('[data-dropdown-id="dd_l_23"]', v);
    return settle(p);
  };

  const start = await settle(p);
  check(
    start.sensed === "Operative" && start.refSensed === "Operative" && start.shown === "Operative",
    "the default case: Operative in both models"
  );
  check(
    start.greyed && /Hourly method only/.test(start.title),
    `greyed off the hourly method (${start.title.slice(0, 50)}…)`
  );

  // the Hourly engine runs S10's hourly method (the Engine menu, 2026-12-15): both models, as the menu would
  await set("d_80", "ISO 52016-1 Hourly");
  await set("engine", "Hourly");
  await set("ref_d_80", "ISO 52016-1 Hourly");
  await set("ref_engine", "Hourly");
  const op = await settle(p);
  check(!op.greyed && Number.isFinite(op.ted), `S10 hourly: B.1.5 open, TED ${op.ted?.toFixed(0)} kWh (operative)`);
  const air = await choose("Air");
  check(
    air.sensed === "Air" && Number.isFinite(air.ted) && air.ted !== op.ted,
    `Air moves the Target's TED (${op.ted.toFixed(0)} -> ${air.ted.toFixed(0)} kWh)`
  );
  check(
    air.refSensed === "Operative" && air.refTed === op.refTed,
    `the Reference keeps Operative and its TED (${op.refTed})`
  );
  const back = await choose("Operative");
  check(back.ted === op.ted, `Operative again: the same TED (${back.ted})`);

  await set("l_23", "Thermal");
  const bad = await settle(p);
  check(
    bad.ted === "Unavailable" && warnings.some((w) => /l_23/.test(w) && /Thermal/.test(w)),
    `"Thermal" refused by name (TED ${bad.ted})`
  );
  await choose("Air");

  const csv = await p.evaluate(async () => {
    let blob;
    URL.createObjectURL = (x) => ((blob = x), "blob:x");
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
    window.TEUI.FileHandler.exportToCSV();
    return await blob.text();
  });
  const two = await open(b);
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), csv);
  const carried = await settle(two.p);
  check(
    carried.sensed === "Air" && carried.shown === "Air" && carried.ted === air.ted,
    `the CSV carries Air (TED ${carried.ted?.toFixed?.(0)}, shown ${carried.shown})`
  );
  // the same file with its Target's l_23 hand-edited to "air"
  const cells = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter((c, i, a) => i < a.length - 1 || c);
  const rows = csv.split(/\r?\n/);
  const at = cells(rows[0]).findIndex((h) => /^"?(l_23|climate\.thermostat\.control)\b/.test(h.trim()));
  check(at >= 0, `the CSV has a B.1.5 column (${at})`);
  const target = cells(rows[1]);
  target[at] = target[at].endsWith(",") ? "air," : "air";
  rows[1] = target.join("");
  const twoWarned = two.warnings.length;
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), rows.join("\n"));
  const edited = await settle(two.p);
  check(
    edited.sensed === "air" && edited.ted === "Unavailable" && edited.marked && edited.shown === "air",
    `a hand-edited "air" is the file's, refused (TED ${edited.ted}, shown "${edited.shown}" marked)`
  );
  check(
    /Thermostat Senses is "air"/.test(edited.title) &&
      two.warnings.slice(twoWarned).some((w) => /l_23/.test(w) && /"air"/.test(w)),
    `named on the cell and in the console (${edited.title.slice(0, 40)}…)`
  );

  const plain = fs
    .readFileSync(path.join(__dirname, "../../src/template/case-studies/12-residence-phi-low-energy.csv"), "utf8")
    .split(/\r?\n/);
  const col = plain[0].split(",").findIndex((h) => /^(l_23|climate\.thermostat)/.test(h.trim()));
  check(col === -1, "case study 12's file has no B.1.5 column");
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), plain.join("\n"));
  const fresh = await settle(two.p);
  check(
    fresh.sensed === "Operative" && fresh.refSensed === "Operative" && !fresh.marked,
    "a file without the column opens Operative"
  );

  const all = [...errors, ...two.errors];
  check(all.length === 0, `no page errors (${all.slice(0, 2).join(" / ")})`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
