// Light and dark, one switch for every page (Andy 2026-12-17, docs/workplans/O5-LIGHT-MODE.md), and S17's graph in
// both and on resize. In the page (WebKit), against a served OB:
//   node test/witness/theme.cjs [site root, default http://localhost:8831/]
//  1. a browser that has chosen nothing opens every page dark;
//  2. OBJECTIVE's View > Light Mode turns the page light, keeps the choice (the key obTheme) and then offers
//     Dark Mode;
//  3. a reload stays light, set before the stylesheet is read (never a first paint in the other theme);
//  4. every other page of the site opens light, and offers Dark Mode;
//  5. a page open in another tab follows the switch at once;
//  6. print is the same from either theme (the light rules are screen-only);
//  7. back to dark removes the key;
//  8. S17: the drawing's viewBox is its frame's size, and follows the window made narrower and wider; a chosen
//     node's label is a readable size on screen at the fitted zoom, in the theme's ink.
//  9. in light, the inks a script or V3 writes itself read (4.5:1): the dashboard's mode words and percentages,
//     the sections' pass marks, Take Off's panel rows in the canvas's kinds, a schedule's chip, the scale label;
// 10. a page shown again from the Back / Forward cache takes the theme the key now says.
// S17's fullscreen needs a window on screen: test/witness/s17-fullscreen.cjs.
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const ROOT = (process.argv[2] || "http://localhost:8831/").replace(/\/?$/, "/");
const PAGES = ["objectivepro.html", "takeoffeh.html", "obcmatrix.html", "f280-summary.html", "dependencies.html"];
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

