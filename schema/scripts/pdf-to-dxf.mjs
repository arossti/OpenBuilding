#!/usr/bin/env node
/**
 * Take Off, Eh! — PDF → DXF from the command line (the browser's own export,
 * js/dxf-export.mjs, run on npm pdfjs-dist).
 *
 * Usage:
 *   node schema/scripts/pdf-to-dxf.mjs <pdf> --page N --scale <ratio> [--imperial] [--out x.dxf]
 *                                       [--items items.json] [--drop TEXT,HATCH]
 *
 *   --scale  the sheet's scale as a ratio: 48 for 1/4"=1'-0", 100 for 1:100.
 *            Or --ppm <pdf units per metre> for a measured calibration.
 *   --imperial  write inches ($INSUNITS 1) instead of millimetres.
 *   --items  also write the classified items (canvas space) as JSON, for a debug render.
 *
 * Prints the per-layer entity and vertex counts and the file size.
 */

import { readFile, writeFile } from "node:fs/promises";
import { exportDxf } from "../../js/dxf-export.mjs";

function parseArgs(argv) {
  const a = { pdf: null, page: 1, scale: null, ppm: null, imperial: false, out: null, items: null, drop: [] };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--page") a.page = parseInt(argv[++i], 10);
    else if (v === "--scale") a.scale = parseFloat(argv[++i]);
    else if (v === "--ppm") a.ppm = parseFloat(argv[++i]);
    else if (v === "--imperial") a.imperial = true;
    else if (v === "--out") a.out = argv[++i];
    else if (v === "--items") a.items = argv[++i];
    else if (v === "--drop") a.drop = argv[++i].split(",");
    else if (!a.pdf) a.pdf = v;
  }
  if (!a.pdf || (!a.scale && !a.ppm)) {
    console.error("usage: pdf-to-dxf.mjs <pdf> --page N (--scale 48 | --ppm 59.06) [--imperial] [--out x.dxf]");
    process.exit(2);
  }
  return a;
}

const args = parseArgs(process.argv.slice(2));
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const doc = await pdfjs.getDocument({ data: new Uint8Array(await readFile(args.pdf)), verbosity: 0 }).promise;
const page = await doc.getPage(args.page);
const vp = page.getViewport({ scale: 1 });
const ops = await page.getOperatorList();

// A ratio 1:R at PDF points: R real mm per paper mm, 72/25.4 points per paper mm.
const ppm = args.ppm || ((72 / 25.4) * 1000) / args.scale;

const t0 = Date.now();
const res = exportDxf(ops, vp.transform, pdfjs.OPS, {
  pdfUnitsPerMetre: ppm,
  imperial: args.imperial,
  pageHeight: vp.height,
  pageWidth: vp.width,
  dropLayers: args.drop
});
const ms = Date.now() - t0;

const out = args.out || args.pdf.replace(/\.pdf$/i, "") + "-p" + args.page + ".dxf";
await writeFile(out, res.dxf);
if (args.items) await writeFile(args.items, JSON.stringify({ width: vp.width, height: vp.height, items: res.items }));

console.log(`${out}: ${(res.stats.bytes / 1024 / 1024).toFixed(2)} MB, ${res.stats.shapes} PDF shapes, ${ms} ms`);
console.log(`weights (pt): medium ≥ ${res.stats.weights.medium}, heavy ≥ ${res.stats.weights.heavy}`);
console.log("weight histogram (pt → length):", JSON.stringify(res.stats.weights.hist));
const rows = Object.entries(res.stats.layers).sort((x, y) => y[1].entities - x[1].entities);
for (const [name, s] of rows)
  console.log(
    `  ${name.padEnd(16)} ${String(s.entities).padStart(7)} entities ${String(s.vertices).padStart(8)} vertices`
  );
