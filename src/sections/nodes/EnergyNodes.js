/**
 * EnergyNodes.js - Energy Results Calculation Nodes (TEDI/TEUI)
 *
 * Part of the Multi-Model Architecture refactoring (Phase 2, Task 2.5)
 * See: docs/REFACTORING_PLAN.md
 *
 * This module expresses Section 04/14/15 energy result calculations.
 * Key metrics:
 * - TED (Total Energy Demand for Heating) - d_127
 * - TEDI (Thermal Energy Demand Intensity) - h_127
 * - TEUI (Total Energy Use Intensity) - h_136
 *
 * Formulas derived from Section14.js and Section15.js:
 * - TED (d_127) = i_97 + i_98 + i_103 + m_121 - i_80
 * - TEDI (h_127) = d_127 / h_15
 * - d_135 = m_43 + k_51 + h_70 + d_117 + i_104 + m_121 - i_80
 * - d_136 depends on primary heating type (d_113)
 * - TEUI (h_136) = d_136 / h_15
 */
(function () {
  "use strict";

  window.TEUI = window.TEUI || {};
  window.TEUI.ComputationNodes = window.TEUI.ComputationNodes || {};

  // ============================================================================
  // HELPER
  // ============================================================================

  function parseNum(value, defaultVal = 0) {
    if (value === null || value === undefined || value === "N/A") return defaultVal;
    if (value === "Unavailable") return defaultVal;
    const num = parseFloat(String(value).replace(/,/g, ""));
    return isNaN(num) ? defaultVal : num;
  }

  function isUnavailable(value) {
    return value === "Unavailable" || value === "N/A";
  }

  // The Engine (the menu bar's Engine menu, Andy 2026-12-15; docs/workplans/O4-CROSSROADS.md): one per model, it says
  // which methods the model runs, so the methods are never mixed. Static: O3's (S10's NRC or PH Method utilisation
  // on the degree days, the monthly ISO 52016-1 cooling of objective #134), and F280 Mode may be On (Andy: "F280
  // under Static"); Monthly: ISO 52016-1's monthly heating; Hourly: ISO 52016-1's hourly heating. Named for what
  // each does, never for a standard (Andy 2026-12-14). The Engine menu sets S10's d_80 and S21's F280 Mode to match;
  // a model whose switches disagree with its engine (a file, a copy) is refused by name: its TED is Unavailable.
  const ENGINES = {
    Static: { methods: ["NRC 0%", "NRC 40%", "NRC 50%", "NRC 60%", "PH Method"], f280: true },
    Monthly: { methods: ["ISO 52016-1"], f280: false },
    Hourly: { methods: ["ISO 52016-1 Hourly"], f280: false }
  };
  // The engine a file's switches mean, for a file saved before the Engine (2026-12-15)
  const engineOfMethod = (method) =>
    Object.keys(ENGINES).find((e) => ENGINES[e].methods.includes(method)) || "Static";
  // Why a model's switches disagree with its engine, or null
  function engineRefusal(engine, method, f280Mode) {
    const e = ENGINES[engine];
    if (!e) return `the Engine reads "${engine}", not one of ${Object.keys(ENGINES).join(", ")}`;
    if (!e.methods.includes(method)) {
      return `the ${engine} engine runs S10's ${e.methods.join(" / ")}, and d_80 reads "${method}"`;
    }
    if (!e.f280 && f280Mode === "On") return "F280 Mode is On, which runs under the Static engine only";
    return null;
  }
  window.TEUI.Engines = { ENGINES, engineOfMethod, engineRefusal };

  // S10's d_80 = "ISO 52016-1" (selectable): the monthly heating year (CoolingISO52016.heatingYear); "ISO
  // 52016-1 Hourly" (O4-VENTING Phase 5): the hourly year (heating.hourly, CoolingNodes.js), the same shape;
  // "Unavailable" where it cannot run, and while the station or its solar hours load (the review of #254: a
  // null had reached TED as 0, the readers' default). Any other method: undefined, and the degree-day formula applies.
  const ISO_HEATING = { "ISO 52016-1": "heating.iso52016", "ISO 52016-1 Hourly": "heating.hourly" };
  // The method alone, for a node that needs to know which balance applies but reads neither year (d_135: the
  // review of 2026-12-14 found it calling isoHeating, which reads heating.iso52016 / heating.hourly, undeclared)
  function onIsoHeating(inputs) {
    return (inputs["radiantGains.utilizationMethod"] || "NRC 40%") in ISO_HEATING;
  }
  function isoHeating(inputs) {
    const key = ISO_HEATING[inputs["radiantGains.utilizationMethod"] || "NRC 40%"];
    if (!key) return undefined;
    const h = inputs[key];
    return h == null ? "Unavailable" : h;
  }

  // ============================================================================
  // INPUT NODES (Upstream values needed for energy calculations)
  // ============================================================================

  const EnergyInputs = [
    // NOTE: Most inputs needed for energy calculations are computed by other modules:
    // - m_121 (ventilation heat loss) = ventilation.netHeatLoss from VentilationNodes
    // - k_98 (transmission heat gain) = transmissionLoss.components.subtotalHeatGain from TransmissionLossNodes
    // - k_79 (solar cooling load) = radiantGains.subtotal.coolingGain from RadiantGainsNodes
    // - i_80 (internal gains) = radiantGains.usableGains from RadiantGainsNodes
    // - d_122 (ventilation cooling gain) = ventilation.heatGain from VentilationNodes
    // - d_113, d_114, d_116, d_117 are in MechanicalNodes
    // - m_43 is in RenewableNodes

    // The Engine (ENGINES above): per model, set from the menu bar's Engine menu
    {
      id: "building.engine",
      legacyId: "engine",
      section: "S01",
      classification: "C",
      label: "Engine",
      defaultValue: "Static",
      validate: (v) => v in ENGINES
    },

    // ==== Section 04: Raw Energy Use from Utility Bills (d_27, d_28, d_30) ====
    // These are raw user inputs. The "actual" values (f_27..f_31) are computed
    // in EmissionsNodes from these raw inputs + unit conversions + renewables.
    {
      id: "energy.raw.electricity",
      legacyId: "d_27",
      defaultValue: 0,
      classification: "C",
      section: "S04",
      label: "Raw Electricity from Bills",
      unit: "kWh/yr"
    },
    {
      id: "energy.raw.gas",
      legacyId: "d_28",
      defaultValue: 0,
      classification: "C",
      section: "S04",
      label: "Raw Gas from Bills",
      unit: "m³/yr"
    },
    {
      id: "energy.raw.oil",
      legacyId: "d_30",
      defaultValue: 0,
      classification: "C",
      section: "S04",
      label: "Raw Oil from Bills",
      unit: "L/yr"
    },

    // ==== Section 09: k_71 (internal.coolingLoad.occupants) now computed in InternalGainsNodes ====
    // ==== Section 07: k_51 (energy.dhw.netElectrical) now computed in WaterHeatingNodes as waterHeating.netElectricalDemand ====
    // ==== Section 09: h_70 (energy.plugLoads.subtotal) now computed in InternalGainsNodes ====

    // ==== Section 15: Heatpump Cost Premium (user-editable) ====
    {
      id: "energy.cost.heatpumpPremium",
      legacyId: "d_142",
      defaultValue: 30000,
      classification: "G",
      section: "S15",
      label: "Heatpump Cost Premium ($)",
    },
  ];

  // ============================================================================
  // COMPUTATION NODES
  // ============================================================================

  const EnergyNodes = [
    // ========================================================================
    // THERMAL ENERGY DEMAND (Section 14)
    // Formula from Section14.js line 1148:
    // d_127 = i_97 + i_98 + i_103 + m_121 - i_80
    // ========================================================================
    // The heating balance, losses less usable gains, before the floor at zero. It goes negative where usable
    // gains exceed losses over the year (the default house in Las Vegas: about -2,180 kWh). It stays on show
    // beside TED (T.4.9), as Andy asked 2026-12-11: it may suggest gains to spare in the heating season.
    //
    // Under S10's "ISO 52016-1" (d_80; O4-140 tranche D, a selectable method; the NRC default stays, being
    // calibrated to real utility bills, Q18 2026-12-11): the monthly ISO 52016-1 heating need, summed
    // (heating.iso52016, CoolingNodes.js). Each month's need is already >= 0, so the balance and TED agree.
    // S09-S13's heating rows, and so S14's TEL, are the engine's own under these methods (O5-SANKEY T2, Andy
    // 2026-12-17: "heating rows follow the engine"; window.TEUI.HeatingRows, CoolingNodes.js): they sum to the
    // balance's losses and gains, and TED is those losses less the usable gains, as under Static. This node still
    // takes the balance's own TED, never the rows' difference.
    {
      id: "energy.ted.balance",
      legacyId: "m_128",
      dependencies: [
        "building.engine",
        "f280.mode",
        "radiantGains.utilizationMethod",
        "heating.iso52016",
        "heating.hourly",
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "transmissionLoss.components.subtotalHeatLoss",
        "airTightness.heatLoss",
        "ventilation.netHeatLoss",
        "radiantGains.usableGains"
      ],
      classification: "C",
      section: "S14",
      label: "Heating Balance, Losses less Usable Gains (Unclamped)",
      unit: "kWh/yr",
      compute: (inputs) => {
        const refused = engineRefusal(
          inputs["building.engine"] || "Static",
          inputs["radiantGains.utilizationMethod"] || "NRC 40%",
          inputs["f280.mode"] || "Off"
        );
        if (refused) {
          console.warn(`[EnergyNodes] TED: ${refused}`);
          return "Unavailable";
        }
        const iso = isoHeating(inputs);
        if (iso !== undefined) return iso === "Unavailable" || iso === null ? iso : +iso.ted.toFixed(4);
        // i_97 + i_98 + i_103 + m_121 - i_80 (Section14.js line 1148, Excel's D127)
        const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"], 0);
        const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"], 0);
        const i103 = parseNum(inputs["airTightness.heatLoss"], 0);
        const m121 = parseNum(inputs["ventilation.netHeatLoss"], 0);
        const i80 = parseNum(inputs["radiantGains.usableGains"], 0);

        return +(i97 + i98 + i103 + m121 - i80).toFixed(4);
      }
    },
    // TED is a heating load, and a load cannot be negative (Andy 2026-12-11, O4-140 Q12): the balance floored at
    // zero. Everything downstream (TEDI, S13's heating demand, fuel and gas, the Sankey) reads this, so a house
    // with gains to spare asks no heating energy rather than a negative amount. Excel's D127 has no floor.
    {
      id: "energy.ted.heating",
      legacyId: "d_127",
      dependencies: ["energy.ted.balance"],
      classification: "C",
      section: "S14",
      label: "Total Energy Demand for Heating (TED)",
      unit: "kWh/yr",
      compute: (inputs) => {
        const balance = inputs["energy.ted.balance"];
        if (balance === "Unavailable") return "Unavailable";
        return Math.max(0, parseNum(balance, 0));
      }
    },
    {
      id: "energy.tedi",
      legacyId: "h_127",
      dependencies: ["energy.ted.heating", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "Thermal Energy Demand Intensity (TEDI)",
      unit: "kWh/m²/yr",
      compute: (inputs) => {
        // TEDI = d_127 / h_15 (Section14.js line 1152)
        const ted = parseNum(inputs["energy.ted.heating"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);

        return area > 0 ? +(ted / area).toFixed(2) : 0;
      }
    },
    {
      id: "energy.ted.envelope",
      legacyId: "d_128",
      dependencies: [
        "radiantGains.utilizationMethod",
        "heating.iso52016",
        "heating.hourly",
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "transmissionLoss.components.subtotalHeatLoss",
        "airTightness.heatLoss",
        "radiantGains.usableGains"
      ],
      classification: "C",
      section: "S14",
      label: "TED Envelope Only (no ventilation)",
      unit: "kWh/yr",
      compute: (inputs) => {
        // "ISO 52016-1": the monthly balance run again with no ventilation
        const iso = isoHeating(inputs);
        if (iso !== undefined) return iso === "Unavailable" || iso === null ? iso : +iso.tedEnvelope.toFixed(4);
        // TED Envelope = i_97 + i_98 + i_103 - i_80 (Section14.js line 1156)
        const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"], 0);
        const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"], 0);
        const i103 = parseNum(inputs["airTightness.heatLoss"], 0);
        const i80 = parseNum(inputs["radiantGains.usableGains"], 0);

        return +(i97 + i98 + i103 - i80).toFixed(4);
      }
    },
    {
      id: "energy.tedi.envelope",
      legacyId: "h_128",
      dependencies: ["energy.ted.envelope", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "TEDI Envelope Only",
      unit: "kWh/m²/yr",
      compute: (inputs) => {
        // h_128 = d_128 / h_15 (Section14.js line 1160)
        const ted = parseNum(inputs["energy.ted.envelope"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);

        return area > 0 ? +(ted / area).toFixed(2) : 0;
      }
    },

    // ========================================================================
    // COOLING ENERGY DEMAND (Section 14)
    // Formula from Section13.js line 3055-3056 (calculateCEDUnmitigated):
    // d_129 = k_71 + k_79 + k_97 + k_104 + k_103 + d_122
    // Note: Section14.js line 1164 has an older formula (k_98 instead of k_97+k_104)
    //       Section13.js is the authoritative source as it publishes to StateManager
    // ========================================================================
    {
      id: "energy.ced.unmitigated",
      legacyId: "d_129",
      dependencies: [
        "internal.coolingLoad.occupants",
        "radiantGains.subtotal.coolingGain",
        "transmissionLoss.thermalBridgePenalty.heatGain",
        "envelope.total.heatGain",
        "airTightness.heatGain",
        "ventilation.heatGain",
        "cooling.hourly",
        "radiantGains.utilizationMethod"
      ],
      classification: "C",
      section: "S14",
      label: "Cooling Energy Demand Unmitigated",
      unit: "kWh/yr",
      compute: (inputs) => {
        // the Hourly engine's cooling year cannot run (O5-V9): Unavailable, never the rows' quiet 0
        if (window.TEUI.CoolingYear?.unavailable(inputs)) return "Unavailable";
        // CED = k_71 + k_79 + k_97 + k_104 + k_103 + d_122 (Section13.js line 3056)
        // k_71 = occupant cooling load
        // k_79 = radiant gains cooling
        // k_97 = thermal bridge penalty heat gain
        // k_104 = envelope total heat gain (capacitance conditional)
        // k_103 = air tightness heat gain
        // d_122 = ventilation heat gain
        const k71 = parseNum(inputs["internal.coolingLoad.occupants"], 0);
        const k79 = parseNum(inputs["radiantGains.subtotal.coolingGain"], 0);
        const k97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatGain"], 0);
        const k104 = parseNum(inputs["envelope.total.heatGain"], 0);
        const k103 = parseNum(inputs["airTightness.heatGain"], 0);
        const d122 = parseNum(inputs["ventilation.heatGain"], 0);

        return +(k71 + k79 + k97 + k104 + k103 + d122).toFixed(4);
      }
    },
    {
      id: "energy.cedi.unmitigated",
      legacyId: "h_129",
      dependencies: ["energy.ced.unmitigated", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "Cooling Energy Demand Intensity (Unmitigated)",
      unit: "kWh/m²/yr",
      compute: (inputs) => {
        // h_129 = d_129 / h_15 (Section14.js line 1167-1168)
        const ced = parseNum(inputs["energy.ced.unmitigated"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);

        return area > 0 ? +(ced / area).toFixed(2) : 0;
      }
    },
    {
      id: "energy.ced.mitigated",
      legacyId: "m_129",
      dependencies: [
        "energy.ced.unmitigated",
        "cooling.freeCoolingLimit",
        "ventilation.energyRecoveredCooling"
      ],
      classification: "C",
      section: "S14",
      label: "Cooling Energy Demand Mitigated",
      unit: "kWh/yr",
      compute: (inputs) => {
        // m_129 = MAX(0, d_129 - h_124 - d_123) per Section13.js line 3078
        if (inputs["energy.ced.unmitigated"] === "Unavailable") return "Unavailable";
        const d129 = parseNum(inputs["energy.ced.unmitigated"], 0);
        const h124 = parseNum(inputs["cooling.freeCoolingLimit"], 0);
        const d123 = parseNum(inputs["ventilation.energyRecoveredCooling"], 0);

        return Math.max(0, d129 - h124 - d123);
      }
    },

    // ========================================================================
    // TOTAL ENERGY USE (Section 15)
    // Formula from Section15.js lines 1749-1778:
    // d_135 = m_43 + k_51 + h_70 + d_117_effective + i_104 + m_121 - i_80
    // d_136 depends on d_113 (primary heating type):
    //   - "Electricity": d_136 = d_135
    //   - "Heatpump": d_136 = k_51 + d_117 + d_114 + m_43 + h_70
    //   - "Gas"/"Oil": d_136 = k_51 + d_117 + m_43 + h_70
    // h_136 = d_136 / h_15
    // ========================================================================
    {
      id: "energy.total.targeted",
      legacyId: "d_135",
      dependencies: [
        "renewable.exteriorLoads",
        "waterHeating.netElectricalDemand",
        "energy.plugLoads.subtotal",
        "mechanical.cooling.electricalDemand",
        "mechanical.cooling.systemType",
        "envelope.total.heatLoss",
        "ventilation.netHeatLoss",
        "radiantGains.usableGains",
        "radiantGains.utilizationMethod",
        "energy.ted.balance"
      ],
      classification: "C",
      section: "S15",
      label: "TEU Targeted Electricity",
      unit: "kWh/yr",
      compute: (inputs) => {
        // d_135 = m_43 + k_51 + h_70 + d_117 + i_104 + m_121 - i_80
        // Note: d_117_effective = 0 if d_116 = "No Cooling"
        const m43 = parseNum(inputs["renewable.exteriorLoads"], 0);
        const k51 = parseNum(inputs["waterHeating.netElectricalDemand"], 0);
        const h70 = parseNum(inputs["energy.plugLoads.subtotal"], 0);
        const coolingType = inputs["mechanical.cooling.systemType"] || "No Cooling";
        const d117 = coolingType === "No Cooling" ? 0 : parseNum(inputs["mechanical.cooling.electricalDemand"], 0);
        const i104 = parseNum(inputs["envelope.total.heatLoss"], 0);
        const m121 = parseNum(inputs["ventilation.netHeatLoss"], 0);
        // "ISO 52016-1" (monthly or hourly): the heating term is the balance itself (i_104 + m_121 - i_80 is
        // the degree-day balance, and i_80 is no longer subtracted under these methods)
        if (onIsoHeating(inputs)) {
          const balance = inputs["energy.ted.balance"];
          if (balance === "Unavailable") return "Unavailable";
          return +(m43 + k51 + h70 + d117 + parseNum(balance, 0)).toFixed(4);
        }
        const i80 = parseNum(inputs["radiantGains.usableGains"], 0);

        return +(m43 + k51 + h70 + d117 + i104 + m121 - i80).toFixed(4);
      }
    },
    {
      id: "energy.total.all",
      legacyId: "d_136",
      dependencies: [
        "energy.total.targeted",
        "mechanical.heating.systemType",
        "mechanical.heating.demand",
        "mechanical.cooling.systemType",
        "mechanical.cooling.electricalDemand",
        "renewable.exteriorLoads",
        "waterHeating.netElectricalDemand",
        "energy.plugLoads.subtotal"
      ],
      classification: "C",
      section: "S15",
      label: "TEU Targeted Electricity if HP/Gas/Oil Bldg",
      unit: "kWh/yr",
      compute: (inputs) => {
        // d_136 formula from Section15.js lines 1761-1769
        const primaryHeating = inputs["mechanical.heating.systemType"] || "Electricity";
        const d135 = parseNum(inputs["energy.total.targeted"], 0);
        const k51 = parseNum(inputs["waterHeating.netElectricalDemand"], 0);
        const coolingType = inputs["mechanical.cooling.systemType"] || "No Cooling";
        const d117 = coolingType === "No Cooling" ? 0 : parseNum(inputs["mechanical.cooling.electricalDemand"], 0);
        const d114 = parseNum(inputs["mechanical.heating.demand"], 0);
        const m43 = parseNum(inputs["renewable.exteriorLoads"], 0);
        const h70 = parseNum(inputs["energy.plugLoads.subtotal"], 0);

        if (primaryHeating === "Electricity") {
          return d135;
        } else if (primaryHeating === "Heatpump") {
          return +(k51 + d117 + d114 + m43 + h70).toFixed(4);
        } else {
          // Gas or Oil - sum electrical loads only, exclude heating demand
          return +(k51 + d117 + m43 + h70).toFixed(4);
        }
      }
    },
    {
      id: "energy.teui",
      legacyId: "h_136",
      dependencies: ["energy.total.all", "building.conditionedFloorArea"],
      classification: "C",
      section: "S15",
      label: "Total Energy Use Intensity (TEUI)",
      unit: "kWh/m²/yr",
      compute: (inputs) => {
        // h_136 = d_136 / h_15 (Section15.js line 1777)
        const total = parseNum(inputs["energy.total.all"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);

        return area > 0 ? +(total / area).toFixed(2) : 0;
      }
    },

    // ========================================================================
    // S14: ADDITIONAL DISPLAY FIELDS
    // ========================================================================

    // d_130: CEDI Cooling Load (W/m²) = (d_129 / 8760 × 1000) / h_15
    {
      id: "energy.cedi.loadWm2",
      legacyId: "d_130",
      dependencies: ["energy.ced.unmitigated", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "CEDI Load (W/m²)",
      compute: (inputs) => {
        const d129 = parseNum(inputs["energy.ced.unmitigated"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? (d129 / 8760 * 1000) / area : 0;
      }
    },

    // d_131: TEL (Total Envelope Heat Loss) = i_97 + i_98 + i_103
    {
      id: "energy.tel.heatloss",
      legacyId: "d_131",
      dependencies: [
        "transmissionLoss.thermalBridgePenalty.heatLoss",
        "transmissionLoss.components.subtotalHeatLoss",
        "airTightness.heatLoss"
      ],
      classification: "C",
      section: "S14",
      label: "Total Envelope Heat Loss (TEL)",
      unit: "kWh/yr",
      compute: (inputs) => {
        const i97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatLoss"], 0);
        const i98 = parseNum(inputs["transmissionLoss.components.subtotalHeatLoss"], 0);
        const i103 = parseNum(inputs["airTightness.heatLoss"], 0);
        return i97 + i98 + i103;
      }
    },

    // d_132: CEG (Total Envelope Heat Gain) = k_97 + k_98 + k_103
    {
      id: "energy.ceg.heatgain",
      legacyId: "d_132",
      dependencies: [
        "transmissionLoss.thermalBridgePenalty.heatGain",
        "transmissionLoss.components.subtotalHeatGain",
        "airTightness.heatGain"
      ],
      classification: "C",
      section: "S14",
      label: "Total Envelope Heat Gain (CEG)",
      unit: "kWh/yr",
      compute: (inputs) => {
        const k97 = parseNum(inputs["transmissionLoss.thermalBridgePenalty.heatGain"], 0);
        const k98 = parseNum(inputs["transmissionLoss.components.subtotalHeatGain"], 0);
        const k103 = parseNum(inputs["airTightness.heatGain"], 0);
        return k97 + k98 + k103;
      }
    },

    // h_130: CEDI Mitigated (W/m²) = (m_129 / 8760 × 1000) / h_15
    {
      id: "energy.cedi.mitigatedWm2",
      legacyId: "h_130",
      dependencies: ["energy.ced.mitigated", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "CEDI Mitigated (W/m²)",
      compute: (inputs) => {
        const m129 = parseNum(inputs["energy.ced.mitigated"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? (m129 / 8760 * 1000) / area : 0;
      }
    },

    // h_131: TELI (Heatloss Intensity) = d_131 / h_15
    {
      id: "energy.teli.intensity",
      legacyId: "h_131",
      dependencies: ["energy.tel.heatloss", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "TELI (kWh/m²/yr)",
      compute: (inputs) => {
        const tel = parseNum(inputs["energy.tel.heatloss"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? tel / area : 0;
      }
    },

    // h_132: CEGI (Heat Gain Intensity) = d_132 / h_15
    {
      id: "energy.cegi.intensity",
      legacyId: "h_132",
      dependencies: ["energy.ceg.heatgain", "building.conditionedFloorArea"],
      classification: "C",
      section: "S14",
      label: "CEGI (kWh/m²/yr)",
      compute: (inputs) => {
        const ceg = parseNum(inputs["energy.ceg.heatgain"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? ceg / area : 0;
      }
    },

    // m_131: TELI/TEDI Ratio (cost pro-rating)
    {
      id: "energy.teli.tediRatio",
      legacyId: "m_131",
      dependencies: ["energy.teli.intensity", "energy.tedi"],
      classification: "C",
      section: "S14",
      label: "TELI/TEDI Ratio",
      compute: (inputs) => {
        const teli = parseNum(inputs["energy.teli.intensity"], 0);
        const tedi = parseNum(inputs["energy.tedi"], 0);
        return tedi > 0 ? teli / tedi : 0;
      }
    },

    // ========================================================================
    // S15: PEAK LOADS + COSTS + TEUI COMPARISON
    // ========================================================================

    // d_137: Peak Heating Load (Enclosure Only)
    //   = (G101×D101 × (H23−D23) + D102×G102 × (H23−10)) / 1000
    // Ground-facing surfaces see the ground at 10 °C, as the annual method does (climate.groundFacing.hdd);
    // they used to take the outdoor design temperature, as if a slab sat in January air (Andy 2026-11-18).
    // F280 Mode On, BASESIMP (Andy 2026-11-19): the ground-facing term is instead the foundation's January
    // design load by CSA F280-12 Cl. 5.2.2.1 (ground.basesimp, BasementHLR.xls's Loads!B49), which
    // covers the whole below-grade wall (its above-grade strip included) and the slab - S11 rows 94-95,
    // the same surfaces as D102. When BASESIMP cannot run (a missing input), so does this: Unavailable.
    {
      id: "energy.peakHeating.enclosureKw",
      legacyId: "d_137",
      dependencies: [
        "envelope.airFacing.uValue",
        "envelope.airFacing.area",
        "envelope.groundFacing.uValue",
        "envelope.groundFacing.area",
        "climate.heating.obcSetpoint", // the DESIGN set-point (sizing), not the energy one
        "climate.temperature.coldest",
        "ground.methodInEffect",
        "ground.basesimp"
      ],
      classification: "C",
      section: "S15",
      label: "Peak Heating Load - Enclosure Only (kW)",
      compute: (inputs) => {
        const g101 = parseNum(inputs["envelope.airFacing.uValue"], 0);
        const d101 = parseNum(inputs["envelope.airFacing.area"], 0);
        const g102 = parseNum(inputs["envelope.groundFacing.uValue"], 0);
        const d102 = parseNum(inputs["envelope.groundFacing.area"], 0);
        const setpoint = parseNum(inputs["climate.heating.obcSetpoint"], 22);
        const coldest = parseNum(inputs["climate.temperature.coldest"], -22);
        const groundTemp = 10; // OBJECTIVE's ground (ClimateNodes, TransmissionLossNodes, VolumeMetricsNodes)
        const airDeltaT = Math.max(0, setpoint - coldest);
        const air = g101 * d101 * airDeltaT;
        if (inputs["ground.methodInEffect"] === "BASESIMP") {
          const bs = inputs["ground.basesimp"];
          if (!bs || bs.error) return "Unavailable";
          return (air + bs.heatingLoad) / 1000;
        }
        const groundDeltaT = Math.max(0, setpoint - groundTemp);
        return (air + d102 * g102 * groundDeltaT) / 1000;
      }
    },

    // d_138: Peak Cooling Load (Enclosure Only)
    //   = (G101×D101 × (D24−H24) + D102×G102 × MAX(0, 10−H24)) / 1000
    // Ground-facing surfaces see the ground at 10 °C, below the cooling setpoint: no gain at the design
    // hour, and no credit either - a credit would undersize the cooling (Andy: over, never under; F280
    // takes no below-grade gain). They used to take the outdoor design temperature, a gain.
    {
      id: "energy.peakCooling.enclosureKw",
      legacyId: "d_138",
      dependencies: [
        "envelope.airFacing.uValue",
        "envelope.airFacing.area",
        "envelope.groundFacing.uValue",
        "envelope.groundFacing.area",
        "climate.temperature.hottest",
        "climate.cooling.setpoint"
      ],
      classification: "C",
      section: "S15",
      label: "Peak Cooling Load - Enclosure Only (kW)",
      compute: (inputs) => {
        const g101 = parseNum(inputs["envelope.airFacing.uValue"], 0);
        const d101 = parseNum(inputs["envelope.airFacing.area"], 0);
        const g102 = parseNum(inputs["envelope.groundFacing.uValue"], 0);
        const d102 = parseNum(inputs["envelope.groundFacing.area"], 0);
        const hottest = parseNum(inputs["climate.temperature.hottest"], 34);
        const coolSetpoint = parseNum(inputs["climate.cooling.setpoint"], 24);
        const groundTemp = 10; // OBJECTIVE's ground, as above
        const airDeltaT = Math.max(0, hottest - coolSetpoint);
        const groundDeltaT = Math.max(0, groundTemp - coolSetpoint);
        return (g101 * d101 * airDeltaT + d102 * g102 * groundDeltaT) / 1000;
      }
    },

    // d_139: Peak Cooling Load (Enclosure + Gains)
    // = d_138 (the enclosure, ground-facing at 10 °C) + (D65+D66+D67)×H15 / 1000
    //   + (K79 + D122 + K64) / (M19×24)
    // Free cooling (h_124) is no longer subtracted (Andy 2026-10-30): at the
    // design hour there is none. The peak is SENSIBLE: D122 and K64 carry
    // the annual latent load (F280 Annex B), taken back out here - the
    // latent enters the sizing once, at F280's design conditions
    // (cooling.latentLoadFactor).
    {
      id: "energy.peakCooling.totalKw",
      legacyId: "d_139",
      dependencies: [
        "energy.peakCooling.enclosureKw",
        "internal.plugLoadDensity",
        "internal.lightingDensity.inEffect",
        "internal.equipmentDensity",
        "building.conditionedFloorArea",
        "radiantGains.subtotal.coolingGain",
        "ventilation.heatGain",
        "internal.occupants.coolingGain",
        "cooling.iso52016", "cooling.hourly", "radiantGains.utilizationMethod",
        "climate.coolingDays"
      ],
      classification: "C",
      section: "S15",
      label: "Peak Cooling Load - Enclosure + Gains (kW)",
      compute: (inputs) => {
        // Enclosure cooling in kW (already computed)
        const enclosureKw = parseNum(inputs["energy.peakCooling.enclosureKw"], 0);
        // Internal gains density (W/m²) × area → kW
        const d65 = parseNum(inputs["internal.plugLoadDensity"], 0);
        const d66 = parseNum(inputs["internal.lightingDensity.inEffect"], 0);
        const d67 = parseNum(inputs["internal.equipmentDensity"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        const internalGainsKw = (d65 + d66 + d67) * area / 1000;
        // Annual kWh gains → average kW during cooling season
        const k79 = parseNum(inputs["radiantGains.subtotal.coolingGain"], 0);
        const latent = window.TEUI.CoolingYear.of(inputs)?.latent;
        const d122 = parseNum(inputs["ventilation.heatGain"], 0) - (latent?.vent ?? 0);
        const k64 = parseNum(inputs["internal.occupants.coolingGain"], 0) - (latent?.people ?? 0);
        const coolingDays = parseNum(inputs["climate.coolingDays"], 120);
        let result = enclosureKw + internalGainsKw;
        if (coolingDays > 0) {
          result += (k79 + d122 + k64) / (coolingDays * 24);
        }
        return result;
      }
    },

    // d_140: Maximum Heating Load Intensity = (d_137 × 1000) / h_15
    {
      id: "energy.peakHeating.intensity",
      legacyId: "d_140",
      dependencies: ["energy.peakHeating.enclosureKw", "building.conditionedFloorArea"],
      classification: "C",
      section: "S15",
      label: "Peak Heating Load Intensity (W/m²)",
      compute: (inputs) => {
        const d137 = parseNum(inputs["energy.peakHeating.enclosureKw"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? (d137 * 1000) / area : 0;
      }
    },

    // d_141: Annual Electricity Cost (Pre-HP) = d_135 × l_12
    {
      id: "energy.cost.preHP",
      legacyId: "d_141",
      dependencies: ["energy.total.targeted", "energy.price.electricity"],
      classification: "C",
      section: "S15",
      label: "Annual Electricity Cost (Pre-HP)",
      unit: "$/yr",
      compute: (inputs) => {
        const d135 = parseNum(inputs["energy.total.targeted"], 0);
        const price = parseNum(inputs["energy.price.electricity"], 0);
        return d135 * price;
      }
    },

    // d_142: Heatpump Cost Premium — now an input (moved to EnergyInputs)

    // d_143: Reference TEUI = e_10
    {
      id: "energy.reference.teui",
      legacyId: "d_143",
      dependencies: ["keyValues.reference.teui"],
      classification: "C",
      section: "S15",
      label: "Reference TEUI",
      compute: (inputs) => parseNum(inputs["keyValues.reference.teui"], 0),
    },

    // d_144: TEUI Reduction % = 1 - (h_143 / d_143)
    {
      id: "energy.teui.reductionPercent",
      legacyId: "d_144",
      dependencies: ["teuiSummary.target.teui", "energy.reference.teui"],
      classification: "C",
      section: "S15",
      label: "TEUI Reduction (%)",
      compute: (inputs) => {
        const target = parseNum(inputs["teuiSummary.target.teui"], 0);
        const ref = parseNum(inputs["energy.reference.teui"], 0);
        return ref > 0 ? 1 - (target / ref) : 0;
      }
    },

    // h_138: Peak Cooling Load (Tons) = d_138 × 0.2843451361
    {
      id: "energy.peakCooling.tons",
      legacyId: "h_138",
      dependencies: ["energy.peakCooling.enclosureKw"],
      classification: "C",
      section: "S15",
      label: "Peak Cooling Load (Tons)",
      compute: (inputs) => {
        const d138 = parseNum(inputs["energy.peakCooling.enclosureKw"], 0);
        return d138 * 0.2843451361;
      }
    },

    // h_139: Peak Cooling Load with Gains (Tons)
    {
      id: "energy.peakCoolingGains.tons",
      legacyId: "h_139",
      dependencies: ["energy.peakCooling.totalKw"],
      classification: "C",
      section: "S15",
      label: "Peak Cooling with Gains (Tons)",
      compute: (inputs) => {
        const d139 = parseNum(inputs["energy.peakCooling.totalKw"], 0);
        return d139 * 0.2843451361;
      }
    },

    // h_140: Maximum Cooling Load Intensity = (d_138 × 1000) / h_15
    {
      id: "energy.peakCooling.intensity",
      legacyId: "h_140",
      dependencies: ["energy.peakCooling.enclosureKw", "building.conditionedFloorArea"],
      classification: "C",
      section: "S15",
      label: "Peak Cooling Load Intensity (W/m²)",
      compute: (inputs) => {
        const d138 = parseNum(inputs["energy.peakCooling.enclosureKw"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 1);
        return area > 0 ? (d138 * 1000) / area : 0;
      }
    },

    // h_141: Annual Electricity Cost (Post-HP) = d_136 × l_12
    {
      id: "energy.cost.postHP",
      legacyId: "h_141",
      dependencies: ["energy.total.all", "energy.price.electricity"],
      classification: "C",
      section: "S15",
      label: "Annual Electricity Cost (Post-HP)",
      unit: "$/yr",
      compute: (inputs) => {
        const d136 = parseNum(inputs["energy.total.all"], 0);
        const price = parseNum(inputs["energy.price.electricity"], 0);
        return d136 * price;
      }
    },

    // h_142: ROI (Heatpump payback) = d_142 / (d_141 - h_141)
    {
      id: "energy.roi.heatpump",
      legacyId: "h_142",
      dependencies: ["energy.cost.heatpumpPremium", "energy.cost.preHP", "energy.cost.postHP", "mechanical.heating.systemType"],
      classification: "C",
      section: "S15",
      label: "Heatpump ROI (years)",
      compute: (inputs) => {
        const system = inputs["mechanical.heating.systemType"] || "Electricity";
        if (system !== "Heatpump") return 0;
        const premium = parseNum(inputs["energy.cost.heatpumpPremium"], 30000);
        const preHP = parseNum(inputs["energy.cost.preHP"], 0);
        const postHP = parseNum(inputs["energy.cost.postHP"], 0);
        const savings = preHP - postHP;
        return savings > 0 ? premium / savings : 0;
      }
    },

    // h_143: Target TEUI = h_10
    {
      id: "teuiSummary.target.teui",
      legacyId: "h_143",
      dependencies: ["keyValues.target.teui"],
      classification: "C",
      section: "S15",
      label: "Target TEUI",
      compute: (inputs) => parseNum(inputs["keyValues.target.teui"], 0),
    },

    // h_144: Target vs Actual TEUI Ratio = h_143 / l_143
    {
      id: "energy.targetActual.ratio",
      legacyId: "h_144",
      dependencies: ["teuiSummary.target.teui", "teuiSummary.actual.teui"],
      classification: "C",
      section: "S15",
      label: "Target/Actual TEUI Ratio",
      compute: (inputs) => {
        const target = parseNum(inputs["teuiSummary.target.teui"], 0);
        const actual = inputs["teuiSummary.actual.teui"];
        if (actual === "N/A" || actual === null || actual === undefined) return "N/A";
        const actualNum = parseNum(actual, 0);
        return actualNum > 0 ? target / actualNum : "N/A";
      }
    },

    // l_137: Peak Heating Load (BTU) = d_137 × 3412.14245
    {
      id: "energy.peakHeating.btu",
      legacyId: "l_137",
      dependencies: ["energy.peakHeating.enclosureKw"],
      classification: "C",
      section: "S15",
      label: "Peak Heating Load (BTU)",
      compute: (inputs) => {
        const d137 = parseNum(inputs["energy.peakHeating.enclosureKw"], 0);
        return d137 * 3412.14245;
      }
    },

    // l_138: Peak Cooling Load (BTU) = d_138 × 3412.14245
    {
      id: "energy.peakCooling.btu",
      legacyId: "l_138",
      dependencies: ["energy.peakCooling.enclosureKw"],
      classification: "C",
      section: "S15",
      label: "Peak Cooling Load (BTU)",
      compute: (inputs) => {
        const d138 = parseNum(inputs["energy.peakCooling.enclosureKw"], 0);
        return d138 * 3412.14245;
      }
    },

    // l_139: Peak Cooling Load with Gains (BTU)
    {
      id: "energy.peakCoolingGains.btu",
      legacyId: "l_139",
      dependencies: ["energy.peakCooling.totalKw"],
      classification: "C",
      section: "S15",
      label: "Peak Cooling with Gains (BTU)",
      compute: (inputs) => {
        const d139 = parseNum(inputs["energy.peakCooling.totalKw"], 0);
        return d139 * 3412.14245;
      }
    },

    // l_143: Actual TEUI (from Utility Bills) = k_10 if reporting mode = "Utility Bills"
    {
      id: "teuiSummary.actual.teui",
      legacyId: "l_143",
      dependencies: ["keyValues.actual.teui", "building.analysisMode"],
      classification: "C",
      section: "S15",
      label: "Actual TEUI",
      compute: (inputs) => {
        const mode = inputs["building.analysisMode"] || "";
        if (mode === "Utility Bills") {
          return parseNum(inputs["keyValues.actual.teui"], 0);
        }
        return "N/A";
      }
    },

    // l_144: Actual vs Target TEUI Ratio = l_143 / h_143
    {
      id: "energy.actualTarget.ratio",
      legacyId: "l_144",
      dependencies: ["teuiSummary.actual.teui", "teuiSummary.target.teui"],
      classification: "C",
      section: "S15",
      label: "Actual/Target TEUI Ratio",
      compute: (inputs) => {
        const actual = inputs["teuiSummary.actual.teui"];
        if (actual === "N/A") return "N/A";
        const actualNum = parseNum(actual, 0);
        const target = parseNum(inputs["teuiSummary.target.teui"], 0);
        return target > 0 ? actualNum / target : "N/A";
      }
    },

    // h_135: TEUI = d_135 / h_15 (total targeted energy / conditioned floor area)
    {
      id: "energy.teui.targeted",
      legacyId: "h_135",
      dependencies: ["energy.total.targeted", "building.conditionedFloorArea"],
      classification: "C",
      section: "S15",
      label: "TEUI (kWh/m²/yr)",
      compute: (inputs) => {
        const total = parseNum(inputs["energy.total.targeted"], 0);
        const area = parseNum(inputs["building.conditionedFloorArea"], 0);
        return area > 0 ? total / area : 0;
      }
    },

    // l_141: Other Energy Cost = (L13*H28) + (H29*L14) + (L15*H31) + (L16*H30): the model's own gas, propane, wood
    // and oil (S04's Target volumes, h_28-h_31) at S02's prices, as d_141 / h_141 price the model's electricity
    // (Andy 2026-12-16: "yes l_141 prices the model"). The workbook priced the bills (D28-D31), so S15's cost row
    // mixed the model's electricity with the bills' other fuels, and no engine moved it; the bills are S01's
    // Actual column only (O4-CROSSROADS §4.4).
    {
      id: "energy.cost.otherFuel",
      legacyId: "l_141",
      dependencies: [
        "energy.price.gas", "energy.target.gas.volume",
        "energy.price.propane", "energy.target.propane.volume",
        "energy.price.wood", "energy.target.wood.volume",
        "energy.price.oil", "energy.target.oil.volume"
      ],
      classification: "C",
      section: "S15",
      label: "Other Energy Cost ($)",
      compute: (inputs) => {
        const l13 = parseNum(inputs["energy.price.gas"]);
        const h28 = parseNum(inputs["energy.target.gas.volume"]);
        const l14 = parseNum(inputs["energy.price.propane"]);
        const h29 = parseNum(inputs["energy.target.propane.volume"]);
        const l15 = parseNum(inputs["energy.price.wood"]);
        const h31 = parseNum(inputs["energy.target.wood.volume"]);
        const l16 = parseNum(inputs["energy.price.oil"]);
        const h30 = parseNum(inputs["energy.target.oil.volume"]);
        return l13 * h28 + h29 * l14 + l15 * h31 + l16 * h30;
      }
    }
  ];

  // ============================================================================
  // REGISTRATION
  // ============================================================================

  function registerEnergyNodes(graph) {
    for (const input of EnergyInputs) {
      graph.registerInput(input);
    }
    for (const node of EnergyNodes) {
      graph.registerNode(node);
    }
    console.log(
      `[EnergyNodes] Registered ${EnergyInputs.length} inputs and ${EnergyNodes.length} nodes`
    );
  }

  function registerEnergyFields() {
    const Registry = window.TEUI.FieldRegistry;
    if (!Registry) return;

    for (const input of EnergyInputs) {
      Registry.register({
        legacyId: input.legacyId,
        semanticPath: input.id,
        classification: input.classification,
        section: input.section,
        label: input.label,
        unit: input.unit,
        defaultValue: input.defaultValue
      });
    }
    for (const node of EnergyNodes) {
      Registry.register({
        legacyId: node.legacyId,
        semanticPath: node.id,
        classification: node.classification,
        section: node.section,
        label: node.label,
        unit: node.unit
      });
    }
  }

  // ============================================================================
  // EXPORT
  // ============================================================================

  window.TEUI.ComputationNodes.Energy = {
    inputs: EnergyInputs,
    nodes: EnergyNodes,
    register: registerEnergyNodes,
    registerFields: registerEnergyFields
  };

  console.log("[EnergyNodes] Module loaded");
})();
