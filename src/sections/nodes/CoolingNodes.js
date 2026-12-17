/**
 * CoolingNodes.js - Psychrometric and Free Cooling Computation Nodes
 *
 * This module implements the cooling calculations from Cooling.js as graph nodes,
 * enabling full computation graph cutover without legacy dependency.
 *
 * The cooling need is ISO 52016-1's monthly method on the location's climate
 * station (cooling.iso52016 -> src/core/CoolingISO52016.js, ABCD-OBJECTIVE-PRO
 * §4.1 step 6). Free cooling (h_124), days of active cooling (m_124) and the
 * gain rows the need is attributed to (k_64-k_79, k_85-k_97, k_101-k_103,
 * d_122, d_123) all read that one node, the annual latent load included
 * (F280 Annex B, step 7). The latent load factor is F280 Annex B's design
 * form, for sizing. l_20 / l_21 (S03's night-time temperature and season RH)
 * are still shown but no longer feed the energy path.
 *
 * Parnas Tables: docs/parnas-tables/cooling/
 */
(function () {
  "use strict";

  window.TEUI = window.TEUI || {};
  window.TEUI.ComputationNodes = window.TEUI.ComputationNodes || {};

  // ============================================================================
  // HELPERS
  // ============================================================================

  function parseNum(value, defaultVal = 0) {
    if (value === null || value === undefined || value === "N/A") return defaultVal;
    if (value === "Unavailable") return defaultVal;
    const num = parseFloat(String(value).replace(/,/g, ""));
    return isNaN(num) ? defaultVal : num;
  }

  // The building as cooling.iso52016 reads it. S11's air-facing rows with
  // their tilt (for the sky view) and whether opaque (solar on the outer
  // surface); a window's or door's solar is S10's glazing row instead.
  const O = window.TEUI.Openings;
  const AIR_COMPONENTS = [
    // the opaque rows above grade (Openings.js, Andy 2026-11-20): each its own, its tilt from its TYPE
    // (roof / wall / floor) and a wall's orientation from its FACING (the fifth entry: the row)
    ...O.ABOVE.map(o => [o.id, null, true, null, o]),
    ["doors", "wall", false],
    ["windowNorth", "wall", false],
    ["windowEast", "wall", false],
    ["windowSouth", "wall", false],
    ["windowWest", "wall", false],
    ["skylights", "roof", false],
    // the opening rows after the first (Openings.js): in a wall, or the roof when its S10 row's
    // orientation is Skylight (the fourth entry: that S10 row)
    ...window.TEUI.Openings.SLOTS.map(o => [o.id, "wall", false, o.s10])
  ];
  const GROUND_COMPONENTS = O.BELOW.map(o => o.id);
  const GLAZING_ROWS = O.ALL.map(o => o.s10);
  // S10's d_80 methods on the climate station: the monthly ISO 52016-1 (O4-140 tranche D) and the hourly
  // (O4-VENTING Phase 5). Both take the window's own shade, the product's glass and frame, and F_w.
  const HOURLY_METHOD = "ISO 52016-1 Hourly";
  const onIsoPath = (method) => method === "ISO 52016-1" || method === HOURLY_METHOD;
  // Whether the model on screen takes S10's hourly method (the review of #254, Andy 2026-12-14): there, a recalculation
  // runs its hourly years, so the sliders that calculate while dragged (S10's rows, S11's d_97, S13's d_118) commit
  // on release instead, as FieldManager's sliders always do
  window.TEUI = window.TEUI || {};
  window.TEUI.HourlyMethod = {
    NAME: HOURLY_METHOD,
    onScreen: () => {
      const pre = window.TEUI.ReferenceToggle?.isReferenceMode?.() ? "ref_" : "";
      return window.TEUI.StateManager?.getValue(pre + "d_80") === HOURLY_METHOD;
    }
  };
  // a station's solar hours as the hourly balance takes them (SolarISO52010.totals), by its parts
  const SOLAR_TOTALS = new WeakMap();
  // heating.hourly's results by station and building (the review of #254): every edit recomputes both models,
  // and the model not edited comes back with the same building, so its three hourly years are not run again
  const HOURLY_RUNS = new Map();
  const HOURLY_RUNS_MAX = 8;
  // the hourly cooling years (cooling.hourly, O5-V9), kept the same way
  const COOLING_RUNS = new Map();
  // The cooling year the page reads (O5-V9 T4): under the Hourly engine the hourly year (cooling.hourly), else the
  // monthly balance's (cooling.iso52016). Both carry the same fields, so a reader changes its source and nothing
  // else. A node that reads through it lists all three: "cooling.iso52016", "cooling.hourly",
  // "radiantGains.utilizationMethod".
  window.TEUI.CoolingYear = {
    of: (inputs) =>
      inputs["radiantGains.utilizationMethod"] === HOURLY_METHOD ? inputs["cooling.hourly"] : inputs["cooling.iso52016"],
    // under the Hourly engine, an hourly year that cannot run (its cause named in the console by cooling.hourly)
    unavailable: (inputs) =>
      inputs["radiantGains.utilizationMethod"] === HOURLY_METHOD && inputs["cooling.hourly"] === "Unavailable"
  };
  // The heating rows the page reads (O5-SANKEY T2, Andy 2026-12-17: "heating rows follow the engine"). Under the
  // Monthly engine the monthly balance's own losses and gains row by row (CoolingISO52016.heatingRows); under the
  // Hourly engine those rows scaled to the hourly year (hourlyRows, below); under Static nothing, and each row
  // keeps its degree-day formula. They reach the rows through ONE node, "heating.rows" (below), which is never
  // the text "Unavailable": the engine makes a node Unavailable when any of its inputs is, and a Static row must
  // not go Unavailable because a year it does not read cannot run. A node that reads through it lists DEPS.
  //   of(inputs)          undefined (Static) | "Unavailable" (the year cannot run, or is still loading) | the rows
  //   read(inputs, pick)  the same, with pick(rows) as a number (a row the engine does not hold is 0)
  window.TEUI.HeatingRows = {
    DEPS: ["heating.rows"],
    of(inputs) {
      const rows = inputs["heating.rows"];
      if (rows == null) return undefined;
      return rows.unavailable ? "Unavailable" : rows;
    },
    read(inputs, pick) {
      const rows = this.of(inputs);
      if (rows === undefined || rows === "Unavailable") return rows;
      const v = pick(rows);
      return typeof v === "number" && Number.isFinite(v) ? v : 0;
    }
  };
  // The Hourly engine's rows (ruling 3 of O5-V9, taken to heating): the hourly year gives totals, not rows, so the
  // monthly balance of the same building gives the split, over the months the HOURLY year needs heat (its own
  // heating season, often shorter than the monthly balance's), and each group is scaled to the hourly total: the
  // losses to the hourly losses; the internal gains to the hourly internal gains and the sun through the glass to
  // the hourly sun. The sun on the opaque faces and the sky are inside the hourly losses (its walls carry them),
  // so that row is 0. Where the monthly split of a group is 0 and the hourly total is not, there is no row to
  // scale: { unavailable: why }, and the rows read Unavailable.
  function hourlyRows(b, monthly, hourly) {
    const ISO = window.TEUI?.CoolingISO52016;
    if (!ISO || !monthly || !Array.isArray(monthly.months)) {
      return { unavailable: "the monthly heating balance, which splits the hourly losses and gains among the rows, did not run" };
    }
    const m = ISO.heatingRows(b, monthly.months, (x, i) => hourly.months[i].heat > 0);
    let internal = 0;
    let solar = 0;
    hourly.months.forEach((mo) => {
      if (!(mo.heat > 0)) return;
      internal += mo.gainsInternal;
      solar += mo.gainsSolar;
    });
    const sum = (o) => Object.values(o).reduce((s, v) => s + v, 0);
    const ratios = {};
    for (const [name, to, from] of [
      ["losses", hourly.losses, sum(m.loss) + m.tb + m.leak + m.vent],
      ["internal gains", internal, m.internal],
      ["sun through the glass", solar, sum(m.gain)]
    ]) {
      if (from > 0) ratios[name] = to / from;
      else if (Math.abs(to) > 1e-6) {
        return { unavailable: `the hourly year's ${name} are ${to.toFixed(1)} kWh, and the monthly balance's over the same months, which split them among the rows, are ${from}` };
      } else ratios[name] = 0;
    }
    const scale = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * f]));
    const L = ratios.losses;
    return {
      loss: scale(m.loss, L),
      tb: m.tb * L,
      air: m.air * L,
      ground: m.ground * L,
      leak: m.leak * L,
      vent: m.vent * L,
      ventGross: m.ventGross * L,
      gain: scale(m.gain, ratios["sun through the glass"]),
      internal: m.internal * ratios["internal gains"],
      ...(m.internalKinds ? { internalKinds: scale(m.internalKinds, ratios["internal gains"]) } : {}),
      opaque: 0
    };
  }
  // A window row's own shade, for the hourly balance and the monthly ISO path (WindowShading.js, Andy 2026-12-13): with an overhang
  // or fins stated (S10's D), its glass (one unit's W x H, S11) and them; else none. A missing W or H is
  // passed as given, so the hourly balance refuses the row by name rather than guess.
  function shadeOf(row, inputs) {
    const o = O.ALL.find((r) => r.s10 === row);
    if (!o || o.kind !== "window") return {};
    const D = parseNum(inputs[`radiantGains.row${row}.overhangDepth`]);
    // its fins (Andy 2026-12-14), one each side, alike: the gap from the jamb and the depth; each runs from the sill
    // to the overhang, or to the head without one (WindowShading's default)
    const fD = parseNum(inputs[`radiantGains.row${row}.finDepth`]);
    if (!(D > 0) && !(fD > 0)) return {};
    const fin = { D: fD, L: parseNum(inputs[`radiantGains.row${row}.finGap`]) };
    return {
      shade: {
        W: parseNum(inputs[`transmissionLoss.${o.id}.width`]),
        H: parseNum(inputs[`transmissionLoss.${o.id}.height`]),
        ...(D > 0 ? { overhang: { D, L: parseNum(inputs[`radiantGains.row${row}.overhangAbove`]) } } : {}),
        ...(fD > 0 ? { fins: { left: fin, right: fin } } : {})
      }
    };
  }
  // Static (S10's NRC options and the PH Method), a window's overhang (Andy 2026-12-17): its summer shading for the
  // cooling year is the mean over S03's cooling days of the overhang's own shade on the station's sun (staticSummer,
  // below), the geometry the ISO path takes month by month. The row's glass and overhang, where it has an overhang
  // and a compass facing; else nothing, and S10's summer % stands as held. No fins: they are read on the ISO
  // 52016-1 paths only (Section11 greys their boxes on the others).
  function staticOverhangOf(row, inputs) {
    const o = O.ALL.find((r) => r.s10 === row);
    if (!o || o.kind !== "window") return null;
    const D = parseNum(inputs[`radiantGains.row${row}.overhangDepth`]);
    if (!(D > 0)) return null;
    if (!window.TEUI?.WindowShading?.FACING?.[inputs[`radiantGains.row${row}.orientation`] || "Average"]) return null;
    return {
      W: parseNum(inputs[`transmissionLoss.${o.id}.width`]),
      H: parseNum(inputs[`transmissionLoss.${o.id}.height`]),
      overhang: { D, L: parseNum(inputs[`radiantGains.row${row}.overhangAbove`]) }
    };
  }
  /**
   * A row's Static summer shading from its overhang: { percent }, { pending } while the station's solar hours load,
   * { why } where it cannot be computed (named), or null where the row has no overhang to take (S10's % stands).
   * Section11 shows it on the slider; the cooling year (below) takes it.
   */
  function staticSummerOf(row, inputs) {
    const geom = staticOverhangOf(row, inputs);
    if (!geom) return null;
    const WS = window.TEUI.WindowShading;
    const CS = window.TEUI.ClimateStation;
    const days = parseNum(inputs["climate.coolingDays"], NaN);
    if (!(days > 0 && days <= 365)) {
      return { why: `S10 row ${row}'s overhang: its summer shade is taken over S03's cooling days (m_19), which read "${inputs["climate.coolingDays"]}": 1 to 365` };
    }
    const id = inputs["climate.station"];
    const parts = CS.requestSolar(id);
    if (!parts) {
      const why = CS.solarFailure(id);
      return why ? { why: `S10 row ${row}'s overhang: station ${id}'s solar hours: ${why}` } : { pending: true };
    }
    try {
      const r = WS.forWindow(id, parts, inputs[`radiantGains.row${row}.orientation`], geom);
      return { percent: WS.percentOver(r.days, WS.summerOf(days)) };
    } catch (e) {
      return { why: `S10 row ${row}'s overhang: ${e.message}` };
    }
  }
  // the engine's own figure, for S10's slider to show (Section11): the same function, the same refusals
  window.TEUI.StaticOverhang = { onIsoPath, summerOf: staticSummerOf };
  // LIMITATION: no climate.timeframe (h_20) and no climate.cooling.degreedays
  // (d_21) here. The station is one CWEC 2020 typical year with no future
  // period, so "Future" moves heating (HDD18_2021_2050) but models no warmer
  // summer: the cooling need moves only where the future HDD changes the
  // climate zone and with it airTightness.nFactor. d_21 feeds nothing. S03
  // says so (h_20 / d_21 tooltips, d_21 ghosted). Whether to model future
  // cooling is a building-science decision still to be made.
  // S09's internal gains by month, kWh (S09-SCHEDULES §4.3): the lighting (h_66) by its season, the rest by days.
  // null where there is lighting and no season to place it (no latitude): the year is then not calculated.
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function internalMonths(inputs) {
    const h66 = parseNum(inputs["internal.lighting.annual"]);
    const rest =
      parseNum(inputs["energy.plugLoads.subtotal"]) -
      h66 +
      parseNum(inputs["internal.occupants.sensibleAnnual"]) +
      parseNum(inputs["waterHeating.systemLosses"]);
    const season = inputs["internal.lighting.season"];
    if (h66 > 0 && !(season && Array.isArray(season.monthly))) return null;
    return MONTH_DAYS.map((n, m) => (rest * n) / 365 + (h66 > 0 ? h66 * season.monthly[m] : 0));
  }

  // The same months kind by kind (O5-SANKEY T2): S09's rows, for the heating year's rows (CoolingISO52016.heatingRows).
  // The occupants' is their sensible share, as internalMonths takes it. They sum to internalMonths month by month.
  function internalKindsMonths(inputs) {
    const season = inputs["internal.lighting.season"];
    const h66 = parseNum(inputs["internal.lighting.annual"]);
    const byDays = (annual) => MONTH_DAYS.map((n) => (annual * n) / 365);
    return {
      occupants: byDays(parseNum(inputs["internal.occupants.sensibleAnnual"])),
      plugLoads: byDays(parseNum(inputs["internal.plugLoads.annual"])),
      lighting: MONTH_DAYS.map((n, m) => (h66 > 0 ? h66 * season.monthly[m] : 0)),
      equipment: byDays(parseNum(inputs["internal.equipment.annual"])),
      dhwLosses: byDays(parseNum(inputs["waterHeating.systemLosses"]))
    };
  }

  // S09's gains by kind with the schedule they follow, for the hourly balance (HourlyBalance.js), or null where
  // the occupancy has none: plug and equipment (h_70 - h_66) on the receptacle profile, the lighting (h_66) by
  // its fraction x darkness, the occupants' sensible share on theirs, the DHW losses flat
  function internalHourly(inputs) {
    const season = inputs["internal.lighting.season"];
    if (!season || !season.schedule) return null;
    const h66 = parseNum(inputs["internal.lighting.annual"]);
    return {
      schedule: season.schedule,
      lat: season.lat,
      lightingKWh: h66,
      receptacleKWh: parseNum(inputs["energy.plugLoads.subtotal"]) - h66,
      occupantsKWh: parseNum(inputs["internal.occupants.sensibleAnnual"]),
      flatKWh: parseNum(inputs["waterHeating.systemLosses"])
    };
  }

  const ISO_DEPENDENCIES = [
    // S03's Air Density (m_22): the building's air, b.airDensity
    "climate.airDensity.ratio",
    "climate.station",
    "climate.cooling.setpoint",
    "climate.heating.setpoint",
    "building.indoorRH",
    "building.coolingLatentBasis",
    "building.conditionedFloorArea",
    "building.typologySelection",
    // S05's stated thermal mass, read under "Modelled Value" (Andy 2026-12-14)
    "building.statedThermalMass",
    // S03's Capacitance (h_21, i_21): how much of the ground's summer credit the cooling takes (groundCoolingOf);
    // not read under the hourly method
    "building.capacitance.setting",
    "building.capacitance.percentage",
    ...[...AIR_COMPONENTS.map(([key]) => key), ...GROUND_COMPONENTS].flatMap((key) => [
      `transmissionLoss.${key}.area`,
      `transmissionLoss.${key}.uValue`
    ]),
    ...O.ABOVE.flatMap(o => [`transmissionLoss.${o.id}.type`, `transmissionLoss.${o.id}.facing`]),
    ...O.BELOW.map(o => `transmissionLoss.${o.id}.type`),
    "transmissionLoss.thermalBridgePenalty",
    // S10's d_80: F_w applies on the ISO 52016-1 path only (CoolingISO52016 F_W, Andy 2026-12-13)
    "radiantGains.utilizationMethod",
    // S10's d_82: the opaque outer faces' solar absorptance, one for the building (Andy 2026-12-13)
    "radiantGains.opaqueAbsorptance",
    // S03's m_19: the summer the hourly balance takes S10's summer % in (b.summerDays; the review of #259)
    "climate.coolingDays",
    ...GLAZING_ROWS.flatMap((row) => [
      `radiantGains.row${row}.area`,
      `radiantGains.row${row}.orientation`,
      `radiantGains.row${row}.shgc`,
      `radiantGains.row${row}.summerShading`,
      `radiantGains.row${row}.winterShading`,
      `radiantGains.row${row}.dirt`
    ]),
    // a window's own shade (WindowShading, 2026-12-13), hourly and on the monthly ISO path: its overhang (S10) and
    // one unit's glass, W x H (S11)
    ...O.ALL.filter((o) => o.kind === "window").flatMap((o) => [
      `radiantGains.row${o.s10}.overhangDepth`,
      `radiantGains.row${o.s10}.overhangAbove`,
      `radiantGains.row${o.s10}.finDepth`,
      `radiantGains.row${o.s10}.finGap`,
      `transmissionLoss.${o.id}.width`,
      `transmissionLoss.${o.id}.height`
    ]),
    // the frame term: the Opening Builder product on each window and skylight row (ca_), on the ISO path
    ...O.ALL.filter((o) => o.kind !== "door").map((o) => `transmissionLoss.${o.id}.product`),
    // the heating balance's leakage in F280 Mode: AIM-2's heating-season rate, as S12's i_103
    "airTightness.infiltrationMethodInEffect",
    "airTightness.aim2",
    "volume.conditioned",
    "ventilation.volumetricRate",
    "mechanical.ventilation.summerBoost",
    "mechanical.ventilation.efficiency",
    "airTightness.nrl50",
    "envelope.airFacing.area",
    "airTightness.nFactor",
    "energy.plugLoads.subtotal",
    // S09's plug loads and equipment apart (h_70 = h_65 + h_66 + h_67), for the heating rows by kind
    "internal.plugLoads.annual",
    "internal.equipment.annual",
    "internal.lighting.annual",
    "internal.lighting.season",
    "internal.occupants.sensibleAnnual",
    "waterHeating.systemLosses",
    "occupancy.occupants",
    "occupancy.occupiedHours",
    "mechanical.ventilation.recoveryType",
    "mechanical.ventilation.ervLatentEfficiency",
    "cooling.latentMethod"
  ];

  // ============================================================================
  // INPUT NODES
  // ============================================================================

  // Inputs that are NOT registered elsewhere
  // Other inputs are already registered:
  //   - climate.coolingDays (m_19) in ClimateNodes
  //   - climate.cooling.setpoint (h_24) in ClimateNodes
  //   - ventilation.volumeRate (h_120) in VentilationNodes
  //   - ventilation.volumetricRate (d_120) in VentilationNodes
  // (l_20 / l_21 are computed from the climate station now - ClimateNodes)
  const CoolingInputs = [
    // Building inputs - NOT registered elsewhere
    {
      id: "building.indoorRH",
      legacyId: "i_59",
      defaultValue: 45,
      classification: "C",
      section: "S08",
      label: "Indoor Relative Humidity",
      unit: "%"
    },
    // The indoor state the coil is controlled to, for the latent load AND
    // free cooling's "drier" test (Andy 2026-10-31: a CONTROL setpoint, not a
    // sensor reading): "F280" = CSA F280's Hi, 9.3 g/kg (24 °C / 50 %);
    // "Target" = the setpoint at i_59's RH. A measured indoor RH belongs to
    // the hourly engine (P7), as an hourly series beside the station's.
    {
      id: "building.coolingLatentBasis",
      legacyId: "g_59",
      defaultValue: "F280",
      classification: "C",
      section: "S08",
      label: "Indoor State for the Latent Cooling Load"
    },
    // The latent method (S13 i_122; Andy 2026-10-31): F280 (the Annex as
    // written, no ERV credit at design) · OBJECTIVE (our own: the ERV credited
    // at design too) · ASHRAE140 (Class II: no latent heat extraction at all)
    {
      id: "cooling.latentMethod",
      legacyId: "i_122",
      defaultValue: "F280",
      classification: "C",
      section: "S13",
      label: "Latent Load Method"
    }
    // NOTE: mechanical.ventilation.summerBoost (l_119) is registered in MechanicalNodes
  ];

  // ============================================================================
  // COMPUTED NODES - STAGE 1 (Independent)
  // ============================================================================

  const CoolingNodesStage1 = [
    // ========================================================================
    // The design latent gain, W - F280-12 Annex B.6.3.1's direct method at
    // DESIGN, by the latent method (i_122: F280 as written · OBJECTIVE credits
    // an ERV · ASHRAE140 none): 67 W per occupant + 3 W per L/s per g/kg on
    // leakage and ventilation, DHD = Ho - 9.3 g/kg, Ho at the July 2.5 % dry
    // bulb and its coincident wet bulb, at standard pressure (as F280's Table 5
    // OHR). The leakage flow is AIM-2's, LRairc x Vb / 3.6 L/s - the F280 stream
    // (two streams, 2026-11-19; it was the N-factor's NRL50 x Ae / N). It sizes
    // only (S21, via the latent load factor). null before the scripts load.
    // ========================================================================
    {
      id: "cooling.designLatentW",
      dependencies: [
        "airTightness.aim2",
        "volume.conditioned",
        "climate.temperature.hottest",
        "climate.temperature.hottestWetBulb",
        "climate.cooling.setpoint",
        "ventilation.volumetricRate",
        "occupancy.occupants",
        "cooling.latentMethod",
        "mechanical.ventilation.recoveryType",
        "mechanical.ventilation.ervLatentEfficiency",
        "building.coolingLatentBasis",
        "building.indoorRH"
      ],
      classification: "C",
      section: "S13",
      label: "Design Latent Heat Gain (W)",
      compute: (inputs) => {
        const CS = window.TEUI?.ClimateStation;
        const ISO = window.TEUI?.CoolingISO52016;
        if (!CS || !ISO) return null;
        const r = inputs["airTightness.aim2"];
        if (!r || r.error) return "Unavailable";
        const leakLs = (r.design.cooling.natural * parseNum(inputs["volume.conditioned"])) / 3.6;
        const ho = CS.humidityRatioFromWetBulb(
          parseNum(inputs["climate.temperature.hottest"], 34),
          parseNum(inputs["climate.temperature.hottestWetBulb"], 23),
          ISO.F280_PRESSURE
        );
        // OBJECTIVE's indoor state is S08's basis (F280's 9.3 g/kg, or the
        // setpoint at i_59's RH - at the same standard pressure as ho)
        const hi =
          inputs["building.coolingLatentBasis"] === "Target"
            ? CS.humidityRatio(
                parseNum(inputs["climate.cooling.setpoint"], 24),
                parseNum(inputs["building.indoorRH"], 45),
                ISO.F280_PRESSURE
              )
            : ISO.F280_INDOOR_W;
        return ISO.designLatent({
          occupants: parseNum(inputs["occupancy.occupants"], 4),
          ventLs: parseNum(inputs["ventilation.volumetricRate"]),
          leakLs,
          ho,
          method: inputs["cooling.latentMethod"] || "F280",
          hi,
          recoveryType: inputs["mechanical.ventilation.recoveryType"],
          ervLatentPercent: parseNum(inputs["mechanical.ventilation.ervLatentEfficiency"])
        });
      }
    },

    // ========================================================================
    // Latent Load Factor (h_122) - Annex B's (sensible + latent) / sensible, on
    // F280's own total sensible gain (f280.totalSensibleHeatGain, Cl. 6.2.9),
    // so f280.nominalCoolingCapacity = sensible x llf = sensible + latent
    // exactly (it "replaces" 6.3.1's 1.3). It was taken over S15's d_139 + the
    // N-factor leakage, a different sensible from the one it multiplied
    // (2026-11-19). Before the scripts load: F280's 1.3.
    // ========================================================================
    {
      id: "cooling.latentLoadFactor",
      legacyId: "cooling_latentLoadFactor",
      dependencies: ["f280.totalSensibleHeatGain", "cooling.designLatentW"],
      classification: "C",
      section: "S13",
      label: "Latent Load Factor",
      compute: (inputs) => {
        const latentW = inputs["cooling.designLatentW"];
        if (latentW === null || latentW === undefined) return 1.3;
        if (latentW === "Unavailable" || inputs["f280.totalSensibleHeatGain"] === "Unavailable") return "Unavailable";
        const sensibleW = parseNum(inputs["f280.totalSensibleHeatGain"]);
        if (sensibleW <= 0) return 1;
        return 1 + latentW / sensibleW;
      }
    },

    // ========================================================================
    // ISO 52016-1 monthly cooling (src/core/CoolingISO52016.js) - the one
    // node that balances the year on the climate station; the ids below and
    // the gain rows in S09-S13 read their share of it. null until the
    // station has loaded (ClimateStation.request recalculates on arrival).
    // ========================================================================
    {
      id: "cooling.iso52016",
      dependencies: ISO_DEPENDENCIES,
      classification: "C",
      section: "S13",
      label: "ISO 52016-1 Monthly Cooling",
      compute: (inputs) => {
        const CS = window.TEUI?.ClimateStation;
        const ISO = window.TEUI?.CoolingISO52016;
        const station = CS && ISO ? CS.request(inputs["climate.station"]) : null;
        if (!station) return null;
        // the site's air cannot be read (Site elevation, no station elevation): no year, as with no station
        const air = inputs["climate.airDensity.ratio"];
        if (!(typeof air === "number" && air > 0)) return null;
        const setpoint = parseNum(inputs["climate.cooling.setpoint"], 24);
        const indoorRH = parseNum(inputs["building.indoorRH"], 45);
        const typeOf = o => (O.TYPES[inputs[`transmissionLoss.${o.id}.type`]] ? inputs[`transmissionLoss.${o.id}.type`] : o.type);
        const component = ([key, tilt, opaque, s10, row]) => ({
          key,
          tilt: row
            ? O.TYPES[typeOf(row)].tilt
            : s10 && inputs[`radiantGains.row${s10}.orientation`] === "Skylight" ? "roof" : tilt,
          // a wall's facing reaches the opaque solar; every wall before 2026-11-20 faced Average
          ...(row && typeOf(row) === "walls" ? { orientation: inputs[`transmissionLoss.${row.id}.facing`] || "Average" } : {}),
          // an opening in a wall to an attached garage sees no sky either (CoolingISO52016.js monthGains)
          ...(s10 && inputs[`radiantGains.row${s10}.orientation`] === "Garage" ? { orientation: "Garage" } : {}),
          opaque,
          A: parseNum(inputs[`transmissionLoss.${key}.area`]),
          U: parseNum(inputs[`transmissionLoss.${key}.uValue`])
        });
        const nFactor = parseNum(inputs["airTightness.nFactor"], 13);
        // The heating balance's leakage (TED under "ISO 52016-1"): in F280 Mode AIM-2's heating-season mean
        // rate, as S12's i_103 takes it; AIM-2 unable to run leaves the heating Unavailable (below), never
        // the N-factor's flow in its place. The cooling keeps the N-factor's flow (two streams, 2026-11-19).
        const aim2Mode = inputs["airTightness.infiltrationMethodInEffect"] === "AIM2";
        const aim2 = inputs["airTightness.aim2"];
        const aim2Ok = !!(aim2 && !aim2.error && aim2.seasonal);
        const months = internalMonths(inputs);
        if (!months) return null; // lighting with no latitude to place it (S09's i_66 says Unavailable)
        const hourlyGains = internalHourly(inputs);
        // A window's own shade on the monthly ISO 52016-1 path (Andy 2026-12-13: the overhang's dimensions
        // "lock up the shading % ... same for Winter and Summer"): each window row with an S10 overhang takes
        // its shading % month by month from its geometry on the station's sun (WindowShading.forWindow), in
        // the heating and the cooling balance alike, in place of S10's winter and summer %. The NRC options
        // and the PH Method keep S10's winter %, and take an overhang's summer % over the cooling days (staticSummer,
        // below); F280's peak gain keeps Annex A's. Refused by name where it cannot
        // be computed (the whole year says Unavailable, refuseYear); null while the station's solar hours load.
        // A year the balance cannot run is "Unavailable" whole (the review of #255): the engine then gives every
        // reader, heating and cooling alike (S10-S13's rows, latent, cooling days, free cooling, recovered),
        // "Unavailable", never the 0 a reader's `?? 0` would make of a year with no rows. The cause is named here.
        const refuseYear = (why) => {
          console.warn(`[CoolingNodes] ISO 52016-1: ${why}`);
          return "Unavailable";
        };
        const refuse = (why) => refuseYear(`a window's own shade: ${why}`);
        // the product's glass (its Ug, the angle's curve; WindowAngle.js): its own wording, never the shade's
        const refuseGlass = (why) => refuseYear(`a window's glass: ${why}`);
        const isoPath = onIsoPath(inputs["radiantGains.utilizationMethod"]);
        // The frame term (Andy 2026-12-13: "frame from the Opening Builder product"): on the ISO 52016-1 path, a
        // window or skylight row whose S11 twin carries an Opening Builder product stating its glass and frame
        // (Ag, Aw, g_glass, Uf, the frame's absorptance) takes its solar gain from them (CoolingISO52016.solarFactor), in place of S10's
        // SHGC. A product that does not state them leaves the row on its SHGC; a link that will not parse is
        // refused by name.
        const products = {};
        if (isoPath) {
          for (const o of O.ALL) {
            if (o.kind === "door") continue;
            const raw = inputs[`transmissionLoss.${o.id}.product`];
            if (!raw) continue;
            let link;
            try {
              link = typeof raw === "string" ? JSON.parse(raw) : raw;
            } catch (e) {
              return refuse(`S11 ${o.id}'s Opening Builder product (ca_) will not parse: ${e.message}`);
            }
            if (link && link.g_glass > 0 && link.ag_m2 > 0 && link.aw_m2 > 0 && link.uf > 0 && link.frame_alpha > 0) {
              // its glass's Ug sets the angle of incidence curve (WindowAngle.js, Andy 2026-12-14); a link applied
              // before the link carried it is refused by name, never run at a flat F_w
              if (!(link.ug > 0)) {
                return refuseGlass(`S11 ${o.id}'s Opening Builder product (ca_) carries no glass Ug: apply the product again`);
              }
              products[o.s10] = {
                g: link.g_glass,
                share: link.ag_m2 / link.aw_m2,
                uf: link.uf,
                alpha: link.frame_alpha,
                ug: link.ug,
                id: link.id
              };
            }
          }
        }
        const shadeMonths = {};
        // The glass's angle (WindowAngle.js, the integration plan's item 4, Andy 2026-12-14): on the ISO 52016-1
        // path, a row whose product states its glass takes its F_w month by month from its glass's Ug and g, over
        // the sun its own shade leaves, in place of the flat F_W
        const angleMonths = {};
        if (isoPath) {
          const shaded = GLAZING_ROWS.map((row) => [row, shadeOf(row, inputs).shade]).filter(([, g]) => g);
          const angled = GLAZING_ROWS.filter((row) => products[row]);
          if (shaded.length || angled.length) {
            const WS = window.TEUI?.WindowShading;
            if (shaded.length && !WS) return refuse("WindowShading.js is not loaded");
            const WA = window.TEUI?.WindowAngle;
            if (angled.length && !WA) return refuseGlass("WindowAngle.js is not loaded");
            const id = inputs["climate.station"];
            const parts = CS.requestSolar(id);
            if (!parts) {
              const why = CS.solarFailure(id);
              return why ? refuse(`station ${id}'s solar hours: ${why}`) : null;
            }
            for (const [row, geom] of shaded) {
              try {
                shadeMonths[row] = WS.forWindow(id, parts, inputs[`radiantGains.row${row}.orientation`] || "Average", geom).months;
              } catch (e) {
                return refuse(`S10 row ${row}: ${e.message}`);
              }
            }
            for (const row of angled) {
              const p = products[row];
              try {
                angleMonths[row] = WA.forWindow(
                  id,
                  parts,
                  inputs[`radiantGains.row${row}.orientation`] || "Average",
                  p.ug,
                  p.g,
                  shadeOf(row, inputs).shade
                ).months;
              } catch (e) {
                return refuseGlass(`S10 row ${row}, at the sun's angle: ${e.message}`);
              }
            }
          }
        }
        // Static: a window's overhang gives its summer shading over the cooling days, from its geometry on the
        // station's sun (staticSummerOf), in place of the summer % its field holds: that is F280 Annex A's figure
        // for the design hour (Section11.applyOverhang), which F280's peak gain keeps. Held all season it took
        // nearly all of a south window's summer sun. The heating side (S10's gain factors, its winter %) is as it was.
        const staticSummer = {};
        if (!isoPath) {
          for (const row of GLAZING_ROWS) {
            const own = staticSummerOf(row, inputs);
            if (!own) continue;
            if (own.pending) return null;
            if (own.why) return refuse(own.why);
            staticSummer[row] = own.percent;
          }
        }
        // S05 "Modelled Value": the mass is the stated d_42 (Andy 2026-12-14), never a class in its place; one that is
        // not a number of kJ/m²K above C_int's 10 and at most 1000 is refused by name (CoolingISO52016.statedMass)
        // S03's Capacitance is the monthly cooling's. Under the hourly method it is not read (Andy 2026-12-17, O5-V9
        // §6.4: "yes to the capacitance grey"): the hourly balance carries the ground itself, and this monthly year
        // then gives only the split of the hourly cooling among the rows (ruling 3), taken at the whole credit so
        // a greyed input moves nothing.
        const groundCooling =
          inputs["radiantGains.utilizationMethod"] === HOURLY_METHOD
            ? { share: 1 }
            : ISO.groundCoolingOf(inputs["building.capacitance.setting"], inputs["building.capacitance.percentage"]);
        if (groundCooling.why) return refuseYear(groundCooling.why);
        let cmStated = 0;
        if (inputs["building.typologySelection"] === "Modelled Value") {
          const mass = ISO.statedMass(inputs["building.statedThermalMass"]);
          if (mass.why) return refuseYear(mass.why);
          cmStated = mass.cm;
        }
        const b = {
          setpoint,
          heatingSetpoint: parseNum(inputs["climate.heating.setpoint"], 22),
          floorArea: parseNum(inputs["building.conditionedFloorArea"]),
          typology: inputs["building.typologySelection"],
          // S05's stated mass under "Modelled Value", J/m²K of floor (CoolingISO52016.cmOf); checked above
          ...(cmStated ? { cmStated } : {}),
          air: AIR_COMPONENTS.map(component),
          // a ground row's type (slab or wall below grade) is read only by the hourly balance (HourlyBalance.js)
          ground: GROUND_COMPONENTS.map((key) => ({
            ...component([key, "ground", true]),
            type: typeOf(O.BELOW.find((o) => o.id === key))
          })),
          // S03's Capacitance: the share of the ground rows' summer credit the monthly cooling takes (0 to 1);
          // 1 under the hourly method, which does not read it
          groundCooling: groundCooling.share,
          tbPercent: parseNum(inputs["transmissionLoss.thermalBridgePenalty"], 5),
          // F_w on the glazing's sun: ISO 52016-1's 0.90 when S10's d_80 is on the ISO path (monthly or hourly; heating and cooling
          // months alike), else 1: the NRC table and the PH Method keep their calibration (Andy 2026-12-13)
          aSol: parseNum(inputs["radiantGains.opaqueAbsorptance"]),
          fw: isoPath ? ISO.F_W : 1,
          // S03's cooling days (m_19): the hourly balance's summer for S10's summer % (HourlyBalance, WindowShading.summerOf)
          summerDays: parseNum(inputs["climate.coolingDays"]),
          glazing: GLAZING_ROWS.map((row) => ({
            key: `glazing${row}`,
            // S10's door rows (73, 73a…): a door's SHGC is the whole door's as entered (an opaque one's is its
            // sol-air share), so no F_w, which is the glazing's factor (windows and skylights)
            ...(O.ALL.find((o) => o.s10 === row)?.kind === "door" ? { door: true } : {}),
            A: parseNum(inputs[`radiantGains.row${row}.area`]),
            shgc: parseNum(inputs[`radiantGains.row${row}.shgc`], 0.35),
            summerShading: staticSummer[row] ?? parseNum(inputs[`radiantGains.row${row}.summerShading`]),
            winterShading: parseNum(inputs[`radiantGains.row${row}.winterShading`]),
            dirt: parseNum(inputs[`radiantGains.row${row}.dirt`]),
            orientation: inputs[`radiantGains.row${row}.orientation`] || "Average",
            // read by the hourly balance only (HourlyBalance shadedSun)
            ...shadeOf(row, inputs),
            // read by the monthly balances on the ISO 52016-1 path: the geometry's % by month, both seasons
            ...(shadeMonths[row] ? { shadeMonths: shadeMonths[row] } : {}),
            // the product's glass and frame, on the ISO path (CoolingISO52016.solarFactor), in place of shgc
            ...(products[row] ? { product: products[row] } : {}),
            // its glass's F_w by month, from the angle (WindowAngle.js), in place of F_W
            ...(angleMonths[row] ? { angleMonths: angleMonths[row] } : {})
          })),
          // the share of the glass's sun that leaves by the glass again (never a door's or a frame's: solarFactor): on
          // the ISO 52016-1 path, as F_w (Andy 2026-12-14)
          solOut: isoPath ? ISO.SOL_OUT : 0,
          ventLs: parseNum(inputs["ventilation.volumetricRate"]),
          // S03's Air Density (m_22): every air flow's heat in the monthly and hourly balances × it (airOf)
          airDensity: inputs["climate.airDensity.ratio"],
          boost: Math.max(1, parseNum(inputs["mechanical.ventilation.summerBoost"], 1)),
          hrvPercent: parseNum(inputs["mechanical.ventilation.efficiency"], 89),
          leakLs: nFactor > 0
            ? (parseNum(inputs["airTightness.nrl50"]) * parseNum(inputs["envelope.airFacing.area"])) / nFactor
            : 0,
          ...(aim2Mode && aim2Ok
            ? { heatLeakLs: (aim2.seasonal.rate * parseNum(inputs["volume.conditioned"])) / 3.6 }
            : {}),
          internalKWh:
            parseNum(inputs["energy.plugLoads.subtotal"]) +
            // the occupants' sensible share only: their latent is the latent load's (O4-140 Q19, Q20)
            parseNum(inputs["internal.occupants.sensibleAnnual"]) +
            parseNum(inputs["waterHeating.systemLosses"]),
          // by month: every gain by days, the lighting (h_66) by its own season (S09-SCHEDULES §4.3)
          internalMonthsKWh: months,
          // the same by kind, for the heating year's rows (S09 i_64 ... i_69; O5-SANKEY T2)
          internalKindsMonths: internalKindsMonths(inputs),
          // by hour, where S09 has a schedule (S09-SCHEDULES tranche 2): read by the hourly balance only
          ...(hourlyGains ? { internalHourly: hourlyGains } : {}),
          occupants: parseNum(inputs["occupancy.occupants"], 4),
          occupiedHours: parseNum(inputs["occupancy.occupiedHours"], 4380),
          recoveryType: inputs["mechanical.ventilation.recoveryType"] || "HRV",
          ervLatentPercent: parseNum(inputs["mechanical.ventilation.ervLatentEfficiency"]),
          latentMethod: inputs["cooling.latentMethod"] || "F280"
        };
        // S08's basis sets the indoor state for latent AND the drier test
        const wIn =
          inputs["building.coolingLatentBasis"] === "Target" ? undefined : ISO.F280_INDOOR_W;
        const fc = CS.freeCooling(station, setpoint, indoorRH, wIn);
        const year = ISO.annual(b, station.months, fc);
        if (aim2Mode && !aim2Ok) year.heating = { unavailable: "AIM-2 (S12) cannot run" };
        // the building, for the hourly balance (heating.hourly): not enumerable, so no copy or export carries it
        Object.defineProperty(year, "b", { value: b, enumerable: false });
        // the indoor humidity ratio this year's latent and "drier" test read, g/kg, for the hourly cooling year
        // (cooling.hourly): the same state in both, never derived twice
        Object.defineProperty(year, "wIn", { value: fc.wIn, enumerable: false });
        return year;
      }
    },

    // ========================================================================
    // ISO 52016-1 monthly HEATING (O4-140 tranche D; Andy 2026-12-11: "yes to
    // ISO 52016 as default"): the heating year cooling.iso52016 balances on
    // the same station (CoolingISO52016.heatingYear). S10's g_80 / i_80 and
    // S14's TED read it when d_80 is "ISO 52016-1". "Unavailable" when the
    // station failed to load or AIM-2 cannot run, naming which; null while
    // the station is still loading (it recalculates on arrival).
    // ========================================================================
    {
      id: "heating.iso52016",
      dependencies: ["cooling.iso52016", "climate.station"],
      classification: "C",
      section: "S10",
      label: "ISO 52016-1 Monthly Heating",
      compute: (inputs) => {
        const year = inputs["cooling.iso52016"];
        const h = year && year.heating;
        if (h && !h.unavailable) return h;
        if (h && h.unavailable) {
          console.warn(`[CoolingNodes] ISO 52016-1 heating: ${h.unavailable}`);
          return "Unavailable";
        }
        const id = inputs["climate.station"];
        const CS = window.TEUI?.ClimateStation;
        if (!id || (CS && CS.failure(id))) {
          console.warn(`[CoolingNodes] ISO 52016-1 heating: no climate station data (${id || "no station for this city"})`);
          return "Unavailable";
        }
        return null;
      }
    },

    // ========================================================================
    // ISO 52016-1 HOURLY heating (O4-VENTING Phase 5; Andy 2026-12-14: "start
    // with the hourly method on the page"): S10's d_80 "ISO 52016-1 Hourly", a
    // selectable method; the NRC default stays (the best on the bills). The
    // same building as the monthly balance (cooling.iso52016's `b`) stepped
    // through the station's year (HourlyBalance.year): the thermostat holds
    // S03's B.1.5 (l_23): operative (V14, the default) or air (ASHRAE 140),
    // heated to S03's h_23, vented to S03's h_24 when the outdoor air
    // is cooler (V4, V5) and S10's Venting (d_80b, V7) is On; Off, no window
    // opens (ASHRAE 140's test building). The heating gives S13's Heat Delivery
    // (d_113b) share of its output to the room air, the rest to the surfaces
    // (Radiant Slab's half the default; ASHRAE 140 states Forced Air). S05's
    // Partitions + Demising (d_42b) adds the interior walls' surface, both
    // faces, to the room (none by default).
    // The same shape as heating.iso52016: S10's g_80 /
    // i_80 and S14's TED read it under this method. Its utilisation is the
    // hourly year's effective one (a second year with no internal gains and
    // no glass: usable = the heat that run needs more, over the months the
    // year needs heat, over the gains of the same months; at most 1). Only
    // computed under this method (null otherwise, the review of #259); null while the
    // station or its solar hours load; "Unavailable" where it cannot run, the
    // cause named in the console (the monthly balance's own refusals reach it
    // as Unavailable through the engine, named by that node).
    // Cooling stays the monthly ISO 52016-1 balance (V9; Andy 2026-12-13:
    // "leave monthly cooling as is until Kieran answers").
    // ========================================================================
    {
      id: "heating.hourly",
      dependencies: [
        "cooling.iso52016",
        "heating.iso52016",
        "radiantGains.utilizationMethod",
        "climate.station",
        "climate.thermostat.control",
        "radiantGains.hourly.venting",
        "mechanical.heating.delivery",
        "building.partitionRatio"
      ],
      classification: "C",
      section: "S10",
      label: "ISO 52016-1 Hourly Heating",
      compute: (inputs) => {
        // another method: null, never undefined (the review of #259). The engine stores no undefined, so an
        // "Unavailable" it stamped here while cooling.iso52016 was refused (a product without its Ug, a bad stated
        // mass) stayed after the year came back, and TED, which lists this node, read Unavailable until a reload.
        // Every reader picks this node only under the hourly method (EnergyNodes isoHeating, RadiantGainsNodes).
        if (inputs["radiantGains.utilizationMethod"] !== HOURLY_METHOD) return null;
        const unavailable = (why) => {
          console.warn(`[CoolingNodes] ISO 52016-1 hourly heating: ${why}`);
          return "Unavailable";
        };
        // S03 B.1.5, named when it is neither (no quiet fallback to operative)
        const sensed = inputs["climate.thermostat.control"];
        const control = { Operative: "operative", Air: "air" }[sensed];
        if (!control) return unavailable(`S03's Thermostat Senses (l_23) is "${sensed}": Operative or Air`);
        // S10 G.3.1 Venting, named when it is neither (O4-VENTING V7)
        const ventingSaid = inputs["radiantGains.hourly.venting"];
        const venting = { On: true, Off: false }[ventingSaid];
        if (venting === undefined) return unavailable(`S10's Venting (d_80b) is "${ventingSaid}": On or Off`);
        // S13 M.1.7 Heat Delivery: its share to the room air (window.TEUI.HeatDelivery), named when it is no method
        const delivery = inputs["mechanical.heating.delivery"];
        const heatingConvective = window.TEUI?.HeatDelivery?.airShare(delivery);
        if (heatingConvective === undefined) {
          return unavailable(
            `S13's Heat Delivery (d_113b) is "${delivery}": ${window.TEUI?.HeatDelivery?.values().join(", ")}`
          );
        }
        // S05 E.3.8 Partitions + Demising: a ratio to the floor (window.TEUI.Partitions), named when it is none
        const partitions = window.TEUI?.Partitions?.read(inputs["building.partitionRatio"]);
        if (!partitions || partitions.why) return unavailable(partitions?.why || "BuildingInfoNodes.js is not loaded");
        const year = inputs["cooling.iso52016"];
        if (!year || !year.b) return null;
        const H = window.TEUI?.HourlyBalance;
        const S = window.TEUI?.SolarISO52010;
        const CS = window.TEUI?.ClimateStation;
        if (!H || !window.TEUI?.HourlyISO52016) return unavailable("HourlyBalance.js or HourlyISO52016.js is not loaded");
        if (!S) return unavailable("SolarISO52010.js is not loaded");
        const id = inputs["climate.station"];
        const station = CS.request(id);
        if (!station) return CS.failure(id) ? unavailable(`station ${id}: ${CS.failure(id)}`) : null;
        const parts = CS.requestSolar(id);
        if (!parts) {
          const why = CS.solarFailure(id);
          return why ? unavailable(`station ${id}'s solar hours: ${why}`) : null;
        }
        let solar = SOLAR_TOTALS.get(parts);
        if (!solar) {
          solar = S.totals(parts);
          SOLAR_TOTALS.set(parts, solar);
        }
        const b = year.b;
        // the interior walls' surface, both faces (0 where S05 states none: no element is added, as before the input)
        const partitionArea = window.TEUI.Partitions.surface(partitions.ratio, b.floorArea);
        const key = `${id}|${control}|${venting}|${heatingConvective}|${partitionArea}|${JSON.stringify(b)}`;
        if (HOURLY_RUNS.has(key)) return HOURLY_RUNS.get(key);
        try {
          // the year, its twin with no internal gains and no sun through the glass, and the year without
          // ventilation, from one build (HourlyBalance.yearSet)
          const set = H.yearSet(b, station, solar, { control, venting, heatingConvective, partitionArea });
          const r = set.year;
          const ng = set.noGains;
          // usable: the heat the twin needs more, over the months the year needs heat, over those months' gains
          // (the monthly balance's span, so the two methods' g_80 mean the same)
          let usable = 0;
          let gains = 0;
          r.months.forEach((mo, i) => {
            if (!(mo.heat > 0)) return;
            usable += ng.months[i].heat - mo.heat;
            gains += mo.gainsInternal + mo.gainsSolar;
          });
          // at most 1, as ISO's eta (the review of #254): the mass can carry gains into a heating month from the month
          // before, which needed no heat; the ratio before the cap is kept as utilisationCarried, and i_80 shows the
          // usable heat itself
          const ratio = gains > 0 ? usable / gains : 0;
          const result = {
            ted: r.ted,
            tedEnvelope: set.envelope.ted,
            losses: r.ted + usable,
            gains,
            usable,
            utilisation: Math.min(1, ratio),
            ...(ratio > 1 ? { utilisationCarried: ratio } : {}),
            vented: r.vented,
            hoursAboveLimit: r.hoursAboveLimit,
            filmsYield: r.filmsYield,
            months: r.months
          };
          // its rows (hourlyRows): not enumerable, as the monthly year's
          const rows = hourlyRows(b, year.heating && !year.heating.unavailable ? year.heating : null, result);
          if (rows.unavailable) console.warn(`[CoolingNodes] ISO 52016-1 hourly heating, its rows: ${rows.unavailable}`);
          Object.defineProperty(result, "rows", { enumerable: false, value: rows });
          if (HOURLY_RUNS.size >= HOURLY_RUNS_MAX) HOURLY_RUNS.delete(HOURLY_RUNS.keys().next().value);
          HOURLY_RUNS.set(key, result);
          return result;
        } catch (e) {
          return unavailable(e && e.message ? e.message : String(e));
        }
      }
    },

    // ========================================================================
    // The heating rows of the engine in effect (O5-SANKEY T2; window.TEUI.HeatingRows above reads it): null under
    // Static (the degree-day rows apply); under Monthly the monthly year's rows (CoolingISO52016.heatingRows),
    // under Hourly the hourly year's (hourlyRows); { unavailable: true } where that year cannot run or is still
    // loading, its cause named by the year's own node. It accepts an Unavailable year and never returns the
    // text itself, so a Static row is never stopped by a year it does not read.
    // ========================================================================
    {
      id: "heating.rows",
      dependencies: ["radiantGains.utilizationMethod", "heating.iso52016", "heating.hourly"],
      acceptsUnavailable: true,
      classification: "C",
      section: "S10",
      label: "Heating Rows of the Engine in Effect",
      compute: (inputs) => {
        const key = { "ISO 52016-1": "heating.iso52016", [HOURLY_METHOD]: "heating.hourly" }[
          inputs["radiantGains.utilizationMethod"]
        ];
        if (!key) return null;
        const h = inputs[key];
        if (!h || h === "Unavailable" || !h.rows || h.rows.unavailable) return { unavailable: true };
        return h.rows;
      }
    },

    // ========================================================================
    // The hourly cooling year (O5-V9, Andy 2026-12-17; docs/workplans/O5-V9-COOLING.md): under the Hourly engine
    // the cooling the page shows comes from the same building and the same hours as its heating. null under any
    // other method. It returns the fields of cooling.iso52016's year that the page reads, so a reader changes its
    // source and nothing else:
    //  - HourlyBalance.coolingYear: three runs (no recovery; the recovery bypassed with the outdoor air below
    //    h_24, ruling 2; with S13's summer boost), heating and cooling in one year;
    //  - ruling 1: where the model has a cooling system (S13 d_116 is not "No Cooling") no window opens; a model
    //    with none vents as S10's Venting (d_80b) says, and the need that remains is reported as the monthly year's is;
    //  - ruling 4: a glazing row with no shading geometry takes S10's summer % on every day (the monthly cooling
    //    balance's rule); f_C takes the heating year's months (heating.hourly), as the monthly year takes its
    //    heating from the heating balance;
    //  - the latent load is CoolingISO52016.latentLoad, as the monthly year's, on the hourly f_C (S13 i_122's
    //    method unchanged);
    //  - ruling 3: each row is the monthly year's row x (the hourly sensible need / the monthly sensible need),
    //    so the rows keep their proportions and sum to the hourly need; where the monthly need is 0 and the hourly
    //    is not, there is no row to scale and the year is refused by name;
    //  - freeCoolingPotential is the monthly year's (the extra flow's K.h credit, uncapped).
    // ========================================================================
    {
      id: "cooling.hourly",
      dependencies: [
        "cooling.iso52016",
        "heating.hourly",
        "radiantGains.utilizationMethod",
        "climate.station",
        "climate.thermostat.control",
        "radiantGains.hourly.venting",
        "mechanical.heating.delivery",
        "building.partitionRatio",
        "mechanical.cooling.systemType"
      ],
      classification: "C",
      section: "S13",
      label: "ISO 52016-1 Hourly Cooling",
      compute: (inputs) => {
        if (inputs["radiantGains.utilizationMethod"] !== HOURLY_METHOD) return null;
        const unavailable = (why) => {
          console.warn(`[CoolingNodes] ISO 52016-1 hourly cooling: ${why}`);
          return "Unavailable";
        };
        const monthly = inputs["cooling.iso52016"];
        if (!monthly || !monthly.b) return null;
        // the heating year gives f_C its heating: still loading with it, and unavailable with it (its own warning
        // names the cause)
        const heatingYear = inputs["heating.hourly"];
        if (heatingYear === null || heatingYear === undefined) return null;
        if (typeof heatingYear !== "object" || !Array.isArray(heatingYear.months)) {
          return unavailable("the hourly heating year (heating.hourly) is unavailable, and f_C takes its months");
        }
        const sensed = inputs["climate.thermostat.control"];
        const control = { Operative: "operative", Air: "air" }[sensed];
        if (!control) return unavailable(`S03's Thermostat Senses (l_23) is "${sensed}": Operative or Air`);
        // ruling 1: windows closed under mechanical cooling; else S10's Venting, named when it is neither
        const system = inputs["mechanical.cooling.systemType"];
        if (typeof system !== "string" || !system) {
          return unavailable(`S13's Cooling System (d_116) is "${system}": the cooling year's windows follow it`);
        }
        let venting = false;
        if (system === "No Cooling") {
          const ventingSaid = inputs["radiantGains.hourly.venting"];
          venting = { On: true, Off: false }[ventingSaid];
          if (venting === undefined) return unavailable(`S10's Venting (d_80b) is "${ventingSaid}": On or Off`);
        }
        const delivery = inputs["mechanical.heating.delivery"];
        const heatingConvective = window.TEUI?.HeatDelivery?.airShare(delivery);
        if (heatingConvective === undefined) {
          return unavailable(
            `S13's Heat Delivery (d_113b) is "${delivery}": ${window.TEUI?.HeatDelivery?.values().join(", ")}`
          );
        }
        const partitions = window.TEUI?.Partitions?.read(inputs["building.partitionRatio"]);
        if (!partitions || partitions.why) return unavailable(partitions?.why || "BuildingInfoNodes.js is not loaded");
        const H = window.TEUI?.HourlyBalance;
        const S = window.TEUI?.SolarISO52010;
        const CS = window.TEUI?.ClimateStation;
        const ISO = window.TEUI?.CoolingISO52016;
        if (!H?.coolingYear || !window.TEUI?.HourlyISO52016) {
          return unavailable("HourlyBalance.js or HourlyISO52016.js is not loaded");
        }
        if (!S) return unavailable("SolarISO52010.js is not loaded");
        const id = inputs["climate.station"];
        const station = CS.request(id);
        if (!station) return CS.failure(id) ? unavailable(`station ${id}: ${CS.failure(id)}`) : null;
        const parts = CS.requestSolar(id);
        if (!parts) {
          const why = CS.solarFailure(id);
          return why ? unavailable(`station ${id}'s solar hours: ${why}`) : null;
        }
        let solar = SOLAR_TOTALS.get(parts);
        if (!solar) {
          solar = S.totals(parts);
          SOLAR_TOTALS.set(parts, solar);
        }
        const b = monthly.b;
        const wIn = monthly.wIn;
        const partitionArea = window.TEUI.Partitions.surface(partitions.ratio, b.floorArea);
        const heatingMonths = heatingYear.months.map((mo) => mo.heat);
        const key = `${id}|${control}|${venting}|${heatingConvective}|${partitionArea}|${wIn}|${heatingMonths.join(",")}|${JSON.stringify(b)}`;
        if (COOLING_RUNS.has(key)) return COOLING_RUNS.get(key);
        try {
          const cy = H.coolingYear(b, station, solar, {
            control,
            venting,
            heatingConvective,
            partitionArea,
            wIn,
            heatingMonths
          });
          // ruling 3: the monthly year's rows, scaled to the hourly sensible need
          if (cy.sensible > 0 && !(monthly.sensible > 0)) {
            return unavailable(
              `the hourly year needs ${cy.sensible.toFixed(0)} kWh of sensible cooling and the monthly balance none: no row to scale it by`
            );
          }
          const scale = monthly.sensible > 0 ? cy.sensible / monthly.sensible : 0;
          const rowsSensible = {};
          for (const [row, kWh] of Object.entries(monthly.rowsSensible)) rowsSensible[row] = kWh * scale;
          const latent = ISO.latentLoad(b, station.months, wIn, cy.fC);
          const rows = { ...rowsSensible };
          for (const [row, kWh] of [
            ["vent", latent.vent],
            ["leak", latent.leak],
            ["internal", latent.people]
          ]) {
            if (kWh > 0) rows[row] = (rows[row] || 0) + kWh;
          }
          const result = {
            sensible: cy.sensible,
            latent,
            unmitigated: cy.sensible + latent.total,
            recovered: cy.recovered,
            freeCooling: cy.freeCooling,
            freeCoolingPotential: monthly.freeCoolingPotential,
            mitigated: cy.mitigatedSensible + latent.total,
            rowsSensible,
            rows,
            coolingDays: cy.coolingDays,
            // the hourly year's own: its windows, the rows' scale, the hours the room stood above the set point,
            // and by month the cooling of each run and f_C
            venting,
            scale,
            hoursAboveLimit: cy.hoursAboveLimit,
            vented: cy.runs.both.vented,
            months: {
              none: cy.runs.none.months.map((mo) => mo.cool),
              hr: cy.runs.hr.months.map((mo) => mo.cool),
              both: cy.runs.both.months.map((mo) => mo.cool),
              fC: cy.fC
            }
          };
          if (COOLING_RUNS.size >= HOURLY_RUNS_MAX) COOLING_RUNS.delete(COOLING_RUNS.keys().next().value);
          COOLING_RUNS.set(key, result);
          return result;
        } catch (e) {
          return unavailable(e && e.message ? e.message : String(e));
        }
      }
    },

    // ========================================================================
    // Free Cooling Potential (cooling_h_124) - the boost's extra flow over the
    // cooler-AND-drier hours, before the need caps it
    // ========================================================================
    {
      id: "cooling.freeCoolingRaw",
      legacyId: "cooling_h_124",
      dependencies: ["cooling.iso52016", "cooling.hourly", "radiantGains.utilizationMethod"],
      classification: "C",
      section: "S13",
      label: "Free Cooling Potential",
      unit: "kWh/yr",
      compute: (inputs) => +(window.TEUI.CoolingYear.of(inputs)?.freeCoolingPotential ?? 0).toFixed(2)
    },

    // ========================================================================
    // Free Cooling (h_124) - KEY OUTPUT: what the extra flow saves, after heat
    // recovery, the need capping it through η (ISO 52016-1 6.6.6)
    // ========================================================================
    {
      id: "cooling.freeCoolingLimit",
      legacyId: "h_124",
      dependencies: ["cooling.iso52016", "cooling.hourly", "radiantGains.utilizationMethod"],
      classification: "C",
      section: "S13",
      label: "Free Cooling Limit",
      unit: "kWh/yr",
      compute: (inputs) => +(window.TEUI.CoolingYear.of(inputs)?.freeCooling ?? 0).toFixed(2)
    }
  ];

  // ============================================================================
  // COMPUTED NODES - STAGE 2
  // ============================================================================

  const CoolingNodesStage2 = [
    // ========================================================================
    // Days of Active Cooling (m_124) - KEY OUTPUT: Σ days x f_C, the share of
    // each month that is cooling, Q_C,nd / (Q_C,nd + Q_H,nd) (the EPB
    // workbook's Calc_C_m col. X), on the mitigated need
    // ========================================================================
    {
      id: "cooling.daysActiveCooling",
      legacyId: "m_124",
      dependencies: ["cooling.iso52016", "cooling.hourly", "radiantGains.utilizationMethod", "mechanical.cooling.systemType"],
      classification: "C",
      section: "S13",
      label: "Days of Active Cooling",
      unit: "days",
      compute: (inputs) => {
        if (inputs["mechanical.cooling.systemType"] === "No Cooling") return 0;
        return Math.round(window.TEUI.CoolingYear.of(inputs)?.coolingDays ?? 0);
      }
    },

    // ========================================================================
    // Free Cooling Percentage (d_124)
    // Legacy formula uses d_129 (unmitigated CED), returns ratio (0-1)
    // ========================================================================
    {
      id: "cooling.freeCoolingPercent",
      legacyId: "d_124",
      dependencies: [
        "cooling.freeCoolingLimit",
        "energy.ced.unmitigated"
      ],
      classification: "C",
      section: "S13",
      label: "Free Cooling Percentage",
      unit: "ratio",
      compute: (inputs) => {
        // Legacy: percentFreeCooling = finalFreeCoolingLimit / coolingLoadUnmitigated
        const freeCoolingLimit = parseNum(inputs["cooling.freeCoolingLimit"], 0);
        const d_129 = parseNum(inputs["energy.ced.unmitigated"], 0);

        if (d_129 <= 0) {
          return 0;
        }

        // Return ratio (0-1) to match legacy format
        return +(freeCoolingLimit / d_129).toFixed(4);
      }
    }
  ];

  // ============================================================================
  // REGISTRATION
  // ============================================================================

  function registerCoolingNodes(graph) {
    // Register inputs
    for (const input of CoolingInputs) {
      graph.registerInput(input);
    }

    // Register Stage 1 nodes (independent)
    for (const node of CoolingNodesStage1) {
      graph.registerNode(node);
    }

    // Register Stage 2 nodes (dependent)
    for (const node of CoolingNodesStage2) {
      graph.registerNode(node);
    }

    console.log(
      `[CoolingNodes] Registered ${CoolingInputs.length} inputs and ${CoolingNodesStage1.length + CoolingNodesStage2.length} computed nodes`
    );
  }

  // ============================================================================
  // EXPORT
  // ============================================================================

  window.TEUI.ComputationNodes.Cooling = {
    inputs: CoolingInputs,
    nodesStage1: CoolingNodesStage1,
    nodesStage2: CoolingNodesStage2,
    nodes: [...CoolingNodesStage1, ...CoolingNodesStage2],
    register: registerCoolingNodes
  };

  console.log("[CoolingNodes] Module loaded");
})();
