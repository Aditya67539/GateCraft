import { state } from "../state.js";

function getViewportBounds() {
  const left = -state.camera.x / state.camera.zoom;
  const top  = -state.camera.y / state.camera.zoom;
  
  return {
    left,
    top,
    right:  left + window.innerWidth  / state.camera.zoom,
    bottom: top  + window.innerHeight / state.camera.zoom,
  };
}

export function isOnScreen({ type, candidate }) {
  if (type === "gate") {
    const bounds = candidate.getBounds();
    return rectRectOverlap(bounds, getViewportBounds());
  }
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