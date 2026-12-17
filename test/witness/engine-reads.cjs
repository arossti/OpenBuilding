// Which inputs each engine reads (docs/workplans/O4-CROSSROADS.md §6.1, Phase 2): a sensitivity run, O4 against
// itself. The graph's declared edges cannot say it: a node declares every input any of its branches may read, so S03's
// thermostat "reaches" S01 under Static through heating.hourly, which computes nothing there.
//
//   node test/witness/engine-reads.cjs [--url <page>] [--run <case csv>:<Engine>[:f280]]... [--only <field id regex>]
//                                      [--jobs <n>] [--out <dir>] [--strict]
//     --run   a case study by file name (src/template/case-studies/) or a CSV by path, opened as the page's Open does,
//             then the Target set to the engine from the Engine menu; ":f280" sets the Target's F280 Mode On (Static
//             only). Default: case 01 (an assembly) under Static, Monthly and Hourly; case 03 F280 (a house) under
//             Static with F280 Mode Off and On, Monthly and Hourly: seven runs, about 1 1/2 hours at --jobs 6. A private file (the 140 kit's) may be named by path; its results go to --out, which must then be
//             outside this repository.
//     --jobs  parallel browser contexts (default 4); each run's inputs are split among them
//     --out   default ./engine-reads
//
// Per run: every input the page shows for the Target ([data-field-id], not ref_: a dropdown, a slider, a typed cell,
// a checkbox; a greyed one too) is edited through the page as a user does it (as v3-side-by-side.cjs, #266) and put back:
//   - a dropdown takes each of its other offered options in turn (at most 8) until one moves something;
//   - a number its value x 1.5 (a slider within its range: at its max, its min); a 0 is set to 1, then 1000 (a
//     slider to its max); a text is not edited;
//   - not edited: the switches the engine fixes (S10 d_80, S21 F280 Mode), the province (it resets the city list);
//     an input another field sets, locked for that and read by design, which no user can edit (2026-12-16, case 14):
//     S10's area from S11's W x H x quantity and S11's from L x H (class opaque-area-from-lh), an opening's
//     orientation from its host wall or roof ("From its host"). Their sources are edited in their place;
//   - an input on an opening or assembly row with no area (S10 73/78, S11 85-87/94/95 by their d_; S11 88 and 93
//     by S10's 73 and 78, whose areas they take) that moves nothing is tried again with its row given 10 m².
// After each edit, when the values stop moving, it reads OUTPUTS: S01's twelve cells, the Target's energy total
// (j_32), TED (d_127), the cooling need (d_129) and cooling's electricity (d_117), the emissions subtotals (g_32,
// k_32), the electricity and other fuel costs (d_141, h_141, l_141), S21's design heat loss, nominal cooling capacity
// and sizing ratios, and the Reference's j_32 / k_32 / d_127 / d_129 / d_117. An edit that changes any of them, or
// makes one Unavailable (a refusal), is READ.
//
// Compared within a case (one building, its runs under each engine): an input one run reads and another does not is
// ENGINE-DEPENDENT: a CANDIDATE to grey under the engines that leave it unread (Phase 2), never a grey by itself.
// Two buildings cannot show that an engine never reads an input: read its code path first (2026-12-15: S11's
// below-grade type moved no energy figure under Static, yet S11's hosting, S19, S21's F280 summary and BASESIMP's
// split read it; S03's Future moved Monthly's infiltration where its HDD crossed an N-factor zone group, until
// 2026-12-16, O4-CROSSROADS §6.4). Reported:
//   CANDIDATE       unread under this engine, read under another on the same case, not greyed (--strict fails)
//   GREYED, READ    greyed, yet it moves something (fails: a wrong grey)
//   MOVES THE REFERENCE   a Target input moved a Reference output (fails: Reference and Target are independent)
//   MOVES THE TARGET      an S04 bill moved a Target output (fails: the bills are S01's Actual column; propane
//                         and wood by a ruling)
//   NOT BACK        putting it back did not return the outputs (fails; the run reopens the case and goes on)
//   READ BY NO RUN  a dud for Phase 3, or idle in these cases (a fuel they do not burn): read, not graded
// Writes <out>/engine-reads.json and .md.
const fs = require("fs");
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const many = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1]] : []));
const URL_ = opt("url", "http://localhost:8831/objectivepro.html");
const ONLY = opt("only", null);
const JOBS = Number(opt("jobs", 4));
const OUT = path.resolve(opt("out", "engine-reads"));
const STRICT = args.includes("--strict");
const RUNS = (
  many("run").length
    ? many("run")
    : [
        "01-assembly-obc-sb10.csv:Static",
        "01-assembly-obc-sb10.csv:Monthly",
        "01-assembly-obc-sb10.csv:Hourly",
        "03-residence-phi-classic-f280.csv:Static",
        "03-residence-phi-classic-f280.csv:Static:f280",
        "03-residence-phi-classic-f280.csv:Monthly",
        "03-residence-phi-classic-f280.csv:Hourly"
      ]
).map((s) => {
  const [file, engine, f280] = s.split(":");
  return {
    file,
    engine,
    f280: f280 === "f280",
    mode: `${engine}${f280 ? " F280 On" : ""}`,
    name: `${path.basename(file, ".csv")} ${engine}${f280 ? " F280 On" : ""}`
  };
});

