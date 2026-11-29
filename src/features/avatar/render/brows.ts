import * as THREE from 'three';
import { smooth, surfaceZ, type HeadShape } from '../sculpt';
import type { BrowP } from '../look/face';
import type { Tune } from '../look/config';
import { DEFAULT_BROW_STYLE, type BrowGroom, type BrowMove, type BrowStyle } from '../look/brow';

/**
 * Real-hair brows (sumanova-us-119).
 *  - `browCurve()` is the ONE brow path (inner → tail): Brows, brow piercings and any brow makeup use it.
 *  - `buildBrowGeometry()` grows 60–140 flat tapered hair ribbons per brow along it (head: short, upright,
 *    sparse; body: dense, along the arch; tail: fine and flat), over a soft feathered fill — ONE mesh per face,
 *    with per-vertex `browT` (0 inner … 1 tail), `bSide` (−1 right / +1 left) and surface slopes for motion.
 *  - Motion (raise / inner / squeeze per side) runs in the vertex shader (`createBrowMat`): expressions never
 *    rebuild the geometry.
 */

export const BROW_N = 9;
export interface BrowCurve {
  /** centre line, inner → tail (head space) */
  pts: THREE.Vector3[];
  /** half-width of the brow at t (0 inner … 1 tail) */
  width: (t: number) => number;
  xi: number;
  xo: number;
}
export interface BrowFrame { ex: number; ey: number; er: number }

const v = (t: Partial<Tune> | undefined, k: keyof Tune) => t?.[k] ?? 0;
/** the eye-top clearance and the forehead ceiling the brow keeps (guard rails) */
export const BROW_LID_GAP = 0.006;
export const browFloor = (f: BrowFrame) => f.ey + f.er * 1.05 + BROW_LID_GAP;
export const browCeiling = (f: BrowFrame) => f.ey + f.er * 1.55 + 0.085;

/** BrowP adjusted by the brow tune keys (0 = the variant exactly) */
export function tunedBrow(p: BrowP, t: Partial<Tune> | undefined): BrowP {
  return {
    ...p,
    thick: p.thick * (1 + 0.45 * v(t, 'browThick')),
    arch: Math.max(0, p.arch * (1 + 0.8 * v(t, 'browArch')) + 0.008 * v(t, 'browArch')),
    archPos: Math.min(0.85, Math.max(0.3, p.archPos + 0.15 * v(t, 'browArchPos'))),
    len: p.len * (1 + 0.18 * v(t, 'browLength')),
    tail: p.tail + 0.012 * v(t, 'browTail'),
    inner: p.inner * (1 + 0.4 * v(t, 'browInner')),
  };
}

/** the brow path for one side (s = −1 the avatar's right, +1 its left) */
export function browCurve(h: HeadShape, p0: BrowP, f: BrowFrame, s: number, tune?: Partial<Tune>): BrowCurve {
  const p = tunedBrow(p0, tune);
  const { ex, ey, er } = f;
  let by = ey + er * 1.55 + 0.03 * v(tune, 'browHeight');
  const gap = v(tune, 'browGap');
  const inner0 = ex - er * 0.95;
  // −1 brings the heads together into a soft unibrow; + spreads them apart
  const xin = gap < 0 ? inner0 + (0.006 - inner0) * -gap : inner0 + 0.025 * gap;
  const xi = s * xin, xo = s * (ex + er * 1.15 * p.len);
  const angle = v(tune, 'browAngle');
  const thick = 0.012 * p.thick;
  const width = (t: number) => thick * (p.inner * (1 - t) + 0.45 * t) * (t < 0.06 ? 0.75 : 1) * (t > 0.9 ? 1 - (t - 0.9) * 4 : 1) * 0.82;
  const yAt = (t: number) => {
    const archK = Math.exp(-(((t - p.archPos) / 0.32) ** 2));
    return by + p.arch * archK - p.tail * smooth(p.archPos, 1, t) + 0.02 * angle * (t - 0.5);
  };
  // guard rails: never down onto the upper lid (checked over the eye, t ≤ 0.7 — the tail may drop beside it),
  // never up into the hairline; zero tune never needs them
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < BROW_N; i++) {
    const t = i / (BROW_N - 1);
    if (t <= 0.7) lo = Math.min(lo, yAt(t) - width(t));
    hi = Math.max(hi, yAt(t) + width(t));
  }
  if (lo < browFloor(f)) by += browFloor(f) - lo;
  else if (hi > browCeiling(f)) by -= Math.min(hi - browCeiling(f), lo - browFloor(f));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < BROW_N; i++) {
    const t = i / (BROW_N - 1);
    const x = xi + (xo - xi) * t;
    const y = yAt(t);
    pts.push(new THREE.Vector3(x, y, surfaceZ(h, x, y) + 0.006));
  }
  return { pts, width, xi, xo };
}

