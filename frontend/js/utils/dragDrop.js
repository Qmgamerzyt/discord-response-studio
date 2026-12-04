export function moveArrayItem(arr, fromIndex, toIndex) {
  if (!Array.isArray(arr)) return arr;
  if (fromIndex < 0 || fromIndex >= arr.length) return arr;
  if (toIndex < 0 || toIndex >= arr.length || fromIndex === toIndex) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

let _dragPayload = null;
export function setDragPayload(payload) { _dragPayload = payload; }
export function getDragPayload() { return _dragPayload; }
export function clearDragPayload() { _dragPayload = null; }
