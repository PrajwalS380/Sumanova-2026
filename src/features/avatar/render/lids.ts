import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Tune } from '../look/config';
import type { ResolvedLid } from '../look/lid';

/**
 * Eyelids (sumanova-us-120), in the eye's lid frame (eyeball radius er, centre at the origin, +z forward, +y up).
 *  - mobile upper lid: a cap hugging the eyeball (er·1.07) + a THICK rounded margin (≈ 0.07–0.1·er) the lash
 *    line sits on; it rotates with the us-117 values (blink, gaze follow, squint).
 *  - lower lid: cap (er·1.06) + margin.
 *  - the fold above the mobile lid is static and shaped by the lid type (double crease with depth, hooded
 *    overhang, monolid none, deep-set deeper crease, epicanthic inner-corner fold).
 * Every vertex carries `restHead` (its head-local rest position) so lid makeup can stay continuous with the skin.
 */
const v = (t: Partial<Tune> | undefined, k: keyof Tune) => t?.[k] ?? 0;

/** lid margin thickness (tune lidThick) */
export const lidMargin = (er: number, t?: Partial<Tune>) => er * (0.075 + 0.03 * v(t, 'lidThick'));
/** resting openness offset (tune lidOpen; + = more open, small range) */
export const lidOpenOffset = (t?: Partial<Tune>) => -0.12 * v(t, 'lidOpen');

/**
 * The lid angles for a frame — ONE function so the mobile lid's rotation and EyeMat's uLidUpper / uLidLower
 * (contact shadow) can never disagree.
 */
export function lidAngles(base: { open: number; lower: number; closed: boolean }, o: { upper: number; lower: number; blink: number } | null) {
  let up = base.closed ? 1.35 : Math.min(1.35, base.open + (o ? o.upper : 0));
  if (!base.closed && o) up += (1.35 - up) * o.blink;
  return { upper: up, lower: base.lower + (o ? o.lower : 0) };
}

function withRest(g: THREE.BufferGeometry, rest: THREE.Matrix4 | null) {
  const p = g.getAttribute('position');
  const out = new Float32Array(p.count * 3);
  const q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    if (rest) q.applyMatrix4(rest);
    out.set([q.x, q.y, q.z], i * 3);
  }
  g.setAttribute('restHead', new THREE.BufferAttribute(out, 3));
  return g;
}
const strip = (g: THREE.BufferGeometry) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

/** mobile upper lid: cap + rounded margin along the front half of its edge */
export function upperLidGeometry(er: number, margin: number, fuller: boolean, rest: THREE.Matrix4 | null): THREE.BufferGeometry {
  const R = er * (fuller ? 1.085 : 1.07);
  const cap = new THREE.SphereGeometry(R, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const rim = new THREE.TorusGeometry(R + margin * 0.15, margin, 8, 32, Math.PI);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, -margin * 0.25, 0);
  return withRest(mergeGeometries([strip(cap), strip(rim)])!, rest);
}

