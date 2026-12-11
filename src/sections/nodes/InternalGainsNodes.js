/**
 * InternalGainsNodes.js - Internal Gains (Section 09)
 *
 * Calculates occupant, plug load, lighting, and equipment internal gains.
 * These feed into radiant gains utilization (S10) and cooling load (S14).
 *
 * Key fields:
 * - d_64: Activity level dropdown → g_64 watts/person
 * - d_65: Plug load density (W/m²) - COMPUTED from standard & building type
 * - d_66: Lighting density (W/m²) - INPUT
 * - d_67: Equipment density (W/m²) - COMPUTED from building type, efficiency, elevators
 * - g_67: Equipment efficiency spec dropdown
 * - d_68: Elevator presence dropdown
 * - h_64-h_67: Annual energy by category (kWh/yr)
 * - h_70: Plug/Light/Equipment subtotal (kWh/yr)
 * - i_71: Internal heating gains (kWh/yr)
 * - k_71: Internal cooling load (kWh/yr)
 */
(function () {
  "use strict";

  window.TEUI = window.TEUI || {};
  window.TEUI.ComputationNodes = window.TEUI.ComputationNodes || {};

  function parseNum(value, defaultVal = 0) {
    if (value === null || value === undefined || value === "N/A") return defaultVal;
    const num = parseFloat(String(value).replace(/,/g, ""));
    return isNaN(num) ? defaultVal : num;
  }

  // Activity level to watts/person mapping (from SCHEDULES-3037.csv G32:G43)
  const ACTIVITY_WATTS = {
    Relaxed: 96.71,
    Normal: 117.23,
    Active: 219.81,
    Hyperactive: 424.95,
  };

  // ... and their SENSIBLE share, W/person: Excel's SCHEDULES D32 / D34 / D39 / D43, "Human Heat Gain per Typical
  // Application", Btu/h x 0.29307107 (Relaxed = theater matinee 200, Normal = offices/hotels/apartments 215,
  // Active = factory light work 240, Hyperactive = factory heavy work / gymnasium 510 Btu/h). The latent rest
  // (E column) is the latent load's, never heat in a sensible balance (Andy 2026-12-11, O4-140 Q19: "we took pains
  // to separate these").
  const ACTIVITY_SENSIBLE_WATTS = {
    Relaxed: 200 * 0.29307107,
    Normal: 215 * 0.29307107,
    Active: 240 * 0.29307107,
    Hyperactive: 510 * 0.29307107,
  };

  // Equipment loads by occupancy type, efficiency and elevator presence (W/m²): OBJECTIVE's
  // "Occupancy-Based Equipment Loads by Specification Type" table, compiled from NREL building data
  // (ComStock, comstock.nrel.gov), the Commercial and Residential Energy Consumption Surveys (CBECS,
  // RECS), NRC's National Energy Code for Buildings (NECB), ASHRAE Standard 90.1, the ASHRAE
  // Handbook and the Building Performance Institute (BPI). These reflect
  // measured use; CSA F280's peak allowance (4 W/m², Cl. 6.2.5) is lower (Andy 2026-11-18).
  const EQUIPMENT_LOADS_TABLE = {
    "A-Assembly": {
      Regular: { Elevators: 9.0, "No Elevators": 7.0 },
      Efficient: { Elevators: 7.0, "No Elevators": 5.0 },
    },
    "B1-Detention": {
      Regular: { Elevators: 10.0, "No Elevators": 8.0 },
      Efficient: { Elevators: 8.0, "No Elevators": 6.0 },
    },
    "B2-Care": {
      Regular: { Elevators: 25.0, "No Elevators": 20.0 },
      Efficient: { Elevators: 18.0, "No Elevators": 15.0 },
    },
    "B3-DetentionCare": {
      Regular: { Elevators: 20.0, "No Elevators": 18.0 },
      Efficient: { Elevators: 14.0, "No Elevators": 12.0 },
    },
    "C-Residential": {
      Regular: { Elevators: 6.0, "No Elevators": 5.0 },
      Efficient: { Elevators: 4.0, "No Elevators": 3.0 },
    },
    "D-Business": {
      Regular: { Elevators: 10.0, "No Elevators": 7.0 },
      Efficient: { Elevators: 7.0, "No Elevators": 5.0 },
    },
    "E-Mercantile": {
      Regular: { Elevators: 15.0, "No Elevators": 12.0 },
      Efficient: { Elevators: 12.0, "No Elevators": 10.0 },
    },
    "F-Industrial": {
      Regular: { Elevators: 17.0, "No Elevators": 15.0 },
      Efficient: { Elevators: 10.0, "No Elevators": 8.0 },
    },
    Hotels: {
      Regular: { "No Elevators": 10, Elevators: 12 },
      Efficient: { "No Elevators": 7, Elevators: 9 },
    },
    Warehouses: {
      Regular: { "No Elevators": 4, Elevators: 6 },
      Efficient: { "No Elevators": 3, Elevators: 4 },
    },
    Restaurants: {
      Regular: { "No Elevators": 18, Elevators: 20 },
      Efficient: { "No Elevators": 15, Elevators: 18 },
    },
  };

  // ==========================================================================================================
  // THE LIGHTING SEASON (S09-SCHEDULES §4.3; Andy 2026-12-11: lighting "by schedule, because Winter lighting use
  // is higher than Summer by virtue of our latitude"; S1: S09's annual totals stay, the codes anchor the timing).
  // The year's lighting (h_66) is unchanged; it is spread over the days in proportion to the hours of darkness
  // inside the lit hours of the dwellings' NECB 2020 schedule, G or J (Tables A-8.4.3.2.(1)-G and -J; S7: only
  // a home's lighting answers the dark): each hour's fraction "ON" counts only while the sun is below the horizon at the location's latitude,
  // in solar time (declination after Cooper; no twilight, cloud or daylight saving). The heating season's share is
  // the days outside the cooling season: S03's cooling days (m_19), centred on the middle of June to September,
  // the workbook's own cooling season (SCHEDULES H4).
  // ==========================================================================================================
  // NECB 2020 Operating Schedules (Tables A-8.4.3.2.(1)-A to -K), the hours ending 1 a.m. ... midnight, as the
  // code states them: one 24-hour day where Monday to Sunday are alike, else { weekday, saturday, sunday }. A
  // station's year names no weekdays, so each kind is taken as its weekly mean, (5 x weekday + Saturday + Sunday) / 7
  // (S09-SCHEDULES §4.4). `darkness`: the lighting answers the dark (dwellings, Andy's S7 2026-12-11), its fraction
  // "ON" counting only while the sun is down; else the lighting runs on its fraction alone, whatever the sun does.
  // Only the schedules O4's occupancies use (S5, ruled 2026-12-11) are here.
  const SCHEDULES = {
    A: {
      label: "NECB 2020 Operating Schedule A (office, clinic, manufacturing, workshop, warehouse)",
      darkness: false,
      occupants: { weekday: [0, 0, 0, 0, 0, 0, 0.1, 0.7, 0.9, 0.9, 0.9, 0.5, 0.5, 0.9, 0.9, 0.9, 0.7, 0.3, 0.1, 0.1, 0.1, 0.1, 0, 0], saturday: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sunday: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      lighting: { weekday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.3, 0.8, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.8, 0.5, 0.3, 0.3, 0.1, 0.1, 0.05, 0.05], saturday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05], sunday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05] },
      receptacle: { weekday: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.3, 0.8, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.5, 0.3, 0.3, 0.2, 0.2, 0.2, 0.2], saturday: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2], sunday: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2] },
    },
    C: {
      label: "NECB 2020 Operating Schedule C (assembly, library, museum, theatre, retail)",
      darkness: false,
      occupants: { weekday: [0, 0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.5, 0.5, 0.7, 0.7, 0.7, 0.7, 0.8, 0.7, 0.5, 0.3, 0.3, 0, 0, 0, 0], saturday: [0, 0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.5, 0.6, 0.8, 0.9, 0.9, 0.9, 0.8, 0.7, 0.5, 0.2, 0.2, 0, 0, 0, 0], sunday: [0, 0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.5, 0.6, 0.8, 0.9, 0.9, 0.9, 0.8, 0.7, 0.5, 0, 0, 0, 0, 0, 0] },
      lighting: { weekday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.6, 0.5, 0.05, 0.05, 0.05, 0.05], saturday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.6, 0.5, 0.05, 0.05, 0.05, 0.05], sunday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05] },
      receptacle: { weekday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.6, 0.5, 0.05, 0.05, 0.05, 0.05], saturday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.6, 0.5, 0.05, 0.05, 0.05, 0.05], sunday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05] },
    },
    G: {
      label: "NECB 2020 Operating Schedule G (dwelling units: multi-unit residential, dormitory)",
      darkness: true,
      occupants: { weekday: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.7, 0.4, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9], saturday: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.7, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.7, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9], sunday: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.7, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.7, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9] },
      lighting: [0, 0, 0, 0, 0, 0.2, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.9, 0.9, 0.8, 0.6, 0.3],
      receptacle: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.8, 0.8, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.5, 0.2, 0.9, 0.9, 0.7, 0.5, 0.5, 0.5, 0.3],
    },
    H: {
      label: "NECB 2020 Operating Schedule H (hospital, penitentiary, police station)",
      darkness: false,
      occupants: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
      lighting: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
      receptacle: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
    },
    J: {
      label: "NECB 2020 Operating Schedule J (long-term care, dwelling units)",
      darkness: true,
      occupants: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.7, 0.6, 0.6, 0.7, 0.7, 0.6, 0.6, 0.7, 0.7, 0.7, 0.6, 0.6, 0.6, 0.7, 0.7, 0.8, 0.9, 0.9],
      lighting: [0.1, 0.1, 0.1, 0.1, 0.3, 0.5, 0.7, 0.7, 0.7, 0.7, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.6, 0.7, 0.7, 0.7, 0.7, 0.3, 0.1],
      receptacle: [0.1, 0.1, 0.1, 0.1, 0.2, 0.3, 0.4, 0.6, 0.6, 0.5, 0.5, 0.4, 0.4, 0.5, 0.5, 0.4, 0.4, 0.5, 0.6, 0.7, 0.7, 0.5, 0.3, 0.1],
    },
  };

  /** A kind's 24 hours as its weekly mean */
  function weeklyMean(p) {
    if (Array.isArray(p)) return p.slice();
    return p.weekday.map((w, i) => (5 * w + p.saturday[i] + p.sunday[i]) / 7);
  }

  // S02's major occupancy on NECB 2020 Table A-8.4.3.2.(2)-A (S09-SCHEDULES S5.1-S5.8, Andy 2026-12-11): the building
  // type it is read as, that type's operating schedule and peak receptacle load (W/m2). The schedule is the one S09's
  // gains follow; the type and its load give S09's comparison row (72, tranche 3, S1: shown beside S09's figures,
  // never as its energy, since the bills support S09's own totals).
  const NECB_BY_OCCUPANCY = [
    [/^A ?-/, { type: "Convention centre", schedule: "C", receptacleWm2: 2.5 }], // library, museum, theatres: C too
    [/^B1 ?-/, { type: "Penitentiary", schedule: "H", receptacleWm2: 2.5 }], // police station: H
    [/^B2 ?-/, { type: "Hospital", schedule: "H", receptacleWm2: 7.5 }],
    [/^B3 ?-/, { type: "Long-term care, dwelling units", schedule: "J", receptacleWm2: 1.5 }],
    [/^C ?- ?Residential/, { type: "Multi-unit residential", schedule: "G", receptacleWm2: 5 }], // dormitory: G
    [/^D ?-/, { type: "Office", schedule: "A", receptacleWm2: 7.5 }], // clinic, post office: A
    [/^E ?-/, { type: "Retail area", schedule: "C", receptacleWm2: 2.5 }],
    [/^F ?-/, { type: "Manufacturing facility", schedule: "A", receptacleWm2: 10 }], // workshop 10, warehouse 1: A
  ];
  function necbBasisFor(occupancy) {
    const occ = String(occupancy || "").trim();
    const hit = NECB_BY_OCCUPANCY.find(([re]) => re.test(occ));
    return hit ? hit[1] : null;
  }

  // The schedule S09's gains follow: the occupancy's (above); F280 Mode On keeps CSA F280's own gains, unscheduled;
  // g_68 "Flat" states every hour alike (S6), split by days; no occupancy chosen, no schedule.
  function scheduleFor(occupancy, f280Mode, choice) {
    if (f280Mode === "On") return null;
    if (choice === "Flat") return null;
    const basis = necbBasisFor(occupancy);
    return basis ? basis.schedule : null;
  }

  /** A schedule's full-load hours a year for one kind, on its weekly mean */
  function hoursPerYear(scheduleId, kind) {
    return weeklyMean(scheduleOf(scheduleId)[kind]).reduce((a, v) => a + v, 0) * 365;
  }

  // The sun below the horizon for how much of hour i (ending i + 1, solar time) on day d (1..365), at lat
  function darkness(phi, d, i) {
    const delta = ((23.45 * Math.PI) / 180) * Math.sin((2 * Math.PI * (284 + d)) / 365);
    const c = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(delta)));
    const half = (Math.acos(c) * 180) / Math.PI / 15;
    const lit = Math.max(0, Math.min(i + 1, 12 + half) - Math.max(i, 12 - half));
    return 1 - lit;
  }

  function scheduleOf(scheduleId) {
    const S = SCHEDULES[scheduleId];
    if (!S) throw new Error(`S09: no schedule "${scheduleId}"`);
    return S;
  }

  /** The schedule's hourly weights for the year (8760, hour k = day k div 24, hour ending k mod 24 + 1), each kind
   *  summing to 1, each on its weekly mean: the lighting by its fraction, x darkness at lat where the schedule
   *  answers the dark (lat then required); receptacles and occupants by their daily shape. */
  function hourlyWeights(scheduleId, lat) {
    const S = scheduleOf(scheduleId);
    if (S.darkness && !Number.isFinite(lat)) throw new Error(`S09: schedule ${scheduleId} needs the location's latitude`);
    const phi = (lat * Math.PI) / 180;
    const day = { lighting: weeklyMean(S.lighting), receptacle: weeklyMean(S.receptacle), occupants: weeklyMean(S.occupants) };
    const out = { lighting: new Float64Array(8760), receptacle: new Float64Array(8760), occupants: new Float64Array(8760) };
    const sum = { lighting: 0, receptacle: 0, occupants: 0 };
    for (let k = 0; k < 8760; k++) {
      const d = Math.floor(k / 24) + 1;
      const i = k % 24;
      const f = day.lighting[i];
      out.lighting[k] = f && S.darkness ? f * darkness(phi, d, i) : f;
      out.receptacle[k] = day.receptacle[i];
      out.occupants[k] = day.occupants[i];
      for (const key of Object.keys(sum)) sum[key] += out[key][k];
    }
    for (const key of Object.keys(sum)) if (sum[key] > 0) out[key].forEach((v, k) => (out[key][k] = v / sum[key]));
    return out;
  }
  const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const COOLING_SEASON_MID = (151 + 273) / 2; // 1 June starts at day 151.0, 30 September ends at 273.0

  /** Lighting by day for a schedule that answers the dark: { days: 365 weights, monthly: 12 shares of the year,
   *  heatingShare } at latitude `lat` (degrees north) with `coolingDays` of cooling season. */
  function lightingSeason(scheduleId, lat, coolingDays) {
    const S = scheduleOf(scheduleId);
    if (!S.darkness) throw new Error(`S09: schedule ${scheduleId}'s lighting does not follow the dark`);
    const phi = (lat * Math.PI) / 180;
    const lit = weeklyMean(S.lighting);
    const days = [];
    for (let d = 1; d <= 365; d++) {
      let w = 0;
      lit.forEach((f, i) => {
        if (f) w += f * darkness(phi, d, i);
      });
      days.push(w);
    }
    const total = days.reduce((s, w) => s + w, 0);
    const cd = Math.max(0, Math.min(365, coolingDays));
    const lo = COOLING_SEASON_MID - cd / 2;
    const hi = COOLING_SEASON_MID + cd / 2;
    let heating = 0;
    days.forEach((w, k) => {
      const cooled = Math.max(0, Math.min(k + 1, hi) - Math.max(k, lo)); // day k+1 spans [k, k+1]
      heating += w * (1 - cooled);
    });
    const monthly = [];
    let k = 0;
    for (const n of DAYS_IN_MONTH) {
      let s = 0;
      for (let j = 0; j < n; j++) s += days[k++];
      monthly.push(total > 0 ? s / total : 1 / 12);
    }
    return { days, monthly, heatingShare: total > 0 ? heating / total : (365 - cd) / 365 };
  }
  window.TEUI.LightingSeason = { lightingSeason, hourlyWeights, scheduleFor, necbBasisFor, hoursPerYear, weeklyMean, SCHEDULES };

  // Default equipment load if lookup fails
  const DEFAULT_EQUIPMENT_LOAD = 5.0;

  // CSA F280-12's internal gains (window.TEUI.F280Gains, F280ComplianceNodes.js), which S21 F280 Mode On
  // writes into S09 (Andy 2026-11-19: "as hardcodes (not user editable), so it is clear these are
  // calculated"): S09's plug load carries Cl. 6.2.5's one figure for lights, appliances and plug loads, so
  // lighting and equipment are 0; G.1.4 is Cl. 6.2.4's 70 W per person (the floor area: S02's conditioned area).
  const F280_GAINS = () => window.TEUI.F280Gains;
  const f280On = (inputs) => inputs["f280.mode"] === "On";

  /**
   * Format building type for lookup table key
   * From Section09.js formatBuildingTypeForLookup()
   */
  function formatBuildingTypeForLookup(rawType) {
    // If it's already in the right format, return it
    if (Object.keys(EQUIPMENT_LOADS_TABLE).includes(rawType)) {
      return rawType;
    }

    try {
      // Extract the category (e.g., "A - Assembly" -> "A")
      const categoryMatch = rawType.match(/^([A-F][0-9]?)\s*[-–]\s*/);
      if (categoryMatch) {
        const category = categoryMatch[1].trim();

        // Map category to lookup key
        if (category === "A") return "A-Assembly";
        if (category === "B1") return "B1-Detention";
        if (category === "B2") return "B2-Care";
        if (category === "B3") return "B3-DetentionCare";
        if (category === "C") return "C-Residential";
        if (category === "D") return "D-Business";
        if (category === "E") return "E-Mercantile";
        if (category === "F") return "F-Industrial";
      }

      // Try extracting just the first character as fallback
      if (rawType && rawType.length > 0) {
        const firstChar = rawType.charAt(0);
        if (firstChar === "A") return "A-Assembly";
        if (firstChar === "C") return "C-Residential";
        if (firstChar === "D") return "D-Business";
        if (firstChar === "E") return "E-Mercantile";
        if (firstChar === "F") return "F-Industrial";

        // Special case for B categories
        if (firstChar === "B") {
          if (rawType.includes("1") || rawType.includes("Detention")) {
            return "B1-Detention";
          } else if (
            rawType.includes("2") ||
            (rawType.includes("Care") && !rawType.includes("Detention"))
          ) {
            return "B2-Care";
          } else if (
            rawType.includes("3") ||
            (rawType.includes("Care") && rawType.includes("Detention"))
          ) {
            return "B3-DetentionCare";
          }
          return "B3-DetentionCare"; // Default B case
        }
      }
    } catch (e) {
      console.warn("[InternalGainsNodes] Error formatting building type:", e);
    }

    return "A-Assembly"; // Default fallback
  }

  function register(graph) {
    // ========================================================================
    // INPUTS - Section 09 user-editable values
    // ========================================================================
    const inputs = [
      { id: "internal.activityLevel", legacyId: "d_64", section: "S09", classification: "C", label: "Occupant Activity Level", defaultValue: "Normal" },
      // d_65 is now COMPUTED (see below)
      { id: "internal.lightingDensity", legacyId: "d_66", section: "S09", classification: "C", label: "Lighting Density (W/m²)", defaultValue: 1.5 },
      // d_67 is now COMPUTED (see below)
      { id: "internal.efficiencySpec", legacyId: "g_67", section: "S09", classification: "C", label: "Equipment Efficiency Spec", defaultValue: "Regular" },
      { id: "internal.elevators", legacyId: "d_68", section: "S09", classification: "C", label: "Elevator Presence", defaultValue: "No Elevators" },
      // g_68: the hours S09's gains follow (S09-SCHEDULES S6): the occupancy's NECB schedule, or Flat (every hour
      // alike, by days through the year), as ASHRAE 140's cases and other test buildings state them
      { id: "internal.schedule", legacyId: "g_68", section: "S09", classification: "C", label: "Gains Schedule", defaultValue: "NECB by occupancy" },
    ];

    graph.registerInputs(inputs);

    // ========================================================================
    // COMPUTED NODES - Lookup-based density values
    // ========================================================================

    // d_65: Plug Load Density (W/m²) - Computed from standard and building type
    // Formula from Section09.js lines 2320-2349:
    //   PH Classic/Plus/Premium → 2.1 W/m²
    //   PHIUS/EnerPHit/PH Low Energy → 5 W/m²
    //   Residential/Care occupancies → 5 W/m²
    //   Otherwise → 7 W/m²
    graph.registerNode({
      id: "internal.plugLoadDensity",
      legacyId: "d_65",
      section: "S09",
      classification: "C",
      dependencies: ["building.referenceStandard", "building.majorOccupancy", "f280.mode", "building.conditionedFloorArea"],
      label: "Plug Load Density (W/m²)",
      compute: (inputs) => {
        // F280 Mode On: Cl. 6.2.5's HGlae over the floor area, max(4 W/m2 x A, 800 W) / A
        if (f280On(inputs)) {
          const area = parseNum(inputs["building.conditionedFloorArea"]);
          if (!(area > 0)) return "Unavailable";
          return Math.max(F280_GAINS().laeWPerM2 * area, F280_GAINS().laeMinW) / area;
        }
        const standard = inputs["building.referenceStandard"] || "";
        const buildingType = inputs["building.majorOccupancy"] || "";

        // Priority 1: PH Classic/Plus/Premium → 2.1 W/m²
        if (["PH Classic", "PH Plus", "PH Premium"].some(std => standard.includes(std))) {
          return 2.1;
        }

        // Priority 2: PHIUS/EnerPHit/PH Low Energy → 5 W/m²
        if (["PHIUS", "EnerPHit", "PH Low Energy"].some(std => standard.includes(std))) {
          return 5;
        }

        // Priority 3: Residential/Care occupancies → 5 W/m²
        const isResidentialOrCare =
          buildingType.includes("C-Residential") || buildingType.includes("C - Residential") ||
          buildingType.includes("B1-Detention") || buildingType.includes("B1 - Detention") ||
          buildingType.includes("B2-Care") || buildingType.includes("B2 - Care") ||
          buildingType.includes("B3-Detention") || buildingType.includes("B3 - Detention");

        // Residential 5 W/m²: NECB 2020 Table A-8.4.3.2.(2)-B, "Dwelling units – general", PEAK receptacle
        // load on Operating Schedule G (10.6 full-load h/day, Table A-8.4.3.2.(1)-G). Per NECB it includes
        // the dwelling's major appliances (Note A-8.4.3.2.(2)); not cited until 2026-11-18 (Andy).
        return isResidentialOrCare ? 5 : 7;
      },
    });

    // d_67: Equipment Density (W/m²) - Computed from building type, efficiency, elevators
    // Formula from Section09.js equipmentLoadsTable lookup
    graph.registerNode({
      id: "internal.equipmentDensity",
      legacyId: "d_67",
      section: "S09",
      classification: "C",
      dependencies: ["building.majorOccupancy", "internal.efficiencySpec", "internal.elevators", "f280.mode"],
      label: "Equipment Density (W/m²)",
      compute: (inputs) => {
        if (f280On(inputs)) return 0; // F280 Cl. 6.2.5: in the plug load's HGlae
        const rawBuildingType = inputs["building.majorOccupancy"] || "A-Assembly";
        const efficiencyType = inputs["internal.efficiencySpec"] || "Regular";
        const elevatorStatus = inputs["internal.elevators"] || "No Elevators";

        const formattedType = formatBuildingTypeForLookup(rawBuildingType);

        // Lookup with fallbacks
        if (EQUIPMENT_LOADS_TABLE[formattedType]) {
          if (EQUIPMENT_LOADS_TABLE[formattedType][efficiencyType]) {
            const value = EQUIPMENT_LOADS_TABLE[formattedType][efficiencyType][elevatorStatus];
            if (value !== undefined) {
              return value;
            }
          }
        }

        return DEFAULT_EQUIPMENT_LOAD;
      },
    });

    // g_64: Activity level → watts/person (Sensible + Latent)
    graph.registerNode({
      id: "internal.occupants.wattsPerPerson",
      legacyId: "g_64",
      section: "S09",
      classification: "C",
      dependencies: ["internal.activityLevel", "f280.mode"],
      label: "Occupant Watts per Person (S+L)",
      compute: (inputs) => {
        if (f280On(inputs)) return F280_GAINS().personW; // F280 Cl. 6.2.4, sensible (its latent: Annex B)
        const level = inputs["internal.activityLevel"] || "Normal";
        return ACTIVITY_WATTS[level] || 117.23;
      },
    });

    // d_66 in effect: the user's lighting density, or 0 under F280 Mode On (Cl. 6.2.5: in the plug load's
    // HGlae). The input keeps the user's value for Off; S09 shows this one, locked, under On (Section21.js).
    graph.registerNode({
      id: "internal.lightingDensity.inEffect",
      section: "S09",
      classification: "C",
      dependencies: ["internal.lightingDensity", "f280.mode"],
      label: "Lighting Density in Effect (W/m²)",
      compute: (inputs) => (f280On(inputs) ? 0 : inputs["internal.lightingDensity"]),
    });

    // h_64: Occupant energy annual = (occupants × watts × annualHours) / 1000
    graph.registerNode({
      id: "internal.occupants.annual",
      legacyId: "h_64",
      section: "S09",
      classification: "C",
      dependencies: ["internal.occupants.wattsPerPerson", "occupancy.occupants", "occupancy.occupiedHours"],
      label: "Occupant Internal Gains (kWh/yr)",
      compute: (inputs) => {
        const watts = parseNum(inputs["internal.occupants.wattsPerPerson"], 117.23); // a 0 stays 0 (|| took it for missing)
        const occupants = parseNum(inputs["occupancy.occupants"], 4); // a 0 stays 0
        const hours = parseNum(inputs["occupancy.occupiedHours"], 4380);
        return (watts * occupants * hours) / 1000;
      },
    });

    // The occupants' SENSIBLE gains, kWh/yr: what the ISO 52016-1 monthly balances take (cooling always, heating
    // under S10's "ISO 52016-1"), so the latent is not counted as heat and again as F280 Annex B's latent load
    // (O4-140 Q19, Q20, 2026-12-11). h_64 keeps sensible + latent: the NRC heating gains (i_71) stay as calibrated
    // to the bills. Under F280 Mode On g_64 is already F280's sensible 70 W (Cl. 6.2.4).
    graph.registerNode({
      id: "internal.occupants.sensibleAnnual",
      section: "S09",
      classification: "C",
      dependencies: ["internal.activityLevel", "f280.mode", "occupancy.occupants", "occupancy.occupiedHours"],
      label: "Occupant Sensible Gains (kWh/yr)",
      compute: (inputs) => {
        const level = inputs["internal.activityLevel"] || "Normal";
        const watts = f280On(inputs)
          ? F280_GAINS().personW
          : (ACTIVITY_SENSIBLE_WATTS[level] ?? ACTIVITY_SENSIBLE_WATTS.Normal);
        const occupants = parseNum(inputs["occupancy.occupants"], 4); // a 0 stays 0
        const hours = parseNum(inputs["occupancy.occupiedHours"], 4380);
        return (watts * occupants * hours) / 1000;
      },
    });

    // h_65: Plug loads annual = (density × area × annualHours) / 1000
    graph.registerNode({
      id: "internal.plugLoads.annual",
      legacyId: "h_65",
      section: "S09",
      classification: "C",
      dependencies: ["internal.plugLoadDensity", "building.conditionedFloorArea", "occupancy.occupiedHours"],
      label: "Plug Load Internal Gains (kWh/yr)",
      compute: (inputs) => {
        const watts = parseNum(inputs["internal.plugLoadDensity"], 7);
        const area = parseNum(inputs["building.conditionedFloorArea"]) || 0;
        const hours = parseNum(inputs["occupancy.occupiedHours"], 4380);
        return (watts * area * hours) / 1000;
      },
    });

    // h_66: Lighting annual = (density × area × annualHours) / 1000
    graph.registerNode({
      id: "internal.lighting.annual",
      legacyId: "h_66",
      section: "S09",
      classification: "C",
      dependencies: ["internal.lightingDensity.inEffect", "building.conditionedFloorArea", "occupancy.occupiedHours"],
      label: "Lighting Internal Gains (kWh/yr)",
      compute: (inputs) => {
        const watts = parseNum(inputs["internal.lightingDensity.inEffect"], 1.5);
        const area = parseNum(inputs["building.conditionedFloorArea"]) || 0;
        const hours = parseNum(inputs["occupancy.occupiedHours"], 4380);
        return (watts * area * hours) / 1000;
      },
    });

    // h_67: Equipment annual = (density × area × annualHours) / 1000
    graph.registerNode({
      id: "internal.equipment.annual",
      legacyId: "h_67",
      section: "S09",
      classification: "C",
      dependencies: ["internal.equipmentDensity", "building.conditionedFloorArea", "occupancy.occupiedHours"],
      label: "Equipment Internal Gains (kWh/yr)",
      compute: (inputs) => {
        const watts = parseNum(inputs["internal.equipmentDensity"], 3); // F280 Mode On: 0, never 3
        const area = parseNum(inputs["building.conditionedFloorArea"]) || 0;
        const hours = parseNum(inputs["occupancy.occupiedHours"], 4380);
        return (watts * area * hours) / 1000;
      },
    });

    // The lighting season (above): { schedule, lat, monthly, heatingShare }. With no schedule, or a schedule whose
    // lighting does not follow the dark (A, C, H), by days, as before. null only where the schedule answers the
    // dark (G, J) and the location has no latitude.
    graph.registerNode({
      id: "internal.lighting.season",
      section: "S09",
      classification: "C",
      dependencies: [
        "climate.location.latitude",
        "climate.coolingDays",
        "building.majorOccupancy",
        "f280.mode",
        "internal.schedule",
      ],
      label: "Lighting Season (share by month; heating season's share)",
      compute: (inputs) => {
        const coolingDays = parseNum(inputs["climate.coolingDays"], 0);
        const schedule = scheduleFor(inputs["building.majorOccupancy"], inputs["f280.mode"], inputs["internal.schedule"]);
        // No schedule, or one whose lighting does not follow the dark (S7): the lighting's months by days, as before
        if (!schedule || !SCHEDULES[schedule].darkness) {
          return {
            schedule,
            lat: null,
            monthly: DAYS_IN_MONTH.map((n) => n / 365),
            heatingShare: (365 - Math.max(0, Math.min(365, coolingDays))) / 365,
          };
        }
        const lat = inputs["climate.location.latitude"];
        if (typeof lat !== "number" || !Number.isFinite(lat)) return null;
        const { monthly, heatingShare } = lightingSeason(schedule, lat, coolingDays);
        return { schedule, lat, monthly, heatingShare };
      },
    });

    // ========================================================================
    // SUBTOTAL AND SEASONAL SPLITS
    // ========================================================================

    // h_70: Plug/Light/Equipment subtotal (excludes occupants and DHW losses)
    graph.registerNode({
      id: "energy.plugLoads.subtotal",
      legacyId: "h_70",
      section: "S09",
      classification: "C",
      dependencies: ["internal.plugLoads.annual", "internal.lighting.annual", "internal.equipment.annual"],
      label: "Plug/Light/Equipment Subtotal (kWh/yr)",
      compute: (inputs) => {
        const plugs = parseFloat(inputs["internal.plugLoads.annual"]) || 0;
        const lighting = parseFloat(inputs["internal.lighting.annual"]) || 0;
        const equipment = parseFloat(inputs["internal.equipment.annual"]) || 0;
        return plugs + lighting + equipment;
      },
    });

    // i_71: Internal heating gains (heating season)
    // = (h_70 - h_66 + h_64 + d_54) × (365 - m_19) / 365 + i_66 (the lighting's own season, S09-SCHEDULES §4.3)
    graph.registerNode({
      id: "internal.heatingGains",
      legacyId: "i_71",
      section: "S09",
      classification: "C",
      dependencies: [
        "energy.plugLoads.subtotal",
        "internal.lighting.annual",
        "internal.lighting.heatingGain",
        "internal.occupants.annual",
        "waterHeating.systemLosses",
        "climate.coolingDays"
      ],
      label: "Internal Gains - Heating Season (kWh/yr)",
      compute: (inputs) => {
        const i66 = inputs["internal.lighting.heatingGain"];
        if (i66 === "Unavailable") return "Unavailable";
        const h70 = parseFloat(inputs["energy.plugLoads.subtotal"]) || 0;
        const h66 = parseFloat(inputs["internal.lighting.annual"]) || 0;
        const h64 = parseFloat(inputs["internal.occupants.annual"]) || 0;
        const d54 = parseFloat(inputs["waterHeating.systemLosses"]) || 0;
        const coolingDays = parseFloat(inputs["climate.coolingDays"]) || 0;
        const heatingFraction = (365 - coolingDays) / 365;
        return (h70 - h66 + h64 + d54) * heatingFraction + (parseFloat(i66) || 0);
      },
    });

    // k_71: Internal cooling load - the internal gains' share of the
    // unmitigated ISO 52016-1 monthly need (cooling.iso52016, CoolingNodes.js);
    // the gains run every month, annual x days / 365
    graph.registerNode({
      id: "internal.coolingLoad.occupants",
      legacyId: "k_71",
      section: "S09",
      classification: "C",
      dependencies: ["cooling.iso52016"],
      label: "Internal Gains - Cooling Season (kWh/yr)",
      compute: (inputs) => inputs["cooling.iso52016"]?.rows?.internal ?? 0,
    });

    // ========================================================================
    // DHW LOSSES + TOTAL ANNUAL
    // ========================================================================

    // h_69: DHW system losses (passthrough from d_54)
    graph.registerNode({
      id: "internal.dhwLosses.annual",
      legacyId: "h_69",
      section: "S09",
      classification: "C",
      dependencies: ["waterHeating.systemLosses"],
      label: "DHW System Losses (kWh/yr)",
      compute: (inputs) => parseFloat(inputs["waterHeating.systemLosses"]) || 0,
    });

    // h_71: Total annual internal gains (occupants + PLE subtotal + DHW losses)
    graph.registerNode({
      id: "internal.total.annual",
      legacyId: "h_71",
      section: "S09",
      classification: "C",
      dependencies: ["internal.occupants.annual", "energy.plugLoads.subtotal", "internal.dhwLosses.annual"],
      label: "Total Internal Gains (kWh/yr)",
      compute: (inputs) => {
        const h64 = parseFloat(inputs["internal.occupants.annual"]) || 0;
        const h70 = parseFloat(inputs["energy.plugLoads.subtotal"]) || 0;
        const h69 = parseFloat(inputs["internal.dhwLosses.annual"]) || 0;
        return h64 + h70 + h69;
      },
    });

    // ========================================================================
    // INDIVIDUAL SEASONAL SPLITS (heating = i_, cooling = k_)
    // heatingRatio = (365 - coolingDays) / 365
    // coolingRatio = coolingDays / 365
    // ========================================================================

    const gainRows = [
      { id: "occupants", legacySuffix: "64", annual: "internal.occupants.annual" },
      { id: "plugLoads", legacySuffix: "65", annual: "internal.plugLoads.annual" },
      { id: "lighting", legacySuffix: "66", annual: "internal.lighting.annual" },
      { id: "equipment", legacySuffix: "67", annual: "internal.equipment.annual" },
      { id: "dhwLosses", legacySuffix: "69", annual: "internal.dhwLosses.annual" },
    ];

    gainRows.forEach(({ id, legacySuffix, annual }) => {
      // Heating season split: by days, except the lighting, which takes its own season (S09-SCHEDULES §4.3).
      // Lighting with no latitude to place it is Unavailable, never split by days in its place.
      const lighting = id === "lighting";
      graph.registerNode({
        id: `internal.${id}.heatingGain`,
        legacyId: `i_${legacySuffix}`,
        section: "S09",
        classification: "C",
        dependencies: [annual, "climate.coolingDays", ...(lighting ? ["internal.lighting.season"] : [])],
        label: `${id} Heating Gain (kWh/yr)`,
        compute: (inputs) => {
          const annualVal = parseFloat(inputs[annual]) || 0;
          if (lighting) {
            if (!(annualVal > 0)) return 0;
            const season = inputs["internal.lighting.season"];
            return season && typeof season.heatingShare === "number" ? annualVal * season.heatingShare : "Unavailable";
          }
          const coolingDays = parseFloat(inputs["climate.coolingDays"]) || 0;
          return annualVal * (365 - coolingDays) / 365;
        },
      });

      // Cooling split: k_71's sensible part (the internal gains' share of the
      // ISO 52016-1 need) in proportion to this row's annual gain - the
      // internal total is h_70 + h_64 + d_54, and h_70 = h_65 + h_66 + h_67.
      // The occupants' latent (F280 Annex B, in k_71 too) is theirs alone.
      graph.registerNode({
        id: `internal.${id}.coolingGain`,
        legacyId: `k_${legacySuffix}`,
        section: "S09",
        classification: "C",
        dependencies: [
          annual,
          "internal.coolingLoad.occupants",
          "energy.plugLoads.subtotal",
          "internal.occupants.annual",
          "waterHeating.systemLosses",
          "cooling.iso52016",
        ],
        label: `${id} Cooling Gain (kWh/yr)`,
        compute: (inputs) => {
          const total =
            (parseFloat(inputs["energy.plugLoads.subtotal"]) || 0) +
            (parseFloat(inputs["internal.occupants.annual"]) || 0) +
            (parseFloat(inputs["waterHeating.systemLosses"]) || 0);
          const latent = inputs["cooling.iso52016"]?.latent?.people ?? 0;
          const own = id === "occupants" ? latent : 0;
          if (total <= 0) return own;
          const k71 = parseFloat(inputs["internal.coolingLoad.occupants"]) || 0;
          return ((k71 - latent) * (parseFloat(inputs[annual]) || 0)) / total + own;
        },
      });
    });

    // ========================================================================
    // PLE SUBTOTALS (i_70, k_70) - Plug/Light/Equipment only
    // ========================================================================

    graph.registerNode({
      id: "internal.pleSubtotal.heatingGain",
      legacyId: "i_70",
      section: "S09",
      classification: "C",
      dependencies: [
        "internal.plugLoads.heatingGain",
        "internal.lighting.heatingGain",
        "internal.equipment.heatingGain"
      ],
      label: "PLE Heating Subtotal (kWh/yr)",
      compute: (inputs) => {
        if (inputs["internal.lighting.heatingGain"] === "Unavailable") return "Unavailable";
        return (parseFloat(inputs["internal.plugLoads.heatingGain"]) || 0)
          + (parseFloat(inputs["internal.lighting.heatingGain"]) || 0)
          + (parseFloat(inputs["internal.equipment.heatingGain"]) || 0);
      },
    });

    graph.registerNode({
      id: "internal.pleSubtotal.coolingGain",
      legacyId: "k_70",
      section: "S09",
      classification: "C",
      dependencies: [
        "internal.plugLoads.coolingGain",
        "internal.lighting.coolingGain",
        "internal.equipment.coolingGain"
      ],
      label: "PLE Cooling Subtotal (kWh/yr)",
      compute: (inputs) => {
        return (parseFloat(inputs["internal.plugLoads.coolingGain"]) || 0)
          + (parseFloat(inputs["internal.lighting.coolingGain"]) || 0)
          + (parseFloat(inputs["internal.equipment.coolingGain"]) || 0);
      },
    });

    // ========================================================================
    // PERCENTAGES (j_ = heating%, l_ = cooling%)
    // ========================================================================

    gainRows.forEach(({ id, legacySuffix }) => {
      // Heating percentage
      graph.registerNode({
        id: `internal.${id}.heatingPercent`,
        legacyId: `j_${legacySuffix}`,
        section: "S09",
        classification: "C",
        dependencies: [`internal.${id}.heatingGain`, "internal.heatingGains"],
        label: `${id} Heating Gain %`,
        compute: (inputs) => {
          const gain = parseFloat(inputs[`internal.${id}.heatingGain`]) || 0;
          const total = parseFloat(inputs["internal.heatingGains"]) || 0;
          return total > 0 ? gain / total : 0;
        },
      });

      // Cooling percentage
      graph.registerNode({
        id: `internal.${id}.coolingPercent`,
        legacyId: `l_${legacySuffix}`,
        section: "S09",
        classification: "C",
        dependencies: [`internal.${id}.coolingGain`, "internal.coolingLoad.occupants"],
        label: `${id} Cooling Gain %`,
        compute: (inputs) => {
          const gain = parseFloat(inputs[`internal.${id}.coolingGain`]) || 0;
          const total = parseFloat(inputs["internal.coolingLoad.occupants"]) || 0;
          return total > 0 ? gain / total : 0;
        },
      });
    });

    // j_71: Total heating gains percentage (always 100%)
    graph.registerNode({
      id: "internal.total.heatingPercent",
      legacyId: "j_71",
      section: "S09",
      classification: "C",
      dependencies: [],
      label: "Total Heating Gain %",
      compute: () => 1.0,
    });

    // l_71: Total cooling gains percentage (always 100%)
    graph.registerNode({
      id: "internal.total.coolingPercent",
      legacyId: "l_71",
      section: "S09",
      classification: "C",
      dependencies: [],
      label: "Total Cooling Gain %",
      compute: () => 1.0,
    });

    // ========================================================================
    // ROW 72: THE NECB 2020 BASIS, FOR COMPARISON (S09-SCHEDULES tranche 3; S1: S09's totals stay, the code's figure
    // is shown beside them so a difference is seen, not hidden). Display only: nothing reads these.
    // ========================================================================

    // The building type the occupancy is read as (NECB 2020 Table A-8.4.3.2.(2)-A) and its schedule, or null
    graph.registerNode({
      id: "internal.necb.basis",
      section: "S09",
      classification: "C",
      dependencies: ["building.majorOccupancy"],
      label: "NECB 2020 building type and schedule",
      compute: (inputs) => necbBasisFor(inputs["building.majorOccupancy"]),
    });

    // d_72: the type's peak receptacle load, W/m2
    graph.registerNode({
      id: "internal.necb.receptacleDensity",
      legacyId: "d_72",
      section: "S09",
      classification: "C",
      dependencies: ["internal.necb.basis"],
      label: "NECB 2020 Peak Receptacle Load (W/m²)",
      compute: (inputs) => (inputs["internal.necb.basis"] ? inputs["internal.necb.basis"].receptacleWm2 : "N/A"),
    });

    // g_72: the type and its schedule, e.g. "Multi-unit residential (G)"
    graph.registerNode({
      id: "internal.necb.type",
      legacyId: "g_72",
      section: "S09",
      classification: "C",
      dependencies: ["internal.necb.basis"],
      label: "NECB 2020 Building Type (Schedule)",
      compute: (inputs) => {
        const b = inputs["internal.necb.basis"];
        return b ? `${b.type} (${b.schedule})` : "No occupancy";
      },
    });

    // h_72: the code's year for the same building: its receptacle load on its schedule's receptacle hours, and
    // S09's lighting density in effect on the schedule's lighting hours (Table -A gives illuminance, not a density)
    graph.registerNode({
      id: "internal.necb.annual",
      legacyId: "h_72",
      section: "S09",
      classification: "C",
      dependencies: ["internal.necb.basis", "building.conditionedFloorArea", "internal.lightingDensity.inEffect"],
      label: "NECB 2020 Receptacle + Lighting (kWh/yr)",
      compute: (inputs) => {
        const b = inputs["internal.necb.basis"];
        if (!b) return "N/A";
        const area = parseNum(inputs["building.conditionedFloorArea"]) || 0;
        const lighting = parseNum(inputs["internal.lightingDensity.inEffect"], 0);
        return (area * (b.receptacleWm2 * hoursPerYear(b.schedule, "receptacle") + lighting * hoursPerYear(b.schedule, "lighting"))) / 1000;
      },
    });

    // m_72: S09's plug, lighting and equipment (h_70) as a share of the code's figure
    graph.registerNode({
      id: "internal.necb.s09Share",
      legacyId: "m_72",
      section: "S09",
      classification: "C",
      dependencies: ["internal.necb.annual", "energy.plugLoads.subtotal"],
      label: "S09 ÷ NECB 2020",
      compute: (inputs) => {
        const code = inputs["internal.necb.annual"];
        if (typeof code !== "number" || !(code > 0)) return "N/A";
        return parseNum(inputs["energy.plugLoads.subtotal"]) / code;
      },
    });

    console.log("[InternalGainsNodes] Registered", inputs.length, "inputs and 41 computed nodes");
  }

  window.TEUI.ComputationNodes.InternalGains = { register };
  console.log("[InternalGainsNodes] Module loaded");
})();
