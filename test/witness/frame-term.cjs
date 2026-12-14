#!/usr/bin/env node
// The frame term (CoolingISO52016.solarFactor; Andy 2026-12-13, "frame from the Opening Builder product"), node, no page:
//   - a typed row: S10's SHGC x F_w x (1 - dirt), as before;
//   - a door: no F_w;
//   - a product: g_glass x F_w x (1 - dirt) on Ag/Aw, plus the frame as an opaque face, alpha x Uf x R_se on the rest,
//     alpha the product's own frame absorptance, never S10's d_82;
//   - dirt stops the glass's sun, not the frame's;
//   - SOL_OUT (the sun that leaves by the glass again, the review of #258) takes its share of the glass's sun only:
//     none of a door's, none of a frame's; an out outside [0, 1) is refused;
//   - a product without g, Ag/Aw, Uf or frame absorptance is refused by name;
//   - the 140 aluminium slider (Ag 1.0183, Aw 1.3935, g 0.857, Uf 5.51) lands within 0.01 of its stated 0.67.
//
//   node test/witness/frame-term.cjs
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ctx = { window: { TEUI: {} } };
ctx.globalThis = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../../src/core/CoolingISO52016.js"), "utf8"), ctx);
const ISO = ctx.window.TEUI.CoolingISO52016;

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
  if (!ok) failed++;
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const b = { aSol: 0.6, fw: ISO.F_W };
const RSE = 1 / (20 + 4.14);

check(near(ISO.solarFactor({ shgc: 0.5 }, b, 0.9, 0), 0.45), "typed: SHGC 0.5 x F_w 0.9 = 0.45");
check(near(ISO.solarFactor({ shgc: 0.5, dirt: 10 }, b, 0.9, 0), 0.405), "typed, 10 % dirt: 0.405");
check(near(ISO.solarFactor({ shgc: 0.3, door: true }, b, 0.9, 0), 0.3), "a door: no F_w");

const alu = { g: 0.857, share: 1.0183044 / 1.3935456, uf: 5.51, alpha: 0.6 };
const want = 0.857 * alu.share * 0.9 + 0.6 * 5.51 * (1 - alu.share) * RSE; // alpha 0.6
const got = ISO.solarFactor({ key: "glazing76", shgc: 0.67, product: alu }, b, 0.9, 0);
check(near(got, want), `product: g x Ag/Aw x F_w + alpha x Uf x (1 - Ag/Aw) x R_se = ${got.toFixed(4)}`);
check(Math.abs(got - 0.67 * 0.9) < 0.01, `the 140 aluminium slider's product factor ${got.toFixed(4)} is within 0.01 of its stated 0.67 x F_w (${(0.67 * 0.9).toFixed(4)})`);
const dirty = ISO.solarFactor({ key: "g", shgc: 0.67, dirt: 10, product: alu }, b, 0.9, 0);
check(near(dirty, 0.857 * alu.share * 0.9 * 0.9 + 0.6 * 5.51 * (1 - alu.share) * RSE), "dirt stops the glass's sun, not the frame's");
check(
  near(ISO.solarFactor({ key: "g", product: alu }, { aSol: 0.2 }, 0.9, 0), ISO.solarFactor({ key: "g", product: alu }, { aSol: 0.9 }, 0.9, 0)),
  "the frame keeps its own absorptance whatever S10's d_82 (ASHRAE 140 L202A: frames remain at 0.6)"
);
const OUT = ISO.SOL_OUT;
check(near(ISO.solarFactor({ shgc: 0.5 }, b, 0.9, OUT), 0.45 * (1 - OUT)), `typed: SOL_OUT takes ${OUT} of the glass's sun`);
check(near(ISO.solarFactor({ shgc: 0.3, door: true }, b, 0.9, OUT), 0.3), "a door: no sun out");
check(
  near(ISO.solarFactor({ key: "g", product: alu }, b, 0.9, OUT), 0.857 * alu.share * 0.9 * (1 - OUT) + 0.6 * 5.51 * (1 - alu.share) * RSE),
  "a product: SOL_OUT on its glass, not its frame"
);
for (const out of [undefined, -0.1, 1]) {
  let msg = "";
  try {
    ISO.solarFactor({ shgc: 0.5 }, b, 0.9, out);
  } catch (e) {
    msg = e.message;
  }
  check(/out/.test(msg), `an out of ${out} is refused: ${msg}`);
}
for (const [bad, what] of [[{ ...alu, g: 0 }, "g 0"], [{ ...alu, share: 0 }, "Ag/Aw 0"], [{ ...alu, uf: undefined }, "no Uf"], [{ ...alu, alpha: null }, "no frame absorptance"]]) {
  let msg = "";
  try {
    ISO.solarFactor({ key: "glazing76", product: bad }, b, 0.9, 0);
  } catch (e) {
    msg = e.message;
  }
  check(/glazing76's product needs/.test(msg), `refused by name: ${what}`);
}

console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exit(failed ? 1 : 0);
