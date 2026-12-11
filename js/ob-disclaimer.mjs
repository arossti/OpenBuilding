/**
 * The disclaimer every OpenBuilding.ca app shows (Andy 2026-12-10: "universal, matching the one we have in
 * OBJECTIVE, but adding in the specific disclaimer around costs"): OBJECTIVE's own words, its first sentence said
 * of the tools, and the Builders' Cost Disclaimer (ABCD.EARTH's, Andy 2026-09-16), word for word as the Material
 * Builder shows it. Pages fill their placeholders from here, so the words live in one place:
 * - `[data-ob-disclaimer]`: the disclaimer and the Canada line (Take Off's dialog);
 * - `[data-ob-cost-disclaimer]`: the Cost Disclaimer (Take Off's dialog and OBJECTIVE's modal).
 */

export const DISCLAIMER_HTML = `<p>
  <strong>Disclaimer:</strong> The OpenBuilding.ca tools, OBJECTIVE 4.0 among them, are software IN DEVELOPMENT. IT IS NOT YET COMPLETE! As such they are not fit for any purpose, and are meant for demonstration only. Our team has made every effort to have OBJECTIVE's Targeted Energy Use match real-world values by reviewing a wide range of actual building types and their utility bills, but <strong>no</strong> energy model can accurately predict energy use due to hundreds of influences beyond the ability to model, among other things, exact weather in a given year, user behaviours, or actual commissioned equipment or envelope efficiencies. This modelling tool aims to set Targets in a way that is consistent with measured results, but our experience has shown that with correct use, we can arrive at values very close to real-world, utility-bill values for total energy use. 'Accuracy of results' has been our primary focus, not 'similarity of methods' to other energy modelling tools.
</p>
<p>Only for Canadian projects. If you are interested in a localization for your own country, please contact OBJECTIVE support at andy@openbuilding.ca</p>`;

export const COST_DISCLAIMER_HTML = `<h3 class="op-disclaimer-h">Cost Disclaimer</h3>
<p>Prices cited are drawn from public-facing resources, <b>date cited: September 16, 2026</b>, and are intended to assist with <b>budgetary pricing for early planning only</b>. General Contractors and/or Quantity Surveyors shall be responsible for all assembly-level pricing beyond Schematic Design, which this app is intended to assist with.</p>
<p><b>How a total is built.</b> Commercial construction benchmarks the <b>final contract price</b> of a standard project as <b>40&nbsp;% materials &amp; equipment / 40&nbsp;% labour</b> (fully burdened) <b>/ 20&nbsp;% overhead &amp; profit</b>. This app follows that benchmark: the material rate is <b>doubled to cover labour</b> to give direct costs, which then carry a <b>25&nbsp;% markup</b> — equivalently, division by 0.80 — so that O&amp;P is <b>20&nbsp;% of the final price</b>. (A 25&nbsp;% markup is a 20&nbsp;% margin; a 20&nbsp;% <i>markup</i> would leave only 16.7&nbsp;%.) <b>13&nbsp;% HST (Ontario)</b> is added on top. It is a budgeting benchmark, not a quotation, and it makes no assumption about how any contractor prices their own work.</p>
<p><b>Many factors are not covered here</b>, and each can move a real price substantially: season and weather premiums, market conditions and escalation, discounts for bulk purchase, transportation and site access, labour availability, project scale and procurement route, among others. Pricing is subject to significant differences in every market and at every date.</p>
<p><b>OpenBuilding</b> (the entity that will host the web app) assumes <b>NO LIABILITY</b> for any values listed in this app — thermal, cost, wbLCA or otherwise. Practitioners and users must use their own professional judgement and verify any and all data for accuracy themselves. The information furnished here is for educational value only and is not fit for any other purpose.</p>
<p>Full terms of use:
  <a href="https://openbuilding.ca/about/terms-of-use/" class="ob-link" target="_blank" rel="noopener">openbuilding.ca/about/terms-of-use</a>
</p>`;

export function fillDisclaimers(root = document) {
  root.querySelectorAll("[data-ob-disclaimer]").forEach((el) => (el.innerHTML = DISCLAIMER_HTML));
  root.querySelectorAll("[data-ob-cost-disclaimer]").forEach((el) => (el.innerHTML = COST_DISCLAIMER_HTML));
}
