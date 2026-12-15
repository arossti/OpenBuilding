# Take Off, projected hosts — the plan's walls drawn on the elevation, openings placed on them

> **Workplan + design spec + cold-start handoff.** Read section 0 first if you are joining fresh. Questions for Andy
> are in §7, each with a recommendation.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-12 (the schedule's Wall assembly, its own dropdown)

- **Branch / PR**: `Takeoff-schedule-wall-assembly`. Merged: the schedule's curtain walls #236.
- **What landed** (Andy: "Curtain walls are not products in the window dialogue but are actual wall assemblies";
  "yes, split it"): #236 had put the curtain walls in the Product dropdown. Each row now has two dropdowns side by
  side: Product (the Opening Builder's windows) and Assembly (the Assembly Builder's curtain walls, a wall
  assembly, kept as `preset`); picking one clears the other. What is written is unchanged: a curtain wall carries
  no product, its assembly named in its note (ABCD's ledger, `a_curtain_wall_counts_as_window_area`: "A curtain
  wall is a WALL (class Wa …), and only the take-off reads it as glass"); OBJECTIVE reads its area as a window's
  (Andy 2026-12-05).
- **Checks**: the 10 saved projects byte for byte; WebKit on the Huntsville MURB A203: the two dropdowns, a product picked
  then a wall assembly (the product cleared), the status and sidebar, an unknown assembly shown, the export.

### Status as of 2026-12-12 (the schedule's curtain walls, merged #236)

- **Branch / PR**: `Takeoff-schedule-curtain-wall`. Merged: the Product column #235 (on every window of its tag).
- **What landed** (Andy: "add the curtain-wall preset to the schedule"): the row's Product dropdown also offers the
  Assembly Builder's curtain walls (the library's Wall assemblies named curtain, as the measure panel's Curtain wall
  select offers them), in their own group; one choice, so a row is a window product or a curtain wall, never both
  (kept as `product` or `preset`). A tag made a curtain wall is written as a traced one is, on every window of the
  tag: no product, its note "curtain wall: … (preset)", `fills = "face"` when as wide as its face (the face-end
  warning then not said), its matrix entry its own unit; the list (§8.2) carries `preset` and `fills`, so OBJECTIVE
  reads a face-filling one as its face. A window traced with a curtain-wall preset keeps its own where its row says
  another, or a product: written as traced and counted in one warning per tag. A curtain wall the assembly library
  lacks stays shown, "(not in the Assembly Builder's library)", and is warned at the top of the file.
- **Checks**: the 10 saved projects byte for byte; node on the Huntsville MURB: the plans' W2 a curtain wall (zone rows and
  the West matrix entry noted, no product), the elevations' W2 tag-wide (12 openings), two W2 traced as another
  curtain wall under a product row and under another preset row (one warning each), a plan window across the whole
  West face (`fills = "face"`, width 19169 mm = its face in the list, no face-end warning); WebKit on the Huntsville MURB A203:
  the two groups (9 windows, 2 curtain walls), the pick stored as `preset`, the status and sidebar, an unknown
  curtain wall shown, the export warned.

### Status as of 2026-12-12 (the schedule's Product column, merged #235)

- **Branch / PR**: `Takeoff-schedule-product`. Merged: Phase 3b #234 (Phase 3 done).
- **What landed** (Andy: "add the product column to the window schedule"; §4.2's "and the product … when known"):
  each schedule row's Product, a dropdown of the Opening Builder's windows (its published page's library, ABCD's
  seed: 9 windows), kept as `product`; the description writes `product = "<id>"` with its `[assemblies]` row on the
  plan's windows and on an elevation window that is the same opening (agreed, or ruled the elevation's), never on a
  curtain wall (a wall assembly); a matrix entry is one product; the list (§8.2) carries it. A product the library
  lacks stays shown, "(not in the Opening Builder's library)", and is warned at the top of the file. The sidebar's
  check line names it. ABCD's reader takes `product` on a zone row and on a matrix entry (its `UNIT` words), naming
  an `[assemblies]` row.
- **Checks**: the 10 saved projects' descriptions byte for byte; node: the plans' W1 / W2 with products (both
  written, their `[assemblies]` rows with the library's names), both kept (the elevation's numbers, the schedule's
  product), a product the library lacks (said; in node without the library, written unsaid); WebKit on the Huntsville MURB
  A203: the dropdown's 9 windows, the pick stored and said, the sidebar, an unknown product shown, the export.
- **Every window of its tag** (Andy 2026-12-12: "yes, apply it to every window of the tag"): an elevation's window
  takes its tag's product by its label less the storey in brackets ("W1 (L2)" is W1). The Huntsville MURB with a schedule row
  for W2 alone: all 12 W2 take it, written on 5 entries and rows; "W2 size, louvre / mech grille", a label that is
  not its tag, takes none.

### Phase 3b (merged, #234)

- **Branch / PR**: `Objective-reads-openings-list` (Phase 3b). Merged: 3a #232, §7 Q5–Q7 inferred #233 (Andy: "clean
  export from TakeOff is the right move": the ruling stays at Take Off's Export).
