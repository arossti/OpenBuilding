# S09-SCHEDULES — OBJECTIVE's internal gains on the NBC's and NECB's schedules, without losing the bills

> **Workplan for O4-140 Q26** (ruled yes by Andy, 2026-12-11): S09 moves to the schedules of the NBC and the NECB,
> the law of the land, as the anchor for internal gains. Read [`O4-140.md`](O4-140.md) §0, "Q26: S09 today against
> the codes' bases" and "For Kieran: anchors", first. Questions for Andy are in §7, marked ❓.

---

## 0. Cold-start handoff (read this first)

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

Andy rules S1–S4 (§7); then tranche 1 (§6) on branch `S09-schedules`, every case's bill ratio on all three paths
before and after (`test/witness/hourly-phase3.cjs`), and `test/witness/parity.cjs`'s fixture changed in the same PR
for every intended difference.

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

## 5. Architecture sketch

### 5.1 File / data shape

- `InternalGainsNodes.js`: the NECB operating schedules (only those S09's occupancies use, starting with G) as hourly
  fractions; a monthly lighting weight node (latitude in); the heating-season share of each gain from its monthly
  profile, replacing (365 − cooling days) / 365 for that gain only.
- `CoolingISO52016.js` / `HourlyBalance.js`: `internalKWh` becomes a monthly array (ISO) and an hourly profile
  (hourly), the annual sum unchanged.

## 6. Phase breakdown

| Tranche | What                                                                               | Moves values          |
| ------- | ---------------------------------------------------------------------------------- | --------------------- |
| 1       | Seasonal lighting (§4.3): monthly weights, `i_71`'s lighting share, the ISO months | yes (`i_71`, TED)     |
| 2       | Hourly profiles from the schedules in the hourly path                              | hourly only (no page) |
| 3       | Totals per S1: the codes' hours, or S09's (bills), with the equipment row per S2   | per S1                |
| 4       | NBC per-dwelling for Part 9 houses where `m_63` is given (S3)                      | per S3                |

Each tranche: every case on the three paths before and after; parity's fixture changed in the same PR, saying why.

## 7. Open questions

_Ruled 2026-12-11 (Andy): S1, S2, S3, S4 yes._

- ❓ **S5 A schedule for every occupancy.** Map O4's occupancies to NECB 2020's operating schedules (Table
  A-8.4.3.2.(2)-A's building types), e.g. D Business → A (office), E Mercantile → C (retail), A Assembly → by its use?
  _Recommend:_ the mapping is drafted from the table and Andy rules it row by row; until then non-dwellings keep
  the split by days.
- ❓ **S6 The 140 cases' schedule.** S09 has no way to say "the same every day, this hourly shape". _Recommend:_ an S09
  input, Schedule: "NECB by occupancy" (the default) or "Flat (every hour alike)", so 140's cases (and any test
  building) can say flat; the kit then states it, and 140's hourly shape stays a documented equivalent input.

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

| Date       | Commit | Change                                                                                       |
| ---------- | ------ | -------------------------------------------------------------------------------------------- |
| 2026-12-11 | #198   | Written after Andy's ruling on Q26; the trial (A, B) measured; S1–S4 asked                   |
| 2026-12-11 | —      | S1–S4 ruled yes; the overall goal recorded; tranche 1 (seasonal lighting) built and measured |
| 2026-12-11 | —      | Tranche 2 (hourly profiles) built; tranche 1 confined to dwelling units; S5, S6 asked        |
