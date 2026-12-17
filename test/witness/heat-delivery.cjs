// S13 M.1.7 Heat Delivery (d_113b, Andy 2026-12-17), in the page (WebKit), against a served OB:
//   node test/witness/heat-delivery.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. the default case: Radiant Slab in both models, 50 % to the room air (M.1.8), greyed under S10's default
//     method (only the hourly method reads it); the row sits under M.1.0, above M.2.1;
//  2. S10 "ISO 52016-1 Hourly": M.1.7 opens; Forced Air on the Target moves the Target's TED, never the
//     Reference's, and the Reference keeps Radiant Slab (Reference and Target are independent); every method gives
//     a TED, in the order of its share under an air thermostat; Radiant Slab again gives the same TED;
//  3. a value that is no method makes TED Unavailable, the field named in the console (no quiet fallback);
//  4. the house CSV carries Forced Air into a fresh page, the same TED; a file whose Target says "forced air"
//     (hand-edited) is kept as the file's, refused by name and shown marked, never the previous project's choice;
//     a file without the column opens Radiant Slab.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
const SELECT = '[data-dropdown-id="dd_d_113b"]';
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
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(`${URL_}#mechanical`);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && document.querySelector('[data-dropdown-id="dd_d_113b"]'),
    null,
    { timeout: 60000 }
  );
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

