// A window's overhang under the Static methods (S10's NRC options and the PH Method; Andy 2026-12-17), in the page
// (WebKit), against a served OB:
//   node test/witness/static-overhang.cjs [page URL, default http://localhost:8831/objectivepro.html]
// The cooling year takes the overhang's shade over S03's cooling days, from its geometry on the station's sun
// (CoolingNodes staticSummerOf), in place of F280 Annex A's design figure held all season. The field (S10 h_76)
// keeps Annex A's figure, which F280's peak gain reads.
//  1. no overhang: the summer slider is the user's, and the cooling gain follows it;
//  2. an overhang on the south window (W 2, H 1.5, D 0.6, 0.2 above the head): the field holds Annex A's %; the
//     cooling gain is shaded by the geometry's cooling-days %, which is below Annex A's; the slider shows it,
//     locked, its hover naming both figures;
//  3. F280's peak gain is the one Annex A's figure gives (it does not move with the method);
//  4. Mirror Geometry carries the overhang to the Reference, whose cooling year takes it by the same rule; the
//     Reference's own, deeper overhang then moves only the Reference;
//  5. the Monthly engine takes the same overhang month by month (as before), and Static again gives 2's figure;
//  6. refused by name, the cooling year Unavailable: no W, no cooling days;
//  7. a facing with no compass direction (Average): the slider is the user's again, as before;
//  8. D cleared: the slider is the user's again, and set by hand to the engine's % it gives the overhang's gain;
//  9. the house CSV carries the overhang into a fresh page: the same gain.
const path = require("path");
const { webkit } = require(path.join(__dirname, "../../node_modules/playwright"));

const URL_ = process.argv[2] || "http://localhost:8831/objectivepro.html";
let fails = 0;
const check = (ok, what) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};
const near = (a, b, tol = 1e-6) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

async function open(b) {
  const p = await (await b.newContext()).newPage();
  const errors = [];
  const warnings = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await p.addInitScript(() => localStorage.setItem("objective5DisclaimerSeen", "true"));
  await p.goto(URL_);
  await p.waitForFunction(
    () => window.TEUI?.FileHandler && window.TEUI?.StaticOverhang && window.TEUI?.Openings,
    null,
    {
      timeout: 60000
    }
  );
  await p.waitForTimeout(5000);
  return { p, errors, warnings };
}

// the south window: S10 row 76, S11 row 91
const read = (p) =>
  p.evaluate(() => {
    const SM = window.TEUI.StateManager;
    const CI = window.TEUI.ComputationIntegration;
    const slider = document.querySelector('input[type="range"][data-field-id="h_76"]');
    const lat = window.TEUI.F280Weather?.lookup(SM.getValue("d_19"), SM.getValue("h_19"))?.lat;
    const annexA = (pre) =>
      window.TEUI.Openings.overhangShading({
        facing: SM.getValue(`${pre}e_76`),
        lat,
        depth: parseFloat(SM.getValue(`${pre}ed_76`)),
        above: parseFloat(SM.getValue(`${pre}eh_76`)),
        windowHeight: parseFloat(SM.getValue(`${pre}dh_91`))
      });
    return {
      method: SM.getValue("d_80"),
      field: SM.getValue("h_76"),
      refField: SM.getValue("ref_h_76"),
      gain: SM.getValue("k_76"),
      refGain: SM.getValue("ref_k_76"),
      peak: CI?.getState?.()?.getValueForModel(CI.getOnScreenModelId(), "f280.peakSolarHeatGain"),
      annexA: annexA(""),
      slider: slider.value,
      shown: slider.closest("td").querySelector(".slider-value")?.textContent.trim(),
      locked: slider.disabled,
      title: slider.title
    };
  });

// wait until the south window's cooling gain has settled (the station's solar hours load once)
async function settle(p) {
  let last = null;
  for (let i = 0; i < 80; i++) {
    await p.waitForTimeout(500);
    const now = await read(p);
    if (
      last &&
      now.gain === last.gain &&
      now.title === last.title &&
      now.gain !== null &&
      now.gain !== undefined &&
      i > 6
    )
      return now;
    last = now;
  }
  return last;
}