const S01 = ["e_6", "h_6", "k_6", "m_6", "e_8", "h_8", "k_8", "m_8", "e_10", "h_10", "k_10", "m_10"];
const TARGET = ["j_32", "d_127", "d_129", "d_117", "g_32", "k_32", "d_141", "h_141", "l_141"];
const F280 = [
  "f280.totalDesignHeatLoss",
  "f280.nominalCoolingCapacity",
  "f280.heatingSizingRatio",
  "f280.coolingSizingRatio"
];
const REFERENCE = ["ref_j_32", "ref_k_32", "ref_d_127", "ref_d_129", "ref_d_117"];
const OUTPUTS = [...S01, ...TARGET, ...F280, ...REFERENCE];
const isRef = (k) => REFERENCE.includes(k) || (S01.includes(k) && k.startsWith("e_"));
// S04's bills (Andy 2026-12-14: "04 is primarily ACTUAL where we put utility bills … It should only affect S01's
// ACTUAL column"). A bill that moves a Target output (S01's h_, the Target's energy, emissions, costs, F280) is a
// fault, but for propane and wood, which the workbook puts in the Target as well (h_29 = D29, h_31 = D31; Andy
// 2026-12-14: "intentional").
const BILLS = new Set(["d_27", "d_28", "d_29", "d_30", "d_31"]);
const BILLS_IN_TARGET = { d_29: "propane in the Target (2026-12-14)", d_31: "wood in the Target (2026-12-14)" };
// g_32 is S04's Actual emissions subtotal (the bills'), watched with the Target's k_32.
const isTarget = (k) =>
  (TARGET.includes(k) && k !== "g_32") || F280.includes(k) || (S01.includes(k) && k.startsWith("h_"));
const SKIP = new Set(["d_80", "f280_mode", "engine", "d_19"]);
// Not back by a ruling: an edit that changes another input on purpose, and the check that it did
const RULED_NOT_BACK = {
  // S13: leaving the heat pump makes its cooling Separate Cooling at the standard's COPc (Andy
  // 2026-11-18); back on the heat pump that cooling stays (Andy 2026-12-15)
  d_113: {
    ruling: "leaving the heat pump makes its cooling Separate Cooling (2026-11-18)",
    check: () => window.TEUI.StateManager.getValue("d_116") === window.TEUI.CoolingSystem?.SEPARATE
  }
};

const caseText = (file) =>
  fs.readFileSync(fs.existsSync(file) ? file : path.join(__dirname, "../../src/template/case-studies", file), "utf8");

