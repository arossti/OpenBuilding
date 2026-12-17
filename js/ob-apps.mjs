/**
 * The OpenBuilding.ca tools, in the order a building passes through them (Andy 2026-12-10): the website, Take Off,
 * OBJECTIVE with its Builders beneath it, then the two ends, the OBC Matrix and ABCD. One list for every app's
 * View menu (fillToolsMenu, which also adds the light / dark switch) and for Take Off's ecosystem map
 * (js/ecosystem-map.mjs), so a tool is named, ordered and linked the same way everywhere.
 *
 * `parent` marks a Builder as OBJECTIVE's: indented under it in a menu, inside its hyperedge on the map, and
 * opened in a popup over the page (js/builder-popup.mjs), never in a tab of its own (Andy 2026-12-10).
 */

import { openBuilder } from "./builder-popup.mjs";
import { OBJECTIVE_NAME } from "./shared/version.mjs";

/** A click on a Builder's link opens it in the popup; ⌘- or Ctrl-click still gives it a tab of its own */
export function popupOnClick(el, app, href) {
  el.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    openBuilder(href, app.name);
  });
}

export const APPS = [
  {
    id: "ob",
    num: "1",
    code: "OB",
    name: "OpenBuilding.ca",
    href: "https://openbuilding.ca",
    icon: "lucide-house",
    external: true,
    role: "The blog and learning resources."
  },
  {
    id: "takeoff",
    num: "2",
    code: "TO",
    name: "Take Off, Eh!",
    href: "takeoffeh.html",
    icon: "lucide-ruler-dimension-line",
    role: "Measures a building from its PDF drawings: walls, openings, roofs, floors, stairs and the grid. First, when there are drawings and no model."
  },
  {
    id: "objective",
    num: "3",
    code: "OBJ",
    name: OBJECTIVE_NAME,
    href: "objectivepro.html",
    icon: "lucide-zap",
    role: "The building's energy use intensity: its Target model beside the code's Reference, and the CSA F280 heat loss and gain. In early design to set the targets, at permit to show compliance."
  },
  {
    id: "materials",
    num: "3.1",
    code: "MAT",
    name: "Materials",
    href: "builders/material-builder.html",
    icon: "lucide-brick-wall",
    parent: "objective",
    role: "Physical properties, embodied carbon with its EPD sources, and prices."
  },
  {
    id: "assemblies",
    num: "3.2",
    code: "ASM",
    name: "Assembly Builder",
    short: "Assemblies",
    href: "builders/assembly-builder.html",
    icon: "lucide-layers",
    parent: "objective",
    role: "Wall, roof and floor assemblies: RSI, embodied carbon and cost per m²."
  },
  {
    id: "sections",
    num: "3.3",
    code: "SEC",
    name: "Section Builder",
    short: "Sections",
    href: "builders/section-builder.html",
    icon: "lucide-drafting-compass",
    parent: "objective",
    role: "Junctions in section: eave, typical floor and footing."
  },
  {
    id: "openings",
    num: "3.4",
    code: "OPN",
    name: "Opening Builder",
    short: "Openings",
    href: "builders/opening-builder.html",
    icon: "lucide-door-open",
    parent: "objective",
    role: "Windows, doors and skylights in their wall, with each product's frame data."
  },
  {
    id: "obc",
    num: "4",
    code: "OBC",
    name: "OBC Matrix",
    href: "obcmatrix.html",
    icon: "lucide-grid-3x3",
    role: "The 2024 Ontario Building Code Data Matrix for a permit application. It shares its common fields with OBJECTIVE."
  },
  {
    id: "abcd",
    num: "5",
    code: "ABCD",
    name: "ABCD",
    href: "https://abcd.earth",
    icon: "lucide-building-2",
    external: true,
    role: "The whole building in one model, BIM and BEM. What each tool here makes comes back to it as a file."
  }
];

const SVG_NS = "http://www.w3.org/2000/svg";

function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "ob-icon ob-icon-em");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", "graphics/icons.svg#" + name);
  svg.appendChild(use);
  return svg;
}

/**
 * The light / dark switch, a View menu's item (Andy 2026-12-17; docs/workplans/O5-LIGHT-MODE.md): it names what a
 * click will show, as Show Help / Hide Help does. js/shared/theme-boot.js does the switching and keeps the words
 * and the icon in step; every page's menu gets it here, with the tools.
 */
function themeItem() {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "dropdown-item";
  b.id = "ob-theme-toggle";
  b.setAttribute("data-ob-theme-toggle", "");
  const svg = icon("lucide-sun");
  svg.firstChild.setAttribute("data-ob-theme-icon", "");
  b.appendChild(svg);
  b.appendChild(document.createTextNode(" "));
  const label = document.createElement("span");
  label.setAttribute("data-ob-theme-label", "");
  label.textContent = "Light Mode";
  b.appendChild(label);
  window.setTimeout(() => window.OBTheme?.refresh(), 0); // once it is in the page
  return b;
}

/**
 * Append the light / dark switch and the tools to a View menu (`ul.op-menu`), after a divider and the "OpenBuilding.ca tools" header. The page
 * the menu is on (`current`, an APPS id) is named but not linked; every other opens in a new tab, so the work on
 * this page stays where it is. `prefix` is a path back to the site's root, for a page not at it.
 */
export function fillToolsMenu(ul, current, prefix = "") {
  if (!ul) return;
  const li = (child) => {
    const el = document.createElement("li");
    el.appendChild(child);
    ul.appendChild(el);
  };
  li(themeItem());
  const hr = document.createElement("hr");
  hr.className = "dropdown-divider";
  li(hr);
  const h = document.createElement("h6");
  h.className = "dropdown-header";
  h.textContent = "OpenBuilding.ca tools";
  li(h);
  for (const app of APPS) {
    const here = app.id === current;
    // This page's own entry is a disabled item, so a menu's arrow keys pass over it
    const a = document.createElement(here ? "button" : "a");
    a.className = "dropdown-item ob-tools-item" + (app.parent ? " ob-tools-sub" : "") + (here ? " ob-tools-here" : "");
    if (here) {
      a.type = "button";
      a.disabled = true;
      a.setAttribute("aria-current", "page");
    } else {
      a.href = app.external ? app.href : prefix + app.href;
      if (app.parent) popupOnClick(a, app, a.getAttribute("href"));
      else {
        a.target = "_blank";
        a.rel = "noopener";
      }
    }
    a.title = app.role;
    a.appendChild(icon(app.icon));
    a.appendChild(document.createTextNode(" " + app.name));
    if (here) {
      const k = document.createElement("span");
      k.className = "op-menu-key";
      k.textContent = "this app";
      a.appendChild(k);
    } else if (app.external) {
      const k = document.createElement("span");
      k.className = "op-menu-key";
      k.textContent = app.href.replace("https://", "");
      a.appendChild(k);
    }
    li(a);
  }
}