(async () => {
  const b = await webkit.launch();
  const { p, errors, warnings } = await open(b);
  const set = async (k, v) => {
    await p.evaluate(([k, v]) => window.TEUI.StateManager.setValue(k, v, "user-modified"), [k, v]);
  };
  // an overhang box as a hand fills it: its value, then change (Section11's listener applies it)
  const box = async (id, v) => {
    await p.evaluate(
      ([id, v]) => {
        const input = document.querySelector(`.overhang-input[data-overhang="${id}"]`);
        input.value = v;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      },
      [id, String(v)]
    );
  };
  // the summer slider as a hand moves it: its value, then input and change (FieldManager commits on change)
  const slide = async (v) => {
    await p.evaluate((v) => {
      const s = document.querySelector('input[type="range"][data-field-id="h_76"]');
      s.value = v;
      s.dispatchEvent(new Event("input", { bubbles: true }));
      s.dispatchEvent(new Event("change", { bubbles: true }));
    }, String(v));
  };
  const engineSays = (pre = "") =>
    p.evaluate((pre) => {
      const SM = window.TEUI.StateManager;
      const get = (id) => SM.getValue(pre + id);
      return window.TEUI.StaticOverhang.summerOf("76", {
        "radiantGains.row76.overhangDepth": get("ed_76"),
        "radiantGains.row76.overhangAbove": get("eh_76"),
        "radiantGains.row76.orientation": get("e_76"),
        "transmissionLoss.windowSouth.width": get("dl_91"),
        "transmissionLoss.windowSouth.height": get("dh_91"),
        "climate.coolingDays": get("m_19"),
        "climate.station": window.TEUI.ClimateStation.stationFor(
          String(get("d_19") || "")
            .trim()
            .toUpperCase(),
          String(get("h_19") || "").trim()
        )
      });
    }, pre);
  const menu = (e) => p.evaluate((e) => document.querySelector(`#op-engine-menu [data-engine="${e}"]`).click(), e);

  // 1. no overhang: the slider is the user's
  await slide(0);
  const open0 = await settle(p);
  check(
    !/ISO/.test(open0.method) && !open0.locked && Number.isFinite(open0.gain) && open0.gain > 0,
    `Static (${open0.method}), no overhang: the summer slider is the user's; at 0 % the south glass's cooling gain is ${open0.gain?.toFixed?.(1)} kWh`
  );
  await slide(40);
  const at40 = await settle(p);
  check(at40.gain > 0 && at40.gain < open0.gain, `at 40 % by hand it is less (${at40.gain?.toFixed?.(1)})`);
  const peak40 = at40.peak;
  const ref0 = at40.refGain;

  // 2. the overhang
  await set("dl_91", "2");
  await set("dh_91", "1.5");
  await box("eh_76", 0.2);
  await box("ed_76", 0.6);
  const over = await settle(p);
  const own = await engineSays();
  check(
    near(parseFloat(over.field), over.annexA, 1e-3) && over.annexA > 50,
    `with the overhang the field holds F280 Annex A's figure (${over.field} %, Annex A ${over.annexA?.toFixed?.(2)} %)`
  );
  check(
    own && Number.isFinite(own.percent) && own.percent > 0 && own.percent < over.annexA,
    `the engine's cooling-days figure is its own, below Annex A's (${own?.percent?.toFixed?.(2)} %${own?.why ? ", " + own.why : ""})`
  );
  check(
    over.gain < open0.gain && over.gain > 0,
    `the cooling gain is shaded, not removed (${over.gain?.toFixed?.(3)} of ${open0.gain?.toFixed?.(3)} kWh unshaded)`
  );
  check(
    over.locked &&
      /station's sun/.test(over.title) &&
      /Annex A/.test(over.title) &&
      Math.abs(parseFloat(over.slider) - own.percent) <= 0.5,
    `the slider shows it, locked (${over.slider}; "${over.title.slice(0, 110)}…")`
  );

  // 3. F280's peak gain: Annex A's, as if the slider held it
  const peakOver = over.peak;
  check(
    Number.isFinite(peakOver) && Number.isFinite(peak40) && peakOver !== peak40,
    `F280's peak gain reads the field, Annex A's (${peak40?.toFixed?.(1)} W at 40 % by hand, ${peakOver?.toFixed?.(1)} W with the overhang)`
  );

  // 4. the Reference: Mirror Geometry carries the overhang's dimensions to it, and its cooling year takes them by
  // the same rule; its own, deeper overhang then moves only it
  const mirrored = await p.evaluate(() => window.TEUI.StateManager.getValue("ref_ed_76"));
  const refSame = await engineSays("ref_");
  check(
    String(mirrored) === "0.6" && near(refSame?.percent, own.percent, 1e-9) && over.refGain < ref0 && over.refGain > 0,
    `Mirror Geometry carries the overhang to the Reference (D ${mirrored}): its cooling gain is shaded by the same rule (${ref0?.toFixed?.(1)} → ${over.refGain?.toFixed?.(1)} kWh)`
  );
  await set("ref_eh_76", "0");
  await set("ref_ed_76", "1.2");
  const withRef = await settle(p);
  const refOwn = await engineSays("ref_");
  check(
    withRef.refGain < over.refGain && withRef.refGain > 0 && refOwn.percent > own.percent && withRef.gain === over.gain,
    `the Reference's own, deeper overhang shades its own glass more (${refOwn?.percent?.toFixed?.(2)} %, ${withRef.refGain?.toFixed?.(1)} kWh), the Target's gain as it was`
  );

  // 5. the Monthly engine, and back
  await menu("Monthly");
  const monthly = await settle(p);
  check(
    /ISO 52016-1/.test(monthly.method) &&
      monthly.locked &&
      /month by month/.test(monthly.title) &&
      Number.isFinite(monthly.gain),
    `Monthly takes the same overhang month by month (gain ${monthly.gain?.toFixed?.(1)}; "${monthly.title.slice(0, 60)}…")`
  );
  await menu("Static");
  const back = await settle(p);
  check(
    near(back.gain, over.gain, 1e-9) && /station's sun/.test(back.title),
    `Static again: the same gain (${back.gain?.toFixed?.(3)}), the same slider (${back.slider})`
  );
  check(
    near(back.peak, peakOver, 1e-9),
    `F280's peak gain did not move with the method (${back.peak?.toFixed?.(1)} W)`
  );

  // 6. refusals, by name
  const refusedWith = async (key, value, restore, pattern, what) => {
    warnings.length = 0;
    await set(key, value);
    const r = await settle(p);
    const named = warnings.find((w) => pattern.test(w));
    check(
      r.gain === "Unavailable" && !!named,
      `${what}: the cooling gain is ${r.gain}, named (${(named || "no warning").slice(0, 150)})`
    );
    await set(key, restore);
    const again = await settle(p);
    check(near(again.gain, over.gain, 1e-9), `restored, the gain returns (${again.gain?.toFixed?.(3)})`);
  };
  await refusedWith("dl_91", "", "2", /S10 row 76's overhang: .*W and H/, "no W on the glass");
  await refusedWith("m_19", "0", "120", /S10 row 76's overhang: .*cooling days \(m_19\)/, "no cooling days");

  // 7. a facing with no compass direction: the slider is the user's
  await set("e_76", "Average");
  const average = await settle(p);
  check(
    Number.isFinite(average.gain) && !average.locked,
    `facing Average (no figure from Annex A or the geometry): the slider is the user's (gain ${average.gain?.toFixed?.(1)})`
  );
  await set("e_76", "South");
  await settle(p);

  // 8. D cleared
  await box("ed_76", "");
  await slide(40);
  const cleared = await settle(p);
  check(
    !cleared.locked && cleared.title === "" && near(cleared.gain, at40.gain, 1e-9) && cleared.slider === "40",
    `D cleared: the slider is the user's again (40 %, gain ${cleared.gain?.toFixed?.(1)})`
  );
  await set("h_76", String(own.percent));
  const byHand = await settle(p);
  check(
    near(byHand.gain, over.gain, 1e-9),
    `the slider set by hand to the engine's ${own.percent.toFixed(2)} % gives the overhang's gain (${byHand.gain?.toFixed?.(3)})`
  );
  await box("ed_76", 0.6);
  const again = await settle(p);
  check(near(again.gain, over.gain, 1e-9), `D again: the overhang's gain (${again.gain?.toFixed?.(3)})`);

  // 9. the CSV
  const csv = await p.evaluate(async () => {
    let blob;
    URL.createObjectURL = (x) => ((blob = x), "blob:x");
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
    window.TEUI.FileHandler.exportToCSV();
    return await blob.text();
  });
  const two = await open(b);
  await two.p.evaluate((t) => window.TEUI.FileHandler.processImportedCSV(t), csv);
  const carried = await settle(two.p);
  check(
    near(carried.gain, over.gain, 1e-9) && near(carried.refGain, withRef.refGain, 1e-9) && carried.locked,
    `the CSV carries both overhangs into a fresh page: the same gains (${carried.gain?.toFixed?.(3)}, Reference ${carried.refGain?.toFixed?.(3)})`
  );

  check(errors.length === 0 && two.errors.length === 0, `no page errors (${[...errors, ...two.errors].join("; ")})`);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
