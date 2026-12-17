# O5 — OBJECTIVE 4.0 becomes OBJECTIVE 5.0

> **Workplan + cold-start handoff for the version bump.** Read section 0 first if you are joining fresh. Nothing in
> this document is built: it is the plan for one PR, and the questions Andy rules before it.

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

So: the tool's name where a user reads it becomes **OBJECTIVE 5.0**; the shorthand in code, comments, branches and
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

Get Andy's answers to §4, then do §3 Phase 1 to 3 as one PR on `O5-version-bump`.

---

## 1. Goals

1. A user never reads "4.0" as this tool's version: titles, masthead, disclaimer, status bar, menus, the F280
   summary sheet, the dependency page, Take Off's and the OBC Matrix's references to it.
2. One shorthand from here on: O5 in new code comments, branch names, PR titles and workplans.
3. Nothing a user has in their browser is lost by the rename without it being said.
4. The names outside this repo (ABCD.EARTH, andy-rnd, the private F280 and 140 kits) are listed and handed to
   whoever owns each; none is changed from here without that owner.
5. F280 is verified on the software as released: a final validating run by the verification agent on OBJECTIVE
   5.0, after which F280's engine is pinned (Andy 2026-12-17; §4 Answered).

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
something the CSV does not do: see §4 Q4.

## 3. Phases (one PR, three commits, so each can be read alone)

| Phase | Scope                                                                                                                                                                                                                                                                                                                                                   | Proof                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | **Tier A**: every "OBJECTIVE 4.0" a user reads becomes "OBJECTIVE 5.0"; "What 4.0 changes" becomes "What 5.0 changes"; the disclaimer's wording as Andy rules it (Q3).                                                                                                                                                                                  | A search of the served pages' text for "4.0" finds only library versions; the F280 summary sheet and the print witness read 5.0.        |
| 2     | **Tiers B and C**: the entry script becomes `js/objective5.mjs` (its `?v=` bumped, `dependencies.html` and the witnesses following); the three `objective4*` keys become `objective5*`, each read once from its old name and then removed (Q2); `window.O4` and the two `O4_*` keys as Q2 rules; `o4-changes.json` and the css-guard shot names follow. | `parity.cjs` ALL MATCH; `css-guard.cjs` no difference; a browser holding the old keys opens with its disclaimer seen and its view kept. |
| 3     | **Tier D**: O4 → O5 and V4 → V5 in comments, `README.md`, `CLAUDE.md` and `schema/schema.md`'s current-state text, where the sentence is about the tool as it stands. Dated records keep their words (Q1).                                                                                                                                              | `npm run lint`; prettier on the files touched; the diff holds no line outside comments and prose.                                       |
| 4     | **Tier E**, after the PR merges: a note to the desktop for ABCD.EARTH and the Builders; andy-rnd's README; the private 140 report at its next build; the release tag for the F280 verification agent's final run (§4 Answered), and the operator's run at it. The memory index takes a line saying O4 = O5 from 2026-12-17.                             | Each owner's own.                                                                                                                       |

Order matters only in that Phase 2 renames the script every witness loads, so it lands with the witnesses in
the same commit.

## 4. Open questions

### Still open

- ❓ **Q1. Do the three `O4-*.md` workplans keep their file names?** Recommended: yes. They are the record of the O4
  cycle, and merged PRs, andy-rnd's addenda and the memory notes link to them by name. Each gets one line at its
  top saying O4 is OBJECTIVE 5.0 from 2026-12-17; new workplans are named `O5-*`.
- ❓ **Q2. Should a returning browser keep what it has (disclaimer seen, Easy / Expert, Help) across the rename?**
  Recommended: yes, by reading each old key once. The ruling of 2026-12-04 that storage keys rename freely (no
  outside users yet) would also allow dropping them; carrying them costs a few lines. `O4_State`,
  `O4_Last_Imported_State` and `window.O4` belong to the first-generation store, which the page only loads and
  clears: recommended to rename the global to `window.O5` and leave the two keys' clearing in place under both names.
- ❓ **Q3. Does graduation change the disclaimer's "DEMO ONLY … DO NOT USE for real projects yet. For production
  work, OBJECTIVE 3 stays live"?** Recommended: no in this PR; the bump renames, and the wording of fitness for use
  is its own ruling. But that sentence calls the live site "OBJECTIVE 3" while the live site calls itself 4.012:
  recommended to say "the earlier OBJECTIVE stays live at objective.openbuilding.ca" until V3's sunset is ruled.
- ❓ **Q4. Should the house CSV state the version that wrote it?** The disclaimer says files do; they do not.
  Recommended: no in this PR (it is a file-format change, with its own refusal rules); remove the sentence from the
  disclaimer now and open a separate item if wanted.
- ❓ **Q5. Is the number shown "5.0", or does it carry a build (5.0.1, 5.001 as V3's 4.012 did)?** Recommended:
  "OBJECTIVE 5.0" on every page, and the status bar's build tag carries the entry script's date stamp, which
  already changes with every release.

### Answered

- **The name** (Andy 2026-12-17): O5 / V5 / OBJECTIVE 5.0, here and in ABCD.
- **The F280 verification** (Andy 2026-12-17): the verification agent makes a final validating run on the
  release under its 5.0 name, with the current run harness, so his tests are current on the public release; after
  it F280's performance is pinned, with no change to its engine. Asked of him on the private repository (andy-rnd
  issue 33). The operator's run of his 45 files on `main` `191f2bc` gives every loss and gain of the tagged run of
  2026-11-26, so the release tag follows the bump, and the F280 chip's ✓ then rests on a report that names 5.0.
