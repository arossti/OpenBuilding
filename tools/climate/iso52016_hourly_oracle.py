"""Export the EPB Center's ISO 52016-1 hourly run as a JSON oracle (O4-VENTING Phase 2, V12).

The workbook (Demo_ISO_52016-1_v2.92_Soff_Ath_HECO_2023-10-04.xlsm, held locally, never in
this repo) stores the result of its last hourly macro run in its cells. This script reads
those cached values: the building elements (sheet Input_0, rows 29-82), the zone constants,
and for every time step the inputs the macro reads (outdoor air, H_ve, internal gains, the
solar on each element, the set points) and what it wrote (heating/cooling load, operative,
air and mean radiant temperatures). test/witness/iso52016-hourly.cjs runs
src/core/HourlyISO52016.js on the same inputs and compares, hour by hour.

    python3 -I tools/climate/iso52016_hourly_oracle.py <workbook.xlsm> \
        ~/Documents/OpenBuilding/climate-data/oracles/iso52016_hourly_athens.json

Sheet layout, as the workbook's own macro reads it: Input_t, Output_t and ClimDat_t hold one
row per step, Input_t and Output_t from row 7, ClimDat_t from row 21 (the named cell
First_data_row). Step 1 is 1 December: the year is preceded by December as warm-up.
"""
import json
import sys

import openpyxl

ROW_IN = 7  # Input_t, Output_t: first step
ROW_CLIM = 21  # ClimDat_t: first step


def col(ws, r0, r1, c0, c1):
    return [list(r) for r in ws.iter_rows(min_row=r0, max_row=r1, min_col=c0, max_col=c1, values_only=True)]


def main(src, dst):
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    i0 = wb["Input_0"]
    zone = {
        "delta_theta_er": i0["D6"].value,  # K, outdoor air minus sky
        "A_use": i0["D12"].value,  # m2
        "C_int": i0["H13"].value,  # J/K, air and furniture
        "f_int_c": i0["D14"].value,
        "f_sol_c": i0["D15"].value,
        "f_H_c": i0["D16"].value,
        "f_C_c": i0["D17"].value,
        "phi_H_avail": i0["D18"].value,  # W
        "phi_C_avail": i0["D19"].value,  # W, positive here; the macro negates it
        "H_tb": i0["D21"].value,  # W/K
        "first_step": i0["J7"].value,
        "last_step": i0["J8"].value,
    }
    # Elements: columns E.. (one per element) until subtype NA.
    grid = col(i0, 29, 82, 5, 24)
    names = grid[0]
    elements = []
    for k, sub in enumerate(grid[1]):
        if sub == "NA":
            break
        g = lambda row: grid[row - 29][k]
        elements.append(
            {
                "name": names[k],
                "subtype": sub,  # OP, W, GR, AD
                "class": g(31),
                "A": g(35),
                "orientation": g(38),
                "h_ci": g(40),
                "h_ri": g(41),
                "h_ce": g(42),
                "h_re": g(43),
                "F_sk": g(44),
                "U": g(65),
                "R_c": g(66),
                "h_pl": [g(r) for r in range(67, 71)],  # W/m2K between nodes 1-2 .. 4-5
                "kappa_pl": [g(r) for r in range(71, 76)],  # J/m2K at nodes 1..5
                "a_sol_pl": [g(r) for r in range(76, 81)],
                "tau_sol": g(81),
                "n_nodes": g(82),
            }
        )
    zone["A_tot"] = i0["Y35"].value  # sum of element areas, as the macro reads it
    zone["A_h_ci"] = i0["Y40"].value
    zone["h_ri_mn"] = i0["Y41"].value
    zone["R_gr_ve"] = i0["H57"].value
    zone["theta_gr_ve"] = [i0.cell(row=52 + m, column=3).value for m in range(12)]

    n = zone["last_step"]
    it = col(wb["Input_t"], ROW_IN, ROW_IN + n - 1, 1, 26)
    ot = col(wb["Output_t"], ROW_IN, ROW_IN + n - 1, 1, 62)
    ct = col(wb["ClimDat_t"], ROW_CLIM, ROW_CLIM + n - 1, 13, 13)
    ne = len(elements)

    # The set points the stored run used. Input_t N and O are recalculated from the sheet's
    # CURRENT setting (Method_input D106, adaptive comfort), but the stored results come from the
    # macro's last run, which may have used another. Rebuild them for each setting, as Input_t's
    # own formulas do (EN 16798-1 adaptive limits Y / Z replace the set points where they apply),
    # and keep the one the stored hours obey: heating hours at the heating set point, cooling
    # hours at the cooling set point (or at the cooling cap), free hours between the two.
    def setpoints(mode):
        out = []
        for a, o in zip(it, ot):
            G, Hc, N, O, W, Y, Z = a[6], a[7], a[13], a[14], a[22], a[24], a[25]
            on = mode == 1 or (mode == 2 and o[61] == "Int")
            h = Y if (on and Hc == 2 and G > 0 and W > 10) else N
            c = Z if (on and Hc > 0 and G > 0 and W > 10 and W < 30) else O
            out.append((h, c))
        return out

    def disagree(sp):
        bad = 0
        for (h, c), o in zip(sp, ot):
            p, op = o[29], o[30]
            if p > 0 and abs(op - h) > 1e-6 and p < zone["phi_H_avail"] - 1e-6:
                bad += 1
            elif p < 0 and abs(op - c) > 1e-6 and p > -zone["phi_C_avail"] + 1e-6:
                bad += 1
            elif p == 0 and not (h - 1e-6 <= op <= c + 1e-6):
                bad += 1
        return bad

    tried = {mode: setpoints(mode) for mode in (0, 1, 2)}
    found = [(disagree(sp), mode) for mode, sp in tried.items()]
    bad, mode = min(found)
    if bad:
        sys.exit(f"no adaptive-comfort setting reproduces the stored run's set points: {found}")
    if mode != wb["Input_t"]["N2"].value:
        print(f"note: the stored run used adaptive comfort = {mode}; the sheet now says {wb['Input_t']['N2'].value}")
    zone["adaptive_comfort"] = mode
    sp = tried[mode]

    hours = []
    for i in range(n):
        a, o = it[i], ot[i]
        hours.append(
            [
                a[0],  # t
                a[1],  # dt, s
                a[2],  # month
                ct[i][0],  # theta_e, C (also theta_sup here)
                o[5],  # H_ve, W/K
                o[6],  # phi_int, W
                sp[i][0],  # theta_H_set, as the stored run used it
                sp[i][1],  # theta_C_set
                [o[7 + e] for e in range(ne)],  # I_sol per element, W/m2
                o[29],  # out: phi_HC, W (+ heating, - cooling)
                o[30],  # out: theta_op
                o[31],  # out: theta_air
                o[32],  # out: theta_mrt
                o[53],  # out: phi_HC unlimited
            ]
        )
    keys = ["t", "dt", "month", "theta_e", "H_ve", "phi_int", "theta_H_set", "theta_C_set", "I_sol",
            "phi_HC", "theta_op", "theta_air", "theta_mrt", "phi_HC_unlim"]
    out = {"source": src.rsplit("/", 1)[-1], "zone": zone, "elements": elements, "keys": keys, "hours": hours}
    json.dump(out, open(dst, "w"))
    print(f"{len(elements)} elements, {len(hours)} steps -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
