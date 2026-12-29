import { Wire } from "./wire.js";
import { evaluateAll } from "./evaluate.js";
import { GATE_CATEGORIES, PRIMITIVE_GATE_DEFS, SEGMENT_COUNT, SIGNAL } from "../constants.js";


const { LOW, HIGH, X, Z, E } = SIGNAL;

/**
 * Base class for generating unique gate IDs. 
 */
class Logic {
  static nextId = 1;
}

export class Source {
  constructor(type, initialValue = LOW, isPin = false) {
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = type;
    this.inputCount  = PRIMITIVE_GATE_DEFS[this.type].inputs.length;
    this.outputCount = PRIMITIVE_GATE_DEFS[this.type].outputs.length;
    this.output = initialValue;
    this.isSource = true;
    this.isPin = isPin;
  }

  evaluate() {
    return { ok: true, output: this.output };
  }
}

export class Input extends Source {
  constructor() {
    super("input", LOW, true);
  }

  setValue(newValue) {
    this.output = newValue;
  }
}

export class Clock extends Source {
  constructor() {
    super("clock");
    this.intervalId = null;
  }

  setValue(newValue) {
    this.output = newValue;
  }

  tick() {
    const signal = this.output === LOW ? HIGH : LOW;
    this.setValue(signal);
  }
}

class ConnectableGate {
  connect(from, toInputIndex, fromOutputIndex = null) {
    if (toInputIndex === null) {
      return { ok: false, error: "Invalid input index!" };
    } else if (this.inputs[toInputIndex] !== undefined) {
      return { ok: false, error: "Wire is already connected!" };
    }
    const wire = new Wire(from, this, toInputIndex, fromOutputIndex);
    this.inputs[toInputIndex] = wire;
    return { ok: true, wire };
  }

  hasNoInputsConnected() {
    return this.inputs.length > 0 && this.inputs.every(n => n === undefined);
  }

  canConnect(toInputIndex) {
    if (toInputIndex === null) return false;
    if (this.inputs[toInputIndex] !== undefined) return false;
    return true;
  }
}

export class TriStateBuffer extends ConnectableGate {
  constructor() {
    super();
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = "Tri-state Buffer";
    this.inputCount = PRIMITIVE_GATE_DEFS[this.type].inputs.length;
    this.outputCount = PRIMITIVE_GATE_DEFS[this.type].outputs.length;
    this.inputs = new Array(this.inputCount).fill(undefined);
    this.output = X;
    this.tempOutput = X;
  }

  evaluate() {
    const resolvedInputs = resolveInputs(this.inputs);
    this.tempOutput = triStateBufferPair(resolvedInputs[0], resolvedInputs[1]);
    return { ok: true, output: this.tempOutput };
  }
}

export class Output extends ConnectableGate {
  constructor() {
    super();
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = "output";
    this.inputCount = PRIMITIVE_GATE_DEFS[this.type].inputs.length;
    this.outputCount = PRIMITIVE_GATE_DEFS[this.type].outputs.length;
    this.inputs = new Array(this.inputCount).fill(undefined);
    this.output = X;
    this.tempOutput = X;
  }

  evaluate() {
    this.tempOutput = this.inputs[0]?.signal ?? X;
    return { ok: true, output: this.tempOutput };
  }
}

export class Gate extends ConnectableGate {
  constructor(type) {
    super();
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = type.toLowerCase();
    this.inputCount = PRIMITIVE_GATE_DEFS[this.type].inputs.length;
    this.outputCount = PRIMITIVE_GATE_DEFS[this.type].outputs.length;
    this.inputs = new Array(this.inputCount).fill(undefined);
    this.output = X;
    this.tempOutput = X;
  }

