/**
 * In-screen "back" handlers (overlays that are not routes: the snap editor, sheets, pickers). The Android back
 * button / back gesture calls the newest handler first; only when none is open does it navigate.
 */
const stack: (() => void)[] = [];

/** register a handler while an overlay is open; returns the unregister */
export function pushBack(fn: () => void): () => void {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** run the newest handler; true when one handled the back press */
export function handleBack(): boolean {
  const fn = stack.pop();
  if (!fn) return false;
  fn();
  return true;
}
