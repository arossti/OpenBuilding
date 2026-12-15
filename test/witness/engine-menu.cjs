// The Engine menu (Andy 2026-12-15, docs/workplans/O4-CROSSROADS.md), in the page (WebKit), against a served OB:
//   node test/witness/engine-menu.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. the default case opens Static in both models, the menu's check on Static, S10 offering the Static methods;
//  2. Hourly from the menu: S10 runs "ISO 52016-1 Hourly", fixed; TED is the hourly year's; S03's thermostat opens;
//     the Reference is untouched (per model);
//  3. Monthly: S10 runs "ISO 52016-1", fixed; F280 Mode is fixed Off;
//  4. Static again: S10 returns to the method it ran (NRC 60%), TED and TEUI exactly as they opened;
//  5. F280 Mode On under Static runs (case 02 F280's Reference); Hourly from the menu sets it Off and says so;
//  6. a model whose switches disagree with its engine (as a file or a copy could leave it) is refused by name:
//     TED Unavailable, the cause in the console, S10's method shown marked;
//  7. the Reference: the menu names it and acts on it alone;
//  8. the CSV carries each model's engine; a file without the column takes its method's engine (Monthly for
//     "ISO 52016-1"); a file whose engine and method disagree is kept as it says and refused, never set to fit.
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

async function open(b) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  const warnings = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await p.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
  await p.goto(`${URL_}#radiant-gains`);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && window.TEUI?.Engines && document.querySelector('[data-dropdown-id="dd_d_80"]'),
    null,
    { timeout: 60000 }
  );
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

const read = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const d80 = document.querySelector('select[data-dropdown-id="dd_d_80"]');
    const f280 = document.querySelector('select[data-field-id="f280_mode"]');
    const l23 = document.querySelector('[data-dropdown-id="dd_l_23"]');
    return {
      engine: SM.getValue("engine"),
      refEngine: SM.getValue("ref_engine"),
      method: SM.getValue("d_80"),
      refMethod: SM.getValue("ref_d_80"),
      f280: SM.getValue("f280_mode"),
      ted: SM.getValue("d_127"),
      refTed: SM.getValue("ref_d_127"),
      teui: SM.getValue("h_10"),
      shown: d80.value,
      offered: [...d80.options].filter((o) => !o.hidden).map((o) => o.value),
      fixed: d80.disabled,
      marked: !!d80.querySelector("option[data-refused]"),
      f280Fixed: f280?.disabled,
      thermostatGreyed: l23?.disabled,
      checked: [...document.querySelectorAll("#op-engine-menu [data-engine].op-on")].map((b) => b.dataset.engine),
      head: document.getElementById("op-engine-model")?.textContent,
      status: document.getElementById("feedback-area")?.textContent || ""
    };
  });

// wait until the Target's and the Reference's TED have settled
async function settle(p) {
  let last = null;
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(500);
    const now = await read(p);
    if (last && now.ted === last.ted && now.refTed === last.refTed && i > 6) return now;
    last = now;
  }
  return last;
}

