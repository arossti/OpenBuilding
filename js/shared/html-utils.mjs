// html-utils.mjs
// App-agnostic HTML helpers used by any module that templates markup
// via string concatenation. Consolidated from four near-identical copies
// (two `esc` in the retired calculator's tabs; `escapeHtml` in objective4.mjs
// and the retired Database page) that had drifted in null-
// handling but not in output.
//
// Canonical export name is `esc` (short, the one most callers used).

const HTML_ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

// Escape the five HTML-significant characters. Accepts any value; null
// and undefined both render as empty string (matches the prior behaviour
// of both the `esc` and `escapeHtml` variants).
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);
}
