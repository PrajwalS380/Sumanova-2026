import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AvatarConfig } from './config';
import { EYE_R, EYE_X, EYE_Y } from './render/faceLayout';

/**
 * Procedural sculpting helpers for the SUMANOVA avatar.
 *
 * The head is a single smooth sphere deformed into a face shape (jaw taper,
 * cheeks, chin, fuller back). Hair, beards and hats are "shells" of that same
 * surface: inside their region they're pushed outward, outside it they sink
 * just under the skin, which gives clean hairlines without boolean cuts.
 */
export interface HeadShape {
  rx: number;
  ry: number;
  rz: number;
  jawN: number;
  jawExp: number;
  cheeks: number;
  chinLow: number;
  topWide: number;
  /** height of the skull above the brow line, × ry (forehead slider, sumanova-us-112); absent = 1 */
  top?: number;
  // bone structure (sumanova-us-111; see faceRelief). Absent on legacy heads = the plain surface.
  /** brow bone over the eyes, 0 … 1 */ browRidge?: number;
  /** cheekbone prominence, 0 … 1 */ cheekbone?: number;
  /** cheekbone height, −1 low … 1 high */ cheekHeight?: number;
  /** temple hollow, 0 full … 1 hollow */ temple?: number;
  /** soft plane / hollow under the cheekbone, 0 … 1 */ underCheek?: number;
  /** jaw-corner definition (gonial angle), 0 … 1 */ jawAngle?: number;
  /** forward chin projection, 0 … 1 */ chinPad?: number;
  /** −1 pointed … 1 broad chin */ chinWidth?: number;
  /** chin cleft, 0 … 1 */ chinCleft?: number;
  /** nasolabial (smile) fold, 0 … 1 */ smileFold?: number;
  /** body femininity the structure was blended for, 0 … 1 (softer, broader lobes) */ fem?: number;
  /** cheek dimples (sumanova-us-114): which side(s) (1 left, 2 right, 3 both), size 0…1, depth 0…1, height −1…1 */
  dimple?: [number, number, number, number];
  /** under-eye volume (sumanova-us-120): kind 1 soft, 2 puffy, 3 bags (+ tear-trough groove); amount 0 … 1 */
  underEye?: [number, number];
}

export function headShape(c: AvatarConfig): HeadShape {
  const f = c.face;
  const base = { oval: [0.35, 0.39, 0.36], round: [0.37, 0.37, 0.37], square: [0.36, 0.38, 0.36], heart: [0.36, 0.385, 0.355], long: [0.335, 0.41, 0.35] }[f.shape];
  return {
    rx: base[0] * f.width,
    ry: base[1] * f.height,
    rz: base[2],
    jawN: { oval: 0.3, round: 0.16, square: 0.14, heart: 0.42, long: 0.28 }[f.shape] * (1.35 - f.jaw * 0.7),
    jawExp: f.shape === 'square' ? 3.2 : f.shape === 'round' ? 2.2 : 1.6,
    cheeks: f.cheeks,
    chinLow: 1 + (f.chin - 0.5) * 0.14,
    topWide: f.shape === 'heart' ? 0.07 : 0,
  };
}

function kxAt(h: HeadShape, uy: number, uz: number) {
  let kx = 1;
  if (uy < 0) kx -= h.jawN * Math.pow(-uy, h.jawExp);
  else kx += h.topWide * uy;
  kx += h.cheeks * 0.07 * Math.exp(-(((uy + 0.22) / 0.22) ** 2)) * Math.max(0, uz);
  return kx;
}

/** Maps a unit-sphere direction onto the deformed head surface (times `mult`). */
/** The face's bone structure (faceRelief) rides on it, so shells (beards, hats) follow it at a constant offset. */
export function deform(h: HeadShape, ux: number, uy: number, uz: number, out: THREE.Vector3, mult = 1) {
  deformA(h, ux, uy, uz, out);
  const r = faceRelief(h, out.x, out.y, out.z);
  return out.multiplyScalar(r === 0 ? mult : mult + r / (out.length() || 1));
}

/**
 * Approximate signed distance to the deformed head surface — the same surface `deform` and
 * `surfaceZ` describe (fixed-point on the direction), so features placed with `surfaceZ`
 * (eyes, mouth, beard) sit exactly on the sculpted skull instead of under it.
 */
/**
 * The head-space unit direction of a point (the `u` that `deform` maps onto the surface under it) —
 * the coordinates hairlines and other scalp regions are defined in. (x/|p| differs from it on the
 * elongated, deformed head: on the forehead by several centimetres.)
 */
