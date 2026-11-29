import { TABS } from './nav';

/**
 * Swipe between the main tabs like the familiar camera-first layout: finger moving right shows the tab on the
 * LEFT (camera → chat → map), moving left shows the tab on the RIGHT (camera → stories → spotlight).
 * Returns the path to go to, or null. Pure so it can be tested.
 */
export function swipeTarget(pathname: string, dx: number, dy: number, ms: number): string | null {
  if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6 || ms > 700) return null;
  const i = TABS.findIndex((t) => t.to === pathname);
  if (i < 0) return null;
  const j = dx > 0 ? i - 1 : i + 1;
  return j >= 0 && j < TABS.length ? TABS[j].to : null;
}

/** true when the gesture started on something that pans / swipes by itself (sliders, carousels, maps, inputs) */
export function blocksSwipe(target: EventTarget | null, startX: number, width: number): boolean {
  let el = target instanceof Element ? target : null;
  // a swipe from the very edge always switches tabs, even over a map or carousel
  if (startX < 24 || startX > width - 24) return !!el?.closest('[data-no-swipe]');
  while (el && el !== document.body) {
    if (el.matches('input, textarea, select, [contenteditable="true"], [data-no-swipe], .leaflet-container, .maplibregl-map')) return true;
    const s = getComputedStyle(el);
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
    el = el.parentElement;
  }
  return false;
}
