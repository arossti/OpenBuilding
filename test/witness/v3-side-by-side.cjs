// Every input, one at a time, on V3 and on O4, side by side (Andy 2026-12-14: "build the side-by-side check
// against live V3 ... we expect methods to differ ... but what I was seeing was NO change"). V3 is, by default,
// andy-rnd served locally (Andy 2026-12-15, O4-CROSSROADS §7 Q6): the build O4's frozen answers came from
// (test/witness/v3-answers/source.json). The live site and the dev page are older builds (#283).
//
//   node test/witness/v3-side-by-side.cjs [--v3 URL] [--o4 URL] [--only <field id regex>] [--out <dir>]
//     --v3   default http://localhost:8791/index.html (andy-rnd: node test/static-server.cjs 8791 there);
//            https://objective.openbuilding.ca/ is the live V3 (read only: nothing is saved there)
//     --o4   default http://localhost:8831/objectivepro.html (a served OB)
//
// Each app opens on its own default case (the Event Centre, Alexandria). Every input both apps show (a dropdown, a
// slider or a typed cell, by its field id) is edited through the page, as a user does it (a dropdown's change, a
// slider's input and change, a typed cell's blur), the results read, and the input put back the same way:
//   - a dropdown takes another option both apps offer (S03's City: Attawapiskat; the province is not edited);
//   - a number takes its own app's value x 1.5 (a slider within its range); a 0 or a text is not edited.
// Read after each edit, when the values stop moving: S01 TEUI Target h_10 and Reference e_10, TED d_127, the target
// energy total j_32, Lifetime Carbon h_6.
//
// Flagged (methods may differ in size; these are what must not happen):
//   NO CHANGE   V3's TEUI or TED moved and O4's did not
//   OPPOSITE    the two moved in opposite directions
//   NEARLY NONE both moved TEUI the same way, O4 by less than a tenth of V3's change
//   NOT BACK    putting the input back did not bring the app back to where it started (the page is reloaded)
//   REFUSED     O4 read Unavailable or the page threw
// Listed for reading: O4 ONLY (O4 moved, V3 did not), SCALE (both moved, O4's change over V3's outside 1/3 to 3),
// and the inputs neither app reacts to.
// Writes <out>/v3-side-by-side.json and .md; prints the flagged rows.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const V3 = opt("v3", "http://localhost:8791/index.html");
const O4 = opt("o4", "http://localhost:8831/objectivepro.html");
const ONLY = opt("only", null);
const OUT = opt("out", path.join(process.cwd(), "v3-side-by-side"));
const OUTPUTS = ["h_10", "e_10", "d_127", "j_32", "h_6"];
const SPECIAL = { h_19: "Attawapiskat" }; // S03's City: the subarctic, against the default's southern Ontario
const SKIP = new Set(["d_19"]); // the province resets the city list

async function open(b, url) {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errors = [];
  const warnings = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  p.on("console", (m) => m.type() === "warning" && warnings.push(m.text().slice(0, 200)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(url, { waitUntil: "load" });
  await p.waitForFunction(
    () => window.TEUI?.StateManager && document.querySelector('[data-dropdown-id="dd_h_19"]'),
    null,
    { timeout: 120000 }
  );
  await p.waitForTimeout(8000);
  return { p, errors, warnings };
}

// the inputs the page shows: { id: { kind, value, options?, min?, max? } }
const inputsOf = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const out = {};
    document.querySelectorAll("[data-field-id]").forEach((el) => {
      const id = el.getAttribute("data-field-id");
      if (!id || id.startsWith("ref_") || out[id]) return;
      const value = SM.getValue(id);
      if (el.tagName === "SELECT") {
        out[id] = { kind: "select", value, options: [...el.options].map((o) => o.value) };
      } else if (el.tagName === "INPUT" && el.type === "range") {
        out[id] = { kind: "range", value, min: Number(el.min), max: Number(el.max), step: Number(el.step) || 0 };
      } else if (el.getAttribute("contenteditable") === "true" || el.querySelector?.('[contenteditable="true"]')) {
        out[id] = { kind: "typed", value };
      }
    });
    return out;
  });

const read = (p) =>
  p.evaluate((ids) => {
    const SM = window.TEUI.StateManager;
    const o = {};
    ids.forEach((id) => (o[id] = SM.getValue(id)));
    return o;
  }, OUTPUTS);

