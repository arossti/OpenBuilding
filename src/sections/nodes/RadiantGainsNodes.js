/**
 * RadiantGainsNodes.js - Solar/Radiant Gains (Section 10)
 *
 * Calculates solar heat gains through glazing:
 * - Gain factors by orientation and climate zone
 * - Heating season gains (rows 73-78, subtotal 79)
 * - Cooling season gains (rows 73-78, subtotal 79)
 * - Utilization factors (rows 80-82)
 */
(function () {
  "use strict";

  window.TEUI = window.TEUI || {};
  window.TEUI.ComputationNodes = window.TEUI.ComputationNodes || {};

  // Gain factor lookup tables by orientation
  const GAIN_FACTORS = {
    northern: { // Climate zone > 6
      "North": 0.19, "NorthEast": 0.89, "East": 2.09, "SouthEast": 6.01,
      "South": 24.76, "SouthWest": 82.25, "West": 64.37, "NorthWest": 18.14,
      "Average": 24.84, "Skylight": 25.0
    },
    southern: { // Climate zone <= 6
      "North": 1.31, "NorthEast": 34.69, "East": 76.94, "SouthEast": 86.59,
      "South": 70.74, "SouthWest": 60.4, "West": 25.86, "NorthWest": 2.88,
      "Average": 50.0, "Skylight": 75.0
    }
  };

  function parseNum(value, defaultVal = 0) {
    if (value === null || value === undefined || value === "N/A") return defaultVal;
    if (value === "Unavailable") return defaultVal;
    const num = parseFloat(String(value).replace(/,/g, ""));
    return isNaN(num) ? defaultVal : num;
  }

  function isUnavailable(value) {
    return value === "Unavailable" || value === "N/A";
  }

  function getGainFactor(orientation, climateZone) {
    // an opening in a wall to an attached garage sees no sun (Openings.js GARAGE; NBC 2020 9.36.5.10.(4))
    if (orientation === "Garage") return 0;
    const factors = climateZone > 6 ? GAIN_FACTORS.northern : GAIN_FACTORS.southern;
    return factors[orientation] || factors["Average"];
  }

  function register(graph) {
    // ========================================================================
    // INPUTS - Glazing properties by orientation (rows 73-78)
    // ========================================================================
    // Every opening row (Openings.js: doors G.7.0, G.7.2-G.7.4, windows G.8.1-G.8.12). The first six keep
    // their labels and default orientations; a row after them starts North (a window) or Average (a door).
    const FIRST = { 73: "Average/Doors", 74: "North", 75: "East", 76: "South", 77: "West", 78: "Skylight" };
    const rows = window.TEUI.Openings.ALL.map(o => ({
      row: o.s10,
      label: FIRST[o.s10] || window.TEUI.Openings.s10RowId(o),
      orientation: FIRST[o.s10] || (o.kind === "door" ? "Average" : "North")
    }));

    const inputs = [];

    // Register inputs for each glazing row
    rows.forEach(({ row, label, orientation }) => {
      inputs.push(
        { id: `radiantGains.row${row}.area`, legacyId: `d_${row}`, section: "S10", classification: "C", label: `${label} Area (m²)`, defaultValue: 0 },
        { id: `radiantGains.row${row}.orientation`, legacyId: `e_${row}`, section: "S10", classification: "C", label: `${label} Orientation`, defaultValue: orientation },
        { id: `radiantGains.row${row}.shgc`, legacyId: `f_${row}`, section: "S10", classification: "C", label: `${label} SHGC`, defaultValue: 0.35 },
        { id: `radiantGains.row${row}.winterShading`, legacyId: `g_${row}`, section: "S10", classification: "C", label: `${label} Winter Shading (%)`, defaultValue: 0 },
        { id: `radiantGains.row${row}.summerShading`, legacyId: `h_${row}`, section: "S10", classification: "C", label: `${label} Summer Shading (%)`, defaultValue: 0 },
        // the share of the sun the glass's dirt stops, on every path (Andy 2026-12-11); 0 % moves nothing
        { id: `radiantGains.row${row}.dirt`, legacyId: `dt_${row}`, section: "S10", classification: "C", label: `${label} Dirt (%)`, defaultValue: 0 }
      );
    });
    // The opaque outer faces' solar absorptance (S10 d_82, Andy 2026-12-13): one value for the building's walls,
    // roofs and gables (a door's sun is its own SHGC row). ISO 52016-1's default 0.6, the value every model had
    // before, so a model that never sets it moves nothing. Read by the cooling and the ISO / hourly balances.
    inputs.push({ id: "radiantGains.opaqueAbsorptance", legacyId: "d_82", section: "S10", classification: "C", label: "Opaque Solar Absorptance", defaultValue: 0.6 });
    // A window's overhang (Andy 2026-11-24, F280 Annex A): H above its head and D projected, in m. They
    // set its summer shading in S10 (Section11.applyOverhang); F280's peak gain reads them too.
    window.TEUI.Openings.ALL.filter(o => o.kind !== "door").forEach(o => {
      const label = FIRST[o.s10] || window.TEUI.Openings.s10RowId(o);
      inputs.push(
        { id: `radiantGains.row${o.s10}.overhangAbove`, legacyId: `eh_${o.s10}`, section: "S10", classification: "C", label: `${label} Overhang above the head (m)`, defaultValue: 0 },
        { id: `radiantGains.row${o.s10}.overhangDepth`, legacyId: `ed_${o.s10}`, section: "S10", classification: "C", label: `${label} Overhang depth (m)`, defaultValue: 0 },
        // its fins, one each side of the glass, alike (Andy 2026-12-14: "lateral fin definitions"): G the gap from the
        // jamb, D the depth from the wall face, in m; each runs from the sill to the overhang (to the head without one).
        // Read on the ISO 52016-1 paths only (WindowShading.js): F280 Annex A has no fins.
        { id: `radiantGains.row${o.s10}.finGap`, legacyId: `fg_${o.s10}`, section: "S10", classification: "C", label: `${label} Fin gap from the jamb (m)`, defaultValue: 0 },
        { id: `radiantGains.row${o.s10}.finDepth`, legacyId: `fd_${o.s10}`, section: "S10", classification: "C", label: `${label} Fin depth (m)`, defaultValue: 0 }
      );
    });

    // Utilization method input
    inputs.push(
      { id: "radiantGains.utilizationMethod", legacyId: "d_80", section: "S10", classification: "C", label: "Gains Utilization Method", defaultValue: "NRC 40%" },
      // S10 G.3.1 Venting (O4-VENTING V7, §3.1, Andy 2026-12-11; built 2026-12-14): the occupant who opens the
      // windows above S03's cooling set point (h_24, V5), the surplus lost, not stored. Read by the hourly method
      // only (heating.hourly). "On", the default: real buildings, tested by the bills. "Off": ASHRAE 140's test
      // building, which has no window opening (§12.2.1.7), entered as its equivalent input (§5.2.1.5).
      { id: "radiantGains.hourly.venting", legacyId: "d_80b", section: "S10", classification: "C", label: "Venting", defaultValue: "On", validate: (v) => ["On", "Off"].includes(v) }
    );

    // i_71 (internal.heatingGains) now computed in InternalGainsNodes

    graph.registerInputs(inputs);

    // ========================================================================
    // GAIN FACTOR CALCULATIONS (m_73 to m_78)
    // ========================================================================
    rows.forEach(({ row, label }) => {
      graph.registerNode({
        id: `radiantGains.row${row}.gainFactor`,
        legacyId: `m_${row}`,
        section: "S10",
        classification: "C",
        dependencies: [`radiantGains.row${row}.orientation`, "climate.zone"],
        label: `${label} Gain Factor`,
        compute: (inputs) => {
          const climateZone = inputs["climate.zone"];
          if (isUnavailable(climateZone)) return "Unavailable";

          const orientation = inputs[`radiantGains.row${row}.orientation`] || "Average";
          return getGainFactor(orientation, parseNum(climateZone, 6));
        }
      });
    });

    // ========================================================================
    // HEATING GAINS (i_73 to i_78)
    // ========================================================================
    rows.forEach(({ row, label }) => {
      graph.registerNode({
        id: `radiantGains.row${row}.heatingGain`,
        legacyId: `i_${row}`,
        section: "S10",
        classification: "C",
        dependencies: [
          `radiantGains.row${row}.area`,
          `radiantGains.row${row}.gainFactor`,
          `radiantGains.row${row}.shgc`,
          `radiantGains.row${row}.winterShading`,
          `radiantGains.row${row}.dirt`,
          ...window.TEUI.HeatingRows.DEPS
        ],
        label: `${label} Heating Gain (kWh/yr)`,
        compute: (inputs) => {
          // Monthly and Hourly engines: the sun through this row over the months that need heat, as the engine
          // counts it (HeatingRows, CoolingNodes.js; O5-SANKEY T2). Static: S10's gain factors, below.
          const engine = window.TEUI.HeatingRows.read(inputs, (r) => r.gain[`glazing${row}`]);
          if (engine !== undefined) return engine;
          const area = parseNum(inputs[`radiantGains.row${row}.area`]);
          const gainFactor = parseNum(inputs[`radiantGains.row${row}.gainFactor`]);
          const shgc = parseNum(inputs[`radiantGains.row${row}.shgc`], 0.35);
          const winterShading = parseNum(inputs[`radiantGains.row${row}.winterShading`]) / 100;
          const dirt = parseNum(inputs[`radiantGains.row${row}.dirt`]) / 100;

          const shgcNormalized = shgc / 0.5;
          return area * gainFactor * shgcNormalized * (1 - winterShading) * (1 - dirt);
        }
      });
    });

    // ========================================================================
    // COOLING GAINS (k_73 to k_78): each glazing row's share of the
    // unmitigated ISO 52016-1 monthly need (cooling.iso52016, CoolingNodes.js)
    // - area x SHGC x (1 - summer shading) x the station's monthly irradiation
    // on the row's orientation, in the months with a need. The heating side
    // keeps the gain factors above under Static (NRC, ruled 2026-10-30); under Monthly and Hourly it is the
    // engine's own (HeatingRows, above).
    // ========================================================================
    rows.forEach(({ row, label }) => {
      graph.registerNode({
        id: `radiantGains.row${row}.coolingGain`,
        legacyId: `k_${row}`,
        section: "S10",
        classification: "C",
        dependencies: ["cooling.iso52016", "cooling.hourly", "radiantGains.utilizationMethod"],
        label: `${label} Cooling Gain (kWh/yr)`,
        compute: (inputs) => window.TEUI.CoolingYear.of(inputs)?.rows?.[`glazing${row}`] ?? 0
      });
    });

    // ========================================================================
    // SUBTOTALS (row 79)
    // ========================================================================
    graph.registerNode({
      id: "radiantGains.subtotal.heatingGain",
      legacyId: "i_79",
      section: "S10",
      classification: "C",
      dependencies: rows.map(r => `radiantGains.row${r.row}.heatingGain`),
      label: "Total Solar Heating Gain (kWh/yr)",
      compute: (inputs) => {
        return rows.reduce((sum, r) => {
          return sum + parseNum(inputs[`radiantGains.row${r.row}.heatingGain`]);
        }, 0);
      }
    });

    graph.registerNode({
      id: "radiantGains.subtotal.coolingGain",
      legacyId: "k_79",
      section: "S10",
      classification: "C",
      dependencies: rows.map(r => `radiantGains.row${r.row}.coolingGain`),
      label: "Total Solar Cooling Gain (kWh/yr)",
      compute: (inputs) => {
        return rows.reduce((sum, r) => {
          return sum + parseNum(inputs[`radiantGains.row${r.row}.coolingGain`]);
        }, 0);
      }
    });

    // ========================================================================
    // PERCENTAGES (j_73-j_78, l_73-l_78)
    // ========================================================================
    rows.forEach(({ row, label }) => {
      graph.registerNode({
        id: `radiantGains.row${row}.heatingPercent`,
        legacyId: `j_${row}`,
        section: "S10",
        classification: "C",
        dependencies: [`radiantGains.row${row}.heatingGain`, "radiantGains.subtotal.heatingGain"],
        label: `${label} Heating Gain %`,
        compute: (inputs) => {
          const gain = parseNum(inputs[`radiantGains.row${row}.heatingGain`]);
          const total = parseNum(inputs["radiantGains.subtotal.heatingGain"]);
          return total > 0 ? gain / total : 0;
        }
      });

      graph.registerNode({
        id: `radiantGains.row${row}.coolingPercent`,
        legacyId: `l_${row}`,
        section: "S10",
        classification: "C",
        dependencies: [`radiantGains.row${row}.coolingGain`, "radiantGains.subtotal.coolingGain"],
        label: `${label} Cooling Gain %`,
        compute: (inputs) => {
          const gain = parseNum(inputs[`radiantGains.row${row}.coolingGain`]);
          const total = parseNum(inputs["radiantGains.subtotal.coolingGain"]);
          return total > 0 ? gain / total : 0;
        }
      });
    });

    // j_79: Heating gains indicator (1 if total > 0, else 0)
    graph.registerNode({
      id: "radiantGains.subtotal.heatingIndicator",
      legacyId: "j_79",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.subtotal.heatingGain"],
      label: "Heating Gains Indicator",
      compute: (inputs) => {
        const total = parseNum(inputs["radiantGains.subtotal.heatingGain"]);
        return total > 0 ? 1 : 0;
      }
    });

    // l_79: Cooling gains indicator (1 if total > 0, else 0)
    graph.registerNode({
      id: "radiantGains.subtotal.coolingIndicator",
      legacyId: "l_79",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.subtotal.coolingGain"],
      label: "Cooling Gains Indicator",
      compute: (inputs) => {
        const total = parseNum(inputs["radiantGains.subtotal.coolingGain"]);
        return total > 0 ? 1 : 0;
      }
    });

    // ========================================================================
    // UTILIZATION FACTORS (rows 80-82)
    // ========================================================================

    // Total gains (solar + internal)
    graph.registerNode({
      id: "radiantGains.totalGains",
      legacyId: "e_80",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.subtotal.heatingGain", "internal.heatingGains", "radiantGains.opaque.heatingGain"],
      label: "Total Gains (Solar + Internal)",
      compute: (inputs) => {
        // i_71 is Unavailable where S09's lighting has no latitude to place it (S09-SCHEDULES §4.3): pass it on
        if (inputs["internal.heatingGains"] === "Unavailable") return "Unavailable";
        if (inputs["radiantGains.opaque.heatingGain"] === "Unavailable") return "Unavailable";
        const solarGains = parseNum(inputs["radiantGains.subtotal.heatingGain"]);
        const internalGains = parseNum(inputs["internal.heatingGains"]);
        // i_82b: the sun on the opaque faces less the sky, under the Monthly engine; 0 under the others
        return solarGains + internalGains + parseNum(inputs["radiantGains.opaque.heatingGain"]);
      }
    });

    // i_82b, G.6: the sun on the opaque envelope less its radiation to the sky (O5-SANKEY T2, Andy 2026-12-17).
    // The Monthly engine counts it among the gains (CoolingISO52016.monthGains: the absorptance d_82 x R_se x U x A
    // x the irradiation on each opaque face, less the sky term), so the gains rows sum to the engine's gains only
    // with it. It is below zero where the sky takes more than the sun gives over the heating months. 0 under
    // Static (never in the degree-day method: small in a heating climate) and under Hourly (the hourly year
    // carries the opaque sun and the sky inside its losses).
    graph.registerNode({
      id: "radiantGains.opaque.heatingGain",
      legacyId: "i_82b",
      section: "S10",
      classification: "C",
      dependencies: window.TEUI.HeatingRows.DEPS,
      label: "Opaque Envelope, Sun less Sky (kWh/yr)",
      compute: (inputs) => window.TEUI.HeatingRows.read(inputs, (r) => r.opaque) ?? 0
    });

    // Utilization factor
    // For PH Method, calculates PHPP utilization factor using gamma formula.
    // For "ISO 52016-1" (O4-140 tranche D; selectable, not the default, Q18): the year's effective η_H,gn from the
    // monthly balance (heating.iso52016's utilisation, the usable share of the heating months' gains). TED then
    // reads the monthly balance itself (EnergyNodes). Since O5-SANKEY T2 e_80 is that balance's gains too (the
    // rows follow the engine), so i_80 = e_80 x g_80 holds under these methods as under Static.
    // "ISO 52016-1 Hourly" (O4-VENTING Phase 5): the same, from the hourly year (heating.hourly): the hourly
    // balance has no utilisation factor (the gains enter each hour; the mass stores them or the zone floats),
    // so the nGains is its result, not an input.
    graph.registerNode({
      id: "radiantGains.utilizationFactor",
      legacyId: "g_80",
      section: "S10",
      classification: "C",
      dependencies: [
        "heating.iso52016",
        "heating.hourly",
        "radiantGains.utilizationMethod",
        "radiantGains.totalGains",
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "airTightness.heatLoss",
        "ventilation.netHeatLoss",
        "transmissionLoss.components.subtotalHeatLoss"
      ],
      label: "Gains Utilization Factor",
      compute: (inputs) => {
        const method = inputs["radiantGains.utilizationMethod"] || "NRC 40%";

        if (method === "ISO 52016-1" || method === "ISO 52016-1 Hourly") {
          const h = inputs[method === "ISO 52016-1" ? "heating.iso52016" : "heating.hourly"];
          // null while the station or its solar hours load: Unavailable until they arrive, never a default
          if (h === "Unavailable" || h == null) return "Unavailable";
          return +h.utilisation.toFixed(4);
        }

        // Fixed NRC methods
        switch (method) {
          case "NRC 0%": return 0;
          case "NRC 40%": return 0.4;
          case "NRC 50%": return 0.5;
          case "NRC 60%": return 0.6;
          case "NRC 80%": return 0.8;
          case "NRC 100%": return 1.0;
          case "Passive House": return 1.0;
        }

        // PH Method: Calculate PHPP utilization factor
        if (method === "PH Method") {
          const totalGains = parseNum(inputs["radiantGains.totalGains"], 0);
          const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"], 0);
          const i103 = parseNum(inputs["airTightness.heatLoss"], 0);
          const m121 = parseNum(inputs["ventilation.netHeatLoss"], 0);
          const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"], 0);

          const numerator = totalGains;
          const denominator = i97 + i103 + m121 + i98;

          if (denominator > 0) {
            const gamma = numerator / denominator;
            if (Math.abs(gamma - 1) < 1e-9) {
              return 5 / 6; // ~0.833
            }
            const a = 5;
            const gamma_a = Math.pow(gamma, a);
            const gamma_a_plus_1 = Math.pow(gamma, a + 1);
            const factor = (1 - gamma_a) / (1 - gamma_a_plus_1);
            return Math.max(0, Math.min(1, factor));
          }
          return numerator > 0 ? 1 : 0;
        }

        // Default fallback
        return 0.4;
      }
    });

    // Usable gains. Under the ISO 52016-1 methods (monthly or hourly), the balance's own usable gains (the review of
    // #254): its g_80 is the usable share of ITS heating months' gains. e_80 was then S10's degree-day gains, not
    // the balance's; since O5-SANKEY T2 it is the balance's gains, and i_82 = e_80 - i_80 its unusable gains.
    graph.registerNode({
      id: "radiantGains.usableGains",
      legacyId: "i_80",
      section: "S10",
      classification: "C",
      dependencies: [
        "radiantGains.totalGains",
        "radiantGains.utilizationFactor",
        "radiantGains.utilizationMethod",
        "heating.iso52016",
        "heating.hourly"
      ],
      label: "Usable Gains (kWh/yr)",
      compute: (inputs) => {
        const method = inputs["radiantGains.utilizationMethod"] || "NRC 40%";
        if (method === "ISO 52016-1" || method === "ISO 52016-1 Hourly") {
          const h = inputs[method === "ISO 52016-1" ? "heating.iso52016" : "heating.hourly"];
          if (h === "Unavailable" || h == null) return "Unavailable";
          return +h.usable.toFixed(4);
        }
        const f = inputs["radiantGains.utilizationFactor"];
        if (f === "Unavailable" || inputs["radiantGains.totalGains"] === "Unavailable") return "Unavailable";
        const totalGains = parseNum(inputs["radiantGains.totalGains"]);
        const utilizationFactor = parseNum(inputs["radiantGains.utilizationFactor"], 0.4);
        return totalGains * utilizationFactor;
      }
    });

    // PHPP method usable gains (row 81 - always calculated as reference)
    // Uses PHPP utilization factor formula: (1 - γ^a) / (1 - γ^(a+1)) where a=5
    graph.registerNode({
      id: "radiantGains.phppUsableGains",
      legacyId: "i_81",
      section: "S10",
      classification: "C",
      dependencies: [
        "radiantGains.totalGains",
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "airTightness.heatLoss",
        "ventilation.netHeatLoss",
        "transmissionLoss.components.subtotalHeatLoss"
      ],
      label: "PHPP Usable Gains (kWh/yr)",
      compute: (inputs) => {
        const totalGains = parseNum(inputs["radiantGains.totalGains"]);
        const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"]);
        const i103 = parseNum(inputs["airTightness.heatLoss"]);
        const m121 = parseNum(inputs["ventilation.netHeatLoss"]);
        const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"]);

        const denominator = i97 + i103 + m121 + i98;

        let phUtilizationFactor = 0.9;
        if (denominator > 0) {
          const gamma = totalGains / denominator;
          if (Math.abs(gamma - 1) < 1e-9) {
            phUtilizationFactor = 5 / 6;
          } else {
            const a = 5;
            const gamma_a = Math.pow(gamma, a);
            const gamma_a_plus_1 = Math.pow(gamma, a + 1);
            phUtilizationFactor = (1 - gamma_a) / (1 - gamma_a_plus_1);
            phUtilizationFactor = Math.max(0, Math.min(1, phUtilizationFactor));
          }
        } else {
          phUtilizationFactor = totalGains > 0 ? 1 : 0;
        }

        return totalGains * phUtilizationFactor;
      }
    });

    // Usable gains per area (internal calculation, no legacy equivalent)
    graph.registerNode({
      id: "radiantGains.usableGainsPerArea",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.usableGains", "building.conditionedFloorArea"],
      label: "Usable Gains Intensity (kWh/m²/yr)",
      compute: (inputs) => {
        const usableGains = parseNum(inputs["radiantGains.usableGains"]);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? usableGains / area : 0;
      }
    });

    // ========================================================================
    // PHPP REFERENCE ROW (row 81) + UNUSABLE GAINS (row 82)
    // ========================================================================

    // e_81: PHPP reference total gains (echo of e_80)
    graph.registerNode({
      id: "radiantGains.phppTotalGains",
      legacyId: "e_81",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.totalGains"],
      label: "PHPP Total Gains (kWh/yr)",
      compute: (inputs) => parseNum(inputs["radiantGains.totalGains"]),
    });

    // g_81: PHPP utilization factor (always PH Method gamma formula)
    graph.registerNode({
      id: "radiantGains.phppUtilizationFactor",
      legacyId: "g_81",
      section: "S10",
      classification: "C",
      dependencies: [
        "radiantGains.totalGains",
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "airTightness.heatLoss",
        "ventilation.netHeatLoss",
        "transmissionLoss.components.subtotalHeatLoss"
      ],
      label: "PHPP Utilization Factor",
      compute: (inputs) => {
        const totalGains = parseNum(inputs["radiantGains.totalGains"]);
        const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"]);
        const i103 = parseNum(inputs["airTightness.heatLoss"]);
        const m121 = parseNum(inputs["ventilation.netHeatLoss"]);
        const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"]);

        const denominator = i97 + i103 + m121 + i98;
        if (denominator > 0) {
          const gamma = totalGains / denominator;
          if (Math.abs(gamma - 1) < 1e-9) return 5 / 6;
          const a = 5;
          const gamma_a = Math.pow(gamma, a);
          const gamma_a_plus_1 = Math.pow(gamma, a + 1);
          return Math.max(0, Math.min(1, (1 - gamma_a) / (1 - gamma_a_plus_1)));
        }
        return totalGains > 0 ? 1 : 0;
      },
    });

    // i_82: Unusable gains = total - usable
    graph.registerNode({
      id: "radiantGains.unusableGains",
      legacyId: "i_82",
      section: "S10",
      classification: "C",
      dependencies: ["radiantGains.totalGains", "radiantGains.usableGains"],
      label: "Unusable Gains (kWh/yr)",
      compute: (inputs) => {
        const total = parseNum(inputs["radiantGains.totalGains"]);
        const usable = parseNum(inputs["radiantGains.usableGains"]);
        return total - usable;
      },
    });

    console.log("[RadiantGainsNodes] Registered", inputs.length, "inputs");
  }

  window.TEUI.ComputationNodes.RadiantGains = { register, GAIN_FACTORS };
  console.log("[RadiantGainsNodes] Module loaded");
})();
