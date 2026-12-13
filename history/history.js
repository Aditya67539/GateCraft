const undoStack = [];
const redoStack = [];


export function performCommand(command, { alreadyPerformed = false } = {}) {
  if (alreadyPerformed) {
    undoStack.push(command);
    redoStack.length = 0;
    notifyHistoryChange();
    return;
  }
  const executed = command.do();
  if (executed) {
    undoStack.push(command);
    redoStack.length = 0;
    notifyHistoryChange();
  }
}

export function undo() {
  if (undoStack.length === 0) return;

  const command = undoStack.pop();
  command.undo();
  redoStack.push(command);
  notifyHistoryChange();
}

export function redo() {
  if (redoStack.length === 0) return;

  const command = redoStack.pop();
  const executed = command.do();
  if (executed) {
    undoStack.push(command);
    notifyHistoryChange();
  }
}

export function canUndo() {
  return undoStack.length > 0;
}

export function canRedo() {
  return redoStack.length > 0;
}


const listeners = new Set();

export function onHistoryChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notifyHistoryChange() {
  for (const fn of listeners) fn();
}