# O5-V9 — Hourly cooling on the page, under the Hourly engine

> **Workplan + cold-start handoff.** Read section 0 first if you are joining fresh. V9 is the ruling left open in
> O4-VENTING (§7) and O4-CROSSROADS (§6.5, Phase 5): the Hourly engine computes heating hour by hour, and its cooling
> is still the monthly ISO 52016-1 balance. This plan moves the Hourly engine's cooling to its own hourly year.
> **One branch, one PR, built as the tranches of §5, each a commit with its checks.**

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (session 3: every tranche built, T0 to T6; **merged as #322, `main` `e8cdb4c`, live**)

- **COMPLETE.** Branch `O5-V9-hourly-cooling`, PR #322, merged on Andy's word 2026-12-17 (_"yes, merge #322, then
  smoke the live page"_): `main` `e8cdb4c`, deployed to Pages. It was cut from the release tag `objective-5.000`
  (`89a9c18`). Nothing of V9 is open; what it left for later is §7. The record of the merge and the live smoke: §6.6.
- **Ruled** (Andy, 2026-12-17; §2, four rulings). **T1 to T4 done**: the engine has the cooling year
  (`HourlyBalance.coolingYear`), the page has its node (`cooling.hourly`), and the fourteen readers take it under
  the Hourly engine (`window.TEUI.CoolingYear.of`). Static and Monthly are figure for figure as on `main`.
- **T5 done** (the page's words, §5; the reads run under Hourly, §6.4), and **T5b**, the ruling that came of it
  (ruling 5, §2): S03's capacitance (`h_21`, `i_21`) is greyed under Hourly, which does not read it.
- **T6 done** (§6.5): the bill ratios before and after, F280's 45 cases and 140's hourly cooling identical to the
  tag's, the records in O4-CROSSROADS, O4-VENTING and schema.md.
- **Next**: the Sankey arc (§7), its own branch: `docs/workplans/O5-SANKEY-ENGINES.md` (#323).
- **Tick the tranche table in §5 as each commit lands**, with the commit and what its checks returned. A session
  that runs short of context stops at a tranche boundary, never inside one.
- F280's engine is pinned at the tag (O5-VERSION): F280 Mode runs under Static only, and T6 proves the 45 F280 cases
  identical before the PR is offered for merge.

### What V9 is, and is not

- **Is**: under the Hourly engine, the cooling the page shows (S14 `d_129`, `m_129`; S13 `d_123`, `h_124`, `m_124`;
  the cooling columns of S10, S11, S12 and S13; S15's cooling electricity through them) comes from the hourly year,
  the same building and the same hours that give its heating.
- **Is not** a change to Static or Monthly: both keep the monthly balance, figure for figure.
- **Is not** a change to latent: the latent load stays S13 `i_122`'s method, as today (hour-by-hour latent is later).
- **Is not a fit to ASHRAE 140, and does not move the 140 results.** The 140 harness (`hourly-phase3.cjs --cooling`)
  already runs the hourly cooling year directly, heating off, no venting, on houses with no mechanical ventilation,
  so neither rule of §2 reaches a 140 case. The cases outside the examples' range in hourly cooling stay where they
  are, for the reasons the private report's cooling trace gives. What V9 changes for 140 is Addendum a's A3 (a test
  covers "the calculation engine and the corresponding user interface"): the hourly cooling becomes a figure the page
  shows, not one only the harness computes.

---

## 1. What the page does today

`cooling.iso52016` (`src/sections/nodes/CoolingNodes.js`) builds the building `b` and runs
`CoolingISO52016.annual(b, months, fc)`: three monthly runs (no recovery; recovery; recovery and free cooling). Under
every engine the page reads that year:

| Reads                                 | Field of the year                     | Where                                                                         |
| ------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| each row's cooling column             | `rows.<id>`, `rows.glazing<row>`      | TransmissionLossNodes 385, 447; RadiantGainsNodes 174; VolumeMetricsNodes 402 |
| thermal bridges, leakage, ventilation | `rows.tb`, `rows.leak`, `rows.vent`   | TransmissionLossNodes 741; VolumeMetricsNodes 711; VentilationNodes 167       |
| internal gains                        | `rows.internal`                       | InternalGainsNodes 711                                                        |
| S13 `d_123` recovered                 | `recovered`                           | VentilationNodes 180                                                          |
| S13 `h_124`, `cooling_h_124`          | `freeCooling`, `freeCoolingPotential` | CoolingNodes 822, 837                                                         |
| S13 `m_124` days of active cooling    | `coolingDays`                         | CoolingNodes 861                                                              |
| latent taken back out for sizing      | `latent`                              | EnergyNodes 716; InternalGainsNodes 805                                       |

The rows sum to `d_129` (`energy.ced.unmitigated`); `m_129` = `d_129` − `h_124` − `d_123`. The hourly heating
(`heating.hourly`) takes `b` from the same node and runs `HourlyBalance.yearSet`.

`HourlyBalance.year` already takes `cooling: true` (mechanical cooling to S03 `h_24`, with its override `l_24`) and
`heating: false`; the 140 harness uses both. Two things in that year are wrong for a real building's cooling:

- **Venting is ideal.** With S10's Venting (`d_80b`) On, every hour the room is above `h_24` and the outdoor air is
  below it, all the excess is vented (`HourlyISO52016.runIdeal`), however small the difference.
- **Heat recovery is on all year.** `H_ve` = leakage + ventilation × (1 − recovery), constant. The monthly balance
  applies recovery to the hours hotter than the set point only (`eps × fc.hotHours`): a unit in bypass the rest of
  the cooling season.

## 2. Rulings

Andy, 2026-12-17, on the four questions put to him with the measurement of §3: _"Yes to all four, and to your
recommendations."_ The three that are V9's:

1. **Windows closed under mechanical cooling.** Where the model has a cooling system (S13 `d_116` is not "No
   Cooling"), its cooling year runs with no venting. S10's Venting (`d_80b`) applies to the heating year, as today,
   and to the cooling year of a model with no cooling system.
2. **Heat recovery is bypassed** in the cooling year in an hour when the room is above `h_24` and the outdoor air is
   below it: the monthly balance's own rule.
3. **The rows are scaled.** Under Hourly each row's cooling column is the monthly balance's row × (the hourly
   sensible need ÷ the monthly sensible need), so the rows keep their proportions and sum to the hourly `d_129`.

And, on T2's gate (§6.2), Andy 2026-12-17: _"Yes, summer % all year."_

4. **The summer % all year.** In the cooling year a glazing row with no shading geometry takes S10's summer shading
   % (`h_73`–`h_78`) on every day, as the monthly cooling balance takes it. The heating figures stay the heating
   year's (its winter % outside S03's cooling days); f_C takes its heating from the heating year's months. A row
   with a shading geometry (overhang, fins, reveal) is untouched: under Monthly and Hourly its own shade already
   governs every month and hour, heating and cooling alike, and neither % is read.

And, on T5's reads run (§6.4), Andy 2026-12-17: _"yes to the capacitance grey"_.

5. **S03's capacitance is not Hourly's.** Under the Hourly engine `h_21` and `i_21` are greyed and kept, by the model
   on screen, as Static's `i_21` is. A greyed input moves nothing: the monthly year that gives the split of the hourly
   cooling among the rows (ruling 3) is taken at the whole credit, whatever the two fields hold. Static and Monthly
   read them as before.

Standing from earlier rulings: Hourly engine only; Monthly and Static keep the monthly balance; latent stays on S13
`i_122`; F280 untouched and pinned; the case studies' bill ratios tabulated before and after; Target and Reference
each read their own inputs (no Target-only behaviour); nothing refused quietly (a value the year cannot use is named,
and the year reads Unavailable).

## 3. The measurement (2026-12-17, main `89a9c18`)

Each case study's Target under the Hourly engine; sensible cooling need, kWh/yr. "Monthly" is what the page shows
today. The hourly columns are `HourlyBalance.year` with cooling on and heating on, the model's own thermostat, heat
delivery and partitions, as ratios of the monthly figure they answer to (no recovery against the monthly run with no
recovery; the other two against the mitigated figure).

| Case | Monthly, no recovery | Monthly, mitigated | Hourly: no recovery, windows closed | Hourly: recovery all year, windows closed | Hourly: recovery all year, ideal venting |
| ---- | -------------------: | -----------------: | ----------------------------------: | ----------------------------------------: | ---------------------------------------: |
| 01   |                6,728 |              5,678 |                                1.92 |                                      4.44 |                                     1.34 |
| 02   |                  570 |                550 |                                1.84 |                                      2.63 |                                     0.60 |
| 03   |               15,243 |             15,196 |                                1.03 |                                      1.24 |                                     0.23 |
| 04   |               12,150 |             10,133 |                                1.06 |                                      2.17 |                                     0.70 |
| 05   |               93,700 |             87,885 |                                0.98 |                                      1.53 |                                     0.50 |
| 06   |               42,456 |             40,236 |                                0.77 |                                      1.88 |                                     0.34 |
| 07   |               69,518 |             67,725 |                                0.68 |                                      1.01 |                                     0.32 |
| 08   |               92,662 |             89,019 |                                0.96 |                                      1.66 |                                     0.40 |
| 09   |                1,970 |              1,911 |                                4.59 |                                      8.91 |                                     0.25 |
| 10   |                3,294 |              3,243 |                                1.66 |                                      1.96 |                                     0.65 |
| 11   |              254,999 |            254,037 |                                0.94 |                                      0.94 |                                     0.76 |
| 12   |                3,350 |              3,304 |                                1.24 |                                      1.71 |                                     0.42 |
| 13   |               55,864 |             54,738 |                                0.83 |                                      0.99 |                                     0.36 |
| 14   |              100,010 |             99,034 |                                0.79 |                                      1.11 |                                     0.20 |

- Adding cooling to the hourly year leaves its heating need where it is: 0.03 % at most, and unchanged on ten of 14.
- Like for like (no recovery, windows closed) the two methods agree within about 30 % on 9 of 14. The two houses 02
  and 10, and cases 01 and 09, read 1.7 to 4.6 times the monthly figure: to be understood in T2, before the node is
  wired, not after.
- With ideal venting the hourly figure falls to 20 to 76 % of the monthly on 13 of 14.
- Every case study states a summer boost of 1 (no free cooling), so no case-study figure rides on T2's free cooling.

**After T1 (2026-12-17, branch at `eda5b11`): the ruled year's `hr` run** (windows closed, the bypass on), against the
monthly mitigated figure:

| Case  |     01 |    02 |     03 |     04 |     05 |     06 |     07 |     08 |     09 |    10 |      11 |    12 |     13 |     14 |
| ----- | -----: | ----: | -----: | -----: | -----: | -----: | -----: | -----: | -----: | ----: | ------: | ----: | -----: | -----: |
| kWh   | 14,210 | 1,302 | 16,566 | 11,671 | 94,117 | 35,402 | 51,835 | 93,718 | 10,171 | 5,968 | 238,450 | 4,761 | 47,004 | 82,432 |
| Ratio |   2.50 |  2.37 |   1.09 |   1.15 |   1.07 |   0.88 |   0.77 |   1.05 |   5.32 |  1.84 |    0.94 |  1.44 |   0.86 |   0.83 |

Nine of 14 are within 0.77 to 1.15 of the monthly figure. Cases 01, 02, 09 and 10 (and 12, at 1.44) are T2's to
explain before the node is wired. Heating is unmoved (0.03 % at most).

The "no recovery" column is not the ruled year (the ruled bypass keeps recovery in the hours hotter than `h_24`); it
bounds it from below on the windows-closed side. T2 produces the ruled figures.

## 4. Design

**The cooling year** (one per model, under Hourly): heating on, cooling on, the model's own thermostat (S03 `l_23`),
heat delivery (S13 `d_113b`) and partitions (S05 `d_42b`), venting by ruling 1, bypass by ruling 2. Three runs from
one build, as the monthly year has three, so the page's three figures keep their meaning:

| Run    | Recovery                                  | Free cooling | Gives                                   |
| ------ | ----------------------------------------- | ------------ | --------------------------------------- |
| `none` | none in any hour the room is above `h_24` | no           | `sensible`; with latent, `d_129`        |
| `hr`   | bypassed by ruling 2 (kept in hot hours)  | no           | `recovered` = `none` − `hr` (`d_123`)   |
| `both` | as `hr`                                   | yes          | `freeCooling` = `hr` − `both` (`h_124`) |

- **Free cooling** is S13's summer boost (`l_119`): the extra flow, (boost − 1) × the ventilation rate, with no
  recovery, in the hours the room is above `h_24` and the outdoor air is cooler and drier than inside (the hours
  `ClimateStation.freeCooling` counts for the monthly balance). `freeCoolingPotential` stays the monthly year's.
  As built (T2): in such an hour the bypass comes first, at its whole flow, and the boost takes what is still wanted;
  the two together stop at the set point, and at their cap the hour is the one solved on both flows.
- **The `none` run** (as built, T2): as `hr`, and in an hour with the room above `h_24` and the outdoor air at or
  above it the recovery is off too, the hour solved on the whole ventilation flow. So `none` and `hr` differ only in
  the hot hours, and `recovered` means what the monthly year's does. All three runs need the same heating.
- **`coolingDays`** (`m_124`): Σ days × f_C by month, f_C = the `both` run's cooling ÷ (it + the heating year's
  heating) by month (ruling 4: the cooling year's own heating carries the summer % through the winter, so the
  heating is `heating.hourly`'s, as the monthly year takes its from the heating balance).
- **A flow and the cooling in one hour are solved together** (as built, T3; it corrected T1 and T2): the bypass, the
  boost and the `none` run's unrecovered flow each take heat at the air temperature the hour ends with, and the
  cooling lowers that air, so where both act the hour is the one solved on the whole flow and cooled to the set
  point. T1 and T2 took the flow's heat before the cooling acted, which overstated it and understated the cooling
  (the stand-in house's `hr` cooling 2,258 → 2,339 kWh; case 09's Reference read −332 kWh recovered). A bypass that
  would only warm the cooled air stays shut.
- **Latent**: `CoolingISO52016.latentLoad(b, months, wIn, fC)` as today, with the hourly f_C. `i_122` unchanged.
- **Rows** (ruling 3): `rowsSensible` = the monthly `rowsSensible` × (hourly `sensible` ÷ monthly `sensible`); where
  the monthly sensible need is 0 and the hourly is not, the year is refused by name (no row to scale), never spread
  by a guess. `rows` adds the latent to `vent`, `leak` and `internal` as the monthly year does.
- **No Cooling models** (S13 `d_116`): venting as `d_80b`; the need that remains is reported as today's is, and
  `hoursAboveLimit` is kept on the node for a later readout.

**The node** `cooling.hourly` (CoolingNodes, beside `heating.hourly`): `null` under any other method; `null` while
the station or its solar hours load; "Unavailable" with the cause named where it cannot run. It returns the shape of
`CoolingISO52016.annual`'s year (the fields of §1's table), so a reader changes its source and nothing else. It is
cached by station and building as `heating.hourly` is.

**The readers** take the year from one helper, `coolingYear(inputs)`: `cooling.hourly` where
`radiantGains.utilizationMethod` is the hourly method, else `cooling.iso52016`. Each of the fourteen sites of §1
adds the two dependencies. `heating.iso52016`, `heating.hourly` and every heating reader are untouched.

## 5. Tranches

One commit each. A tranche is done when its checks are written beside it here.

| #   | Tranche                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Done |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T0  | This workplan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ✅   |
| T1  | **Engine: the bypass.** `HourlyBalance.build` carries each hour's ventilation conductance with no recovery (`H_ve_bypass`); `HourlyISO52016.runIdeal` takes `bypass`: in an hour that qualifies the extra conductance takes heat from the air node, capped at the whole flow's and at what brings the room to the set point. No second factorisation. Off by default. (The summer boost moved to T2: it needs the station's humidity.)                                                                    | `hourly-balance.cjs` ALL PASS with check 20: the year unchanged with the option off; bypass only with the outdoor air below the set point; never under the set point; at its cap (1,531 hours of the stand-in house's year) the temperatures of the hour solved with no recovery, to 4e-14 K; energy closes every hour (9e-11 W); cooling 2,708 → 2,258 kWh, heating unmoved. `iso52016-hourly.cjs` ALL MATCH. Corrected in T3 (a flow and the cooling solved together, §4): cooling 2,708 → 2,339 kWh, the other checks as they were.                                                                                                                                                                                                                                                                                                                                                                                        | ✅   |
| T2  | **Engine: the cooling year.** `HourlyBalance.coolingYear(b, station, solar, opts)`: the three runs of §4 (with the summer boost, `runIdeal`'s `boost`, and the `none` run's `recovery: false`), f_C, cooling days. A scratch run of the 14 case studies; cases 01, 02, 09, 10 and 12 explained (which term, §6.2) before going on.                                                                                                                                                                        | New `hourly-cooling.cjs` (engine level) ALL PASS: the three runs are `year()`'s; recovery off only with the outdoor air at or above the set point, the hour solved on the whole flow (5e-14 K); the boost only in cooler and drier hours, never under the set point, at its cap the hour solved on both flows (3e-14 K); energy closes every hour (1e-10 W); a boost of 1 runs no third year; refusals by name. `hourly-balance.cjs` ALL PASS, `iso52016-hourly.cjs` ALL MATCH, `parity.cjs` ALL MATCH (Static). 140's hourly cooling (`hourly-phase3.cjs --cooling`, private kit): 3,953 figures, 0 differ from `out-objective-5.000`. The gate: §6.2.                                                                                                                                                                                                                                                                       | ✅   |
| T3  | **Node: `cooling.hourly`.** Venting by ruling 1, the summer % all year and f_C's heating by ruling 4 (in `coolingYear`: `season: "summer"`, `heatingMonths`), latent, rows by ruling 3, refusals named, cache. The monthly year carries its indoor humidity ratio (`wIn`) for it. The solver's correction of §4.                                                                                                                                                                                          | New `hourly-cooling-page.cjs` (in the page) ALL PASS, 24 checks: null under Static and Monthly; under Hourly each model's node equals `coolingYear` run on its own building, figure for figure, Target and Reference each their own; latent = `latentLoad` on the hourly f_C; rows = the monthly rows × one scale, summing to the unmitigated need; ruling 1 on the Target alone (No Cooling: vents as `d_80b` says; the Reference does not move); case 01 = the year with the summer % all year; `d_80b` "ajar" refused by name. `hourly-cooling.cjs` ALL PASS, 42 checks (with: a flow and the cooling together, the hour solved on the whole flow and cooled, 4e-14 K; the summer % all year; f_C on the heating year). `hourly-balance.cjs` ALL PASS, `iso52016-hourly.cjs` and `parity.cjs` ALL MATCH; 140's hourly cooling again 0 of 3,953 differ (private `out-v9-t3`). Nothing reads the node: no page figure moved. | ✅   |
| T4  | **Readers.** `window.TEUI.CoolingYear.of(inputs)` (CoolingNodes) at the fourteen sites of §1, each node listing `cooling.hourly` and `radiantGains.utilizationMethod` beside `cooling.iso52016`. S14's `d_129` and `m_129` read Unavailable when the hourly year cannot run, never the rows' quiet 0.                                                                                                                                                                                                     | New `cooling-readers.cjs --main <the tag, served>`, ALL PASS on the 14 case studies, Target and Reference: under Monthly 0 of 2,232 fields differ from `objective-5.000` on any case; under Hourly 0 of the 34 heating figures watched differ, 35 to 86 fields move per model (107 ids in all, the cooling's and what follows from it: S13's cooling rows, S14, S15, S04, S01); on our page `d_129` = the year's unmitigated need (its rows sum to it), `d_123` its recovered, `h_124` its free cooling, `m_129` = `d_129` − `h_124` − `d_123`, `m_124` its days. `parity.cjs` ALL MATCH (Static). `hourly-cooling-page.cjs` ALL PASS (26, with `d_129` and `m_129` Unavailable under a refused year), `hourly-cooling.cjs`, `hourly-balance.cjs` ALL PASS.                                                                                                                                                                   | ✅   |
| T5  | **Page words.** The Engine menu's Hourly title (heating and cooling hour by hour); the tooltips of S10's method note (`d_80`) and Venting (`d_80b`: the heating year, and the cooling year of a model with no cooling system), S03's cooling days (`m_19`) and Thermostat Senses (`l_23`: the cooling set point too), S13's cooling system (`d_116`) and Summer Boost (`l_119`); S22's notes on Venting and ISO 52016-1; `engine-reads.cjs` on the cooling inputs under Hourly; the entry script's `?v=`. | `engine-menu.cjs`, `venting-input.cjs`, `csv-round-trip.cjs`, `thermostat.cjs`, `heat-delivery.cjs`, `partitions.cjs` and `version.cjs` ALL PASS; `parity.cjs` ALL MATCH; `hourly-cooling-page.cjs` ALL PASS (26); `easy-expert.cjs` ALL OK. `engine-reads.cjs` on S03 rows 19 to 24, S05 `d_42b`, S10 rows 73 to 80 and S13 rows 113 to 124 (340 inputs; cases 01, 03, 11 and 14 under Monthly and Hourly; 2,632 edits): ALL PASS, nothing greyed is read, no Target input moves the Reference, every edit comes back. Candidates under Hourly: `h_21` and `i_21` on all four cases, `l_119` on case 03 (§6.4). No grey was changed.                                                                                                                                                                                                                                                                                         | ✅   |
| T5b | **The capacitance grey** (ruling 5). `Section03.js` `updateCapacitanceUI`: `h_21` and `i_21` greyed under the hourly method, the reason on the cell; their tooltips. `CoolingNodes` `cooling.iso52016`: under the hourly method the ground rows' credit is 1 and the two inputs are not read.                                                                                                                                                                                                             | `hourly-cooling-page.cjs` ALL PASS, 30 checks, with five for it on case 01: greyed under Hourly with the reason on the cell; `h_21` Static there is kept and the year, the monthly split and all 66 rows stand to the last figure; under Monthly `h_21` is live and read (8,957 kWh at Static, 6,728 at Capacitance); the split Hourly takes is the monthly year's at the whole credit. `parity.cjs` ALL MATCH. `engine-reads.cjs --only '^[hi]_21$'`, cases 01 and 14 under Monthly and Hourly: ALL PASS, no candidate left, nothing greyed is read. `cooling-readers.cjs --main` (the tag): its record is T4's, field for field, on all 14 cases.                                                                                                                                                                                                                                                                           | ✅   |
| T6  | **Proofs and records.** Bill ratios (`h_10` ÷ `k_10`) and cooling energy, every case study under Hourly, before and after; F280's 45 cases against `QO_run_2026-12-17` (private); O4-CROSSROADS §3 and §6.5, O4-VENTING V9, schema.md where it names cooling.                                                                                                                                                                                                                                             | §6.5: the bill ratios and cooling of the 14 case studies before and after (ratios move by 0.023 at most; heating, the bills and the Reference do not move); F280's 45 cases identical to the formal run of the tag (35,128 values, 0 differ); 140's hourly cooling identical (3,682 figures, 0 differ); `cooling-readers.cjs --main` ALL PASS; `parity.cjs` and `iso52016-hourly.cjs` ALL MATCH; `hourly-cooling.cjs`, `hourly-balance.cjs`, `hourly-cooling-page.cjs` ALL PASS. Records: O4-CROSSROADS §0, §3, §6.5; O4-VENTING; schema.md §0 and §6.                                                                                                                                                                                                                                                                                                                                                                        | ✅   |

## 6. Results

### 6.1 T3: the node `cooling.hourly` on the 14 case studies (2026-12-17)

Each case study under the Hourly engine, the node as the page computes it (rulings 1 to 4), beside the monthly year
the page shows today. kWh/yr; sensible but for the last two columns, which add the latent load (on the hourly f_C).
Every case states a summer boost of 1, so free cooling is 0 in both methods. Nothing reads the node yet: the last
two columns are what T4 will put in S14's `d_129` and `m_129`.

**Target**

| Case | Cooling system (S13 `d_116`) | Windows | Monthly: sensible | recovered | mitigated | days | Hourly: sensible | recovered | mitigated | days | Hourly ÷ monthly, mitigated | `d_129` monthly → hourly | `m_129` monthly → hourly |
| ---- | ---------------------------- | ------- | ----------------: | --------: | --------: | ---: | ---------------: | --------: | --------: | ---: | --------------------------: | -----------------------: | -----------------------: |
| 01   | Heatpump Heats & Cools       | closed  |             6,728 |     1,050 |     5,678 |  159 |           11,753 |     4,648 |     7,105 |  140 |                        1.25 |          64,274 → 67,445 |          63,224 → 62,797 |
| 02   | Separate Cooling             | closed  |               570 |        21 |       550 |  133 |              282 |        24 |       258 |   83 |                        0.47 |              1,109 → 737 |              1,089 → 713 |
| 03   | No Cooling                   | venting |            15,243 |        47 |    15,196 |  327 |            3,620 |        99 |     3,521 |  153 |                        0.23 |           16,232 → 4,189 |           16,184 → 4,090 |
| 04   | Separate Cooling             | closed  |            12,150 |     2,018 |    10,133 |  185 |           15,609 |     3,106 |    12,504 |  199 |                        1.23 |          36,586 → 40,833 |          34,569 → 37,727 |
| 05   | Separate Cooling             | closed  |            93,700 |     5,815 |    87,885 |  194 |          104,947 |     7,493 |    97,454 |  206 |                        1.11 |        179,077 → 193,037 |        173,262 → 185,544 |
| 06   | Separate Cooling             | closed  |            42,456 |     2,219 |    40,236 |  255 |           40,982 |     2,952 |    38,030 |  264 |                        0.95 |          93,178 → 92,571 |          90,959 → 89,619 |
| 07   | Heatpump Heats & Cools       | closed  |            69,518 |     1,793 |    67,725 |  189 |           56,017 |     2,208 |    53,809 |  175 |                        0.79 |        114,768 → 100,080 |         112,975 → 97,872 |
| 08   | Heatpump Heats & Cools       | closed  |            92,662 |     3,643 |    89,019 |  213 |          104,050 |     5,335 |    98,715 |  215 |                        1.11 |        155,931 → 167,715 |        152,288 → 162,380 |
| 09   | Heatpump Heats & Cools       | closed  |             1,970 |        59 |     1,911 |  141 |              646 |       117 |       529 |   69 |                        0.28 |          20,300 → 14,464 |          20,241 → 14,347 |
| 10   | Heatpump Heats & Cools       | closed  |             3,294 |        52 |     3,243 |  176 |            2,976 |        62 |     2,913 |  153 |                        0.90 |            4,292 → 3,901 |            4,241 → 3,838 |
| 11   | Separate Cooling             | closed  |           254,999 |       961 |   254,037 |  130 |          241,914 |     2,937 |   238,977 |   98 |                        0.94 |        886,631 → 768,270 |        885,670 → 765,333 |
| 12   | Heatpump Heats & Cools       | closed  |             3,350 |        47 |     3,304 |  231 |            3,587 |        60 |     3,526 |  226 |                        1.07 |            3,773 → 4,001 |            3,726 → 3,941 |
| 13   | No Cooling                   | venting |            55,864 |     1,127 |    54,738 |  138 |           21,463 |     1,540 |    19,923 |  116 |                        0.36 |          55,864 → 21,463 |          54,738 → 19,923 |
| 14   | Heatpump Heats & Cools       | closed  |           100,010 |       976 |    99,034 |  221 |           86,752 |     1,401 |    85,351 |  213 |                        0.86 |         100,010 → 86,752 |          99,034 → 85,351 |

**Reference**

| Case | Cooling system (S13 `d_116`) | Windows | Monthly: sensible | recovered | mitigated | days | Hourly: sensible | recovered | mitigated | days | Hourly ÷ monthly, mitigated | `d_129` monthly → hourly | `m_129` monthly → hourly |
| ---- | ---------------------------- | ------- | ----------------: | --------: | --------: | ---: | ---------------: | --------: | --------: | ---: | --------------------------: | -----------------------: | -----------------------: |
| 01   | Heatpump Heats & Cools       | closed  |            28,636 |     2,133 |    26,503 |  148 |           37,866 |     7,764 |    30,102 |  134 |                        1.14 |          92,226 → 99,982 |          90,093 → 92,218 |
| 02   | Separate Cooling             | closed  |             2,353 |        62 |     2,292 |   79 |              614 |        75 |       539 |   60 |                        0.24 |            3,271 → 1,580 |            3,210 → 1,505 |
| 03   | No Cooling                   | venting |             4,296 |        29 |     4,267 |  116 |            1,915 |        69 |     1,846 |   75 |                        0.43 |            4,971 → 2,431 |            4,942 → 2,361 |
| 04   | Heatpump Heats & Cools       | closed  |            16,446 |       152 |    16,293 |  174 |           12,450 |       164 |    12,287 |  164 |                        0.75 |          27,961 → 23,391 |          27,809 → 23,227 |
| 05   | Heatpump Heats & Cools       | closed  |            48,316 |     2,715 |    45,601 |   96 |           38,163 |     3,520 |    34,643 |   82 |                        0.76 |        120,182 → 105,374 |        117,468 → 101,854 |
| 06   | Heatpump Heats & Cools       | closed  |            20,879 |       630 |    20,249 |  117 |           12,972 |       643 |    12,329 |  109 |                        0.61 |          45,994 → 37,931 |          45,364 → 37,288 |
| 07   | Heatpump Heats & Cools       | closed  |            37,312 |     1,013 |    36,299 |  114 |           21,161 |     1,051 |    20,109 |  103 |                        0.55 |          74,747 → 58,341 |          73,735 → 57,290 |
| 08   | Heatpump Heats & Cools       | closed  |            41,341 |     1,287 |    40,054 |  101 |           23,367 |     1,490 |    21,878 |   97 |                        0.55 |          80,660 → 63,944 |          79,374 → 62,454 |
| 09   | Heatpump Heats & Cools       | closed  |            27,174 |       722 |    26,452 |  140 |           20,182 |     2,718 |    17,464 |  108 |                        0.66 |          67,695 → 58,349 |          66,972 → 55,631 |
| 10   | Heatpump Heats & Cools       | closed  |             6,833 |       483 |     6,350 |  114 |            8,345 |     2,062 |     6,283 |   97 |                        0.99 |          15,772 → 16,839 |          15,289 → 14,777 |
| 11   | Separate Cooling             | closed  |           420,280 |         0 |   420,280 |  133 |          407,658 |         0 |   407,658 |  105 |                        0.97 |    1,176,715 → 1,061,822 |    1,176,715 → 1,061,822 |
| 12   | Heatpump Heats & Cools       | closed  |             5,744 |        32 |     5,712 |  140 |            4,476 |        71 |     4,405 |  122 |                        0.77 |            6,081 → 4,782 |            6,049 → 4,711 |
| 13   | No Cooling                   | venting |            88,528 |     1,060 |    87,468 |  150 |           26,039 |     1,529 |    24,510 |  119 |                        0.28 |          88,528 → 26,039 |          87,468 → 24,510 |
| 14   | Heatpump Heats & Cools       | closed  |            98,597 |       977 |    97,620 |  216 |           84,763 |     1,397 |    83,365 |  210 |                        0.85 |          98,597 → 84,763 |          97,620 → 83,365 |

- Mitigated sensible cooling, hourly ÷ monthly: 0.79 to 1.25 on ten of 14 Targets. The four outside are 02 and 09
  (258 and 529 kWh a year, under 1 kWh/m²: the monthly balance's utilisation leaves a small need in every month, the
  hourly year none outside June to September) and 03 and 13 (No Cooling: their windows vent by ruling 1). The
  References read 0.24 to 1.14.
- `recovered` is larger in the hourly year on most cases (case 01: 4,648 against 1,050 kWh). The likely cause, not
  traced hour by hour: the cooling is all convective and the thermostat holds the operative temperature, so the
  cooled air stands under the set point, and a hot hour's unrecovered flow meets cooler air than the set point the
  monthly balance measures it against.
- The latent load moves with f_C only (case 11: 631,632 → 526,356 kWh, 98 cooling days against 130).
- The cooling year's three runs take 28 to 215 ms a model in the page (WebKit).

### 6.2 T2's gate: why cases 01, 02, 09, 10 and 12 read 1.4 to 5.3 times the monthly cooling

Measured in T2 (`0f22824`, before ruling 4 and before T3's correction of the solver). One term: S10's seasonal
shading. Each of the five states a summer shading % (`h_73`–`h_78`) far above its winter % (`g_73`–`g_78`, all 0):

| Case | Summer % as filed (N, E, S, W) | Monthly, mitigated | Hourly as the engine runs |   May |  June | October | Hourly, the summer % all year | ÷ monthly |
| ---- | ------------------------------ | -----------------: | ------------------------: | ----: | ----: | ------: | ----------------------------: | --------: |
| 01   | 100, 100, 100, 90              |              5,678 |                    14,210 | 5,093 | 1,690 |     840 |                         6,886 |      1.21 |
| 02   | 100, –, 100, –                 |                550 |                     1,302 |   461 |    81 |     250 |                           258 |      0.47 |
| 09   | 100, 100, 100, 90              |              1,911 |                    10,171 | 4,315 |   263 |   2,431 |                           523 |      0.27 |
| 10   | 80, 80, 80, 80                 |              3,243 |                     5,968 | 1,719 |   644 |     463 |                         2,904 |      0.90 |
| 12   | 48, 65, 42, 34                 |              3,304 |                     4,761 |   871 |   670 |     362 |                         3,463 |      1.05 |

- The monthly cooling balance takes the summer % in every month (`CoolingISO52016.monthGains`, season "cooling").
  The hourly year takes it only on S03's cooling days (`m_19`, 120 on every case, centred on day 212: 2 June to 29
  September) and the winter % on every other day (`HourlyBalance.build`, the review of #259). So in May and October
  the hourly year's glass is unshaded: case 01 takes 13,687 kWh of sun through its glass in May and 1,181 in June,
  and needs three times the cooling in May that it needs in June.
- With the summer % held all year, the five read 0.27 to 1.21 of the monthly figure. The two lowest are the two
  smallest loads (258 and 523 kWh a year, under 1 kWh/m²).
- The other nine state equal or nearly equal percentages (13: 69 to 72 % against 70 to 71 %), and do not move.

**Put to Andy, and ruled** (ruling 4, §2): the summer % all year, the monthly cooling balance's own rule. The other
course, the engine as it then ran (the winter % outside the 120 days), was not taken. Later, not proposed: a shade
that is drawn when the room is warm (a control, its own input and ruling).

### 6.3 T4: the Targets' TEUI under Hourly, before and after the readers

`h_10`, kWh/m²·yr, `objective-5.000` → this branch, and S13's days of active cooling (`m_124`). Monthly and Static
do not move. T6 tabulates the bill ratios.

| Case           |   01 |   02 |   03 |    04 |   05 |   06 |   07 |    08 |    09 |  10 |    11 |   12 |   13 |    14 |
| -------------- | ---: | ---: | ---: | ----: | ---: | ---: | ---: | ----: | ----: | --: | ----: | ---: | ---: | ----: |
| `h_10` before  | 83.3 | 77.6 | same | 168.7 | 81.7 | 97.3 | 95.7 | 118.2 |  −6.0 | 1.8 | 521.7 | 56.2 | same | 140.7 |
| `h_10` after   | 83.1 | 77.2 | same | 169.8 | 82.4 | 97.2 | 93.3 | 120.2 | −10.2 | 1.3 | 517.6 | 57.1 | same | 138.7 |
| `m_124` before |  159 |  133 |    0 |   185 |  194 |  255 |  189 |   213 |   141 | 176 |   130 |  231 |    0 |   221 |
| `m_124` after  |  140 |   83 |    0 |   199 |  206 |  264 |  175 |   215 |    69 | 153 |    98 |  226 |    0 |   213 |

Cases 03 and 13 state No Cooling: no cooling electricity, so their TEUI stands.

### 6.4 T5: what Hourly reads of the cooling inputs

`engine-reads.cjs` on this branch (the T5 row of §5), cases 01, 03, 11 and 14, each under Monthly and Hourly. Hourly
reads what it read before V9, with three differences, each traced to its cause:

- **S03 capacitance (`h_21`, `i_21`): unread under Hourly on all four cases**, read under Monthly (case 01 `d_129`
  +2,378 kWh at Static or 0 %; case 11 +61,424; case 14 +53,336). The hourly balance has no such term: the credit is
  `CoolingISO52016.groundCoolingOf`, on the monthly balance's ground rows, and `HourlyBalance` carries the ground by
  its own node. Under Hourly it can still change how the cooling is split among S11's rows (ruling 3 scales the
  monthly rows), never their sum. Until V9 Hourly read it through the monthly cooling (O4-CROSSROADS §3, §6.4). Ruled
  and built (ruling 5, T5b): greyed under Hourly, and the split taken at the whole credit. Every case file holds
  Capacitance at 50 %, the whole credit, so no case study's figure moves.
- **S13 Summer Boost (`l_119`): unread on case 03 under Hourly**, at every setting from 1.10 to 1.80. Case 03 states
  No Cooling, so its cooling year vents (ruling 1, `d_80b` On): the open windows already hold the room at the
  Cooling Setpoint in every hour the outdoor air is cooler, and nothing is left for the boost. Cases 01, 11 and 14,
  which have cooling systems, read it. Not a grey: with Venting Off the same model reads it.
- **S10 Venting (`d_80b`) and S03's cooling days (`m_19`) move `d_129` on a model with a cooling system** (case 01:
  Venting Off +136 kWh; 180 days −2,124 kWh). The cooling year itself does not move: read on the page, case 01's
  sensible need is 11,752.85 kWh at Venting On, at Off and at 180 days, its recovered 4,647.88 kWh at all three.
  What moves is the latent, 55,692 → 55,828 kWh (Venting Off) and → 53,568 kWh (180 days), through f_C: both inputs
  move the heating year's months, and f_C is the cooling's share of each month (ruling 4). The monthly year has the
  same path from its heating balance.

`m_19` is read under Hourly on case 01 alone, as before V9 (its rows' summer and winter % differ), and now by the
heating year only. `d_80b`, `l_23`, `d_42b` and `d_113b` are read under Hourly and greyed under Monthly, as before.

### 6.5 T6: before and after

Every case study's Target under the Hourly engine: before = the release tag `objective-5.000` (its cooling under
Hourly the monthly balance), after = this branch at T5b (`20b3dfc`), both served and read in the page. `k_10` is
S01's Actual TEUI from the bills, `h_10` the Target's, kWh/m²·yr; `d_129` the cooling need with no mitigation,
`m_129` the mitigated need, `d_117` the cooling's electricity, kWh/yr.

| Case | `k_10` bills | `h_10` before | after | `h_10` ÷ `k_10` before | after | `d_129` before |   after | `m_129` before |   after | `d_117` before |   after |
| ---- | -----------: | ------------: | ----: | ---------------------: | ----: | -------------: | ------: | -------------: | ------: | -------------: | ------: |
| 01   |         93.1 |          83.3 |  83.1 |                  0.895 | 0.893 |         64,274 |  67,445 |         63,224 |  62,797 |         23,737 |  23,577 |
| 02   |        103.5 |          77.6 |  77.2 |                  0.750 | 0.746 |          1,109 |     737 |          1,089 |     713 |            330 |     216 |
| 03   |         56.3 |          44.9 |  44.9 |                  0.798 | 0.798 |         16,232 |   4,189 |         16,184 |   4,090 |              0 |       0 |
| 04   |        184.6 |         168.7 | 169.8 |                  0.914 | 0.920 |         36,586 |  40,833 |         34,569 |  37,727 |         10,475 |  11,432 |
| 05   |         79.6 |          81.7 |  82.4 |                  1.026 | 1.035 |        179,077 | 193,037 |        173,262 | 185,544 |         52,504 |  56,225 |
| 06   |        104.7 |          97.3 |  97.2 |                  0.929 | 0.928 |         93,178 |  92,571 |         90,959 |  89,619 |         27,563 |  27,157 |
| 07   |        105.1 |          95.7 |  93.3 |                  0.911 | 0.888 |        114,768 | 100,080 |        112,975 |  97,872 |         58,512 |  50,690 |
| 08   |        122.2 |         118.2 | 120.2 |                  0.967 | 0.984 |        155,931 | 167,715 |        152,288 | 162,380 |        140,890 | 150,227 |
| 09   |          0 ¹ |            -6 | -10.2 |                      — |     — |         20,300 |  14,464 |         20,241 |  14,347 |          7,600 |   5,386 |
| 10   |       14.8 ¹ |           1.8 |   1.3 |                      — |     — |          4,292 |   3,901 |          4,241 |   3,838 |          2,196 |   1,988 |
| 11   |        518.5 |         521.7 | 517.6 |                  1.006 | 0.998 |        886,631 | 768,270 |        885,670 | 765,333 |        331,711 | 286,642 |
| 12   |         57.8 |          56.2 |  57.1 |                  0.972 | 0.988 |          3,773 |   4,001 |          3,726 |   3,941 |          2,197 |   2,323 |
| 13   |            — |         189.7 | 189.7 |                      — |     — |         55,864 |  21,463 |         54,738 |  19,923 |              0 |       0 |
| 14   |            — |         140.7 | 138.7 |                      — |     — |        100,010 |  86,752 |         99,034 |  85,351 |         54,606 |  47,062 |

¹ Cases 09 and 10 net out their renewables, so their TEUI has no bill ratio; cases 13 and 14 hold no bills.

- **The bill ratios move by 0.023 at most** (case 07, 0.911 → 0.888). Of the ten cases with a ratio, four move
  toward 1 (04, 08 and 12 from below; 11 from 1.006 to 0.998, the one that changes side), five move away (01, 02
  and 06 by 0.004 or less, 05 from 1.026 to 1.035, 07) and 03 stands.
- **Heating does not move**: `d_127`, the Reference's TEUI (`e_10`) and the bills (`k_10`) are the same on every
  case, before and after. Under Monthly no field of the page differs from the tag's, on any case, either model
  (`cooling-readers.cjs --main`, 0 of 2,232 fields); under Hourly 0 of the 34 heating figures watched differ, and
  107 field ids move on at least one case, the cooling's and what follows from it.
- **Cases 03 and 13 state No Cooling**: their cooling year now vents (ruling 1), so the need that stands falls
  (16,232 → 4,189 and 55,864 → 21,463 kWh) and no electricity follows; their TEUI stands.
- **F280's 45 cases are identical** to the formal run of the tag (private, `QO_run_2026-12-17`): every loss and gain
  and their terms, 1,305 figures in the results table and 35,128 values in the full record, 0 differ (run at T5b
  without the Annex J fixture, so the Annex J comparison columns are the formal run's alone).
- **140's hourly cooling is identical**: the 17 Class II cooling cases through `hourly-phase3.cjs --cooling` (the
  private kit), 3,682 figures, 0 differ from the tag's run. The harness runs the engine's year directly, with
  heating off and no venting, so V9 does not move the 140 results.
- **On the final tree**: `parity.cjs` ALL MATCH (Static); `hourly-cooling.cjs`, `hourly-balance.cjs`,
  `hourly-cooling-page.cjs` (30) and `version.cjs` ALL PASS; `iso52016-hourly.cjs` ALL MATCH.

How each was run, for the next change to the cooling: the tag served from a worktree
(`git worktree add <scratch>/main-tree objective-5.000`, a copy of this tree's `data/` in it, then
`python3 schema/scripts/nocache-serve.py <port>`); `node test/witness/cooling-readers.cjs --main <its page>`;
`node test/witness/f280-run.cjs "<private>/F280_case_inputs" <out dir outside the repo>`;
`node test/witness/hourly-phase3.cjs --cases <kit>/cases-1217 --cooling --json <out, outside the repo>`.

### 6.6 Completion: the merge and the live smoke (2026-12-17)

- **Merged**: PR #322 → `main` `e8cdb4c`. Pages deployed first time (run 50117856092).
- **Live smoke**, a fresh WebKit context on the deployed page, case 01 opened from the live site's own CSV and each
  engine chosen from the Engine menu; 0 page errors, 0 failed requests:

  | Engine  | `h_10` | `d_129` | Notes                                                                                    |
  | ------- | -----: | ------: | ---------------------------------------------------------------------------------------- |
  | Static  |   94.7 |  64,587 |                                                                                          |
  | Monthly |   83.1 |  64,274 |                                                                                          |
  | Hourly  |   83.1 |  67,445 | sensible 11,753 + latent 55,692, windows closed (ruling 1); `d_127` 43,734; `d_80b` live |

  Under Hourly `h_21` and `i_21` are greyed with the reason on the cell (ruling 5), and the Engine menu's Hourly
  title and the new Venting tooltip are served. The Hourly figures are §6.1's and §6.5's for case 01.

- **All seven tranches and T5b are ticked in §5**, each with its checks. The proofs of §6.5 stand at the merge: the
  bill ratios, F280's 45 cases and 140's hourly cooling identical to the tag's, `parity.cjs` ALL MATCH.
- **For ABCD's port** (ABCD-O5 §6): V9 is W1's first half. The pin is a later minor build (5.00x), cut after the
  Sankey arc (W2) and the recorder (W3) merge; `objective-5.000` is before V9.

## 7. Open, and later

- Hour-by-hour latent (the coil's moisture removal from the hourly humidity): later, its own ruling.
- A peak cooling load and an overheating readout (`hoursAboveLimit`) on the page: the node keeps them; no row yet.
- **The Sankey arc, its own branch after V9** (Andy 2026-12-17: _"Yes, Sankey arc as its own branch after V9"_). Under
  Monthly and Hourly S16 draws the engine's TED (`d_127`) against Static's loss rows (`i_85`–`i_103`, `m_121`,
  `d_131`) and gain rows (`i_64`, `i_70`, `i_73`–`i_78`, `e_80`), so the diagram does not close (case 03, Hourly:
  out − in 1,675 kWh; under Monthly `i_82` reads −2,589). Ruled: under an ISO engine the heating rows are scaled to
  the engine's own losses and gains, and the unusable gains are the engine's gains less its usable gains, as ruling 3
  does for cooling. Not part of this PR. **Started 2026-12-17**: `docs/workplans/O5-SANKEY-ENGINES.md`, branch
  `O5-SANKEY-engines`, PR #323. Andy confirmed there that the figures live in the rows' cells and the Sankey only
  reads them (_"Yes, heating rows follow the engine"_); its T1, the Sankeys' links as one table, is built.
- Venting as a limited flow in place of the ideal one: not asked; ruling 1 removes it from cooled buildings.

## Revision history

| Date       | Commit    | Change                                                 |
| ---------- | --------- | ------------------------------------------------------ |
| 2026-12-17 | —         | Written from the measurement and Andy's rulings; T0    |
| 2026-12-17 | —         | T2: the cooling year in the engine; §6.1, §6.2         |
| 2026-12-17 | —         | T3: ruling 4; the node; the solver's correction        |
| 2026-12-17 | —         | T4: the readers; §6.3                                  |
| 2026-12-17 | —         | T5: the page's words; the reads run, §6.4; T6's how    |
| 2026-12-17 | —         | T5b: ruling 5, the capacitance grey                    |
| 2026-12-17 | —         | T6: the proofs, §6.5; the records                      |
| 2026-12-17 | `e8cdb4c` | Merged (#322) and live; §6.6, the record of completion |