- **What landed in 3b** (`envelopeByFacing`, `js/objective/pdf-bridge-import.mjs`): with the floors' levels,
  OBJECTIVE's openings are `openingsOnWalls`' list, each on its own facing, whatever drew it: w × h and the head in
  whole mm (a curtain wall filling its face takes the face's length). The walls are untouched. An unruled pair is
  neither, named ("ruled at Take Off's Export"); a plan window the list could not write is named. An elevation
  opening the list cannot place is read from its rectangle on the whole mm, its head below its host's top edge, and
  named with why and how to place it (the preview's new "Read from their traced rectangles"); a frame's is not read.
  Without the floors' levels, or where the description is refused, the older reading stands, on the whole mm.
- **What moves** (node on the 10 saved projects, main → branch; Trust in WebKit for three): the walls by facing are
  identical in all 10; every S11 row keeps its count; w, h and head land on the whole mm (half a mm at most). Two
  more: Christin's one window whose head stood 1.5 mm over its storey's top now stands at the top, 1 mm shorter (the
  description's rule); a row's head is its windows' most common one, so Christin's East curtain-wall row reads 0.232
  for 0.228 (the same five windows). After Trust: the Huntsville MURB h_10 / k_10 67.8 / 35.8 → 67.7 / 35.8 (S11's opening
  area 419.653 → 419.568 m²), Christin 67.8 / 30.4 unchanged, Greystone 74.6 / 89.1 unchanged; no page errors.
  `src/` untouched.
- **Plan windows in OBJECTIVE** (the Huntsville MURB's West face, node): both kept: S11's West rows as traced, 9 `both` + 3
  `elevation`, no double count; A402's West openings hidden and W1 / W2 placed on A203 and A204: 9 windows in S11
  (W2 × 6, W1 × 3, head 0.67), the ground storey's three gone with their elevation; one 30 mm off: neither of the
  pair read on storeys 2 and 3, both named. A402's grid taken away: its 73 openings read from their rectangles,
  named; the West host as a frame without level lines: its 12 not read, named.

### Phase 3a (merged, #232)

- **Branch / PR**: `Projected-hosts-3a-openings-list` (Phase 3a), merged as #232 (main c155627). Merged before it: the Phase 3 write-up #230, the overhang
  in whole mm #231.
- **What landed in 3a** (`js/description-export.mjs`): `wallOpenings` builds the list (§8.2) from the very
  records the description writes, once `zoneOpenings` and `planWindows` (2c's `planOpenings`, renamed) have
  resolved and matched them; `toDescription` returns it as `openings`, with `notWritten` (each opening a resolver
  refused: its `id@page`, what, why, in the warning's words) and `disputes`; `openingsOnWalls(project)` is the
  entry point OBJECTIVE will call (3b). The list is taken before the writer groups storeys into a typical plan and
  sills into a matrix row, so each storey keeps its own reading: the Huntsville MURB's West W1 / W2 on L4 read sill 609 mm
  on A402, 610 mm from the schedule (one opening within 2 mm, one row in the description, two readings in the list).
- **Checks** (node): the 10 saved projects' descriptions byte for byte against main (3091f9c); 2c's five West-face
  cases unchanged; in the list, both kept: 9 `both` + 3 `elevation` (the ground storey's, which no plan shows), the
  same cells; 30 mm off: the 2 disputed absent, in `disputes`; ruled plan: 2 `plan` entries at 9285, ruled
  `plan`; ruled elevation: the same cells, 2 ruled `elevation`. Every entry's lengths whole mm in all 7 projects
  that describe (149 Huntsville MURB, 175 / 171 Christin, 66 Greystone), each count the description's "N OPENING(S)".
  `notWritten` forced three ways (a tag with no row: 1; a host facing "Up": 12; a frame without level lines: 12).
- **Open**: nothing before 3b: §7 Q5–Q7 answered by inference from ABCD's rulings ledger (Andy 2026-12-12).

### Phase 3 written (merged, #230)

- **Phase 3 is written (§8).** Andy 2026-12-12: OBJECTIVE should not learn "plan windows"; _"the window
  defined within its host wall, which is what OBJECTIVE cares about, not whether a window came from a plan or an
  elevation, it needs an area, fundamentally"_. Take Off resolves every opening onto its wall once, and the
  description and OBJECTIVE both read that list. Its questions are §7 Q5–Q7.

### Phase 2c (merged, #229)

- **Branch / PR**: `Takeoff-plan-elevation-windows` (Phase 2c), merged as #229 (main 69019b9). Merged before it:
  2b #228, 2a #226, OBJECTIVE's walls contiguous #227; Phase 1 (#222–#225); the workplan #221.
- **What landed in 2c** (`planOpenings` in `js/description-export.mjs`; `_windowDialog` in `js/app.mjs`;
  `PolygonTool.ruleWindow`): plan windows are written (§4.4) as elevation windows are, on every storey their floor
  stands on, at the floor's edge as written, by their schedule row; one entry per tag across the plan sheets. A
  plan window and an elevation window are ONE opening (§4.3) when they stand on the same storey and face line and
  overlap along the face and up it: within 2 mm in centre, width, sill and height they agree (the elevation's is
  written, the description unchanged); otherwise Export asks (`#to-windows`): the plan is right, or the elevation
  is. The ruling is kept on the plan window (`win.ruled`), cleared by a retyped tag; unruled (Escape), neither is
  written, said at the top of the file. Reading §4.3's "centres within 2 quanta" as the test of agreement, and
  overlap as the test of one opening, keeps a window traced 30 mm off from being written twice.
- **Checks**: node on the Huntsville MURB's West face (`west.mjs`): its A402 windows hidden, W1 / W2 placed on A203 and A204
  from a typed schedule write the elevation's cells exactly; both kept: byte for byte; one 30 mm off: a dispute on
  storeys 2 and 3, neither written; ruled plan: the plan's written; ruled elevation: byte for byte. WebKit
  (`arb.cjs`): the dialogue, "The plan is right", the download with the plan's W2 at 9285 mm, the ruling in the
  project's JSON and the sidebar; Escape: written with the dispute said. The 10 saved projects export byte for
  byte against main.
- **Open**: OBJECTIVE does not read plan windows yet (its window rows come from elevations): Phase 3 (§8). A
  ruling holds while its elevation windows stand, even if the plan window is stretched after.

### Phase 2b (merged, #228)

- **What landed in 2b** (`js/shared/window-schedule.mjs`, pure; Project Data in `js/app.mjs`): the "Window
  schedule" block, one row per tag: width, height, sill, typed in the panel's units (metric: a whole number mm, a
  decimal m; imperial its marks), kept as `scheduleData.windows`. A duplicate tag and a length that does not read
  are refused by name; the tags placed on plans that it lacks are listed red under it, with their counts. Each
  window in the sidebar's "Windows on the plan" shows its row (height, sill) or why it cannot be written:
  untagged, not in the schedule, its row incomplete, or its jambs more than 2 mm off the row's width (said, not
  refused). The description still names plan windows only; 2c writes them.
- **Checks**: WebKit on the Huntsville MURB A203 (page 12): W3 (1681 × 1524, sill 610) and W4 typed; "abc" refused as a sill;
  a second W3 refused; windows W3 (on its width: ✓ "1524 high, sill 610 mm"), W4 (836 mm wider: said) and W9 (not
  in the schedule: said, and listed); Imperial shows 5'-6 1/8", 5'-0", 2'-0"; W4's row deleted → W4 listed; the
  schedule kept in the project's JSON.
- **Not asked yet**: whether a width mismatch is refused rather than said (the product and curtain-wall columns
  are built, #235 and `Takeoff-schedule-curtain-wall`).

### Phase 2a (merged, #226)

- **What landed in 2a**: `js/plan-window.mjs` (pure) and the Window tool on a plan: two clicks on a traced floor's
  edge, the jambs, on the quantum and on the drawing's jamb lines when near; `plan_window` [jamb, jamb] with
  `win` = { host, tag }, no area (in no area sum, no opening of any wall). The toolbar's Tag box (with the tool)
  tags the next ones; the sidebar's "Windows on the plan" retypes each; untagged ones are red. Its nodes stretch
  it along its edge; ⌘Z undoes each step. The description names them, not written yet (2b, 2c). Also: ⌘Z / ⇧⌘Z
  on a polygon now reach the project store (an undone change had stayed in the description and the saved project
  until the page was next saved).
- **Checks**: WebKit on the Huntsville MURB A203: two windows placed on the floor's south edge (1681 mm, on the drawing's
  jamb lines), tagged by the box and retyped in the list (W3 → F1.A), one untagged and said, Escape after one jamb,
  a node stretched to 3342 mm, ⌘Z back to 1681 and ⇧⌘Z to 3342 in the store, the description naming both.

### OBJECTIVE's walls are contiguous (Andy 2026-12-12, after #225)

_"the 'wall area' per level OBJECTIVE consumes must include its floor, the area its floor occupies, as OBJECTIVE
considers a 'ONE ZONE' model and so the wall that may consist of multiple stories, must be contiguous (with
projected or overhanging floors notwithstanding, literally) - so no horizontal gaps between levels for tehse
walls"_. Each face is counted its storey's whole height, level to level, whatever its zone's step
(`facesBehind`, branch `Objective-walls-contiguous`). The Huntsville MURB, against main before #225: North 620.86, East
366.82, South 620.86 unchanged; West 332.31 → 366.82 m² (the 0.6 m band the West host had clipped under the
raised zone). Christin: unchanged. Hosts and frames read the same walls. Open: a zone stepped DOWN (the Huntsville MURB's
lower lobby, −1.4 m) still counts its storey's height from the storey's level; the band below it is mostly below
grade (S11 `d_94`, basement walls?), for Andy to rule.

### Phase 1d (merged, #225)

- **What landed in 1d** (`js/objective/inside-faces.mjs`, `pdf-bridge-import.mjs`): OBJECTIVE reads a view frame
  as it reads a host, and a view's level lines as the description does (`readWall` → `viewLevels`). Each facing's
  wall is every inside face of that facing, never clipped by a host's height: the view only says which face is
  shown. (#225 also started a raised zone's walls at its raised floor; Andy ruled that out the same day, below.) `eh_` is a window's head below the top of the face it stands on (its
  sill's storey's top, `headBelowFace`), not below a host's top edge (§7 Q3). A frame its grid cannot place, or
  without the floors' Levels, is named and not read; a frame's opening without a level line, or whose sill is in
  no storey, likewise. A host's opening whose sill is in no storey keeps its head from the host's top edge, said.
- **What moves** (Trust into OBJECTIVE's default case, main → branch):
  - The Huntsville MURB's walls: North 620.86 → 617.30, East 366.82 → 355.32, South 620.86 → 617.30, West 332.31 → 355.32
    m². The zone raised 0.6 m on L1 had been counted at the full storey height (N, E, S), and the West host,
    drawn from that zone's floor, clipped the other L1 zones' west faces by 0.6 m.
  - Christin's walls: unchanged.
  - `eh_`: the Huntsville MURB's L1 window 6.68 m (below the four-storey host's top) → 0.67 m (below its storey's top).
    Christin had no `eh_` (its rows were grouped by size only); its heads now agree storey by storey, so its rows
    keep them: 0.65 and 0.75 m. The Huntsville MURB's window rows 39 → 19, Christin's 21 → 27.
  - `h_10` / `k_10` after Trust: the Huntsville MURB 67.7 / 35.8 on both, Christin 67.8 / 30.4 on both (the import clears
    `ed_`, so `eh_` counts only once a depth is typed). The case studies: parity ALL MATCH (no `src/` change).
- **Frames and hosts agree**: hosts retagged as frames 1 m loose, with level lines at their datum, read the same
  walls, rows and heads as the hosts on nine of ten files; on the oldest Huntsville MURB copy (no stepped lobby) the
  lobby's eight windows, their sills in no storey, are refused by name through a frame and kept through a host.

- **What landed in 1c**: the tag View frame (elevation), `elevation_view`: a facing and a Preset, no area (the
  sidebar and the summary say "view frame"; never in the Net Total). `viewLevels` (`js/shared/level-lines.mjs`)
  gives a view its vertical from its level lines, shared by the description and the overlay. The description
  (`zoneOpenings`) reads a view's openings by its level lines, else a host's bottom edge as before; a frame with
  none is refused by name, and a host whose edge stands more than 2 quanta off its Level by the line is said
  (§3.5). Only a host is held to the plan (#219). `isView` (description-export) is the one test of a view.
  OBJECTIVE names a frame in its import report and does not read it (Phase 1d).
- **Checks**: every saved project (the Huntsville MURB's levels-on-the-lattice file and four scratch copies, Christin's five)
  writes byte for byte as main; with level lines drawn at each host's datum, byte for byte; with every host
  retagged as a frame on its own outline, byte for byte less the #219 warnings. Frames drawn 1 m loose move three
  of the Huntsville MURB's A401 openings and four matrix columns by 1 mm: the wider North frame takes in grid line 9, which
  the East host's overlap had kept out of its fit. Christin with loose frames: byte for byte less #219.
- **What landed in 1b**: `js/projected-faces.mjs` (pure): for each traced host with a facing, the zone faces of
  that facing within its span, each from its zone's floor to its storey's top, solid where no face stands further
  out, dashed where one does, and the parapet band over the top storey's solid faces. Horizontally the view's own
  grid (the description's anchors, inverted: `page()`); vertically the view's level lines when two or more are
  named and agree, else the host's bottom edge at the lowest storey's level (said in the status). Each opening that
  lands on no face is counted and said. View ▸ Plan's Walls on Elevations draws them (cyan; on by default, kept
  in the browser). `storeysOf` now keeps each storey's zones; `ProjectStore.revision()` keys the cache. The
  description and OBJECTIVE are unchanged (parity ALL MATCH; the description byte for byte).
- **What landed in 1a**: `js/shared/level-lines.mjs` (the storeys, the check, the elevation's level; pure);
  `js/grid-tool.mjs` (the `lvl` family: pulled from an elevation's top and bottom margins, named by storey in its
  card, drawn green or red); `js/app.mjs` (the arbitration dialogue, `#to-levels`, and the retype). The description
  and OBJECTIVE's import ignore level lines (checked byte for byte on the Huntsville MURB).
- **Rulings (Andy 2026-12-11)**: "yes to all four" (§7), with the arbitration rule (§3.2) and Q4 amended to it.
- **Why now**: Andy 2026-12-11: a plan extruded by its storeys' levels is the wall, in Take Off as in ABCD, and
  windows map onto it by projective geometry, from exact floor levels and grid references. The traced host wall
  is a second, hand-drawn copy of that wall. Its only failure is to disagree with the plan, which the description
  now warns of (#219: "can't be larger than the elevation, in fact it must be smaller for the topology to be
  coherent as we take wall areas from the interior or plan dimension").
- **What landed before it**: #217 (a floor's Step), #219 (the host-within-the-plan warning), #220 (interior runs
  and doors).

### What this workstream is

1. **Phase 1, projected hosts.** On an elevation, Take Off draws the faces the plan and the storeys make (each zone
   face of the view's facing, from its floor to its storey's top), registered by the view's grid lines and one
   level line. The traced host gives way to a loose view frame: the facing, the Preset and which openings belong
   to the view. Openings land on the projected faces, as the description already lands them.
2. **Phase 2, windows from the plan.** Where no elevation shows a face (a court, a party-wall return, a set
   without elevations), a window is placed on the plan: two clicks on a zone's edge for its jambs, and its tag.
   Its height and sill come from a typed schedule, by tag.

### What it is NOT

- No change to ABCD's reader: the description writes the same zones, `[[openings]]` matrix and zone rows.
- Not reading a window schedule off the PDF (fragile on vector sheets, impossible on raster ones like the Huntsville MURB's
  elevations). The schedule is typed.
- Not redrawing existing projects. A traced host keeps working (§3.5). Christin's hosts stay as they are until its
  OBJECTIVE case moves onto the take-off (Andy 2026-12-11).
- Not demising (suite zones from P6 runs): a later pass, on Andy's word.

### Where to pick up next (cold-start one-liner)

Phase 3 is done (#234); the schedule's Product column (#235) and its curtain walls are built. Still open: a
stepped-down zone's band below its storey's level.

---

## 1. Goals

1. One wall per face, built from the plan and the storeys. The elevation registers it and places openings on it,
   and never redraws it.
2. Remove the hand-traced host's precision: one level line snapped to the drawn line replaces four edges.
3. Openings on faces no elevation shows, placed from the plan with schedule heights, said and never assumed.
4. Same answers: the Huntsville MURB and Christin write the same description, less the #219 warnings, and OBJECTIVE reads the
   same wall areas.

## 2. What the traced host does today

The host (`wall_exterior` on an elevation, its `facing` set) is read by two consumers. Neither takes its outline as
the wall:

| Role                                        | Where                                                                               | Reads from the host                              |
| ------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------ |
| Which openings are its own                  | `description-export.mjs` `zoneOpenings`; `pdf-bridge-import.mjs` `envelopeByFacing` | its outline (an opening's centre inside it)      |
| The view's grid lines on a sheet of several | `namedAnchor` → `viewOf`                                                            | its x-span (lines within `VIEW_REACH`, 2 m)      |
| The vertical datum                          | `zoneOpenings` (`bottom`), `inside-faces.mjs` `readWall`                            | its bottom edge = its `levels_m[0]`              |
| Building view or court view                 | `zoneOpenings` (`BUILDING_VIEW`, 0.75 of the storey's extent)                       | its span on the grid                             |
| The face's direction                        | everywhere                                                                          | `facing`                                         |
| The exterior walls' assembly                | `description-export.mjs` (`[kinds.exterior]`)                                       | `assembly_preset`                                |
| The faces it shows (OBJECTIVE's wall area)  | `inside-faces.mjs` `facesBehind`                                                    | its span and its z-range clip the storeys' faces |
| A window's head below the top (S10 `eh_`)   | `pdf-bridge-import.mjs` `envelopeByFacing` → `writeEnvelope`                        | its top edge                                     |

The description already lands each opening on a zone face (`zoneOpenings`: the face of its storey under the window's
centre, the outermost on a building view). OBJECTIVE already takes wall area from the faces behind a host. The
projection exists in both. The host only frames it, and it can frame it wrongly: a host shorter than its storeys
clips OBJECTIVE's faces (`zIn`), and one taller or wider is what #219 warns of.

## 3. Phase 1 — projected hosts

### 3.1 The view frame

A rectangle drawn loosely around one elevation view, a new kind beside the host (`elevation_view`). It carries what
the host carries but geometry: `facing`, `assembly_preset`, and its label. It needs no precision: it only says which
openings and which grid lines are this view's (its x-span takes `viewOf`'s place). Openings inside it are its own,
as inside a host.

### 3.2 The level line

One horizontal line per view, snapped to the level line the architect drew, and named by the storey it marks,
picked from the storeys the floors' Levels make (L1, L2, …; not the drawing's geodetic figure, so no datum
arithmetic). Drawn like a grid line, kept in the page's `grid` as a third family (`fam: "lvl"`). With the scale it
gives every level's page y. A second level line on the same view checks the scale vertically and is said when it
disagrees by more than 2 quanta, as two grid lines check it horizontally.

**Arbitration (Andy 2026-12-11)**: _"IF the level line differs from the set stories from elsewhere, read or
user-typed, then some form of arbitration should derive which is correct before proceeding."_ When two neighbouring
level lines of a view measure a storey's height more than 2 quanta from the storeys' own levels, a dialogue lays out
the evidence (every neighbouring pair on the sheet, measured against the storeys, and where each storey's level comes
from) and says what it derives: the sheet's other levels agreeing point at this line or that storey's Level; others
disagreeing point at the sheet's scale. The user rules: **the storeys are right** (the line is kept where the
architect drew it, its ruling kept on it), **the elevation is right** (the storey's level is retyped from the sheet
on every floor, roof plan and host that carries it, refused if it would pass a neighbouring storey), or **remove the
line**. Unruled, the line stays red, and a later phase does not use it. A sheet of several views is split where the
levels stop falling down the page (two elevations stacked, as the Huntsville MURB's A401).

### 3.3 The projected faces

For the view's facing, each storey's zone faces with that outward normal, each from its zone's floor (its `step`
included) to its storey's top, are mapped to the page: along the face by the view's grid anchor (`namedAnchor`,
inverted), up the face by the level line. Take Off draws them over the elevation, not editable, in their own
colour: a face nearest the viewer solid, a recessed face dashed, the parapet (when `parapet` is written) as its own
band. The check is by eye: the drawn faces sit on the architect's wall lines, or the plan, the levels or the grid
are wrong, and Take Off says which.

### 3.4 The openings

An opening inside a frame lands on the face under its centre, as `zoneOpenings` lands it now, with its sill from
the level line instead of the host's bottom edge. One on no projected face is said by name ("W3 on A401 is on no
North face") and not written. The building-or-court test reads the frame's span on the grid, as it reads the
host's.

### 3.5 Old projects

A traced host is read as a frame whose datum is its bottom edge and its `levels_m[0]` (today's reading), so every
saved project exports as it does now. A view with both a host and a level line takes the level line, and says
where they disagree. #219's warning stays for traced hosts.

### 3.6 OBJECTIVE

- Wall area: each storey's face goes to the frame of its facing whose span matches (`facesBehind`), from the
  storeys' own heights, with no clipping by a host's height. A face no frame shows is counted apart, as `unshown`
  already is.
- `eh_`, a window's head below the top (F280 Annex A, the overhang's height): measured to the top of the face the
  window lands on (its storey's top; the top storey's is the roof's level) instead of the host's top edge. This
  moves a calculated value where a host ran past the roof (Christin's to the parapet top, 670 mm): it is Andy's to
  rule (§7 Q3). It counts only with an overhang depth (`ed_`).
- Christin has no roof overhang (a flat roof, a 670 mm parapet). Its storeys from the 2e up project south past the
  RDC, 6.01 m² (175–530 mm deep, three bays between x 25 and 34.5 m; ABCD's soffit): an overhang over the RDC's
  windows under them, at the top of their face. Its depth could be read from the plans (the floor over the window's
  span) and written as `ed_`; not planned yet.

## 4. Phase 2 — windows from the plan

### 4.1 The plan window

A tool on a plan sheet: two clicks on a zone's edge, the jambs, snapped to the face. The tag is typed (W1, F1.A).
Kept as `plan_window` [jamb, jamb] with `tag`, no area, as `plan_door` is kept. On a typical plan it stands on each
storey the plan is tagged to.

### 4.2 The schedule

A table in Project Data: tag → width, height, sill (and the product or curtain-wall preset when known). Typed from
the architect's window schedule. A plan window whose tag is not in the schedule is refused by name. Its width
is the schedule's, checked against the jambs.

### 4.3 Plan and elevation together

Where an elevation shows the same face, its window and the plan's are one opening when their centres lie within 2
quanta, and they check each other. Where they disagree the user arbitrates, in a dialogue like the level line's
(Andy 2026-12-11, §7 Q4: "Disagreements need user-arbitration in some form of dialogue").

### 4.4 The description

Plan windows write as elevation windows do: on square faces into the `[[openings]]` matrix, otherwise as zone
rows. No new key.

## 5. Phases and cost drivers

| Phase | Work                                                                                           | Size         | Cost driver                                                           |
| ----- | ---------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------- |
| 1a    | Level line on an elevation (`fam: "lvl"`), named by storey; the vertical scale check           | small        | the grid tool's horizontal family; snapping to the drawn level line   |
| 1b    | Projected faces drawn on the elevation (§3.3)                                                  | medium       | inverting `namedAnchor`; solid vs recessed; drawing per storey/zone   |
| 1c    | View frame kind; openings land on projected faces; old hosts read as frames (§3.1, §3.4, §3.5) | medium       | keeping every saved project's export byte for byte                    |
| 1d    | OBJECTIVE: faces from frames; `eh_` to the face's top (§3.6)                                   | small–medium | a calculated value moves: witnesses before and after                  |
| 2a    | Plan window tool (§4.1)                                                                        | small–medium | reuses `door-plan.mjs`'s two-click placement on an edge               |
| 2b    | Schedule table in Project Data (§4.2)                                                          | medium       | a new editable table; units; refusals by tag                          |
| 2c    | Plan and elevation together (§4.3) and the description (§4.4)                                  | small–medium | matching rule; the matrix already takes any opening on a square face  |
| 3a    | One list of openings on their walls; the description writes from it (§8.2, §8.4)               | medium       | separating the resolver from `toDescription`'s closure, byte for byte |
| 3b    | OBJECTIVE reads the list instead of the rectangles in its hosts (§8.3, §8.4)                   | medium       | a calculated value moves (§7 Q5); two face models agree on facing     |

## 6. Checks (witnesses)

- The Huntsville MURB, the "walls to the plan…" file: with its hosts read as frames and a level line on A401 and A402, the
  description is byte for byte today's, and OBJECTIVE's walls by facing are unchanged.
- The Huntsville MURB, the earlier file (hosts 500 mm past the end grids, up to the parapet): the same description as the
  "walls to the plan" file, less the #219 warnings.
- Christin (A200–A204, courts on A203 and A204): the same openings, positions within 1 mm; OBJECTIVE's walls by
  facing unchanged; `eh_` tabulated before and after (§3.6).
- Phase 2: a Huntsville MURB face with its elevation hidden, its windows placed from A202–A204 and a typed schedule, writes
  the same openings as the elevation does.
- Phase 3a: the 10 saved projects write their descriptions byte for byte against main; `west.mjs`'s five cases
  (hidden, both kept, 30 mm off, ruled plan, ruled elevation) as in 2c.
- Phase 3b: OBJECTIVE's S11 window and door rows, its `d_` walls and `eh_` heads, and h_10 / k_10, for the Huntsville MURB,
  Christin and Greystone (Christin-style), tabulated before and after: the same but for Q5's rounding, each
  difference named. The Huntsville MURB with A402's West windows hidden and W1 / W2 on A203 and A204 from the schedule: the
  same S11 rows as with A402. A dispute left unruled: neither read, both named in the import's preview.

## 7. Questions for Andy

Answered 2026-12-11: _"yes to all four"_.

- ✅ Q1. The level line is named by the storey it marks (L1, L2, Roof), not by the drawing's elevation figure. With
  Andy's rule: where it differs from the storeys, read or typed, the user arbitrates before it is used (§3.2).
- ✅ Q2. The view frame replaces the traced host for new work; a traced host is read as a frame.
- ✅ Q3. `eh_` is measured to the top of the face the window lands on (§3.6).
- ✅ Q4, amended: a plan window and an elevation window that disagree are arbitrated by the user in a dialogue
  ("Yes, same as 1. Disagreements need user-arbitration in some form of dialogue"), not settled by the elevation.

Phase 3 (§8): answered 2026-12-12 by INFERENCE from ABCD's rulings ledger (`artex-osx/kg/rulings.toml`, read with
`tools/kg_query.py ruling <text>`), at Andy's word: _"you can probably infer my preferences from docs and the
previous rulings ledger, most of your questions have likely been answered before on other topics, especially when
it comes to RT and lattice questions and units preferences"_. Each answer below is the agent's reading; the quoted
words are Andy's, from the ruling named.

- ✅ Q5 (inferred). OBJECTIVE takes opening sizes in whole mm, the list's own form: each of w, h and the head moves
  by half a mm at most from today's tenth-of-a-mm reading, and 3b tabulates every move. An opening's size is a
  construction length, not a physics value: `mm_quantum_is_architecture_only` ("Yes construction assemblies can
  quantize to mm but physics cosnstants should not"); `lengths_read_and_show_both_units` ("even if calculations run
  in integer mm"); `a_snap_onto_an_inexact_target_lands_on_the_mm` ("nobody in construction will care about 1mm
  (but our app does)"); and OB's own (Andy 2026-12-08): "whole mm as our back of house rule". The U-values, SHGC
  and the rest stay as read.
- ✅ Q6 (inferred). An opening the list cannot place (no floors' Levels, or a traced host its sheet's grid cannot
  place) is still read, from its rectangle, landed on the whole mm, and named with how to place it (pull the grid
  on the elevation, its lines named as the plan's): `offer_a_correction_not_a_refusal` ("correction with
  advisement otherwise the software feels hostile to the user who is just trying to draw something without an
  obstinate refusal"), `a_snap_onto_an_inexact_target_lands_on_the_mm` ("landing on a whole mm is better than an
  outright refusal"). Named, so not a quiet fallback (Andy 2026-12-08: "fallbacks quietly mask error"). So no saved
  project loses a window.
- ✅ Q7 (inferred). A plan window and an elevation window left unruled: OBJECTIVE reads neither, names both in its
  preview, and says where to rule (Take Off's Export): `ambiguity_asks` ("Siri can ask for arbitration", never a
  silent pick), `window_facing_user_decides_when_unclear` ("a user should be able to set this … when the case is
  unclear"), and Q4 above ("Disagreements need user-arbitration in some form of dialogue"); the ledger's
  `floors_mm_apart_are_one_outline` places such arbitration "before a description is written, in Take Off's own
  tooling". Its 2 mm agreement is the same ruling's ("When they are different by mere mm, they can be the same").
  Open to Andy: `offer_a_correction_not_a_refusal` would also allow OBJECTIVE's preview to ask the question itself
  rather than send the user back to Take Off; 3b keeps the ruling in Take Off, one place for it.

## 8. Phase 3 — one list of openings on their walls

Andy 2026-12-12, on how OBJECTIVE should take plan windows: _"I'm not sure if the right approach is to teach
OBJECTIVE to read plan windows, rather than simply have the window defined within its host wall, which is what
OBJECTIVE cares about, not whether a window came from a plan or an elevation, it needs an area, fundamentally"_.

### 8.1 What each reads today

- **The description** (`js/description-export.mjs`): `zoneOpenings` lands each elevation window and door on its
  zone's inside face (squared, on the 1 mm quantum, by the view's grid and level lines); `planOpenings` (2c) lands
  each plan window on its floor's edge, its height and sill its schedule row's, and matches it against the
  elevation's (§4.3), with the user's ruling (`win.ruled`). Every length is whole mm.
- **OBJECTIVE** (`envelopeByFacing`, `js/objective/pdf-bridge-import.mjs`): every `window` / `door` polygon whose
  centre lies inside a faced host or view frame; w × h the rectangle's, in metres to a tenth of a mm; its head
  below the face's top by `headBelowFace` (`js/objective/inside-faces.mjs`), else below the host's top edge. A plan
  window has no rectangle, so OBJECTIVE does not see it.

A plan window alone is two jambs and a tag: a width, no height. Its area, its sill and its head exist only once
its schedule row and its floor's edge resolve it, which is the work 2c does in the description. A second reader in
OBJECTIVE would do it again, and the two could drift: a window shown on a plan and an elevation counted twice.

### 8.2 The list

Take Off resolves every opening onto its wall ONCE, whatever drew it. One entry per opening per storey:

- `kind` (window | door), its `storey`, its zone and the face it stands on, `facing` (square to the sheet, as the
  description has it; OBJECTIVE turns it by its North Arrow, as now);
- `at` (along the face), `width`, `height`, `sill` (from its zone's floor), and `head`, its head below the top of
  the face (the storey's top less the zone's step, the sill and the height): each a whole number of mm, the
  lattice's one form (ABCD-EXACTNESS §D.2 rule 1). Metres are made from them only where OBJECTIVE computes
  (physics, ruling `mm_quantum_is_architecture_only`);
- `source`: elevation | plan | both (agreed within 2 mm, the elevation's numbers), the polygons' `id@page`, its
  tag or label, its `family` (`same_as`), its curtain-wall preset and `fills`;
- beside the entries: the disputes still unruled, the openings refused (each named, with why), and the unplaced
  ones (§7 Q6).

It is 2c's resolution given its own entry point, not new geometry. As built (3a): `wallOpenings` copies the
records `toDescription` writes, once both resolvers have matched them, and before the writer groups storeys into
a typical plan and sills into a matrix row; so the list and the description are one resolution, and each storey
keeps its own reading (an opening within 2 mm of the storey below's is one row in the description, its own entry
in the list). Keys: `width_mm`, `height_mm`, `sill_mm`, `head_mm`, `face_mm`, `at`, `line`, `ends` (whole mm);
`source`, `elevation` (its polygon's `id@page`), `plan` (the plan windows'), `ruled`. 3a renamed the
description's `planOpenings` (plan windows) `planWindows`, apart from OBJECTIVE's `planOpenings` (S11's rows).

### 8.3 OBJECTIVE reads the list

`envelopeByFacing`'s search of the rectangles inside each host gives way to the list: each entry adds
{ kind, label, w, h, head, family } to its facing's openings. Unchanged: the walls (#227's inside faces, every storey
whole), the facings, S11's grouping into rows (one per facing, W, H and head; the 1" clustering) and `eh_` / `ed_`.
A window placed on the plan now reaches S11 with no new code in OBJECTIVE, because it is simply on the list. An
unruled pair is read as neither (§7 Q7); a refused opening is named in the preview's "not read", as today.

### 8.4 Phases

- **3a: the list, the description from it.** No value moves: every saved project's description byte for byte.
- **3b: OBJECTIVE from the list.** A calculated value moves (S11's sizes and `eh_`, §7 Q5): Andy rules first, the
  values are tabulated before and after (§6), and `node test/witness/parity.cjs` still reads ALL MATCH (`src/` is
  not touched).

### 8.5 Cost drivers and risks

- The description's resolvers live inside `toDescription`'s closure (its zones, storeys, quanta and warnings);
  giving them an entry point without changing a byte of any description is the work of 3a.
- Two face models: OBJECTIVE's walls come from `inside-faces.mjs` (metres, as traced), its openings would come
  from the description's zones (squared, whole mm). An opening's facing must be the facing its wall is counted
  under; Christin's off-square edges (4 to 12 a storey) are the check, and a disagreement is named, never guessed.
- Projects without floors' Levels give no list (§7 Q6): OBJECTIVE's older reading stays for them.

## Appendix — Changelog

| Date       | Change                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-11 | Workplan written (Andy: "write the workplan for projected hosts").                                                                |
| 2026-12-11 | §7 answered; the arbitration rule (§3.2, §4.3); Phase 1a built (`Takeoff-level-line`).                                            |
| 2026-12-11 | Phase 1a merged (#222); Phase 1b built (`Takeoff-projected-faces`).                                                               |
| 2026-12-11 | Phase 1b merged (#223); Phase 1c built (`Takeoff-view-frame`).                                                                    |
| 2026-12-12 | Phase 1c merged (#224); Phase 1d built (`Takeoff-objective-frames`).                                                              |
| 2026-12-12 | Phase 1d merged (#225); Phase 2a built (`Takeoff-plan-window`).                                                                   |
| 2026-12-12 | Phase 2a merged (#226); OBJECTIVE's walls contiguous (Andy), `Objective-walls-contiguous`.                                        |
| 2026-12-12 | #227 merged; Phase 2b built (`Takeoff-window-schedule`).                                                                          |
| 2026-12-12 | Phase 2b merged (#228); Phase 2c built (`Takeoff-plan-elevation-windows`).                                                        |
| 2026-12-12 | Phase 2c merged (#229); Phase 3 written (§8, §7 Q5–Q7; Andy: "yes, write up Phase 3").                                            |
| 2026-12-12 | #230 and #231 merged; Phase 3a built (`Projected-hosts-3a-openings-list`; Andy: "start Phase 3a").                                |
| 2026-12-12 | #232 merged; §7 Q5–Q7 inferred from ABCD's rulings ledger (Andy: "infer my preferences").                                         |
| 2026-12-12 | #233 merged; Phase 3b built (`Objective-reads-openings-list`; Andy: "start Phase 3b").                                            |
| 2026-12-12 | #234 merged (Phase 3 done); the schedule's Product column (`Takeoff-schedule-product`).                                           |
| 2026-12-12 | #235 merged; the schedule's curtain walls (`Takeoff-schedule-curtain-wall`; Andy: "add the curtain-wall preset to the schedule"). |
| 2026-12-12 | #236 merged; the Wall assembly its own dropdown (`Takeoff-schedule-wall-assembly`; Andy: "yes, split it").                        |
