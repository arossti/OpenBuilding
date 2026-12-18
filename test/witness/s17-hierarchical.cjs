// S17 Dependency Graph, Hierarchical (docs/workplans/O5-LIGHT-MODE.md §7; src/core/Dependency.js `layers`): the
// hierarchy by section, laid out by the page itself. In the page, WebKit and Chrome, against a served OB:
//   node test/witness/s17-hierarchical.cjs [site root, default http://localhost:8831/] [out dir for pictures]
//  1. the page loads no Dagre (the library that held it for half a minute, and that Safari crashed on in
//     fullscreen on Andy's desktop, 2026-12-17);
//  2. Hierarchical answers within a second (it is some tens of milliseconds over 1,839 nodes);
//  3. every node has a place and no two overlap;
//  4. every link runs down the drawing, but those that close a loop (named);
//  5. every section is a column of its own, named over it, and no node stands outside its section's column;
//  6. the fitted graph and its columns' names are inside the frame, and no two names' first letters collide;
//  7. a dragged node moves alone (the forces stay stopped);
//  8. Force Layout takes the names away and moves the nodes; Hierarchical again gives the same places;
//  9. Refresh Graph in Hierarchical keeps the hierarchy.
// Fullscreen needs a window on screen: test/witness/s17-fullscreen.cjs.
const path = require("path");
const { webkit, chromium } = require(path.join(__dirname, "../../node_modules/playwright"));

const ROOT = (process.argv[2] && /^https?:/.test(process.argv[2]) ? process.argv[2] : "http://localhost:8831/").replace(
  /\/?$/,
  "/"
);
const OUT = process.argv.slice(2).find((a) => !/^https?:/.test(a)) || null;
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

// every node's place, each link's ends, the columns' names, as the page holds and draws them
const read = (p) =>
  p.evaluate(() => {
    const frame = document.querySelector("#dependencyDiagram .dependency-graph-svg-wrapper").getBoundingClientRect();
    const outside = (r) =>
      r.left < frame.left - 1 || r.right > frame.right + 1 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1;
    const nodes = d3.selectAll("#dependencyDiagram g.node").data();
    const links = d3.selectAll("#dependencyDiagram path.link").data();
    const names = [...document.querySelectorAll("#dependencyDiagram text.dg-column")];
    const columns = d3.selectAll("#dependencyDiagram text.dg-column").data();
    const column = new Map(columns.map((c) => [c.group, c]));
    const sorted = nodes.slice().sort((a, b) => a.x - b.x);
    let overlaps = 0;
    for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length && sorted[j].x - sorted[i].x < 160; j++)
        if (Math.hypot(sorted[j].x - sorted[i].x, sorted[j].y - sorted[i].y) < sorted[i].size + sorted[j].size)
          overlaps++;
    // where each name starts on screen: its box's bottom-left corner (the text runs up and to the right)
    const starts = names.map((n) => n.getBoundingClientRect()).map((r) => [r.left, r.bottom]);
    let nearest = Infinity;
    for (let i = 0; i < starts.length; i++)
      for (let j = i + 1; j < starts.length; j++)
        nearest = Math.min(nearest, Math.hypot(starts[i][0] - starts[j][0], starts[i][1] - starts[j][1]));
    return {
      count: nodes.length,
      unplaced: nodes.filter((n) => !isFinite(n.x) || !isFinite(n.y)).length,
      places: nodes.map((n) => `${n.id}:${Math.round(n.x)},${Math.round(n.y)}`).join(" "),
      overlaps,
      up: links.filter((l) => l.target.y <= l.source.y).map((l) => `${l.source.id} > ${l.target.id}`),
      groups: new Set(nodes.map((n) => n.group || "Other")).size,
      names: names.map((n) => n.textContent),
      strays: nodes.filter((n) => {
        const c = column.get(n.group || "Other");
        return !c || n.x - n.size < c.x - 1 || n.x + n.size > c.x + c.width + 1;
      }).length,
      nodesOut: [...document.querySelectorAll("#dependencyDiagram g.node circle:not(.node-background)")].filter((c) =>
        outside(c.getBoundingClientRect())
      ).length,
      namesOut: names.filter((n) => outside(n.getBoundingClientRect())).length,
      nearest: Math.round(nearest * 10) / 10,
      zoom: (document.querySelector("#dependencyDiagram g.graph-content").getAttribute("transform") || "").replace(
        /.*scale\(([\d.]+)\).*/,
        "$1"
      ),
      active: [...document.querySelectorAll("#dependencyDiagram .layout-button.active")].map((b) =>
        b.textContent.trim()
      ),
      dagre: typeof window.dagre
    };
  });

