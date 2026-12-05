# CSS consolidation — one set of controls and type for every OpenBuilding.ca page

> **Workplan + audit + cold-start handoff for the `obstyles.css` consolidation.** Read section 0 first if you are
> joining fresh. The standard (§3) is ruled (§4); the self-smokes every PR runs are §6.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-05, end of day (laptop `M2max`)

PRs 3, 4 and 5a are merged and live, with the guard's speed-up, the cells' fill and O4's top spacing (#102–#107,
main `8dc0767`, `?v=2026-12-05e`). Andy smoked each on the live site in Safari ("looks good"). Next is PR 5b. Chrome
and Edge on a real Windows machine are still owed, now for #100–#107 together (§6.4).

### What shipped

| PR   | What                                                                                                                                                                                                                                                                                              | Pixels                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| #97  | This workplan: the audit, the standard, Andy's five rulings                                                                                                                                                                                                                                       | none (docs)                                                                                              |
| #98  | 1a: BEAM's code names become OBJECTIVE's (`app-objective`, `op-*`, `js/objective/`, `window.O4`, `O4_State`); `?v=` cache-busting on the stylesheet and entry scripts; `test/witness/css-guard.cjs`                                                                                               | none (guard: 0, every difference explained)                                                              |
| #99  | 1b: sections in the file map's order, one banner each; §6 shared controls (`.ob-link`); §7 out to `database.css` (never deployed); 125 rules nothing names culled; `js/shared/file-handler.mjs` deleted                                                                                           | none (guard: 0 CSS differences)                                                                          |
| #100 | 2: type. The system sans and SF Mono (with Segoe UI and Consolas named for Windows); 72 sizes onto 10 / 12 / 13 / 18; print, the F280 sheet and icons unchanged. The guard gained `--pc [--dpr]`, `legibility` and `wraps`                                                                        | the type, named; PC pass, legibility, print matrix clean                                                 |
| #102 | 3: buttons. Two sizes (26 / 20 px) × four kinds in §6; Bootstrap's `button.btn-sm` is the small size; primary on `--ob-sel` (5.36:1), danger #dc2626 (4.83:1); `--text-dim` #96969c (4.86:1); O4's menu bar 4 / 4                                                                                 | the buttons and the dim colour, named; PC wraps 0; legibility 468 → 270                                  |
| #103 | The guard: a snap in about a minute (was 40). Each state loads once and is resized; the browsers run side by side, four states at a time                                                                                                                                                          | none (tooling)                                                                                           |
| #104 | 4: selects and inputs one 26 px box (12 px, 4 / 8, radius 3, `--ob-input`); the pill is the site's switch (§6); menu items 28 px everywhere                                                                                                                                                       | the controls, named; PC wraps 0; legibility 270 → 252                                                    |
| #105 | O4's editable cells take `--ob-input`; the guard records `::before` / `::after` boxes (the cells' box is one)                                                                                                                                                                                     | the cells' fill only                                                                                     |
| #106 | 5a: every page's own icons (O4, OBC, landing, Deps, Database) to the sprite: 49 names onto 41 Lucide icons and GitHub's mark (Octicons, `graphics/icons/brand/`); `.ob-icon-em`; landing, Deps and Database drop Bootstrap Icons                                                                  | the icons; PC wraps 0                                                                                    |
| #107 | O4 and the OBC Matrix: 4 px over the first card (`#op-content` 16 → 4); the menu bar 4 / 4 in both models                                                                                                                                                                                         | everything up 12 px (8 in the Reference)                                                                 |
| 5b   | 5b (this branch): the icons V3's scripts write at run time (S01, S16, S19, S20, Optimize, Dependency) to the sprite, 7 Lucide icons added; the fold arrows are its chevron, turned while open; Bootstrap Icons leaves both pages and the manifest; `build-icons.mjs` builds the GitHub mark again | the icons; the fold buttons 15 → 14 px tall, nothing else moves; PC wraps 0; legibility 252; print clean |

**Lines:** `obstyles.css` 6,821 → 5,026 after PR 2 (−1,795, −26%), of which 1,068 moved to `database.css` and 727
were deleted; with `file-handler.mjs` (235), 962 lines are gone outright. After PRs 3–5a it is 5,053: §6's one set of
controls took about the lines the pages' own copies gave up. The gain there is one definition, not fewer lines.

**Detail, by PR:**