  evaluate() {
    const resolvedInputs = resolveInputs(this.inputs);
    switch (this.type) {
      case "and":
        this.tempOutput = HIGH;
        resolvedInputs.forEach(input => {
          this.tempOutput = andPair(this.tempOutput, input);
        });
        break;
      case "or":
        this.tempOutput = LOW;
        resolvedInputs.forEach(input => {
          this.tempOutput = orPair(this.tempOutput, input);
        });
        break;
      case "not":
        if (resolvedInputs.length > 1) {
          return { ok: false, error: "NOT operator does not support multiple inputs!" };
        }
        this.tempOutput = not(resolvedInputs[0]);
        break;
      case "nand":
        this.tempOutput = HIGH;
        resolvedInputs.forEach(input => {
          this.tempOutput = andPair(this.tempOutput, input);
        });
        this.tempOutput = not(this.tempOutput);
        break;
      case "nor":
        this.tempOutput = LOW;
        resolvedInputs.forEach(input => {
          this.tempOutput = orPair(this.tempOutput, input);
        });
        this.tempOutput = not(this.tempOutput);
        break;
      case "xor":
        this.tempOutput = LOW;
        resolvedInputs.forEach(input => {
          this.tempOutput = xorPair(this.tempOutput, input);
        });
        break;
      case "xnor":
        this.tempOutput = LOW;
        resolvedInputs.forEach(input => {
          this.tempOutput = xorPair(this.tempOutput, input);
        });
        this.tempOutput = not(this.tempOutput);
        break;
      default:
        return { ok: false, error: "Invalid operation" };
    }
    return { ok: true, output: this.tempOutput };
  }
}


export class CompositeGate extends ConnectableGate {
  constructor(type, inputs, circuitData) {
    super();
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.COMPOSITE;
    this.type = type;
    this.inputs = inputs;
    this.circuitData = circuitData;
    this.inputOrder = circuitData.inputOrder;
    this.outputOrder = circuitData.outputOrder;
    this.output = new Array(this.outputOrder.length).fill(X);
    this.tempOutput = new Array(this.outputOrder.length).fill(X);
  }

  parseCircuitData() {
    const gates = this.circuitData.builder.gates;

    this.internalInputs = this.circuitData.inputOrder.map(id => gates.get(id));
    this.internalOutputs = this.circuitData.outputOrder.map(id => gates.get(id));

    this.inputCount = this.internalInputs.length;
    this.outputCount = this.internalOutputs.length;

    for (const wire of this.circuitData.builder.wires) {
      wire.signal = X;
    }

    for (const input of this.internalInputs) {
      input.output = X;
    }

    // Recursively collect all embedded seven-segment displays
    this.embeddedDisplays = collectDisplays(gates, this.circuitData.positionMap);
  }

  evaluate() {
    const resolvedInputs = resolveInputs(this.inputs);

    for (let i = 0; i < this.internalInputs.length; i++) {
      this.internalInputs[i].setValue(resolvedInputs[i]);
    }

    if (this.circuitData.builder.dirty) {
      this.circuitData.builder.buildFanout();
    }

    evaluateAll(this.circuitData.builder, true);

    for (let i = 0; i < this.internalOutputs.length; i++) {
      this.tempOutput[i] = this.internalOutputs[i].output;
    }

    return { ok: true, output: this.tempOutput };
  }
}

class SegmentDisplay extends ConnectableGate {
  constructor(type, hasDecimalPoint) {
    super();
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = type;
    this.hasDecimalPoint = hasDecimalPoint;
    this.inputCount  = PRIMITIVE_GATE_DEFS[this.type].inputs.length;
    this.outputCount = PRIMITIVE_GATE_DEFS[this.type].outputs.length;
    this.inputs = new Array(this.inputCount).fill(undefined);
    this.output = X;
    this.tempOutput = X;
    this.segments = new Array(SEGMENT_COUNT).fill(X);
  }
}


// bit 0 = segment a, bit 6 = segment g
const HEX_FONT = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07,
                  0x7f, 0x6f, 0x77, 0x7c, 0x39, 0x5e, 0x79, 0x71];


export function updateSevenSegDisplaySegments(display) {
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    display.segments[i] = display.inputs[i]?.signal ?? X;
  }
}

