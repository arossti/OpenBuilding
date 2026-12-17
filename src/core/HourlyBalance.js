/**
 * HourlyBalance.js - O4's hourly heating balance with an explicit venting input (O4-VENTING):
 * O4's building object `b` (the one CoolingNodes' "cooling.iso52016" builds for the monthly
 * method) mapped onto ISO 52016-1's hourly network (HourlyISO52016.js) and stepped through the
 * station's year. The mapping is V13 (Andy, 2026-12-11), O4-VENTING §4.7:
 *
 *  - Opaque elements: each `b.air` row with opaque = true; U x (1 + thermal bridge %). Five
 *    nodes; conductances 6/R_c, 3/R_c, 3/R_c, 6/R_c with R_c = 1/U - 1/(h_ci + h_ri) - 1/(h_ce +
 *    h_re), so the element's U is kept; all of its kappa_m at the inside node (class I).
 *    Roof: h_ci 5, sky view 1, the horizontal's sun. Wall: h_ci 2.5, sky view 0.5, the sun on its
 *    facing ("Average" = the mean of the 8 verticals). Exposed floor: h_ci 0.7, no sun, no sky.
 *    A ceiling under a vented attic (tilt "attic", S11 atticCeiling): a roof's h_ci 5, no sun, no sky.
 *    A wall facing "Garage": no sun, no sky (as monthGains). Absorptance b.aSol (S10 d_82, the opaque
 *    surfaces' outer face, one value for the building; ISO's default 0.6).
 *  - Windows and doors: each `b.air` row with opaque = false; two nodes, no capacity, no
 *    absorbed sun; sky view 1 under a roof (a skylight), 0.5 in a wall, 0 to a garage. The sun
 *    through glass comes from `b.glazing` (S10's rows), as in the monthly method: A x SHGC x
 *    (1 - shading %) x (1 - dirt %) x the hour's sun on its facing, entering the zone directly (a
 *    row without dirt is clean). The shading % is S10's summer % on a day of S03's cooling days
 *    (`b.summerDays`, m_19, centred on day 212: WindowShading.summerOf, the season S10's seasonal
 *    shade and S09's lighting take), its winter % on every other day (the review of #259: the winter
 *    % alone had held all year). A row whose two differ needs b.summerDays, else it is refused. A row with a shading geometry (`shade`: its glass's
 *    W and H, and any reveal, overhang and fins, WindowShading.js) takes its own sun instead,
 *    hour by hour, the beam cut by the shadow and the diffuse by the sky and ground hidden, and
 *    no winter %: the geometry governs every season (Andy 2026-12-13). It needs a vertical compass
 *    facing and `solar.parts` (SolarISO52010.hourlyParts); either missing is refused by name.
 *  - Ground rows (`b.ground`): an element whose outside node sits at the station's annual mean
 *    air (RULED 2026-12-11) through the outside film 1/(h_ce + h_re), so its U is kept; h_ci 0.7
 *    for a slab, 2.5 for a wall below grade; class I as above.
 *  - kappa_m: the building's capacity is the monthly balance's, S05's typology C_m (O4's
 *    CM_PER_AREA, J/m2K of FLOOR) x the floor area (Andy 2026-12-13); C_int takes 10,000 J/m2K x
 *    floor area of it and the rest is spread over the opaque and ground elements by area, at each
 *    one's inside node. ISO 52016-1's per-element classes (kappa_m 50 / 75 / 110 / 175 / 250 kJ/m2K
 *    of ELEMENT area) are not used: on a North American house, with 2 to 3 m2 of envelope per m2 of
 *    floor, they gave 1.5 to 1.8 times the capacity the same typology gives the monthly balance (ASHRAE
 *    140's light and heavy houses, O4-140), so the two methods disagreed on the same building.
 *  - The sun through the glass: f_sol_c 0.1 of it to the air; the rest to the opaque and ground
 *    elements by area, none to a window or door. CoolingISO52016's SOL_OUT (2 %) of the GLASS's sun
 *    leaves back through it, taken off each row first (solarFactor; plan item 3a, Andy 2026-12-14),
 *    never a door's nor a frame's, as in the monthly balance (the review of #258).
 *  - C_int 10,000 J/m2K x floor area; H_tb 0 (in the U); H_ve the leakage (AIM-2's heating
 *    season rate in F280 Mode, as S12's i_103, else the N-factor's) plus ventilation x (1 -
 *    recovery), constant; internal gains flat (V6, sensible only); the workbook's
 *    coefficients (h_ri 5.13, h_ce 20, h_re 4.14, sky 11 K, f_int_c 0.4, f_sol_c 0.1, f_H_c 0.5).
 *  - Control on the operative temperature (V14): heat to `b.heatingSetpoint` (S03 h_23);
 *    vent to `b.setpoint` (S03's cooling set point h_24, V5) when the outdoor air is cooler;
 *    with opts.cooling, cool mechanically to the same `b.setpoint` (h_24, with S03's override
 *    l_24) when venting cannot hold it. opts.heating false runs without heating (ASHRAE 140's
 *    separate cooling run, §12.2.1.14).
 *  - The cooling year (coolingYear, O5-V9, Andy 2026-12-17): heating and cooling in one year, three runs from one
 *    build, as the monthly balance's three (CoolingISO52016.annual). The heat recovery is bypassed in an hour when
 *    the room is above `b.setpoint` and the outdoor air is below it (opts.bypass: the hour's H_ve_bypass, the
 *    ventilation at its whole flow; the monthly balance's rule, recovery on the hot hours only). The summer boost
 *    (S13 l_119, `b.boost`; opts.boost) adds its extra flow, (boost - 1) x the ventilation rate with no recovery,
 *    in an hour when the room is above the set point and the outdoor air is cooler than it and drier than indoors
 *    (opts.wIn, g/kg: the hours ClimateStation.freeCooling counts). The run with no recovery (opts.recovery false)
 *    has it off in the hot hours too, with the room above the set point. A glazing row with no shading geometry
 *    takes S10's summer % all year there (opts.season "summer"; Andy 2026-12-17: "Yes, summer % all year"), as the
 *    monthly cooling balance does, so its heating is not the heating year's: f_C takes the heating year's months.
 *  - The heating's convective share, ISO 52016-1's f_H_c (opts.heatingConvective, 0 to 1): the part of the heating
 *    that goes to the room air; the rest goes to the room's surfaces by area, as the radiant internal gains do.
 *    0.5 where not given (the EPB workbook's, O4's since Phase 2). ASHRAE 140 §12.2.1.13 states a 100 % convective
 *    air system: 1. On the 140 kit, air thermostat (2026-12-16, main fa4f62a): 0.5 put every heating case above
 *    the reference programs' mean (+10.1 % on average, 13 of 21 within their range); 1 with the interior walls
 *    below gives -0.8 %, 21 of 21 within. Radiant heat warms the surfaces above the air an air thermostat holds,
 *    and the envelope loses from its surfaces.
 *  - Interior partitions (opts.partitionArea, m2 of partition surface facing the room, BOTH faces counted; none
 *    where not given): one adiabatic element (ISO's AD), half the partition with no heat through its middle. It
 *    takes its share of the capacity, of the radiant gains and of the sun through the glass by area, as the opaque
 *    elements do, and loses none of it outdoors. The building's capacity is unchanged (C_m x floor area), spread
 *    over more surface. ASHRAE 140 §12.2.1.6: the interior walls' mass "shall be" modelled; every Class II case has
 *    1,024 ft2 of them (Table 12-3, one side: 190.26 m2 of surface).
 *
 * The year is preceded by its own December as warm-up, from 20 C (as the EPB workbook).
 * A window whose U leaves less than a pane's resistance after its surface films (1/U - films
 * below 0.003 m2K/W, U above about 5.7 W/m2K: a single pane, as 140's, or a renovation's) keeps
 * its stated U (O4-140 Q25, Andy 2026-12-11): its pane takes 0.003 m2K/W (3 mm of glass) and its
 * four film coefficients rise together to give the rest. Each is named in the result
 * (`filmsYield`). Any other element whose U leaves no room for its films is refused, by name.
 */
