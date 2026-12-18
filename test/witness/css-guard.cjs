// The CSS consolidation's guard (docs/workplans/CSS-CONSOLIDATION.md §6): every element's computed look and box,
// on every page, in each state, at three widths, in Chrome and WebKit (and Firefox, where it runs: below). Run it before a CSS change and after it, then
// diff the two: a refactor PR must show no difference it does not name.
//
// Elements are keyed by their place in the page (tag and child index from <body>), never by class or ID, so a
// rename shows as no difference. Each run starts a fresh browser context: nothing cached, the hard refresh a user
// would need.
// A snap takes about a minute: each state loads once and is resized to the other widths, the two browsers run side
// by side, four states at a time. Main's snap serves every PR until main moves (the workplan: How to run the guard).
//
//   python3 schema/scripts/nocache-serve.py 8831
//   node test/witness/css-guard.cjs snap <dir> [--browser chrome|webkit|both|firefox|chromium|a,b…] [--base …]
//                                              [--theme dark|light]
//   node test/witness/css-guard.cjs diff <dirA> <dirB>
//   node test/witness/css-guard.cjs legibility <dir>
//   node test/witness/css-guard.cjs wraps <macDir> <pcDir>
//   node test/witness/css-guard.cjs cross <dir> [--against chromium] [--browser firefox]
//
// The pages have two themes (obstyles.css §4b, docs/workplans/O5-LIGHT-MODE.md): a snap is of one, dark unless
// --theme light. A CSS change is guarded in both (snap and diff each against main's of the same theme), and
// legibility <dir> on the light snap is how light's inks are held to their contrast.
//
// snap writes <dir>/<browser>/<state>@<width>.json and a full-page .png beside each; diff reports, per file, how
// many elements changed and the first of them, property by property. Options: --only state,… --width 1512,…
//
// A PC, as near as a Mac can come (§6.4): snap --pc [--dpr 1.25] swaps the Mac's faces for their Windows stand-ins'
// metrics (Arial for Segoe UI, Courier New for Consolas) and renders at device scale 1 (or --dpr); then wraps <mac>
// <pc> lists text that clips, or takes more lines, on the PC than on the Mac.
// legibility <dir> lists text under 10 px, under WCAG AA contrast (4.5:1; 3:1 at 18 px and over) against the
// ground it sits on, and text its box cuts off.
//
// Firefox (Andy 2026-12-05): Playwright's Firefox does not launch on macOS 27, so the Firefox pass runs on Rakuna
// (Linux). Snap main and the branch there, never against a Mac's snap (the fonts differ), with Playwright's own
// Chromium beside it (Rakuna has no Google Chrome): snap <dir> --browser chromium,firefox, then diff as above, and
// cross <dir> lists text Firefox cuts off, or breaks onto more lines, where Chromium does not. Rakuna's shell needs
//   export PATH=$HOME/.local/opt/node/bin:$PATH PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64
// (Playwright 1.56.1 does not know Ubuntu 26.04; install once with npx playwright install firefox chromium).

const fs = require("fs");
const path = require("path");

const PROPS = [
  "display",
  "visibility",
  "position",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-align",
  "text-transform",
  "color",
  "background-color",
  "background-image",
  "opacity",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-radius",
  "box-shadow",
  "outline",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "white-space",
  "overflow",
  "z-index",
  "cursor",
  "fill",
  "stroke",
  "stroke-width"
];
const WIDTHS = [1280, 1512, 1728];

// The states: a page, what to do once it has loaded, and how long to let it settle.
const expandAll = async (p) => {
  for (let i = 0; i < 3; i++) {
    const shut = await p.evaluate(
      () =>
        [...document.querySelectorAll("#op-pane section, .section")].filter(
          (s) => s.getBoundingClientRect().height < 40
        ).length
    );
    if (shut < 2) return;
    await p.click("#op-toggle-all");
    await p.waitForTimeout(700);
  }
};
const openMenus = (p) =>
  p.evaluate(() => document.querySelectorAll(".dropdown-menu, .op-menu").forEach((m) => m.classList.add("show")));
const STATES = [
  {
    name: "takeoff",
    url: "/takeoffeh.html",
    run: async (p) => {
      await p.evaluate(() => window.PP.loadSample());
      await p.waitForTimeout(6000);
      await p.evaluate(() => window.PP.closeScalePanel());
    }
  },
  { name: "takeoff-menus", url: "/takeoffeh.html", run: openMenus },
  {
    name: "o5-target-expert",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-expert");
      await expandAll(p);
    }
  },
  {
    name: "o5-target-easy",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-easy");
      await expandAll(p);
    }
  },
  {
    name: "o5-reference",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-expert");
      await p.click("#op-model-reference");
      await p.waitForTimeout(1500);
      await expandAll(p);
    }
  },
  { name: "o5-menus", url: "/objectivepro.html", wait: 6000, run: openMenus },
  { name: "obc", url: "/obcmatrix.html", wait: 3000, run: expandAll },
  { name: "obc-menus", url: "/obcmatrix.html", wait: 3000, run: openMenus },
  { name: "f280", url: "/f280-summary.html" },
  { name: "deps", url: "/dependencies.html", wait: 4000 }
];

