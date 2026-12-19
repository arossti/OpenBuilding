# OpenBuilding.ca — browser tools for Canadian buildings

> Rewritten 2026-11-25 after the landing-page cleanup (the EC Matrix, EPD-Parser and CCLIMB deleted; BEAM's tabs
> replaced by OBJECTIVE's sections). Andy reviews it; what follows is the code as it stands.

## Project Purpose

Browser-native tools by OpenBuilding.ca: **OBJECTIVE 5** (the targeted energy use intensity tool, the PC form of
OBJECTIVE Pro), **Take Off, Eh!** (area and volume takeoff from drawings), and the **Builders** published from
ABCD.EARTH. One design system, one dependency manifest, deployed to GitHub Pages.

**Scope: Canada.** US codes only where a Canadian standard references them (e.g. ASHRAE 140 for NECB, CSA F280).

**The roadmap is [`schema/schema.md`](schema/schema.md)** (OBJECTIVE's; it replaced the BEAM schema) — its §0 is the cold-start
handoff. New workplans start from `docs/workplans/WORKPLAN-TEMPLATE.md`.

## Working rules

- **The tool is OBJECTIVE 5 (O5, V5) from 2026-12-17** (Andy; `docs/workplans/O5-VERSION.md`). O4 and V4 are the
  development cycle's names: anything written before that date keeps them and means the same tool. The number is
  `js/shared/version.mjs` (5.001 from 2026-12-17, the build after #322 and #323; three decimals so a minor build carries on); the pages' static text states it
  too, and `node test/witness/version.cjs` holds them together. New text, branches and workplans say O5.
- **A push to `main` redeploys Pages.** Work on a branch; merge only on Andy's word in the session.
- Serve locally: `npm run stage:data` once (copies runtime data into the gitignored `data/`), then
  `python3 schema/scripts/nocache-serve.py <port>`. A plain `python3 -m http.server` lets the browser keep stale modules.
- Print is the browser's own (`obstyles.css` §8d: only the sections open on screen print, one scale for any
  sheet, sections never cut, a one-page disclaimer; Chrome and Safari need different scale rules, explained there). After touching it, run
  `test/witness/print/matrix.sh <out>` (see `test/witness/README.md`) and look at the contact sheets.
- Excel import reads v3.046 workbooks only (Andy 2026-12-01, the sunset version): `FileHandler.processImportedExcel`
  refuses any other (REPORT!D2 names it) before a value is read. Never plan Excel features.
- Lint and format the web code: `npm run lint`, `npx prettier --write <files you changed>` (run `npm install` once
  per clone). Format only the files you touch; a repo-wide `npm run format` rewrites unrelated files.
- **`src/` is O5's engine** (OBJECTIVE's and the OBC Matrix's): it came from V3 and is maintained here, no
  longer kept verbatim (Andy 2026-12-01: _"When we eventually retire V3, V4 will take its place, so it needs to be
  self sufficient"_). A change that moves a calculated value is Andy's to rule first. After any change to `src/`,
  `node test/witness/parity.cjs` must read `ALL MATCH` against V3's frozen answers (`test/witness/v3-answers/`);
  an intended difference changes the fixture in the same PR, saying why. Playwright is this repo's (`npm install`).
  `node test/witness/o5-answers.cjs` (Node only, 24 s) must read `ALL AS RECORDED`: every graph id's value on every
  case and engine, the answers ABCD.EARTH's port is checked against (`docs/workplans/O5-RECORDER.md`); a value
  moved on purpose is re-recorded in the same PR (`--record`, after committing the change).
- The Builders (`builders/`) are build output from ABCD.EARTH: `npm run builders:check` / `npm run builders:publish`.
  Never edit them here.

## Architecture

### Pages — one repo, deployed by `.github/workflows/deploy-pages.yml`

The workflow stages a clean `_site/` (HTML, CSS, `js/`, `graphics/`, `lib/`, `builders/`, runtime data) and uploads it.

| URL                  | File                | Role                                                                                                     |
| -------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| `/`                  | `takeoffeh.html`    | The landing (Andy 2026-12-10): the deploy copies Take Off, Eh! to `_site/index.html`                     |
| `/objectivepro.html` | `objectivepro.html` | OBJECTIVE 5: S01 Key Values as the masthead's dashboard, sidebar S02–S22 (S22 ASHRAE 140) + S23 Glossary |
| `/f280-summary.html` | `f280-summary.html` | OBJECTIVE's F280 calculation summary sheet: opened from S21 in its own tab, printed by the browser       |
| `/takeoffeh.html`    | `takeoffeh.html`    | Take Off, Eh! — area + volume takeoff from drawings                                                      |
| `/obcmatrix.html`    | `obcmatrix.html`    | The OBC Matrix: V3's (`src/obc/`) in OBJECTIVE's shell and dark styling (§8i)                            |
| `/builders/*.html`   | `builders/`         | Material, Section, Opening and Assembly Builders (published from ABCD.EARTH)                             |
| `/dependencies.html` | `dependencies.html` | Dev dependency manifest (not nav-linked)                                                                 |

### Styling — one file plus the shared tokens

`obstyles.css` holds every deployed page's styles, scoped by html class (`app-takeoffeh`, `app-objective` for
OBJECTIVE, `app-deps`, `app-f280sheet`; the OBC Matrix is `app-objective app-obc`) under `§N  APP: name`
banners, in the order its file map lists; §6 holds the controls more than one page draws. `builders/tokens.css`
(published from ABCD.EARTH) is the one set of design tokens shared with the Builders (cyan on the web). No per-app
`.css` files. The consolidation run is
`docs/workplans/CSS-CONSOLIDATION.md`; `test/witness/css-guard.cjs` proves a change looks the same.

Two themes, dark and light (Andy 2026-12-17, `docs/workplans/O5-LIGHT-MODE.md`): the class `theme-dark` or
`theme-light` on `<html>`, set by `js/shared/theme-boot.js` (a classic script, first in every page's `<head>`)
from the key `obTheme` in the browser; dark is the default. The switch is View ▸ Light Mode / Dark Mode
(`js/ob-apps.mjs`), or a header button on a page without menus; any element marked `data-ob-theme-toggle` is one.
Light is one block of values (`obstyles.css` §4b, screen only: print is the same from either theme), so a new rule
takes a variable (`--th-*`, `--ob-*`, `--bg`, `--text` …) for anything that is ground, ink or line, never a literal
colour, and a CSS change is guarded in both themes (`css-guard.cjs snap --theme light`, then `legibility`).
`node test/witness/theme.cjs` holds the switch; the Builders stay dark until ABCD publishes light values.

Take Off's sidebar panels write no inline styles: their kinds take the canvas's colours through CSS variables
(`--to-win`, `--to-door`, `--to-stair`, `--to-polyline`), which `js/app.mjs` sets once from `js/config.mjs`. Project
Data folds under its header with OBJECTIVE's chevron (`.bw-asm-toggle`), its state kept in the browser.

### Icons — one sprite

`graphics/icons.svg`, every page's (no page loads Bootstrap Icons since #109): Lucide icons, vendored in
`graphics/icons/lucide/` with their ISC licence, ABCD.EARTH's own Architecture glyphs in `graphics/icons/abcd/`,
where ABCD has one (Andy 2026-12-04), and GitHub's mark (Octicons, `graphics/icons/brand/`).
`graphics/icons/icons.json` lists them; `npm run icons` builds the sprite (`--lucide <lucide-static icons dir>`,
`--abcd-sheet <ABCD's target/rose_sheet.html>` refresh the sources). Draw one
as `<svg class="ob-icon"><use href="graphics/icons.svg#lucide-zoom-in" /></svg>`; an ABCD glyph's two inks are
`--glyph-ink` and `--glyph-action` (`obstyles.css` `.ob-icon`).

### JS — ES modules, no build

- `js/*.mjs` — Take Off, Eh! core + per-page entries (`app.mjs`, `objective5.mjs` = OBJECTIVE's router, …)
- `js/dxf-export.mjs` — Take Off, Eh!'s Export DXF (toolbar): the page on screen at its scale (inches for a sheet
  measured in feet, else mm), sorted onto layers (WALLS, LINES-\*, DASHES, TEXT, HATCH, SOLID, POCHE-/FILL- per fill
  colour, MASK-WHITE, SHEET) for ABCD's DXF-IN. Reads outlined-stroke plots (no strokes, only fills) back into
  centrelines. Pure; `npm run pdf-to-dxf -- <pdf> --page N --scale 48 --imperial` runs it in node.
- `js/grid-tool.mjs` — Take Off, Eh!'s grid: lines pulled from the four triangles in the margins (left/right =
  numbers, top/bottom = letters), named by position from the 1/A corner (the chip cycles it), snapped to the sheet's
  drawn grid (`centreLines`: the long-and-short dash pattern most long lines share, as a PDF dash pattern or as
  separate strokes on any layer, long dash ≥ 4 mm on paper), ICF cores and wall centres (via `dxf-export.mjs`'s classifier). Double-click a bubble for the line's
  card: its NAME as the sheet says it (B.6, 1.7: a named line takes no slot, and names by position skip the typed
  ones; an unnamed line carries on the sequence the typed whole numbers or letters run in, so left of 7 on an
  elevation reading 7 6 5 is 8) and Angle / Square (any number of angled lines; an angled line leaves its family, named S1… unless typed).
  The Angled Gridline tool [G] (Andy 2026-12-08) draws a line through two snapped points (a drawing's vertex,
  else the grid, wall centres and the quantum), its family by its direction (`addAngledLine`). An untyped angled
  line wholly between two neighbouring lines of its family, across the other family's span, is named in between
  (2.1 between 2 and 3, B.1; after the lower of two consecutive names), else S1….
  Typed names are written as `along_names` / `across_names`. Every grid change is one step in ⌘Z's order (`undo` / `redo`). `nameGridLine` / `angleGridLine` script the same.
  Edit ▸ Copy Grids (Andy 2026-12-09, `copyGrid`): the nearest earlier page's grid of this page's class and scale,
  pasted with its names and corner, so a line is one line on every sheet; refused when the sheets differ in size.
  A set's sheets need not register (Christin's A101 plan sits 49 mm right of A100's on the paper), so each family
  is moved whole, never a line alone, to the offset that sets the most of its lines on this sheet's own lines;
  the status says the move and how many lines stand on the sheet's lines, and warns when most do not.
  On an elevation or a section the top and bottom margins pull LEVEL lines instead (`fam: "lvl"`, Andy 2026-12-11,
  docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 1a): each names the storey it marks (L1 … from the lowest, Roof;
  `level_m` its level, `js/shared/level-lines.mjs`), never the drawing's figure. Two of one view that measure a storey
  more than 2 mm from the storeys' levels open a dialogue (`#to-levels`) where the user rules: the storeys are right
  (kept on the line as `ruled`), the elevation is right (the storey's level retyped on every trace carrying it), or
  remove the line; unruled it stays red. A view's level lines set its vertical (`viewLevels`: those within 1.5 m
  of the view, named and not left red; the lowest is the datum): the description reads its openings' sills by them
  (Phase 1c), a host's bottom edge only where the view has none, and says a host whose edge stands more than 2 mm
  from its Level by the line. OBJECTIVE reads them the same way (Phase 1d).
  A VIEW FRAME (tag View frame (elevation), `elevation_view`, Phase 1c) is drawn loosely round one view: its
  facing, its Preset, and which openings and grid lines are its own. It is not the wall (no area: "view frame" in
  the sidebar and summary, never in the Net Total), so it needs the view's level lines: without one its openings
  are refused by name. A traced host is read as a frame whose datum is its bottom edge, as before, and only a host
  is held to the plan (#219). OBJECTIVE reads a frame as it reads a host (Phase 1d, below).
  On each elevation View ▸ Plan's Walls on Elevations draws the plan's walls as they stand in that view
  (`js/projected-faces.mjs`, Phase 1b, pure): each view's facing, its zone faces within its span, from the
  zone's floor to its storey's top (solid out front, dashed where recessed), placed by the view's grid and its
  level lines (else a host's bottom edge; a frame without one is refused), the parapet over them; its status counts
  the openings that land on no face.
  Kept per page in the project JSON (`page.grid`). The Building Description writes the grid (`[building] quantum` +
  `[grid]`, ABCD G1): positions from 1/A in whole mm, never bays.
- `js/description-export.mjs` — Take Off, Eh!'s building description for ABCD (G1 TOML, opened in ABCD by File ▸ Open…):
  grid, storeys, and every building's plans as ZONES (the ring style, with its gable roof,
  foundation walls and interior runs, retired 2026-12-08: "whatever works for Christin we match with Greystone"):
  each floor its corners `[x, y]` on the quantum, ringed by its walls
  (`ring = { name = "x{floor}" }`), the roof plan's `[roof]` (below), and the elevations' windows and doors as POINTS
  on the inside face (a building elevation shows the outermost face; a court's view the face its extent matches;
  a curtain wall has no product and `fills = "face"` when traced as wide as its face). An elevation reads only its
  own view's grid lines (a sheet of several views repeats names), and one line the plan disagrees with is left
  out and said. Openings on square faces are written as a MATRIX per unit and wall line (Andy 2026-12-08, ABCD
  BUILDING-GENERATION §9.9): top-level `[[openings]]` with `line = { x | y }`, `columns` (centres; a stack traced
  within 2 quanta is one column), `rows` (`storeys` 0 the ground, `sill`, a `height` that differs, `skip`), `note`; a unit is its width,
  kind and curtain-wall preset, its tags (the architect's F1.A, or Greystone's serials) in the note;
  a curtain wall that fills its face, one on a face off square, or on a line two zones share stays a zone row.
  Storeys whose windows differ by 2 quanta or less are one plan; a plan on consecutive storeys of one
  height (not the roof's) writes `[building] typical = "tag"`, built once and tagged to each (ABCD #1143).
  A floor's Level (the summary table, `js/shared/levels.mjs`) stacks it: one storey per level, each writing `level`
  and `height`; a roof plan's level is the top storey's ceiling. A floor's Step (under its Level, `step_m`, signed;
  Andy 2026-12-11, ABCD §9.19) makes it a stepped ZONE of its storey, never a storey: `step = "-1400mm"` on the
  zone, its walls from its floor to the storey's top; its openings' sills are measured from its floor, the storey
  reaches down to its lowest zone, and they stay the zone's rows. A step up to the storey's top, or down to the
  storey below's level, is refused. A host wall stays within the plan (Andy 2026-12-11: "it must be smaller for
  the topology to be coherent as we take wall areas from the interior or plan dimension"): one whose ends pass the
  zones' outermost faces, whose foot is under the lowest floor or whose head is over the top storey's top is warned.
  The roof (Andy 2026-12-08): Roof Pitch is rise:run as ABCD's protractor takes it (`js/shared/pitch.mjs`: X:12 on
  the half-step, kept as `param_roof_rise2`; degrees only a read-only readout; a project's old `param_roof_pitch_deg`
  is never converted, it is refused and named). No pitch: `shape = "flat"`. A pitch and a gable traced on the
  elevation that shows it (tag Roof — gable end, its facing set): `shape = "gable"`, `pitch`, and `eave` = the index
  of the top ring's longest face square to the gable (the ring is never turned); each gable's own rise:run is
  checked against the pitch. A pitch and no gable: the export asks whether it is a hip (`param_roof_shape`); a hip
  is held, not written, until ABCD has checked a hip's eave (the desktop, 2026-12-08); unanswered, the roof is not written. Roof Overhang is typed, a horizontal length from the wall's outside
  face, written in whole mm with the length as typed in its comment (Andy 2026-12-12: `overhang = "406mm"   # typed 16", 406.4 mm`). Parapet Height (Andy 2026-12-09) is written as `parapet` under a flat roof on one ring, whole mm
  (Christin: `parapet = "670mm"`); ABCD builds it outside the envelope. Under a pitched roof, or over several rings,
  or with no roof plan, it is not written, and said. The roof's storey is never in a tagged run. The roof area (polygon-map) is the plan × √(rise² + 12²) / 12.
  Take Off's Storeys block (the Project Data panel, ABCD's Settings ▸ Project order, Andy 2026-12-08) adds
  `ground_floor` (0 | 1), `datum_asl` and `average_grade` (BFF, positive down) to `[building]`, keys agreed with ABCD's
  reader; Floor-to-floor is the Wall Height (`storey_height`), Ground Level the `datum`. Its storey counts are never
  written: the floors traced govern (a count that differs is said); Above Grade counts the roof's level, as ABCD
  does (8 storeys under a roof are 9). The storey height is Floor-to-floor or the floors' levels, never an
  elevation's wall (Andy 2026-12-08: "fallbacks quietly mask error"). The panel's lengths show and take the project's
  units (its Metric / Imperial pill, `param_units`; else the sheet's), kept in metres. Back of house is whole
  mm (Andy 2026-12-08: "whole mm as our back of house rule, Imperial is display"): the description's quantum is 1 mm
  on every sheet, and `[building] units = "metric" | "imperial"` says which ABCD should show.
  With no floors traced it writes the grid alone (`[building]` + `[grid]`), and the block's `[[storeys]]` (level and
  height, Floor-to-floor or atypical, the ground storey at Ground Level) when it has counts; its status line names the quantum and the
  grid's largest snap, "check the scale" near half the quantum (the page-grid export's, retired 2026-12-08).
  Pure; the toolbar's buildings button, or `npm run trace-to-description -- <project.json>` in node.
- `js/sheet-classifier.mjs` — Take Off, Eh!'s sheet number, title and class per page. The number is the largest
  id-shaped text (A2.03, or undotted A100 / A-101), not the first: door tags and callouts repeat small. Titles in
  English or French (PLAN DU REZ-DE-CHAUSSÉE, ÉLÉVATION…, COUPES…, DÉTAILS…; accents dropped to classify). Without a
  title the number decides: dotted ids by `SHEET_PREFIXES` (A2.xx plans), undotted hundreds by the National CAD
  Standard (`SHEET_TYPES_NCS`: A1xx plans, A2xx elevations, A3xx sections). Auto-Detect runs on plans and elevations.
  The sheet panel's class chip sets a page's class and title by hand (`page.sheet_by_hand`, kept in the project);
  its "From the sheet" reads the page again.
- `js/wall-snap.mjs` — Take Off, Eh!'s polyline vertices for interior walls: drawn on centrelines, ortho by default
  (Shift releases), snapped to the sheet's grid, other runs' centrelines, the sheet's wall centres, else the quantum
  from line 1/A. The description writes each run in the `runs` of the zone whose floor holds its midpoint (Andy
  2026-12-11, the Huntsville MURB): `{ name = "i{floor}_n", kind, points, note }`, a `[kinds.<k>]` per traced type (its label
  less its count), every kind `use = "partition"` and undressed for now: a partition cuts no zone (demising later).
- `js/door-plan.mjs` — Take Off, Eh!'s doors in interior runs (`plan_door`): the door tool on a run takes the hinge,
  then a point in the quarter it swings into; drawn as a leaf at 90° and a quarter arc; its nodes stretch it along the
  run, on the quantum. ABCD's standard products (interior wood 36" × 6'-8", exterior hollow metal 36" × 7'). The
  description writes each as an opening of its run's zone (2026-12-11): `wall` its run, `at` the hinge-strike
  midpoint landed exactly on the run's segment, `width` hinge to strike, its `height_m`, `sill = "0"`, `swing` (0 to
  the run's right in the segment's travel, y up), `hinge` ("start": the jamb nearer the segment's first point) and
  `product` (its `door.product`, keyed in `[assemblies]` by its id: ABCD needs a product to swing a door).
  One that leaves no wall at a jamb (its hinge on the run's end) is said and dropped: ABCD refuses the file for one.
- `js/plan-window.mjs` — Take Off, Eh!'s windows placed on the plan (`plan_window`, Andy 2026-12-12,
  docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 2a), for faces no elevation shows: the Window tool [W] on a
  traced floor's edge (the inside face) takes two clicks, its jambs, each on the edge (a drawn jamb line near it
  taken first), along a square edge on the quantum, the second held within the edge's ends; kept as
  [jamb, jamb] with `win` = { host (the floor's id), tag }, no area. The toolbar's Tag box (shown with the tool)
  gives the next windows their tag; each tag is retyped in the sidebar's "Windows on the plan"; an untagged one
  is drawn red. No tag on the plan (#218). Its nodes stretch it along its edge. The description writes them
  (Phase 2c, `planOpenings`) as it writes an elevation's windows: on every storey its floor stands on, a point on
  the floor's edge as written (squared, on the quantum; one further than the squaring moved its corners is refused),
  its facing that edge's, its width, height and sill its schedule row's (a width off the jambs is said and the
  row's written); in the matrix one entry per tag across the plan sheets (note "…, the plans"). One the schedule
  cannot give whole is said by name and not written. Where an elevation's window is the same opening (the same
  storey and face line, overlapping along the face and up it), they check each other: within 2 mm in centre,
  width, sill and height they are one, the elevation's (the description byte for byte); otherwise Export opens a
  dialogue (`#to-windows`, Andy 2026-12-11 §7 Q4: "Disagreements need user-arbitration in some form of dialogue")
  laying out each storey's evidence: the plan is right or the elevation is right, kept on the plan window as
  `win.ruled` = { by, against: the elevation windows' "id@page" } (a retyped tag clears it; the sidebar says it).
  Escape writes the description without either, said at its top.
  Every opening on its wall, whatever drew it, is one list (Phase 3a, `wallOpenings`, Andy 2026-12-12: OBJECTIVE
  needs "the window defined within its host wall"): one entry per opening per storey, its facing, face line, `at`,
  width, height, sill and head below its face's top in whole mm, its `source` (elevation | plan | both) and any
  ruling, copied from the records the description writes once matched, before a typical plan or a matrix row
  groups them. `openingsOnWalls(project)` returns it with `notWritten` (each refused opening, why) and `disputes`;
  OBJECTIVE is to read it (3b).
- `js/shared/window-schedule.mjs` — Take Off, Eh!'s window schedule (Andy 2026-12-12, TAKEOFF-PROJECTED-HOSTS
  Phase 2b), pure: typed in Project Data's "Window schedule" block from the architect's schedule, one row per tag
  { tag, width_m, height_m, sill_m }, kept as `scheduleData.windows` (ProjectStore get/setWindowSchedule). Lengths
  in the panel's units (metric: a whole number is mm, a decimal m; imperial its marks); a duplicate tag and a length
  that does not read are refused by name; the tags on the plans it lacks are listed red under it. `checkWindow`
  reads each plan window against it (untagged / missing / incomplete / width / ok), shown in the sidebar's
  "Windows on the plan" (`.win-check`): its row's height and sill, or why it cannot be written. A width more than
  2 mm off the jambs is said, not refused (compared in whole mm); a window on a sheet with no scale is "unscaled",
  never ok. Nothing is guessed: no row, no window.
  Each row's Product (Andy 2026-12-12), on a line under its lengths: one of the Opening Builder's windows, read from
  its published page (`windowProducts`: `builders/opening-builder.html` between OPEN-START and OPEN-END, ABCD's seed
  openings.json), kept as the row's `product` id. The description writes it as the opening's `product` (a zone row's
  or an `[[openings]]` entry's, its `[assemblies]` row the product's id, a product per matrix entry) on every window
  of its tag (Andy 2026-12-12: "apply it to every window of the tag"): those placed on the plan, and an elevation's
  by its label less the storey in brackets ("W1 (L2)" is W1; a label that is not its tag takes none), never on a
  curtain wall or a door; a product the library lacks stays shown, said at the top of the file.
  Beside it, the row's Wall assembly (Andy 2026-12-12: "add the curtain-wall preset to the schedule"; "Curtain
  walls are not products in the window dialogue but are actual wall assemblies"): one of the Assembly Builder's
  curtain walls (`curtainWalls`: its Wall assemblies named curtain), kept as the row's `preset`; picking a Product
  or a Wall assembly clears the other. Every window of the tag is then written as a traced curtain wall (no product,
  the note, `fills = "face"` when as wide as its face); one traced with its own preset keeps it, and the difference
  is said; one the library lacks stays shown, said at the top of the file.
- The Stair tool [T] DRAWS a stair landing to landing (Andy 2026-12-19; `js/shared/stair-draw.mjs`, its rule set at
  the top of the file; `test/fixtures/stair-draw.html` is its fixture, with frames at a spread of 1/2 that Take Off
  does not offer yet): click the FOOT, an end of the first riser (where one tracing a plan starts); the cursor's reach
  from it says the way the stair climbs and the side its width is taken to (`aim`: held once the reach is the
  stair's width long, let go back within a tread of the foot), pulls the treads out and carries the next landing,
  and the START landing (a square the stair's width, at the floor) falls behind the foot. Tab steps the start
  landing to the next of its four places about the click (`nextCorner`; `drawn.back`: the click is the landing's
  back corner), and a corner said this way no longer follows the cursor. The top landing drops where the storey's risers run
  out. Its width is its own row's, else Project Data's Stair Width (`param_stair_width_m`), 915 mm at the least. The lane beside a flight
  folds the stair into a U on a half landing (two squares, no step between); beyond that lane it bends into an L. A
  click on a landing with risers to go pins it and the rest turns about it (Esc steps back). It is kept as a
  `stair_hole` polygon [foot, far] whose `stair.drawn` = { axis, start, body, back, pins, sheet } holds its clicks (mm from
  the foot, so a changed width keeps the first riser where it was clicked; one with no `body` was stored from its
  start landing's corner), so a changed storey height makes it again, and pulling its white node draws it again.
  `replay` READS the clicks on the run and width they were made on (`drawn.sheet`) and BUILDS the stair they say on
  the sheet it has now, so a changed run or width keeps its turns and each flight's risers. The description always
  says its run and width.
  The description writes it AS IT WAS DRAWN: `foot` (its first click), `way` ("+x", "-x", "+y", "-y": the way its
  first flight climbs), `body` ("left", "right": the side its width is taken to), `back`, `pull` (each pinned
  landing's click, then the last) and `drawn_on` (the run and width its clicks were made on, where its row now says
  another), each read in the description's own frame; ABCD's port of the rule set (`stair::draw`, its
  BUILDING-GENERATION §9.21) reads the row and keeps the stair a drawn one. One stored before the foot was the
  first click, or on a frame turned off the description's axes, is still written as `trace`, the clicks ABCD's
  Stair tool reads (`traceClicks`).
  A stair said by the HOLE it fits in (Andy 2026-12-09, ABCD BUILDING-GENERATION §9.13) is no longer drawn by the
  tool, and a project's holes are still read, drawn and written: the rest of this entry is theirs and holds for a
  drawn stair where it does not say hole. A hole is a `stair_hole` polygon [foot, far], the FIRST corner the foot of
  the first run, no component, so in no area sum. Refused with "You must set a Floor-to-Floor Height first" while the floor has no
  storey height (`stairHoleRefusal`: Floor-to-floor, or a level above its own). The description writes
  `[[plans.<plan>.stairs]]` (`name` with `{floor}`, `hole` foot first, whole mm, then `regime`, `run`, `width`
  when said); ABCD chooses the stair. Each hole's regime is its own (the measure panel), else its Part's
  (`regimeOfPart`: 3 Public; 2, 9, 10 and 11 Private, a change of use or renovation inheriting what was there;
  a new stair the code makes Public says Public on its hole). The Part menu left of File mirrors the OBC
  Matrix's (Andy 2026-12-09): one Part in the browser (`OBC_Current_Part`), copied into the project as
  `param_obc_part`; a project's own Part sets the browser's, and a change in the matrix's tab reaches Take Off.
  The hole draws the stair ABCD will make, in 2-D (`js/shared/stair-fit.mjs`, a port of ABCD's `stair::fit`,
  checked against its witnesses): treads, landings and the walking line, the layout and risers in its label and
  the measure panel, or ABCD's refusal word for word in red. It is a preview: the description still writes the hole.
  The hole holds the WHOLE stair: its foot corner stands the first tread's nosing (25 mm) before the first riser.
  A name stands once per storey: the architect's ESC. 001 on every plan stays ESC. 001, and only two holes on floors
  sharing a level are told apart, (2), (3). A hole drawn once on a floor at several levels is a stair from each to
  the next: the top storey's own plan carries none (a stair to the roof: its hole on the top storey's own floor);
  where the top storey shares its plan, a ⚠ says ABCD builds them there too.
- `js/menubar.mjs` — Take Off, Eh!'s File / Edit / View menus (Andy 2026-12-04): OBJECTIVE's markup and classes without
  Bootstrap (`obstyles.css` "#toolbar .op-menu"); File holds open, save and the three exports, Edit undo / redo, View
  zoom, fit, the pages and the summary table. Zoom, fit and the drawing tools stay on the bar as well.
- `js/ob-apps.mjs` — the OpenBuilding.ca tools, in the order a building passes through them (Andy 2026-12-10):
  openbuilding.ca, Take Off, OBJECTIVE with its four Builders under it, the OBC Matrix, ABCD (abcd.earth).
  `fillToolsMenu` writes them into the View menu of Take Off, OBJECTIVE and the OBC Matrix, after Show Disclaimer;
  no app has Home / Materials / OBJECTIVE buttons on its bar any more. The Builders' own pages are ABCD's to change.
- `js/ecosystem-map.mjs` — Take Off's empty panel (Andy 2026-12-10, after a client read the old splash as "vibe
  coded"): the tools as a hypergraph in a drawing set's conventions (view title, detail callouts, keynotes, a sheet
  border with zones); OBJECTIVE's family is one hyperedge, and the files every tool writes for ABCD merge into
  it as another. The panel stays the drop zone; Take Off's own node opens a PDF. Each line carries a slow cyan
  flow toward its head and the family's outline marches (none under reduced motion); YOU ARE HERE is amber.
  It is the landing page: `/` serves it (the deploy's copy); the PDF comes in at the sheet's top edge and a page
  goes out at its foot as DXF.
- `js/ob-standards.mjs` — the standards line under Take Off's map (Andy 2026-12-10), grouped by the tool that
  claims each: the Assembly Builder's RSI methods (NBC 9.36, ISO 6946, HFT, its own citations), the Opening
  Builder's standards line as its published page shows it (order, ✓ / ⏳ and hover word for word) but ISO 10077-2 ✓
  (Andy 2026-12-10), OBJECTIVE's CSA F280 ✓ (Pending: only the errata reported in the standard) and ASHRAE 140 ⏳. A chip claims nothing its tool does not: change it when the Builder's line
  changes (republished from ABCD.EARTH). Hovering a chip lights its tool on the map.
- `js/builder-popup.mjs` — a Builder chosen from a View menu, the map or a keynote opens in a popup over the app
  (Andy 2026-12-10: never a tab of its own, as OBJECTIVE's S11 IDs open one): Assemblies and Openings in their
  `embed` mode (their Cancel or Apply closes it; nothing is applied), Materials and Sections whole; it looks as
  OBJECTIVE's does (no bar; a click outside or Escape closes it); ⌘-click still gives a tab.
- `js/ob-disclaimer.mjs` — the universal disclaimer (Andy 2026-12-10): OBJECTIVE's words, said of the tools, plus
  the Builders' Cost Disclaimer word for word. Take Off's dialog (`#to-disclaimer`) shows both; OBJECTIVE's modal
  gains the Cost Disclaimer. The OBC Matrix keeps its own.
- `js/objective5.mjs` + `js/objective-boot.js` — OBJECTIVE's page: the S02–S23 router, the dashboard, and V3's start-up.
  OBJECTIVE itself is `src/` (engine, sections S01–S21, case studies, from V3) + `climate/`.
- `js/obcmatrix.mjs` + `js/obc-boot.js` — the OBC Matrix's page, after OBJECTIVE's: the sidebar of sections 01–10,
  one page of cards, the Part / Edit / View row. The matrix itself is `src/obc/` (from V3)
  (`src/obc/index.html` is V3's own page, still served; `OBC-Navigation.js` is not loaded by `obcmatrix.html`).
- `js/shared/obc-objective-share.mjs` — the fields OBJECTIVE and the OBC Matrix share (`PAIRS`, Andy's rulings of
  2026-12-02; areas are not shared yet). File > Fill from / Save to, in both apps: each keeps a snapshot of its
  shareable values in localStorage; Save to leaves them in the other app's inbox, filled at once if it is open or at
  its next launch (OBJECTIVE's after `objective-ready`, which `js/objective-boot.js` fires once the default case
  has loaded).
- OBJECTIVE's CSV is rows 1-3 (headers, Target, Reference) plus rows 4-5: every OBC Matrix field
  (`js/shared/obc-fields.mjs`, 240 fields + Part, OAA mode, repeating rows), as the matrix keeps them in this browser.
  Opening a file with those rows replaces the matrix's values (an open matrix reloads); a 3-row file leaves it alone.
- `js/obc-stamp.mjs` — Section 01's Seal & Signature: V3's uploader, plus the image kept in this browser
  (`OBC_Stamp_Image`, a PNG of at most 400 px a side), carried in the CSV as `obc.stamp`, and a question before removal.
- `js/objective/*.mjs` — `pdf-bridge-import.mjs` (Trust / Trust + Verify: the model on screen, Target or Reference;
  facings turned to the compass by Take Off's North Arrow parameter, the description stays square to the sheet; with
  the floors' Levels each facing's wall is every inside face of that facing, each its storey's whole height, level
  to level, its floor's edge included, whatever its zone's step: one zone, so the wall is contiguous from the
  lowest floor to the roof (Andy 2026-12-12: "no horizontal gaps between levels"), whatever view shows it, never
  clipped by a host's height; a window's `eh_` is its head below the top of the face it stands on, its storey's top; Andy 2026-12-11,
  docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 1d; its openings are the description's list, `openingsOnWalls`, Phase
  3b: an elevation's or a plan's, matched and ruled, in whole mm; an unruled pair is neither, ruled at Take Off's
  Export; one the list cannot place is read from its rectangle on the whole mm and named) and `reference-data.mjs` (S23 Glossary), and `ashrae140-notes.mjs` (S22 ASHRAE 140: notes, and links that open a field in its own section, Andy 2026-12-11).
- `js/objective-builders.mjs` — the Builders inside OBJECTIVE: S11's row IDs open the Assembly Builder in a popup;
  Apply Selected writes the row's RSI (roadmap §10).
- `src/core/SankeyLinks.js` — S16's Sankeys as one table (Andy 2026-12-17, docs/workplans/O5-SANKEY-ENGINES.md):
  each diagram's nodes and links (heating, cooling, the emissions links), every link keyed by the GRAPH ID its
  value is read from, the rows after the first of each kind as one rule each (`Openings.js`). `Section16.js` and
  `Section16C.js` draw what `SankeyLinks.onScreen` returns for the model on screen; the Sankey holds no arithmetic,
  so a diagram that does not balance is the rows' to fix, never the drawing's. `build` makes every node and link
  new on each call (d3-sankey turns a drawn link's indices into node objects). ABCD's port reads the same table.
  `node test/witness/sankey-links.cjs` holds every node and link to its record; a link moved on purpose re-records it.
  Under the Monthly and Hourly engines S09–S13's heating rows are the engine's own (`window.TEUI.HeatingRows`,
  `CoolingNodes.js`; Andy 2026-12-17: _"heating rows follow the engine"_): Monthly's from the monthly balance term by
  term (`CoolingISO52016.heatingRows`), Hourly's the same split over the hourly year's heating months, scaled to its
  totals; Static's stay the degree days'. `node test/witness/heating-rows.cjs` holds the rows to the engine's losses
  and gains and the heating Sankey closed, on every case, engine and model.
- `src/core/F280Summary.js` + `js/f280-summary.mjs` — the F280 calculation summary sheet (CSA F280-12 Annex D,
  Table E.1): S21's button builds it for the model on screen and `f280-summary.html` draws it; the browser prints it.
- S01 Key Values is the masthead's dashboard, always on screen and not a section card: V3's own `#keyValues`,
  moved whole into `#op-hud` (`renderHud`), so `Section01.js` still eases its numbers and fills its bars. It has no
  frame on screen (`obstyles.css` §8, "S01 Key Values"); print opens with the logo and V3's framed table (§8d).
- The row of controls sits over the sections, in `#op-pane` beside the sidebar (which runs full height up to the
  dashboard), not in the masthead: the File / Edit / Engine / View menus (Bootstrap dropdowns; each item keeps the ID its
  button had, so V3's `FileHandler` and `ReferenceToggle` wire them unchanged; File > Load Sample is a flyout that
  `FileHandler` fills, `#sample-project-list`), the Target / Reference and Easy / Expert pills, the project's name
  and + / −. `js/objective5.mjs` `wireMenus` adds the menu-bar behaviour.
- The Engine menu (Andy 2026-12-15, `js/objective/engine-menu.mjs`, docs/workplans/O4-CROSSROADS.md): Static, Monthly
  or Hourly, per model (the model on screen), named for what each does, never for a standard. It fixes S10's method
  (`d_80`: Static the NRC options and PH Method, Monthly "ISO 52016-1", Hourly "ISO 52016-1 Hourly") and S21's F280
  Mode (Static only); the rules are `EnergyNodes.js`'s `window.TEUI.Engines`, and TED refuses a model whose switches
  disagree with its engine. The CSV carries it (`building.engine`); a file without it takes its method's engine.
- Easy / Expert (the second pill in the row of controls): `js/objective5.mjs` `showView` sets the class `op-easy` on
  `<html>`, kept in the browser as `objective5View`. Display only; what Easy hides is `obstyles.css` §8e (so
  far the Cell IDs: the ID column and the cells `FieldManager.js` `markCellId` marks `cell-id`). View > Show Help /
  Hide Help switches V3's field popovers, one setting per view (`objective5Help`). Easy hides a value by
  blanking its ink (`color: transparent`), never `visibility`, so the row's hairline (§8g) runs on under it.
- `js/shared/*.mjs` — cross-page utilities (`state-manager.mjs`, `indexed-db-store.mjs`, …)
- Global namespace: `window.O5.*` (to become OBJECTIVE's `window.TEUI.*` in the port).

### Data — the materials

The site's materials are the Material Builder's, published from ABCD.EARTH (`builders/`); `schema/materials.json` is
the Builders' own list. The earlier material catalogue, its Database page and the workbook exports it came from were
removed from the repo (Andy 2026-12-08; #156): they are in git history. `npm run stage:data` stages Take Off's sample
PDF into the gitignored `data/`.
