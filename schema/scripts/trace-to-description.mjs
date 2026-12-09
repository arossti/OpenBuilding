#!/usr/bin/env node
/**
 * A Take Off, Eh! project JSON → its building description (ABCD G1 TOML), as
 * the page's toolbar button writes it (js/description-export.mjs).
 *
 *   npm run trace-to-description -- <project.json> [--out <file.toml>] [--library <file>] [--imperial | --metric]
 *
 * --library: the assemblies, from an Assembly Builder page (its ASM-START …
 * ASM-END block) or a JSON with `assemblies`; default builders/assembly-builder.html.
 * The description goes to --out, else stdout; warnings go to stderr.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toDescription, sayFine } from "../../js/description-export.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function opt(name) {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}
const out = opt("--out");
const libPath = opt("--library") || path.join(here, "../../builders/assembly-builder.html");
let imperial;
if (args.includes("--imperial")) imperial = true;
if (args.includes("--metric")) imperial = false;
const files = args.filter((a) => !a.startsWith("--"));
if (files.length !== 1) {
  console.error(
    "usage: trace-to-description <project.json> [--out <file.toml>] [--library <file>] [--imperial | --metric]"
  );
  process.exit(2);
}

export function readLibrary(file) {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/\/\*ASM-START\*\/([\s\S]*?)\/\*ASM-END\*\//);
  const lib = JSON.parse(m ? m[1].trim().replace(/;$/, "") : text);
  return lib.assemblies || lib;
}

const project = JSON.parse(fs.readFileSync(files[0], "utf8"));
const r = toDescription(project, { library: readLibrary(libPath), imperial });
if (r.refused) {
  console.error("✗ " + r.refused);
  process.exit(1);
}
if (out) fs.writeFileSync(out, r.text);
else process.stdout.write(r.text);
for (const w of r.warnings) console.error("⚠ " + w);
const snap = sayFine(r.largest.snap, r.quantum) + (r.largest.what ? " (" + r.largest.what + ")" : "");
const g = r.gridLargest;
const gridSnap =
  sayFine(g.snap, r.quantum) +
  (g.what ? " (" + g.what + ")" : "") +
  (g.snap > 0.4 * r.quantum.m ? ": near half the quantum, check the scale" : "");
console.error(
  `✓ ${r.gridAlone ? "the grid" + (r.storeys ? " and " + r.storeys + " storeys" : " alone") : r.plans + " plan(s)"} on the ${r.quantum.label} quantum; largest snap ${snap}; the grid's ${gridSnap}`
);