export function getHexValue(display) {
  let value = 0;
  let hasUnknown = false;
  for (let i = 0; i < display.inputCount; i++) {
    const signal = display.inputs[i]?.signal ?? X;

    if (signal === E) {
      return { error: true };
    }
    if (signal !== LOW && signal !== HIGH) {
      hasUnknown = true;
    }

    if (signal === HIGH) value |= 1 << i;
  }
  return hasUnknown ? null : value;
}

export function updateHexDisplaySegments(display, value) {
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    display.segments[i] = (HEX_FONT[value] >> i) & 1 ? HIGH : LOW;
  }
}

export class SevenSegmentDisplay extends SegmentDisplay {
  constructor() {
    super("seven-seg", true);
  }

  evaluate() {
    updateSevenSegDisplaySegments(this);
    return { ok: true, output: this.tempOutput };
  }
}

export class HexDisplay extends SegmentDisplay {
  constructor() {
    super("hex-display", false);
  }

  evaluate() {
    const value = getHexValue(this);

    if (value === null) this.segments.fill(X);
    else if (value?.error) this.segments.fill(E);
    else updateHexDisplaySegments(this, value);

    return { ok: true, output: this.tempOutput };
  }
}

export class Bus {
  constructor() {
    this.id = Logic.nextId++;
    this.category = GATE_CATEGORIES.PRIMITIVE;
    this.type = "bus";
    this.inputCount = 0;
    this.inputs = [];
    this.output = Z;
    this.tempOutput = Z;
  }

  connect(fromGate, fromOutputIndex = null) {
    if (!this.canConnect(fromGate, fromOutputIndex)) {
      return { ok: false, error: "Connection already exists!" };
    }
    const wire = new Wire(fromGate, this, this.inputCount++, fromOutputIndex);
    this.inputs.push(wire);
    return { ok: true, wire };
  }

  hasNoInputsConnected() {
    return this.inputs.length === 0;
  }

  canConnect(fromGate, fromOutputIndex = null) {
    return !(this.inputs.find(n => n.from.id === fromGate.id && n.fromOutputIndex === fromOutputIndex));
  }

  evaluate() {
    const resolvedInputs = resolveInputs(this.inputs);
    this.tempOutput = Z;
    for (const input of resolvedInputs) {
      this.tempOutput = busPair(this.tempOutput, input);
    }
    return { ok: true, output: this.tempOutput };
  }
}


/**
 * Creates a basic gate instance based on the given type.
 * 
 * @param {string} type - The type of gate ("input", "output", "clock" or logic gate type)
 * @returns {Input|Output|Clock|Gate} The instantiated gate object
 */
export function createPrimitiveGate(type) {
  return type === "input"
    ? new Input()
    : type === "power"
    ? new Source("power", HIGH)
    : type === "ground"
    ? new Source("ground")
    : type === "output"
    ? new Output()
    : type === "clock"
    ? new Clock()
    : type === "seven-seg"
    ? new SevenSegmentDisplay()
    : type === "hex-display"
    ? new HexDisplay()
    : type === "Tri-state Buffer"
    ? new TriStateBuffer()
    : type === "bus"
    ? new Bus()
    : new Gate(type);
}

/**
 * Creates a composite gate from saved circuit data. 
 * 
 * @param {string} type - The type of the composite gate
 * @param {Object} circuitData - The circuit data used to construct the composite gate
 * @returns {CompositeGate} The instantiated composite gate object 
 */
export function createCompositeGate(type, circuitData) {
  const inputCount = circuitData.inputOrder.length;
  const inputs = new Array(inputCount).fill(undefined);
  const gate = new CompositeGate(type, inputs, circuitData);
  gate.parseCircuitData();
  return gate;
}

/**
 * Recursively collects all seven-segment display gates from a gate map,
 * including those nested inside composite gates. Returns them sorted
 * by x-coordinate (left-to-right).
 *
 * @param {Map<number, Object>} gates - The gate map to search
 * @param {Object|null} positionMap - Map of gate ID → { x, y } render positions
 * @returns {Array<Object>} Sorted array of display gate references
 */
