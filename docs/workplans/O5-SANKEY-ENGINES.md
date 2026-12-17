# O5-SANKEY — the Sankey draws the engine's own balance, from one table of links

> **Workplan + cold-start handoff.** Read section 0 first. Two things in one arc (Andy 2026-12-17: _"yes, pls start
> the Sankey arc with W2"_): under the Monthly and Hourly engines S16's heating Sankey closes on the engine's own
> balance, and the Sankeys' links become one table keyed by graph id (ABCD-O5 §6 W2), which `Section16.js` reads and
> ABCD's port later reads too. **One branch, one PR, built as the tranches of §5.**

---

## 0. Cold-start handoff (read this first)

### Status as of 2026-12-17 (session 1: T0, the measurement and this plan; nothing built)

- **Branch**: `O5-SANKEY-engines`, from `main` `e8cdb4c` (V9, #322, merged and live).
- **Done**: the measurement of §3 on the 14 case studies, three engines, both models. No code changed.
- **Open with Andy before T2** (§4): where the scaling lives. Andy 2026-12-17: _"I need to better understand this
  after the handoff so we can chat after clear."_ **So the next session opens with that conversation**, from the
  worked case of §4.1, before any code. T1 (the link table, no value moves) may follow it without the answer.
- **Next**: T1.
- O5-V9-COOLING.md's §0 still says its PR waits on Andy's word: it merged on 2026-12-17 (`e8cdb4c`).

### What it is, and is not

- **Is**: the heating Sankey under Monthly and Hourly, and the unusable gains S10 shows there (`i_82`); the link
  table. Target and Reference each on their own engine.
- **Is not** a change to TED, TEDI, TEUI or any engine: Static's Sankey stays as it is, but for one missing link
  (§3). The cooling Sankey already closes under every engine (§3).

## 1. What the page does today

`Section16.js` `buildSankeyDataFromStateManager` fills a fixed template (33 nodes, 32 links by node index) from
legacy cells through the StateManager (`linkIdToTeuiField`), then adds a node per extra opening and opaque row.
`Section16C.js` builds the cooling Sankey the same way from the `k_` columns. Neither names an engine.

Under Monthly and Hourly only TED (`d_127`), the utilisation (`g_80`) and the usable gains (`i_80`) are the engine's
(`heating.iso52016`, `heating.hourly`). The loss rows (`i_85`–`i_103`, `m_121`, summed as TEL `d_131`) and the gain
rows (`i_64`, `i_70`, `i_73`–`i_78`, summed in `e_80`) stay Static's degree-day figures over the whole heating
year, while the engine counts losses and gains over the months that need heat, on the station's own sun. So the
diagram does not close, and `i_82` = `e_80` − `i_80` sets the rows' gains against the engine's usable gains.

## 2. Rulings

Andy, 2026-12-17 (recorded in O5-V9-COOLING.md §7): _"Yes, Sankey arc as its own branch after V9"_, to the proposal
that under an ISO engine the heating rows are scaled to the engine's own losses and gains, and the unusable gains
are the engine's gains less its usable gains. And 2026-12-17: _"yes, pls start the Sankey arc with W2"_.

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

## 4. Design, and the question it leaves

**The link table** (W2): `src/core/SankeyLinks.js`, data and no drawing. Per diagram (heating, cooling): its nodes by
key (name, colour), and its links, each with an id, its two node keys, the GRAPH ID its value is read from, the
group it scales with (`loss`, `gain`, or none) and the condition it is drawn under (fuel heating, fuel hot water,
the sign of a ground row). The rows that repeat (openings, opaque assemblies) are one rule each, instanced by
`Openings.js`, as the page does now. `Section16.js` and `Section16C.js` keep the drawing and read the table through
the graph (`ComputationIntegration.getValueForModel`), no longer through legacy cells.

**The engine's balance**: under Monthly and Hourly the engine gives `losses`, `gains`, `usable` and `ted`, with
`ted` = `losses` − `usable`. Every `loss` link is its row × (engine losses ÷ the loss rows' sum) and every `gain`
link its row × (engine gains ÷ the gain rows' sum); unusable gains = `gains` − `usable`. Then in = gains + TED and
out = losses + unusable, equal by construction. Static is unscaled.

### 4.1 The worked case for the conversation: case 03, Target (kWh/yr, from §3's run)

|                                                              |              Static |      Monthly |           Hourly |
| ------------------------------------------------------------ | ------------------: | -----------: | ---------------: |
| Loss rows on the page: TEL `d_131` + ventilation `m_121`     | 8,122 + 897 = 9,019 |     the same |         the same |
| Gain rows on the page: `e_80` (S16 draws 7,230 of it)        |               7,470 |     the same |         the same |
| The engine's losses                                          |                   — |       10,419 | 7,584 (5 months) |
| The engine's gains                                           |                   — |       31,753 |           11,814 |
| Utilisation `g_80`, usable gains `i_80`                      |         0.90, 6,732 | 0.32, 10,059 |      0.60, 7,090 |
| TED `d_127` = losses − usable                                |               2,288 |          361 |              494 |
| Unusable gains `i_82` as the page shows it (`e_80` − `i_80`) |                 738 |       −2,589 |              380 |
| Unusable gains on the engine's balance (gains − usable)      |                   — |       21,695 |            4,724 |

- Under Static the three lines agree: 9,019 − 6,732 = 2,288. Under Monthly and Hourly TED is the engine's, and the
  rows beside it are still Static's, so 9,019 − 10,059 is not 361.
- Why the engine's figures differ from the rows': it counts losses and gains only over the months that need heat,
  and its gains are the station's whole sun through the glass (with a low utilisation), where S10's rows hold
  the gain factors' share of it over the heating season.
- **A** on this case, Hourly: the Sankey draws each loss link × 0.84 (7,584 ÷ 9,019) and each gain link × 1.58
  (11,814 ÷ 7,470), unusable 4,724; in = 11,814 + 494, out = 7,584 + 4,724, equal. On the page only `i_82` moves,
  380 → 4,724. TEL stays 8,122.
- **B** on this case, Hourly: the same factors written into the rows' cells. S11's loss column × 0.84, so TEL reads
  about 6,830 and TELI falls 16 % with the envelope unchanged; S10's gain column × 1.58.
- To settle in the conversation as well: whether `i_82` should move at all under A (it is the one page cell A
  changes), and what the diagram says on its face under Monthly and Hourly.

**❓ Open (Andy): where the scaling lives.**

- **A, in the Sankey alone** (recommended): the table scales the links; S10's and S11's row cells, TEL (`d_131`)
  and TELI (`h_131`) stay as they are. The diagram says on its face that under Monthly or Hourly it draws the
  engine's balance. Only `i_82` changes on the page (the engine's gains less its usable gains, never negative).
- **B, in the rows' cells**, as V9's ruling 3 did for cooling: every heating row column moves under Monthly and
  Hourly, and with them TEL and TELI on S14 (case 03, Hourly: the rows × 0.84), though the envelope is the same.

## 5. Tranches

| #   | Tranche                                                                                                                                                                       | Checks                                                                                                                                                                             | Done |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T0  | This workplan and the measurement                                                                                                                                             | —                                                                                                                                                                                  | ✅   |
| T1  | **The link table** (W2): `SankeyLinks.js`; both Sankeys built from it, by graph id; the emissions view's links in it too. No value moves.                                     | New `sankey-links.cjs`: on the 14 cases, three engines, both models, heating, cooling and emissions views, every node and link equals `main`'s, name for name and value for value. |      |
| T2  | **The engine's balance** in the table (after the ruling of §4): the scale groups, unusable gains, `i_82` under an ISO engine, Static's missing gain link, the diagram's note. | The heating Sankey closes on all 84 runs; Static's links unmoved but the new one; `parity.cjs` ALL MATCH; under A, no field but `i_82` differs from `main` on any case.            |      |
| T3  | **Records**: this plan's results, schema.md, CLAUDE.md's S16 line, a note to the desktop that the table is in.                                                                | Then "❓ Merge" to Andy.                                                                                                                                                           |      |

## Revision history

| Date       | Change                                    |
| ---------- | ----------------------------------------- |
| 2026-12-17 | T0: the measurement, the design, question |
