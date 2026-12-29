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
import { initializeTooltips, destroyTooltips } from "./domTooltips.js";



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

export const collapsedFolders = new Set();

function isTextTruncated(el) {
  if (el.clientWidth <= 0) return false;
  if (el.scrollWidth > el.clientWidth) return true;
  const style = getComputedStyle(el);
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width > el.clientWidth - padX + 0.5;
}

export function refreshCompositeSection(p = null) {
  destroyTooltips(compositeFoldersContainer);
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
  const compositeButtons = [];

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
        });

        grid.appendChild(btn);
        compositeButtons.push(btn);
      });

      content.appendChild(grid);
    }

    folderEl.appendChild(content);
    compositeFoldersContainer.appendChild(folderEl);
  });

  // Measure truncation only after buttons are mounted in the DOM so layout widths exist.
  for (const btn of compositeButtons) {
    if (isTextTruncated(btn)) {
      btn.classList.add("tooltip-right");
      btn.dataset.tooltip = btn.textContent;
    }
  }

  initializeTooltips(compositeFoldersContainer);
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

const SVG_NS = "http://www.w3.org/2000/svg";
const GATE_ICON_TYPES = new Set([
  "and", "or", "not", "nor", "nand", "xor", "xnor",
]);
const COMPONENT_ICON_TYPES = new Set([
  ...GATE_ICON_TYPES,
  "input", "power", "ground", "output", "clock", "Tri-state Buffer", "seven-seg", "hex-display",
]);

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function appendLogicGradient(svg, type) {
  const gradId = `gate-icon-grad-${type.replace(/[^a-z0-9_-]/gi, "-")}`;
  const defs = createSvgEl("defs");
  const grad = createSvgEl("linearGradient", { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(
    createSvgEl("stop", {
      offset: "0%",
      style: "stop-color: var(--theme-gates-logic-gradientTop, var(--theme-gates-logic, #32323a))",
    }),
    createSvgEl("stop", {
      offset: "100%",
      style: "stop-color: var(--theme-gates-logic-gradientBottom, var(--theme-gates-logic, #25252E))",
    }),
  );
  defs.appendChild(grad);
  svg.appendChild(defs);
  return gradId;
}

function appendLeadsAndPorts(svg, leads, ports, portRadius = 2.8, portClass = "gate-port") {
  for (const [x1, y1, x2, y2] of leads) {
    svg.appendChild(createSvgEl("line", {
      class: "gate-lead",
      x1,
      y1,
      x2,
      y2,
    }));
  }
  return () => {
    for (const [cx, cy, r = portRadius] of ports) {
      svg.appendChild(createSvgEl("circle", { class: portClass, cx, cy, r }));
    }
  };
}

function createGateIconSvg(type) {
  const x0 = 20;
  const x1 = 52;
  const y0 = 4;
  const y1 = 30;
  const h = y1 - y0;
  const cy = (y0 + y1) / 2;
  const leftPortX = 10;
  const rightPortX = 62;
  const bubbleR = 2.6;
  const bodyEndX = x1 - bubbleR * 2;
  const bubbleCx = x1 - bubbleR;
  const orCtrlX = 8.4;
  const xorGap = 4.4;

  const isInverted = type === "not" || type === "nor" || type === "nand" || type === "xnor";
  const isXor = type === "xor" || type === "xnor";
  const isOrFamily = type === "or" || type === "nor" || isXor;
  const endX = isInverted ? bodyEndX : x1;
  const startX = isXor ? x0 + xorGap : x0;

  const svg = createSvgEl("svg", {
    class: "gate-card-icon",
    viewBox: "0 0 72 34",
    "aria-hidden": "true",
  });
  const gradId = appendLogicGradient(svg, type);

  const inputYs = type === "not" ? [cy] : [11, 23];
  const leads = inputYs.map(py => {
    let attachX = x0;
    if (isOrFamily) {
      const t = (py - y0) / h;
      attachX = Number((x0 + 2 * t * (1 - t) * orCtrlX).toFixed(2));
    }
    return [leftPortX, py, attachX, py];
  });
  leads.push([x1, cy, rightPortX, cy]);

  const ports = [
    ...inputYs.map(py => [leftPortX, py]),
    [rightPortX, cy],
  ];
  const renderPorts = appendLeadsAndPorts(svg, leads, ports);

  // Detached tail arc for XOR / XNOR
  if (isXor) {
    svg.appendChild(createSvgEl("path", {
      class: "gate-arc",
      d: `M${x0} ${y0} Q${x0 + orCtrlX} ${cy} ${x0} ${y1}`,
    }));
  }

  // Gate body path
  let d;
  if (type === "not") {
    d = `M${x0} 5 L${endX} ${cy} L${x0} 29 Z`;
  } else if (isOrFamily) {
    const bw = endX - startX;
    const cp1x = (startX + bw * 0.45).toFixed(2);
    const cp2x = (startX + bw * 0.80).toFixed(2);
    const yTop = (y0 + h * 0.20).toFixed(2);
    const yBot = (y0 + h * 0.80).toFixed(2);
    d = `M${startX} ${y0} C${cp1x} ${y0} ${cp2x} ${yTop} ${endX} ${cy} ` +
      `C${cp2x} ${yBot} ${cp1x} ${y1} ${startX} ${y1} Q${startX + orCtrlX} ${cy} ${startX} ${y0} Z`;
  } else {
    const rx = Math.min(h / 2, (endX - x0) * 0.55);
    const splitX = (endX - rx).toFixed(2);
    d = `M${x0} ${y0} H${splitX} A${rx} ${h / 2} 0 0 1 ${splitX} ${y1} H${x0} Z`;
  }
  svg.appendChild(createSvgEl("path", {
    class: "gate-body",
    d,
    fill: `url(#${gradId})`,
  }));

  if (isInverted) {
    svg.appendChild(createSvgEl("circle", {
      class: "gate-body",
      cx: bubbleCx,
      cy,
      r: bubbleR,
      fill: `url(#${gradId})`,
    }));
  }

  renderPorts();
  return svg;
}

function createIoIconSvg(type) {
  const svg = createSvgEl("svg", {
    class: "gate-card-icon",
    viewBox: "0 0 72 34",
    "aria-hidden": "true",
  });

  if (type === "seven-seg" || type === "hex-display") {
    const isHex = type === "hex-display";
    const ys = [7.5, 13.8, 20.2, 26.5];
    const renderPorts = appendLeadsAndPorts(
      svg,
      ys.map(y => [21, y, 30, y]),
      ys.map(y => [21, y]),
      1.8,
      "gate-port-sm",
    );

    svg.appendChild(createSvgEl("rect", {
      class: "seven-seg-bezel",
      x: 30,
      y: 3,
      width: 22,
      height: 28,
      rx: 3,
    }));

    // Shift left slightly on seven-seg to leave room for the decimal point; center on hex-display
    const leftX = isHex ? 36.25 : 34.2;
    const rightX = leftX + 9.5;
    const hStart = leftX + 1;
    const hEnd = rightX - 1;
    const lit = isHex
      ? [true, false, false, false, true, true, true] // "F"
      : [true, true, true, true, false, false, true]; // "3"

    const coords = [
      [hStart, 7, hEnd, 7],
      [rightX, 8.5, rightX, 15.5],
      [rightX, 18.5, rightX, 25.5],
      [hStart, 27, hEnd, 27],
      [leftX, 18.5, leftX, 25.5],
      [leftX, 8.5, leftX, 15.5],
      [hStart, 17, hEnd, 17],
    ];
    coords.forEach(([x1, y1, x2, y2], i) => {
      svg.appendChild(createSvgEl("line", {
        class: lit[i] ? "seven-seg-led" : "seven-seg-led-off",
        x1,
        y1,
        x2,
        y2,
      }));
    });

    if (!isHex) {
      svg.appendChild(createSvgEl("circle", {
        class: "seven-seg-dp",
        cx: 47.4,
        cy: 27,
        r: 1.1,
      }));
    }

    renderPorts();
    return svg;
  }

  if (type === "Tri-state Buffer") {
    const gradId = appendLogicGradient(svg, type);
    const renderPorts = appendLeadsAndPorts(
      svg,
      [
        [10, 21, 20, 21],
        [36, 4.5, 36, 16],
        [52, 21, 62, 21],
      ],
      [
        [10, 21],
        [36, 4.5, 2.6],
        [62, 21],
      ],
    );
    svg.appendChild(createSvgEl("path", {
      class: "gate-body",
      d: "M20 11 L52 21 L20 31 Z",
      fill: `url(#${gradId})`,
    }));
    renderPorts();
    return svg;
  }

  if (type === "power" || type === "ground") {
    const cx = 36;
    const isPower = type === "power";
    const leads = isPower ? [[cx, 18, cx, 29]] : [[cx, 5, cx, 16]];
    const ports = isPower ? [[cx, 29]] : [[cx, 5]];
    const renderPorts = appendLeadsAndPorts(svg, leads, ports);

    if (isPower) {
      svg.appendChild(createSvgEl("path", {
        class: "gate-body io-power-body",
        d: "M36 4 L50 18 L22 18 Z",
      }));
    } else {
      const barH = 2.8;
      const bodyW = 28;
      const bars = [
        { width: bodyW, y: 16 },
        { width: bodyW * 0.65, y: 21.6 },
        { width: bodyW * 0.35, y: 27.2 },
      ];
      for (const { width, y } of bars) {
        svg.appendChild(createSvgEl("rect", {
          class: "gate-body io-ground-body",
          x: (cx - width / 2).toFixed(2),
          y,
          width: width.toFixed(2),
          height: barH,
          rx: barH / 2,
          ry: barH / 2,
        }));
      }
    }

    renderPorts();
    return svg;
  }

  // "input", "output", and "clock" share the horizontally centered rounded square body
  const isOutput = type === "output";
  const boxW = 24;
  const boxX = (72 - boxW) / 2;
  const leadLen = 12;
  const leads = isOutput
    ? [[boxX - leadLen, 17, boxX, 17]]
    : [[boxX + boxW, 17, boxX + boxW + leadLen, 17]];
  const ports = isOutput
    ? [[boxX - leadLen, 17]]
    : [[boxX + boxW + leadLen, 17]];
  const renderPorts = appendLeadsAndPorts(svg, leads, ports);

  svg.appendChild(createSvgEl("rect", {
    class: `gate-body ${isOutput ? "io-output-body" : "io-input-body"}`,
    x: boxX,
    y: 5,
    width: boxW,
    height: 24,
    rx: 4.5,
  }));

  if (type === "clock") {
    svg.appendChild(createSvgEl("path", {
      class: "io-wave",
      d: "M29 17 V11 H36 V23 H43 V17",
    }));
  } else {
    const text = createSvgEl("text", {
      class: `io-text ${isOutput ? "io-output-text" : "io-input-text"}`,
      x: boxX + boxW / 2,
      y: 17.5,
    });
    text.textContent = isOutput ? "X" : "0";
    svg.appendChild(text);
  }

  renderPorts();
  return svg;
}

function createComponentIconSvg(type) {
  return GATE_ICON_TYPES.has(type)
    ? createGateIconSvg(type)
    : createIoIconSvg(type);
}

function decorateComponentButtons() {
  document
    .querySelectorAll("#section-io .addComponent, #section-gates .addComponent")
    .forEach(button => {
      const type = button.dataset.type;
      if (!COMPONENT_ICON_TYPES.has(type) || button.querySelector(".gate-card-icon")) return;

      const labelText = button.textContent.trim();
      const label = document.createElement("span");
      label.className = "gate-card-label";
      label.textContent = labelText;

      button.replaceChildren(createComponentIconSvg(type), label);
    });
}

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

  decorateComponentButtons();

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

  return {
    openSaveModal: () => saveModal.open(),
    openWarningModal: () => warningModal.open(),
    openSettings: () => settingsModal.open(),
    closeAllModals: () => { saveModal.close(); warningModal.close(); settingsModal.close(); closeSignalColorsPanel(); closeNewFolderModal(); },
  }
}