/**
 * WindowShading.js - the shade a window's own geometry casts on its glass, hour by hour: its reveal (the
 * glass set back in the wall), an overhang over it and fins beside it. Andy 2026-12-13: self-shading "can
 * be calculated"; overhang and fin dimensions govern the shading % in winter and summer alike, "as the
 * shading fins are static geometry for all seasons".
 *
 * Geometry from first principles, no fitted coefficients (PHPP's reveal correlation is PHI's; ISO 52016-1
 * Annex F's method is in a separate EPB tool not held here). For each hour:
 *   - the beam (direct + circumsolar, ISO 52010-1 counts the circumsolar with the direct) is cut by the
 *     share of the glass in shadow: the glass is sampled on an N x N grid and a ray from each point toward
 *     the sun is tested against every obstruction;
 *   - the sky and ground diffuse are each cut by the share of that half of the view the obstructions hide,
 *     integrated once per window over the glass and the hemisphere, weighted by the cosine to the glass
 *     (isotropic sky and ground; the Perez horizon band is taken with the sky).
 *
 * Coordinates, wall-local, metres: x along the wall to the RIGHT as seen from OUTSIDE, y up, z out of the
 * wall. The glass is the rectangle x 0..W, y 0..H at z = 0 (its sill at y = 0). Azimuths are ISO 52010-1's
 * (from south, positive east), so a sun east of the wall's normal is to the right of a south wall.
 *
 * geom = {
 *   W, H,                        the glass's width and height, m (> 0)
 *   reveal: R,                   the glass's setback behind the wall face, m (0 or absent: flush)
 *   overhang: { D, L, ext },     depth from the wall face; L its height above the head; ext how far it runs
 *                                past each jamb (absent: 100 m, a full-length overhang)
 *   fins: { left: { D, L, below, above }, right: { ... } }
 *                                depth from the wall face; L the gap from the jamb; the fin runs from `below`
 *                                under the sill to `above` over the head (absent: 0 and the overhang's L, else 0)
 * }
 * The overhang and the fins stand on the wall face, R in front of the glass. Windows are vertical (Andy
 * 2026-12-11); a skylight or an "Average" facing takes no geometry.
 */
