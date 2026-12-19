# O5-RECORDER — O5's answers, computed with no page, for the port into ABCD.EARTH

> **Workplan + cold-start handoff.** Read section 0 first. This is W3 of the port's plan (ABCD.EARTH
> `artex-osx/docs/architecture discipline/ABCD-O5.md` §6: _"the headless recorder: each of the 18 case files under
> each engine, every graph id's value, Target and Reference, to JSON"_; its witness: _"the recorder's values equal
> the page's cells on every case"_). The laptop builds it (ABCD-O5 §1 ruling 7, Andy 2026-12-17: _"yes to all
> seven"_); the desktop asked for it on 2026-12-18 and reads the output in its tranches E2 and E5.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-18 (merged; the pin is cut)

- **Branch / PR**: `O5-recorder`, #327, merged to `main` at `918f8f1` on Andy's word (2026-12-18). The pin for the
  port is the tag `o5-port-2026-12-18` on that commit. It carries no version number: the page still reads 5.001 and
  the tag `objective-5.001` stays `fa08a16`. A change to `src/` that moves a value after the pin re-records and
  needs a new pin.
- **What it adds**: `test/witness/o5-answers.cjs` (the recorder, its check and its page witness) and
  `test/witness/o5-answers/` (54 files, 22.4 MB: 18 cases × 3 engines), and the page witness's measurement in
  `test/witness/o5-answers-page/` (one file a browser).
