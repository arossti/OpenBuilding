/**
 * SankeyLinks.js - S16's Sankeys as ONE TABLE: every node and every link of the heating and the cooling
 * diagram, each link keyed by the GRAPH ID its value is read from (docs/workplans/O5-SANKEY-ENGINES.md, T1;
 * ABCD-O5 section 6, W2). Data, and the reading of it into nodes and links; no drawing.
 *
 * Section16.js and Section16C.js draw what build() returns, and ABCD's port reads the same table
 * (SankeyLinks.TABLE is plain data: strings, numbers, lists). The Sankey holds no arithmetic of its own: a
 * link's value is the graph's, for the model on screen, so the diagram follows the Engine menu wherever the
 * rows it reads do.
 *
 * THE TABLE
 *   conditions   a named test on a graph id's value: { read, in: [...] }
 *   names        the graph id an opening row's facing is read from
 *   heating, cooling   a diagram:
 *     least      the least value a link is drawn at (heating 0.0001 kWh, so every link keeps its place;
 *                cooling 0)
 *     nodes      in the diagram's order: { key, name, color }. optional: in the diagram only where a link
 *                that is drawn names it. A node of a ROW has no name of its own:
 *                `named` gives the row ({ opening: its S10 number, by: "s10" | "s11" } or { opaque: its S11
 *                number, suffix }) and the name is the row's as S10 / S11 show it ("G.8.1 Window · N",
 *                "B.5 Wall above grade · Avg"). shownWhen: hidden unless one of the conditions holds.
 *     links      in the diagram's order: { id, from, to, read }, from and to node keys, read the graph id.
 *                  when / unless   a condition: where it fails the link stays, at the least
 *                  readWhen        { condition: another graph id } read instead while the condition holds
 *                  only            "positive": drawn only where the value is over 0 (or over `above`);
 *                                  "negative": only where under 0, at its size. Else always drawn, never
 *                                  under the least.
 *                  list            cooling: "gained" then "removed", the order the diagram lists them in
 *     rows       the rows AFTER the first of each kind (Openings.js: a second door, a sixth window, a fourth
 *                above-grade row ...), one rule for each row that shows: `over` "openings" | "opaque", and
 *                its `parts`, each a node and its link, their keys, ids and graph ids filled from the row
 *                ({s10}, {s11}, {id}). A part with `group` is for rows of that group; `otherwise` is drawn
 *                only where no part before it was.
 *     emissions  heating only, drawn with Show Emissions: kg CO2e read from the graph, drawn in grams
 *                (`scale`); `sum` is the sum of the links named, as drawn.
 */
