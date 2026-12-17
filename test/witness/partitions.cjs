// S05 E.3.8 Partitions + Demising (d_42b, Andy 2026-12-17), in the page (WebKit), against a served OB:
//   node test/witness/partitions.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. the default case: 0 in both models, E.3.9 (the surface) 0, greyed under S10's default method (only the hourly
//     method reads it); the row sits under E.3.6;
//  2. the Hourly engine: E.3.8 opens at 0 with the TED of a year with no partitions; the slider at 1.30 on the Target
//     moves the Target's TED, never the Reference's, which keeps 0 (Reference and Target are independent); E.3.9
//     shows 2 x 1.30 x the floor area; 0 again gives the same TED; under Monthly it is greyed and unread;
//  3. a value that is no ratio (words, a negative, above the range) makes TED Unavailable, the field named in the
//     console and on the cell (no quiet fallback to 0);
//  4. the house CSV carries 1.30 into a fresh page, the same TED, and a ratio between the slider's steps (0.665)
//     whole; a file whose Target says "lots" (hand-edited) is kept as the file's and refused by name, never the
//     previous project's value; a file without the column opens 0.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
const SLIDER = 'td[data-field-id="d_42b"] input[type="range"]';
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
  await p.goto(`${URL_}#emissions`);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && document.querySelector('td[data-field-id="d_42b"] input[type="range"]'),
    null,
    { timeout: 60000 }
  );
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