/** lower lid: cap + margin */
export function lowerLidGeometry(er: number, margin: number, rest: THREE.Matrix4 | null): THREE.BufferGeometry {
  const R = er * 1.06;
  const cap = new THREE.SphereGeometry(R, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const rim = new THREE.TorusGeometry(R, margin * 0.45, 6, 32, Math.PI);
  rim.rotateX(Math.PI / 2);
  return withRest(mergeGeometries([strip(cap), strip(rim)])!, rest);
}

export interface FoldSpec {
  /** skin overhang (hood / ledge / epicanthic fold): rotation x of the band, its angular height, radius */
  skin: { rotX: number; height: number; radius: number; phiStart: number; phiLen: number; y: number } | null;
  /** inner-corner fold (epicanthic) */
  inner: { rotZ: number; radius: number } | null;
  /** the crease groove: rotation x, radius, opacity (0 = none) */
  crease: { rotX: number; radius: number; opacity: number; width: number } | null;
}

/** the fold above the mobile lid for a lid type (open = the lid's resting rotation) */
export function foldSpec(type: ResolvedLid, er: number, open: number, t?: Partial<Tune>): FoldSpec {
  const crease = v(t, 'lidCrease'), hood = v(t, 'lidHood');
  const groove = (dy: number, depth: number) => ({ rotX: open - 0.45 - 0.18 * crease - dy, radius: er * (1.16 + 0.02 * crease), opacity: depth, width: 0.0028 + 0.0012 * depth });
  switch (type) {
    case 'double':
      // a real crease: a small skin ledge with a shadowed groove under it; the mobile lid tucks under when open
      return { skin: { rotX: open - 0.5 - 0.18 * crease, height: Math.PI * (0.16 + 0.1 * Math.max(0, hood)), radius: er * 1.12, phiStart: Math.PI * 0.1, phiLen: Math.PI * 0.8, y: er * 0.07 }, inner: null, crease: groove(0, 0.6) };
    case 'hooded':
      return { skin: { rotX: open - 0.55 + 0.2 * hood, height: Math.PI * (0.42 + 0.1 * hood), radius: er * 1.13, phiStart: Math.PI * 0.08, phiLen: Math.PI * 0.84, y: er * 0.06 }, inner: null, crease: groove(-0.05, 0.45) };
    case 'deepset':
      return { skin: { rotX: open - 0.62 - 0.1 * crease, height: Math.PI * 0.3, radius: er * 1.14, phiStart: Math.PI * 0.08, phiLen: Math.PI * 0.84, y: er * 0.1 }, inner: null, crease: groove(0.12, 0.75) };
    case 'monolid':
      return { skin: null, inner: null, crease: null };
    case 'epicanthic':
      // a smooth monolid-like lid with a skin fold over the inner corner (the inner lid line sweeps down)
      return { skin: null, inner: { rotZ: 0.35 + 0.15 * hood, radius: er * 1.13 }, crease: null };
  }
}

/** the crease line in the eye frame (us-115 eyeshadow crease / cut-crease placement); empty for monolids */
export function lidCreaseCurve(type: ResolvedLid, er: number, open: number, t?: Partial<Tune>, n = 12): THREE.Vector3[] {
  const f = foldSpec(type, er, open, t);
  if (!f.crease) return [];
  const pts: THREE.Vector3[] = [];
  const rot = new THREE.Matrix4().makeRotationX(Math.PI / 2 + f.crease.rotX - Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / (n - 1);
    // the groove is a torus arc of radius `radius` in the eye's xz plane, tipped up by rotX
    const p = new THREE.Vector3(Math.cos(a) * f.crease.radius, 0, Math.sin(a) * f.crease.radius).applyMatrix4(rot);
    p.y += er * 0.12;
    pts.push(p);
  }
  return pts;
}

/** static fold geometry (skin parts only; the groove is a separate thin line) */
export function foldSkinGeometry(f: FoldSpec, s: number, rest: THREE.Matrix4 | null): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  if (f.skin) {
    const g = new THREE.SphereGeometry(f.skin.radius, 32, 10, f.skin.phiStart, f.skin.phiLen, 0, f.skin.height);
    g.rotateX(f.skin.rotX);
    g.translate(0, f.skin.y, 0);
    parts.push(strip(g));
  }
  if (f.inner) {
    // a soft skin flap over the inner corner, sweeping down toward the lower lid
    // three.js sphere: phi 0 = −x, π/2 = +z (front), π = +x; the inner corner is at −x for s = +1, +x for s = −1
    const g = new THREE.SphereGeometry(f.inner.radius, 12, 8, s > 0 ? Math.PI * 0.07 : Math.PI * 0.79, Math.PI * 0.14, Math.PI * 0.36, Math.PI * 0.26);
    g.rotateZ(s * f.inner.rotZ);
    parts.push(strip(g));
  }
  if (!parts.length) return null;
  return withRest(mergeGeometries(parts)!, rest);
}
