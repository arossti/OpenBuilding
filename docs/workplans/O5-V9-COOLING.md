# O5-V9 — Hourly cooling on the page, under the Hourly engine

> **Workplan + cold-start handoff.** Read section 0 first if you are joining fresh. V9 is the ruling left open in
> O4-VENTING (§7) and O4-CROSSROADS (§6.5, Phase 5): the Hourly engine computes heating hour by hour, and its cooling
> is still the monthly ISO 52016-1 balance. This plan moves the Hourly engine's cooling to its own hourly year.
> **One branch, one PR, built as the tranches of §5, each a commit with its checks.**

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (session 2: T1 and T2 built; one question open before T3)

- **Branch / PR**: `O5-V9-hourly-cooling`, draft PR #322. `main` is the release tag `objective-5.000` (`89a9c18`).
- **Ruled** (Andy, 2026-12-17; §2). **Measured** on the 14 case studies (§3). **T1 and T2 done**: the engine has the
  cooling year (`HourlyBalance.coolingYear`), and nothing on the page reads it yet, so no page figure has moved.
- **T2's gate is answered** (§6.1): cases 01, 02, 09, 10 and 12 read 1.4 to 5.3 times the monthly cooling because of
  one term, S10's seasonal shading. **One question is open with Andy before T3** (§6.2): which shading the cooling
  year takes outside S03's cooling days. T3 builds either answer; the answer changes those five cases' figures.
- **Next**: Andy's answer to §6.2, then tranche T3 (§5).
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
- **`coolingDays`** (`m_124`): Σ days × f_C by month, f_C = cooling ÷ (cooling + heating) of the `both` run's
  months: the monthly year's definition on the hourly year's months.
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

| #   | Tranche                                                                                                                                                                                                                                                                                                                                                                                                                                | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Done |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T0  | This workplan                                                                                                                                                                                                                                                                                                                                                                                                                          | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ✅   |
| T1  | **Engine: the bypass.** `HourlyBalance.build` carries each hour's ventilation conductance with no recovery (`H_ve_bypass`); `HourlyISO52016.runIdeal` takes `bypass`: in an hour that qualifies the extra conductance takes heat from the air node, capped at the whole flow's and at what brings the room to the set point. No second factorisation. Off by default. (The summer boost moved to T2: it needs the station's humidity.) | `hourly-balance.cjs` ALL PASS with check 20: the year unchanged with the option off; bypass only with the outdoor air below the set point; never under the set point; at its cap (1,531 hours of the stand-in house's year) the temperatures of the hour solved with no recovery, to 4e-14 K; energy closes every hour (9e-11 W); cooling 2,708 → 2,258 kWh, heating unmoved. `iso52016-hourly.cjs` ALL MATCH.                                                                                                                                                                                                                                                                                                                              | ✅   |
| T2  | **Engine: the cooling year.** `HourlyBalance.coolingYear(b, station, solar, opts)`: the three runs of §4 (with the summer boost, `runIdeal`'s `boost`, and the `none` run's `recovery: false`), f_C, cooling days. A scratch run of the 14 case studies (§6.1); cases 01, 02, 09, 10 and 12 explained (which term) before going on.                                                                                                    | New `hourly-cooling.cjs` (engine level) ALL PASS, 28 checks: the three runs are `year()`'s; recovery off only with the outdoor air at or above the set point, the hour solved on the whole flow (5e-14 K); the boost only in cooler and drier hours, never under the set point, at its cap the hour solved on both flows (3e-14 K); energy closes every hour (1e-10 W); a boost of 1 runs no third year; heating as the vented heating year's (0.11 %); six refusals by name. `hourly-balance.cjs` ALL PASS, `iso52016-hourly.cjs` ALL MATCH, `parity.cjs` ALL MATCH (Static). 140's hourly cooling (`hourly-phase3.cjs --cooling`, private kit, `out-v9-t2`): 3,953 figures, 0 differ from `out-objective-5.000`. The 14-case table: §6.1. | ✅   |
| T3  | **Node: `cooling.hourly`.** Venting by ruling 1, latent, rows by ruling 3, refusals named, cache.                                                                                                                                                                                                                                                                                                                                      | `hourly-cooling.cjs` in the page: the node equals an independent `coolingYear` on the same building; `null` under Static and Monthly; Reference and Target each their own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |      |
| T4  | **Readers.** `coolingYear(inputs)` at the fourteen sites of §1.                                                                                                                                                                                                                                                                                                                                                                        | `parity.cjs` ALL MATCH (Static); every case study under Monthly: 0 figures differ from main; under Hourly: rows sum to `d_129`, `m_129` = `d_129` − `h_124` − `d_123`; heating figures 0 differ.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |      |
| T5  | **Page words.** The Engine menu's Hourly title, S10 `d_80b`'s tooltip (what it applies to since ruling 1), S13's cooling notes; `engine-reads.cjs` on the cooling inputs under Hourly; the entry script's `?v=`.                                                                                                                                                                                                                       | `engine-menu.cjs`, `venting-input.cjs`, `engine-reads.cjs`, `csv-round-trip.cjs`, `thermostat.cjs`, `heat-delivery.cjs`, `partitions.cjs` ALL PASS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |      |
| T6  | **Proofs and records.** Bill ratios (`h_10` ÷ `k_10`) and cooling energy, every case study under Hourly, before and after; F280's 45 cases against `QO_run_2026-12-17` (private); O4-CROSSROADS §3 and §6.5, O4-VENTING V9, schema.md where it names cooling.                                                                                                                                                                          | The before / after table in §6 here; F280 identical; then "❓ Merge" to Andy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |      |

