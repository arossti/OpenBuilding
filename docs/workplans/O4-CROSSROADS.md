# O4-CROSSROADS — one mode at a time: Annual, Peak, Hourly

> **Workplan + cold-start handoff for O4's methods after the 2026-12-14 triage.** Read §0 first. Questions for Andy
> are in §7, marked ❓. Written 2026-12-14 at the end of a long day: nothing here is ruled unless §7 says so.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-14 (end of day)

- **OB `main`** = `6160cc6` (#264, S03 B.1.5 thermostat, merged).
- **Open, held unmerged** (Andy 2026-12-14: _"We really need to STOP layering on new functions"_):
  - #265 `O4-venting-input`: S10 G.3.1 Venting On | Off (`d_80b`). Its review nits are fixed and its gates pass.
  - #266 `O4-v3-side-by-side`: `test/witness/v3-side-by-side.cjs`, which edits each shared input in V3 and in O4 and flags where O4 does not move.
- **Local only, not pushed:** branch `O4-capacitance-ground`, commit `ed84ca7`. This is the capacitance prototype (§4.3), waiting on §7 Q4.
- **First thing tomorrow: the three-mode toggle (§5, §7 Q1–Q3).** Then the engine under each mode (§6).

### What O4-CROSSROADS is

O4 has grown method switches section by section:

- S10's heating method (`d_80`);
- S13's latent method (`i_122`);
- S21's F280 Mode (`f280_mode`);
- S03's thermostat (`l_23`);
- S10's venting (`d_80b`).

Each switch is set per model, and any combination is allowed. That gives over a hundred combinations per model, and no witness covers more than a handful.

The triage of 2026-12-14 found inputs that still show on the page but no longer move anything (§4). Each one is a V3 input whose engine was replaced underneath it.

Andy's proposal, 2026-12-14: _"a global toggle to run OBJECTIVE in Static/Annual mode (O3 classic), F280 Mode (we can call it 'Peak Mode' for sizing peak Heating/Cooling Loads) and 'Hourly Mode' - the dynamic, ASHRAE 140 methods. That way we won't mix methods with an impossible number of permutations and combinations to manage. And that may restore some of the functions we expect to see under O3, while letting Hourly use its OWN methods with NO interference from the other two modes."_

### What O4-CROSSROADS is NOT

- **Not a return to the live V3 site's engine.** `objective.openbuilding.ca` is build `6866510`, 2026-03-29, which predates the ISO 52016-1 monthly cooling. Andy, 2026-12-14: _"We had a functional O3 cooling engine, the one that is in a PR for Mark (CTO) to review presently, I don't think we should go backwards on that."_
- **Not new features.** It removes combinations and rewires inputs that are dead. The engine work is §6.
- **Not a change to propane and wood.** Their Target copies the bills, and that is intentional (§4.4).

### Where to pick up next (cold-start one-liner)

Andy rules §7 Q1–Q3. Then Phase 1 (§6): the toggle as a map onto the existing switches, with no engine change. Parity must read `ALL MATCH` in Annual.

---

## 1. Goals

The three modes, in Andy's order and under his names (2026-12-14):

1. **Annual**: close to O3.
2. **Peak**: as required to pass F280. This is done (§2).
3. **Hourly**: ASHRAE 140.

**The names describe what a mode does, never which standard it was made to pass.** Andy, 2026-12-14: _"we will use the names I specified otherwise it reads as if we fitted our methods to the standards, which is only a small part of the picture."_ So:

- the page, the CSV and the code say Annual, Peak and Hourly;
- F280 and ASHRAE 140 appear only as the witnesses a mode is checked against.

## 2. Reference source: one witness per mode

| Mode   | Witness                                                                                                                                                                                                                                                                                                                                                                                                         | State                                                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Annual | **O3 = objective PR #134** (branch `objective-2026-11-20`, head `071f25a`, open for Mark's review). This is andy-rnd `main` `645784e`, frozen as `test/witness/v3-answers/`. It carries the ISO 52016-1 monthly cooling (andy-rnd `36b8062`, 2026-10-30), the F280 latent method and its selector (`45630cb`, `90babd0`), and case 01's bill calibration (`128fe96`). `node test/witness/parity.cjs` checks it. | `ALL MATCH` on `main`. O4 differs from O3 by three rulings in `o4-changes.json`: `heating-winter-shading`, `occupant-sensible` and `seasonal-lighting` |
| Peak   | Kieran's 45 F280 validation cases (private), run with `test/witness/f280-run.cjs`                                                                                                                                                                                                                                                                                                                               | 0 differences; his report Rev. 1 signed 2026-12-05 (100 / 107)                                                                                         |
| Hourly | The private ASHRAE 140 kit, plus the case studies' bills (`test/witness/hourly-phase3.cjs`)                                                                                                                                                                                                                                                                                                                     | In progress (O4-140.md, O4-VENTING.md)                                                                                                                 |

**#266 compares against the wrong site.** The side-by-side check defaults to the live site, which predates #134's cooling. Its V3 should be #134: andy-rnd served locally (§7 Q6). Several rows it flagged come from #134 itself and not from O4 (§4.3).

## 3. The switches today, and where each would go

| Switch                          | Options today                                                                    | Annual                                                  | Peak                         | Hourly                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S10 `d_80` heating method       | NRC 40 / 50 / 60 %, PH Method, ISO 52016-1 (monthly), ISO 52016-1 Hourly         | O3's options: NRC, PH Method (§7 Q2 on the monthly ISO) | as Annual underneath (§7 Q3) | the hourly year                                                                                                                                        |
| Cooling                         | always the monthly ISO 52016-1 balance (#134)                                    | the monthly ISO 52016-1 balance, as #134                | as Annual underneath         | still monthly today. V9 is held: Andy 2026-12-13, _"leave monthly cooling as is until Kieran answers"_. An hourly cooling is Hourly's own (§6 Phase 5) |
| S13 `i_122` latent              | F280, OBJECTIVE, ASHRAE140                                                       | F280 (#134's default)                                   | F280                         | its own (to rule with Phase 5)                                                                                                                         |
| S21 `f280_mode`                 | Off / On, per model: BASESIMP, AIM-2, F280's internal gains in the annual stream | Off                                                     | On                           | Off                                                                                                                                                    |
| S03 `l_23` thermostat           | Operative / Air (read by the hourly method only)                                 | greyed                                                  | greyed                       | read                                                                                                                                                   |
| S10 `d_80b` venting (#265)      | On / Off (hourly only)                                                           | greyed                                                  | greyed                       | read                                                                                                                                                   |
| S03 `h_21` / `i_21` capacitance | Static / Capacitance, %                                                          | rewired (§4.3)                                          | as Annual                    | greyed: the hourly year carries its own mass                                                                                                           |

Each mode greys every input it does not read, using the engine's own predicate (the reachability script in §4.2, run once per mode).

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

**The prototype** (`ed84ca7`, local):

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

The Static cases were calibrated with the whole ground credit in, because their Static did nothing after #134. Rewiring alone moves them away from their bills (§7 Q4).

### 4.4 S04, Actual

- The bills (`d_27`, `d_28`, `d_30`) reach only S01's Actual column (`k_6`, `k_8`, `k_10`).
- They also reach `j_8`, `j_10` and `m_6`, which read Actual only when S02's `d_14` is Utility Bills.
- Propane (`d_29`) and wood (`d_31`) also reach the Target (`h_29` = D29, `h_31` = D31, as in the workbook). Andy, 2026-12-14: intentional, _"I don't want to open that whole can of worms, but I know the issue and it is intentional."_

### 4.5 Case 01's systems

Andy, 2026-12-14, on case 01's first year:

- an enthalpy (ERV) ventilation system;
- radiant slab cooling down to 15 °C, with no condensate;
- the slab driven by the same Mitsubishi City Multi heat pump;
- no commercial kitchen and no dishwashers.

So the F280 latent load that O4 counts as energy was not physically spent. Its summer energy is sensible slab cooling plus events. Recalibrating case 01 is open; it belongs to Annual.

## 5. The toggle (sketch, for §7 Q1–Q3)

- One control in the row of controls beside Target / Reference: **Annual | Peak | Hourly**. It is kept in the project and its CSV. Whether it is one per project or one per model is §7 Q1.
- **Phase 1 changes no engine.** Each mode fixes or greys the existing switches as §3 lays out, so Annual on the case studies reads `ALL MATCH`.
- A saved project's switches map to a mode when it is opened. One that fits no mode is refused by name (_"fallbacks quietly mask error"_, Andy 2026-12-08).

## 6. Phase breakdown

| Phase | Scope                                                                                                                                                                    | Status          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| 0     | Andy rules §7 Q1–Q3                                                                                                                                                      | tomorrow, first |
| 1     | The toggle, mapped onto the existing switches, with no engine change. Parity `ALL MATCH` in Annual; F280 run 0 differences in Peak; hourly witnesses unchanged in Hourly |                 |
| 2     | Grey per mode, from the reachability script run per mode, kept as a witness                                                                                              |                 |
| 3     | Annual: rewire the duds (§4.2), capacitance first (§4.3, Q4). The side-by-side check against #134 (Q6) and reading the Actual column (§4.1)                              |                 |
| 4     | Peak: S01 and S21 under the mode (Q3). Nothing in the F280 method changes                                                                                                |                 |
| 5     | Hourly's own: cooling and latent hour by hour (V9 when Kieran answers), and the thermostat, venting (#265) and mass with no other mode's inputs                          |                 |

## 7. Open questions

### Still open

- ❓ **Q1.** One mode per project, Target and Reference always in the same mode? Recommend yes: a Target in Hourly measured against a Reference in Annual compares two methods, not two buildings. This narrows Andy's 2026-11-19 per-model F280 Mode (_"Target and Reference models can be nearly 100% independent by design"_). Everything else stays per model.
- ❓ **Q2.** Should Annual's heating offer only O3's options (NRC 40 / 50 / 60 %, PH Method), with "ISO 52016-1" (monthly) taken off the menu? Its code stays, because the cooling's f*C reads it. Recommend yes: the case studies have been back on NRC and PH since 2026-12-11 (Q18, *"the ISO 52016-1 default moved the case studies off their utility bills"\_).
- ❓ **Q3.** In Peak, should S01 still show Annual's TEUI, with the design loads on S21 and the F280 summary sheet? Recommend yes, so the dashboard never goes blank.
- ❓ **Q4.** Should capacitance be rewired as the prototype does (§4.3), and the five Static case files set to Capacitance 50 so their numbers stay? Recommend yes.
- ❓ **Q5.** Should Attawapiskat's CDD read 0 instead of 666? Recommend yes, and in the climate data, for every station with no cooling season.
- ❓ **Q6.** Should the side-by-side check (#266) default to #134's build (andy-rnd served locally) instead of the live site? Recommend yes.

### Answered (2026-12-14)

- The modes are named **Annual, Peak, Hourly**: _"we will use the names I specified"_.
- Annual does not go back past #134's cooling: _"I don't think we should go backwards on that."_
- Propane and wood in the Target: intentional (§4.4).
- S04 moves S01's Actual column only (§4.4).

## 10. Relationship to sibling workstreams

- **O4-140.md**: the 140 harness and test climates; the witness for Hourly.
- **O4-VENTING.md**: the hourly engine (V1–V14). V9, hourly cooling, is Phase 5 here.
- **S09-SCHEDULES.md**: the schedules feed Annual (seasonal lighting) and Hourly (hourly gains) alike.
- **objective PR #134**: O3, the witness for Annual. Mark's review there is the O3 reference's own gate.
