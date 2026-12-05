#!/usr/bin/env node
/**
 * The site's icons, one sprite: graphics/icons.svg (Andy 2026-12-04: "This app predated our use of Lucide" — move
 * to Lucide, and where ABCD has its own glyph, use ABCD's).
 *
 * Two sources, both kept in the repo so the sprite builds offline:
 * - graphics/icons/lucide/<name>.svg — Lucide icons (ISC, graphics/icons/lucide/LICENSE), only the ones a page uses,
 *   as ABCD keeps them (artex-osx/assets/icons/lucide/).
 * - graphics/icons/brand/<name>.svg — a filled brand mark Lucide does not draw: GitHub's, from Octicons (MIT,
 *   graphics/icons/brand/LICENSE; @primer/octicons build/svg/mark-github-16.svg). Symbols brand-<name>.
 * - graphics/icons/abcd/<key>.svg — ABCD.EARTH's Architecture glyphs (arch_glyphs.rs, Andy's drawing), taken from
 *   the app's own contact sheet, which paints them through the same GlyphCanvas as the app's buttons. Their two inks
 *   become CSS variables: the light pen (the house) --glyph-ink, the action pen (the tool's lit line) --glyph-action.
 *
 * Which icons: graphics/icons/icons.json. Symbols are named lucide-<name> and abcd-<key>; a page draws one as
 *   <svg class="ob-icon" aria-hidden="true"><use href="graphics/icons.svg#lucide-zoom-in" /></svg>
 *
 * Usage:
 *   npm run icons                          rebuild the sprite from what the repo holds
 *   npm run icons -- --lucide <dir>        first copy the listed Lucide icons from <dir> (lucide-static's icons/,
 *                                          e.g. from `npm pack lucide-static`), and its LICENSE from <dir>/..
 *   npm run icons -- --abcd-sheet <file>   first take the listed ABCD glyphs from the contact sheet <file>
 *                                          (ABCD.EARTH artex-osx: `cargo test --release glyph_sheet_renders_every_face`
 *                                          writes target/rose_sheet.html)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIR = path.join(ROOT, "graphics/icons");
const LIST = JSON.parse(fs.readFileSync(path.join(DIR, "icons.json"), "utf8"));
const args = process.argv.slice(2);
const arg = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};

// ── Lucide: copy the listed icons and the licence ──
const lucideFrom = arg("--lucide");
if (lucideFrom) {
  fs.mkdirSync(path.join(DIR, "lucide"), { recursive: true });
  for (const name of LIST.lucide) {
    fs.copyFileSync(path.join(lucideFrom, `${name}.svg`), path.join(DIR, "lucide", `${name}.svg`));
  }
  const lic = path.join(lucideFrom, "..", "LICENSE");
  if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(DIR, "lucide", "LICENSE"));
  console.log(`lucide: ${LIST.lucide.length} icons from ${lucideFrom}`);
}

// ── ABCD: the listed glyphs, from the contact sheet's dark colourway ──
const INK = "#e8e8e8"; // arch_glyphs::inks(true)[0], the light pen
const ACTION = "#00b4ff"; // arch_glyphs::inks(true)[1], the action pen
const sheet = arg("--abcd-sheet");
if (sheet) {
  const html = fs.readFileSync(sheet, "utf8");
  const start = html.indexOf("<div class='way dark'>");
  if (start < 0) throw new Error(`${sheet}: no dark colourway of the Architecture glyphs`);
  const dark = html.slice(start, html.indexOf("</div></div>", start));
  const byKey = new Map();
  for (const fig of dark.split("<figure class='cell'>").slice(1)) {
    const key = /<span>([^<]+)<\/span>/.exec(fig)?.[1];
    const label = /<b>([^<]+)<\/b>/.exec(fig)?.[1];
    const m = /viewBox='([^']+)'>([\s\S]*?)<\/svg>/.exec(fig);
    if (key && m) byKey.set(key, { label, viewBox: m[1], body: m[2] });
  }
  fs.mkdirSync(path.join(DIR, "abcd"), { recursive: true });
  for (const name of LIST.brand || []) {
    const svg = fs.readFileSync(path.join(DIR, "brand", `${name}.svg`), "utf8");
    symbols.push(
      `  <symbol id="brand-${name}" viewBox="${attr(svg, "viewBox")}"><g fill="currentColor">${inner(svg)}</g></symbol>`
    );
  }
  for (const key of LIST.abcd) {
    const g = byKey.get(key);
    if (!g) throw new Error(`${sheet}: no Architecture glyph "${key}"`);
    const body = g.body
      .replace(/stroke='([^']+)' style='stroke-width:/g, (_, c) => {
        const v = c === INK ? "var(--glyph-ink, currentColor)" : c === ACTION ? "var(--glyph-action, currentColor)" : c;
        return `style='stroke:${v};stroke-width:`;
      })
      .replace(/fill='(#[0-9a-f]{6})'/g, (_, c) =>
        c === INK
          ? "style='fill:var(--glyph-ink, currentColor)'"
          : c === ACTION
            ? "style='fill:var(--glyph-action, currentColor)'"
            : `fill='${c}'`
      );
    const svg =
      `<!-- ABCD.EARTH Architecture glyph "${g.label}" (${key}), arch_glyphs.rs, taken by build-icons.mjs from ` +
      `${path.basename(sheet)} -->\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${g.viewBox}" overflow="visible">${body}</svg>\n`;
    fs.writeFileSync(path.join(DIR, "abcd", `${key}.svg`), svg);
  }
  console.log(`abcd: ${LIST.abcd.length} glyphs from ${sheet}`);
}

// ── The sprite ──
const inner = (svg) =>
  /<svg[^>]*>([\s\S]*)<\/svg>/
    .exec(svg)[1]
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
const attr = (svg, k) => new RegExp(`<svg[^>]*\\s${k}="([^"]+)"`).exec(svg)?.[1];
const symbols = [];
for (const name of LIST.lucide) {
  const svg = fs.readFileSync(path.join(DIR, "lucide", `${name}.svg`), "utf8");
  symbols.push(
    `  <symbol id="lucide-${name}" viewBox="${attr(svg, "viewBox")}">` +
      `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
      `${inner(svg).replace(/\s*\n\s*/g, "")}</g></symbol>`
  );
}
for (const key of LIST.abcd) {
  const svg = fs.readFileSync(path.join(DIR, "abcd", `${key}.svg`), "utf8");
  symbols.push(
    `  <symbol id="abcd-${key.replace(/\./g, "-")}" viewBox="${attr(svg, "viewBox")}" overflow="visible">` +
      `${inner(svg)}</symbol>`
  );
}
const out =
  `<!-- The site's icons: built by schema/scripts/build-icons.mjs from graphics/icons/ (graphics/icons/icons.json); ` +
  `do not edit. Lucide icons are ISC (graphics/icons/lucide/LICENSE); abcd-* are ABCD.EARTH's Architecture glyphs; brand-github is Octicons' (MIT, graphics/icons/brand/LICENSE). -->\n` +
  `<svg xmlns="http://www.w3.org/2000/svg" style="display: none">\n${symbols.join("\n")}\n</svg>\n`;
fs.writeFileSync(path.join(ROOT, "graphics/icons.svg"), out);
console.log(`graphics/icons.svg: ${symbols.length} symbols`);