(async () => {
  const b = await webkit.launch();
  const { p, errors, warnings } = await open(b);
  const menu = async (engine) => {
    await p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), engine);
    return settle(p);
  };
  const set = (k, v) => p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);

  const start = await settle(p);
  check(
    start.engine === "Static" && start.refEngine === "Static" && start.checked.join() === "Static",
    `the default case opens Static in both models (${start.engine} / ${start.refEngine}), the check on Static`
  );
  check(
    start.offered.join() === "NRC 0%,NRC 40%,NRC 50%,NRC 60%,PH Method" &&
      !start.fixed &&
      start.head === "Target model",
    `S10 offers Static's methods (${start.offered.join(", ")}), the menu names the Target`
  );

  const hourly = await menu("Hourly");
  check(
    hourly.method === "ISO 52016-1 Hourly" && hourly.fixed && hourly.offered.join() === "ISO 52016-1 Hourly",
    `Hourly: S10 runs ${hourly.method}, fixed`
  );
  check(
    Number.isFinite(hourly.ted) && hourly.ted !== start.ted && !hourly.thermostatGreyed,
    `Hourly: TED ${start.ted.toFixed(0)} -> ${hourly.ted.toFixed(0)} kWh (the hourly year), B.1.5 open`
  );
  check(
    hourly.refEngine === "Static" && hourly.refMethod === start.refMethod && hourly.refTed === start.refTed,
    `the Reference untouched (${hourly.refEngine}, ${hourly.refMethod}, TED ${hourly.refTed.toFixed(0)})`
  );

  const monthly = await menu("Monthly");
  check(
    monthly.method === "ISO 52016-1" && monthly.fixed && monthly.f280Fixed && Number.isFinite(monthly.ted),
    `Monthly: S10 runs ${monthly.method}, fixed; F280 Mode fixed Off; TED ${monthly.ted.toFixed(0)} kWh`
  );

  const back = await menu("Static");
  check(
    back.method === start.method && back.ted === start.ted && back.teui === start.teui && !back.fixed,
    `Static again: S10 ${back.method}, TED ${back.ted.toFixed(0)}, TEUI ${back.teui} as it opened`
  );

  await set("engine", "Monthly");
  const refused = await settle(p);
  check(
    refused.ted === "Unavailable" &&
      refused.marked &&
      warnings.some((w) => /Monthly engine runs S10's ISO 52016-1/.test(w)),
    `Monthly with S10 ${refused.method}: TED ${refused.ted}, refused by name, the method marked`
  );
  await set("engine", "Static");
  const healed = await settle(p);
  check(healed.ted === start.ted, `Static again: TED ${healed.ted.toFixed(0)}`);

  await p.evaluate(() => window.TEUI.ReferenceToggle.switchMode("reference"));
  await p.waitForTimeout(1500);
  const ref = await menu("Monthly");
  check(
    ref.head === "Reference model" &&
      ref.refEngine === "Monthly" &&
      ref.refMethod === "ISO 52016-1" &&
      ref.engine === "Static" &&
      ref.ted === start.ted,
    `the Reference: the menu names it (${ref.head}); Monthly on it alone (Target ${ref.engine}, TED ${ref.ted.toFixed(0)})`
  );
  await p.evaluate(() => window.TEUI.ReferenceToggle.switchMode("target"));
  await p.waitForTimeout(1500);
  await menu("Hourly");
  const saved = await settle(p);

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
    carried.engine === "Hourly" &&
      carried.refEngine === "Monthly" &&
      carried.ted === saved.ted &&
      carried.refTed === saved.refTed,
    `the CSV carries each model's engine (${carried.engine} / ${carried.refEngine}), TED as saved`
  );

  // the same file without the engine column: each model takes its method's engine
  const rows = csv.split(/\r?\n/);
  // a CSV line's cells, as written (quotes kept)
  const cells = (line) => {
    const out = [];
    let cell = "";
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      if (ch === "," && !quoted) {
        out.push(cell);
        cell = "";
      } else cell += ch;
    }
    out.push(cell);
    return out;
  };
  const head = cells(rows[0]);
  const at = head.findIndex((h) => /^"?building\.engine\b/.test(h));
  check(at >= 0, `the CSV has an engine column (${head[at]})`);
  const drop = rows
    .map((r) =>
      r
        ? cells(r)
            .filter((_, i) => i !== at)
            .join(",")
        : r
    )
    .join("\n");
  const three = await open(b);
  await three.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), drop);
  const inferred = await settle(three.p);
  check(
    inferred.engine === "Hourly" && inferred.refEngine === "Monthly" && Number.isFinite(inferred.ted),
    `a file without the column: Target ${inferred.engine} (S10 ${inferred.method}), Reference ${inferred.refEngine}`
  );

  // a file whose engine disagrees with its method: kept, refused by name
  const bad = rows
    .map((r, n) => {
      if (n !== 1 || !r) return r;
      const c = cells(r);
      c[at] = "Static";
      return c.join(",");
    })
    .join("\n");
  const four = await open(b);
  await four.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), bad);
  const kept = await settle(four.p);
  check(
    kept.engine === "Static" &&
      kept.method === "ISO 52016-1 Hourly" &&
      kept.ted === "Unavailable" &&
      kept.marked &&
      four.warnings.some((w) => /Static engine runs/.test(w)),
    `a file saying Static with S10 ${kept.method}: kept, TED ${kept.ted}, refused by name`
  );

  // F280 Mode under Static: case 02's F280 file, its Reference On (F280's house, AIM-2 and BASESIMP)
  const five = await open(b);
  await five.p.evaluate(async () => {
    const r = await fetch("src/template/case-studies/02-residence-sb12-net-zero-f280.csv");
    window.TEUI.FileHandler.processImportedCSV(await r.text(), { replaceNotes: true });
  });
  const f280 = await settle(five.p);
  const refF280 = () => five.p.evaluate(() => window.TEUI.StateManager.getValue("ref_f280_mode"));
  check(
    f280.refEngine === "Static" && (await refF280()) === "On" && Number.isFinite(f280.refTed),
    `case 02 F280: the Reference opens Static with F280 Mode On (TED ${f280.refTed?.toFixed?.(0)} kWh)`
  );
  await five.p.evaluate(() => window.TEUI.ReferenceToggle.switchMode("reference"));
  await five.p.waitForTimeout(1500);
  await five.p.evaluate(() => document.querySelector('#op-engine-menu [data-engine="Hourly"]').click());
  const hourlyRef = await settle(five.p);
  check(
    hourlyRef.refEngine === "Hourly" &&
      (await refF280()) === "Off" &&
      Number.isFinite(hourlyRef.refTed) &&
      /F280 Mode is Off/.test(hourlyRef.status) &&
      hourlyRef.ted === f280.ted,
    `Hourly on it: F280 Mode Off, said ("${hourlyRef.status.slice(0, 60)}"); the Target untouched`
  );

  const all = [...errors, ...two.errors, ...three.errors, ...four.errors, ...five.errors];
  check(all.length === 0, `no page errors (${all.slice(0, 2).join(" / ")})`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