export function skullDir(h: HeadShape, x: number, y: number, z: number, iters = 4): [number, number, number] {
  const r = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  let ux = x / r, uy = y / r, uz = z / r;
  for (let i = 0; i < iters; i++) {
    const sx = h.rx * kxAt(h, uy, uz);
    const sy = h.ry * (y < 0 ? h.chinLow : h.top ?? 1);
    const sz = h.rz * (uy < 0 ? 1 - 0.1 * uy * uy : 1) * (uz < 0 ? 1.07 : 1);
    const qx = x / sx, qy = y / sy, qz = z / sz;
    const L = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
    ux = qx / L; uy = qy / L; uz = qz / L;
  }
  return [ux, uy, uz];
}

/** skullDist and skullDir in one pass (out = [dist, ux, uy, uz]) — for hot SDF loops. */
export function skullDistDir(h: HeadShape, x: number, y: number, z: number, out: number[]) {
  const r = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  let ux = x / r, uy = y / r, uz = z / r, L = 1, sx = h.rx, sy = h.ry, sz = h.rz;
  for (let i = 0; i < 4; i++) {
    sx = h.rx * kxAt(h, uy, uz);
    sy = h.ry * (y < 0 ? h.chinLow : h.top ?? 1);
    sz = h.rz * (uy < 0 ? 1 - 0.1 * uy * uy : 1) * (uz < 0 ? 1.07 : 1);
    const qx = x / sx, qy = y / sy, qz = z / sz;
    L = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
    ux = qx / L; uy = qy / L; uz = qz / L;
  }
  out[0] = (L - 1) * Math.sqrt((ux * sx) ** 2 + (uy * sy) ** 2 + (uz * sz) ** 2) - faceRelief(h, ux * sx, uy * sy, uz * sz);
  out[1] = ux; out[2] = uy; out[3] = uz;
  return out;
}

export function skullDist(h: HeadShape, x: number, y: number, z: number) {
  const r = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  let ux = x / r, uy = y / r, uz = z / r, L = 1, sx = h.rx, sy = h.ry, sz = h.rz;
  for (let i = 0; i < 4; i++) {
    sx = h.rx * kxAt(h, uy, uz);
    sy = h.ry * (y < 0 ? h.chinLow : h.top ?? 1);
    sz = h.rz * (uy < 0 ? 1 - 0.1 * uy * uy : 1) * (uz < 0 ? 1.07 : 1);
    const qx = x / sx, qy = y / sy, qz = z / sz;
    L = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
    ux = qx / L; uy = qy / L; uz = qz / L;
  }
  const R = Math.sqrt((ux * sx) ** 2 + (uy * sy) ** 2 + (uz * sz) ** 2);
  return (L - 1) * R - faceRelief(h, ux * sx, uy * sy, uz * sz);
}

/**
 * Front-facing surface depth at head-local (x, y), including the bone structure — the depth where
 * skullDist is 0, so eyes, brows, mouth, blush, glasses and jewellery sit on the sculpted head.
 */
