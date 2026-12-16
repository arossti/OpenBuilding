/**
 * ClimateNodes.js - Climate Calculation Nodes for Incremental Computation
 *
 * Part of the Multi-Model Architecture refactoring (Phase 2, Task 2.2)
 * See: docs/REFACTORING_PLAN.md
 *
 * This module expresses Section03 (Climate) calculations as computation nodes.
 * These nodes can be registered with ComputationGraph for incremental updates.
 *
 * Key calculations:
 * - Climate data lookup (HDD, CDD, temperatures from ClimateValues.js)
 * - Climate zone determination based on HDD
 * - Heating/Cooling setpoints based on occupancy type
 * - Ground-facing degree days (GF HDD, GF CDD)
 * - Temperature conversions (C to F)
 */
(function () {
  "use strict";

  // Ensure namespaces exist
  window.TEUI = window.TEUI || {};
  window.TEUI.ComputationNodes = window.TEUI.ComputationNodes || {};

  // ============================================================================
  // HELPER FUNCTIONS
  // ============================================================================

  /**
   * Safely parse a numeric value
   */
  function parseNum(value, defaultVal = 0) {
    if (value === null || value === undefined || value === "N/A") return defaultVal;
    if (value === "Unavailable") return defaultVal;
    const num = parseFloat(String(value).replace(/,/g, ""));
    return isNaN(num) ? defaultVal : num;
  }

  /**
   * A station's June-August mean of a monthly field, weighted by the months'
   * days (30, 31, 31); null until the station has loaded (ClimateStation
   * .request recalculates on arrival) or where the city has no station;
   * "Unavailable" where the station's files did not load.
   */
  const SUMMER_MONTHS = [
    [5, 30],
    [6, 31],
    [7, 31],
  ];
  function summerMean(stationId, field) {
    const CS = window.TEUI?.ClimateStation;
    const station = CS?.request(stationId);
    if (!station && CS?.failure(stationId)) return "Unavailable";
    const values = station?.months?.[field];
    if (!values) return null;
    const days = SUMMER_MONTHS.reduce((sum, [, d]) => sum + d, 0);
    const total = SUMMER_MONTHS.reduce((sum, [m, d]) => sum + values[m] * d, 0);
    return +(total / days).toFixed(2);
  }

  /**
   * Check if value is unavailable
   */
  function isUnavailable(value) {
    return value === "Unavailable" || value === "N/A";
  }

  /**
   * Get climate data from ClimateValues.js
   * @param {string} province - Province code (ON, BC, etc.)
   * @param {string} city - City name
   * @returns {object|null} Climate data for the city
   */
  // S03's climate zone from an HDD. Excel: =IF(D20<3000, 4, IF(D20<4000, 5, IF(D20<5000, 6, IF(D20<6000, 7.1, IF(D20<7000, 7.2, 8)))))
  function zoneOf(hdd) {
    if (isUnavailable(hdd)) return "Unavailable";
    const hddNum = parseNum(hdd);
    if (hddNum < 3000) return "4.0";
    if (hddNum < 4000) return "5.0";
    if (hddNum < 5000) return "6.0";
    if (hddNum < 6000) return "7.1";
    if (hddNum < 7000) return "7.2";
    return "8.0";
  }

  function getClimateData(province, city) {
    const climateData = window.TEUI?.ClimateData;
    if (!climateData || !province || !city) return null;

    const provinceData = climateData[province.trim().toUpperCase()];
    if (!provinceData) return null;

    // Try exact match first
    if (provinceData[city]) return provinceData[city];

    // Try trimmed match
    const trimmedCity = city.trim();
    if (provinceData[trimmedCity]) return provinceData[trimmedCity];

    // Try case-insensitive match
    const cityLower = trimmedCity.toLowerCase();
    for (const [key, data] of Object.entries(provinceData)) {
      if (key.toLowerCase() === cityLower) {
        return data;
      }
    }

    return null;
  }

  /**
   * A city's design value, or "Unavailable" (the engine then makes every reader Unavailable). Every
   * selectable city carries each value (NBC C-2's group headings, "Victoria Region" and "Halifax Region",
   * carry none and cannot be chosen), so a missing one is a failure to show, never a value to invent:
   * the nodes below returned -24, -26, 34, 23 and 80 until 2026-12-11 (Andy: "a fallback is a silent
   * failure").
   */
  function designValue(data, key) {
    const v = data ? data[key] : undefined;
    return typeof v === "number" && Number.isFinite(v) && v !== 666 ? v : "Unavailable";
  }

  // ============================================================================
  // INPUT NODES (User-editable)
  // ============================================================================

  const ClimateInputs = [
    {
      id: "climate.location.province",
      legacyId: "d_19",
      defaultValue: "ON",
      classification: "G",
      section: "S03",
      label: "Province"
    },
    {
      id: "climate.location.city",
      legacyId: "h_19",
      defaultValue: "Alexandria",
      classification: "G",
      section: "S03",
      label: "City"
    },
    {
      id: "climate.timeframe",
      legacyId: "h_20",
      defaultValue: "Present",
      classification: "G",
      section: "S03",
      label: "Climate Timeframe",
      validate: (v) => ["Present", "Future"].includes(v)
    },
    {
      id: "building.capacitance.setting",
      legacyId: "h_21",
      defaultValue: "Capacitance",
      classification: "C",
      section: "S03",
      label: "Thermal Capacitance Setting"
    },
    {
      id: "building.capacitance.percentage",
      legacyId: "i_21",
      defaultValue: 50,
      classification: "C",
      section: "S03",
      label: "Capacitance Percentage",
      unit: "%"
    },
    // G.4.4-G.4.8: how a foundation in contact with soil loses heat (Andy 2026-11-19; F280 Mode picks the method). The OBJECTIVE
    // method is U x A to a 10 C ground; BASESIMP is CSA F280-12 Cl. 5.2.2.1's BasementHLR.xls
    // (src/core/Basesimp.js). Its inputs are Cl. 5.2.2.1's a)-d); the added insulation e)-f) is S11's
    // below-grade RSI, the weather i)-k) F280's own table (F280Weather.js).
    {
      id: "ground.basesimp.configuration",
      legacyId: "l_25",
      defaultValue: 1, // BCIN_1: concrete, interior insulation over full height
      classification: "C",
      section: "S03",
      label: "Foundation Configuration (BASESIMP)"
    },
    {
      id: "ground.basesimp.depth",
      legacyId: "d_26",
      defaultValue: 2.06, // F280 Archetype 1, Table G.1.5
      classification: "C",
      section: "S03",
      label: "Depth Below Grade",
      unit: "m"
    },
    {
      id: "ground.basesimp.exposedPerimeter",
      legacyId: "h_26",
      defaultValue: 0, // 0 = not given: BASESIMP reports it missing (ground.basesimp)
      classification: "C",
      section: "S03",
      label: "Exposed Perimeter",
      unit: "m"
    },
    {
      id: "ground.basesimp.soilConductivity",
      legacyId: "l_26",
      defaultValue: 0.85, // BasementHLR's suggested value; F280 H.1-H.4 "Dry sand, loam, clay"
      classification: "C",
      section: "S03",
      label: "Soil Conductivity",
      unit: "W/mK"
    },
    {
      id: "ground.basesimp.waterTable",
      legacyId: "d_26b",
      defaultValue: 8, // BasementHLR's suggested value; F280 H.1-H.4 "Normal (7-10 m)"
      classification: "C",
      section: "S03",
      label: "Water Table Depth",
      unit: "m"
    },
    {
      id: "climate.coolingDays",
      legacyId: "m_19",
      defaultValue: 120,
      classification: "G",
      section: "S03",
      label: "Cooling Season Days"
    },
    {
      id: "climate.cooling.override",
      legacyId: "l_24",
      defaultValue: 24,
      // the Reference's own, 24 by default - never the Target's (Andy 2026-11-19: the code's 24 is the
      // Reference's default, not a lock; a value set on the Reference, or mirrored, wins)
      copyToReference: false,
      classification: "C",
      section: "S03",
      label: "Cooling Setpoint Override",
      unit: "°C"
    },
    {
      // S03 L.1.3's Air Density (m_22, Andy 2026-12-16: "This should be a switch - for the 140 scenarios - we
      // calibrate for it"; "yes to the switch"): "Sea level", every calculation's air before it (ρc 1.21 kJ/m³K), or
      // "Site elevation", the air at the weather station's elevation (climate.airDensity.ratio). The model's own,
      // set by the user under every engine; a file without it is sea level.
      id: "climate.airDensity.basis",
      legacyId: "m_22",
      defaultValue: "Sea level",
      classification: "C",
      section: "S03",
      label: "Air Density",
      validate: (v) => ["Sea level", "Site elevation"].includes(v)
    },
    {
      // S03 B.1.5: what the thermostat holds at S03's set points, read by S10's "ISO 52016-1 Hourly" only
      // (heating.hourly): "Operative" (O4's own, V14: the mean of the air and the room's surfaces) or "Air" (ASHRAE
      // 140 Class II, §12.2.1.13). The integration plan's item 5 (andy-rnd #32): a user choice, decided on the bill
      // cases; operative stays the default (2026-12-14: under air no bill ratio came closer; six moved further, four
      // stayed the same).
      id: "climate.thermostat.control",
      legacyId: "l_23",
      defaultValue: "Operative",
      classification: "C",
      section: "S03",
      label: "Thermostat Senses",
      validate: (v) => ["Operative", "Air"].includes(v)
    },
    // Editable-computed override: CDD is computed from climate lookup but
    // user can type a value (many Canadian cities have CDD24=666=unavailable).
    // Typing into d_21 routes here (recomputeForInput). Its own StateManager key
    // d_21o (2026-11-19): with none, every full recompute (an import, a mirror)
    // cleared the graph state and dropped the override, and the house CSV could
    // not carry it; d_21 itself holds the COMPUTED CDD, so syncing that back
    // would pin the city's value.
    {
      id: "climate.cooling.degreedays.userOverride",
      legacyId: "d_21o",
      // an empty Reference override is "none", never the Target's (populateReferenceModel)
      copyToReference: false,
      defaultValue: null,
      classification: "C",
      section: "S03",
      label: "CDD User Override"
    },
    // d_12, d_13: canonical inputs live in BuildingInfoNodes
    // (building.majorOccupancy, building.referenceStandard)
    // l_20, l_21: computed from the climate station (below, after
    // climate.station) - no longer inputs
  ];

  // ============================================================================
  // COMPUTATION NODES
  // ============================================================================

  const ClimateNodes = [
    // ========================================================================
    // CLIMATE STATION - the CWEC 2020 (else NASA POWER) station the cooling
    // reads (ClimateStation.js, ClimateStations.js). The id only; the station
    // itself loads on demand and the cooling node reads it from the cache.
    // ========================================================================
    // The air's density over sea level's (S03 m_22): 1 at "Sea level"; at "Site elevation" the weather station's
    // pressure over 101,325 Pa (ClimateStation.pressureAt, hypsometric, 8.4 km scale height; ρ ∝ p), the station the
    // engines' weather is (its own elevation, not the city table's l_22). Every OBJECTIVE air flow's heat, sensible
    // and latent, takes it (VentilationNodes d_121, VolumeMetricsNodes i_103, CoolingISO52016 / HourlyBalance via
    // b.airDensity); F280's own sheet keeps sea-level air. A station not yet loaded, or one without an elevation, is
    // refused: never sea level in its place.
    {
      id: "climate.airDensity.ratio",
      dependencies: ["climate.airDensity.basis", "climate.station"],
      classification: "G",
      section: "S03",
      label: "Air Density Ratio",
      compute: (inputs) => {
        if ((inputs["climate.airDensity.basis"] || "Sea level") !== "Site elevation") return 1;
        const CS = window.TEUI?.ClimateStation;
        const station = CS && inputs["climate.station"] ? CS.request(inputs["climate.station"]) : null;
        const elev = station?.meta?.elev;
        if (!Number.isFinite(elev)) return "Unavailable";
        return CS.pressureAt(elev) / 101325;
      }
    },
    {
      id: "climate.station",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Climate Station",
      compute: (inputs) => {
        const CS = window.TEUI?.ClimateStation;
        const province = String(inputs["climate.location.province"] || "").trim().toUpperCase();
        const city = String(inputs["climate.location.city"] || "").trim();
        return CS ? CS.stationFor(province, city) : null;
      }
    },

    // The location's latitude, degrees north (ClimateStations.js, from the NBC location's geocode): known as soon
    // as the location is, with no station to wait for. S09's lighting season reads it (S09-SCHEDULES §4.3).
    {
      id: "climate.location.latitude",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Latitude",
      compute: (inputs) => {
        const CS = window.TEUI?.ClimateStation;
        const province = String(inputs["climate.location.province"] || "").trim().toUpperCase();
        const city = String(inputs["climate.location.city"] || "").trim();
        return CS && CS.latitudeFor ? CS.latitudeFor(province, city) : null;
      }
    },

    // ========================================================================
    // SUMMER NIGHT MEAN (l_20) + SUMMER MEAN RH (l_21) - the station's own
    // June-August, day-weighted: the mean daily MINIMUM and the mean RH.
    // Were user inputs defaulting to 20.43 °C / 55.85 % (a GTA summer, Andy
    // 2026-10-30: "I did not have the resources to dig in to every single
    // climate location"); Andy 2026-11-04: "allow the Summer Night Mean and
    // Summer Mean RH fields to reflect the data ... They can cease to be
    // user-editable". Shown in S03 only - the cooling reads the station's
    // months itself (CoolingISO52016), so neither moves an energy number.
    // ========================================================================
    {
      id: "climate.cooling.nightTemp",
      legacyId: "l_20",
      dependencies: ["climate.station"],
      classification: "G",
      section: "S03",
      label: "Summer Night Mean (mean daily minimum, Jun-Aug)",
      unit: "°C",
      compute: (inputs) => summerMean(inputs["climate.station"], "t_min")
    },
    {
      id: "climate.cooling.seasonMeanRH",
      legacyId: "l_21",
      dependencies: ["climate.station"],
      classification: "G",
      section: "S03",
      label: "Summer Mean RH (Jun-Aug)",
      unit: "%",
      compute: (inputs) => summerMean(inputs["climate.station"], "rh_mean")
    },

    // ========================================================================
    // CLIMATE DATA LOOKUP NODES
    // ========================================================================
    {
      id: "climate.heating.degreedays",
      legacyId: "d_20",
      dependencies: [
        "climate.location.province",
        "climate.location.city",
        "climate.timeframe"
      ],
      classification: "G",
      section: "S03",
      label: "Heating Degree Days (HDD)",
      unit: "°C·days",
      compute: (inputs) => {
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const timeframe = inputs["climate.timeframe"];
        const data = getClimateData(province, city);

        if (!data) return "Unavailable"; // No climate data for this location

        const hdd = timeframe === "Future" ? data.HDD18_2021_2050 : data.HDD18;
        // 666 means unavailable in ClimateValues.js
        if (hdd === null || hdd === 666) {
          return "Unavailable";
        }
        return hdd;
      }
    },
    // Shown in S03 only (ghosted): no node reads CDD since the cooling need
    // became ISO 52016-1 on the climate station (CoolingNodes
    // ISO_DEPENDENCIES), so neither the future CDD nor the user override
    // below moves an energy number.
    {
      id: "climate.cooling.degreedays",
      legacyId: "d_21",
      dependencies: [
        "climate.location.province",
        "climate.location.city",
        "climate.timeframe",
        "climate.cooling.degreedays.userOverride"
      ],
      classification: "G",
      section: "S03",
      label: "Cooling Degree Days (CDD)",
      unit: "°C·days",
      compute: (inputs) => {
        // User override takes priority (many cities have CDD=unavailable)
        const override = inputs["climate.cooling.degreedays.userOverride"];
        if (override !== null && override !== undefined && override !== "") {
          const num = parseFloat(override);
          if (!isNaN(num) && num > 0) return num;
        }

        // Fall back to climate data lookup
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const timeframe = inputs["climate.timeframe"];
        const data = getClimateData(province, city);

        if (!data) return "Unavailable";

        const cdd = timeframe === "Future" ? data.CDD24_2021_2050 : data.CDD24;
        // 666 means unavailable in ClimateValues.js
        if (cdd === null || cdd === 666) {
          // Fall back to present if future unavailable
          if (timeframe === "Future" && data.CDD24 !== null && data.CDD24 !== 666) {
            return data.CDD24;
          }
          return "Unavailable";
        }
        return cdd;
      }
    },
    {
      id: "climate.temperature.coldest",
      legacyId: "d_23",
      dependencies: [
        "climate.location.province",
        "climate.location.city",
        "building.majorOccupancy"
      ],
      classification: "G",
      section: "S03",
      label: "Coldest Day Temperature",
      unit: "°C",
      compute: (inputs) => {
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const occupancy = inputs["building.majorOccupancy"];
        const data = getClimateData(province, city);

        // Care occupancies (B2, B3) design to January 1 %, others to 2.5 %: v3.046 REPORT!D23,
        // SEARCH("Care", D12). Before 2026-12-11 this read occupancy === "Care", which no option
        // in S02's list is ("B2-Care and Treatment", "B3-Detention Care & Treatment"), so every
        // building took 2.5 %. Reference reads this same node, as REFERENCE!D23 = REPORT!D23.
        const isCritical = String(occupancy || "").includes("Care");
        return designValue(data, isCritical ? "January_1" : "January_2_5");
      }
    },
    {
      id: "climate.temperature.hottest",
      legacyId: "d_24",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Hottest Day Temperature",
      unit: "°C",
      compute: (inputs) => {
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const data = getClimateData(province, city);

        return designValue(data, "July_2_5_Tdb");
      }
    },
    // The wet bulb coincident with d_24 (NBC C-2's July 2.5 %) - F280's Ho
    // for the design latent gain (cooling.latentLoadFactor)
    {
      id: "climate.temperature.hottestWetBulb",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Hottest Day Coincident Wet Bulb",
      unit: "°C",
      compute: (inputs) => {
        const data = getClimateData(
          inputs["climate.location.province"],
          inputs["climate.location.city"]
        );
        return designValue(data, "July_2_5_Twb");
      }
    },
    {
      id: "climate.elevation",
      legacyId: "l_22",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Elevation",
      unit: "m",
      compute: (inputs) => {
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const data = getClimateData(province, city);

        return designValue(data, "Elev ASL (m)");
      }
    },
    {
      id: "climate.temperature.winterAverage",
      legacyId: "d_25",
      dependencies: [
        "climate.location.province",
        "climate.location.city",
        "climate.heating.degreedays",
        "climate.coolingDays"
      ],
      classification: "G",
      section: "S03",
      label: "Winter Average Temperature",
      unit: "°C",
      // Excel D25 (Andy 2026-12-11): =IFERROR(VLOOKUP(H19, CANADA!A6:AJ699, 36, FALSE), 18 - (D20 / (365 - M19)))
      // CANADA is ClimateValues.js and its column AJ is Winter_Tdb_Avg; a location without one (Victoria
      // Region, Halifax Region, the ASHRAE 140 test sites) takes the second branch, as Excel does. Was a
      // fixed -7 (workplan O4-140, Q10).
      compute: (inputs) => {
        const province = inputs["climate.location.province"];
        const city = inputs["climate.location.city"];
        const data = getClimateData(province, city);
        const table = data?.Winter_Tdb_Avg;
        if (typeof table === "number" && table !== 666) return table;

        const hdd = inputs["climate.heating.degreedays"];
        if (isUnavailable(hdd)) return "Unavailable";
        const heatingDays = 365 - parseNum(inputs["climate.coolingDays"], NaN);
        if (!(heatingDays > 0)) return "Unavailable";
        return 18 - parseNum(hdd) / heatingDays;
      }
    },

    // ========================================================================
    // CLIMATE ZONE
    // ========================================================================
    {
      id: "climate.zone",
      legacyId: "j_19",
      dependencies: ["climate.heating.degreedays"],
      classification: "G",
      section: "S03",
      label: "Climate Zone",
      compute: (inputs) => zoneOf(inputs["climate.heating.degreedays"])
    },
    // The station's leakage-infiltration ratio N0 (M. H. Sherman, Energy and Buildings 10, 1986, Eq. 11), from its
    // own hourly year's temperature and wind (tools/climate/build_station_files.py lbl_n0): S12's N-factor (g_110)
    // is N0 x Sherman's height and shielding corrections. In place of LBL's map and of V3's climate-zone bands, which
    // had it backwards at both ends (Andy 2026-12-16: "can we 'roll our own' table ... Rather that relying on a
    // flaky map?"); set by the location, never by the user. The present year under every engine, so S03's h_20
    // does not reach it.
    {
      id: "climate.location.lblN0",
      dependencies: ["climate.location.province", "climate.location.city"],
      classification: "G",
      section: "S03",
      label: "Leakage-Infiltration Ratio N0 (station)",
      compute: (inputs) => {
        const CS = window.TEUI?.ClimateStation;
        const province = String(inputs["climate.location.province"] || "").trim().toUpperCase();
        const city = String(inputs["climate.location.city"] || "").trim();
        const n0 = CS && CS.lblN0For ? CS.lblN0For(province, city) : null;
        return typeof n0 === "number" ? n0 : "Unavailable";
      }
    },

    // ========================================================================
    // SETPOINTS
    // ========================================================================
    {
      id: "climate.heating.setpoint",
      legacyId: "h_23",
      dependencies: ["building.majorOccupancy", "building.referenceStandard"],
      classification: "C",
      section: "S03",
      label: "Heating Setpoint (energy)",
      unit: "°C",
      // The ENERGY set-point: what the annual model heats to. The DESIGN (sizing) set-point is
      // climate.heating.obcSetpoint (m_23), used by S15's peaks and S21 / F280. Andy 2026-11-18: separate
      // the two; critical occupancies keep the code's 22 °C ("We cannot over-ride that as it is a code
      // requirement"); PH is 20 °C, PHPP's own (it was 18, which no source gives).
      compute: (inputs) => {
        const occupancy = inputs["building.majorOccupancy"] || "Other";
        const standard = inputs["building.referenceStandard"] || "OBC SB-10";
        const isPH = standard && standard.toUpperCase().includes("PH");
        const isCare = occupancy.includes("Care");
        const isResidential = occupancy.includes("Residential");
        // Part 9 houses on a performance path: NBC's tiers and OBC's SB-12.
        const isPart9 = standard.startsWith("NBC T") || standard.startsWith("OBC SB12");

        // Care occupancies are critical under every standard: the code's 22 °C, never overridden.
        if (isCare) return 22;
        // Passive House: PHPP 9.6a's interior temperature winter, 20 °C (Verification sheet; its Check
        // sheet warns above 20).
        if (isPH) return 20;
        // Part 9 houses: 20 °C. NBC 2025 Sentence 9.36.6.4.(5): 20 °C in living spaces (19 °C in
        // basements). OBC SB-12's performance path uses EnerGuide's operating conditions (ERS v15.2
        // §4.6.2.2, Table 2: 21 °C day / 18 °C night, "a constant weighted average of 20 degrees
        // Celsius"; 19 °C basements). One zone here, so the living-space value. Not critical occupancy:
        // a Part 9 house is residential (Andy 2026-11-18).
        if (isResidential && isPart9) return 20;
        // Residential under Part 3 (OBC SB10, NECB): 22 °C. Not a critical occupancy (Andy 2026-12-11: "Part 3
        // residential is NOT critical but it is 22ºC"); care is.
        if (isResidential) return 22;
        return 18; // Default for other occupancies
      }
    },
    {
      id: "climate.heating.obcSetpoint",
      legacyId: "m_23",
      dependencies: ["building.majorOccupancy"],
      classification: "C",
      section: "S03",
      label: "OBC Heating Setpoint (Building Code Baseline; the DESIGN set-point)",
      unit: "°C",
      // The DESIGN (sizing) set-point: what the heating must hold at the outdoor design temperature.
      // NBC 2025 9.33.3.1.(1) and CSA F280-12 Cl. 4.2 both give 22 °C in living spaces. S15's peaks and
      // S21 / F280 read this; the annual model reads climate.heating.setpoint.
      compute: (inputs) => {
        const occupancy = inputs["building.majorOccupancy"] || "Other";

        // Building code baseline - no PH override
        // Use includes() to match values like "C-Residential", "D-Residential MURB", etc.
        // Residential (not a critical occupancy, Andy 2026-12-11) and care (critical) both design to 22 °C
        const designs22 =
          occupancy.includes("Residential") || occupancy.includes("Care");

        if (designs22) {
          return 22; // OBC requires 22°C for residential/care
        }
        return 18;
      }
    },
    {
      id: "climate.cooling.setpoint",
      legacyId: "h_24",
      dependencies: [
        "building.majorOccupancy",
        "climate.cooling.override",
      ],
      classification: "C",
      section: "S03",
      label: "Cooling Setpoint",
      unit: "°C",
      // Andy 2026-11-04: "users ROUTINELY crank cooling down by dragging Tset
      // for Cooling lower, resulting in higher ACTUAL cooling loads. The
      // over-ride is the best way to model this 'bad user' behaviour. It
      // should be allowed for the Target model, but the Reference model should
      // still use the hard-coded code-established value. I think a lower bound
      // of 18ºC is reasonable as that is what actual systems often cap at."
      // Was Excel H24=IF(L24>24, L24, 24): an override could only raise it.
      // Andy 2026-11-19 ("Yes"): the Reference's 24 is a DEFAULT, not a lock - the Reference reads its OWN
      // override (climate.cooling.override, 24 unless set on the Reference or mirrored from the Target:
      // copyToReference false). It returned 24 for the Reference whatever was set.
      compute: (inputs) => {
        const override = parseNum(inputs["climate.cooling.override"], 24);
        return Math.max(18, override);
      }
    },
    {
      id: "climate.cooling.nbcLimit",
      legacyId: "m_24",
      dependencies: [],
      classification: "C",
      section: "S03",
      label: "NBC Cooling Upper Limit",
      unit: "°C",
      compute: () => 26 // NBC standard upper limit
    },

    // ========================================================================
    // COMPLIANCE CHECKS
    // ========================================================================
    {
      id: "climate.heating.compliance",
      legacyId: "n_23",
      dependencies: [
        "climate.heating.setpoint",
        "climate.heating.obcSetpoint",
        "building.majorOccupancy",
        "building.referenceStandard"
      ],
      classification: "C",
      section: "S03",
      label: "Heating Compliance",
      compute: (inputs) => {
        const actual = parseNum(inputs["climate.heating.setpoint"], 21);
        const occupancy = inputs["building.majorOccupancy"] || "Other";
        const standard = inputs["building.referenceStandard"] || "";
        // A Part 9 house (NBC tiers, OBC SB-12) is modelled at the code's own energy set-point, 20 °C
        // (NBC 9.36.6.4.(5); SB-12 / EnerGuide); everything else is held to the design baseline.
        const part9House =
          occupancy.includes("Residential") && (standard.startsWith("NBC T") || standard.startsWith("OBC SB12"));
        const required = part9House ? 20 : parseNum(inputs["climate.heating.obcSetpoint"], 22);

        // Pass if actual >= required
        return actual >= required ? "✓" : "✗";
      }
    },
    {
      id: "climate.cooling.compliance",
      legacyId: "n_24",
      dependencies: ["climate.cooling.setpoint", "climate.cooling.nbcLimit"],
      classification: "C",
      section: "S03",
      label: "Cooling Compliance",
      compute: (inputs) => {
        const actual = parseNum(inputs["climate.cooling.setpoint"], 24);
        const limit = parseNum(inputs["climate.cooling.nbcLimit"], 26);

        // Pass if actual <= limit
        return actual <= limit ? "✓" : "✗";
      }
    },

    // ========================================================================
    // GROUND-FACING DEGREE DAYS
    // ========================================================================
    {
      id: "climate.groundFacing.hdd",
      legacyId: "d_22",
      dependencies: ["climate.heating.setpoint", "climate.coolingDays"],
      classification: "G",
      section: "S03",
      label: "Ground Facing HDD",
      unit: "°C·days",
      compute: (inputs) => {
        const heatingSetpoint = parseNum(inputs["climate.heating.setpoint"], 21);
        const coolingDays = parseNum(inputs["climate.coolingDays"], 120);
        const heatingDays = 365 - coolingDays;

        // GF HDD = (TsetHeat - 10) × heatingDays
        // 10°C is the assumed ground temperature
        return Math.round((heatingSetpoint - 10) * heatingDays);
      }
    },
    {
      id: "climate.groundFacing.cdd",
      legacyId: "h_22",
      dependencies: [
        "climate.cooling.setpoint",
        "climate.coolingDays",
        "building.capacitance.setting",
        "building.capacitance.percentage"
      ],
      classification: "G",
      section: "S03",
      label: "Ground Facing CDD",
      unit: "°C·days",
      compute: (inputs) => {
        // From Section03.js line 1832-1849: calculateGroundFacing()
        const coolingSetpoint = parseNum(inputs["climate.cooling.setpoint"], 24);
        const coolingDays = parseNum(inputs["climate.coolingDays"], 120);
        const capacitanceSetting = inputs["building.capacitance.setting"] || "Static";

        // Ground temp is 10°C
        const groundTemp = 10;

        let gfcdd;
        if (capacitanceSetting === "Static") {
          // Static: MAX(0, (10 - TsetCool) * DaysCooling)
          gfcdd = Math.max(0, (groundTemp - coolingSetpoint) * coolingDays);
        } else {
          // Capacitance mode: (10 - TsetCool) * DaysCooling (can be negative)
          gfcdd = (groundTemp - coolingSetpoint) * coolingDays;
        }

        return Math.round(gfcdd);
      }
    },

    // ========================================================================
    // TEMPERATURE CONVERSIONS
    // ========================================================================
    {
      id: "climate.temperature.coldestF",
      legacyId: "e_23",
      dependencies: ["climate.temperature.coldest"],
      classification: "G",
      section: "S03",
      label: "Coldest Day Temperature (Fahrenheit)",
      unit: "°F",
      compute: (inputs) => {
        const celsius = parseNum(inputs["climate.temperature.coldest"], -24);
        return Math.round((celsius * 9) / 5 + 32);
      }
    },
    {
      id: "climate.temperature.hottestF",
      legacyId: "e_24",
      dependencies: ["climate.temperature.hottest"],
      classification: "G",
      section: "S03",
      label: "Hottest Day Temperature (Fahrenheit)",
      unit: "°F",
      compute: (inputs) => {
        const celsius = parseNum(inputs["climate.temperature.hottest"], 34);
        return Math.round((celsius * 9) / 5 + 32);
      }
    },
    {
      id: "climate.temperature.winterAverageF",
      legacyId: "e_25",
      dependencies: ["climate.temperature.winterAverage"],
      classification: "G",
      section: "S03",
      label: "Winter Average Temperature (Fahrenheit)",
      unit: "°F",
      compute: (inputs) => {
        const celsius = parseNum(inputs["climate.temperature.winterAverage"], -7);
        // Note: e_25 is NOT rounded in legacy (unlike e_23/e_24)
        return (celsius * 9) / 5 + 32;
      }
    },

    // ========================================================================
    // SETPOINT FAHRENHEIT CONVERSIONS
    // ========================================================================
    {
      id: "climate.heating.setpointF",
      legacyId: "i_23",
      dependencies: ["climate.heating.setpoint"],
      classification: "C",
      section: "S03",
      label: "Heating Setpoint (Fahrenheit)",
      unit: "°F",
      compute: (inputs) => {
        const celsius = parseNum(inputs["climate.heating.setpoint"], 21);
        return Math.round((celsius * 9) / 5 + 32);
      }
    },
    {
      id: "climate.cooling.setpointF",
      legacyId: "i_24",
      dependencies: ["climate.cooling.setpoint"],
      classification: "C",
      section: "S03",
      label: "Cooling Setpoint (Fahrenheit)",
      unit: "°F",
      compute: (inputs) => {
        const celsius = parseNum(inputs["climate.cooling.setpoint"], 24);
        return Math.round((celsius * 9) / 5 + 32);
      }
    }
  ];

  // ============================================================================
  // REGISTRATION HELPER
  // ============================================================================

  /**
   * Register all climate nodes with a computation graph
   * @param {ComputationGraph} graph
   */
  function registerClimateNodes(graph) {
    // Register inputs
    for (const input of ClimateInputs) {
      graph.registerInput(input);
    }

    // Register computation nodes
    for (const node of ClimateNodes) {
      graph.registerNode(node);
    }

    console.log(
      `[ClimateNodes] Registered ${ClimateInputs.length} inputs and ${ClimateNodes.length} computation nodes`
    );
  }

  /**
   * Register climate fields with the FieldRegistry
   */
  function registerClimateFields() {
    const Registry = window.TEUI.FieldRegistry;
    if (!Registry) {
      console.warn("[ClimateNodes] FieldRegistry not available");
      return;
    }

    // Register inputs
    for (const input of ClimateInputs) {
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

    // Register computation nodes
    for (const node of ClimateNodes) {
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

  window.TEUI.ComputationNodes.Climate = {
    inputs: ClimateInputs,
    nodes: ClimateNodes,
    register: registerClimateNodes,
    registerFields: registerClimateFields
  };

  console.log("[ClimateNodes] Module loaded");
})();
