"""ASHRAE 140-2023 Class II test climates -> O4 climate stations (workplan O4-140, G1).

Section 12.2.1.1 of the standard: a program that represents weather by degree
days, bins or months "shall" process the test's TMY files with its own weather
processor, so that its output rests on them. O4's processor is cwec_monthly.py
(monthly table, Perez irradiance by iso52010, ground reflectance 0.2, which is
also the test's Section 12.2.1.1.1). This script reads the test's two files in
the OLD TMY format (NCDC tape deck 9734; the standard's Annex A1.5, Table A1-15)
and writes them as O4 stations:

    climate/stations/a140-colorado-springs.json + .bin
    climate/stations/a140-las-vegas.json + .bin
    src/core/ClimateTestSites.js   the two sites in S03, each under its state
                                   (CO, NV) as the standard names it: their
                                   city-table row, station and latitude

The TMY files are ASHRAE's (accompanying files, licensed): they are read from
the folder given, never copied into the repo.

    python3 -I tools/climate/tmy_sites.py "<...>/Std140_TF_Class2_Files/Normative Materials"

The format, by column (1-based, Table A1-15):
    012-015  hour ending, APPARENT SOLAR time (hhmm), 0100..2400
    020-023  extraterrestrial radiation, kJ/m2 over the solar hour (0 = night)
    025-028  direct normal radiation, kJ/m2 over the solar hour
    055-058  global horizontal, "standard year corrected" (the field the
             standard recommends), kJ/m2 over the solar hour
    099-103  station pressure, kPa x 100
    104-107  dry bulb, deg C x 10      108-111  dew point, deg C x 10
    115-118  wind speed, m/s x 10
The file carries no diffuse radiation (field 103: "not available"), so the
diffuse horizontal is recovered as G_hor - G_dir,n x sin(altitude), the sun
taken at the middle of the solar hour, floored at 0 (hours where that would be
negative are counted and reported).

Hours are SOLAR time (Annex A1.5, informative note 2), so the solar position
is taken without the equation of time or the longitude shift
(iso52010.solar_position(..., solar_time=True)). Day and month are the solar
day's. The .bin's hourly year is in the same solar hours; it is what free
cooling counts on, which the Class II cases leave off.

Site data the file does not carry (latitude, longitude, time zone, altitude)
are the standard's Tables A1-13 and A1-14.
"""
import json
import math
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cwec_monthly as cm  # noqa: E402
import iso52010  # noqa: E402
import solar_hourly  # noqa: E402
import build_station_files as bsf  # noqa: E402  (lbl_n0: Sherman 1986 Eq. 11)

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "climate/stations")
JS = os.path.join(REPO, "src/core/ClimateTestSites.js")
FT = 0.3048

SITES = [
    # file, station id, S03 province (the state), S03 city, WBAN, lat, lon (east +), tz (hours from UTC),
    # altitude ft (Tables A1-13, A1-14)
    ("Colorad.TMY", "a140-colorado-springs", "CO", "Colorado Springs", "93037", 38.8, -104.7, -7, 6145),
    ("Lasvega.TMY", "a140-las-vegas", "NV", "Las Vegas", "23169", 36.1, -115.2, -8, 2178),
]
# S03's name for each state (Andy 2026-12-21: "Nevada and Colorado added as Province (state)")
STATES = {"CO": "Colorado", "NV": "Nevada"}
# Until 2026-12-21 both sites stood under one province, A140, each city named with its state: a file saved then
# still opens, read as the state and the city it is now (ClimateTestSites.rename)
OLD_PROVINCE = "A140"


def num(s):
    s = s.strip()
    return int(s) if s else 0


