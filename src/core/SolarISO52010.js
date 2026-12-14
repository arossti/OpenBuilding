/**
 * SolarISO52010.js - ISO 52010-1: the sun's position and the irradiance on a
 * surface of any orientation and tilt, by the Perez (1990) anisotropic sky,
 * from an hour's direct normal and diffuse horizontal irradiance.
 *
 * A line-for-line port of tools/climate/iso52010.py (validated hour by hour
 * against the EPB Center's Demo_ISO_52010-1_Output_TMY_Strasbourg workbook by
 * test_iso52010.py), for the hourly method (O4-VENTING Phase 1, V3): a
 * station's hours come as GHI / DNI / DHI (climate/stations/<id>.sol, written
 * by tools/climate/solar_hourly.py) and the faces are computed here.
 * test/witness/solar-iso52010.cjs checks the port at every station: its
 * monthly sums equal the station table's sol_* at every CWEC station (to the
 * table's 0.01 kWh/m²) and the Python's from the same file everywhere.
 *
 * Conventions, ISO 52010-1's: azimuths from SOUTH, positive towards EAST,
 * negative towards WEST (north = 180); tilt from horizontal (vertical = 90).
 * Hours are numbered 1..24, each value the mean over the hour ENDING at it,
 * in local standard time (`tz`, hours from UTC), unless the station says
 * `solar_time` (the old TMY format: its hours are already solar time).
 */
