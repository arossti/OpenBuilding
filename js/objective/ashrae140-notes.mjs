/**
 * OBJECTIVE 4.0's S22 ASHRAE 140 (Andy 2026-12-11: "just as we have Tab S21 for F280, I am not adverse to a S22
 * to add an ASHRAE 140 section to map controls to or add explanatory notes, we can hide it when we are done if
 * needed"). Notes and links only: every control stays in its own section, and a link here opens that section at
 * the field (js/objective5.mjs wireFieldLinks), so no value is held twice.
 *
 * Public page: the standard is cited by section number and paraphrased; no table, figure or result from it or
 * its files, and none of OBJECTIVE's own test results (docs/workplans/O4-140.md, Q8). Notes in the third person.
 */

// A link to a field: its section's card (the sidebar's tab id) and the field's ID, written as the cell shows it.
function field(tab, id, text = id) {
  return `<a class="op-field-link" href="#${tab}" data-field="${id}">${text}</a>`;
}

// The controls a Class II test sets, or that decide how OBJECTIVE answers one: [section, tab, field, control, role].
const CONTROLS = [
  ["S02", "project", "d_12", "Major Occupancy", "Chooses the NECB schedule (S09) and the design temperature (S03)."],
  ["S03", "climate", "h_19", "City", "The station: degree days, design temperatures and the hourly and monthly sun."],
  ["S03", "climate", "h_23", "Heating Set-point (energy)", "The annual model's heating set-point."],
  ["S03", "climate", "l_24", "Cooling Set-point Override", "The cooling set-point, where the test states one."],
  [
    "S03",
    "climate",
    "l_23",
    "Thermostat Senses",
    "Under the hourly method: Air, as the test's thermostat senses the air alone (§12.2.1.13); Operative is the default."
  ],
  [
    "S09",
    "occupant-gains",
    "g_68",
    "Gains Schedule",
    "NECB by occupancy, or Flat (a constant gain, as the test cases state it)."
  ],
  [
    "S10",
    "radiant-gains",
    "f_73",
    "SHGC (rows 73 to 78)",
    "The window's solar heat gain coefficient, applied to the window's area (d_73 to d_78), the rough opening."
  ],
  [
    "S10",
    "radiant-gains",
    "g_73",
    "Winter Shading (rows 73 to 78)",
    "The share of the sun stopped before the glass in the heating season."
  ],
  [
    "S10",
    "radiant-gains",
    "dt_73",
    "Dirt (rows 73 to 78)",
    "The share of the sun the glass's dirt stops, on every path; 0 % moves nothing."
  ],
  [
    "S10",
    "radiant-gains",
    "d_80",
    "Gains Utilization Method",
    "NRC 0 to 60 % (the default, bill-calibrated), PH Method, ISO 52016-1 (monthly) or ISO 52016-1 Hourly."
  ],
  [
    "S10",
    "radiant-gains",
    "d_80b",
    "Venting",
    "Under the hourly method: Off for the heating runs, which have no window opening (§12.2.1.7); On is the default. A model with a cooling system runs its cooling year with the windows closed either way."
  ],
  [
    "S05",
    "emissions",
    "d_42b",
    "Partitions + Demising",
    "Under the hourly method: the test house's interior walls (§12.2.1.6), as m² of wall face per m² of floor; 0 is the default."
  ],
  [
    "S13",
    "mechanical",
    "d_113b",
    "Heat Delivery",
    "Under the hourly method: Forced Air, the tests' 100 % convective air system (§12.2.1.13); Radiant Slab is the default."
  ],
  ["S13", "mechanical", "i_122", "Latent Load Method", "F280, OBJECTIVE, or ASHRAE 140 (Part 3)."]
];

