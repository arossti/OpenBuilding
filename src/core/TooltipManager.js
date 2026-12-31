/**
 * 4012-TooltipManager.js
 * Manages validation tooltips from Excel for TEUI Calculator fields
 *
 * Tooltip data extracted from TEUIv3042.xlsx REPORT sheet Data Validation Nov 8, 2025
 * Last updated: Nov 16, 2025 - manual edits for clarity with URI references for the nerds
 * Source: extract-validation.py script (since deleted)
 */

(function (window) {
  "use strict";

  // Comprehensive extraction from TEUIv3042.xlsx - 107 tooltips total
  const VALIDATION_TOOLTIPS = {
    // Section 02 Project & Method Data
    d_12: {
      cell: "D12",
      title: "Major Occupancy",
      message:
        "Select a Major Occupancy (NBC Reference) from the Drop-Down_x000a_Affects: Tset Heating and Equipment Loads",
    },
    e_12: {
      cell: "E12",
      title: "Space Type (ASHRAE 62.1)",
      message:
        "The space type within the Major Occupancy that sets the outdoor air the code requires (V.1.4). OBC 2024 / NBC 2025 Art. 6.3.1.1.(2) require outdoor air per ANSI/ASHRAE 62.1-2016: Required = Rp x occupants + Ra x floor area, Rp and Ra from its Table 6.2.2.1 for this space type._x000a_Choose the space that governs the building, or the one most like it (62.1 Note 6). B2 and B3 offer stand-ins: 62.1 lists no health-care spaces, which ASHRAE 170 governs.",
    },
    h_12: {
      cell: "H12",
      title: "Year Data Entered",
      message:
        "Select a Reporting Period. This will determine Annualized Emissions Factors and Forecasted Factors per the Toronto Atmospheric Fund. ",
    },
    l_12: {
      cell: "L12",
      title: "Assume $0.13/kwh",
      message:
        "Delivery Charges, Debt Retirement, Rebates, TOU rates and Taxes May Vary. Enter Gross Value to closer approximate complete Utility Bill Costs",
    },
    d_13: {
      cell: "D13",
      title: "Reference Standards",
      message:
        "Select a Building Code Prescriptive Path option, or NECB Base Tier, or any other baseline scenario._x000a_Then press 'Set Values' to over-write Insulation, Airtightness, and System Efficiencies to the Code Minimums required by the Selected Standard",
    },
    e_13: {
      cell: "E13",
      title: "Set Defaults",
      message:
        "User may enter values higher than any Building-Code requied values with no penalty. _x000a_Pressing 'Set Values' will over-write any custom Insulation, Airtightness, and System Efficiencies to the Code Minimums required by the Selected Standard",
    },
    h_13: {
      cell: "H13",
      title: "Select a period in Years",
      message:
        "Period related to durability level of building. 30 = Stick Frame Residential. 50 = ICI buildings. 80 = Long-life buildings and 100 = legacy class buildings (Historic, Monumental, etc). Larger number = larger denominator for Lifetime Carbon. ",
    },
    l_13: {
      cell: "L13",
      title: "Assume $0.507 (Ontario)",
      message:
        "Adjust for Different Regions, be sure to add any regulatory or other fees, charges, tax & delivery to totals. ",
    },
    d_14: {
      cell: "D14",
      title: "Select a Method",
      message:
        "Targeted Use: All Design Phases - modelled values_x000a_Utility Bills: Read from Meters, 12mos. Post-Occupancy",
    },
    h_14: {
      cell: "H14",
      title: "Project Name",
      message:
        "You may anonymize any owner info here. Use a project number or location or secret code name. Useful also for naming variations of your OBJECTIVE models ie. Run 1, 2, 3, etc.",
    },
    l_14: {
      cell: "L14",
      title: "Assume $1.62 (Ontario)",
      message:
        "Adjust for Different Regions, be sure to add any regulatory or other fees, charges, tax & delivery to totals. ",
    },
    d_15: {
      cell: "D15",
      title: "Carbon Benchmark",
      message:
        "Enter relevant standard otherwise 'Self Reported'. If no A1-3 Embodied carbon has been calculated using another tool, select 'Not Reported' to use default values (Upset Limits from TGS4)_x000a_Reference: https://openbuilding.ca/2024/07/22/teui-s-3-carbon-benchmarking-standard/",
    },
    h_15: {
      cell: "H15",
      title: "Net Conditioned Area",
      message:
        "Net Conditioned Area is measured from the interior face of any wall. _x000a_https://openbuilding.ca/2024/06/23/teui-b-3-conditioned-area/ ",
    },
    l_15: {
      cell: "L15",
      title: "Assume $180/m3 (Ontario)",
      message:
        "Adjust for Different Regions, be sure to add any tax & delivery to totals. ",
    },
    d_16: {
      cell: "D16",
      title: "S4. Targets",
      message:
        "IPCC AR6 EPC = Equal PerCapita method to limit to 1.5°C_x000a_IPCC AR6 EA = Equity-Adjusted method to limit to 1.5°C_x000a_Reference: https://openbuilding.ca/2024/07/22/teui-s-3-carbon-benchmarking-standard/",
    },
    i_16: {
      cell: "H16",
      title: "Certifier",
      message:
        "The name of the entity that holds a Certificate of Practice if Architect, or the Certificate of Authourization if Engineer. If the firm is a BCIN firm, enter the name of that entity. This is a prerequisite to be considered a 'Certifier' by OpenBuilding",
    },
    l_16: {
      cell: "L16",
      title: "Assume $1.50 (Ontario)",
      message:
        "Adjust for Different Regions, be sure to add any charges, fees, tax & delivery to totals. ",
    },
    i_17: {
      cell: "H17",
      title: "License or Authorization",
      message:
        "Enter here the OAA CofP Number, or PEO issued Cert. of Auth here, or if BCIN the BCIN No. ",
    },
    // Section 03 Climate & Location Data
    d_19: {
      cell: "D19",
      title: "Select a Province",
      message: "Enter the 2-digit Province abbreviation",
    },
    h_19: {
      cell: "H19",
      title: "Municpality",
      message: "Select a Muncipality from the Drop-Down",
    },
    m_19: {
      cell: "M19",
      title: "Cooling Days are Increasing",
      message:
        "120 is Typical in Canada, but with warming climate, this can add 20-40 days. This will affect both cooling setpoints and occupant schedules. _x000a__x000a_Read by the Static engine (its heating and cooling seasons) and the Hourly engine's heating year (the days it takes S10's summer shading % on; its cooling year takes the summer % every day, as the monthly cooling balance does). Greyed when both models run the Monthly engine, whose balances go month by month",
    },
    h_20: {
      cell: "H20",
      title: "Weather Data Range",
      message:
        "Present: Historical to Current Values Used (2025)_x000a_Future: 2021-2050 Projected Values Used_x000a_Applies to Heating Degree Days (HDD) and the Climate Zone they set. Cooling is calculated from the climate station's typical year (CWEC 2020; NASA POWER where no station matches) under either setting: no future summer is modelled._x000a__x000a_Read by the Static engine only (its heating degree days). The Monthly and Hourly engines run on the station's present year, and the N-factor (S12) comes from that year under every engine: greyed when neither model runs Static, until future years come from ECCC's hourly sets.",
    },
    l_20: {
      cell: "L20",
      title: "Summer Night Mean °C",
      message:
        "The climate station's mean daily minimum temperature, June-August (CWEC 2020 typical year; NASA POWER where no station matches). Read from the data, not editable. Shown for reference: the cooling calculation reads the station's monthly and hourly climate directly.",
    },
    d_21: {
      cell: "D21",
      title: "Cooling Degree Days",
      message:
        "Shown for reference, not editable: CDD is no longer used in the calculation. Cooling is calculated from the climate station's monthly climate (CWEC 2020 typical year; NASA POWER where no station matches). Click the CDD link left to find values from ClimateAtlas.ca.",
    },
    h_21: {
      cell: "H21",
      title: "Select Calculation Method",
      message:
        "Static: Conventional Thermal Transfer_x000a_Capacitance: Simulates Thermal Mass Transfer & Storage Characteristics (uses G.4.2) - 50% assumes equilibrium reached_x000a__x000a_Capacitance only if sub-grade surfaces form part of conditioned volume_x000a__x000a_Read by the cooling of the Static and Monthly engines. Greyed under the Hourly engine, whose balance carries the ground itself, hour by hour: the setting is kept",
    },
    l_25: {
      cell: "L25",
      title: "Foundation Configuration (BASESIMP)",
      message:
        "Where the insulation sits, as F280's FoundationCC.xls numbers it (145 configurations, described in BSMCFG.TXT). BCIN_1: concrete walls and floor, interior insulation over full height. S11's below-grade RSI values are read as the ADDED insulation.",
    },
    d_26: {
      cell: "D26",
      title: "Depth Below Grade",
      message: "Depth of the basement floor below grade, m (F280 Cl. 5.2.2.1 a)). BASESIMP covers basements 0.65-2.4 m deep.",
    },
    h_26: {
      cell: "H26",
      title: "Exposed Perimeter",
      message:
        "The foundation's exposed perimeter, m (F280 Cl. 5.2.2.1 a), p)). With S11's slab area it sets the length and width: at least a square's perimeter = the outline of a rectangle, all exposed; less = a square with only this much exposed (an attached house). The wall height is S11's below-grade wall area / this perimeter. Blank (0): Wombat's footprint perimeter (S19 19.2b), the whole outline - set its shape with S19's aspect ratio.",
    },
    l_26: {
      cell: "L26",
      title: "Soil Conductivity",
      message: "W/mK (F280 Cl. 5.2.2.1 b), \"as suggested in the spreadsheet\"): 0.85 for F280's archetype site, \"Dry sand, loam, clay\".",
    },
    d_26b: {
      cell: "D26b",
      title: "Water Table Depth",
      message: "Depth of the water table below grade, m (F280 Cl. 5.2.2.1 c)): 8 m for F280's \"Normal (7-10 m)\".",
    },
    d_110: {
      cell: "110",
      title: "NLA10, Normalized Leakage Area at 10 Pa",
      message:
        "The equivalent leakage area at 10 Pa per m2 of air-facing envelope (D.101), cm2/m2 - NBC 9.36.5's third airtightness metric beside ACH50 and NLR50 (Tables 9.36.5.4.-A/-B). MEASURED only under F280 Mode On (AIM-2) with a Custom ELA (B.19.3) from a multi-point test (9.36.5.3.(3)); otherwise derived from the ACH50 at the flow exponent of AIM-2's nearest air-tightness type, an estimate. M checks it against B.18.1's level's NLA10 maximum, or against the Reference when B.18.1 names no NBC level. A level is met by ANY one metric (9.36.5.4.(1)), and the three disagree for a house whose volume-to-area ratio differs from the table's reference house (about 1.27 m guarded, 1.40 m unguarded).",
    },
    f280_mode: {
      cell: "F.00",
      title: "F280 Mode",
      message:
        "Set per model (Target and Reference each have their own). OFF (the default): OBJECTIVE alone - every input that exists only for CSA F280 is hidden (S03 G.4.4-G.4.10, S12 B.19.2-B.19.14, S13 ATRE and the design latent load factor, S15 T.6.10) and so is the rest of this section; their values are kept, and none of them moves a result. ON: OBJECTIVE runs as an F280 model - the annual figures take F280's ground (BASESIMP, Cl. 5.2.2.1) and air leakage (AIM-2, Cl. 5.2.3), and their inputs are shown. This section's F280 sizing always uses F280's own methods (BASESIMP, AIM-2, the design-hour gains of Cl. 6.2), whichever mode.",
    },
    h_26b: {
      cell: "H26b",
      title: "Deep Ground Temperature (F280)",
      message: "From F280's weather table for this city (F280 Cl. 5.2.2.1 j)). A city F280 does not list takes its nearest F280 location's (one today: Boiestown, from Fredericton, 59 km). Unavailable only for NBC's group headings (Victoria Region, Halifax Region), which carry no climate data.",
    },
    l_26b: {
      cell: "L26b",
      title: "BASESIMP Peak Heat Loss",
      message:
        "The foundation's January design heat loss by BASESIMP, W; it enters S15 and the annual figures under F280 Mode On, and S21's sizing always. Unavailable until BASESIMP has its inputs: S11's slab area, G.4.6 the exposed perimeter, a city F280 lists (G.4.9), and a G.4.4 configuration that matches the house - a basement (B...) needs S11's below-grade wall area and a G.4.5 depth no deeper than the wall; a slab on grade (SCN, SCB, SCA; NRCan's SlabOnGradeHLR.xls) has none. Hover for the reason.",
    },
    g_111: {
      cell: "111",
      title: "Air Tightness (AIM-2)",
      message:
        "AIM-2 needs the blower door's ACH50 and ELA. Custom: B.18.2's ACH50 with the ELA at 10 Pa entered in B.19.3. Or one of AIM2.xls's prescribed types, each with its own ACH50 and ELA (from the volume).",
    },
    d_112: {
      cell: "112",
      title: "ELA at 10 Pa (Custom)",
      message:
        "Equivalent leakage area at 10 Pa from the blower-door test, cm2 (CGSB-149.10). B.18.4 shows it per m2 of envelope, NBC's NLA10.",
    },
    g_112: {
      cell: "112",
      title: "Highest Ceiling Above Grade",
      message:
        "The above-grade height of the highest ceiling, m - AIM-2's stack height.",
    },
    d_112b: {
      cell: "112B",
      title: "Building Site Terrain",
      message:
        "The terrain around the house (AIM2.xls's 8 classes, roughness length). F280's archetypes: Low crops, x/H > 20.",
    },
    g_112b: {
      cell: "112B",
      title: "Weather Station Terrain",
      message:
        "The terrain at the weather station's anemometer (10 m). Airports: Open flat terrain, grass.",
    },
    d_112c: {
      cell: "112C",
      title: "Wall Shielding",
      message:
        "Local shielding of the walls (AIM2.xls's 5 classes). F280's archetypes: Light local shielding.",
    },
    g_112c: {
      cell: "112C",
      title: "Flue Shielding",
      message:
        "Local shielding of the flue top. F280's archetypes: Light local shielding.",
    },
    d_112d: {
      cell: "112D",
      title: "House Type",
      message:
        "With the storeys (d_103) and foundation, sets AIM-2's ceiling / walls / floor leakage split (Lew 1993).",
    },
    g_112d: {
      cell: "112D",
      title: "Foundation Type",
      message:
        "With the house type and storeys, sets AIM-2's leakage split.",
    },
    d_112e: {
      cell: "112E",
      title: "Ventilation Balance",
      message:
        "How S13's ventilation (d_120, L/s) meets the envelope: Balanced (HRV/ERV), Exhaust only (lowers natural infiltration), Supply only.",
    },
    g_112e: {
      cell: "112E",
      title: "Flue Diameter",
      message:
        "A flue's diameter, mm (0: no flue; sealed combustion and electric have none).",
    },
    d_112f: {
      cell: "112F",
      title: "LRairh",
      message:
        "AIM-2's natural air-leakage rate at the heating design condition, AC/H (F280 Cl. 5.2.3). Shown under either method so they compare.",
    },
    g_112f: {
      cell: "112F",
      title: "LRairc",
      message:
        "AIM-2's natural air-leakage rate at the cooling design condition, AC/H (F280 Cl. 6.2.6).",
    },
    i_21: {
      cell: "I21",
      title: "Capacitance Factor",
      message:
        "Fakes a value (0-50% max.) for ground-facing elements, that absorb some excess thermal energy. Cooling season is short in Canada and massy elements eventually reach equilibrium/steady-state. Enter 0% when subgrade elements are not part of the conditioned volume_x000a__x000a_Greyed under Static, which gives the ground no summer credit: the percentage is kept for a return to Capacitance. Greyed under the Hourly engine too, whose balance carries the ground itself, hour by hour",
    },
    l_21: {
      cell: "L21",
      title: "Summer Mean RH%",
      message:
        "The climate station's mean relative humidity, June-August (CWEC 2020 typical year; NASA POWER where no station matches). Read from the data, not editable. Shown for reference: the latent load reads the station's monthly humidity directly.",
    },
    l_22: {
      cell: "L22",
      title: "Elevation ASL in metres",
      message:
        "The city's elevation above sea level, from the climate table. Shown for reference: the Air Density switch beside it sets the air the calculations take (Sea-level air, 1.21 kJ/m³K, unless Site air is chosen).",
    },
    m_22: {
      cell: "M22",
      title: "Air Density",
      message:
        "The air every ventilation and infiltration heat flow is calculated with. Sea-level air (the default, and every calculation before this switch): 1.21 kJ/m³K, whatever the elevation. Site air: the air at the weather station's elevation, which holds less heat per litre, about 1 % less for every 85 m (4 % at 335 m, 12 % at 1,084 m, 20 % at 1,873 m), so every air-flow heat loss and gain, sensible and latent, falls by as much under every engine. Choose Site air for a site above about 500 m, where the difference passes 5 %, and when the air flows entered (ventilation rates, air leakage at 50 Pa) are not already corrected for altitude. Keep Sea-level air when they are: ASHRAE 140 gives its infiltration already adjusted for altitude, for tools that do not correct air density. F280's own calculations (S21) keep sea-level air.",
    },
    l_23: {
      cell: "L23",
      title: "Thermostat Senses",
      message:
        "What the thermostat holds at the heating set point and at the Cooling Setpoint (S03 h_24), which is also the limit venting holds, read by S10's ISO 52016-1 Hourly method only. Operative (the default; ASHRAE 55's operative temperature at still air): the mean of the room air and its surfaces' mean radiant temperature (MRT), what a person feels; a cold window or wall asks for warmer air, a sunlit one for cooler. Air: the air alone, as ASHRAE 140's Class II cases specify. On the case studies operative sits nearer the utility bills.",
    },
    m_23: {
      cell: "M23",
      title: "OBC Required Heating Setpoint",
      message:
        "Thermostat Setpoint: This compares the Tset value determined by Major Occupancy, against the value set by the selected Reference Standard (ie. PH Classic). A fail/X just means there is a difference between the Building Code and the Reference Standard's Modelled value.",
    },
    h_24: {
      cell: "H24",
      title: "Cooling Setpoint °C",
      message:
        "ASHRAE may permit 26°C, where NBC 2025 may require 24°C. Residents will often set lower. Use 24°C as Default for design. ",
    },
    l_24: {
      cell: "L24",
      title: "Cooling Override °C",
      message:
        "24°C as Default for design. Target model only: enter a higher value to reduce cooling system loads, or a lower one (down to 18°C, where systems commonly cap) to model occupants who set cooling colder than the code assumes. The Reference model always uses the code's 24°C.",
    },
    m_24: {
      cell: "M24",
      title: "NBC Upper Cooling Limit",
      message:
        "NECB/NBC now establish an upper limit for Tset Cooling of 26ºC. Users often will set lower values in practice. A realistic value of 22ºC-24ºC as a typical cooling setpoint should be considered. Users can over-ride these values.",
    },
    // Section 04 Energy Use Data
    d_27: {
      cell: "D27",
      title: "Actual Electricity Use",
      message:
        "Enter a number here only if you have Utility Bill data. If none are yet available, be sure to select 'S.2 Targeted Use' mode. ",
    },
    d_28: {
      cell: "D28",
      title: "Actual Gas Use",
      message:
        "Enter a number here only if you have Utility Bill data. If none are yet available, be sure to select 'S.2 Targeted Use' mode. ",
    },
    d_29: {
      cell: "D29",
      title: "Actual Propane Use",
      message:
        "Enter a number here only if you have Utility Bill data. If none are yet available, be sure to select 'S.2 Targeted Use' mode._x000a_OBJECTIVE does not calculate Propane use as an energy source, use 'Gas' instead ",
    },
    d_30: {
      cell: "D30",
      title: "Actual Oil Use",
      message:
        "Enter a number here only if you have Utility Bill data. If none are yet available, be sure to select 'S.2 Targeted Use' mode. ",
    },
    d_31: {
      cell: "D31",
      title: "Actual Wood Use",
      message:
        "Biomass Guidance: If a form of Biomass thermal energy has been selected, the emissions will be offset automatically here, since according to IPCC and Canadian LULUCF methodologies, Biomass emissions are calculated based on forest inventories, and not as a scope 1 emission._x000a_OBJECTIVE does not calculate Wood use as an energy supply option due to its generally imtermittent use. ",
    },
    l_33: {
      cell: "L33",
      title: "High Level Nuclear Waste",
      message:
        "Waste factor considers amount of high-level nuclear waste generated on a kWh basis for Ontario, with a grid mix of ~60% nuclear averaged on a given year. This waste requires long-term storage of 500 to 1,000,000 yrs to be rendered 'safe' for all life. ☢️ ",
    },
    l_34: {
      cell: "L34",
      title: "High Level Nuclear Waste",
      message:
        "Waste factor considers amount of high-level nuclear waste generated on a kWh basis for Ontario, with a grid mix of ~60% nuclear averaged on a given year. This waste requires long-term storage of 500 to 1,000,000 yrs to be rendered 'safe' for all life. ☢️ ",
    },
    h_35: {
      cell: "H35",
      title: "PER Factors",
      message:
        "For 100% electric buildings in Canada, PHPP adds a PER of 1.5. 1.0 represents Site Energy or Site EUI. We would recommend entry of 1.0 UNLESS you are comparing your model to PHPP-generated results for side-by-side comparison.",
    },
    // Section 05 Emissions Data
    d_39: {
      cell: "D39",
      title: "Building Typology",
      message:
        "Select a Building Typology_x000a_Or select 'Modelled Value' if you have calclated it with external software. ",
    },
    //  Section 06 Renewable Energy Data
    i_41: {
      cell: "I41",
      title: "Externally Defined Value",
      message:
        "ONLY Select this option if Embodied Carbon must be calculated using an external tool. otherwise a guidance value will be calculated from the Building Construction Typology selected to the left. ",
    },
    m_43: {
      cell: "M43",
      title: "Default is 0",
      message:
        "Only enter if planned outdoor loads are known, ie. Exterior Lighting, Pumps, Heat-Tracing, Snow-Melting, etc. ",
    },
    // Section 07 Service or Domestic Hot Water Data
    d_49: {
      cell: "D49",
      title: "DHW/SHW Use Method (lpppd)",
      message:
        "PHPP Method: 62.5 Total, 25 DHW_x000a_NBC Method: 220 Total, 88 DHW_x000a_OBC Method: 275 Total, 110 DHW_x000a_Luxury: 400 Total, 160 DHW_x000a__x000a_By Engineer: Uses kWh value calculated externally",
    },
    e_49: {
      cell: "E49",
      title: "Litres/Per-Person/Day",
      message:
        "Enter a value for Total Water Per Day. If you are trying to match values from a water meter, divide the meter value by 365 and then again by #Occupants. ",
    },
    h_49: {
      cell: "H49",
      title: "Enter Percapita Metered Use",
      message:
        "Assume 220 litres/pp/day per NBC 9.36. Assume 40% of this is DHW or 88 litres/pp/day DHW. ",
    },
    e_50: {
      cell: "E50",
      title: "Occupancy-Dependent Calculation",
      message:
        "If non-Residential Occupancy Selected, this number will be used",
    },
    d_51: {
      cell: "D51",
      title: "DHW/SHW Heating Source",
      message:
        "Select DHW Energy Source from the drop-down options and enther the efficiency accordingly.",
    },
    d_52: {
      cell: "D52",
      title: "If Heatpump Selected",
      message: "EF can be greater than 100%, ie. COP 1.5 = 150%",
    },
    // ✅ k_52 RETIRED: Field removed after S07 efficiency consolidation (all fuel types now use d_52 slider)
    d_53: {
      cell: "D53",
      title: "Range of DWHR Efficiency",
      message:
        "0-75%, with 40% a common Residential Unit Efficiency_x000a_This is considered a high impact energy conservation measure for DHW systems with rapid ROI and decarbonization impacts. ",
    },
    e_54: {
      cell: "E54",
      title: "Gas Exhaust Energy",
      message:
        "Related to equipment efficiency, this takes the remainder of un-utilized energy in kWh and maps to a waste-flow. ie. 90% efficient equipment results in a 10% total net energy waste. Equipment efficienct is set at W.4 ",
    },
    g_54: {
      cell: "G54",
      title: "Gas Exhaust Energy",
      message:
        "Related to equipment efficiency, this takes the remainder of un-utilized energy in kWh and maps to a waste-flow. ie. 90% efficient equipment results in a 10% total net energy waste. Equipment efficienct is set at W.4 ",
    },
    h_54: {
      cell: "H54",
      title: "Gas Exhaust Energy",
      message:
        "Related to equipment efficiency, this takes the remainder of un-utilized energy in kWh and maps to a waste-flow. ie. 90% efficient equipment results in a 10% total net energy waste. Equipment efficienct is set at W.4 ",
    },
    l_54: {
      cell: "L54",
      title: "Gas Exhaust Energy",
      message:
        "Related to equipment efficiency, this takes the remainder of un-utilized energy in kWh and maps to a waste-flow. ie. 90% efficient equipment results in a 10% total net energy waste. Equipment efficienct is set at W.4 ",
    },
    // Section 08 IAQ & Atmosphere Control Data
    d_59: {
      cell: "D59",
      title: "Interior Heating Season RH% Average",
      message:
        "Enter the Interior Heating Season Average RH% when available. This presently has no impact on OBJECTIVE calculations.",
    },
    g_59: {
      cell: "G59",
      title: "Indoor State for the Latent Cooling Load",
      message:
        "The humidity the cooling system is CONTROLLED to - a setpoint, not a sensor reading. F280 50%: CSA F280's 9.3 g/kg (24 °C, 50% RH), the default. Target RH: the setpoint at the cooling season RH slider. Sets the latent load and which hours count as drier for free cooling. Rooms that run wetter than the target (kitchens, bathrooms) are a moisture and air-quality issue, not extra cooling energy.",
    },
    i_59: {
      cell: "I59",
      title: "Interior Cooling Season RH% Average",
      message:
        "The RH% the cooling system is controlled to in the cooling season. With the latent basis (G59) set to Target RH it sets the latent cooling load (CSA F280 Annex B, on the climate station's monthly humidity) and which hours count as drier for free cooling; with F280 50% those use 9.3 g/kg instead. It always feeds the RH air-quality check.",
    },
    d_60: {
      cell: "D60",
      title: "Biomass Guidance",
      message:
        "If a form of Biomass thermal energy has been selected, the emissions will be offset automatically here, since according to IPCC and Canadian LULUCF methodologies, Biomass emissions are calculated based on forest inventories, and not as a scope 1 emission.",
    },
    // Section 09 Internal Gains Data
    d_63: {
      cell: "D63",
      title: "Occupants",
      message:
        "Pre-populated for energy modelling from NECB 2020 Table A-8.4.3.2.(2)-A (m²/occupant by S02 Major Occupancy, or 2 persons per sleeping room per NBC/OBC 3.1.17.1.(1)(b) when Part 9 bedrooms are set)._x000a_Type any number here to override with your known or typical average occupancy (clear the cell to restore the code default). Full life-safety egress loads (NBC/OBC Table 3.1.17.1.) rarely occur continuously for energy modelling.",
    },
    l_63: {
      cell: "L63",
      title: "Bedrooms per Dwelling Unit (Part 9)",
      message:
        "Bedrooms in each dwelling unit. A Part 9 building - C-Residential, 3 storeys or less, footprint (area / storeys) 600 m2 or less, not modelled under SB-10, NECB or CaGBC (OBC Div. A 1.3.3.3.(1)) - is ventilated per OBC Table 9.32.3.3: each unit's principal fan by bedrooms, minimum-maximum L/s: 1: 16-24, 2: 18-28, 3: 22-32, 4: 26-38, 5: 30-45. V.1.4 checks the units x the minimum._x000a_From occupants: occupants per unit - 1, at least 1 (ASHRAE 62.1's 2 people for a studio or 1-bedroom unit, +1 per bedroom). More than 5: ASHRAE 62.1 (9.32.3.1.(1)).",
    },
    m_63: {
      cell: "M63",
      title: "Dwelling Units",
      message:
        "The dwelling units in the building (a duplex: 2). In a Part 9 building each has its own principal ventilation fan (OBC Table 9.32.3.3), so V.1.4 requires the units x each one's minimum. Blank: 1.",
    },
    g_63: {
      cell: "G63",
      title: "Occupied Hours",
      message:
        "0 = Typically Unoccupied_x000a_8 = Typical Biz. Hours_x000a_10 = Extended Biz. Hours_x000a_12 = Typical Res. Profile_x000a_16 = WFH Profile_x000a_24 = Intensive Use Profile",
    },
    d_64: {
      cell: "D64",
      title: "Average Daily Metabolic Rate",
      message: "Activity Levels lookup: Schedules tab, per ASHRAE values. ",
    },
    d_65: {
      cell: "D65",
      title: "Default determined by Occupancy",
      message: "Default determined by Occupancy",
    },
    d_66: {
      cell: "D66",
      title: "Default is 1.5",
      message: "Default is 1.5",
    },
    d_67: {
      cell: "D67",
      title: "Equipment: the building's loads beyond its plug loads",
      message:
        "Set by the occupancy, the Equipment Spec and Elevators (the v3.046 SCHEDULES table: NREL ComStock, CBECS, RECS, NRC/NECB, ASHRAE). In a residential building it stands for the loads outside the suites: corridors, parking, amenity spaces, elevators. The suites' own appliances are in the plug loads, as the NECB's receptacle load for dwelling units includes them.",
    },
    g_67: {
      cell: "G67",
      title: "Efficient or Regular Energy Spec",
      message:
        "Select whether this is a Low Energy Specification or Regular Energy",
    },
    d_68: {
      cell: "D68",
      title: "Include Elevator Load",
      message:
        "Select Yes or No to indicate whether an elevator forms part of the Equipment load.",
    },
    g_68: {
      cell: "G68",
      title: "Gains Schedule",
      message:
        "NECB by occupancy: S09's gains follow the NECB 2020 operating schedule (Tables A-8.4.3.2.(1)) of the major occupancy: A-Assembly and E-Mercantile C, B1 and B2 H, B3 J, C-Residential G, D-Business and F-Industrial A. Receptacles and occupants by hour; the lighting by hour, and for dwellings (G, J) only while it is dark at the location's latitude. The year's energy is S09's own; the schedule sets when it falls. Flat: every hour alike, as ASHRAE 140's test cases state their gains.",
    },
    d_72: {
      cell: "D72",
      title: "The Code's Load",
      message:
        "A Part 9 house (residential, under the NBC's tiers or OBC SB-12): the NBC 2025 Table 9.36.6.4 average load of its dwelling units over the conditioned area (767 W for a house; 468 W for each dwelling unit where Dwelling Units is 2 or more). Any other building: the peak receptacle load of the NECB 2020 building type its occupancy is read as (Table A-8.4.3.2.(2)-A: Multi-unit residential 5 W/m², Office 7.5, Retail area 2.5, ...). For comparison only.",
    },
    h_72: {
      cell: "H72",
      title: "The Code's Figure",
      message:
        "The code's year for this building. NBC 9.36.6.4.(4): Table 9.36.6.4's day, every day, per dwelling unit: occupants, lighting and appliances together (6,722 kWh for a house, 4,097 kWh a dwelling unit); the 3.58 W/m² of common space is left out, as S09 states no such area. NECB 2020: the type's receptacle load on its operating schedule's receptacle hours (Schedule G: 10.6 h a day), plus S09's lighting density on the schedule's lighting hours (G: 5.6 h a day), over the conditioned area. For comparison only: S09's own totals are its energy, since the utility bills support them (S09-SCHEDULES S1).",
    },
    m_72: {
      cell: "M72",
      title: "S09 ÷ the Code",
      message:
        "S09's own as a share of the code's figure, like for like: against the NECB, S09's plug, lighting and equipment (h_70); against the NBC, those and the occupants' sensible heat, which the NBC's load includes. Above 100 % where S09 counts more: more occupied hours than the schedule's, or the equipment row's loads outside the suites.",
    },
    // Section 10 Solar Gains Data
    d_73: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D73",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_73: {
      cell: "E73",
      title: "Select an Orientation",
      message:
        "This determines gains based on the Solar Gains Factor in Column 'M'",
    },
    f_73: {
      cell: "F73",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    m_73: {
      cell: "M72",
      title: "Gains Factor Derivation",
      message:
        "From Hourly Modelling for Toronto Latitude: 0.5 SHGC at Mid-wall placement self-shading and 40% DST and 52% TST Assumed",
    },
    d_74: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D74",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_74: {
      cell: "E74",
      title: "Select an Orientation",
      message:
        "This determines gains based on the Solar Gains Factor in Column 'M'",
    },
    f_74: {
      cell: "F74",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    d_75: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D75",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_75: {
      cell: "E75",
      title: "Select an Orientation",
      message:
        "This determines gains based on the Solar Gains Factor in Column 'M'",
    },
    f_75: {
      cell: "F75",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    d_76: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D76",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_76: {
      cell: "E76",
      title: "Select an Orientation",
      message:
        "This determines gains based on the Solar Gains Factor in Column 'M'",
    },
    f_76: {
      cell: "F76",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    d_77: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D77",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_77: {
      cell: "E77",
      title: "Select an Orientation",
      message:
        "This determines gains based on the Solar Gains Factor in Column 'M'",
    },
    f_77: {
      cell: "F77",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    d_78: {
      //generic opening input tooltip, copy down to d_74 thru d_78
      cell: "D78",
      title: "Enter an Area in m²",
      message:
        "Aggregate Area value of Openings by Type, for each orientation in m². Measured from Rough Opening Dimensions",
    },
    e_78: {
      cell: "E78",
      title: "Select an Orientation",
      message:
        "This determines average radiant gains based on the Solar Gains Factor in Column 'M'. Skylights are considered 'flat' (75kWh/m2/yr). If skylights are pitched Southwards, this Gains Factor may be closer to 100 kWh/m2/yr. ",
    },
    f_78: {
      cell: "F78",
      title: "Solar Heat Gain Coefficient",
      message:
        "0.5 = 50% Gain Permitted (Default)_x000a_Higher Numbers Increase Solar Heat Gain (Reduces Heating)_x000a_Lower Numbers Reduce Solar Heat Gain (Reduces Cooling)",
    },
    d_80: {
      cell: "D80",
      title: "A Note on Methods:",
      message:
        "ISO 52016-1: TED is the monthly ISO 52016-1 heating need on the location's climate station; the gains' utilisation follows each month's gain-to-loss ratio and the building's mass (S05 typology)_x000a_ISO 52016-1 Hourly: TED is the hourly heating need, the station's year hour by hour, the building's mass storing the sun or the house floating warm, vented when the outdoor air is cooler than the Cooling Setpoint (S03) and Venting (beside it) is On; the cooling need is hour by hour too, its own year, run with the windows closed where S13 has a cooling system_x000a_NRC: 0% = Intermittent Occupancies_x000a_NRC: 40% = Light-Wood Framed Buildings_x000a_NRC: 50% = Light-Wood Buildings + Transfer Strategies_x000a_NRC: 60% = Massive Buildings + Transfer Strategies_x000a_PH Method: Approximation of PHPP",
    },
    d_80b: {
      cell: "K80",
      title: "Venting",
      message:
        "The occupant who opens the windows, read by the ISO 52016-1 Hourly method only. On (the default): above the Cooling Setpoint (S03 h_24), when the outdoor air is cooler, the windows open and the surplus heat is lost, not stored, as in real buildings; the utility bills test it. Off: no window opens, as ASHRAE 140's test building, whose heating runs have no window opening; the sun's surplus stays in the house and its mass._x000a__x000a_It acts on the heating year, and on the cooling year of a model with no cooling system (S13 M.3.0, No Cooling). A model with a cooling system runs its cooling year with the windows closed, whatever is chosen here.",
    },
    g_80: {
      cell: "G80",
      title: "A Note on Methods:",
      message:
        "ISO 52016-1 (monthly or hourly): calculated, the year's usable share of the heating months' gains_x000a_NRC: 40-60% for Canadian Light-Wood Framed Buildings_x000a_PHPP: Calculated (use for PH projects). _x000a__x000a_Intermittent Occupancy and Low Mass buildings should enter 0%_x000a_High Mass Buildings with regular occupancy can use 60%",
    },
    d_42: {
      cell: "D42",
      title: "Thermal Mass, Modelled Value",
      message:
        "The building's heat capacity per m² of conditioned floor, kJ/(m²K), read by the ISO 52016-1 balances (monthly and hourly) when the Typology is Modelled Value, in place of a class_x000a_The classes: Very Light Framing 80, Pt.9 Res. Stick Frame 110, Medium 165, Pt.3 Concrete 260_x000a_From ABCD: the sum, layer by layer, of the materials on the room side of the insulation, plus the interior partitions and floors, over the floor area_x000a_Accepted: above 10 (the air and furnishings alone) and at most 1000; ISO 13790's Very Heavy class is 370. A figure in J/m²K is refused",
    },
    d_42b: {
      cell: "D42b",
      title: "Partitions + Demising",
      message:
        "The walls inside the envelope: m² of partition and demising wall face (one face of each wall) per m² of conditioned floor, read by the ISO 52016-1 Hourly method only. The hourly balance adds their surface, both faces (E.3.9), to the room, where the air and the sun through the glass meet it. Surface only: the building's heat capacity stays the Typology's class or the Modelled Value above._x000a_0 (the default): no interior walls, as every hourly year before this input_x000a_A traced four-storey apartment building: 1.5 (partitions 0.8, demising 0.7)_x000a_ASHRAE 140's test house: 0.67_x000a_From Take Off: the partition and demising runs' length x height, less their openings, over the floor area",
    },
    d_82: {
      cell: "J82",
      title: "Opaque Solar Absorptance",
      message:
        "0.60 = 60% of the sun striking the walls, roofs and gables is absorbed (Default, ISO 52016-1)_x000a_The share the opaque outer faces absorb; the rest is reflected. One value for the building._x000a_Light colours (white, light grey): 0.2-0.3_x000a_Mid colours, weathered wood, brick: 0.5-0.7_x000a_Dark colours (black, dark roofing): 0.8-0.95_x000a_Higher numbers add solar heat through the opaque assemblies: Increases Cooling, and Reduces Heating on the ISO 52016-1 method (G.3)",
    },
    i_82b: {
      cell: "I82b",
      title: "Opaque Envelope, Sun less Sky",
      message:
        "The sun absorbed by the walls and roofs that reaches the room, less the heat their outer faces radiate to the sky, over the months that need heat_x000a_Counted by the Monthly engine among the gains (in G.3 Total Gains), from G.5's Opaque Absorptance, each face's U-value and area, and the station's sun_x000a_Below zero where the sky takes more than the sun gives_x000a_0 under the Static engine, whose degree-day method does not count it, and under the Hourly engine, which carries both inside its losses",
    },
    o_84: {
      cell: "O84",
      title: "Thermal Phase Lag",
      message:
        "Calculated Time in Hours for Interior to Reach Exterior Temperature in Heating and Cooling Peaks w/o Mechanical Intervention",
    },
    // Section 11 Building Envelope Data
    d_96: {
      cell: "D96",
      title: "B.11 Interior Floors",
      message:
        "This input value DOES NOT participate in heatloss calculations, and includes conditioned and non-conditioned area ONLY as a denominator for Embodied Carbon Intensity metrics and standards in E.3.2. ",
    },
    d_97: {
      cell: "D97",
      title: "TB Penalty",
      message:
        "A gross factor on the envelope's conductance: construction quality, details the assemblies leave out (over-framed corners), fasteners. An assembly or opening from the Builders already carries its own framing or frame: don't count it again here. Without detailed assemblies, it is the catch-all for the level of effort to mitigate thermal bridges, typically 5-70 %. For PH projects, at least 5 %.",
    },
    j_98: {
      cell: "J98",
      title: "Total % Excludes B.12 TB Penalty", //understand why these fail per console
      message: "",
    },
    l_98: {
      cell: "L98",
      title: "Total % Excludes B.12 TB Penalty", //understand why these fail per console
      message: "",
    },
    // Section 12 Volume and Surface Metrics
    d_103: {
      cell: "D103",
      title: "Select Stories",
      message:
        "Up to 3 stories per NRC Test Data. 4-6 storey options are theoretical extrapolations._x000a_(https://building-performance.org/bpa-journal/ach50-achnat/)",
    },
    g_103: {
      cell: "G103",
      title: "Exposure Level",
      message:
        "Select a level of wind exposure to simulate air-leakage effects due to pressure.",
    },
    j_104: {
      cell: "J104",
      title: "Checksum",
      message:
        "Just running value totals from tables rather than aggregate-U-value based healtloss totals. ",
    },
    l_104: {
      cell: "L104",
      title: "Total Excludes B.12 TB Penalty",
      message: "",
    },
    d_105: {
      cell: "D105",
      title: "Conditioned Volume ",
      message:
        "Measure this conditioned volume as bounded by the interior-most faces of all walls, roofs, floors facing Ae and Ag. Treat entire building as one-zone, including conditioned basements.",
    },
    d_108: {
      cell: "D108",
      title: "A.2 NRL50 * Ae",
      message:
        "Select an Airtighness Level. 'Measured' will override defined targets from NECB/NBC. A-suffix = Guarded or Multi-Zone method, B-Suffix = Unguarded or One-Zone method per NBC 9.36.6.4. Use 'Measured' for Part 3 Buildings.",
    },
    g_109: {
      cell: "G109",
      title: "Calculation Dependency",
      message:
        "This field will not form part of calculations unless B.18.1 'Measured' is selected as the _x000a_Method. ",
    },
    h_109: {
      cell: "H109",
      title: "Calculation Dependency",
      message:
        "This field will not form part of calculations unless B.18.1 'Measured' is selected as the Method. ",
    },
    g_110: {
      cell: "G110",
      title: "n-Factor Description",
      message: "Naturalizes air leakage from pressure test results_x000a__x000a_LBL's N-factor (M. H. Sherman, Energy and Buildings 10, 1986): the climate station's own ratio N₀ (B.18.5.2), corrected for storeys (1 to 3) and shielding. Beyond 3 storeys the values continue Sherman's step, as the TEUI workbook's did, not Sherman's own: a taller building's infiltration turns on its stack effect, from its height, shafts and separations",
    },
    i_110: {
      cell: "I110",
      title: "N₀, the station's leakage-infiltration ratio",
      message: "Set by the location, not by the user: Sherman's Eq. 11 (N₀ = 14 / the year's mean specific infiltration of the LBL model) on the hourly temperature and wind of the nearest airport station (open-site wind, as Sherman's own data was; a NASA POWER location its own year). Not a thermal or climate zone. Windy, cold sites (the prairies, the Arctic) are lowest, so infiltrate most; calm, mild ones highest",
    },
    j_110: {
      cell: "J110",
      title: "Climate Zone per n-Factor Table",
      message:
        "Most of Canada uses Zone 2. _x000a_Southern SK & MB use Zone 1. _x000a_Southern BC uses Zone 3. _x000a_refer to Map on NRL50 n-Factors tab if uncertain",
    },
    // Section 13 Mechanical Loads
    d_113: {
      cell: "D113",
      title: "Select Primary Heating System",
      message:
        "Select Electric, Heatpump or Gas and note defined efficiency inputs (HSPF or AFUE). Electricity is assumed 100% efficient. ",
    },
    d_113b: {
      cell: "D113b",
      title: "Heat Delivery",
      message:
        "How the heating gives its heat to the room, read by the ISO 52016-1 Hourly method only. Each method gives a share of its output to the room air (M.1.8); the rest is radiant, onto the floor, walls, ceiling and glass, which warm the air in turn and lose a little more to the outdoors._x000a_Forced Air 100%_x000a_Convectors (hydronic or electric baseboard) 90%_x000a_Column Radiators 80%_x000a_Panel Radiators 70%_x000a_Radiant Slab 50% (the default)_x000a_Radiant Ceiling or Wall Panel 33%_x000a_High-Temperature Radiant 10%_x000a_Shares after CIBSE Guide A's table of heat emitters, to be confirmed. ASHRAE 140's test houses state Forced Air.",
    },
    f_113: {
      cell: "F113",
      title: "HSPF Dictates COP, CEER",
      message:
        "Enter Value Required by Reference Standard. Typ. range is 7-14. Only applies when 'Heatpump' Option is Selected from the dropdown to the left. _x000a__x000a_You may use the HSPF or HSPF2 equipment rating, noting HSPF2 is ~0.85 of HSPF due to harsher test conditions. This value an outsized influence on TEUI - Choose Well!",
    },
    d_116: {
      cell: "D116",
      title: "Select Cooling System",
      message:
        "Heatpump Heats & Cools: the M.1.0 heat pump also cools, at M.1.3 COPcool derived from its HSPF (offered only when M.1.0 is Heatpump)._x000a_Separate Cooling: a cooling unit of its own, at M.3.3 COPcool - beside any heating system, including a heat pump that only heats. M.3.3 starts at the Reference Standard's minimum; enter the unit's nameplate COPcool._x000a_No Cooling: no cooling provided - the cooling load stands, unmet._x000a__x000a_Under the Hourly engine a model with a cooling system runs its cooling year with the windows closed; No Cooling vents as S10's Venting (G.3.1) says, and the load that remains stands.",
    },
    d_118: {
      cell: "D118",
      title: "Sensible Recovery Efficiency (SRE) - Typ. Range 50-90%",
      message:
        "The HRV/ERV's SENSIBLE heat-recovery efficiency from the CAN/CSA-C439 low-temperature test, as published in the manufacturer's literature or HVI's Certified Home Ventilating Products Directory - the figure Canadian codes regulate (NBC 2025 9.36.3.9.(3): at least 60% at 0°C, and also at least 55% at -25°C where the January 2.5% design temperature is below -10°C). Enter the listing at the test temperature your climate requires, at the design ventilation rate. Not a Passive House 'heat recovery rate' (a different test), and not the ERV's moisture recovery (the LRE, row V.3.1). Refer to Reference Standard Requirements.",
    },
    g_118: {
      cell: "G118",
      title: "Select Ventilation Method",
      message:
        "Volume Constant: Volume Rate 24/7_x000a_Volume by Schedule: Volume Rate * Schedule_x000a_Occupant: Occupant Rate 24/7_x000a_Occupant by Schedule: Occupant Rate * Schedule _x000a_(aka. Demand-Based, typ. CO2 Monitored)",
    },
    l_118: {
      cell: "L118",
      title: "ACH Value (Outdoor Air)",
      message:
        "Pre-populated from Canadian Building Code outdoor-air tables (rounded up to 2 dp):_x000a_• Part 9 residential (≤3 storeys, footprint ≤600 m², not SB-10/NECB/CaGBC, ≤5 bd): OBC 2024 / NBC 2025 Table 9.32.3.3 — units × [16, 18, 22, 26, 30] L/s for 1–5 bd, converted via × 3.6 ÷ volume. Note CAN/CSA-F326 sizes room-by-room (10 L/s master bedroom + 5 L/s per other bedroom/habitable room/bath + basement) and governs >5 bd or custom designs — override directly if using an F326 room-by-room total._x000a_• Part 3 buildings: OBC 2024 / NBC 2025 Art. 6.3.1.1.(2) (ANSI/ASHRAE 62.1-2016 Table 6.2.2.1 Vbz = Rp × occupants + Ra × area), consuming NECB 2020 Table A-8.4.3.2.(2)-A default occupants when S09 is unset._x000a_Engineer's scope of practice: defaults and guidance only — type any value to override; clear the cell to restore the code default._x000a_Reference total supply air-change ranges (recirculated + OA, ASHRAE 90.1 / HVAC guidance, NOT 100% outdoor air): Offices 4–6, Schools 3–6, Retail 3–5, Healthcare 6–15; Residential OA 0.35–1.0.",
    },
    d_119: {
      cell: "D119",
      title: "Ventilation Guidance (L/s per person)",
      message:
        "L/s per person multiplies by S09 Occupants. Pre-populated from Canadian Building Code outdoor-air tables (rounded up to 2 dp), independent of ACH (V.1.3):_x000a_• Part 9 residential (OBC 2024 / NBC 2025 Table 9.32.3.3): the code minimum is units × bedroom-fan minimum (tied to dwelling units/bedrooms, NOT occupants), so this cell shows the equivalent per-occupant rate (units × fan_min ÷ occupants) to deliver the Part 9 unit total. Note CAN/CSA-F326 room-by-room capacities (10 L/s master + 5 L/s other rooms) may differ — override directly if designing to F326._x000a_• Part 3 buildings (OBC 2024 / NBC 2025 Art. 6.3.1.1.(2) / ANSI/ASHRAE 62.1-2016): Vbz ÷ occupants (Rp + Ra × area ÷ occupants), consuming NECB 2020 Table A-8.4.3.2.(2)-A default occupants when S09 is unset._x000a_Engineer's scope of practice: defaults and guidance only — type any value to override; clear the cell to restore the code default._x000a_Legacy guidance: 8.33 L/s/person default, 12.5 L/s/person best practice.",
    },
    m_119: {
      cell: "M119",
      title: "Outdoor Air: Delivered / Required",
      message:
        "The outdoor air the system delivers while the building is occupied, against what the code requires of this building - OBC 2024 / NBC 2025 Art. 6.3.1.1.(2), ANSI/ASHRAE 62.1-2016 Ventilation Rate Procedure: Rp x occupants + Ra x floor area, for the S02 Space Type._x000a_Delivered: ACH x volume / 3.6 for the Volume methods, l/s per person x occupants for the Occupant methods. A schedule does not enter - the minimum applies while occupied._x000a_A Part 9 building (C-Residential, 3 storeys or less, footprint 600 m2 or less, not under SB-10, NECB or CaGBC) is checked against its own rule instead: OBC Table 9.32.3.3 - the dwelling units x each one's fan minimum for its bedrooms (G.1.1)._x000a_100% or more passes.",
    },
    e_118: {
      cell: "E118",
      title: "Heat Recovery Type",
      message:
        "HRV: recovers sensible heat only (the SRE). ERV: also recovers moisture - enter its rated Latent Recovery Efficiency in the ERV LRE field (row V.3.1, beside the Latent Load Factor), from the unit's HVI / CSA C439 data sheet. Only an ERV reduces the latent cooling load.",
    },
    i_122: {
      cell: "I122",
      title: "Latent Load Method",
      message:
        "Moisture the cooling must remove: from humid outdoor air brought in, and from people. F280: counted; equipment sizing gives an ERV no credit. OBJECTIVE: counted; equipment sizing credits the ERV. ASHRAE 140: not counted; cooling removes heat only (Section 12.2.1.13). F280 and OBJECTIVE give the same energy use and differ only in equipment size.",
    },
    l_122: {
      cell: "L122",
      title: "ERV Latent Recovery Efficiency (LRE)",
      message:
        "The ERV's rated latent recovery (moisture transfer) at the cooling test condition, from its HVI / CSA C439 data sheet. Reduces the ventilation's latent load by this share. Active only when the recovery type is ERV and the latent method counts moisture (not ASHRAE 140). A MOISTURE figure for the cooling season: not the SRE (sensible heat, rated at the 0°C / -25°C heating tests), and not a winter moisture-transfer rating.",
    },
    l_123: {
      cell: "L123",
      title: "ATRE, Adjusted Total Recovery Efficiency (F280)",
      message:
        "The HRV/ERV's apparent adjusted total recovery efficiency at the cooling design test, %, from its CAN/CSA-C439 (HVI) data sheet. F280 Cl. 6.2.7 reduces the design ventilation heat gain by it: PVC x DTDc x 1.2 x (1 - ATRE); 0 when none is reported (F280's default; Annex H.3's HRV is 0). It sizes only (S21); the annual cooling credits recovery by the SRE, and the ERV's latent by its LRE.",
    },
    l_119: {
      cell: "L119",
      title: "Summer Boost",
      message:
        'Multiplies the mechanical ventilation rate in the cooling season, on the hours when outdoor air is cooler and drier than indoors, as an automated economiser would. This is free cooling: it reduces the cooling need and never adds load. It has no effect on heating. "None" means no free cooling beyond ordinary ventilation. Passive and stack venting, whether controlled by users or Building Automation Systems (BAS) such as clerestory-window exhaust, is not modelled here._x000a__x000a_Under the Hourly engine it acts hour by hour: where the room is above the Cooling Setpoint (S03 h_24) and the outdoor air is cooler and drier than inside, the heat recovery is bypassed first, then the extra flow of the boost runs, and the cooling takes what remains.',
    },
    k_120: {
      cell: "K120",
      title: "Unoccupied Ventilation Setback %",
      message:
        "Per Engineer. Reduces the ventilation rate in unoccupied hours by this %: 90% = the unoccupied hours (beyond S09's Occupied Hours per Day) ventilate at 10% of the occupied rate; 100% = no ventilation when unoccupied; 0% = the full rate every hour. Read by the two by-Schedule methods (V.1.1); the Constant methods ventilate every hour at the full rate.",
    },
    d_121: {
      cell: "D121",
      title: "Ventilation Heating Load",
      message:
        "Heating Season Fresh Air Load: This is the burden of heating system load related to bringing in ventilation air from outside that is both colder than, and less humid than indoor air, and so has both sensible and a latent cooling load components. Mitigated by MVHR Efficiency %.",
    },
    d_122: {
      cell: "D122",
      title: "Ventilation Cooling Load",
      message:
        "aka. Incomining Cooling Season Ventilation Load from Outside Air. aka. Fresh Air Load: This is the burden of heat gain related to bringing in ventilation air from outside that is both warmer than, and more humid than indoor air, and so has both sensible and a latent cooling load components. ",
    },
    d_123: {
      cell: "D123",
      title: "Ventilation Heat Removal",
      message:
        "This is the amount of thermal energy that can be dumped by ventilation alone, noting what goes out must come in. Free cooling design optimizes ventilation overnight when outdoor air is generally less humid and cooler, flushing warm, humid air building from daytime activity. Consider NOT setting back ventilation rate overnight for cooling season to maximize this benefit. ",
    },
    m_124: {
      cell: "M124",
      title: "Negative Values",
      message:
        "Negative Days Active Cooling Rewuired simply means no days require mechanical cooling - Passive Strategies for Free Cooling ie. Night-time ventilation *MAY* be adequate.",
    },
    // Section 14 TEDI & TELI
    m_141: {
      cell: "M141",
      title: "Assume $0.122 (Ontario)",
      message:
        "Adjust for Different Regions, be sure to add any tax & delivery to totals. ",
    },
    // Section 15 TEUI
    d_142: {
      cell: "D142",
      title: "Capital Cost Premium",
      message:
        "Add here the capital cost premium for Heatpump vs. Conventional Equipment",
    },
    // Section 18 Parallel Coordinates - Optimization Buttons
    s18_decarbonize: {
      cell: "S18",
      title: "Decarbonize",
      message:
        "Eliminate Scope 1 Emissions (on-site fuel combustion) by switching fossil fuel systems for Service Hot Water (SHW) and Space Heat to Heat pumps._x000a__x000a_SHW → Heatpump 300%, Heating → Heatpump HSPF 12.5",
    },
    s18_optimize: {
      cell: "S18",
      title: "Optimize",
      message:
        "Apply balanced cost/performance optimization with moderate efficiency improvements. Improves envelope, ventilation, and system efficiencies to practical high-performance levels. Will not remove or 'Decarbonize' any existing fossil-fuel burning equipment, but will upgrade systems if they are gas or are already electrified._x000a__x000a_SHW 300%, DWHR 50%, Heating HSPF 12.5 (if Heatpump) or AFUE 98% (if Gas), MVHR 85%, TB 20%, nGains 60%, ACH50 1.00",
    },
    s18_super_optimize: {
      cell: "S18",
      title: "Super Optimize",
      message:
        "Apply aggressive multi-objective optimization with high efficiency improvements. Pushes Ventilation, and System Efficiencies to near-maximum practical levels._x000a__x000a_SHW 400%, DWHR 70%, Heating HSPF 15 or AFUE 98%, MVHR 95%, TB 10%, nGains PHPP, ACH50 0.60",
    },
    s18_passivhaus: {
      cell: "S18",
      title: "PassivHaus-ify",
      message:
        "Apply PassivHaus-level optimization targeting PER ≤ 120 kWh/m²/yr (may not be met w/o RSI increases). Applies maximum efficiency equipment improvements with low 5% thermal bridge penalty. Future enhancement: loop to arrive at PER targeting._x000a__x000a_SHW 400%, DWHR 70%, Heating HSPF 15 or AFUE 98%, MVHR 95%, TB 5%, nGains PHPP-method, ACH50 0.60",
    },
  };
  // End of VALIDATION_TOOLTIPS

  class TooltipManager {
    constructor() {
      this.tooltips = VALIDATION_TOOLTIPS;
      this.initialized = true;
      this.enabled = localStorage.getItem("tooltipsEnabled") !== "false"; // Default to enabled
    }

    /**
     * Get tooltip data for a specific field
     * @param {string} fieldId - Field ID (e.g., "d_12", "h_14")
     * @returns {object|null} Tooltip data or null if not found
     */
    getTooltip(fieldId) {
      return this.tooltips?.[fieldId] || null;
    }

    /**
     * Apply tooltip to an HTML element
     * @param {HTMLElement} element - The input/select/button element
     * @param {string} fieldId - Field ID to look up tooltip
     * @param {object|boolean} config - True to use JSON data, or custom tooltip object
     */
    applyTooltip(element, fieldId, config = true) {
      if (!element) {
        console.warn(
          `[TooltipManager] No element provided for field: ${fieldId}`
        );
        return;
      }

      let tooltipData;

      // Use custom tooltip or load from JSON
      if (config === true) {
        tooltipData = this.getTooltip(fieldId);
      } else if (typeof config === "object" && config !== null) {
        tooltipData = config;
      }

      if (!tooltipData) {
        return;
      }

      // Clean Excel newlines (_x000a_ → <br>)
      const cleanMessage = (tooltipData.message || "")
        .replace(/_x000a_/g, "<br>")
        .trim();

      if (!cleanMessage) {
        console.warn(
          `[TooltipManager] Empty tooltip message for field: ${fieldId}`
        );
        return;
      }

      // Apply Bootstrap popover attributes
      element.setAttribute("data-bs-toggle", "popover");
      element.setAttribute("data-bs-trigger", "hover focus");
      element.setAttribute("data-bs-placement", "top");
      element.setAttribute("data-bs-html", "true");
      element.setAttribute("data-bs-title", tooltipData.title || "Info");
      element.setAttribute("data-bs-content", cleanMessage);

      // Initialize Bootstrap popover
      try {
        const popover = new bootstrap.Popover(element, {
          delay: { show: 500, hide: 100 },
          container: "body",
          sanitize: false, // Allow HTML content
        });

        // If tooltips are currently disabled, disable this popover immediately
        if (!this.enabled) {
          popover.disable();
        }
      } catch (error) {
        console.error(
          `[TooltipManager] Error initializing popover for ${fieldId}:`,
          error
        );
      }
    }

    /**
     * Apply tooltips to all fields in a section based on field definitions
     * @param {object} sectionRows - Section row definitions with cells containing fieldId and tooltip properties
     */
    applyTooltipsToSection(sectionRows) {
      if (!this.initialized) {
        console.warn(
          "[TooltipManager] Tooltips not loaded yet. Call loadTooltips() first."
        );
        return;
      }

      let appliedCount = 0;

      Object.entries(sectionRows).forEach(([rowKey, row]) => {
        if (rowKey === "header" || !row.cells) return;

        Object.entries(row.cells).forEach(([colKey, cell]) => {
          if (cell.fieldId && cell.tooltip) {
            // Find the DOM element (fields use data-field-id attribute, not id)
            const element = document.querySelector(
              `[data-field-id="${cell.fieldId}"]`
            );

            if (element) {
              this.applyTooltip(element, cell.fieldId, cell.tooltip);
              appliedCount++;
            }
          }
        });
      });
    }

    /**
     * Initialize all Bootstrap popovers on the page
     * Call this after DOM is fully rendered
     */
    initializeAllPopovers() {
      const popoverTriggerList = [].slice.call(
        document.querySelectorAll('[data-bs-toggle="popover"]')
      );

      popoverTriggerList.map(popoverTriggerEl => {
        return new bootstrap.Popover(popoverTriggerEl, {
          delay: { show: 500, hide: 100 },
          container: "body",
          sanitize: false,
        });
      });
    }

    /**
     * Enable tooltips globally
     */
    enableTooltips() {
      this.enabled = true;
      localStorage.setItem("tooltipsEnabled", "true");

      // Enable all existing popovers
      document
        .querySelectorAll('[data-bs-toggle="popover"]')
        .forEach(element => {
          const popover = bootstrap.Popover.getInstance(element);
          if (popover) {
            popover.enable();
          }
        });
    }

    /**
     * Disable tooltips globally
     */
    disableTooltips() {
      this.enabled = false;
      localStorage.setItem("tooltipsEnabled", "false");

      // Disable all existing popovers
      document
        .querySelectorAll('[data-bs-toggle="popover"]')
        .forEach(element => {
          const popover = bootstrap.Popover.getInstance(element);
          if (popover) {
            popover.hide();
            popover.disable();
          }
        });
    }

    /**
     * Toggle tooltips on/off
     * @returns {boolean} New state (true = enabled, false = disabled)
     */
    toggleTooltips() {
      if (this.enabled) {
        this.disableTooltips();
      } else {
        this.enableTooltips();
      }
      return this.enabled;
    }

    /**
     * Check if tooltips are currently enabled
     * @returns {boolean}
     */
    isEnabled() {
      return this.enabled;
    }
  }

  // Create and export singleton instance
  window.TEUI = window.TEUI || {};
  window.TEUI.TooltipManager = new TooltipManager();
})(window);
