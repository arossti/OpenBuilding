/**
 * WindowAngle.js - a window's solar transmittance by the sun's angle of incidence, from its glass's own
 * centre-of-glass U and g (the integration plan's item 4, Andy 2026-12-14: "window solar by the sun's
 * angle, from the product's own glazing data"). On the ISO 52016-1 paths it replaces the flat F_W 0.9
 * (CoolingISO52016) for a window whose Opening Builder product states its glass.
 *
 * The model is EnergyPlus's simple glazing system (Arasteh, Kohler and Griffith, LBNL-2804E, 2009), as the
 * EnergyPlus source states it (src/EnergyPlus/WindowManager.cc, TransAndReflAtPhi, the SimpleGlazingSystem
 * branch; EnergyPlus, Copyright (c) 1996-present, The Board of Trustees of the University of Illinois, The
 * Regents of the University of California through Lawrence Berkeley National Laboratory, Oak Ridge National
 * Laboratory managed by UT-Battelle, and others; BSD-style licence): ten curves of the transmittance at
 * incidence phi over the normal's, tau(cos phi) = b c + c c^2 + d c^3 + e c^4 (c = cos phi), one per kind of
 * glazing (A single clear ... J triple coated), chosen and blended by the glazing's U and SHGC in 28 cells.
 * Here U is the product's Ug and SHGC its g (EN 410, normal incidence), as the model takes them.
 *
 * Applied to the whole g: the gain at phi is g x tau(phi), the beam at its own angle each hour and the sky and
 * ground at the hemispherical mean, 2 x integral of tau(phi) cos(phi) sin(phi) d(phi) over 0..90 degrees.
 */