(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  root.TEUI = root.TEUI || {};

  const HOURS = 8760;
  const WARM = 744; // December
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const RHO_C = 1.21; // W/K per L/s at sea level, as CoolingISO52016
  // × b.airDensity, S03's Air Density switch (m_22, Andy 2026-12-16; CoolingISO52016 airOf): 1 at sea level
  const rhoC = (b) => RHO_C * (b && Number.isFinite(b.airDensity) ? b.airDensity : 1);
  const H_RI = 5.13;
  const H_CE = 20;
  const H_RE = 4.14;
  const H_CI = { roof: 5, wall: 2.5, floor: 0.7 };
  const C_INT = 10000; // J/m2K of floor: the air and furnishings (ISO 52016-1 default)
  const F_H_C = 0.5; // the heating's convective share where opts.heatingConvective gives none (the EPB workbook's)
  const R_PARTITION = 0.1; // m2K/W, half an interior partition: its nodes but the inside one hold no heat
  // The share of the sun through the glass that leaves by it again: about 2 % (Andy 2026-12-14, plan item 3a), as
  // ASHRAE 140's Table 12-3 gives a house (L100A: 0.0226). Stated, not derived: a window's share of the inside area
  // times its glass's g (1.6 to 6 % on the case studies, 13 % on 09) counts the sun as if it met the glass before
  // the floor that first absorbs it.
  const SURFACE = {
    North: "sol_N",
    NorthEast: "sol_NE",
    East: "sol_E",
    SouthEast: "sol_SE",
    South: "sol_S",
    SouthWest: "sol_SW",
    West: "sol_W",
    NorthWest: "sol_NW",
    Skylight: "sol_H",
    Horizontal: "sol_H"
  };
  const VERTICALS = ["sol_N", "sol_NE", "sol_E", "sol_SE", "sol_S", "sol_SW", "sol_W", "sol_NW"];
  // a vertical compass facing's azimuth (ISO 52010-1: from south, positive east), for a window's own shade
  const AZIMUTH = {
    North: 180,
    NorthEast: 135,
    East: 90,
    SouthEast: 45,
    South: 0,
    SouthWest: -45,
    West: -90,
    NorthWest: -135
  };

  /**
   * A glazing row's sun through its own shade (WindowShading.js), W/m2 of glass by hour; refused by name
   * where it cannot be computed (no quiet fallback to the unshaded sun).
   */
  function shadedSun(g, solar) {
    const az = AZIMUTH[g.orientation];
    if (az === undefined) {
      throw new Error(
        `HourlyBalance: ${g.key} has a shading geometry but faces "${g.orientation}": only a vertical compass facing takes one`
      );
    }
    if (!solar.parts) {
      throw new Error(`HourlyBalance: ${g.key} has a shading geometry; the solar needs its parts (SolarISO52010.hourlyParts)`);
    }
    const WS = root.TEUI.WindowShading;
    if (!WS) throw new Error(`HourlyBalance: ${g.key} has a shading geometry, but WindowShading.js is not loaded`);
    try {
      return WS.hourly(g.shade, SURFACE[g.orientation], az, solar.parts).sun;
    } catch (e) {
      throw new Error(`HourlyBalance: ${g.key}: ${e.message}`);
    }
  }

  /** The hour's sun on a facing, W/m2: a Float64Array(8760), or null for none. */
  function sunOn(solar, orientation) {
    if (orientation === "Garage") return null;
    const key = SURFACE[orientation];
    if (key) return solar[key];
    const avg = new Float64Array(HOURS);
    for (const k of VERTICALS) for (let i = 0; i < HOURS; i++) avg[i] += solar[k][i] / VERTICALS.length;
    return avg;
  }

  // A window's least R_c: one pane, 3 mm of glass at 1 W/mK (Q25)
  const R_PANE = 0.003;

  function element(name, kind, A, U, hci, fSky, sun, kappa, yielded, aSol = 0) {
    const films = 1 / (hci + H_RI) + 1 / (H_CE + H_RE);
    let rc = 1 / U - films;
    let y = 1;
    if (kind === "W" && !(rc > R_PANE) && U > 0) {
      // Q25: the stated U holds; the films yield in proportion, the pane keeps R_PANE
      y = films / (1 / U - R_PANE);
      rc = R_PANE;
      if (yielded) yielded.push({ name, U, filmScale: y });
    }
    if (!(rc > 0)) {
      throw new Error(`HourlyBalance: ${name}: U ${U.toFixed(3)} W/m2K leaves no resistance after its surface films`);
    }
    const base = {
      name,
      A,
      U,
      h_ci: hci * y,
      h_ri: H_RI * y,
      h_ce: H_CE * y,
      h_re: H_RE * y,
      F_sk: fSky,
      R_c: rc
    };
    if (kind === "W") {
      return { ...base, subtype: "W", n_nodes: 2, h_pl: [1 / rc], kappa_pl: [0, 0], a_sol_pl: [0, 0], tau_sol: 0, sun };
    }
    return {
      ...base,
      subtype: kind,
      n_nodes: 5,
      h_pl: [6 / rc, 3 / rc, 3 / rc, 6 / rc],
      kappa_pl: [0, 0, 0, 0, kappa],
      a_sol_pl: [sun ? aSol : 0, 0, 0, 0, 0],
      tau_sol: 0,
      sun
    };
  }

  /**
   * Build the network and the year's hours. station: ClimateStation's { months, hourly: { t } };
   * solar: SolarISO52010.hourly(meta, sol), W/m2 per facing, with `parts` (hourlyParts) where a glazing
   * row carries a shading geometry. opts.ventilation = false drops
   * ventilation (S14's d_128). opts.wIn (g/kg, the indoor humidity ratio): with it and a summer boost above 1
   * (b.boost), each hour carries the boost's extra conductance, H_ve_boost, where the outdoor air is cooler than
   * b.setpoint and drier than opts.wIn (station.hourly.w), else 0; without it no hour carries any.
   * opts.season "summer": a glazing row with no shading geometry takes S10's summer % on every day of the year
   * (the cooling year, O5-V9 ruling 4), and b.summerDays is not read.
   * Returns { model, hours, filmsYield } for HourlyISO52016.runIdeal.
   */
  function build(b, station, solar, opts = {}) {
    const H = root.TEUI.HourlyISO52016;
    const ISO = root.TEUI.CoolingISO52016;
    if (!(b.aSol > 0 && b.aSol <= 1)) throw new Error(`HourlyBalance: b.aSol (S10 d_82, opaque solar absorptance) is ${b.aSol}`);
    const cm = ISO.cmOf(b);
    if (!(cm > C_INT)) {
      throw new Error(
        `HourlyBalance: the thermal mass C_m ${cm / 1000} kJ/m²K (S05, "${b.typology}") is not above C_int's ${C_INT / 1000}`
      );
    }
    if (!(b.floorArea > 0)) throw new Error(`HourlyBalance: the floor area is ${b.floorArea}`);
    // f_H_c: named when it is not a share (no quiet fallback to 0.5 for a value that was given)
    const fHc = opts.heatingConvective === undefined ? F_H_C : opts.heatingConvective;
    if (!(typeof fHc === "number" && fHc >= 0 && fHc <= 1)) {
      throw new Error(`HourlyBalance: the heating's convective share (opts.heatingConvective) is ${opts.heatingConvective}: 0 to 1`);
    }
    const partitionArea = opts.partitionArea === undefined ? 0 : opts.partitionArea;
    if (!(typeof partitionArea === "number" && partitionArea >= 0 && Number.isFinite(partitionArea))) {
      throw new Error(`HourlyBalance: the interior partitions' surface (opts.partitionArea) is ${opts.partitionArea}: m2, 0 or more`);
    }
    // the monthly balance's capacity, C_m x floor area, less C_int, over the massive elements by area: the opaque
    // and ground elements, and the interior partitions' surface where given
    const massiveArea =
      b.air.filter((e) => e.opaque && e.A > 0).reduce((s, e) => s + e.A, 0) +
      b.ground.filter((e) => e.A > 0).reduce((s, e) => s + e.A, 0) +
      partitionArea;
    if (!(massiveArea > 0)) throw new Error("HourlyBalance: no opaque or ground element to carry the thermal mass");
    const kappa = ((cm - C_INT) * b.floorArea) / massiveArea;
    const tb = 1 + b.tbPercent / 100;
    const tYear = station.months.t_mean.reduce((s, t, m) => s + t * DAYS[m], 0) / 365;

    const elements = [];
    const filmsYield = [];
    for (const e of b.air) {
      if (!(e.A > 0)) continue;
      const U = e.U * tb;
      const garage = e.orientation === "Garage";
      if (e.opaque) {
        if (e.tilt === "roof") elements.push(element(e.key, "OP", e.A, U, H_CI.roof, 1, solar.sol_H, kappa, null, b.aSol));
        // a ceiling under a vented attic: heat flows up, as a roof's, but the attic over it takes the sun and the sky
        else if (e.tilt === "attic") elements.push(element(e.key, "OP", e.A, U, H_CI.roof, 0, null, kappa));
        else if (e.tilt === "floor") elements.push(element(e.key, "OP", e.A, U, H_CI.floor, 0, null, kappa));
        else
          elements.push(
            element(e.key, "OP", e.A, U, H_CI.wall, garage ? 0 : 0.5, sunOn(solar, e.orientation || "Average"), kappa, null, b.aSol)
          );
      } else {
        const roof = e.tilt === "roof";
        elements.push(
          element(e.key, "W", e.A, U, roof ? H_CI.roof : H_CI.wall, roof ? 1 : garage ? 0 : 0.5, null, 0, filmsYield)
        );
      }
    }
    for (const e of b.ground) {
      if (!(e.A > 0)) continue;
      if (e.type !== "slabOnGrade" && e.type !== "wallsBelowGrade") {
        throw new Error(`HourlyBalance: ground row ${e.key} has no type (slabOnGrade | wallsBelowGrade)`);
      }
      const hci = e.type === "slabOnGrade" ? H_CI.floor : H_CI.wall;
      const el = element(e.key, "GR", e.A, e.U * tb, hci, 0, null, kappa);
      el.theta_gr = tYear;
      el.R_gr_ve = 1 / (H_CE + H_RE);
      elements.push(el);
    }
    if (partitionArea > 0) {
      // Half the partition, both of whose faces are in the room: no heat crosses its middle (ISO's AD, which has no
      // outdoor side). Only its inside node holds heat, as every element here, so R_PARTITION moves no result.
      elements.push({
        name: "partitions",
        A: partitionArea,
        U: 0,
        h_ci: H_CI.wall,
        h_ri: H_RI,
        h_ce: 0,
        h_re: 0,
        F_sk: 0,
        R_c: R_PARTITION,
        subtype: "AD",
        n_nodes: 5,
        h_pl: [6 / R_PARTITION, 3 / R_PARTITION, 3 / R_PARTITION, 6 / R_PARTITION],
        kappa_pl: [0, 0, 0, 0, kappa],
        a_sol_pl: [0, 0, 0, 0, 0],
        tau_sol: 0,
        sun: null
      });
    }

    const A_tot = elements.reduce((s, e) => s + e.A, 0);
    // The sun through the glass (O4-140 Addendum 19, plan item 3a, Andy 2026-12-14): its radiant share lands on
    // the massive elements by area, never on a window or door, whose nodes hold no heat (ISO spreads it over every
    // inside surface, so a pane took its share by area and lost most of it outdoors). What leaves back through
    // the glass is stated instead, on each row's glass (solarFactor's out, below).
    const solShare = elements.map((e) => (e.subtype === "W" ? 0 : e.A / massiveArea));
    const zone = {
      A_use: b.floorArea,
      C_int: C_INT * b.floorArea,
      A_tot,
      h_ri_mn: H_RI,
      H_tb: 0,
      f_int_c: 0.4,
      f_sol_c: 0.1,
      sol_share: solShare,
      f_H_c: fHc,
      f_C_c: 1,
      delta_theta_er: 11,
      phi_H_avail: Infinity,
      phi_C_avail: Infinity
    };
    const model = H.model(zone, elements);

    const ventLs = opts.ventilation === false ? 0 : b.ventLs;
    const H_ve = rhoC(b) * (ventLs * (1 - b.hrvPercent / 100) + (b.heatLeakLs ?? b.leakLs));
    // the same with the heat recovery bypassed (opts.bypass, O5-V9): the ventilation at its whole flow
    const H_ve_bypass = rhoC(b) * (ventLs + (b.heatLeakLs ?? b.leakLs));
    // the summer boost's extra flow (S13 l_119, O5-V9), no recovery: only in the hours it qualifies, and only where
    // the caller states the indoor humidity (coolingYear); any other year's hours carry 0 and read no boost
    const boostOn = b.boost > 1 && ventLs > 0 && Number.isFinite(opts.wIn);
    if (boostOn && !(station.hourly.w && station.hourly.w.length === HOURS)) {
      throw new Error("HourlyBalance: the summer boost (S13 l_119) needs the station's hourly humidity (station.hourly.w)");
    }
    if (boostOn && !Number.isFinite(b.setpoint)) {
      throw new Error("HourlyBalance: the summer boost (S13 l_119) needs the cooling set point (S03 h_24)");
    }
    const H_boost = boostOn ? rhoC(b) * (b.boost - 1) * ventLs : 0;
    // By hour where S09 gives its schedule (internalHourly, S09-SCHEDULES tranche 2): each kind on its profile,
    // the DHW losses flat. Else flat within a month where S09 gives months (internalMonthsKWh), else flat all year.
    const monthsInt = Array.isArray(b.internalMonthsKWh) ? b.internalMonthsKWh : null;
    const IH = b.internalHourly;
    let phiIntAt;
    if (IH) {
      const LS = root.TEUI.LightingSeason;
      if (!LS)
        throw new Error(
          "HourlyBalance: S09's schedule given, but LightingSeason (InternalGainsNodes.js) is not loaded"
        );
      const W = LS.hourlyWeights(IH.schedule, IH.lat);
      phiIntAt = (k) =>
        1000 *
          (IH.lightingKWh * W.lighting[k] + IH.receptacleKWh * W.receptacle[k] + IH.occupantsKWh * W.occupants[k]) +
        (IH.flatKWh * 1000) / HOURS;
    } else {
      phiIntAt = (k) => {
        const month = S.hourOf(k).month + 1;
        return monthsInt ? (monthsInt[month - 1] * 1000) / (DAYS[month - 1] * 24) : (b.internalKWh * 1000) / HOURS;
      };
    }
    // F_w (CoolingISO52016 F_W, ISO 52016-1 Table B.22): the hourly balance is an ISO 52016-1 path, so always;
    // never on the door row (g.door), whose SHGC is an opaque door's sol-air share
    // solarFactor (ISO, above): S10's SHGC, or the product's glass and frame (the frame term), per m² of window,
    // less ISO.SOL_OUT of the glass's sun (what leaves by the glass again; never a door's or a frame's); kOut is
    // that share, reported, not gained. A row whose product states its glass (g.product, its Ug): the glass at the
    // sun's angle each hour (WindowAngle.js, the integration plan's item 4, Andy 2026-12-14) in place of F_W, the
    // frame's absorbed sun (solarFactor's frame term) at normal incidence; both after the row's own shade where it
    // has one.
    // S10's winter % and summer % (a row without a shading geometry), by the day: the summer % on S03's cooling
    // days (b.summerDays, centred on day 212, WindowShading.summerOf), the winter % on the rest (the review of #259)
    const OUT = ISO.SOL_OUT;
    const seasonal = b.glazing.filter((g) => g.A > 0 && !g.shade && (g.summerShading || 0) !== (g.winterShading || 0));
    let inSummer = null;
    if (opts.season !== undefined && opts.season !== "summer") {
      throw new Error(`HourlyBalance: the shading's season (opts.season) is "${opts.season}": "summer", or not given`);
    }
    // the cooling year (O5-V9 ruling 4): the summer % on every day, as the monthly cooling balance takes it
    if (opts.season === "summer") inSummer = () => true;
    else if (seasonal.length) {
      const WSs = root.TEUI.WindowShading;
      if (!WSs) throw new Error(`HourlyBalance: ${seasonal[0].key}'s summer and winter shading differ, but WindowShading.js (the season) is not loaded`);
      if (!(Number.isFinite(b.summerDays) && b.summerDays >= 0 && b.summerDays <= 365)) {
        throw new Error(
          `HourlyBalance: ${seasonal[0].key}'s summer shading ${seasonal[0].summerShading} % differs from its winter ${seasonal[0].winterShading || 0} %: the summer needs S03's cooling days (m_19, b.summerDays), not ${b.summerDays}`
        );
      }
      inSummer = WSs.summerOf(b.summerDays);
    }
    const glass = b.glazing
      .filter((g) => g.A > 0)
      .flatMap((g) => {
        // k, kOut on a winter day; kS, kOutS on a summer one (the same where the row's two % agree)
        const keep = g.shade ? 1 : 1 - (g.winterShading || 0) / 100;
        const keepS = g.shade ? 1 : 1 - (g.summerShading || 0) / 100;
        const kept = (e) => ({ sun: e.sun, k: e.k * keep, kOut: e.kOut * keep, kS: e.k * keepS, kOutS: e.kOut * keepS });
        if (g.product) {
          const p = g.product;
          const WA = root.TEUI.WindowAngle;
          if (!WA) throw new Error(`HourlyBalance: ${g.key}'s product states its glass, but WindowAngle.js is not loaded`);
          if (!(p.ug > 0)) throw new Error(`HourlyBalance: ${g.key}'s product carries no glass Ug (the angle's curve)`);
          if (!solar.parts) {
            throw new Error(`HourlyBalance: ${g.key}'s product states its glass; the solar needs its parts (SolarISO52010.hourlyParts)`);
          }
          // the hours forWindow already holds for the monthly balance (the review of #259), its own shade computed
          // there from the same geometry; its refusals are WindowAngle's or WindowShading's, named once here
          let ang;
          try {
            ang = WA.forWindow(station.id, solar.parts, g.orientation || "Average", p.ug, p.g, g.shade).hours;
          } catch (e) {
            throw new Error(`HourlyBalance: ${g.key}: ${e.message}`);
          }
          const glassOnly = p.g * p.share * (1 - (g.dirt ?? 0) / 100);
          return [
            { k: g.A * glassOnly * (1 - OUT), kOut: g.A * glassOnly * OUT, sun: ang.sun },
            { k: g.A * (ISO.solarFactor(g, b, 1, 0) - glassOnly), kOut: 0, sun: ang.open }
          ].map(kept);
        }
        const factor = ISO.solarFactor(g, b, ISO.F_W, OUT);
        return [
          kept({
            k: g.A * factor,
            kOut: g.A * (ISO.solarFactor(g, b, ISO.F_W, 0) - factor),
            sun: g.shade ? shadedSun(g, solar) : sunOn(solar, g.orientation)
          })
        ];
      });
    const S = root.TEUI.SolarISO52010;
    const hours = [];
    for (let j = 0; j < WARM + HOURS; j++) {
      const k = j < WARM ? HOURS - WARM + j : j - WARM;
      let phiSol = 0;
      let phiOut = 0;
      // day nday spans hours [24 (nday - 1), 24 nday) (WindowShading's days)
      const summer = inSummer ? inSummer(Math.floor(k / 24) + 1) : false;
      for (const g of glass) {
        if (!g.sun) continue;
        phiSol += (summer ? g.kS : g.k) * g.sun[k];
        phiOut += (summer ? g.kOutS : g.kOut) * g.sun[k];
      }
      hours.push({
        dt: 3600,
        month: S.hourOf(k).month + 1,
        theta_e: station.hourly.t[k],
        theta_sup: station.hourly.t[k],
        H_ve,
        H_ve_bypass,
        H_ve_boost: boostOn && station.hourly.t[k] < b.setpoint && station.hourly.w[k] < opts.wIn ? H_boost : 0,
        phi_int: phiIntAt(k),
        phi_sol_extra: phiSol, // the sun through the glass that reaches the room
        phi_sol_out: phiOut, // the sun that left by the glass again (reported only)
        I_sol: elements.map((e) => (e.sun ? e.sun[k] : 0)),
        theta_H_set: b.heatingSetpoint,
        theta_V: b.setpoint,
        theta_C_set: b.setpoint
      });
    }
    // the leakage alone, for a run without ventilation on the same build (yearSet)
    const H_veNoVentilation = rhoC(b) * (b.heatLeakLs ?? b.leakLs);
    return { model, hours, filmsYield, H_veNoVentilation };
  }

  /**
   * The year, kWh: { ted, vented, cooling, months: [{ heat, vent, cool, gainsInternal, gainsSolar (the sun
   * through the glass that reaches the room), solarOut (the glass's SOL_OUT share that left by it again) }]
   * x 12, hoursAboveLimit (operative above the venting limit, the warm-up excluded) }.
   * opts: { venting (default true), ventilation (default true), cooling (default false: mechanical
   * cooling to b.setpoint), bypass (default false: the heat recovery bypassed in an hour when the room is above
   * b.setpoint and the outdoor air below it, O5-V9; the year then carries `bypassed`, kWh, and each month
   * `bypass`), boost (default false: the summer boost's extra flow in the hours that carry it, which needs
   * opts.wIn; `boosted`, and each month `boost`), recovery (false: with the room above b.setpoint the recovery is
   * off in the hot hours too; `unrecovered`, the heat that brought in, and each month the same),
   * season ("summer": S10's summer % on every day, build()),
   * heating (default true), control ("operative", the default, V14 | "air", ASHRAE 140
   * §12.2.1.13), heatingConvective (0 to 1, default 0.5: f_H_c), partitionArea (m2 of interior partition
   * surface, both faces; default none) }.
   */
  function year(b, station, solar, opts = {}) {
    if (opts.cooling === true && !Number.isFinite(b.setpoint)) {
      throw new Error("HourlyBalance: cooling needs the cooling set point (S03 h_24)");
    }
    return runYear(build(b, station, solar, opts), opts);
  }

  /**
   * The three years S10's hourly method reads, from ONE build (Andy 2026-12-14, the review of #254: a recalculation
   * ran three builds): { year (venting as opts.venting, default on: S10's d_80b), noGains (no internal gains and no sun through the glass: the twin that
   * gives the gains' usable share), envelope (no ventilation: S14's TED envelope) }. Each equals year() run on the
   * building so changed (test/witness/hourly-balance.cjs).
   */
  function yearSet(b, station, solar, opts = {}) {
    const built = build(b, station, solar, { ...opts, ventilation: true });
    return {
      year: runYear(built, opts),
      noGains: runYear(
        { ...built, hours: built.hours.map((h) => ({ ...h, phi_int: 0, phi_sol_extra: 0, phi_sol_out: 0 })) },
        opts
      ),
      envelope: runYear(
        {
          ...built,
          hours: built.hours.map((h) => ({ ...h, H_ve: built.H_veNoVentilation, H_ve_bypass: built.H_veNoVentilation }))
        },
        opts
      )
    };
  }

  /** One year on a build (build()'s { model, hours, filmsYield }): year()'s result. */
  function runYear(built, opts = {}) {
    const venting = opts.venting !== false;
    const cooling = opts.cooling === true;
    const heating = opts.heating !== false;
    const { model, hours, filmsYield } = built;
    const bypass = opts.bypass === true;
    const boost = opts.boost === true;
    const recovery = opts.recovery !== false;
    const months = DAYS.map(() => ({
      heat: 0,
      vent: 0,
      cool: 0,
      ...(bypass ? { bypass: 0 } : {}),
      ...(boost ? { boost: 0 } : {}),
      ...(recovery ? {} : { unrecovered: 0 }),
      gainsInternal: 0,
      gainsSolar: 0,
      solarOut: 0
    }));
    let hoursAboveLimit = 0;
    const control = opts.control || "operative";
    const run = { venting, cooling, heating, control, bypass, boost, ...(recovery ? {} : { recovery: false }) };
    root.TEUI.HourlyISO52016.runIdeal(model, hours, run, (i, r) => {
      if (i < WARM) return;
      const h = hours[i];
      const mo = months[h.month - 1];
      mo.heat += r.heat / 1000;
      mo.vent += r.vent / 1000;
      mo.cool += r.cool / 1000;
      if (bypass) mo.bypass += r.bypass / 1000;
      if (boost) mo.boost += r.boost / 1000;
      if (!recovery) mo.unrecovered += r.unrecovered / 1000;
      mo.gainsInternal += h.phi_int / 1000;
      mo.gainsSolar += h.phi_sol_extra / 1000; // what reaches the room
      mo.solarOut += h.phi_sol_out / 1000;
      if (r.op > h.theta_V + 1e-9) hoursAboveLimit++;
    });
    const sum = (k) => months.reduce((s, m) => s + m[k], 0);
    return {
      ted: sum("heat"),
      vented: sum("vent"),
      cooling: sum("cool"),
      ...(bypass ? { bypassed: sum("bypass") } : {}),
      ...(boost ? { boosted: sum("boost") } : {}),
      ...(recovery ? {} : { unrecovered: sum("unrecovered") }),
      months,
      hoursAboveLimit,
      nodes: model.n,
      filmsYield
    };
  }

  /**
   * The cooling year (O5-V9 §4, Andy 2026-12-17), kWh: heating and cooling both on, the heat recovery bypassed by
   * the monthly balance's rule, three runs from ONE build, as CoolingISO52016.annual has three:
   *   none  no recovery in any hour the room is above b.setpoint            -> sensible
   *   hr    the recovery bypassed with the outdoor air below b.setpoint,
   *         kept in the hot hours                                            -> recovered = none - hr
   *   both  as hr, with the summer boost's extra flow (b.boost, S13 l_119)   -> freeCooling = hr - both
   * A boost of 1 gives no extra flow: `both` is then `hr`, not run again.
   * A glazing row with no shading geometry takes S10's summer % on every day (ruling 4: the monthly cooling
   * balance's rule), so the runs' own heating (their `ted`, their months' `heat`) is NOT the heating year's where
   * a row's two % differ: f_C takes the heating year's months, opts.heatingMonths, as the monthly year takes its
   * heating from the heating balance.
   * opts: venting (true | false, REQUIRED: the caller knows whether the model has mechanical cooling, O5-V9's
   * ruling 1), heatingMonths (12, kWh, REQUIRED: the heating year's need by month), wIn (g/kg, the indoor humidity
   * ratio the boost's "drier" test reads; required with a boost above 1), control, heatingConvective,
   * partitionArea (as year()).
   * Returns { sensible, recovered, freeCooling, mitigatedSensible (the `both` run's cooling), fC (12: the `both`
   * run's cooling / (it + the heating year's heating), 0 where no cooling), coolingDays (the sum of days x fC),
   * hoursAboveLimit (the `both` run's), runs: { none, hr, both } (each year()'s result) }.
   */
  function coolingYear(b, station, solar, opts = {}) {
    if (!Number.isFinite(b.setpoint)) throw new Error("HourlyBalance: cooling needs the cooling set point (S03 h_24)");
    if (typeof opts.venting !== "boolean") {
      throw new Error(`HourlyBalance: the cooling year's venting (opts.venting) is ${opts.venting}: true or false`);
    }
    const heating = opts.heatingMonths;
    if (!(Array.isArray(heating) && heating.length === 12 && heating.every((q) => typeof q === "number" && q >= 0))) {
      throw new Error(
        "HourlyBalance: the cooling year needs the heating year's need by month (opts.heatingMonths: 12, kWh, 0 or more)"
      );
    }
    if (!(typeof b.boost === "number" && b.boost >= 1)) {
      throw new Error(`HourlyBalance: the summer boost (S13 l_119, b.boost) is ${b.boost}: 1 or more`);
    }
    const boosted = b.boost > 1 && b.ventLs > 0;
    if (boosted && !Number.isFinite(opts.wIn)) {
      throw new Error(
        `HourlyBalance: a summer boost of ${b.boost} needs the indoor humidity ratio (opts.wIn, g/kg), not ${opts.wIn}`
      );
    }
    const built = build(b, station, solar, { ...opts, ventilation: true, season: "summer" });
    const own = { venting: opts.venting, control: opts.control, cooling: true, heating: true, bypass: true };
    const none = runYear(built, { ...own, recovery: false });
    const hr = runYear(built, own);
    const both = boosted ? runYear(built, { ...own, boost: true }) : hr;
    const fC = both.months.map((m, i) => (m.cool > 0 ? m.cool / (m.cool + heating[i]) : 0));
    return {
      sensible: none.cooling,
      recovered: none.cooling - hr.cooling,
      freeCooling: hr.cooling - both.cooling,
      mitigatedSensible: both.cooling,
      fC,
      coolingDays: fC.reduce((t, f, m) => t + f * DAYS[m], 0),
      hoursAboveLimit: both.hoursAboveLimit,
      runs: { none, hr, both }
    };
  }

  root.TEUI.HourlyBalance = { build, year, yearSet, coolingYear };
})();