function collectDisplays(gates, positionMap) {
  const displays = [];

  for (const [id, gate] of gates) {
    if (
      gate.category === GATE_CATEGORIES.PRIMITIVE &&
      (
        gate.type === "seven-seg" ||
        gate.type === "hex-display"
      )
    ) {
      const pos = positionMap ? positionMap[id] : null;
      const sortX = pos ? pos.x : 0;
      displays.push({ gate, sortX });
    } else if (
      gate.category === GATE_CATEGORIES.COMPOSITE &&
      gate.embeddedDisplays &&
      gate.embeddedDisplays.length > 0
    ) {
      // For nested composites that contain displays, use the composite gate's
      // own x position as the sort key for all its displays
      const pos = positionMap ? positionMap[id] : null;
      const outerX = pos ? pos.x : 0;
      for (const nested of gate.embeddedDisplays) {
        displays.push({ gate: nested.gate, sortX: outerX });
      }
    }
  }

  // Sort left-to-right by x position
  displays.sort((a, b) => a.sortX - b.sortX);
  return displays;
}

function resolveInputs(inputs) {
  return inputs.map(input => {
    return input instanceof Wire ? input.signal : X;
  });
}


/*  Truth tables for 5-value logic: LOW=0, HIGH=1, X=2, Z=3, E=4
 *  Z (high-impedance) behaves like X when driving a gate input.
 *  E (error) propagates unless a dominating value forces the result.
 */
//                    LOW   HIGH   X     Z     E
const NOTTABLE = [    HIGH, LOW,   X,    X,    E   ];

const ANDTABLE = [
  //                  LOW   HIGH   X     Z     E
  /* LOW  */ [        LOW,  LOW,   LOW,  LOW,  LOW  ],
  /* HIGH */ [        LOW,  HIGH,  X,    X,    E    ],
  /* X    */ [        LOW,  X,     X,    X,    E    ],
  /* Z    */ [        LOW,  X,     X,    X,    E    ],
  /* E    */ [        LOW,  E,     E,    E,    E    ],
];

const ORTABLE = [
  //                  LOW   HIGH   X     Z     E
  /* LOW  */ [        LOW,  HIGH,  X,    X,    E    ],
  /* HIGH */ [        HIGH, HIGH,  HIGH, HIGH, HIGH ],
  /* X    */ [        X,    HIGH,  X,    X,    E    ],
  /* Z    */ [        X,    HIGH,  X,    X,    E    ],
  /* E    */ [        E,    HIGH,  E,    E,    E    ],
];

const TRISTATEBUFFER = [
  //                     LOW  HIGH   X    Z    E
  /* enable = LOW  */ [  Z,   Z,     Z,   Z,   Z ],
  /* enable = HIGH */ [  LOW, HIGH,  X,   X,   E ],
  /* enable = X    */ [  X,   X,     X,   X,   X ],
  /* enable = Z    */ [  X,   X,     X,   X,   X ],
  /* enable = E    */ [  E,   E,     E,   E,   E ],
];

const BUSTABLE = [
  //                     LOW   HIGH   X   Z     E
  /* LOW  */ [           LOW,  E,     X,  LOW,  E ],
  /* HIGH */ [           E,    HIGH,  X,  HIGH, E ],
  /* X    */ [           X,    X,     X,  X,    E ],
  /* Z    */ [           LOW,  HIGH,  X,  Z,    E ],
  /* E    */ [           E,    E,     E,  E,    E ],
]

const not = (a) => NOTTABLE[a];
const andPair = (a, b) => ANDTABLE[a][b];
const orPair = (a, b) => ORTABLE[a][b];
const xorPair = (a, b) => orPair(andPair(a, not(b)), andPair(not(a), b));
const triStateBufferPair = (enable, data) => TRISTATEBUFFER[enable][data];
const busPair = (a, b) => BUSTABLE[a][b];