(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  root.TEUI = root.TEUI || {};

  const DEG = Math.PI / 180;
  const HOURS = 8760;

  // [b, c, d, e] of each curve (its constant term is 0 for every one): WindowManager.cc's TransCurveA..J
  const CURVES = {
    A: [3.36, -3.85, 1.49, 0.01], // single 3 mm clear
    B: [2.83, -2.42, 0.04, 0.55], // single 3 mm bronze
    C: [2.45, -1.58, -0.64, 0.77], // single 6 mm bronze
    D: [2.85, -2.58, 0.4, 0.35], // single 3 mm coated
    E: [1.51, 2.49, -5.87, 2.88], // double 3 mm clear, clear
    F: [1.21, 3.14, -6.37, 3.03], // double 3 mm coated, clear
    G: [1.09, 3.54, -6.84, 3.23], // double 3 mm tinted, clear
    H: [0.98, 3.83, -7.13, 3.33], // double 6 mm coated, clear
    I: [0.79, 3.93, -6.86, 3.15], // double 6 mm tinted, clear
    J: [0.08, 6.02, -8.84, 3.74] // triple 3 mm coated, clear, coated
  };

  /** Every curve and EnergyPlus's three blends at cos phi = c. */
  function curvesAt(c) {
    const t = {};
    for (const [k, [b, cc, d, e]] of Object.entries(CURVES)) t[k] = c * (b + c * (cc + c * (d + c * e)));
    t.FGHI = (t.F + t.G + t.H + t.I) / 4;
    t.FH = (t.F + t.H) / 2;
    t.BDCD = (t.B + t.D + t.C + t.D) / 4; // D twice, as EnergyPlus writes it
    return t;
  }

  // EnergyPlus's InterpolateBetweenTwoValues(X, X0, X1, F0, F1) and InterpolateBetweenFourValues(X, Y, X1,
  // X2, Y1, Y2, Fx1y1, Fx1y2, Fx2y1, Fx2y2): linear and bilinear
  const two = (x, x0, x1, f0, f1) => f0 + ((x - x0) / (x1 - x0)) * (f1 - f0);
  const four = (x, y, x1, x2, y1, y2, f11, f12, f21, f22) =>
    two(x, x1, x2, two(y, y1, y2, f11, f12), two(y, y1, y2, f21, f22));

  const U1 = 1.4195;
  const U2 = 1.7034;
  const U3 = 3.4068;
  const U4 = 4.5424;

  /**
   * tau(phi), the transmittance at incidence phi over the normal's, for cos phi = cs and a glazing of centre-of-glass
   * U (W/m2K) and SHGC: the 28 cells of TransAndReflAtPhi's simple glazing branch, threshold for threshold.
   */
  function tau(cs, U, S) {
    if (!(U > 0) || !(S > 0 && S < 1)) {
      throw new Error(`WindowAngle: the glass needs a U > 0 and an SHGC in (0, 1) (U ${U}, SHGC ${S})`);
    }
    if (!(cs > 0)) return 0;
    if (cs >= 1) return 1;
    const t = curvesAt(cs);
    let v;
    if (U < U1) {
      if (S > 0.45) v = t.E;
      else if (S >= 0.35) v = two(S, 0.35, 0.45, t.J, t.E);
      else v = t.J;
    } else if (U <= U2) {
      if (S > 0.55) v = t.E;
      else if (S > 0.5) v = four(U, S, U1, U2, 0.5, 0.55, t.E, t.E, t.FGHI, t.E);
      else if (S > 0.45) v = two(U, U1, U2, t.E, t.FGHI);
      else if (S > 0.35) v = four(U, S, U1, U2, 0.35, 0.45, t.J, t.E, t.FGHI, t.FGHI);
      else if (S > 0.3) v = two(U, U1, U2, t.J, t.FGHI);
      else if (S > 0.25) v = four(U, S, U1, U2, 0.25, 0.3, t.J, t.J, t.FH, t.FGHI);
      else v = two(U, U1, U2, t.J, t.FH);
    } else if (U < U3) {
      if (S > 0.55) v = t.E;
      else if (S >= 0.5) v = two(S, 0.5, 0.55, t.FGHI, t.E);
      else if (S > 0.3) v = t.FGHI;
      else if (S >= 0.25) v = two(S, 0.25, 0.3, t.FH, t.FGHI);
      else v = t.FH;
    } else if (U <= U4) {
      if (S > 0.65) v = two(U, U3, U4, t.E, t.A);
      else if (S > 0.6) v = four(U, S, U3, U4, 0.6, 0.65, t.E, t.E, t.BDCD, t.A);
      else if (S > 0.55) v = two(U, U3, U4, t.E, t.BDCD);
      else if (S > 0.5) v = four(U, S, U3, U4, 0.5, 0.55, t.FGHI, t.E, t.BDCD, t.BDCD);
      else if (S > 0.45) v = two(U, U3, U4, t.FGHI, t.BDCD);
      else if (S > 0.3) v = four(U, S, U3, U4, 0.3, 0.45, t.FGHI, t.FGHI, t.D, t.BDCD);
      else if (S > 0.25) v = four(U, S, U3, U4, 0.25, 0.3, t.FH, t.FGHI, t.D, t.D);
      else v = two(U, U3, U4, t.FH, t.D);
    } else {
      if (S > 0.65) v = t.A;
      else if (S >= 0.6) v = two(S, 0.6, 0.65, t.BDCD, t.A);
      else if (S > 0.45) v = t.BDCD;
      else if (S >= 0.3) v = two(S, 0.3, 0.45, t.D, t.BDCD);
      else v = t.D;
    }
    // not capped at 1: a curve may pass it just off the normal (A: 1.01), as EnergyPlus leaves it (it clamps T only)
    return Math.max(0, v);
  }

  /** The hemispherical mean of tau: 2 x integral of tau cos sin over 0..90 degrees (Simpson, 180 intervals). */
  function hemispherical(U, S) {
    const n = 180;
    const h = (Math.PI / 2) / n;
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const p = i * h;
      const f = tau(Math.cos(p), U, S) * Math.cos(p) * Math.sin(p);
      sum += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * f;
    }
    return (2 * sum * h) / 3;
  }

  // S10's facings: their surface in SolarISO52010.SURFACES, tilt and azimuth (ISO 52010-1: from south, positive east)
  const FACING = {
    North: ["sol_N", 90, 180],
    NorthEast: ["sol_NE", 90, 135],
    East: ["sol_E", 90, 90],
    SouthEast: ["sol_SE", 90, 45],
    South: ["sol_S", 90, 0],
    SouthWest: ["sol_SW", 90, -45],
    West: ["sol_W", 90, -90],
    NorthWest: ["sol_NW", 90, -135],
    Skylight: ["sol_H", 0, 0],
    Horizontal: ["sol_H", 0, 0]
  };
  const VERTICALS = ["North", "NorthEast", "East", "SouthEast", "South", "SouthWest", "West", "NorthWest"];

  /**
   * The sun on a window's glass after its angle, hour by hour, W/m2 of glass: { sun, open } Float64Array(8760)
   * each (open: the same sun at normal incidence, so sun / open is the hour's factor). parts =
   * SolarISO52010.hourlyParts(...). shade (optional) = WindowShading.hourly(...)'s result for this window: its
   * beam is what the shade leaves of the beam, its sky and ground scaled by its diffuse factors.
   * "Average" is the mean of the eight verticals (no shade); "Garage" sees no sun.
   */
  function hourly(facing, U, S, parts, shade) {
    const out = { sun: new Float64Array(HOURS), open: new Float64Array(HOURS) };
    if (facing === "Garage") return out;
    if (facing === "Average") {
      if (shade) throw new Error('WindowAngle: an "Average" facing takes no shading geometry');
      for (const f of VERTICALS) {
        const one = hourly(f, U, S, parts);
        for (let k = 0; k < HOURS; k++) {
          out.sun[k] += one.sun[k] / VERTICALS.length;
          out.open[k] += one.open[k] / VERTICALS.length;
        }
      }
      return out;
    }
    const fc = FACING[facing];
    if (!fc) throw new Error(`WindowAngle: no facing "${facing}"`);
    const [key, tilt, orient] = fc;
    const p = parts && parts[key];
    if (!p || !parts.sun) throw new Error(`WindowAngle: the solar parts have no ${key} (SolarISO52010.hourlyParts)`);
    const th = hemispherical(U, S);
    const b = tilt * DEG;
    for (let k = 0; k < HOURS; k++) {
      const alt = parts.sun.alt[k] * DEG;
      const cs = Math.sin(alt) * Math.cos(b) + Math.cos(alt) * Math.sin(b) * Math.cos((parts.sun.az[k] - orient) * DEG);
      let beam = p.beam[k];
      let diffuse = p.sky[k] + p.ground[k];
      if (shade) {
        diffuse = p.sky[k] * shade.diffuse.sky + p.ground[k] * shade.diffuse.ground;
        beam = Math.max(0, shade.sun[k] - diffuse);
      }
      out.open[k] = beam + diffuse;
      out.sun[k] = (beam > 0 ? beam * tau(cs, U, S) : 0) + diffuse * th;
    }
    return out;
  }

  /**
   * The monthly factor (12): sum(sun after angle) / sum(sun at normal incidence) over each month's hours,
   * what F_W stands for on the monthly balance. A month with no sun takes the hemispherical mean.
   */
  function monthly(facing, U, S, parts, shade, hours) {
    const SO = root.TEUI.SolarISO52010;
    if (!SO) throw new Error("WindowAngle: SolarISO52010.js is not loaded");
    const { sun, open } = hours || hourly(facing, U, S, parts, shade);
    const a = new Array(12).fill(0);
    const o = new Array(12).fill(0);
    for (let k = 0; k < HOURS; k++) {
      const m = SO.hourOf(k).month;
      a[m] += sun[k];
      o[m] += open[k];
    }
    const th = hemispherical(U, S);
    return a.map((x, m) => (o[m] > 0 ? x / o[m] : th));
  }

  // forWindow()'s results, by the station's solar parts (one object per station, ClimateStation.requestSolar), then
  // station|facing|U|SHGC|geometry -> { months, hours }. Both are read: the monthly balance takes .months
  // (CoolingNodes), the hourly balance .hours (HourlyBalance; the review of #259), so neither recomputes an angle
  // the other has. At most MEMO_PER windows a station (each .hours about 140 KB).
  const memo = new WeakMap();
  const MEMO_PER = 48;

  /**
   * A window's angle on a station's sun, cached: { months (monthly()'s 12), hours (hourly()'s) }. geom, its own
   * shade (WindowShading.js), or none: with one, the factor is over the sun the shade leaves.
   */
  function forWindow(station, parts, facing, U, S, geom) {
    if (!parts || typeof parts !== "object") throw new Error("WindowAngle: no solar parts (SolarISO52010.hourlyParts)");
    let byParts = memo.get(parts);
    if (!byParts) {
      byParts = new Map();
      memo.set(parts, byParts);
    }
    const id = `${station}|${facing}|${U}|${S}|${geom ? JSON.stringify(geom) : ""}`;
    if (byParts.has(id)) return byParts.get(id);
    let shade;
    if (geom) {
      const WS = root.TEUI.WindowShading;
      if (!WS) throw new Error("WindowAngle: a shading geometry, but WindowShading.js is not loaded");
      const f = WS.FACING[facing];
      if (!f) throw new Error(`WindowAngle: a window's own shade needs a compass facing, not "${facing}"`);
      shade = WS.hourly(geom, f[0], f[1], parts);
    }
    const hours = hourly(facing, U, S, parts, shade);
    const r = { months: monthly(facing, U, S, parts, shade, hours), hours };
    if (byParts.size >= MEMO_PER) byParts.clear();
    byParts.set(id, r);
    return r;
  }

  root.TEUI.WindowAngle = { CURVES, curvesAt, tau, hemispherical, hourly, monthly, forWindow, FACING };
})();