(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  root.TEUI = root.TEUI || {};

  const DEG = Math.PI / 180;
  const FAR = 100; // m: an overhang with no stated extension runs the wall's length

  function num(v) {
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  }

  /**
   * The geometry's obstructions as rectangles in wall-local coordinates:
   * { axis: "y" | "x", at, a: [lo, hi], z: [lo, hi] } is the plane y = at (a along x) or x = at (a along y).
   * Refuses a window without a positive width and height (no quiet default).
   */
  function obstructions(geom) {
    const W = geom && geom.W;
    const H = geom && geom.H;
    if (!(W > 0) || !(H > 0)) throw new Error(`WindowShading: the glass needs W and H > 0 (W ${W}, H ${H})`);
    const R = Math.max(0, num(geom.reveal));
    const out = [];
    if (R > 0) {
      out.push({ axis: "y", at: H, a: [0, W], z: [0, R] }); // head
      out.push({ axis: "x", at: 0, a: [0, H], z: [0, R] }); // left jamb
      out.push({ axis: "x", at: W, a: [0, H], z: [0, R] }); // right jamb
    }
    const o = geom.overhang;
    const oL = o ? Math.max(0, num(o.L)) : 0;
    if (o && num(o.D) > 0) {
      const ext = o.ext === undefined || o.ext === null ? FAR : Math.max(0, num(o.ext));
      out.push({ axis: "y", at: H + oL, a: [-ext, W + ext], z: [R, R + o.D] });
    }
    const fins = geom.fins || {};
    for (const side of ["left", "right"]) {
      const f = fins[side];
      if (!f || !(num(f.D) > 0)) continue;
      const gap = Math.max(0, num(f.L));
      const below = Math.max(0, num(f.below));
      const above = f.above === undefined || f.above === null ? (o && num(o.D) > 0 ? oL : 0) : Math.max(0, num(f.above));
      out.push({ axis: "x", at: side === "left" ? -gap : W + gap, a: [-below, H + above], z: [R, R + f.D] });
    }
    return out;
  }

  /** Does the ray from (x, y, 0) along s = [sx, sy, sz] (sz > 0) meet a rectangle? */
  function blocked(x, y, s, rects) {
    for (const r of rects) {
      let t;
      let a;
      if (r.axis === "y") {
        if (Math.abs(s[1]) < 1e-12) continue;
        t = (r.at - y) / s[1];
        a = x + t * s[0];
      } else {
        if (Math.abs(s[0]) < 1e-12) continue;
        t = (r.at - x) / s[0];
        a = y + t * s[1];
      }
      if (!(t > 0)) continue;
      const z = t * s[2];
      if (z >= r.z[0] && z <= r.z[1] && a >= r.a[0] && a <= r.a[1]) return true;
    }
    return false;
  }

  /** The sun's direction in wall-local coordinates: alt and az in degrees, the wall's azimuth `orient`. */
  function sunVector(alt, az, orient) {
    const g = (az - orient) * DEG;
    const ca = Math.cos(alt * DEG);
    return [ca * Math.sin(g), Math.sin(alt * DEG), ca * Math.cos(g)];
  }

  /** The share of the glass in shadow (0..1) with the sun at alt / az; 0 when the sun is behind the wall. */
  function beamShaded(geom, alt, az, orient, n = 40, rects = obstructions(geom)) {
    const s = sunVector(alt, az, orient);
    if (!(s[1] > 0) || !(s[2] > 1e-9) || rects.length === 0) return 0;
    let hit = 0;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * geom.W;
      for (let j = 0; j < n; j++) {
        if (blocked(x, ((j + 0.5) / n) * geom.H, s, rects)) hit++;
      }
    }
    return hit / (n * n);
  }

  /**
   * The share of the sky and of the ground the glass still sees (1 = unobstructed), each weighted by the
   * cosine to the glass: { sky, ground }. Directions are sampled evenly in projected solid angle.
   */
  function diffuseFactors(geom, opts = {}) {
    const rects = opts.rects || obstructions(geom);
    if (rects.length === 0) return { sky: 1, ground: 1 };
    const np = opts.points || 8;
    const nu = opts.rings || 36;
    const nv = opts.sectors || 72;
    let sky = 0;
    let skyOpen = 0;
    let ground = 0;
    let groundOpen = 0;
    for (let iu = 0; iu < nu; iu++) {
      const sinT = Math.sqrt((iu + 0.5) / nu);
      const cosT = Math.sqrt(1 - sinT * sinT);
      for (let iv = 0; iv < nv; iv++) {
        const phi = ((iv + 0.5) / nv) * 2 * Math.PI;
        const d = [sinT * Math.cos(phi), sinT * Math.sin(phi), cosT];
        const up = d[1] > 0;
        for (let i = 0; i < np; i++) {
          const x = ((i + 0.5) / np) * geom.W;
          for (let j = 0; j < np; j++) {
            const open = !blocked(x, ((j + 0.5) / np) * geom.H, d, rects);
            if (up) {
              sky++;
              if (open) skyOpen++;
            } else {
              ground++;
              if (open) groundOpen++;
            }
          }
        }
      }
    }
    return { sky: sky ? skyOpen / sky : 1, ground: ground ? groundOpen / ground : 1 };
  }

  /**
   * The irradiance reaching the glass, hour by hour, W/m2 of glass: Float64Array(8760).
   * parts = SolarISO52010.hourlyParts(...)'s { sun: { alt, az }, [key]: { beam, sky, ground } }; key the
   * window's facing's surface (sol_S ...), orient its azimuth.
   */
  function hourly(geom, key, orient, parts, opts = {}) {
    const p = parts[key];
    if (!p) throw new Error(`WindowShading: no irradiance for ${key}`);
    const rects = obstructions(geom);
    const f = diffuseFactors(geom, { ...opts, rects });
    const n = opts.n || 40;
    const out = new Float64Array(p.beam.length);
    for (let k = 0; k < out.length; k++) {
      const beam = p.beam[k] > 0 ? p.beam[k] * (1 - beamShaded(geom, parts.sun.alt[k], parts.sun.az[k], orient, n, rects)) : 0;
      out[k] = beam + p.sky[k] * f.sky + p.ground[k] * f.ground;
    }
    return { sun: out, diffuse: f };
  }

  /**
   * The sun on the glass by day, shaded and open: { shaded, open } Float64Array(365) each, Wh/m2 of glass, and
   * the diffuse factors. The season's or month's shading % is 100 x (1 - shaded / open) over its days.
   */
  function daily(geom, key, orient, parts, opts = {}) {
    const { sun, diffuse } = hourly(geom, key, orient, parts, opts);
    const p = parts[key];
    const shaded = new Float64Array(365);
    const open = new Float64Array(365);
    for (let k = 0; k < sun.length; k++) {
      const d = Math.floor(k / 24);
      shaded[d] += sun[k];
      open[d] += p.beam[k] + p.sky[k] + p.ground[k];
    }
    return { shaded, open, diffuse };
  }

  /** The shading % over the days `take(nday)` selects (nday 1..365), from daily()'s sums. */
  function percentOver(days, take) {
    let a = 0;
    let b = 0;
    for (let d = 0; d < 365; d++) {
      if (!take(d + 1)) continue;
      a += days.shaded[d];
      b += days.open[d];
    }
    return b > 0 ? 100 * (1 - a / b) : 0;
  }

  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  /** The shading % month by month (12), from daily()'s sums: what the monthly balance takes. */
  function monthly(days) {
    let first = 1;
    return MONTH_DAYS.map((n) => {
      const lo = first;
      first += n;
      return percentOver(days, (d) => d >= lo && d < lo + n);
    });
  }

  /**
   * The window's shading %, winter and summer, from the hourly result: 100 x (1 - shaded / unshaded) over
   * each season's hours. isSummer(nday) says which days are summer (S03's cooling days, as S09's lighting
   * season counts them).
   */
  function seasonal(geom, key, orient, parts, isSummer, opts = {}) {
    const days = daily(geom, key, orient, parts, opts);
    return {
      winter: percentOver(days, (d) => !isSummer(d)),
      summer: percentOver(days, isSummer),
      diffuse: days.diffuse
    };
  }

  /**
   * S03's cooling days as a summer: `days` centred on 212.0, the middle of 1 June (day 151.0) to 30 September
   * (273.0), as S09's lighting season takes them (InternalGainsNodes COOLING_SEASON_MID). Day nday spans
   * [nday - 1, nday]; it is summer when its middle falls inside.
   */
  function summerOf(days) {
    const half = Math.max(0, Math.min(365, num(days))) / 2;
    return (nday) => Math.abs(nday - 0.5 - 212) < half;
  }

  // a vertical compass facing (S10's orientation): its surface in SolarISO52010.SURFACES and its azimuth
  // (ISO 52010-1: from south, positive east). Skylight, Average and Garage take no geometry.
  const FACING = {
    North: ["sol_N", 180],
    NorthEast: ["sol_NE", 135],
    East: ["sol_E", 90],
    SouthEast: ["sol_SE", 45],
    South: ["sol_S", 0],
    SouthWest: ["sol_SW", -45],
    West: ["sol_W", -90],
    NorthWest: ["sol_NW", -135]
  };

  // forWindow()'s results: station|facing|geometry -> { days, months }
  const memo = new Map();

  /**
   * A window's own shade on a station's sun, cached: { days (daily()'s), months (12 %, monthly()'s) }.
   * station: its id, for the cache; parts: SolarISO52010.hourlyParts of it. Refuses a facing that is not a
   * vertical compass one, and (obstructions()) a glass without W and H, by throwing.
   */
  function forWindow(station, parts, facing, geom) {
    const f = FACING[facing];
    if (!f) throw new Error(`WindowShading: a window's own shade needs a compass facing, not "${facing}"`);
    const id = `${station}|${facing}|${JSON.stringify(geom)}`;
    if (memo.has(id)) return memo.get(id);
    const days = daily(geom, f[0], f[1], parts);
    const r = { days, months: monthly(days) };
    if (memo.size > 200) memo.clear();
    memo.set(id, r);
    return r;
  }

  root.TEUI.WindowShading = {
    FACING,
    obstructions,
    sunVector,
    beamShaded,
    diffuseFactors,
    hourly,
    daily,
    forWindow,
    percentOver,
    monthly,
    seasonal,
    summerOf
  };
})();
