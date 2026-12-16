/**
 * Fuels.js - the fuels' energy content, one value each, read by every node that converts a fuel's volume to energy.
 *
 * Natural gas: S04's Actual row is the single source (Andy 2026-12-16: "The Actual row value should be a single
 * source of truth"): 0.0373 GJ/m³ × 277.7778 kWh/GJ = 10.3611 kWh/m³, the workbook's =D28*0.0373*277.7778, the
 * Canada Energy Regulator's conversion table ("1.0 m³ natural gas = 0.0373 GJ, based on 1000 Btu/cf"). Before, S13's
 * gas consumption (h_115) took 10.36, the fuel tables and S06's green gas 10.3321 (Bullfrog Energy's figure, Andy
 * 2026-12-16: "the green gas value came from Bullfrog Energy afaik").
 */
(function () {
  "use strict";
  window.TEUI = window.TEUI || {};
  const GAS_GJ_PER_M3 = 0.0373;
  const KWH_PER_GJ = 277.7778;
  window.TEUI.Fuels = Object.freeze({
    GAS_GJ_PER_M3,
    GAS_KWH_PER_M3: GAS_GJ_PER_M3 * KWH_PER_GJ,
  });
})();
