# Take Off, projected hosts — the plan's walls drawn on the elevation, openings placed on them

> **Workplan + design spec + cold-start handoff.** Read section 0 first if you are joining fresh. Questions for Andy
> are in §7, each with a recommendation.

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-11 (the workplan, no code)

- **Branch / PR**: `Takeoff-projected-hosts`, this file only.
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

Andy answers §7. Then Phase 1a: the level line on an elevation (§3.2), then the projected faces drawn (§3.3).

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
quanta, and they check each other: a width or position that differs is said. Which one is written when they
disagree is Andy's (§7 Q4).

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

- ❓ Q1. The level line is named by the storey it marks (L1, L2), not by the drawing's elevation figure (364.00)?
  Recommended: yes (no datum arithmetic; the storeys already carry their levels).
- ❓ Q2. The view frame replaces the traced host for new work, and a traced host is read as a frame (old projects
  untouched)? Recommended: yes.
- ❓ Q3. `eh_` is measured to the top of the face the window lands on (its storey's top), not the host's top edge?
  Recommended: yes (the parapet is not the overhang's height; it moves Christin's `eh_` by 670 mm, inert without an
  overhang depth).
- ❓ Q4. Where a plan window and an elevation window disagree, the elevation's is written and the difference said?
  Recommended: yes (the elevation draws the height; the plan only the position).

## Appendix — Changelog

| Date       | Change                                                             |
| ---------- | ------------------------------------------------------------------ |
| 2026-12-11 | Workplan written (Andy: "write the workplan for projected hosts"). |
