// The CSS consolidation's guard (docs/workplans/CSS-CONSOLIDATION.md §6): every element's computed look and box,
// on every page, in each state, at three widths, in Chrome and WebKit. Run it before a CSS change and after it, then
// diff the two: a refactor PR must show no difference it does not name.
//
// Elements are keyed by their place in the page (tag and child index from <body>), never by class or ID, so a
// rename shows as no difference. Each run starts a fresh browser context: nothing cached, the hard refresh a user
// would need.
//
//   export NODE_PATH=../andy-rnd/node_modules       (Playwright, until the self-sufficiency PR installs it here)
//   python3 schema/scripts/nocache-serve.py 8831
//   node test/witness/css-guard.cjs snap <dir> [--browser chrome|webkit|both] [--base http://localhost:8831]
//   node test/witness/css-guard.cjs diff <dirA> <dirB>
//
// snap writes <dir>/<browser>/<state>@<width>.json and a full-page .png beside each; diff reports, per file, how
// many elements changed and the first of them, property by property.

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
  { name: "landing", url: "/index.html" },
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
    name: "o4-target-expert",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-expert");
      await expandAll(p);
    }
  },
  {
    name: "o4-target-easy",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-easy");
      await expandAll(p);
    }
  },
  {
    name: "o4-reference",
    url: "/objectivepro.html",
    wait: 6000,
    run: async (p) => {
      await p.click("#op-view-expert");
      await p.click("#op-model-reference");
      await p.waitForTimeout(1500);
      await expandAll(p);
    }
  },
  { name: "o4-menus", url: "/objectivepro.html", wait: 6000, run: openMenus },
  { name: "obc", url: "/obcmatrix.html", wait: 3000, run: expandAll },
  { name: "obc-menus", url: "/obcmatrix.html", wait: 3000, run: openMenus },
  { name: "f280", url: "/f280-summary.html" },
  { name: "deps", url: "/dependencies.html", wait: 4000 },
  { name: "database", url: "/database.html", wait: 3000 }
];

async function snap(dir, browsers, base, only, widths) {
  const pw = require("playwright");
  for (const which of browsers) {
    const b = which === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch({ channel: "chrome" });
    const out = path.join(dir, which);
    fs.mkdirSync(out, { recursive: true });
    for (const width of widths || WIDTHS) {
      for (const st of STATES.filter((s) => !only || only.includes(s.name))) {
        const ctx = await b.newContext({ viewport: { width, height: 900 } }); // fresh: no cache, no storage
        await ctx.addInitScript(() => localStorage.setItem("objective4DisclaimerSeen", "true"));
        const p = await ctx.newPage();
        await p.goto(base + st.url, { waitUntil: "load" });
        await p.waitForTimeout(st.wait || 1500);
        await p.evaluate(() => document.querySelectorAll(".modal.show, .modal-backdrop").forEach((m) => m.remove()));
        if (st.run) await st.run(p);
        await p.evaluate(() => document.fonts.ready); // a CDN's icon font that arrives late is not a CSS change
        await p.waitForTimeout(400);
        const rows = await p.evaluate((props) => {
          const out = [];
          const walk = (el, key) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            const row = { k: key, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
            for (const pr of props) row[pr] = cs.getPropertyValue(pr);
            out.push(row);
            [...el.children].forEach((c, i) => walk(c, `${key}>${c.tagName.toLowerCase()}${i}`));
          };
          walk(document.body, "body");
          return out;
        }, PROPS);
        const file = path.join(out, `${st.name}@${width}`);
        fs.writeFileSync(`${file}.json`, JSON.stringify(rows));
        await p.screenshot({ path: `${file}.png`, fullPage: true });
        console.log(`${which} ${st.name}@${width}: ${rows.length} elements`);
        await ctx.close();
      }
    }
    await b.close();
  }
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
  snap(d1, br === "both" ? ["chrome", "webkit"] : [br], opt("--base", "http://localhost:8831"), only, widths).catch(
    (e) => {
      console.error(e);
      process.exit(2);
    }
  );
} else if (cmd === "diff") {
  diff(d1, rest[0]);
} else {
  console.log(
    "usage: css-guard.cjs snap <dir> [--browser chrome|webkit|both] [--base URL] [--only state,…] [--width 1512,…] | diff <dirA> <dirB>"
  );
}