- **1a**: no `op-X` existed for any `beam-X`; the localStorage keys were renamed without migration (Andy: no visitor
  has saved anything under BEAM's names). Left alone: `js/database.mjs`, the BfCA scripts, V3's code under `src/`.
- **1b**: Take Off, Eh! got its own banner (§5); §9 Landing and §10 Deps moved out from between §8b and §8c; the
  second §8e (the Builders inside O4) is §8h. A rule was culled only when no page, script, V3 file or loaded library
  (Bootstrap's bundle, Chart.js, d3-sankey) names its class or ID; a name built from a prefix (`op-panel-${id}`,
  `"grid-pull-" + side`) counts as named. The three `@media print` blocks are byte-identical.
- **2**: 11 → 10 for captions, IDs, chips and hints, else 12; 9 → 10; 11.5 → 12; 14 → 13; 15–17 → 18. No text under
  10 px is left; nothing clips on the Mac or in the PC pass (device scale 1.0 and 1.25); the print matrix shows all
  8 lines clean; the Easy / Expert witness is ALL OK.

### What remains, in order

1. **The O4 self-sufficiency PR** (Andy 2026-12-01): Playwright installed in this repo, V3's answers frozen into
   a fixture, the v3.046 Excel guard. Opened 2026-12-05 (branch `O4-Self-Sufficiency`); the CSS arc is done.

**Loose ends:**

- PR 5b found `init.js` and `OBC-Navigation.js` are not loaded by either page (`js/objective-boot.js` and
  `js/obc-boot.js` stand in for them), so their icons were left as V3 wrote them, as were `src/obc/index.html` and
  its tests, which load their own Bootstrap Icons. V3's scripts carry no `?v=`: for up to the cache's ten minutes
  after the deploy, a browser holding an old copy of one draws its icons blank.
- The GitHub mark was missing from the sprite #106 shipped: `build-icons.mjs` read the brand icons only under
  `--abcd-sheet`. The landing page's Repo link and O4's showed no mark until PR 5b.

- Chrome and Edge on a real Windows machine: owed for #100–#107 (§6.4).
- O4's help toggle shows one icon in both states (Lucide has no filled circle-help); its label says the state.
- The deploy of #103 failed on GitHub's side ("try again later"); the next deploys succeeded. Nothing to fix.
- `builders/tokens.css`'s `--ob-mono` lacks Consolas: a one-line change for ABCD (the desktop), since the file is
  published from there. `obstyles.css` states the full stack until then.
- The Deps page logs one 404 on the live site: it checks for `database.html`, which is not deployed, and notes it
  as local only. By design, but it reads as an error in the console.

### How to run the guard

Main's snapshots serve every PR until main moves: snap main once, into a folder named by its commit, and keep it.
To make it, serve main from a detached worktree (`nocache-serve.py`), with `data/` linked into it (`ln -s <repo>/data
<worktree>/data`: git ignores `data/`, and without it Take Off's sample and the Database's catalogue fail to load and
diff as false differences); the branch is served from the repo. Then:

    node test/witness/css-guard.cjs snap <main-sha> --base http://localhost:<main port>   # once per merge
    node test/witness/css-guard.cjs snap <after> --base http://localhost:<branch port>
    node test/witness/css-guard.cjs diff <main-sha> <after>
    node test/witness/css-guard.cjs snap <pc> --browser chrome --base … --pc --dpr 1   # then: wraps <after> <pc>
    node test/witness/css-guard.cjs legibility <after>

A snap of both browsers at three widths takes about a minute (2026-12-05; it was 40). Each state loads once and the
other widths are that page resized; the browsers run side by side, four states at a time in each. Checked: against
fresh loads at every width, 0 differences once the mouse is parked; two runs, 0 differences. `--only <state,…>`
and `--width 1512` still narrow it. Bump `?v=` on every page's `obstyles.css` link
in each CSS PR (now `2026-12-05g`), and on a page's entry script when it changes. After a merge, wait for the Pages
deploy and smoke the live site in a fresh browser.

**Firefox, on Rakuna** (Andy 2026-12-05). Playwright's Firefox does not launch on macOS 27, so the Firefox pass runs
on Rakuna (Linux), with Playwright's own Chromium beside it (no Google Chrome there). Snap main and the branch there,
never against a Mac's snap: the fonts differ. In Rakuna's shell first: `export PATH=$HOME/.local/opt/node/bin:$PATH
PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64` (Playwright 1.56.1 does not know Ubuntu 26.04). Then:

    node test/witness/css-guard.cjs snap <dir> --browser chromium,firefox --base http://localhost:8831
    node test/witness/css-guard.cjs cross <dir>        # text Firefox cuts off or breaks where Chromium does not
    node test/witness/css-guard.cjs legibility <dir>

`cross <dir> --against chrome --browser webkit` asks the same of a Mac's snap. A snap counts a text's lines from its
own line boxes since 2026-12-05 (before, from its box's height, so every cell in a row with one wrapped cell read
as two lines): snap main again with the current script before a diff.

### The audit (2026-12-04 morning)

- **Ruled for this arc**:
  - Andy, 2026-11-27: _"refactoring the CSS which may have a lot of duplicated or separate style rules by now, it
    would be nice to standardize button sizes, toggles, sliders, fonts and other style formats"_.
  - schema.md: audit first, bring the list and a proposed standard, then one family at a time.
  - Andy, 2026-12-04: OBJECTIVE, the OBC Matrix and the landing page move to the icon sprite too.
  - The O4 self-sufficiency PR comes after this arc (Andy 2026-12-01).
- **How it was measured**: every visible control on each deployed page, in Chromium at 1512 px, grouped by its
  computed look (font, size, weight, height, padding, border, radius, background, text colour); the menus open; the
  Builders as the reference; then every `obstyles.css` selector tried on every page. The collector and the specimen
  sheet are on the laptop (`.playwright-mcp/css-audit/`, `css-audit-specimens.png`), not in the repo.

---

## 1. The audit

### 1.1 The file

`obstyles.css`: 6,821 lines and 1,309 selectors. 586 of the selectors match nothing on any deployed page at load
(states, print and `database.html` explain many; each must be proven dead before it goes). It has 122 `!important`.

| Section (by its line)           | Lines | Selectors | Match nothing at load | `!important` |
| ------------------------------- | ----: | --------: | --------------------: | -----------: |
| §1–3 foundation, tokens, header |   109 |         8 |                     0 |            0 |
| §4–5 theme + Take Off, Eh!      | 1,171 |       182 |                    56 |           13 |
| §7 Database (never deployed)    | 1,080 |       178 |     174 (not scanned) |           10 |
| §8 O4 shell                     |   123 |        21 |                     0 |            0 |
| §8b O4's sections               | 2,211 |       440 |                   200 |           46 |
| §9 Landing                      |   318 |        61 |                     0 |            0 |
| §10 Deps                        |   394 |        83 |                    26 |            3 |
| §8c Target / Reference          |    85 |        13 |                     1 |            0 |
| §8e Easy / Expert               |   198 |        73 |                    32 |            7 |
| §8f utility bills               |    27 |        13 |                     7 |            1 |
| §8g reading aids                |   173 |        44 |                    17 |            6 |
| §8e (again) Builders in O4      |    75 |        12 |                     7 |            0 |
| §8i OBC Matrix                  |   158 |        39 |                     1 |           26 |
| §8d print                       |   288 |        66 |                     7 |            5 |
| §11 F280 sheet                  |   375 |        76 |                    58 |            5 |

Out of order: §9 and §10 sit inside §8, between §8b and §8c. Two sections are both called §8e, and there is no §8h.
§6 is missing, and Take Off, Eh! has no banner of its own.

**Declared values:**

- 30 distinct font sizes (11px ×85, 10px ×66, 12px ×49, 13px ×23, 14px ×20, 9px ×10, then 11.5, 12.5, 15, 17, 0.95rem…).
- 9 border radii (3, 4, 8, 6, 2, 5, 10, 12, 9).
- Mono is `"Courier New"` in 55 declarations, though `builders/tokens.css` already defines `--ob-mono` (SF Mono, ui-monospace, Menlo).

### 1.2 What the pages show, family by family

| Family          | Distinct looks on the site (not the Builders) | Spread                                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | --------------------------------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Buttons         |                                            21 | heights 16–30 px; text 10, 11, 11.4, 12, 13 px; radii 0, 2.6, 3, 4. Bootstrap's `.btn-sm` (O4's S16–S19 Activate, S17 layouts, WOMBAT, Set Values) is three more sizes of its own (11.4 px, padding 3.3 / 6.5, radius 2.6), and 26 and 28 px tall side by side. The small row buttons (+ window, + / −) are 18 and 19 px. The cross-app links (`.nav-btn`) are 22 px at 11 px. |
| Pills / toggles |                                             3 | O4's pill switch (`.op-pill`, 18 px) on O4 and the OBC Matrix; the section fold arrows ▼ ▶ (`.bw-asm-toggle`, 10 px); the Builders' `.switch` (12 px) is the app's.                                                                                                                                                                                                            |
| Sliders         |                                             1 | O4's `.form-range` (29 of them): one look already.                                                                                                                                                                                                                                                                                                                             |
| Selects         |                                             4 | O4 / OBC 28 px at 12 px (Bootstrap `.form-select-sm`), S11's 11.5 px variant, the white-text variant (not model input), Take Off's 23 px at 11 px on the panel colour.                                                                                                                                                                                                         |
| Text inputs     |                                             6 | 19, 26, 27 (twice, different fonts), 32 px; Courier New for the project name and Take Off's parameters; the Notes box in `-apple-system` 14 px, the only one.                                                                                                                                                                                                                  |
| Editable cells  |                                             1 | one look (12 px, cyan, red in the Reference, grey in the OBC Matrix's prompts); the heights are the rows'.                                                                                                                                                                                                                                                                     |
| Menus           |                                             2 | items 28 px (O4, OBC: Bootstrap) and 25 px (Take Off); titles 30 and 26 px.                                                                                                                                                                                                                                                                                                    |
| Type            |                                            25 | O4 alone shows 25 font / size / weight combinations: Helvetica Neue 12 (780 runs of text), Courier New 10 (245), Helvetica Neue 12 / 500 (207), 11, 10 / 600, 14.4 / 700, Arial Black 26 and 19.5 (the dashboard), Arial 9.8.                                                                                                                                                  |

The Builders, published from ABCD and the reference dress, use:

- one sans (the system's, `-apple-system`) and one mono (SF Mono);
- two sizes, 13 and 10, plus 12 for values;
- two control heights: 21 px with radius 6, and 15 px with radius 3.

---

## 2. Goals

1. One set of controls (button, switch, select, input, menu) and one type scale, defined once in `obstyles.css` and
   used by every page; a page states only what is its own.
2. The names map onto `builders/tokens.css` (schema.md §6), so the site and the Builders share colours, fonts and
   sizes.
3. Smaller: dead rules out, `!important` only where it overrides something we do not own, each with its reason.
4. No calculation change, nothing under `src/` beyond renamed IDs, and no pixel change a PR does not name.

## 3. The standard (ruled 2026-12-04, §4)

- **Type.**
  - Families: `--ob-sans` = the Builders' system stack (`-apple-system`, BlinkMacSystemFont, "Helvetica Neue",
    Helvetica, Arial, sans-serif); `--ob-mono` = `tokens.css`'s SF Mono stack.
  - Five sizes:
    - 10: captions, IDs, chips;
    - 12: table values, inputs, selects, menu items;
    - 13: buttons and menu titles;
    - 18: headings;
    - 22: page titles.
  - 9, 11, 11.4, 11.5, 12.5, 14, 14.4, 15 and 17 fold into these. Print keeps its points (§8d). The dashboard's
    Arial Black numerals stay, as they are V3's.
- **Buttons: two sizes, four kinds.**
  - Sizes: regular 26 px (13 px text, padding 4 / 10, radius 4); small 20 px (12 px, padding 1 / 6, radius 3).
  - Kinds:
    - default: line border, no fill;
    - primary: accent-deep fill, accent border, white. Activate…, Print, the cross-app links, and a latched tool;
    - danger: `--ob-ref`. Set Values;
    - quiet: no border. Menu titles, the sidebar's tabs, the ID-cell buttons.
  - Bootstrap's `.btn-sm` takes these sizes in one place.
- **Switch:** O4's pill (`.op-pill`) is the site's switch. The fold arrows become the sprite's chevrons (with the
  icons PR).
