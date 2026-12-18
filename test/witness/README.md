# test/witness — the probes run before each merge of OBJECTIVE 4.0 (2026-11-26)

Playwright scripts, kept as they were run. Not deployed (the Pages workflow copies named folders only) and not
linted. Playwright is this repo's (a devDependency, 1.56.1: `npm install`, then `npx playwright install webkit`
once per machine); WebKit is the browser, and the print PDF in `onepage.cjs` uses the machine's own Chrome
(`channel: "chrome"`). Nothing here needs V3 or andy-rnd (the self-sufficiency PR, Andy 2026-12-01) except the F280
run's Annex J fixture, which stays in andy-rnd: whether the F280 harness moves is a separate decision.

Serve first (it dies on reboot):

    python3 schema/scripts/nocache-serve.py 8831          # this repo; the scripts expect port 8831

Run from this repo's root; `<out>` is any folder for screenshots:

    node test/witness/parity.cjs                   # every field, 16 cases, against V3's frozen answers
    node test/witness/excel-version.cjs <workbook.xlsx> …  # the v3.046-only guard on Excel import
    node test/witness/onepage.cjs <out>            # sidebar anchors, + / − for all, Reference, print PDF
    node test/witness/builders-assembly.cjs <out>  # §10 B2 + B3: B.9, B.10, B.5; save, type over, reload
    node test/witness/builders-opening.cjs <out>   # §10 B4: B.8.1, B.7.0, B.8.5
    node test/witness/builders-carbon.cjs <out>    # §10 B5: S05's E.3.5 against a hand sum
    node test/witness/builders-reference.cjs <out> # a row's assembly per model: Reference / Target independence
    node test/witness/s19-reference.cjs <out>      # S19's roof type, aspect and windows per model
    node test/witness/host-per-model.cjs           # Trust's 4-opening write: the Reference still computes
    node test/witness/display-format.cjs           # typed numbers across a model switch; S21's rounding
    npx playwright test --config=test/witness/v3-reference/pw.config.cjs
    node test/witness/garage-facing.cjs            # a wall to an attached garage: the Garage facing
    node test/witness/f280-run.cjs <case inputs dir> <out dir> --annexj ../andy-rnd/test/fixtures/f280-annex-j.json
    node test/witness/f280-summary.cjs <out>       # S21's calculation summary sheet (F280 Annex D / Table E.1)
    node test/witness/easy-expert.cjs <out>        # Easy / Expert: the pill, the Cell IDs, Help; no column letters
    node test/witness/solar-iso52010.cjs           # node only, no server: the JS ISO 52010-1 port at every station
    node test/witness/stated-mass.cjs [--page]     # S05's stated thermal mass (d_42): its check, the balances; --page: refusal, round trip
    node test/witness/window-fins.cjs              # S10's window fins (fg_ / fd_): greyed off ISO, the sliders' lock, the CSV
    node test/witness/csv-round-trip.cjs [csv...]  # every case study: export, open, export; lost fields, moved results, undeclared reads
    node test/witness/engine-menu.cjs              # the Engine menu: Static / Monthly / Hourly per model, S10 and F280 Mode fixed, refusal, the CSV
    node test/witness/thermostat.cjs               # S03 B.1.5 Thermostat Senses (l_23): hourly only, per model, refusal, the CSV
    node test/witness/engine-reads.cjs [--strict]  # which inputs each engine reads (~1.5 h): candidates to grey, wrong greys, Reference moves (O4-CROSSROADS §6.1)
    node test/witness/unhost-orientation.cjs       # S11's host and S10's orientation: No host gives a window its own back; the CSV carries it (eo_)
    node test/witness/v3-side-by-side.cjs          # every shared input edited on V3 (andy-rnd on 8791) and on O4: NO CHANGE / NEARLY NONE / OPPOSITE / NOT BACK
    node test/witness/venting-input.cjs            # S10 G.3.1 Venting (d_80b): hourly only, per model, refusal, the CSV, re-greyed on an edit
    node test/witness/heat-delivery.cjs            # S13 M.1.7 Heat Delivery (d_113b): hourly only, per model, the seven shares, refusal, the CSV
    node test/witness/partitions.cjs               # S05 E.3.8 Partitions + Demising (d_42b): hourly only, per model, its surface, refusal, the CSV
    node test/witness/static-overhang.cjs          # a window's overhang under Static: the cooling days' shade from its geometry, Annex A kept for F280, refusals, the CSV
    node test/witness/version.cjs                  # node only: OBJECTIVE's version is one number on every page (js/shared/version.mjs), no old name left
    node test/witness/sankey-links.cjs [--record]  # S16's Sankeys (~10 min): every node and link, heating / cooling / emissions, 14 cases x 3 engines x both models, against sankey-links/baseline.json
    node test/witness/heating-rows.cjs             # the heating rows follow the engine (~10 min): S09-S13's rows sum to the engine's losses and gains and S16's heating Sankey closes, 14 cases x 3 engines x both models
    node test/witness/theme.cjs                    # light and dark: every page opens dark, View > Light Mode, a reload and every other page stay light, another tab and a page from Back / Forward follow, print is the same from either, light's inks read where a script writes the colour; S17's viewBox follows the window, its labels read
    node test/witness/s17-hierarchical.cjs [out]   # S17's Hierarchical, WebKit and Chrome: no Dagre, laid out within a second, no overlaps, every link down but a loop's, a named column per section inside the frame, a drag moves one node, Force Layout and Refresh
    node test/witness/s17-fullscreen.cjs [out]     # S17 in fullscreen, both themes (~1.5 min): opens Chrome ON SCREEN (a browser without a window refuses fullscreen), so leave the machine alone while it runs
    node test/witness/o5-answers.cjs [--record]    # node only, no server (~25 s): every graph id's value, both models, 18 cases x 3 engines, against o5-answers/; a value moved on purpose is re-recorded in the same PR
    node test/witness/o5-answers.cjs --page [--browser chrome] [--list]  # that record against the served page (~10 min): equal but for the last digits of what passes through Math.log / exp / pow / sin

