import { createContext, useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Where the avatars on a stage look (sumanova-us-117). The interactive studio stage follows the pointer /
 * finger on a plane ~0.6 m in front of the face; dragging to rotate (or 3 s without moving) → back to the
 * camera. Non-interactive stages leave `pointer` null (= look at the camera with idle glances).
 */
export interface EyeLook {
  /** smoothed world point the eyes follow, or null = the camera */
  pointer: THREE.Vector3 | null;
}
export const EyeLookCtx = createContext<EyeLook | null>(null);

/** the pointer plane (world z): ~0.6 m in front of the face (the face front is at z ≈ 0.15) */
const PLANE_Z = 0.75;
const IDLE_MS = 3000;

export function EyeLookProvider({ follow, children }: { follow: boolean; children: ReactNode }) {
  const { gl, camera } = useThree();
  const look = useMemo<EyeLook & { goal: THREE.Vector3; last: number; down: boolean; dragged: boolean; seen: boolean }>(
    () => ({ pointer: null, goal: new THREE.Vector3(), last: -1e9, down: false, dragged: false, seen: false }),
    [],
  );
  useEffect(() => {
    if (!follow) return;
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PLANE_Z);
    let start: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      // a drag rotates the avatar: the eyes keep looking at the camera instead of chasing the finger
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) look.dragged = true;
      if (look.dragged) { look.last = -1e9; return; }
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, look.goal)) { look.last = performance.now(); look.seen = true; }
    };
    const onDown = (e: PointerEvent) => { start = { x: e.clientX, y: e.clientY }; look.dragged = false; onMove(e); };
    const onUp = () => { start = null; look.dragged = false; };
    const onLeave = () => { look.last = -1e9; };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [follow, gl, camera, look]);
  useFrame((_, dt) => {
    const active = follow && performance.now() - look.last < IDLE_MS;
    if (!active) { look.pointer = null; return; }
    // smooth pursuit: the followed point glides after the finger (no jitter from touch noise)
    if (!look.pointer) look.pointer = look.goal.clone();
    else look.pointer.lerp(look.goal, 1 - Math.exp(-Math.min(dt, 0.1) / 0.06));
  });
  return <EyeLookCtx.Provider value={look}>{children}</EyeLookCtx.Provider>;
}

// ---------------------------------------------------------------------------- reduce motion

let reduced = false;
let watching = false;
/** Settings → reduce motion or the OS setting (cached, updated by listeners) */
export function reducedMotion(): boolean {
  if (!watching && typeof document !== 'undefined') {
    watching = true;
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    const upd = () => (reduced = !!mq?.matches || document.documentElement.classList.contains('reduce-motion'));
    upd();
    mq?.addEventListener?.('change', upd);
    new MutationObserver(upd).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  return reduced;
}

/** review switches set by the avatar harness (&gaze, &blink, &look) — never by the app */
export const eyeDebug: { gaze?: [number, number]; blink?: boolean; look?: 'pointer' | 'camera' | 'none'; /** slow motion for contact sheets */ timeScale?: number; /** pupil scale (us-118 review) */ pupil?: number } = {};