(function () {
  window.TEUI = window.TEUI || {};

  const TABLE = {
    conditions: {
      heatingFuel: { read: "mechanical.heating.systemType", in: ["Gas", "Oil"] }, // S13 d_113
      hotWaterFuel: { read: "waterHeating.systemType", in: ["Gas", "Oil"] }, // S07 d_51
    },
    names: { openingFacing: "radiantGains.row{s10}.orientation" }, // S10 e_

    // ============================================================================================
    // HEATING: gains and the heating delivered in, losses out
    // ============================================================================================
    heating: {
      least: 0.0001,
      nodes: [
        { key: "building", name: "Building", color: "#4A96BA" },
        { key: "occupants", name: "G.1.2 Occupant Gains", color: "#FF8C00" },
        { key: "equipment", name: "G.2 Plug Light Equipment", color: "#A5D3ED" },
        { key: "shwDemand", name: "W.5.2 SHW Net Demand", color: "#BE343D" },
        { key: "gain:74", named: { opening: "74", by: "s10" }, color: "#F9DF4B" },
        { key: "gain:75", named: { opening: "75", by: "s10" }, color: "#F9DF4B" },
        { key: "gain:76", named: { opening: "76", by: "s10" }, color: "#F9DF4B" },
        { key: "gain:77", named: { opening: "77", by: "s10" }, color: "#F9DF4B" },
        { key: "gain:73", named: { opening: "73", by: "s10" }, color: "#F9DF4B" },
        { key: "sink", name: "M.2.1.S Sink (Air/Ground)", color: "#D4B26F" },
        { key: "energyInput", name: "M.2.1.D Energy Input", color: "#A9D7F2" },
        { key: "ted", name: "Thermal Energy Demand", color: "#BFA586" },
        { key: "loss:85", named: { opaque: "85" }, color: "#8FAFA6" },
        { key: "loss:86", named: { opaque: "86" }, color: "#8FAFA6" },
        { key: "loss:87", named: { opaque: "87" }, color: "#8FAFA6" },
        { key: "loss:88", named: { opening: "73", by: "s11" }, color: "#8FAFA6" },
        { key: "loss:89", named: { opening: "74", by: "s11" }, color: "#F9DF4B" },
        { key: "loss:90", named: { opening: "75", by: "s11" }, color: "#F9DF4B" },
        { key: "loss:91", named: { opening: "76", by: "s11" }, color: "#F9DF4B" },
        { key: "loss:92", named: { opening: "77", by: "s11" }, color: "#F9DF4B" },
        { key: "loss:94", named: { opaque: "94" }, color: "#8FAFA6" },
        { key: "loss:95", named: { opaque: "95" }, color: "#8FAFA6" },
        { key: "thermalBridges", name: "B.12 TB Penalty", color: "#8FAFA6" },
        { key: "airLeakage", name: "B.18.3 Air Leakage", color: "#A4D3ED" },
        { key: "ventilation", name: "V.2.3 Unrecovered Ventilation", color: "#A5D3ED" },
        { key: "shwWasted", name: "W.2.W SHW Wasted", color: "#BE343D" },
        { key: "unusableGains", name: "G.5 Unusable Gains", color: "#FFA500" },
        { key: "gasExhaust", name: "GasExhaust", color: "#BE343D", shownWhen: ["heatingFuel", "hotWaterFuel"] },
        { key: "tel", name: "Total Envelope Losses", color: "#8FAFA6" },
        { key: "scope1", name: "E1 Scope 1 Emissions", color: "#808080" },
        { key: "scope2", name: "E2 Scope 2 Emissions", color: "#808080" },
        { key: "loss:93", named: { opening: "78", by: "s11" }, color: "#F9DF4B" },
        { key: "gain:78", named: { opening: "78", by: "s10" }, color: "#F9DF4B" },
        { key: "dhwLosses", name: "W.1.3 DHW System Losses", color: "#BE343D" },
        { key: "opaqueSun", name: "G.6 Opaque Envelope, Sun less Sky", color: "#F9DF4B", optional: true },
        { key: "opaqueSky", name: "G.6 Opaque Envelope, Sky less Sun", color: "#A5D3ED", optional: true },
      ],
      links: [
        // gains (S09 i_64, i_70; S07 j_52; S10 i_74 ... i_78)
        { id: "OccupantGains", from: "occupants", to: "building", read: "internal.occupants.heatingGain" },
        { id: "EquipmentGains", from: "equipment", to: "building", read: "internal.pleSubtotal.heatingGain" },
        { id: "SHWNetDemand", from: "shwDemand", to: "building", read: "waterHeating.netDemandAfterRecovery" },
        { id: "WinNorthGains", from: "gain:74", to: "building", read: "radiantGains.row74.heatingGain" },
        { id: "WinEastGains", from: "gain:75", to: "building", read: "radiantGains.row75.heatingGain" },
        { id: "WinSouthGains", from: "gain:76", to: "building", read: "radiantGains.row76.heatingGain" },
        { id: "WinWestGains", from: "gain:77", to: "building", read: "radiantGains.row77.heatingGain" },
        { id: "DoorGains", from: "gain:73", to: "building", read: "radiantGains.row73.heatingGain" },
        { id: "SkylightGains", from: "gain:78", to: "building", read: "radiantGains.row78.heatingGain" },
        // the heating delivered (S13 l_113, d_114, or d_115 under a fuel; S14 d_127)
        {
          id: "HeatPumpSourceToTED",
          from: "sink",
          to: "ted",
          read: "mechanical.heating.heatingSink",
          unless: "heatingFuel",
        },
        {
          id: "HeatPumpElecToTED",
          from: "energyInput",
          to: "ted",
          read: "mechanical.heating.demand",
          readWhen: { heatingFuel: "mechanical.heating.fuelImpact" },
        },
        { id: "TEDToBuilding", from: "ted", to: "building", read: "energy.ted.heating" },
        // the envelope's losses, row by row (S11 i_85 ... i_95, i_97; S12 i_103)
        { id: "TELToRoof", from: "tel", to: "loss:85", read: "transmissionLoss.opaque85.heatLoss" },
        { id: "TELToWallAG", from: "tel", to: "loss:86", read: "transmissionLoss.opaque86.heatLoss" },
        { id: "TELToFloorExp", from: "tel", to: "loss:87", read: "transmissionLoss.opaque87.heatLoss" },
        { id: "TELToDoor", from: "tel", to: "loss:88", read: "transmissionLoss.doors.heatLoss" },
        { id: "TELToWinN", from: "tel", to: "loss:89", read: "transmissionLoss.windowNorth.heatLoss" },
        { id: "TELToWinE", from: "tel", to: "loss:90", read: "transmissionLoss.windowEast.heatLoss" },
        { id: "TELToWinS", from: "tel", to: "loss:91", read: "transmissionLoss.windowSouth.heatLoss" },
        { id: "TELToWinW", from: "tel", to: "loss:92", read: "transmissionLoss.windowWest.heatLoss" },
        { id: "TELToSkylight", from: "tel", to: "loss:93", read: "transmissionLoss.skylights.heatLoss" },
        { id: "TELToWallBG", from: "tel", to: "loss:94", read: "transmissionLoss.opaque94.heatLoss" },
        { id: "TELToSlab", from: "tel", to: "loss:95", read: "transmissionLoss.opaque95.heatLoss" },
        { id: "TELToTB", from: "tel", to: "thermalBridges", read: "transmissionLoss.thermalBridgePenalty.heatLoss" },
        { id: "TELToAirLeak", from: "tel", to: "airLeakage", read: "airTightness.heatLoss" },
        // out of the building (S13 m_121; S07 j_53; S10 i_82; S14 d_131)
        { id: "BuildingToVentLoss", from: "building", to: "ventilation", read: "ventilation.netHeatLoss" },
        { id: "BuildingToSHWWaste", from: "building", to: "shwWasted", read: "waterHeating.shwWasted" },
        { id: "BuildingToUnusableGains", from: "building", to: "unusableGains", read: "radiantGains.unusableGains" },
        { id: "BuildingToGasExhaust", from: "building", to: "gasExhaust" }, // no value: it holds the node's place
        { id: "BuildingToTEL", from: "building", to: "tel", read: "energy.tel.heatloss" },
        // the hot water system's losses to the room (S09 i_69): in S09's internal gains (i_71) and so in S10's
        // total (e_80), and not drawn before O5-SANKEY T2, which left the diagram open by it under Static
        { id: "DHWLossGains", from: "dhwLosses", to: "building", read: "internal.dhwLosses.heatingGain" },
        // the sun on the opaque envelope less the sky (S10 i_82b; the Monthly engine's alone, 0 under the others):
        // a gain where over 0, a loss where the sky takes more
        { id: "OpaqueSunGains", from: "opaqueSun", to: "building", read: "radiantGains.opaque.heatingGain", only: "positive" },
        { id: "BuildingToOpaqueSky", from: "building", to: "opaqueSky", read: "radiantGains.opaque.heatingGain", only: "negative" },
        // a fuel's exhaust (S13 l_115; S07 j_54)
        {
          id: "TEDToGasExhaust",
          from: "ted",
          to: "gasExhaust",
          read: "mechanical.heating.exhaustEnergy",
          when: "heatingFuel",
        },
        {
          id: "SHWToGasExhaust",
          from: "shwDemand",
          to: "gasExhaust",
          read: "waterHeating.exhaustLosses",
          when: "hotWaterFuel",
        },
      ],
      rows: [
        {
          over: "openings",
          parts: [
            {
              node: { key: "gain:{s10}", named: { by: "s10" }, color: "#F9DF4B" },
              link: {
                id: "OpeningGains{s10}",
                from: "gain:{s10}",
                to: "building",
                read: "radiantGains.row{s10}.heatingGain",
              },
            },
            {
              node: { key: "loss:{s11}", named: { by: "s11" }, color: "#F9DF4B", doorColor: "#8FAFA6" },
              link: { id: "TELToOpening{s11}", from: "tel", to: "loss:{s11}", read: "transmissionLoss.{id}.heatLoss" },
            },
          ],
        },
        {
          over: "opaque",
          parts: [
            {
              node: { key: "loss:{s11}", named: {}, color: "#8FAFA6" },
              link: { id: "TELToOpaque{s11}", from: "tel", to: "loss:{s11}", read: "transmissionLoss.{id}.heatLoss" },
            },
          ],
        },
      ],
      // S04 k_27; S13 f_114; S07 k_49 (kg CO2e/yr)
      emissions: {
        scale: 1000,
        links: [
          { id: "ElectricityToScope2Emissions", from: "energyInput", to: "scope2", read: "emissions.target.electricity" },
          {
            id: "TEDEmissionsToBuilding",
            from: "ted",
            to: "building",
            read: "mechanical.heating.emissions",
            when: "heatingFuel",
          },
          {
            id: "SHWEmissionsToBuilding",
            from: "shwDemand",
            to: "building",
            read: "waterHeating.netEmissions",
            when: "hotWaterFuel",
          },
          {
            id: "BuildingToScope1Emissions",
            from: "building",
            to: "scope1",
            sum: ["TEDEmissionsToBuilding", "SHWEmissionsToBuilding"],
          },
        ],
      },
    },

    // ============================================================================================
    // COOLING: what the building gains in, what is taken from it out. A ground row or the thermal
    // bridges gain when their k is over 0 and are a removal when under it (the ground takes heat).
    // ============================================================================================
    cooling: {
      least: 0,
      nodes: [
        { key: "building", name: "Building", color: "#4A96BA" },
        { key: "gain:85", named: { opaque: "85" }, color: "#FFB6A3" },
        { key: "gain:86", named: { opaque: "86" }, color: "#FFB6A3" },
        { key: "gain:88", named: { opening: "73", by: "s11" }, color: "#FFB6A3" },
        { key: "gain:89", named: { opening: "74", by: "s11" }, color: "#FFCC99" },
        { key: "gain:90", named: { opening: "75", by: "s11" }, color: "#FFCC99" },
        { key: "gain:91", named: { opening: "76", by: "s11" }, color: "#FFCC99" },
        { key: "gain:92", named: { opening: "77", by: "s11" }, color: "#FFCC99" },
        { key: "gain:93", named: { opening: "78", by: "s11" }, color: "#FFCC99" },
        { key: "gain:94", named: { opaque: "94" }, color: "#FFB6A3" },
        { key: "gain:95", named: { opaque: "95" }, color: "#FFB6A3" },
        { key: "solar:73", named: { opening: "73", by: "s10" }, color: "#FFCC99" },
        { key: "solar:74", named: { opening: "74", by: "s10" }, color: "#FFCC99" },
        { key: "solar:75", named: { opening: "75", by: "s10" }, color: "#FFCC99" },
        { key: "solar:76", named: { opening: "76", by: "s10" }, color: "#FFCC99" },
        { key: "solar:77", named: { opening: "77", by: "s10" }, color: "#FFCC99" },
        { key: "airLeakage", name: "B.19.6 Air Leakage", color: "#FFA07A" },
        { key: "ventilationIn", name: "V.3.1 Incoming Ventil. Energy", color: "#FFDAB9" },
        { key: "thermalBridges", name: "B.12 TB Penalty", color: "#FFB6A3" },
        { key: "occupants", name: "G.1.2 Occupant Gains", color: "#FF8C69" },
        { key: "equipment", name: "Plug/Light/Eqpt. Subtotals", color: "#FFB6A3" },
        { key: "dhwLosses", name: "DHW System Losses", color: "#FFB6A3" },
        { key: "ced", name: "T.4.8 CED less Free Cool - VX", color: "#A5D3ED" },
        { key: "removal:94", named: { opaque: "94", suffix: " (Removal)" }, color: "#A5D3ED" },
        { key: "removal:95", named: { opaque: "95", suffix: " (Removal)" }, color: "#A5D3ED" },
        { key: "freeCooling", name: "Ventilation Free Cooling/Vent Capacity", color: "#B0E0E6" },
        { key: "ventilationExhaust", name: "V.3.3 Ventilation Exhaust", color: "#B0E0E6" },
        { key: "thermalBridgesRemoval", name: "B.12 TB Penalty (Removal)", color: "#A5D3ED" },
        { key: "gain:87", named: { opaque: "87" }, color: "#FFB6A3" },
        { key: "solar:78", named: { opening: "78", by: "s10" }, color: "#FFCC99" },
      ],
      links: [
        // gained: the envelope's rows (S11 k_85 ... k_93), the sun through the openings (S10 k_73 ... k_78),
        // air (S12 k_103; S13 d_122), people, equipment and the hot water system (S09 k_64, k_70, k_69)
        { id: "RoofGain", list: "gained", from: "gain:85", to: "building", read: "transmissionLoss.opaque85.heatGain" },
        { id: "WallsAeGain", list: "gained", from: "gain:86", to: "building", read: "transmissionLoss.opaque86.heatGain" },
        { id: "FloorAeGain", list: "gained", from: "gain:87", to: "building", read: "transmissionLoss.opaque87.heatGain" },
        { id: "DoorsGain", list: "gained", from: "gain:88", to: "building", read: "transmissionLoss.doors.heatGain" },
        { id: "WinNorthGain", list: "gained", from: "gain:89", to: "building", read: "transmissionLoss.windowNorth.heatGain" },
        { id: "WinEastGain", list: "gained", from: "gain:90", to: "building", read: "transmissionLoss.windowEast.heatGain" },
        { id: "WinSouthGain", list: "gained", from: "gain:91", to: "building", read: "transmissionLoss.windowSouth.heatGain" },
        { id: "WinWestGain", list: "gained", from: "gain:92", to: "building", read: "transmissionLoss.windowWest.heatGain" },
        { id: "SkylightsGain", list: "gained", from: "gain:93", to: "building", read: "transmissionLoss.skylights.heatGain" },
        { id: "DoorSolarGain", list: "gained", from: "solar:73", to: "building", read: "radiantGains.row73.coolingGain" },
        { id: "WinNSolarGain", list: "gained", from: "solar:74", to: "building", read: "radiantGains.row74.coolingGain" },
        { id: "WinESolarGain", list: "gained", from: "solar:75", to: "building", read: "radiantGains.row75.coolingGain" },
        { id: "WinSSolarGain", list: "gained", from: "solar:76", to: "building", read: "radiantGains.row76.coolingGain" },
        { id: "WinWSolarGain", list: "gained", from: "solar:77", to: "building", read: "radiantGains.row77.coolingGain" },
        { id: "SkylightsSolarGain", list: "gained", from: "solar:78", to: "building", read: "radiantGains.row78.coolingGain" },
        { id: "AirLeakageGain", list: "gained", from: "airLeakage", to: "building", read: "airTightness.heatGain" },
        { id: "IncomingVentGain", list: "gained", from: "ventilationIn", to: "building", read: "ventilation.heatGain" },
        { id: "OccupantGains", list: "gained", from: "occupants", to: "building", read: "internal.occupants.coolingGain" },
        { id: "EquipmentGains", list: "gained", from: "equipment", to: "building", read: "internal.pleSubtotal.coolingGain" },
        { id: "DHWLosses", list: "gained", from: "dhwLosses", to: "building", read: "internal.dhwLosses.coolingGain" },
        // the ground rows and the thermal bridges where they gain (S11 k_94, k_95, k_97 over 0)
        {
          id: "WallsBGGain",
          list: "gained",
          from: "gain:94",
          to: "building",
          read: "transmissionLoss.opaque94.heatGain",
          only: "positive",
        },
        {
          id: "FloorSlabGain",
          list: "gained",
          from: "gain:95",
          to: "building",
          read: "transmissionLoss.opaque95.heatGain",
          only: "positive",
        },
        {
          id: "TBPenaltyGain",
          list: "gained",
          from: "thermalBridges",
          to: "building",
          read: "transmissionLoss.thermalBridgePenalty.heatGain",
          only: "positive",
        },
        // removed: the cooling delivered (S14 m_129), the exhaust (S13 d_123)
        { id: "BuildingToCED", list: "removed", from: "building", to: "ced", read: "energy.ced.mitigated" },
        {
          id: "BuildingToVentExhaust",
          list: "removed",
          from: "building",
          to: "ventilationExhaust",
          read: "ventilation.energyRecoveredCooling",
        },
        // the ground rows and the thermal bridges where they take heat (k under 0)
        {
          id: "BuildingToWallsBGRemoval",
          list: "removed",
          from: "building",
          to: "removal:94",
          read: "transmissionLoss.opaque94.heatGain",
          only: "negative",
        },
        {
          id: "BuildingToSlabRemoval",
          list: "removed",
          from: "building",
          to: "removal:95",
          read: "transmissionLoss.opaque95.heatGain",
          only: "negative",
        },
        {
          id: "BuildingToTBRemoval",
          list: "removed",
          from: "building",
          to: "thermalBridgesRemoval",
          read: "transmissionLoss.thermalBridgePenalty.heatGain",
          only: "negative",
        },
        // free cooling (S13 h_124), where there is any
        {
          id: "BuildingToFreeCool",
          list: "removed",
          from: "building",
          to: "freeCooling",
          read: "cooling.freeCoolingLimit",
          only: "positive",
          above: 0.0001,
        },
      ],
      rows: [
        {
          over: "openings",
          parts: [
            {
              node: { key: "solar:{s10}", named: { by: "s10" }, color: "#FFCC99" },
              link: {
                id: "OpeningSolar{s10}",
                list: "gained",
                from: "solar:{s10}",
                to: "building",
                read: "radiantGains.row{s10}.coolingGain",
              },
            },
            {
              node: { key: "gain:{s11}", named: { by: "s11" }, color: "#FFCC99", doorColor: "#FFB6A3" },
              link: {
                id: "OpeningGain{s11}",
                list: "gained",
                from: "gain:{s11}",
                to: "building",
                read: "transmissionLoss.{id}.heatGain",
              },
            },
          ],
        },
        {
          over: "opaque",
          parts: [
            {
              group: "below",
              node: { key: "removal:{s11}", named: { suffix: " (Removal)" }, color: "#A5D3ED" },
              link: {
                id: "OpaqueRemoval{s11}",
                list: "removed",
                from: "building",
                to: "removal:{s11}",
                read: "transmissionLoss.{id}.heatGain",
                only: "negative",
              },
            },
            {
              otherwise: true,
              node: { key: "gain:{s11}", named: {}, color: "#FFB6A3" },
              link: {
                id: "OpaqueGain{s11}",
                list: "gained",
                from: "gain:{s11}",
                to: "building",
                read: "transmissionLoss.{id}.heatGain",
              },
            },
          ],
        },
      ],
    },
  };

  // ------------------------------------------------------------------------------------------------
  // Reading the table
  // ------------------------------------------------------------------------------------------------
  const fill = (text, row) => (row ? text.replace(/\{(s10|s11|id)\}/g, (_, k) => row[k]) : text);

  /**
   * A diagram's nodes and links for one model, as D3 takes them: links carry node INDICES and NUMBERS,
   * every object made new on each call (d3-sankey turns a link's indices into its node objects while it
   * lays the diagram out, so nothing built here is ever shared with a drawing).
   *
   * @param {"heating"|"cooling"} which
   * @param {object} ctx
   *   read(graphId)   the graph's value for the model the diagram shows
   *   rows            Openings.js (window.TEUI.Openings): the rows, which show, and their names
   *   prefix          "" | "ref_": the model an opaque row's name is read from (Openings.opaqueName)
   *   emissions       true: the emissions links too (heating only)
   * @returns {{nodes: {key, name, color, hidden?}[], links: {id, source, target, value, isEmissions?}[]}}
   */
  function build(which, ctx) {
    const D = TABLE[which];
    if (!D) throw new Error(`SankeyLinks: no diagram "${which}"`);
    const { read, rows: O, prefix = "" } = ctx;
    const number = (graphId) => {
      const v = read(graphId);
      const n = typeof v === "number" ? v : parseFloat(v);
      return Number.isFinite(n) ? n : NaN;
    };
    const holds = (name) => {
      const c = TABLE.conditions[name];
      if (!c) throw new Error(`SankeyLinks: no condition "${name}"`);
      return c.in.includes(read(c.read));
    };

    const openingName = (o, by) => {
      const id = by === "s11" ? O.s11RowId(o) : O.s10RowId(o);
      if (o.kind === "skylight") return `${id} Skylights`;
      const orientation = read(fill(TABLE.names.openingFacing, o));
      const facing = O.SHORT[orientation] || orientation || "";
      return `${id} ${o.kind === "door" ? "Door" : "Window"}${facing ? ` · ${facing}` : ""}`;
    };
    const nameOf = (n, row) => {
      if (!n.named) return n.name;
      const o =
        row ||
        (n.named.opening
          ? O.ALL.find((r) => r.s10 === n.named.opening)
          : O.OPAQUE.find((r) => r.s11 === n.named.opaque));
      if (!o) throw new Error(`SankeyLinks: node "${n.key}" names a row Openings.js does not have`);
      return (o.kind === "opaque" ? O.opaqueName(o, prefix) : openingName(o, n.named.by)) + (n.named.suffix || "");
    };

    const nodes = [];
    const at = {}; // node key -> index
    const addNode = (n, row) => {
      const key = fill(n.key, row);
      if (key in at) throw new Error(`SankeyLinks: node "${key}" twice in ${which}`);
      const node = { name: nameOf(n, row), color: (row?.kind === "door" && n.doorColor) || n.color, key };
      if (n.shownWhen) node.hidden = !n.shownWhen.some(holds);
      at[key] = nodes.length;
      nodes.push(node);
    };

    // a link's value, or null where it is not drawn
    const valueOf = (l, row) => {
      if (l.when && !holds(l.when)) return D.least;
      if (l.unless && holds(l.unless)) return D.least;
      let graphId = l.read;
      for (const [condition, other] of Object.entries(l.readWhen || {})) if (holds(condition)) graphId = other;
      if (!graphId) return D.least;
      const n = number(fill(graphId, row));
      if (l.only === "positive") return n > (l.above ?? 0) ? n : null;
      if (l.only === "negative") return n < 0 ? -n : null;
      return Number.isNaN(n) ? D.least : Math.max(D.least, n);
    };
    const lists = { "": [], gained: [], removed: [] };
    const addLink = (l, row, value, into) => {
      const source = at[fill(l.from, row)];
      const target = at[fill(l.to, row)];
      if (source === undefined || target === undefined) {
        throw new Error(`SankeyLinks: link "${fill(l.id, row)}" names a node ${which} does not have`);
      }
      const link = { source, target, value, id: fill(l.id, row) };
      if (into) link.isEmissions = true; // only the emissions links are added to a list of their own
      (into || lists[l.list || ""]).push(link);
    };

    // an optional node is in the diagram only where a link that is drawn names it
    const values = D.links.map((l) => valueOf(l));
    const named = new Set(D.links.flatMap((l, i) => (values[i] === null ? [] : [l.from, l.to])));
    D.nodes.forEach((n) => {
      if (!n.optional || named.has(n.key)) addNode(n);
    });
    D.links.forEach((l, i) => {
      if (values[i] !== null) addLink(l, null, values[i]);
    });
    (D.rows || []).forEach((rule) => {
      (rule.over === "openings" ? O.ALL : O.OPAQUE).forEach((o) => {
        if (!O.isSlot(o) || !O.isShown(o)) return;
        let drawn = false;
        rule.parts.forEach((part) => {
          if (part.otherwise && drawn) return;
          if (part.group && part.group !== o.group) return;
          const value = valueOf(part.link, o);
          if (value === null) return;
          addNode(part.node, o);
          addLink(part.link, o, value);
          drawn = true;
        });
      });
    });
    const links = [...lists[""], ...lists.gained, ...lists.removed];

    if (ctx.emissions && D.emissions) {
      const grams = {};
      D.emissions.links.forEach((l) => {
        let g;
        if (l.sum) g = l.sum.reduce((s, id) => s + (grams[id] || 0), 0);
        else {
          if (l.when && !holds(l.when)) return;
          const kg = number(l.read);
          if (!(kg > 0)) return;
          g = kg * D.emissions.scale;
        }
        if (!(g > D.least)) return;
        grams[l.id] = g;
        addLink(l, null, g, links);
      });
    }
    return { nodes, links };
  }

  /** Every graph id a diagram can read, the rows' rules unfilled ("transmissionLoss.{id}.heatLoss"). */
  function graphIds(which) {
    const D = TABLE[which];
    const ids = new Set();
    const take = (l) => {
      if (l.read) ids.add(l.read);
      Object.values(l.readWhen || {}).forEach((id) => ids.add(id));
    };
    D.links.forEach(take);
    (D.rows || []).forEach((rule) => rule.parts.forEach((part) => take(part.link)));
    (D.emissions?.links || []).forEach(take);
    return [...ids];
  }

  /** A diagram for the model on screen (the Reference in Reference mode), read from the graph. */
  function onScreen(which, opts = {}) {
    const T = window.TEUI;
    const CI = T.ComputationIntegration;
    const state = CI?.getState?.();
    const modelId = CI?.getOnScreenModelId?.();
    const read = state && modelId ? (graphId) => state.getValueForModel(modelId, graphId) : () => undefined;
    const prefix = T.ReferenceToggle?.isReferenceMode?.() ? "ref_" : "";
    return build(which, { read, rows: T.Openings, prefix, emissions: !!opts.emissions });
  }

  window.TEUI.SankeyLinks = { TABLE, build, onScreen, graphIds };
})();
