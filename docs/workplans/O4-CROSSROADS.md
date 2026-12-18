# O4-CROSSROADS — one engine at a time: Static, Monthly, Hourly

> **Workplan + cold-start handoff for O4's methods after the 2026-12-14 triage.** Read §0 first. Questions for Andy
> are in §7, marked ❓. Written 2026-12-14; the Engine ruled and built 2026-12-15 (§5).

---

## 0. Cold-start handoff (read this first)

### Status for the 2026-12-16 cold start

- **Where the split stands:** Phases 0–3 done (the engines ruled; the Engine menu, §5; Phase 2's run, no grey,
  §6.2; Phase 3, Static, #289–#299; Phase 4, Monthly, #300–#307, §6.4). **Phase 5, Hourly's own, is started** (§6.5): venting (#265) merged; its reads run found nothing Hourly-specific to rule; V9 was ruled yes on 2026-12-17 and is built (O5-V9-COOLING.md, PR #322): under Hourly the cooling is the hourly year's, as below.
- **OB `main`** = `6a5184f` (#289–#299 merged 2026-12-16). Merged 2026-12-15 on Andy's word: #268 (the Engine menu), #271–#273 (Phase 2's faults),
  #274–#280 (case 14, the Huntsville MURB; S01 `e_6` and BR18 4.8; Reference edits reach the Target at once), #282,
  #284, #156 (BEAM remnants), #266 (the side-by-side check reads andy-rnd served locally: Q6 answered), #285 (the two
  ASHRAE 140 test climates on main), #286 and #287 (docs). 2026-12-16: #289–#308 merged, #265 (venting) rebased and merged.
- **Checks on `main`:** `parity.cjs` ALL MATCH; `csv-round-trip.cjs` ALL PASS (delete the `*-roundtrip.csv` it leaves
  in `src/template/case-studies/` before `parity.cjs`); the F280 run, 45 cases, 0 cells differ.
- **The engines side by side** (O4-140 §0, "the case-study cohort"; andy-rnd #32 Addenda 20–21): every case study on
  Static, Monthly and Hourly. Hourly's TEDI is below Static's on 11 of 14; against the bills' heating, the ISO
  engines give about a third (case 02) to a half (case 01) of the heating the two houses' bills show; the gas-heated
  case 11 goes the other way. This is the evidence Phase 3 calibrates Static against.

### ▶ START HERE: Phase 3, Static

1. **Q4, capacitance: ruled and built** (Andy 2026-12-16, #289, §4.3). `CoolingISO52016.groundCoolingOf`: Static
   takes none of the ground rows' summer credit, Capacitance i_21 / 50 of it. The five Static case files (05's
   Target, 06, 07, 12 and 12 F280) are set to Capacitance 50, so none of their calculated values moves; parity
   records `h_21` and `h_22` under the ruling `capacitance-ground`.
2. **Static's inputs that move nothing** (§6.2's "Read by no run", 43 inputs, sorted 2026-12-16 into §6.3): 8 were
   read by nothing; each had its code path read, and Andy ruled each change, one at a time. Done:
   `k_120` (#290), `k_45` (#292), `d_59` / `i_59` (#294), `l_22` (#295), `cf_85` / `cf_87` (#296); the air density switch `m_22` (#297); `e_12`, a check (#298). None is left read by nothing.
3. **The Actual column** (§4.4, #299): S01's Actual column reads no engine; S15's `l_141` priced the bills and now
   prices the model (Andy 2026-12-16); the witness fails a bill that moves the Target.
4. **Phase 4, Monthly** (§6.4): capacitance ruled (Monthly reads it as Static does); Static greys `i_21` and keeps
   it; `h_20` and `m_19` ruled and built (§6.4). Case 14's S10 window areas were the witness's (§6.4). Next: S12's N-factor
   zones (Andy's question, 2026-12-16), then the rest of S03, S10 and S13, one at a time. Then Phase 5 (Hourly's own: V9 cooling when Kieran answers, the thermostat,
   venting #265, mass).

**Also open:** Q5 (Attawapiskat's CDD 0 instead of 666). Case 14's questions (escalation rate; the glass's g-value,
SHGC 0.45 until then; its template values: ERV 70 %, ACH50 3, lighting 1.5 W/m², AIM-2). Feature stubs, not built:
exact orientation and S04's bills by period (§7). Issue #283: the V3 dev page to #134's head (Mark asked).

### What O4-CROSSROADS is

O4 has grown method switches section by section:

- S10's heating method (`d_80`);
- S13's latent method (`i_122`);
- S21's F280 Mode (`f280_mode`);
- S03's thermostat (`l_23`);
- S10's venting (`d_80b`);
- S13's heat delivery (`d_113b`, 2026-12-17);
- S05's partitions (`d_42b`, 2026-12-17: an input, not a method switch, read by Hourly alone).

Each switch is set per model, and any combination was allowed. That gives over a hundred combinations per model, and
no witness covers more than a handful.

The triage of 2026-12-14 found inputs that still show on the page but no longer move anything (§4). Each one is a V3
input whose engine was replaced underneath it.

Andy's proposal, 2026-12-14: _"a global toggle to run OBJECTIVE in Static/Annual mode (O3 classic), F280 Mode (we can
call it 'Peak Mode' for sizing peak Heating/Cooling Loads) and 'Hourly Mode' - the dynamic, ASHRAE 140 methods. That
way we won't mix methods with an impossible number of permutations and combinations to manage."_ Ruled and renamed
2026-12-15: an **Engine** menu between Edit and View, **Static, Monthly, Hourly**, per model, with F280 Mode under
Static (§7, Answered).

### What O4-CROSSROADS is NOT

- **Not a return to the live V3 site's engine.** `objective.openbuilding.ca` is build `6866510`, 2026-03-29, which
  predates the ISO 52016-1 monthly cooling. Andy, 2026-12-14: _"We had a functional O3 cooling engine, the one that is
  in a PR for Mark (CTO) to review presently, I don't think we should go backwards on that."_
- **Not new features.** It removes combinations and rewires inputs that are dead. The engine work is §6.
- **Not a choice of standard.** Andy, 2026-12-15: _"Engine is not a choice of building code minimum vs a higher
  standard, that should still be allowed."_ The Reference standard stays its own input.
- **Not a change to propane and wood.** Their Target copies the bills, and that is intentional (§4.4).

### Where to pick up next (cold-start one-liner)

Phase 3 (§6, §4.3): Static. Capacitance (Q4) is done (#289); next, its unread inputs, one ruling at a time.

---

## 1. Goals

The three engines (Andy 2026-12-15), and what each is checked against:

1. **Static**: close to O3 (objective #134). F280 Mode runs under Static, as required to pass F280 (done, §2).
2. **Monthly**: ISO 52016-1's monthly heating and cooling. The 140 kit's cases run it today.
3. **Hourly**: the hourly heating, its own thermostat, venting and mass; ASHRAE 140.

**The names describe what an engine does, never which standard it was made to pass.** Andy, 2026-12-14: _"we will
use the names I specified otherwise it reads as if we fitted our methods to the standards, which is only a small part
of the picture."_ So the page, the CSV and the code say Static, Monthly and Hourly; F280 and ASHRAE 140 appear only as
the witnesses an engine is checked against.

Comparing one building under two methods (F280 against PHPP, say) is two runs, not two models (Andy 2026-12-15: _"the
better way to do that is probably with two distinct runs"_; the per-model F280 Mode of 2026-11-19 _"was a hack"_).
The engine stays per model, so the case files keep their F280 References.

## 2. Reference source: one witness per engine

| Engine            | Witness                                                                                                                                                                                                                                                                                                                                                                                                         | State                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Static            | **O3 = objective PR #134** (branch `objective-2026-11-20`, head `071f25a`, open for Mark's review). This is andy-rnd `main` `645784e`, frozen as `test/witness/v3-answers/`. It carries the ISO 52016-1 monthly cooling (andy-rnd `36b8062`, 2026-10-30), the F280 latent method and its selector (`45630cb`, `90babd0`), and case 01's bill calibration (`128fe96`). `node test/witness/parity.cjs` checks it. | `ALL MATCH`. O4 differs from O3 by three rulings in `o4-changes.json`: `heating-winter-shading`, `occupant-sensible` and `seasonal-lighting` |
| Static, F280 Mode | Kieran's 45 F280 validation cases (private), run with `test/witness/f280-run.cjs`                                                                                                                                                                                                                                                                                                                               | 0 differences; his report Rev. 1 signed 2026-12-05 (100 / 107)                                                                               |
| Monthly           | The private ASHRAE 140 kit (`test/witness/ashrae140.cjs`), every case on S10 "ISO 52016-1"                                                                                                                                                                                                                                                                                                                      | Kieran's set (cases-angle) runs                                                                                                              |
| Hourly            | The private ASHRAE 140 kit, plus the case studies' bills (`test/witness/hourly-phase3.cjs`)                                                                                                                                                                                                                                                                                                                     | In progress (O4-140.md, O4-VENTING.md)                                                                                                       |

**#266 compares against the wrong site.** The side-by-side check defaults to the live site, which predates #134's
cooling. Its V3 should be #134: andy-rnd served locally (§7 Q6). Several rows it flagged come from #134 itself and not
from O4 (§4.3).

## 3. The switches, under each engine

| Switch                          | Static                                                      | Monthly                | Hourly                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| S10 `d_80` heating method       | NRC 0 / 40 / 50 / 60 %, PH Method (the user's choice)       | "ISO 52016-1", fixed   | "ISO 52016-1 Hourly", fixed                                                                                                |
| Cooling                         | the monthly ISO 52016-1 balance, as #134                    | the monthly balance    | the hourly year (V9, O5-V9-COOLING.md, 2026-12-17): windows closed where S13 has a cooling system, S10's summer % all year |
| S21 `f280_mode`                 | Off or On, per model (BASESIMP, AIM-2, F280's gains)        | Off, fixed             | Off, fixed                                                                                                                 |
| S13 `i_122` latent              | read: the monthly cooling's latent, and S21's design latent | read, as Static (§6.4) | read, as Static, on the hourly year's f_C (hour-by-hour latent is later, its own ruling)                                   |
| S03 `l_23` thermostat           | greyed                                                      | greyed                 | read                                                                                                                       |
| S10 `d_80b` venting (#265)      | greyed                                                      | greyed                 | read                                                                                                                       |
| S13 `d_113b` heat delivery      | greyed                                                      | greyed                 | read: its share of the heating to the room air (§6.5)                                                                      |
| S05 `d_42b` partitions          | greyed                                                      | greyed                 | read: the interior walls' surface, both faces (§6.5)                                                                       |
| S03 `h_21` / `i_21` capacitance | rewired (§4.3, Q4, #289)                                    | read, as Static        | greyed (O5-V9 ruling 5, 2026-12-17): the hourly balance carries the ground itself                                          |

Phase 1 (built) fixes `d_80` and `f280_mode`; the thermostat greys by `d_80`, as it did. Phase 2 greys the rest, each
engine's unread inputs by the engine's own predicate (the reachability script in §4.2, run once per engine).

## 4. The triage so far (2026-12-14)

### 4.1 The side-by-side check (#266), against the live site

It found 142 inputs in V3 and 759 in O4, 137 of them shared. It edited 105. It flagged 11:

| Flag        | Fields                                              |
| ----------- | --------------------------------------------------- |
| NEARLY NONE | `h_19` (Alexandria → Attawapiskat): V3 13.3, O4 0.6 |
| NO CHANGE   | `h_21`, `i_21`, `i_59`, `k_120`, `e_76`             |
| OPPOSITE    | `g_63`, `d_64`, `l_119`                             |
| NOT BACK    | `d_113` (O4); `d_51` (both apps)                    |

On `h_19`, O4's TEUI barely moves for two reasons:

- O4's case 01 cooling (Alexandria) is mostly F280's ventilation latent (36,887 kWh), which vanishes in the north.
- O4's heat-pump COP is fixed at 3.66, as in V3.

The heating need still rises from 97,557 to 171,065 kWh, and the heating electricity by about 20,000 kWh. The station Andy calls Alexandria is the one near Barrie (Innisfil).

Attawapiskat's CDD is stored as 666 (no data) and shows as Unavailable. Andy, 2026-12-14: _"Attawapiskat has no CDD because it never needs to cool - full stop."_ It should read 0.

**The check reads no Actual column.** It reads `h_10`, `e_10`, `d_127`, `j_32` and `h_6`, so it cannot test S04. It should also read `k_6`, `k_8` and `k_10`, and flag an S04 input that moves a Target cell. Andy, 2026-12-14: _"04 is primarily ACTUAL where we put utility bills … It should only affect S01's ACTUAL column."_

### 4.2 Reachability: every graph input against S01

Of O4's 1,046 graph inputs:

- **872** reach S01's key values;
- **106** reach something, but never S01;
- **68** reach nothing at all.

The script is not in the repo yet; it becomes a witness in Phase 2.

Most of the inputs that don't reach S01 are expected:

- the Reference standard's values, which feed only the m / n columns;
- S08's air-quality targets;
- S02's prices, which feed S15;
- the F280 sheet's text fields;
- `d_96`, which feeds only embodied carbon.

**The duds:** inputs that can be edited and move nothing they should.

| Section   | Input                                               | What the graph says                                                |
| --------- | --------------------------------------------------- | ------------------------------------------------------------------ |
| S02       | `h_17` Ceiling Height                               | feeds the volume, which nothing reads                              |
| S03       | `d_21` CDD Override                                 | reaches nothing (the monthly ISO cooling reads no CDD, since #134) |
| S03       | `h_21`, `i_21` Capacitance                          | inert since #134's cooling (§4.3)                                  |
| S06       | `k_45` Green Gas                                    | reaches only `i_45`                                                |
| S08       | `d_59`, `i_59` RH targets                           | inert under the F280 latent method                                 |
| S09       | `h_63` Occupant Density                             | reaches only the occupant count                                    |
| S10 / S11 | skylight overhang `ed_78` / `eh_78`, height `dh_93` | reach only F280's cooling sheet                                    |
| S10       | skylight fins `fd_78` / `fg_78`                     | reach nothing                                                      |
| S11       | door sizes `dh_88*` / `dl_88*` / `ca_88*`           | reach nothing                                                      |
| S13       | `k_120` Unoccupied Setback                          | reaches nothing                                                    |
| S13       | `l_123` ATRE                                        | reaches only F280                                                  |

Andy, 2026-12-14: _"Other input fields that are simply duds and that work in O3 but not O4 may simply need to be rewired."_ Under the modes, each dud is either rewired in the mode that should read it or greyed in the modes that don't.

### 4.3 Capacitance (S03 G.4.2, `h_21` / `i_21`)

- **In V3 before #134**, the ground rows' summer gain was `k_94` / `k_95` = A · U · (i_21 / 100) · `h_22` · 24 / 1000, where `h_22` = (10 °C − cooling setpoint) × cooling days.
  - Capacitance lets `h_22` go negative, which is a credit.
  - Static floors it at 0.
  - V3's help: _"50% assumes equilibrium reached"_.
- **Since #134**, the monthly ISO cooling loses heat through the ground rows at the station's annual mean air temperature, every month, and ignores `h_21`. The 12-11 ruling (O4-140.md §4 item 2, Ground) settled only that `h_21` does not set the ground's temperature.
- **The credit is still there.** For case 01 in July it is 3,697 kWh of 16,220 kWh of total losses, used at a utilisation of 0.49, which is more than V3's whole-year −3,335 kWh. Only the knob is dead.
- Andy, 2026-12-14: _"we still don't have any other way of easily and quickly moderating cooling loads for ground coupled elements, so I still want to lean on Capacitance to help with that."_

**The rule** (Andy 2026-12-16, #289; the prototype was `ed84ca7`):

- `CoolingISO52016.groundCoolingOf` sets Static to take none of the ground rows' summer credit.
- Capacitance takes i_21 / 50 of it; 50 % or more takes the whole credit, which is equilibrium.
- A ground warmer than the setpoint stays a gain. Heating is untouched.

Measured:

|                                   | Bills `k_10` | TEUI on `main` | TEUI with the prototype                |
| --------------------------------- | ------------ | -------------- | -------------------------------------- |
| Case 01 (Capacitance 50)          | 93.1         | 92.4           | 92.4 (Static or 0 %: 93.0; 25 %: 92.7) |
| The other 11 Capacitance-50 cases |              | unchanged      | unchanged                              |
| 05 (Static, Target)               | 79.6         | 81.0           | 82.6                                   |
| 06 (Static)                       | 103.2        | 103.6          | 106.9                                  |
| 07 (Static)                       | 104.6        | 105.5          | 114.4 (Capacitance 25 %: 109.5)        |
| 12, both files (Static)           | 57.8         | 62.1           | 65.3                                   |

The Static cases were calibrated with the whole ground credit in, because their Static did nothing after #134. Rewiring alone moves them away from their bills (§7 Q4). Ruled 2026-12-16 (_"yes, rebase it and set the five to Capacitance 50"_): the five files' `h_21` reads Capacitance (05's Reference already did), `i_21` stays 50, and every calculated value in both models is as on `main`. Only S03's Ground Facing CDD `h_22` shows the change: −1,680 in place of 0, unfloored as V3's own Capacitance gave it. The 140 kit's cases are all Capacitance 50, so they do not move.

### 4.4 S04, Actual

- The bills (`d_27`, `d_28`, `d_30`) reach only S01's Actual column (`k_6`, `k_8`, `k_10`).
- They also reach `j_8`, `j_10` and `m_6`, which read Actual only when S02's `d_14` is Utility Bills.
- Propane (`d_29`) and wood (`d_31`) also reach the Target (`h_29` = D29, `h_31` = D31, as in the workbook). Andy, 2026-12-14: intentional, _"I don't want to open that whole can of worms, but I know the issue and it is intentional."_

**Under each engine** (Phase 3 step 3, 2026-12-16, #299). Each fuel's bills convert to ekWh (`f_27`–`f_31`: gas at
`Fuels.js`'s 10.6751 kWh/m³, propane 14.019 kWh/kg, oil 10.2 kWh/L, wood 1,000 kWh/m³), as the model's fuels do
(`j_27`–`j_31`), and each TEUI is its ekWh over `h_15` (Andy: _"By Normalized I meant fuels all convert to a common
ekWh for TEUI purposes"_; per area only, the bills are not weather-normalized). The graph upstream of `k_6`, `k_8`
and `k_10` holds no engine input: the bills, S06's renewables and green gas, `h_15`, `d_14`, `h_12`, `h_13`, `i_41`,
the emission factors and the province. Case 11, each bill +10 % under Static, Monthly and Hourly: the Actual column
moves alike under all three (gas: `k_10` 518.5 → 552.4); the engine moves only the Target (`h_10` 503.7 / 527.7 /
522.3) and so S15's ratio `l_144`. `d_35` (primary energy) and `l_34` (nuclear waste) read the bills under d_14's
Utility Bills, the model's electricity under Targeted Use, as S01's `j_8` / `j_10` / `m_6` do.

One leak: S15's **`l_141` Σ Other Energy Costs** priced the bills (the workbook's `L13*D28 + D29*L14 + L15*D31 +
L16*D30`), while `d_141` / `h_141` beside it price the model's electricity, so the row mixed the two and no engine
moved it. Andy, 2026-12-16: _"yes l_141 prices the model"_. Now it prices S04's Target volumes `h_28`–`h_31` at
S02's prices. Case 11: $179,992 (the bills, every engine) → $186,851 Static, $199,982 Monthly, $197,134 Hourly.

`test/witness/engine-reads.cjs` now fails a bill (`d_27`–`d_31`) that moves a Target output (S01's `h_`, the Target's
energy, emissions and costs, F280), propane and wood listed as ruled; `g_32` is the bills' own subtotal. Cases 01 and
11, every engine: ALL PASS.

### 4.5 Case 01's systems

Andy, 2026-12-14, on case 01's first year:

- an enthalpy (ERV) ventilation system;
- radiant slab cooling down to 15 °C, with no condensate;
- the slab driven by the same Mitsubishi City Multi heat pump;
- no commercial kitchen and no dishwashers.

So the F280 latent load that O4 counts as energy was not physically spent. Its summer energy is sensible slab cooling plus events. Recalibrating case 01 is open; it belongs to Static.

## 5. The Engine (Phase 1, built 2026-12-15, branch `O4-engine`)

- **The menu** (`js/objective/engine-menu.mjs`): Engine, between Edit and View, names the model on screen (Target
  model / Reference model) and checks its engine. Choosing sets that model's F280 Mode and S10 method with it, then its
  engine. Leaving Monthly or Hourly returns S10 to the Static method the model ran, else S10's default (NRC 40 %),
  said; F280 Mode set Off is said.
- **The rules** (`EnergyNodes.js`, `window.TEUI.Engines`): the input `building.engine` (legacy `engine`, per model,
  default Static). TED (`m_128`) refuses by name a model whose S10 method or F280 Mode its engine does not run, so a
  file or a copy is never set to fit.
- **The page:** S10's `d_80` offers only the engine's methods (one, fixed, under Monthly and Hourly); S21's F280 Mode
  is fixed Off outside Static. A value the engine does not run stays shown, marked, with the reason on the cell.
- **The file:** the CSV carries `building.engine`; a file without it takes its S10 method's engine (every case study
  opens Static; the 140 kit's cases open Monthly). Copy from Target copies it with `d_80`.
- **Unchanged:** parity `ALL MATCH`; the F280 run byte-identical; the bills (`hourly-phase3.cjs`) and the 140 kit's
  cases-angle identical to `main`. Witness: `test/witness/engine-menu.cjs`.

## 6. Phase breakdown

| Phase | Scope                                                                                                                                             | Status                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 0     | Andy rules the engines                                                                                                                            | done 2026-12-15                                               |
| 1     | The Engine menu, fixing S10's method and F280 Mode, with no engine change (§5)                                                                    | built, `O4-engine`                                            |
| 2     | Grey each engine's unread inputs, from the reachability script run per engine, kept as a witness                                                  | run 2026-12-15: no grey (§6.2)                                |
| 3     | Static: rewire the duds (§4.2), capacitance first (§4.3, Q4). The side-by-side check against #134 (Q6) and reading the Actual column (§4.1)       | done 2026-12-16 (#289–#299)                                   |
| 4     | Monthly: what it reads of S03, S10 and S13, ruled input by input                                                                                  | done 2026-12-16 (#300–#307)                                   |
| 5     | Hourly's own: cooling and latent hour by hour (V9 when Kieran answers), and the thermostat, venting (#265) and mass with no other engine's inputs | cooling done 2026-12-17 (V9, §6.5); latent hour by hour later |

### 6.1 Phase 2: how to find what each engine reads

**No isolation of the graph per engine is needed for it.** The engine already decides which branch runs (`d_80` picks
the heating node; `heating.hourly` computes nothing off its method). What Phase 2 needs is the list of inputs each
engine leaves unread, and **the graph's declared edges cannot give it**. A node declares every input any branch may
read: `energy.ted.balance` depends on `heating.hourly` under every engine, so S03's thermostat (`l_23`) "reaches" S01
under Static too. The reachability trace (§4.2) found inputs that reach nothing under any setting; per engine it would
miss every branch-dead input.

So the method is a **sensitivity run, O4 against itself**: for each engine, on a few cases (01 Static; a Part 9 F280
file with F280 Mode On; a 140 kit case on Monthly and on Hourly), set the engine, then edit every input the way
`v3-side-by-side.cjs` does (its DOM editing and restore can be reused; it is on #266's branch
`O4-v3-side-by-side`, not on `main`: `git show origin/O4-v3-side-by-side:test/witness/v3-side-by-side.cjs`), and record whether TED, cooling, TEUI or any
S01 value moves. An input that moves nothing under an engine is greyed under it, using the engine's own predicate,
with the reason on the cell (as `l_23` is: `Section03.js` `updateThermostatUI`).

- Expect, from §4.2 and §3: Static leaves `l_23` and `d_80b` unread. Monthly and Hourly leave F280 Mode's inputs and
  the NRC / PH utilisation unread. S03's capacitance (§4.3) is read since Q4 (#289).
- The 140 kit's cases (`../ASHRAE140-private`, private, never committed) need the test climates:
  `src/core/ClimateTestSites.js`, `climate/stations/a140-*` and its `<script>` line in `objectivepro.html`, on main
  since 2026-12-15 (O4-140 Q13, superseded).
- The gates after any `src/` change are in `CLAUDE.md` and `test/witness/README.md` (parity `ALL MATCH`; the F280 run
  and the 140 kit need the private folders beside this repo).
- Keep the run as a witness (`test/witness/engine-reads.cjs`), so a later change that wires or unwires an input shows.
- An input unread under every engine is a dud for Phase 3, not something to grey.

Graph isolation per engine (engine-gated nodes and their own inputs) belongs to Phase 5, when Hourly computes its own
cooling and latent.

### 6.2 Phase 2's run (2026-12-15)

`node test/witness/engine-reads.cjs` (default: case 01 under Static, Monthly and Hourly; case 03 F280 under Static
with F280 Mode Off and On, Monthly and Hourly; about 1 1/2 hours at `--jobs 6`). Every input the page shows is edited
through the page and put back; it reads S01, TED, cooling, the emissions and cost totals, S21's design loads and the
Reference's totals. An input on an empty opening or assembly row is tried again with the row given 10 m².

**Engine-dependent on these two buildings** (read under one engine, not another):

| Input                                                | Case 01        | Case 03                        | Its code path                                                                                                                                                 | Grey?          |
| ---------------------------------------------------- | -------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| S03 `l_23` Thermostat Senses                         | Hourly only    | Hourly only                    | the hourly balance only                                                                                                                                       | already greyed |
| S11 `c_94`, `c_95*` below-grade type                 | Hourly only    | `c_94` all; `c_95` Hourly only | S11 hosting (a wall below grade takes a window, a slab not), S19's drawing, S21's F280 summary areas, BASESIMP's walls / slab split (`TransmissionLossNodes`) | **no**         |
| S03 `h_20` Climate Timeframe                         | Static only    | Static only                    | Future swaps HDD to 2021–2050, which moves the climate zone and with it cooling's N-factor under any engine (`CoolingNodes` note)                             | **no**         |
| S03 `m_19` Cooling Season Days                       | Static, Hourly | Static only                    | Static's seasonal split; Hourly's summer for S10's summer % (`HourlyBalance`); the lighting season and `d_25` under any engine                                | **no**         |
| S09 `g_68` Gains Schedule                            | Hourly only    | all three                      | the lighting season, under any engine, for a schedule that follows the dark                                                                                   | **no**         |
| F280 Mode On: `d_64`, `d_66`, `d_68`, `g_67`, `g_68` | –              | unread with F280 On            | F280's own gains replace S09's                                                                                                                                | already greyed |

Andy said yes (2026-12-15) to greying `c_94` / `c_95*` under Static and Monthly and `h_20` under Monthly and Hourly;
the code paths above came after, and the greys were not built. **A sensitivity run gives candidates, never a grey by
itself:** two buildings cannot show an engine never reads an input, and outputs the run does not watch read it.

**Future weather.** Andy, 2026-12-15: _"ECCC has published full hourly sets for future weather scenarios which we can
leverage in future."_ That is the fix for `h_20` under Monthly and Hourly: a station's future hourly year, not a grey.

**Faults** (the witness fails on them):

- `d_51` Water Heating System Type: a Target edit moved the Reference (S01 `e_6`, `e_8`, `e_10`, `ref_j_32`,
  `ref_k_32`), under every engine. **Cause:** S07's `handleDHWSourceChange` reset the D.3.2 efficiency and wrote it to
  both `d_52` and `ref_d_52`, whichever model was on screen (V3's code; andy-rnd has it too). Case 03, Target Electric
  → Gas: `ref_d_52` 100 → 90. Its "not back" on case 01: the heat pump kept Gas's 90 % as a COP, unchecked against
  100–450 (Gas and Oil are checked against 50–98). **Fixed** (Andy 2026-12-15, _"yes to both, fix d_51"_; branch
  `O4-dhw-reference`): `d_52` is written for the model on screen only, and a heat pump's kept value outside 100–450
  becomes 300. Andy: _"As long as we can have model independence and sensible values restore when systems are changed
  on Target or Reference sides."_ `engine-reads.cjs --only '^d_51$'` ALL PASS; parity ALL MATCH; F280 0 differences.
- `d_113` Primary Heating System Type (case 01): putting it back does not return the model. **A ruling, not a
  fault** (Andy 2026-12-15): leaving the heat pump makes its cooling Separate Cooling at the standard's COPc
  (2026-11-18), and back on the heat pump that cooling stays (case 01 `h_10` 92.4 → 89.4). The witness lists it as
  _ruled_ when the page holds Separate Cooling (`RULED_NOT_BACK`).
- S11 `ch_` hosts: "No host" kept the host's facing in S10; the window's own orientation was lost. Fixed in **#271** (merged).

**Read by no run on either building** (43, Phase 3's list, or idle in these two cases): capacitance `h_21` / `i_21`,
`k_120`, `k_45`, `d_59` / `i_59`, `d_21` (greyed), `d_26` (greyed on a slab), `g_109` (greyed), `l_22` Elevation,
`cf_85` / `cf_87` (roof and floor facing), `e_12`, `l_63` / `m_63`, `d_96`, `g_112c`; the prices and emission
factors of fuels neither burns (`l_13`, `l_14`, `l_16`, `l_28`–`l_31`), `j_115`, `j_116`, `d_142`, `e_50`, `l_33`;
S08's IAQ targets `d_56`–`d_58`; S19's drawing `d_150`, `d_151`, `d_158`–`d_160`; F280's record `f280_attest`,
`f280_cert_type`, `f280_*_assumed`, `f280_front_facing`; `i_17`.

### 6.3 Phase 3: the 43, sorted (2026-12-16)

A first sort, from each input's name and a search of its code; each is read in full when its turn comes.

| Group                                                    | Inputs                                                                                                                    | Count | Action |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----- | ------ |
| Done                                                     | `h_21`, `i_21` (Q4, #289); `k_120` (#290), `k_45` (#292), `d_59` / `i_59` (#294), `l_22` (#295), `cf_85` / `cf_87` (#296) | 9     | –      |
| Already greyed where they do not apply                   | `d_21`, `d_26`, `g_109`                                                                                                   | 3     | –      |
| Idle in cases 01 and 03 only: a fuel or system they lack | `l_13`, `l_14`, `l_16`, `l_28`–`l_31`, `j_115`, `j_116`, `e_50`, `g_112c`, `l_63`, `m_63`                                 | 13    | –      |
| Read by outputs the run did not watch                    | `l_33` (nuclear waste), `d_142` (S15), `d_96` (embodied carbon), `e_12` (S13's 62.1 check, #298)                          | 4     | –      |
| Records, not calculation inputs                          | `i_17`; five F280 record fields; S08's `d_56`–`d_58`; S19's `d_150`, `d_151`, `d_158`–`d_160`                             | 14    | –      |
| Read by nothing                                          | none                                                                                                                      | 0     | –      |

**`k_120` Unoccupied Setback** (Andy 2026-12-16, #290). Read by nothing in O4 or V3: the by-Schedule ventilation
methods ventilated the occupied hours only, a 100 % setback whatever was typed. Andy: _"The setback is meant to
reduce ventilation rate when unoccupied (ie. 12hrs of a 24hr day or as set in g_63) by the percentage set by the
user ... It should grey when ventilation is not a 'By Schedule' method, but be on otherwise, for the static engine at
least, maybe monthly and hourly will set this in a smarter way?"_; _"Setback is the typical term."_ Now `d_120` =
rate × (occupied + (1 − `k_120`/100) × unoccupied) / 8,760 under the by-Schedule methods, read by every engine
through `d_120` until Phases 4 and 5 take it by the hour; greyed under the Constant methods, its reason on the cell.

| Case                    | Method               | `k_120`      | TEUI before | After | Bills |
| ----------------------- | -------------------- | ------------ | ----------- | ----- | ----- |
| 01, assembly            | Volume by Schedule   | 90 %         | 92.4        | 94.8  | 93.1  |
| 09, recreation (Target) | Occupant by Schedule | 80 %         | −0.2        | 3.6   | 0     |
| 11, community centre    | Volume by Schedule   | 10 % → 100 % | 503.7       | 503.7 | 508.5 |

Case 11's 10 % was typed while the field was inert; read as a setback it ventilates at 90 % all night (TEUI 909.8),
so it is set to 100 %, the ventilation it was calibrated with. Case 01 (the Alexandria event centre) keeps 90 %, its
real setback: its bills fit at 97 % (TEUI 93.1), but Andy, 2026-12-16: _"let's do steps of 10, as 94.8 is the 'good
enough' w/o overfitting. 90% is the project's real setback but the actual scheduled hours are not on a clock, it's a
wedding centre so they are all over the place."_

**`k_45` Green Natural Gas** (Andy 2026-12-16, #292: _"green gas carbon only"_). `i_45` (its energy) was read by
nothing in O4 or V3. Now S06's green gas offsets the carbon of S04's gas rows, Actual `g_28` and Target `k_28`, no
more than the gas burned (an excess is said in red on the cell), and never their energy: TEUI does not move. (WWS
electricity, `i_44`, is subtracted from the electricity row's energy, as the workbook does.) No case study carries
green gas.

**Natural gas energy content, one value** (Andy: _"The Actual row value should be a single source of truth"_):
`src/core/Fuels.js`, 0.0373 GJ/m³ × 277.7778 = 10.3611 kWh/m³, S04's Actual row's, read by every node. Before,
S13's `h_115` took 10.36 and S06's green gas and the fuel tables 10.3321 (Bullfrog Energy's figure, Andy). Case 11's
heating gas moves 0.01 %. The official Canadian values, asked by Andy (_"Can we provide an NRC or Building Code or
other official Canadian reference value"_):

| Source                                                                                  | As printed                                  | kWh/m³ |
| --------------------------------------------------------------------------------------- | ------------------------------------------- | ------ |
| Canada Energy Regulator, Energy conversion tables                                       | 1.0 m³ = 0.0373 GJ ("Based on 1000 Btu/cf") | 10.361 |
| NRCan Energy Fact Book 2023–2024, Annex 1 ("Typical values")                            | 1,000 m³ of natural gas = 38.3 GJ           | 10.639 |
| ENERGY STAR Portfolio Manager, Thermal Energy Conversions (Aug 2015), Canadian property | cubic meters × 36.425 = kBtu                | 10.675 |

Portfolio Manager's Canadian figure cites Statistics Canada's Report on Energy Supply and Demand (Text Table 1.1,
2009). The 0.0373 GJ/m³ is a 1000 Btu/cf convention, about 3 % under the two Canadian statistics. The emission
factor `l_28` (g/m³) is per volume, so the choice moves energy, not the bills' carbon.

**Decided** (Andy 2026-12-16, #293: _"yes switch gas to StatCan's value, be sure comments show the decision"_):
`Fuels.js` now holds Portfolio Manager's Canadian 36.425 kBtu/m³ = 10.6751 kWh/m³ (Statistics Canada), the decision
and its history in its header. The model's gas energy is unchanged, so its m³ are 2.9 % fewer and its gas carbon falls
by as much; the bills' m³ are 3.0 % more energy, so the Actual TEUI rises where gas is billed:

| Case | Target TEUI `h_10` | Actual TEUI `k_10` (bills) | Target carbon `h_8` |
| ---- | ------------------ | -------------------------- | ------------------- |
| 06   | 103.6 (no change)  | 103.2 → 104.7              | 13.0 → 12.7         |
| 07   | 105.5 (no change)  | 104.6 → 105.1              | 9.1 → 9.0           |
| 08   | 125.0 (no change)  | 120.7 → 122.2              | 12.9 → 12.7         |
| 11   | 503.7 (no change)  | 508.5 → 518.5              | 75.5 → 73.5         |
| 13   | 188.5 (no change)  | no bills                   | 11.7 → 11.4         |

Case 06 now models under its bills (103.6 against 104.7; it sat over, 103.2); case 11's shortfall widens (503.7
against 518.5, was 508.5); 07 and 08 stay over. Not refitted.

**`d_59` / `i_59` S08's RH targets** (2026-12-16, #294). `i_59` (cooling season) is the cooling's indoor state
only under A.5.2's "Target RH" basis (`g_59`): there the latent load and free cooling's drier test take it (case 01:
cooling 64,617 → 86,872 kWh at 45 %). Under "F280 50%", every case study's basis, they take CSA F280's Hi, 9.3 g/kg
(24 °C / 50 %), and `i_59` moves only S08's ✓. So it is greyed under F280, per model, its reason on the cell: a
display rule, no value moves. `d_59` (heating season) is a target S08 checks against 30–60 %, as the CO2, radon and
TVOC targets are: nothing in O4 humidifies, so it stays live and unread by the engines.

**`l_22` Elevation** (2026-12-16, #295). The city's elevation from the climate table, drawn as a cyan input: no engine
read it and no file carried it (FileHandler leaves it out), so a typed value moved nothing and was lost on save. Now a
plain readout of the city's value, its help text saying the calculations take air at sea level. No value moves.
Every engine's air ρc is 1.21 kJ/m³K, sea level (`VentilationNodes`, `CoolingISO52016`, `HourlyBalance`); the station's
own elevation is read only by free cooling's drier test under S08's Target RH basis (`ClimateStation.pressureAt`).
Reading the elevation into ρc (× e^(−z/8400)) would take ventilation and infiltration down about 1 % at Alexandria
(80 m), 4 % at Huntsville (335 m), 12 % at Calgary (1,084 m), and 20 % at ASHRAE 140's Colorado Springs (1,873 m),
whose infiltration 140 gives already adjusted for altitude, for tools that do not correct air density (O4-140,
§12.2.1.7): the 140 kit would then take the unadjusted rate. Not ruled; a calculation change for Andy.

**Air density switch, S03 `m_22`** (Andy 2026-12-16: _"This should be a switch - for the 140 scenarios - we calibrate
for it"_; _"yes to the switch"_). Beside the elevation, the model's own, set by the user under every engine: **Sea-level
air** (the default, and every file without it: nothing moves) or **Site air**, the air at the weather station's
elevation (`climate.airDensity.ratio` = `ClimateStation.pressureAt(elev)` / 101,325; the station's, since the engines'
weather is its). Every OBJECTIVE air flow's heat takes the ratio: ventilation `d_121`, infiltration `i_103`, and
Monthly's and Hourly's ventilation, leakage and latent terms (`b.airDensity`); F280's own sheet (S21) keeps sea-level
air. A station without an elevation is refused, never sea level in its place. In S03, not S12: elevation is the site's,
and the switch reaches S13's ventilation as much as S12's leakage. Case 14 (Huntsville, station 282 m, ratio 0.967),
Site air on the Target: `d_121` 157,213 → 152,024 kWh, `i_103` 38,309 → 37,045; Hourly heating `d_127` 47,567 →
45,342; the Reference stays on sea-level air. The 140 kit keeps Sea-level air (140's infiltration is already adjusted).

**`cf_85` / `cf_87` Roof and floor facing** (2026-12-16, #296). Not duds: a row's facing is read for a wall only
(the cooling's opaque solar, `CoolingNodes`; F280's sol-air term, `F280ComplianceNodes`; S11's hosting), and S11 already
hides the facing select on any row whose type is not a wall (`Section11` sync, `display: none`). Rows 85 and 87 are Roof and Exposed floor by default, as in the run's case 01, so their selects were hidden, and the witness edited them anyway. Fixed in the
witness: `engine-reads.cjs` skips a select its section hides itself. Rerun on case 01, Static, `--only '^cf_'`: 10
facings edited (row 86 and the slot rows 87a–i, walls), all read; `cf_85` / `cf_87` no longer listed. No page change.
A pitched roof's facing (its solar by azimuth and tilt, ISO 52010-1 takes both) is not modelled: S11's roof is
horizontal.

**`e_12` the ASHRAE 62.1 space type** (2026-12-16, #298). Not a dud: it picks 62.1 Table 6.2.2.1's row for the
required outdoor air Vbz (`ventilation.requiredOutdoorAir`), which S13's `m_119` (delivered over required) and its ✓
`n_119` read. No engine reads the requirement: every engine ventilates at what S13's method delivers (`d_120`), so the
witness, watching energy, saw nothing move. Case 01, every one of the 35 Assembly space types: `m_119` 202 % (pool and
deck) to 933 % (auditorium seating), all ✓; `d_120` 3,293 kWh and `h_10` 94.8 throughout. It is already greyed where
62.1 does not set the requirement: a residence under a Part 9 standard, of 3 storeys or fewer and 600 m² or less a
storey, with 5 bedrooms or fewer a unit, takes OBC Table 9.32.3.3's fan minimum (`VentilationRates.fieldsInEffect`,
the predicate the check reads). No page change.

**Case 02 against its bills, Hourly** (2026-12-15, Andy's monthly bills: Thermal Review 005, 2019). Only Nov 2018 –
Feb 2019 have the finished envelope; there are no later bills. The model (the hourly year's heating need, efficiency 1,
plus DHW by days and S09's monthly plug, light and equipment) is 0.57 of the bills over the four months (Monthly ISO
0.54). Winter 2018–19 at ECCC's Collingwood station (6111792) was 4 % colder than the CWEC year over the four months
(November 22 %): about 640 kWh of the 7,900 kWh gap. The rest is the first winter (slab drying, 29.4 °C supply,
the ERV) or the model; four months cannot say which. The case's annual "bills" (`k_10` 103.5) are the report's
estimate, July–December mirrored, construction months included. Case 01 stays the bill witness.

**A window's overhang under Static** (2026-12-17, branch `O4-static-seasonal-shade`; Andy: _"yes build the Static
seasonal shade on its own branch"_). An overhang (S10's H and D on a window row) wrote F280 Annex A's figure into
the row's Summer Shading % (`h_73`–`h_78` and the added rows), and the Static methods held it through the whole
cooling season. Annex A's figure is the shade at the design hour, which F280's peak gain wants; over a season the
same overhang shades less (lower sun in the shoulder months and off noon, and the sky's diffuse light gets under
it). At the default case's south window (W 2 m, H 1.5 m, D 0.6 m, 0.2 m above the head) Annex A gives 65.9 % and the
cooling days give 40.0 %.

- **Now:** under the NRC options and the PH Method, the cooling year (`cooling.iso52016`, which S10's `k_73`–`k_78`
  and S13's cooling rows read) takes, for a window with an overhang on a compass facing, the mean over S03's cooling
  days (`m_19`) of the overhang's own shade on the station's sun: `WindowShading`, the geometry Monthly and Hourly
  take month by month and hour by hour (`CoolingNodes` `staticSummerOf`). No fins: they stay the ISO paths'.
- **The field keeps Annex A's figure**, and F280's peak gain reads it as before: the design loads do not move. The
  slider shows the cooling-days figure, locked, its hover giving both.
- **Not touched:** the heating side. Static's gain factors take the winter % as held; an overhang's winter shade is
  still Monthly's and Hourly's only.
- **Refused by name**, the cooling year Unavailable: an overhang on glass with no W or H, cooling days outside 1 to
  365, a station whose solar hours do not load. A facing with no compass direction (Average, a skylight) has no
  figure from Annex A or the geometry: its slider stays the user's, as before.
- **Found on the way, not changed:** Mirror Geometry carries an overhang's H and D to the Reference at once, but
  the Reference's field takes Annex A's figure only at the next file open or city change. The Reference's cooling
  year now reads the dimensions themselves, so it no longer waits; the Reference's F280 peak gain still reads the
  field.
- **No case study moves** (none states an overhang): parity ALL MATCH; the 18 case studies through
  `hourly-phase3.cjs`, 0 figures differ, every bill ratio as it was; the F280 run's losses and gains unchanged.
  Witness: `test/witness/static-overhang.cjs`.

### 6.4 Phase 4: Monthly (2026-12-16)

The run: `engine-reads.cjs --only` S03 rows 19–24, S10 rows 73–80 and S13 rows 113–124 (336 inputs), cases 01, 03,
11 and 14 under Static and Monthly.

**Capacitance** (`h_21`, `i_21`). Monthly and Static share the monthly cooling, so both read it by #289's rule; so
does Hourly, whose cooling is still monthly, until Phase 5. Heating is untouched under every engine. Case 01:

| Engine  | Capacitance 50: cooling, TEUI | 25 %         | 0 % or Static | TED, any setting |
| ------- | ----------------------------- | ------------ | ------------- | ---------------- |
| Static  | 64,617 kWh, 94.8              | 65,687, 95.0 | 67,017, 95.3  | 103,500          |
| Monthly | 64,305, 83.1                  | 65,363, 83.4 | 66,680, 83.7  | 43,112           |
| Hourly  | 64,305, 83.3                  | 65,363, 83.6 | 66,680, 83.9  | 44,096           |

Ruled (Andy 2026-12-16, _"yes to both"_): Monthly keeps it, no code change. And Static greys `i_21` and keeps its
value: V3 wrote 0 there, so a round trip through Static came back at 0 % (the witness's "not back", every case and
engine). No value moves (Static reads none of it); the grey follows the model on screen.

**`h_20` Climate Timeframe**, unread under Monthly on all four cases. Its code path: Future swaps S03's HDD
(`d_20`) for 2021–2050's. Under Monthly the weather stays the station's present CWEC year, and HDD reaches the
monthly balance only by the climate zone (`j_19`) that keys S12's N-factor (`g_110`). The N-factor's zone groups
are ≤ 4, 5–6 and ≥ 7: Future changes the group in 94 of 677 cities (the zone in 265), none of them the four cases'.
Where it does, Future moves the infiltration and nothing else: case 01 moved to 100 Mile House (zone 7.1 → 6),
Monthly, `g_110` 19.40 → 16.70, TED 56,594 → 59,134 kWh, TEUI 72.1 → 72.5, a higher figure for a warmer future.
Everything else Future moves under Monthly is shown, not read: S10's zone gain factors (`m_73`…), S11's and S12's
HDD columns, S13's `d_121`, S14's `d_131`. The fix for a future year stays ECCC's hourly sets (§6.2).

**`m_19` Cooling Season Days**, unread under Monthly on all four cases. Its code path: Static's seasonal split
(S09's `i_` column, S10's `e_80`, S11's ground rows, `d_22`, `h_22`, `d_25`), Hourly's summer for S10's summer
shading % (`HourlyBalance`, only where a row's summer and winter % differ), and S09's lighting season's heating
share, which only the split reads; the monthly profile S09 hands the balance does not depend on it. No path reaches
the monthly balance. `h_20` and `m_19` are shared by the two models (G), each of which has its own engine: a grey
must wait until neither model's engine reads them.

Ruled (Andy 2026-12-16, _"yes to h_20 and m_19"_):

- **`h_20`**: under Monthly and Hourly the N-factor takes the present HDD's zone (`climate.zone.present`,
  `VolumeMetricsNodes` `g_110` by `building.engine`); Static keeps S03's zone, Future's when `h_20` says so. S03
  greys `h_20` when neither model runs Static. 100 Mile House, both models Monthly, Future: `g_110` stays 19.40,
  TED 56,594. On Present the two zones are the same lookup, so no file on Present moves (parity ALL MATCH; case
  09, the one case file on Future, runs Static). Superseded the same day: the N-factor no longer reads S03's zone
  under any engine (below, **S12's N-factor from the station**), and `climate.zone.present` is gone; `h_20` stays
  greyed when neither model runs Static (Static's HDD reads it).
- **`m_19`**: greyed when both models run Monthly; no calculation change.

**S12's N-factor from the station** (`g_110`, Andy 2026-12-16: _"yes to the LBL zone by location, and the user should
not set this zone, it should be hardcoded because more than a few users confused n-Factor zones with thermal zones
... we have hourly data with wind ... can we 'roll our own' table if the formula and climate zone is known? Rather
that relying on a flaky map?"_; then _"perfect, keep going"_).

- Source: M. H. Sherman, "Estimation of Infiltration from Leakage and Climate Indicators", Energy and Buildings 10
  (1986) 81–86, LBL-21463. Eq. 11: N₀ = 14 / s̄, s̄ the year's mean specific infiltration of the LBL model (Eq. 4),
  √(f_s² ΔT + f_w² v²), with his typical house (Eq. 5: f_s 0.12, f_w 0.13), ΔT from 20 °C. Eq. 12: N = N₀ × Table 1's
  height (1.0, 0.9, 0.8, 0.7 for 1, 1.5, 2, 3 storeys) × Table 2's shielding (1.2, 1.0, 0.9). His Fig. 1 map's
  bands (13–16, 17–19, 20–22, 23–26) have midpoints 15.5 / 18.5 / 21.5 / 24.5, the workbook table's Normal 1-storey
  column: the table is Eq. 12 on the map.
- Built: `tools/climate/build_station_files.py` computes N₀ once per station from its hourly year and writes it into
  `ClimateStations.js` (`lblN0`, `lblN0From`), the two ASHRAE 140 sites by `tmy_sites.py`. `g_110` = N₀ × height ×
  shielding; S12's `i_110` (was V3's "Ae₁₀ Zone" 1 / 2 / 3, taken for a thermal zone) shows N₀. No zone, nothing for
  the user to set; the present year under every engine, so `h_20` no longer reaches it.
- The wind must be an open site's, as Sherman's airport weather was. A sheltered station's calm reads as a calm
  climate: HAMILTON RBG CS (mean wind 2.1 m/s) gives N₀ 27.9, HAMILTON A, 13 km off (4.5 m/s), 18.7. So a CWEC
  location takes N₀ from the nearest airport station (a CWEC name ending "A"; 116 of 564), a NASA POWER location
  its own (a gridded model's 10 m wind). Over the 679 locations N₀ runs 13.4–26.8, median 19.4 (the stations' own:
  11.3–33.9); Sherman: _"for most of North America lies between the values of 17 and 23"_. Regina 16.5, Iqaluit
  15.2, Vancouver 21.4, Montréal 19.0: the prairies and the Arctic lowest, the coast highest, as his map has it.
  Huntsville takes TORONTO BUTTONVILLE A, 124 km: the MUSKOKA station is at an airport, but its CWEC name has no "A".
- The case studies, Static, `main` → this change (TED; TEUI): 01 −0.5 %, 94.8 → 94.7; 02 −0.8 %, 103.2 → 102.8;
  03 −0.4 %; 04 −0.1 %; 05 +0.7 %; 06 −2.3 %; 07 −3.9 %, 105.5 → 105.0; 08 −5.5 %, 125.0 → 124.6; 09 −0.1 %;
  10 −0.5 %; 11 −0.3 %, 503.7 → 502.8; 12 −2.3 %; 13 0.0 %; 14 −6.4 %, 147.0 → 146.6. Parity records it under
  `lbl-n0-station`.
- Above 3 storeys: Sherman's three heights follow H^−0.318 closely (0.88, 0.80, 0.70 against his 0.9, 0.8, 0.7). The
  workbook's straight line (0.6, 0.5, 0.4 at 4, 5, 6) lies between that curve (0.64, 0.60, 0.57) and a single zone
  driven by stack alone (H^−0.5: 0.50, 0.45, 0.41), so it errs toward more infiltration; past 6 it would cross the
  stack bound and reach 0 at 10. Kept to 6 (a taller building reads as 6) until the stub in §7.
- The witness still lists both as candidates under Monthly (and `h_20` under Hourly) on runs whose Reference is
  Static, as filed: there the Reference reads them, so they stay ungreyed.

**`i_122` Latent Load Method** (Andy 2026-12-16, _"go ahead with i_122 under Monthly"_): read under every engine
alike, because the three share the monthly cooling, and S21's design latent reads it whatever the engine. Case 01,
cooling need `d_129` and TEUI by method:

| Engine  | F280             | OBJECTIVE | ASHRAE 140  |
| ------- | ---------------- | --------- | ----------- |
| Static  | 64,587 kWh, 94.7 | the same  | 6,823, 79.5 |
| Monthly | 64,274, 83.1     | the same  | 6,728, 67.9 |
| Hourly  | 64,274, 83.3     | the same  | 6,728, 68.1 |

The design latent (63,271 W; latent load factor 233 %) is the same under every engine, and 0 under ASHRAE 140. F280
and OBJECTIVE differ only where an ERV's LRE is credited at design (case 01's equals F280's). No change: Monthly
reads it as Static does. Case 13 (ASHRAE 140 in both models, 2026-12-06) has no cooling (`d_117` 0 under every
method), and its design latent is Unavailable: AIM-2's table stops at 3 storeys (the §7 stub).

**`l_122` ERV LRE and `l_123` ATRE**, read under Monthly as under Static (the Phase 4 run, cases 01, 03, 11, 14).
`l_123` moves only S21's F280 design cooling capacity, a sizing figure, whatever the engine; no change. `l_122` moves
the cooling where the unit is an ERV, but under ASHRAE 140 (`i_122`), which counts no latent load, it moved nothing on
case 14 and was not greyed. Ruled (Andy 2026-12-16, _"yes to both ... and the LRE grey"_): S13 greys `l_122` unless
the unit is an ERV and the latent method is not ASHRAE 140, per model, under every engine; no value moves (parity ALL
MATCH; the witness on S13 rows 120–123, case 14 Static and Monthly and case 03 Monthly, ALL PASS). The `i_122`
tooltip now says what each method counts, without the Part 9 / Part 3 sentence (#306; the 12-06 ruling stands in the
case files).

**Case 14's S10 window areas** (`d_73`–`d_78o`) and orientations (`e_73`…): traced, the witness's, not the model's.
Each is set by another field and locked for it, and the engine reads it by design: the area is S11's W × H × quantity
(stored to 4 places, 2.4084 m², shown 2.41), the orientation its host wall's or roof's. The witness took the lock for a
grey and typed into it; S10's typing keeps 2 places, so 2.4084 put back stored 2.41 and the outputs came back a hair
off (TED 93,180.97 → 93,181.02), which no user can reach. The witness now leaves a field set by another field
unedited (class `opaque-area-from-lh`, or "From its host") and edits its source: case 14's S10 rows, Static and
Monthly, ALL PASS.

### 6.5 Phase 5: Hourly (2026-12-16)

Andy 2026-12-16: _"start Phase 5"_. V9 (the hourly cooling) still waits on Kieran: andy-rnd #32 has no answer since
Andy's hold of 2026-12-13. **Venting** (#265, S10 G.3.1 `d_80b`) was rebased on main (five conflicts, both sides kept;
its witness now picks Hourly from the Engine menu) and merged on Andy's word: venting-input, parity, engine-menu,
thermostat, csv-round-trip, hourly-balance and stated-mass ALL PASS, F280's 45 cases identical. **Mass**: Hourly takes
S05's (`cmOf`: the typology, or `d_42` stated), as Monthly does; S03's capacitance reaches only the monthly cooling.

The run: `engine-reads.cjs --only` S03 rows 19–24, S10 rows 73–80, S13 rows 113–124 (282 inputs), cases 01, 03, 11 and
14 under Monthly and Hourly: ALL PASS. Hourly reads what Monthly reads, plus `l_23` (the thermostat, greyed under
Monthly) and, on case 01, `m_19` (S10's summer shading %, where a row's summer and winter % differ). Read by no run:
`d_21` (greyed), `h_20` (Static's only; no Static run) and `i_21`, the witness's step from 50 to 75 %: the credit stops
at 50 % (`groundCoolingOf`, V3's _"0-50% max."_) while the slider ran to 100. Ruled (Andy 2026-12-16, _"yes to the i_21
slider cap"_): the slider stops at 50; every case file holds 50, so no value moves (parity ALL MATCH; the witness
reads `i_21` under Monthly and Hourly on case 01).

**Heat Delivery** (2026-12-17, S13 M.1.7 `d_113b`, a new row under M.1.0; Andy: _"S13 is very busy but you may add a
row for this as a new line"_). How the heating gives its heat to the room: the method sets the share that goes to the
room air (shown beside it, M.1.8 `h_113b`), the rest being radiant, onto the room's surfaces. The hourly balance has
taken half and half for every building since it was written (`HourlyBalance` `F_H_C`, the EPB workbook's value); #313
made the share an option of the balance, and this row states it on the page.

| Method                            | To the room air |
| --------------------------------- | --------------- |
| Forced Air                        | 100 %           |
| Convectors (hydronic or electric) | 90 %            |
| Column Radiators                  | 80 %            |
| Panel Radiators                   | 70 %            |
| Radiant Slab (the default)        | 50 %            |
| Radiant Ceiling or Wall panel     | 33 %            |
| High-Temperature Radiant          | 10 %            |

- The shares are 1 − the emitter's radiant fraction, **after CIBSE Guide A's table of heat emitters, to be
  confirmed**: they were read from a secondary table that names no source, and the Guide itself has not been checked.
- The default is Radiant Slab, the half the balance always took, and a file without the field reads Radiant Slab: no
  figure moves (parity ALL MATCH; the 18 case studies through `hourly-phase3.cjs`, 7,515 figures, 0 differ; every case
  study under the Hourly engine in the page, both models, identical to main).
- Read by Hourly only (`heating.hourly` → `HourlyBalance.yearSet` `heatingConvective`), greyed under Static and
  Monthly by the engine's own test; Target and Reference each hold their own; a value that is no method is refused by
  name (TED Unavailable), never read as the default. Witness: `test/witness/heat-delivery.cjs`.
- Which share suits real buildings waits for the bills (Andy 2026-12-17: leave 0.5 until then). ASHRAE 140's test
  houses state Forced Air (§12.2.1.13).

**Partitions + Demising** (2026-12-17, S05 E.3.8 `d_42b`, a new row under the thermal mass; Andy: S05 gets a
_"Partitions + Demising"_ slider). The walls inside the envelope, as m² of partition and demising wall face (one face
of each wall) per m² of conditioned floor, 0 to 3. The hourly balance adds their surface, both faces, to the room
(`HourlyBalance` `partitionArea`, an option since #313); E.3.9 (`i_42b`) shows that surface, 2 × the ratio × the floor
area.

- **Surface only.** The building's heat capacity stays S05's class total (or its stated mass), spread over more
  surface. The walls' own capacity, summed from ABCD's assemblies, is later (Andy 2026-12-17: _"mass can wait until we
  have more buildings fully dressed in the case studies"_).
- **0 is the default**, and a file without the field reads 0: no figure moves (parity ALL MATCH; the 18 case studies
  through `hourly-phase3.cjs`, 7,515 figures, 0 differ; every case study under the Hourly engine in the page, both
  models, identical to main). No case study's file states a ratio yet: each one that gets a value has its bill ratio
  tabulated before and after, and Andy rules before a case file changes.
- Read by Hourly only (`heating.hourly`), greyed under Static and Monthly; Target and Reference each hold their own
  (Mirror Geometry carries it, with the floor area it is a ratio of); a value that is not a number from 0 to 3 is
  refused by name (TED Unavailable), never read as 0. Witness: `test/witness/partitions.cjs`.
- **What has been traced** (Take Off, dressed in ABCD): case 14, the four-storey Huntsville MURB, 1.49 (partitions
  0.82, demising 0.67), their capacity 2.6 times the exterior walls'. ASHRAE 140's test house states 0.67
  (§12.2.1.6). The house case studies are to be traced for a house figure. Until more are
  in, the page suggests no value by occupancy.

**V9, the hourly cooling** (2026-12-17, PR #322; the plan, rulings, measurement and proofs are O5-V9-COOLING.md).
Andy ruled it yes on 2026-12-17, with four rulings on how the cooling year runs and a fifth from its reads run:

- Under the Hourly engine the page's cooling (S14 `d_129`, `m_129`; S13 `d_123`, `h_124`, `m_124`; the cooling
  columns of S10 to S13; S15's cooling electricity) is `HourlyBalance.coolingYear`'s, through the node
  `cooling.hourly`; Static and Monthly keep the monthly balance, figure for figure.
- The cooling year runs with the windows closed where S13 has a cooling system (S10's Venting then acts on the heating
  year alone); the heat recovery is bypassed by the monthly balance's rule; the rows are the monthly rows scaled to
  the hourly need; a glazing row with no shading geometry takes S10's summer % on every day.
- **What Hourly reads changed in one place**: S03's capacitance (`h_21`, `i_21`) is the monthly cooling's alone, so
  under Hourly it is greyed and kept (ruling 5). `m_19` is read by the heating year only. `engine-reads.cjs` on S03,
  S10 and S13, cases 01, 03, 11 and 14 under Monthly and Hourly: ALL PASS.
- The case studies' bill ratios move by 0.023 at most, heating not at all; F280's 45 cases and 140's hourly cooling
  are identical to the release tag's (O5-V9-COOLING.md §6.5).

## 7. Open questions

### Still open

- ❓ **Q5.** Should Attawapiskat's CDD read 0 instead of 666? Recommend yes, and in the climate data, for every station
  with no cooling season.

### Feature stubs (recorded, not built)

- **Exact orientation** (Andy 2026-12-15, case 14): S10 takes one of eight facings, so Trust rounds a wall's
  bearing to the nearest 45° (`compassFacing`). Case 14's walls bear 127.4°, 217.4°, 307.4° and 37.4° and are read as
  SE, SW, NW and NE, up to 22.5° off. _"Exact orientation should be considered for proper analysis"_: the solar gains
  (ISO 52010-1 already takes any azimuth) and S21's F280 Annex A would read a wall's bearing in degrees, carried
  from Take Off's North Arrow. Not started; the eight bins stay until it is.
- **One North, kept in O5 and in Take-Off, Eh!** (Andy 2026-12-18, said in the ABCD.EARTH session and relayed here:
  _"We need to set a North in O5, and Take-Off, Eh! - I thought we did but it's probably in a feature list
  ssomewhere, then we have a single source of truth in both apps."_). What exists: Take Off's **North Arrow**
  parameter (`param_north_arrow_deg`, 2026-12-07; shown as CAD measures an angle, kept clockwise from the sheet's
  up), carried in the building description. OBJECTIVE's Trust import reads it once (`compassFacing` in
  `js/objective/pdf-bridge-import.mjs`), turns each drawn facing to the nearest of S10's eight, and does not keep
  it. So O5 has no North of its own: after the import only the eight words remain, a file made without Take Off
  has nowhere to state one, and the two apps can disagree without either showing it. The stub: O5 holds the North
  it was given as one stored value, saved with the file and shown, and it is the same value Take Off holds; with
  "Exact orientation" above, a row's bearing is then its drawn facing turned by that North. For reference,
  ABCD.EARTH holds one stored True North for a project, read by its sun and by every facing. Where the field sits
  in O5 (S02 or S03), and how the Reference reads it, are Andy's to rule. Not started.
- **A CO2 Sensor-Driven ventilation method** (Andy 2026-12-16: _"Occupancy based ventilation is meant to be driven
  by CO2 sensors, we should note that, I think right now it defaults to occupied hours. We could add a CO2
  Sensor-Driven method in the dropdown?"_). Today "Occupant by Schedule" is the per-person rate × occupants at the
  full rate through S09's occupied hours, less the setback (`k_120`) beyond them: nothing follows the occupancy
  within the day. Demand-controlled ventilation would follow the people present hour by hour (S09's schedules),
  so it is Hourly's to model (Phase 5); Static and Monthly would need a stated average. Andy, 2026-12-16: _"Then it
  would conform to schedules properly in an hourly system, but not for residences, only other part 3 type
  occupancies..."_: offered for Part 3 occupancies other than residential, not for dwellings. Not started.
- **S04's bills by period** (Andy 2026-12-15: _"an expanding toggle in S04's utility bill input fields to allow input
  of totals by month and where when the cell collapses it shows the total? This could facilitate user input but also
  give better insights... when users opt to share files with us"_). Ruled to record, not to build yet.
  - Why: an annual total cannot separate heating. The cohort's first pass (O4-140 §0, andy-rnd #32 Addenda 20–21)
    separated it only where monthly bills were on disk: case 01 by winter's excess over its April–May daily load,
    case 02 and case 11 by subtracting O4's own non-heating use. The other nine case files hold annual totals.
  - What: each S04 fuel row (`d_27`–`d_31`, electricity, gas, propane, oil, wood) expands into its bills, one line
    per bill: from, to, quantity. Bills follow the meter reads, not calendar months (case 01: a 17-day and a 42-day
    bill across January and February), so a bill is entered as its period, never spread into months by the page.
    Each line shows its rate per day.
  - Collapsed, the row shows the total and the days it covers. When the bills cover the reporting period (`h_12`)
    the row's annual value is their sum. When days are missing, the total is named incomplete ("11 of 12 months,
    Oct 2022 missing"), never filled in (no quiet fallbacks).
  - S04 stays Actual only: the bills move S01's Actual column alone (§4.4), as the annual totals do now.
  - The CSV carries the periods, so a file shared with OpenBuilding brings its months with it. A file without
    them reads as today.
  - Later, not part of it: the bills set beside the Monthly and Hourly engines' months, and heating separated from
    a fuel that also carries other loads.
  - Not started.
- **Infiltration above 3 storeys: stack and the neutral pressure plane from ABCD's geometry** (Andy 2026-12-16:
  _"do we need geometry (ABCD will offer it) to determine bouyancy/neutral pressure plane?"_; ruled to record).
  - Why: S12's N-factor (`g_110`) is LBL's (M. H. Sherman, "Estimation of Infiltration from Leakage and Climate
    Indicators", Energy and Buildings 10 (1986) 81–86, LBL-21463): a zone's base ratio × a height factor (1.0, 0.9,
    0.8, 0.7 for 1, 1.5, 2, 3 storeys) × a shielding factor (1.2, 1.0, 0.9), for single-family houses taken as one
    zone. The 4–6 storey columns are the TEUI workbook's extrapolation (its changelog: _"Did Linear Regression on
    n-Factor for Air-Leakage over 6 stories (Fail!)"_); carried on, N reaches 0 near 10 storeys. AIM-2 (HOT2000,
    F280) is single-zone too.
  - Today: cases 05 (5 storeys), 13 (6) and 14 (4) read the extrapolation (`g_110` 8.43, 7.59, 13.27 since the
    N-factor comes from the station, §6.4; Sherman's 3-storey factor would give 11.8, 13.3, 15.5). The values stay until this is built: capping at 3 storeys would cut their
    infiltration by up to about 40 % and take them off their bills. S12's tooltip says so.
  - What it needs: the height, floor-to-floor, the storeys' plans, the shafts (stairs, elevators, chutes) and the
    separations between floors and suites, from ABCD's description; and the leakage between those separations
    against the envelope's, which geometry cannot give (stated, or suite-by-suite blower-door tests). Then the stack
    pressure across the envelope by the thermal draft coefficient and the neutral pressure plane (ASHRAE
    Fundamentals Ch. 16), with the wind at height; a multizone network (NIST CONTAM) for the full case.
  - Not started.

### Answered

- 2026-12-16: S12's N-factor from the station (Sherman 1986 Eq. 11 on the nearest airport's hourly year), no zone and
  nothing for the user to set (_"yes to the LBL zone by location ... can we 'roll our own' table"_; §6.4).

- 2026-12-16: `h_20` unread under Monthly and Hourly (the N-factor takes the present HDD's zone), greyed when
  neither model runs Static; `m_19` greyed when both run Monthly (_"yes to h_20 and m_19"_; §6.4).
- 2026-12-16: capacitance under Monthly read as under Static, no code change; Static greys `i_21` and keeps it
  (_"yes to both"_; §6.4).

- 2026-12-16 (was Q4): capacitance rewired as the prototype did, and the five Static case files set to
  Capacitance 50 (_"yes, rebase it and set the five to Capacitance 50"_; §4.3, #289).

- 2026-12-15 (was Q6): the side-by-side check defaults to #134's build, andy-rnd served locally (#266, merged).

- 2026-12-15: Phase 2's greys `c_94` / `c_95*` and `h_20`: Andy said yes; withdrawn on reading their code paths
  (§6.2), not built.
- 2026-12-15: the engines are **Static, Monthly, Hourly** (_"yes, Static Monthly Hourly, F280 under Static, build
  it"_), in an **Engine** menu between Edit and View.
- 2026-12-15 (was Q1): **per model** (_"yes per model"_). The `-f280` case files run the Target with F280 Mode Off and
  the Reference On (Andy 2026-11-19); one engine per project would have moved them.
- 2026-12-15 (was Q2): the monthly ISO 52016-1 is not dropped: it is the Monthly engine. Dropping it from S10 would
  have broken the 140 kit, whose cases all run it.
- 2026-12-15 (was Q3): moot. Peak is not an engine: F280 Mode runs under Static, and S21 sizes F280's way under any.
- 2026-12-14: Static does not go back past #134's cooling: _"I don't think we should go backwards on that."_
- 2026-12-14: propane and wood in the Target: intentional (§4.4). S04 moves S01's Actual column only (§4.4).

## 10. Relationship to sibling workstreams

- **O4-140.md**: the 140 harness and test climates; the witness for Hourly.
- **O4-VENTING.md**: the hourly engine (V1–V14). V9, hourly cooling, is Phase 5 here.
- **S09-SCHEDULES.md**: the schedules feed Static (seasonal lighting) and Hourly (hourly gains) alike.
- **objective PR #134**: O3, the witness for Static. Mark's review there is the O3 reference's own gate.
