import { SPATIAL_HASH_CELL_SIZE } from "../constants.js";
import { buildSegmentEntries } from "./spatialUtils.js";

export class SpatialHash {
  constructor(cellSize = SPATIAL_HASH_CELL_SIZE) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.objectCells = new Map();
  }

  getCellKey(x, y) {
    return `${x},${y}`;
  }

  getCellRange(bounds) {
    return {
      minX: Math.floor(bounds.left   / this.cellSize),
      maxX: Math.floor(bounds.right  / this.cellSize),
      minY: Math.floor(bounds.top    / this.cellSize),
      maxY: Math.floor(bounds.bottom / this.cellSize),
    };
  }

  getCellKeys(bounds) {
    const range = this.getCellRange(bounds);
    const keys = [];
    
    for (let x = range.minX; x <= range.maxX; x++) {
      for (let y = range.minY; y <= range.maxY; y++) {
        keys.push(this.getCellKey(x, y));
      }
    }
    return keys;
  }
  
  insert(object, bounds) {
    if (this.objectCells.has(object)) {
      this.remove(object);
    }

    const keys = this.getCellKeys(bounds);

    for (const key of keys) {
      let cell = this.cells.get(key);
      if (!cell) {
        cell = new Set();
        this.cells.set(key, cell);
      }
      cell.add(object);
    }

    this.objectCells.set(object, keys);
  }

  remove(object) {
    const keys = this.objectCells.get(object);
    if (!keys) return;

    for (const key of keys) {
      let cell = this.cells.get(key);

      cell.delete(object);
      if (cell.size === 0) {
        this.cells.delete(key);
      }
    }
    this.objectCells.delete(object);
  }

  update(object, bounds) {
    this.remove(object);
    this.insert(object, bounds);
  }

  query(bounds) {
    const keys = this.getCellKeys(bounds);
    const results = new Set();

    for (const key of keys) {
      const cell = this.cells.get(key);
      if (!cell) continue;

      for (const object of cell) {
        results.add(object);
      }
    }
    return results;
  }
}


export class ConnectionHash {
  constructor(spatialHash) {
    this.hash = spatialHash;
    this.entriesByOwner = new Map();
  }

  add(owner, nodeMap, busMap, thickness) {
    this.remove(owner);
    const entries = buildSegmentEntries(owner, nodeMap, busMap, thickness);
    for (const e of entries) this.hash.insert(e, e.bounds);
    this.entriesByOwner.set(owner, entries);
  }

  remove(owner) {
    const entries = this.entriesByOwner.get(owner);
    if (!entries) return;
    for (const e of entries) this.hash.remove(e);
    this.entriesByOwner.delete(owner);
  }

  update(owner, nodeMap, busMap, thickness) {
    this.remove(owner);
    this.add(owner, nodeMap, busMap, thickness);
  }

  query(bounds) {
    const owners = new Set();
    for (const e of this.hash.query(bounds)) owners.add(e.owner);
    return owners;
  }

  queryEntries(bounds) {
    return this.hash.query(bounds);
  }
}