// The PC pass: every family the pages name, as Windows would draw it (its faces' metrics, as near as a Mac has them)
const PC_FONTS = `:root, html.theme-dark {
  --font-head: Arial, sans-serif !important; --font-body: Arial, sans-serif !important; --font: Arial, sans-serif !important;
  --font-mono: "Courier New", monospace !important;
  --bs-font-sans-serif: Arial, sans-serif !important; --bs-font-monospace: "Courier New", monospace !important;
}`;

// Each state loads once, at the first width, and settles; the other widths are the same page resized (a resize
// re-lays the page out as a fresh load at that width would: run 2026-12-05 against fresh loads, 0 differences). The
// two browsers run side by side, and four states at a time in each: the waits are idle, not work.
// chrome is the machine's Google Chrome; chromium is Playwright's own, for a machine without Chrome (Rakuna)
const LAUNCH = {
  chrome: (pw) => pw.chromium.launch({ channel: "chrome" }),
  chromium: (pw) => pw.chromium.launch(),
  webkit: (pw) => pw.webkit.launch(),
  firefox: (pw) => pw.firefox.launch()
};

async function snap(dir, browsers, base, only, widths, pc, dpr, theme) {
  const pw = require("playwright");
  const W = [...(widths || WIDTHS)];
  const states = STATES.filter((s) => !only || only.includes(s.name));
  await Promise.all(
    browsers.map(async (which) => {
      const b = await LAUNCH[which](pw);
      const out = path.join(dir, which);
      fs.mkdirSync(out, { recursive: true });
      const queue = [...states];
      const worker = async () => {
        for (let st; (st = queue.shift()); ) await snapState(b, which, out, st, base, W, pc, dpr, theme);
      };
      await Promise.all(Array.from({ length: Math.min(4, states.length) }, worker));
      await b.close();
    })
  );
}
async function snapState(b, which, out, st, base, W, pc, dpr, theme) {
  const ctx = await b.newContext({ viewport: { width: W[0], height: 900 }, deviceScaleFactor: pc ? dpr : 2 }); // fresh: no cache, no storage
  await ctx.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  // --theme light: the browser's own choice, as the View menu's switch leaves it (js/shared/theme-boot.js)
  if (theme === "light") await ctx.addInitScript(() => localStorage.setItem("obTheme", "light"));
  const p = await ctx.newPage();
  await p.goto(base + st.url, { waitUntil: "load" });
  if (pc) await p.addStyleTag({ content: PC_FONTS });
  await p.waitForTimeout(st.wait || 1500);
  await p.evaluate(() => document.querySelectorAll(".modal.show, .modal-backdrop").forEach((m) => m.remove()));
  if (st.run) await st.run(p);
  await p.mouse.move(0, 0); // what a state's clicks leave hovered is not its look, and a resize moves it
  for (const [i, width] of W.entries()) {
    if (i) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(800);
    }
    await p.evaluate(() => document.fonts.ready); // a CDN's icon font that arrives late is not a CSS change
    await p.waitForTimeout(400);
    const rows = await p.evaluate((props) => {
      const out = [];
      const walk = (el, key) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const row = { k: key, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
        for (const pr of props) row[pr] = cs.getPropertyValue(pr);
        // text of its own, on screen: what it says, whether its box cuts it off, how many lines it takes, its ground
        const own = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        if (own && r.width > 0 && r.height > 0 && cs.visibility !== "hidden") {
          row.text = own.textContent.trim().slice(0, 32);
          const block = cs.display !== "inline";
          row.clip =
            block &&
            ((el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "visible") ||
              (el.scrollHeight > el.clientHeight + 1 && cs.overflowY !== "visible"));
          // its lines: the text's own line boxes, not its box's height (a table cell is as tall as its row)
          const range = document.createRange();
          range.selectNodeContents(own);
          const tops = new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
          row.lines = Math.max(1, tops.size);
          // The ground: each translucent wash up the tree, laid over the first opaque one (black if none)
          const layers = [];
          let base = [0, 0, 0];
          for (let g = el; g; g = g.parentElement) {
            const m = getComputedStyle(g).backgroundColor.match(/rgba?\(([^)]*)\)/);
            if (!m) continue;
            const [cr, cg, cb, ca = 1] = m[1]
              .split(/[ ,/]+/)
              .filter(Boolean)
              .map(Number);
            if (ca === 0) continue;
            if (ca >= 1) {
              base = [cr, cg, cb];
              break;
            }
            layers.push([cr, cg, cb, ca]);
          }
          for (const [cr, cg, cb, ca] of layers.reverse())
            base = base.map((v, i) => v * (1 - ca) + [cr, cg, cb][i] * ca);
          row.ground = `rgb(${base.map((v) => Math.round(v)).join(", ")})`;
        }
        out.push(row);
        // a box drawn by ::before or ::after (O4's input cells are one): its look, keyed under its element
        for (const ps of ["::before", "::after"]) {
          const pcs = getComputedStyle(el, ps);
          if (pcs.content === "none" || pcs.content === "normal") continue;
          const prow = { k: key + ps, content: pcs.content };
          for (const pr of props) prow[pr] = pcs.getPropertyValue(pr);
          out.push(prow);
        }
        [...el.children].forEach((c, i) => walk(c, `${key}>${c.tagName.toLowerCase()}${i}`));
      };
      walk(document.body, "body");
      return out;
    }, PROPS);
    const file = path.join(out, `${st.name}@${width}`);
    fs.writeFileSync(`${file}.json`, JSON.stringify(rows));
    await p.screenshot({ path: `${file}.png`, fullPage: true });
    console.log(`${which} ${st.name}@${width}: ${rows.length} elements`);
  }
  await ctx.close();
}