export function surfaceZ(h: HeadShape, x: number, y: number) {
  const z0 = surfaceZ0(h, x, y);
  if (z0 <= 0 || faceRelief(h, x, y, z0) === 0) return z0;
  // a few Newton steps along z on the skull distance (the relief is small and smooth)
  let z = z0, d = 1;
  const e = 1e-4;
  for (let i = 0; i < 3; i++) {
    d = skullDist(h, x, y, z);
    if (Math.abs(d) < 2e-6) return z;
    const g = (skullDist(h, x, y, z + e) - d) / e;
    if (g < 0.15) break;
    z -= d / g;
  }
  d = skullDist(h, x, y, z);
  if (Math.abs(d) < 2e-5) return z;
  // steep (near the silhouette): bracket the front-most crossing along z and bisect
  let lo = z0 - RELIEF_MAX * 4, hi = z0 + RELIEF_MAX * 4;
  if (lo < 0) lo = 0;
  if (skullDist(h, x, y, hi) < 0 || skullDist(h, x, y, lo) > 0) return z0;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (skullDist(h, x, y, mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Front surface depth of the plain analytic head (no bone structure). */
function surfaceZ0(h: HeadShape, x: number, y: number) {
  const uy = y / (h.ry * (y < 0 ? h.chinLow : h.top ?? 1));
  if (Math.abs(uy) >= 1) return 0;
  let uz = 0.8;
  for (let i = 0; i < 3; i++) {
    const ux = x / (h.rx * kxAt(h, uy, uz));
    uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
  }
  return uz * h.rz * (uy < 0 ? 1 - 0.1 * uy * uy : 1);
}

// ------------------------------------------------------------------ bone structure (sumanova-us-111)

/** Largest radial offset the bone structure may add or carve (head-local units). */
export const RELIEF_MAX = 0.014;

/** A soft lobe of the face relief: a gaussian around a point or a segment, in the front (x, y) view or in 3D. */
interface Lobe {
  /** segment a → b (a point when a = b); z only used for 3D lobes */
  ax: number; ay: number; az: number; bx: number; by: number; bz: number;
  /** inverse radii (x, y, z) for points; for segments, 1/σ */
  ix: number; iy: number; iz: number;
  amp: number;
  /** 3D lobe (jaw corners on the side of the head) instead of a front-view one */
  d3: boolean;
  /** front-view lobes fade out toward the side / back: smooth(z0, z1, z) */
  z0: number; z1: number;
  seg: boolean;
  /** squared length of the segment (cached) */
  l2: number;
}
interface Keep { cx: number; cy: number; cz: number; ix: number; iy: number; iz: number; d3: boolean; q0: number; q1: number }
/** `free`: lobes not masked by the keep-out zones (dimples beside the mouth, sumanova-us-114) */
interface Relief { lobes: Lobe[]; free: Lobe[]; keep: Keep[]; zMin: number; yMax: number; yMin: number }

const reliefCache = new WeakMap<HeadShape, Relief | null>();

/** Nominal feature anchors the relief keeps clear of (match render/Face.tsx). */
export function faceAnchors(h: HeadShape) {
  const sx = h.rx / 0.35;
  return { ex: EYE_X * sx, ey: EYE_Y, er: EYE_R, noseY: -0.145, mouthY: -0.205 * (h.ry / 0.39), chinY: -h.ry * h.chinLow, earX: h.rx * 0.97 };
}

function reliefOf(h: HeadShape): Relief | null {
  let r = reliefCache.get(h);
  if (r !== undefined) return r;
  r = buildRelief(h);
  reliefCache.set(h, r);
  return r;
}

function buildRelief(h: HeadShape): Relief | null {
  // heads without bone-structure params (legacy v1 HeadShape) keep the plain analytic surface
  if (h.cheekbone == null && h.browRidge == null && h.jawAngle == null && !h.dimple && !h.underEye) return null;
  const v = (k: number | undefined, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, k ?? 0));
  const brow = v(h.browRidge), cb = v(h.cheekbone), ch = v(h.cheekHeight, -1, 1), tmp = v(h.temple), uc = v(h.underCheek);
  const jaw = v(h.jawAngle), cp = v(h.chinPad), cw = v(h.chinWidth, -1, 1), cleft = v(h.chinCleft), fold = v(h.smileFold), fem = v(h.fem);
  const A = faceAnchors(h);
  const sx = h.rx / 0.35;
  const lobes: Lobe[] = [];
  const front = (ax: number, ay: number, bx: number, by: number, sig: number, amp: number, z0 = 0.04, z1 = 0.16) => {
    if (Math.abs(amp) < 1e-6) return;
    const seg = ax !== bx || ay !== by;
    lobes.push({ ax, ay, az: 0, bx, by, bz: 0, ix: 1 / sig, iy: 1 / sig, iz: 0, amp, d3: false, z0, z1, seg, l2: (bx - ax) ** 2 + (by - ay) ** 2 });
  };
  const blob = (cx: number, cy: number, rx: number, ry: number, amp: number, z0 = 0.04, z1 = 0.16) => {
    if (Math.abs(amp) < 1e-6) return;
    lobes.push({ ax: cx, ay: cy, az: 0, bx: cx, by: cy, bz: 0, ix: 1 / rx, iy: 1 / ry, iz: 0, amp, d3: false, z0, z1, seg: false, l2: 0 });
  };
  const blob3 = (c: [number, number, number], r: number, amp: number) => {
    if (Math.abs(amp) < 1e-6) return;
    lobes.push({ ax: c[0], ay: c[1], az: c[2], bx: c[0], by: c[1], bz: c[2], ix: 1 / r, iy: 1 / r, iz: 1 / r, amp, d3: true, z0: 0, z1: 0, seg: false, l2: 0 });
  };
  // brow ridge: one soft band across the brow bone, over both eyes (broad, so it never reads as a frown)
  const by = A.ey + 1.55 * A.er; // where the brows sit (Face.tsx Brows)
  front(-(A.ex + 0.07 * sx), by - 0.006, A.ex + 0.07 * sx, by - 0.006, 0.034, 0.013 * brow, 0.06, 0.18);
  for (const s of [-1, 1]) {
    // temples: a soft hollow beside the eyes, up under the hairline
    blob(s * (A.ex + 0.13 * sx), A.ey + 0.095, 0.05, 0.06, -0.011 * tmp, -0.12, 0.04);
    // cheekbones: a ridge from under the outer eye back toward the ear (higher on feminine faces)
    const cy = A.ey - 0.1 + 0.03 * ch;
    front(s * A.ex, cy - 0.004, s * (h.rx * 0.82), cy + 0.02, 0.038 * (1 + 0.25 * fem), 0.0125 * cb * (1 - 0.1 * fem), -0.06, 0.06);
    // the apple of the cheek: soft cartoon fullness (smaller where the face is chiselled)
    blob(s * (A.ex + 0.015 * sx), A.ey - 0.13, 0.06, 0.05, 0.0042 * (1 - 0.6 * uc) * (0.6 + 0.4 * fem));
    // under the cheekbone: a soft plane / hollow toward the jaw
    front(s * (A.ex + 0.02 * sx), -0.2, s * (h.rx * 0.8), -0.165, 0.042, -0.0075 * uc, -0.05, 0.08);
    // smile fold: the cheek side of the line from the nose wing to past the mouth corner
    front(s * 0.07 * sx, A.noseY + 0.005, s * 0.16 * sx, A.mouthY - 0.025, 0.022, 0.0035 * fold);
    // jaw corners (gonial angle): a 3D lobe on the side of the head, softer on feminine faces
    const uy = -0.72, az = 1.2 - 0.08 * jaw, rr = Math.sqrt(1 - uy * uy);
    const out = new THREE.Vector3();
    deformA(h, s * rr * Math.sin(az), uy, rr * Math.cos(az), out);
    blob3([out.x, out.y, out.z], 0.055 * (1 + 0.25 * fem), 0.014 * jaw * (1 - 0.25 * fem));
  }
  // chin pad: forward projection (broad … pointed)
  const chy = A.chinY * 0.85;
  blob(0, chy, 0.055 * (1 + 0.4 * cw), 0.042, 0.013 * cp * (1 - 0.15 * Math.min(0, cw)));
  if (cw > 0) for (const s of [-1, 1]) blob(s * 0.06, chy + 0.004, 0.036, 0.034, 0.0045 * cw * (0.4 + 0.6 * cp));
  // chin cleft: a narrow, subtle groove
  blob(0, chy - 0.004, 0.01, 0.026, -0.0025 * cleft);
  const nFixed = lobes.length;
  // cheek dimples (sumanova-us-114): a small round dent on the smile line beside the mouth corner
  if (h.dimple) {
    const [side, size, depth, height] = h.dimple;
    for (const s of [-1, 1]) {
      if (!((s > 0 && side & 1) || (s < 0 && side & 2))) continue;
      const r = 0.011 + 0.011 * size;
      blob(s * 0.15 * sx, A.mouthY + 0.008 + 0.028 * height, r, r * 1.15, -(0.0015 + 0.0025 * depth));
    }
  }

  // under-eyes (sumanova-us-120): a soft fullness right under the lower lid; bags add a gentle tear-trough groove
  if (h.underEye) {
    const [kind, amt] = h.underEye;
    const k = 0.4 + 0.6 * amt;
    for (const s of [-1, 1]) {
      const cx = s * (A.ex + 0.004 * sx), cy = A.ey - A.er * 1.22;
      blob(cx, cy, A.er * 1.05, A.er * 0.34, (kind === 1 ? 0.0022 : kind === 2 ? 0.0042 : 0.0036) * k, 0.02, 0.14);
      if (kind === 3) blob(s * (A.ex - 0.012 * sx), cy - A.er * 0.42, A.er * 0.8, A.er * 0.16, -0.0022 * k, 0.02, 0.14);
    }
  }

  const keep: Keep[] = [];
  // eye openings: eyes, lids and lashes sit on them
  for (const s of [-1, 1]) keep.push({ cx: s * A.ex, cy: A.ey, cz: 0, ix: 1 / (0.08 * sx * (A.er / 0.071)), iy: 1 / (0.052 * (A.er / 0.071)), iz: 0, d3: false, q0: 1, q1: 1.9 });
  // around the mouth (lips, teeth and open-mouth expressions are drawn on the surface)
  keep.push({ cx: 0, cy: A.mouthY - 0.022, cz: 0, ix: 1 / 0.14, iy: 1 / 0.068, iz: 0, d3: false, q0: 1, q1: 1.45 });
  // the nose root and bridge (the sculpted nose grows from the plain surface)
  keep.push({ cx: 0, cy: -0.085, cz: 0, ix: 1 / 0.045, iy: 1 / 0.085, iz: 0, d3: false, q0: 1, q1: 1.4 });
  // the ears' roots (and the earrings on them)
  for (const s of [-1, 1]) keep.push({ cx: s * (A.earX + 0.01), cy: -0.035, cz: -0.024, ix: 1 / 0.075, iy: 1 / 0.075, iz: 1 / 0.075, d3: true, q0: 1, q1: 1.45 });
  if (!lobes.length) return null;
  // dimples are outside the face structure's keep-out masks (they sit beside the mouth, not on the lips)
  const free = lobes.splice(nFixed);
  return { lobes, free, keep, zMin: -0.2 * h.rz, yMax: A.ey + 0.23, yMin: A.chinY * 1.1 - 0.02 };
}

/** The analytic surface point for a unit direction (deform without the relief). */
function deformA(h: HeadShape, ux: number, uy: number, uz: number, out: THREE.Vector3) {
  const kx = kxAt(h, uy, uz);
  let kz = uy < 0 ? 1 - 0.1 * uy * uy : 1;
  if (uz < 0) kz *= 1.07;
  const ky = uy < 0 ? h.chinLow : h.top ?? 1;
  return out.set(ux * h.rx * kx, uy * h.ry * ky, uz * h.rz * kz);
}

const sm01 = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Bone structure: a small, smooth radial offset (head-local units, + outward) of the face surface at a
 * point (x, y, z) of the analytic head surface (z defaults to the front surface under (x, y)).
 * Soft lobes for the brow ridge, temples, cheekbones, cheek apples, under-cheek plane, jaw corners,
 * chin pad, chin cleft and smile folds, faded to 0 over the eye openings, around the mouth, at the
 * nose root and at the ears. |dz| ≤ RELIEF_MAX. deform / skullDist / surfaceZ all include it, so
 * every feature, beard, hat, pair of glasses and hairstyle follows the same surface.
 */
export function faceRelief(h: HeadShape, x: number, y: number, z?: number): number {
  const R = reliefOf(h);
  if (!R) return 0;
  if (y > R.yMax || y < R.yMin) return 0;
  const zz = z ?? surfaceZ0(h, x, y);
  if (zz < R.zMin) return 0;
  let sum = 0;
  const lobeSum = (lobes: Lobe[]) => {
  let sum = 0;
  for (let i = 0; i < lobes.length; i++) {
    const L = lobes[i];
    let q: number;
    if (L.d3) {
      const dx = (x - L.ax) * L.ix, dy = (y - L.ay) * L.iy, dz = (zz - L.az) * L.iz;
      q = dx * dx + dy * dy + dz * dz;
    } else {
      let px = L.ax, py = L.ay;
      if (L.seg) {
        const t = Math.min(1, Math.max(0, ((x - L.ax) * (L.bx - L.ax) + (y - L.ay) * (L.by - L.ay)) / L.l2));
        px += (L.bx - L.ax) * t; py += (L.by - L.ay) * t;
      }
      const dx = (x - px) * L.ix, dy = (y - py) * L.iy;
      q = dx * dx + dy * dy;
      if (q < 9) q -= Math.log(Math.max(1e-6, sm01((zz - L.z0) / (L.z1 - L.z0))));
    }
    if (q < 9) sum += L.amp * Math.exp(-q);
  }
  return sum;
  };
  sum = lobeSum(R.lobes);
  const free = R.free.length ? lobeSum(R.free) : 0;
  if (sum === 0 && free === 0) return 0;
  let m = 1;
  for (let i = 0; i < R.keep.length && m > 0; i++) {
    const K = R.keep[i];
    const dx = (x - K.cx) * K.ix, dy = (y - K.cy) * K.iy, dz = K.d3 ? (zz - K.cz) * K.iz : 0;
    const q = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (q < K.q1) m *= sm01((q - K.q0) / (K.q1 - K.q0));
  }
  // soft limit: the strongest settings never exceed RELIEF_MAX
  return RELIEF_MAX * Math.tanh((sum * m + free) / RELIEF_MAX);
}

/** A sphere sculpted onto the head surface, with a per-direction radial multiplier. */
/** `density`: optional per-vertex values filled by `radial` (one per call), kept through the vertex merge. */
export function shellGeometry(h: HeadShape, radial: (ux: number, uy: number, uz: number, az: number) => number, w = 64, hs = 48, density?: number[]) {
  const g = new THREE.SphereGeometry(1, w, hs);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    deform(h, ux, uy, uz, v, radial(ux, uy, uz, Math.atan2(ux, uz)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  if (density && density.length === p.count) g.setAttribute('density', new THREE.Float32BufferAttribute(density, 1));
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  g.dispose();
  return m;
}

export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Cheap deterministic 3D "noise" for curls and texture. */
export const wobble = (x: number, y: number, z: number, f = 1) => Math.sin(x * 7.1 * f + y * 3.3 * f) * Math.sin(y * 8.7 * f - z * 2.1 * f) * Math.sin(z * 6.3 * f + x * 4.7 * f);

/** Hairline height (in unit-sphere y) as a function of azimuth (0 = front). */
export function hairline(az: number, front: number, back: number, sideLift: number) {
  const a = Math.abs(az) / Math.PI;
  return front * (1 - a ** 1.5) + back * a ** 1.5 + sideLift * Math.sin(Math.PI * a);
}

/** Smooth tube following 2D points laid onto the face surface. */
export function surfaceTube(h: HeadShape, pts: [number, number][], radius: number, lift = 0.004, segments = 24) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, surfaceZ(h, x, y) + lift)));
  return new THREE.TubeGeometry(curve, segments, radius, 8, false);
}

