# O5-RECORDER — O5's answers, computed with no page, for the port into ABCD.EARTH

> **Workplan + cold-start handoff.** Read section 0 first. This is W3 of the port's plan (ABCD.EARTH
> `artex-osx/docs/architecture discipline/ABCD-O5.md` §6: _"the headless recorder: each of the 18 case files under
> each engine, every graph id's value, Target and Reference, to JSON"_; its witness: _"the recorder's values equal
> the page's cells on every case"_). The laptop builds it (ABCD-O5 §1 ruling 7, Andy 2026-12-17: _"yes to all
> seven"_); the desktop asked for it on 2026-12-18 and reads the output in its tranches E2 and E5.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-18 (built; PR open, not merged)

- **Branch / PR**: `O5-recorder`, from `main` `e459175`. Not merged, not tagged: both are Andy's word.
- **What it adds**: `test/witness/o5-answers.cjs` (the recorder, its check and its page witness) and
  `test/witness/o5-answers/` (54 files, 22.4 MB: 18 cases × 3 engines), and the page witness's measurement in
  `test/witness/o5-answers-page/` (one file a browser).
- **One change to `src/`**: `Section09.js` no longer writes the Reference's total hours as text (§3.3). No
  calculated value moves: `parity.cjs` reads `ALL MATCH`.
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
"ids": 2608,
"passes": 1,
"set": {"target": {"d_80": [was, now], "engine": [was, now]}, "reference": {…}},
"hourly": [],
"target": { "<graph id>": value, … },
"reference": { "<graph id>": value, … }
}
```

- **Every graph id is in both maps**: 2,608 at `main` `e459175` (1,557 computed + 1,051 inputs; 5.000 had 2,605).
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

Measured, the record against the served page (`--page`), 54 runs, 5,216 values a run (a graph id in a model),
281,664 in all. The measurement is kept, by run and by id, in `test/witness/o5-answers-page/<browser>.json`:

| Browser | Runs that agree | Values that differ | Equal exactly | Equal but for the last digits | Graph ids ever in the last digits |
|---|---|---|---|---|---|
| WebKit 26.0 (Playwright 1.56.1) | 54 of 54 | 0 | 278,616 | 3,048 (20 to 131 a run) | 181 of 2,608 |
| Chrome 159 | 54 of 54 | 0 | 278,788 | 2,876 (12 to 126 a run) | 165 of 2,608 |

### 3.2 JavaScript's engines do not round `log`, `exp`, `pow` and the trigonometric functions alike

The values that differ from the page differ in the last one or two digits, and each sits downstream of a
transcendental function. The first one traced: `airTightness.aim2`'s flow exponent, a ratio of two
`Math.log10`, is `0.7027999999999999` in Node and `0.7028` in the page. Measured on 2,000 arguments each, the
number whose result differs from Node 22.14 (V8 12.4):

| | `log10` | `log` | `exp` | `pow` | `sin` | `cos` | `tan` | `atan` | `sqrt` |
|---|---|---|---|---|---|---|---|---|---|
| Chrome 159 | 206 | 113 | 180 | 213 | 63 | 59 | 56 | 112 | 0 |
| WebKit 26.0 | 205 | 113 | 181 | 213 | 91 | 89 | 810 | 120 | 0 |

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

### 3.4 One recalculation is not always the settled state

After a case is opened and its engine set, one more `Calculator.calculateAll()` moves 12 to 27 values in 52 of
the 54 runs, and a further one moves nothing. All of them are in the REFERENCE model, and all are its own copies
of the cross-model inputs (`reference.energy.total`, `reference.emissions.subtotal`,
`reference.mechanical.cooling.*` …) and what reads them there (`keyValues.reference.teui`,
`compliance.operational.ratio` …): `populateReferenceModel` copies them from the Target before the Reference is
recomputed, so inside one pass the Reference model compares itself with the pass before. The Target's are synced
in the same pass and do not lag. The record is the settled state, and `passes` says how many recalculations it
took after the last station file landed (`--moved` lists what each moved). The page reaches the same state.

**For the Rust graph (E3):** either recompute to the fixed point, or order the cross-model sync so the Reference
model's `reference.*` inputs are written before its readers run. Checked against a single pass, those ids would
not match the record.

### 3.5 Nine cross-model inputs hold a value their readers did not use

Found by the desktop on the record (2026-12-18) and traced here on case 13. Where the Reference has more than
one row of a type with different RSI, the Target's input `reference.transmissionLoss.<type>.rsi` holds one row's
cell while the compliance rows that read it were computed from the type's aggregate:

| Case 13, any engine | Value |
|---|---|
| The Reference's row 86 RSI, B.5 Wall above grade (`ref_f_86`, `transmissionLoss.opaque86.rsi`) | "4.166" |
| The Reference's walls, all rows by area (`transmissionLoss.walls.rsi`) | 3.2381… |
| The Target's `reference.transmissionLoss.walls.rsi`, as recorded | "4.166" |
| The Target's `compliance.envelope.opaque86.ratio` | "101%" = 3.26 ÷ 3.2381 (against the cell it would be 78 %) |
| The Reference's own `compliance.envelope.opaque86.ratio` | "100%" = 4.166 ÷ 4.166: there the readers do use the cell |

The order inside one `calculateAll()`: `syncCrossModelValues` writes the aggregate into the Target's input and
recomputes its readers; then `syncReferenceToStateManager` writes the Reference's row cell (`ref_f_86`) to the
StateManager, and the `LegacyAdapter` mirrors any `ref_` cell into the Target's `reference.*` input of the same
cell (`LegacyAdapter.js` `setValue`, "Target model under reference.* path"), with no recompute. So the input is
left holding the cell, and its readers the aggregate's result. One edit and a full recalculation give the same
ratio (tried on `f_86`), so no figure on the page was seen to move; it is the stored input that is stale.

It shows on 9 of the record's 4,590 bridged pairs: case 08's roof (the text "7.246" against 7.246000000000001,
the same number) and case 13's walls and walls below grade (different numbers), under all three engines.

**For the Rust side:** the Target's compliance rows read the aggregate, the bridge's value. Its value of these
inputs will not equal the record's on those nine. ❓ for Andy in §6.

## 4. Witnesses

| Run | Must show |
|---|---|
| `node test/witness/o5-answers.cjs` | `ALL AS RECORDED` (24 s; Node only) |
| `node test/witness/o5-answers.cjs --page` | `THE PAGE AGREES` in WebKit (9 min; needs the server on 8831); `--report <file>` keeps the measurement |
| `node test/witness/o5-answers.cjs --page --browser chrome` | the same in Chrome |
| `node test/witness/parity.cjs` | `ALL MATCH` (the `Section09.js` line) |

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
- ❓ **§3.5, before the pin or after?** The stored input can be made to keep the aggregate its readers used (the
  `LegacyAdapter` not mirroring a `ref_` cell into an input the cross-model sync owns), which moves no figure on
  the page but changes nine recorded inputs. A second question sits under it and is a calculation's: in the
  Reference model itself S11's compliance rows compare each row with ROW B.5's cell, not with the type's aggregate
  (case 13's Reference rows 87a to 87c, added walls, read 71 %). Nothing is changed in this PR.
- ❓ **The pin (W4)**: a release tag after this merges, so the desktop's extractor and this record name one
  commit. His to cut and to number.
