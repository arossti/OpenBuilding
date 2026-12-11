# O4-VENTING — the occupant who opens the window: an hourly heating balance with an explicit venting input

> **Workplan + method + cold-start handoff for Option C** (O4-140 §0, "THE JUNCTION"; Q21 ruled yes by Andy,
> 2026-12-11). Read §0 first if you are joining fresh. Questions for Andy are in §7, marked ❓, each with one
> recommendation. **Nothing here is built.** No code is written until Andy has read this file and ruled §7.
>
> **This repo is public.** ASHRAE 140 is cited by section number and paraphrased, as in O4-140.md. Its tables,
> figures and example results are not reproduced here, and the 140 run's figures stay in the private kit
> (`~/Documents/OpenBuilding/ASHRAE140-private/`).

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-11 (session 1: the workplan, before any code)

- **Branch / PR**: `O4-venting-workplan`, docs only.
- **State of O4** (main `af86dae`): NRC degree-day TED is the default again (#179). "ISO 52016-1" is selectable in
  S10 `d_80` (#177). The ISO balances take occupants at their sensible share (#179). Parity reads ALL MATCH, with
  ruled moves in `test/witness/v3-answers/o4-changes.json`.
- **What this file adds**: the method, the inputs, the two acceptance tests, the solar table refinement and the
  phases, for Andy to rule (§7).

### The principles every step is held to (Andy, 2026-12-11; O4-140 §0 "▶ START HERE")

1. **The utility bills are the arbiter; 140 is a cross-check.** Do not refit O4 to 140's example ranges, which are
   informative (§5.2.1.9). Where the two disagree, find the physical cause, make it an explicit input, and explain
   any departure in the modeler report.
2. **Every calculation change is tabulated against the bills before it is proposed:** Target TEUI `h_10` ÷ Actual
   TEUI `k_10` per case study, before and after. Today 0.94–1.08. Skip 09 (its TEUI nets out renewables). TED must
   not wander from the bill-calibrated values.
3. **The NRC 40–60 % utilisation is evidence** (NRCan's hot-box studies of light-frame houses: the surplus overheats
   the house and is vented through windows). S10's solar table and that utilisation were calibrated together and
   move together.
4. **Latent is never heat in a sensible balance** (S09's sensible column, Excel SCHEDULES rows 32–43).

### What O4-VENTING is

The occupant made explicit. O4's degree-day heating credits gains at a fixed 40–60 %; ISO 52016-1's monthly method
and 140's reference programs credit far more, because their zone stores every surplus and nobody opens a window.
This workstream builds a heating balance that steps through the station's hourly year with one mass node, and gives
it one stated input: **above a set temperature the occupants open the windows, and the surplus is lost, not stored.**

- **Venting on** describes a real building. The case studies' bills test it.
- **Venting off** describes 140's test building (§12.2.1.7: infiltration fixed, independent of weather and
  temperature; §12.2.1.14: heating thermostat only, cooling off; nothing specifies window opening). The Class II
  heating ranges test it. "No venting" is then the test building's own description, entered as an equivalent input
  (§5.2.1.5), not a tuning.
- **The NRC 40–60 % becomes an output.** For light frames the balance should reproduce it, because a light frame
  stores little heat within the comfort band. If it does not, that is a finding to bring to Andy, not a parameter
  to adjust.

### What O4-VENTING is NOT

- **Not a fit to 140.** §5.2.1.8 prohibits changing a program only to match the example results, and principle 1
  rules it out for O4's own reasons. The venting limit is set from a stated source (§7, V5) and never tuned to move a
  result.
- **Not a new cooling method.** CED stays the monthly ISO 52016-1 balance (V9). The hourly balance may later carry
  cooling too; that is a separate ruling.
- **Not Class I, and not NECB's 8,760-hour path.** One zone and one mass node, as Andy ruled on 2026-09-08 (quoted in
  ABCD-OBJECTIVE-PRO §4.6): _"Hourly is actually FINE as long as we step our simple model through it. No need for
  super complex interzonal transfers, or heavy bulk capacitance modelling, we can just map each hour in our OBJECTIVE
  way, like 8760 snapshots aggregated per month or season."_
- **Not F280.** F280 Mode keeps its own method.
- **Not a change to S14's loss rows.** The TEL rows stay degree-day, as under "ISO 52016-1".

### Where to pick up next (cold-start one-liner)

Andy rules §7 (V1–V9). Then Phase 1: hourly solar in the station files (§6). Nothing reads it, so parity cannot move.

---

## 1. Goals

1. An hourly one-zone heating balance on the station's hourly year, with a mass node from S05's typology, S09's
   gains, glazing solar on each surface from hourly irradiance, and an explicit venting input.
2. **Venting on:** every case study's `h_10` ÷ `k_10` stays within 0.94–1.08, tabulated per case before and after,
   with TED beside today's bill-calibrated value (09 and 10 left out, their TEUI netting out renewables, as in the
   junction's table).
3. **Venting off:** the 21 Class II heating cases against the example ranges, in the private kit, at least as well
   as the monthly ISO option does today (18 in range, 3 within ±4 MBtu of an edge).
4. **The NRC 40–60 % reproduced, not given:** the year's effective utilisation (usable ÷ gains over the months with a
   need, `g_80`'s definition under "ISO 52016-1") falls in 0.4–0.6 for the light-frame case studies with venting on.
5. **The solar table refined from station data** (§4.5), accepted only if close enough to today's calibrated values
   that the bill ratios hold.
6. Then Andy rules where it surfaces: a new S10 `d_80` option, or the NRC path's replacement (V8).

## 2. Reference source

- **The junction's evidence and reasoning:** O4-140.md §0, "THE JUNCTION" (the bill table, the term split, Andy's
  physics, options A–C).
