// node analyse.cjs <pdf>: pages, where each section starts and ends, which sections are cut by a page break, the disclaimer's pages
const { execFileSync } = require("child_process");
const pdf = process.argv[2];
const xml = execFileSync("pdftotext", ["-bbox", pdf, "-"], { maxBuffer: 1 << 28 }).toString();
const pages = [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((m) => ({ w: +m[1], h: +m[2], words: [...m[3].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((w) => ({ x: +w[1], y: +w[2], x2: +w[3], y2: +w[4], t: w[5] })) }));
const P = pages.length, W = pages[0].w, H = pages[0].h;
const top = Math.min(...pages.map((p) => Math.min(...p.words.map((w) => w.y), 1e9))), bottom = Math.max(...pages.map((p) => Math.max(...p.words.map((w) => w.y2), 0)));
const heads = [];
pages.forEach((p, i) => { const left = Math.min(...p.words.map((w) => w.x), 1e9); for (const w of p.words) if (/^S(0[2-9]|1\d|2[0-2])$/.test(w.t) && w.x < left + 30) heads.push({ s: w.t, page: i + 1, y: w.y, h: w.y2 - w.y }); });
// keep the first of each (a section's number can recur at the left edge inside its own table)
const seen = new Set(), H2 = heads.filter((h) => !seen.has(h.s) && seen.add(h.s));
const disc = pages.findIndex((p) => p.words.some((w) => w.t === "DISCLAIMER")) + 1;
const lastWordY = (pg) => Math.max(...pages[pg - 1].words.map((w) => w.y2), 0);
const firstWordY = (pg) => Math.min(...pages[pg - 1].words.map((w) => w.y), 1e9);
const usable = bottom - top;
const rows = H2.map((h, i) => {
  const n = H2[i + 1];
  let endPage, endY;
  if (n) { if (n.page > h.page && n.y < firstWordY(n.page) + 6) { endPage = n.page - 1; endY = lastWordY(endPage); } else { endPage = n.page; endY = n.y - 10; } }
  else { endPage = (disc || P + 1) - 1; endY = lastWordY(endPage); }
  const len = (endPage - h.page) * usable + (endY - h.y);
  return { s: h.s, from: h.page, to: endPage, pages: endPage - h.page + 1, len: Math.round(len), fits: len <= usable, cut: endPage > h.page };
});
const cutAvoidable = rows.filter((r) => r.cut && r.fits).map((r) => r.s), cutTall = rows.filter((r) => r.cut && !r.fits).map((r) => `${r.s}(${(r.len / usable).toFixed(1)}pp)`);
console.log(JSON.stringify({ pdf: pdf.split("/").pop(), pages: P, sheet: `${W}x${H}`, usablePt: Math.round(usable), textTop: Math.round(top), textBottom: Math.round(bottom), sections: rows.map((r) => r.s.slice(1)).join(" "), cutThoughItFits: cutAvoidable, cutBecauseTallerThanAPage: cutTall, disclaimerPages: disc ? P - disc + 1 : 0, disclaimerFrom: disc }));
if (process.argv[3] === "-v") console.log(rows.map((r) => `${r.s} p${r.from}${r.to > r.from ? "-" + r.to : ""} ${r.len}pt${r.cut ? (r.fits ? "  CUT (fits a page)" : "  cut (taller than a page)") : ""}`).join("\n"));