/** A flat 2D shape bent to sit on the face surface. */
export function surfaceShape(h: HeadShape, shape: THREE.Shape | THREE.Shape[], cx: number, cy: number, lift = 0.004) {
  // The triangulated shape has long triangles spanning the whole outline; laid on a curved face
  // their middles would sink under the skin. Split them until every edge is short.
  const g = subdivideFlat(new THREE.ShapeGeometry(shape, 24), 0.008);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, y = p.getY(i) + cy;
    p.setXYZ(i, x, y, surfaceZ(h, x, y) + lift);
  }
  g.computeVertexNormals();
  return g;
}

/** Split the triangles of a flat (z = 0) geometry until no edge is longer than `maxEdge`. */
export function subdivideFlat(src: THREE.BufferGeometry, maxEdge: number) {
  const g = src.index ? src.toNonIndexed() : src;
  let tri = Array.from(g.attributes.position.array as Float32Array);
  const m2 = maxEdge * maxEdge;
  for (let pass = 0; pass < 6; pass++) {
    const out: number[] = [];
    let split = false;
    for (let i = 0; i < tri.length; i += 9) {
      const ax = tri[i], ay = tri[i + 1], bx = tri[i + 3], by = tri[i + 4], cx = tri[i + 6], cy = tri[i + 7];
      const long = Math.max((ax - bx) ** 2 + (ay - by) ** 2, (bx - cx) ** 2 + (by - cy) ** 2, (cx - ax) ** 2 + (cy - ay) ** 2) > m2;
      if (!long) { out.push(ax, ay, 0, bx, by, 0, cx, cy, 0); continue; }
      split = true;
      const abx = (ax + bx) / 2, aby = (ay + by) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, cax = (cx + ax) / 2, cay = (cy + ay) / 2;
      out.push(ax, ay, 0, abx, aby, 0, cax, cay, 0, abx, aby, 0, bx, by, 0, bcx, bcy, 0, cax, cay, 0, bcx, bcy, 0, cx, cy, 0, abx, aby, 0, bcx, bcy, 0, cax, cay, 0);
    }
    tri = out;
    if (!split) break;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  // same UVs a ShapeGeometry has (the raw shape x, y) — e.g. the blush gradient texture
  const uv = new Float32Array((tri.length / 3) * 2);
  for (let i = 0, j = 0; i < tri.length; i += 3, j += 2) { uv[j] = tri[i]; uv[j + 1] = tri[i + 1]; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Lathe from (radius, y) points listed bottom-to-top. */
export function lathe(pts: [number, number][], segs = 40, phiStart = 0, phiLength = Math.PI * 2) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs, phiStart, phiLength);
}

let blushTex: THREE.CanvasTexture | null = null;
/** Soft radial gradient used for blush and glow decals. */
export function softDot() {
  if (blushTex) return blushTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blushTex = new THREE.CanvasTexture(c);
  return blushTex;
}

export function mix(a: string, b: string, t: number) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}
