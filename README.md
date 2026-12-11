# OpenBuilding.ca — Browser Tools for Canadian Buildings

Browser tools for Canadian buildings by OpenBuilding.ca: OBJECTIVE 4.0, Take Off, Eh!, and the Builders.

## Live Tools

Deployed to GitHub Pages at [arossti.github.io/OpenBuilding](https://arossti.github.io/OpenBuilding/). One design
system, one dependency manifest, cross-app navigation.

### Landing — `/`

The tools directory, with a card for each tool.

### OBJECTIVE 4.0 — `/objectivepro.html`

The targeted energy use intensity tool: the web app of OBJECTIVE Pro (the native ABCD.EARTH app is its full form).
OBJECTIVE's sections S01–S21 run in one page (roadmap: `schema/schema.md`); S01's key values (Lifetime Carbon, Annual
Carbon, TEUI) are the masthead's dashboard, on screen over every section, S22 is ASHRAE 140 (notes and links) and S23 the Glossary. Take Off, Eh! feeds
it through Trust / Trust + Verify. OBJECTIVE 3 stays live at objective.openbuilding.ca.

### F280 calculation summary — `/f280-summary.html`

OBJECTIVE's CSA F280-12 heat loss and gain summary sheet, opened from S21 in its own tab and printed by the browser.

### Take Off, Eh! — `/takeoffeh.html`

Client-side tool for extracting area and volume data from construction document PDFs. Loads a PDF, identifies
architectural plans, and lets users measure areas with polygon or rectangle tools — purpose-built for the area/volume
inputs OBJECTIVE needs.

**Key features:**

- PDF.js 4.x viewer with CAD-style controls (scroll-zoom at cursor, middle-click pan)
- Three-state scale workflow: auto-detect → accept → verify (empirical two-point calibration)
- Polygon + rectangle area measurement with vertex snap to PDF vector geometry
- **Window/opening measurement** — gold-styled window polygons auto-associate with parent walls via ray-casting centroid containment; wall rows show net area
- Expandable measurement panel with gross/net breakdown per wall
- Full-screen summary table across all pages
- Ruler tool with tick marks and dual-unit labels
- Unified undo/redo (polygons + rulers), JSON project save/load/import, CSV export

### The Builders — `/builders/*.html`

The Material, Section, Opening and Assembly Builders, published from ABCD.EARTH (`npm run builders:publish`). OBJECTIVE
opens the Assembly and Opening Builders from S11.

### Dev Dependencies — `/dependencies.html`

Dependency manifest with a drift detector that reads what each page loads and calls. Not nav-linked — for maintainers.

## Repository Structure

The repo root is the site. The Pages workflow stages a clean `_site/` from the files below and uploads that.

```
OpenBuilding/
├── index.html                       Landing — tools directory
├── objectivepro.html                OBJECTIVE 4.0
├── f280-summary.html                OBJECTIVE's F280 calculation summary sheet
├── takeoffeh.html                   Take Off, Eh! — area + volume takeoff
├── dependencies.html                Dev dependency manifest
├── obstyles.css                     Every page's styles, one file, scoped by html class
├── src/                             OBJECTIVE's engine (core/) and sections S01–S21, from V3
│   └── template/case-studies/       The sample projects (File > Load Sample)
├── climate/stations/                Weather station data OBJECTIVE fetches
├── js/                              ES modules (vanilla JS, no build step)
│   ├── objective4.mjs               OBJECTIVE's page: section router, dashboard, menus, Easy / Expert
│   ├── objective-boot.js            OBJECTIVE's start-up
│   ├── objective-builders.mjs       The Builders inside OBJECTIVE
│   ├── f280-summary.mjs             Draws the F280 sheet
│   ├── beam/                        OBJECTIVE's modules (folder name kept until the rename)
│   │   ├── pdf-bridge-import.mjs    Trust / Trust + Verify from Take Off, Eh!
│   │   └── reference-data.mjs       S23 Glossary
│   ├── app.mjs                      Take Off, Eh! entry
│   ├── polygon-tool.mjs             Polygon + window measurement
│   ├── scale-manager.mjs            Scale detection + calibration
│   ├── pdf-loader.mjs               PDF.js integration
│   ├── canvas-viewer.mjs            Viewer transform + render
│   ├── vector-snap.mjs              Vertex snap to PDF vectors
│   ├── sheet-classifier.mjs         Plan / section / elevation inference
│   ├── schedule-parser.mjs          Schedule extraction (in progress)
│   ├── project-store.mjs            Take Off, Eh! project persistence
│   ├── config.mjs                   App constants
│   └── shared/                      Cross-app utilities (IndexedDB store, polygon map, HTML escape)
├── builders/                        The Builders, published from ABCD.EARTH (never edited here)
├── graphics/                        Logos + iconography
├── lib/                             PDF.js 4.9.155 (local ESM build)
├── schema/schema.md                 OBJECTIVE 4.0's roadmap (§0 = the handoff)
├── test/witness/                    Witness scripts (print matrix, F280 sheet)
├── docs/workplans/                  Living workstream specs + WORKPLAN-TEMPLATE.md
├── package.json                     npm tooling (ESLint + Prettier) + stage:data + builders:publish
├── eslint.config.mjs, .prettierrc, .prettierignore
├── .github/workflows/deploy-pages.yml   Pages artifact staging + deploy
├── README.md                        This file
└── CLAUDE.md                        Project instructions for AI-assisted development
```

## Development

The pages load ES modules and need a local server:

```bash
npm install          # ESLint + Prettier (one-time)
npm run stage:data   # Stage runtime data into data/ (gitignored), once per clone
npm run serve        # A no-cache server on http://localhost:8000/ (python3 -m http.server lets the browser keep stale modules)
npm run lint         # ESLint check
npm run lint:fix     # ESLint auto-fix (includes Prettier)
npx prettier --write <files you changed>
```

## Context

The tools are complementary: **Take Off, Eh!** extracts the _area and volume data_ from drawings; **OBJECTIVE** turns
the envelope and systems into energy and carbon; the **Builders** hold the materials and assemblies those areas
multiply against. The native ABCD.EARTH app is OBJECTIVE Pro's full form.

## Scope

**Canada only.** No US codes, ICC, or ASHRAE references unless explicitly referenced by a Canadian standard.

## Maintainer

Maintained by **Andy Thomson** (Thomson Architecture Inc.) for OpenBuilding.ca.
