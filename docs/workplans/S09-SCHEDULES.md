# S09-SCHEDULES — OBJECTIVE's internal gains on the NBC's and NECB's schedules, without losing the bills

> **Workplan for O4-140 Q26** (ruled yes by Andy, 2026-12-11): S09 moves to the schedules of the NBC and the NECB,
> the law of the land, as the anchor for internal gains. Read [`O4-140.md`](O4-140.md) §0, "Q26: S09 today against
> the codes' bases" and "For Kieran: anchors", first. Questions for Andy are in §7, marked ❓.

---

## 0. Cold-start handoff (read this first)

> 📌 **Pinned (Andy, 2026-12-11): S02's Space Type dropdown (`e_12`).** S02 already offers a space type under the
> major occupancy (ASHRAE 62.1's list, filtered by occupancy). It could choose the NECB 2020 building type and
> schedule more finely than the occupancy does: under A-Assembly (A2: a community centre, a church, a convention
> centre), a gym or arena would take Schedule B, a church I, a theatre C at 1 W/m² rather than the convention
> centre's 2.5. Today S09 reads the occupancy alone (`NECB_BY_OCCUPANCY`). Not built; to be planned.

### Status as of 2026-12-11 (session 11: case 13's occupants back to 138; care designs to January 1 %)

**Andy, 2026-12-11:** _"windows and occupants are merely coincidental. The Occupants number came from the Architect.
There are staff, occupants and some suites are larger so keep occupant numbers as they were (138) but NECB gains
relate to suites which is why I supplied the number."_ Case 13 states 138 occupants (the architect's) and 75
dwelling units (Andy's count from the plans), in Target and Reference. As loaded: Target TEUI 188.5, Reference 215.2
(session 10's 160.5 / 186.5 came from 75 occupants, now undone).

**Reference and Target stay independent (Andy):** _"the Reference and Target models MUST always allow for
independence. Some cases will model different scenarios between target and reference, so we do not wish to
automatically or reflexively match Target and Reference values. It really depends on the type of scenario."_ That
case 13's occupancy is the same in both is the case's own scenario, not a rule. Nothing in O4 copies one model's
occupancy into the other.

**Care designs peak heating to January 1 %** (Andy: _"Care should design peak heating to 1%, check the excel we have
(3046) I believe that's what it originally did"_). It did: v3.046 REPORT!D23 =
`IF(ISNUMBER(SEARCH("Care", D12)), CANADA col. 4 [January 1 %], CANADA col. 3 [January 2.5 %])`, and REFERENCE!D23 =
REPORT!D23. O4's S03 `d_23` (`climate.temperature.coldest`, ClimateNodes.js) tested `occupancy === "Care"`, which
no option is, so care took 2.5 %. It now tests `includes("Care")`, as SEARCH does: B2-Care and Treatment and
B3-Detention Care & Treatment take January 1 % (Montréal −26 °C against −23 °C). Each model reads its own major
occupancy (Target B2 with a C Reference: −26 / −23 °C on the page). `d_23` feeds S15's peak heating, S21 / F280's
design loss and heat-loss rates, the volume metrics and S11's transmission at design (EnergyNodes, F280ComplianceNodes,
VolumeMetricsNodes, TransmissionLossNodes). No case study is care: parity ALL MATCH, nothing moves.

**What the codes say** (an agent's reading, 2026-12-11): NBC 2025 Div. B 1.1.3.1.(3) and OBC 1.1.3.1.(2) take the
January 2.5 % value for every occupancy, and allow the 1 % value as above the minimum ("In special cases, when the
control of inside temperature is more critical, the 1% value may be used", NBC Appendix C, OBC SB-1). The NECB
sizes by good engineering practice (5.2.1.1). The 1 % rule for care is CSA Z317.2:24 clause 6.1.3 (health care
facilities of Classes A-1, A-2, B-1, B-2 and C-1: hospitals, complex continuing care, long-term care homes, as read
through a chapter presentation; the codes cite Z317.2-15 as good practice at 6.2.1.1), and owners' guides (Alberta's
Blue Book, 3.2.1.4). So O4's 1 % is practice per Z317.2, not a code minimum. OBC 6.2.1.1A.(1) asks 22 °C indoors at
the outside design temperature for B2, B3 and C alike.

### Status as of 2026-12-11 (session 10: case 13's 75 suites; S11's quantity takes any whole number)

**Andy, 2026-12-11:** _"Le Christin has 75 suites, I just counted form the plans. Reference and Target occupancy
values must match."_ (Session 11 restored the 138 occupants.) With one occupant per suite (T4.3), case 13 now states 75 dwelling units and 75 occupants in
Target and Reference (it said 138 occupants, and #206 had made the units 138 to match). Every case file's occupancy
fields (major occupancy, space type, occupants, hours, dwelling units, bedrooms, activity) are the same in Target and
Reference. As loaded: Target TEUI 188.5 → 160.5, Reference 215.2 → 186.5, all of it the occupants' (DHW 232 → 126
MWh, ventilation heating 140 → 76 MWh, occupant gains 94 → 51 MWh, the envelope's heating need 240 → 262 MWh).

**S11's quantity** (`dq_`, identical openings) is a whole-number input, no longer a dropdown of 1–50: the import
refused a file's 63 (case 13, row 89) as "not an option" with only a console warning and kept 1 in the Target. A
typed value that is not a whole number of at least 1 is refused, the field named, the stored quantity kept.

**Fewer internal gains against more solar (Andy, 2026-12-11):** _"So falling gains in this respect, would be offset by
increased GAINS from solar we were concerned about right? Resulting in more of a wash?"_ For heating, in principle:
case 13's internal gains fell 54 MWh and its envelope heating need rose 22 MWh, a gap more usable solar would fill.
Not for TEUI: S09's plug, lighting and equipment are metered (`d_135`), and DHW and ventilation scale with the
occupants. To be measured on the bill-validated cases _"once we get to S10/S11 refinements expected per ASHRAE 140
approach (hourly)"_ (Andy): internal gains toward the code's figure (row 72) and solar toward 140's, TEDI held to
the bills.

**Corrected (Andy):** _"Part 3 residential is NOT critical but it is 22ºC"_: S03's comments say so (`ClimateNodes.js`);
nothing computed changes. Peak heating (S03 `d_23`, the coldest day) takes the January 2.5 % design temperature for
every occupancy: the 1 % branch for care tests `occupancy === "Care"`, which no O4 occupancy is ("B2-Care and
Treatment", "B3-…"), so it never runs (fixed in session 11).

### Status as of 2026-12-11 (session 9: T4.1 and T4.3 answered; case 13 re-stated under the NECB)

**Andy, 2026-12-11:** T4.1 _"stacked (Port Credit)"_: case 10's two units are stacked, as O4 reads two or more;
nothing to build. T4.3: _"a 7-storey apartment tower of SROs (Single Room Occupancy) so halfway house, 1 occupant
per suite, definitely not Part 9, that's in error. Use NECB. C-type occupancy/residential."_ Case 13 has no utility
bills (the only case without them).

**Case 13 re-stated** (`13-murb-necb-montreal.csv`, renamed from `13-murb-nbc-montreal.csv`; the Load Sample entry
and `parity.cjs`'s O4-only list follow): Reference Standard NECB T1 (Z6) in Target and Reference (Montréal is NECB
climate zone 6); Dwelling Units 138 (one occupant per suite, 138 occupants); the Reference takes NECB T1 (Z6)'s
values as S02's Set Values gives them (typology Pt.3 Steel, every RSI and U-value, DHW, heating and HRV
efficiencies, air leakage, NRC 40 %). The Target's design values are unchanged. 44 fields in all, edited in the
file itself: a re-save from the page would add the OBC Matrix rows and drop the 63 identical openings of S11 row 89
(its quantity offers 1–50; ❓ below).

As loaded: S03's heating set-point 20 → 22 °C (Part 3 residential: 22 °C, though not a critical occupancy, Andy), Target TEUI 186.7 → 188.5,
Reference 200.1 → 215.2; row 72 reads "NECB: Multi-unit residential (G)", S09 274 % of the code's figure; the
hourly path follows Schedule G again. parity ALL MATCH.

### Status as of 2026-12-11 (session 8: T4.2 and T4.4 ruled yes; a Part 9 house on the NBC's day)

**Andy, 2026-12-11:** T4.2 yes (the Passive House houses stay on the NECB until the files carry what defines Part
9), T4.4 yes. T4.1 and T4.3 wait on the buildings' form and count: case 10 is in Mississauga (Port Credit), ON; case
13 in Montréal, QC.

**Built (T4.4):** a Part 9 house (S03's test; F280 Mode Off; Schedule "NECB by occupancy") follows NBC 2025 Table
9.36.6.4's day on the hourly path: schedules `NBC-house` (Dwelling Units 1 or blank) and `NBC-unit` (2 or more),
the same day for occupants, lighting and receptacles, every day of the year (9.36.6.4.(4)). The lighting keeps its
season: each day's total is G's, from G's lit hours in the dark at the latitude (Andy: _"Winter lighting use is
higher than Summer by virtue of our latitude"_), shared over the day by the NBC's hours. So the months and the
heating-season share are G's, and no page value moves. A Part 9 house whose Dwelling Units is not a whole number
has its lighting refused (Unavailable), not guessed. `hourly-balance.cjs` check 8.

Measured (hourly, venting off, main against the branch): 02 +0.5 % (4,648 → 4,671 kWh; bill ratio 0.719 → 0.720),
10 +0.8 % (4,972 → 5,013), 13 +0.1 %; every other case unchanged to the digit; on the hourly path with venting and on
today's path, the bill ratios are unchanged. parity ALL MATCH.

### Status as of 2026-12-11 (session 7: tranche 4, the NBC's per dwelling for a Part 9 house)

**Andy, 2026-12-11:** _"yes A2 is an assembly occupancy like a community centre or church or convention centre"_:
A-Assembly stays read as the NECB's convention centre (Schedule C, 2.5 W/m²).

**Built (display only):** row 72 now shows the governing code's figure ("Code Basis (compare)"). A Part 9 house, by
the test S03's set-point already uses (residential, under the NBC's tiers or OBC SB-12; `part9House`), takes NBC 2025
Table 9.36.6.4 per dwelling unit (`m_63`; blank is 1, as `OccupancyNodes.js` reads it): one unit, a house without a
secondary suite (767 W average, 6,722 kWh a year); two or more, each an apartment-like dwelling unit (468 W, 4,097
kWh). The table's day covers occupants, lighting and appliances together, so `m_72` compares S09's `h_70` plus the
occupants' sensible heat with it. The 3.58 W/m² of common space (9.36.6.4.(4)(b)) is left out: S09 states no such
area. Every other building keeps the NECB 2020 figure (tranche 3). A dwelling count that is not a whole number of at
least 1 is refused, not guessed.

| Case                    | Read as                                            | The code's figure, kWh/m² | S09 ÷ the code |
| ----------------------- | -------------------------------------------------- | ------------------------: | -------------: |
| 02 Residence (SB-12)    | NBC 9.36: house                                    |                      22.9 |          190 % |
| 10 Duplex (SB-12)       | NBC 9.36: 2 dwelling units                         |                      17.4 |          253 % |
| 13 MURB (Montréal, NBC) | NBC 9.36: house (its file says 1 unit, "Detached") |                       1.5 |        4,745 % |
| 03, 12 (Passive House)  | NECB: Multi-unit residential (G)                   |                      22.4 |   129 %, 186 % |
| The rest                | as tranche 3                                       |                 unchanged |      unchanged |

Case 13's file states 1 dwelling unit (`occupancy.dwellingUnits`) and an AIM-2 house type of "Detached" for a 4,374
m² MURB under NBC T1, so the row reads one house. The row shows what the file says; the file needs the building's own
count (❓ T4.3). The same Part 9 test gives case 13 S03's Part 9 set-point (20 °C), as before this tranche.

parity ALL MATCH (no fixture change); `hourly-balance.cjs` ALL PASS.

### Status as of 2026-12-11 (session 6: tranche 3, the code's figure beside S09's own)

**Built (display only; nothing reads it):** S09 row 72, G.3 "NECB 2020 Basis (compare)" (G.2.1 since 2026-12-17, its "Read as" G.2.2: G.3 and G.3.1 are S10's). `d_72` the peak receptacle
load of the building type the occupancy is read as (NECB 2020 Table A-8.4.3.2.(2)-A); `g_72` that type and its
schedule; `h_72` the code's year for this building: the receptacle load on the schedule's receptacle hours, plus S09's
lighting density in effect on the schedule's lighting hours (Table -A gives illuminance, not a lighting density), over
the conditioned area; `m_72` S09's `h_70` as a share of `h_72`. Target and Reference each their own. One table in
`InternalGainsNodes.js`, `NECB_BY_OCCUPANCY`, now gives each occupancy its type, schedule and receptacle load
(`scheduleFor` reads it). The types: A-Assembly Convention centre (C, 2.5 W/m²), B1 Penitentiary (H, 2.5), B2
Hospital (H, 7.5), B3 Long-term care dwelling units (J, 1.5), C-Residential Multi-unit residential (G, 5), D Office
(A, 7.5), E Retail area (C, 2.5), F Manufacturing facility (A, 10). S2: the equipment row's hover (`d_67`) now says
what it stands for in a residential building: the loads outside the suites.

Measured (every case study, Target, kWh/m²·yr):

| Case                      | Read as                    | S02 h/day | S09 `h_70` | NECB `h_72` | S09 ÷ NECB | S09 plug + equipment | S09 lighting |
| ------------------------- | -------------------------- | --------: | ---------: | ----------: | ---------: | -------------------: | -----------: |
| 01 Assembly               | Convention centre (C)      |        10 |       49.3 |        16.1 |      307 % |                 43.8 |          5.5 |
| 02, 10, 12 Residence      | Multi-unit residential (G) |        12 |       41.6 |        22.4 |      186 % |                 35.0 |          6.6 |
| 03 Residence (PH Classic) | Multi-unit residential (G) |        12 |       28.9 |        22.4 |      129 % |                 22.3 |          6.6 |
| 04, 05 Apartment          | Multi-unit residential (G) |        12 |       46.0 |        22.4 |      205 % |                 39.4 |          6.6 |
| 06 Apartment              | Multi-unit residential (G) |        12 |       61.3 |        25.5 |      241 % |                 48.2 |         13.1 |
| 07 MURB                   | Multi-unit residential (G) |        16 |       73.0 |        22.4 |      326 % |                 64.2 |          8.8 |
| 08 MURB                   | Multi-unit residential (G) |        12 |       54.8 |        22.4 |      244 % |                 48.2 |          6.6 |
| 09 Assembly               | Convention centre (C)      |         8 |       39.4 |        16.1 |      245 % |                 35.0 |          4.4 |
| 11 Community centre       | Convention centre (C)      |        10 |       49.3 |        16.1 |      307 % |                 43.8 |          5.5 |
| 13 MURB (Montréal)        | Multi-unit residential (G) |        16 |       61.3 |        22.4 |      274 % |                 52.6 |          8.8 |

S09 counts 1.3 to 3.3 times the code's figure. Two things make the difference: S02's occupied hours (12 h a day =
4,380 h a year for plug and lighting alike, against G's 3,869 h of receptacle and 2,044 h of lighting), and the
equipment row (3–5 W/m² in these files, which the code's dwelling-unit receptacle load does not carry). The bills
support S09's figure (§4.2, S1), so the difference is now on the page beside it, not resolved. The NBC's per-house
figure (S3, tranche 4) lands near the NECB's for a house: 6,722 kWh a year on case 02's 294 m² is 22.9 kWh/m².

parity ALL MATCH (four fields only O4 has, no fixture change); `hourly-balance.cjs` ALL PASS.

### Status as of 2026-12-11 (session 5: S5.1–S5.8 and S7 ruled yes; every occupancy on its schedule)

**Built:** `InternalGainsNodes.js` `SCHEDULES` holds NECB 2020 Operating Schedules A, C, G, H and J as the code
states them (one day where Monday to Sunday are alike, else weekday / Saturday / Sunday, read from Tables
A-8.4.3.2.(1)-A to -K; the read reproduces G as built). `scheduleFor` maps S02's major occupancy as ruled: A-Assembly
C, B1 H, B2 H, B3 J, C-Residential G, D A, E C, F A. Each kind is taken as its weekly mean ((5 × weekday + Saturday +
Sunday) / 7), the rule G's occupants already followed. S7: only G and J's lighting follows the dark (`darkness:
true`); A, C and H's lighting runs on its fraction alone, so its months and heating-season share stay by days. A J
building with no latitude is refused, as G's is.

Measured (every case, `hourly-phase3.cjs`, main against the branch):

| Case                     | Schedule | Bill ratio: today, ISO monthly | Hourly TED (venting off)       | Bill ratio, hourly off |
| ------------------------ | -------- | ------------------------------ | ------------------------------ | ---------------------- |
| 01 Assembly (OBC SB10)   | C        | unchanged (0.992, 0.865)       | 29,374 → 31,605 (+7.6 %)       | 0.852 → 0.857          |
| 09 Assembly (recreation) | C        | unchanged (no bills)           | 20,048 → 21,321 (+6.4 %)       | (no bills)             |
| 11 Assembly (community)  | C        | unchanged (0.991, 1.034)       | 3,456,136 → 3,483,196 (+0.8 %) | 1.014 → 1.019          |
| Every dwelling (G)       | G        | unchanged                      | unchanged to the digit         | unchanged              |

The page's values do not move: parity ALL MATCH with no fixture change (no case is B3, and C's lighting keeps its
months by days). The hourly heating need rises for the assembly cases because their gains now fall in the day,
beside the sun, rather than evenly around the clock. `hourly-balance.cjs` check 7 witnesses the schedules.

### Status as of 2026-12-11 (session 4: S5 and S6 ruled yes; S6 built; S5's mapping drafted)

**S6 built: S09's Schedule (row 68, `g_68`).** "NECB by occupancy" (the default: what #199 and #200 built) or "Flat
(every hour alike)": S09's gains follow no schedule, the lighting is split by days and the hourly balance takes them
flat, as before #199. Target and Reference each have their own; it is in the CSV; ghosted under F280 Mode On, which
is unscheduled already. A v3.046 workbook has no such cell, so its import keeps the default. InternalGainsNodes
`scheduleFor(occupancy, f280Mode, choice)` returns no schedule for "Flat"; node `internal.schedule`.

Measured: parity ALL MATCH (the default is unchanged, so no case moves); `hourly-balance.cjs` ALL PASS. On the
page, case 11 set to C-Residential: Target's Flat lowers `i_66` from 5,745 to 5,245 kWh (by days), Reference
unmoved, and back exactly. The 140 kit's cases now state Flat: hourly heating equals the flat run before #199 to the
kWh in all 21 cases (Schedule G had run 0.05–1.5 % lower); the monthly results are unchanged; counts unchanged
(hourly 13 in, 6 in±4, L200A HIGH, P110A LOW). **The 140 deviation is closed.**

**S5 drafted (§4.4):** each O4 occupancy, the NECB 2020 building types it covers, and the schedule proposed, for
Andy to rule row by row (❓ S5.1–S5.8, S7). Nothing is built for non-dwellings until then.

### Status as of 2026-12-11 (session 3: tranche 2 built; tranche 1 confined to dwelling units)

**"Unavailable" (Andy asked how prevalent):** S03 offers 679 NBC locations and all 679 carry a latitude
(`ClimateStations.js`); none is missing. Lighting says Unavailable only with no city chosen, or a file naming a city
outside the NBC list, and there the weather station is missing too, so cooling is already unavailable.

**Tranche 1 corrected:** #199 put every occupancy's lighting on NECB Schedule G, which is the dwelling units'
schedule. Now the schedule follows the occupancy (`scheduleFor`): G for C-Residential with F280 Mode Off; any other
occupancy keeps the split by days it had before #199 until its NECB schedule is mapped (❓ S5); F280 Mode On keeps
CSA F280's own gains, unscheduled. Cases 01, 09, 11 return to their pre-#199 values (their parity records restored).

**Tranche 2 built:** where S09 has a schedule, the hourly balance takes S09's gains hour by hour
(`internalHourly`): the lighting by schedule G's fraction × the darkness at the latitude (the same weights as
tranche 1, so each month keeps its share), plug and equipment (`h_70 − h_66`) on G's receptacle profile, the
occupants' sensible share on G's occupancy profile (the weekly mean, (5 × weekday + 2 × weekend) / 7: a station's year
names no weekdays), the DHW losses flat. Annual and monthly totals are unchanged (witnessed: `hourly-balance.cjs`
check 6). No page loads the hourly balance, so nothing on the page moves for dwellings.

Measured (hourly, venting on, against tranche 1): residential hourly TED −4 % to +16 % (03: 73 → 70 kWh; 06: 1,277
→ 1,482 kWh, both small needs), bill ratios unchanged within 0.001 on every path. 140 counts unchanged.

**A deviation on the 140 cases, open (❓ S6):** 140 states its internal loads as one hourly schedule, the same every
day. The kit's case maker carries them in S09's lighting row (an equivalent input; `make-cases.cjs`), and the cases
import as C-Residential, so since #199 their lighting row follows schedule G and the latitude's season. The counts
held, but it is not 140's schedule.

### Status as of 2026-12-11 (session 2: S1–S4 ruled yes; tranche 1, seasonal lighting, built)

**The overall goal (Andy, 2026-12-11):** _"our overall goal is to maintain TEUI and TEDI and TELI parity where
possible, we're adjusting the buckets of values under that."_ ASHRAE 140 and PHPP both suggest O4 under-reports
usable (mass) and/or solar gains, _"but something has to ADD to loads or the bills make no sense"_. The aim is _"a model
regime whose actual TEUI is as close to the line of Targeted energy as possible, whIle complying with F280 and AHSRAE
140 for Part 9 and Part 3 buildings, respectively"_, and _"our goal is to be on the line, not some wild scatterplot
point"_ (measured EUI against design EUI). Every tranche here is a rebalance under TEUI, checked against the bills.

**Rulings:** S1–S4 yes (§7). **Tranche 1 built** (branch `S09-seasonal-lighting`):

- `ClimateStations.js` carries each NBC location's own latitude (`lat`, from `tools/climate/data/c2-geocode.json`;
  the generator writes it, 679 of 679), so S03's new `climate.location.latitude` is known with the location, with no
  station to wait for. The 140 test sites' generator (`tmy_sites.py`) writes theirs too.
- S09 `internal.lighting.season`: the year's lighting over the days by the darkness inside schedule G's lit hours
  (§4.3). `i_66` = `h_66` × its heating-season share; `i_71` takes it for the lighting alone. With lighting and no
  latitude, `i_66`, `i_71`, `e_80` and `i_80` say Unavailable, never a split by days.
- The ISO 52016-1 monthly balances and the hourly balance take S09's gains by month (`internalMonthsKWh`): the
  lighting by its season, the rest by days. Annual totals (`h_66`, `h_70`, `d_135`'s plug term) are unchanged.
- At Toronto: December's lighting 1.9× June's; the heating season's share of lighting 0.73 against 0.67 by days.

| Case (Target) | TEUI `h_10` before → after | Bills, today's path | TED `d_127` | Monthly ISO   | Hourly, venting on |
| ------------- | -------------------------: | ------------------: | ----------: | ------------- | ------------------ |
| 01 assembly   |              92.40 → 92.30 |       0.992 → 0.991 |      −0.3 % | 0.865 → 0.864 | 0.853 → 0.851      |
| 02 residence  |            103.50 → 103.20 |       1.000 → 0.997 |      −0.5 % | 0.735 → 0.731 | 0.727 → 0.722      |
| 03 residence  |              57.10 → 56.80 |       1.014 → 1.009 |      −1.7 % | 0.771 → 0.769 | 0.750 → 0.748      |
| 04 apartment  |            174.20 → 174.00 |       0.944 → 0.943 |      −0.9 % | 0.915 → 0.914 | 0.916 → 0.914      |
| 05 apartment  |              81.10 → 81.00 |       1.019 → 1.018 |      −2.1 % | 1.033 → 1.029 | 1.033 → 1.030      |
| 06 apartment  |            103.90 → 103.60 |       1.007 → 1.004 |      −1.7 % | 0.957 → 0.955 | 0.950 → 0.948      |
| 07 MURB       |            105.80 → 105.50 |       1.011 → 1.009 |      −0.5 % | 0.939 → 0.936 | 0.931 → 0.926      |
| 08 MURB       |            125.50 → 125.00 |       1.040 → 1.036 |      −1.2 % | 0.999 → 0.994 | 1.000 → 0.995      |
| 11 assembly   |            503.70 → 503.30 |       0.991 → 0.990 |      −0.1 % | 1.034 → 1.033 | 1.014 → 1.013      |
| 12 residence  |              62.50 → 62.10 |       1.081 → 1.074 |      −1.5 % | 1.016 → 1.009 | 0.991 → 0.984      |

(09, 10, 13: TED −0.2 %, −0.4 %, −0.5 %; no bill ratio.) The 140 counts hold (monthly ISO 18 in, 3 within ±4;
hourly 13, 6, 1 high, 1 low). Parity: `o4-changes.json` ruling `seasonal-lighting`, ALL MATCH.

- **As expected, a timing change moves little:** more of the year's lighting falls in the heating season, so TED
  falls 0.1–2 % and TEUI 0.1–0.5 kWh/m²; no bill ratio moves more than 0.007. Like the gains that 140 and PHPP point to,
  it lowers the load a little; what ADDS load (Andy, above) is still to be found before the larger rebalances.
- **Next:** tranche 2 (hourly profiles in the hourly path), then the code's figure beside S09's (S1, S3) and the
  equipment row's hover (S2).

### Earlier: 2026-12-11 (session 1: the trial measured, nothing built)

Andy's ruling and brief (2026-12-11, his words where quoted):

- Yes to the S09 build. The terms as read in O4-140 are right.
- Lighting: _"we can and should adjust lighting to the 5.6hrs (but by schedule, because Winter lighting use is
  higher than Summer by virtue of our latitude)"_.
- Equipment: adjust it _"so we don't double count appliances"_, but consider the v3.046 workbook's SCHEDULES tab,
  _"because it interpolates equipment loads by building types and elevators/no elevators based on NREL, NRC and other
  sources. So ultimately NBC/NECB are the law of the land, but we need to consider the most accurate picture of total
  loads in S09."_
- The case files carry an occupant count, not a dwelling count (_"we only have an occupant count"_).
- From Q26: gains may be rebalanced and tuned, but TEUI must still net to the bills.

**A trial was measured before building (§4.2), and it changes the question.** S09's plug, lighting and equipment
(`h_70`) are not only heat gains: `d_135`, the targeted electricity, adds `h_70` directly, so they are the
building's metered plug and lighting electricity too. Cutting S09 to the codes' hours lowers TEUI, and the bill
ratios fall on today's default path: by up to 17 % with the codes' hours, and by up to 48 % with the equipment row
cut as well. **The bills support S09's present annual totals.** The codes' schedules can still anchor _when_ the
load occurs (hour of day, month, heating season against cooling season); they cannot lower _how much_ without
breaking the bills. ❓ S1 (§7) asks Andy which.

### What S09-SCHEDULES is

S09's internal gains taken from the codes' schedules (NBC 2025 Table 9.36.6.4 for Part 9 dwellings; NECB 2020
Note A-8.4.3.2.(1) and (2) for the rest), with S09's own figures and the bills as the check on the totals, so that
the gains are anchored and the remaining divergences point at mass and solar gains (O4-140 "For Kieran").

### What S09-SCHEDULES is NOT

- Not a change to F280 Mode's gains (CSA F280-12 Cl. 6.2.4 and 6.2.5 stay as they are under F280 Mode On).
- Not a change to the 140 cases' gains (Class II states its own).
- Not a re-fit of the case studies: their inputs stay as their files state them.

### Where to pick up next (cold-start one-liner)

Tranches 1–4 are built and T4.1–T4.4 answered (session 9). The S02 Space Type (`e_12`) is pinned above.

## 1. Goals

1. S09's internal gains carry the codes' schedules: the occupants', lighting's and receptacles' timing per NECB
   operating schedule, and the NBC's per-dwelling schedule where a dwelling count is given.
2. Lighting follows the season: the same annual hours, more in winter than in summer at the site's latitude.
3. No appliance is counted twice: the NECB's receptacle figure for dwelling units includes the major appliances.
4. The case studies' bill ratios hold on today's path (O4's methodology: TEUI matches the bills).

## 2. Reference source

- **NBC 2025**, 9.36.6.4.(4) and Table 9.36.6.4: occupants, lighting and miscellaneous equipment as one hourly
  schedule per dwelling (about 767 W on average for a house without a secondary suite, about 468 W for an
  apartment-like dwelling), plus 3.58 W/m² of common space; the same every day; service water heating and HVAC
  excluded. Local copy: Andy's `[T] NBC/NBC2025p1.pdf`.
- **NECB 2020**, Note A-8.4.3.2.(1) (operating schedules A–K) and Note A-8.4.3.2.(2), Tables A-8.4.3.2.(2)-A and -B
  (occupant density, peak receptacle W/m², schedule per building and space type). Dwelling units (general): 25 m² per
  occupant, 5 W/m² peak receptacle load, schedule G. Schedule G is the same every day: receptacle 10.6 full-load
  hours a day, lighting 5.6, occupants about 15.7 on weekdays and 17.6 at weekends. Local copy: `necb2020_p1.pdf`.
- **The v3.046 workbook's SCHEDULES tab** (`TEUIv3046.xlsx`): the occupant scheduler (B2:L9), Ontario TEUI by
  occupancy (T2:AD57), the "Occupancy-Based Equipment Loads by Specification Type in W/m²" table (I12:K35, sources
  I38:I49: NREL ComStock, CBECS, RECS, NRC/NECB, ASHRAE 90.1 and Handbook, BPI), human heat gain by application
  (B30:G43), the OBC 8.2.1.3 water-use tables (N9:Q104) and residential water use by source (B66:G81). The equipment
  table is the one `InternalGainsNodes.js` already carries as `EQUIPMENT_LOADS_TABLE`, value for value.

## 3. Input modalities

### 3.1 Manual entry

S09 today (as read, Andy confirmed 2026-12-11): `d_65` plug density (2.1 W/m² under PH Classic, Plus and Premium; 5
under PHIUS, EnerPHit and PH Low Energy; 5 for residential and care, the NECB's dwelling-unit peak; 7 otherwise);
`d_66` lighting density (input); `d_67` equipment density from the SCHEDULES table (occupancy, Efficient or Regular,
elevators); `d_64` activity level. Each density × the conditioned area × S02's occupied hours (`g_63` × 365) gives
`h_65`, `h_66`, `h_67`; `h_70` is their sum.

### 3.2 Import

Case files carry `m_63` Dwelling Units in 10 and 13 only; the rest default to 1.

### 3.3 From other OpenBuilding.ca tools

None.

## 4. Method / calculation approach

### 4.1 What reads S09

- `h_70` → `d_135` (targeted electricity, S15) directly: the metered plug, lighting and equipment load.
- `h_70` + `h_64` + `d_54` (DHW losses) × (365 − cooling days) / 365 → `i_71`, S10's heating-season gains under
  the NRC utilisation (today's default TED, bill-calibrated).
- `h_70` + the occupants' sensible share + `d_54` → CoolingNodes' `internalKWh` → the ISO 52016-1 monthly balances
  (cooling always; heating under S10 `d_80` "ISO 52016-1") and the hourly balance; `k_71` and S14 follow.

### 4.2 The trial (measured 2026-12-11; a local edit, reverted; no `src/` change)

C-Residential only, F280 Mode Off. **A:** plug (`h_65`) over schedule G's 10.6 h/day (except PH Classic, Plus and
Premium) and lighting (`h_66`) over 5.6 h/day, in place of S02's occupied hours. **B:** A, and the equipment
density (`d_67`) cut to the elevator increment alone (1 W/m² with elevators, else 0), the NECB's receptacle figure
holding the appliances. Target `h_10` ÷ `k_10` (bills):

| Case         | `h_70` + occupants + DHW, W/m² (now / A / B) | Today's path (now / A / B) | Monthly ISO        | Hourly, venting on |
| ------------ | -------------------------------------------: | -------------------------: | ------------------ | ------------------ |
| 02 residence |                           5.13 / 4.44 / 2.94 |         1.00 / 0.96 / 0.88 | 0.74 / 0.69 / 0.61 | 0.73 / 0.69 / 0.62 |
| 03 residence |                           4.19 / 3.79 / 2.29 |         1.01 / 0.98 / 0.86 | 0.77 / 0.71 / 0.49 | 0.75 / 0.69 / 0.48 |
| 04 apartment |                           8.88 / 8.19 / 6.69 |         0.94 / 0.91 / 0.85 | 0.92 / 0.89 / 0.82 | 0.92 / 0.89 / 0.83 |
| 05 apartment |                           7.20 / 6.51 / 5.01 |         1.02 / 0.94 / 0.76 | 1.03 / 0.95 / 0.78 | 1.03 / 0.95 / 0.79 |
| 06 apartment |                           9.12 / 8.03 / 5.53 |         1.01 / 0.91 / 0.69 | 0.96 / 0.86 / 0.63 | 0.95 / 0.85 / 0.63 |
| 07 MURB      |                           9.84 / 8.06 / 4.73 |         1.01 / 0.84 / 0.53 | 0.94 / 0.77 / 0.48 | 0.93 / 0.77 / 0.49 |
| 08 MURB      |                           8.02 / 7.33 / 4.83 |         1.04 / 0.98 / 0.76 | 1.00 / 0.94 / 0.72 | 1.00 / 0.94 / 0.72 |
| 12 residence |                           5.44 / 4.74 / 3.24 |         1.08 / 0.96 / 0.72 | 1.02 / 0.88 / 0.61 | 0.99 / 0.86 / 0.60 |

(01, 09, 11 are not residential and do not move; 10 and 13 have no bill ratio.)

- **Every ratio falls.** Less plug and lighting energy lowers `d_135` by more than the extra heating raises it.
  The bills measure the electricity S09 describes, and they agree with S09's present totals better than with the
  codes' hours.
- **The equipment row is not a double count in the bills' terms.** Cut it, and the MURBs fall to 0.53–0.76. In whole
  buildings the bills include the corridors, the parking, the amenity spaces and the elevators, which the NECB's
  dwelling-unit receptacle load does not. The SCHEDULES table's equipment row stands in for them.
- **What the codes can anchor without breaking the bills is the timing:** the share of the year's gains that falls in
  the heating season (`i_71`), month by month (the ISO paths), and hour by hour (the hourly path). Seasonal lighting
  moves gains into winter and lowers the heating need for the same annual electricity.

### 4.3 Seasonal lighting, as proposed

Keep the annual lighting hours (S1 decides whose: S02's or schedule G's 5.6 h/day), and spread them over the months
in proportion to each month's hours of darkness inside schedule G's lit hours (06:00–08:00 and 19:00–24:00) at the
station's latitude, from the solar declination at mid-month. More dark hours in those windows in December than in
June, so more lighting falls in winter. The annual total is unchanged; the heating season's share rises. Stated as
a rule in the code and in S09's hover, never fitted.

### 4.4 S5: O4's occupancies on the NECB's schedules (drafted 2026-12-11, for ruling)

Source: NECB 2020 Note A-8.4.3.2.(1), Tables A-8.4.3.2.(1)-A to -K (the schedules) and A-8.4.3.2.(2)-A (the building
types). The Note says: _"If the building or space type is not listed in Table A-8.4.3.2.(2)-A or A-8.4.3.2.(2)-B,
the schedule that most closely corresponds to the occupancy of the proposed building or space should be used."_

The schedules, as full-load hours a day (weekday / Saturday / Sunday) and a year (261 weekdays, 52 of each weekend
day), read from the tables (G's read checks against the values already built):

| Sched. | Occupants h/day    | Lighting h/day     | Receptacle h/day   | Lighting h/yr | Receptacle h/yr | NECB building types (Table -A)                                              |
| ------ | ------------------ | ------------------ | ------------------ | ------------- | --------------- | --------------------------------------------------------------------------- |
| A      | 8.6 / 0 / 0        | 10.8 / 1.2 / 1.2   | 12.3 / 4.8 / 4.8   | 2,944         | 3,710           | Office, courthouse, clinic, post office, manufacturing, workshop, warehouse |
| B      | 8.4 / 9.0 / 5.7    | 15.0 / 15.0 / 13.6 | 15.0 / 15.0 / 13.6 | 5,402         | 5,402           | Dining, exercise centre, gymnasium, sports arena, long-term care (other)    |
| C      | 6.7 / 7.3 / 6.9    | 11.2 / 11.2 / 10.2 | 11.2 / 11.2 / 10.2 | 4,018         | 4,018           | Convention centre, library, museum, theatres, retail area                   |
| D      | 7.8 / 0 / 0        | 11.2 / 1.2 / 1.2   | 11.2 / 1.2 / 1.2   | 3,035         | 3,035           | School/university, town hall                                                |
| E      | 7.7 / 1.2 / 0      | 9.4 / 7.0 / 1.2    | 9.4 / 7.0 / 1.2    | 2,867         | 2,867           | Automotive facility                                                         |
| F      | 9.7 every day      | 5.8 every day      | 5.8 every day      | 2,121         | 2,121           | Hotel/motel, fire station                                                   |
| G      | 15.7 / 17.6 / 17.6 | 5.6 every day      | 10.6 every day     | 2,044         | 3,869           | Multi-unit residential, dormitory (built, #199 / #200)                      |
| H      | 21.6 every day     | 21.6 every day     | 21.6 every day     | 7,884         | 7,884           | Hospital, penitentiary, police station, transportation facility             |
| I      | 4.2 / 6.4 / 2.8    | 8.0 / 11.8 / 5.5   | 6.9 / 10.4 / 6.0   | 2,985         | 2,654           | Religious building                                                          |
| J      | 17.8 every day     | 11.4 every day     | 9.5 every day      | 4,161         | 3,468           | Long-term care, dwelling units                                              |
| K      | 6.2 every day      | 21.6 every day     | 0                  | 7,884         | 0               | Storage garage                                                              |

Per S1 the schedule gives the timing only (which hours, which days, which months); the annual energy stays S09's
(S02's occupied hours × 365 × the densities), so a mapping moves heating (the share inside the heating season, and
the hourly balance) and not the electricity on the bills. The proposed mapping, one row per O4 occupancy (S02 `d_12`):

| ❓   | O4 occupancy (`d_12`)          | NECB building types it covers                                                                                 | Proposed | Why                                                                       |
| ---- | ------------------------------ | ------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------- |
| S5.1 | A-Assembly                     | convention centre, library, museum, theatres (C); dining, gym, exercise, arena (B); school (D); religious (I) | C        | Most of the assembly types the table lists are C; open every day          |
| S5.2 | B1-Detention                   | penitentiary, police station (H)                                                                              | H        | Both its types are H                                                      |
| S5.3 | B2-Care and Treatment          | hospital (H)                                                                                                  | H        | The table's hospital                                                      |
| S5.4 | B3-Detention Care & Treatment  | long-term care: dwelling units (J), other (B)                                                                 | J        | Care homes are lived in; J is the long-term care dwelling units' schedule |
| S5.5 | C-Residential                  | multi-unit residential, dormitory (G); hotel/motel (F); long-term care dwelling units (J)                     | G (kept) | Built in #199 / #200; a hotel would take F if Andy wants it told apart    |
| S5.6 | D-Business & Personal Services | office, clinic, post office (A); town hall (D); police station (H)                                            | A        | The office is the type D most often is                                    |
| S5.7 | E-Mercantile                   | retail area (C)                                                                                               | C        | The table's only mercantile type                                          |
| S5.8 | F-Industrial                   | manufacturing, workshop, warehouse (A); automotive (E); storage garage (K)                                    | A        | Three of its five types are A                                             |

Two points the rows raise:

- **Weekends.** A and D have almost no occupants on Saturday and Sunday, and C, E and I differ by day. O4's year has no
  weekdays, so G's occupants were built as the weekly mean ((5 × weekday + 2 × weekend) / 7, tranche 2). The same
  rule would serve every schedule: each kind's hour of the day as its weekly mean.
- **Darkness (❓ S7).** G's lighting was built as the schedule's fraction × the darkness at the latitude, since a
  home's lights answer the dark. An office's, a shop's or a hospital's lights run through the working day whatever
  the sun does, and the NECB's schedules for them are fixed. Proposed: darkness for the dwelling schedules (G, J);
  the schedule's fraction alone for the rest (their months then go by days, as now).

The S02 Space Type (`e_12`, ASHRAE 62.1's list, filtered by occupancy) could later pick the schedule more finely
(a gym under A-Assembly taking B); not proposed now.

## 5. Architecture sketch

### 5.1 File / data shape

- `InternalGainsNodes.js`: the NECB operating schedules (only those S09's occupancies use, starting with G) as hourly
  fractions; a monthly lighting weight node (latitude in); the heating-season share of each gain from its monthly
  profile, replacing (365 − cooling days) / 365 for that gain only.
- `CoolingISO52016.js` / `HourlyBalance.js`: `internalKWh` becomes a monthly array (ISO) and an hourly profile
  (hourly), the annual sum unchanged.

## 6. Phase breakdown

| Tranche | What                                                                                | Moves values          |
| ------- | ----------------------------------------------------------------------------------- | --------------------- |
| 1       | Seasonal lighting (§4.3): monthly weights, `i_71`'s lighting share, the ISO months  | yes (`i_71`, TED)     |
| 2       | Hourly profiles from the schedules in the hourly path                               | hourly only (no page) |
| 3       | Per S1, S09's totals stay; the code's figure shown beside them (row 72); S2's hover | no (display, built)   |
| 4       | NBC per dwelling for a Part 9 house (S3), shown in row 72                           | no (display, built)   |

Each tranche: every case on the three paths before and after; parity's fixture changed in the same PR, saying why.

## 7. Open questions

_Ruled 2026-12-11 (Andy): S1, S2, S3, S4 yes; S5 yes (draft the mapping), S6 yes (built, session 4); S5.1–S5.8
and S7 yes (built, session 5)._

- **T4.1 (answered: stacked) Two or more dwelling units.** NBC Note A-Table 9.36.6.4 decides by form, not count: side-by-side
  units (semis, row houses, townhouses) are house-like; stacked units are apartment-like. S09 knows only the count.
  _Recommend:_ two or more read as apartment-like (the table's heading), and case 10's form stated by Andy; if it
  is side by side, its figure is 2 × 6,722 kWh and a way to say so is added.
- **T4.2 (ruled yes) Passive House houses (03, 12).** S03's Part 9 test is the NBC's tiers or SB-12, so 03 and 12 read as NECB
  G. _Recommend:_ keep one Part 9 test in O4 (S03's), until the files carry the storeys and footprint that define
  Part 9.
- **T4.3 (answered: a 7-storey SRO tower, Part 3, NECB; 138 units) Case 13's dwelling count.** _Recommend:_ Andy gives the units from the drawings; the file is corrected.
- **T4.4 (ruled yes; built, session 8) The NBC's timing for Part 9 houses.** 9.36.6.4.(4) is the schedule a Part 9 house's energy model shall
  follow; S09's hourly path uses NECB G for every residential building. _Recommend yes:_ a Part 9 house's gains
  follow Table 9.36.6.4's day on the hourly path (timing only, S1), as G does today.

- **S5.1–S5.8 The mapping, row by row** (§4.4's second table): A-Assembly C, B1 H, B2 H, B3 J, C-Residential G,
  D A, E C, F A.
- **S7 Darkness for dwellings only:** G and J's lighting × darkness; the other schedules' lighting by its fraction.

- **S5 A schedule for every occupancy.** Map O4's occupancies to NECB 2020's operating schedules (Table
  A-8.4.3.2.(2)-A's building types). Drafted in §4.4; until each row is ruled, its occupancy keeps the split by days.
- **S6 The 140 cases' schedule.** S09's Schedule input (`g_68`): "NECB by occupancy" (the default) or "Flat (every
  hour alike)". Built; the kit's cases state Flat.

- **S1 Totals or timing.** The trial (§4.2) says the bills support S09's annual plug, lighting and equipment
  energy, and that the codes' hours would cut TEUI by up to 17 % (A) and the bill ratios with it. _Recommend:_ the
  codes anchor the timing (hour, month, heating season), S09's annual totals stay as the energy (bill-supported), and
  S09 shows the code's figure beside its own for the same building, so a difference is seen, not hidden.
- **S2 The equipment row.** Cut, the MURBs fall to 0.53–0.76 of their bills. _Recommend:_ keep the SCHEDULES
  table's equipment row as the building's loads beyond the dwelling units (common areas, elevators, parking), and
  rename its hover to say so. The NECB's receptacle figure covers the suites' appliances; the row covers the rest.
- **S3 The NBC's per-dwelling figure.** With only an occupant count in most files, use it where `m_63` is stated
  and the occupancy is a Part 9 dwelling, as the code's figure shown beside S09's (S1), not as the energy?
  _Recommend yes._
- **S4 Seasonal lighting first.** Build tranche 1 (§4.3) before anything else, since it anchors the timing
  without moving the annual electricity? _Recommend yes._

## Appendix — Changelog

| Date       | Commit | Change                                                                                                   |
| ---------- | ------ | -------------------------------------------------------------------------------------------------------- |
| 2026-12-11 | #198   | Written after Andy's ruling on Q26; the trial (A, B) measured; S1–S4 asked                               |
| 2026-12-11 | —      | S1–S4 ruled yes; the overall goal recorded; tranche 1 (seasonal lighting) built and measured             |
| 2026-12-11 | #200   | Tranche 2 (hourly profiles) built; tranche 1 confined to dwelling units; S5, S6 asked                    |
| 2026-12-11 | #201   | S5, S6 ruled yes; S6 built (`g_68`); S5's mapping drafted (§4.4); S5.1–S5.8 and S7 asked                 |
| 2026-12-11 | #202   | S5.1–S5.8, S7 ruled yes; schedules A, C, H, J built beside G; every occupancy mapped                     |
| 2026-12-11 | #203   | Tranche 3: row 72, the NECB 2020 basis beside S09's own; the equipment hover (S2)                        |
| 2026-12-11 | #204   | Tranche 4: row 72 by the governing code (NBC per dwelling, Part 9 houses); S02 note pinned               |
| 2026-12-11 | #205   | T4.2, T4.4 ruled yes; a Part 9 house on the NBC\'s day (hourly), the lighting keeping G\'s season        |
| 2026-12-11 | —      | T4.1, T4.3 answered; case 13 re-stated under the NECB (138 units), renamed                               |
| 2026-12-11 | #206   | Case 13 under the NECB T1 (Z6); the Reference on its Set Values                                          |
| 2026-12-11 | #207   | S11's quantity takes any whole number; case 13 = 75 suites (and 75 occupants)                            |
| 2026-12-11 | —      | Case 13's occupants back to 138 (the architect's), units 75; care designs to January 1 % (v3.046's rule) |
