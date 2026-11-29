// Runs in the page before it is printed (chrome-print.cjs and wkprint.swift both evaluate it): every section
// expanded, every diagram activated, and a ruler at the top of the sections for ruler.cjs. Returns what it did.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 120 && !(window.TEUI && window.TEUI.ComputationIntegration && window.TEUI.ComputationIntegration.isInitialized && window.TEUI.ComputationIntegration.isInitialized()); i++) await sleep(250);
  await sleep(5000); // the default project auto-imports
  document.querySelectorAll(".op-v3-card").forEach((c) => { if (c.querySelector(".bw-asm-group-body").hidden) c.querySelector(".bw-asm-group-header").click(); });
  await sleep(600);
  // ?close=emissions,water on the URL closes those sections again (by tab id); ?f280=on turns S21's F280 Mode on
  const q = new URLSearchParams(location.search);
  for (const id of (q.get("close") || "").split(",").filter(Boolean)) document.querySelector(`#beam-panel-${id} .bw-asm-group-header`)?.click();
  if (q.get("f280") === "on") { const sel = document.querySelector('#f280Compliance select[data-field-id="f280_mode"]'); if (sel) { sel.value = "On"; sel.dispatchEvent(new Event("change", { bubbles: true })); await sleep(1500); } }
  const done = [];
  for (const id of ["s16ActivateBtn", "s17ActivateBtn", "s18ActivateBtn", "wombat-activate-btn"]) {
    const b = document.getElementById(id);
    if (b) { b.scrollIntoView(); b.click(); done.push(id); await sleep(3500); }
  }
  await sleep(1500);
  document.getElementById("beam-content").scrollTop = 0;
  // a ruler for the harness: QL at the column's left edge, QM 1000 px along, QR at its right edge
  if (!document.getElementById("q-ruler")) { const r = document.createElement("div"); r.id = "q-ruler"; r.style.cssText = "position:relative;height:14px;font:10px/14px monospace;color:#000"; r.innerHTML = '<span style="position:absolute;left:0">QL</span><span style="position:absolute;left:1000px">QM</span><span style="position:absolute;right:0">QR</span>'; document.querySelector(".op-onepage").prepend(r); }
  // ?anyorientation on the URL: as if the page did not fix the sheet's orientation, so the dialog's own choice
  // applies (the size descriptor is taken out of the page's @page rule). Used to print portrait.
  if (/[?&]anyorientation\b/.test(location.search)) { const walk = (rules) => { for (const r of rules) { if (r instanceof CSSPageRule) r.style.removeProperty("size"); else if (r.cssRules) walk(r.cssRules); } }; for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) {} } }
  return JSON.stringify({ activated: done, open: [...document.querySelectorAll(".op-v3-card")].filter((c) => !c.querySelector(".bw-asm-group-body").hidden).length, svgs: ["#sankeyDiagram svg", "#dependencyDiagram svg", "#parallelCoordinates svg", "#wombat-svg"].map((s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : null; }) });
})()
