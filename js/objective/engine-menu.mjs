// The Engine menu, between Edit and View (Andy 2026-12-15, docs/workplans/O4-CROSSROADS.md): which methods the
// model on screen runs, so they are never mixed. Static (O3's: S10's NRC or PH Method on the degree days, F280
// Mode allowed), Monthly (ISO 52016-1's monthly balances) or Hourly (ISO 52016-1's hourly heating and, since O5-V9,
// hourly cooling). Named for what each does, never for a standard (Andy 2026-12-14). One per model, as every input
// (Andy 2026-12-15: "yes per model"): the menu acts on the model on screen and says which.
//
// Choosing sets the model's switches with it, F280 Mode (S21) and S10's method (d_80), then its engine, each
// through the StateManager as a section's dropdown does (the engine recomputes and restamps; S10 and S21 then
// offer only the engine's choices). The engine's rules are EnergyNodes' (window.TEUI.Engines); a model whose
// switches disagree with its engine is refused there by name, never set to fit here.

const NAMES = ["Static", "Monthly", "Hourly"];

// S10's method under Static before the model left it, per model, for this page's life: the method it returns to
const staticMethod = {};

const teui = () => window.TEUI || {};
const prefix = () => (teui().ReferenceToggle?.isReferenceMode?.() ? "ref_" : "");
const modelName = () => (prefix() ? "Reference" : "Target");
const get = (id) => teui().StateManager?.getValue(prefix() + id);
const set = (id, value) => teui().StateManager.setValue(prefix() + id, value, "user-modified");

function current() {
  return get("engine") || "Static";
}

function choose(engine, say) {
  const E = teui().Engines;
  if (!E?.ENGINES[engine] || !teui().StateManager) return;
  const p = prefix();
  const methods = E.ENGINES[engine].methods;
  const method = get("d_80") || "NRC 40%";
  if (E.ENGINES.Static.methods.includes(method)) staticMethod[p] = method;
  let next = method;
  let note = "";
  if (!methods.includes(method)) {
    if (engine === "Static") {
      // the method it ran before it left Static, else S10's own default (NRC 40%), said
      next = staticMethod[p] || "NRC 40%";
      if (!staticMethod[p]) note = ` S10's method is ${next}, its default: choose another there.`;
    } else {
      next = methods[0];
    }
  }
  if (!E.ENGINES[engine].f280 && get("f280_mode") === "On") {
    set("f280_mode", "Off");
    note += " F280 Mode is Off: it runs under Static only.";
  }
  if (next !== method) set("d_80", next);
  set("engine", engine);
  sync();
  say(`${modelName()}: the ${engine} engine (S10 ${next}).${note}`, note ? "warning" : "success");
}

function sync() {
  const engine = current();
  document.querySelectorAll("#op-engine-menu [data-engine]").forEach((b) => {
    const on = b.dataset.engine === engine;
    b.classList.toggle("op-on", on);
    b.setAttribute("aria-checked", String(on));
  });
  const head = document.getElementById("op-engine-model");
  if (head) head.textContent = `${modelName()} model`;
}

export function initEngineMenu(say) {
  const menu = document.getElementById("op-engine-menu");
  if (!menu) return;
  for (const b of menu.querySelectorAll("[data-engine]")) {
    if (!NAMES.includes(b.dataset.engine)) continue;
    b.addEventListener("click", () => choose(b.dataset.engine, say));
  }
  // the menu says the model on screen's engine whenever it opens, so a file, a copy or the other model's own
  // choice is never shown stale
  document.getElementById("op-menu-engine")?.addEventListener("show.bs.dropdown", sync);
  sync();
}