/** the brow height at head-space x on one side (brow piercings follow custom shapes) */
export function browYAt(c: BrowCurve, x: number): number {
  const t = Math.min(1, Math.max(0, (x - c.xi) / (c.xo - c.xi || 1)));
  const f = t * (BROW_N - 1), i = Math.min(BROW_N - 2, Math.floor(f));
  return c.pts[i].y + (c.pts[i + 1].y - c.pts[i].y) * (f - i);
}

/** strand count for one brow (≤ 140; ≤ 280 per face) */
export function strandCount(p: BrowP, groom: BrowGroom): number {
  const n = Math.round((64 + 44 * p.thick) * p.len * (groom === 'bushy' ? 1.3 : groom === 'sleek' ? 0.85 : 1) + p.feather * 14);
  return Math.max(60, Math.min(140, n));
}
const inSlit = (p: BrowP, t: number) => p.slits > 0 && ((p.slits === 1 && t > 0.6 && t < 0.74) || (p.slits === 2 && ((t > 0.49 && t < 0.61) || (t > 0.71 && t < 0.83))));

interface GroomSpec { up: number; upHead: number; spread: number; len: number; stray: number; edge: number }
const GROOM: Record<BrowGroom, GroomSpec> = {
  natural: { up: 0.24, upHead: 0.95, spread: 0.22, len: 1, stray: 0, edge: 1 },
  brushed: { up: 0.85, upHead: 1.25, spread: 0.18, len: 1.25, stray: 0, edge: 1.25 },
  feathered: { up: 0.55, upHead: 1.1, spread: 0.4, len: 1.15, stray: 0.04, edge: 1.15 },
  sleek: { up: 0.08, upHead: 0.5, spread: 0.08, len: 0.9, stray: 0, edge: 0.9 },
  bushy: { up: 0.3, upHead: 1, spread: 0.5, len: 1.2, stray: 0.1, edge: 1.3 },
  defined: { up: 0.2, upHead: 0.8, spread: 0.12, len: 0.95, stray: 0, edge: 0.85 },
};

let builds = 0;
/** how many brow geometries were built (tests: expressions never rebuild) */
export const browBuilds = () => builds;

/**
 * ONE mesh for both brows: the soft fill ribbons first (drawn under), then the hair ribbons. Attributes:
 * position, normal, color (rgba: lightness jitter, alpha), browT, bSide, bSlope (dz/dx, dz/dy of the face).
 */
