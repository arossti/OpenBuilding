// The v3.046-only guard on Excel import (Andy 2026-12-01): open each workbook through File > Open's input and
// report whether the page loaded it or refused it, with the alert's words and the TEUI (h_10) before and after.
// A v3.046 workbook must load (no alert); any other version must be refused and leave the page as it was.
//
//   node test/witness/excel-version.cjs <workbook.xlsx> …   (serve this repo on 8831 first)
//
// The workbooks are not in the repo (they are Andy's); copy them in to test, then delete the copies.
const { webkit } = require("playwright");
const path = require("path");

const URL = process.env.OURS || "http://localhost:8831/objectivepro.html";
const files = process.argv.slice(2);
if (!files.length) {
  console.log("usage: excel-version.cjs <workbook.xlsx> …");
  process.exit(1);
}

(async () => {
  const browser = await webkit.launch();
  let bad = 0;
  for (const file of files) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "1"));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    let alerted = null;
    page.on("dialog", async (d) => {
      alerted = d.message();
      await d.accept();
    });
    await page.goto(URL, { waitUntil: "load" });
    await page.waitForTimeout(3500);
    const read = () =>
      page.evaluate(() => ({
        teui: document.querySelector('[data-field-id="h_10"]')?.textContent.trim(),
        name: document.querySelector('[data-field-id="h_14"]')?.textContent.trim(),
      }));
    const before = await read();
    await page.setInputFiles("#excel-file-input", path.resolve(file));
    await page.waitForTimeout(6000);
    const after = await read();
    const v = /v?(3\.0\d\d)/.exec(path.basename(file))?.[1];
    const want3046 = /3\.?046/.test(path.basename(file));
    const loaded = !alerted;
    const ok = want3046 ? loaded : !loaded && JSON.stringify(before) === JSON.stringify(after);
    if (!ok || errors.length) bad++;
    console.log(
      `${path.basename(file)}: ${loaded ? "LOADED" : "REFUSED"}` +
        (alerted ? ` "${alerted}"` : "") +
        ` | TEUI ${before.teui} → ${after.teui} | project "${before.name}" → "${after.name}"` +
        (ok ? "" : `  ✗ expected ${want3046 ? "to load" : `v${v ?? "?"} refused, page unchanged`}`) +
        (errors.length ? `  ERRORS ${errors.slice(0, 3).join(" | ")}` : "")
    );
    await ctx.close();
  }
  await browser.close();
  console.log(bad ? `FAILED: ${bad} workbook(s)` : "ALL AS EXPECTED");
})();
