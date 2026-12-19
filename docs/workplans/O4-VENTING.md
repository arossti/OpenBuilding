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

> **⚠️ Correction, 2026-12-11:** V11's pairing "PHPP files = cases 03 and 12" holds for 03 only. The second file,
> `2020.03.06_KA_PHPP (RDH+EB).xlsx`, is a different house in Tay Valley; case 12 is the Aberdeen House (Vankleek
> Hill, near Hawkesbury). Phase 3c needs Aberdeen's own PHPP (not on disk; Andy is asking the architect). See O4-140 §0.

> **Superseded as the cold start (2026-12-15):** start at [`O4-CROSSROADS.md`](O4-CROSSROADS.md) §0. The hourly
> engine is now the Hourly engine there; this workplan keeps the hourly method's design (V1–V14).

### ▶ START HERE (2026-12-14 close; main `bcb9201`): the integration plan, items 1–3 merged, item 4 in review

The plan is the last comment on andy-rnd #32 ("For the next O4 session: integrating the harness's methods into O4");
the CURRENT STATE digest at the top of that issue is Kieran's one place and is kept current with every merge. Each PR
below merged after Andy's own `/code-review` and the fixes it asked for; each review's dispositions are a comment on
its PR.

| Item | PR        | What is on main                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | #254      | S10 `d_80` "ISO 52016-1 Hourly" (below, "Phase 5, step 1"), as changed by its review: one build runs the year, the no-gains twin and the envelope year (`HourlyBalance.yearSet`), the last eight results cached per model and inputs; `g_80` = usable ÷ gains over the months the year heats, at most 1 (`utilisationCarried` the excess); `i_80` = the balance's own usable gains under both ISO methods (no longer `e_80` × `g_80`); a missing hourly result reads Unavailable, never 0. Under the hourly method S10's shading slider, S11 `d_97` and S13 `d_118` write on release, not on every step of a drag. No Run button: O4's own recalculation costs 400–450 ms an edit under NRC; the hourly adds about 20 ms on a house, 250 ms on case 13 |
| 2    | #255      | S05 `d_42`, a stated C_m (kJ/m²K of floor) under "Modelled Value". One check, `CoolingISO52016.statedMass`: above C_int's 10 and at most 1000 (a figure in J/m²K is refused, naming the unit); `cmOf` refuses "Modelled Value" with no stated mass. A year the ISO balance cannot run (a stated mass, or a window's own shade) is "Unavailable" whole (`CoolingNodes` `refuseYear`), so every reader of `cooling.iso52016`, the cooling rows included, says Unavailable. Witness `test/witness/stated-mass.cjs [--page]`                                                                                                                                                                                                                               |
| 3a   | #257      | Hourly: the radiant share of the sun through the glass on the opaque and ground elements by area, none on a pane                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 3a′  | #258      | `CoolingISO52016.SOL_OUT` 0.02, the one value for both balances: the share of the GLASS's sun that leaves by the glass again, taken off in `solarFactor(g, b, fw, out)` (never a door's, never a frame's), monthly through `b.solOut` (ISO path only, as F_W), hourly per row (`phi_sol_out` → `months.solarOut`, reported). HourlyISO52016's zone `f_sol_out` is retired                                                                                                                                                                                                                                                                                                                                                                              |
| 3b   | #256      | S11 "Ceiling under vented attic" (`atticCeiling`, tilt `attic`): a roof in every sum and in F280, no sun and no sky on the ISO paths. The dropdown shows `Openings.kindOf` (the type chosen); `typeOf` is the summed type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4    | #259 OPEN | The glass by the sun's angle from the Opening Builder product (EnergyPlus simple glazing, `WindowAngle.js`), monthly and hourly; fixed for #258's sun-out. Waiting for Andy's `/code-review 259`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 5    | —         | Not started: the thermostat, operative or air, decided on the bill cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

