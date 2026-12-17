/**
 * HourlyISO52016.js - ISO 52016-1:2017's hourly method (6.5.5, 6.5.6): one thermal zone, each
 * building element a chain of nodes (5 for an opaque element, 2 for a window), the zone air one
 * node, all solved together each hour as one linear system. O4-VENTING Phase 2 (V12, Andy
 * 2026-12-11): the hourly heating balance on which the venting input will sit.
 *
 * Source, until the ISO text arrives: the EPB Center's reference workbook
 * Demo_ISO_52016-1_v2.92_Soff_Ath_HECO_2023-10-04.xlsm (its macro FillMatrix and sheet
 * Input_0, which state the standard's equations), held locally, never in this repo.
 * test/witness/iso52016-hourly.cjs runs this module on that workbook's stored hourly run
 * (exported by tools/climate/iso52016_hourly_oracle.py) and compares hour by hour.
 *
 * The network, as the workbook builds it:
 *  - Air node: C_int/dt + sum(A h_ci) + H_tb + H_ve on the diagonal; H_tb theta_e + H_ve theta_sup
 *    + f_int_c phi_int + f_sol_c phi_sol + f_HC_c phi_HC + C_int/dt theta_old on the right.
 *  - Each element, nodes from OUTSIDE (1) to INSIDE (n): kappa/dt on each node; h_pl between
 *    neighbours; node 1 to outdoors through h_ce + h_re, less the sky term F_sk h_re dtheta_er,
 *    plus a_sol I_sol (a ground element: 1/R_gr_ve to the month's virtual ground temperature;
 *    adiabatic: nothing); node n to the air through h_ci, to every inside surface by long-wave
 *    exchange (h_ri, area-weighted), and the radiant shares of the gains, per m2 of the total
 *    inside area: ((1 - f_int_c) phi_int + (1 - f_sol_c) phi_sol + (1 - f_HC_c) phi_HC) / A_tot.
 *  - Solar through windows: phi_sol = sum(tau_sol A I_sol) over the outdoor elements, plus the
 *    hour's phi_sol_extra.
 *  - Not ISO's, and only where the zone states it (HourlyBalance does, O4-140 plan item 3a): sol_share sets
 *    each element's share of the radiant (1 - f_sol_c) phi_sol in place of the area split. Without it the
 *    network is the workbook's (test/witness/iso52016-hourly.cjs). What leaves back through the glass is
 *    taken off before phi_sol_extra (HourlyBalance, CoolingISO52016.solarFactor), never here.
 *  - Control on the OPERATIVE temperature, (air + mean radiant) / 2: free float; below the
 *    heating set point, a trial at the available power; then the power that brings the
 *    operative temperature to the set point, by interpolation (exact: the system is linear in
 *    phi_HC), capped at the available power. Cooling the same, at the cooling set point.
 *
 * Units: W, W/K, W/m2K, J/K, J/m2K, s, degrees C. phi_HC > 0 heats, < 0 cools.
 */
