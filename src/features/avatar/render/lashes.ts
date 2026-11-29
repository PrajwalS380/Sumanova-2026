import * as THREE from 'three';
import type { LashP } from '../look/face';
import type { Tune } from '../look/config';

/**
 * Soft lashes (sumanova-us-120): instead of solid tubes, thin curved lash CARDS — each a narrow ribbon carrying
 * 3–6 lash fibres drawn by a procedural alpha mask (tapered fibres, soft tips), alpha-tested (+ alpha-to-coverage
 * when the canvas is antialiased), so nothing needs sorting. The liner, wing and lower-lid edge are solid cards in
 * the SAME mesh (vertex colours), so an upper lid carries ONE lash mesh and a lower lid one.
 * Built in the eye's lid frame (eyeball radius er, centre at the origin, +z forward, +y up; s = −1 right, +1 left).
 */

export interface LashTuned extends LashP { mascara: number; volume: number }
const v = (t: Partial<Tune> | undefined, k: keyof Tune) => t?.[k] ?? 0;

/** the variant + per-avatar sliders (lashLength / lashCurl / lashVolume / lashMascara: + half of the range = 0 … 1) */
export function tuneLashes(p: LashP, t?: Partial<Tune>): LashTuned {
  const mascara = Math.max(0, v(t, 'lashMascara'));
  return {
    ...p,
    len: p.len * (1 + 0.3 * v(t, 'lashLength')) * (1 + 0.12 * mascara),
    curl: Math.min(1.2, Math.max(0, (p.curl ?? 0.5) + 0.45 * v(t, 'lashCurl'))),
    density: p.density * (1 + 0.45 * v(t, 'lashVolume')),
    thick: (p.thick ?? 1) * (1 + 0.6 * mascara) * (1 + 0.15 * v(t, 'lashVolume')),
    clump: Math.min(1, (p.clump ?? 0) + 0.45 * mascara),
    mascara,
    volume: v(t, 'lashVolume'),
  };
}

/** number of lash fibres on an upper lid and the cards carrying them */
export function lashCounts(p: LashTuned) {
  const fibres = Math.round((28 + 46 * p.density) * (1 + 0.25 * p.mascara));
  const per = 4 + Math.round((p.clump ?? 0) * 2); // 4–6 lashes per card
  return { fibres, cards: Math.max(6, Math.min(40, Math.ceil(fibres / per))), per };
}

/** below this eye-to-eye distance on screen (px) one simplified strip per lid is drawn */
export const LASH_LOD_PX = 80;
export const lashLod = (eyeToEyePx: number) => eyeToEyePx < LASH_LOD_PX;

const hash = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

class Builder {
  pos: number[] = []; uv: number[] = []; col: number[] = []; fib: number[] = []; fw: number[] = []; idx: number[] = [];
  /** fibre width factor for the next ribbons (lash thickness, mascara) */
  width = 1;
  /** a ribbon through `pts` (root → tip), `w(q)` half-width, across direction `across`; fibres = 0 → solid */
  ribbon(pts: THREE.Vector3[], across: THREE.Vector3, w: (q: number) => number, color: THREE.Color, fibres: number, seed: number) {
    const first = this.pos.length / 3;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const q = i / (n - 1);
      for (const k of [-1, 1]) {
        const p = pts[i].clone().addScaledVector(across, k * w(q));
        this.pos.push(p.x, p.y, p.z);
        this.uv.push(k < 0 ? 0 : 1, q);
        this.col.push(color.r, color.g, color.b);
        this.fib.push(fibres + seed);
        this.fw.push(this.width);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = first + i * 2;
      this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('lashFib', new THREE.Float32BufferAttribute(this.fib, 1));
    g.setAttribute('lashW', new THREE.Float32BufferAttribute(this.fw, 1));
    g.setIndex(this.idx);
    // lashes are lit as if facing the viewer (no back-face flip toward the cool rim light)
    const n = new Float32Array(this.pos.length);
    for (let i = 0; i < n.length; i += 3) n.set([0, 0.35, 0.94], i);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    return g;
  }
}

const bez = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) =>
  Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * (1 - t) * t).addScaledVector(c, t * t); });

export interface UpperOpts { er: number; s: number; p: LashTuned | null; lash: string; liner: string; linerW: number; wing: boolean; double: boolean; lod: boolean; margin: number }

