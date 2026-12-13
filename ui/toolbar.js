import { spawnPrimitiveNode, spawnCompositeNode } from "../render/RenderNode.js";
import { state, screenToWorld, canZoomOut, canZoomIn, onZoomChange, setZoom } from "../state.js";
import {
  saveCompositeGate,
  loadCompositeGate,
  listCompositeGates,
  buildCircuitFromData,
  listCompositeFolders,
  createCompositeFolder,
  listGatesInFolder,
  DEFAULT_FOLDER,
} from "../persistence.js";
import {
  themes,
  getActiveThemeId,
  setActiveThemeId,
  SIGNAL_STATE_LABELS,
  setSignalColor,
  getSignalColors,
  resetSignalColors,
} from "../render/theme.js";
import { createModal } from "./modal.js";
import { spawnBusNode } from "../render/BusNode.js";
import { showMenu, populateFolderSubmenu } from "./contextMenu.js";
import { undo, redo, canUndo, canRedo, onHistoryChange } from "../history/history.js";
import { MIN_ZOOM, MAX_ZOOM, ZOOM_FACTOR } from "../constants.js";



// ─── Modal helpers ──────────────────────────────────────────────
const modal = document.getElementById("save-gate-modal");
const modalInput = document.getElementById("gate-name-input");
const modalSave = document.getElementById("modal-save-btn");
const modalCancel = document.getElementById("modal-cancel-btn");

const clearWarningModal = document.getElementById("clear-warning-modal");
const clearCancel = document.getElementById("clear-cancel-btn");
const clearConfirm = document.getElementById("clear-confirm-btn");

let _renderNodes = null;
let _wires = null;
let _busNodes = null;
let _gateSpatialHash = null;
let _wireSpatialHash = null;

function clearCanvas(circuit) {
  if (state.intervalId !== null) {
    clearInterval(state.intervalId);
    state.intervalId = null;
  }
  circuit.clear();
  for (const node of _renderNodes) {
    _gateSpatialHash.remove(node);
  }
  for (const wire of _wires) {
    _wireSpatialHash.remove(wire);
  }
  _renderNodes.splice(0, _renderNodes.length);
  _wires.splice(0, _wires.length);
  _busNodes.splice(0, _busNodes.length);
}

// ─── Settings panel helpers ─────────────────────────────────────
const settingsOverlay = document.getElementById("settings-overlay");
const settingsCloseBtn = document.getElementById("settings-close-btn");
const themeGrid = document.getElementById("theme-grid");

// Signal colors sub-panel
const signalColorsOverlay = document.getElementById("signal-colors-overlay");
const signalColorGrid = document.getElementById("signal-color-grid");
const signalBackBtn = document.getElementById("signal-colors-back-btn");
const signalCloseBtn = document.getElementById("signal-colors-close-btn");
const signalResetBtn = document.getElementById("signal-reset-btn");
const openSignalColorsBtn = document.getElementById("btn-open-signal-colors");

// ─── Theme icon SVGs ────────────────────────────────────────────
const THEME_ICONS = {
  light: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="5"/>
    <line x1="12" y1="1" x2="12" y2="3"/>
    <line x1="12" y1="21" x2="12" y2="23"/>
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
    <line x1="1" y1="12" x2="3" y2="12"/>
    <line x1="21" y1="12" x2="23" y2="12"/>
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
  </svg>`,
  dark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
  </svg>`,
};

const THEME_DESCRIPTIONS = {
  light: "Clean and bright",
  dark: "Easy on the eyes",
};

function renderThemeGrid() {
  themeGrid.innerHTML = "";
  const activeId = getActiveThemeId();

  for (const [id, entry] of Object.entries(themes)) {
    const card = document.createElement("button");
    card.className = `theme-card${id === activeId ? " active" : ""}`;
    card.dataset.themeId = id;

    card.innerHTML = `
      <div class="theme-card-icon ${id}-icon">
        ${THEME_ICONS[id] || THEME_ICONS.dark}
      </div>
      <div class="theme-card-info">
        <span class="theme-card-name">${entry.label}</span>
        <span class="theme-card-desc">${THEME_DESCRIPTIONS[id] || ""}</span>
      </div>
      <div class="theme-card-radio">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white"
          stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
    `;

    card.addEventListener("click", () => {
      setActiveThemeId(id);
      renderThemeGrid();
    });

    themeGrid.appendChild(card);
  }
}

