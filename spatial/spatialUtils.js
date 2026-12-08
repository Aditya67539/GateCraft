import { MAX_THRESHOLD } from "../constants.js";
import { busMap, nodeMap } from "../input/mouseHandlers.js";
import { state } from "../state.js";

export function getViewportBounds() {
  const left = -state.camera.x / state.camera.zoom;
  const top  = -state.camera.y / state.camera.zoom;
  
  return {
    left,
    top,
    right:  left + window.innerWidth  / state.camera.zoom,
    bottom: top  + window.innerHeight / state.camera.zoom,
  };
}

export function getCursorBounds(x, y) {
  const r = MAX_THRESHOLD / 2;
  return {
    left:   x - r,
    right:  x + r,
    top:    y - r,
    bottom: y + r,
  }
}

export function isOnScreen({ type, candidate }) {
  const viewPortBounds = getViewportBounds();
  if (type === "gate") {
    const bounds = candidate.getBounds();
    return rectRectOverlap(bounds, viewPortBounds);
  }
  
  if (type === "wire" || type === "bus") {
    const { start, waypoints, end } = candidate.getPoints(nodeMap, busMap);
    const points = [ start, ...waypoints, end ];
    
    for (let i = 0; i < points.length - 1; i++) {
      if (lineRectOverlap({ A: points[i], B: points[i + 1]}, viewPortBounds)) return true;
    }
  }

  return false;
}

export function wouldGateOverlap(candidate, renderNodes, busNodes, excludeId = null) {
  let boundsA = candidate.getBounds();

  for (let node of renderNodes) {
    if (node.gate.id === excludeId) continue;
    let boundsB = node.getBounds();
    if (rectRectOverlap(boundsA, boundsB)) return true;
  }
  
  for (let busNode of busNodes) {
    if (busNode.bus.id === excludeId) continue;
    if (rectRectOverlap(boundsA, busNode.getStartPointBounds())) return true;
    if (rectRectOverlap(boundsA, busNode.getEndPointBounds()))   return true;
  }

  return false;
}

export function wouldBusOverlap(ghostBus, renderNodes, busNodes) {
  const pointBounds = ghostBus.startPointPlaced
    ? ghostBus.getEndPointBounds()
    : ghostBus.getStartPointBounds();

  for (let node of renderNodes) {
    if (rectRectOverlap(pointBounds, node.getBounds())) return true;
  }

  for (let busNode of busNodes) {
    if (rectRectOverlap(pointBounds, busNode.getStartPointBounds())) return true;
    if (rectRectOverlap(pointBounds, busNode.getEndPointBounds()))   return true;
  }

  // If placing the end point, also check against the bus's own start point
  if (ghostBus.startPointPlaced) {
    if (rectRectOverlap(pointBounds, ghostBus.getStartPointBounds())) return true;
  }

  return false;
}

function rectRectOverlap(rectA, rectB) {
  return !(
    rectA.right  < rectB.left   ||
    rectA.left   > rectB.right  ||
    rectA.bottom < rectB.top    ||
    rectA.top    > rectB.bottom
  );
}

function lineRectOverlap(line, rect) {
  return (
    pointInRect(line.A.x, line.A.y, rect) ||
    pointInRect(line.B.x, line.B.y, rect) ||
    lineRectIntersect(line, rect)
  );
}

function pointInRect(x, y, rect) {
  return (
    x >= rect.left   &&
    x <= rect.right  &&
    y >= rect.top    &&
    y <= rect.bottom
  );
}

function lineLineIntersect({ A, B }, { C, D }) {
  const { x: x1, y: y1 } = A;
  const { x: x2, y: y2 } = B;
  const { x: x3, y: y3 } = C;
  const { x: x4, y: y4 } = D;

  const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (denominator === 0) return false;

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;

  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function lineRectIntersect({ A, B }, { left, right, top, bottom }) {
  const TL = { x: left,  y: top };
  const TR = { x: right, y: top };
  const BR = { x: right, y: bottom };
  const BL = { x: left,  y: bottom };

  return (
    lineLineIntersect({ A, B }, { C: TL, D: TR }) ||
    lineLineIntersect({ A, B }, { C: TR, D: BR }) ||
    lineLineIntersect({ A, B }, { C: BR, D: BL }) ||
    lineLineIntersect({ A, B }, { C: BL, D: TL })
  );
}

export function getAABB(start, end, thickness = 0) {
  const padding = thickness / 2;
  return {
    left:   Math.min(start.x, end.x) - padding,
    right:  Math.max(start.x, end.x) + padding,
    top:    Math.min(start.y, end.y) - padding,
    bottom: Math.max(start.y, end.y) + padding,
  };
}

export function buildSegmentEntries(owner, nodeMap, busMap, thickness = 0) {
  const segments = owner.getSegments(nodeMap, busMap);
  const segmentEntries = [];

  for (const segment of segments) {
    segmentEntries.push({
      owner,
      segment,
      bounds: getAABB(segment.start, segment.end, thickness),
    });
  }
  return segmentEntries;
}