**Next, in order:** (1) `/code-review 259` (Andy) → fix every finding → merge; with it, update O4-140 §0's "Window
solar" row (the angle replaces the flat F_W for a product's glass). (2) Item 5 on the bills: `node
test/witness/hourly-phase3.cjs --jobs 4 --json <file outside the repo>`, the h_10 ÷ k_10 table before and after. (3)
The 140 test climates as their own public PR (`src/core/ClimateTestSites.js` and `climate/stations/a140-*`, only the
two 140 sites, processed files only, never ASHRAE's weather files or the standard's content; 666 is O4's own
Unavailable sentinel). (4) Not started: the cooling and heating set points in `CoolingNodes` still default quietly
(`parseNum(…, 22)`, `parseNum(…, 24)`): refuse by name instead.

**On main since 2026-12-15** (item 3 above, O4-140 Q13 superseded): `src/core/ClimateTestSites.js`,
`climate/stations/a140-*`, and the `objectivepro.html` line that loads the first. Their future degree days are `null`.

**Gates** for any change to `src/`: `parity.cjs` ALL MATCH; the node witnesses (`hourly-balance`, `frame-term`,
`window-shading`, `window-angle` on #259, `stated-mass`, `garage-facing`, `solar-iso52010`, and `iso52016-hourly.cjs`
on the EPB oracle) all pass; the F280 run with 0 differences on the loss and gain columns; the bill table for any
calculation change. Page checks run in WebKit (Playwright from this repo's `node_modules`).

**The 140 kit on the merged state** (monthly ISO; counts only, the figures private): #258 brought cooling to 5 in
range, 12 within ±4, none above (from 4 / 12 / 1), and moved every heating case slightly away from the mean, one of
the 21 just outside its range, within ±4 (Andy accepted it for the cooling, 2026-12-14). #259 measured on the same
base: cooling 10 / 6 / 1 (11 of 17 closer to the mean), heating unchanged at 20 in range, 15 of 21 closer.

**Andy's rulings this session (2026-12-14):** _"the O4 engine should use the graph"_ and _"Excel should just import
building values, not have anything to do with how O4 calculates a model"_ (the Excel import skips the graph's reset;
noted, not acted on). The angle stays on both paths, never off to suit 140. The cooling's "err high" hedge belongs
to the future-weather scenario.

### Phase 5, step 1: "ISO 52016-1 Hourly" in S10's d_80 (2026-12-14, branch `O4-hourly-on-the-page`)

> As first built (#254, before its review). Its review changed `i_80`, `g_80`'s span and cap, and the runs per edit:
> see START HERE above. The table's figures predate #257 and #258.

Andy 2026-12-14: _"yes, start with the hourly method on the page"_; the integration plan is the last comment on
andy-rnd #32. **Built:** `objectivepro.html` loads `HourlyISO52016.js` and `HourlyBalance.js`; S10's `d_80` offers
**"ISO 52016-1 Hourly"** beside "ISO 52016-1"; NRC stays the default (the best on the bills). Under it:

- `heating.hourly` (CoolingNodes) runs `HourlyBalance.year` on the monthly node's own building (`cooling.iso52016`'s
  `b`, not enumerable) and the station's sun (`ClimateStation.requestSolar` → `SolarISO52010.totals`): operative
  control (V14), heated to S03 `h_23`, vented to `h_24` (V4, V5); `tedEnvelope` with no ventilation (`d_128`).
  Only computed under this method; null while the station or its sun loads; "Unavailable" with the cause named.
- TED (`d_127`, `m_128`, `d_128`, `d_135`) reads it as it reads the monthly need (EnergyNodes `isoHeating`).
- **nGains under the hourly method** (Andy's question, 2026-12-14: _"when hourly is selected in S10, then does nGains
  become subservient to it?"_): yes. The hourly balance has no utilisation factor; `g_80` shows the hourly year's
  effective utilisation (a twin year with no internal gains and no glass; usable = its extra heat over the months
  needing heat) and `i_80` = `e_80` × `g_80` is shown, not subtracted, as under "ISO 52016-1".
- The window inputs of the ISO path (F_w, a window's own shade, the product's glass and frame, S11's slider
  readouts) apply under both ISO methods.
- **Cooling stays the monthly ISO 52016-1 balance** (V9; Andy 2026-12-13: "leave monthly cooling as is until Kieran
  answers"). The hourly cooling into S13 waited for that ruling. **Ruled yes 2026-12-17 and built** (PR #322): under
  the Hourly engine the cooling is the hourly year's, O5-V9-COOLING.md; Static and Monthly keep the monthly balance.
- V7's Venting input: built 2026-12-14 (S10 G.3.1 `d_80b`, On | Off, default On, greyed off the hourly method,
  Target and Reference independent, in the CSV; `test/witness/venting-input.cjs`). Not built: the TED hover naming the
  method.

**Measured** (the 13 case studies, Target, in the page; the hourly TED equals an independent `HourlyBalance.year` on
the same building to the kWh in every case; a year runs in 16–33 ms, 111 ms on 13): bill ratios (`h_10` ÷ `k_10`)

| Case | d_80 in the file | TED: file / ISO monthly / hourly (kWh) | g_80 hourly | h_10 ÷ k_10: file / ISO monthly / hourly |
| ---- | ---------------- | -------------------------------------- | ----------- | ---------------------------------------- |
| 01   | NRC 60%          | 97,557 / 38,554 / 39,173               | 0.80        | 0.99 / 0.87 / 0.87                       |
| 02   | NRC 60%          | 13,085 / 5,485 / 5,528                 | 0.87        | 1.00 / 0.75 / 0.75                       |
| 03   | PH Method        | 2,297 / 343 / 498                      | 0.59        | 1.01 / 0.78 / 0.80                       |
| 04   | NRC 50%          | 17,958 / 10,295 / 10,305               | 0.92        | 0.94 / 0.91 / 0.91                       |
| 05   | PH Method        | 30,067 / 56,554 / 57,751               | 0.92        | 1.02 / 1.03 / 1.03                       |
| 06   | NRC 40%          | 44,139 / 7,302 / 1,644                 | 0.89        | 1.00 / 0.95 / 0.94                       |
| 07   | NRC 40%          | 143,173 / 72,165 / 64,113              | 0.85        | 1.01 / 0.93 / 0.92                       |
| 08   | NRC 60%          | 94,898 / 48,136 / 49,600               | 0.91        | 1.04 / 0.98 / 0.98                       |
| 09   | NRC 60%          | 44,985 / 25,316 / 27,592               | 0.66        | — (nets out renewables)                  |
| 10   | NRC 40%          | 20,776 / 6,201 / 6,109                 | 0.83        | — (nets out renewables)                  |
| 11   | PH Method        | 3,333,278 / 3,583,543 / 3,535,294      | 0.74        | 0.99 / 1.04 / 1.03                       |
| 12   | PH Method        | 2,739 / 1,545 / 1,405                  | 0.73        | 1.07 / 0.98 / 0.98                       |
| 13   | NRC 60%          | 282,413 / 260,927 / 287,917            | 0.87        | — (no bills)                             |

The hourly lands within 0.02 of the monthly ISO option on every bill ratio; the file's own methods stay nearest the
bills. **Gates:** parity ALL MATCH (no default moved); F280 0 differences on all 45 runs (loss and gain columns,
against `QO_run_2026-11-26` and `QO_check_2026-12-13-frame`); Reference independent (its `d_80` hourly, the
Target's NRC untouched); witnesses hourly-balance, solar-iso52010, window-shading, frame-term ALL PASS.

**Found on the way:** `hourly-phase3.cjs`'s utilisation twin zeroed `internalKWh` only, but `HourlyBalance` reads
the gains by S09's schedule or by month first, so its "no gains" year kept the internal gains: §4.8's and Phase 3b's
effective utilisations are the glass's share only. `heating.hourly` zeroes all three; the script is fixed alike.

### ▶ START HERE (handoff for session 7: Phase 3b, the 140 heating cases; Phase 3a measured, §4.8)

> **2026-12-11, Phase 3b MEASURED** (O4-140 §0, "Q23 measured across the case studies … Phase 3b"):
> `hourly-phase3.cjs --cases` runs the 21 Class II heating cases on the hourly balance, venting off: 13 in range, 6
> within ±4 MBtu, L200A high, P110A low (the monthly ISO option: 18 in, 3 within ±4). The heavy P-cases run 20–27 %
> below the monthly need (the hourly mass, V13, untested until now). The single panes: O4-140 Q25
> (ruled yes and built in `HourlyBalance.js`). Q26 ruled yes: S09 to the NBC's and NECB's schedules. Next: the
> heavy cases' mass.

**Phase 3a is done** (branch `O4-venting-phase3a`): `test/witness/hourly-phase3.cjs` runs the hourly balance in the
page on all 17 case-study files, with no change to `src/`, and the result is §4.8. **The finding, plainly:** venting
to S03's cooling set point (V5) raises the hourly TED by 0–4 % (06: 12 %, 03: +62 kWh), and the bill ratios do not
move from the monthly ISO option's (02: 0.74 → 0.73, 03: 0.77 → 0.75; today 1.00 and 1.01). Venting off, the hourly TED lands within −17 % to +11 % of the monthly ISO need where that need is sizeable, and far below it where it is small (03, 06, 12). The gap is the heating-season sun through the glass: the
station's hourly year gives 4–5× S10's heating gain (§4.8). Nothing was tuned to close it (principle 1).
**V15 ruled yes** (Andy, 2026-12-11): 3b and 3c as planned, the venting rule as ruled. **Then read O4-140 §0** ("PHPP's 140 report, and the Meadow House against PHPP"): PHPP's window reduction factors (frame, shading, dirt, angle; 0.43 on 03) account for the whole 2.35× between O4's sun through the glass and PHPP's; with them, 03's hourly TED goes from 84 to 1,371 kWh (PHPP 2,082). O4-140 ❓ Q22 asks to measure the same on case 12 (3c) and 03 with PHPP's internal gains. `hourly-phase3.cjs --glass "South=…,West=…"` runs that sensitivity.

**Session 7 = 3b** (the recipe of session 6's step 8, below): the 21 Class II heating cases from the private kit
(`~/Documents/OpenBuilding/ASHRAE140-private/`, `README.md`, `make-cases.cjs`), venting OFF, against the example ranges;
the figures stay in the kit's `out/`. `hourly-phase3.cjs` reads the case studies only: 3b adds a `--cases <dir>`
mode with ashrae140.cjs's import + site placing (`PLACE`, the A140 province; the held local `ClimateTestSites.js`
and `objectivepro.html` line must be in the working tree, and the a140 stations carry their `.sol`). Then **3c**:
PHPP's heating demand for 03 and 12 beside the hourly TED, at PHPP's own set points (Andy, 2026-12-11: the set points
follow S02's occupancy and the project's standard, and PHPP has its own; O4 holds 03 and 12 at 20 °C).

**Learned in 3a, for the script:** model ids are generated: find them by `state.getAllModels()` `modelType`
(`"target"`, `"reference"`), never by name. `SolarISO52010.js` is NOT in the page: add it with `addScriptTag` before
`HourlyISO52016.js` and `HourlyBalance.js`. Setting `d_80` by its select and `Calculator.calculateAll()` carries the
wrap's hourly TED through to `d_127` exactly (checked on every case), so `h_10` is the page's own, not an estimate.

### Session 6 recipe (2026-12-11, written before 3a; main `77b8d51`, #186 and #187 merged)

**Phase 2 is done and merged**: `HourlyISO52016.js` (witnessed ALL MATCH against the EPB workbook),
`runIdeal` (the fast run, ~30 ms a year), `HourlyBalance.js` (V13's mapping of `b`). No page loads them. Phase 3 is
**measurement only: no change to `src/`, no value may move.** The recipe, worked out before the handoff:

1. **The measuring script**, `test/witness/hourly-phase3.cjs` (public: it prints figures only for the case studies;
   the 140 run writes to the private kit's `out/`). Model it on `test/witness/ashrae140.cjs`, which already serves the
   page with Playwright, imports a case CSV (`FileHandler.processImportedCSV`), places a site, and reads nodes with
   `state.getValueForModel(id, key)`.
2. **Load the modules without editing the page**: `page.addScriptTag({ path })` for `src/core/HourlyISO52016.js` and
   `src/core/HourlyBalance.js` after load (`SolarISO52010.js` and `CoolingISO52016.js` are already in the page).
3. **Reach `b` without editing `src/`**: before the case loads, wrap `TEUI.CoolingISO52016.annual` in the page so the
   year it returns carries its first argument: `const f = ISO.annual; ISO.annual = (b, ...r) => Object.assign(f(b,
...r), { __b: b });`. Then `getValueForModel("target" | "reference", "cooling.iso52016").__b` is that model's `b`.
   Checked 2026-12-11: CoolingNodes reads `window.TEUI?.CoolingISO52016` inside `compute` (`CoolingNodes.js`
   ~261), so the wrap is seen. Do not edit `src/` for this.
4. **The station**: `TEUI.ClimateStation.get(id)` gives `{ meta, months, hourly }` once loaded (`climate.station`
   names the id); fetch `climate/stations/<id>.sol` in the page, `SolarISO52010.unpack` + `.hourly(meta, sol)`.
5. **Per model, per case**: `HourlyBalance.year(b, station, solar, { venting })` for venting off and on, and
   `{ venting: true, ventilation: false }` for d_128's twin. Record TED, vented, hours above the limit, and beside
   them today's `d_127` (NRC TED), `cooling.iso52016.heating.ted` (monthly ISO), `h_10`, `k_10`, S05 typology.
6. **The bill ratio under the hourly TED**: `h_10` cannot be recomputed without wiring. Compute it as today's `h_10`
   scaled by the energy that changes: (TED_hourly − d_127) through the heating system's efficiency onto TEUI, the
   way `heating.iso52016` flowed in tranche D (O4-140 §0 has the measuring tools `recon.cjs` / `sens.cjs`'s method).
   State the formula in the table's header. If it cannot be done faithfully in the page, report TED ratios instead
   and say why.
7. **Effective utilisation** (goal 4: NRC 40–60 % should come out for light frames, venting on): usable ÷ gains over
   the months with a need, as `heatingYear` defines it. Hourly: per month, losses = heat + gains used; a month's
   usable = (heat with no gains − heat). Cheapest faithful route: a second `year()` with `internalKWh = 0` and every
   glazing `A = 0` gives the no-gains heat per month. Say which definition was used.
8. **The cases**: the 16 case-study CSVs (the ones `parity.cjs` reads); skip 09 and 10 for bill ratios (their TEUI
   nets out renewables). Then the 21 Class II heating cases from the private kit (`ASHRAE140-private/README.md`,
   `make-cases.cjs`), venting OFF, against the example ranges (figures stay private). Then PHPP: read the heating
   demand from the two PHPP workbooks (cases 03 and 12, §0 below) and set it beside the hourly TED.
9. **The table for Andy** (the gate): per case, h_10 / k_10 before and after, TED (NRC, monthly ISO, hourly off,
   hourly on), vented, effective utilisation, typology; the 140 count in range; PHPP beside 03 and 12. Write it into
   §4.8 (new) with the run recipe; ask Andy to rule (V8: whether the hourly option is offered in `d_80`, and later the
   default).

**Expect** (stand-in house only, session 5): hourly with venting off ≈ the monthly ISO option; venting on +1 % TED.
If the case studies show the same, venting alone does not close the junction's bill gap: report it plainly as a
finding, with the term split, and do not tune anything to close it (principle 1).

**Context budget**: one tranche per session (Andy). Tranche 3a = the script and the case studies; 3b = the 140
cases; 3c = PHPP and the table.

### Session 5 (2026-12-11: the adapter and the fast run; branch `O4-venting-phase2-adapter`)

- **Session 4 merged** (#186): `HourlyISO52016.js`, witnessed ALL MATCH against the EPB workbook (§4.7). **V13 and
  V14 ruled yes.** **The method switch** (Andy, 2026-12-11): S10 `d_80` only, as V8 says, no switch in S02 (or
  S01); the TED value's hover names the method in use (built at surfacing, Phase 5).
- **The witness's oracle** (session 4): `tools/climate/iso52016_hourly_oracle.py <workbook> <out.json>` writes
  `~/Documents/OpenBuilding/climate-data/oracles/iso52016_hourly_athens.json` (openpyxl in a venv: `python3 -I`
  skips user site-packages). The workbook's stored results were computed with adaptive comfort ON (EN 16798-1, all
  year) though Method_input D106 now reads 0; the exporter rebuilds the set points every stored hour obeys
  (setting 1: 0 hours out; 2: 1,681; 0 fails at hour 59).
- **Built this session:**
  - `HourlyISO52016.runIdeal`: the fast run. The matrix is factorised once per (H_ve, Δt); the network is linear
    in the power, so each hour is one solve plus a fixed response. Heat to the set point, or vent to the limit
    (heat taken from the air, all convective: an open window exchanges air), or float. About 30 ms a year, against
    1 s step for step. The witness now also runs it against the step-for-step solver on the workbook's year,
    unlimited power, venting off and on: within 3e-11 W every hour (ALL MATCH).
  - `src/core/HourlyBalance.js`: V13's mapping, `b` → elements, zone and hours (the station's dry bulb, its `.sol`
    through `SolarISO52010.hourly`, December as warm-up). `year(b, station, solar, {venting, ventilation})` → TED,
    vented, months, hours above the limit. Refuses, naming the row, an element whose U leaves no resistance after
    its surface films. No page loads it.
  - `CoolingNodes`: the ground rows carry their type (slab or wall below grade, for h_ci 0.7 or 2.5); the
    monthly method ignores it. Parity ALL MATCH.
  - `node test/witness/hourly-balance.cjs [station]`: a stand-in house on Toronto's year. Energy closes every hour
    (1.5e-10 W); the steady state lies between U·A × the mean radiant and × the air temperature (holding the
    operative, not the air, puts the loss 1.5 % above U·A × the set point); venting off never vents, on never lowers
    TED; heavier never vents more (ALL PASS).
- **First signal (stand-in house, NOT a case study):** venting off, the hourly TED lands within 2–3 % of the monthly
  ISO option (Light 9,851 vs 10,041 kWh); venting ON raises it only ~1 % (9,981), because most vented heat is summer
  surplus no heating hour could use. If the case studies behave alike, venting alone does not close the junction's
  bill gap (0.73–0.77). Phase 3 measures them; read nothing into this house beyond the mechanism.
- **Known simplification:** the glass takes S10's winter shading all year (as the monthly heating balance does); it
  moves vented heat in summer, not TED. Season-split shading when Phase 3 asks.
- **NEXT = Phase 3:** run `HourlyBalance.year` in the page on every case study (venting on and off) and the 21 Class
  II heating cases (off): needs the page to load `HourlyISO52016.js`, `HourlyBalance.js` and the station's `.sol`
  (ClimateStation), and `b` reachable from the page (no value may move). Tabulate h_10 / k_10, TED, vented,
  effective utilisation by typology; PHPP beside 03 and 12 (V11). Andy rules on the table.

### ▶ Session 4 / earlier START HERE (handoff, 2026-12-11 end; main `a12dc03`)

- **Phase 1 is merged** (#183): every station has its hourly sun (`.sol`), `SolarISO52010.js` ports ISO 52010-1,
  `node test/witness/solar-iso52010.cjs` reads ALL MATCH. Nothing reads the files yet.
- **V11 ruled yes** (Andy): PHPP agreement is a third acceptance test. Andy named the files as 01's and 02's
  (_"Meadow folder is 01, 02 is the other one"_); their first pages (the Verification sheet) say they are **cases 03
  and 12**, confirmed by Andy (2026-12-11):
  - `TEUI 3.0/Case Study Buildings/Tandem Architecture/PHPP/Meadow Certified PHPP.xlsx` (and `.pdf`): the Meadow House,
    Hemmingford QC, Passive House Verification, climate CA0002c-Montréal → **03** Residence: PHI Classic
    (Hemmingford, PH Method).
  - `…/Tandem Architecture/PHPP/2020.03.06_KA_PHPP (RDH+EB).xlsx`: a house in Tay Valley ON
    (not case 12: see the correction above), PHI Low Energy Building Verification, climate CA0004b-Ottawa → **12** Residence: PHI Low Energy (PH Method).
  - Both in iCloud "2022 | Open Building". Next: tabulate each PHPP's heating demand beside O4's for its case.
- **Phase 2's reference, found at the end of the session.** No ISO 13790 text is on disk (searched by name; Andy
  remembered a "reference standards" folder, which holds no ISO). What is on disk, in iCloud
  `00 CERTIFICATIONS/ISO 52016-1 2023-10-04/`, is the EPB Center's `Demo_ISO_52016-1_v2.92_Soff_Ath_HECO_2023-10-04.xlsm`,
  the same workbook `CoolingISO52016.js` was built from. Besides the monthly sheets (`Calc_H_m`, `Calc_C_m`) it
  carries the **hourly** method (`Input_t`, `ClimDat_t`, `Output_t`, `Method_calculation`), a sheet `AdaptW`
  (not yet read: possibly adaptive window opening, which would bear on V4), and its README says BESTEST 600, 640,
  900 and 940 files are to follow.
- **V12 ruled yes** (Andy, 2026-12-11): Phase 2 follows ISO 52016-1's hourly method, with the EPB workbook's hourly
  output as its witness. ISO 13790 is not needed (Andy is asking about a copy; it would be background only).
- **⚠ V12 supersedes every mention of ISO 13790 / 5R1C below** (§2, §4.2, §5.1, §6, V2): read them as "ISO 52016-1's
  hourly method", one mass node unless the workbook shows it needs more (report that before building). The rest of
  §4.2 (the terms table, the venting steps, what mass does) stands.
- **Paths.** "iCloud" here is this folder:
  `~/Library/Mobile Documents/com~apple~CloudDocs/Documents/Documents - iMac Pro/[T] iCLOUD STUDIO/[T] Active Projects/2022 | Open Building/`
  - The CWEC EPWs and the NASA POWER cache: `~/Documents/OpenBuilding/climate-data/`.
  - The private 140 kit: `~/Documents/OpenBuilding/ASHRAE140-private/` (its README has the run recipe).
  - The local server for the witnesses: `python3 schema/scripts/nocache-serve.py 8831`.
- **Held local, never committed (O4-140 Q13; on main since 2026-12-15):** `climate/stations/a140-*` (now with `.sol`),
  `src/core/ClimateTestSites.js`, and the `objectivepro.html` line that loads it. Never `git add -A`; stage by path.
- **NEXT:** Phase 2, `HourlyBalance.js` in node: first read the workbook's hourly sheets (`Method_calculation`,
  `Input_t`, `Output_t`) and `AdaptW`, and write down the node structure before coding.

### Status as of 2026-12-11 (session 3: Phase 1 built, hourly solar in the station files)

- **Branch / PR**: `O4-venting-phase1-solar`. V10 ruled yes; #181 and #182 merged.
- **What landed** (Phase 1, §4.4):
  - The station builder and its chain moved in from andy-rnd (`build_station_files.py`, `power_monthly.py`,
    `c2_geocode.py`, `c2_station_match.py` + its test), its inputs in `tools/climate/data/` (`data/` is the
    gitignored staging folder here). Before anything was added, the port rebuilt all 314 stations' `.json` and `.bin`
    and `ClimateStations.js` byte for byte.
  - `tools/climate/solar_hourly.py`: `climate/stations/<id>.sol`, the hour's GHI, DNI and DHI as Int16 W/m²,
    52,560 bytes a station, 16 MB in all; each `.json` gains `tz` (and the TMY test sites `solar_time`). Nothing
    else in a `.json` moved.
  - `src/core/SolarISO52010.js`: `iso52010.py` ported to JS (not loaded by any page yet).
  - `test/witness/solar-iso52010.cjs`: **ALL MATCH** at 316 stations (the two local 140 test sites included). JS
    against Python on the same file: worst 9e-14 kWh/m². JS against the table at the 286 CWEC stations: worst
    0.005 kWh/m², the table's rounding. At the 28 NASA POWER stations the composite typical year departs from the
    20-year table by up to 33 kWh/m² in a month (7.7 % of a year on the worst face), reported, not tested.
  - `node test/witness/parity.cjs`: ALL MATCH. The Python tests (`test_iso52010`, `test_cwec_monthly`,
    `test_c2_station_match`) pass.
- **Andy, the same evening:**
  - _"PV energy contributions can and should be negated for ASHRAE 140 methods, as that is a netting zero strategy
    140 does not care about."_ (Recorded in O4-140 §0.)
  - _"we match PHPP when we look at the top two case studies 01 and 02, so if ASHRAE 140 pushes us out of bounds of
    our previous TEUI, etc. we need to consider what to do about that."_ _"Yet PHPP claimed compliance with 140 per
    that Charron 140 study."_ Read the same evening: §4.6, and ❓ V11.

### Status as of 2026-12-11 (session 2: V1–V9 ruled; the station factors measured)

- **Andy ruled V1–V9 yes** (2026-12-11), with three additions:
  - **The venting limit is S03's Cooling Setpoint `h_24`** (its override `l_24` when set). No second temperature
    field: the one new input is Venting On / Off (§3.1).
  - **The solar factors become per station** and the old table goes, with the two locations it was made for
    (§4.5). Measured the same evening: at Toronto a factor computed from the station's irradiance is about 3×
    today's on the south faces at the least (up to 7×), and its shape differs, so the "close enough" proviso does
    not hold as stated. V10 (ruled yes): the table retires when the hourly method replaces the NRC path.
  - **Lean towards hourly methods in the web app**, to prepare the port to hourly in ABCD once the dependency graph
    and the methods are refined in O4 first (principle 5).
- **The zone > 6 tier's source (answered):** ArchiCAD / StruSoft annual modelling for Iqaluit.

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
5. **Lean towards hourly methods in the web app** (Andy, 2026-12-11): _"we need to lean towards hourly methods in
   the web app to prepare the port to hourly in the desktop ABCD app once the dependency graph and methods are
   refined in O4 first."_ O4 is where an hourly method is proven; ABCD ports it after.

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
  cooling too; that is a separate ruling. (It was ruled on 2026-12-17: O5-V9-COOLING.md.)
- **Not Class I, and not NECB's 8,760-hour path.** One zone and one mass node, as Andy ruled on 2026-09-08 (quoted in
  ABCD-OBJECTIVE-PRO §4.6): _"Hourly is actually FINE as long as we step our simple model through it. No need for
  super complex interzonal transfers, or heavy bulk capacitance modelling, we can just map each hour in our OBJECTIVE
  way, like 8760 snapshots aggregated per month or season."_
- **Not F280.** F280 Mode keeps its own method.
- **Not a change to S14's loss rows.** The TEL rows stay degree-day, as under "ISO 52016-1".

### Where to pick up next (cold-start one-liner)

Read ▶ START HERE above, then O4-140 §0 and Q22. NEXT: Phase 3b / 3c.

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
  EcoDesigner octagon. The zone > 6 tier is ArchiCAD / StruSoft annual modelling for Iqaluit (Andy, 2026-12-11).
- **Prior art in this repo:** `src/core/CoolingISO52016.js` (`heatingMonths`, `heatingYear`, `monthGains`: the
  building object `b` and every term's O4 source), `src/core/ClimateStation.js` (the hourly year, fetched on demand).
- **Prior art in ABCD.EARTH:** `artex-osx/docs/architecture discipline/ABCD-OBJECTIVE-PRO.md` §4.6 (the hourly-year
  plan, its solar-storage choice still open) and `crates/artex-objective/src/weather.rs` (the EPW reader, with the
  hour convention). **As read 2026-12-11, ABCD has no hourly balance built**: §4.6 step 3 is a plan. This
  workstream builds the first one, in O4.

## 3. Input modalities

### 3.1 Manual entry

One input, on the Target and the Reference independently (neither locked, neither Target-only):

- **Venting: On / Off.** Default On. Greyed out unless the hourly method is chosen, by the same predicate the engine
  uses (V7).

**The limit is not a new field:** it is S03's Cooling Setpoint `h_24` (RULED, V5), which already takes S03's
override `l_24` when one is set. A project that sets its cooling set point sets its venting limit.

### 3.2 Import

The input travels in O4's CSV like any S10 field. A saved project without them takes the defaults. The 140 case
files (private) write Venting = Off.

### 3.3 From other OpenBuilding.ca tools

None. The station files are O4's own (Phase 1 moves their builder into this repo).

## 4. Method

### 4.1 Why hourly, not daily (V1)

The venting physics happens inside a day: a sunny afternoon's surplus, vented by four o'clock, against the night's
loss that the same sun could have covered if it had been stored. A daily balance averages the afternoon into the
night and needs its own utilisation curve to split them, which is where O4 already is. The station's hourly year
exists (`.bin`: dry bulb and humidity ratio, 8,760 hours); only hourly solar is missing (§4.4).

### 4.2 The balance (V2; superseded by V12: ISO 52016-1's hourly method, see §0)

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
- **Effective utilisation** (`g_80`): usable ÷ gains over the months with a need (since 2026-12-18 a need above a
  thousandth of the month's losses, O5-SANKEY-ENGINES §5), the definition `heatingYear` already uses, so the hourly figure sits beside the NRC %, PH Method and ISO 52016-1 on one scale.
- **Hours above the limit with venting off:** how warm 140's building floats. A check, not a result.

### 4.4 Hourly solar in the station files (V3)

The `.bin` holds dry bulb and humidity ratio only. The `.json` holds monthly solar on 9 surfaces (8 façades +
horizontal), summed by `iso52010.py` from the hourly source. Two ways to put the hours in the browser (ABCD-OBJECTIVE-PRO
§4.6 step 1 left the same choice open):

- **(a) The 9 surfaces per hour,** Int16 W/m², in a separate file fetched only when the hourly method is chosen:
  158 KB a station, about 50 MB over the 314 stations, in git and deployed. No new solar code: the irradiance is
  `iso52010.py`'s, already validated.
- **(b) GHI, DNI and DHI per hour** in the same way: 53 KB a station, about 16 MB in all (built: V3). Perez is ported to JS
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

### 4.5 The solar factors, per station (Andy, 2026-12-11)

**Andy's direction**, as he put it:

- _"what would a refined value be for Toronto if we used irradiance/hourly and created a factor as we use now, so
  the factor can be specific to and relevant to a selected local station?"_
- _"if we generate factors for stations, we can ditch the old table and the locations it referenced."_

So each station gets its own factor, in the table's own units, computed from its own hourly irradiance. Toronto is
the check, not a constant to scale by. The two tiers go, and with them the two locations they were made for:
Toronto (the G.2 post's EcoDesigner octagon) and Iqaluit (ArchiCAD / StruSoft annual modelling).

**The units, as read in `RadiantGainsNodes.js`:** a row's heating gain is A × factor × SHGC ÷ 0.5 × (1 − winter
shading). A factor is therefore kWh per m² of window at SHGC 0.5, which is 0.5 × the irradiance on the window, over
the period the NRC path credits.

**Measured 2026-12-11** (CWEC 2020 EPWs, `iso52010.py`, ρ = 0.2; kWh/m² of irradiance on the vertical face, not yet
× 0.5; "beam" is direct + circumsolar, the rest diffuse and ground-reflected):

| Toronto 6158355 | Table | Annual, total | Annual, beam | Oct–Apr, total | Oct–Apr, beam |
| --------------- | ----: | ------------: | -----------: | -------------: | ------------: |
| N               |  1.31 |         405.8 |         24.9 |          163.7 |           1.0 |
| NE              | 34.69 |         532.3 |        151.4 |          194.9 |          32.3 |
| E               | 76.94 |         789.3 |        408.5 |          323.8 |         161.2 |
| SE              | 86.59 |         980.7 |        599.9 |          481.4 |         318.7 |
| S               | 70.74 |       1,043.9 |        663.1 |          582.6 |         419.9 |
| SW              | 60.40 |       1,025.8 |        644.9 |          515.5 |         352.9 |
| W               | 25.86 |         849.1 |        468.3 |          358.4 |         195.7 |
| NW              |  2.88 |         571.7 |        190.9 |          209.6 |          47.0 |

| Iqaluit 2402596 | Table | Annual, total | Annual, beam | Oct–Apr, total | Oct–Apr, beam |
| --------------- | ----: | ------------: | -----------: | -------------: | ------------: |
| N               |  0.19 |         333.5 |         35.7 |           85.6 |           2.8 |
| NE              |  0.89 |         418.1 |        120.3 |          113.3 |          30.4 |
| E               |  2.09 |         634.0 |        336.2 |          218.1 |         135.3 |
| SE              |  6.01 |         864.8 |        567.0 |          373.0 |         290.1 |
| S               | 24.76 |         973.7 |        675.9 |          464.1 |         381.3 |
| SW              | 82.25 |         899.8 |        602.0 |          396.3 |         313.4 |
| W               | 64.37 |         675.1 |        377.2 |          239.8 |         157.0 |
| NW              | 18.14 |         441.2 |        143.4 |          120.7 |          37.8 |

**What the figures say:**

- **"Close enough" does not hold at Toronto on any of these readings.** The smallest, 0.5 × the Oct–Apr beam, gives
  S 210 against the table's 70.74, SW 176 against 60.4, SE 159 against 86.59, W 98 against 25.86, NW 24 against
  2.88. E comes near (81 against 76.94); N and NE fall below (0.5 and 16 against 1.31 and 34.69).
  On the total irradiance the south factor is 291 (Oct–Apr) to 522 (annual): 4–7× the table.
- **The table's shape is not the sky's.** At both stations the sun on the walls is nearly symmetric east to west and
  highest on S. The Toronto tier peaks SE and E, with W low; the Iqaluit tier peaks SW and W, with E low. The two
  tiers look like east–west mirror images of each other. A flipped azimuth in one of the two runs would do that; it
  is a possibility, not checked.
- **Why it matters (principle 3):** the table and the 40–60 % were calibrated together against the bills. A station
  factor of 3–4× today's south value, credited at the same 40–60 %, raises the NRC path's usable solar by about that
  much. It is what moved the case studies to 0.73–0.77 of their bills under "ISO 52016-1", whose solar is the
  station's (case 02: 2.1 MWh of solar on the table, about 8.4 MWh on the station's sun).
- **The hourly method needs no factor at all.** It reads each hour's irradiance on each face; the venting, not a
  scaled table, decides how much of it is usable. There the station's sun is the right input as it stands.

**The ruling (V10, Andy 2026-12-11: yes):** the per-station factor is the hourly method's solar input (that is, the
irradiance itself), and the old table retires, with its two locations, **when the hourly method replaces the NRC
path** (V8, after Phase 3), not before. Until then the NRC path keeps the table, because its 40–60 % was calibrated
with it. Phase 4 still measures the NRC path on station factors (in the page, no code edited) so that the bill ratios
are seen before the ruling.

#### Phase 4 measured: the NRC path on station factors (2026-12-11; Andy: "yes measure the station factors")

Run: `node test/witness/station-factors.cjs --reduce "1,0.85,0.5,0.25"` (no change to `src/`). Per case, the
station's hourly sun on each facing (`SolarISO52010.hourly`, its `.sol`) is summed over S09's heating season (the
days outside S03's `m_19` cooling days, centred on 1 June to 30 September, as `InternalGainsNodes` counts them).
The factor is 0.5 × that sum × a reduction, in the table's own units. It goes into the page's own table
(`RadiantGains.GAIN_FACTORS`, both tiers), and `calculateAll()` then carries it to TED and `h_10`. A reduction of
0.85 is PHPP's angle of incidence. The frame is not in the factor (the SHGC is ruled whole-window), and no case
states its reveals. "Average" is the mean of the eight verticals, "Skylight" the horizontal.

Station factors, ×1, kWh/m² of window at SHGC 0.5 (zone 6, against the southern tier's N 1.31 · NE 34.69 ·
E 76.94 · SE 86.59 · S 70.74 · SW 60.40 · W 25.86 · NW 2.88):

| Station                   |   N |  NE |   E |  SE |   S |  SW |   W |  NW |
| ------------------------- | --: | --: | --: | --: | --: | --: | --: | --: |
| 02's (zone 6)             | 111 | 138 | 212 | 287 | 329 | 305 | 230 | 146 |
| Hawkesbury, 12's (zone 6) | 108 | 137 | 228 | 327 | 380 | 341 | 245 | 146 |

The Target's bill ratio `h_10` ÷ `k_10`, by reduction (S10's heating-season solar on the station, ×1, against the
table's):

| Case (`d_80`)       | Solar ×1 ÷ table | Table | ×1   | ×0.85 | ×0.5 | ×0.25 |
| ------------------- | ---------------: | ----: | ---- | ----: | ---: | ----: |
| 01 assembly (60 %)  |              6.4 |  0.99 | 0.89 |  0.91 | 0.95 |  0.98 |
| 02 residence (60 %) |              5.1 |  1.00 | 0.83 |  0.86 | 0.93 |  0.99 |
| 03 residence (PH)   |              5.8 |  1.01 | 0.75 |  0.75 | 0.79 |  0.92 |
| 04 apartment (50 %) |              4.6 |  0.94 | 0.93 |  0.93 | 0.94 |  0.94 |
| 05 apartment (PH)   |              4.6 |  1.02 | 1.01 |  1.01 | 1.01 |  1.02 |
| 06 apartment (40 %) |              4.6 |  1.00 | 0.99 |  0.99 | 1.00 |  1.00 |
| 07 MURB (40 %)      |              4.6 |  1.01 | 0.99 |  0.99 | 1.00 |  1.01 |
| 08 MURB (60 %)      |              4.4 |  1.04 | 1.00 |  1.01 | 1.02 |  1.03 |
| 11 assembly (PH)    |              4.8 |  0.99 | 0.94 |  0.95 | 0.97 |  0.99 |
| 12 residence (PH)   |              6.3 |  1.07 | 0.96 |  0.97 | 1.00 |  1.05 |

(09, 10 and 13 have no bill ratio; their TED falls by the same order: 09 44,985 → 28,414 kWh at ×0.5.)

- **The station's sun is 4.4–6.4× the table's on every case.** The table's factors are about 0.15–0.25 × the
  station's heating-season sun on the same facing, and the table's shape is not the sky's (§4.5).
- **With only the physical reductions, the NRC path falls under the bills on the residences and assemblies:** 02
  0.86, 03 0.75, 01 0.91, 11 0.95 at ×0.85. The apartments and MURBs hold within 0.02, because their internal
  gains are 12–23× their solar on the NRC path. 12, the one case over its bills (1.07), comes to 1.00 at ×0.5.
- **The bills come back near ×0.25 and no sooner.** On 03, PHPP's shading × dirt × angle came to 0.51–0.65 by
  facing (O4-140 §0: its reveals, overhangs and trees, 0.95 and 0.85). That leaves a factor of 2 to 3 that the
  table carries and no physical term in O4 does: the table and the NRC path's 40–60 % were calibrated
  together against the bills (principle 3), so the table's low values may hold a share of the utilisation.
- **What this says for V10:** the station factor, with physical reductions only, cannot replace the table on the
  NRC path without moving 01, 02, 03 and 11 by 5–25 % against their bills. On the hourly path it needs no factor:
  each hour's sun on each face, × the glazing's SHGC, the dirt and an incidence constant, with the usable share
  decided by the balance.

**Ruled (Andy, 2026-12-11, after Phase 4):** _"yes keep the table on the NRC path"_. V10 stands as ruled: the table
stays on the NRC path until the hourly method replaces it, and the station's sun, with the physical reductions only,
is the hourly path's input.

### 4.6 How PHPP and HOT2000 met Class II (read 2026-12-11)

The two precedents in the 140 folder, read for Andy's question (PHPP "claimed compliance"). Described here without
the standard's ranges or either tool's figures.

- **PHPP 9.6 against 140-2017** (Charron, 23 January 2019). Class II only (Class I is for hourly tools). Every one
  of the 21 heating cases fell inside its acceptance ranges; one cooling case missed (L155A, PHPP's overhang
  shading). The ranges were Annex B22's: per case the larger of a 93 % confidence interval of three reference
  programs (BLAST 3.0, DOE-2.1E, SERIES 5.7, the original HERS BESTEST set) or their minimum and maximum widened by
  ±4 MBtu. With three programs, the widening is a large share of each range. PHPP sat in the upper half of most
  L-series heating ranges.
  - **Its one declared equivalent input was thermal capacity.** PHPP's minimum specific capacity is above the light
    test building's real one, so PHPP's procedure value was entered; rerun with the real capacities it still fell
    within the ranges (shown in figures only). With its procedure values it credited the P-series' mass about half
    as much as the reference programs did.
  - **Silent on:** how PHPP processed the TMY weather and irradiance, its η, frame and angular factors, internal
    gains, infiltration, set points, window opening, and whether a surplus is stored or lost.
- **HOT2000 v11.3 against 140-2014** (Parekh, Charron et al., eSim 2018). Monthly, from curve-fits to hourly
  simulations at five Canadian locations. 16 of 20 heating cases in range, all within 10 %, against the reference
  range widened by ±4 MBtu only. The authors say the south-window cases are "at the limit (or beyond)" of what
  HOT2000 was designed for: window area over 20 % of floor area, and test weather whose winter insolation is "two
  to three times what is typical for Canada". It credited mass about 30 % more than the references for heating.
  Silent on the 40–60 % and the hot-box studies.

**What it means for O4, as understood (Andy to correct):**

- **A monthly utilisation method passes Class II heating.** PHPP did, as O4's "ISO 52016-1" option did in tranche D
  (18 of 21). Neither report holds a method to utility bills, so PHPP's pass says nothing against the bills'
  evidence (principle 1).
- **The HOT2000 authors name the same gap from the Canadian side.** Colorado Springs' winter sun is two to three
  times a Canadian winter's. A method calibrated to Canadian houses (HOT2000's curve-fits, O4's Toronto table) meets
  the limit of its calibration there. Per-station solar (Phase 1) lets O4 see Colorado's sun; the venting decides
  how much of it is usable.
- **Andy's point on 01 and 02** (O4 matches PHPP there): if O4's NRC path matches PHPP on those buildings while PHPP
  passes 140 and the NRC path does not, the difference lies in what the 140 building stresses (a sunny site, large
  glass, light mass) more than in the buildings both tools agree on. The hourly method should keep that agreement:
  ❓ V11.

### 4.7 ISO 52016-1's hourly method, as the EPB workbook states it (V12; read and built 2026-12-11)

**Read.** The workbook's hourly run is its macro `FillMatrix` (VBA, extracted with `olevba` and read; nothing of it
is in this repo) over the sheet `Input_0`, whose formulas build each element's nodes. Its own notes: the matrix
holds every element's nodes and the zone air, solved each hour; "the dynamic interactions are kept to a minimum".
The other sheets, as read:

- `AdaptW` is **not** window opening: it is ISO 52016-3's adaptive glazing (switchable U and g, blinds, shutters).
- **`DynamVent` is the workbook's ventilative cooling**, off in the stored run. It adds a fixed extra air flow
  (1.44 m³/h per m² of floor in the demo) in an hour when the previous hour met three tests: indoor operative more
  than 3 K above outdoors, outdoors above 12 °C, indoor above the cooling set point less 2 K. It enters through the
  zone's ventilation coefficient, so its capacity is finite and it lags an hour. O4's V4 (ruled) is the other form:
  unlimited capacity at the limit, the same hour.
- The year is preceded by December (744 steps) as warm-up, from 20 °C at every node.

**The network.** One air node plus, per element, a chain of nodes from the outside surface (1) to the inside
surface (n): **5 nodes for an opaque element, 2 for a window** (up to 51 nodes).

| Piece                | As the workbook builds it                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Conductances, opaque | R_c = 1/U − 1/(h_ci + h_ri) − 1/(h_ce + h_re); between nodes 6/R_c, 3/R_c, 3/R_c, 6/R_c (outside to inside)                                                                                                                          |
| Conductance, window  | 1/R_c between its two nodes; no capacity                                                                                                                                                                                             |
| Capacity, opaque     | κ_m (J/m²K of element area) placed by class: I all at the inside node; E all outside; IE half each; M all at the middle node; D spread 1/8, 1/4, 1/4, 1/4, 1/8                                                                       |
| κ_m by mass class    | Very light 50, Light 75, Medium 110, Heavy 175, Very heavy 250 kJ/m²K (the sheet's "Table A/B.14"); the monthly method's C_m in the same table is 80 / 110 / 165 / 260 / 370 kJ/m²K of floor = O4's `CM_PER_AREA`                    |
| Outside surface      | h_ce + h_re (20 + 4.14) to the outdoor air; less F_sk · h_re · Δθ_er (sky 11 K; F_sk 0.5 vertical, 1 roof, 0 ground); + a_sol · I_sol                                                                                                |
| Ground element (GR)  | the outside node to the month's virtual ground temperature through R_gr;vi (ISO 13370); its own two-layer conductances                                                                                                               |
| Inside surface       | h_ci to the air (2.5 walls, 0.7 floor, 5 roof); long-wave h_ri 5.13 to every inside surface, area-weighted; radiant shares of the gains ÷ total inside area                                                                          |
| Air node             | C_int = 10,000 J/m²K × floor area (air and furniture); thermal bridges H_tb and ventilation H_ve to outdoors                                                                                                                         |
| Gains split          | internal 40 % convective, solar through glass 10 %, heating 50 %, cooling 70 %; the rest radiant to the surfaces                                                                                                                     |
| Solar through glass  | Σ τ_sol · A · I_sol over the windows (τ_sol = the window's g)                                                                                                                                                                        |
| **Control**          | on the **operative** temperature, (air + mean radiant) / 2: free float; outside the set points, a trial at the available power, then the power that lands on the set point (interpolation, exact since the system is linear), capped |

**Built and witnessed.** `src/core/HourlyISO52016.js` (pure, no page loads it) is this network and this control,
the macro's iteration followed step for step. `test/witness/iso52016-hourly.cjs` runs it on the workbook's stored
run (7 elements, 33 nodes, the Athens office): ALL MATCH (§0). The stored run's set points needed rebuilding (§0,
adaptive comfort).

**What it costs.** About 1 s for a year in node: up to four 33-node solves an hour. In the page that is too slow
for two models and the envelope-only run. With H_ve constant (O4's flows are) the matrix is the same every hour:
factorise once, and two back-substitutions an hour give the free float and the response to power. That fast path
comes next, checked against this module, not the workbook.

**How O4's inputs map onto it (V13, RULED yes 2026-12-11).** Each from a field O4 already has:

| ISO input               | From O4                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Opaque elements (OP)    | each `b.air` row (S11 85–93): A, U × (1 + TB %), tilt wall / roof / floor; walls facing "Average" = the mean of the 8 verticals             |
| Windows (W)             | each `b.glazing` row (S10 73–78): A, U, τ_sol = SHGC × (1 − winter shading); faces as S10 says                                              |
| Ground rows (S11 94–95) | an element whose outside node sits at the station's annual mean air (ruled 2026-12-11), its U as O4 has it; no ISO 13370 layer              |
| κ_m                     | S05 typology's class, read from the same row of the table: Light 75, Medium 110, Heavy 175 kJ/m²K                                           |
| Mass class              | **I** (at the inside surface) for every opaque element: O4's C*m is the monthly method's \_internal* effective capacity                     |
| C_int                   | 10,000 J/m²K × floor area (the workbook's default)                                                                                          |
| H_ve                    | leakage (as `i_103`) + ventilation × (1 − recovery), constant; H_tb = 0 (folded into U)                                                     |
| Gains                   | S09 internal, sensible, flat (V6); solar per hour from the station's `.sol` via `SolarISO52010`                                             |
| Set points              | heating `h_23`; the venting limit `h_24` (V5); ideal power, no cap                                                                          |
| Coefficients            | the workbook's: h_ci, h_ri, h_ce, h_re, F_sk, Δθ_er, a_sol 0.6, f_int_c 0.4, f_sol_c 0.1, f_H_c 0.5 (an option since 2026-12-16, O4-140 §0) |

**What the mapping changes from O4's monthly ISO option.** Mass becomes per m² of envelope, not of floor: for a
house with 2.5 m² of opaque envelope per m² of floor, Light gives 75 × 2.5 ≈ 190 kJ/m²K of floor where the monthly
method takes 110. That is the standard's own pairing of the two tables, not a choice here; it is said so the
reading of Phase 3's table starts from it.

### 4.8 Phase 3a: the hourly balance on the case studies (measured 2026-12-11, no change to `src/`)

**How it was run:** `node test/witness/hourly-phase3.cjs [--only <regex>] [--json <file>]` against the page served on
8831 (main `f98550d` plus the script). Per case, a fresh WebKit context: `SolarISO52010.js`, `HourlyISO52016.js` and
`HourlyBalance.js` added by `addScriptTag`; `CoolingISO52016.annual` wrapped in the page so the year carries its `b`;
the case CSV opened by `FileHandler.processImportedCSV`; the station's `.sol` fetched and turned to hourly sun on
each facing. Per model, `HourlyBalance.year(b)` venting off, on, and on with no ventilation (`d_128`'s twin).

**The bill ratio, the page's own:** S10 `d_80` is set to "ISO 52016-1", so TED takes `heating.iso52016.ted`
(`EnergyNodes` `isoHeating`). The wrap passes the monthly year through (column "monthly ISO"), then replaces its
`ted` and `tedEnvelope` with the hourly year's, off then on, and `Calculator.calculateAll()` carries each to `d_127`
and `h_10`. `d_127` equalled the hourly TED on every case. Nothing else in `heating.iso52016` changes (its
utilisation and months stay the monthly balance's, which TED does not read under this method).

**Utilisation, stated in the NRC's own terms:** today's form is TED = TEL − η × `e_80` (TEL = `i_97 + i_98 + i_103 +
m_121`, `e_80` = S10's heating-season gains). The table reads each TED back as the η that form would need: (TEL −
TED) ÷ `e_80`. Today's column returns each case's own `d_80` (60, 50, 40 %; the PH Method's 77–100 %), which checks the
reading. A per-month hourly η (usable = heat with no gains − heat, over the months the hourly run heats) was also
measured and is in the JSON; it is not used here, because the hourly run heats in fewer months than the monthly one,
so the two η count different months and cannot be compared.

The Target, all 13 base cases (the four F280 variants gave the same figures as their base cases; set points as the
page derives them from S02's occupancy and the project's standard):

| Case                         | S05                    | Set points h_23 / h_24 | `d_80`    | `h_10` ÷ `k_10`: today → monthly ISO → hourly off → hourly on | TED today (`d_127`) | Monthly ISO | Hourly off | Hourly on | Vented, year (Oct–Apr) | Implied NRC η: today / monthly ISO / hourly on |
| ---------------------------- | ---------------------- | ---------------------- | --------- | ------------------------------------------------------------- | ------------------: | ----------: | ---------: | --------: | ---------------------: | ---------------------------------------------- |
| 01-assembly-obc-sb10         | Pt.3 Mass Timber       | 18 / 24 °C             | NRC 60%   | 0.99 → 0.86 → 0.85 → 0.85                                     |              97,557 |      35,481 |     29,374 |    29,531 |         67,129 (6,838) | 60 / 123 / 129 %                               |
| 02-residence-sb12-net-zero   | Pt.3 Steel             | 20 / 24 °C             | NRC 60%   | 1.00 → 0.74 → 0.72 → 0.73                                     |              13,157 |       5,117 |      4,797 |     4,856 |            6,334 (617) | 60 / 131 / 133 %                               |
| 03-residence-phi-classic     | Modelled Value         | 20 / 24 °C             | PH Method | 1.01 → 0.77 → 0.74 → 0.75                                     |               2,336 |         260 |         22 |        84 |         21,000 (7,768) | 90 / 118 / 121 %                               |
| 04-apartment-necb-small      | Pt.3 Concrete          | 22 / 24 °C             | NRC 50%   | 0.94 → 0.92 → 0.92 → 0.92                                     |              18,124 |      10,228 |     10,226 |    10,290 |         22,282 (1,847) | 50 / 64 / 64 %                                 |
| 05-apartment-necb-large      | Pt.3 Concrete          | 22 / 24 °C             | PH Method | 1.02 → 1.03 → 1.03 → 1.03                                     |              30,723 |      55,970 |     56,641 |    56,926 |       140,213 (11,963) | 77 / 69 / 69 %                                 |
| 06-apartment-necb-mid-rise   | Pt.3 Mass Timber       | 22 / 24 °C             | NRC 40%   | 1.01 → 0.96 → 0.95 → 0.95                                     |              44,882 |       7,497 |      1,699 |     1,903 |        78,760 (17,854) | 40 / 64 / 68 %                                 |
| 07-murb-necb-low-rise        | Pt.3 Mass Timber       | 22 / 24 °C             | NRC 40%   | 1.01 → 0.94 → 0.93 → 0.93                                     |             143,844 |      71,024 |     61,700 |    62,496 |         69,613 (5,123) | 40 / 73 / 76 %                                 |
| 08-murb-necb-mid-rise        | Pt.3 Concrete          | 22 / 24 °C             | NRC 60%   | 1.04 → 1.00 → 1.00 → 1.00                                     |              96,018 |      46,777 |     47,459 |    48,094 |       154,465 (21,357) | 60 / 77 / 77 %                                 |
| 09-assembly-necb-recreation  | Pt.3 Mass Timber       | 18 / 26 °C             | NRC 60%   | — (TEUI nets renewables)                                      |              44,985 |      23,288 |     20,048 |    20,395 |         57,599 (8,380) | 60 / 101 / 107 %                               |
| 10-residence-sb12-duplex     | Pt.9 Small Mass Timber | 20 / 24 °C             | NRC 40%   | — (TEUI nets renewables)                                      |              20,850 |       5,717 |      5,167 |     5,267 |         16,001 (1,886) | 40 / 125 / 127 %                               |
| 11-assembly-community-centre | Pt.3 Steel             | 18 / 24 °C             | PH Method | 0.99 → 1.03 → 1.01 → 1.01                                     |           3,333,278 |   3,560,972 |  3,456,136 | 3,456,411 |            90,076 (75) | 100 / 87 / 93 %                                |
| 12-residence-phi-low-energy  | Pt.9 Res. Stick Frame  | 20 / 24 °C             | PH Method | 1.08 → 1.02 → 0.99 → 0.99                                     |               2,781 |       1,395 |        867 |       903 |          7,900 (1,683) | 94 / 118 / 126 %                               |
| 13-murb-nbc-montreal         | Pt.3 Concrete          | 20 / 24 °C             | NRC 60%   | — (no bills)                                                  |             275,771 |     214,834 |    238,367 |   238,464 |           52,986 (135) | 60 / 83 / 74 %                                 |

TED in kWh/yr. Vented = heat taken out by venting, venting on, over the year and over October–April.

**What the table says:**

1. **Venting, as ruled (V4, V5: unlimited, to `h_24`), does not close the bill gap.** It raises TED by 0–4 % (06:
   12 %; 03: +62 kWh on 22). The residences stay at 0.73–0.75 of their bills against 1.00–1.01 today; no bill ratio
   moves more than 0.01 between hourly off and on. Most vented heat is summer surplus; what is vented October–April
   (02: 617 of 6,334 kWh) is surplus the mass would otherwise have carried, and only a little of it reaches a later
   heating hour.
2. **Hourly, venting off, lands near the monthly ISO option where the need is sizeable** (−17 % to +11 % of it: 01, 02, 04, 05, 07–11, 13); where the need is small it falls much further (03: 260 → 22, 06: 7,497 → 1,699, 12: 1,395 → 867 kWh), as an hourly zone carries a sunny day's heat into the night. The monthly η curve is not the cause of the gap.
3. **The gap is in the gains, not the losses.** The whole-year losses of the monthly and hourly balances run from 15 % below TEL (11) to 44 % above it (07), above it in every case but 11 and 01's monthly figure, which pushes TED up, not down. The implied η runs past 100 % for every residence: even
   every heating-season gain S10 counts, fully used, does not bring today's TEL down to the hourly TED. The sun
   through the glass, October–April:

   | Case | S10 solar heating gain | Station's hourly sun through the glass, Oct–Apr | S09 `i_71` | Hourly internal, Oct–Apr |
   | ---- | ---------------------: | ----------------------------------------------: | ---------: | -----------------------: |
   | 02   |                  2,139 |                                           9,051 |      9,178 |                    7,666 |
   | 03   |                  3,193 |                                          15,587 |      4,214 |                    3,233 |
   | 12   |                  1,269 |                                           6,623 |      4,637 |                    3,736 |
   | 06   |                  7,822 |                                          28,805 |    146,740 |                  110,698 |
   | 07   |                 12,871 |                                          47,394 |    210,616 |                  163,488 |

   4–5× in every case, with the same SHGC and winter shading. This is the junction's term (O4-140 §0, "usable solar
   rises 7–12×"), now seen on the hourly balance too: the hourly method does not remove it, and venting at `h_24`
   does not lose it. The internal gains differ by S09's latent share (V6, sensible only) and the days split.

4. **The multi-unit cases** (04–08, 13) carry most of their TEUI outside TED, so their ratios move little while TED moves a long way from today's: 1.2× lower (13) to 24× lower (06), and 1.9× higher in 05 (PH Method).

**Not concluded here:** whether S10's table or the station's sun is right for these buildings (the bills favour the
table's result, 140 the station's); whether occupants vent below `h_24` in the heating season, or shade the glass
more than S10's winter shading. Each is a ruling, and none is tuned in (principle 1). The 140 cases (3b) and PHPP
(3c) come next.

## 5. Architecture sketch

### 5.1 File / data shape

- `tools/climate/build_station_files.py` (from andy-rnd) + the hourly solar (V3), its test beside the others.
- `climate/stations/<id>.sol` (or as V3 rules): the hourly solar, fetched by `ClimateStation.js` only when needed;
  a station whose solar fails to load makes TED "Unavailable" and names the cause, never falls back.
- `src/core/HourlyBalance.js`: pure, no DOM, the 5R1C step and the year loop, taking the same `b` as
  `heatingMonths` plus `{venting, ventLimit}` and the station's hours. Node-testable.
- `src/core/CoolingNodes.js` (or a new nodes file): a `heating.hourly` node beside `heating.iso52016`, read by
  `d_127`, `m_128`, `d_128`, `g_80`, `i_80`, `d_135` under the hourly option, as tranche D wired "ISO 52016-1".
- S10: the Venting input (V7) and the vented-heat row.
- `test/witness/`: the hourly module's unit tests; parity unchanged until the option is chosen by a case study.
- The private kit: the 140 generator writes the hourly option and Venting = Off; the harness records vented heat and
  hours above the limit.

## 6. Phase breakdown

| Phase | Scope                                                                                                                                                                                                                                                                                                                                                                                   | Moves existing results? | Status                                                                                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Andy rules §7 (V1–V9)                                                                                                                                                                                                                                                                                                                                                                   |            —            | open                                                                                                                                                                               |
| 1     | **Hourly solar in the station files:** the builder into `tools/climate/`; every station rebuilt with hourly solar (V3); the check against the `.json`'s monthly `sol_*` at every station; the two test sites too (local, Q13)                                                                                                                                                           |           no            | **built**                                                                                                                                                                          |
| 2     | **`HourlyBalance.js`**, pure and tested in node: energy closes every hour (gains − losses − heating + vented = Δ stored); with no solar and no gains, the year's loss equals Σ U·A × (set point − dry bulb); venting off never vents; a heavier mass never vents more; warm-up settled. A witness for 5R1C itself is to be found (an open implementation or the standard's own example) |           no            | **solver built** (`HourlyISO52016.js`, witnessed ALL MATCH against the EPB workbook, §4.7); V13/V14 ruled; adapter + fast run built (`HourlyBalance.js`, `runIdeal`); NEXT Phase 3 |
| 3     | **Measurement, no UI:** the module run in the page on every case study (venting on) and the 21 Class II heating cases (venting off), by the measuring tools of O4-140 §0 (in-page, no edit). Tabulated: `h_10` ÷ `k_10`, TED, vented heat, effective utilisation, by S05 typology; 140 figures private. **Andy rules on this table**                                                    |      no (measured)      | **3a measured** (§4.8: venting does not close the gap); 3b (140) and 3c (PHPP) next                                                                                                |
| 4     | **The station factors** (§4.5): the NRC path on station factors, measured in the page beside Phase 3; the table retires per V10                                                                                                                                                                                                                                                         |      no (measured)      | **measured, ruled** (§4.5): the table stays on the NRC path (V10); the station's sun is the hourly path's                                                                          |
| 5     | **Surfacing,** as Andy rules (V8): the S10 option and inputs, the nodes wired, parity re-recorded with a key per cause (`node test/witness/parity.cjs changes <key> "<why>"`)                                                                                                                                                                                                           |       per ruling        | **step 1 built** (§0): "ISO 52016-1 Hourly" in `d_80`, heating only; Venting input (V7) built 2026-12-14 (`d_80b`); hourly cooling next                                            |
| 6     | O4-140's Q6: if it becomes the default, Kieran's formal run tests it                                                                                                                                                                                                                                                                                                                    |            —            | after 5                                                                                                                                                                            |

**Cost drivers**, named before any estimate:

- Phase 1: rebuilding 314 stations from the local sources (the POWER composite years included), and, under V3 (b),
  the Perez port's exhaustive check.
- Phase 2: taking 5R1C from the standard's text, not memory, and finding an independent witness for it.
- Phase 3: two runs per case (on and off) across the case studies and the 21 heating cases, and Andy's reading of the
  table: the ruling is the gate, not the code.

## 7. Open questions

### Still open

None here; the open question on the window factors is O4-140's Q22.

### Answered

- **V15 ruled yes** (Andy, 2026-12-11): 3b and 3c as planned, the venting rule as V4 and V5 ruled; the three results together before any change.

- **The method switch** (Andy, 2026-12-11): S10 `d_80` only (V8), no switch in S02; the TED value's hover names
  the method in use.
- **V13 ruled yes** (Andy, 2026-12-11): O4's inputs map onto ISO 52016-1's elements as §4.7's second table: one
  element per S11 / S10 row, ground rows to the annual mean air, κ_m from S05's class, mass class I, the workbook's
  coefficients.
- **V14 ruled yes** (Andy, 2026-12-11): heating and venting both controlled on the operative temperature (§4.2's
  "air" reads "operative").
- **V10 ruled yes** (Andy, 2026-12-11): the old solar table retires when the hourly method replaces the NRC path,
  not before (§4.5).
- **V1–V9 ruled yes** (Andy, 2026-12-11):
  - **V1** hourly, not daily;
  - **V2** ISO 13790's 5R1C, one mass node, `C_m` from S05's typology, its equations from the standard's text;
  - **V3** hourly solar stored as GHI / DNI / DHI, Perez ported to JS and checked against every station's `sol_*`;
  - **V4** the venting rule of §4.2 step 3, with unlimited capacity (a finite window capacity only if the bills ask);
  - **V5** the limit is S03's Cooling Setpoint `h_24` (Andy: _"shall we use the cooling setpoint as the limit from
    S03?"_), so there is no second temperature field;
  - **V6** internal gains flat, occupants at their sensible share;
  - **V7** the Venting input in S10 beside `d_80`, greyed unless the hourly method is chosen, Target and Reference
    independent;
  - **V8** a new `d_80` option first ("Hourly + Venting" proposed), the default only on Andy's ruling after Phase 3;
  - **V9** cooling stays the monthly ISO 52016-1 balance. (Ruled again 2026-12-17: hourly under the Hourly engine,
    O5-V9-COOLING.md.)
- **The solar factors** (Andy, 2026-12-11): per station, from each station's irradiance, in the table's units; the
  old table and its two locations go (§4.5; when, V10).
- **The zone > 6 tier's source** (Andy, 2026-12-11): ArchiCAD / StruSoft annual modelling for Iqaluit.
- **Hourly first in O4, then ABCD** (Andy, 2026-12-11): principle 5.
- **PV in 140 runs** (Andy, 2026-12-11): negated (O4-140 §0).
- **V11 ruled yes** (Andy, 2026-12-11): PHPP agreement is a third acceptance test; its files are on disk
  (▶ START HERE).
- **V12 ruled yes** (Andy, 2026-12-11): ISO 52016-1's hourly method, the EPB workbook as witness, in place of 5R1C.
- **The PHPP files are cases 03 and 12** (confirmed by Andy, 2026-12-11).
- **Q21** (Andy, 2026-12-11): Option C, ruled yes; scoped here.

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

| Date       | Commit | Change                                                                 |
| ---------- | ------ | ---------------------------------------------------------------------- |
| 2026-12-11 | —      | Written from O4-140 §0's brief, before any code; V1–V9 for Andy        |
| 2026-12-11 | —      | V1–V9 ruled; limit = S03 `h_24`; station factors measured; V10         |
| 2026-12-11 | —      | Phase 1 built: hourly solar (.sol), JS ISO 52010-1; §4.6; V11          |
| 2026-12-11 | —      | #183 merged; V11 yes; Phase 2's reference found; V12; START HERE       |
| 2026-12-11 | —      | Phase 2 solver: HourlyISO52016.js, ALL MATCH vs EPB; §4.7; V13, V14    |
| 2026-12-11 | —      | V13, V14 ruled; HourlyBalance.js adapter + runIdeal; switch = S10 only |
| 2026-12-11 | —      | #187 merged; Phase 3 recipe written for the next session               |
| 2026-12-11 | —      | Phase 3a measured: hourly-phase3.cjs; §4.8 (venting ≠ the gap); V15    |
| 2026-12-11 | —      | V15 yes; the Meadow PHPP's window factors (O4-140 §0, Q22)             |
| 2026-12-11 | —      | Phase 4 measured: station-factors.cjs; the table ≈ 0.2 × station sun   |
