/**
 * The standards line under Take Off's map (Andy 2026-12-10): every standard a tool here claims, ✓ met or ⏳
 * pending, grouped by the tool that claims it. The Opening Builder's are its own standards line as the published
 * page shows it (ABCD.EARTH chrome.rs `standards_chips`: order, state and hover word for word), but ISO 10077-2,
 * ✓ here (Andy 2026-12-10: its solver passes the standard's own Annex I), where the page waits for the app's 2-D
 * solve on screen. OBJECTIVE's: CSA F280 ✓ (Pending) (Andy 2026-12-10: the errata reported in the standard are the
 * only reason it does not pass), ASHRAE 140 pending. A chip claims nothing its tool does not: when the Opening Builder's line changes, so does this.
 * The Assembly Builder's three RSI methods (Andy 2026-12-10: "RSI calculation methods supported") are its RSI
 * method switch, each with the citation its hover carries (HFT's last lines shortened, Andy 2026-12-10).
 * `app` is the tool making the claim (js/ob-apps.mjs), lit on the map with its chip.
 */

export const STANDARDS = [
  {
    group: "Assembly Builder · RSI methods",
    name: "NBC 9.36",
    met: true,
    app: "assemblies",
    why: "Isothermal planes (series-parallel): NBC 2015/2020 Div. B 9.36.2.4.(1) + Note A-9.36.2.4.(1); Ontario SB-12 follows it. Each bridged layer combines member and field by area fraction, layers sum in series — the ISO 6946 lower limit."
  },
  {
    group: "Assembly Builder · RSI methods",
    name: "ISO 6946",
    met: true,
    app: "assemblies",
    why: "Combined method, ISO 6946 §6.7.2: the mean of the upper limit (every through-path in parallel, air films included) and the lower limit (isothermal planes). Higher than NBC wherever a bridged layer sits in series with other layers; equal only with nothing else in series."
  },
  {
    group: "Assembly Builder · RSI methods",
    name: "HFT",
    met: true,
    app: "assemblies",
    why: "Huygens–Fuller–Thomson: ABCD's own 3-D conduction solver, steady and transient, on the isotropic vector matrix (ABCD-HUYGENS-FULLER-THOMSON). It solves the assembly's own heat field, members where the drawing places them, and reports U, Ψ, the point bridge χ (which a 2-D solver cannot see) and f_Rsi, with energy conserved exactly. It meets ISO 10211 Annex C cases 1–4, the standard's two- and three-dimensional high-precision classification. Always between ISO 6946's two limits. This web app carries ABCD's HFT value for each seed assembly; the ABCD app runs full HFT solves live."
  },
  {
    group: "Opening Builder",
    name: "ISO 10077-2:2017",
    met: true,
    app: "openings",
    why: "Uf by the 2-D numerical method (Annex E's films, Annex F's panel), the solver VALIDATED by the standard's own Annex I: all ten cases inside its ±3 % on L2D — run in the app (the Annex I suite) and gated in CI. The frame's hygiene check by its §6.3.4."
  },
  {
    group: "Opening Builder",
    name: "EN 673",
    met: true,
    app: "openings",
    why: "Ug at the centre of glass by EN 673:2011's own equations and gas table."
  },
  {
    group: "Opening Builder",
    name: "ISO 10077-1",
    met: false,
    app: "openings",
    why: "Uw by ISO 10077-1's area weighting — ⏳ PENDING: the glazing edge Σlg·Ψg, solved on a HIGH trace (switch the LOD to High), and the PUBLISHED text (§6.3.1 read from the 2017 edition's preview; Equation (1) from the 2014 working draft)."
  },
  {
    group: "Opening Builder",
    name: "ISO 10211",
    met: true,
    app: "openings",
    why: "ISO 10211:2017, READ: Ψ-install by its §12.3 Formula (18), as the BC reference procedure §3.6 applies it — the wall to the cut-off of §7.2.2 (the greater of 1 m and 3 × its thickness, adiabatic), the heat-flow films by ISO 6946 (§8.3), the dimension basis stated (to the frame)."
  },
  {
    group: "Opening Builder",
    name: "ISO 13788",
    met: true,
    app: "openings",
    why: "ISO 13788:2012, READ: f_Rsi by §3.1.2; Rsi 0.25 on OPAQUE room faces (§4.4.1 — the installed wall), the frame on 10077-2's own check (13788 Table 2 / §5.4: windows and doors take 0.10 / 0.13 / 0.17, frames condense at 100 %); the mould risk at 80 % monthly-mean surface RH (§5.3); p_sat by Annex E, over ICE below 0 °C (E.2). The frame-behind-a-curtain row at 0.25 is the BC procedure's (§2.3.6), shown beside."
  },
  {
    group: "Opening Builder",
    name: "NAFS / CSA A440S1",
    met: false,
    app: "openings",
    why: "The ratings are the product's; the air-leakage levels are from SECONDARY sources — ⏳ PENDING the standard's own tables."
  },
  {
    group: "OBJECTIVE",
    name: "CSA F280 (Pending)",
    met: true,
    app: "objective",
    why: "CSA F280-12: the design heat loss and heat gain, OBJECTIVE's S21 and its calculation summary sheet. Pending only on errata in the standard itself, reported to CSA."
  },
  {
    group: "OBJECTIVE",
    name: "ASHRAE 140",
    met: false,
    app: "objective",
    why: "ASHRAE 140: the method of test for building energy simulation, as NECB references it. PENDING."
  }
];

const SVG_NS = "http://www.w3.org/2000/svg";
function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "ob-icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", "graphics/icons.svg#" + name);
  svg.appendChild(use);
  return svg;
}

/** Draw the line into `host`: a group label, then its chips, for each group in the order above */
export function renderStandards(host) {
  if (!host) return;
  host.textContent = "";
  for (const group of [...new Set(STANDARDS.map((s) => s.group))]) {
    const row = document.createElement("div");
    row.className = "eco-std-group";
    const label = document.createElement("span");
    label.className = "eco-std-label";
    label.textContent = group;
    row.appendChild(label);
    for (const s of STANDARDS.filter((x) => x.group === group)) {
      const chip = document.createElement("span");
      chip.className = "eco-std " + (s.met ? "is-met" : "is-pending");
      chip.dataset.id = s.app;
      chip.tabIndex = 0;
      chip.title = s.why;
      chip.appendChild(icon(s.met ? "lucide-check" : "lucide-hourglass"));
      chip.appendChild(document.createTextNode(s.name));
      row.appendChild(chip);
    }
    host.appendChild(row);
  }
}