def read_tmy(path, wban, lat):
    """8760 rows in read_epw's shape (W/m2 means over the hour, deg C, Pa, m/s)."""
    with open(path, encoding="latin-1") as f:
        lines = [x for x in f.read().splitlines() if x.strip()]
    if len(lines) != 8760:
        raise ValueError(f"{path}: {len(lines)} records, expected 8760")
    rows, neg_diffuse = [], 0
    for i, s in enumerate(lines):
        f = lambda a, b: s[a - 1:b]  # noqa: E731
        if f(1, 5) != wban:
            raise ValueError(f"{path} line {i + 1}: station {f(1, 5)!r}, expected {wban}")
        month, day = num(f(8, 9)), num(f(10, 11))
        hour = num(f(12, 15)) // 100
        etr = num(f(20, 23))
        dni_kj, ghi_kj = num(f(25, 28)), num(f(55, 58))
        if etr == 0:
            dni_kj = ghi_kj = 0  # night: coded 9999 / 0000 by the format
        elif dni_kj == 9999 or ghi_kj == 9999:
            raise ValueError(f"{path} line {i + 1}: missing radiation in a daylight hour")
        dni, ghi = dni_kj / 3.6, ghi_kj / 3.6  # kJ/m2 over an hour -> mean W/m2
        t, dew = num(f(104, 107)) / 10, num(f(108, 111)) / 10
        p = num(f(99, 103)) * 10.0  # kPa x 100 -> Pa
        dhi = 0.0
        if ghi > 0:
            nday = cm.MONTH_START[month - 1] + day
            alt, _ = iso52010.solar_position(nday, hour, lat, 0.0, 0.0, solar_time=True)
            d = ghi - dni * max(0.0, math.sin(alt * iso52010.DEG))
            if d < 0:
                neg_diffuse += 1
            dhi = max(0.0, d)
        rows.append({
            "month": month, "day": day, "hour": hour, "t": t, "dew": dew,
            "rh": 100 * cm.p_sat(dew) / cm.p_sat(t), "p": p,
            "ghi": ghi, "dni": dni, "dhi": dhi, "wind": num(f(115, 118)) / 10,
        })
    return rows, neg_diffuse


def wet_bulb(t, dew, p):
    """Thermodynamic wet bulb, deg C, by bisection on the psychrometric balance."""
    w = cm.humidity_ratio(dew, p)
    lo, hi = dew, t
    for _ in range(60):
        tw = (lo + hi) / 2
        ws = cm.humidity_ratio(tw, p)
        w_tw = ((2501 - 2.326 * tw) * ws - 1.006 * (t - tw)) / (2501 + 1.86 * t - 4.186 * tw)
        lo, hi = (tw, hi) if w_tw < w else (lo, tw)
    return (lo + hi) / 2


def daily(rows, base, above=False):
    days = {}
    for r in rows:
        days.setdefault((r["month"], r["day"]), []).append(r["t"])
    mean = [(max(v) + min(v)) / 2 for v in days.values()]
    return sum(max(0.0, (m - base) if above else (base - m)) for m in mean)


def site(tmy_dir, file, sid, prov, name, wban, lat, lon, tz, alt_ft):
    rows, neg = read_tmy(os.path.join(tmy_dir, file), wban, lat)
    h = {"lat": lat, "lon": lon, "tz": tz, "solar_time": True}
    s = cm.summarise(h, [rows])
    jul = [r for r in rows if r["month"] == 7]
    jul_twb = cm.percentile_high([wet_bulb(r["t"], r["dew"], r["p"]) for r in jul], 0.025)
    m = s["months"]
    elev = round(alt_ft * FT, 1)
    meta = {
        "id": sid, "source": f"ASHRAE 140-2023 test weather {file} (TMY, WBAN {wban}), solar time",
        "name": name, "prov": prov, "lat": lat, "lon": lon, "tz": tz, "solar_time": True,
        "elev": elev, "year": s["year"],
    }
    with open(os.path.join(OUT, sid + ".json"), "w") as f:
        json.dump({**meta, "months": m}, f, separators=(",", ":"), ensure_ascii=False)
    t10 = [round(10 * r["t"]) for r in rows]
    w100 = [round(100 * 1000 * cm.humidity_ratio(r["dew"], r["p"])) for r in rows]
    with open(os.path.join(OUT, sid + ".bin"), "wb") as f:
        f.write(struct.pack(f"<{len(t10)}h{len(w100)}h", *t10, *w100))
    with open(os.path.join(OUT, sid + ".sol"), "wb") as f:
        f.write(solar_hourly.pack(rows))
    city = {
        # the fields O4's nodes read from the city table, from the same year
        "Location": name,
        "Elev ASL (m)": elev,
        "January_1": s["year"]["jan_1"],
        "January_2_5": s["year"]["jan_2_5"],
        "July_2_5_Tdb": s["year"]["jul_2_5_tdb"],
        "July_2_5_Twb": round(jul_twb, 1),
        "HDD18": round(s["year"]["hdd18"]),
        "HDD15": round(daily(rows, 15)),
        # no future climate for a test year: none, which S03 shows as Unavailable (2026-12-15); never a
        # made-up figure, and no future weather is sourced for a climate the standard fixes
        "HDD18_2021_2050": None,
        "CDD24": round(daily(rows, 24, above=True)),
        "CDD24_2021_2050": None,
    }
    f280 = {
        # what a CSA F280 weather row can say from this year alone; deep ground and the
        # F280 winds are not derived here (definitions open, workplan O4-140 G16)
        "city": name, "lat": lat, "lon": lon, "hdd": city["HDD18"],
        "heatingDesign": city["January_2_5"], "coolingDesign": city["July_2_5_Tdb"],
        "monthly": [round(x, 1) for x in m["t_mean"]],
        "summerRange": round(m["t_max"][6] - m["t_min"][6], 1),
    }
    ghi = sum(r["ghi"] for r in rows) / 1000
    print(f"{file}: {sid}  HDD18 {city['HDD18']}  sol_H {sum(m['sol_H']):.1f} vs GHI {ghi:.1f} kWh/m2  "
          f"Jan 1% {city['January_1']}  Jul 2.5% {city['July_2_5_Tdb']}/{city['July_2_5_Twb']}  "
          f"negative-diffuse hours floored: {neg}")
    return sid, city, f280, bsf.lbl_n0(rows)


