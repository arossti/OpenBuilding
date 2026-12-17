# O5 — OBJECTIVE 4.0 becomes OBJECTIVE 5.000

> **Workplan + cold-start handoff for the version bump.** Read section 0 first if you are joining fresh. Nothing in
> this document is built: it is the plan for one PR, and Andy's rulings on it (§4).

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (session 1 — the plan only)

- **Branch / PR**: `O5-version-workplan`, this document alone. The bump itself is a later PR, `O5-version-bump`.
- **What landed**: nothing in the app. The inventory below was counted on `main` `191f2bc`.
- **Dev loop notes**: the bump moves no calculated value. Its proof is `parity.cjs` ALL MATCH, `css-guard.cjs`
  unchanged, and a search that finds no "4" left where a user reads one.

### What O5 is

Andy, 2026-12-17: _"I think it is time we migrate the O4 versioning convention to O5. It has graduated now."_ The
live V3 site has called itself 4.012 for over a year, so "OBJECTIVE 4.0" on this site reads as older than the
tool it replaces. _"V4 and O4 is the shorthand for the development cycle, but V5 or O5 really is where we are at as
of today"_, and _"It will stay V5 or O5 as it ports into ABCD also."_

So: the tool's name where a user reads it becomes **OBJECTIVE 5.000**; the shorthand in code, comments, branches and
new documents becomes **O5** (V5 for the generation). O4 and V4 remain the name of the development cycle that
produced it, and stay wherever they are history.

### What O5 is NOT

- Not a change to any calculation, file format, field ID or section number.
- Not a claim about a standard. The standards chips (`js/ob-standards.mjs`: CSA F280 ✓ Pending, ASHRAE 140 ⏳) change
  only when their own evidence does.
- Not the retirement of V3. `objective.openbuilding.ca` stays as it is until Andy rules its sunset.
- Not a rewrite of history: merged PR titles, dated rulings, signed reports and the `O4-*` workplans' own records
  keep the name they were written under.

### Where to pick up next (cold-start one-liner)

§4 is answered. Do §3 Phase 1 to 3 as one PR on `O5-version-bump`, then tag the release for the F280 run.

---

## 1. Goals

1. A user never reads "4.0" as this tool's version: titles, masthead, disclaimer, status bar, menus, the F280
   summary sheet, the dependency page, Take Off's and the OBC Matrix's references to it.
2. One shorthand from here on: O5 in new code comments, branch names, PR titles and workplans.
3. Nothing a user has in their browser is lost by the rename without it being said.
4. The names outside this repo (ABCD.EARTH, andy-rnd, the private F280 and 140 kits) are listed and handed to
   whoever owns each; none is changed from here without that owner.
5. F280 is verified on the software as released: a final validating run by the verification agent on OBJECTIVE
   5.000, after which F280's engine is pinned (Andy 2026-12-17; §4 Answered).

## 2. Inventory (main `191f2bc`; `builders/`, `lib/`, `node_modules/` and V3's frozen answers excluded)

| Tier | What                            | Where                                                                                                                                                                                                                                                                                                                                                       | Size                  |
| ---- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| A    | The name a user reads           | `objectivepro.html` (title, description, masthead hover, the disclaimer's heading, alert and "What 4.0 changes", the status bar and build tag), `f280-summary.html` + `js/f280-summary.mjs` ("Produced … by OBJECTIVE 4.0"), `js/ob-apps.mjs` (the View menus' tools list), `js/ob-disclaimer.mjs`, `dependencies.html`, `takeoffeh.html`, `obcmatrix.html` | 38 places, 12 files   |
| B    | What the browser keeps          | `localStorage`: `objective4DisclaimerSeen`, `objective4View`, `objective4Help` (`js/objective4.mjs`); `O4_State`, `O4_Last_Imported_State` and the global `window.O4` (`js/shared/state-manager.mjs`, the first-generation store, still loaded and cleared)                                                                                                 | 5 keys, 1 global      |
| C    | File names                      | `js/objective4.mjs` (the entry script; 47 files say `objective4`, most of them witnesses setting the disclaimer key), `test/witness/v3-answers/o4-changes.json`, `css-guard.cjs`'s shot names (`o4-target-expert` …), the workplans `O4-140.md`, `O4-CROSSROADS.md`, `O4-VENTING.md`                                                                        | 6 files, ~80 mentions |
| D    | Shorthand in comments and prose | `O4` in 55 files (439 places: `test/witness/` 36 files, `src/` 21, `js/` 20, the workplans, `schema/schema.md`, `README.md`, `CLAUDE.md`); `V4` / `v4` in 19 files (124 places)                                                                                                                                                                             | ~560 places           |
| E    | Outside this repo               | ABCD.EARTH's documents and anything the Builders' pages say (the desktop's); andy-rnd's README and open issues; the private F280 kit (the signed Rev. 1 verification report and the requirements matrix name OBJECTIVE 4.0); the private ASHRAE 140 report; the agents' memory folder                                                                       | listed, not counted   |

Not in the inventory because it is not this tool's version: the Excel workbook's v3.046 (the workbook's own
number, `FileHandler.processImportedExcel`), V3's page under `src/obc/index.html` ("OBJECTIVE 4.011", V3's own),
and library versions.

A house CSV states no application version today (it carries `building.engine` and the field headers), so no
file changes. The disclaimer's line "Files say their version, so a 4.0 project always reopens whole" describes
something the CSV does not do: the sentence is removed (§4).

## 3. Phases (one PR, three commits, so each can be read alone)