(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  root.TEUI = root.TEUI || {};

  /**
   * Fix the zone's node layout. zone: { C_int, A_tot, h_ri_mn, H_tb, f_int_c, f_sol_c, f_H_c,
   * f_C_c, delta_theta_er, R_gr_ve, theta_gr_ve[12], phi_H_avail, phi_C_avail (positive W),
   * and, not ISO's: sol_share[] (each element's share of the radiant phi_sol, summing to 1; absent: by area) }.
   * elements: [{ subtype: OP | W | GR | AD, A, h_ci, h_ri, h_ce, h_re, F_sk, h_pl[4], kappa_pl[5],
   * a_sol_pl[5], tau_sol, n_nodes }].
   */
  function model(zone, elements) {
    if (zone.sol_share !== undefined) {
      const sh = zone.sol_share;
      const sum = Array.isArray(sh) ? sh.reduce((t, x) => t + x, 0) : NaN;
      if (!Array.isArray(sh) || sh.length !== elements.length || sh.some((x) => !(x >= 0)) || !(Math.abs(sum - 1) < 1e-9)) {
        throw new Error(
          `HourlyISO52016: sol_share needs one share >= 0 per element (${elements.length}), summing to 1 (${Array.isArray(sh) ? `${sh.length}, sum ${sum}` : sh})`
        );
      }
    }
    const first = []; // index of each element's node 1 (node 0 is the air)
    let n = 1;
    for (const e of elements) {
      first.push(n);
      n += e.n_nodes;
    }
    return { zone, elements, first, n };
  }

  /** Solve A x = b in place (Gaussian elimination, partial pivoting). Returns x (= b). */
  function solve(A, b, n) {
    for (let i = 0; i < n; i++) {
      let p = i;
      let best = Math.abs(A[i * n + i]);
      for (let r = i + 1; r < n; r++) {
        const v = Math.abs(A[r * n + i]);
        if (v > best) {
          best = v;
          p = r;
        }
      }
      if (best === 0) throw new Error("HourlyISO52016: singular node matrix");
      if (p !== i) {
        for (let c = 0; c < n; c++) {
          const t = A[i * n + c];
          A[i * n + c] = A[p * n + c];
          A[p * n + c] = t;
        }
        const t = b[i];
        b[i] = b[p];
        b[p] = t;
      }
      const inv = 1 / A[i * n + i];
      for (let r = i + 1; r < n; r++) {
        const f = A[r * n + i] * inv;
        if (f === 0) continue;
        for (let c = i; c < n; c++) A[r * n + c] -= f * A[i * n + c];
        b[r] -= f * b[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i * n + c] * b[c];
      b[i] = s / A[i * n + i];
    }
    return b;
  }

  /** Solar through the glass, W: the elements' own (tau_sol A I_sol) plus h.phi_sol_extra. */
  function solarIn(m, h) {
    let phiSol = h.phi_sol_extra || 0;
    m.elements.forEach((e, k) => {
      if (e.subtype === "OP" || e.subtype === "W") phiSol += e.tau_sol * e.A * h.I_sol[k];
    });
    return phiSol;
  }

  /**
   * The node matrix for a given H_ve (W/K) and time step dt (s): the same every hour these are.
   * A ground element (GR) reaches its boundary through e.R_gr_ve when it has one, else the zone's.
   */
  function matrix(m, H_ve, dt) {
    const { zone: z, elements: els, first, n } = m;
    const A = new Float64Array(n * n);
    let aSum = 0;
    els.forEach((e) => (aSum += e.A * e.h_ci));
    A[0] = z.C_int / dt + aSum + z.H_tb + H_ve;
    els.forEach((e, k) => (A[first[k] + e.n_nodes - 1] -= e.A * e.h_ci));
    els.forEach((e, k) => {
      const np = e.n_nodes;
      for (let p = 0; p < np; p++) {
        const r = first[k] + p;
        const row = r * n;
        A[row + r] += e.kappa_pl[p] / dt;
        if (p === np - 1) {
          A[row + r] += e.h_ci + z.h_ri_mn;
          A[row] -= e.h_ci;
          els.forEach((o, j) => (A[row + first[j] + o.n_nodes - 1] -= (o.A / z.A_tot) * o.h_ri));
        } else if (p === 0) {
          if (e.subtype === "OP" || e.subtype === "W") A[row + r] += e.h_ce + e.h_re;
          else if (e.subtype === "GR") A[row + r] += 1 / (e.R_gr_ve ?? z.R_gr_ve);
        }
        if (p > 0) {
          A[row + r] += e.h_pl[p - 1];
          A[row + r - 1] -= e.h_pl[p - 1];
        }
        if (p < np - 1) {
          A[row + r] += e.h_pl[p];
          A[row + r + 1] -= e.h_pl[p];
        }
      }
    });
    return A;
  }

  /**
   * The right-hand side for one hour at a given power phiHC, of which the share fHC reaches the
   * air and the rest the inside surfaces. A ground element's boundary temperature is e.theta_gr
   * when it has one, else the zone's month (theta_gr_ve).
   */
  function rhs(m, h, old, phiHC, fHC) {
    const { zone: z, elements: els, first, n } = m;
    const b = new Float64Array(n);
    const dt = h.dt;
    const phiSol = solarIn(m, h);
    b[0] =
      z.H_tb * h.theta_e +
      h.H_ve * h.theta_sup +
      z.f_int_c * h.phi_int +
      z.f_sol_c * phiSol +
      (z.C_int / dt) * old[0] +
      fHC * phiHC;
    // the radiant sun: by z.sol_share (each element's share, summing to 1) where given, else by area as ISO
    const solRad = (1 - z.f_sol_c) * phiSol;
    const share = z.sol_share;
    const inner = (1 - z.f_int_c) * h.phi_int + (share ? 0 : solRad) + (1 - fHC) * phiHC;
    els.forEach((e, k) => {
      const np = e.n_nodes;
      for (let p = 0; p < np; p++) {
        const r = first[k] + p;
        b[r] += e.a_sol_pl[p] * h.I_sol[k] + (e.kappa_pl[p] / dt) * old[r];
        if (p === np - 1) {
          b[r] += inner / z.A_tot;
          if (share && share[k] > 0) b[r] += (solRad * share[k]) / e.A;
        } else if (p === 0) {
          if (e.subtype === "OP" || e.subtype === "W") {
            b[r] += (e.h_ce + e.h_re) * h.theta_e - e.F_sk * e.h_re * z.delta_theta_er;
          } else if (e.subtype === "GR") {
            b[r] += (e.theta_gr ?? z.theta_gr_ve[h.month - 1]) / (e.R_gr_ve ?? z.R_gr_ve);
          }
        }
      }
    });
    return b;
  }

  /** The air, mean radiant and operative temperatures of a node vector. */
  function temps(m, theta) {
    let mrt = 0;
    m.elements.forEach((e, k) => (mrt += e.A * theta[m.first[k] + e.n_nodes - 1]));
    mrt /= m.zone.A_tot;
    return { air: theta[0], mrt, op: 0.5 * theta[0] + 0.5 * mrt };
  }

  /**
   * One solve of the network for one hour at a given phi_HC. h: { dt, month (1..12), theta_e,
   * theta_sup, H_ve, phi_int, I_sol[], phi_sol_extra? }. old: node temperatures at the previous
   * step. Returns { theta (new array), air, mrt, op }.
   */
  function network(m, h, old, phiHC) {
    const fHC = phiHC > 0 ? m.zone.f_H_c : m.zone.f_C_c;
    const theta = solve(matrix(m, h.H_ve, h.dt), rhs(m, h, old, phiHC, fHC), m.n);
    return { theta, ...temps(m, theta) };
  }

  /** LU factors of A (partial pivoting), for many right-hand sides. */
  function lu(A, n) {
    const piv = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let p = i;
      let best = Math.abs(A[i * n + i]);
      for (let r = i + 1; r < n; r++) {
        const v = Math.abs(A[r * n + i]);
        if (v > best) {
          best = v;
          p = r;
        }
      }
      if (best === 0) throw new Error("HourlyISO52016: singular node matrix");
      piv[i] = p;
      if (p !== i) {
        for (let c = 0; c < n; c++) {
          const t = A[i * n + c];
          A[i * n + c] = A[p * n + c];
          A[p * n + c] = t;
        }
      }
      const inv = 1 / A[i * n + i];
      for (let r = i + 1; r < n; r++) {
        const f = (A[r * n + i] *= inv);
        if (f === 0) continue;
        for (let c = i + 1; c < n; c++) A[r * n + c] -= f * A[i * n + c];
      }
    }
    return { A, piv, n };
  }

  /** Solve with LU factors; b is overwritten and returned. */
  function luSolve({ A, piv, n }, b) {
    for (let i = 0; i < n; i++) {
      const p = piv[i];
      if (p !== i) {
        const t = b[i];
        b[i] = b[p];
        b[p] = t;
      }
      let s = b[i];
      for (let c = 0; c < i; c++) s -= A[i * n + c] * b[c];
      b[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i * n + c] * b[c];
      b[i] = s / A[i * n + i];
    }
    return b;
  }

  /**
   * The fast run, for ideal (unlimited) power: per (H_ve, dt) the matrix is factorised once,
   * and since the network is linear in the power, each hour is one solve for the free float
   * plus a fixed response: theta = theta_free + phi x_unit. Each hour:
   *  1. operative below theta_H_set: heat to it (share f_H_c to the air);
   *  2. else, opts.venting and operative above h.theta_V and the outdoor air below theta_V:
   *     hold the operative at theta_V by removing heat from the AIR (an open window exchanges
   *     air: all convective); that heat is VENTED, counted, never metered;
   *  3. else, opts.cooling and operative still above h.theta_C_set: cool to it (share f_C_c to
   *     the air), counted as cooling;
   *  4. else the zone floats.
   * opts.heating === false skips step 1 (ASHRAE 140's cooling run, HEAT = OFF, §12.2.1.14).
   * opts.control "air" holds the AIR temperature at each set point instead of the operative (ASHRAE 140
   * §12.2.1.13: "The thermostat senses only the air temperature"); the default is the operative (V14).
   * opts.bypass (O5-V9, Andy 2026-12-17): the heat recovery is bypassed in an hour when the room is above the
   * cooling set point and the outdoor air is below it, the monthly balance's rule (CoolingISO52016: recovery on the
   * hot hours only). The hour carries H_ve_bypass, its ventilation conductance with no recovery (HourlyBalance.build);
   * the extra conductance, H_ve_bypass - H_ve, takes heat from the air node, at most what the whole of it would at
   * the temperature the air ends the hour with, and no more than brings the room to the set point (a unit that
   * modulates). At the cap the hour's temperatures are those of the same hour solved on H_ve_bypass. Before
   * venting. Where the whole flow is not enough and opts.cooling is on, the flow and the cooling are solved
   * together (the cooling lowers the air the flow meets): the hour is the one solved on H_ve_bypass and cooled to
   * the set point; a flow that would only warm the cooled air stays shut. The same for the boost and for the hot
   * hours of opts.recovery false, below.
   * opts.boost (O5-V9, S13's summer boost): the hour carries H_ve_boost, the conductance of the boost's extra flow
   * (no recovery) where the hour qualifies, else 0 (HourlyBalance.build: outdoor air cooler than the set point and
   * drier than indoors). With the room above the cooling set point and the outdoor air below it, the extra flow
   * takes heat from the air node as the bypass does, after it: the bypass at its whole flow, the boost what is still
   * wanted, the two together capped at what both flows take at the air temperature they leave behind (the hour
   * solved on H_ve_bypass + H_ve_boost) and at what brings the room to the set point.
   * opts.recovery === false (O5-V9, the cooling year's run with no recovery): with the room above the cooling set
   * point and the outdoor air NOT below it, the heat recovery is off too: the hour is solved on H_ve_bypass, exactly,
   * uncapped (no unit modulates; outdoor air warmer than the room air brings heat in). With opts.bypass, the
   * recovery is then off in every hour the room is above the set point.
   * Returns per hour through onHour(i, { theta, air, mrt, op, heat, vent, cool, bypass, boost, unrecovered }) (W;
   * all >= 0 but unrecovered, the heat the unrecovered flow brought in, negative where it took some out).
   */
  function runIdeal(m, hours, opts = {}, onHour) {
    const z = m.zone;
    if (opts.control !== undefined && opts.control !== "air" && opts.control !== "operative") {
      throw new Error(`HourlyISO52016: control is "${opts.control}" (air | operative)`);
    }
    const air = opts.control === "air";
    const cache = new Map();
    const unit = (f) => {
      const r = new Float64Array(m.n);
      r[0] = f;
      m.elements.forEach((e, k) => (r[m.first[k] + e.n_nodes - 1] += (1 - f) / z.A_tot));
      return r;
    };
    const factorsFor = (h) => {
      const key = `${h.H_ve}|${h.dt}`;
      let f = cache.get(key);
      if (!f) {
        const F = lu(matrix(m, h.H_ve, h.dt), m.n);
        const xH = luSolve(F, unit(z.f_H_c));
        const xV = luSolve(F, unit(1));
        const xC = luSolve(F, unit(z.f_C_c));
        const sense = (x) => (air ? x[0] : temps(m, x).op);
        f = { F, xH, sH: sense(xH), xV, sV: sense(xV), xC, sC: sense(xC) };
        cache.set(key, f);
      }
      return f;
    };
    let old = new Float64Array(m.n).fill(opts.start ?? 20);
    hours.forEach((h, i) => {
      const f = factorsFor(h);
      const theta = luSolve(f.F, rhs(m, h, old, 0, 0));
      const t0 = temps(m, theta);
      const sensed = (x, t) => (air ? x[0] : t.op);
      let heat = 0;
      let vent = 0;
      let cool = 0;
      let bypass = 0;
      let boost = 0;
      let unrecovered = 0;
      const s0 = sensed(theta, t0);
      if (opts.heating !== false && s0 < h.theta_H_set) {
        heat = (h.theta_H_set - s0) / f.sH;
        for (let j = 0; j < m.n; j++) theta[j] += heat * f.xH[j];
      } else {
        let op = s0;
        const above = op > h.theta_C_set + 1e-9;
        const extra = (name) => {
          const d = name === "bypass" ? h.H_ve_bypass - h.H_ve : h.H_ve_boost;
          if (!(d >= 0)) {
            throw new Error(
              name === "bypass"
                ? "HourlyISO52016: bypass needs each hour's H_ve_bypass, at least its H_ve"
                : "HourlyISO52016: boost needs each hour's H_ve_boost, 0 or more"
            );
          }
          return d;
        };
        // An extra flow of outdoor air (conductance d) takes q = d (air - theta_e) from the air node, at the air
        // temperature the hour ENDS with. Alone: q = d (air0 - theta_e) / (1 + d xV[0]). With mechanical cooling c in
        // the same hour, the two are solved together, since the cooling lowers the air the flow meets:
        //   q (1 + d xV[0]) + c d xC[0] = d (air0 - theta_e);   q sV + c sC = sensed0 - theta_C_set.
        // The hour is then the one solved on H_ve + d and cooled to the set point. Venting, where it will act
        // (ideal: it holds theta_V with no cooling), follows the flow as before.
        const air0 = theta[0];
        const willVent = opts.venting && h.theta_e < h.theta_V;
        const withCooling = (d) => {
          const det = (1 + d * f.xV[0]) * f.sC - d * f.xC[0] * f.sV;
          const rq = d * (air0 - h.theta_e);
          const rc = op - h.theta_C_set;
          return { q: (rq * f.sC - d * f.xC[0] * rc) / det, c: ((1 + d * f.xV[0]) * rc - f.sV * rq) / det };
        };
        const apply = (q, c) => {
          for (let j = 0; j < m.n; j++) theta[j] -= q * f.xV[j] + c * f.xC[j];
          cool = c;
          op = sensed(theta, temps(m, theta));
        };
        let cooled = false;
        if (above && (opts.bypass || opts.boost) && h.theta_e < h.theta_C_set) {
          const dB = opts.bypass ? extra("bypass") : 0;
          const dF = opts.boost ? extra("boost") : 0;
          const dH = dB + dF;
          const most = (dH * (air0 - h.theta_e)) / (1 + dH * f.xV[0]);
          const wanted = (op - h.theta_C_set) / f.sV;
          let q = 0;
          if (most > 0 && (wanted <= most || !opts.cooling || willVent)) {
            // the flow alone: what brings the room to the set point (a unit that modulates), at most its whole
            q = Math.min(most, wanted);
            apply(q, 0);
          } else if (opts.cooling && !willVent) {
            // the whole flow and the cooling together; a flow that would only warm the cooled air stays shut
            const both = withCooling(dH);
            q = both.q > 0 ? both.q : 0;
            apply(q, both.q > 0 ? both.c : (op - h.theta_C_set) / f.sC);
            cooled = true;
          }
          // the bypass first, its whole flow at the air temperature the hour ends with; the boost the rest
          bypass = dF > 0 ? Math.min(q, Math.max(0, dB * (theta[0] - h.theta_e))) : q;
          boost = q - bypass;
        } else if (above && opts.recovery === false && !(h.theta_e < h.theta_C_set)) {
          // no recovery in a hot hour: the whole ventilation flow, exactly (the hour as solved on H_ve_bypass)
          const dB = extra("bypass");
          const alone = (dB * (air0 - h.theta_e)) / (1 + dB * f.xV[0]);
          if (opts.cooling && !willVent && op - alone * f.sV > h.theta_C_set + 1e-9) {
            const both = withCooling(dB);
            unrecovered = -both.q;
            apply(both.q, both.c);
            cooled = true;
          } else {
            unrecovered = -alone;
            apply(alone, 0);
          }
        }
        if (opts.venting && op > h.theta_V && h.theta_e < h.theta_V) {
          vent = (op - h.theta_V) / f.sV;
          for (let j = 0; j < m.n; j++) theta[j] -= vent * f.xV[j];
          op = sensed(theta, temps(m, theta));
        }
        if (opts.cooling && !cooled && op > h.theta_C_set + 1e-9) {
          cool = (op - h.theta_C_set) / f.sC;
          for (let j = 0; j < m.n; j++) theta[j] -= cool * f.xC[j];
        }
      }
      old = theta;
      if (onHour) onHour(i, { theta, ...temps(m, theta), heat, vent, cool, bypass, boost, unrecovered });
    });
  }

  /**
   * One hour with control, as the workbook's macro steps it (free float, trial power,
   * interpolation, at most 5 solves; a change of operative temperature of 0.2 K or less between
   * two solves ends the search). h adds theta_H_set, theta_C_set. Returns { theta, op, air, mrt,
   * phiHC (the power applied), phiUnlim (before the cap) }.
   */
  function hour(m, h, old, last) {
    const z = m.zone;
    const upperH = z.phi_H_avail === 0 ? 10 * z.A_use : z.phi_H_avail;
    const upperC = z.phi_C_avail === 0 ? -10 * z.A_use : -z.phi_C_avail;
    let calc = 0;
    let act = last.phiHC; // the macro keeps the previous hour's value where no branch sets it
    let unlim = 0;
    let s = network(m, h, old, 0);
    let op1 = s.op;
    let ld1 = 0;
    let opAct = s.op;
    if (s.op < h.theta_H_set) calc = upperH;
    else if (s.op > h.theta_C_set) calc = upperC;
    else return { ...s, phiHC: 0, phiUnlim: 0 };
    for (let iter = 2; ; iter++) {
      s = network(m, h, old, calc);
      if (iter > 5) {
        act = calc;
        opAct = s.op;
        break;
      }
      opAct = s.op;
      const ld2 = ld1;
      ld1 = calc;
      const op2 = op1;
      op1 = s.op;
      if (!(Math.abs(op2 - op1) > 0.2)) break;
      const set = calc > 0 ? h.theta_H_set : h.theta_C_set;
      act = ld1 + ((ld2 - ld1) * (set - op1)) / (op2 - op1);
      unlim = act;
      if (calc > 0 && act > z.phi_H_avail) act = z.phi_H_avail;
      if (calc < 0 && act < -z.phi_C_avail) act = -z.phi_C_avail;
      calc = act;
    }
    return { ...s, op: opAct, phiHC: act, phiUnlim: unlim };
  }

  /**
   * Run a sequence of hours from 20 C everywhere (the workbook's start). hours: [{ dt, month,
   * theta_e, theta_sup, H_ve, phi_int, I_sol[], theta_H_set, theta_C_set }]. onHour(i, result)
   * receives each step.
   */
  function run(m, hours, onHour) {
    let old = new Float64Array(m.n).fill(20);
    let last = { phiHC: 0 };
    hours.forEach((h, i) => {
      const r = hour(m, h, old, last);
      old = r.theta;
      last = r;
      if (onHour) onHour(i, r);
    });
  }

  root.TEUI.HourlyISO52016 = { model, matrix, rhs, temps, network, hour, run, runIdeal, solve, lu, luSolve };
})();
