/**
 * obc-boot.js — the OBC Matrix's start-up on obcmatrix.html, in place of V3's src/obc/OBC-Navigation.js and the
 * inline script of src/obc/index.html (V3 page chrome: its tabs, header buttons and layout switch).
 *
 * Kept from V3, in its order and timing:
 *  - On DOMContentLoaded (after OBC-FieldManager.js's own listener has initialised and rendered every section, and
 *    OBC-StateManager.js's has loaded the saved state): a second render, as OBC-Navigation.js did; then, on the
 *    next frame, the StateManager's global input handlers; then the Bootstrap tooltips.
 *  - Reset: V3's button cleared the saved state and reloaded the page (resetAllData); kept, behind one question.
 *  - The notes toggle: body.notes-hidden hides every section's Notes column (obstyles.css §8i).
 *  - The Part selector: the Part is kept in the browser as OBC_Current_Part, as V3 kept it, and is offered to other
 *    code as window.OBCPartSelector.
 * Classic script (V3's modules are classic scripts on window.OBC).
 */
(function () {
  "use strict";

  var OBC_PARTS = {
    2: { name: "Part 2 - Farm Buildings", shortName: "Part 2", description: "Farm Buildings" },
    3: { name: "Part 3 - Large Buildings", shortName: "Part 3", description: "Large Buildings" },
    9: { name: "Part 9 - Housing & Small Buildings", shortName: "Part 9", description: "Housing & Small Buildings" },
    10: { name: "Part 10 - Change of Use", shortName: "Part 10", description: "Change of Use" },
    11: { name: "Part 11 - Heritage & Renovation", shortName: "Part 11", description: "Heritage & Renovation" }
  };
  var PART_KEY = "OBC_Current_Part";
  var currentPart = 3;

  function showPart() {
    var part = OBC_PARTS[currentPart];
    if (!part) return;
    var btn = document.getElementById("obcPartBtn");
    if (btn) btn.textContent = part.shortName;
    var hdr = document.getElementById("obc-part-header");
    if (hdr) hdr.textContent = part.shortName + " · " + part.description;
    document.title =
      "OBC Matrix | " + part.shortName + " — the 2024 Ontario Building Code Data Matrix (OpenBuilding.ca)";
    document.querySelectorAll("[data-part]").forEach(function (item) {
      item.classList.toggle("active", parseInt(item.getAttribute("data-part"), 10) === currentPart);
    });
  }

  function selectPart(n) {
    if (!OBC_PARTS[n]) return;
    currentPart = n;
    localStorage.setItem(PART_KEY, String(n));
    showPart();
  }

  function wirePartSelector() {
    var saved = parseInt(localStorage.getItem(PART_KEY), 10);
    if (OBC_PARTS[saved]) currentPart = saved;
    document.querySelectorAll("[data-part]").forEach(function (item) {
      item.addEventListener("click", function () {
        selectPart(parseInt(item.getAttribute("data-part"), 10));
      });
    });
    showPart();
  }

  function wireNotesToggle() {
    var btn = document.getElementById("notes-toggle-btn");
    if (!btn) return;
    var sync = function () {
      var hidden = document.body.classList.contains("notes-hidden");
      btn.setAttribute("aria-pressed", String(!hidden));
      var label = btn.querySelector(".obc-notes-label");
      if (label) label.textContent = hidden ? "Show Notes" : "Hide Notes";
    };
    btn.addEventListener("click", function () {
      document.body.classList.toggle("notes-hidden");
      sync();
    });
    sync();
  }

  function wireReset() {
    var btn = document.getElementById("reset-imported-btn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      if (!(window.OBC && window.OBC.StateManager)) return;
      if (!window.confirm("Reset the OBC Matrix? This clears every value entered and the saved state.")) return;
      window.OBC.StateManager.clear();
      window.location.reload();
    });
  }

  function wireTooltips() {
    if (!window.bootstrap) return;
    document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach(function (el) {
      new window.bootstrap.Tooltip(el);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var OBC = window.OBC;
    if (!(OBC && OBC.FieldManager)) {
      console.error("[OBC Matrix] core modules (FieldManager) not found");
      return;
    }
    OBC.FieldManager.renderAllSections();
    // The saved values, drawn into the fields now that they exist. V3 loads them (OBC-StateManager.js, its own
    // DOMContentLoaded) before any section is drawn, so they were kept and summed but never shown: a reload, or a
    // project file OBJECTIVE opened, showed every placeholder (found 2026-12-02; V3's live matrix does the same).
    if (OBC.StateManager) OBC.StateManager.loadState();
    if (OBC.StateManager) {
      window.requestAnimationFrame(function () {
        OBC.StateManager.initializeGlobalInputHandlers();
      });
    }
    // V3 saves a second after the last change: a value typed just before a reload or a closed tab was lost. Leaving
    // the page saves at once.
    if (OBC.StateManager) {
      window.addEventListener("pagehide", function () {
        OBC.StateManager.saveState();
      });
    }
    wireTooltips();
    wireReset();
    wireNotesToggle();
    wirePartSelector();
  });

  window.OBCPartSelector = {
    getCurrentPart: function () {
      return currentPart;
    },
    selectPart: selectPart,
    getPartInfo: function (n) {
      return OBC_PARTS[n] || null;
    }
  };
})();