const press = (p, name) =>
  p.evaluate((n) => {
    const b = [...document.querySelectorAll("#dependencyDiagram .dependency-graph-controls button")].find(
      (x) => x.textContent.trim() === n
    );
    const t = performance.now();
    b.click();
    return performance.now() - t;
  }, name);

async function run(engine, name) {
  const b = await engine();
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(ROOT + "objectivepro.html#dependency-graph");
  await p.waitForFunction(() => window.TEUI?.FileHandler && document.getElementById("s17ActivateBtn"), null, {
    timeout: 60000
  });
  await p.waitForTimeout(5000);
  await p.click("#s17ActivateBtn");
  await p.waitForFunction(() => document.querySelectorAll("#dependencyDiagram svg g.node").length > 50, null, {
    timeout: 30000
  });
  await p.waitForTimeout(3000);
  const force = await read(p);
  check(force.dagre === "undefined", `${name}: the page loads no Dagre`);
  check(force.names.length === 0, `${name}: Force Layout names no columns`);

  const ms = await press(p, "Hierarchical");
  check(ms < 1000, `${name}: Hierarchical answers in ${Math.round(ms)} ms over ${force.count} nodes`);
  await p.waitForTimeout(1500); // the fit's transition
  const hier = await read(p);
  check(hier.active.join() === "Hierarchical", `${name}: Hierarchical is the active button (${hier.active})`);
  check(hier.unplaced === 0 && hier.places !== force.places, `${name}: every node has a place, a new one`);
  check(hier.overlaps === 0, `${name}: no two nodes overlap (${hier.overlaps})`);
  check(
    hier.up.length <= 3,
    `${name}: every link runs down, but ${hier.up.length} closing a loop (${hier.up.join("; ") || "none"})`
  );
  check(
    hier.names.length === hier.groups && hier.strays === 0,
    `${name}: ${hier.names.length} columns named for ${hier.groups} sections, ${hier.strays} nodes outside their column`
  );
  check(
    hier.nodesOut === 0 && hier.namesOut === 0,
    `${name}: fitted at zoom ${hier.zoom}, ${hier.nodesOut} nodes and ${hier.namesOut} names outside the frame`
  );
  check(hier.nearest >= 14, `${name}: the nearest two names start ${hier.nearest} px apart`);
  if (OUT) {
    await p.locator("#dependencyDiagram .dependency-graph-svg-wrapper").scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/s17-hierarchical-${name}.png` });
  }

  // 7. a drag: the node under the pointer, found in the clear
  const hit = await p.evaluate(() => {
    for (const g of document.querySelectorAll("#dependencyDiagram g.node")) {
      const r = g.querySelector("circle:not(.node-background)").getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && top.closest("g.node") === g) return { id: d3.select(g).datum().id, x, y };
    }
    return null;
  });
  if (hit) {
    await p.mouse.move(hit.x, hit.y);
    await p.mouse.down();
    await p.mouse.move(hit.x + 40, hit.y - 60, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(700);
    const dragged = await read(p);
    const was = hier.places.split(" ");
    const moved = dragged.places.split(" ").filter((s, i) => s !== was[i]);
    check(
      moved.length === 1 && moved[0].startsWith(hit.id + ":"),
      `${name}: ${hit.id} dragged, and it alone moved (${moved.length} moved)`
    );
  } else check(false, `${name}: no node in the clear to drag`);

  // 8. Force Layout and back
  await press(p, "Force Layout");
  await p.waitForTimeout(2500);
  const again = await read(p);
  check(
    again.names.length === 0 && again.places !== hier.places && again.active.join() === "Force Layout",
    `${name}: Force Layout takes the names away and moves the nodes`
  );
  await press(p, "Hierarchical");
  await p.waitForTimeout(1500);
  const back = await read(p);
  check(back.places === hier.places, `${name}: Hierarchical again gives the same places`);

  // 9. Refresh Graph
  await p.click("#s17ActivateBtn");
  await p.waitForTimeout(2500);
  const fresh = await read(p);
  check(
    fresh.places === hier.places && fresh.names.length === hier.names.length,
    `${name}: Refresh Graph in Hierarchical keeps the hierarchy`
  );
  check(errors.length === 0, `${name}: no script errors (${errors.slice(0, 2).join(" | ") || "none"})`);
  await b.close();
}

(async () => {
  await run(() => webkit.launch(), "WebKit");
  await run(() => chromium.launch({ channel: "chrome" }), "Chrome");
  console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
})();
