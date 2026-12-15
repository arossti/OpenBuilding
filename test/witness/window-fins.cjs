// S10's window fins (Andy 2026-12-14: "lateral fin definitions"), in the page (WebKit), against a served OB:
//   node test/witness/window-fins.cjs [page URL, default http://localhost:8831/objectivepro.html]
// One window row (G.8.1, S10 74 / S11 89) given a glass of 1.2 x 1.5 m; then:
//  1. off the ISO 52016-1 paths (NRC) the fin boxes are greyed, with the reason in their hover;
//  2. on "ISO 52016-1" and "ISO 52016-1 Hourly", fins typed in the boxes (G 0.1, D 0.6) lock both shading sliders
//     to the geometry's % and move TED; cleared, the sliders are the user's again and TED returns;
//  3. the fins travel in the house CSV: exported, imported into a fresh page, back as typed, the same TED.
// The engine's own fin geometry is test/witness/window-shading.cjs's.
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
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
  await p.goto(`${URL_}#radiant-gains`);
  await p.waitForFunction(() => window.TEUI?.FileHandler && document.querySelector('[data-overhang="fd_74"]'), null, {
    timeout: 60000
  });
  await p.waitForTimeout(5000);
  return { p, errors };
}

(async () => {
  const b = await webkit.launch();
  const { p, errors } = await open(b);
  const set = (k, v) => p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  const type = async (field, v) => {
    await p.fill(`[data-overhang="${field}"]`, v);
    await p.dispatchEvent(`[data-overhang="${field}"]`, "change");
  };
  const read = () =>
    p.evaluate(() => {
      const slider = (c) => document.querySelector(`input[type="range"][data-field-id="${c}_74"]`);
      const box = document.querySelector('[data-overhang="fd_74"]');
      return {
        ted: window.TEUI.StateManager.getValue("d_127"),
        locked: [slider("g").disabled, slider("h").disabled],
        winter: slider("g").value,
        summer: slider("h").value,
        box: { disabled: box.disabled, title: box.title }
      };
    });
  await set("dl_89", "1.2");
  await set("dh_89", "1.5");
  await p.waitForTimeout(2000);

  const nrc = await read();
  check(
    nrc.box.disabled && /ISO 52016-1 methods only/.test(nrc.box.title),
    `NRC: the fin boxes greyed (${nrc.box.title.slice(0, 60)}…)`
  );

  // each ISO method under its engine (the Engine menu, 2026-12-15: Monthly runs "ISO 52016-1", Hourly the hourly)
  for (const [method, engine] of [
    ["ISO 52016-1", "Monthly"],
    ["ISO 52016-1 Hourly", "Hourly"]
  ]) {
    await set("d_80", method);
    await set("engine", engine);
    await p.waitForTimeout(3000);
    await type("fd_74", "");
    await type("fg_74", "");
    await p.waitForTimeout(6000);
    const bare = await read();
    await type("fg_74", "0.1");
    await type("fd_74", "0.6");
    await p.waitForTimeout(8000);
    const fins = await read();
    check(
      !fins.box.disabled && fins.locked.every(Boolean) && !bare.locked.some(Boolean),
      `${method}: the fins lock both sliders (${fins.winter} %, ${fins.summer} %)`
    );
    check(
      Number.isFinite(fins.ted) && fins.ted !== bare.ted,
      `${method}: the fins move TED (${bare.ted.toFixed(0)} -> ${fins.ted.toFixed(0)} kWh)`
    );
  }
  const before = await read();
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
  await two.p.waitForTimeout(9000);
  const back = await two.p.evaluate(() => ["fg_74", "fd_74", "d_127"].map((k) => window.TEUI.StateManager.getValue(k)));
  check(
    back[0] == 0.1 && back[1] == 0.6 && back[2] === before.ted,
    `the CSV carries the fins (G ${back[0]}, D ${back[1]}; TED ${back[2]})`
  );
  check(
    errors.length + two.errors.length === 0,
    `no page errors (${[...errors, ...two.errors].slice(0, 2).join(" / ")})`
  );
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
