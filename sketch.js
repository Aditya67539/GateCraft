import p5 from "p5";
import { state, screenToWorld } from "./state.js";
import {
  GATE_CATEGORIES,
  WAYPOINT_DETECTION_THRESHOLD,
  WAYPOINT_INSERTION_THRESHOLD_SQ,
  GRID_DOT_SIZE,
  GRID_SIZE,
  GRID_OFFSET,
  MAX_ZOOM,
  ROLE,
} from "./constants.js";
import {
  drawGate,
  drawWaypoint,
  drawWire,
  drawPortTooltip,
  setFont,
  drawGhostPath,
  drawBus,
  drawGhostBus,
  drawGhostWaypoint,
} from "./render/draw.js";
import {
  registerMouseHandlers,
  busMap,
  nodeMap,
  getWireAtPoint,
  getEffectiveMousePosition,
  resolveConnection,
  findNearBus,
  openLabelEditor,
} from "./input/mouseHandlers.js";
import { initToolbar, refreshCompositeSection, collapsedFolders } from "./ui/toolbar.js";
import { getActiveTheme, applyTheme } from "./render/theme.js";
import { CircuitBuilder } from "./logic/CircuitBuilder.js";
import { snapPointToGrid } from "./render/RenderNode.js";
import { registerKeyboardHandlers } from "./input/keyboardHandlers.js";
import { drawMinimap } from "./render/minimap.js";
import { getGhostWireEndPoint, projectPointOntoSegment, isNearPoint } from "./render/wireGeometry.js";
import { isConnectionPossible } from "./logic/wire.js";
import { detectHoveredPort, shouldHighlightPort } from "./interaction/portInteraction.js";
import { getMenuTarget, registerContextMenuListeners } from "./ui/contextMenu.js";
import { registerContextMenuActions, registerSidebarMenuActions } from "./ui/contextMenuActions.js";
import { wouldGateOverlap, wouldBusOverlap, isOnScreen, getViewportBounds, getCursorBounds } from "./spatial/spatialUtils.js";
import { SpatialHash, ConnectionHash } from "./spatial/SpatialHash.js";
import { initializeTooltips } from "./ui/domTooltips.js";

applyTheme(getActiveTheme());

const canvasHost = document.querySelector(".canvas-host");
const WIDTH = canvasHost.clientWidth;
const HEIGHT = canvasHost.clientHeight;

let renderNodes = [];
let wires = [];
let busNodes = [];
let circuit = new CircuitBuilder();
let wireDependents = new Map();
let gridBuffer;
let lastZoom = state.camera.zoom;

const gateSpatialHash = new SpatialHash();
const wireSpatialHash = new ConnectionHash(new SpatialHash());
const busSpatialHash  = new SpatialHash();

const spatialHashes = { gateSpatialHash, wireSpatialHash, busSpatialHash };