def block(obj):
    """JSON for a constant inside the generated function, indented with it."""
    return json.dumps(obj, ensure_ascii=False, indent=2).replace("\n", "\n  ")


def main(tmy_dir):
    os.makedirs(OUT, exist_ok=True)
    cities, stations, f280, renamed = {}, {}, {}, {}
    for args in SITES:
        sid, city, frow, n0 = site(tmy_dir, *args)
        prov, name = args[2], args[3]
        cities.setdefault(prov, {})[name] = city
        stations.setdefault(prov, {})[name] = {
            "station": sid, "by": "ASHRAE 140-2023 Section 12.2.1.1 (the test's own weather)",
            "lat": args[5], "lblN0": n0,
        }
        f280.setdefault(prov, {})[name] = frow
        renamed[f"{name}, {prov}"] = [prov, name]
    js = (
        "/**\n * ClimateTestSites.js — generated by tools/climate/tmy_sites.py; do not edit.\n"
        " * ASHRAE 140-2023 Class II's two test climates (workplan O4-140, G1), processed by O4's own\n"
        " * weather processor as the standard's Section 12.2.1.1 asks. Loaded after ClimateValues.js,\n"
        " * ClimateStations.js and F280Weather.js: adds each site's state (CO, NV) to the city table and the\n"
        " * station map, and answers F280Weather.lookup for these two sites (latitude, for the overhang).\n"
        f" * A file saved while both stood under one province, {OLD_PROVINCE}, opens as the state and city they are now.\n"
        " */\n"
        "(function () {\n"
        "  const T = (window.TEUI = window.TEUI || {});\n"
        f"  const STATES = {block(STATES)};\n"
        f"  const CITIES = {block(cities)};\n"
        f"  const STATIONS = {block(stations)};\n"
        f"  const F280 = {block(f280)};\n"
        f"  const RENAMED = {block({OLD_PROVINCE: renamed})};\n"
        "  for (const state of Object.keys(STATES)) {\n"
        "    if (T.ClimateData) T.ClimateData[state] = CITIES[state];\n"
        "    if (T.ClimateStations) T.ClimateStations[state] = STATIONS[state];\n"
        "  }\n"
        "  const base = T.F280Weather;\n"
        "  if (base) {\n"
        "    T.F280Weather = Object.freeze({\n"
        "      ...base,\n"
        "      lookup: (province, city) => (province in F280 ? F280[province][city] || null : base.lookup(province, city)),\n"
        "    });\n"
        "  }\n"
        "  // A file's S03 location in each model (d_19/h_19, ref_d_19/ref_h_19) as it is now: the old province's\n"
        "  // cities become their state's\n"
        "  const rename = (data) => {\n"
        "    for (const prefix of [\"\", \"ref_\"]) {\n"
        "      const now = RENAMED[data[`${prefix}d_19`]]?.[data[`${prefix}h_19`]];\n"
        "      if (now) [data[`${prefix}d_19`], data[`${prefix}h_19`]] = now;\n"
        "    }\n"
        "    return data;\n"
        "  };\n"
        "  T.ClimateTestSites = Object.freeze({ STATES, rename });\n"
        "})();\n"
    )
    with open(JS, "w") as f:
        f.write(js)
    print(f"-> {OUT}, {JS}")


if __name__ == "__main__":
    main(os.path.expanduser(sys.argv[1]))
