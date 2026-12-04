/**
 * A menu bar without Bootstrap: Take Off, Eh!'s File / Edit / View (Andy 2026-12-04, "like O4 has").
 *
 * The markup is O4's (objectivepro.html): `.op-menubar` holding `.dropdown`s, each a `.op-menu-btn` toggle and a
 * `ul.op-menu` of `.dropdown-item` buttons; the styles are O4's (obstyles.css), with Take Off's own rules for what
 * Bootstrap's CSS gives O4 (hidden until shown, placed under its toggle). The behaviour is a menu bar's, as
 * js/objective4.mjs wireMenus gives O4's:
 * - a click on a title opens its menu, a second click or a click elsewhere closes it;
 * - while one is open, the pointer resting on another title opens that one instead;
 * - ↓ / ↑ move through the items, ← / → to the next menu, Escape closes and gives the focus back to the title;
 * - choosing an item closes the menu, and the item runs its own onclick.
 */

export function wireMenubar(bar) {
  if (!bar) return;
  const toggles = [...bar.querySelectorAll(".op-menu-btn")];
  // The shortcuts are written as a Mac's (⌘Z); elsewhere they read Ctrl+Z
  if (!/Mac|iPhone|iPad/.test(window.navigator.platform || window.navigator.userAgent)) {
    bar.querySelectorAll(".op-menu-key").forEach((k) => {
      k.textContent = k.textContent.replace("⇧⌘", "Ctrl+Shift+").replace("⌘", "Ctrl+");
    });
  }
  const menuOf = (t) => t.parentElement.querySelector(".op-menu");
  const itemsOf = (t) => [...menuOf(t).querySelectorAll(".dropdown-item:not(:disabled)")];
  const openToggle = () => toggles.find((t) => t.classList.contains("show"));

  const close = (t, focusTitle) => {
    if (!t) return;
    t.classList.remove("show");
    t.setAttribute("aria-expanded", "false");
    menuOf(t).classList.remove("show");
    if (focusTitle) t.focus();
    // A chosen item gives the focus back, or the page's keys (⌘Z, ← →) would land in a hidden menu
    else if (menuOf(t).contains(document.activeElement)) document.activeElement.blur();
  };
  const open = (t, focusFirst) => {
    const was = openToggle();
    if (was && was !== t) close(was);
    t.classList.add("show");
    t.setAttribute("aria-expanded", "true");
    menuOf(t).classList.add("show");
    if (focusFirst) itemsOf(t)[0]?.focus();
  };
  const step = (t, by) => toggles[(toggles.indexOf(t) + by + toggles.length) % toggles.length];

  for (const t of toggles) {
    t.setAttribute("aria-haspopup", "true");
    t.setAttribute("aria-expanded", "false");
    t.addEventListener("click", () => (t.classList.contains("show") ? close(t) : open(t)));
    t.addEventListener("mouseenter", () => {
      const was = openToggle();
      if (was && was !== t) {
        open(t);
        t.focus(); // so the arrow keys follow the menu the pointer opened
      }
    });
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        open(t, true);
      }
    });
    const menu = menuOf(t);
    menu.addEventListener("click", (e) => {
      if (e.target.closest(".dropdown-item")) close(t);
    });
    menu.addEventListener("keydown", (e) => {
      // A key inside an open menu is the menu's: the page's own keys (← → pages, Enter ends a polyline) wait
      if (!menu.classList.contains("show")) return;
      e.stopPropagation();
      const items = itemsOf(t);
      const at = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const by = e.key === "ArrowDown" ? 1 : -1;
        items[(at + by + items.length) % items.length]?.focus();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        open(step(t, e.key === "ArrowRight" ? 1 : -1), true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close(t, true);
      }
    });
  }

  document.addEventListener("mousedown", (e) => {
    if (!bar.contains(e.target)) close(openToggle());
  });
  // Escape with a menu open closes it and nothing else: captured, so the page's Escape cascade (cancel a drawing,
  // close a panel) never sees it
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && openToggle()) {
        e.preventDefault();
        e.stopPropagation();
        close(openToggle(), true);
      }
    },
    true
  );
}