// the theme as the page shows it: the class, the ground's lightness (0 black, 1 white), what the switch offers
const look = (p) =>
  p.evaluate(() => {
    const cls = document.documentElement.classList;
    const rgb = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    const label = document.querySelector("[data-ob-theme-label]");
    return {
      theme: cls.contains("theme-light")
        ? cls.contains("theme-dark")
          ? "both"
          : "light"
        : cls.contains("theme-dark")
          ? "dark"
          : "none",
      ground: Math.round(((0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255) * 100) / 100,
      offers: label ? label.textContent : null,
      key: localStorage.getItem("obTheme")
    };
  });

async function ready(p, page) {
  await p.goto(ROOT + page);
  if (page === "objectivepro.html") {
    await p.waitForFunction(() => window.TEUI?.FileHandler && document.getElementById("ob-theme-toggle"), null, {
      timeout: 60000
    });
    await p.waitForTimeout(4000);
  } else {
    await p.waitForFunction(() => document.querySelector("[data-ob-theme-toggle]"), null, { timeout: 30000 });
    await p.waitForTimeout(500);
  }
}

(async () => {
  const b = await webkit.launch();
  const ctx = await b.newContext({ viewport: { width: 1512, height: 900 } });
  // the theme at the moment the stylesheet is asked for: theme-boot.js is ahead of it in every <head>
  await ctx.addInitScript(() => {
    localStorage.setItem("objective5DisclaimerSeen", "true");
    new MutationObserver((_m, o) => {
      if (document.querySelector('link[rel="stylesheet"]')) {
        window.__themeAtStylesheet = document.documentElement.className;
        o.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const errors = [];

  // 1. nothing chosen: dark everywhere
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  for (const page of PAGES) {
    await ready(p, page);
    const l = await look(p);
    check(
      l.theme === "dark" && l.ground < 0.2 && l.offers === "Light Mode" && l.key === null,
      `${page}: opens dark, offers Light Mode (ground ${l.ground})`
    );
  }

  // 2. OBJECTIVE's View > Light Mode
  await ready(p, "objectivepro.html");
  await p.click("#op-menu-view");
  await p.click("#ob-theme-toggle");
  await p.waitForTimeout(300);
  let l = await look(p);
  check(
    l.theme === "light" && l.ground > 0.8 && l.key === "light",
    `OBJECTIVE: View > Light Mode turns the page light and keeps the choice (ground ${l.ground}, obTheme ${l.key})`
  );
  check(l.offers === "Dark Mode", `OBJECTIVE: the item then offers ${l.offers}`);
  const ink = await p.evaluate(() => {
    const lum = (c) => {
      const v = (c.match(/[\d.]+/g) || []).map(Number);
      return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255;
    };
    return Math.round(lum(getComputedStyle(document.querySelector("#op-pane")).color) * 100) / 100;
  });
  check(ink < 0.3, `OBJECTIVE: its text is dark on the light ground (${ink})`);

  // 9. light's inks where a script or V3 writes the colour itself (the code review of #325)
  const inks = await p.evaluate(() => {
    const rgb = (c) => {
      const m = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
      return m ? m.slice(1, 4).map(Number) : (c.match(/[\d.]+/g) || []).slice(0, 3).map((v) => v / 255);
    };
    const L = (c) => {
      const [r, g, b] = rgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ground = (e) => {
      for (let n = e; n; n = n.parentElement) {
        const bg = getComputedStyle(n).backgroundColor;
        if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return bg;
      }
      return "rgb(255, 255, 255)";
    };
    const ratio = (e) => {
      const cs = getComputedStyle(e);
      const a = L(cs.color);
      const b = L(ground(e));
      return {
        cr: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100,
        opacity: Number(cs.opacity)
      };
    };
    const least = (sel) => {
      const all = [...document.querySelectorAll(sel)].map(ratio);
      return { n: all.length, cr: Math.min(...all.map((x) => x.cr)), opacity: Math.min(...all.map((x) => x.opacity)) };
    };
    return {
      mode: least(".op-hud .key-title-mode-text"),
      pct: least(".op-hud .percent-value[data-status='pass']"),
      check: least(".op-v3 .checkmark")
    };
  });
  check(
    inks.mode.n === 3 && inks.mode.cr >= 4.5 && inks.mode.opacity === 1,
    `OBJECTIVE light: the dashboard's mode words read (${inks.mode.cr}:1 at the least, opacity ${inks.mode.opacity})`
  );
  check(
    inks.pct.n >= 1 && inks.pct.cr >= 4.5 && inks.pct.opacity === 1,
    `OBJECTIVE light: its percentages read (${inks.pct.cr}:1)`
  );
  check(
    inks.check.n > 20 && inks.check.cr >= 4.5,
    `OBJECTIVE light: the sections' ${inks.check.n} pass marks read (${inks.check.cr}:1)`
  );

  // 3. a reload stays light, from before the stylesheet
  await ready(p, "objectivepro.html");
  l = await look(p);
  const early = await p.evaluate(() => window.__themeAtStylesheet);
  check(
    l.theme === "light" && /theme-light/.test(early) && !/theme-dark/.test(early),
    `OBJECTIVE: a reload stays light, set before the stylesheet is read ("${early}")`
  );

  // 4. the other pages follow
  for (const page of PAGES.slice(1)) {
    await ready(p, page);
    l = await look(p);
    const at = await p.evaluate(() => window.__themeAtStylesheet);
    check(
      l.theme === "light" && l.ground > 0.8 && l.offers === "Dark Mode" && /theme-light/.test(at),
      `${page}: opens light, offers Dark Mode (ground ${l.ground})`
    );
  }

  await ready(p, "takeoffeh.html");
  // 9. Take Off in light: the panel's rows in the canvas's kinds, a schedule's chip, the scale label's gold
  const panel = await p.evaluate(() => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map((v) => v / 255);
    const L = (c) => {
      const [r, g, b] = rgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ground = (e) => {
      for (let n = e; n; n = n.parentElement) {
        const bg = getComputedStyle(n).backgroundColor;
        if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return bg;
      }
    };
    const probe = (host, set) => {
      const d = document.createElement("span");
      set(d);
      d.textContent = "x";
      host.appendChild(d);
      const a = L(getComputedStyle(d).color);
      const b = L(ground(d));
      d.remove();
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
    };
    const side = document.querySelector("#measure-panel") || document.querySelector("#sidebar");
    const out = {};
    for (const cls of [
      "to-win",
      "to-door",
      "to-stair",
      "to-polyline",
      "win-check",
      "stair-fit",
      "stair-fit-refused",
      "tag-schedule"
    ])
      out[cls] = probe(side, (d) => (d.className = cls));
    for (const ink of ["var(--gold)", "var(--text-dim)"])
      out[ink] = probe(document.querySelector("#status-bar"), (d) => (d.style.color = ink));
    return out;
  });
  const low = Object.entries(panel).filter(([, cr]) => !(cr >= 4.5));
  check(
    low.length === 0,
    `Take Off light: the panel's kinds, the schedule chip and the scale label read (least ${Math.min(...Object.values(panel))}:1${low.length ? "; under 4.5: " + low.map(([k, v]) => `${k} ${v}`).join(", ") : ""})`
  );
  // 10. a page brought back by Back or Forward is sent no storage event: it reads the key again when shown
  const back = await p.evaluate(() => {
    localStorage.removeItem("obTheme");
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    const dark =
      document.documentElement.classList.contains("theme-dark") &&
      !document.documentElement.classList.contains("theme-light");
    localStorage.setItem("obTheme", "light");
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    return (
      dark &&
      document.documentElement.classList.contains("theme-light") &&
      document.querySelector("[data-ob-theme-label]").textContent === "Dark Mode"
    );
  });
  check(back, "a page shown again from the browser's Back / Forward cache takes the theme the key now says");

  // 6. print is the same from either theme: every element's ink, ground and line under print, light then dark
  const printed = async () => {
    // every section open, as the print matrix opens them (print/prep.js)
    await p.evaluate(() =>
      document.querySelectorAll(".op-v3-card").forEach((c) => {
        if (c.querySelector(".bw-asm-group-body").hidden) c.querySelector(".bw-asm-group-header").click();
      })
    );
    await p.waitForTimeout(800);
    await p.emulateMedia({ media: "print" });
    await p.waitForTimeout(800); // a few controls ease their colours: read them once they have arrived
    const got = await p.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .map((e) => {
          // what is not drawn does not print (a closed menu keeps the colours it last had on screen)
          if (!e.getClientRects().length) return "-";
          const cs = getComputedStyle(e);
          return `${cs.color}|${cs.backgroundColor}|${cs.borderTopColor}|${cs.display}`;
        })
        .join("\n")
    );
    await p.emulateMedia({ media: "screen" });
    return got;
  };
  await ready(p, "objectivepro.html");
  const printLight = await printed();

  // 5. another tab follows the switch
  const q = await ctx.newPage();
  await ready(q, "takeoffeh.html");
  check((await look(q)).theme === "light", "a second tab (Take Off) opens light");
  await p.bringToFront();
  await p.click("#op-menu-view");
  await p.click("#ob-theme-toggle");
  await q
    .waitForFunction(() => document.documentElement.classList.contains("theme-dark"), null, { timeout: 5000 })
    .catch(() => {});
  const lq = await look(q);
  l = await look(p);
  check(l.theme === "dark" && l.ground < 0.2, `OBJECTIVE: View > Dark Mode turns it dark again (ground ${l.ground})`);
  check(
    lq.theme === "dark" && lq.offers === "Light Mode",
    `the second tab follows without a reload (${lq.theme}, offers ${lq.offers})`
  );
  // 7. the key is gone
  check(l.key === null, `dark keeps no key (obTheme ${l.key})`);
  await q.close();

  const printDark = await printed();
  const pl = printLight.split("\n");
  const pd = printDark.split("\n");
  const moved = pl.map((v, i) => (v === pd[i] ? null : `#${i} light ${v} / dark ${pd[i]}`)).filter(Boolean);
  check(
    pl.length === pd.length && pl.length > 1000 && moved.length === 0,
    `print is the same from light and from dark (${pl.filter((v) => v !== "-").length} elements drawn: ink, ground and line${moved.length ? `; ${moved.length} differ, the first: ${moved[0]}` : ""})`
  );

  // 8. S17: the frame, the window, a label
  for (const theme of ["dark", "light"]) {
    await p.evaluate((t) => window.OBTheme.set(t), theme);
    await p.setViewportSize({ width: 1512, height: 900 });
    await ready(p, "objectivepro.html#dependency-graph");
    await p.click("#s17ActivateBtn");
    await p.waitForFunction(() => document.querySelectorAll("#dependencyDiagram svg g.node").length > 50, null, {
      timeout: 30000
    });
    await p.waitForTimeout(3000);
    const frame = () =>
      p.evaluate(() => {
        const w = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper");
        return {
          box: `0 0 ${w.clientWidth} ${w.clientHeight}`,
          viewBox: w.querySelector("svg").getAttribute("viewBox"),
          w: w.clientWidth
        };
      });
    const wide = await frame();
    check(wide.viewBox === wide.box, `S17 ${theme}: the drawing's viewBox is its frame's size (${wide.viewBox})`);
    await p.setViewportSize({ width: 1000, height: 760 });
    await p.waitForTimeout(1200);
    const narrow = await frame();
    check(
      narrow.viewBox === narrow.box && narrow.w < wide.w,
      `S17 ${theme}: a narrower window, and the viewBox follows (${narrow.viewBox})`
    );
    await p.setViewportSize({ width: 1800, height: 1000 });
    await p.waitForTimeout(1200);
    const wider = await frame();
    check(
      wider.viewBox === wider.box && wider.w > wide.w,
      `S17 ${theme}: a wider window, and the viewBox follows (${wider.viewBox})`
    );
    // a node in the clear, clicked: its label on screen
    const hit = await p.evaluate(() => {
      const w = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper");
      w.scrollIntoView({ block: "center" });
      const wr = w.getBoundingClientRect();
      for (const g of w.querySelectorAll("g.node")) {
        const r = [...g.querySelectorAll("circle")].pop().getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        if (
          x < wr.left + 40 ||
          x > wr.right - 40 ||
          y < Math.max(wr.top, 0) + 40 ||
          y > Math.min(wr.bottom, innerHeight) - 40
        )
          continue;
        if (g.contains(document.elementFromPoint(x, y))) return { x, y, id: g.__data__ && g.__data__.id };
      }
      return null;
    });
    if (!hit) {
      check(false, `S17 ${theme}: no node in the clear to click`);
      continue;
    }
    await p.mouse.click(hit.x, hit.y);
    await p.waitForTimeout(600);
    const label = await p.evaluate(() => {
      const w = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper");
      const shown = [...w.querySelectorAll("g.node text")].filter((t) => getComputedStyle(t).display !== "none");
      const lum = (c) => {
        const v = (c.match(/[\d.]+/g) || []).map(Number);
        return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255;
      };
      const zoom = /scale\(([\d.]+)\)/.exec(w.querySelector("g.graph-content").getAttribute("transform") || "");
      return {
        n: shown.length,
        px: shown[0] ? Math.round(shown[0].getBoundingClientRect().height * 10) / 10 : 0,
        ink: shown[0] ? Math.round(lum(getComputedStyle(shown[0]).fill) * 100) / 100 : null,
        ground: Math.round(lum(getComputedStyle(w).backgroundColor) * 100) / 100,
        zoom: zoom ? Number(zoom[1]).toFixed(3) : "?",
        info: (document.querySelector("#dependencyDiagram .dependency-info-panel .info-title") || {}).textContent
      };
    });
    check(
      label.n >= 1 && label.px >= 10 && label.px <= 24,
      `S17 ${theme}: ${hit.id} chosen, ${label.n} labels shown, ${label.px} px tall on screen at zoom ${label.zoom}`
    );
    check(
      Math.abs(label.ink - label.ground) > 0.5,
      `S17 ${theme}: the label's ink reads on its ground (${label.ink} on ${label.ground})`
    );
    check(
      label.info === hit.id || (label.info || "").includes(hit.id),
      `S17 ${theme}: the info panel names it (${label.info})`
    );
  }
  await p.evaluate(() => window.OBTheme.set("dark"));

  check(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join("; ") : ""}`);
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