## 6. Results

### 6.1 T2: the cooling year on the 14 case studies (2026-12-17)

Each case study's Target, `HourlyBalance.coolingYear` on the building the page builds, the model's own thermostat,
heat delivery and partitions; windows by ruling 1. Sensible kWh/yr; every case states a summer boost of 1, so free
cooling is 0 in both methods. Scratch run, nothing wired: the page still shows the monthly columns.

| Case | Cooling system (S13 `d_116`) | Windows | Monthly: sensible | recovered | mitigated | days | Hourly: sensible | recovered | mitigated | days | Hourly ÷ monthly, mitigated |
| ---- | ---------------------------- | ------- | ----------------: | --------: | --------: | ---: | ---------------: | --------: | --------: | ---: | --------------------------: |
| 01   | Heatpump Heats & Cools       | closed  |             6,728 |     1,050 |     5,678 |  159 |           16,419 |     2,209 |    14,210 |  168 |                        2.50 |
| 02   | Separate Cooling             | closed  |               570 |        21 |       550 |  133 |            1,325 |        23 |     1,302 |  159 |                        2.37 |
| 03   | No Cooling                   | venting |            15,243 |        47 |    15,196 |  327 |            3,516 |        −5 |     3,521 |  153 |                        0.23 |
| 04   | Separate Cooling             | closed  |            12,150 |     2,018 |    10,133 |  185 |           13,129 |     1,457 |    11,671 |  198 |                        1.15 |
| 05   | Separate Cooling             | closed  |            93,700 |     5,815 |    87,885 |  194 |           98,366 |     4,249 |    94,117 |  205 |                        1.07 |
| 06   | Separate Cooling             | closed  |            42,456 |     2,219 |    40,236 |  255 |           36,499 |     1,097 |    35,402 |  263 |                        0.88 |
| 07   | Heatpump Heats & Cools       | closed  |            69,518 |     1,793 |    67,725 |  189 |           52,592 |       757 |    51,835 |  174 |                        0.77 |
| 08   | Heatpump Heats & Cools       | closed  |            92,662 |     3,643 |    89,019 |  213 |           95,714 |     1,995 |    93,718 |  215 |                        1.05 |
| 09   | Heatpump Heats & Cools       | closed  |             1,970 |        59 |     1,911 |  141 |           10,218 |        47 |    10,171 |  162 |                        5.32 |
| 10   | Heatpump Heats & Cools       | closed  |             3,294 |        52 |     3,243 |  176 |            6,014 |        46 |     5,968 |  216 |                        1.84 |
| 11   | Separate Cooling             | closed  |           254,999 |       961 |   254,037 |  130 |          238,911 |       461 |   238,450 |   98 |                        0.94 |
| 12   | Heatpump Heats & Cools       | closed  |             3,350 |        47 |     3,304 |  231 |            4,781 |        20 |     4,761 |  254 |                        1.44 |
| 13   | No Cooling                   | venting |            55,864 |     1,127 |    54,738 |  138 |           20,653 |       717 |    19,936 |  116 |                        0.36 |
| 14   | Heatpump Heats & Cools       | closed  |           100,010 |       976 |    99,034 |  221 |           82,874 |       441 |    82,432 |  213 |                        0.83 |

