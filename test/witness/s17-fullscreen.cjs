// S17 Dependency Graph in fullscreen (docs/workplans/O5-LIGHT-MODE.md T4), dark and light. A browser without a
// window refuses fullscreen, so this opens the machine's Chrome ON SCREEN and brings it to the front: leave the
// machine alone while it runs (about a minute and a half).
//   node test/witness/s17-fullscreen.cjs [out dir for pictures] [dark|light|dark,light]
// The button enters fullscreen and the frame and its viewBox take the screen; the controls (five buttons, no
// Refresh), the info panel and the legend float over the graph; the exit icon is an icon's size; Force Layout,
// Hierarchical, the wheel, Re-Centre and the legend button act on the graph; a clicked node fills the floating
// info panel; the floating exit button and Escape each leave it with the panels and the legend gone and the frame
// as it was; a second entry works the same.
const path = require("path");
const { chromium } = require(path.join(__dirname, "../../node_modules/playwright"));
const URL_ = "http://localhost:8831/objectivepro.html#dependency-graph";
const OUT = process.argv[2] && !/^(dark|light)(,(dark|light))?$/.test(process.argv[2]) ? process.argv[2] : null;
const THEMES = (process.argv.slice(2).find((a) => /^(dark|light)(,(dark|light))?$/.test(a)) || "dark,light").split(",");
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: false });
  for (const theme of THEMES) {
    const ctx = await b.newContext({ viewport: null });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.addInitScript((t) => {
      localStorage.setItem("objective5DisclaimerSeen", "true");
      if (t === "light") localStorage.setItem("obTheme", "light");
    }, theme);
    await p.goto(URL_);
    await p.waitForFunction(() => window.TEUI?.FileHandler && document.getElementById("s17ActivateBtn"), null, {
      timeout: 60000
    });
    await p.waitForTimeout(5000);
    await p.bringToFront();
    await p.click("#s17ActivateBtn");
    await p.waitForFunction(() => document.querySelectorAll("#dependencyDiagram svg g.node").length > 50, null, {
      timeout: 30000
    });
    await p.waitForTimeout(3000);
    const state = () =>
      p.evaluate(() => {
        const w = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper");
        const shown = (sel) => {
          const e = w.querySelector(sel);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return cs.display !== "none" && r.width > 0 && r.height > 0
            ? {
                x: Math.round(r.x),
                y: Math.round(r.y),
                w: Math.round(r.width),
                h: Math.round(r.height),
                bg: cs.backgroundColor,
                ink: cs.color
              }
            : false;
        };
        const svg = w.querySelector("svg");
        const nodes = [...w.querySelectorAll("g.node")].slice(0, 40).map((g) => g.getAttribute("transform"));
        return {
          full: document.fullscreenElement === w,
          box: [w.clientWidth, w.clientHeight],
          screen: [innerWidth, innerHeight],
          viewBox: svg.getAttribute("viewBox"),
          ground: getComputedStyle(w).backgroundColor,
          controls: shown(".dependency-graph-floating-controls"),
          info: shown(".dependency-graph-floating-info"),
          legend: shown(".dependency-graph-legend"),
          buttons: [...w.querySelectorAll(".dependency-graph-floating-controls button")].map(
            (x) => x.textContent.trim() || x.title
          ),
          icon: (() => {
            const i = w.querySelector(".dependency-graph-floating-controls button svg");
            if (!i) return null;
            const r = i.getBoundingClientRect();
            return [Math.round(r.width), Math.round(r.height)];
          })(),
          zoom: w.querySelector("g.graph-content").getAttribute("transform"),
          // Hierarchical's columns: how many are named, where the highest name starts, where the floating panels end
          columns: (() => {
            const names = [...w.querySelectorAll("text.dg-column")].map((n) => n.getBoundingClientRect());
            const panels = [
              ...w.querySelectorAll(".dependency-graph-floating-controls, .dependency-graph-floating-info")
            ].map((e) => e.getBoundingClientRect());
            return {
              count: names.length,
              top: Math.round(Math.min(...names.map((r) => r.top))),
              panels: Math.round(Math.max(0, ...panels.map((r) => r.bottom)))
            };
          })(),
          nodes: nodes.join("|"),
          infoText: (w.querySelector(".dependency-graph-floating-info")?.innerText || "").slice(0, 200)
        };
      });
    const before = await state();
    check(
      !before.full && !before.controls && !before.info,
      `${theme}: before: not fullscreen, no floating panels (frame ${before.box}, viewBox ${before.viewBox})`
    );

    await p.click("#dependencyDiagram .dependency-graph-fullscreen-button");
    await p.waitForTimeout(2500);
    const full = await state();
    check(full.full, `${theme}: the button enters fullscreen`);
    check(
      full.box[0] === full.screen[0] && full.box[1] === full.screen[1],
      `${theme}: the frame fills the window's fullscreen (${full.box} of ${full.screen})`
    );
    check(full.viewBox === `0 0 ${full.box[0]} ${full.box[1]}`, `${theme}: the viewBox follows (${full.viewBox})`);
    check(!!full.controls && !!full.info, `${theme}: floating controls and info panel shown`);
    check(!!full.legend, `${theme}: legend shown`);
    check(
      full.buttons.length === 5 && !full.buttons.some((t) => /Activate|Refresh/.test(t)),
      `${theme}: five floating buttons, no Refresh (${full.buttons.join(" / ")})`
    );
    check(full.icon && full.icon[0] <= 20 && full.icon[1] <= 20, `${theme}: the exit icon is an icon (${full.icon})`);
    check(full.buttons[3] === "Hide Legend", `${theme}: the legend button says Hide Legend while it shows`);
    if (OUT) await p.screenshot({ path: `${OUT}/s17-full-${theme}-1.png` });

    const fc = "#dependencyDiagram .dependency-graph-floating-controls .dependency-graph-layout-container";
    await p.click(`${fc} button:nth-child(1)`); // Force Layout
    await p.waitForTimeout(3000);
    const force = await state();
    check(force.nodes !== full.nodes, `${theme}: floating Force Layout moves the nodes`);
    if (OUT) await p.screenshot({ path: `${OUT}/s17-full-${theme}-2-force.png` });

    // a node's info: click one in the clear middle of the screen (not under a panel)
    const hit = await p.evaluate(() => {
      const w = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper");
      const panels = [
        ...w.querySelectorAll(
          ".dependency-graph-floating-controls, .dependency-graph-floating-info, .dependency-graph-legend"
        )
      ].map((e) => e.getBoundingClientRect());
      for (const g of w.querySelectorAll("g.node")) {
        const c = [...g.querySelectorAll("circle")].pop();
        if (!c) continue;
        const r = c.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        if (x < 10 || y < 10 || x > innerWidth - 10 || y > innerHeight - 10) continue;
        if (panels.some((q) => x >= q.left - 4 && x <= q.right + 4 && y >= q.top - 4 && y <= q.bottom + 4)) continue;
        if (!g.contains(document.elementFromPoint(x, y))) continue;
        return { x, y, id: g.__data__?.id };
      }
      return null;
    });
    if (hit) {
      await p.mouse.click(hit.x, hit.y);
      await p.waitForTimeout(800);
      const info = await state();
      check(
        info.infoText.includes(hit.id),
        `${theme}: a click on ${hit.id} fills the floating info panel ("${info.infoText.replace(/\s+/g, " ").slice(0, 90)}")`
      );
      if (OUT) await p.screenshot({ path: `${OUT}/s17-full-${theme}-3-node.png` });
    } else check(false, `${theme}: no node in the clear to click`);

    await p.click(`${fc} button:nth-child(2)`); // Hierarchical (its own witness: s17-hierarchical.cjs)
    await p.waitForTimeout(3000);
    const hier = await state();
    check(hier.nodes !== force.nodes, `${theme}: floating Hierarchical moves the nodes`);
    check(
      hier.columns.count === 16 && hier.columns.top >= hier.columns.panels,
      `${theme}: its ${hier.columns.count} columns' names start under the floating panels (${hier.columns.top} px, panels to ${hier.columns.panels} px)`
    );

    // zoom by the wheel, then Re-Centre
    await p.mouse.move(full.box[0] / 2, full.box[1] / 2);
    await p.mouse.wheel(0, -600);
    await p.waitForTimeout(800);
    const zoomed = await state();
    check(zoomed.zoom !== hier.zoom, `${theme}: the wheel zooms in fullscreen`);
    await p.click(`${fc} button:nth-child(3)`); // Re-Centre
    await p.waitForTimeout(1500);
    const centred = await state();
    if (OUT) await p.screenshot({ path: `${OUT}/s17-full-${theme}-5-hier.png` });
    check(centred.zoom !== zoomed.zoom, `${theme}: floating Re-Centre fits again (${centred.zoom})`);

    await p.click(`${fc} button:nth-child(4)`); // legend
    await p.waitForTimeout(400);
    const noLegend = await state();
    check(noLegend.legend === false, `${theme}: floating legend button hides the legend`);
    await p.click(`${fc} button:nth-child(4)`);
    await p.waitForTimeout(400);
    check(!!(await state()).legend, `${theme}: and shows it again`);

    await p.click(`${fc} button:nth-child(5)`); // exit
    await p.waitForTimeout(2000);
    const after = await state();
    check(
      !after.full && after.controls === false && after.info === false,
      `${theme}: the floating exit button leaves fullscreen, panels gone`
    );
    check(
      after.box[0] === before.box[0] && after.box[1] === before.box[1] && after.viewBox === before.viewBox,
      `${theme}: the frame and viewBox return (${after.box}, ${after.viewBox})`
    );
    check(after.legend === false, `${theme}: legend hidden after exit`);
    // again by the page's own button, then out as Escape leaves it (no button's handler runs)
    await p.click("#dependencyDiagram .dependency-graph-fullscreen-button");
    await p.waitForTimeout(2000);
    const again = await state();
    check(
      again.full && !!again.controls && again.buttons.length === 5,
      `${theme}: a second entry works the same (${again.buttons.length} buttons)`
    );
    await p.evaluate(() => document.exitFullscreen());
    await p.waitForTimeout(2000);
    const esc = await state();
    check(
      !esc.full && esc.controls === false && esc.info === false && esc.legend === false,
      `${theme}: leaving by Escape hides the floating panels`
    );
    if (OUT) await p.screenshot({ path: `${OUT}/s17-full-${theme}-4-after.png` });
    check(errors.length === 0, `${theme}: no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