/** upper lid: lash cards + the liner along the lid margin (+ wing / double wing) — ONE geometry */
export function upperLashGeometry(o: UpperOpts): THREE.BufferGeometry {
  const { er, s, lod } = o;
  // no lash variant: only the liner along the lid margin (today's rule)
  const p: LashTuned = o.p ?? { len: 0, density: 0, liner: 0.2, wing: 0, wingUp: 0, bottom: 0, mascara: 0, volume: 0 };
  const B = new Builder();
  // the lash line sits on the front-top of the thick margin (upperLidGeometry: rim at er·1.07 + 0.15·margin, radius margin)
  const R = er * 1.07 + o.margin * 1.12;
  const lashCol = new THREE.Color(o.lash).lerp(new THREE.Color('#050404'), 0.6 * p.mascara);
  const linerCol = new THREE.Color(o.liner);
  const curl = p.curl ?? 0.5, outer = p.outer ?? 0.3, wisp = p.wisp ?? 0, thick = p.thick ?? 1;
  const { cards, per } = lashCounts(p);
  // thicker lashes / mascara → wider fibres in the alpha mask
  B.width = Math.min(1.8, 0.85 + 0.35 * (thick - 1) + 0.25);
  const up = new THREE.Vector3(0, 1, 0);
  const lidAt = (t: number) => { const a = Math.PI * (0.13 + 0.74 * (s > 0 ? t : 1 - t)); return new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R); };
  const lengthAt = (t: number, i: number) => {
    const even = 0.5 + 0.5 * Math.sin(Math.PI * (0.15 + 0.85 * t));
    const fox = 0.3 + 0.8 * Math.pow(t, 1.4);
    return er * (0.26 + p.len * 0.6) * ((1 - outer) * even + outer * fox) * (1 - wisp * 0.4 * hash(i) + wisp * 0.12);
  };
  const lash = (t0: number, t1: number, len: number, fib: number, seed: number) => {
    const t = (t0 + t1) / 2;
    const base = lidAt(t);
    const outward = base.clone().normalize();
    const along = lidAt(t1).sub(lidAt(t0));
    const halfW = along.length() / 2 + er * 0.01;
    along.normalize();
    const side = new THREE.Vector3(s * (t - 0.45) * 0.55, 0, 0);
    const dir = outward.clone().multiplyScalar(0.62).add(side).addScaledVector(up, 0.55).normalize();
    const tip = base.clone().addScaledVector(dir, len);
    tip.y += len * curl * 0.35;
    tip.addScaledVector(outward, -len * curl * 0.18);
    const mid = base.clone().lerp(tip, 0.45).addScaledVector(outward, len * 0.14).add(new THREE.Vector3(0, -len * 0.05 * (1 - curl), 0));
    B.ribbon(bez(base, mid, tip, 5), along, (q) => halfW * (1 - (fib ? 0.25 : 0.7) * q), lashCol, fib, seed);
  };
  if (!o.p) {
    // no lashes
  } else if (lod) {
    // small on screen: three solid tapered lash masses across the lid (fine fibres would blur into a pale fuzz)
    B.width = 2.2;
    for (let k = 0; k < 3; k++) lash(k / 3, (k + 1) / 3, lengthAt((k + 0.5) / 3, k) * 0.55, 0, 0); // solid tapered lash mass (reads as a dark lash line)
  } else {
    for (let i = 0; i < cards; i++) {
      const t0 = i / cards, t1 = (i + 1) / cards;
      lash(t0, t1, lengthAt((t0 + t1) / 2, i), per, hash(i + 3) * 0.9);
    }
  }
  // liner: a solid band hugging the margin (wider toward the outer corner), drawn only when wanted
  if (o.linerW > 0) {
    const pts = Array.from({ length: 14 }, (_, i) => lidAt(i / 13).add(new THREE.Vector3(0, o.margin * 0.15, 0)));
    const sideways = new THREE.Vector3(0, 1, 0);
    const w0 = (0.0024 + o.linerW * 0.0035) * (lod ? 1.6 : 1);
    const B2pts = pts;
    B.ribbon(B2pts, sideways, (q) => w0 * (0.55 + 0.45 * (s > 0 ? q : 1 - q)), linerCol, 0, 0);
    if (o.wing && p.wing > 0) {
      const a = lidAt(s > 0 ? 1 : 0).add(new THREE.Vector3(0, o.margin * 0.15, 0));
      const tip = a.clone().add(new THREE.Vector3(s * er * p.wing * 0.9, er * p.wing * p.wingUp, -er * 0.15));
      B.ribbon(bez(a, a.clone().lerp(tip, 0.5), tip, 5), new THREE.Vector3(0, 1, 0.2).normalize(), (q) => (0.004 + p.liner * 0.003) * (1 - q * 0.9), linerCol, 0, 0);
      if (o.double) {
        const lift = new THREE.Vector3(0, er * 0.22, -er * 0.02);
        const b2 = a.clone().lerp(tip, 0.2).add(lift), t2 = tip.clone().add(lift).add(new THREE.Vector3(s * er * 0.12, er * 0.08, 0));
        B.ribbon(bez(b2, b2.clone().lerp(t2, 0.5), t2, 5), new THREE.Vector3(0, 1, 0.2).normalize(), (q) => (0.003 + p.liner * 0.002) * (1 - q * 0.9), linerCol, 0, 0);
      }
    }
  }
  B.width = 1;
  return B.geometry();
}