const rgba = (s) => {
  const m = /rgba?\(([^)]+)\)/.exec(s || "");
  if (!m) return null;
  const [r, g, b, a] = m[1]
    .split(/[ ,/]+/)
    .filter(Boolean)
    .map(Number);
  return [r, g, b, a === undefined || isNaN(a) ? 1 : a];
};
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
function contrast(fg, bg) {
  const F = rgba(fg);
  const B = rgba(bg);
  if (!F || !B) return null;
  const mix = F.slice(0, 3).map((v, i) => v * F[3] + B[i] * (1 - F[3])); // the ink over its ground
  const [l1, l2] = [lum(mix), lum(B)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
const files = (dir) =>
  fs
    .readdirSync(dir)
    .filter((w) => fs.statSync(path.join(dir, w)).isDirectory())
    .flatMap((w) =>
      fs
        .readdirSync(path.join(dir, w))
        .filter((f) => f.endsWith(".json"))
        .map((f) => [w, f])
    );
const where = (r, n) => `${r.k.split(">").slice(-n).join(">")} “${r.text}”`;

function legibility(dir) {
  let total = 0;
  for (const [which, f] of files(dir)) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, which, f), "utf8")).filter((r) => r.text !== undefined);
    const found = new Map(); // one line per kind of finding and look, with its count and first example
    for (const r of rows) {
      if (r.display === "none" || r.opacity === "0" || (rgba(r.color) || [0, 0, 0, 1])[3] === 0) continue;
      const px = parseFloat(r["font-size"]);
      const c = contrast(r.color, r.ground);
      const need = px >= 18 ? 3 : 4.5;
      const add = (kind) => {
        const key = `${kind} | ${r["font-size"]} ${r.color} on ${r.ground}`;
        const e = found.get(key) || { n: 0, ex: where(r, 2) };
        e.n++;
        found.set(key, e);
      };
      if (px < 10) add("under 10 px");
      if (c !== null && c < need) add(`contrast ${c.toFixed(2)} < ${need}`);
      if (r.clip) add("cut off");
    }
    total += found.size;
    console.log(`${which}/${f}: ${found.size ? found.size + " findings" : "clean"}`);
    for (const [k, e] of [...found.entries()].sort((x, y) => y[1].n - x[1].n))
      console.log(`   ${k}  ×${e.n}  e.g. ${e.ex}`);
  }
  console.log(total ? `${total} findings` : "0 findings");
}

// Text that B cuts off, or breaks onto more lines, where A does not: each [name, A's file, B's file].
function textWorse(pairs, onB) {
  let total = 0;
  for (const [name, fa, fb] of pairs) {
    if (!fs.existsSync(fb)) continue;
    const B = new Map(JSON.parse(fs.readFileSync(fb, "utf8")).map((r) => [r.k, r]));
    const out = [];
    let longer = 0;
    for (const a of JSON.parse(fs.readFileSync(fa, "utf8"))) {
      const b = B.get(a.k);
      if (!b || a.text === undefined || b.text === undefined) continue;
      // a failure: text B cuts off, or a one-line label that breaks; a paragraph a line longer is only counted
      if (b.clip && !a.clip) out.push(`cut off ${onB}: ${where(a, 3)}`);
      else if (b.lines > a.lines && a.lines === 1) out.push(`a label breaks, 1 → ${b.lines} lines: ${where(a, 3)}`);
      else if (b.lines > a.lines) longer++;
    }
    total += out.length;
    const note = longer ? ` (${longer} paragraph${longer > 1 ? "s" : ""} a line longer)` : "";
    console.log(`${name}: ${out.length ? out.length + " " + onB + " only" : "same"}${note}`);
    for (const o of out.slice(0, 12)) console.log(`   ${o}`);
  }
  console.log(total ? `${total} differences` : "0 differences");
}

