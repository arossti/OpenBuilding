# O5-SANKEY — the heating rows follow the engine, and the Sankey reads them from one table of links

> **Workplan + cold-start handoff.** Read section 0 first. Two things in one arc (Andy 2026-12-17: _"yes, pls start
> the Sankey arc with W2"_): the Sankeys' links become one table keyed by graph id (ABCD-O5 §6 W2), which
> `Section16.js` reads and ABCD's port later reads too; and under the Monthly and Hourly engines the heating rows
> of S09–S13 carry the engine's own losses and gains, so S16's heating Sankey balances as Static's does (Andy
> 2026-12-17: _"Yes, heating rows follow the engine"_). **One branch, one PR, built as the tranches of §5.**

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (complete: merged as #323, `main` `b9ccd21`, live)

- **Branch / PR**: `O5-SANKEY-engines`, from `main` `e8cdb4c` (V9, #322, merged and live); draft PR #323.
- **Ruled** (§2): the engine's figures live in the ROWS, and the Sankey only reads them. §4.2's list of cells and
  readers was put to Andy, confirmed in the code, and ruled: _"Yes to all four, pls build T2"_.
- **T1 done** (§5): `src/core/SankeyLinks.js` is the table; `Section16.js` and `Section16C.js` draw what it
  returns, read through the graph by graph id.
- **T2 done** (§5, "T2, as built"): under Monthly and Hourly S09–S13's heating rows are the engine's own
  (`window.TEUI.HeatingRows`, the node `heating.rows`); S10 has a new row G.6 (`i_82b`), the sun on the opaque
  envelope less the sky; the heating Sankey draws the hot water system's losses (Static's missing link) and G.6.
  `test/witness/heating-rows.cjs` holds the rows to the engine and the diagram closed.
- **T3**: the records are in (this plan's results, schema.md §0 and, in §10, the Builders' solar keys the desktop
  found missing from its `ob-builder-apply` lines; CLAUDE.md). **Merged** on Andy's word as #323 (`main` `b9ccd21`, live);
  the note went to the desktop. The arc is complete.
- **Not this arc** (Andy 2026-12-17, §2): no method for PHPP's PER; `l_35` stays as it is.

### What it is, and is not

- **Is**: the link table; the heating rows of S09–S13 under Monthly and Hourly (losses, gains, TEL, TELI, the
  unusable gains `i_82`), and so the heating Sankey there. Target and Reference each on their own engine.
- **Is not** a change to TED, TEDI, TEUI or any engine: Static's rows and Sankey stay as they are, but for one
  missing link (§3). The cooling rows already follow the engine, and the cooling Sankey closes under each (§3).

## 1. What the page does today

Before T1 (`main` `e8cdb4c`): `Section16.js` `buildSankeyDataFromStateManager` filled a fixed template (33 nodes,
32 links by node index) from legacy cells through the StateManager (`linkIdToTeuiField`), then added a node per
extra opening and opaque row; `Section16C.js` built the cooling Sankey the same way from the `k_` columns. Since
T1 both are `SankeyLinks.onScreen`, the same nodes and links from the table. Neither names an engine.

Under Monthly and Hourly only TED (`d_127`), the utilisation (`g_80`) and the usable gains (`i_80`) are the engine's
(`heating.iso52016`, `heating.hourly`). The loss rows (`i_85`–`i_103`, `m_121`, summed as TEL `d_131`) and the gain
rows (`i_64`, `i_70`, `i_73`–`i_78`, summed in `e_80`) stay Static's degree-day figures over the whole heating
year, while the engine counts losses and gains over the months that need heat, on the station's own sun. So the
diagram does not close, and `i_82` = `e_80` − `i_80` sets the rows' gains against the engine's usable gains.

## 2. Rulings

Andy, 2026-12-17 (recorded in O5-V9-COOLING.md §7): _"Yes, Sankey arc as its own branch after V9"_, to the proposal
that under an ISO engine the heating rows are scaled to the engine's own losses and gains, and the unusable gains
are the engine's gains less its usable gains. And 2026-12-17: _"yes, pls start the Sankey arc with W2"_.

**Where the engine's figures live: in the rows (Andy 2026-12-17, the conversation of §4.1).** The Sankey draws what
the tables hold, and holds no arithmetic of its own: _"the Sankey read the relevant table values from the app, and
if the table values are not tracking the engine choices, that is a different kind of miswiring concern"_; _"Our
goal is to balance the energy on both sides (Supplied/Lost) as the static model does"_. Then, to the question put
back to him (the heating rows follow the engine and the Sankey only reads them): _"Yes, heating rows follow the
engine, pls start T1"_. So the option first recommended here (the scale applied in the Sankey alone, the rows left
Static's) is withdrawn: it rested on TELI being the envelope's figure whatever the engine, and TEL is kWh, which
each engine counts over its own hours and temperatures, as TED is.

Also his, the same day, for whoever touches the drawing: _"previous agents (12+mos ago) constantly mistook numeric
vs object values in D3 and the graph was a mess everytime they used the wrong value"_. d3-sankey turns a link's node
indices into node objects while it lays a diagram out, so data that has been drawn must never be built on again
(`SankeyLinks.build` makes every node and link new on each call; `render` draws a copy).

**The cell list, the new row, the PHPP line, and PER (Andy 2026-12-17, to §4.2's four questions):** _"Yes to all
four, pls build T2, but really PHPP's PER is something we need not concern ourselves with too much. The Sankey need
not read it. We had a field for it as a user convenience only, but I don't want to create a whole method for it,
since we (OB) don't really feel it is very scientific, it does not reflect the ACTUAL emissions factors we properly
integrate for Ontario from ISESO and TAF data which is more accurate and current. SO let's not tie ourselves in knots
to represent it in our Sankey which should concern itself with values we already read and new ones as a function of
the new engines (ie. Opaque gains, which we never added to our static model because we already knew they were kindof
trivial in a heating-dominated climate, which you see also now)."_ So: T2 on §4.2's cells; one new S10 row for the
opaque sun less the sky, the engines' alone (Static never held it, on purpose); S10's PHPP line follows the rows;
and no PER arc: `l_35` keeps its wiring, and moves with `i_104` under Monthly and Hourly on a PH model.

Standing: Target and Reference independent; no quiet fallbacks (an engine that cannot run reads Unavailable, never
Static's figures in its place); a change that moves a calculated value is named by section, row and id first.

## 3. The measurement (2026-12-17, `main` `e8cdb4c`)

Each case study, each engine from the Engine menu, each model on screen; the Sankeys as their own builders return
them (`sect16.buildSankeyData`, `CoolingSankey.getCoolingSankeyData`). Gap = (out of the Building node − into it) ÷
out, %. Scratch, private: `drafts/2026-12-17-sankey/measure.cjs`, `measure.json`. No page error on any case.

| Case | Target Static | Monthly | Hourly | Reference Static | Monthly | Hourly |
| ---- | ------------: | ------: | -----: | ---------------: | ------: | -----: |
| 01   |          −0.0 |   +12.0 |  +11.5 |             +0.6 |   +11.0 |   +7.9 |
| 02   |          +1.0 |   +13.0 |  +12.7 |             +0.6 |    +1.4 |   +1.5 |
| 03   |          +2.1 |   +13.7 |  +15.5 |             +0.7 |    +4.1 |   +0.6 |
| 04   |          +3.2 |    −8.6 |   −0.8 |             +3.8 |    −6.0 |   −1.3 |
| 05   |          +2.7 |   −16.0 |   −3.7 |             +2.3 |   −11.4 |  −14.1 |
| 06   |          +2.5 |   −13.5 |  +13.7 |             +2.8 |    −5.3 |   −6.9 |
| 07   |          +0.9 |   −21.6 |  −14.0 |             +1.9 |   −11.1 |  −13.4 |
| 08   |          +2.2 |   −11.9 |   +8.6 |             +2.3 |    −6.0 |   −8.4 |
| 09   |          −0.0 |    −1.4 |   −3.5 |             +0.8 |    −1.7 |  −10.5 |
| 10   |          +0.0 |   +12.5 |  +12.9 |             +0.4 |    +2.3 |   −0.8 |
| 11   |          +0.3 |    +8.8 |   +7.4 |             +0.6 |    +9.3 |   +8.2 |
| 12   |          +1.6 |    +9.1 |  +10.7 |             +0.7 |    +5.3 |   +3.5 |
| 13   |          +1.9 |   −10.2 |  −14.0 |             +1.7 |   −12.6 |  −15.0 |
| 14   |          +2.7 |    −9.8 |   −0.5 |             +2.7 |    −9.3 |   −0.6 |

- **The cooling Sankey closes on every case, engine and model** (gap under 1 kWh on all 84), under Hourly too since
  V9 scaled its rows.
- **Static's heating Sankey is open by 0 to 3.8 %**: a gain inside S09's internal gains (`i_71`) that S16 does not
  draw (case 03: `i_71` 4,277 kWh against `i_64` + `i_70` = 4,037). T1 names it; T2 draws it.
- **Under Monthly and Hourly it is open by up to 22 %**, either way.
- **S10's unusable gains (`i_82`) read negative** on 40 of the 56 ISO runs (case 03 Target, Monthly: −2,589 kWh).
  S16 clamps it to nothing; S10 shows it.
- **The engine's losses and gains against the rows', Target** (engine ÷ rows): losses 0.90 to 1.42 under Monthly
  and 0.67 to 1.30 under Hourly; gains 0.77 to 4.25 under Monthly and 0.50 to 1.74 under Hourly. Case 03, Monthly:
  the rows hold 7,470 kWh of gains, the engine 31,753 kWh over its months at a utilisation of 0.32.

## 4. Design

**The link table** (W2, T1): `src/core/SankeyLinks.js`, data and the reading of it, no drawing. Per diagram
(heating, cooling): its nodes by key (name or the row that names it, colour), and its links, each with an id, its
two node keys, the GRAPH ID its value is read from and the condition it is drawn under (fuel heating, fuel hot
water, the sign of a ground row). The rows after the first of each kind (openings, opaque assemblies) are one rule
each, instanced by `Openings.js`. The emissions links are in it too. `Section16.js` and `Section16C.js` keep the
drawing and read the table through the graph (`getValueForModel` on the model on screen), no longer through legacy
cells. No scale lives in it: a link is its graph id's value.

**The heating rows follow the engine** (T2, the ruling of §2). Cooling already works this way, which is why its
Sankey closes on every run: each `k_` row reads its share of the engine's year (`CoolingYear.rows`), and under
Hourly that is the Monthly row × (the hourly need ÷ the monthly need) (V9's ruling 3), since the hourly year gives
totals and not rows. Heating does not: S11's `i_85`–`i_95` compute area × U × HDD × 24 whatever the Engine menu
says. T2 gives the heating rows the same wiring:

- **Monthly**: each loss row is the engine's own figure for it (its area × U against the station's monthly
  temperatures, over the months the balance counts), ventilation and air leakage likewise, and each gain row the
  engine's gain for that row over the same months. Their sums are then the engine's `losses` and `gains`.
- **Hourly**: the Monthly rows × (the hourly year's losses ÷ the monthly year's), and its gains likewise, as V9
  did for cooling.
- **Static**: unchanged, but for the gain S16 does not draw (§3).
- Unusable gains `i_82` = the rows' gains − the usable gains, which is then the engine's gains − its usable gains,
  never negative. In = gains + TED, out = losses + unusable, equal because TED = losses − usable.

What T2 moves, under Monthly and Hourly only (§4.2 lists each cell with its readers, confirmed in the code): S11's
heat-loss column (`i_85`–`i_95` and the rows after them, `i_97`, `i_98`), S12's `h_101`, `h_102`, `i_101`–`i_104`,
`i_107`, S13's `d_121`, `h_121`, `m_121`, S14's TEL `d_131`, TELI `h_131` and `m_131`, S09's `i_64`–`i_71`, S10's
`i_73`–`i_78`, `i_79`, `e_80`, the PHPP line `e_81`, `g_81`, `i_81`, and `i_82`. Not TED, TEDI or TEUI, which read
the engine already.

### 4.1 The worked case of the conversation: case 03, Target (kWh/yr, from §3's run)

|                                                              |              Static |          Monthly |           Hourly |
| ------------------------------------------------------------ | ------------------: | ---------------: | ---------------: |
| Loss rows on the page: TEL `d_131` + ventilation `m_121`     | 8,122 + 897 = 9,019 |         the same |         the same |
| Gain rows on the page: `e_80` (S16 draws 7,230 of it)        |               7,470 |         the same |         the same |
| The engine's losses                                          |                   — | 10,419 (12 mos.) | 7,584 (5 months) |
| The engine's gains                                           |                   — |           31,753 |           11,814 |
| Utilisation `g_80`, usable gains `i_80`                      |         0.90, 6,732 |     0.32, 10,059 |      0.60, 7,090 |
| TED `d_127` = losses − usable                                |               2,288 |              361 |              494 |
| Unusable gains `i_82` as the page shows it (`e_80` − `i_80`) |                 738 |           −2,589 |              380 |
| Unusable gains on the engine's balance (gains − usable)      |                   — |           21,695 |            4,724 |

- Under Static the three lines agree: 9,019 − 6,732 = 2,288. Under Monthly and Hourly TED is the engine's, and the
  rows beside it are still Static's, so 9,019 − 10,059 is not 361.
- Why the engine's figures differ from the rows': it counts losses and gains over the months that need heat, on
  the station's own temperatures and sun, where the rows are degree-days and S10's gain factors over the whole
  heating year. Hourly counts 5 months on this case. **Monthly counts all 12**: ISO's monthly balance leaves a
  small need in every month here, so its gains are the whole year's sun at a utilisation of 0.32.
- After T2, on this case under Hourly: the loss rows sum to 7,584 (TEL about 6,830 of it, where it reads 8,122
  now; TELI with it), the gain rows to 11,814, unusable 4,724. Under Monthly: gains 31,753 in, 21,695 of them
  unusable out, against a TED of 361: true to the engine, and a diagram that is mostly summer sun passing through.
  Andy has been told (2026-12-17); to look at once it is built.

### 4.2 What reads the cells T2 moves (confirmed in the code, 2026-12-17, branch head `82cd67a`)

Read two ways: the graph's own dependents of each cell (every node T2 would write, 146 of them with the rows after
the first of each kind), then a search of `src/` and `js/` for anything that reads them outside the graph, by graph
id or by cell id. **No cycle**: neither engine (`cooling.iso52016`, `heating.iso52016`, `heating.hourly`,
`cooling.hourly`) has any of these cells upstream of it; the engines read areas, U-values and the annual gains
(`h_66`, `h_70`, the occupants' sensible gain, `d_54`), never a heat-loss or a heating-gain cell.

**What does not move.** Under Monthly and Hourly these read the engine's balance and not the rows (the code path
that reads the rows is the Static one): TED `m_128`, `d_127`; the envelope-only TED `d_128`; the utilisation `g_80`;
the usable gains `i_80`; the TEUI total `d_135`; and everything after them (TEDI, S13's heating demand and fuel, S04,
S01, the emissions, the costs).

**The cells T2 writes, and what reads each:**

| The cells                                                              | Read by                                                                                                                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S11 `i_85`–`i_95` and the rows after them                              | Their % column `j_`; the subtotal `i_98`; S12's window and door loss `i_107` (shown, read by nothing); S18's cost of the windows (`i_88`–`i_93`); the Sankey                    |
| S11 `i_98`, the TB penalty `i_97`; S12 `i_103`                         | TEL `d_131`; S10's PHPP line (`g_81`, `i_81`); S18's costs of thermal bridges and air leakage; the Sankey. (Also TED, `d_128`, `g_80`: their Static path only)                  |
| S12 `i_101`, `i_102`, and their rates `h_101`, `h_102`                 | `i_104`; S12's `l_101`, `l_102`; S18's costs of the air- and ground-facing envelope. **They do not read S11's rows**: S12 computes them from its own U (`g_101`, `g_102`) × HDD |
| S12 `i_104`                                                            | `l_101`–`l_103`; `spaceHeating.annualDemand` → **S04's PER factor `l_35`** → primary energy `d_35` (a PH standard only). (Also `d_135`: its Static path only)                   |
| S13 `m_121`, and beside it the gross `d_121` and the recovered `h_121` | S10's PHPP line; S18's cost of ventilation; the Sankey. `d_121` and `h_121` are read by `m_121` alone (m = d − h)                                                               |
| S14 TEL `d_131` → TELI `h_131` → the TELI ÷ TEDI ratio `m_131`         | S18: the TELI axis (`h_131`), and the TELI cost = the TEDI cost × `m_131`; the Sankey (`d_131`)                                                                                 |
| S09 `i_64`–`i_69`, `i_70`, `i_71`; S10 `i_73`–`i_78` and after, `i_79` | Their % columns, `j_79`, `e_80`; the Sankey                                                                                                                                     |
| S10 `e_80`                                                             | `i_82`; S10's PHPP line `e_81`, `g_81`, `i_81`. (Also `g_80`, `i_80`: their Static path only)                                                                                   |
| S10 `i_82`                                                             | The Sankey alone                                                                                                                                                                |
| The per-type sums (`transmissionLoss.roof.heatLoss` …, no cell)        | Nothing: no node and no code reads them. BASESIMP writes rows 94 and 95 in F280 Mode, which runs under Static only; S19 and S21 read none of these cells                        |

**What the first list (from the graph alone) had not found:**

- **S18's parallel coordinates** read the cells directly, outside the graph (`pcFinancials.js`, `pcConfig.js`):
  `i_97`, `i_101`, `i_102`, `i_103`, `i_88`–`i_93`, `m_121`, `m_131`, `h_131`. Each axis's cost is its loss × the
  fuel's rate, and the TELI cost is the TEDI cost × `m_131`. Today under Monthly and Hourly that ratio sets Static's
  TELI over the engine's TEDI (case 03, Monthly: 22.5); after T2 both are the engine's.
- **S10's PHPP line (row 81)** is computed under every engine from the rows (`e_80` over `i_97` + `i_98` + `i_103` +
  `m_121`, PHPP's annual formula). After T2 it is that formula on the engine's losses and gains.
- **S12's `i_101`, `i_102`** are not sums of S11's rows, so T2 wires them itself (the air rows' and the ground rows'
  shares of the engine's losses), with `h_101`, `h_102`; and **S13's `d_121`, `h_121`** move with `m_121`, or the
  row no longer adds.
- `Cooling.js` `getFreeCoolingLimit` reads `i_71` and `ModelOperations.compareTargetToReference` reads an id
  `energy.teli` that no node has: neither is called from anywhere. Left alone.

**Two things for Andy, by name:**

- **`l_35`** takes S12's envelope loss `i_104` as the heating demand, under every engine, as V3 did (case 03: V3
  1.48; fed S13's `d_114` it would read 1.25; the node's own variable is named `d114`). PHPP's PER sheet, read
  2026-12-17 from Andy's copy (9.6a; licensed, not in this repo), multiplies each end use's FINAL energy by its
  factor: for a heat pump, the electricity it draws for heating, which is O5's `d_114`, never the envelope's loss.
  Its electricity factors are also per climate station (household, hot water, heating, cooling, dehumidification),
  where the node holds one set for the country (1.5, 1.2, 1.15). T2 as designed leaves the wiring, so `l_35`
  moves with `i_104` under Monthly and Hourly on a PH model (case 03, Monthly: 1.57 today). Feeding it `d_114`, and the
  factors by station, would move Static too, and are not to be built: PER is a convenience field (Andy's
  ruling, §2).
- `EnergyNodes.js` says of `m_128`: "S14's loss rows (TEL) stay the degree-day figures; TED is no longer TEL less
  i_80 under this method" (O4-140 tranche D, 2026-12-11). The ruling of §2 replaces that; T2 rewrites the comment.

**A gain with no row (found reading the engine).** The Monthly engine's gains are the internal gains, the sun
through the glass, **and the sun on the opaque envelope less its radiation to the sky** (`CoolingISO52016.monthGains`:
α × R_se × U × A × the irradiation, less the sky term). S09 and S10 hold no row for that last one, so with the rows
alone `e_80` would fall short of the engine's gains by it. Measured on the Monthly engine, Target (kWh/yr, all 12
months counted on each):

| Case | The engine's gains | Internal | Through the glass | Opaque sun less sky | Months it is below zero |
| ---- | -----------------: | -------: | ----------------: | ------------------: | ----------------------: |
| 02   |             29,094 |   13,199 |            15,159 |                 736 |                       5 |
| 03   |             31,753 |    5,565 |            26,162 |                  26 |                       5 |
| 05   |            490,875 |  373,277 |           111,140 |               6,458 |                       3 |
| 13   |            400,852 |  342,155 |            57,418 |               1,279 |                       5 |

Small (0.1 to 2.5 % of the gains), and below zero in the winter months, where the sky takes more than the sun
gives. Proposed: one new calculated row in S10 for it, under Monthly only, summed into `e_80`, and one Sankey link
(a gain where it is above zero, a loss where below, the cooling table's sign rule). Under Hourly it reads 0: the
hourly year's gains are the internal gains and the sun through the glass, and it carries the opaque sun and the sky
inside its losses. Netting it into the opaque loss rows instead does not balance (the utilisation applies to gains).

## 5. Tranches

| #   | Tranche                                                                                                                                                                    | Checks                                                                                                                                                                                                                                                         | Done |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T0  | This workplan and the measurement                                                                                                                                          | —                                                                                                                                                                                                                                                              | ✅   |
| T1  | **The link table** (W2): `SankeyLinks.js`; both Sankeys built from it, by graph id; the emissions view's links in it too. No value moves.                                  | New `sankey-links.cjs`: on the 14 cases, three engines, both models, heating, cooling and emissions views, every node and link equals `main`'s, name for name and value for value.                                                                             | ✅   |
| T2  | **The heating rows follow the engine** (§2, §4): Monthly's rows the engine's own, Hourly's the Monthly rows scaled to the hourly year; `i_82`; Static's missing gain link. | First §4.2 to Andy. Then: the heating Sankey closes on all 84 runs; Static's cells unmoved; `parity.cjs` ALL MATCH; the cells that differ from `main` are §4's and §4.2's, no other; the bill ratios before and after; `sankey-links` re-recorded, saying why. | ✅   |
| T3  | **Records**: this plan's results, schema.md, a note to the desktop that the table is in.                                                                                   | Then "❓ Merge" to Andy.                                                                                                                                                                                                                                       | ✅   |

### T1, as built (2026-12-17)

- **The record first**: `test/witness/sankey-links.cjs --record` on the untouched builders (`main` `e8cdb4c`'s
  code): 14 cases × Target and Reference × Static, Monthly, Hourly, three views each (heating, cooling, heating with
  Show Emissions), and a made-up model on case 02 that no case study reaches (fuel heating and hot water, a second
  door, a sixth window, a fourth above-grade row, a third below-grade row) → `test/witness/sankey-links/baseline.json`.
- **Then the table**: `SankeyLinks.TABLE` (plain data) and `build(which, { read, rows, prefix, emissions })`.
  `Section16.js` lost its template, `linkIdToTeuiField`, the opening and opaque node code and `updateEmissionsFlows`
  (about 400 lines); `Section16C.js` is now the one call. Values come from `getValueForModel` on the model on
  screen, by graph id, no longer from legacy cells.
- **Checks**: `sankey-links.cjs` ALL MATCH on the rewired page: 258 views (14 cases × 6 runs × 3 views, and the
  made-up model's 6), node for node and link for link, 0 page errors. The cooling Sankey's sign rules (a ground row
  or the TB penalty as a gain or a removal, free cooling), which no case study and no input reaches today, were
  checked once against `main`'s own `Section16C.js` loaded beside the table, both reading the same forced values
  (removals, gains, zeros, text and nothing; Target and Reference): no difference. Drawn in the page: heating,
  emissions, cooling, the Reference and three refreshes in a row, 0 errors. `parity.cjs` ALL MATCH (16 cases, 2146 / 2146 each); `version.cjs` ALL PASS.
- **Found on the way, left as they are**: the cooling Sankey read `c_124`, a cell with no node (always 0 beside
  `h_124`); the table reads `h_124` alone. An emissions branch for a diagram without its TED node could never run
  and is gone. With Show Emissions on, the emissions links are in grams beside kWh, so on an electric building the
  Scope 2 link dwarfs the energy links (case 02: 876 kg drawn as 876,080 against a TED of about 16,500): `main`
  does the same; not T1's to change, raised with Andy.

### T2, as built (2026-12-17)

- **The engine gives its year row by row.** `CoolingISO52016.heatingMonths` keeps each month's Q_H,ht and Q_H,gn
  term by term (each element's own conduction, the thermal bridges' % on all of it, the ventilation after and
  before recovery, the leakage; the internal gains, the sun through each glazing row, the sun on each opaque face,
  the sky), and `heatingRows` sums them over the months counted. `heatingYear` counts the months that heat (§5's
  last part: until 2026-12-18, every month with a need above zero), the months its `losses` and `gains` count, so
  the rows sum to them. The internal gains are split by S09's kinds
  (`internalKindsMonths`, CoolingNodes.js: the occupants' sensible share, the lighting by its season), and the
  split is checked against the internal gains before it is returned.
- **Monthly**: the rows are those figures. **Hourly**: the hourly year gives totals, not rows, so the monthly
  balance of the same building gives the split, **over the months the hourly year needs heat** (its own season:
  5 months on case 03, where Monthly counts 12), and each group is scaled to the hourly total: the losses to the
  hourly losses, the internal gains to the hourly internal gains, the sun through the glass to the hourly sun
  (`hourlyRows`). V9's ruling 3 for cooling, with the months the hourly year's own: a refinement made while
  building, since a building whose monthly year needs no heat and whose hourly year does would otherwise have had
  no rows to scale and been refused. Where a group's split is 0 and the hourly total is not, the rows read
  Unavailable, the cause named in the console. **Static**: every row keeps its formula.
- **One node carries them to the rows**: `heating.rows` (null under Static; the rows; or `{ unavailable }`), read
  through `window.TEUI.HeatingRows`. It accepts an Unavailable year and never returns the text itself: the engine
  makes a node Unavailable when any input is, and a Static row must not go Unavailable because a year it does not
  read cannot run.
- **The cells** (each node takes the engine's figure first, else its Static formula): S11 `i_85`–`i_95` and the
  rows after them, `i_97`; S12 `h_101`, `i_101`, `h_102`, `i_102`, `i_103`; S13 `d_121` (`h_121` and `m_121`
  follow by the same efficiency the engine takes); S09 `i_64`–`i_69`, `i_71`; S10 `i_73`–`i_78` and after. Their
  sums (`i_98`, `i_104`, `i_107`, `i_70`, `i_79`, `e_80`, TEL `d_131`, TELI `h_131`, `m_131`), S10's PHPP line and
  `i_82` follow through the graph, unchanged.
- **S10's new row G.6** (`i_82b`, `radiantGains.opaque.heatingGain`): the sun on the opaque envelope less the
  sky, the Monthly engine's; in `e_80`; 0 and greyed under Static (never in the degree-day method, on purpose) and
  under Hourly (inside the hourly losses). Its tooltip says so.
- **The Sankey table**: Static's missing link was the hot water system's losses to the room (S09 `i_69`, in `i_71`
  and so in `e_80`, never drawn): `DHWLossGains`, exact on every case. G.6 is drawn as a gain where above zero and
  as a loss where below (`OpaqueSunGains`, `BuildingToOpaqueSky`); their nodes are `optional`, in the diagram only
  where a drawn link names them.
- `EnergyNodes.js`'s comment that TEL stays the degree-day figure under ISO is rewritten; `l_35` is untouched.

**T2's checks** (14 case studies × Target and Reference × Static, Monthly, Hourly = 84 runs; WebKit):

- **`node test/witness/heating-rows.cjs`** (new): `ALL PASS: 84 runs`. On each: the loss rows (`i_98` + `i_97` +
  `i_103` + `m_121`) are the engine's losses; `e_80` is the engine's gains and S09 + S10 + G.6 are `e_80`; `i_82`
  is the gains less the usable, never below zero; S12's two rows are S11's; `i_104` is TEL; S09's kinds are
  `i_71`; `d_121` less `h_121` is `m_121`; **the heating Sankey's in equals its out, a gap of 0.0 % on every run**
  (§3 measured −1 % to +105 %); no cell reads a non-number. No hourly year carried its utilisation.
- **Every cell against `main`** (`e8cdb4c`, every graph node's value, each run): under **Static no cell differs**.
  Under Monthly and Hourly 170 ids differ, the same 170: S09's gains and their %, S10's rows, their %, `e_80`,
  `i_82` and the PHPP line, S11's rows, their % and sums, S12's five cells and their %, S13's `d_121`, `h_121`,
  `m_121`, TEL, TELI and its ratio to TEDI, and `l_35` with the three cells it gives, on the PH models only (cases
  03 and 12; case 03 Target, Monthly: 1.57 → 1.64, §4.2). `spaceHeating.primaryFuelConsumption` moves with `i_104`
  too; nothing reads it. **No TED, TEDI, TEUI, cooling or emissions cell moves**, so each case's model ÷ bills is
  what it was.
- Figures, Target (kWh): case 02 Monthly TEL 19,473 → 23,471, gains 11,437 → 29,094, G.6 736; Hourly TEL 20,622,
  gains 18,036. Case 03 Monthly TEL 8,122 → 9,446, gains 7,470 → 31,753, G.6 26. Case 05 Monthly TEL 247,188 →
  337,542, G.6 6,458. Case 13 Hourly TEL 402,078 → 522,139.
- `node test/witness/parity.cjs`: `ALL MATCH` (V3's answers are Static's). `csv-round-trip`, `engine-menu`,
  `version`, `cooling-readers`: `ALL PASS`; `display-format`: no change by a round trip, no errors.
- **`sankey-links` re-recorded**, as the plan said it would be: under every engine the heating view gains one node
  and one link (the hot water system's losses); under Monthly and Hourly its links carry the engine's rows, and
  Monthly's G.6 is drawn. Before recording, the old record was run against the new code: no cooling view and no
  emissions link differed, and under Static the heating view differed by that node and link alone.

**After the merge** (#323 → `main` `b9ccd21`, 2026-12-17, live; Andy's smoke of the live page: _"everything
balances now in heating and cooling, across all engines"_): the private ASHRAE 140 case set and the F280
verification agent's 45 cases were run on `main` against their runs at the tag `objective-5.000`. 140: Static 0
figures differ; Monthly and Hourly every result identical, the only figures that differ being the heating rows the
harness reads from the page under Monthly. F280: 35,128 values, 0 differ. `main` then became 5.001 (O5-VERSION §5).

### The months that do not heat are left out (2026-12-18)

Found while the Monthly engine was ported to ABCD. `heatingYear` counted each month with a need **above zero**, and
said summer carries none of the losses or gains. But the utilisation's formula never quite reaches its limit: a July
whose gains are many times its losses keeps a need of about 1e-8 kWh, so its whole losses and gains were counted. In
a heavy building (the formula's `a` past about 9; the cases' largest is 9.5) the leftover is smaller than the rounding
of its own terms, and rounding decided whether a month counted.

**Ruled** (Andy 2026-12-18: _"yes, leave those summer months out, as its own PR"_): a month counts where its need is
above **a thousandth of its losses** (`heats`, `CoolingISO52016.js`). TED stays the sum of every month's need.

- **Not moved, in all 54 recorded runs** (`test/witness/o5-answers`): TEUI, TED, TEDI, the cooling year, the
  emissions, the peak loads, and every figure on the page under Static and Hourly. Under those two only the Monthly
  year's own totals, which the graph computes beside them, read differently.
- **Moved, under Monthly**: S10's utilisation `g_80`, gains `e_80` and usable gains `i_80`; the heating rows of S09 to
  S13 and their percentages; the heating Sankey; **TEL and TELI**, which are the same loss rows' sum; and on the two
  Passive House cases `l_35` (PHPP's PER factor, which weighs by TEL) with the primary energy and PERI it multiplies.
  Cases 07 and 11 have no such month and do not move.

| Case (Target, Monthly) | `g_80` before | after | TELI before | after |
| ---------------------- | ------------- | ----- | ----------- | ----- |
| 01                     | 0.486         | 0.656 | 80.9        | 77.7  |
| 02                     | 0.631         | 0.720 | 79.9        | 75.6  |
| 03                     | 0.317         | 0.565 | 62.4        | 49.0  |
| 04                     | 0.639         | 0.846 | 59.1        | 51.1  |
| 05                     | 0.634         | 0.851 | 57.0        | 50.4  |
| 06                     | 0.566         | 0.661 | 50.6        | 42.9  |
| 08                     | 0.606         | 0.855 | 63.7        | 50.3  |
| 09                     | 0.456         | 0.517 | 143.3       | 142.1 |
| 10                     | 0.530         | 0.750 | 67.1        | 60.8  |
| 12                     | 0.454         | 0.644 | 63.9        | 58.3  |
| 13                     | 0.760         | 0.866 | 117.8       | 113.6 |
| 14                     | 0.632         | 0.712 | 71.6        | 65.7  |

PERI (Actual): case 03 from 92.4 to 86.5, case 12 from 89.2 to 87.2.

**No version number and no new pin** (Andy 2026-12-18: _"We need to stop version bumping while the 140 work is
ongoing"_). The page still reads 5.001, the tags `objective-5.001` and `o5-port-2026-12-18` stay where they are, and
ABCD's port keeps the old count until its next pin.

## 6. Later, not this arc

- **The cooling Sankey's removal ribbons never draw** (asked by Andy 2026-12-17). Its table has, from the workbook's
  BALANCE tab, a ground row (B.9, B.10) and the TB penalty as a gain where their `k` is over 0 and a removal where
  under, and free cooling. Under every engine today each cooling row is its share of the cooling NEED
  (`CoolingISO52016.attribute`, positive inflows only), so a ground row that takes heat reads 0, never a negative,
  and no removal is drawn; free cooling draws once a model states a Summer Boost (`l_119`; every case study states
  none). The diagram balances regardless (in = the need = out, all 84 runs). Drawing the gross gains in and the
  ground's, the venting's and the utilisation's removals out would be the cooling twin of T2: a change to the
  cooling rows, its own ruling. The heating diagram is not affected: its B.12 TB Penalty is an ordinary loss link.

## Revision history

| Date       | Change                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| 2026-12-17 | T0: the measurement, the design, question                                                               |
| 2026-12-17 | The ruling (the rows follow the engine); T1 built: the link table and its witness; §4.2                 |
| 2026-12-17 | §4.2 confirmed in the code: S18's costs, the PHPP line, S12's and S13's own cells; the gain with no row |
| 2026-12-17 | Andy's four answers (§2); T2 built: the rows follow the engine, G.6, the hot water link; its checks     |
| 2026-12-18 | §5: the months that do not heat are left out of the Monthly heating year                                |