- **Select and input:** one box, 26 px, 12 px text, padding 4 / 8 (a select 22 on the right for its arrow),
  radius 3, `--ob-input` fill, line border. Its text colour says its role: cyan for the user's input (red in the
  Reference), text colour for a choice that is not model input. Numbers in `--ob-mono`.
- **Menus:** one item, 28 px; Take Off's 25 px items take it.
- **Sliders and editable cells:** unchanged; each already has one look.

## 4. Rulings (Andy, 2026-12-04: "yes to all five")

1. **The sans:** the Builders' system stack replaces Helvetica Neue. The print scale is re-measured with
   `test/witness/print/matrix.sh`.
2. **The mono:** SF Mono (`--ob-mono`) replaces Courier New.
3. **The type scale:** five sizes, 10 / 12 / 13 / 18 / 22.
4. **Buttons:** two sizes and four kinds, as §3.
5. **Database:** §7 leaves `obstyles.css` for `database.html`'s own stylesheet, and what that page does not use is
   culled. Andy: _"Database stuff was probably leftovers from BfCA work so if not called it can be culled."_
   `database.html` itself and the BfCA data stay until BfCA answers (CLAUDE.md).

The stacks name Windows' and Linux's fonts as well as the Mac's, so a PC never falls through to Arial or Courier New
(§6):

