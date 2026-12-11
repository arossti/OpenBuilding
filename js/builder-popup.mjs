/**
 * A Builder opened inside the app it is chosen from (Andy 2026-12-10): a popup over the page that looks as
 * OBJECTIVE's S11 row IDs open one (js/objective-builders.mjs, #op-builder-modal): the Builder alone in a framed box,
 * 1000 px wide, no bar of its own, never a tab of its own. Chosen from a View menu or Take Off's map there is no row
 * to apply to: the Assembly and Opening Builders open in their `embed` mode, as OBJECTIVE shows them, and their
 * Cancel or Apply Selected closes the popup; the Material and Section Builders, which have no such mode, open whole,
 * a little wider. A click outside the box closes it, and Escape, whether the page or the Builder has the keys.
 */

// The Builders with an `embed` mode (?embed=1: the Builder alone, Apply Selected and Cancel posting a message)
const EMBEDS = /(assembly|opening)-builder\.html$/;

let dialog = null;

function build() {
  dialog = document.createElement("dialog");
  dialog.id = "ob-builder-popup";
  dialog.className = "ob-popup";
  dialog.innerHTML = `<iframe class="ob-popup-frame" title="Builder"></iframe>`;
  const frame = dialog.querySelector(".ob-popup-frame");
  // A click on the backdrop lands on the dialog itself, outside its box
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
  // Escape inside the Builder: its page is this site's, so its keys can be heard here
  frame.addEventListener("load", () => {
    try {
      frame.contentWindow.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && dialog.open) dialog.close();
      });
    } catch {
      // another origin's page: a click outside still closes it
    }
  });
  // The frame is emptied on close, so the next Builder starts clean and a closed one costs nothing
  dialog.addEventListener("close", () => {
    frame.src = "about:blank";
  });
  document.body.appendChild(dialog);
  // An embedded Builder's Cancel or Apply Selected: nothing to apply to here, so either closes it (this site only)
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !dialog.open || !e.data) return;
    if (e.data.type === "ob-builder-cancel" || e.data.type === "ob-builder-apply") dialog.close();
  });
}

/** Open the Builder at `href` (a path from this page), `name` its frame's title */
export function openBuilder(href, name) {
  if (!dialog) build();
  const frame = dialog.querySelector(".ob-popup-frame");
  frame.title = name;
  const embed = EMBEDS.test(href);
  frame.src = embed ? href + "?embed=1" : href;
  // OBJECTIVE's width for an embedded Builder; a whole Builder page a little wider
  dialog.classList.toggle("ob-popup-page", !embed);
  if (!dialog.open) dialog.showModal();
}
