#!/usr/bin/env node
// OBJECTIVE's version, one number everywhere a user reads it (docs/workplans/O5-VERSION.md, Andy 2026-12-17).
// Node only, no server:
//   node test/witness/version.cjs
// js/shared/version.mjs holds the number (5.001; a minor build carries 5.002 and on). The pages' static text
// states it too, so this reads every served page and script, comments set aside (those written before the
// rollover date keep the name they were written under), and checks:
//  1. the constant is three decimals;
//  2. every "OBJECTIVE <number>" a page or script would show is the constant's (V3's own page under src/obc/
//     states V3's 4.011 and is not this tool's);
//  3. the masthead's tag states it;
//  4. no page or script outside a comment still says "4.0" of the tool, and no script or witness still names the
//     entry script or the browser's keys as they were (objective4…).
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "../..");
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const VERSION = /OBJECTIVE_VERSION = "([^"]+)"/.exec(read("js/shared/version.mjs"))?.[1];
check(/^\d+\.\d{3}$/.test(VERSION || ""), `js/shared/version.mjs states the version, three decimals (${VERSION})`);

// what a file would show: HTML comments, block comments and whole-line // comments set aside
const shown = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*)/.test(line))
    .join("\n");
const walk = (dir, keep) =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    return e.isDirectory() ? walk(rel, keep) : keep(rel) ? [rel] : [];
  });
const PAGES = ["objectivepro.html", "f280-summary.html", "takeoffeh.html", "obcmatrix.html", "dependencies.html"];
const SCRIPTS = walk("js", (f) => /\.(mjs|js)$/.test(f));
const stated = [];
const stale = [];
for (const f of [...PAGES, ...SCRIPTS]) {
  const text = shown(read(f));
  for (const m of text.matchAll(/OBJECTIVE (\d+\.\d+)/g)) stated.push([f, m[1]]);
  // the tool's old number, as a word of its own: "4.0's", "What 4.0 changes", "OBJECTIVE 4" (never a licence's
  // "4.0 International", a library's version or a figure)
  for (const m of text.matchAll(
    /(?:OBJECTIVE 4\b|\bO4\b|\b[Ww]hat 4\.0\b|\b4\.0's|\bIn 4\.0\b|4\.0 · in development)/g
  )) {
    stale.push(`${f}: "${m[0]}"`);
  }
}
const wrong = stated.filter(([, v]) => v !== VERSION);
check(
  stated.length >= 8 && wrong.length === 0,
  `every "OBJECTIVE <number>" shown is ${VERSION} (${stated.length} places in ${new Set(stated.map(([f]) => f)).size} files${wrong.length ? `; not: ${wrong.map(([f, v]) => `${f} ${v}`).join(", ")}` : ""})`
);
check(
  read("objectivepro.html").includes(`<span class="op-brand-tag">${VERSION} · in development</span>`),
  `the masthead's tag states ${VERSION}`
);
check(stale.length === 0, `no page or script shows the old number (${stale.join("; ") || "none"})`);

const OLD = /objective4(\.mjs|DisclaimerSeen|View|Help)|window\.O4\b/;
const named = [
  ...PAGES,
  ...SCRIPTS,
  ...walk("test/witness", (f) => /\.(cjs|mjs|js|sh)$/.test(f) && !f.endsWith("version.cjs"))
].filter((f) => OLD.test(read(f)));
check(
  named.length === 0,
  `no page, script or witness names the entry script or the browser's keys as they were (${named.join(", ") || "none"})`
);
check(
  fs.existsSync(path.join(ROOT, "js/objective5.mjs")) && !fs.existsSync(path.join(ROOT, "js/objective4.mjs")),
  "the entry script is js/objective5.mjs"
);

console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
process.exit(fails ? 1 : 0);
