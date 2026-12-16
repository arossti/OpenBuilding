// S10 G.3.1 Venting (d_80b, O4-VENTING V7, 2026-12-14), in the page (WebKit), against a served OB:
//   node test/witness/venting-input.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. the default case: On in both models, greyed under S10's default method (only the hourly method reads it), the
//     reason on the cell (a disabled control shows no hover in Firefox);
//  2. the Hourly engine (the Engine menu, 2026-12-15, which sets S10's d_80 to "ISO 52016-1 Hourly"): G.3.1 opens; Off on the Target moves the Target's TED and vents nothing, never the
//     Reference's, and the Reference keeps On (Reference and Target are independent); On again gives the same TED;
//  3. a value neither On nor Off makes TED Unavailable, the field named in the console (no quiet fallback);
//  4. the house CSV carries Off into a fresh page, the same TED; a file whose Target says "off" (hand-edited) is
//     kept as the file's, refused by name and shown marked, never the previous project's Off; a file without the
//     column opens On.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
const SELECT = '[data-dropdown-id="dd_d_80b"]';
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
  await p.goto(`${URL_}#radiant-gains`);
  await p.waitForFunction((sel) => window.TEUI?.FileHandler && document.querySelector(sel), SELECT, {
    timeout: 60000
  });
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

const read = (p) =>
  p.evaluate((sel) => {
    const SM = window.TEUI.StateManager;
    const CI = window.TEUI.ComputationIntegration;
    const select = document.querySelector(sel);
    const hourly = CI.getState().getValueForModel(CI.getOnScreenModelId(), "heating.hourly");
    return {
      ted: SM.getValue("d_127"),
      refTed: SM.getValue("ref_d_127"),
      said: SM.getValue("d_80b"),
      refSaid: SM.getValue("ref_d_80b"),
      vented: hourly && typeof hourly === "object" ? hourly.vented : null,
      shown: select.value,
      greyed: select.disabled,
      title: document.querySelector('td[data-field-id="d_80b"]').title,
      marked: !!select.querySelector("option[data-refused]")
    };
  }, SELECT);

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
    await p.selectOption(SELECT, v);
    return settle(p);
  };

  const start = await settle(p);
  check(start.said === "On" && start.refSaid === "On" && start.shown === "On", "the default case: On in both models");
  check(
    start.greyed && /Hourly method only/.test(start.title),
    `greyed off the hourly method, the reason on the cell (${start.title.slice(0, 50)}…)`
  );

  // the Engine menu sets the model on screen: the Reference's first, then the Target's
  const menu = (e) => p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);
  const toggle = () => p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
  await toggle();
  await menu("Hourly");
  await settle(p);
  await toggle();
  await menu("Hourly");
  const on = await settle(p);
  check(
    !on.greyed && on.title === "" && Number.isFinite(on.ted) && on.vented > 0,
    `S10 hourly: G.3.1 open, TED ${on.ted?.toFixed(0)} kWh, vented ${on.vented?.toFixed(0)} kWh`
  );
  const off = await choose("Off");
  check(
    off.said === "Off" && Number.isFinite(off.ted) && off.ted !== on.ted && off.vented === 0,
    `Off moves the Target's TED (${on.ted.toFixed(0)} -> ${off.ted.toFixed(0)} kWh) and vents nothing`
  );
  check(off.refSaid === "On" && off.refTed === on.refTed, `the Reference keeps On and its TED (${on.refTed})`);
  const back = await choose("On");
  check(back.ted === on.ted, `On again: the same TED (${back.ted})`);
  // the engine changed (S10's method with it): G.3.1 greys again at once
  await menu("Static");
  const nrc = await settle(p);
  check(nrc.greyed && /Hourly method only/.test(nrc.title), "the Static engine chosen: greyed again");
  await menu("Hourly");
  const again = await settle(p);
  check(!again.greyed && again.ted === on.ted, "the Hourly engine chosen again: open, the same TED");

  await set("d_80b", "Sometimes");
  const bad = await settle(p);
  check(
    bad.ted === "Unavailable" && warnings.some((w) => /d_80b/.test(w) && /Sometimes/.test(w)),
    `"Sometimes" refused by name (TED ${bad.ted})`
  );
  check(bad.marked && bad.shown === "Sometimes", `shown as itself, marked ("${bad.shown}")`);
  await choose("Off");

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
    carried.said === "Off" && carried.shown === "Off" && carried.ted === off.ted,
    `the CSV carries Off (TED ${carried.ted?.toFixed?.(0)}, shown ${carried.shown})`
  );

  // the same file with its Target's d_80b hand-edited to "off"
  const cells = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter((c, i, a) => i < a.length - 1 || c);
  const rows = csv.split(/\r?\n/);
  const at = cells(rows[0]).findIndex((h) => /^"?(d_80b|radiantGains\.hourly\.venting)\b/.test(h.trim()));
  check(at >= 0, `the CSV has a G.3.1 column (${at})`);
  const target = cells(rows[1]);
  target[at] = target[at].endsWith(",") ? "off," : "off";
  rows[1] = target.join("");
  const twoWarned = two.warnings.length;
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), rows.join("\n"));
  const edited = await settle(two.p);
  check(
    edited.said === "off" && edited.ted === "Unavailable" && edited.marked && edited.shown === "off",
    `a hand-edited "off" is the file's, refused (TED ${edited.ted}, shown "${edited.shown}" marked)`
  );
  check(
    /Venting is "off"/.test(edited.title) &&
      two.warnings.slice(twoWarned).some((w) => /d_80b/.test(w) && /"off"/.test(w)),
    `named on the cell and in the console (${edited.title.slice(0, 40)}…)`
  );

  const plain = fs
    .readFileSync(path.join(__dirname, "../../src/template/case-studies/12-residence-phi-low-energy.csv"), "utf8")
    .split(/\r?\n/);
  const col = plain[0].split(",").findIndex((h) => /^(d_80b|radiantGains\.hourly\.venting)/.test(h.trim()));
  check(col === -1, "case study 12's file has no G.3.1 column");
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), plain.join("\n"));
  const fresh = await settle(two.p);
  check(fresh.said === "On" && fresh.refSaid === "On" && !fresh.marked, "a file without the column opens On");

  const all = [...errors, ...two.errors];
  check(all.length === 0, `no page errors (${all.slice(0, 2).join(" / ")})`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
