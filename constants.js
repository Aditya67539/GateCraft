export const GATE_CATEGORIES = Object.freeze({
  PRIMITIVE: 0,
  COMPOSITE: 1,
});
export const SIGNAL = Object.freeze({
  LOW:  0,
  HIGH: 1,
  X:    2,
  Z:    3,
  E:    4,
});
export const SIGNAL_MAP = Object.freeze({
  [SIGNAL.LOW]:  Object.freeze({ key: "low", label: "0" }),
  [SIGNAL.HIGH]: Object.freeze({ key: "high", label: "1" }),
  [SIGNAL.X]:    Object.freeze({ key: "x", label: "X" }),
  [SIGNAL.Z]:    Object.freeze({ key: "z", label: "Z" }),
  [SIGNAL.E]:    Object.freeze({ key: "e", label: "E" }),
});
export const PRIMITIVE_GATE_DEFS = deepFreeze({
  and: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  or: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  not: {
    inputs: [
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  nand: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  nor: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  xor: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  xnor: {
    inputs: [
      { side: "left" },
      { side: "left" },
    ],
    outputs: [
      { side: "right" },
    ],
  },

  input: {
    inputs: [],
    outputs: [
      { side: "right" },
    ],
  },

  power: {
    inputs: [],
    outputs: [
      { side: "right" },
    ],
  },

  ground: {
    inputs: [],
    outputs: [
      { side: "right" },
    ],
  },

  clock: {
    inputs: [],
    outputs: [
      { side: "right" },
    ],
  },

  output: {
    inputs: [
      { side: "left" },
    ],
    outputs: [],
  },


  "seven-seg": {
    inputs: [
      { side: "left", label: "a" },
      { side: "left", label: "b" },
      { side: "left", label: "c" },
      { side: "left", label: "d" },
      { side: "left", label: "e" },
      { side: "left", label: "f" },
      { side: "left", label: "g" },
      { side: "left", label: "dp" },
    ],
    outputs: [],
  },

  "hex-display": {
    inputs: [
      { side: "left", label: "A0" },
      { side: "left", label: "A1" },
      { side: "left", label: "A2" },
      { side: "left", label: "A3" },
    ],
    outputs: [],
  },

  "Tri-state Buffer": {
    inputs: [
      { side: "top",  label: "enable" },
      { side: "left", label: "data" },
    ],
    outputs: [
      { side: "right" },
    ],
  },
});
export const ROLE = Object.freeze({
  ANY:    0,
  SOURCE: 1,
  SINK:   2,
});
export const FREQUENCY = 1; // Hertz
export const CLOCK_TIMER = 120 /* seconds */ * 1000; // ms
export const FONT_SIZE = 16;
export const PORT_LABEL_SIZE = 14;
export const GRID_OFFSET = 5;
export const GRID_SIZE = 20;
export const MAX_ZOOM = 2;
export const MIN_ZOOM = 0.5;
export const ZOOM_FACTOR = 1.1;
export const SPATIAL_HASH_CELL_SIZE = 200;
export const SEGMENT_COUNT = 8;

// Stroke weights and thicknesses
export const DEFAULT_STROKE_WEIGHT = 1;
export const WAYPOINT_STROKE_WEIGHT = 2;
export const WIRE_THICKNESS = 5;
export const HOVERED_WIRE_THICKNESS = 7;
export const BUS_THICKNESS = 5;
export const HOVERED_BUS_THICKNESS = 7;
export const GATE_STROKE_WEIGHT = 1.5;
export const PORT_STROKE_WEIGHT = 1.5;
export const DISPLAY_BORDER_STROKE_WEIGHT = 4;
export const TOOLTIP_STROKE_WEIGHT = 1.2;

// Radii and dimensions
export const GATE_CORNER_RADIUS = 8;
export const DISPLAY_CORNER_RADIUS = 8;
export const WAYPOINT_RADIUS = 16;
export const HOVERED_WAYPOINT_RADIUS = 20;
export const BUS_POINT_RADIUS = 16;
export const BUS_BOUNDS_PADDING = 8;
export const DISPLAY_GRID_WIDTH = 6;
export const DISPLAY_GRID_HEIGHT = 8;
export const DISPLAY_THICKNESS_RATIO = 1 / 11;
export const DISPLAY_PADDING_X_RATIO = 0.20;
export const DISPLAY_PADDING_Y_RATIO = 1 / 11;
export const PORT_RADIUS = 11;
export const HOVERED_PORT_RADIUS = 14;

// Seven-segment display layout factors
export const DISPLAY_DP_SIZE_FACTOR = 1;
export const DISPLAY_DP_GAP_FACTOR = 0.125;
export const DISPLAY_BEVEL_FACTOR = 0.5;
export const DISPLAY_LED_GAP_FACTOR = 0.125;

// Pin geometry
export const PIN_THICK_AT_GATE = PORT_RADIUS * 0.5;
export const PIN_THICK_AT_PORT = PORT_RADIUS * 0.16;
export const PIN_THICK_STUB_FRAC = 0.3;
export const PIN_TAPER_FRAC = 0.4;
export const PIN_THIN_STUB_FRAC = 0.3;
export const PIN_TENSION_BASE_FACTOR = 0.15;
export const PIN_TENSION_PORT_FACTOR = 0.85;

// Grid rendering
export const GRID_MIN_SPACING = 15;
export const GRID_DOT_SIZE = 3;

// Tooltip styling
export const TOOLTIP_FONT_SIZE = 12;
export const TOOLTIP_PADDING_X = 12;
export const TOOLTIP_PADDING_Y = 7;
export const TOOLTIP_HEIGHT = 26;
export const TOOLTIP_CORNER_RADIUS = 7;
export const TOOLTIP_ARROW_SIZE = 5;
export const TOOLTIP_GAP = 10;
export const TOOLTIP_SLIDE_OFFSET = 6;
export const TOOLTIP_PORT_CLEARANCE = 2;
export const TOOLTIP_FADE_SPEED = 6;

// Gate label styling
export const LABEL_FONT_SIZE = 16;
export const LABEL_PADDING_X = 6;
export const LABEL_PADDING_Y = 3;
export const LABEL_CORNER_RADIUS = 4;
export const LABEL_BG_ALPHA = 0.15;
export const LABEL_OFFSET_Y = GRID_SIZE * 1.5;

// Click and hover detection threshold
export const PORT_DETECTION_THRESHOLD = 16;
export const WAYPOINT_DETECTION_THRESHOLD = 10;
export const WAYPOINT_INSERTION_THRESHOLD_SQ = 60;
export const WIRE_DETECTION_THRESHOLD = 10;
export const BUS_DETECTION_THRESHOLD = 15;

export const MAX_THRESHOLD = Math.max(
  PORT_DETECTION_THRESHOLD,
  WIRE_DETECTION_THRESHOLD,
  BUS_DETECTION_THRESHOLD,
);


function deepFreeze(obj) {
  if (obj === null || typeof obj !== "object" || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);

  Object.values(obj).forEach(value => {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  });

  return obj;
}