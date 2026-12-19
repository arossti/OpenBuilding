/**
 * CoolingISO52016.js - the monthly cooling need, ISO 52016-1:2017 monthly
 * method, on the location's climate station (ClimateStation.js).
 *
 * Source, until the ISO texts arrive: the EPB Center's reference workbook
 * Demo_ISO_52016-1_v2.92_Soff_Ath_HECO_2023-10-04.xlsm, sheet Calc_C_m (each
 * column labelled with its 52016-1 clause). Per month m, t_m hours:
 *
 *   Q_C,ht = Q_C,tr + Q_C,ve                                     (6.6.4.4)
 *     Q_C,tr = [H_tr (θset - θe,m) + H_gr (θset - θe,year)] t_m   (6.6.5.1;
 *              ground against the ANNUAL mean outdoor temperature, col. I)
 *     Q_C,ve = H_ve (θset - θe,m) t_m                            (6.6.6.1)
 *   Q_C,gn = Q_C,int + Q_C,sol - Q_r                             (6.6.4.4, 6.6.7, 6.6.8)
 *   γ = Q_C,gn / Q_C,ht;  a = a0 + τ/τ0;  τ = C_m A / (3600 ΣH)   (6.6.10.3, 6.6.10.4, 6.6.11.4)
 *   η_C,ls = (1 - γ^-a) / (1 - γ^-(a+1)),  a/(a+1) at γ = 1,  1 at γ < 0   (col. T)
 *   Q_C,nd = Q_C,gn - η_C,ls Q_C,ht                              (6.6.4.3, col. U)
 *
 * What this app adds or chooses, each ruled by Andy 2026-10-30
 * (ABCD-OBJECTIVE-PRO §4.1):
 *  - FREE COOLING is the summer boost's EXTRA flow, (boost - 1) x the
 *    ventilation rate, counted only on the hours the outdoor air is cooler
 *    than the setpoint AND drier than the indoor air (ClimateStation.
 *    freeCooling's K.h). It enters Q_C,ve, so the need caps it through η -
 *    the workbook's φV;cool, but hourly-gated where ISO has no weather test.
 *    With boost "None" it is zero; the ordinary ventilation still cools at
 *    the monthly mean through H_ve, as ISO does.
 *  - HEAT RECOVERY in cooling only when the outdoor air is warmer than the
 *    setpoint (the HRV bypasses its core otherwise; Andy's ruling was by the
 *    month, applied here by the HOUR since the hourly year is loaded - a
 *    month's mean below the setpoint still has hot afternoons). Summed over
 *    the hours, the month's ventilation loss is exactly
 *      H_ve [(θset - θe,m) t_m + ε Σ_hot (θe - θset)],
 *    and τ takes H_ve's time average, H_ve (1 - ε hot hours / t_m). The
 *    boost flow always bypasses.
 *  - THERMAL MASS from Section 5's typology (CM_PER_AREA).
 *  - Continuous cooling: a_red = 1 (the workbook's 0.8 is an office's weekend
 *    setback).
 *
 * The need is then ATTRIBUTED to the rows the app already shows (the Sankey
 * keeps its shape): in each month with a need, every term that brings heat
 * IN - internal gains, solar through each glazing row, solar on the opaque
 * envelope, and any transmission / ventilation / leakage term whose outdoor
 * side is warmer (η x its inflow) - takes the need in proportion to its
 * inflow. The rows sum to the need exactly; a term carrying heat OUT takes
 * none. Free cooling and recovery are the differences between three runs:
 * none, recovery only, both.
 *
 * LATENT (ABCD-OBJECTIVE-PRO §4.1 step 7) is CSA F280-12 Annex B's direct
 * method (B.6.3.1): the design humidity difference DHD = Ho - Hi (never < 0),
 * 3 W per L/s per g/kg on the air leakage and the ventilation, 67 W per
 * occupant. Two readings of it:
 *  - ANNUAL (the energy): per month, Ho = the station's mean humidity ratio
 *    and Hi = the indoor state the coil is controlled to, S08's basis (g_59):
 *    F280's 9.3 g/kg by default, or the setpoint at i_59's RH (the same
 *    state free cooling's "drier" test reads - fc.wIn carries it), over the
 *    share of the month that is cooling (f_C) - the
 *    coil removes moisture only while it runs. Added to the rows it belongs
 *    to: ventilation, leakage, internal (the occupants'). Free cooling's
 *    extra air enters only on hours drier than inside, so it adds none (it
 *    would remove some; not credited). An HRV moves no moisture; an ERV
 *    (S13 e_118) returns its rated latent share (l_122) of the ventilation's.
 *  - DESIGN (the sizing, designLatent): F280's own figures - Ho from the
 *    July 2.5 % dry bulb and its coincident wet bulb at standard pressure
 *    (as its Table 5), Hi = 9.3 g/kg, every occupant home.
 *
 * THE METHOD SELECTOR (S13 i_122; Andy 2026-10-31: "When F280, no credit.
 * When our own method (OBJECTIVE) we give credit. When ASHRAE 140 - we do
 * what it requires."):
 *  - F280       the design latent as the Annex writes it - no ERV credit,
 *               Hi = 9.3 g/kg; the annual latent as above.
 *  - OBJECTIVE  the design latent credits the ERV's LRE and takes the same
 *               indoor state as the annual (S08's basis); the annual as above.
 *  - ASHRAE140  NO latent, design or annual: 140-2023 Class II §12.2.1.13,
 *               "No latent heat extraction" - "pure heating-load and
 *               sensible-cooling-load outputs". (Addendum a leaves §12 alone.)
 */