// The PC pass: the same browser on the Mac and as a PC (snap --pc)
function wraps(mac, pc) {
  textWorse(
    files(mac).map(([which, f]) => [`${which}/${f}`, path.join(mac, which, f), path.join(pc, which, f)]),
    "on the PC"
  );
}

function diff(a, b) {
  let total = 0;
  for (const which of fs.readdirSync(a)) {
    const da = path.join(a, which);
    if (!fs.statSync(da).isDirectory()) continue;
    for (const f of fs.readdirSync(da).filter((x) => x.endsWith(".json"))) {
      const fb = path.join(b, which, f);
      if (!fs.existsSync(fb)) {
        console.log(`${which}/${f}: missing in ${b}`);
        total++;
        continue;
      }
      const A = JSON.parse(fs.readFileSync(path.join(da, f), "utf8"));
      const B = new Map(JSON.parse(fs.readFileSync(fb, "utf8")).map((r) => [r.k, r]));
      const changed = [];
      for (const ra of A) {
        const rb = B.get(ra.k);
        if (!rb) {
          changed.push([ra.k, "(gone)"]);
          continue;
        }
        const d = Object.keys(ra).filter((p) => p !== "k" && JSON.stringify(ra[p]) !== JSON.stringify(rb[p]));
        if (d.length)
          changed.push([ra.k, d.map((p) => `${p}: ${JSON.stringify(ra[p])} → ${JSON.stringify(rb[p])}`).join("; ")]);
        B.delete(ra.k);
      }
      for (const k of B.keys()) changed.push([k, "(new)"]);
      total += changed.length;
      console.log(`${which}/${f}: ${changed.length ? changed.length + " changed" : "same"}`);
      for (const [k, d] of changed.slice(0, 5)) console.log(`   ${k}\n      ${d.slice(0, 400)}`);
    }
  }
  console.log(total ? `${total} differences` : "0 differences");
  process.exitCode = total ? 1 : 0;
}

const [cmd, d1, ...rest] = process.argv.slice(2);
const opt = (k, v) => {
  const i = rest.indexOf(k);
  return i >= 0 ? rest[i + 1] : v;
};
if (cmd === "snap") {
  const br = opt("--browser", "both");
  const only = opt("--only", null)?.split(",");
  const widths = opt("--width", null)?.split(",").map(Number);
  const pc = rest.includes("--pc");
  const dpr = Number(opt("--dpr", 1));
  const browsers = br === "both" ? ["chrome", "webkit"] : br.split(",");
  const unknown = browsers.filter((x) => !LAUNCH[x]);
  if (unknown.length) {
    console.log(`unknown browser ${unknown.join(", ")}: one of ${Object.keys(LAUNCH).join(", ")}, or both`);
    process.exit(2);
  }
  const theme = opt("--theme", "dark");
  if (theme !== "dark" && theme !== "light") {
    console.log(`unknown theme ${theme}: dark or light`);
    process.exit(2);
  }
  snap(d1, browsers, opt("--base", "http://localhost:8831"), only, widths, pc, dpr, theme).catch((e) => {
    console.error(e);
    process.exit(2);
  });
} else if (cmd === "diff") {
  diff(d1, rest[0]);
} else if (cmd === "legibility") {
  legibility(d1);
} else if (cmd === "wraps") {
  wraps(d1, rest[0]);
} else if (cmd === "cross") {
  // One snap, two browsers on the same machine: what the second draws worse than the first
  const a = opt("--against", "chromium");
  const b = opt("--browser", "firefox");
  const fa = path.join(d1, a);
  if (!fs.existsSync(fa) || !fs.existsSync(path.join(d1, b))) {
    console.log(`cross: ${d1} needs both ${a}/ and ${b}/ (snap it with --browser ${a},${b})`);
    process.exitCode = 2;
  } else {
    const fs_ = fs.readdirSync(fa).filter((f) => f.endsWith(".json"));
    textWorse(
      fs_.map((f) => [`${b}/${f}`, path.join(fa, f), path.join(d1, b, f)]),
      `in ${b[0].toUpperCase() + b.slice(1)}`
    );
  }
} else {
  console.log(
    "usage: css-guard.cjs snap <dir> [--browser chrome|webkit|both|firefox|chromium|a,b…] [--base URL] " +
      "[--only state,…] [--width 1512,…] [--pc [--dpr 1.25]] | diff <dirA> <dirB> | legibility <dir> | " +
      "wraps <macDir> <pcDir> | cross <dir> [--against chromium] [--browser firefox]"
  );
}