- **ISO 13790:2008, the simple hourly method (5R1C)**, the published one-capacitance network. ISO 52016-1:2017
  replaced ISO 13790 and has its own hourly method with more nodes; 5R1C remains the standard's simple hourly form
  and the form ABCD-OBJECTIVE-PRO §4.6 step 3 named. **Its text is not yet in hand**: the equations are to be taken
  from the standard itself, not from memory (V2).
- **ISO 52010-1 / Perez**, as `tools/climate/iso52010.py` (validated against the EPB Center workbook; ρ = 0.2).
- **ASHRAE 140-2023 Class II**, §12.2.1.7, §12.2.1.8, §12.2.1.13, §12.2.1.14, §5.2.1.5, §5.2.1.8, §5.2.1.9.
- **The solar table's source:** TEUI G.2 Solar Gains (and Defaults),
  https://openbuilding.ca/2024/04/02/teui-g-2-solar-gains/ (2024-04-02): the zone ≤ 6 tier is its Toronto
  EcoDesigner octagon. The zone > 6 tier's source is still unknown (asked of Andy).
- **Prior art in this repo:** `src/core/CoolingISO52016.js` (`heatingMonths`, `heatingYear`, `monthGains`: the
  building object `b` and every term's O4 source), `src/core/ClimateStation.js` (the hourly year, fetched on demand).
- **Prior art in ABCD.EARTH:** `artex-osx/docs/architecture discipline/ABCD-OBJECTIVE-PRO.md` §4.6 (the hourly-year
  plan, its solar-storage choice still open) and `crates/artex-objective/src/weather.rs` (the EPW reader, with the
  hour convention). **As read 2026-12-11, ABCD has no hourly balance built**: §4.6 step 3 is a plan. This
  workstream builds the first one, in O4.

## 3. Input modalities

### 3.1 Manual entry

Two inputs, on the Target and the Reference independently (neither locked, neither Target-only):

- **Venting: On / Off.** Default On.
- **Windows opened above (°C).** Default: the cooling set point `h_24` (V5).

Both greyed out unless the hourly method is chosen, by the same predicate the engine uses (V7).

### 3.2 Import

The two inputs travel in O4's CSV like any S10 field. A saved project without them takes the defaults. The 140 case
files (private) write Venting = Off.

### 3.3 From other OpenBuilding.ca tools

None. The station files are O4's own (Phase 1 moves their builder into this repo).

## 4. Method

### 4.1 Why hourly, not daily (V1)

The venting physics happens inside a day: a sunny afternoon's surplus, vented by four o'clock, against the night's
loss that the same sun could have covered if it had been stored. A daily balance averages the afternoon into the
night and needs its own utilisation curve to split them, which is where O4 already is. The station's hourly year
exists (`.bin`: dry bulb and humidity ratio, 8,760 hours); only hourly solar is missing (§4.4).

### 4.2 The balance (V2)

One zone, ISO 13790's 5R1C network: an air node, a surface node and one mass node, stepped hour by hour through
the station's year from a warm-up (the year run twice, the second recorded, or a stated number of warm-up days;
settled in Phase 2). The terms are the ones `heatingMonths` already assembles, from the same building object `b`:

| Term                 | O4 source (as `heatingMonths` takes it)                                                    | Hourly form                                                        |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Transmission, air    | S11 rows 85–93, U·A × (1 + thermal bridge %)                                               | to the hour's dry bulb                                             |
| Transmission, ground | S11 rows 94–95, U·A × (1 + thermal bridge %)                                               | to the station's annual mean air (RULED 2026-12-11), constant      |
| Leakage              | N-factor flow; in F280 Mode AIM-2's heating-season rate (as `i_103`)                       | constant flow, to the hour's dry bulb                              |
| Ventilation          | S13's rate × (1 − recovery), all year (as `m_121`)                                         | the same, to the hour's dry bulb                                   |
| Internal gains       | S09: plug, lighting, equipment, DHW losses, occupants at their **sensible** share (#179)   | each annual total ÷ 8,760, every hour (V6)                         |
| Glazing solar        | S10 rows: A × SHGC (whole-window, NFRC) × (1 − winter shading)                             | × the hour's irradiance on the row's orientation                   |
| Opaque solar, sky    | `monthGains`' terms (absorptance 0.6, R_se share, sky 11 K)                                | the same terms per hour                                            |
| Mass                 | S05 typology → `CM_PER_AREA` (110 / 165 / 260 kJ/m²K) × floor area                         | the 5R1C capacitance; a numeric C_m later replaces it (O4-140 G14) |
| Heating              | set point `h_23` (Part 9 residential 20 °C), ideal and unlimited (140's §12.2.1.13–15 too) | the hour's need to hold `h_23`                                     |

Each hour:

1. Solve the network with no heating and no venting: the free-floating air temperature θ₀.
2. **θ₀ < `h_23`:** heat to `h_23`. That hour's heating need is the heat it takes.
3. **Venting on, θ₀ > the venting limit, and the outdoor air cooler than the limit:** the windows open. The air is
   held at the limit; the heat removed to hold it there is **vented**, counted and reported, never metered as
   cooling. (In 5R1C terms, a set-point solve at the limit with unlimited capacity, the same solve as step 2.)
4. **Otherwise** the zone floats: venting off, below the limit, or the outdoor air too warm for an open window to
   help.
5. The mass node carries its temperature to the next hour.

**Venting off** stops at step 2 or 4: every surplus warms the air and the mass and is carried to the next cold hour.
That is 140's test building.

**What mass does here, as arithmetic from the code's own C_m:** between 20 °C and a 24 °C limit, a light frame
(110 kJ/m²K) stores 0.12 kWh per m² of floor; a heavy one (260 kJ/m²K) stores 0.29. Anything a sunny day brings
beyond that is vented. This is the mechanism by which light frames should come out near NRCan's 40 % and heavy
ones higher, without either number being entered.

### 4.3 What it reports

Per year, and per month for the tables that show months:

- **TED:** Σ the hourly heating need (≥ 0 by construction, so T.4.9 `m_128` equals it).
- **TED Envelope Only** (`d_128`): the same run with ventilation 0, as under "ISO 52016-1".
- **Vented heat (kWh):** Σ step 3. New. It is the heat the occupant threw away; the modeler report states it.
- **Effective utilisation** (`g_80`): usable ÷ gains over the months with a need, the definition `heatingYear`
  already uses, so the hourly figure sits beside the NRC %, PH Method and ISO 52016-1 on one scale.
- **Hours above the limit with venting off:** how warm 140's building floats. A check, not a result.

### 4.4 Hourly solar in the station files (V3)

The `.bin` holds dry bulb and humidity ratio only. The `.json` holds monthly solar on 9 surfaces (8 façades +
horizontal), summed by `iso52010.py` from the hourly source. Two ways to put the hours in the browser (ABCD-OBJECTIVE-PRO
§4.6 step 1 left the same choice open):

- **(a) The 9 surfaces per hour,** Int16 W/m², in a separate file fetched only when the hourly method is chosen:
  158 KB a station, about 100 MB over the 632 stations, in git and deployed. No new solar code: the irradiance is
  `iso52010.py`'s, already validated.
- **(b) GHI, DNI and DHI per hour** in the same way: 53 KB a station, about 33 MB in all. Perez is ported to JS
  (`iso52010.py`'s `irradiance`, about 100 lines) and tested exhaustively: summed by month, the JS port must
  reproduce the `.json`'s `sol_*` at every CWEC station to its rounding. It also gives any tilt, which a pitched
  roof's skylight or a later obstruction model will need.

The sources are local: ECCC's CWEC 2020 EPWs (`~/Documents/OpenBuilding/climate-data/cwec2020/epw`, hourly GHI / DNI
/ DHI) and NASA POWER's cached hours (`climate-data/power`, the same three fields). For a POWER station the hourly
year is a composite typical year while its monthly table is the 20-year mean, so there the check holds only to
within a typical month's spread (as `build_station_files.py` already says of dry bulb). The test sites' TMY files
carry global and direct normal (diffuse derived, 2.0 % low against the standard's table: O4-140 §0, session 2).

The builder, `build_station_files.py`, lives in andy-rnd only. Phase 1 moves it into `tools/climate/`, beside
`iso52010.py` and `cwec_monthly.py`, so O4 can rebuild its own stations (self-sufficiency, Andy 2026-12-01).

### 4.5 The solar table refinement (Andy, 2026-12-11)

Andy's direction: refine S10's `GAIN_FACTORS` from the Canadian station data, with irradiance on the vertical (90°)
for each orientation, **provided the refined values are "close enough" as a match.**

What the table is, as read in `RadiantGainsNodes.js`: a row's heating gain is A × factor × SHGC ÷ 0.5 × (1 − winter
shading), so a factor is kWh per m² of window a year at SHGC 0.5. The zone ≤ 6 tier is the G.2 post's Toronto
octagon (N 1.31 … SE 86.59, S 70.74, SW 60.4). A station's south wall at Toronto receives several hundred kWh/m² over
a heating season; 0.5 × that is several times the table's 70.74. **So the table is not irradiance × SHGC: it carries
part of the calibration** that the 40–60 % carries the rest of (principle 3). The refinement must keep that.

The proposal, for Andy to rule on the measured figures (no code moves a value until then):

1. From the station files, each station's vertical irradiance by orientation over its heating season
   (365 − Days Cooling, the season the NRC path credits).
2. **One constant k**, fixed once at Toronto so that k × Toronto's irradiance matches the table's zone ≤ 6 tier as
   closely as one constant can (least squares over the 8 orientations). k is the calibration the table carries,
   stated.
3. Each station's factor = k × its own irradiance by orientation. This replaces the two zone tiers with every
   station's own sun.
4. **"Close enough", tested two ways:** (i) at Toronto, each orientation's refined factor beside the table's, shown
   per orientation; (ii) every case study's `h_10` ÷ `k_10` before and after, which must stay in 0.94–1.08.

Two things to expect, said before measuring so they are not discovered as surprises:

- **The table's shape is the octagon's, not the sky's.** E (76.94) above S (70.74) and SE highest is what the
  EcoDesigner run gave; a station's vertical irradiance at Toronto puts S highest in the heating season. One k
  cannot match both shapes; the per-orientation figures show by how much.
- **The zone > 6 tier will not be reproduced** (S 24.76 against SW 82.25 has no counterpart in irradiance). Its
  source is still asked of Andy; until it is found, the refinement is tested where the table's source is known.

This applies to the **NRC path** (and the PH Method's gains), which keeps its fixed utilisation. The hourly balance
does not use the table: it takes irradiance directly, and the venting does what the table's scaling and the 40–60 %
did together. The two are measured side by side in Phase 4.

## 5. Architecture sketch

### 5.1 File / data shape

- `tools/climate/build_station_files.py` (from andy-rnd) + the hourly solar (V3), its test beside the others.
- `climate/stations/<id>.sol` (or as V3 rules): the hourly solar, fetched by `ClimateStation.js` only when needed;
  a station whose solar fails to load makes TED "Unavailable" and names the cause, never falls back.
- `src/core/HourlyBalance.js`: pure, no DOM, the 5R1C step and the year loop, taking the same `b` as
  `heatingMonths` plus `{venting, ventLimit}` and the station's hours. Node-testable.
- `src/core/CoolingNodes.js` (or a new nodes file): a `heating.hourly` node beside `heating.iso52016`, read by
  `d_127`, `m_128`, `d_128`, `g_80`, `i_80`, `d_135` under the hourly option, as tranche D wired "ISO 52016-1".
- S10: the two inputs (V7) and the vented-heat row.
- `test/witness/`: the hourly module's unit tests; parity unchanged until the option is chosen by a case study.
- The private kit: the 140 generator writes the hourly option and Venting = Off; the harness records vented heat and
  hours above the limit.

## 6. Phase breakdown

| Phase | Scope                                                                                                                                                                                                                                                                                                                                                                                   | Moves existing results? | Status      |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------: | ----------- |
| 0     | Andy rules §7 (V1–V9)                                                                                                                                                                                                                                                                                                                                                                   |            —            | open        |
| 1     | **Hourly solar in the station files:** the builder into `tools/climate/`; every station rebuilt with hourly solar (V3); the check against the `.json`'s monthly `sol_*` at every station; the two test sites too (local, Q13)                                                                                                                                                           |           no            | not started |
| 2     | **`HourlyBalance.js`**, pure and tested in node: energy closes every hour (gains − losses − heating + vented = Δ stored); with no solar and no gains, the year's loss equals Σ U·A × (set point − dry bulb); venting off never vents; a heavier mass never vents more; warm-up settled. A witness for 5R1C itself is to be found (an open implementation or the standard's own example) |           no            | not started |
| 3     | **Measurement, no UI:** the module run in the page on every case study (venting on) and the 21 Class II heating cases (venting off), by the measuring tools of O4-140 §0 (in-page, no edit). Tabulated: `h_10` ÷ `k_10`, TED, vented heat, effective utilisation, by S05 typology; 140 figures private. **Andy rules on this table**                                                    |      no (measured)      | not started |
| 4     | **The solar table refinement** (§4.5), measured on the Phase 1 data beside Phase 3                                                                                                                                                                                                                                                                                                      |      no (measured)      | not started |
| 5     | **Surfacing,** as Andy rules (V8): the S10 option and inputs, the nodes wired, parity re-recorded with a key per cause (`node test/witness/parity.cjs changes <key> "<why>"`)                                                                                                                                                                                                           |       per ruling        | not started |
| 6     | O4-140's Q6: if it becomes the default, Kieran's formal run tests it                                                                                                                                                                                                                                                                                                                    |            —            | after 5     |

**Cost drivers**, named before any estimate:

- Phase 1: rebuilding 632 stations from the local sources (the POWER composite years included), and, under V3 (b),
  the Perez port's exhaustive check.
- Phase 2: taking 5R1C from the standard's text, not memory, and finding an independent witness for it.
- Phase 3: two runs per case (on and off) across the case studies and the 21 heating cases, and Andy's reading of the
  table: the ruling is the gate, not the code.

## 7. Open questions

### Still open

- ❓ **V1 Hourly, not daily.** Step the station's 8,760 hours, because venting happens inside a day (§4.1).
  _Recommend yes._
- ❓ **V2 The network: ISO 13790's 5R1C**, one mass node, C*m from S05's typology, its equations taken from the
  standard's text (to be obtained). \_Recommend yes.* (The alternative, ISO 52016-1's hourly multi-node method, is
  more than Andy's 2026-09-08 ruling asks.)
- ❓ **V3 Hourly solar as GHI / DNI / DHI** (53 KB a station, 33 MB in all), with Perez ported to JS and checked
  against every station's monthly `sol_*`, rather than 9 precomputed surfaces (158 KB a station, 100 MB)?
  _Recommend yes_: a third of the size, any tilt, and an exhaustive check the data already provides.
- ❓ **V4 The venting rule:** above the limit, and only while the outdoor air is cooler than it, the air is held at
  the limit with unlimited capacity, and the heat removed is reported as vented (§4.2 step 3). _Recommend yes._ A
  finite window-opening capacity (opening area, single-sided flow) is held for later, only if the bills ask for it.
- ❓ **V5 The limit's default is the cooling set point `h_24`** (24 °C unless set), one number the project already
  states, rather than a new figure. _Recommend yes._
- ❓ **V6 Internal gains flat:** each S09 annual total ÷ 8,760 every hour, occupants at their sensible share.
  _Recommend yes_: it keeps each annual energy exact and invents no schedule. For 140 this is the same equivalent
  input as today (G6: the schedule's daily sensible total as an annual figure), stated in S140outNotes.
- ❓ **V7 Where the inputs live:** S10, beside `d_80` (they replace what the utilisation % stood for), greyed unless
  the hourly method is chosen, on the Target and the Reference independently. _Recommend yes._
- ❓ **V8 How it surfaces:** first as a new S10 `d_80` option (name to rule; "Hourly + Venting" proposed), the NRC
  default unchanged; it becomes the default only on Andy's ruling after Phase 3's table. _Recommend yes._
- ❓ **V9 Cooling stays the monthly ISO 52016-1 balance** in this workstream. _Recommend yes._ An hourly cooling with
  the same venting rule is a later ruling of its own.

### Asked, not yet answered

- **The source of S10 `GAIN_FACTORS`' zone > 6 tier** (asked of Andy, 2026-12-11; O4-140 §0).

### Answered

- **Q21** (Andy, 2026-12-11): Option C, ruled yes; scoped here.
- **The table's refinement** (Andy, 2026-12-11): from the station data, vertical irradiance by orientation,
  provided the values are "close enough" as a match (§4.5).

## 8. State architecture

The hourly balance is a pure function of `b`, the venting inputs and the station's hours; its year is computed per
model (Target, Reference) on recalculation, as `heating.iso52016` is. While the station's hours load, TED is null and
recalculates when they arrive (tranche D's pattern). 8,760 steps of a 5R1C solve per model is expected to take a few
milliseconds; Phase 2 measures it.

## 9. Units

SI throughout: W, W/K, J/K, kWh, °C. Hourly solar stored as whole W/m² (Int16). 140's outputs converted at the
harness only (1 MBtu = 293.07107 kWh).

## 10. Relationship to sibling workstreams

- **O4-140** (`docs/workplans/O4-140.md`): this is its Option C (Q21). Kieran's formal run waits for the method
  that will be O4's default (Q6). Phases 2 (absorptance, numeric C_m) and 3 (overhangs and fins) there feed this
  balance when built: numeric C_m replaces the typology's class, and geometric shading replaces the winter shading %.
- **ABCD.EARTH, ABCD-OBJECTIVE-PRO §4.6**: the hourly-year plan. Its step 1 (hourly solar) is this Phase 1, and its
  step 3 (the one-zone hourly balance) is this Phase 2. What is built here is the first hourly balance in either
  repo; ABCD's Rust port, if wanted, takes it as its witness.

---

## Appendix — Changelog

| Date       | Commit | Change                                                          |
| ---------- | ------ | --------------------------------------------------------------- |
| 2026-12-11 | —      | Written from O4-140 §0's brief, before any code; V1–V9 for Andy |