// ─── Signal Color Grid ──────────────────────────────────────────
function renderSignalColorGrid() {
  signalColorGrid.innerHTML = "";
  const current = getSignalColors();

  for (const [key, label] of Object.entries(SIGNAL_STATE_LABELS)) {
    const row = document.createElement("div");
    row.className = "signal-color-row";

    const hex = current[key];

    row.innerHTML = `
      <div class="signal-color-swatch-wrapper">
        <span class="signal-color-swatch" style="background:${hex}"></span>
        <input type="color" class="signal-color-input" value="${hex}" data-key="${key}">
      </div>
      <span class="signal-color-label">${label}</span>
      <span class="signal-color-hex">${hex.toUpperCase()}</span>
    `;

    // Click swatch → open native picker
    const swatch = row.querySelector(".signal-color-swatch");
    const input = row.querySelector(".signal-color-input");
    swatch.addEventListener("click", () => input.click());

    // Update color on change
    input.addEventListener("input", (e) => {
      const newHex = e.target.value;
      swatch.style.background = newHex;
      row.querySelector(".signal-color-hex").textContent = newHex.toUpperCase();
      setSignalColor(key, newHex);
    });

    signalColorGrid.appendChild(row);
  }
}

// ─── Signal Colors Sub-Panel Logic ──────────────────────────────
let _settingsModal = null;

function openSignalColorsPanel() {
  settingsOverlay.classList.remove("open");
  signalColorsOverlay.classList.add("open");
  renderSignalColorGrid();
  state.ui.isAnyModalOpen = true;
}

function closeSignalColorsPanel() {
  signalColorsOverlay.classList.remove("open");
  state.ui.isAnyModalOpen = false;
}

function backToSettings() {
  signalColorsOverlay.classList.remove("open");
  settingsOverlay.classList.add("open");
  renderThemeGrid();
}

openSignalColorsBtn.addEventListener("click", openSignalColorsPanel);
signalBackBtn.addEventListener("click", backToSettings);
signalCloseBtn.addEventListener("click", closeSignalColorsPanel);
signalResetBtn.addEventListener("click", () => {
  resetSignalColors();
  renderSignalColorGrid();
});

// Close signal panel on overlay click
signalColorsOverlay.addEventListener("click", (e) => {
  if (e.target === signalColorsOverlay) closeSignalColorsPanel();
});

// ─── Sidebar collapse / expand ──────────────────────────────────
const sidebar = document.getElementById("sidebar");
const sidebarCollapseBtn = document.getElementById("sidebar-collapse-btn");
const sidebarExpandBtn = document.getElementById("sidebar-expand-btn");

function collapseSidebar() {
  sidebar.classList.add("collapsed");
  sidebarExpandBtn.classList.add("visible");
}

function expandSidebar() {
  sidebar.classList.remove("collapsed");
  sidebarExpandBtn.classList.remove("visible");
}

export function toggleSidebar() {
  if (sidebar.classList.contains("collapsed")) expandSidebar();
  else collapseSidebar();
}

sidebarCollapseBtn.addEventListener("click", collapseSidebar);
sidebarExpandBtn.addEventListener("click", expandSidebar);

// ─── Section collapse / expand ──────────────────────────────────
document.querySelectorAll(".sidebar-section-header").forEach(header => {
  header.addEventListener("click", () => {
    const section = header.closest(".sidebar-section");
    section.classList.toggle("collapsed");
  });
});

// ─── Sidebar composite section ──────────────────────────────────
const compositeSection = document.getElementById("composite-section");
const compositeFoldersContainer = document.getElementById("composite-folders-container");

// ─── Custom tooltip ───────────────────────────────────────────
const tooltip = document.getElementById("sidebar-tooltip");
let _tooltipTimeout = null;

function showTooltip(e, text) {
  clearTimeout(_tooltipTimeout);
  tooltip.textContent = text;
  tooltip.classList.add("visible");
  positionTooltip(e);
}