- sans: `-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
- mono: `"SF Mono", ui-monospace, Menlo, Consolas, "Cascadia Mono", "Liberation Mono", monospace`.

`builders/tokens.css`'s `--ob-mono` lacks Consolas. It is ABCD's file, so that line goes to the desktop as a change
there; until then, `obstyles.css` states the full stack itself.

## 5. The PRs, in order

| PR  | Scope                                                                                                                                                                                            | Pixels                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| 1   | The rename (`js/beam/`, `app-beamweb`, the `beam-*` IDs, each ID's readers found first); the sections in page order, one banner each; a new shared "controls" section; rules proven dead removed | none (the guard: 0 differences) |
| 2   | Type: the families and the five sizes (rulings 1–3)                                                                                                                                              | named, by screenshot            |
| 3   | Buttons (ruling 4)                                                                                                                                                                               | named                           |
| 4   | Selects, inputs, the switch and menus                                                                                                                                                            | named                           |
| 5   | Icons: O4, the OBC Matrix, the landing page and Deps to the sprite; Bootstrap Icons leaves the manifest when no page loads it                                                                    | named                           |

Then the O4 self-sufficiency PR (Playwright installed here, V3's answers frozen into a fixture, the v3.046 Excel guard).

**The guard, every PR** (`test/witness/css-guard.cjs`):

- `snap` before and after the change, then `diff` the two runs. It records every element's computed look and box:
  - on every page, in each state: Take Off with the sample, O4 in Target Expert, Target Easy and Reference with
    every section open, menus open, the OBC Matrix, the F280 sheet, Deps and Database;
  - at 1280, 1512 and 1728 px;
  - in Chrome and in WebKit.
- Elements are keyed by their place in the page, so a rename is 0 differences.
- A difference the PR does not name blocks it.

## 6. Self-smokes: the same look after a hard refresh, on a Mac and on a PC

Andy, 2026-12-04: _"make sure the workplan includes some agentic self-smokes to confirm the new consolidated CSS looks
the same as what we have after a hard proper refresh. We need to be sure text reads well on several browsers,
chrome, safari, for PC users and for Mac users."_

Claude runs these before asking for a merge, and reports them in the PR:

1. **A hard refresh, every time.**
   - Each guard state opens in a fresh browser context: no cache and no storage, as a hard refresh leaves it.
   - The local server sends no-cache headers (`nocache-serve.py`).
   - Every page's `obstyles.css` link and the O4 and OBC entry scripts carry `?v=<date>`. Each CSS PR bumps it, so a
     visitor's browser cannot pair new HTML with a stylesheet Pages let it keep (Pages allows 10 minutes).
2. **After the merge, the live site.**
   - Once Pages has deployed, a fresh browser loads every page from openbuilding.ca.
   - It checks that the served `obstyles.css` is the merged one (its `?v=`, and a rule the PR added) and
     screenshots each page against the local "after" run.
3. **Chrome and Safari on a Mac.**
   - The guard runs in the installed Chrome (`channel: "chrome"`) and in Playwright's WebKit, Safari's engine.
   - Print runs through the real Safari path (`wkprint.swift`) in `test/witness/print/matrix.sh` whenever type or
     §8d changes.
4. **A PC, as near as a Mac can come.**
   - Windows fonts are not on this Mac, so the guard's `pc` pass (added with PR 2) does three things:
     - drops the Mac-only families, so the stack falls to Segoe UI's metric stand-in (Arial) and to Courier New;
     - renders at device scale 1.0 and 1.25 (Windows' common settings; a Mac renders at 2);
     - fails on any text that clips or wraps where the Mac run did not.
   - Andy, or anyone on a Windows machine, smokes Chrome and Edge before the type PR merges.
     - That is the one check an agent cannot do here.
5. **Text that reads well, in every browser.**
   - A `legibility` pass (added with PR 2) reads every run of text on every page and lists:
     - any text under 10 px;
     - any contrast under 4.5:1 against its background (3:1 at 18 px and over), as WCAG AA;
     - any text cut off by its box.
   - The type PR must list none it does not name.
6. **The witnesses as before**: `easy-expert.cjs` (69 checks), and `onepage.cjs` and `print/matrix.sh` when print is
   touched.