- The cooling year's heating is the heating year's (`heating.hourly`) within 0.03 % on every case. The three runs
  take 28 to 215 ms a model in the page (WebKit).
- Cases 03 and 13 state No Cooling, so their windows vent (ruling 1) and the need that remains is 23 % and 36 % of
  the monthly figure: 13,045 and 27,069 kWh leave by the windows.
- Case 03's `recovered` is −5 kWh. Ruling 2 bypasses the recovery with the outdoor air below `h_24`; in an hour with
  the outdoor air at or above `h_24` and still cooler than the room, the recovery keeps heat in. The monthly year
  cannot show that (its recovery acts on outdoor degrees above the set point). T3 reports the figure as computed.

**The gate: why cases 01, 02, 09, 10 and 12 read 1.4 to 5.3 times the monthly cooling.** One term: S10's seasonal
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

### 6.2 Open with Andy before T3: the cooling year's shading

Which % a glazing row with no shading geometry takes in the cooling year, outside S03's cooling days:

- **A. The summer %, all year** (recommended): the monthly cooling balance's own rule, as ruling 2 took its rule
  for the recovery. Ruling 3 scales the monthly balance's rows, and those rows are computed with the summer % all
  year: under B, case 01's glazing rows would read near 0 while the total they are scaled to is mostly May's and
  October's sun through that glass. The heating figures are untouched (they are the heating year's); f_C then takes
  its heating from the heating year's months, as the monthly year takes its from the heating balance.
- **B. As the engine runs today**: the winter % outside the 120 days. One year, one sun for heating and cooling;
  the five cases above then show 1.4 to 5.3 times today's cooling, with more in May than in June.

Later, not proposed now: a shade that is drawn when the room is warm (a control, its own input and ruling).

### 6.3 T6: before and after

_(T6's before / after table goes here.)_

## 7. Open, and later

- Hour-by-hour latent (the coil's moisture removal from the hourly humidity): later, its own ruling.
- A peak cooling load and an overheating readout (`hoursAboveLimit`) on the page: the node keeps them; no row yet.
- **The Sankey arc, its own branch after V9** (Andy 2026-12-17: _"Yes, Sankey arc as its own branch after V9"_). Under
  Monthly and Hourly S16 draws the engine's TED (`d_127`) against Static's loss rows (`i_85`–`i_103`, `m_121`,
  `d_131`) and gain rows (`i_64`, `i_70`, `i_73`–`i_78`, `e_80`), so the diagram does not close (case 03, Hourly:
  out − in 1,675 kWh; under Monthly `i_82` reads −2,589). Ruled: under an ISO engine the heating rows are scaled to
  the engine's own losses and gains, and the unusable gains are the engine's gains less its usable gains, as ruling 3
  does for cooling. Not part of this PR.
- Venting as a limited flow in place of the ideal one: not asked; ruling 1 removes it from cooled buildings.

## Revision history

| Date       | Commit | Change                                              |
| ---------- | ------ | --------------------------------------------------- |
| 2026-12-17 | —      | Written from the measurement and Andy's rulings; T0 |
| 2026-12-17 | —      | T2: the cooling year in the engine; §6.1, §6.2      |
