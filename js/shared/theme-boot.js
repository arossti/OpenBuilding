/**
 * Light or dark, for every OpenBuilding.ca page (Andy 2026-12-17: "a light mode and a dark mode with a switch …
 * a global variant with common css for all pages"; docs/workplans/O5-LIGHT-MODE.md).
 *
 * A classic script, the FIRST thing in each page's <head>, ahead of the stylesheet, so the page is never drawn in
 * the other theme first. The choice is one key in this browser, `obTheme` ("light"; absent or anything else is
 * dark, the pages' own class), so every page of the site opens as the last one was left, and a page open in
 * another tab follows at once (the storage event). The theme is the class on <html>: `theme-dark` or
 * `theme-light` (obstyles.css §4 and §4b); print is the same from either (the light rules are screen-only).
 *
 * The switch is any element carrying `data-ob-theme-toggle`: a click anywhere on it changes the theme. Inside it,
 * `data-ob-theme-label` is given the words of what a click will do ("Light Mode" while dark) and a
 * `<use data-ob-theme-icon>` the matching icon. `window.OBTheme`: get(), set("light" | "dark"), toggle(),
 * refresh() (after adding a switch to the page). A change fires `ob-theme` on window ({ detail: { theme } }) for
 * what is drawn by script: a canvas or a diagram reads its inks again.
 */
(function () {
  var KEY = "obTheme";
  var root = document.documentElement;

  function stored() {
    try {
      return localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch (_e) {
      return "dark"; // storage refused (a private window): the page's own class
    }
  }

  function current() {
    return root.classList.contains("theme-light") ? "light" : "dark";
  }

  function refresh() {
    var next = current() === "light" ? "dark" : "light";
    var label = next === "light" ? "Light Mode" : "Dark Mode";
    var labels = document.querySelectorAll("[data-ob-theme-label]");
    for (var i = 0; i < labels.length; i++) labels[i].textContent = label;
    var icons = document.querySelectorAll("use[data-ob-theme-icon]");
    for (var j = 0; j < icons.length; j++) {
      var href = icons[j].getAttribute("href") || "";
      icons[j].setAttribute("href", href.replace(/#.*$/, "") + (next === "light" ? "#lucide-sun" : "#lucide-moon"));
    }
    var toggles = document.querySelectorAll("[data-ob-theme-toggle]");
    for (var k = 0; k < toggles.length; k++) toggles[k].setAttribute("title", "Show every page in " + label);
  }

  function apply(theme) {
    var light = theme === "light";
    if (light === root.classList.contains("theme-light") && light !== root.classList.contains("theme-dark")) return;
    root.classList.toggle("theme-light", light);
    root.classList.toggle("theme-dark", !light);
    refresh();
    window.dispatchEvent(new CustomEvent("ob-theme", { detail: { theme: light ? "light" : "dark" } }));
  }

  function set(theme) {
    var t = theme === "light" ? "light" : "dark";
    try {
      if (t === "light") localStorage.setItem(KEY, "light");
      else localStorage.removeItem(KEY);
    } catch (_e) {
      /* not kept: the page still changes */
    }
    apply(t);
  }

  apply(stored());

  window.addEventListener("storage", function (e) {
    if (e.key === KEY || e.key === null) apply(stored());
  });
  // A page brought back by Back or Forward was kept as it was left, and a kept page is sent no storage event
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) apply(stored());
  });
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest("[data-ob-theme-toggle]");
    if (t) set(current() === "light" ? "dark" : "light");
  });
  document.addEventListener("DOMContentLoaded", refresh);

  window.OBTheme = {
    get: current,
    set: set,
    toggle: function () {
      set(current() === "light" ? "dark" : "light");
    },
    refresh: refresh
  };
})();