(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  root.TEUI = root.TEUI || {};

  const DEG = Math.PI / 180;
  const SOLAR_CONSTANT = 1370; // W/m², ISO 52010-1
  const HOURS = 8760;
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_START = DAYS.map((_, m) => DAYS.slice(0, m).reduce((s, d) => s + d, 0));

  /** The station table's 9 surfaces (cwec_monthly.SURFACES): [key, tilt, azimuth]. */
  const SURFACES = [
    ["sol_H", 0, 0],
    ["sol_N", 90, 180],
    ["sol_NE", 90, 135],
    ["sol_E", 90, 90],
    ["sol_SE", 90, 45],
    ["sol_S", 90, 0],
    ["sol_SW", 90, -45],
    ["sol_W", 90, -90],
    ["sol_NW", 90, -135]
  ];

  /** Solar declination, degrees (nday = day of year, 1..365). */
  function declination(nday) {
    const r = (360 / 365) * nday * DEG;
    return (
      0.33281 -
      22.984 * Math.cos(r) -
      0.3499 * Math.cos(2 * r) -
      0.1398 * Math.cos(3 * r) +
      3.7872 * Math.sin(r) +
      0.03205 * Math.sin(2 * r) +
      0.07187 * Math.sin(3 * r)
    );
  }

  /** Equation of time, minutes. */
  function equationOfTime(nday) {
    if (nday < 21) return 2.6 + 0.44 * nday;
    if (nday < 136) return 5.2 + 9.0 * Math.cos((nday - 43) * 0.0357);
    if (nday < 241) return 1.4 - 5.0 * Math.cos((nday - 135) * 0.0449);
    if (nday < 336) return -6.3 - 10.0 * Math.cos((nday - 306) * 0.036);
    return 0.45 * (nday - 359);
  }

  /** {alt, az} in degrees for the middle of the hour ending at `hour`. */
  function solarPosition(nday, hour, lat, lon, tz, solarTime = false) {
    const tSol = solarTime ? hour : hour - equationOfTime(nday) / 60 - (tz - lon / 15);
    let omega = (180 / 12) * (12.5 - tSol); // hour angle, positive before solar noon
    if (omega > 180) omega -= 360;
    if (omega < -180) omega += 360;
    const d = declination(nday) * DEG;
    const phi = lat * DEG;
    const w = omega * DEG;
    const sinAlt = Math.sin(d) * Math.sin(phi) + Math.cos(d) * Math.cos(phi) * Math.cos(w);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    if (Math.cos(alt) < 1e-9) return { alt: alt / DEG, az: 0 };
    const sinAz = (Math.cos(d) * Math.sin(w)) / Math.cos(alt);
    const cosAz = (Math.cos(w) * Math.cos(d) * Math.sin(phi) - Math.sin(d) * Math.cos(phi)) / Math.cos(alt);
    return { alt: alt / DEG, az: Math.atan2(sinAz, cosAz) / DEG };
  }

  // Perez et al. (1990) brightness bins, as tabulated in ISO 52010-1:
  // upper bound of epsilon, f11, f12, f13, f21, f22, f23.
  const PEREZ = [
    [1.065, -0.008, 0.588, -0.062, -0.06, 0.072, -0.022],
    [1.23, 0.13, 0.683, -0.151, -0.019, 0.066, -0.029],
    [1.5, 0.33, 0.487, -0.221, 0.055, -0.064, -0.026],
    [1.95, 0.568, 0.187, -0.295, 0.109, -0.152, -0.014],
    [2.8, 0.873, -0.392, -0.362, 0.226, -0.462, 0.001],
    [4.5, 1.132, -1.237, -0.412, 0.288, -0.823, 0.056],
    [6.2, 1.06, -1.6, -0.359, 0.264, -1.127, 0.131],
    [Infinity, 0.678, -0.327, -0.25, 0.156, -1.377, 0.251]
  ];
  const KAPPA = 1.041; // rad^-3

  function airMass(alt) {
    if (alt >= 10) return 1 / Math.sin(alt * DEG);
    return 1 / (Math.sin(alt * DEG) + 0.15 * (alt + 3.885) ** -1.253);
  }

  /** Circumsolar (f1) and horizon (f2) brightening coefficients. */
  function perezF1F2(nday, alt, gDif, gDirN) {
    if (gDif <= 0 || alt <= 0) return { f1: 0, f2: 0 };
    const z = (90 - alt) * DEG;
    const eps = ((gDif + gDirN) / gDif + KAPPA * z ** 3) / (1 + KAPPA * z ** 3);
    const iExt = SOLAR_CONSTANT * (1 + 0.033 * Math.cos((360 / 365) * nday * DEG));
    const delta = (airMass(alt) * gDif) / iExt;
    for (const [bound, f11, f12, f13, f21, f22, f23] of PEREZ) {
      if (eps < bound) {
        return {
          f1: Math.max(0, f11 + f12 * delta + f13 * z),
          f2: f21 + f22 * delta + f23 * z
        };
      }
    }
    throw new Error("unreachable");
  }

  /**
   * {total, diffuse} W/m² on a surface; diffuse per ISO 52010-1 excludes the
   * circumsolar part (counted with direct) and includes the horizon band and
   * the ground-reflected part. rho = ground reflectance (0.2).
   */
  function irradiance(nday, alt, az, gDif, gDirN, tilt, orient, rho = 0.2) {
    if (alt <= 0) return { total: 0, diffuse: 0, beam: 0, sky: 0, ground: 0 };
    const b = tilt * DEG;
    const cosIc = Math.sin(alt * DEG) * Math.cos(b) + Math.cos(alt * DEG) * Math.sin(b) * Math.cos((az - orient) * DEG);
    const { f1, f2 } = perezF1F2(nday, alt, gDif, gDirN);
    const a = Math.max(0, cosIc);
    const bb = Math.max(Math.cos(85 * DEG), Math.sin(alt * DEG));
    const direct = gDirN * a;
    const circumsolar = (gDif * f1 * a) / bb;
    const sky = gDif * (((1 - f1) * (1 + Math.cos(b))) / 2 + f2 * Math.sin(b));
    const ground = ((gDirN * Math.sin(alt * DEG) + gDif) * rho * (1 - Math.cos(b))) / 2;
    // beam / sky / ground: the parts a window's own shade cuts differently (WindowShading.js)
    return {
      total: direct + circumsolar + sky + ground,
      diffuse: sky + ground,
      beam: direct + circumsolar,
      sky,
      ground
    };
  }

  /** A .sol file's bytes (ArrayBuffer) -> {ghi, dni, dhi}, Int16Array x 8760 each, W/m². */
  function unpack(buffer) {
    if (buffer.byteLength !== 3 * HOURS * 2) {
      throw new Error(`.sol: ${buffer.byteLength} bytes, expected ${3 * HOURS * 2}`);
    }
    const v = new DataView(buffer);
    const run = (i) => {
      const a = new Int16Array(HOURS);
      for (let k = 0; k < HOURS; k++) a[k] = v.getInt16(2 * (i * HOURS + k), true);
      return a;
    };
    return { ghi: run(0), dni: run(1), dhi: run(2) };
  }

  /** The day of year (1..365), month (0..11) and hour (1..24) of hour k. */
  function hourOf(k) {
    const nday = Math.floor(k / 24) + 1;
    let m = 11;
    while (MONTH_START[m] >= nday) m--;
    return { nday, month: m, hour: (k % 24) + 1 };
  }

  /**
   * Irradiance on each surface for every hour: {key: Float64Array(8760)}, W/m².
   * station = {lat, lon, tz, solar_time?}; sol = unpack()'s; surfaces =
   * [[key, tilt, azimuth], ...] (default the station table's 9).
   */
  function hourly(station, sol, surfaces = SURFACES) {
    const out = {};
    for (const [key] of surfaces) out[key] = new Float64Array(HOURS);
    for (let k = 0; k < HOURS; k++) {
      if (sol.ghi[k] <= 0) continue;
      const { nday, hour } = hourOf(k);
      const { alt, az } = solarPosition(nday, hour, station.lat, station.lon, station.tz, !!station.solar_time);
      for (const [key, tilt, orient] of surfaces) {
        out[key][k] = irradiance(nday, alt, az, sol.dhi[k], sol.dni[k], tilt, orient).total;
      }
    }
    return out;
  }

  /**
   * hourly()'s parts, for a window's own shade (WindowShading.js): { sun: { alt, az }, [key]: { beam, sky,
   * ground } }, Float64Array(8760) each (W/m², degrees); beam = direct + circumsolar. beam + sky + ground of a
   * surface is hourly()'s value for it.
   */
  function hourlyParts(station, sol, surfaces = SURFACES) {
    const out = { sun: { alt: new Float64Array(HOURS), az: new Float64Array(HOURS) } };
    for (const [key] of surfaces) {
      out[key] = { beam: new Float64Array(HOURS), sky: new Float64Array(HOURS), ground: new Float64Array(HOURS) };
    }
    for (let k = 0; k < HOURS; k++) {
      if (sol.ghi[k] <= 0) continue;
      const { nday, hour } = hourOf(k);
      const { alt, az } = solarPosition(nday, hour, station.lat, station.lon, station.tz, !!station.solar_time);
      out.sun.alt[k] = alt;
      out.sun.az[k] = az;
      for (const [key, tilt, orient] of surfaces) {
        const r = irradiance(nday, alt, az, sol.dhi[k], sol.dni[k], tilt, orient);
        out[key].beam[k] = r.beam;
        out[key].sky[k] = r.sky;
        out[key].ground[k] = r.ground;
      }
    }
    return out;
  }

  /**
   * hourlyParts()'s totals, beam + sky + ground: hourly()'s {key: Float64Array(8760)}, W/m², with the parts
   * kept on `.parts` (the form HourlyBalance.year takes: totals for a facing, parts for a window's own shade).
   */
  function totals(parts) {
    const out = {};
    for (const key of Object.keys(parts)) {
      if (key === "sun") continue;
      const p = parts[key];
      const t = new Float64Array(HOURS);
      for (let k = 0; k < HOURS; k++) t[k] = p.beam[k] + p.sky[k] + p.ground[k];
      out[key] = t;
    }
    out.parts = parts;
    return out;
  }

  /** hourly()'s, summed by month: {key: [12]}, kWh/m² (the station table's sol_*). */
  function monthly(station, sol, surfaces = SURFACES) {
    const h = hourly(station, sol, surfaces);
    const out = {};
    for (const [key] of surfaces) {
      const sums = new Array(12).fill(0);
      for (let k = 0; k < HOURS; k++) sums[hourOf(k).month] += h[key][k];
      out[key] = sums.map((s) => s / 1000);
    }
    return out;
  }

  root.TEUI.SolarISO52010 = {
    SURFACES,
    declination,
    equationOfTime,
    solarPosition,
    perezF1F2,
    irradiance,
    unpack,
    hourOf,
    hourly,
    hourlyParts,
    totals,
    monthly
  };
})();