(function () {
  "use strict";

  window.TEUI = window.TEUI || {};

  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /** W/K per L/s: ρc of air, the app's own figure (VentilationNodes' 1.21 kJ/(m³K)), at sea level. */
  const RHO_C = 1.21;
  /**
   * The building's air: ρc at sea level × b.airDensity, S03's Air Density switch (m_22, Andy 2026-12-16): 1 at "Sea
   * level", the station's pressure over sea level's at "Site elevation" (ClimateNodes climate.airDensity.ratio). Every
   * air flow's heat, sensible and latent, scales with it; b without it (a caller outside the page) is sea level.
   */
  const airOf = (b) => (b && Number.isFinite(b.airDensity) ? b.airDensity : 1);
  const rhoC = (b) => RHO_C * airOf(b);

  // The loss-utilisation reference parameters, informative Table B.35; the
  // workbook's Method_input D218-D219.
  const A_C0 = 1;
  const TAU_C0 = 15; // h
  // ... and for the heating need's gain utilisation (Method_input D216-D217),
  // used here only to split each month between heating and cooling.
  const A_H0 = 1;
  const TAU_H0 = 15; // h

  // Opaque solar and sky radiation, the workbook's Input_0 rows 36, 42-44 and
  // Method_input D208: absorption 0.6 (ISO's default, A_SOL: now S10's d_82, b.aSol, one value for the
  // building's opaque outer faces, Andy 2026-12-13), h_ce 20 and h_re 4.14 W/(m²K), sky
  // view 0.5 for a wall (1 for a roof: (1 + cos tilt)/2), and the outdoor air
  // 11 K warmer than the sky.
  const A_SOL = 0.6;
  const H_CE = 20;
  const H_RE = 4.14;
  const F_SKY_VERTICAL = 0.5;
  const F_SKY_HORIZONTAL = 1;
  const D_THETA_SKY = 11; // K

  // F_w, the glazing's solar transmittance factor (ISO 52016-1 Table B.43 monthly, B.22 hourly; named on the EPB
  // workbook's Method_input row 211, "Factors related to the solar energy transmittance"): 0.90 for non-scattering
  // glazing. S10's SHGC is at normal incidence; the sun reaches the glass at every other angle, and diffuse light
  // at all of them, so less passes. Andy 2026-12-13: on the ISO 52016-1 paths only (S10's d_80 = "ISO 52016-1", and
  // the hourly balance); the NRC table and the PH Method keep their own calibration, so b.fw is 1 there.
  const F_W = 0.9;

  // SOL_OUT, the share of the sun through a window's glass that leaves by the glass again (Andy 2026-12-14, the
  // integration plan's item 3a; ASHRAE 140's Table 12-3 gives its house 0.0226): stated, one value for both
  // balances (HourlyBalance reads it here). On the ISO 52016-1 paths only, as F_W (b.solOut, 0 under the NRC table
  // and the PH Method); taken off the glass's sun in solarFactor, never a door's nor a frame's, which no glass
  // transmits (the review of #258). Measured on the 140 kit (monthly ISO, main a6009f1): the cooling moves toward the
  // reference programs' mean in 13 of 17 cases, none left above its range (one before); every heating case moves
  // away from the mean, and one of the 21 leaves its range, within the 4 MBtu band (2026-12-14).
  const SOL_OUT = 0.02;

  // CSA F280-12 Annex B.6.3.1, the direct latent method: W per (L/s · g/kg)
  // (ρ h_fg of air, 1.2 kg/m³ x 2501 kJ/kg / 1000), W per occupant, and the
  // indoor humidity ratio at design, g/kg.
  const LATENT_W_PER_LS_GKG = 3;
  const LATENT_W_PER_PERSON = 67;
  const F280_INDOOR_W = 9.3;
  // ... and the pressure its Table 5 OHR is computed at: standard sea level
  // (from C-2's design dry and wet bulbs, within 0.6 g/kg of the Table at the
  // six cities witnessed, five rounding to it; at each station's own pressure
  // Calgary, 1 045 m, is 1.2 off).
  const F280_PRESSURE = 101325; // Pa

  /**
   * C_m per m² of floor, J/(m²K), from Section 5's typology - ISO 52016-1's
   * classes (Andy 2026-10-30: steel "should never get the benefit of being
   * considered 'heavy'").
   */
  const CM_PER_AREA = {
    // Very light (ISO 52016-1 class 1, Andy 2026-12-13): framing lighter than Canada's 2x6 at 16" centres,
    // as 2x4 at 16" or 24" still common where snow loads are low (ASHRAE 140's stick house: 80 kJ/m²K in all)
    "Very Light Framing": 80000,
    "Pt.9 Res. Stick Frame": 110000, // Light (HOT2000's default too)
    "Pt.9 Small Mass Timber": 165000, // Medium
    "Pt.3 Mass Timber": 165000,
    "Pt.3 Steel": 165000,
    "Pt.3 Office": 165000,
    "Pt.3 Concrete": 260000, // Heavy
  };
  const CM_DEFAULT = 165000; // Medium; anything unknown ("Modelled Value" states its own: cmOf)

  const SOLAR_KEY = {
    North: "sol_N",
    NorthEast: "sol_NE",
    East: "sol_E",
    SouthEast: "sol_SE",
    South: "sol_S",
    SouthWest: "sol_SW",
    West: "sol_W",
    NorthWest: "sol_NW",
    Skylight: "sol_H",
    Horizontal: "sol_H",
  };
  const VERTICALS = [
    "sol_N",
    "sol_NE",
    "sol_E",
    "sol_SE",
    "sol_S",
    "sol_SW",
    "sol_W",
    "sol_NW",
  ];

  function cmPerArea(typology) {
    return CM_PER_AREA[typology] || CM_DEFAULT;
  }

  // S05's stated thermal mass (d_42) is typed in kJ/m²K of floor; the balances work in J/m²K. It must stand above
  // C_int's 10 (the air and furnishings, HourlyBalance), and at most 1000: ISO 13790's Very Heavy class is 370, and
  // a figure in the thousands is most likely J/m²K typed into a kJ field (the review of #255). Both bounds stated.
  const CM_STATED_KJ = { min: 10, max: 1000 };

  /**
   * S05's stated mass as typed (d_42, kJ/m²K of floor) → { cm } in J/m²K, or { why } naming the field and unit.
   * The one check: CoolingNodes refuses the balances on its why, S05's i_42 shows Unavailable.
   */
  function statedMass(raw) {
    const text = String(raw ?? "").replace(/,/g, "").trim();
    const kJ = text === "" ? NaN : Number(text);
    const said = `S05's stated thermal mass (d_42) is "${raw ?? ""}"`;
    if (!Number.isFinite(kJ)) return { why: `${said}: not a number of kJ/m²K of floor` };
    if (!(kJ > CM_STATED_KJ.min)) return { why: `${said}: not above C_int's ${CM_STATED_KJ.min} kJ/m²K of floor` };
    if (kJ > CM_STATED_KJ.max) {
      return { why: `${said}: above ${CM_STATED_KJ.max} kJ/m²K of floor (is it in J/m²K? d_42 is kJ/m²K)` };
    }
    return { cm: kJ * 1000 };
  }

  /**
   * The building's C_m, J/m²K of floor: S05's stated mass (b.cmStated, d_42) under "Modelled Value" (Andy
   * 2026-12-14: the doorway for ABCD's material-summed capacity, ABCD-OBJECTIVE-PRO §4.8), else its class.
   * "Modelled Value" with no stated mass is refused by name, never a class in its place (the review of #255).
   */
  function cmOf(b) {
    if (b.typology !== "Modelled Value") return cmPerArea(b.typology);
    if (!(b.cmStated > 0)) {
      throw new Error(`CoolingISO52016: S05 "Modelled Value" takes its stated thermal mass (d_42, b.cmStated), and b carries none`);
    }
    return b.cmStated;
  }

  /** Month m's irradiation on a surface, kWh/m²; "Average" = the mean of the 8 verticals. */
  function irradiation(months, orientation, m) {
    // a wall to an attached garage, and an opening in it: no sun (Openings.js GARAGE)
    if (orientation === "Garage") return 0;
    const key = SOLAR_KEY[orientation];
    if (key) return months[key][m];
    return VERTICALS.reduce((s, k) => s + months[k][m], 0) / VERTICALS.length;
  }

  /** η_C,ls, the workbook's col. T. */
  function lossUtilisation(gamma, a) {
    if (!Number.isFinite(gamma) || gamma < 0) return 1;
    if (gamma === 0) return 0;
    if (gamma === 1) return a / (a + 1);
    return (1 - gamma ** -a) / (1 - gamma ** (-a - 1));
  }

  /** η_H,gn, the workbook's Calc_H_m col. AV (1/γ at γ < 0: the need is then 0). */
  function gainUtilisation(gamma, a) {
    if (gamma === 0 || !Number.isFinite(gamma)) return 1;
    if (gamma === 1) return a / (a + 1);
    if (gamma > 0) return (1 - gamma ** a) / (1 - gamma ** (a + 1));
    return 1 / gamma;
  }

  /** A month's HEATING balance, Calc_H_m cols. L, AT-AW: Q_H,nd = Q_H,ht - η_H,gn Q_H,gn. */
  function heatingBalance({ qht, qgn, cmA, sumH }) {
    const tau = sumH > 0 ? cmA / 3600 / sumH : 0;
    const a = A_H0 + tau / TAU_H0;
    const gamma = qht !== 0 ? qgn / qht : Infinity;
    const eta = gainUtilisation(gamma, a);
    return { gamma, a, tau, eta, need: Math.max(0, qht - eta * qgn) };
  }

  /**
   * One month's balance from its terms (kWh) and conductances (W/K):
   *   {qht, qgn, cmA (J/K), sumH (W/K)} -> {gamma, a, tau, eta, need}.
   */
  function monthBalance({ qht, qgn, cmA, sumH }) {
    const tau = sumH > 0 ? cmA / 3600 / sumH : 0;
    const a = A_C0 + tau / TAU_C0;
    const gamma = qht !== 0 ? qgn / qht : qgn > 0 ? Infinity : 0;
    const eta = lossUtilisation(gamma, a);
    return { gamma, a, tau, eta, need: Math.max(0, qgn - eta * qht) };
  }

  /**
   * A building's monthly cooling need on a station.
   *
   * b = {
   *   setpoint, heatingSetpoint (°C), floorArea (m²), typology,
   *   air:    [{key, A, U, tilt: "roof"|"wall"|"floor"|"attic", orientation?, opaque}],  S11 rows 85-93;
   *           "attic" = a ceiling under a vented attic (S11 atticCeiling, summed as a roof): no sun, no sky
   *   ground: [{key, A, U}],                                                    S11 rows 94-95
   *   tbPercent,                                                                S11 thermal bridge %
   *   glazing:[{key, A, shgc, summerShading (%), winterShading (%)?, shadeMonths (12 %)?, dirt (%)?, orientation,
   *             product? {g, share, uf, alpha} (solarFactor)}],                                                   S10
   *   ventLs, boost (≥ 1), hrvPercent, leakLs,
   *   internalKWh (annual), internalMonthsKWh? (12, kWh: S09's by month; else annual x days / 365)
   * }
   * fc = ClimateStation.freeCooling(station, setpoint, indoorRH) -
   *      {kh, hours, hotKh, hotHours}, 12 each
   * opts = {freeCooling, recovery}
   */
  /**
   * Month m's gains (kWh) and sky radiation (kWh). The same for heating and
   * cooling but for the glazing's shading: S10's winter shading (g_73-g_78)
   * in the heating balance, its summer shading (h_73-h_78) in the cooling.
   * S10's dirt (dt_73-dt_78) in both: the share of the sun the glass's dirt
   * stops (Andy 2026-12-11); a row without it is clean. F_w (b.fw) on every row but the door's (g.door).
   */
  /**
   * A glazing row's solar factor per m² of window, before its shading: what A x factor x (1 - shading) x the
   * sun gives as the gain. fw: F_w on the glass (1, or F_W on the ISO 52016-1 paths); out: the share of the glass's
   * sun that leaves by the glass again (0, or SOL_OUT on the ISO 52016-1 paths). Neither on a door (g.door: its SHGC
   * is an opaque door's sol-air share) nor on a product's frame (absorbed outside, conducted in: no glass passes it).
   *  - typed (S10's SHGC): shgc x fw x (1 - dirt);
   *  - a product (g.product, the Opening Builder's, CoolingNodes on the ISO path; Andy 2026-12-13, the frame
   *    term): the glass, g_glass x fw x (1 - dirt) on Ag / Aw of the window, and the frame as an opaque face
   *    on the rest, alpha x R_se x Uf (ISO 52016-1's frame: absorbed, conducted in through its own U), alpha
   *    the product's own frame absorptance (ASHRAE 140 L202A: "Window frames remain at 0.6" when the walls
   *    go to 0.2, so not S10's d_82). Dirt stops sun on the glass only.
   */
  function solarFactor(g, b, fw, out) {
    if (!(out >= 0 && out < 1)) {
      throw new Error(`CoolingISO52016: solarFactor's out (the sun that leaves by the glass: 0, or SOL_OUT) is ${out}`);
    }
    const clean = 1 - (g.dirt ?? 0) / 100;
    const f = g.door ? 1 : fw * (1 - out);
    const p = g.product;
    if (!p) return g.shgc * f * clean;
    if (!(p.g > 0 && p.g < 1) || !(p.share > 0 && p.share <= 1) || !(p.uf > 0) || !(p.alpha > 0 && p.alpha <= 1)) {
      throw new Error(
        `CoolingISO52016: ${g.key}'s product needs g in (0, 1), Ag/Aw in (0, 1], Uf > 0 and a frame absorptance in (0, 1] (g ${p.g}, Ag/Aw ${p.share}, Uf ${p.uf}, alpha ${p.alpha})`
      );
    }
    return p.g * p.share * f * clean + (p.alpha * p.uf * (1 - p.share)) / (H_CE + H_RE);
  }

  function monthGains(b, months, m, t, season = "cooling") {
    // no default: a balance that does not say which path it is on is refused, not run at 1 or at F_W
    if (!(b.aSol > 0 && b.aSol <= 1)) throw new Error(`CoolingISO52016: b.aSol (S10 d_82, opaque solar absorptance) is ${b.aSol}`);
    if (!(b.fw > 0 && b.fw <= 1)) throw new Error(`CoolingISO52016: b.fw (F_w: 1, or F_W on the ISO 52016-1 paths) is ${b.fw}`);
    if (!(b.solOut >= 0 && b.solOut < 1)) {
      throw new Error(`CoolingISO52016: b.solOut (the sun that leaves by the glass: 0, or SOL_OUT on the ISO 52016-1 paths) is ${b.solOut}`);
    }
    // by month where S09 gives them (internalMonthsKWh, the lighting's season, S09-SCHEDULES §4.3), else by days
    const gain = {
      internal: Array.isArray(b.internalMonthsKWh) ? b.internalMonthsKWh[m] : (b.internalKWh * DAYS[m]) / 365
    };
    for (const g of b.glazing) {
      // g.shadeMonths: a window's own shade from its geometry, month by month, both seasons (CoolingNodes,
      // the ISO 52016-1 path); else S10's winter % heating, summer % cooling
      const shading = Array.isArray(g.shadeMonths)
        ? g.shadeMonths[m]
        : season === "heating" ? g.winterShading || 0 : g.summerShading;
      // g.angleMonths: the product's glass at the sun's angle, month by month (WindowAngle.js), in place of F_W;
      // the sun that leaves by the glass (b.solOut) comes off that glass alone (solarFactor)
      const fw = Array.isArray(g.angleMonths) ? g.angleMonths[m] : b.fw;
      gain[g.key] = g.A * solarFactor(g, b, fw, b.solOut) * (1 - shading / 100) * irradiation(months, g.orientation, m);
    }
    let sky = 0;
    for (const e of b.air) {
      const rse = e.U / (H_CE + H_RE); // R_se x U: the outer surface's share
      // a wall inside an attached garage does not see the sky: no radiative loss to credit against cooling
      const fSky =
        e.tilt === "roof"
          ? F_SKY_HORIZONTAL
          : e.tilt === "wall" && e.orientation !== "Garage"
            ? F_SKY_VERTICAL
            : 0;
      sky += (rse * e.A * H_RE * fSky * D_THETA_SKY * t) / 1000;
      // an exposed floor, and a ceiling under a vented attic (tilt "attic"), take no sun; nor the sky (fSky 0)
      if (e.opaque && e.tilt !== "floor" && e.tilt !== "attic") {
        const orient =
          e.tilt === "roof" ? "Horizontal" : e.orientation || "Average";
        gain[`opaque:${e.key}`] =
          b.aSol * rse * e.A * irradiation(months, orient, m);
      }
    }
    return { gain, sky };
  }

  function yearMean(months) {
    return (
      months.t_mean.reduce((s, t, m) => s + t * DAYS[m], 0) /
      DAYS.reduce((s, d) => s + d, 0)
    );
  }

  /**
   * The monthly HEATING balance at b.heatingSetpoint, ISO 52016-1 6.6.4.2
   * (the workbook's Calc_H_m), HRV recovering throughout. Since tranche D
   * (O4-140, Andy 2026-12-11: "yes to ISO 52016 as default") this is O4's
   * TED when S10's d_80 reads "ISO 52016-1"; under the NRC options and the
   * PH Method it serves only the cooling's f_C, the share of each month that
   * is cooling (the workbook's Calc_C_m col. X).
   *
   * Its terms, against O4's degree-day rows:
   *  - ground: U·A × (setpoint - the station's annual mean air), the ground
   *    the cooling already takes (RULED 2026-12-11; S03's h_21 sets none);
   *  - leakage: b.heatLeakLs, AIM-2's heating-season rate in F280 Mode (as
   *    S12's i_103), else the N-factor's flow, b.leakLs (the cooling's);
   *  - ventilation: S13's rate × (1 - recovery), all year (as m_121);
   *  - thermal bridges: the % on air and ground conductance (as i_97);
   *  - glazing solar under S10's WINTER shading.
   * opts.ventilation = false drops the ventilation term (S14's d_128, "TED
   * Envelope Only").
   *   -> [{qht, qgn, usable, gamma, a, tau, eta, need}] x 12, kWh
   */
  function heatingMonths(b, months, opts = {}) {
    const tYear = yearMean(months);
    const tb = 1 + b.tbPercent / 100;
    const hAir = b.air.reduce((s, e) => s + e.A * e.U, 0) * tb;
    const hGround = b.ground.reduce((s, e) => s + e.A * e.U, 0) * tb;
    const ventLs = opts.ventilation === false ? 0 : b.ventLs;
    const leakLs = b.heatLeakLs ?? b.leakLs;
    const hAirflow = rhoC(b) * (ventLs * (1 - b.hrvPercent / 100) + leakLs);
    const cmA = cmOf(b) * b.floorArea;
    return DAYS.map((d, m) => {
      const t = d * 24;
      const dAir = b.heatingSetpoint - months.t_mean[m];
      const dGround = b.heatingSetpoint - tYear;
      const qht =
        (((hAir + hAirflow) * dAir + hGround * dGround) *
          t) /
        1000;
      const { gain, sky } = monthGains(b, months, m, t, "heating");
      const qgn = Object.values(gain).reduce((s, v) => s + v, 0) - sky;
      const bal = heatingBalance({
        qht,
        qgn,
        cmA,
        sumH: hAir + hGround + hAirflow,
      });
      const mo = { qht, qgn, usable: qht - bal.need, ...bal };
      // The month's Q_H,ht and Q_H,gn term by term (heatingYear's rows; O5-SANKEY T2), kWh: each element's own
      // conduction, the thermal bridges' % on all of it, the ventilation after recovery (and before it), the
      // leakage; the gains as monthGains gives them, and the sky. Not enumerable: a copy of the month carries
      // the figures it always did.
      const kWh = (h, dT) => (h * dT * t) / 1000;
      const loss = {};
      let air = 0;
      let ground = 0;
      for (const e of b.air) {
        const q = kWh(e.A * e.U, dAir);
        loss[e.key] = (loss[e.key] || 0) + q;
        air += q;
      }
      for (const e of b.ground) {
        const q = kWh(e.A * e.U, dGround);
        loss[e.key] = (loss[e.key] || 0) + q;
        ground += q;
      }
      Object.defineProperty(mo, "parts", {
        enumerable: false,
        value: {
          loss,
          tb: (air + ground) * (tb - 1),
          air: air * tb,
          ground: ground * tb,
          vent: kWh(rhoC(b) * ventLs * (1 - b.hrvPercent / 100), dAir),
          ventGross: kWh(rhoC(b) * ventLs, dAir),
          leak: kWh(rhoC(b) * leakLs, dAir),
          gain,
          sky,
        },
      });
      return mo;
    });
  }

  /** The monthly heating need, kWh x 12 (heatingMonths' need). */
  function heatingNeeds(b, months) {
    return heatingMonths(b, months).map(mo => mo.need);
  }

  // A month heats where its need is above this share of its losses (Andy 2026-12-18: "yes, leave those summer months
  // out"). η_H,gn never reaches 1/γ, so a July with gains many times its losses keeps a need of 1e-8 kWh or so, and
  // "above zero" counted the whole of its losses and gains; in a heavy building rounding alone decided it.
  const HEATS_ABOVE = 0.001;
  const heats = (x) => x.need > HEATS_ABOVE * Math.abs(x.qht);

  /**
   * The heating year, what S10, S14 and the harness read under "ISO 52016-1":
   *   ted          Σ need, every month's (each already ≥ 0)       (d_127, m_128)
   *   tedEnvelope  Σ need with no ventilation                     (d_128)
   *   losses       Σ Q_H,ht over the months that heat (heats)
   *   gains        Σ Q_H,gn over the same months
   *   usable       losses - ted: the gains the months could use
   *   utilisation  usable / gains, the year's effective η_H,gn    (g_80)
   * The months that do not heat (summer) carry no losses and no gains: a gain there heats
   * nothing, so it is neither usable nor counted against the utilisation. The trace of need
   * such a month is left with stays in ted, so losses - usable = ted holds exactly.
   */
  function heatingYear(b, months) {
    const mo = heatingMonths(b, months);
    const on = mo.filter(heats);
    const sum = (list, k) => list.reduce((s, x) => s + x[k], 0);
    const ted = sum(mo, "need");
    const losses = sum(on, "qht");
    const gains = sum(on, "qgn");
    const year = {
      ted,
      tedEnvelope: sum(heatingMonths(b, months, { ventilation: false }), "need"),
      losses,
      gains,
      usable: losses - ted,
      utilisation: gains > 0 ? (losses - ted) / gains : 0,
      months: mo,
    };
    // not enumerable, as the months' parts: a copy or an export of the year carries what it always did
    Object.defineProperty(year, "rows", { enumerable: false, value: heatingRows(b, mo, heats) });
    return year;
  }

  /**
   * The heating year's losses and gains ROW BY ROW (O5-SANKEY T2, Andy 2026-12-17: "heating rows follow the
   * engine"): each term of Q_H,ht and Q_H,gn (heatingMonths' parts) summed over the months counted(month, index)
   * says. heatingYear counts the months that heat (heats), the months its `losses` and `gains` count, so its rows sum
   * to them: what S09-S13's heating rows read under the Monthly engine. The Hourly engine counts the months ITS
   * year needs heat, and scales the result to its own totals (CoolingNodes.js hourlyRows). kWh:
   *   loss      {element key: its own conduction}                      S11 i_85 ... i_95
   *   tb        the thermal bridges' % on all conduction               S11 i_97
   *   air, ground   the air- and the ground-facing elements with their thermal bridges   S12 i_101, i_102
   *   leak      the leakage                                            S12 i_103
   *   vent, ventGross   the ventilation after and before recovery      S13 m_121, d_121
   *   gain      {glazing key: the sun through it}                      S10 i_73 ... i_78
   *   internal  the internal gains, and internalKinds {kind: its share} where b.internalKindsMonths
   *             ({kind: kWh x 12}, summing to the internal gains by month) gives them   S09 i_64 ... i_71
   *   opaque    the sun on the opaque faces less the envelope's radiation to the sky    S10 i_82b
   * loss + tb + leak + vent = the counted months' Q_H,ht; gain + internal + opaque = their Q_H,gn.
   */
  function heatingRows(b, mo, counted) {
    const rows = { loss: {}, tb: 0, air: 0, ground: 0, leak: 0, vent: 0, ventGross: 0, gain: {}, internal: 0, opaque: 0 };
    const kinds = b.internalKindsMonths;
    if (kinds) rows.internalKinds = Object.fromEntries(Object.keys(kinds).map(k => [k, 0]));
    mo.forEach((x, m) => {
      if (!counted(x, m)) return;
      const p = x.parts;
      for (const [k, v] of Object.entries(p.loss)) rows.loss[k] = (rows.loss[k] || 0) + v;
      for (const k of ["tb", "air", "ground", "leak", "vent", "ventGross"]) rows[k] += p[k];
      for (const [k, v] of Object.entries(p.gain)) {
        if (k === "internal") rows.internal += v;
        else if (k.startsWith("opaque:")) rows.opaque += v;
        else rows.gain[k] = (rows.gain[k] || 0) + v;
      }
      rows.opaque -= p.sky;
      if (kinds) for (const k of Object.keys(kinds)) rows.internalKinds[k] += kinds[k][m];
    });
    if (kinds) {
      const byKind = Object.values(rows.internalKinds).reduce((s, v) => s + v, 0);
      if (Math.abs(byKind - rows.internal) > 1e-6 * Math.max(1, Math.abs(rows.internal))) {
        throw new Error(
          `CoolingISO52016: b.internalKindsMonths sums to ${byKind} kWh over the heating months, the internal gains to ${rows.internal}`
        );
      }
    }
    return rows;
  }

  /**
   * S03's Capacitance (h_21, i_21) on the monthly cooling's ground rows (S11 94-95), after V3's G.4.2
   * (Andy 2026-12-14: "I still want to lean on Capacitance" to moderate the cooling of ground-coupled elements).
   * V3 credited the ground rows in summer by i_21 (k_94/k_95 with h_22 negative) and gave Static none (h_22
   * floored at 0); its help said "50% assumes equilibrium reached". Here the ground at the annual mean air IS
   * that equilibrium: Capacitance at 50 % or more takes the whole credit, below 50 % its share (i/50), and
   * Static none. A ground warmer than the setpoint is a gain whatever the switch. Heating is untouched.
   * Returns {share} or {why}.
   */
  function groundCoolingOf(setting, percent) {
    if (setting === "Static") return { share: 0 };
    if (setting !== "Capacitance") return { why: `S03 h_21 reads "${setting}", neither Static nor Capacitance` };
    const p = typeof percent === "number" ? percent : parseFloat(String(percent ?? "").replace("%", ""));
    if (!Number.isFinite(p) || p < 0 || p > 100) return { why: `S03 i_21 reads "${percent}", not a % from 0 to 100` };
    return { share: Math.min(p, 50) / 50 };
  }

  function run(b, months, fc, opts) {
    const tYear = yearMean(months);
    const hAir = b.air.reduce((s, e) => s + e.A * e.U, 0);
    const hGround = b.ground.reduce((s, e) => s + e.A * e.U, 0);
    const tb = b.tbPercent / 100;
    const cmA = cmOf(b) * b.floorArea;
    const extraLs = Math.max(0, b.boost - 1) * b.ventLs;
    const out = [];
    for (let m = 0; m < 12; m++) {
      const t = DAYS[m] * 24;
      const dAir = b.setpoint - months.t_mean[m];
      // S03's Capacitance takes its share of a ground cooler than the setpoint (the credit), never of a warmer one
      const dGround = (b.setpoint - tYear) * (b.setpoint > tYear ? (b.groundCooling ?? 1) : 1);
      const eps = opts.recovery ? b.hrvPercent / 100 : 0;
      const hVent = rhoC(b) * b.ventLs * (1 - (eps * fc.hotHours[m]) / t); // time average
      const hLeak = rhoC(b) * b.leakLs;
      // losses, kWh (negative = heat in)
      const loss = {};
      for (const e of b.air) loss[e.key] = (e.A * e.U * dAir * t) / 1000;
      for (const e of b.ground) loss[e.key] = (e.A * e.U * dGround * t) / 1000;
      loss.tb = (tb * (hAir * dAir + hGround * dGround) * t) / 1000;
      loss.vent = (rhoC(b) * b.ventLs * (dAir * t + eps * fc.hotKh[m])) / 1000;
      loss.leak = (hLeak * dAir * t) / 1000;
      const fcKWh = opts.freeCooling ? (rhoC(b) * extraLs * fc.kh[m]) / 1000 : 0;
      loss.freeCooling = fcKWh;
      const { gain, sky } = monthGains(b, months, m, t);
      const qht = Object.values(loss).reduce((s, v) => s + v, 0);
      const qgn = Object.values(gain).reduce((s, v) => s + v, 0) - sky;
      const hFc = (rhoC(b) * extraLs * (opts.freeCooling ? fc.hours[m] : 0)) / t;
      const sumH = hAir + hGround + tb * (hAir + hGround) + hVent + hLeak + hFc;
      const bal = monthBalance({ qht, qgn, cmA, sumH });
      out.push({ month: m, loss, gain, sky, qht, qgn, ...bal });
    }
    return out;
  }

  /**
   * Each heat-in term's share of the need, summed over the year:
   * {key: kWh}. Opaque solar is credited to its element's key.
   */
  function attribute(monthsOut) {
    const rows = {};
    for (const mo of monthsOut) {
      if (mo.need <= 0) continue;
      const inflow = {};
      for (const [k, v] of Object.entries(mo.gain)) {
        const key = k.startsWith("opaque:") ? k.slice(7) : k;
        inflow[key] = (inflow[key] || 0) + Math.max(0, v);
      }
      for (const [k, v] of Object.entries(mo.loss)) {
        if (v < 0) inflow[k] = (inflow[k] || 0) + mo.eta * -v;
      }
      const total = Object.values(inflow).reduce((s, v) => s + v, 0);
      if (total <= 0) continue;
      for (const [k, v] of Object.entries(inflow)) {
        rows[k] = (rows[k] || 0) + (mo.need * v) / total;
      }
    }
    return rows;
  }

  /**
   * The annual latent load, kWh, F280 Annex B per month (header): DHD_m =
   * max(0, w̄_out,m - wIn) on the leakage and ventilation, the occupants'
   * 67 W over their share of the hours, each month weighted by f_C.
   *   -> {vent, leak, people, total, months: [{dhd, vent, leak, people}]}
   */
  function latentLoad(b, months, wIn, fC) {
    // ASHRAE 140 Class II extracts no latent heat (header)
    const on = b.latentMethod === "ASHRAE140" ? 0 : 1;
    const occupiedShare = on * Math.min(1, (b.occupiedHours || 0) / 8760);
    // LATENT RECOVERY - an ERV only (an HRV's core passes no moisture): the
    // ventilation's latent x (1 - LRE), LRE the unit's rated latent recovery
    // at the cooling test condition (HVI / CSA C439 data sheet). Leakage and
    // the free-cooling boost bypass the core, so they keep theirs.
    // PENDING THE HOURLY ENGINE (ABCD-OBJECTIVE-PRO P7): this is the monthly
    // mean, on the month's mean DHD. Hourly, apply the LRE per hour to
    // 3 W/(L/s·g/kg) x ventLs x max(0, w_out,h - wIn) from the station's
    // hourly year (ClimateStation's hourly.w, g/kg - the same series
    // freeCooling reads), on the hours the coil runs; recovery then follows
    // the weather the way the sensible HRV already does (hotHours / hotKh).
    // An ERV also returns moisture to a dry winter house - that is the
    // heating side's, not counted here.
    const lre = ervLre(b);
    const out = { vent: 0, leak: 0, people: 0, total: 0, months: [] };
    for (let m = 0; m < 12; m++) {
      const t = DAYS[m] * 24 * fC[m]; // the month's cooling hours
      const dhd = on * Math.max(0, months.w_mean[m] - wIn);
      const mo = {
        dhd,
        vent: (LATENT_W_PER_LS_GKG * airOf(b) * b.ventLs * (1 - lre) * dhd * t) / 1000,
        leak: (LATENT_W_PER_LS_GKG * airOf(b) * b.leakLs * dhd * t) / 1000,
        people:
          (LATENT_W_PER_PERSON * (b.occupants || 0) * occupiedShare * t) / 1000,
      };
      out.vent += mo.vent;
      out.leak += mo.leak;
      out.people += mo.people;
      out.months.push(mo);
    }
    out.total = out.vent + out.leak + out.people;
    return out;
  }

  /** An ERV's latent recovery share, 0-1 (0 for an HRV, whatever l_122 says). */
  function ervLre(b) {
    return b.recoveryType === "ERV"
      ? Math.min(1, Math.max(0, (b.ervLatentPercent || 0) / 100))
      : 0;
  }

  /**
   * The design latent gain, W - F280 Annex B.6.3.1: DHD = ho - hi (never
   * < 0), ho the outdoor humidity ratio at the July 2.5 % dry bulb and its
   * coincident wet bulb, g/kg. By method (header): F280 as written (hi =
   * 9.3 g/kg, no ERV credit) · OBJECTIVE (hi given, the ventilation's share
   * x (1 - LRE)) · ASHRAE140 none.
   */
  function designLatent({
    occupants,
    ventLs,
    leakLs,
    ho,
    method = "F280",
    hi = F280_INDOOR_W,
    recoveryType,
    ervLatentPercent,
  }) {
    if (method === "ASHRAE140") return 0;
    const objective = method === "OBJECTIVE";
    const dhd = Math.max(0, ho - (objective ? hi : F280_INDOOR_W));
    const lre = objective ? ervLre({ recoveryType, ervLatentPercent }) : 0;
    return (
      LATENT_W_PER_PERSON * occupants +
      LATENT_W_PER_LS_GKG * (leakLs + ventLs * (1 - lre)) * dhd
    );
  }

  /**
   * The year: the three runs and what the app's ids read.
   *   sensible      Σ need, no free cooling, no recovery
   *   latent        latentLoad, the same in every run (free cooling's air
   *                 is drier than inside; the HRV moves no moisture)
   *   unmitigated   sensible + latent                         (d_129)
   *   recovered     the recovery's saving                    (d_123)
   *   freeCooling   the free cooling's saving, after recovery (h_124)
   *   freeCoolingPotential  Σ the extra flow's K.h credit, uncapped
   *   mitigated     Σ need with both, + latent                (m_129)
   *   rowsSensible  the sensible need by term (attribute)
   *   rows          rowsSensible + the latent on vent, leak and internal;
   *                 they sum to unmitigated
   *   coolingDays   Σ days x f_C, f_C = Q_C,nd / (Q_C,nd + Q_H,nd) on the
   *                 mitigated run (m_124)
   */
  function annual(b, months, fc) {
    const none = run(b, months, fc, { freeCooling: false, recovery: false });
    const hr = run(b, months, fc, { freeCooling: false, recovery: true });
    const both = run(b, months, fc, { freeCooling: true, recovery: true });
    const sum = r => r.reduce((s, mo) => s + mo.need, 0);
    const extraLs = Math.max(0, b.boost - 1) * b.ventLs;
    const heatingYr = heatingYear(b, months);
    const heating = heatingYr.months.map(mo => mo.need);
    const fC = both.map((mo, m) =>
      mo.need > 0 ? mo.need / (mo.need + heating[m]) : 0
    );
    const latent = latentLoad(b, months, fc.wIn, fC);
    const rowsSensible = attribute(none);
    const rows = { ...rowsSensible };
    for (const [row, kWh] of [
      ["vent", latent.vent],
      ["leak", latent.leak],
      ["internal", latent.people],
    ]) {
      if (kWh > 0) rows[row] = (rows[row] || 0) + kWh;
    }
    return {
      sensible: sum(none),
      latent,
      unmitigated: sum(none) + latent.total,
      recovered: sum(none) - sum(hr),
      freeCooling: sum(hr) - sum(both),
      freeCoolingPotential:
        (rhoC(b) * extraLs * fc.kh.reduce((s, v) => s + v, 0)) / 1000,
      mitigated: sum(both) + latent.total,
      rowsSensible,
      rows,
      coolingDays: fC.reduce((s, f, m) => s + f * DAYS[m], 0),
      heating: heatingYr,
      months: { none, hr, both, heating, fC },
    };
  }

  window.TEUI.CoolingISO52016 = {
    DAYS,
    CM_PER_AREA,
    cmPerArea,
    CM_STATED_KJ,
    statedMass,
    cmOf,
    irradiation,
    lossUtilisation,
    gainUtilisation,
    monthBalance,
    heatingBalance,
    heatingMonths,
    heatingNeeds,
    groundCoolingOf,
    heatingYear,
    heatingRows,
    run,
    attribute,
    latentLoad,
    designLatent,
    F280_INDOOR_W,
    F280_PRESSURE,
    F_W,
    SOL_OUT,
    solarFactor,
    A_SOL,
    annual,
  };
})();