const read = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const cell = document.querySelector('td[data-field-id="d_42b"]');
    const slider = cell.querySelector('input[type="range"]');
    const surface = document.querySelector('td[data-field-id="i_42b"]');
    const rows = [...document.querySelectorAll("#emissions tr[data-id]")].map((r) => r.dataset.id);
    return {
      ted: SM.getValue("d_127"),
      refTed: SM.getValue("ref_d_127"),
      said: SM.getValue("d_42b"),
      refSaid: SM.getValue("ref_d_42b"),
      floor: parseFloat(String(SM.getValue("h_15")).replace(/,/g, "")),
      slider: slider.value,
      shown: cell.querySelector(".slider-value").textContent.trim(),
      greyed: slider.disabled,
      surface: surface.textContent.trim(),
      surfaceGreyed: surface.classList.contains("disabled-input"),
      title: cell.title, // on the cell: Firefox hides a disabled control's
      min: slider.min,
      max: slider.max,
      step: slider.step,
      order: rows.slice(rows.indexOf("E.3.6"), rows.indexOf("E.3.6") + 2).join(" ")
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
const num = (text) => parseFloat(String(text).replace(/,/g, ""));

(async () => {
  const b = await webkit.launch();
  const { p, errors, warnings } = await open(b);
  const set = (k, v) => p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  // the slider as a hand moves it: its value, then input and change (FieldManager commits on change)
  const slide = async (v) => {
    await p.evaluate(
      ([sel, v]) => {
        const s = document.querySelector(sel);
        s.value = v;
        s.dispatchEvent(new Event("input", { bubbles: true }));
        s.dispatchEvent(new Event("change", { bubbles: true }));
      },
      [SLIDER, String(v)]
    );
    return settle(p);
  };

  const start = await settle(p);
  check(
    num(start.said) === 0 && num(start.refSaid) === 0 && num(start.slider) === 0 && start.shown === "0.00",
    `the default case: 0 in both models (${start.said}, ${start.refSaid}; shown ${start.shown})`
  );
  check(num(start.surface) === 0, `E.3.9 shows no surface (${start.surface})`);
  check(start.order === "E.3.6 E.3.8", `the row sits under E.3.6 (${start.order})`);
  check(
    start.min === "0" && start.max === "3" && start.step === "0.01",
    `the slider runs 0 to 3 by 0.01 (${start.min}, ${start.max}, ${start.step})`
  );
  check(
    start.greyed && start.surfaceGreyed && /Hourly method only/.test(start.title),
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
  const none = await settle(p);
  check(
    !none.greyed && !none.surfaceGreyed && none.title === "" && Number.isFinite(none.ted),
    `S10 hourly: E.3.8 open, TED ${none.ted?.toFixed?.(0)} kWh (no partitions)`
  );
  const some = await slide(1.3);
  check(
    num(some.said) === 1.3 && some.shown === "1.30" && Number.isFinite(some.ted) && some.ted !== none.ted,
    `1.30 moves the Target's TED (${none.ted.toFixed(0)} -> ${some.ted.toFixed(0)} kWh)`
  );
  check(
    Math.abs(num(some.surface) - 2 * 1.3 * some.floor) < 0.006,
    `E.3.9: ${some.surface} m² = 2 x 1.30 x ${some.floor} m² of floor`
  );
  check(num(some.refSaid) === 0 && some.refTed === none.refTed, `the Reference keeps 0 and its TED (${none.refTed})`);
  // the Reference's own, set on its screen: the Target's stays
  await toggle();
  const refSome = await slide(0.7);
  check(
    num(refSome.refSaid) === 0.7 &&
      num(refSome.said) === 1.3 &&
      refSome.ted === some.ted &&
      refSome.refTed !== none.refTed,
    `the Reference's own 0.70 moves the Reference alone (${none.refTed} -> ${refSome.refTed})`
  );
  await slide(0);
  await toggle();
  const back = await slide(0);
  check(back.ted === none.ted && back.refTed === none.refTed, `0 again in both: the same TEDs (${back.ted})`);

  // the engine changed (S10's method with it): E.3.8 greys again at once, and Monthly does not read it
  await menu("Monthly");
  const monthly = await settle(p);
  check(monthly.greyed && /Hourly method only/.test(monthly.title), "the Monthly engine chosen: greyed again");
  await set("d_42b", "1.3");
  const unread = await settle(p);
  check(unread.ted === monthly.ted, `Monthly does not read it: TED ${unread.ted?.toFixed?.(0)} at 0 and at 1.30`);
  await set("d_42b", "0");
  await menu("Hourly");
  const again = await settle(p);
  check(!again.greyed && again.ted === none.ted, "the Hourly engine chosen again: open, the same TED");

  for (const bad of ["lots", "-0.5", "250"]) {
    const warned = warnings.length;
    await set("d_42b", bad);
    const r = await settle(p);
    check(
      r.ted === "Unavailable" &&
        r.surface === "Unavailable" &&
        warnings.slice(warned).some((w) => /d_42b/.test(w) && w.includes(`"${bad}"`)) &&
        r.title.includes(`"${bad}"`),
      `"${bad}" refused by name (TED ${r.ted}; ${r.title.slice(0, 60)}…)`
    );
  }
  await set("d_42b", "0");
  await slide(1.3);

  const exportCsv = (page) =>
    page.evaluate(async () => {
      let blob;
      URL.createObjectURL = (x) => ((blob = x), "blob:x");
      URL.revokeObjectURL = () => {};
      HTMLAnchorElement.prototype.click = () => {};
      window.TEUI.FileHandler.exportToCSV();
      return await blob.text();
    });
  const csv = await exportCsv(p);
  const two = await open(b);
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), csv);
  const carried = await settle(two.p);
  check(
    num(carried.said) === 1.3 && carried.shown === "1.30" && carried.ted === some.ted && num(carried.refSaid) === 0,
    `the CSV carries 1.30 and the Reference's 0 (TED ${carried.ted?.toFixed?.(0)}, shown ${carried.shown})`
  );
  // the same file with its Target's d_42b hand-edited: between the slider's steps, then words
  const cells = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter((c, i, a) => i < a.length - 1 || c);
  const rows = csv.split(/\r?\n/);
  const at = cells(rows[0]).findIndex((h) => /^"?(d_42b|building\.partitionRatio)\b/.test(h.trim()));
  check(at >= 0, `the CSV has an E.3.8 column (${at})`);
  const withTarget = (v) => {
    const target = cells(rows[1]);
    target[at] = target[at].endsWith(",") ? `${v},` : v;
    return [rows[0], target.join(""), ...rows.slice(2)].join("\n");
  };
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), withTarget("0.665"));
  const fine = await settle(two.p);
  check(
    num(fine.said) === 0.665 &&
      Math.abs(num(fine.surface) - 2 * 0.665 * fine.floor) < 0.006 &&
      Number.isFinite(fine.ted),
    `a file's 0.665 is taken whole (E.3.9 ${fine.surface} m², shown ${fine.shown})`
  );
  const again2 = await exportCsv(two.p);
  check(
    num(cells(again2.split(/\r?\n/)[1])[at].replace(/,$/, "")) === 0.665,
    `and saved whole (${cells(again2.split(/\r?\n/)[1])[at]})`
  );
  const twoWarned = two.warnings.length;
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), withTarget("lots"));
  const edited = await settle(two.p);
  check(
    edited.said === "lots" && edited.ted === "Unavailable" && /"lots"/.test(edited.shown),
    `a hand-edited "lots" is the file's, refused (TED ${edited.ted}, shown ${edited.shown})`
  );
  check(
    /Partitions \+ Demising \(d_42b\) is "lots"/.test(edited.title) &&
      two.warnings.slice(twoWarned).some((w) => /d_42b/.test(w) && /"lots"/.test(w)),
    `named on the cell and in the console (${edited.title.slice(0, 50)}…)`
  );

  const plain = fs
    .readFileSync(path.join(__dirname, "../../src/template/case-studies/12-residence-phi-low-energy.csv"), "utf8")
    .split(/\r?\n/);
  const col = plain[0].split(",").findIndex((h) => /^(d_42b|building\.partitionRatio)/.test(h.trim()));
  check(col === -1, "case study 12's file has no E.3.8 column");
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), plain.join("\n"));
  const fresh = await settle(two.p);
  check(
    num(fresh.said) === 0 && num(fresh.refSaid) === 0 && fresh.shown === "0.00",
    `a file without the column opens 0 in both models (${fresh.said}, ${fresh.refSaid})`
  );

  const all = [...errors, ...two.errors];
  check(all.length === 0, `no page errors (${all.slice(0, 2).join(" / ")})`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