- **Two changes to `src/`**, both found by the record. `Section09.js` no longer writes the Reference's total
  hours as text (§3.3): no value moves. And S11's opaque rows are held to ONE yardstick in both models, the
  Reference's area-weighted U for the row's type, inverted (§3.4, §3.5; Andy 2026-12-18: _"yes to area-weighted U
  inverted, start the web change"_): the compliance percentages on case 13's wall rows move, no pass mark does,
  and one recalculation now settles every run. `parity.cjs` reads `ALL MATCH`.
- **One change to a case file**, after it: case 13's Reference rows 87a to 87c hold NECB 2020's wall RSI (§3.6).
- **The `NECB T1 (Z6)` set corrected against NECB 2020** (§3.7; Andy 2026-12-18: _"yes to the NECB corrections, in
  before the pin"_): no thermal bridge penalty on the Reference, HSPF 7.4, plug load 5.0; S11's penalty slider goes
  down to 0; case 13's Reference row follows the set. Only case 13 moves. The record is at `1a4ef2e`.
- **Dev loop**: `node test/witness/o5-answers.cjs` (24 s, Node only, no server) must read `ALL AS RECORDED`. A
  change to `src/` that moves a value on purpose re-records in the same PR: commit the change, then
  `node test/witness/o5-answers.cjs --record`, then commit the record (the file names the commit it was run at, so
  the engine's files must be committed first). `--page` holds the record against the served page (9 min a browser).

### What it is, and is not

- **Is** the oracle the Rust engine is checked against: for each case and engine, every graph id (inputs and
  computed) with the value each model holds once nothing moves any more.
- **Is not** a second engine. It runs the page's own scripts, in the page's order, with a document that answers
  anything and renders nothing. Nothing is retyped from `src/` but two short pieces of start-up the page keeps
  outside `src/`: `js/objective-boot.js`'s listener (an input set through the StateManager recomputes what reads
  it) and `js/objective/engine-menu.mjs`'s rule for putting a model under an engine. The page witness is what
  holds those two copies to the page.
- **Is not** deployed: the Pages workflow copies named folders, and `test/` is not one.

### Where to pick up next

After the merge: the release tag is W4, the pin (ABCD-O5 §1 ruling 1). Send the desktop the tag; it re-runs its
graph extractor at the tag and copies the record into `artex-objective/data/` (its E2).

---

## 1. How a run is made

The same four steps in Node and, for the witness, in the page:

1. **A fresh start.** In Node a new context per run: `objectivepro.html`'s `src/` scripts in the order the page
   lists them, `StateManager.initialize()`, `FieldManager.initialize()` (the sections' fields, which the import
   validates against; no section is rendered), `FileHandler`, `ReferenceManager`, then
   `ComputationIntegration.initialize()`, which registers the graph in `createGraph()`'s own order. No default case
   is loaded first. In the page: a new page per case, which does load the default case first.
2. **The case file** through `FileHandler.processImportedCSV`, as File ▸ Load Sample does.
3. **Each model under the engine**, the Target and then the Reference, as the Engine menu does it: F280 Mode Off
   where the engine has none; S10's method (`d_80`) kept if it is one of the engine's, else the engine's first
   (under Static, "NRC 40%"); then the engine. What that changed from the file is recorded as `set`. In the page
   the witness clicks the menu itself, on each model.
4. **Recalculated until nothing moves**: `Calculator.calculateAll()` again and again until every station file has
   landed and a further one changes no value (`passes`, §3.4). Timers run on the run's own clock and station files
   are read from the tree, so a run waits for nothing and takes under a second (the hourly year included).

Every case runs under every engine: no run's TED is refused. The 660 values that read `"Unavailable"` are F280's
sizing and AIM-2 rows on buildings F280 Mode is off for, in all three engines alike.

## 2. The record

`test/witness/o5-answers/<case>.<engine>.json`, one graph id a line, sorted, so a re-record is a diff a person can
read:

```
{
"source": {"repo", "commit", "tag" (when the commit has one), "recorded", "node", "v8"},
"case": "01-assembly-obc-sb10.csv",
"engine": "static" | "monthly" | "hourly",
"station": "702fqlf",
"ids": 2613,
"passes": 0,
"set": {"target": {"d_80": [was, now], "engine": [was, now]}, "reference": {…}},
"hourly": [],
"target": { "<graph id>": value, … },
"reference": { "<graph id>": value, … }
}
```

- **Every graph id is in both maps**: 2,613 on this branch (1,562 computed + 1,051 inputs; `main` `e459175` had
  2,608, before the five `transmissionLoss.<type>.rsiOfU` of §3.5; 5.000 had 2,605).
  The Rust side loads the inputs from the same file it checks the computed values against.
- **A value is held as the graph holds it**: a number as JavaScript prints it (the shortest text that reads back
  to the same double; nothing rounded); text as text, which is how most inputs arrive from a CSV (`"345.82"`); a
  boolean; `null` for a value that is missing; `"NaN"`, `"Infinity"`, `"-Infinity"` for a number JSON cannot write
  (none occurs today).
- **A node whose value is an object is recorded whole.** Ten ids hold one: `cooling.iso52016` (up to 125 KB: three
  twelve-month tables, each month's loss and gain by row), `cooling.hourly`, `heating.rows`, `heating.iso52016`,
  `airTightness.aim2`, `heating.hourly`, `ground.basesimp` (each under 5 KB), `internal.lighting.season`,
  `wombat.footprint`, `internal.code.basis`.
- **An hourly array would be summarised**, never written whole: any array of 8,760 or more becomes
  `{n, sum, min, max, first, last}` and its path is listed in `hourly`. No graph value holds one today (`hourly` is
  empty in all 54 files): the hourly engines return their monthly and annual figures.
- `station` is one id: a case whose two models stand at different stations is refused by name (none does).
- `source.commit` is the commit that was run. `--record` refuses a tree whose `objectivepro.html`, `src/` or
  `climate/` differ from `HEAD` (`--dirty` records anyway and writes `"dirty": true`, for work in progress only).

**Weight.** 22.4 MB in the working tree (0.4 to 0.5 MB a file), about 3 MB as git stores it (§6).

## 3. What it found

### 3.1 The graph runs with no page, to the page's values

ABCD-O5 §7 ① asked whether O5's graph run headless reaches the page's values. It does. The 2026-11-25 spike
(`schema/schema.md` §9.2) found case 01's Target differing through dropdown cascades that ran only in the page
(`e_12`, `d_16`, `i_63`, `i_49`); at `e459175` every input of every case equals the page's, under every engine and
in both models, but for the one in §3.3.

Measured, the record against the served page (`--page`), 54 runs, 5,226 values a run (a graph id in a model),
282,204 in all (the record at `1a4ef2e`). The measurement is kept, by run and by id, in `test/witness/o5-answers-page/<browser>.json`:

| Browser                         | Runs that agree | Values that differ | Equal exactly | Equal but for the last digits | Graph ids ever in the last digits |
| ------------------------------- | --------------- | ------------------ | ------------- | ----------------------------- | --------------------------------- |
| WebKit 26.0 (Playwright 1.56.1) | 54 of 54        | 0                  | 279,247       | 2,957 (20 to 131 a run)       | 181 of 2,613                      |
| Chrome 159                      | 54 of 54        | 0                  | 279,369       | 2,835 (12 to 126 a run)       | 165 of 2,613                      |

### 3.2 JavaScript's engines do not round `log`, `exp`, `pow` and the trigonometric functions alike

The values that differ from the page differ in the last one or two digits, and each sits downstream of a
transcendental function. The first one traced: `airTightness.aim2`'s flow exponent, a ratio of two
`Math.log10`, is `0.7027999999999999` in Node and `0.7028` in the page. Measured on 2,000 arguments each, the
number whose result differs from Node 22.14 (V8 12.4):

|             | `log10` | `log` | `exp` | `pow` | `sin` | `cos` | `tan` | `atan` | `sqrt` |
| ----------- | ------- | ----- | ----- | ----- | ----- | ----- | ----- | ------ | ------ |
| Chrome 159  | 206     | 113   | 180   | 213   | 63    | 59    | 56    | 112    | 0      |
| WebKit 26.0 | 205     | 113   | 181   | 213   | 91    | 89    | 810   | 120    | 0      |

So the record is ONE runtime's answer, and each file says which (`source.node`, `source.v8`). Two things follow:

- **For the page witness**: a number within 1e-9 of the record, relative to the larger of the two, is counted as
  "the last digits" and listed by id (`--list`), not failed. So is one within 1e-10 outright: a month's heating
  need of 0.0000159 kWh is what is left when two large numbers are taken from each other, and it moved by 1.8e-9
  of itself (case 03 F280, the Reference's June). Anything larger, and any text, type or missing value, fails.
- **How large the last digits are** (both browsers alike): the largest relative difference in a run has a median
  of 1.8e-13 over the 54 runs. Every id but three stays within 1e-12 on every run. The three are
  `ground.basesimp` (2.7e-12) and the two monthly balances, `cooling.iso52016` and `heating.iso52016`, where a
  summer month's near-zero heating need reaches 3.9e-9 of itself (case 05, Static; 2.8e-9 case 04; 1.8e-9 case 03
  F280) while being under 1e-10 kWh outright.
- **For the Rust side** (ABCD-O5 §4.5, §7 ②): bit-equal parity holds only for ids that are pure arithmetic. An id
  downstream of `log`, `exp`, `pow`, `sin`, `cos` or `atan` needs a tolerance whatever Rust's own functions do,
  since two JavaScript engines already disagree there. The 181 ids are the measured list of them, a lower bound:
  an id downstream of one can still land on the same double in every case. The rule is Andy's to make from these
  figures.

### 3.3 One derivation ran only in the page, and it is removed

`Section09.js` `onSectionRendered` wrote `ref_j_63` as the text `"8760"`. `populateReferenceModel` takes a `ref_`
value from the StateManager before anything else, so the page's Reference held the text `"8760"` for
`occupancy.totalHours` where its Target, and both models with no page, hold the graph input's own default, the
number 8760. Every reader passes it through `parseNum`, so no figure differed; it was the only value in 54 runs
that differed in kind. The line is removed (this PR); the graph's input is the one source. `parity.cjs`: `ALL
MATCH`.

### 3.4 One recalculation was not the settled state, and now is

**Found.** After a case was opened and its engine set, one more `Calculator.calculateAll()` moved 12 to 27 values
in 52 of the 54 runs, and a further one moved nothing. All of them were in the REFERENCE model: its own copies of
the cross-model inputs (`reference.energy.total`, `reference.emissions.subtotal`,
`reference.mechanical.cooling.*` …) and what reads them there (`keyValues.reference.teui`,
`compliance.operational.ratio` …). `syncCrossModelValues` wrote each Reference output to the TARGET's `reference.*`
input only; the Reference's own took it from the StateManager at the next `populateReferenceModel`, one
recalculation late, so inside one pass the Reference model compared itself with the pass before.

**Ruled.** Andy, 2026-12-18, relayed by the desktop: _"This sounds like 'goosing' the model to get it to finish,
which seems like an engineering problem."_

**Fixed** (this PR, `ComputationIntegration.js` `syncCrossModelValues`): the crossing writes each mapped Reference
output to the `reference.*` input of BOTH models, the Reference's first, and each model's readers recompute. No
mapped output reads a `reference.*` input, so one crossing settles; if one ever does, the sync says so as an error
and does not iterate. Every run of the record now reads `"passes": 0`: the first recalculation after the last
station file is the settled state, and `--moved` lists nothing. On the record, all 85 bridged inputs equal the
Reference's source in both models on all 54 runs (9,180 of 9,180).

One input changed in kind with it: the Reference model's own `reference.mechanical.cooling.effectiveCop` has no
cell, so it stood at its default 0 (45 runs) and now holds the Reference's COP. Its one reader,
`compliance.copc.ratio`, read 100 % at 0 and reads 100 % of itself now.

**For the Rust graph (E3):** one pass, in this order: Target, Reference, then the crossing into the Reference
(recompute its readers), then into the Target (recompute its readers).

### 3.5 S11's yardstick: one row's cell in one model, the type's average in the other; now one, in both

**Found** by the desktop on the record (2026-12-18) and traced here on case 13, the one case whose Reference
holds rows of one type at different RSI (walls: row 86 at 4.166 over 567 m², rows 87a to 87c at 2.97 over
1,961 m²). The compliance rows read `reference.transmissionLoss.<type>.rsi`, and:

- in the TARGET model the bridge filled it with the type's area-weighted RSI (3.2381), then the `LegacyAdapter`
  mirrored the cell `ref_f_86` ("4.166") over it with no recompute: the stored input held one value and its
  readers had used another;
- in the REFERENCE model it was the cell itself, so every wall row was compared with row B.5's 4.166.

**Ruled.** Andy, 2026-12-18: _"yes to one yardstick"_ (relayed by the desktop), and in the laptop's session _"yes
to area-weighted U inverted, start the web change"_.

**Changed** (this PR):

- `TransmissionLossNodes.js`: a new node per opaque type, `transmissionLoss.<type>.rsiOfU`, the RSI of the type's
  area-weighted U (1 ÷ `transmissionLoss.<type>.uValue`), so the yardstick agrees with the rows' summed heat loss.
  Where every row of the type that has area shares one U it returns that row's own RSI, exactly, and not
  1 ÷ (1 ÷ RSI): the pass mark compares without a tolerance, and 4.880000000000001 failed a 4.88 row against
  itself (case 14, row 86, on the first attempt). The Rust node must do the same.
- `transmissionLoss.<type>.rsi`, the area-weighted INPUT RSI, is unchanged, and so is BASESIMP's reading of it for
  walls below grade and the slab. Energy and the ground calculation do not move.
- `SectionComplianceNodes.js`: the bridge's five S11 sources are `rsiOfU` (roof, walls, exposedFloor,
  wallsBelowGrade, slabOnGrade → `reference.transmissionLoss.<type>.rsi`). The table stays id to id.
- `LegacyAdapter.js`: a `ref_` cell is no longer mirrored into a `reference.*` input the bridge fills from
  something other than that cell (`ComputationIntegration.syncOwnsReferenceInput`).

**What moved**, the record at `387100a` against the record at `8fa0144`, all 54 runs: the five new ids; the five yardstick inputs are numbers where
they were the cell's text (the same number, but case 13's walls); and on case 13, under all three engines, the
compliance percentage of the ten wall rows in each model. No pass mark, no energy, no key value.

Case 13 as it stood at `8fa0144`, before §3.6 changed its Reference:

| Case 13, walls                                                        | Before             | Now                         |
| --------------------------------------------------------------------- | ------------------ | --------------------------- |
| The yardstick, `reference.transmissionLoss.walls.rsi`, both models    | "4.166" (the cell) | 3.1743 (U 0.31503 inverted) |
| The area-weighted input RSI, `transmissionLoss.walls.rsi` (Reference) | 3.2381             | 3.2381                      |
| Target, row 86 and 87a to 87c (RSI 3.26)                              | 101 % ✓            | 103 % ✓                     |
| Target, rows 87d to 87i (RSI 6.69, no area)                           | 207 % ✓            | 211 % ✓                     |
| Reference, row 86 (RSI 4.166)                                         | 100 % ✓            | 131 % ✓                     |
| Reference, rows 87a to 87c (RSI 2.97)                                 | 71 % ✗             | 94 % ✗                      |
| Reference, rows 87d to 87i (RSI 6.69, no area)                        | 161 % ✓            | 211 % ✓                     |

### 3.6 Case 13's Reference walls were not NECB's, and now are

The 2.97 that made case 13 the one case with unequal rows was not NECB's. Its Reference rows 87a to 87c held
the wall RSI that `NBC T1` (Part 9) gives (the file was `13-murb-nbc-montreal.csv` until 2026-12-11); the case's
Reference Standard is `NECB T1 (Z6)`, whose wall value is 4.166, which row B.5 held. Andy, 2026-12-18: _"set case 13's
Reference rows 87a–c to whatever NECB would require for a part 3 building like this"_. NECB 2020 Table 3.2.2.2,
Zone 6 (Montréal City Hall, 4,200 HDD): walls 0.240 W/(m²·K), RSI 4.167; the toggle writes it as 4.166, and the
rows take the toggle's figure so the type is one value.

What moved, case 13 only (the Target's own energy does not: TEUI 188.5, TEDI 64.59 under Static):

| Case 13                                   | Static           | Monthly         | Hourly           |
| ----------------------------------------- | ---------------- | --------------- | ---------------- |
| Reference TEUI, kWh/m²·yr                 | 215.2 → 208.6    | 196.8 → 189.8   | 200.9 → 193.1    |
| Reference TEDI, kWh/m²·yr                 | 80.37 → 73.81    | 61.95 → 54.97   | 66.04 → 58.26    |
| Reference walls, heat loss kWh/yr         | 80,290 → 61,178  | 97,794 → 74,515 | 102,256 → 78,070 |
| The walls' yardstick, both models         | 3.1743 → 4.166   | the same        | the same         |
| Target, rows 86 and 87a to 87c (RSI 3.26) | 103 % ✓ → 78 % ✗ | the same        | the same         |
| TEUI reduction (S01)                      | 12 % → 10 %      |                 |                  |

**For the Rust side:** after this no case in the record has a type whose Reference rows with area differ in U, so
the record no longer exercises `rsiOfU`'s averaged branch (§3.5); the record at `8fa0144` does, on case 13
(3.1743134479442516), and is in the branch's history. A unit test on the Rust node should hold that figure.

### 3.7 The `NECB T1 (Z6)` set against NECB 2020: three values corrected

Andy asked for the set to be checked against NECB 2020 (2026-12-18). Its envelope values are Zone 6's exactly
(Tables 3.2.2.2 to 3.2.2.4 and 3.2.3.1). Three others were not the code's, and he ruled them the same day (_"yes to
the NECB corrections, in before the pin"_):

| Field                            | Was | Now | NECB 2020                                                                                                                                        |
| -------------------------------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `d_97` thermal bridge penalty, % | 50  | 0   | 3.1.1.7: the overall U its Tables state already counts the bridging at structural members, penetrations, parapets, corners and glazing junctions |
| `f_113` HSPF                     | 6.4 | 7.4 | Table 5.2.12.1.-A: split and single-package heat pumps; 6.4 is the space-constrained row                                                         |
| `d_65` plug load, W/m²           | 7.0 | 5.0 | Table A-8.4.3.2.(2)-B, "Dwelling units, general", as the file's other sets cite it                                                               |

`d_65` moves no value: the engine computes the plug load from the occupancy (`InternalGainsNodes.js`: 5 for
residential and care, 7 otherwise), in both models. S11's penalty slider (`d_97`) took 5 as its least value; it
takes 0 now, in either model, or the page could not show the Reference's own figure (checked in WebKit and
Chrome: 0 % in the Reference, 50 % in the Target, and the slider moves to 5 and back to 0). Andy, 2026-12-18:
_"slider floor at 0 is fine, leave case 14 alone (the reason we had it at 5 was to account for fasteners, not
modelled in our assemblies)"_.

Case 13's Reference row takes the set's two changed figures, as its other fields already were the set's. What
moved, case 13 only (the Target's own energy does not: TEUI 188.5 under Static):

| Case 13                                                                       | Static           | Monthly       | Hourly        |
| ----------------------------------------------------------------------------- | ---------------- | ------------- | ------------- |
| Reference TEUI, kWh/m²·yr                                                     | 208.6 → 183.6    | 189.8 → 163.8 | 193.1 → 164.0 |
| Reference TEDI, kWh/m²·yr                                                     | 73.81 → 48.76    | 54.97 → 29.00 | 58.26 → 29.16 |
| Reference, the penalty's heat loss kWh/yr                                     | 109,600 → 0      | 143,044 → 0   | 144,452 → 0   |
| TEUI reduction (S01)                                                          | 10 % → −3 %      | 3 % → −12 %   | 2 % → −16 %   |
| Target, the penalty's row (50 % against 0 %)                                  | ✓ → ✗            | the same      | the same      |
| Target, HSPF 7.1 against the Reference's (not a heat pump: the row is greyed) | 111 % ✓ → 96 % ✗ | the same      | the same      |

So case 13's Target, which keeps its own 50 % penalty, now uses more energy than its NECB Reference under every
engine. Nothing in the Target was changed.

**Not changed, and still open with Andy** (the same check): the set's SRE 65 % (5.2.10.4 exempts Zones 4 to 6 for a
self-contained system serving one dwelling unit), its SHGC 0.50 (NECB's reference building takes the proposed
building's, 8.4.4.3.(8)), and that the set is Zone 6 only. Case 14 names the same standard, but its Reference is
the other design of a comparison (`c38d3de`: the architect's model against the engineer's optimization), not the
code: untouched.

## 4. Witnesses

| Run                                                        | Must show                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `node test/witness/o5-answers.cjs`                         | `ALL AS RECORDED` (24 s; Node only)                                                                    |
| `node test/witness/o5-answers.cjs --page`                  | `THE PAGE AGREES` in WebKit (9 min; needs the server on 8831); `--report <file>` keeps the measurement |
| `node test/witness/o5-answers.cjs --page --browser chrome` | the same in Chrome                                                                                     |
| `node test/witness/parity.cjs`                             | `ALL MATCH` (the `Section09.js` line, the yardstick and the crossing, the NECB set)                    |

`--only <regex>` limits any of them to the runs whose `<case>.<engine>` matches.

## 5. Slot rows

The desktop's extractor finds that 1,968 of the ids belong to a row and every row of a group holds the same
formulas, so two rows with the same inputs should hold the same values. Checked over the record (nine id
families, 19,548 rows, 1,212 groups of rows whose own inputs are all equal): no row differs from a sibling for a
reason of its own. Seven ids do differ inside such a group, and each reads another family's inputs:
`compliance.envelope.opaque<row>.ratio` / `.pass` and `compliance.envelope.window<row>.ratio` have no inputs of
their own (they read the `transmissionLoss` row), and `transmissionLoss.window<row>.area`, `.areaPercent`,
`.heatLoss`, `.heatLossPercent` take the area from S10's row (`radiantGains.row<n>`).

## 6. Open, for Andy

- ✅ **22 MB of answers in the repository** (about 3 MB in git's own storage; never deployed). The desktop relayed
  his acceptance on 2026-12-18: all 54 files stay here, where they are the page's own witness, and ABCD.EARTH
  copies only the cases a test reads.
- ❓ **The comparison rule for the Rust side** (ABCD-O5 §7 ②), from §3.2's figures.
- ✅ **§3.4 and §3.5**: ruled and changed in this PR (2026-12-18).
- ❓ **The pin (W4)**: a release tag after this merges, so the desktop's extractor and this record name one
  commit. His to cut and to number.
