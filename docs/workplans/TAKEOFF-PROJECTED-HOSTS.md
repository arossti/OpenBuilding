# Take Off, projected hosts — the plan's walls drawn on the elevation, openings placed on them

> **Workplan + design spec + cold-start handoff.** Read section 0 first if you are joining fresh. Questions for Andy
> are in §7, each with a recommendation.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-12 (Phase 2c, plan and elevation together, and the description)

- **Branch / PR**: `Takeoff-plan-elevation-windows` (Phase 2c). Merged: 2b #228, 2a #226, OBJECTIVE's walls
  contiguous #227; Phase 1 (#222–#225); the workplan #221.
- **What landed in 2c** (`planOpenings` in `js/description-export.mjs`; `_windowDialog` in `js/app.mjs`;
  `PolygonTool.ruleWindow`): plan windows are written (§4.4) as elevation windows are, on every storey their floor
  stands on, at the floor's edge as written, by their schedule row; one entry per tag across the plan sheets. A
  plan window and an elevation window are ONE opening (§4.3) when they stand on the same storey and face line and
  overlap along the face and up it: within 2 mm in centre, width, sill and height they agree (the elevation's is
  written, the description unchanged); otherwise Export asks (`#to-windows`): the plan is right, or the elevation
  is. The ruling is kept on the plan window (`win.ruled`), cleared by a retyped tag; unruled (Escape), neither is
  written, said at the top of the file. Reading §4.3's "centres within 2 quanta" as the test of agreement, and
  overlap as the test of one opening, keeps a window traced 30 mm off from being written twice.
- **Checks**: node on Florence's West face (`west.mjs`): its A402 windows hidden, W1 / W2 placed on A203 and A204
  from a typed schedule write the elevation's cells exactly; both kept: byte for byte; one 30 mm off: a dispute on
  storeys 2 and 3, neither written; ruled plan: the plan's written; ruled elevation: byte for byte. WebKit
  (`arb.cjs`): the dialogue, "The plan is right", the download with the plan's W2 at 9285 mm, the ruling in the
  project's JSON and the sidebar; Escape: written with the dispute said. The 10 saved projects export byte for
  byte against main.
- **Open**: OBJECTIVE does not read plan windows yet (its window rows come from elevations); a ruling holds while
  its elevation windows stand, even if the plan window is stretched after.

### Phase 2b (merged, #228)

- **What landed in 2b** (`js/shared/window-schedule.mjs`, pure; Project Data in `js/app.mjs`): the "Window
  schedule" block, one row per tag: width, height, sill, typed in the panel's units (metric: a whole number mm, a
  decimal m; imperial its marks), kept as `scheduleData.windows`. A duplicate tag and a length that does not read
  are refused by name; the tags placed on plans that it lacks are listed red under it, with their counts. Each
  window in the sidebar's "Windows on the plan" shows its row (height, sill) or why it cannot be written:
  untagged, not in the schedule, its row incomplete, or its jambs more than 2 mm off the row's width (said, not
  refused). The description still names plan windows only; 2c writes them.
- **Checks**: WebKit on Florence A203 (page 12): W3 (1681 × 1524, sill 610) and W4 typed; "abc" refused as a sill;
  a second W3 refused; windows W3 (on its width: ✓ "1524 high, sill 610 mm"), W4 (836 mm wider: said) and W9 (not
  in the schedule: said, and listed); Imperial shows 5'-6 1/8", 5'-0", 2'-0"; W4's row deleted → W4 listed; the
  schedule kept in the project's JSON.
- **Not asked yet**: a product / curtain-wall preset column (§4.2, "when known"), and whether a width mismatch is
  refused rather than said.

### Phase 2a (merged, #226)

- **What landed in 2a**: `js/plan-window.mjs` (pure) and the Window tool on a plan: two clicks on a traced floor's
  edge, the jambs, on the quantum and on the drawing's jamb lines when near; `plan_window` [jamb, jamb] with
  `win` = { host, tag }, no area (in no area sum, no opening of any wall). The toolbar's Tag box (with the tool)
  tags the next ones; the sidebar's "Windows on the plan" retypes each; untagged ones are red. Its nodes stretch
  it along its edge; ⌘Z undoes each step. The description names them, not written yet (2b, 2c). Also: ⌘Z / ⇧⌘Z
  on a polygon now reach the project store (an undone change had stayed in the description and the saved project
  until the page was next saved).
