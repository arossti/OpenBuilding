# O5-LIGHT-MODE — light and dark, one switch for every page; S17 in dark and on resize

> **Workplan + design spec + cold-start handoff for the light mode workstream.** Read section 0 first if you are
> joining fresh.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (session 2 — built, witnessed, in one PR)

- **Branch / PR**: `O5-light-mode`, one PR. `main` is untouched until Andy merges.
- **What landed**:
  - `21cdbfe` T1 to T4: the switch, the variables, light's values, S17's own styles and its size by the window.
  - session 2: S17's fullscreen tested in a window on screen and three faults in it fixed (the exit icon the size
    of the panel; the floating panels left on the page after Escape; the legend's button saying Show while the
    legend showed); a chosen node's label readable at the fitted zoom; the witnesses `theme.cjs` and
    `s17-fullscreen.cjs`; this document; seven pictures committed by mistake under `undefined/` removed.
- **Architectural touches**: `js/shared/theme-boot.js` (new), `obstyles.css` §4 / §4b and S17's block,
  `js/ob-apps.mjs` (`themeItem`), every page's `<head>`, `src/core/Dependency.js`, `graphics/icons` (sun, moon),
  `test/witness/css-guard.cjs` (`--theme`), `test/witness/print/chrome-print.cjs` (`light`).
- **A colour written by script is the theme's too**: an inline `style.color` or an injected `!important` rule is
  out of §4b's reach unless it names a variable. Write `var(--gold)`, never `#e9c46a`; where V3 writes a literal
  (Section01's mode words, Section08's ✓), the stylesheet overrides it through a `--th-*` variable whose dark
  value is V3's own. `theme.cjs` step 9 holds the ones found.
- **Dev loop notes**: a CSS change is now guarded in both themes (§6, T5). Fullscreen cannot be tested without a
  window: `s17-fullscreen.cjs` opens Chrome on screen and needs the machine left alone for about a minute and a half.
- **2026-12-18, branch `O5-s17-hierarchical` (its own PR)**: S17's Hierarchical lays itself out (§7, the first
  answered question; T7). Dagre is no longer loaded. `s17-hierarchical.cjs` is its witness.

### What O5-LIGHT-MODE is

Andy, 2026-12-17: _"by full stack I meant all of it, a light mode and a dark mode with a switch, this can be a
global variant with common css for all pages and elements and S sections of O5"_. So: every page of the site
(OBJECTIVE, Take Off, the OBC Matrix, the F280 sheet, the manifest) has a light theme and a dark theme, one switch
changes all of them, and the choice is this browser's. The same day's second request is in it too: S17 Dependency
Graph legible in dark, and sized by the window.

### What O5-LIGHT-MODE is NOT

- Not a second stylesheet and not a second set of rules: light is one block of values (§5).
- Not a change to print. Print is ink on white from either theme; the light rules are screen-only.
- Not the Builders. Their pages are ABCD.EARTH's build output and stay dark, in their popup too, until ABCD
  publishes light values (§10).
- Not a version. Andy, 2026-12-17, during session 2: _"we don't need to keep bumping versions with PRs"_. The
  build stays 5.001 (§7).
- Not a change to any calculated value: `parity.cjs` ALL MATCH.

### Where to pick up next (cold-start one-liner)

Merged or waiting on Andy's word to merge; after the merge, send the desktop the Builders note (§10). S17's two
older limits (§7, still open) are his to rule.

---

## 1. Goals

1. One switch, on every page, that changes every page: View ▸ Light Mode / Dark Mode where a page has menus, a
   button in the header where it has none.
2. Dark is the default; light is a choice kept per browser.
3. Dark looks exactly as it did before the work (the guard: no difference it does not name).
4. Light holds text to the contrast dark holds it to.
5. The same printed sheet from either theme.
6. S17's graph reads in both themes, fills the frame the window gives it, and re-fits when the window changes.

## 2. Reference source

