import { setZoom, state } from "../state.js";
import { toggleSidebar } from "../ui/toolbar.js";
import { undo, redo } from "../history/history.js";
import { ZOOM_FACTOR } from "../constants.js";

function buildKeyCombo(p) {
  const parts = [];
  if (p.keyIsDown(p.CONTROL) || p.keyIsDown(91)) parts.push("control");
  if (p.keyIsDown(p.SHIFT)) parts.push("shift");
  parts.push(p.key.toLowerCase());

  return parts.join("+");
}

export function registerKeyboardHandlers(p, circuit, renderNodes, wires, actions) {
  // 1. Canvas-specific tool shortcuts (only active when the canvas has focus)
  const shortcuts = {
    "tab": () => toggleSidebar(),
    "control+s": () => actions.openSaveModal(),
    "control+shift+x": () => actions.openWarningModal(),
    "control+,": () => actions.openSettings(),
    "control+z": () => undo(),
    "control+shift+z": () => redo(),
    "control+=": () => setZoom(state.camera.zoom * ZOOM_FACTOR, p.mouseX, p.mouseY),
    "control+-": () => setZoom(state.camera.zoom / ZOOM_FACTOR, p.mouseX, p.mouseY),
  }

  p.keyPressed = function (event) {
    if (state.ui.labelEditing) return;
    if (document.activeElement?.tagName === "INPUT" && event.key !== "Escape") return;

    const combo = buildKeyCombo(p);
    if (shortcuts[combo]) {
      event.preventDefault();
      if (state.wireEditing.active) state.wireEditing.reset();
      shortcuts[combo]();
    }
  };

  // 2. Native Global Escape Listener
  // This runs independently of p5 canvas focus, catching Escape even inside active inputs!
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.ui.isAnyModalOpen) {
      e.preventDefault();
      actions.closeAllModals();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "s") e.preventDefault();
  });
}