async function open(b, run) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(URL_, { waitUntil: "load" });
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && window.TEUI?.Engines && document.querySelector('[data-dropdown-id="dd_d_80"]'),
    null,
    { timeout: 120000 }
  );
  await p.waitForTimeout(3500);
  await p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t, { replaceNotes: true }), caseText(run.file));
  await p.waitForTimeout(4500);
  if (run.engine !== (await p.evaluate(() => window.TEUI.StateManager.getValue("engine")))) {
    await p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), run.engine);
  }
  if (run.f280) {
    await p.evaluate(() => {
      const s = document.querySelector('select[data-field-id="f280_mode"]');
      s.value = "On";
      s.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  const base = await settle(p);
  const state = await p.evaluate(() => ({
    engine: window.TEUI.StateManager.getValue("engine"),
    method: window.TEUI.StateManager.getValue("d_80"),
    f280: window.TEUI.StateManager.getValue("f280_mode")
  }));
  return { p, ctx, errors, base, state };
}

// the inputs the page shows for the Target: { id: { kind, value, options?, min?, max?, greyed } }
const inputsOf = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const out = {};
    document.querySelectorAll("[data-field-id]").forEach((el) => {
      const id = el.getAttribute("data-field-id");
      if (!id || id.startsWith("ref_") || out[id]) return;
      // a control its section hides itself (display: none on the control, not on its section: S11's facing on a
      // roof or floor row, read for walls only) is not shown, so not an input of this run (O4-CROSSROADS §6.3,
      // cf_85 / cf_87, 2026-12-16)
      if (el.tagName === "SELECT" && getComputedStyle(el).display === "none") return;
      const value = SM.getValue(id);
      const cell = el.closest("td") || el;
      const greyedBy = (c) => !!c.disabled || c.closest(".disabled-input, .op-greyed, [aria-disabled='true']") !== null;
      // set by another field, so locked, and read by design (the header): not an input a user edits
      if (cell.classList.contains("opaque-area-from-lh") || (el.tagName === "SELECT" && el.disabled && /^From its host/.test(el.title))) {
        out[id] = { kind: "set elsewhere", value, greyed: false, why: el.title || cell.title || "" };
        return;
      }
      if (el.tagName === "SELECT") {
        out[id] = {
          kind: "select",
          value,
          options: [...el.options].filter((o) => !o.hidden && !o.disabled).map((o) => o.value),
          greyed: greyedBy(el),
          why: cell.title || ""
        };
      } else if (el.tagName === "INPUT" && el.type === "range") {
        out[id] = {
          kind: "range",
          value,
          min: Number(el.min),
          max: Number(el.max),
          greyed: greyedBy(el),
          why: cell.title || ""
        };
      } else if (el.tagName === "INPUT" && el.type === "checkbox") {
        out[id] = { kind: "checkbox", value: String(el.checked), greyed: greyedBy(el), why: cell.title || "" };
      } else {
        // a typed cell: greyed (DOMBridge.ghostField), it keeps the attribute, contenteditable="false"
        const typed = (e) => e.hasAttribute("contenteditable") || e.classList.contains("user-input");
        const ce = typed(el) ? el : el.querySelector?.("[contenteditable], .user-input");
        if (ce)
          out[id] = {
            kind: "typed",
            value,
            greyed: greyedBy(ce) || ce.isContentEditable === false,
            why: cell.title || ""
          };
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
            : kind === "checkbox"
              ? all.find((e) => e.tagName === "INPUT" && e.type === "checkbox")
              : all
                  .map((e) =>
                    e.hasAttribute("contenteditable") || e.classList.contains("user-input")
                      ? e
                      : e.querySelector("[contenteditable], .user-input")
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
      } else if (kind === "checkbox") {
        host.checked = value === "true";
        host.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        // a greyed cell is opened for the edit and closed again: the question is whether the engine reads it
        const greyed = !host.isContentEditable;
        if (greyed) host.contentEditable = "true";
        host.focus();
        host.textContent = String(value);
        host.dispatchEvent(new FocusEvent("blur"));
        host.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        host.blur();
        if (greyed) host.contentEditable = "false";
      }
      return "ok";
    },
    [id, kind, value]
  );

// until the outputs stop moving: 3 reads 150 ms apart alike, at most 10 s (a city fetches its station)
async function settle(p) {
  let last = JSON.stringify(await read(p));
  let same = 0;
  for (let i = 0; i < 66 && same < 3; i++) {
    await p.waitForTimeout(150);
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
const same = (a, b) => {
  const x = num(a);
  const y = num(b);
  if (x !== null && y !== null) return Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x));
  return String(a) === String(b);
};
const movedOf = (base, after) => OUTPUTS.filter((k) => !same(base[k], after[k]));
const unavailable = (v) => /unavailable/i.test(String(v));
// the outputs an edit made Unavailable (one Unavailable before it does not count)
const refusedOf = (base, after) => OUTPUTS.filter((k) => unavailable(after[k]) && !unavailable(base[k]));

// the values to try, in order
function editsFor(s) {
  if (s.kind === "set elsewhere") return [];
  if (s.kind === "select") return s.options.filter((o) => o !== String(s.value)).slice(0, 8);
  if (s.kind === "checkbox") return [s.value === "true" ? "false" : "true"];
  const n = num(s.value);
  if (n === null) return [];
  if (s.kind === "range") {
    if (n === 0) return [String(s.max)];
    let x = n * 1.5;
    if (x > s.max) x = n === s.max ? s.min : s.max;
    return [String(round(x))];
  }
  return n === 0 ? ["1", "1000"] : [String(round(n * 1.5))];
}

// the area that makes a row count: S10's openings (73, 78), S11's assemblies (85-87, 94, 95) by their own d_; S11's
// window and door rows (88, 93) take S10's (73, 78)
function rowAreaOf(id, inputs) {
  const m = id.match(/^([a-z]+)_(\d+)([a-z]*)$/);
  if (!m || m[1] === "d") return null;
  const row = { 88: 73, 93: 78 }[m[2]] ?? m[2];
  if (![73, 78, 85, 86, 87, 94, 95].includes(Number(row))) return null;
  const area = `d_${row}${m[3]}`;
  return inputs[area]?.kind === "typed" && num(inputs[area].value) === 0 ? area : null;
}

async function tryEdits(o, id, s, row) {
  for (const to of editsFor(s)) {
    const r = await edit(o.p, id, s.kind, to);
    if (r !== "ok") {
      row.error = r;
      return "error";
    }
    const after = await settle(o.p);
    row.tried.push(to);
    const r_ = refusedOf(o.base, after);
    if (r_.length) row.refused = r_;
    const m = movedOf(o.base, after).filter((k) => !r_.includes(k));
    if (m.length) {
      row.moved = m;
      row.delta = Object.fromEntries(
        ["h_10", "d_127", "d_129", "f280.totalDesignHeatLoss"]
          .filter((k) => m.includes(k))
          .map((k) => [k, round(num(after[k]) - num(o.base[k]))])
      );
    }
    await edit(o.p, id, s.kind, String(s.value));
    const back = await settle(o.p);
    if (movedOf(o.base, back).length) {
      row.notBack = movedOf(o.base, back);
      if (RULED_NOT_BACK[id] && (await o.p.evaluate(RULED_NOT_BACK[id].check))) {
        row.ruled = RULED_NOT_BACK[id].ruling;
      }
      return "notBack";
    }
    if (row.moved.length || row.refused) return "read";
  }
  return "unread";
}

async function runChunk(b, run, ids, inputs, log) {
  let o = await open(b, run);
  const rows = {};
  for (const id of ids) {
    const s = inputs[id];
    const row = { kind: s.kind, greyed: s.greyed, tried: [], moved: [], refused: false };
    const before = o.errors.length;
    let got = await tryEdits(o, id, s, row);
    const area = got === "unread" ? rowAreaOf(id, inputs) : null;
    if (area) {
      // the row given an area, read as the base, the input tried again, the area put back
      row.filled = area;
      await edit(o.p, area, "typed", "10");
      const base = o.base;
      o.base = await settle(o.p);
      got = await tryEdits(o, id, s, row);
      o.base = base;
      if (got !== "notBack") {
        await edit(o.p, area, "typed", String(inputs[area].value));
        if (movedOf(o.base, await settle(o.p)).length) {
          row.notBack = [`${area} put back`];
          got = "notBack";
        }
      }
    }
    if (got === "notBack") {
      await o.ctx.close();
      o = await open(b, run);
    }
    if (o.errors.length > before) row.pageErrors = o.errors.slice(before);
    rows[id] = row;
    log();
  }
  await o.ctx.close();
  return rows;
}

(async () => {
  const b = await webkit.launch();
  // each run once: its inputs, its base
  const plans = [];
  for (const run of RUNS) {
    const o = await open(b, run);
    const inputs = await inputsOf(o.p);
    await o.ctx.close();
    const ids = Object.keys(inputs).filter(
      (id) => !SKIP.has(id) && editsFor(inputs[id]).length && (!ONLY || new RegExp(ONLY).test(id))
    );
    const notEdited = Object.keys(inputs).filter((id) => !ids.includes(id) && (!ONLY || new RegExp(ONLY).test(id)));
    console.log(
      `${run.name}: engine ${o.state.engine}, d_80 ${o.state.method}, F280 Mode ${o.state.f280}; TEUI ${o.base.h_10}, TED ${num(o.base.d_127)?.toFixed(0)}; ${Object.keys(inputs).length} inputs shown, ${ids.length} to edit`
    );
    if (o.state.engine !== run.engine || (run.f280 && o.state.f280 !== "On"))
      throw new Error(`${run.name}: the page did not take the engine (${JSON.stringify(o.state)})`);
    plans.push({ run, inputs, ids, notEdited, base: o.base, state: o.state });
  }

  // the chunks, JOBS at a time
  const per = Math.max(20, Math.ceil(plans.reduce((n, pl) => n + pl.ids.length, 0) / JOBS / 2));
  const tasks = plans.flatMap((pl) =>
    Array.from({ length: Math.ceil(pl.ids.length / per) }, (_, i) => ({
      pl,
      ids: pl.ids.slice(i * per, (i + 1) * per)
    }))
  );
  const total = tasks.reduce((n, t) => n + t.ids.length, 0);
  let done = 0;
  const log = () => {
    done++;
    if (done % 50 === 0) console.log(`${done} / ${total}`);
  };
  const results = plans.map(() => ({}));
  const q = [...tasks];
  await Promise.all(
    Array.from({ length: JOBS }, async () => {
      while (q.length) {
        const t = q.shift();
        Object.assign(results[plans.indexOf(t.pl)], await runChunk(b, t.pl.run, t.ids, t.pl.inputs, log));
      }
    })
  );
  await b.close();

  // within each case: which runs read each input
  const isRead = (r) => !!r && (r.moved.length > 0 || !!r.refused);
  const cases = [...new Set(plans.map((pl) => pl.run.file))];
  const byCase = {};
  for (const file of cases) {
    const idx = plans.map((pl, i) => (pl.run.file === file ? i : -1)).filter((i) => i >= 0);
    const ids = [...new Set(idx.flatMap((i) => Object.keys(results[i])))].sort();
    const dependent = ids
      .map((id) => {
        const rows = idx.map((i) => ({ mode: plans[i].run.mode, r: results[i][id] }));
        const readIn = rows.filter((x) => isRead(x.r)).map((x) => x.mode);
        const unreadIn = rows.filter((x) => x.r && !isRead(x.r)).map((x) => x.mode);
        const greyedIn = rows.filter((x) => x.r?.greyed).map((x) => x.mode);
        return { id, readIn, unreadIn, greyedIn };
      })
      .filter((d) => d.readIn.length && d.unreadIn.length);
    byCase[file] = {
      runs: idx.map((i) => plans[i].run.mode),
      read: ids.filter((id) => idx.some((i) => isRead(results[i][id]))),
      dependent,
      toGrey: Object.fromEntries(
        idx.map((i) => [
          plans[i].run.mode,
          dependent
            .filter((d) => d.unreadIn.includes(plans[i].run.mode) && !d.greyedIn.includes(plans[i].run.mode))
            .map((d) => d.id)
        ])
      )
    };
  }
  const faults = (pick) =>
    Object.fromEntries(
      plans.map((pl, i) => [pl.run.name, Object.keys(results[i]).filter((id) => pick(results[i][id]))])
    );
  const greyedRead = faults((r) => r.greyed && isRead(r));
  const movesReference = faults((r) => r.moved.some(isRef));
  const billMoves = (id, r) => BILLS.has(id) && r.moved.some(isTarget);
  const movesTarget = Object.fromEntries(
    plans.map((pl, i) => [
      pl.run.name,
      Object.keys(results[i])
        .filter((id) => billMoves(id, results[i][id]) && !BILLS_IN_TARGET[id])
        .map((id) => `${id} → ${results[i][id].moved.filter(isTarget).join(" ")}`)
    ])
  );
  const movesTargetRuled = Object.fromEntries(
    plans.map((pl, i) => [
      pl.run.name,
      Object.keys(results[i]).filter((id) => billMoves(id, results[i][id]) && BILLS_IN_TARGET[id])
    ])
  );
  const notBack = faults((r) => r.notBack && !r.ruled);
  const notBackRuled = faults((r) => r.notBack && r.ruled);
  const pageErrors = faults((r) => r.pageErrors);
  const everEdited = [...new Set(results.flatMap((r) => Object.keys(r)))].sort();
  const readByNone = everEdited.filter((id) => results.every((r) => !isRead(r[id])));

  fs.mkdirSync(OUT, { recursive: true });
  const meta = {
    url: URL_,
    run_at: new Date().toISOString(),
    runs: plans.map((pl) => ({ ...pl.run, state: pl.state, base: pl.base, notEdited: pl.notEdited }))
  };
  fs.writeFileSync(
    path.join(OUT, "engine-reads.json"),
    JSON.stringify(
      {
        meta,
        byCase,
        greyedRead,
        movesReference,
        movesTarget,
        movesTargetRuled,
        notBack,
        notBackRuled,
        pageErrors,
        readByNone,
        results: Object.fromEntries(plans.map((pl, i) => [pl.run.name, results[i]])),
        inputs: Object.fromEntries(plans.map((pl) => [pl.run.name, pl.inputs]))
      },
      null,
      1
    )
  );

  const label = (id) => {
    const why = plans.map((pl) => pl.inputs[id]?.why).find(Boolean);
    return why ? `${id} (“${why.slice(0, 80)}”)` : id;
  };
  const list = (o) =>
    Object.entries(o)
      .filter(([, v]) => v.length)
      .map(([k, v]) => `${k}: ${v.map(label).join(", ")}`)
      .join("; ") || "none";
  const md = [
    `# Which inputs each engine reads`,
    ``,
    `${URL_}, ${meta.run_at}. Runs: ${plans.map((pl) => `${pl.run.name} (TEUI ${pl.base.h_10}, TED ${num(pl.base.d_127)?.toFixed(0)})`).join("; ")}.`,
    ``,
    ...cases.flatMap((file) => {
      const c = byCase[file];
      return [
        `## ${path.basename(file, ".csv")}: ${c.runs.join(", ")}`,
        ``,
        `Read by some run: ${c.read.length}. Engine-dependent: ${c.dependent.length}.`,
        ``,
        `| Input | Read under | Unread under | Greyed under |`,
        `|---|---|---|---|`,
        ...c.dependent.map(
          (d) =>
            `| ${label(d.id)} | ${d.readIn.join(", ")} | ${d.unreadIn.join(", ")} | ${d.greyedIn.join(", ") || "–"} |`
        ),
        ``,
        ...Object.entries(c.toGrey).map(
          ([m, ids]) => `**Candidates under ${m}** (read the code path before greying): ${ids.join(", ") || "none"}`
        ),
        ``
      ];
    }),
    `## Faults`,
    ``,
    `**Greyed, read:** ${list(greyedRead)}`,
    ``,
    `**Moves the Reference:** ${list(movesReference)}`,
    ``,
    `**A bill moves the Target:** ${list(movesTarget)}`,
    ``,
    `**A bill moves the Target, by a ruling:** ${list(movesTargetRuled)}`,
    ``,
    `**Not back:** ${list(notBack)}`,
    ``,
    `**Not back, by a ruling:** ${list(notBackRuled)}`,
    ``,
    `**Page errors:** ${list(pageErrors)}`,
    ``,
    `## Read by no run (a dud for Phase 3, or idle in these cases)`,
    ``,
    readByNone.map(label).join(", ") || "none",
    ``,
    `## Not edited (text, or fixed by the engine)`,
    ``,
    ...plans.map((pl) => `${pl.run.name}: ${pl.notEdited.join(", ")}`),
    ``
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "engine-reads.md"), md);

  let fails = 0;
  const count = (o) => Object.values(o).reduce((n, v) => n + v.length, 0);
  for (const [what, o] of [
    ["greyed, read", greyedRead],
    ["moves the Reference", movesReference],
    ["a bill moves the Target", movesTarget],
    ["not back", notBack]
  ]) {
    fails += count(o);
    console.log(`${count(o) ? "FAIL" : "PASS"}  ${what}: ${list(o)}`);
  }
  if (count(notBackRuled)) console.log(`RULED not back: ${list(notBackRuled)}`);
  if (count(movesTargetRuled)) console.log(`RULED a bill moves the Target: ${list(movesTargetRuled)}`);
  for (const file of cases) {
    for (const [m, ids] of Object.entries(byCase[file].toGrey)) {
      if (STRICT) fails += ids.length;
      console.log(
        `${ids.length && STRICT ? "FAIL" : ids.length ? "READ" : "PASS"}  ${path.basename(file, ".csv")} ${m}: candidates ${ids.length}${ids.length ? ` (${ids.join(", ")})` : ""}`
      );
    }
  }
  console.log(`read by no run: ${readByNone.length} of ${everEdited.length} edited (-> ${OUT}/engine-reads.md)`);
  console.log(fails ? `${fails} FAILING` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