- **Checks**: WebKit on Florence A203: two windows placed on the floor's south edge (1681 mm, on the drawing's
  jamb lines), tagged by the box and retyped in the list (W3 → F1.A), one untagged and said, Escape after one jamb,
  a node stretched to 3342 mm, ⌘Z back to 1681 and ⇧⌘Z to 3342 in the store, the description naming both.

### OBJECTIVE's walls are contiguous (Andy 2026-12-12, after #225)

_"the 'wall area' per level OBJECTIVE consumes must include its floor, the area its floor occupies, as OBJECTIVE
considers a 'ONE ZONE' model and so the wall that may consist of multiple stories, must be contiguous (with
projected or overhanging floors notwithstanding, literally) - so no horizontal gaps between levels for tehse
walls"_. Each face is counted its storey's whole height, level to level, whatever its zone's step
(`facesBehind`, branch `Objective-walls-contiguous`). Florence, against main before #225: North 620.86, East
366.82, South 620.86 unchanged; West 332.31 → 366.82 m² (the 0.6 m band the West host had clipped under the
raised zone). Christin: unchanged. Hosts and frames read the same walls. Open: a zone stepped DOWN (Florence's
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
  - Florence's walls: North 620.86 → 617.30, East 366.82 → 355.32, South 620.86 → 617.30, West 332.31 → 355.32
    m². The zone raised 0.6 m on L1 had been counted at the full storey height (N, E, S), and the West host,
    drawn from that zone's floor, clipped the other L1 zones' west faces by 0.6 m.
  - Christin's walls: unchanged.
  - `eh_`: Florence's L1 window 6.68 m (below the four-storey host's top) → 0.67 m (below its storey's top).
    Christin had no `eh_` (its rows were grouped by size only); its heads now agree storey by storey, so its rows
    keep them: 0.65 and 0.75 m. Florence's window rows 39 → 19, Christin's 21 → 27.
  - `h_10` / `k_10` after Trust: Florence 67.7 / 35.8 on both, Christin 67.8 / 30.4 on both (the import clears
    `ed_`, so `eh_` counts only once a depth is typed). The case studies: parity ALL MATCH (no `src/` change).
- **Frames and hosts agree**: hosts retagged as frames 1 m loose, with level lines at their datum, read the same
  walls, rows and heads as the hosts on nine of ten files; on the oldest Florence copy (no stepped lobby) the
  lobby's eight windows, their sills in no storey, are refused by name through a frame and kept through a host.

- **What landed in 1c**: the tag View frame (elevation), `elevation_view`: a facing and a Preset, no area (the
  sidebar and the summary say "view frame"; never in the Net Total). `viewLevels` (`js/shared/level-lines.mjs`)
  gives a view its vertical from its level lines, shared by the description and the overlay. The description
  (`zoneOpenings`) reads a view's openings by its level lines, else a host's bottom edge as before; a frame with
  none is refused by name, and a host whose edge stands more than 2 quanta off its Level by the line is said
  (§3.5). Only a host is held to the plan (#219). `isView` (description-export) is the one test of a view.
  OBJECTIVE names a frame in its import report and does not read it (Phase 1d).
- **Checks**: every saved project (Florence's levels-on-the-lattice file and four scratch copies, Christin's five)
  writes byte for byte as main; with level lines drawn at each host's datum, byte for byte; with every host
  retagged as a frame on its own outline, byte for byte less the #219 warnings. Frames drawn 1 m loose move three
  of Florence's A401 openings and four matrix columns by 1 mm: the wider North frame takes in grid line 9, which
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
  and OBJECTIVE's import ignore level lines (checked byte for byte on Florence).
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
- Not reading a window schedule off the PDF (fragile on vector sheets, impossible on raster ones like Florence's
  elevations). The schedule is typed.
- Not redrawing existing projects. A traced host keeps working (§3.5). Christin's hosts stay as they are until its
  OBJECTIVE case moves onto the take-off (Andy 2026-12-11).
- Not demising (suite zones from P6 runs): a later pass, on Andy's word.

### Where to pick up next (cold-start one-liner)

Phase 2 is done once 2c merges. Next, on Andy's word: OBJECTIVE reads plan windows (§3.6's rows, by the same match), or the questions left open (a product / curtain-wall preset column in the schedule; a stepped-down zone's band below its storey's level).

---

## 1. Goals

1. One wall per face, built from the plan and the storeys. The elevation registers it and places openings on it,
   and never redraws it.
2. Remove the hand-traced host's precision: one level line snapped to the drawn line replaces four edges.
3. Openings on faces no elevation shows, placed from the plan with schedule heights, said and never assumed.
4. Same answers: Florence and Christin write the same description, less the #219 warnings, and OBJECTIVE reads the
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
levels stop falling down the page (two elevations stacked, as Florence's A401).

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

| Phase | Work                                                                                           | Size         | Cost driver                                                          |
| ----- | ---------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------- |
| 1a    | Level line on an elevation (`fam: "lvl"`), named by storey; the vertical scale check           | small        | the grid tool's horizontal family; snapping to the drawn level line  |
| 1b    | Projected faces drawn on the elevation (§3.3)                                                  | medium       | inverting `namedAnchor`; solid vs recessed; drawing per storey/zone  |
| 1c    | View frame kind; openings land on projected faces; old hosts read as frames (§3.1, §3.4, §3.5) | medium       | keeping every saved project's export byte for byte                   |
| 1d    | OBJECTIVE: faces from frames; `eh_` to the face's top (§3.6)                                   | small–medium | a calculated value moves: witnesses before and after                 |
| 2a    | Plan window tool (§4.1)                                                                        | small–medium | reuses `door-plan.mjs`'s two-click placement on an edge              |
| 2b    | Schedule table in Project Data (§4.2)                                                          | medium       | a new editable table; units; refusals by tag                         |
| 2c    | Plan and elevation together (§4.3) and the description (§4.4)                                  | small–medium | matching rule; the matrix already takes any opening on a square face |

## 6. Checks (witnesses)

- Florence, the "walls to the plan…" file: with its hosts read as frames and a level line on A401 and A402, the
  description is byte for byte today's, and OBJECTIVE's walls by facing are unchanged.
- Florence, the earlier file (hosts 500 mm past the end grids, up to the parapet): the same description as the
  "walls to the plan" file, less the #219 warnings.
- Christin (A200–A204, courts on A203 and A204): the same openings, positions within 1 mm; OBJECTIVE's walls by
  facing unchanged; `eh_` tabulated before and after (§3.6).
- Phase 2: a Florence face with its elevation hidden, its windows placed from A202–A204 and a typed schedule, writes
  the same openings as the elevation does.

## 7. Questions for Andy

Answered 2026-12-11: _"yes to all four"_.

- ✅ Q1. The level line is named by the storey it marks (L1, L2, Roof), not by the drawing's elevation figure. With
  Andy's rule: where it differs from the storeys, read or typed, the user arbitrates before it is used (§3.2).
- ✅ Q2. The view frame replaces the traced host for new work; a traced host is read as a frame.
- ✅ Q3. `eh_` is measured to the top of the face the window lands on (§3.6).
- ✅ Q4, amended: a plan window and an elevation window that disagree are arbitrated by the user in a dialogue
  ("Yes, same as 1. Disagreements need user-arbitration in some form of dialogue"), not settled by the elevation.

## Appendix — Changelog

| Date       | Change                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------ |
| 2026-12-11 | Workplan written (Andy: "write the workplan for projected hosts").                         |
| 2026-12-11 | §7 answered; the arbitration rule (§3.2, §4.3); Phase 1a built (`Takeoff-level-line`).     |
| 2026-12-11 | Phase 1a merged (#222); Phase 1b built (`Takeoff-projected-faces`).                        |
| 2026-12-11 | Phase 1b merged (#223); Phase 1c built (`Takeoff-view-frame`).                             |
| 2026-12-12 | Phase 1c merged (#224); Phase 1d built (`Takeoff-objective-frames`).                       |
| 2026-12-12 | Phase 1d merged (#225); Phase 2a built (`Takeoff-plan-window`).                            |
| 2026-12-12 | Phase 2a merged (#226); OBJECTIVE's walls contiguous (Andy), `Objective-walls-contiguous`. |
| 2026-12-12 | #227 merged; Phase 2b built (`Takeoff-window-schedule`).                                   |
| 2026-12-12 | Phase 2b merged (#228); Phase 2c built (`Takeoff-plan-elevation-windows`).                 |