export interface LowerOpts { er: number; s: number; p: LashTuned | null; lash: string; edge: string; edgeW: number; lod: boolean; margin: number }

/** lower lid: a few short lash cards + the soft lash-line edge (kajal darkens it) — ONE geometry */
export function lowerLashGeometry(o: LowerOpts): THREE.BufferGeometry {
  const { er, s, lod } = o;
  const p = o.p;
  const B = new Builder();
  const R = er * 1.06 + o.margin * 0.5;
  const lidAt = (t: number) => { const a = Math.PI * (0.18 + 0.64 * (s > 0 ? t : 1 - t)); return new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R); };
  const edgeCol = new THREE.Color(o.edge);
  const pts = Array.from({ length: 12 }, (_, i) => lidAt(i / 11).add(new THREE.Vector3(0, -o.margin * 0.3, 0)));
  B.ribbon(pts, new THREE.Vector3(0, 1, 0), () => o.edgeW, edgeCol, 0, 0);
  if (p && p.bottom > 0) {
    B.width = 0.8 + 0.3 * ((p.thick ?? 1) - 1);
    const lashCol = new THREE.Color(o.lash).lerp(new THREE.Color('#050404'), 0.45 * p.mascara);
    const outer = p.outer ?? 0.3;
    const n = lod ? 2 : Math.max(2, Math.round((3 + p.bottom * 5) * (1 + 0.3 * p.mascara)));
    for (let i = 0; i < n; i++) {
      const t0 = 0.15 + (0.8 * i) / n, t1 = 0.15 + (0.8 * (i + 1)) / n, t = (t0 + t1) / 2;
      const base = lidAt(t).add(new THREE.Vector3(0, -o.margin * 0.4, 0));
      const along = lidAt(t1).sub(lidAt(t0));
      const halfW = along.length() / 2;
      along.normalize();
      const l = p.bottom * (0.6 + 0.6 * ((1 - outer) * Math.sin(Math.PI * t) + outer * t)) * (1 + 0.15 * p.mascara);
      const tip = base.clone().addScaledVector(base.clone().normalize(), er * 0.12 * l).add(new THREE.Vector3(s * (t - 0.4) * er * 0.06, -er * 0.17 * l, 0));
      B.ribbon(bez(base, base.clone().lerp(tip, 0.5), tip, 3), along, () => halfW, lashCol, 3, hash(i + 50));
    }
  }
  return B.geometry();
}

/**
 * The lash material: fibres from the alpha mask (lashFib = fibre count + seed in the fraction; 0 = solid
 * liner / edge), alpha-tested so nothing sorts; vertex colours carry lash / liner colours.
 */
export function createLashMat(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float lashFib;\nattribute float lashW;\nvarying float vLashFib;\nvarying float vLashW;\nvarying vec2 vLashUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLashFib = lashFib;\nvLashW = lashW;\nvLashUv = uv;');
    sh.fragmentShader = 'varying float vLashFib;\nvarying float vLashW;\nvarying vec2 vLashUv;\n' + sh.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `{
        float lfN = floor(vLashFib + 0.001);
        if (lfN > 0.5) {
          float lfSeed = fract(vLashFib);
          float lfA = 0.0;
          for (int k = 0; k < 9; k++) {
            if (float(k) >= lfN) break;
            float lfJ = fract(sin((lfSeed * 91.0 + float(k)) * 12.9898) * 43758.5453);
            float lfX = (float(k) + 0.5) / lfN + (lfJ - 0.5) * 0.5 / lfN;
            float lfLen = 0.72 + 0.28 * lfJ;
            float lfW = (0.42 / lfN) * vLashW * (1.0 - vLashUv.y / lfLen * 0.85);
            float lfD = abs(vLashUv.x - lfX - (lfJ - 0.5) * 0.15 * vLashUv.y);
            float lfF = (1.0 - smoothstep(lfW * 0.55, lfW, lfD)) * (1.0 - smoothstep(lfLen - 0.12, lfLen, vLashUv.y));
            lfA = max(lfA, lfF);
          }
          diffuseColor.a *= lfA;
        }
      }
      #include <alphatest_fragment>`,
    );
  };
  // plain alpha test: alpha-to-coverage turned the fibres white on software GL (and some phones) — off
  m.alphaToCoverage = false;
  m.customProgramCacheKey = () => 'snv-lash-1';
  return m;
}