Dark is the reference: the pages as `main` `fa08a16` drew them. Light's neutrals are the zinc greys dark already
uses, turned over, with the accent and the status colours deepened until they read on white (WCAG AA, 4.5:1; 3:1
at 18 px and over), measured by `css-guard.cjs legibility`. S17's colours on white are V3's own
(`objective.openbuilding.ca`).

## 5. Architecture sketch

- **The theme is a class on `<html>`**: `theme-dark` or `theme-light`. `js/shared/theme-boot.js` is a classic
  script, the first thing in each page's `<head>`, ahead of the stylesheet, so a page is never drawn in the other
  theme first. It reads the key `obTheme` in `localStorage` ("light"; absent is dark), wires any element marked
  `data-ob-theme-toggle`, keeps the words (`data-ob-theme-label`: what a click will show) and the icon
  (`data-ob-theme-icon`) in step, follows a change made in another tab (the storage event), and fires `ob-theme`
  on `window` for anything drawn by script. `window.OBTheme`: `get()`, `set()`, `toggle()`, `refresh()`.
- **The values are variables** (`obstyles.css` §4): every colour a rule once wrote out as ground, ink or line is
  a `--th-*` variable holding exactly the value it had. §4b is light: one block under
  `@media screen { html.theme-light { … } }` that gives those variables, and ABCD's `--ob-*` tokens, their light
  values. A new rule takes a variable for anything that is ground, ink or line; a literal colour is right only
  for data (a category's swatch, a material) and for paper (the F280 sheet, a PDF).
- **S17** (`src/core/Dependency.js`, V3's): each ink is written `var(--dg-…, V3's colour)`. Dark sets the
  variables on screen; light and print leave them unset, so there the graph is V3's on white. The frame's height
  is `clamp(380px, 100vh − 410px, 1100px)`; the drawing's viewBox is the frame's size in pixels (`measure`), and
  a `ResizeObserver` re-centres the forces and re-fits the graph (`resized`). Fullscreen is the frame alone; its
  controls and info panel are copies floating over the graph, cleared by `leftFullscreen` however it is left.
  A label is `12px / min(zoom, 1)`: 12 px on screen while the graph is zoomed out, growing with it past 1.
- **S17's Hierarchical** (2026-12-18, `Dependency.js` `layers`, pure): down the drawing a node's band is its
  depth, the longest chain of dependencies under it, so the fields nothing feeds are the top band and every link
  runs down (one link closes a loop, `j_50 > h_49`, and runs up); across it each section keeps a column, named
  over it on a slant. A band's nodes of one section fill their column line by line in the sheet's order. The
  columns' widths are chosen for the frame's shape, so a frame that changes size (the window, fullscreen) is laid
  out anew; the fit keeps the names clear of the frame's edges and of fullscreen's floating panels (`fitInset`).
  The forces stay stopped while it shows: a dragged node moves alone.

## 6. Phase breakdown

| Task | Scope                                                                                                                                                         | Status                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1   | The switch: `theme-boot.js`, View ▸ Light Mode / Dark Mode in OBJECTIVE, Take Off and the OBC Matrix, a button on the F280 sheet and the manifest; sun, moon. | Done. `theme.cjs`.                                                                                                                                                               |
| T2   | The variables and light's values (`obstyles.css` §4, §4b).                                                                                                    | Done. Dark: the guard showed 0 differences after the conversion. Light: 210 legibility findings over three widths and two browsers, against dark's 258 (the same 258 as `main`). |
| T3   | S17 in dark: its own style block (O5 never loaded V3's: legend swatches, fullscreen panels, frame), inks as variables.                                        | Done.                                                                                                                                                                            |
| T4   | S17 by the window: frame height, viewBox, re-fit; fullscreen; labels.                                                                                         | Done. `theme.cjs` (resize, labels), `s17-fullscreen.cjs`.                                                                                                                        |
| T5   | The guards: `css-guard.cjs snap --theme light`, `chrome-print.cjs … light`, the two witnesses.                                                                | Done.                                                                                                                                                                            |
| T7   | S17's Hierarchical: the page's own layout, by section; Dagre leaves.                                                                                          | Done, 2026-12-18, its own PR. `s17-hierarchical.cjs`.                                                                                                                            |
| T6   | The Builders in light.                                                                                                                                        | ABCD.EARTH's (§10). Not started.                                                                                                                                                 |

**Guarding a CSS change from here on**: snap `main` and the branch in each theme and diff like with like.

    node test/witness/css-guard.cjs snap <main-dark>   --base http://localhost:<main's port>
    node test/witness/css-guard.cjs snap <branch-dark>
    node test/witness/css-guard.cjs diff <main-dark> <branch-dark>
    node test/witness/css-guard.cjs snap <branch-light> --theme light
    node test/witness/css-guard.cjs legibility <branch-light>

## 7. Open questions

### Still open

- ❓ S17's labels show for the node under the pointer and for a chosen node and its neighbours, as V3's do.
  Recommendation: yes to also showing every label once the graph is zoomed in far enough for them to clear each
  other, in a later PR.

### Answered (Andy, 2026-12-18)

- **S17's Hierarchical**: _"Safari crashed on the desktop when I entered Dependency Graph fullscreen and pressed
  hierarchical, please note as a bug to fix"_, then _"Can you try to fix the S17 Safari Crash?"_. The layout was
  Dagre's: over O5's 1,839 nodes and 3,078 links (V3 has 599 nodes) it held the page for 27 s in Safari, 34 s in
  Chrome and 39 s in WebKit, then returned a drawing 106,601 px wide and 2,087 tall, shown unfitted. On the
  laptop Safari sat through it, in a window and in fullscreen; the desktop's crash was not reproduced there. The
  hierarchy is now laid out by the page, by section (§0, "S17's Hierarchical"), in 26 to 61 ms, and fitted. Smoked in
  the laptop's Safari 27.2 with real clicks: Hierarchical in the window, into fullscreen, Hierarchical there, out
  by Escape. Andy on seeing it: _"your new hierarchical display is vastly superior to what we had, BRAVO!"_
  Still his to confirm: the same on the desktop, where it crashed.

### Answered (Andy, 2026-12-17)

- **The scope**: both themes, a switch, every page and every section (the quotation in §0).
- **The default**: _"Yes dark default"_. Light is a choice kept per browser.
- **The version**: first _"yes 5.002"_, then during session 2 _"we don't need to keep bumping versions with
  PRs"_. No bump: the build stays 5.001, and a PR does not carry a version of its own from here on.

## 10. Relationship to sibling workstreams

- **CSS-CONSOLIDATION** made this possible: one stylesheet, one set of tokens. Its guard is this work's proof.
- **The Builders (ABCD.EARTH)**: published pages, dark only. To follow the switch, ABCD's pages would read the same
  key (`obTheme`) and `builders/tokens.css` would gain light values; §4b's `--ob-*` block is the proposal. A note
  for the desktop, not a change made from here.
- **O5-VERSION**: unaffected (no bump).

---

## Appendix — Changelog

| Date       | Commit    | Change                                                                                                                                                                                                                                                                                               |
| ---------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-17 | `21cdbfe` | T1 to T4, the guard's `--theme`.                                                                                                                                                                                                                                                                     |
| 2026-12-17 | session 2 | Fullscreen's three faults, labels readable at the fitted zoom, the two witnesses, this workplan.                                                                                                                                                                                                     |
| 2026-12-17 | review    | The code review of #325, seven findings, all light's: inks a script or V3 writes itself (Take Off's scale label, scale dialog heading, panel rows and schedule chip; S01's mode words and percentages; the sections' ✓ and ✗) take a theme variable; a page from Back / Forward reads the key again. |
| 2026-12-18 | T7        | S17's Hierarchical laid out by the page, by section (`layers`); Dagre no longer loaded; a drag in it moves one node; fullscreen's buttons show the active layout; `s17-hierarchical.cjs`.                                                                                                            |