const sketch = (p) => {
  p.setup = function () {
    const cnv = p.createCanvas(WIDTH, HEIGHT);
    cnv.parent(canvasHost);
    const toolbarActions = initToolbar(
      p,
      circuit,
      renderNodes,
      wires,
      busNodes,
      gateSpatialHash,
      wireSpatialHash,
    )

    registerContextMenuListeners();
    registerMouseHandlers(p, circuit, renderNodes, wires, busNodes, wireDependents, spatialHashes);
    registerKeyboardHandlers(p, circuit, renderNodes, wires, toolbarActions);
    registerContextMenuActions({
      circuit, renderNodes, wires, busNodes,
      nodeMap, busMap, wireDependents,
      openLabelEditor: (renderNode) => openLabelEditor(renderNode, p),
      spatialHashes,
    });
    registerSidebarMenuActions({
      collapsedFolders,
      refreshCompositeSection: () => refreshCompositeSection(p),
    });
    initializeTooltips();
    
    gridBuffer = p.createGraphics(
      WIDTH + MAX_ZOOM * GRID_SIZE * 2,
      HEIGHT + MAX_ZOOM * GRID_SIZE * 2,
    );
  }

  p.draw = function () {
    const world = screenToWorld(p.mouseX, p.mouseY);
    const mouse = getEffectiveMousePosition(
      world,
      state.interaction.wireCreation,
      state.ghost.wire,
      circuit,
      gateSpatialHash,
      busNodes,
      wireSpatialHash,
      nodeMap,
      busMap,
      p,
    );
    const theme = getActiveTheme();

    if (state.gridDirty || state.camera.zoom !== lastZoom) {
      updateGridBuffer(p, gridBuffer, theme);
      state.gridDirty = false;
      lastZoom = state.camera.zoom;
    }

    p.background(theme.canvas.bg.hex);
    
    const { x: gridX, y: gridY } = computeGridBufferCoords();
    p.image(gridBuffer, gridX, gridY);
    p.translate(state.camera.x, state.camera.y);
    p.scale(state.camera.zoom);

    setFont(theme, p);

    const hoveredBus = findNearBus(mouse.x, mouse.y, busNodes, nodeMap, busMap);
    let validConnection = false;
    if (hoveredBus) {
      if (state.interaction.wireCreation) {
        const hoveredBusInfo = { kind: "bus", role: ROLE.ANY, entity: hoveredBus };
        const { originInfo, destinationInfo } = resolveConnection(
          state.interaction.wireCreation,
          hoveredBusInfo,
        );
        validConnection = isConnectionPossible(
          circuit,
          originInfo,
          destinationInfo,
        );
      }
    }

    const contextMenuTarget =
      getMenuTarget("gate-context-menu") ||
      getMenuTarget("wire-context-menu");

    for (let i = 0; i < busNodes.length; i++) {
      const busNode = busNodes[i];
      if (!isOnScreen({ type: "bus", candidate: busNode })) continue;

      const isContextTarget = contextMenuTarget?.type === "bus" &&
        contextMenuTarget.source.bus.id === busNode.bus.id;
      const isEditorTarget = state.wireEditing.target?.type === "bus" &&
        state.wireEditing.target.source.bus.id === busNode.bus.id;
      const isHovered = hoveredBus?.busNode.bus.id === busNode.bus.id;
      const highlighted = isContextTarget || (
        !contextMenuTarget &&
        (state.wireEditing.active ? isEditorTarget : isHovered) &&
        (
          !state.interaction.wireCreation || 
          validConnection
        ) && !state.ui.isAnyModalOpen && !state.ui.labelEditing
      );
      drawBus(busNode, p, highlighted);
    }

    // ── Detect hovered port for tooltip ──────────────────────
    const nearbyNodes = gateSpatialHash.query(getCursorBounds(mouse.x, mouse.y));
    detectHoveredPort(mouse, nearbyNodes, p);

    const visibleNodes = gateSpatialHash.query(getViewportBounds());
    for (const node of visibleNodes) {
      if (!isOnScreen({ type: "gate", candidate: node })) continue;
      if (node.gate.id === state.interaction.target?.gate.id) continue;

      let nodeStatus = null;
      const isContextTarget = contextMenuTarget?.type === "gate" &&
        contextMenuTarget.source.gate.id === node.gate.id;
      if (
        (state.selectedNode && node === state.selectedNode) ||
        isContextTarget
      ) {
        // Persistently selected (not being dragged)
        nodeStatus = "selected";
      }

      // Highlight corresponding segment when hovering over an input port of a seven-segment display
      const isHoveredDisplayInput = (
        state.ui.tooltip.node === node &&
        state.ui.tooltip.port.type === "input" &&
        node.gate.category === GATE_CATEGORIES.PRIMITIVE &&
        node.gate.type === "seven-seg"
      );
      const highlightedSegmentIndex = isHoveredDisplayInput ? state.ui.tooltip.port.index : null;
      const highlightedPort = shouldHighlightPort() && state.ui.tooltip.node === node
        ? state.ui.tooltip.port
        : {};

      drawGate(
        node, p, theme,
        {
          status: nodeStatus,
          interactionBlocked: state.isInteractionBlocked(),
          highlightedPort,
          highlightedSegmentIndex,
        }
      );
    }

    const nearbyWires = wireSpatialHash.query(getCursorBounds(mouse.x, mouse.y));
    const hoveredWire = getWireAtPoint(mouse.x, mouse.y, nearbyWires, nodeMap, busMap);
    validConnection = false;
    if (hoveredWire) {
      if (state.interaction.wireCreation) {
        const hoveredWireInfo = { kind: "wire", role: ROLE.SOURCE, entity: hoveredWire };
        const { originInfo, destinationInfo } = resolveConnection(
          state.interaction.wireCreation,
          hoveredWireInfo,
        );
        validConnection = isConnectionPossible(
          circuit,
          originInfo,
          destinationInfo,
        );
      }
    }

    const visibleWires = wireSpatialHash.query(getViewportBounds());
    for (const conn of visibleWires) {
      if (!isOnScreen({ type: "wire", candidate: conn })) continue;

      const isContextTarget = contextMenuTarget?.type === "wire" &&
        contextMenuTarget.source.wire.id === conn.wire.id;
      const isEditorTarget = state.wireEditing.target?.type === "wire" &&
        state.wireEditing.target.source.wire.id === conn.wire.id;
      const isHovered = hoveredWire?.conn.wire.id === conn.wire.id;
      const highlighted = isContextTarget || (
        !state.ui.tooltip.active &&
        !contextMenuTarget &&
        (state.wireEditing.active ? isEditorTarget : isHovered) &&
        (
          !state.interaction.wireCreation ||
          validConnection
        ) &&
        !state.ui.isAnyModalOpen &&
        !state.ui.labelEditing
      );
      drawWire(conn, nodeMap, busMap, p, highlighted);
    }

    if (state.interaction.target) {
      // Actively dragging — show overlap feedback
      const nodeStatus = wouldGateOverlap(
        state.interaction.target,
        gateSpatialHash.query(state.interaction.target.getBounds()),
        busNodes,
        state.interaction.target.gate.id,
      ) ? "invalid" : "selected";
      drawGate(
        state.interaction.target, p, theme,
        {
          status: nodeStatus,
          interactionBlocked: state.isInteractionBlocked(),
        }
      );
    }

    if (state.wireEditing.active) {
      const signal = state.wireEditing.target.type === "wire"
        ? state.wireEditing.target.source.wire.signal
        : state.wireEditing.target.source.bus.output;
      const target = state.wireEditing.target.type === "wire"
        ? wires.find(n => n.wire.id === state.wireEditing.target.source.wire.id)
        : busNodes.find(n => n.bus.id === state.wireEditing.target.source.bus.id);

      if (target) {
        const { start, waypoints, end } = target.getPoints(nodeMap, busMap);
        const points = [ start, ...waypoints, end ];

        let bestGhost = null;
        state.wireEditing.waypoint.insert.reset();

        for (let i = 0; i < points.length - 1; i++) {
          const A = points[i];
          const B = points[i + 1];

          const hovered = isNearPoint(mouse.x, mouse.y, points[i], WAYPOINT_DETECTION_THRESHOLD);
          const nextHovered = isNearPoint(mouse.x, mouse.y, points[i + 1], WAYPOINT_DETECTION_THRESHOLD);
          const { point: nearestPoint, distSq } = projectPointOntoSegment(A, B, mouse);
          if (i !== 0) drawWaypoint(signal, points[i], p, hovered);
          if (!hovered && !nextHovered && distSq <= WAYPOINT_INSERTION_THRESHOLD_SQ) {
            if (!bestGhost || distSq < bestGhost.distSq) {
              bestGhost = { point: nearestPoint, distSq };
              state.wireEditing.waypoint.insert.index = i;
              state.wireEditing.waypoint.insert.point = nearestPoint;
            }
          }
        }

        if (bestGhost) {
          drawGhostWaypoint(signal, bestGhost.point, p);
        }
      }
    }

    if (state.isPlacing()) {
      const { x, y } = snapPointToGrid(mouse.x, mouse.y);
      if (state.ghost.node) {
        state.ghost.node.x = x;
        state.ghost.node.y = y;
        const status = wouldGateOverlap(
          state.ghost.node,
          gateSpatialHash.query(state.ghost.node.getBounds()),
          busNodes
        ) ? "invalid" : "valid";
        
        drawGate(
          state.ghost.node, p, theme,
          {
            status,
            interactionBlocked: state.isInteractionBlocked(),
          },
        );
      } else if (state.ghost.bus) {
        if (!state.ghost.bus.startPointPlaced && !state.ghost.bus.endPointPlaced) {
          state.ghost.bus.startPoint.x = state.ghost.bus.endPoint.x = x;
          state.ghost.bus.startPoint.y = state.ghost.bus.endPoint.y = y;
        } else if (state.ghost.bus.startPointPlaced && !state.ghost.bus.endPointPlaced) {
          const useSnap = p.keyIsDown(p.SHIFT);
          state.ghost.bus.endPoint = getGhostWireEndPoint(
            { x, y },
            state.ghost.bus.startPoint,
            state.ghost.bus.waypoints,
            useSnap,
          );
        }
        let status = wouldBusOverlap(state.ghost.bus, renderNodes, busNodes)
          ? "invalid"
          : "valid";
        
        drawGhostBus(state.ghost.bus, p, status);
      }
    }
    if (state.interaction.wireCreation) {
      const useSnap = p.keyIsDown(p.SHIFT);
      const endPoint = getGhostWireEndPoint(
        mouse,
        state.ghost.wire.startPoint,
        state.ghost.wire.waypoints,
        useSnap,
      );

      drawGhostPath(state.ghost.wire.startPoint, state.ghost.wire.waypoints, endPoint, p);
    }

    // ── Draw tooltip last so it renders on top of everything ──
    if (!state.isInteractionBlocked() && state.ui.tooltip.active && state.ui.tooltip.opacity > 0) {
      drawPortTooltip(
        state.ui.tooltip.label,
        state.ui.tooltip.port.position,
        state.ui.tooltip.opacity,
        p,
        { placement: state.ui.tooltip.port.side },
      );
    }

    drawMinimap(p, renderNodes, busNodes, wires, state, nodeMap, busMap);
  }
}

new p5(sketch);


function computeGridBufferCoords() {
  const scaledSpacing = GRID_SIZE * state.camera.zoom;
  let x = state.camera.x % scaledSpacing;
  let y = state.camera.y % scaledSpacing;
  if (x > 0) x -= scaledSpacing;
  if (y > 0) y -= scaledSpacing;
  return { x, y };
}

function updateGridBuffer(p, gridBuffer, theme) {
  const scaledSpacing = GRID_SIZE * state.camera.zoom;
  const scaledOffset = (GRID_OFFSET * state.camera.zoom) % scaledSpacing;

  gridBuffer.background(theme.canvas.bg.hex);
  gridBuffer.stroke(theme.canvas.grid.hex);
  gridBuffer.strokeWeight(GRID_DOT_SIZE);

  for (let i = scaledOffset; i < gridBuffer.width; i += scaledSpacing) {
    for (let j = scaledOffset; j < gridBuffer.height; j += scaledSpacing) {
      gridBuffer.point(i, j);
    }
  }
}