function positionTooltip(e) {
  const x = Math.min(e.clientX + 10, window.innerWidth - tooltip.offsetWidth - 10);
  const y = e.clientY - tooltip.offsetHeight - 8;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${Math.max(y, 4)}px`;
}

function hideTooltip() {
  _tooltipTimeout = setTimeout(() => {
    tooltip.classList.remove("visible");
  }, 50);
}

export const collapsedFolders = new Set();

export function refreshCompositeSection(p = null) {
  compositeFoldersContainer.innerHTML = "";

  const folders = listCompositeFolders();
  const allGates = listCompositeGates();

  if (allGates.length === 0 && folders.length <= 1) {
    const empty = document.createElement("p");
    empty.className = "composite-empty";
    empty.textContent = "No saved gates";
    compositeFoldersContainer.appendChild(empty);
    return;
  }

  const folderIconSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
  const chevronSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;

  folders.forEach(folderName => {
    const gates = listGatesInFolder(folderName);

    const folderEl = document.createElement("div");
    folderEl.className = "composite-folder";
    if (collapsedFolders.has(folderName)) {
      folderEl.classList.add("collapsed");
    }

    // Folder header
    const header = document.createElement("button");
    header.className = "composite-folder-header";
    header.innerHTML = `
      <span class="composite-folder-icon">${folderIconSvg}</span>
      <span class="composite-folder-label">${folderName}</span>
      <span class="composite-folder-chevron">${chevronSvg}</span>
    `;
    header.addEventListener("click", () => {
      folderEl.classList.toggle("collapsed");
      if (folderEl.classList.contains("collapsed")) {
        collapsedFolders.add(folderName);
      } else {
        collapsedFolders.delete(folderName);
      }
    });
    // Right-click: show folder context menu
    if (folderName !== DEFAULT_FOLDER) {
      header.addEventListener("contextmenu", (e) => {
        showMenu("folder-context-menu", e.clientX, e.clientY, folderName);
      });
    }
    folderEl.appendChild(header);

    // Folder content
    const content = document.createElement("div");
    content.className = "composite-folder-content";

    if (gates.length === 0) {
      const emptyMsg = document.createElement("p");
      emptyMsg.className = "composite-folder-empty";
      emptyMsg.textContent = "Empty folder";
      content.appendChild(emptyMsg);
    } else {
      const grid = document.createElement("div");
      grid.className = "sidebar-btn-grid";

      gates.forEach(name => {
        const btn = document.createElement("button");
        btn.className = "addComponent composite-btn";
        btn.textContent = name;

        // Left-click: place the gate
        btn.addEventListener("click", () => {
          const circuit = loadCompositeGate(name);
          if (!circuit) return;
          const compositeGate = buildCircuitFromData(circuit.circuitData, circuit.renderData);
          const { x: worldMouseX, y: worldMouseY } = p ? screenToWorld(p.mouseX, p.mouseY) : { x: 0, y: 0 };
          spawnCompositeNode(name, compositeGate, worldMouseX, worldMouseY);
        });

        // Right-click: show context menu
        btn.addEventListener("contextmenu", (e) => {
          showMenu("composite-context-menu", e.clientX, e.clientY, name, {
            onBeforeShow: () => {
              populateFolderSubmenu(name);
            }
          });
        })

        // Custom tooltip on hover (only if text is truncated)
        btn.addEventListener("mouseenter", (e) => {
          if (btn.scrollWidth > btn.clientWidth) {
            showTooltip(e, name);
          }
        });
        btn.addEventListener("mousemove", (e) => {
          if (tooltip.classList.contains("visible")) positionTooltip(e);
        });
        btn.addEventListener("mouseleave", hideTooltip);

        grid.appendChild(btn);
      });

      content.appendChild(grid);
    }

    folderEl.appendChild(content);
    compositeFoldersContainer.appendChild(folderEl);
  });
}

const saveAsCompositeBtn = document.getElementById("btn-save-gate");
const clearBtn = document.getElementById("btn-clear-canvas");
const settingsBtn = document.getElementById("btn-settings");
const zoomSlider = document.querySelector(".zoom-slider");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomInBtn = document.getElementById("zoom-in-btn");
const undoBtn = document.getElementById("undo-btn");
const redoBtn = document.getElementById("redo-btn");

function zoomToSlider(zoom) {
  return (Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM)) * 100;
}

function sliderToZoom(val) {
  return MIN_ZOOM * Math.pow(MAX_ZOOM / MIN_ZOOM, val / 100);
}

function syncZoomControls() {
  zoomInBtn.classList.toggle("disabled", !canZoomIn());
  zoomOutBtn.classList.toggle("disabled", !canZoomOut());

  if (zoomSlider) {
    zoomSlider.value = zoomToSlider(state.camera.zoom);
    syncZoomSliderFill();
  }
}

export function syncZoomSliderFill() {
  if (!zoomSlider) return;
  const min = zoomSlider.min === "" ? 0 : Number(zoomSlider.min);
  const max = zoomSlider.max === "" ? 100 : Number(zoomSlider.max);
  const val = Number(zoomSlider.value);
  const pct = max > min ? Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100)) : 0;
  zoomSlider.style.setProperty("--zoom-progress", `${pct}%`);
}

function syncHistoryButtons() {
  undoBtn.classList.toggle("disabled", !canUndo());
  redoBtn.classList.toggle("disabled", !canRedo());
}

// ─── Folder selection elements in save modal ─────────────────────
const folderSelect = document.getElementById("gate-folder-select");
const modalNewFolderBtn = document.getElementById("modal-new-folder-btn");
const modalNewFolderInline = document.getElementById("modal-new-folder-inline");
const modalNewFolderInput = document.getElementById("modal-new-folder-input");
const modalNewFolderCancel = document.getElementById("modal-new-folder-cancel");
const modalNewFolderSave = document.getElementById("modal-new-folder-save");

// ─── Standalone new folder modal (sidebar button) ────────────────
const newFolderModal = document.getElementById("new-folder-modal");
const newFolderNameInput = document.getElementById("new-folder-name-input");
const newFolderSaveBtn = document.getElementById("new-folder-save-btn");
const newFolderCancelBtn = document.getElementById("new-folder-cancel-btn");
const newFolderBtn = document.getElementById("btn-new-folder");

function populateFolderSelect() {
  folderSelect.innerHTML = "";
  const folders = listCompositeFolders();
  folders.forEach(name => {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    folderSelect.appendChild(opt);
  });
}

function showInlineNewFolder() {
  modalNewFolderInline.style.display = "";
  modalNewFolderInput.value = "";
  modalNewFolderInput.focus();
}

function hideInlineNewFolder() {
  modalNewFolderInline.style.display = "none";
  modalNewFolderInput.value = "";
}

function createInlineFolder() {
  const name = modalNewFolderInput.value.trim();
  if (!name) { modalNewFolderInput.focus(); return; }
  createCompositeFolder(name);
  populateFolderSelect();
  folderSelect.value = name;
  hideInlineNewFolder();
}

modalNewFolderBtn.addEventListener("click", showInlineNewFolder);
modalNewFolderCancel.addEventListener("click", hideInlineNewFolder);
modalNewFolderSave.addEventListener("click", createInlineFolder);
modalNewFolderInput.addEventListener("keydown", e => {
  if (e.key === "Enter") createInlineFolder();
  if (e.key === "Escape") hideInlineNewFolder();
});

// ─── Standalone new folder modal logic ───────────────────────────
function openNewFolderModal() {
  newFolderModal.classList.add("open");
  newFolderNameInput.value = "";
  newFolderNameInput.focus();
  state.ui.isAnyModalOpen = true;
}

function closeNewFolderModal() {
  newFolderModal.classList.remove("open");
  state.ui.isAnyModalOpen = false;
}

function confirmNewFolder() {
  const name = newFolderNameInput.value.trim();
  if (!name) { newFolderNameInput.focus(); return; }
  if (createCompositeFolder(name)) {
    refreshCompositeSection();
  }
  closeNewFolderModal();
}

newFolderBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  openNewFolderModal();
});
newFolderCancelBtn.addEventListener("click", closeNewFolderModal);
newFolderSaveBtn.addEventListener("click", confirmNewFolder);
newFolderNameInput.addEventListener("keydown", e => {
  if (e.key === "Enter") confirmNewFolder();
  if (e.key === "Escape") closeNewFolderModal();
});
newFolderModal.addEventListener("click", e => {
  if (e.target === newFolderModal) closeNewFolderModal();
});

// ─── Main init ──────────────────────────────────────────────────
export function initToolbar(
  p,
  circuit,
  renderNodes,
  wires,
  busNodes,
  gateSpatialHash,
  wireSpatialHash,
) {
  _renderNodes = renderNodes;
  _wires = wires;
  _busNodes = busNodes;
  _gateSpatialHash = gateSpatialHash;
  _wireSpatialHash = wireSpatialHash;

  const warningModal = createModal({
    overlay: clearWarningModal,
    focusElement: clearConfirm,
    onConfirm: () => clearCanvas(circuit),
    onOpen: () => p.noLoop(),
    onClose: () => p.loop(),
  });

  const saveModal = createModal({
    overlay: modal,
    focusElement: modalInput,
    onConfirm: () => {
      const name = modalInput.value.trim();
      if (!name) { modalInput.focus(); return false; };
      const folder = folderSelect.value || DEFAULT_FOLDER;
      saveCompositeGate(name, _renderNodes, _wires, _busNodes, folder);
      clearCanvas(circuit);
      refreshCompositeSection();
    },
    onOpen: () => {
      modalInput.value = "";
      hideInlineNewFolder();
      populateFolderSelect();
      p.noLoop();
    },
    onClose: () => p.loop(),
  });

  const settingsModal = createModal({
    overlay: settingsOverlay,
    onOpen: () => { renderThemeGrid(); },
  });

  // Built-in component buttons
  document.querySelectorAll(".addComponent").forEach(button => {
    button.addEventListener("click", () => {
      const type = button.dataset.type;
      if (!type) return;          // skip composite-btn clicks (no data-type)
      const { x: worldMouseX, y: worldMouseY } = screenToWorld(p.mouseX, p.mouseY);
      if (type === "bus") {
        spawnBusNode(worldMouseX, worldMouseY);
      } else {
        spawnPrimitiveNode(type, worldMouseX, worldMouseY);
      }
    });
  });

  syncHistoryButtons();
  onHistoryChange(syncHistoryButtons);
  undoBtn.addEventListener("click", () => undo());
  redoBtn.addEventListener("click", () => redo());

  syncZoomControls();
  onZoomChange(syncZoomControls);

  zoomOutBtn.addEventListener("click", () => {
    setZoom(state.camera.zoom / ZOOM_FACTOR, p.width / 2, p.height / 2);
  });

  zoomInBtn.addEventListener("click", () => {
    setZoom(state.camera.zoom * ZOOM_FACTOR, p.width / 2, p.height / 2);
  });

  if (zoomSlider) {
    zoomSlider.addEventListener("input", () => {
      setZoom(sliderToZoom(Number(zoomSlider.value)), p.width / 2, p.height / 2);
    });
  }

  // ─── Save as composite ────────────────────────────────────────
  saveAsCompositeBtn.addEventListener("click", () => saveModal.open());
  modalCancel.addEventListener("click", () => saveModal.close());
  modalSave.addEventListener("click", () => saveModal.confirm());
  modalInput.addEventListener("keydown", e => {
    if (e.key === "Enter") saveModal.confirm();
    else if (e.key === "Escape") saveModal.close();
  });

  // ─── Clear canvas ─────────────────────────────────────────────
  clearBtn.addEventListener("click", () => warningModal.open());
  clearCancel.addEventListener("click", () => warningModal.close());
  clearConfirm.addEventListener("click", () => warningModal.confirm());

  // ─── Settings panel ────────────────────────────────────────────
  settingsBtn.addEventListener("click", () => settingsModal.open());
  settingsCloseBtn.addEventListener("click", () => settingsModal.close());

  // ─── Zoom slider fill sync ─────────────────────────────────────
  if (zoomSlider) {
    syncZoomSliderFill();
    zoomSlider.addEventListener("input", syncZoomSliderFill);
    zoomSlider.addEventListener("change", syncZoomSliderFill);
  }

  // Initial population of composite section
  refreshCompositeSection(p);

  // ─── Global custom tooltip for all [title] elements ───────────
  // Replaces native browser tooltips with the styled glassmorphism tooltip.
  // Converts title → data-tooltip on first hover to suppress the native tooltip.
  document.addEventListener("mouseenter", (e) => {
    if (!(e.target instanceof Element)) return;
    const el = e.target.closest("[title], [data-tooltip]");
    if (!el) return;

    // On first encounter, move title → data-tooltip to suppress native tooltip
    if (el.hasAttribute("title")) {
      el.dataset.tooltip = el.getAttribute("title");
      el.removeAttribute("title");
    }

    const text = el.dataset.tooltip;
    if (text) showTooltip(e, text);
  }, true);

  document.addEventListener("mousemove", (e) => {
    if (tooltip.classList.contains("visible")) {
      positionTooltip(e);
    }
  }, true);

  document.addEventListener("mouseleave", (e) => {
    if (!(e.target instanceof Element)) { hideTooltip(); return; }
    const el = e.target.closest("[data-tooltip]");
    if (el) hideTooltip();
  }, true);

  return {
    openSaveModal: () => saveModal.open(),
    openWarningModal: () => warningModal.open(),
    openSettings: () => settingsModal.open(),
    closeAllModals: () => { saveModal.close(); warningModal.close(); settingsModal.close(); closeSignalColorsPanel(); closeNewFolderModal(); },
  }
}