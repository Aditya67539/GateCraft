import { DISPLAY_GRID_HEIGHT, DISPLAY_GRID_WIDTH, FONT_SIZE, GATE_CATEGORIES, GRID_OFFSET, GRID_SIZE, PORT_RADIUS, PRIMITIVE_GATE_DEFS } from "../constants.js";
import { createPrimitiveGate, createCompositeGate } from "../logic/gates.js";
import { state } from "../state.js";


export class RenderNode {
  constructor(gate, x, y) {
    this.gate = gate;
    this.x = x;
    this.y = y;
    const { width, height } = computeSize(this.gate);
    this.width = width;
    this.height = height;
    this.portSides = getPortSides(this.gate);
  }

  containsPoint(px, py) {
    return (
      px >= this.x &&
      px <= this.x + this.width &&
      py >= this.y &&
      py <= this.y + this.height
    );
  }

  getOutputPortPosition(wire = null) {
    if (wire !== null && wire.from.category === GATE_CATEGORIES.COMPOSITE) {
      return this.getOutputPortPositionByIndex(wire.fromOutputIndex, wire.from.outputCount);
    }
    return this.getOutputPortPositionByIndex(0, 1);
  }

  getOutputPortPositionByIndex(index, totalOutputs) {
    if (this.gate.category !== GATE_CATEGORIES.PRIMITIVE) {
      const spacing = this.height / totalOutputs;
      return {
        x: this.x + this.width + GRID_SIZE,
        y: this.y + spacing * (index + 0.5),
      };
    }

    const ports = PRIMITIVE_GATE_DEFS[this.gate.type].outputs;
    return this.getPortPosition(ports[index], ports);
  }

  getInputPortPosition(wire) {
    const index = this.gate.inputs.indexOf(wire);
    const inputCount = this.gate.inputCount;
    return this.getInputPortPositionByIndex(index, inputCount);
  }

  getInputPortPositionByIndex(index, totalInputs) {
    if (this.gate.category !== GATE_CATEGORIES.PRIMITIVE) {
      const spacing = this.height / totalInputs;
      return {
        x: this.x - GRID_SIZE,
        y: this.y + spacing * (index + 0.5),
      };
    }

    const ports = PRIMITIVE_GATE_DEFS[this.gate.type].inputs;
    return this.getPortPosition(ports[index], ports);
  }

  getPortPosition(port, ports) {
    const sidePorts = ports.filter(p => p.side === port.side);
    const totalPorts = sidePorts.length;

    const horizontal = port.side === "top" || port.side === "bottom";
    const spacing = (horizontal ? this.width : this.height) / totalPorts;

    const sideIndex = sidePorts.indexOf(port);

    switch(port.side) {
      case "left":
        return {
          x: this.x - GRID_SIZE,
          y: this.y + spacing * (sideIndex + 0.5),
        };
      
      case "right":
        return {
          x: this.x + this.width + GRID_SIZE,
          y: this.y + spacing * (sideIndex + 0.5),
        };
      
      case "top":
        return {
          x: this.x + spacing * (sideIndex + 0.5),
          y: this.y - GRID_SIZE,
        };

      case "bottom":
        return {
          x: this.x + spacing * (sideIndex + 0.5),
          y: this.y + this.height + GRID_SIZE,
        };
    }
  }

  getBounds(padding = 4) {
    let top = this.y - padding;
    let bottom = this.y + this.height + padding;
    let left = this.x - padding;
    let right = this.x + this.width + padding;
    const portWidth = PORT_RADIUS / 2 + GRID_SIZE;

    if (this.portSides.has("left")) left -= portWidth;
    if (this.portSides.has("right")) right += portWidth;
    if (this.portSides.has("top")) top -= portWidth;
    if (this.portSides.has("bottom")) bottom += portWidth;

    return { left, right, top, bottom };
  }
}


/**
 * Creates a renderable node (RenderNode) for a basic gate. 
 * 
 * @param {string} type - The type of gate to create
 * @param {number} mouseX - The x-coordinate where the node will be placed
 * @param {number} mouseY - The y-coordinate where the node will be placed
 * @returns {RenderNode} A renderable node containing the gate
 */
export function createPrimitiveNode(type, mouseX, mouseY) {
  const gate = createPrimitiveGate(type);
  return new RenderNode(gate, mouseX, mouseY);
}

/**
 * Creates a renderable node (RenderNode) for a composite gate. 
 * 
 * @param {string} name - The label/name of the composite gate
 * @param {Object} circuitData - The circuit data used to construct the composite gate
 * @param {number} mouseX - The x-coordinate where the node will be placed
 * @param {number} mouseY - The y-coordinate where the node will be placed
 * @returns {RenderNode} A renderable node containing the gate
 */
export function createCompositeNode(name, circuitData, mouseX, mouseY) {
  const gate = createCompositeGate(name, circuitData);
  return new RenderNode(gate, mouseX, mouseY);
}