export function buildBrowGeometry(h: HeadShape, p0: BrowP, f: BrowFrame, tune?: Partial<Tune>, style?: BrowStyle): THREE.BufferGeometry {
  builds++;
  const st = style ?? DEFAULT_BROW_STYLE;
  const g = GROOM[st.groom];
  const p = tunedBrow(p0, tune);
  const pos: number[] = [], col: number[] = [], bt: number[] = [], sd: number[] = [], sl: number[] = [], idx: number[] = [];
  const slope = (x: number, y: number) => [(surfaceZ(h, x + 0.004, y) - surfaceZ(h, x - 0.004, y)) / 0.008, (surfaceZ(h, x, y + 0.004) - surfaceZ(h, x, y - 0.004)) / 0.008];
  const vert = (x: number, y: number, z: number, light: number, a: number, t: number, s: number) => {
    pos.push(x, y, z);
    col.push(light, light, light, a);
    bt.push(t);
    sd.push(s);
    const [sx, sy] = slope(x, y);
    sl.push(sx, sy);
    return pos.length / 3 - 1;
  };
  for (const s of [-1, 1]) {
    const c = browCurve(h, p0, f, s, tune);
    const curve = new THREE.CatmullRomCurve3(c.pts);
    // soft fill: a ribbon across the brow, opaque-ish in the middle, feathered to 0 at the edges (no outline)
    const fillA = Math.min(0.97, (st.groom === 'defined' ? 0.78 : st.groom === 'bushy' || st.groom === 'feathered' ? 0.5 : 0.6) + 0.4 * st.fill);
    const FN = 24;
    for (let i = 0; i <= FN; i++) {
      const t = i / FN;
      const q = curve.getPoint(t);
      const w = c.width(t) * (st.groom === 'defined' ? 1.05 : 1.2);
      const a = inSlit(p, t) ? 0 : fillA * Math.min(1, t / 0.18 + 0.15) * (t > 0.85 ? (1 - t) / 0.15 : 1);
      // a full core with feathered edges ("defined" keeps a crisper edge)
      for (const k of [-1, -0.55, 0.55, 1]) {
        const y = q.y + k * w;
        const edge = Math.abs(k) === 1 ? (st.groom === 'defined' ? 0.45 : 0) : 1;
        vert(q.x, y, surfaceZ(h, q.x, y) + 0.0078, 1, a * edge, t, s);
      }
      if (i > 0) {
        const b = (i - 1) * 4, n = i * 4;
        for (let k = 0; k < 3; k++) idx.push(b + k, n + k, b + k + 1, b + k + 1, n + k, n + k + 1);
      }
    }
    const fillVerts = (FN + 1) * 4;
    // offset the indices of this side's fill (vert() appends globally)
    const base = pos.length / 3 - fillVerts;
    if (base) for (let k = idx.length - FN * 18; k < idx.length; k++) idx[k] += base;
    // hair ribbons
    let seed = 7 + Math.round(p.thick * 31 + p.arch * 900 + p.len * 13) + (s > 0 ? 101 : 0);
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const count = strandCount(p, st.groom);
    const span = Math.abs(c.xo - c.xi) || 1;
    for (let k = 0; k < count; k++) {
      // density map: sparse head, dense body, thinning tail
      let t = rnd();
      t = t < 0.2 ? t * 0.85 + rnd() * 0.03 : t;
      t = Math.min(0.98, t);
      if (inSlit(p, t)) continue;
      if (t < 0.2 && rnd() < 0.35) continue;
      const base = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const w = c.width(t);
      base.y += (rnd() * 2 - 1) * w * 0.85;
      const head = t < 0.2;
      const up = (head ? g.upHead - t * 2 : g.up - t * 0.25) + (rnd() - 0.5) * g.spread * 2;
      const dir = new THREE.Vector3(tan.x * Math.cos(up) * (head ? 0.6 : 1), Math.abs(tan.x) * Math.sin(up) + tan.y, 0).normalize();
      const stray = rnd() < g.stray;
      const len = (0.0075 + rnd() * 0.006) * g.len * (1 + p.feather * 0.35) * (0.85 + p.thick * 0.15) * (t > 0.82 ? 0.72 : head ? 0.8 : 1) * (stray ? 1.8 : 1);
      const tip = base.clone().addScaledVector(dir, len);
      if (!stray) {
        // stay inside the brow outline (looser for feathered / brushed / bushy grooms)
        const ct = Math.min(1, Math.max(0, t + ((tip.x - base.x) / span) * Math.sign(c.xo - c.xi)));
        const cy = curve.getPoint(ct).y;
        tip.y = Math.min(tip.y, cy + w * g.edge);
        tip.y = Math.max(tip.y, cy - w * g.edge);
      }
      const light = 0.95 + rnd() * 0.1;
      const bw = (0.0016 + p.thick * 0.0006) * (head ? 0.85 : t > 0.82 ? 0.75 : 1);
      // ribbon: 3 rows (root, mid, tip), tapering to a point; lies just above the skin
      const rows = [0, 0.5, 1];
      const perp = new THREE.Vector3(-dir.y, dir.x, 0);
      const first = pos.length / 3;
      for (const q of rows) {
        const x = base.x + (tip.x - base.x) * q, y = base.y + (tip.y - base.y) * q;
        const z = surfaceZ(h, x, y) + 0.009 + 0.0008 * Math.sin(q * Math.PI);
        const hw = bw * (1 - q * 0.92);
        const tt = Math.min(1, Math.max(0, t));
        vert(x + perp.x * hw, y + perp.y * hw, z, light, 1, tt, s);
        vert(x - perp.x * hw, y - perp.y * hw, z, light, 1, tt, s);
      }
      for (let r = 0; r < 2; r++) {
        const a = first + r * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  // every ribbon faces out of the face (+z): a back-facing triangle would be lit from behind (cool rim light)
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1];
    if (ux * vy - uy * vx < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setAttribute('browT', new THREE.Float32BufferAttribute(bt, 1));
  geo.setAttribute('bSide', new THREE.Float32BufferAttribute(sd, 1));
  geo.setAttribute('bSlope', new THREE.Float32BufferAttribute(sl, 2));
  geo.setIndex(idx);
  // normals face out of the forehead (flat ribbons lit like the skin under them)
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) {
    const n = new THREE.Vector3(-sl[i * 2], -sl[i * 2 + 1], 1).normalize();
    nrm.set([n.x, n.y, n.z], i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}

/** count of hair ribbons in a geometry built above (tests) */
export function ribbonStats(geo: THREE.BufferGeometry) {
  const a = geo.getAttribute('color');
  let solid = 0;
  for (let i = 0; i < a.count; i++) if (a.getW(i) === 1) solid++;
  return { strands: solid / 6, verts: a.count };
}

export interface BrowUniforms { uBrowR: { value: THREE.Vector3 }; uBrowL: { value: THREE.Vector3 } }
export type BrowMaterial = THREE.MeshStandardMaterial & { brow: BrowUniforms };

/** world units per unit of motion (raise matches the old "surprised" lift, inner the old frown) */
export const BROW_RAISE = 0.04, BROW_INNER = 0.028, BROW_SQUEEZE = 0.014;

/** hair-like brow material; motion uniforms per side (x raise, y inner, z squeeze) */
export function createBrowMat(color: string): BrowMaterial {
  const brow: BrowUniforms = { uBrowR: { value: new THREE.Vector3() }, uBrowL: { value: new THREE.Vector3() } };
  // matte hair: almost no environment reflection (bright flecks read as dandruff, not hair)
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, envMapIntensity: 0.15, vertexColors: true, transparent: true, depthWrite: false }) as BrowMaterial;
  m.brow = brow;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, brow);
    sh.vertexShader = `attribute float browT;\nattribute float bSide;\nattribute vec2 bSlope;\nuniform vec3 uBrowR;\nuniform vec3 uBrowL;\n` + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 bm = bSide < 0.0 ? uBrowR : uBrowL;
        float bh = (1.0 - browT);
        float bdy = bm.x * ${BROW_RAISE.toFixed(4)} + bm.y * ${BROW_INNER.toFixed(4)} * bh;
        float bdx = -bSide * bm.z * ${BROW_SQUEEZE.toFixed(4)} * bh * bh;
        transformed.x += bdx;
        transformed.y += bdy - abs(bm.z) * 0.006 * bh * bh;
        transformed.z += bSlope.x * bdx + bSlope.y * bdy;
      }`,
    );
  };
  m.customProgramCacheKey = () => 'snv-brow-1';
  return m;
}

/** set a material's motion from per-side values */
export function applyBrowMove(m: BrowMaterial, R: BrowMove, L: BrowMove) {
  m.brow.uBrowR.value.set(R.raise, R.inner, R.squeeze);
  m.brow.uBrowL.value.set(L.raise, L.inner, L.squeeze);
}

// ---------------------------------------------------------------------------- outside drivers

const live = new Set<{ R: BrowMove | null; L: BrowMove | null }>();
/** a face registers its override slots (Brows); returns the unregister */
export function registerBrows(over: { R: BrowMove | null; L: BrowMove | null }) {
  live.add(over);
  return () => { live.delete(over); };
}
/**
 * Public setter (us-181 facial rig, us-182 mood mixer, us-185 live mirroring): override one side's brow motion
 * on every live face (null = back to the expression). The geometry is never rebuilt.
 */
export function setBrowMotion(side: 'R' | 'L', values: BrowMove | null) {
  for (const o of live) o[side] = values;
}
/** harness-only review switch (&browmo) */
export const browDebug: { move?: { R?: BrowMove; L?: BrowMove } } = {};
