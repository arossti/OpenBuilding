# CSS consolidation — one set of controls and type for every OpenBuilding.ca page

> **Workplan + audit + cold-start handoff for the `obstyles.css` consolidation.** Read section 0 first if you are
> joining fresh. The standard (§3) is ruled (§4); the self-smokes every PR runs are §6.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-04 (laptop `M2max`, the audit)

- **Branch / PR**: `CSS-Consolidation-Audit` (this file only).
- **What landed before it, the same day**: the tool map (#94), Take Off, Eh!'s File / Edit / View (#95), and the icon
  sprite with ABCD's own glyphs (#96, `graphics/icons.svg`, `npm run icons`).
- **Ruled for this arc**:
  - Andy, 2026-11-27: _"refactoring the CSS which may have a lot of duplicated or separate style rules by now, it
    would be nice to standardize button sizes, toggles, sliders, fonts and other style formats"_.
  - schema.md: audit first, bring the list and a proposed standard, then one family at a time.
  - The code-name rename goes with it (`js/beam/` → `js/objective/`, `app-beamweb` → `app-objective`, the `beam-*`
    IDs).
  - Andy, 2026-12-04: OBJECTIVE, the OBC Matrix and the landing page move to the icon sprite too.
  - The O4 self-sufficiency PR comes after this arc (Andy 2026-12-01).
- **How the audit was measured**: every visible control on each deployed page, in Chromium at 1512 px, grouped by
  its computed look (font, size, weight, height, padding, border, radius, background, text colour).
  - The pages: landing, Take Off with the sample PDF, OBJECTIVE in Expert view with every section open (Target and
    Reference), the OBC Matrix with every section open, the F280 sheet and Deps.
  - The menus were measured open; the Builders were measured as the reference.
  - Then every `obstyles.css` selector was tried on every page.
  - The collector and the specimen sheet (one crop per look) are on the laptop: `.playwright-mcp/css-audit/`, and
    `css-audit-specimens.png` beside it. They are not in the repo.

### Where to pick up next

PR 1 of §5 (no pixel changes), in two parts:

- **1a, the rename**, on `CSS-1-Rename`;
- **1b**, on `CSS-1b-Reorder`:
  - the sections in the order the file map lists, one banner each: Take Off, Eh! got its own (§5); §9 Landing and
    §10 Deps moved out from between §8b and §8c; the second §8e (the Builders inside O4) is §8h;
  - §6 is the new shared controls section: so far the shared header's title and `.ob-link`, the running-text link
    (was `.db-kv-link`, which O4, the OBC Matrix and Deps borrowed from the Database);
  - §7 left for `database.css`, beside `database.html` (never deployed); one rule the page never draws went with it;
  - 125 rules and 5 selectors removed whose class or ID no page, script, V3 file or loaded library names (a name a
    script builds from a prefix, as `op-panel-${id}` or `"grid-pull-" + side`, counts as named): mostly BEAMweb's
    assembly picker, PROJECT tab and dependency-graph stub, and O4's first sidebar footer and TBD panel;
    `obstyles.css` went from 6,821 lines to 5,025;
  - `js/shared/file-handler.mjs` (imported by nothing) deleted.

- **2, type**, on `CSS-2-Type` (rulings 1–3): the families are the system sans and SF Mono (`obstyles.css` §2's
  tokens; the mono stack names Consolas); 72 sizes folded onto 10 / 12 / 13 / 18 (11 → 10 for captions, IDs, chips
  and hints, else 12; 9 → 10; 11.5 → 12; 14 → 13; 15–17 → 18). Print's points, the F280 paper sheet and icon glyphs
  are unchanged. The guard gained `--pc [--dpr]`, `legibility` and `wraps` (§6.4–5).
  - Named, not fixed here (the palette, PR 3): white on `--accent` (#0891b2) is 3.68:1, the primary buttons and the
    cross-app links; `--text-dim` on the panels is 4.22:1. `legibility` treats a translucent ground as opaque, so
    its lowest readings (1.09, 1.43) are not to be trusted yet.

Next: PR 3, buttons.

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