// a user's edit, through the page
const edit = (p, id, kind, value) =>
  p.evaluate(
    ([id, kind, value]) => {
      // the control itself: a cell and the dropdown or slider in it can carry the same field id
      const all = [...document.querySelectorAll(`[data-field-id="${id}"]`)];
      const host =
        kind === "select"
          ? all.find((e) => e.tagName === "SELECT")
          : kind === "range"
            ? all.find((e) => e.tagName === "INPUT" && e.type === "range")
            : all
                .map((e) =>
                  e.getAttribute("contenteditable") === "true" ? e : e.querySelector('[contenteditable="true"]')
                )
                .find(Boolean);
      if (!host) return "no element";
      if (kind === "select") {
        host.value = value;
        host.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (kind === "range") {
        host.value = value;
        host.dispatchEvent(new Event("input", { bubbles: true }));
        host.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        host.focus();
        host.textContent = String(value);
        host.dispatchEvent(new FocusEvent("blur"));
        host.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        host.blur();
      }
      return "ok";
    },
    [id, kind, value]
  );

// until the outputs stop moving (6 reads 250 ms apart alike), at least 1.5 s, at most 12 s
async function settle(p) {
  await p.waitForTimeout(1500);
  let last = JSON.stringify(await read(p));
  let same = 0;
  for (let i = 0; i < 42 && same < 6; i++) {
    await p.waitForTimeout(250);
    const now = JSON.stringify(await read(p));
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return JSON.parse(last);
}

const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const round = (x) => Math.round(x * 10000) / 10000;

function editFor(id, a, b) {
  if (SPECIAL[id]) return { v3: SPECIAL[id], o4: SPECIAL[id] };
  if (a.kind === "select") {
    const both = a.options.filter((o) => b.options.includes(o) && o !== String(a.value) && o !== String(b.value));
    return both.length ? { v3: both[both.length - 1], o4: both[both.length - 1] } : null;
  }
  const scaled = (s) => {
    const n = num(s.value);
    if (!n) return null;
    if (s.kind === "range") {
      let x = n * 1.5;
      if (x > s.max) x = n === s.max ? s.min : s.max;
      return String(round(x));
    }
    return String(round(n * 1.5));
  };
  const v3 = scaled(a);
  const o4 = scaled(b);
  return v3 !== null && o4 !== null ? { v3, o4 } : null;
}

async function runApp(b, url, name, plan) {
  let { p, errors, warnings } = await open(b, url);
  const base = await settle(p);
  const rows = {};
  for (const [i, { id, kind, to, back }] of plan.entries()) {
    const errBefore = errors.length;
    const r = await edit(p, id, kind, to);
    const after = r === "ok" ? await settle(p) : null;
    await edit(p, id, kind, back);
    const restored = await settle(p);
    const notBack = OUTPUTS.some((k) => String(restored[k]) !== String(base[k]));
    rows[id] = { to, after, restored: notBack ? restored : undefined, error: r !== "ok" ? r : undefined };
    if (errors.length > errBefore) rows[id].pageErrors = errors.slice(errBefore);
    if (notBack) {
      rows[id].notBack = true;
      await p.context().close();
      ({ p, errors, warnings } = await open(b, url));
      Object.assign(base, await settle(p));
    }
    if ((i + 1) % 20 === 0) console.log(`${name}: ${i + 1} / ${plan.length}`);
  }
  await p.context().close();
  return { base, rows, warnings: warnings.length };
}

(async () => {
  const b = await webkit.launch();
  const [v3, o4] = await Promise.all([open(b, V3), open(b, O4)]);
  const [inV3, inO4] = await Promise.all([inputsOf(v3.p), inputsOf(o4.p)]);
  await Promise.all([v3.p.context().close(), o4.p.context().close()]);

  const shared = Object.keys(inV3).filter(
    (id) => inO4[id] && inO4[id].kind === inV3[id].kind && !SKIP.has(id) && (!ONLY || new RegExp(ONLY).test(id))
  );
  const untested = [];
  const planV3 = [];
  const planO4 = [];
  for (const id of shared) {
    const e = editFor(id, inV3[id], inO4[id]);
    if (!e) {
      untested.push(id);
      continue;
    }
    planV3.push({ id, kind: inV3[id].kind, to: e.v3, back: String(inV3[id].value) });
    planO4.push({ id, kind: inO4[id].kind, to: e.o4, back: String(inO4[id].value) });
  }
  const onlyV3 = Object.keys(inV3).filter((id) => !inO4[id]);
  const onlyO4 = Object.keys(inO4).filter((id) => !inV3[id]);
  console.log(
    `inputs: V3 ${Object.keys(inV3).length}, O4 ${Object.keys(inO4).length}, shared ${shared.length}; edited ${planV3.length}`
  );

  const [r3, r4] = await Promise.all([runApp(b, V3, "V3", planV3), runApp(b, O4, "O4", planO4)]);
  await b.close();

  const delta = (base, after, k) => {
    const x = num(base[k]);
    const y = num(after?.[k]);
    return x === null || y === null ? null : y - x;
  };
  const moved = (d, k) => d !== null && Math.abs(d) > (k === "h_10" || k === "e_10" || k === "h_6" ? 0.05 : 1e-6);
  const results = planV3.map(({ id, kind }) => {
    const a = r3.rows[id];
    const c = r4.rows[id];
    const d = {};
    for (const k of OUTPUTS) d[k] = { v3: delta(r3.base, a.after, k), o4: delta(r4.base, c.after, k) };
    const flags = [];
    const key = ["h_10", "d_127"];
    if (key.some((k) => moved(d[k].v3, k) && !moved(d[k].o4, k))) flags.push("NO CHANGE");
    if (key.some((k) => moved(d[k].v3, k) && moved(d[k].o4, k) && Math.sign(d[k].v3) !== Math.sign(d[k].o4)))
      flags.push("OPPOSITE");
    // what Andy saw (2026-12-14): the subarctic moved V3's TEUI 13.3 and O4's 0.6
    const tt = d.h_10;
    if (
      moved(tt.v3, "h_10") &&
      moved(tt.o4, "h_10") &&
      Math.sign(tt.v3) === Math.sign(tt.o4) &&
      Math.abs(tt.o4 / tt.v3) < 0.1
    )
      flags.push("NEARLY NONE");
    if (a.notBack) flags.push("NOT BACK (V3)");
    if (c.notBack) flags.push("NOT BACK (O4)");
    if (OUTPUTS.some((k) => c.after?.[k] === "Unavailable") || c.pageErrors || c.error) flags.push("REFUSED");
    const notes = [];
    if (key.some((k) => moved(d[k].o4, k) && !moved(d[k].v3, k))) notes.push("O4 ONLY");
    const t = d.h_10;
    if (moved(t.v3, "h_10") && moved(t.o4, "h_10") && Math.sign(t.v3) === Math.sign(t.o4)) {
      const ratio = t.o4 / t.v3;
      if (ratio < 1 / 3 || ratio > 3) notes.push(`SCALE x${ratio.toFixed(2)}`);
    }
    if (!OUTPUTS.some((k) => moved(d[k].v3, k) || moved(d[k].o4, k))) notes.push("neither moves");
    return {
      id,
      kind,
      v3To: a.to,
      o4To: c.to,
      d,
      flags,
      notes,
      v3Error: a.error,
      o4Error: c.error,
      o4PageErrors: c.pageErrors
    };
  });

  fs.mkdirSync(OUT, { recursive: true });
  const meta = {
    v3: V3,
    o4: O4,
    run_at: new Date().toISOString(),
    base: { v3: r3.base, o4: r4.base },
    onlyV3,
    onlyO4,
    untested
  };
  fs.writeFileSync(path.join(OUT, "v3-side-by-side.json"), JSON.stringify({ meta, results }, null, 1));

  const f = (x, k) =>
    x === null || x === undefined
      ? "–"
      : k === "h_10" || k === "e_10" || k === "h_6"
        ? x.toFixed(1)
        : Math.round(x).toLocaleString("en-CA");
  const line = (r) =>
    `| ${r.id} | ${r.kind} | ${r.v3To}${r.o4To !== r.v3To ? ` / ${r.o4To}` : ""} | ${f(r.d.h_10.v3, "h_10")} | ${f(r.d.h_10.o4, "h_10")} | ${f(r.d.d_127.v3)} | ${f(r.d.d_127.o4)} | ${f(r.d.h_6.v3, "h_6")} | ${f(r.d.h_6.o4, "h_6")} | ${[...r.flags, ...r.notes].join(", ")} |`;
  const head =
    "| Field | Kind | Edited to (V3 / O4) | ΔTEUI V3 | ΔTEUI O4 | ΔTED V3 | ΔTED O4 | ΔLC V3 | ΔLC O4 | Flags |\n|---|---|---|---|---|---|---|---|---|---|";
  const flagged = results.filter((r) => r.flags.length);
  const listed = results.filter((r) => !r.flags.length && r.notes.some((n) => n !== "neither moves"));
  const quiet = results.filter((r) => !r.flags.length && r.notes.includes("neither moves"));
  const md = [
    `# V3 against O4, one input at a time`,
    ``,
    `V3 ${V3} (${JSON.stringify(r3.base)}); O4 ${O4} (${JSON.stringify(r4.base)}); ${meta.run_at}.`,
    ``,
    `Inputs edited: ${results.length}. Flagged: ${flagged.length}. Listed: ${listed.length}. Neither moves: ${quiet.length}. Not edited (0, text, no shared option): ${untested.length}. V3 only: ${onlyV3.length}. O4 only: ${onlyO4.length}.`,
    ``,
    `## Flagged`,
    ``,
    head,
    ...flagged.map(line),
    ``,
    `## Listed (methods differ)`,
    ``,
    head,
    ...listed.map(line),
    ``,
    `## Neither moves TEUI, TED, the total or Lifetime Carbon`,
    ``,
    quiet.map((r) => r.id).join(", "),
    ``,
    `## Not edited`,
    ``,
    untested.join(", "),
    ``,
    `## Shown by one app only`,
    ``,
    `V3: ${onlyV3.join(", ")}`,
    ``,
    `O4: ${onlyO4.join(", ")}`,
    ``
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "v3-side-by-side.md"), md);
  console.log(`\n${flagged.length} flagged of ${results.length} edited (-> ${OUT}/v3-side-by-side.md)`);
  flagged.forEach((r) => console.log(line(r)));
})();
