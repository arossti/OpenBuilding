// Chrome's own print to PDF: node chrome-print.cjs <url> <out.pdf> <landscape|portrait> [light]
// With `light` the page is in its light theme when printed (obstyles.css §4b): the sheet must be the same as from
// dark, since light's rules are screen-only.
// The sheet is Letter in the orientation given, as chosen in the print dialog. The page's own @page size
// (landscape) still wins in Chrome unless the URL carries ?anyorientation (see prep.js).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
(async () => {
  const [url, out, orient, theme] = process.argv.slice(2);
  const b = await chromium.launch({ channel: "chrome" });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  if (theme === "light") await p.addInitScript(() => localStorage.setItem("obTheme", "light"));
  await p.goto(url);
  const state = await p.evaluate(fs.readFileSync(path.join(__dirname, "prep.js"), "utf8"));
  const t = setTimeout(() => { console.error("pdf() did not return in 90 s"); process.exit(9); }, 90000);
  await p.pdf({ path: out, format: "Letter", landscape: orient === "landscape", preferCSSPageSize: false, printBackground: false });
  clearTimeout(t);
  console.log("chrome", orient, state, errs.length ? errs : "");
  process.exit(0); // closing can stall once the diagrams are live
})();
