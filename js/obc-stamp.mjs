/**
 * Section 01's Seal & Signature on obcmatrix.html: V3's uploader (OBC-Section01.js addFloatingStampUpload, verbatim:
 * click the panel, choose an image, it shows in the panel's place; click the image and it goes), with what V3 left
 * out: the image is kept in this browser (it was lost on every reload), it rides in OBJECTIVE's project file (rows 4
 * and 5, js/shared/obc-objective-share.mjs), and removing it asks first.
 *
 * Kept as a PNG of at most 400 px a side (the panel shows 200; 400 stays sharp in print and keeps the stored image,
 * and the file, small). Transparency survives, and the panel shows it on white, as on the paper it is stamped on.
 */
import { OBC_STAMP_KEY } from "./shared/obc-fields.mjs";

const MAX_SIDE = 400;

function shrink(dataUrl) {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function show(preview, placeholder, src) {
  preview.src = src;
  preview.style.display = "block";
  placeholder.style.display = "none";
}

// Wire the uploader V3 drew (once its section is drawn: call after the matrix's start-up).
export function initStamp(status) {
  const box = document.getElementById("floating-stamp-upload");
  const preview = document.getElementById("floating-stamp-preview");
  const placeholder = document.getElementById("floating-stamp-placeholder");
  if (!box || !preview || !placeholder) return;
  preview.title = "Seal & Signature: click to remove";

  const saved = localStorage.getItem(OBC_STAMP_KEY);
  if (saved) show(preview, placeholder, saved);

  // V3 sets the chosen image as the preview's src: keep it, a size down
  let keeping = false;
  new window.MutationObserver(async () => {
    const src = preview.getAttribute("src") || "";
    if (keeping || !src.startsWith("data:image/") || src === localStorage.getItem(OBC_STAMP_KEY)) return;
    keeping = true;
    const small = await shrink(src);
    keeping = false;
    if (!small) {
      status("That file could not be read as an image");
      return;
    }
    try {
      localStorage.setItem(OBC_STAMP_KEY, small);
      if (preview.src !== small) preview.src = small;
      status("Seal & Signature kept with this matrix");
    } catch {
      status("The seal image is too large to keep in this browser: try a smaller one");
    }
  }).observe(preview, { attributes: true, attributeFilter: ["src"] });

  // V3 removes it on a click: ask first (this listener runs before V3's, on the way down to the image)
  box.addEventListener(
    "click",
    (e) => {
      if (e.target !== preview) return;
      if (!window.confirm("Remove the Seal & Signature image?")) {
        e.stopPropagation();
        return;
      }
      localStorage.removeItem(OBC_STAMP_KEY);
      status("Seal & Signature removed");
    },
    true
  );
}
