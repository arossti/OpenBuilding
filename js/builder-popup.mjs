/**
 * A Builder opened inside the app it is chosen from (Andy 2026-12-10): a popup over the page, as OBJECTIVE's S11
 * row IDs open one (js/objective-builders.mjs), never a tab of its own. Chosen from a View menu or Take Off's map
 * there is no row to apply to: the Assembly and Opening Builders open in their `embed` mode, alone in the frame as
 * OBJECTIVE shows them, and their Cancel or Apply Selected closes the popup; the Material and Section Builders, which
 * have no such mode, open whole. Each Builder's own tab is a link in the popup's bar. A native <dialog>: Escape, the
 * close button or a click outside it closes it.
 */

// The Builders with an `embed` mode (?embed=1: the Builder alone, Apply Selected and Cancel posting a message)
const EMBEDS = /(assembly|opening)-builder\.html$/;

let dialog = null;

function build() {
  dialog = document.createElement("dialog");
  dialog.id = "ob-builder-popup";
  dialog.className = "ob-popup";
  dialog.innerHTML = `<div class="ob-popup-bar">
      <span class="ob-popup-title"></span>
      <a class="ob-popup-tab" target="_blank" rel="noopener">Open in its own tab</a>
      <button class="ob-popup-close" type="button" aria-label="Close">&times;</button>
    </div>
    <iframe class="ob-popup-frame" title="Builder"></iframe>`;
  dialog.querySelector(".ob-popup-close").addEventListener("click", () => dialog.close());
  dialog.querySelector(".ob-popup-tab").addEventListener("click", () => dialog.close());
  // A click on the backdrop lands on the dialog itself, outside its box
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
  // The frame is emptied on close, so the next Builder starts clean and a closed one costs nothing
  dialog.addEventListener("close", () => {
    dialog.querySelector(".ob-popup-frame").src = "about:blank";
  });
  document.body.appendChild(dialog);
  // An embedded Builder's Cancel or Apply Selected: nothing to apply to here, so either closes it (this site only)
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !dialog.open || !e.data) return;
    if (e.data.type === "ob-builder-cancel" || e.data.type === "ob-builder-apply") dialog.close();
  });
}

/** Open the Builder at `href` (a path from this page) under the title `name` */
export function openBuilder(href, name) {
  if (!dialog) build();
  dialog.querySelector(".ob-popup-title").textContent = name;
  dialog.querySelector(".ob-popup-tab").href = href;
  const frame = dialog.querySelector(".ob-popup-frame");
  frame.title = name;
  frame.src = EMBEDS.test(href) ? href + "?embed=1" : href;
  if (!dialog.open) dialog.showModal();
}