const read = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const select = document.querySelector('[data-dropdown-id="dd_d_113b"]');
    const rows = [...document.querySelectorAll("#mechanicalLoads tr[data-id]")].map((r) => r.dataset.id);
    return {
      ted: SM.getValue("d_127"),
      refTed: SM.getValue("ref_d_127"),
      said: SM.getValue("d_113b"),
      refSaid: SM.getValue("ref_d_113b"),
      shown: select.value,
      greyed: select.disabled,
      share: document.querySelector('td[data-field-id="h_113b"]').textContent.trim(),
      shareGreyed: document.querySelector('td[data-field-id="h_113b"]').classList.contains("disabled-input"),
      title: document.querySelector('td[data-field-id="d_113b"]').title, // on the cell: Firefox hides a disabled one's
      marked: !!select.querySelector("option[data-refused]"),
      options: [...select.options].map((o) => o.value),
      order: rows.slice(rows.indexOf("M.1.0"), rows.indexOf("M.1.0") + 3).join(" ")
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
    await p.selectOption(SELECT, v);
    return settle(p);
  };
  const METHODS = await p.evaluate(() => window.TEUI.HeatDelivery.METHODS);

  const start = await settle(p);
  check(
    start.said === "Radiant Slab" && start.refSaid === "Radiant Slab" && start.shown === "Radiant Slab",
    "the default case: Radiant Slab in both models"
  );
  check(start.share === "50%", `M.1.8 shows its share to the room air (${start.share})`);
  check(start.order === "M.1.0 M.1.7 M.2.1", `the row sits under M.1.0 (${start.order})`);
  check(
    start.options.join("|") === METHODS.map((m) => m[0]).join("|") && METHODS.length === 7,
    `the seven methods (${start.options.join(", ")})`
  );
  check(
    start.greyed && start.shareGreyed && /Hourly method only/.test(start.title),
    `greyed off the hourly method (${start.title.slice(0, 50)}…)`
  );

  // the Engine menu sets the model on screen: the Reference's first, then the Target's
  const menu = (e) => p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);
  const toggle = () => p.evaluate(() => window.TEUI.ReferenceToggle.toggleReferenceDisplay());
  await toggle();
  await menu("Hourly");
  await settle(p);
  await toggle();
  await menu("Hourly");
  const slab = await settle(p);
  check(
    !slab.greyed && !slab.shareGreyed && Number.isFinite(slab.ted),
    `S10 hourly: M.1.7 open, TED ${slab.ted?.toFixed?.(0)} kWh (Radiant Slab)`
  );
  const air = await choose("Forced Air");
  check(
    air.said === "Forced Air" && Number.isFinite(air.ted) && air.ted !== slab.ted && air.share === "100%",
    `Forced Air moves the Target's TED (${slab.ted.toFixed(0)} -> ${air.ted.toFixed(0)} kWh), M.1.8 ${air.share}`
  );
  check(
    air.refSaid === "Radiant Slab" && air.refTed === slab.refTed,
    `the Reference keeps Radiant Slab and its TED (${slab.refTed})`
  );
  // every method runs; under an air thermostat the need rises as the radiant part does (the surfaces are warmed
  // to hold the air), so the TEDs come in the order of the shares
  await set("l_23", "Air");
  const teds = [];
  for (const [value, , share] of METHODS) {
    const r = await choose(value);
    teds.push(r.ted);
    check(
      Number.isFinite(r.ted) && r.share === `${Math.round(share * 100)}%`,
      `${value}: TED ${r.ted?.toFixed?.(0)} kWh, ${r.share} to the air`
    );
  }
  check(
    teds.every((t, i) => i === 0 || t > teds[i - 1]),
    "under an air thermostat the TED rises as the share to the air falls"
  );
  await set("l_23", "Operative");
  const back = await choose("Radiant Slab");
  check(back.ted === slab.ted, `Radiant Slab again: the same TED (${back.ted})`);

  // the engine changed (S10's method with it): M.1.7 greys again at once
  await menu("Monthly");
  const monthly = await settle(p);
  check(monthly.greyed && /Hourly method only/.test(monthly.title), "the Monthly engine chosen: greyed again");
  const monthlyAir = await p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const before = SM.getValue("d_127");
    SM.setValue("d_113b", "Forced Air", "user-modified");
    return before;
  });
  const unread = await settle(p);
  check(unread.ted === monthlyAir, `Monthly does not read it: TED ${unread.ted?.toFixed?.(0)} under either method`);
  await set("d_113b", "Radiant Slab");
  await menu("Hourly");
  const again = await settle(p);
  check(!again.greyed && again.ted === slab.ted, "the Hourly engine chosen again: open, the same TED");

  await set("d_113b", "Underfloor");
  const bad = await settle(p);
  check(
    bad.ted === "Unavailable" && warnings.some((w) => /d_113b/.test(w) && /Underfloor/.test(w)),
    `"Underfloor" refused by name (TED ${bad.ted})`
  );
  check(bad.marked && bad.shown === "Underfloor", `and shown marked (${bad.shown})`);
  await choose("Forced Air");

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
    carried.said === "Forced Air" && carried.shown === "Forced Air" && carried.ted === air.ted,
    `the CSV carries Forced Air (TED ${carried.ted?.toFixed?.(0)}, shown ${carried.shown})`
  );
  check(carried.refSaid === "Radiant Slab", `and the Reference's Radiant Slab (${carried.refSaid})`);
  // the same file with its Target's d_113b hand-edited to "forced air"
  const cells = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter((c, i, a) => i < a.length - 1 || c);
  const rows = csv.split(/\r?\n/);
  const at = cells(rows[0]).findIndex((h) => /^"?(d_113b|mechanical\.heating\.delivery)\b/.test(h.trim()));
  check(at >= 0, `the CSV has an M.1.7 column (${at})`);
  const target = cells(rows[1]);
  target[at] = target[at].endsWith(",") ? "forced air," : "forced air";
  rows[1] = target.join("");
  const twoWarned = two.warnings.length;
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), rows.join("\n"));
  const edited = await settle(two.p);
  check(
    edited.said === "forced air" && edited.ted === "Unavailable" && edited.marked && edited.shown === "forced air",
    `a hand-edited "forced air" is the file's, refused (TED ${edited.ted}, shown "${edited.shown}" marked)`
  );
  check(
    /Heat Delivery is "forced air"/.test(edited.title) &&
      two.warnings.slice(twoWarned).some((w) => /d_113b/.test(w) && /"forced air"/.test(w)),
    `named on the cell and in the console (${edited.title.slice(0, 40)}…)`
  );

  const plain = fs
    .readFileSync(path.join(__dirname, "../../src/template/case-studies/12-residence-phi-low-energy.csv"), "utf8")
    .split(/\r?\n/);
  const col = plain[0].split(",").findIndex((h) => /^(d_113b|mechanical\.heating\.delivery)/.test(h.trim()));
  check(col === -1, "case study 12's file has no M.1.7 column");
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), plain.join("\n"));
  const fresh = await settle(two.p);
  check(
    fresh.said === "Radiant Slab" && fresh.refSaid === "Radiant Slab" && !fresh.marked,
    "a file without the column opens Radiant Slab"
  );

  const all = [...errors, ...two.errors];
  check(all.length === 0, `no page errors (${all.slice(0, 2).join(" / ")})`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
