// S11's host and S10's orientation (2026-12-15, docs/workplans/O4-CROSSROADS.md: engine-reads.cjs found "No host"
// left the host's facing in S10, so the window's own orientation was lost), in the page (WebKit), against a served OB:
//   node test/witness/unhost-orientation.cjs [page URL, default http://localhost:8831/objectivepro.html]
//  1. case 03: its North window (S11 row 88, S10 73) hosted on B.5 (facing Average) takes Average; No host gives
//     North back, and TED and the energy total are exactly as they opened;
//  2. case 01: a window row with an area hosted on the roof takes Skylight; No host gives its own back, exactly;
//  3. a second host while hosted (roof, then wall) keeps the first own orientation: No host gives it back;
//  4. the house CSV carries the own orientation of a hosted row (eo_73) into a fresh page, where No host gives it
//     back; a row with no host writes no eo_;
//  5. the Reference: hosting in the Target keeps the Reference's orientation and own orientation as they were.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};
const caseText = (f) => fs.readFileSync(path.join(__dirname, "../../src/template/case-studies", f), "utf8");

async function open(b, text) {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(URL_);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && document.querySelector('select[data-field-id="ch_88"]'),
    null,
    { timeout: 120000 }
  );
  await p.waitForTimeout(3500);
  await p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t, { replaceNotes: true }), text);
  await p.waitForTimeout(4500);
  return { p, errors };
}

const read = (p, s11, s10) =>
  p.evaluate(
    ([s11, s10]) => {
      const S = window.TEUI.StateManager;
      return {
        ted: S.getValue("d_127"),
        total: S.getValue("j_32"),
        host: S.getValue(`ch_${s11}`),
        facing: S.getValue(`e_${s10}`),
        own: S.getValue(`eo_${s10}`) || "",
        shown: document.querySelector(`select[data-field-id="e_${s10}"]`)?.value,
        refFacing: S.getValue(`ref_e_${s10}`),
        refOwn: S.getValue(`ref_eo_${s10}`) || ""
      };
    },
    [s11, s10]
  );
const host = async (p, s11, s10, v) => {
  await p.evaluate(
    ([s11, v]) => {
      const s = document.querySelector(`select[data-field-id="ch_${s11}"]`);
      s.value = v;
      s.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [s11, v]
  );
  await p.waitForTimeout(1500);
  return read(p, s11, s10);
};
const type = async (p, id, v) => {
  await p.evaluate(
    ([id, v]) => {
      const h = document.querySelector(`[data-field-id="${id}"]`);
      const c = h.hasAttribute("contenteditable") ? h : h.querySelector("[contenteditable]");
      c.focus();
      c.textContent = v;
      c.dispatchEvent(new FocusEvent("blur"));
      c.blur();
    },
    [id, v]
  );
  await p.waitForTimeout(1500);
};

(async () => {
  const b = await webkit.launch();

  // 1. case 03's North window on the wall
  const c3 = await open(b, caseText("03-residence-phi-classic-f280.csv"));
  const start = await read(c3.p, "88", "73");
  check(
    start.facing === "North" && start.host === "" && start.own === "",
    `case 03: row 73 opens North, no host (${start.facing})`
  );
  const walled = await host(c3.p, "88", "73", "86");
  check(
    walled.facing === "Average" && walled.own === "North" && walled.shown === "Average",
    `hosted on B.5: Average, its own North kept (${walled.facing}, own ${walled.own})`
  );
  check(walled.refFacing === start.refFacing && walled.refOwn === "", `the Reference untouched (${walled.refFacing})`);

  // 4. the CSV carries the own orientation of a hosted row
  const csv = await c3.p.evaluate(async () => {
    let blob;
    URL.createObjectURL = (x) => ((blob = x), "blob:x");
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
    window.TEUI.FileHandler.exportToCSV();
    return await blob.text();
  });
  const head = csv
    ? csv
        .split(/\r?\n/)[0]
        .split(",")
        .map((h) => h.split(":")[0].trim())
    : [];
  check(head.includes("eo_73") && !head.includes("eo_74"), `the CSV writes eo_73 (hosted), not eo_74 (not hosted)`);

  const back = await host(c3.p, "88", "73", "");
  check(
    back.facing === "North" && back.own === "" && back.shown === "North",
    `No host: North again, the own cleared (${back.facing})`
  );
  check(
    back.ted === start.ted && back.total === start.total,
    `TED and the total as they opened (${back.ted} / ${start.ted})`
  );

  // 4b. a fresh page opens the saved file, hosted: No host gives North back
  if (csv) {
    const f = await open(b, csv);
    const opened = await read(f.p, "88", "73");
    check(
      opened.facing === "Average" && opened.own === "North",
      `the saved file opens hosted, its own North (${opened.own})`
    );
    const freed = await host(f.p, "88", "73", "");
    check(freed.facing === "North", `No host in the fresh page: North (${freed.facing})`);
    check(!f.errors.length, `no page errors (${f.errors.length})`);
    await f.p.context().close();
  }
  check(!c3.errors.length, `case 03: no page errors (${c3.errors.length})`);
  await c3.p.context().close();

  // 2. case 01: an empty skylight row given an area, hosted on the roof
  const c1 = await open(b, caseText("01-assembly-obc-sb10.csv"));
  await type(c1.p, "d_78a", "10");
  const s0 = await read(c1.p, "93a", "78a");
  const sky = await host(c1.p, "93a", "78a", "85");
  check(
    sky.facing === "Skylight" && sky.own === s0.facing,
    `case 01: row 78a on the roof: Skylight, its own ${sky.own}`
  );
  // 3. a second host while hosted keeps the first own orientation
  const wall = await host(c1.p, "93a", "78a", "86");
  check(wall.own === s0.facing, `then the wall: ${wall.facing}, its own still ${wall.own}`);
  const free = await host(c1.p, "93a", "78a", "");
  check(
    free.facing === s0.facing && free.ted === s0.ted && free.total === s0.total,
    `No host: ${free.facing}, TED and total exactly back`
  );
  check(!c1.errors.length, `case 01: no page errors (${c1.errors.length})`);
  await c1.p.context().close();

  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