/**
 * Spawns a basic node into the canvas
 * Sets the node as a ghost node for placement preview
 * 
 * @param {string} type - The type of gate to create
 * @param {number} mouseX - The x-coordinate where the node will be placed
 * @param {number} mouseY - The y-coordinate where the node will be placed
 */
export function spawnPrimitiveNode(type, mouseX, mouseY) {
  state.ghost.node = createPrimitiveNode(type, mouseX, mouseY);
}

/**
 * Spawns a composite node into the canvas
 * Sets the node as a ghost node for placement preview
 * 
 * @param {string} name - The label/name of the composte gate
 * @param {Object} circuitData - The circuit data used to construct the composite gate
 * @param {number} mouseX - The x-coordinate where the node will be placed
 * @param {number} mouseY - The y-coordinate where the node will be placed
 */
export function spawnCompositeNode(name, circuitData, mouseX, mouseY) {
  state.ghost.node = createCompositeNode(name, circuitData, mouseX, mouseY);
}

function computeSize(gate) {
  if (gate.category === GATE_CATEGORIES.PRIMITIVE) {
    if (gate.type === "seven-seg" || gate.type === "hex-display") {
      return { width: DISPLAY_GRID_WIDTH * GRID_SIZE, height: DISPLAY_GRID_HEIGHT * GRID_SIZE };
    }
    if (
      gate.isPin ||
      gate.type === "output" ||
      gate.type === "clock"
    ) {
      return { width: 2 * GRID_SIZE, height: 2 * GRID_SIZE };
    }
    if (
      gate.type === "power" ||
      gate.type === "ground"
    ) {
      return { width: 2 * GRID_SIZE, height: GRID_SIZE };
    }
    if (gate.type === "Tri-state Buffer") {
      return { width: 3 * GRID_SIZE, height: 2 * GRID_SIZE };
    }
  }
  const inputCount = gate.inputCount;
  const outputCount = gate.outputCount;

  const maxPortCount = Math.max(inputCount, outputCount);
  const centerLabel = gate.type;

  const portHeight = (maxPortCount + 1) * GRID_SIZE;

  if (gate.category === GATE_CATEGORIES.COMPOSITE) {
    const centerLabelWidth = centerLabel.length * FONT_SIZE * 0.6 + 20;

    if (gate.embeddedDisplays && gate.embeddedDisplays.length > 0) {
      // --- Embedded display sizing (supports multiple displays) ---
      // Scale standalone display (~7×8 grid cells) down for embedding inside composite gates
      const displayScale = 0.68;
      const displayW = Math.round(DISPLAY_GRID_WIDTH * GRID_SIZE * displayScale);
      const displayH = Math.round(DISPLAY_GRID_HEIGHT * GRID_SIZE * displayScale);
      const displayCount = gate.embeddedDisplays.length;
      const displayGap = -10;

      // Label row at the top + padding around the display strip
      const labelRowH = GRID_SIZE * 1.5;
      const displayPad = GRID_SIZE * 0.5;

      // Total width of the display strip: N displays + (N-1) gaps
      const displayStripW = displayCount * displayW + (displayCount - 1) * displayGap;

      const rawWidth = Math.max(80, 10 + centerLabelWidth + 10, displayStripW + displayPad * 2);
      const rawHeight = Math.max(portHeight, labelRowH + displayH + displayPad * 2);

      const width = Math.ceil(rawWidth / GRID_SIZE) * GRID_SIZE;
      const height = Math.ceil(rawHeight / GRID_SIZE) * GRID_SIZE;

      // Stash display layout metrics for the draw pass
      gate._displayArea = { displayW, displayH, labelRowH, displayPad, displayCount, displayGap };

      return { width, height };
    }

    const rawWidth = Math.max(80, 10 + centerLabelWidth + 10);
    // Snap width to the nearest larger multiple of GRID_SIZE
    const width = Math.ceil(rawWidth / GRID_SIZE) * GRID_SIZE;
    return { width, height: portHeight };
  }

  const rawWidth = Math.max(60, centerLabel.length * FONT_SIZE * 0.6 + 20);
  // Snap width to the nearest larger multiple of GRID_SIZE
  const width = Math.ceil(rawWidth / GRID_SIZE) * GRID_SIZE;
  return { width, height: portHeight };
}

export function rebuildNodeMap(renderNodes, nodeMap) {
  nodeMap.clear();

  for (const node of renderNodes) {
    nodeMap.set(node.gate.id, node);
  }
}

export function snapPointToGrid(x, y) {
  const point = {};
  point.x = Math.round((x - GRID_OFFSET) / GRID_SIZE) * GRID_SIZE + GRID_OFFSET;
  point.y = Math.round((y - GRID_OFFSET) / GRID_SIZE) * GRID_SIZE + GRID_OFFSET;
  return point;
}


function getPortSides(gate) {
  if (gate.category === GATE_CATEGORIES.COMPOSITE) return new Set(["left", "right"]);
  const { inputs, outputs } = PRIMITIVE_GATE_DEFS[gate.type];
  return new Set([...inputs, ...outputs].map(port => port.side));
}