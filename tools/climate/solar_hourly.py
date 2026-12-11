"""A station's hourly solar: climate/stations/<id>.sol (O4-VENTING Phase 1, V3).

    climate/stations/<id>.sol   fetched on demand, by the hourly method only:
                                three little-endian Int16 runs of 8760 -
                                global horizontal, direct normal, diffuse
                                horizontal, whole W/m2 (the mean over the
                                hour, which is Wh/m2); hour k as the .bin's
                                (EPW hour (k mod 24) + 1 of day k div 24,
                                non-leap, 1 January first)

Surfaces are NOT stored: the app turns these three into irradiance on any
face by ISO 52010-1 / Perez (src/core/SolarISO52010.js, the port of
iso52010.py). A station's .json carries what that needs beside lat and lon:
`tz` (hours from UTC, standard time) and, for the old TMY format,
`solar_time` (its hours are already apparent solar time).

The check (Andy 2026-12-11, V3: "checked against every station's monthly
sol_*"): `monthly` sums the 9 surfaces of cwec_monthly.SURFACES from the
.sol by the same loop as cwec_monthly.one_year, so at a CWEC station, whose
EPW prints whole Wh/m2, it reproduces the .json's sol_* exactly. At a NASA
POWER station the .json's months are the 20-year mean and the hourly year a
composite typical year (build_station_files.py), so the two differ by a
typical month's spread; POWER's values are also rounded to whole W/m2 here.

    python3 -I tools/climate/solar_hourly.py climate/stations/<id>.json ...
        prints {id: {sol_H: [12], ...}} from each station's .sol, for the JS
        port's test (test/witness/solar-iso52010.cjs)
"""
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cwec_monthly as cm  # noqa: E402
import iso52010  # noqa: E402

HOURS = 8760


def pack(rows):
    """rows (cwec_monthly's, 8760) -> the .sol bytes."""
    if len(rows) != HOURS:
        raise ValueError(f"{len(rows)} hourly rows, expected {HOURS}")
    runs = [[round(r[k]) for r in rows] for k in ("ghi", "dni", "dhi")]
    return struct.pack(f"<{3 * HOURS}h", *runs[0], *runs[1], *runs[2])


def unpack(data):
    """The .sol bytes -> (ghi, dni, dhi), 8760 each."""
    if len(data) != 3 * HOURS * 2:
        raise ValueError(f"{len(data)} bytes, expected {3 * HOURS * 2}")
    v = struct.unpack(f"<{3 * HOURS}h", data)
    return v[:HOURS], v[HOURS:2 * HOURS], v[2 * HOURS:]


def monthly(meta, ghi, dni, dhi):
    """kWh/m2 per month on the 9 surfaces, cwec_monthly.one_year's loop."""
    lat, lon, tz = meta["lat"], meta["lon"], meta["tz"]
    solar_time = meta.get("solar_time", False)
    out = {"sol_" + name: [0.0] * 12 for name, _, _ in cm.SURFACES}
    for k in range(HOURS):
        if ghi[k] <= 0:
            continue
        nday = k // 24 + 1
        m = max(i for i in range(12) if cm.MONTH_START[i] < nday)
        alt, az = iso52010.solar_position(nday, k % 24 + 1, lat, lon, tz, solar_time)
        for name, tilt, orient in cm.SURFACES:
            tot, _ = iso52010.irradiance(nday, alt, az, dhi[k], dni[k], tilt, orient)
            out["sol_" + name][m] += tot
    return {k: [x / 1000 for x in v] for k, v in out.items()}


def main(paths):
    res = {}
    for p in paths:
        meta = json.load(open(p))
        with open(p[: -len(".json")] + ".sol", "rb") as f:
            res[meta["id"]] = monthly(meta, *unpack(f.read()))
    json.dump(res, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1:])
