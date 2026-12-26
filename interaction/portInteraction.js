import { GATE_CATEGORIES, PORT_DETECTION_THRESHOLD, TOOLTIP_FADE_SPEED, ROLE, PRIMITIVE_GATE_DEFS } from "../constants.js";
import { state } from "../state.js";
import { dist } from "../render/wireGeometry.js";

export function detectHoveredPort(mouse, renderNodes, p) {
  let isHoveringPort = false;
  for (const node of renderNodes) {
    const gate = node.gate;
    const totalInputs  = gate.inputCount;
    const totalOutputs = gate.outputCount;

    const closestInputPort = findClosestPort(
      mouse.x,
      mouse.y,
      totalInputs,
      (j, n) => node.getInputPortPositionByIndex(j, n),
      PORT_DETECTION_THRESHOLD,
    );

    if (closestInputPort) {
      const j = closestInputPort.index;
      isHoveringPort = true;
      state.ui.tooltip.node = node;
      state.ui.tooltip.port.index = j;
      state.ui.tooltip.port.position = closestInputPort.position;
      state.ui.tooltip.port.side = node.gate.category === GATE_CATEGORIES.PRIMITIVE
        ? PRIMITIVE_GATE_DEFS[node.gate.type].inputs[j].side
        : "left";
      state.ui.tooltip.label = getPortLabel(gate, j, "input");
      state.ui.tooltip.port.type = "input";
      break;
    }

    const closestOutputPort = findClosestPort(
      mouse.x,
      mouse.y,
      totalOutputs,
      (j, n) => node.getOutputPortPositionByIndex(j, n),
      PORT_DETECTION_THRESHOLD,
    );

    if (closestOutputPort) {
      const j = closestOutputPort.index;
      isHoveringPort = true;
      state.ui.tooltip.node = node;
      state.ui.tooltip.port.index = j;
      state.ui.tooltip.port.position = closestOutputPort.position;
      state.ui.tooltip.port.side = node.gate.category === GATE_CATEGORIES.PRIMITIVE
        ? PRIMITIVE_GATE_DEFS[node.gate.type].outputs[j].side
        : "right";
      state.ui.tooltip.label = getPortLabel(gate, j, "output");
      state.ui.tooltip.port.type = "output";
      break;
    }
  }

  // Update tooltip state
  const dt = p.deltaTime / 1000; // seconds
  if (isHoveringPort) {
    state.ui.tooltip.active = true;
    state.ui.tooltip.opacity = Math.min(1, state.ui.tooltip.opacity + TOOLTIP_FADE_SPEED * dt);
  } else {
    state.ui.tooltip.opacity = Math.max(0, state.ui.tooltip.opacity - TOOLTIP_FADE_SPEED * dt);
    if (state.ui.tooltip.opacity <= 0) {
      state.ui.tooltip.reset();
    }
  }
}


export function shouldHighlightPort() {
  if (!state.ui.tooltip.active) return false;
  const node  = state.ui.tooltip.node;
  const index = state.ui.tooltip.port.index;
  const portType = state.ui.tooltip.port.type;

  if (!state.interaction.wireCreation) {
    if (portType === "input") {
      return node.gate.canConnect(index);
    }
    return true;
  } else {
    const role = state.interaction.wireCreation.role;

    if (role === ROLE.SOURCE) {
      if (portType === "output") return false;
      return node.gate.canConnect(index);
    } else if (role === ROLE.SINK) {
      return portType !== "input";
    } else if (role === ROLE.ANY) {
      if (portType === "input") {
        return node.gate.canConnect(index);
      } else if (portType === "output") {
        const busNode = state.interaction.wireCreation.entity.busNode;
        return busNode.bus.canConnect(node.gate, index);
      }
    }
  }
}


export function findClosestPort(mx, my, count, getPos, threshold) {
  let best = null;
  for (let i = 0; i < count; i++) {
    const pos = getPos(i, count);
    const d = dist(mx, my, pos.x, pos.y);
    if (d <= threshold && (!best || d < best.distance)) {
      best = { index: i, position: pos, distance: d };
    }
  }
  return best;
}


function getPortLabel(gate, portIndex, portType) {
  if (portType !== "input" && portType !== "output") return null;

  if (gate.category === GATE_CATEGORIES.PRIMITIVE) {
    const port = portType === "input"
      ? PRIMITIVE_GATE_DEFS[gate.type].inputs[portIndex]
      : PRIMITIVE_GATE_DEFS[gate.type].outputs[portIndex];

    if (port.label) return port.label;
    return portType === "input" ? "in" : "out";
  } else if (gate.category === GATE_CATEGORIES.COMPOSITE) {
    const port = portType === "input"
      ? gate.internalInputs[portIndex]
      : gate.internalOutputs[portIndex];
    
    if (port.label) return port.label;
    return portType === "input" ? "in" : "out";
  }
}