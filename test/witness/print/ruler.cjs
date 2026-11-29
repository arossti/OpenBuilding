// node ruler.cjs <pdf>...: from the harness's ruler, the print scale and whether the column's right edge is on the sheet
const { execFileSync } = require("child_process");
for (const pdf of process.argv.slice(2)) {
  const xml = execFileSync("pdftotext", ["-bbox", "-f", "1", "-l", "1", pdf, "-"], { maxBuffer: 1 << 28 }).toString();
  const W = +xml.match(/<page width="([\d.]+)"/)[1];
  const w = (t) => { const m = xml.match(new RegExp(`<word xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">${t}</word>`)); return m && { x: +m[1], x2: +m[3], h: +m[4] - +m[2] }; };
  const L = w("QL"), M = w("QM"), R = w("QR");
  const scale = L && M ? (M.x - L.x) / 1000 : null;
  console.log(pdf.split("/").pop().padEnd(34), "sheet", W, "| pt per column px:", scale ? scale.toFixed(3) : "QM off the sheet", "| column:", L ? L.x.toFixed(0) : "?", "→", R ? R.x2.toFixed(0) + " pt (" + (scale ? Math.round((R.x2 - L.x) / scale) + " px)" : ")") : "RIGHT EDGE OFF THE SHEET", "| 10 px type prints", L ? (L.h).toFixed(1) + " pt tall" : "?");
}
