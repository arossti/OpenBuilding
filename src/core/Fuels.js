/**
 * Fuels.js - the fuels' energy content, one value each, read by every node that converts a fuel's volume to energy.
 *
 * Natural gas, ONE value for every row that converts m³ to kWh (S04's Actual and Target gas rows f_28 / j_28, S07's
 * and S13's gas volumes e_51 / h_115, the fuel tables, S06's green gas i_45):
 *
 *   36.425 kBtu/m³ × 0.29307107 kWh/kBtu = 10.6751 kWh/m³ (38.43 MJ/m³)
 *
 * DECISION (Andy 2026-12-16, OB #293): _"yes switch gas to StatCan's value, be sure comments show the decision"_.
 * The figure is ENERGY STAR Portfolio Manager's for Canadian properties (Technical Reference "Thermal Energy
 * Conversions", August 2015, Figure 3: natural gas, cubic meters × 36.425 = kBtu), which cites Statistics Canada's
 * Report on Energy Supply and Demand, Text Table 1.1 (2009). It is the value Canadian benchmarking uses (NRCan runs
 * Portfolio Manager in Canada); NRCan's Energy Fact Book 2023-2024 (Annex 1, typical values: 1,000 m³ = 38.3 GJ,
 * 10.639 kWh/m³) agrees within 0.4 %.
 *
 * Replaced, with the history:
 *   - 0.0373 GJ/m³ × 277.7778 = 10.3611 kWh/m³: the workbook's S04 row (=D28*0.0373*277.7778), the Canada Energy
 *     Regulator's conversion table ("based on 1000 Btu/cf", a US convention about 3 % under the Canadian statistics).
 *     Made the single source by OB #292 (Andy: "The Actual row value should be a single source of truth").
 *   - 10.36 (S13 h_115) and 10.3321 (the fuel tables and S06's green gas: Bullfrog Energy's figure, Andy 2026-12-16:
 *     "the green gas value came from Bullfrog Energy afaik"), retired by OB #292.
 *
 * The gas emission factor (S04 l_28, g/m³) is per volume: this value moves the gas energy, not the bills' carbon.
 */
(function () {
  "use strict";
  window.TEUI = window.TEUI || {};
  const GAS_KBTU_PER_M3 = 36.425; // Portfolio Manager, Canadian property (Statistics Canada), Andy 2026-12-16
  const KWH_PER_KBTU = 0.29307107; // 1 Btu = 1,055.05585 J
  window.TEUI.Fuels = Object.freeze({
    GAS_KBTU_PER_M3,
    GAS_KWH_PER_M3: GAS_KBTU_PER_M3 * KWH_PER_KBTU,
  });
})();
