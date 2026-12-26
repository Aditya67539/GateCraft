import {
  FONT_SIZE,
  GRID_SIZE,
  PORT_RADIUS,
  HOVERED_PORT_RADIUS,
  DEFAULT_STROKE_WEIGHT,
  WIRE_THICKNESS,
  BUS_THICKNESS,
  GATE_STROKE_WEIGHT,
  PORT_STROKE_WEIGHT,
  DISPLAY_BORDER_STROKE_WEIGHT,
  TOOLTIP_STROKE_WEIGHT,
  GATE_CORNER_RADIUS,
  DISPLAY_CORNER_RADIUS,
  WAYPOINT_RADIUS,
  BUS_POINT_RADIUS,
  BUS_BOUNDS_PADDING,
  SEVEN_SEG_GRID_HEIGHT,
  DISPLAY_SIGN_WIDTH_FACTOR,
  DISPLAY_SIGN_GAP_FACTOR,
  DISPLAY_BEVEL_FACTOR,
  DISPLAY_LED_GAP_FACTOR,
  PIN_THICK_AT_GATE,
  PIN_THICK_AT_PORT,
  PIN_TENSION_BASE_FACTOR,
  PIN_TENSION_PORT_FACTOR,
  TOOLTIP_FONT_SIZE,
  TOOLTIP_PADDING_X,
  TOOLTIP_HEIGHT,
  TOOLTIP_CORNER_RADIUS,
  TOOLTIP_ARROW_SIZE,
  TOOLTIP_SLIDE_OFFSET,
  TOOLTIP_PORT_CLEARANCE,
  HOVERED_WIRE_THICKNESS,
  HOVERED_BUS_THICKNESS,
  HOVERED_WAYPOINT_RADIUS,
  WAYPOINT_STROKE_WEIGHT,
  SIGNAL_MAP,
  GATE_CATEGORIES,
  PRIMITIVE_GATE_DEFS,
  LABEL_FONT_SIZE,
  LABEL_PADDING_X,
  LABEL_PADDING_Y,
  LABEL_CORNER_RADIUS,
  LABEL_BG_ALPHA,
  LABEL_OFFSET_Y,
} from "../constants.js";
import { getActiveTheme } from "./theme.js";
import { state } from "../state.js";
import { RenderNode } from "./RenderNode.js";

/**
 * Return "#ffffff" or "#1a1a2e" depending on which has better contrast
 * against the given hex background color.
 */
function contrastText(hex) {
  hex = hex.replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  // sRGB relative luminance
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.35 ? "#1a1a2e" : "#ffffff";
}

/**
 * Draws a square wave symbol inside a clock gate matching the 1-cycle waveform.
 * When the signal is low, the wave is drawn with high signal color.
 * When the signal is high, the wave is drawn with low signal color and flipped.
 *
 * @param {RenderNode} renderNode
 * @param {string} stateKey - "low", "high", "x", "z", "e"
 * @param {Object} theme - active theme
 * @param {Object} p - p5 instance
 */
function drawClockWave(renderNode, stateKey, theme, p) {
  const ctx = p.drawingContext;
  const w = renderNode.width;
  const h = renderNode.height;
  const cx = renderNode.x + w / 2;
  const cy = renderNode.y + h / 2;

  const isHigh = stateKey === "high";
  const waveColor = isHigh ? theme.gates.input.low.hex : theme.gates.input.high.hex;

  // Single-cycle square wave
  const waveW = Math.round(w * 0.55);
  const waveH = Math.round(h * 0.55);
  const halfW = waveW / 2;
  const halfH = waveH / 2;

  const x0 = cx - halfW;
  const x1 = cx + halfW;

  const topY = cy - halfH;
  const bottomY = cy + halfH;

  // When low (unflipped, matching sketch):
  // (x0, cy) -> (x0, topY) -> (cx, topY) -> (cx, bottomY) -> (x1, bottomY) -> (x1, cy)
  // When high (flipped):
  // (x0, cy) -> (x0, bottomY) -> (cx, bottomY) -> (cx, topY) -> (x1, topY) -> (x1, cy)
  const y1 = isHigh ? bottomY : topY;
  const y2 = isHigh ? topY : bottomY;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, cy);
  ctx.lineTo(x0, y1);
  ctx.lineTo(cx, y1);
  ctx.lineTo(cx, y2);
  ctx.lineTo(x1, y2);
  ctx.lineTo(x1, cy);

  ctx.strokeStyle = waveColor;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "miter";
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a logic gate or display component.
 * 
 * @param {RenderNode} node - The render node representing the gate.
 * @param {Object} p - The p5 instance used for rendering.
 * @param {Object} theme - The theme configuration used for rendering.
 * @param {Object} [options={}] - Optional rendering and interaction settings.
 * @param {'selected'|'valid'|'invalid'|null} [options.status=null] - Visual overlay status.
 * @param {boolean} [options.interactionBlocked=false] - Whether interactions with the gate are blocked.
 * @param {{index: number|null, type: string|null}} [options.highlightedPort={index: null, type: null}] - Port to highlight.
 * @param {number|null} [options.highlightedSegmentIndex=null] - Index of the seven-segment display segment (0-7) to highlight.
 */