The look of every page is `css-guard.cjs`'s (its header says how): a CSS change is snapped and diffed against
`main` in dark, and snapped with `--theme light` and read by `legibility` in light (docs/workplans/O5-LIGHT-MODE.md).

The printed report (2026-11-29): `print/` prints the page, every section expanded and every diagram activated,
through Chrome and through the system WebKit (Safari's engine and print path, by `wkprint.swift`: Playwright's
WebKit cannot print), on Letter in landscape and portrait, and reads the PDFs back:

    test/witness/print/matrix.sh <out>             # needs swiftc (Xcode's command line tools) and poppler

It must show, on each of its eight lines, no section cut by a page break and `"disclaimerPages":1`; on each
ruler line the column whole on the sheet (`18 → 774 pt` landscape, `18 → 594 pt` portrait) at the same points per
column pixel in both engines (0.600 and 0.457); and it leaves a contact sheet of each print in `<out>`. WebKit is
printed under three host margin settings (0, 0.25 and 0.6 in) because Safari's own are not the page's to know.
Portrait is printed from `?anyorientation`, which takes the page's fixed landscape sheet away (`prep.js`).
To try the reader's choices by hand: `?close=emissions,water` closes those sections (they must not print) and
`?f280=on` turns S21's F280 Mode on (S21 prints only then): `node print/chrome-print.cjs '<url>?close=…' out.pdf
landscape`, then `node print/analyse.cjs out.pdf -v` lists the sections on paper.

What each must show:

- `o5-answers.cjs`: `ALL AS RECORDED`, 54 lines above it (18 cases x 3 engines), each `2613 ids … as recorded`.
  It runs O5's graph in Node with no page (docs/workplans/O5-RECORDER.md) and compares every graph id's value,
  Target and Reference, with `o5-answers/<case>.<engine>.json`: the answers ABCD.EARTH's Rust port is checked
  against. `N MOVED` lists what a change to `src/` moved: a fault, or an intended change, which is re-recorded in
  the same PR (commit the change first: `--record` writes the commit it ran at and refuses a tree that differs
  from it). `--page` must read `THE PAGE AGREES`: the record equals the served page's graph on every run, but for
  the ids it counts as "the last digits" (Node, Chrome and Safari round `Math.log`, `exp`, `pow` and the
  trigonometric functions differently; `--list` names them). `--moved` lists what each further recalculation
  moved before the run settled; `--only <regex>` limits the runs.
- `parity.cjs`: `2146 / 2146` on each of V3's 16 Load Sample cases (a case born in O4, `O4_ONLY` in the script, has no V3 answer and is not read: the Montréal MURB), then `ALL MATCH` (about a minute). It compares
  every `[data-field-id]` on this page with V3's answers, frozen in `v3-answers/` (one file per case;
  `source.json` says where and when they were read: andy-rnd `main` `645784e`, 2026-12-05). `+18 only here` are
  fields V3 does not have; S21's mirrored numbers must be V3's rounded to the places shown. A difference is
  either a fault here or an intended change to the engine: the second is ruled by Andy, and then recorded in the
  same PR with `parity.cjs changes <ruling key> "<why>"`. That writes `v3-answers/o5-changes.json`: per case, per
  field, V3's value, O4's value and the ruling key. V3's own files stay as V3 answered; compare expects O4's value
  where a change is recorded (`(n by ruling)` on the case's line) and refuses a record whose V3 value is stale. `parity.cjs freeze <V3 URL>` reads a live V3 again
  (each case twice; an answer that differs between the two reads is not frozen).
- `excel-version.cjs <workbook> …`: a v3.046 workbook `LOADED` (no alert, the TEUI and project name change); any
  other version `REFUSED` with "This workbook is OBJECTIVE v3.0xx; only v3.046 can be read." and the page as it
  was; then `ALL AS EXPECTED`. The workbooks are Andy's, not in the repo: copy them in to test, then delete the
  copies (witnessed 2026-12-05 on TEUIv3046, Armour Road v3.046, Dogwood Studios v3.030 and v3.045).
- The `builders-*` scripts print one line per step; the values to expect are in `schema/schema.md` §10 (B3, B4,
  B5 "Witnessed"). Their `reference click opens:` line reads `true` since 2026-11-26: the Builders work in both
  models.
- `builders-reference.cjs <out>`: Reference / Target independence. A timber wall and a certified window in the
  Target, a concrete wall and an aluminium window in the Reference, on the same rows: each model shows its own
  name, value and S05 E.3.5; another project clears both; the saved file brings both back; a U typed in the
  Reference clears the Reference's product only; Copy from Target → All Inputs carries the Target's across.
- A page opened fresh shows the launch modal once; the scripts set `objective5DisclaimerSeen` to skip it.
- `s19-reference.cjs <out>`: `target drawing unchanged: true | target controls unchanged: true` after the
  Reference takes a hip roof, aspect 2 and hidden windows, then `reload returns both drawings: true true`.
- `v3-reference/`: andy-rnd's `ghostedReference`, `referenceDefaults` and `hoverOnScreenModel` specs, changed
  only to open this page (wait for the graph, expand every section, load the 02 sample V3 auto-loads):
  `8 passed`.
- `host-per-model.cjs`: after Trust's write the Reference reads 190.1 with no hosts, the Target 82.8 and
  m_10 `49%` (it read `Unavailable`); the reloaded file shows the same; Copy from Target → All Inputs gives
  the Reference the Target's four hosts.
- `garage-facing.cjs`: 14 lines of `ok`, then `ALL OK`. A West wall with a window and a door turns to the
  Garage facing: the F280 design loss does not move, the window's solar goes to zero in F280's design solar,
  S10's annual gain and the ISO 52016 cooling, the wall and its door take F280 Table 3's shaded row (checked
  by hand in the script), the hover is the NBC note, the Reference does not move, the saved file returns it.
- `f280-run.cjs`: the qualified operator's run (CSA F280-12 Cl. 8.2) of the verification agent's case files.
  It opens each file of `<case inputs dir>/run_list.csv` in a fresh context, as the page's Open does, and writes
  `<out dir>/f280-results.json` and `.csv`: design heat loss and nominal gain with their terms, for the Target
  and the Reference (a variant file's Reference row is the base case), every field of the file against what the
  page holds, and every hosted opening against its wall and overhang. **The case files, the Annex J fixture and
  the results are private (values derived from CSA F280-12): keep all three outside this public repository.**
  The script holds none of them. `--only <regex>` runs some cases, `--jobs <n>` sets the parallel contexts.
- `solar-iso52010.cjs`: `ALL MATCH` (about a minute, no browser or server). O4-VENTING Phase 1: the JS port of
  ISO 52010-1 / Perez (`src/core/SolarISO52010.js`) on every station's hourly solar (`climate/stations/<id>.sol`).
  Its monthly sums equal the station table's `sol_*` at every CWEC station (to the table's 0.01 kWh/m²), and the
  Python's (`tools/climate/solar_hourly.py`) on the same file everywhere (to 1e-6). A NASA POWER station's spread
  against its 20-year table is reported, not tested.
- `display-format.cjs`: `Target changed by a round trip: 0 | Reference: 0` and `long decimals shown: 0` on the
  default project and on case 03 (F280); S04's bill reads `132,938.00`, S21's wall U `0.149`.
- `f280-summary.cjs <out>`: `ALL PASS`. The sheet lists Table E.1's 64 fields in order, each with a value, not
  entered, not carried (one: the interior shading) or not needed; its values are the sections' own; S21's
  record is per model and moves no design load; the saved file brings both models' record back as typed
  ("496 Fake Street" and "0402-96" whole); F280 Mode Off hides the record and the button; the button opens
  `f280-summary.html` in its own tab, whose first page is the summary sheet laid out as Annex D's Figure D.1
  (thirteen blocks, one printed page) ahead of the supplement. With `<out>` it also writes the print PDF by the
  machine's Chrome.
- `easy-expert.cjs <out>`: 70 lines of `ok`, then `ALL OK`. A first launch is in Easy (the class `op-easy` on
  `<html>`), the pill follows Copy from Target, no header cell's caption is its own column's letter in either
  view while row IDs, one-letter units (W, m) and named captions stay. Easy shows no Cell ID but S11's Builder
  buttons and S10's opening rows; Expert shows all of them in one style, the ID column's; no row draws its own
  ID twice; print shows the IDs in Easy too. Every number is right-justified (more than 400 on the default
  project, none left or centred), typed words are left-justified, a caption over numbers is right-justified.
  Help is on in Easy and off in Expert at first (a field's popover opens, with a dark title, or does not), and
  each view keeps its own setting across a reload. Expert shows the same values, the same cells and the same
  saved file (the view and the help setting are not in the file); the view survives a reload and New, and does
  not move the model on screen. S02's prices of gas, propane, wood and oil show only while S.2 is at Utility
  Bills, in both views and per model, and electricity's always. No ID names two different things, the numbers
  of 2026-11-27 are where they were put, and the Reference shows the Target's IDs. S03 in Easy shows its
  inputs and essential values and not its secondary ones (the °F twins among them), all of it in Expert and in
  print, and no input is hidden with F280 Mode On. S04 in Easy shows the fuel table whole at Utility Bills and
  not its derived totals; at Targeted Use its Actual columns go, in both views, and so does S15's ∑ Other
  Energy. S05 in Easy drops its note and its bare compliance percentages and keeps the ✓. S06 shows whole in Easy; S07
  shows its inputs, results and ✓ and not the steps between. S08 shows its inputs, limits and ✓ and not the
  shares of the limit or the wood offset. S09 shows its inputs, each load's energy and gains, the totals and ✓ and not
  the steps or the subtotal. S12's Ae and Ag take the two colours as V3 marks them. V3's reading aids: a typed or chosen value is cyan in
  the Target and red in the Reference, Ae is pale blue and Ag brown in S11, the loss and gain dots take their
  colours, and every row has an unbroken hairline. With `<out>` it writes three
  pictures of the button row.