export function renderAshrae140Panel() {
  const rows = CONTROLS.map(
    ([sec, tab, id, label, role]) => `<tr>
      <td class="op-ref-term">${sec} ${field(tab, id)}</td>
      <td class="op-ref-term">${label}</td>
      <td class="op-ref-desc">${role}</td>
    </tr>`
  ).join("");
  return `
    <div class="op-ref-pane op-notes">
      <p>This section records how OBJECTIVE is tested against ANSI/ASHRAE Standard 140-2023, <em>Method of Test for
      the Evaluation of Building Energy Analysis Computer Programs</em>, in its Class II tests, and where each control
      a test sets lives in OBJECTIVE. The work is in progress. The standard's tables and results are not reproduced
      here, and OBJECTIVE's own test results are kept private until they are released.</p>

      <h4>The anchor: measured bills</h4>
      <p>OBJECTIVE treats a building's measured utility bills as the validator of its method. Each case study is
      held to its bills: the modelled TEUI against the metered energy, with TEDI and TELI kept in step, while the
      terms under them (internal gains, solar gains, losses) are rebalanced on stated bases. OBJECTIVE does not adopt
      another program's method in order to reproduce that program's Standard 140 results. Where it takes a factor
      from another method, the factor is stated, sourced and shown, and it is kept only if the bill-validated case
      studies still hold.</p>

      <h4>OBJECTIVE among the codes and PHPP</h4>
      <ul>
        <li><strong>NBC 2025.</strong> Part 9's performance path takes the occupants, lighting and equipment of
        Table 9.36.6.4, one schedule per dwelling; S09 row 72 shows that figure beside S09's own for a Part 9 house.
        Heating is designed at the January 2.5 % temperature (Div. B 1.1.3.1).</li>
        <li><strong>OBC 2024.</strong> SB-12 for Part 9 houses and SB-10 for Part 3 buildings. Group B, Divisions 2
        and 3, and Group C buildings are heated to 22 °C at the outside design temperature (6.2.1.1A).</li>
        <li><strong>NECB 2020.</strong> Part 8's performance path. Its operating schedules (A-8.4.3.2.(1)) give
        S09's gains their timing, and S09 row 72 shows the NECB figure beside S09's own.</li>
        <li><strong>CSA F280-12.</strong> Residential design heat loss and heat gain: S21.</li>
        <li><strong>CSA Z317.2:24.</strong> Care occupancies are designed to the January 1 % temperature (6.1.3);
        S03 ${field("climate", "d_23")} takes it for B2 and B3, as v3.046 did.</li>
        <li><strong>PHPP.</strong> A monthly method, validated against Standard 140-2017 (Charron, 2019, for
        Passive House Canada and the Passive House Institute). Given PHPP's window factors and internal gains,
        OBJECTIVE's ISO 52016-1 balance comes within 2 % of a PHPP model on one of its Passive House case studies.</li>
        <li><strong>ISO 52016-1.</strong> The monthly heating balance is S10 ${field("radiant-gains", "d_80")}'s
        ISO 52016-1 option; its ISO 52016-1 Hourly option steps the station's year hour by hour, heating and
        cooling, checked against the EPB workbook, with S03 ${field("climate", "l_23")} and S10 ${field("radiant-gains", "d_80b")} set as the test states.</li>
      </ul>

      <h4>The sun through the glass</h4>
      <p>The largest difference between OBJECTIVE's default method and a station-based balance is the sun through
      the windows. A station-based balance starts from the hourly sun on each window's facing (windows taken as
      vertical), and each factor below can only reduce it:</p>
      <ol>
        <li>Winter shading: neighbours, overhangs and obstructions (S10 ${field("radiant-gains", "g_73", "g_73 to g_78")}).</li>
        <li>Self-shading: the window set back in a deep wall.</li>
        <li>Dirt on the glass (S10 ${field("radiant-gains", "dt_73", "dt_73 to dt_78")}): the share of the sun it stops, on every path, 0 % unless stated.</li>
        <li>Angle of incidence: glass passes less of the sun that strikes it obliquely.</li>
        <li>Frame: the area is the rough opening, and only the glass passes the sun.</li>
        <li>The glazing's solar heat gain coefficient (S10 ${field("radiant-gains", "f_73", "f_73 to f_78")}), or the
        glass's g-value. The frame is counted once: a whole-window SHGC on the rough opening already includes it.</li>
      </ol>
      <p>The default method's gain factor already holds the angle of incidence, self-shading and the frame, and
      Dirt applies to it as to the station-based paths. Self-shading, the angle and the frame are not yet stated inputs
      on the station-based paths.</p>

      <h4>Where the controls are</h4>
      <table class="op-ref-table">
        <thead>
          <tr>
            <th style="width: 140px">Field</th>
            <th style="width: 220px">Control</th>
            <th>Under Standard 140</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}