export function drawGate(node, p, theme, options = {}) {
  const {
    status = null,
    interactionBlocked = false,
    highlightedPort = { index: null, type: null },
    highlightedSegmentIndex = null,
  } = options;

  if (
    node.gate.category === GATE_CATEGORIES.PRIMITIVE &&
    node.gate.type === "seven-seg"
  ) {
    const segmentIndex = interactionBlocked ? null : highlightedSegmentIndex
    drawDisplay(node, p, segmentIndex);
    if (highlightedPort.type === "input" && !interactionBlocked) {
      drawInputPort(node, theme, p, highlightedPort.index);
    } else {
      drawInputPort(node, theme, p);
    }

    if (highlightedPort.type === "output" && !interactionBlocked) {
      drawOutputPort(node, theme, p, highlightedPort.index);
    } else {
      drawOutputPort(node, theme, p);
    }

    drawLabel(node, p);
    if (status) drawOverlay(node.getBounds(), status, p);

    p.fill(0);
    p.stroke(0);
    p.strokeWeight(DEFAULT_STROKE_WEIGHT);
    return;
  }

  const gate = node.gate;
  const stateVal = Array.isArray(gate.output) ? gate.output[0] : gate.output;
  const signalInfo = SIGNAL_MAP[stateVal];
  const stateKey = signalInfo?.key || "x";

  let color;
  let useGradient = false;
  if (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    (
      gate.type === "input" ||
      gate.type === "clock"
    )
  ) {
    color = theme.gates.input[stateKey].hex;
  } else if (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    gate.type === "output"
  ) {
    color = theme.gates.output[stateKey].hex;
  } else {
    color = theme.gates.logic.hex;
    useGradient = true;
  }

  const gatePath = gate.category === GATE_CATEGORIES.PRIMITIVE
    ? getGatePath(gate.type, node.width, node.height)
    : null;

  if (gatePath) {
    // Use Canvas 2D API with the cached Path2D in local gate coordinates
    const ctx = p.drawingContext;
    ctx.save();
    ctx.translate(node.x, node.y);
    if (useGradient && theme.gates.logic.gradientTop) {
      const grad = ctx.createLinearGradient(0, 0, 0, node.height);
      grad.addColorStop(0, theme.gates.logic.gradientTop);
      grad.addColorStop(1, theme.gates.logic.gradientBottom);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = color;
    }
    ctx.fill(gatePath);
    if (theme.gates.logic.stroke) {
      ctx.strokeStyle = theme.gates.logic.stroke;
      ctx.lineWidth = GATE_STROKE_WEIGHT;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke(gatePath);
    }
    ctx.restore();
  } else if (useGradient && theme.gates.logic.gradientTop) {
    // Use Canvas 2D API for a vertical gradient fill + stroke
    const ctx = p.drawingContext;
    const grad = ctx.createLinearGradient(
      node.x, node.y,
      node.x, node.y + node.height
    );
    grad.addColorStop(0, theme.gates.logic.gradientTop);
    grad.addColorStop(1, theme.gates.logic.gradientBottom);
    ctx.save();
    ctx.fillStyle = grad;
    // Draw rounded rect via Canvas API (matches p5's rect with corner radius)
    const r = GATE_CORNER_RADIUS;
    const x = node.x, y = node.y;
    const w = node.width, h = node.height;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    // Border stroke
    if (theme.gates.logic.stroke) {
      ctx.strokeStyle = theme.gates.logic.stroke;
      ctx.lineWidth = GATE_STROKE_WEIGHT;
      ctx.stroke();
    }
    ctx.restore();
  } else {
    if (theme.gates.logic.stroke) {
      p.stroke(theme.gates.logic.stroke);
      p.strokeWeight(GATE_STROKE_WEIGHT);
    } else {
      p.noStroke();
    }
    p.fill(color);
    p.rect(node.x, node.y, node.width, node.height, GATE_CORNER_RADIUS);
  }

  // Compute label color with good contrast against the gate fill
  const labelColor = contrastText(color);
  p.fill(labelColor);
  p.noStroke();
  p.textAlign(p.CENTER, p.CENTER);
  p.textSize(FONT_SIZE);
  const isIOnode = (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    (
      gate.type === "input" ||
      gate.type === "output"
    )
  );
  const gateDisplayText = isIOnode ? signalInfo.label : gate.type;

  if (
    gate.category === GATE_CATEGORIES.COMPOSITE &&
    gate.embeddedDisplays &&
    gate.embeddedDisplays.length > 0 &&
    gate._displayArea
  ) {
    // --- Label at the top ---
    const { displayW, displayH, labelRowH, displayPad, displayCount, displayGap } = gate._displayArea;
    p.text(gateDisplayText, node.x + node.width / 2, node.y + labelRowH / 1.5);

    // --- Embedded displays (centered strip) ---
    const displayStripW = displayCount * displayW + (displayCount - 1) * displayGap;
    const stripStartX = node.x + (node.width - displayStripW) / 2;
    const dispY = node.y + labelRowH + displayPad;

    const borderWidth = (displayCount * displayW) + (displayGap * (displayCount - 1));

    drawDisplayBorder(stripStartX, dispY, borderWidth, displayH, p);

    for (let i = 0; i < displayCount; i++) {
      const dispX = stripStartX + i * (displayW + displayGap);
      drawEmbeddedDisplay(gate.embeddedDisplays[i].gate, dispX, dispY, displayW, displayH, p);
    }
  } else if (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    gate.type === "clock"
  ) {
    drawClockWave(node, stateKey, theme, p);
  } else if (!gatePath) {
    p.text(gateDisplayText, node.x + node.width / 2, node.y + node.height / 2);
  }

  if (highlightedPort.type === "input" && !interactionBlocked) {
    drawInputPort(node, theme, p, highlightedPort.index);
  } else {
    drawInputPort(node, theme, p);
  }

  if (highlightedPort.type === "output" && !interactionBlocked) {
    drawOutputPort(node, theme, p, highlightedPort.index);
  } else {
    drawOutputPort(node, theme, p);
  }
  drawLabel(node, p);

  if (status) drawOverlay(node.getBounds(), status, p);

  p.fill(0);
  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function drawLabel(renderNode, p) {
  const labelText = renderNode.gate.label;
  if (!labelText) return;

  const theme = getActiveTheme();
  const x = renderNode.x + renderNode.width / 2;
  const y = renderNode.y + renderNode.height + (
    renderNode.portSides.has("bottom") ? LABEL_OFFSET_Y * 5 / 3 : LABEL_OFFSET_Y
  );

  // Measure text to size the background pill
  p.textSize(LABEL_FONT_SIZE);
  p.textAlign(p.CENTER, p.CENTER);
  const textW = p.textWidth(labelText);
  const bgW = textW + LABEL_PADDING_X * 2;
  const bgH = LABEL_FONT_SIZE + LABEL_PADDING_Y * 2;

  // Subtle semi-transparent background
  const bgColor = theme.text.primary.hex;
  const bgC = p.color(bgColor);
  bgC.setAlpha(LABEL_BG_ALPHA * 255);
  p.noStroke();
  p.fill(bgC);
  p.rect(x - bgW / 2, y - bgH / 2, bgW, bgH, LABEL_CORNER_RADIUS);

  const labelColor = theme.text.primary.hex;
  p.fill(labelColor);
  p.noStroke();
  p.textStyle(p.BOLD);
  p.text(labelText, x, y);

  // Restore defaults
  p.textStyle(p.NORMAL);
  p.textSize(FONT_SIZE);
}

export function drawBus(busNode, p, hovered = false) {
  const theme = getActiveTheme();
  p.strokeWeight(hovered ? HOVERED_BUS_THICKNESS : BUS_THICKNESS);

  const stateKey = SIGNAL_MAP[busNode.bus.output]?.key || "x";
  const color = theme.wires[stateKey].hex;
  p.stroke(color);

  drawPoint(busNode.startPoint.x, busNode.startPoint.y, color, p);
  drawPoint(busNode.endPoint.x, busNode.endPoint.y, color, p);

  drawPolylineSegments(busNode.startPoint, busNode.waypoints, busNode.endPoint, p);

  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function drawGhostBus(busNode, p, status = null) {
  const theme = getActiveTheme();
  p.strokeWeight(BUS_THICKNESS);

  const stateKey = SIGNAL_MAP[busNode.bus.output]?.key || "x";
  const color = theme.wires[stateKey].hex;
  p.stroke(color);

  drawPoint(busNode.startPoint.x, busNode.startPoint.y, color, p);
  drawPolylineSegments(busNode.startPoint, busNode.waypoints, busNode.endPoint, p);
  drawPoint(busNode.endPoint.x, busNode.endPoint.y, color, p);

  if (status) {
    let bounds = busNode.startPointPlaced ? busNode.getEndPointBounds(BUS_BOUNDS_PADDING) : busNode.getStartPointBounds(BUS_BOUNDS_PADDING);
    drawOverlay(bounds, status, p);
  };
}

function drawPoint(x, y, color, p) {
  p.fill(color);
  p.circle(x, y, BUS_POINT_RADIUS);
}

function drawOverlay(bounds, status, p) {
  const bw = bounds.right - bounds.left;
  const bh = bounds.bottom - bounds.top;

  p.noStroke();
  if (status === "valid") p.fill(255, 255, 255, 50);
  else if (status === "invalid") p.fill(180, 45, 45, 55);
  else if (status === "selected") p.fill(255, 255, 255, 30);
  p.rect(bounds.left, bounds.top, bw, bh);
}

function drawDisplayBorder(x, y, w, h, p) {
  p.strokeWeight(DISPLAY_BORDER_STROKE_WEIGHT);
  p.stroke(62, 63, 73);
  p.rect(x, y, w, h, DISPLAY_CORNER_RADIUS);
  p.noStroke();
}

function drawHorizontalSegment(x, y, width, thickness, bevel, color, p) {
  p.beginShape();
  p.vertex(x + bevel, y);
  p.vertex(x + width - bevel, y);
  p.vertex(x + width, y + thickness / 2);
  p.vertex(x + width - bevel, y + thickness);
  p.vertex(x + bevel, y + thickness);
  p.vertex(x, y + thickness / 2);
  p.endShape(p.CLOSE);
}

function drawVerticalSegment(x, y, height, thickness, bevel, color, p) {
  p.beginShape();
  p.vertex(x + thickness / 2, y);
  p.vertex(x + thickness, y + bevel);
  p.vertex(x + thickness, y + height - bevel);
  p.vertex(x + thickness / 2, y + height);
  p.vertex(x, y + height - bevel);
  p.vertex(x, y + bevel);
  p.endShape(p.CLOSE);
}

/**
 * Draws a standalone seven-segment display.
 *
 * @param {RenderNode} renderNode - The seven-segment display node
 * @param {Object} p - The p5 instance
 * @param {number|null} [highlightedSegmentIndex=null] - Index of segment (0-7) to highlight when hovering over an input port
 */
function drawDisplay(renderNode, p, highlightedSegmentIndex = null) {
  const theme = getActiveTheme();
  const gate = renderNode.gate;

  const x = renderNode.x;
  const y = renderNode.y;
  const width = renderNode.width;
  const height = renderNode.height;
  const padding = GRID_SIZE;
  const thickness = GRID_SIZE;

  const signWidth = thickness * DISPLAY_SIGN_WIDTH_FACTOR;
  const signGap = padding * DISPLAY_SIGN_GAP_FACTOR;

  // 1. Define the core bounding box for the '8' figure
  const digitX = x + padding + signWidth + signGap;
  const digitY = y + padding;
  const digitW = width - padding * 2 - signWidth - signGap;
  const digitH = height - padding * 2;

  // 2. Setup interlocking geometry variables
  const T = thickness;
  const bevel = T * DISPLAY_BEVEL_FACTOR;
  const gap = T * DISPLAY_LED_GAP_FACTOR; // Creates the tiny separation between LEDs

  const midY = digitY + digitH / 2;
  const hSegW = digitW - T;            // Width of horizontal segments
  const vSegH = digitH / 2 - T / 2;    // Height of vertical segments

  p.strokeWeight(DISPLAY_BORDER_STROKE_WEIGHT);
  p.stroke(62, 63, 73);
  p.fill("#090808");
  p.rect(x, y, width, height, DISPLAY_CORNER_RADIUS);
  p.noStroke();

  let colors = gate.output.map(segment => {
    if (segment === 0 || segment === 3) return "#2a1a1a";
    const stateKey = SIGNAL_MAP[segment]?.key || "x";
    return theme.gates.output[stateKey].hex;
  });

  if (highlightedSegmentIndex !== null) {
    if (colors[highlightedSegmentIndex] === theme.gates.output["x"].hex) {
      colors[highlightedSegmentIndex] = "#2a1a1a";
    }
  }

  // 0: Top
  p.fill(colors[0]);
  drawHorizontalSegment(digitX + T / 2 + gap, digitY, hSegW - 2 * gap, T, bevel, colors[0], p);

  // 1: Top Right
  p.fill(colors[1]);
  drawVerticalSegment(digitX + digitW - T, digitY + T / 2 + gap, vSegH - 2 * gap, T, bevel, colors[1], p);

  // 2: Bottom Right
  p.fill(colors[2]);
  drawVerticalSegment(digitX + digitW - T, midY + gap, vSegH - 2 * gap, T, bevel, colors[2], p);

  // 3: Bottom
  p.fill(colors[3]);
  drawHorizontalSegment(digitX + T / 2 + gap, digitY + digitH - T, hSegW - 2 * gap, T, bevel, colors[3], p);

  // 4: Bottom Left
  p.fill(colors[4]);
  drawVerticalSegment(digitX, midY + gap, vSegH - 2 * gap, T, bevel, colors[4], p);

  // 5: Top Left
  p.fill(colors[5]);
  drawVerticalSegment(digitX, digitY + T / 2 + gap, vSegH - 2 * gap, T, bevel, colors[5], p);

  // 6: Middle
  p.fill(colors[6]);
  drawHorizontalSegment(digitX + T / 2 + gap, midY - T / 2, hSegW - 2 * gap, T, bevel, colors[6], p);

  // 7: Sign / Minus Indicator
  p.fill(colors[7]);
  // Vertically centered relative to the middle segment
  drawHorizontalSegment(x + padding, midY - T / 2, signWidth, T, bevel, colors[7], p);
}

/**
 * Draws a seven-segment display at an arbitrary position and size.
 * Used to embed a display inside a composite gate body.
 *
 * @param {Object} displayGate - The seven-seg gate whose output drives the segments
 * @param {number} x - Top-left x of the display area
 * @param {number} y - Top-left y of the display area
 * @param {number} width - Width of the display area
 * @param {number} height - Height of the display area
 * @param {Object} p - The p5 instance
 */
function drawEmbeddedDisplay(displayGate, x, y, width, height, p) {
  const theme = getActiveTheme();

  // Scale padding and thickness proportionally to the display size
  const scale = height / (SEVEN_SEG_GRID_HEIGHT * GRID_SIZE); // ratio vs standalone display
  const padding = GRID_SIZE * scale;
  const thickness = GRID_SIZE * scale;

  const signWidth = thickness * DISPLAY_SIGN_WIDTH_FACTOR;
  const signGap = padding * DISPLAY_SIGN_GAP_FACTOR;

  const digitX = x + padding + signWidth + signGap;
  const digitY = y + padding;
  const digitW = width - padding * 2 - signWidth - signGap;
  const digitH = height - padding * 2;

  const T = thickness;
  const bevel = T * DISPLAY_BEVEL_FACTOR;
  const gap = T * DISPLAY_LED_GAP_FACTOR;

  const midY = digitY + digitH / 2;
  const hSegW = digitW - T;
  const vSegH = digitH / 2 - T / 2;

  // Background
  p.fill("#090808");
  p.rect(x, y, width, height, DISPLAY_CORNER_RADIUS);

  let colors = displayGate.output.map(segment => {
    if (segment === 0 || segment === 3) return "#2a1a1a";
    const stateKey = SIGNAL_MAP[segment]?.key || "x";
    return theme.gates.output[stateKey].hex;
  });

  // 0: Top
  p.fill(colors[0]);
  drawHorizontalSegment(digitX + T / 2 + gap, digitY, hSegW - 2 * gap, T, bevel, colors[0], p);

  // 1: Top Right
  p.fill(colors[1]);
  drawVerticalSegment(digitX + digitW - T, digitY + T / 2 + gap, vSegH - 2 * gap, T, bevel, colors[1], p);

  // 2: Bottom Right
  p.fill(colors[2]);
  drawVerticalSegment(digitX + digitW - T, midY + gap, vSegH - 2 * gap, T, bevel, colors[2], p);

  // 3: Bottom
  p.fill(colors[3]);
  drawHorizontalSegment(digitX + T / 2 + gap, digitY + digitH - T, hSegW - 2 * gap, T, bevel, colors[3], p);

  // 4: Bottom Left
  p.fill(colors[4]);
  drawVerticalSegment(digitX, midY + gap, vSegH - 2 * gap, T, bevel, colors[4], p);

  // 5: Top Left
  p.fill(colors[5]);
  drawVerticalSegment(digitX, digitY + T / 2 + gap, vSegH - 2 * gap, T, bevel, colors[5], p);

  // 6: Middle
  p.fill(colors[6]);
  drawHorizontalSegment(digitX + T / 2 + gap, midY - T / 2, hSegW - 2 * gap, T, bevel, colors[6], p);

  // 7: Sign / Minus Indicator
  p.fill(colors[7]);
  drawHorizontalSegment(x + padding, midY - T / 2, signWidth, T, bevel, colors[7], p);
}



/**
 * Lightens (percent > 0) or darkens (percent < 0) a hex color by mixing
 * it toward white or black. Returns an rgb() string.
 */
function shadeColor(hex, percent) {
  hex = hex.replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
  let r = parseInt(hex.slice(0, 2), 16);
  let g = parseInt(hex.slice(2, 4), 16);
  let b = parseInt(hex.slice(4, 6), 16);

  if (percent >= 0) {
    r += (255 - r) * percent;
    g += (255 - g) * percent;
    b += (255 - b) * percent;
  } else {
    r *= 1 + percent;
    g *= 1 + percent;
    b *= 1 + percent;
  }

  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `rgb(${r | 0}, ${g | 0}, ${b | 0})`;
}

function getPortSide(gate, portType, index) {
  if (gate.category !== GATE_CATEGORIES.PRIMITIVE) {
    return portType === "input" ? "left" : "right";
  }
  const defs = PRIMITIVE_GATE_DEFS[gate.type];
  const list = portType === "input" ? defs?.inputs : defs?.outputs;
  return list?.[index]?.side || (portType === "input" ? "left" : "right");
}

function getTrianglePinOffsetY(renderNode, portX) {
  const gate = renderNode.gate;
  if (
    gate.category !== GATE_CATEGORIES.PRIMITIVE ||
    gate.type !== "Tri-state Buffer" ||
    renderNode.width <= 0
  ) {
    return 0;
  }
  const localX = Math.max(0, Math.min(renderNode.width, portX - renderNode.x));
  return (renderNode.height / 2) * (localX / renderNode.width) + GATE_STROKE_WEIGHT * 0.35;
}

function getPinStartPoint(renderNode, port, side) {
  switch (side) {
    case "top":
      return {
        x: port.x,
        y: renderNode.y + getTrianglePinOffsetY(renderNode, port.x),
      };
    case "bottom":
      return {
        x: port.x,
        y: renderNode.y + renderNode.height - getTrianglePinOffsetY(renderNode, port.x),
      };
    case "right":
      return { x: renderNode.x + renderNode.width, y: port.y };
    case "left":
    default:
      return {
        x: renderNode.x + getInputPinOffsetX(renderNode, port.y),
        y: port.y,
      };
  }
}

/**
 * Draws a smoothly flared "pin" with a rigid body and a flanged base,
 * oriented outward from the gate edge along the port's side.
 *
 * @param {Object} p - p5 instance
 * @param {RenderNode} renderNode - parent gate render node
 * @param {{x: number, y: number}} port - port circle center position
 * @param {'left'|'right'|'top'|'bottom'} side - side of the gate the port sits on
 * @param {string} baseColor - hex color the pin is built around
 */
function drawPin(p, renderNode, port, side, baseColor) {
  const { x: x1, y: y1 } = getPinStartPoint(renderNode, port, side);
  const { x: x2, y: y2 } = port;
  const ctx = p.drawingContext;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;

  // Unit direction along the pin, and unit normal perpendicular to it
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const thickStart = PIN_THICK_AT_GATE;
  const thickEnd = PIN_THICK_AT_PORT;

  const offset = (ptX, ptY, thickness, side) => ({
    x: ptX + side * nx * (thickness / 2),
    y: ptY + side * ny * (thickness / 2),
  });

  // Gate edge (thick end)
  const top0 = offset(x1, y1, thickStart, 1);
  const bottom0 = offset(x1, y1, thickStart, -1);

  // Port edge (thin end)
  const top3 = offset(x2, y2, thickEnd, 1);
  const bottom3 = offset(x2, y2, thickEnd, -1);

  // ASYMMETRIC TENSION: The secret to the flanged shape.
  // A small base tension forces a quick flare at the gate.
  // A large port tension forces the curve to stay thin/straight for most of its length.
  const tensionBase = len * PIN_TENSION_BASE_FACTOR;
  const tensionPort = len * PIN_TENSION_PORT_FACTOR;

  const topCp1 = { x: top0.x + ux * tensionBase, y: top0.y + uy * tensionBase };
  const topCp2 = { x: top3.x - ux * tensionPort, y: top3.y - uy * tensionPort };

  const bottomCp2 = { x: bottom3.x - ux * tensionPort, y: bottom3.y - uy * tensionPort };
  const bottomCp1 = { x: bottom0.x + ux * tensionBase, y: bottom0.y + uy * tensionBase };

  // High-contrast gradient to simulate a shiny metallic cylinder
  const grad = ctx.createLinearGradient(top0.x, top0.y, bottom0.x, bottom0.y);
  grad.addColorStop(0.0, shadeColor(baseColor, -0.6)); // Dark top rim
  grad.addColorStop(0.25, shadeColor(baseColor, 0.6)); // Sharp, bright off-center highlight
  grad.addColorStop(0.55, baseColor);                  // Mid-tone body
  grad.addColorStop(1.0, shadeColor(baseColor, -0.7)); // Dark bottom shadow

  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();

  ctx.moveTo(top0.x, top0.y);

  // Draw top curve
  ctx.bezierCurveTo(topCp1.x, topCp1.y, topCp2.x, topCp2.y, top3.x, top3.y);

  // Cap at the port
  ctx.lineTo(bottom3.x, bottom3.y);

  // Draw bottom curve
  ctx.bezierCurveTo(bottomCp2.x, bottomCp2.y, bottomCp1.x, bottomCp1.y, bottom0.x, bottom0.y);

  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPorts(renderNode, portType, count, getPortPosition, theme, p, highlightedPortIndex) {
  const pinColor = theme.wires.ghost.hex;

  for (let i = 0; i < count; i++) {
    const port = getPortPosition(i, count);
    const side = getPortSide(renderNode.gate, portType, i);
    drawPin(p, renderNode, port, side, pinColor);
    p.fill(theme.accent.hex);
    p.stroke(theme.text.primary.hex);
    const isHovering = highlightedPortIndex === i;
    const radius = isHovering ? HOVERED_PORT_RADIUS : PORT_RADIUS;
    p.strokeWeight(PORT_STROKE_WEIGHT);
    p.circle(port.x, port.y, radius);
  }
}

function drawOutputPort(renderNode, theme, p, highlightedPortIndex = null) {
  const gate = renderNode.gate;
  if (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    gate.type === "output"
  ) return;

  drawPorts(
    renderNode,
    "output",
    gate.outputCount,
    (i, n) => renderNode.getOutputPortPositionByIndex(i, n),
    theme,
    p,
    highlightedPortIndex,
  );
}

function drawInputPort(renderNode, theme, p, highlightedPortIndex = null) {
  const gate = renderNode.gate;
  if (
    gate.category === GATE_CATEGORIES.PRIMITIVE &&
    (
      gate.type === "input" ||
      gate.type === "clock"
    )
  ) return;

  drawPorts(
    renderNode,
    "input",
    gate.inputCount,
    (i, n) => renderNode.getInputPortPositionByIndex(i, n),
    theme,
    p,
    highlightedPortIndex,
  );
}

function isPortHovered(gate, portType, portIndex) {
  return (
    state.ui.tooltip.active &&
    state.ui.tooltip.port.type === portType &&
    state.ui.tooltip.node.gate.id === gate.id &&
    state.ui.tooltip.port.index === portIndex
  );
}

function drawPolylineSegments(start, waypoints, end, p) {
  if (waypoints?.length) {
    const waypointCount = waypoints.length;
    p.line(start.x, start.y, waypoints[0].x, waypoints[0].y);
    for (let i = 0; i < waypointCount - 1; i++) {
      p.line(waypoints[i].x, waypoints[i].y, waypoints[i + 1].x, waypoints[i + 1].y);
    }
    p.line(waypoints[waypointCount - 1].x, waypoints[waypointCount - 1].y, end.x, end.y);
  } else {
    p.line(start.x, start.y, end.x, end.y);
  }
}

export function drawGhostPath(start, waypoints, end, p) {
  const theme = getActiveTheme();
  p.stroke(theme.wires.ghost.hex);
  p.strokeWeight(WIRE_THICKNESS);

  drawPolylineSegments(start, waypoints, end, p);

  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function drawWire(connection, nodeMap, busMap, p, hovered = false) {
  const theme = getActiveTheme();
  const stateKey = SIGNAL_MAP[connection.wire.signal]?.key || "x";

  const { start, waypoints, end } = connection.getPoints(nodeMap, busMap);

  p.strokeWeight(hovered ? HOVERED_WIRE_THICKNESS : WIRE_THICKNESS);
  p.stroke(theme.wires[stateKey].hex);
  drawPolylineSegments(start, waypoints, end, p);
  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function drawWaypoint(signal, waypoint, p, hovered = false) {
  const theme = getActiveTheme();
  const stateKey = SIGNAL_MAP[signal]?.key || "x";
  let color = theme.wires[stateKey].hex;
  p.fill(color);
  p.strokeWeight(WAYPOINT_STROKE_WEIGHT);
  p.stroke(theme.text.primary.hex);
  p.circle(waypoint.x, waypoint.y, hovered ? HOVERED_WAYPOINT_RADIUS : WAYPOINT_RADIUS);
  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function drawGhostWaypoint(signal, point, p) {
  const theme = getActiveTheme();
  const stateKey = SIGNAL_MAP[signal]?.key || "x";
  let color = theme.wires[stateKey].hex;
  const ctx = p.drawingContext;

  p.fill(color);
  p.strokeWeight(WAYPOINT_STROKE_WEIGHT);
  p.stroke(theme.text.primary.hex);
  ctx.setLineDash([3, 4]);
  p.circle(point.x, point.y, WAYPOINT_RADIUS);
  ctx.setLineDash([]);
  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}


const TOOLTIP_SIDE_VECTORS = Object.freeze({
  left:   { dx: -1, dy:  0 },
  right:  { dx:  1, dy:  0 },
  top:    { dx:  0, dy: -1 },
  bottom: { dx:  0, dy:  1 },
});

const OPPOSITE_SIDE = Object.freeze({
  left:   "right",
  right:  "left",
  top:    "bottom",
  bottom: "top",
});

function computeTooltipRect(
  port,
  tooltipW,
  tooltipH,
  placement,
  arrowSide,
  opacity,
  gap,
  slideDistance,
  arrowSize,
) {
  const { dx, dy } = TOOLTIP_SIDE_VECTORS[placement];
  const slide = (1 - opacity) * slideDistance;
  const arrowOffset = arrowSide === OPPOSITE_SIDE[placement] ? arrowSize : 0;
  const dist = gap + arrowOffset - slide;

  const centerX = port.x + dx * (dist + tooltipW / 2);
  const centerY = port.y + dy * (dist + tooltipH / 2);

  return {
    x: centerX - tooltipW / 2,
    y: centerY - tooltipH / 2,
    w: tooltipW,
    h: tooltipH,
    centerX,
    centerY,
  };
}

function drawTooltipArrow(rect, arrowSide, arrowSize, bgColor, borderColor, p) {
  const vec = TOOLTIP_SIDE_VECTORS[arrowSide];
  if (!vec || arrowSize <= 0) return;

  const { dx, dy } = vec;
  const baseX = rect.centerX + dx * (rect.w / 2);
  const baseY = rect.centerY + dy * (rect.h / 2);

  const tipX = baseX + dx * arrowSize;
  const tipY = baseY + dy * arrowSize;
  const c1X = baseX - dy * arrowSize;
  const c1Y = baseY + dx * arrowSize;
  const c2X = baseX + dy * arrowSize;
  const c2Y = baseY - dx * arrowSize;

  // Triangle fill masks the rect border across the arrow base
  p.noStroke();
  p.fill(bgColor);
  p.triangle(c1X, c1Y, c2X, c2Y, tipX, tipY);

  p.stroke(borderColor);
  p.strokeWeight(TOOLTIP_STROKE_WEIGHT);
  p.line(c1X, c1Y, tipX, tipY);
  p.line(c2X, c2Y, tipX, tipY);
}

/**
 * Draws an animated tooltip anchored to a port.
 *
 * @param {string} label - The text to display
 * @param {{x: number, y: number}} port - The port position
 * @param {number} opacity - Animation progress from 0 → 1 (controls fade + slide)
 * @param {Object} p - The p5 instance
 * @param {Object} [options={}] - Placement and arrow options
 * @param {'left'|'right'|'top'|'bottom'} [options.placement='left'] - Which side of the port to place the tooltip on
 * @param {'left'|'right'|'top'|'bottom'|null} [options.arrowSide] - Which side of the tooltip box to draw the arrow on (defaults to opposite of placement; pass null to omit)
 * @param {number} [options.gap] - Distance from the port center to the tooltip (or arrow tip)
 * @param {number} [options.slideOffset] - Slide animation travel distance in world units
 * @param {number} [options.arrowSize] - Arrow size in world units
 */
export function drawPortTooltip(label, port, opacity, p, options = {}) {
  if (opacity <= 0) return;

  const {
    placement = "left",
    arrowSide,
    gap = PORT_RADIUS / 2 + TOOLTIP_ARROW_SIZE + TOOLTIP_PORT_CLEARANCE,
    slideOffset = TOOLTIP_SLIDE_OFFSET,
    arrowSize = TOOLTIP_ARROW_SIZE,
  } = options;

  const resolvedPlacement = TOOLTIP_SIDE_VECTORS[placement] ? placement : "left";
  const resolvedArrowSide = arrowSide === undefined
    ? OPPOSITE_SIDE[resolvedPlacement]
    : arrowSide;

  const theme = getActiveTheme();

  // Measure text
  p.textSize(TOOLTIP_FONT_SIZE);
  p.textAlign(p.CENTER, p.CENTER);
  const textW = p.textWidth(label);

  // Tooltip geometry
  const tooltipW = textW + TOOLTIP_PADDING_X * 2;
  const tooltipH = TOOLTIP_HEIGHT;
  const rect = computeTooltipRect(
    port,
    tooltipW,
    tooltipH,
    resolvedPlacement,
    resolvedArrowSide,
    opacity,
    gap,
    slideOffset,
    arrowSize,
  );

  p.push();
  // Apply overall opacity via tint
  const easedAlpha = opacity * opacity * (3 - 2 * opacity); // smoothstep

  // Background pill
  const bgColor = p.color(theme.panel.bg.hex);
  bgColor.setAlpha(easedAlpha * 235);
  p.fill(bgColor);

  const borderColor = p.color(theme.accent.hex);
  borderColor.setAlpha(easedAlpha * 180);
  p.stroke(borderColor);
  p.strokeWeight(TOOLTIP_STROKE_WEIGHT);

  p.rect(rect.x, rect.y, rect.w, rect.h, TOOLTIP_CORNER_RADIUS);

  drawTooltipArrow(rect, resolvedArrowSide, arrowSize, bgColor, borderColor, p);

  // Label text
  const textColor = p.color(theme.text.primary.hex);
  textColor.setAlpha(easedAlpha * 255);
  p.noStroke();
  p.fill(textColor);
  p.textSize(TOOLTIP_FONT_SIZE);
  p.textStyle(p.BOLD);
  p.textAlign(p.CENTER, p.CENTER);
  p.text(label, rect.centerX, rect.centerY);

  p.pop();

  // Restore defaults for subsequent draws
  p.textStyle(p.NORMAL);
  p.textSize(FONT_SIZE);
  p.fill(0);
  p.stroke(0);
  p.strokeWeight(DEFAULT_STROKE_WEIGHT);
}

export function setFont(theme, p) {
  if (theme.font && theme.font.family) {
    // Strip quotes for p5 textFont
    const fontName = theme.font.family.split(",")[0].replace(/'/g, "").trim();
    p.textFont(fontName);
  }
}


const pathCache = new Map();

const GATE_SHAPE_TYPES = new Set([
  "and", "or", "not", "nor", "nand", "xor", "xnor", "Tri-state Buffer",
]);

const CURVED_BACK_GATE_TYPES = new Set([
  "or", "nor", "xor", "xnor",
]);

function getOrBackCtrlX(w, h) {
  return Math.min(h * 0.28, w * 0.26);
}

function getInputPinOffsetX(renderNode, portY) {
  const gate = renderNode.gate;
  if (
    gate.category !== GATE_CATEGORIES.PRIMITIVE ||
    !CURVED_BACK_GATE_TYPES.has(gate.type) ||
    renderNode.height <= 0
  ) {
    return 0;
  }
  const t = (portY - renderNode.y) / renderNode.height;
  return 2 * t * (1 - t) * getOrBackCtrlX(renderNode.width, renderNode.height);
}

function getGatePath(type, w, h) {
  if (!GATE_SHAPE_TYPES.has(type)) return null;
  const key = `${type}:${w}:${h}`;
  let path = pathCache.get(key);
  if (!path) {
    path = buildGatePath(type, w, h);
    pathCache.set(key, path);
  }
  return path;
}

function addAndBody(path, endX, h) {
  const arcRx = Math.min(h / 2, endX * 0.55);
  const splitX = endX - arcRx;

  path.moveTo(0, 0);
  path.lineTo(splitX, 0);
  path.ellipse(splitX, h / 2, arcRx, h / 2, 0, -Math.PI / 2, Math.PI / 2);
  path.lineTo(0, h);
  path.closePath();
}

function addOrBody(path, startX, endX, h, backCtrlX) {
  const bodyW = endX - startX;
  const cp1x = startX + bodyW * 0.45;
  const cp2x = startX + bodyW * 0.80;

  path.moveTo(startX, 0);
  path.bezierCurveTo(cp1x, 0, cp2x, h * 0.20, endX, h / 2);
  path.bezierCurveTo(cp2x, h * 0.80, cp1x, h, startX, h);
  path.quadraticCurveTo(startX + backCtrlX, h / 2, startX, 0);
  path.closePath();
}

function addInversionBubble(path, w, h, bubbleR) {
  const cx = w - bubbleR;
  const cy = h / 2;

  path.moveTo(cx + bubbleR, cy);
  path.arc(cx, cy, bubbleR, 0, Math.PI * 2);
  path.closePath();
}

function addTriangleBody(path, tipX, h) {
  path.moveTo(0, 0);
  path.lineTo(tipX, h / 2);
  path.lineTo(0, h);
  path.closePath();
}

function addXorTailArc(path, h, backCtrlX) {
  // Trace forward and back so ctx.fill(path) encloses zero area on the open arc.
  path.moveTo(0, 0);
  path.quadraticCurveTo(backCtrlX, h / 2, 0, h);
  path.quadraticCurveTo(backCtrlX, h / 2, 0, 0);
}

function buildGatePath(type, w, h) {
  const path = new Path2D();
  const bubbleR = Math.min(5, w * 0.12, h * 0.2);
  const xorGap = Math.min(6, w * 0.1);
  const backCtrlX = getOrBackCtrlX(w, h);

  switch (type) {
    case "and":
      addAndBody(path, w, h);
      break;
    case "or":
      addOrBody(path, 0, w, h, backCtrlX);
      break;
    case "not":
      addTriangleBody(path, w - bubbleR * 2, h);
      addInversionBubble(path, w, h, bubbleR);
      break;
    case "Tri-state Buffer":
      addTriangleBody(path, w, h);
      break;
    case "nor":
      addOrBody(path, 0, w - bubbleR * 2, h, backCtrlX);
      addInversionBubble(path, w, h, bubbleR);
      break;
    case "nand":
      addAndBody(path, w - bubbleR * 2, h);
      addInversionBubble(path, w, h, bubbleR);
      break;
    case "xor":
      addXorTailArc(path, h, backCtrlX);
      addOrBody(path, xorGap, w, h, backCtrlX);
      break;
    case "xnor":
      addXorTailArc(path, h, backCtrlX);
      addOrBody(path, xorGap, w - bubbleR * 2, h, backCtrlX);
      addInversionBubble(path, w, h, bubbleR);
      break;
    default:
      return null;
  }

  return path;
}