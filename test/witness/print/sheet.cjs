// node sheet.cjs <pdf> <out.png> [cols] [dpi]: every page of the PDF, side by side, numbered
const { execFileSync } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const { webkit } = require("playwright");
(async () => {
  const [pdf, out, cols = "5", dpi = "45"] = process.argv.slice(2);
  const d = fs.mkdtempSync(path.join(path.dirname(out), "pp-"));
  execFileSync("pdftoppm", ["-r", dpi, "-png", pdf, path.join(d, "p")]);
  const files = fs.readdirSync(d).sort();
  const html = `<body style="margin:8px;background:#777;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},max-content);gap:8px">` + files.map((f, i) => `<div style="position:relative"><img src="data:image/png;base64,${fs.readFileSync(path.join(d, f)).toString("base64")}" style="display:block;background:#fff"><b style="position:absolute;right:3px;bottom:2px;background:#ff0;padding:0 3px">${i + 1}</b></div>`).join("") + "</div></body>";
  const b = await webkit.launch(); const p = await b.newPage({ viewport: { width: 2400, height: 800 } });
  await p.setContent(html); await p.locator("body > div").screenshot({ path: out }); await b.close();
  fs.rmSync(d, { recursive: true }); console.log(out, files.length, "pages");
})();