| Phase | Scope                                                                                                                                                                                                                                                                                                                                                                                            | Proof                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1     | **Tier A**: every "OBJECTIVE 4.0" a user reads becomes "OBJECTIVE 5.000"; "What 4.0 changes" becomes "What 5 changes"; the disclaimer as §4 rules it. The number is one constant (`js/shared/version.mjs`).                                                                                                                                                                                      | `test/witness/version.cjs`: every served page states the constant's number and none states 4.0; the F280 summary sheet reads 5.000. |
| 2     | **Tiers B and C**: the entry script becomes `js/objective5.mjs` (its `?v=` bumped, `dependencies.html` and the witnesses following); the three `objective4*` keys become `objective5*`, not carried over; `window.O4` becomes `window.O5`, and the first-generation store's two `O4_*` keys keep their names (the page only clears them); `o4-changes.json` and the css-guard shot names follow. | `parity.cjs` ALL MATCH; `css-guard.cjs` no difference beyond the name on the page; the witnesses that set the disclaimer key pass.  |
| 3     | **Tier D**, by the rollover date: `README.md` and `CLAUDE.md` describe the tool as it stands, so they say O5 / OBJECTIVE 5.000. Comments, workplans and records written before 2026-12-17 keep O4.                                                                                                                                                                                               | `npm run lint`; prettier on the files touched.                                                                                      |
| 4     | **Tier E**, after the PR merges: a note to the desktop for ABCD.EARTH and the Builders; andy-rnd's README; the private 140 report at its next build; the release tag for the F280 verification agent's final run (§4 Answered), and the operator's run at it. The memory index takes a line saying O4 = O5 from 2026-12-17.                                                                      | Each owner's own.                                                                                                                   |

Order matters only in that Phase 2 renames the script every witness loads, so it lands with the witnesses in
the same commit.

## 4. Questions

### Still open

None.

### Answered (Andy, 2026-12-17)

- **The name**: O5 / V5 / OBJECTIVE 5, here and in ABCD.
- **The number is 5.000**, three decimals as V3's 4.012, so minor builds carry (5.001 …): _"5.000 works so we can
  carry minor builds, O3 was pinned at 4.012"_. Where a page states the tool's version it reads "OBJECTIVE 5.000";
  the number is one constant, and a witness holds every page to it.
- **The rollover date is 2026-12-17**: _"Our rollover date is now, Dec 17, so docs before this date can carry
  O4."_ So the three `O4-*.md` workplans keep their names and their words, as does every dated record, merged PR
  and comment written before it. From this date new text says O5, and new workplans are named `O5-*`. Phase 3
  shrinks to the documents that describe the tool as it stands (`README.md`, `CLAUDE.md`).
- **The browser's keys are renamed and not carried over**: _"we have no users of our andy repo version of 04 here,
  so no user will care."_ A browser that had seen the disclaimer sees it once more.
- **The disclaimer keeps "in development" and DEMO ONLY for now**: _"we never lost the beta because development
  is constant. We may lose demo after the ABCD port and more case studies land."_ Its "OBJECTIVE 3 stays live"
  becomes "the earlier OBJECTIVE (4.012) stays live at objective.openbuilding.ca".
- **The CSV states no version in this PR.** The disclaimer's sentence that files say their version is removed.
- **The F280 verification**: the verification agent makes a final validating run on the release under its 5.000
  name, with the current run harness, so his tests are current on the public release; after it F280's performance
  is pinned, with no change to its engine. Asked of him on the private repository (andy-rnd issue 33). It does not
  wait for CSA's answer on the errata, which may take months. The operator's run of his 45 files on `main`
  `191f2bc` gives every loss and gain of the tagged run of 2026-11-26, so the release tag follows the bump, and the
  F280 chip's ✓ then rests on a report that names the software as released.

## 5. Minor builds

### 5.001 (2026-12-17)

Andy, 2026-12-17: _"Yes, bump to 5.001 and rebuild the 140 report"_. 5.001 is `main` after #322 (O5-V9-COOLING: the
Hourly engine's cooling is its own hourly year, on the page) and #323 (O5-SANKEY-ENGINES: under Monthly and Hourly
the heating rows of S09–S13 are the engine's own, S10's row G.6, S16's Sankeys from one table of links). The private
140 report named 5.000 and described the tag; it is rebuilt for 5.001.

- **What the bump is**: the one constant (`js/shared/version.mjs`) and the pages' static text (`objectivepro.html`,
  `f280-summary.html`, `dependencies.html`), 11 places in 3 files; `node test/witness/version.cjs` ALL PASS. No
  calculated value moves by it.
- **Proved on `main` `b9ccd21` before the bump** (the operator's runs, private, outside this repository), against
  the runs at the tag `objective-5.000`:
  - **ASHRAE 140**, the whole case set under each engine: Static, 0 figures differ; Monthly and Hourly, every heating
    and cooling result identical. The figures that differ are the heating rows the harness reads from the page under
    Monthly, which #323 moved on purpose; no result, pass band or delta reads them.
  - **CSA F280**, the verification agent's 45 cases: every loss and gain and their terms, 35,128 values, 0 differ.
- **F280's engine stays pinned at 5.000's** (§4): F280 Mode runs under Static only, and neither #322 nor #323 moves
  a Static figure. The verification agent's final run was asked for at the tag `objective-5.000` (the private
  repository, issue 33) and that request stands as written; a later build is held to it by the operator's run of the
  same 45 files, as above.
- **After the PR merges**: the tag `objective-5.001`; the operator's formal 140 run at it; the report rebuilt.
