// sections/4012-Section16C.js
// Cooling Season Sankey Diagram Module

window.TEUI = window.TEUI || {};
window.TEUI.CoolingSankey = (function () {
  "use strict";

  /**
   * The cooling Sankey's nodes and links for the model on screen, read from the table of links
   * (src/core/SankeyLinks.js, `cooling`): what the building gains on the left (the envelope's rows, the sun
   * through each opening, air, people, equipment), what is taken from it on the right (the cooling delivered,
   * the exhaust, free cooling). A ground row or the thermal bridges are a gain where their k is over 0 and a
   * removal where it is under (the ground takes heat), as the workbook's BALANCE tab has them. Each link's
   * value is the graph's, by its graph id; each opening and opaque row is a node of its own, as in the
   * heating Sankey (Section16.js).
   */
  function getCoolingSankeyData() {
    return window.TEUI.SankeyLinks.onScreen("cooling");
  }

  return { getCoolingSankeyData };
})();
