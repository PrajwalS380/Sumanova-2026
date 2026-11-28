import * as THREE from 'three';
import { surfaceZ, type HeadShape } from '../sculpt';
import type { SkinMark } from '../look/skin';
import type { FaceLayout } from './faceLayout';
import type { Dimples, ExprWeights, Lines } from '../look/age';

/**
 * Skin layers (sumanova-us-113) — the shared, UV-free skin-mark system of the skin material.
 * Marks are evaluated per pixel from the vertex's REST position (head-local for the head mesh, bind
 * pose for body / hands), so they stick to the skin in every expression and pose. Later stories add
 * kinds here (us-114 age lines / dimples, us-115 makeup, us-140 tattoos / mehndi).
 *
 * Uniform budget (WebGL1-safe): 24 point marks × 3 vec4 + 6 area layers × 2 vec4 + 2 vec4.
 */
export const MAX_POINTS = 24;
export const MAX_AREAS = 6;

/** point kinds (uMarkD.w) and area kinds (uArea.x) */
const PK = { mole: 1, beautySpot: 2, birthmark: 3, scar: 4 } as const;
const AK = { freckles: 1, vitiligo: 2, flush: 3, underEye: 4, underEyeCool: 5 } as const;
/** area codes (uArea.w) */
const AREA_CODE: Record<string, number> = { noseCheeks: 1, face: 2, eyes: 3, mouth: 4, cheeks: 5, nose: 6, underEye: 7, underEyeCool: 7, shoulders: 11, hands: 12, arms: 13, body: 14 };

export interface SkinLayerUniforms {
  uMarkP: { value: THREE.Vector4[] };
  uMarkC: { value: THREE.Vector4[] };
  uMarkD: { value: THREE.Vector4[] };
  uArea: { value: THREE.Vector4[] };
  uAreaC: { value: THREE.Vector4[] };
  /** ex, ey, noseY, mouthY (head layout) */
  uLay: { value: THREE.Vector4 };
  /** x: 0 head / 1 body / 2 hands */
  uSpace: { value: THREE.Vector4 };
  /** character lines (sumanova-us-114): forehead, frown, crow, smile | marionette, neck, ageSpots, dimple shade */
  uLines0: { value: THREE.Vector4 };
  uLines1: { value: THREE.Vector4 };
  /** expression weights: smile, laugh, surprise, frown | squint, side, er, mouth width */
  uExpr0: { value: THREE.Vector4 };
  uExpr1: { value: THREE.Vector4 };
  /** dimples: side bits (1 left, 2 right), size, height, — */
  uDimple: { value: THREE.Vector4 };
}

export function emptyLayers(): SkinLayerUniforms {
  const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());
  return { uMarkP: { value: v4(MAX_POINTS) }, uMarkC: { value: v4(MAX_POINTS) }, uMarkD: { value: v4(MAX_POINTS) }, uArea: { value: v4(MAX_AREAS) }, uAreaC: { value: v4(MAX_AREAS) }, uLay: { value: new THREE.Vector4(0.127, -0.025, -0.1, -0.205) }, uSpace: { value: new THREE.Vector4() }, uLines0: { value: new THREE.Vector4() }, uLines1: { value: new THREE.Vector4() }, uExpr0: { value: new THREE.Vector4() }, uExpr1: { value: new THREE.Vector4() }, uDimple: { value: new THREE.Vector4() } };
}

/**
 * Character lines, dimple shading and expression weights (sumanova-us-114) for one mesh. Returns
 * how many are active (0 = the plain material). Lines at amount 0 stay off even when an expression
 * would deepen them — except a faint natural crease (crow's feet, smile line) while laughing.
 */
export function packCharacter(u: SkinLayerUniforms, lines: Lines | undefined, dimples: Dimples | undefined, w: ExprWeights, lay: FaceLayout | null): number {
  const l = lines;
  u.uLines0.value.set(l?.forehead ?? 0, l?.frown ?? 0, l?.crow ?? 0, l?.smile ?? 0);
  const dOn = dimples && dimples.cheek !== 'none';
  u.uLines1.value.set(l?.marionette ?? 0, l?.neck ?? 0, l?.ageSpots ?? 0, dOn ? 0.4 + 0.6 * dimples!.depth : 0);
  u.uExpr0.value.set(w.smile, w.laugh, w.surprise, w.frown);
  u.uExpr1.value.set(w.squint, w.side, lay?.er ?? 0.071, lay?.mouthW ?? 1);
  u.uDimple.value.set(dOn ? (dimples!.cheek === 'left' ? 1 : dimples!.cheek === 'right' ? 2 : 3) : 0, dimples?.size ?? 0, dimples?.height ?? 0, 0);
  return (l ? 1 : 0) + (dOn ? 1 : 0);
}

// moles / beauty spots default to a deeper shade of the person's own skin (the shader), so they read on every depth
const DEFAULT_TONE: Partial<Record<SkinMark['k'], string>> = { birthmark: '#a8724e' };

/** a linear colour (vec4 rgb) from a hex */
const lin = (hex: string) => new THREE.Color(hex);

/** where a preset spot sits on the head (layout-aware) and, for scars, its direction */
function spotOf(area: string, h: HeadShape, lay: FaceLayout): { p: [number, number]; d?: [number, number] } | null {
  switch (area) {
    case 'lipL': return { p: [0.07, lay.mouthY + 0.06] };
    case 'lipR': return { p: [-0.07, lay.mouthY + 0.06] };
    case 'cheekbone': return { p: [lay.ex + 0.05, lay.ey - 0.07] };
    case 'chin': return { p: [0.03, lay.mouthY - 0.075] };
    case 'underEye': return { p: [lay.ex + 0.035, lay.ey - lay.er - 0.022] };
    case 'brow': return { p: [lay.ex - 0.025, lay.ey + 0.085], d: [0.25, 1] };
    case 'cheek': return { p: [lay.ex + 0.03, lay.ey - 0.11], d: [1, -0.6] };
    case 'lip': return { p: [0.028, lay.mouthY + 0.012], d: [0.1, 1] };
    case 'forehead': return { p: [-0.07, 0.15 * (h.ry / 0.39)], d: [1, 0.35] };
    default: return null;
  }
}

/**
 * Pack a look's marks for one mesh. `space`: 'head' (head mesh), 'body' (body) or 'hands'.
 * Returns the number of active entries so the material can skip the layers entirely when 0.
 */
export function packLayers(u: SkinLayerUniforms, marks: SkinMark[] | undefined, space: 'head' | 'body' | 'hands', h: HeadShape | null, lay: FaceLayout | null): number {
  for (const v of [...u.uMarkP.value, ...u.uMarkC.value, ...u.uMarkD.value, ...u.uArea.value, ...u.uAreaC.value]) v.set(0, 0, 0, 0);
  u.uSpace.value.set(space === 'head' ? 0 : space === 'body' ? 1 : 2, 0, 0, 0);
  if (lay) u.uLay.value.set(lay.ex, lay.ey, lay.noseY, lay.mouthY);
  let np = 0, na = 0;
  const meshSpace = space === 'head' ? 'head' : 'body';
  for (const m of marks ?? []) {
    if (m.space !== meshSpace) continue;
    if (m.k === 'freckles' || m.k === 'vitiligo' || m.k === 'flush') {
      if (na >= MAX_AREAS || !m.area) continue;
      const kind = m.k === 'flush' ? (m.area === 'underEye' ? AK.underEye : m.area === 'underEyeCool' ? AK.underEyeCool : AK.flush) : AK[m.k];
      u.uArea.value[na].set(kind, m.amount, m.size, AREA_CODE[m.area] ?? 0);
      const c = m.tone ? lin(m.tone) : new THREE.Color(0, 0, 0);
      u.uAreaC.value[na].set(c.r, c.g, c.b, m.sym ? 1 : 0);
      na++;
      continue;
    }
    // point marks
    const pts: { p: [number, number, number]; d: [number, number, number] }[] = [];
    let base: { p: [number, number, number]; d: [number, number, number] } | null = null;
    if (m.at) base = { p: [...m.at], d: [1, 0, 0] };
    else if (m.area && h && lay && space === 'head') {
      const s = spotOf(m.area, h, lay);
      if (s) base = { p: [s.p[0], s.p[1], 1], d: [s.d?.[0] ?? 1, s.d?.[1] ?? 0, 0] }; // z = 1: put it on the surface below
    }
    if (!base) continue;
    // head marks sit on the (tuned) face surface
    if (space === 'head' && h && base.p[2] >= 0.05) base.p[2] = surfaceZ(h, base.p[0], base.p[1]);
    pts.push(base);
    if (m.sym) {
      const q: [number, number, number] = [-base.p[0], base.p[1], base.p[2]];
      if (space === 'head' && h && q[2] >= 0.05) q[2] = surfaceZ(h, q[0], q[1]);
      pts.push({ p: q, d: [-base.d[0], base.d[1], base.d[2]] });
    }
    for (const pt of pts) {
      if (np >= MAX_POINTS) break;
      const kind = PK[m.k as keyof typeof PK];
      const r = m.k === 'mole' ? 0.004 + 0.009 * m.size : m.k === 'beautySpot' ? 0.0048 + 0.005 * m.size : m.k === 'birthmark' ? 0.015 + 0.045 * m.size : 0.0016 + 0.0022 * m.size;
      const len = m.k === 'scar' ? 0.02 + 0.05 * m.size : 0;
      const tone = m.tone ?? DEFAULT_TONE[m.k] ?? '';
      const c = tone ? lin(tone) : new THREE.Color(0, 0, 0);
      const dl = Math.hypot(...pt.d) || 1;
      u.uMarkP.value[np].set(pt.p[0], pt.p[1], pt.p[2], r);
      // w = amount; a scar with no tone uses lighter skin (sign = -1)
      u.uMarkC.value[np].set(c.r, c.g, c.b, tone ? m.amount : -m.amount);
      u.uMarkD.value[np].set((pt.d[0] / dl) * len, (pt.d[1] / dl) * len, (pt.d[2] / dl) * len, kind);
      np++;
    }
  }
  return np + na;
}

/** GLSL: the layer evaluation (fragment). `p` = rest position, `base` = linear skin colour. */
export const SKIN_LAYERS_FRAG = /* glsl */ `
uniform vec4 uMarkP[${MAX_POINTS}]; uniform vec4 uMarkC[${MAX_POINTS}]; uniform vec4 uMarkD[${MAX_POINTS}];
uniform vec4 uArea[${MAX_AREAS}]; uniform vec4 uAreaC[${MAX_AREAS}];
uniform vec4 uLay; uniform vec4 uSpace;
uniform vec4 uLines0; uniform vec4 uLines1; uniform vec4 uExpr0; uniform vec4 uExpr1; uniform vec4 uDimple;
varying vec3 vRest;
float slHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float slNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(slHash(i), slHash(i + vec3(1,0,0)), f.x), mix(slHash(i + vec3(0,1,0)), slHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(slHash(i + vec3(0,0,1)), slHash(i + vec3(1,0,1)), f.x), mix(slHash(i + vec3(0,1,1)), slHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float slFbm(vec3 p) { return 0.55 * slNoise(p) + 0.3 * slNoise(p * 2.1) + 0.15 * slNoise(p * 4.3); }
// soft elliptic blob in the face plane (head space)
float slBlob(vec3 p, vec2 c, vec2 r) { vec2 d = (p.xy - c) / r; return (1.0 - smoothstep(0.55, 1.0, length(d))) * step(0.06, p.z); }
float slRegion(float code, vec3 p, float sym) {
  vec3 q = sym > 0.5 ? vec3(abs(p.x), p.yz) : p;
  float ex = uLay.x, ey = uLay.y, ny = uLay.z, my = uLay.w;
  if (code < 1.5) return max(slBlob(q, vec2(0.0, ny + 0.02), vec2(0.05, 0.06)), max(slBlob(q, vec2(ex + 0.02, ey - 0.08), vec2(0.075, 0.055)), slBlob(q, vec2(-ex - 0.02, ey - 0.08), vec2(0.075, 0.055))));
  if (code < 2.5) return smoothstep(0.05, 0.14, p.z) * (1.0 - smoothstep(0.14, 0.24, p.y)) * smoothstep(my - 0.11, my - 0.06, p.y);
  if (code < 3.5) return max(slBlob(q, vec2(ex, ey), vec2(0.1, 0.075)), slBlob(q, vec2(-ex, ey), vec2(0.1, 0.075)));
  if (code < 4.5) return slBlob(q, vec2(0.0, my), vec2(0.1, 0.065));
  if (code < 5.5) return max(slBlob(q, vec2(ex + 0.02, ey - 0.095), vec2(0.07, 0.05)), slBlob(q, vec2(-ex - 0.02, ey - 0.095), vec2(0.07, 0.05)));
  if (code < 6.5) return slBlob(q, vec2(0.0, ny + 0.015), vec2(0.035, 0.05));
  if (code < 7.5) return max(slBlob(q, vec2(ex, ey - 0.072), vec2(0.06, 0.022)), slBlob(q, vec2(-ex, ey - 0.072), vec2(0.06, 0.022)));
  // body (bind pose): shoulders + upper arms, hands, arms, everywhere
  if (code < 11.5) return smoothstep(1.42, 1.55, p.y) * (1.0 - smoothstep(1.82, 1.9, p.y)) * smoothstep(0.05, 0.12, abs(p.x)) + smoothstep(0.2, 0.24, abs(p.x)) * smoothstep(1.25, 1.4, p.y);
  if (code < 12.5) return uSpace.x > 1.5 ? 1.0 : 0.0;
  if (code < 13.5) return uSpace.x > 1.5 ? 1.0 : smoothstep(0.2, 0.24, abs(p.x)) * step(1.0, p.y) * (1.0 - smoothstep(1.7, 1.78, p.y));
  return 1.0;
}
// a soft line along segment a→b in the face plane, fading at both ends (head space)
float slLine(vec3 p, vec2 a, vec2 b, float w) {
  vec2 ab = b - a;
  float t = clamp(dot(p.xy - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  float d = length(p.xy - (a + ab * t));
  float ends = smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.75, t);
  return (1.0 - smoothstep(w * 0.35, w, d)) * ends * step(0.05, p.z);
}
// character lines and dimple shading (sumanova-us-114): a darker, slightly rosier skin — never grey
vec3 slCharacter(vec3 c, vec3 p) {
  vec3 lineC = c * vec3(0.62, 0.48, 0.46);
  float smile = uExpr0.x, laugh = uExpr0.y, surprise = uExpr0.z, frown = uExpr0.w, squint = uExpr1.x;
  if (uSpace.x < 0.5) {
    float ex = uLay.x, ey = uLay.y, ny = uLay.z, my = uLay.w, er = uExpr1.z, mw = uExpr1.w;
    float m = 0.0;
    // forehead: 2–4 soft arcs above the brows (deeper when surprised)
    float fh = uLines0.x * (0.75 + 0.5 * surprise);
    if (fh > 0.0) {
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        if (fi > 1.0 + fh * 2.5) break;
        float y0 = ey + 0.15 + fi * 0.03;
        float hw = 0.06 + 0.05 * fh - fi * 0.008;
        float yy = y0 - 0.025 * (p.x / max(hw, 0.01)) * (p.x / max(hw, 0.01));
        float d = abs(p.y - yy);
        float ends = smoothstep(hw, hw * 0.6, abs(p.x));
        m = max(m, (1.0 - smoothstep(0.0025, 0.009, d)) * ends * step(0.05, p.z) * fh);
      }
    }
    // frown: short vertical lines between the brows (deeper when frowning)
    float fr = uLines0.y * (0.7 + 0.6 * frown);
    if (fr > 0.0) for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -1.0 : 1.0;
      m = max(m, slLine(p, vec2(sx * 0.016, ey + 0.05), vec2(sx * 0.012, ey + 0.1), 0.009) * fr);
    }
    // crow's feet: fanning lines at the outer eye corners (with squint / laugh; a faint crease when laughing)
    for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -1.0 : 1.0;
      float sideW = uExpr1.y == 0.0 ? 1.0 : (uExpr1.y * sx > 0.0 ? 1.0 : 0.4);
      float cw = uLines0.z * (0.6 + 0.7 * squint * sideW) + 0.18 * laugh;
      if (cw <= 0.0) continue;
      vec2 o = vec2(sx * (ex + er * 1.32), ey - 0.004);
      for (int k = 0; k < 3; k++) {
        float an = (float(k) - 1.0) * 0.42;
        vec2 dir = vec2(sx * cos(an), sin(an));
        m = max(m, slLine(p, o, o + dir * (0.034 + 0.016 * uLines0.z), 0.009) * cw);
      }
    }
    // smile lines: nose wing → past the mouth corner (deeper with a smile; a faint crease when laughing)
    float sl = uLines0.w * (0.6 + 0.6 * smile) + 0.15 * laugh;
    if (sl > 0.0) for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -1.0 : 1.0;
      m = max(m, slLine(p, vec2(sx * 0.055, ny + 0.012), vec2(sx * (0.09 + 0.025 * mw), my - 0.012), 0.011) * sl);
    }
    // marionette: short lines down from the mouth corners
    float mr = uLines1.x;
    if (mr > 0.0) for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -1.0 : 1.0;
      m = max(m, slLine(p, vec2(sx * 0.07 * mw, my - 0.012), vec2(sx * 0.075 * mw, my - 0.06), 0.01) * mr);
    }
    c = mix(c, lineC, clamp(m, 0.0, 1.0) * 0.85);
    // age spots: a few soft light-brown spots on the cheeks and temples
    if (uLines1.z > 0.0) {
      vec3 cell = floor(p * 38.0);
      float h = slHash(cell + 11.0);
      vec3 ctr = (cell + vec3(slHash(cell + 1.7), slHash(cell + 5.3), slHash(cell + 8.9))) / 38.0;
      float spot = (1.0 - smoothstep(0.003, 0.008, length(p - ctr))) * step(1.0 - uLines1.z * 0.55, h);
      float region = max(slBlob(vec3(abs(p.x), p.yz), vec2(ex + 0.05, ey - 0.06), vec2(0.07, 0.07)), slBlob(vec3(abs(p.x), p.yz), vec2(ex + 0.08, ey + 0.1), vec2(0.05, 0.06)));
      c = mix(c, c * vec3(0.84, 0.72, 0.6), spot * region * 0.7);
    }
    // dimple shading: a soft crescent in the dent, shows with a smile
    if (uLines1.w > 0.0) for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -1.0 : 1.0;
      float bit = sx > 0.0 ? mod(uDimple.x, 2.0) : floor(uDimple.x / 2.0);
      if (bit < 0.5) continue;
      vec2 dc = vec2(sx * 0.15 * (ex / 0.127), my + 0.008 + 0.028 * uDimple.z);
      float r = 0.011 + 0.011 * uDimple.y;
      vec2 q = (p.xy - dc - vec2(sx * r * 0.25, 0.0)) / vec2(r, r * 1.15);
      float d = (1.0 - smoothstep(0.35, 1.0, length(q))) * step(0.05, p.z);
      c = mix(c, lineC, d * uLines1.w * (0.18 + 0.62 * smile));
    }
  } else if (uSpace.x < 1.5) {
    // neck bands (bind pose): 1–2 soft horizontal creases on the front of the neck
    float nk = uLines1.y;
    if (nk > 0.0) {
      float m = 0.0;
      for (int i = 0; i < 2; i++) {
        float fi = float(i);
        if (fi > nk * 1.6) break;
        float y0 = 1.86 + fi * 0.045 + 0.012 * (p.x / 0.08) * (p.x / 0.08);
        m = max(m, (1.0 - smoothstep(0.003, 0.01, abs(p.y - y0))) * smoothstep(0.085, 0.05, abs(p.x)) * step(-0.01, p.z));
      }
      c = mix(c, lineC, m * nk * 0.6);
    }
  } else if (uLines1.z > 0.0) {
    // age spots on the backs of the hands
    vec3 cell = floor(p * 45.0);
    vec3 ctr = (cell + vec3(slHash(cell + 1.7), slHash(cell + 5.3), slHash(cell + 8.9))) / 45.0;
    float spot = (1.0 - smoothstep(0.003, 0.007, length(p - ctr))) * step(1.0 - uLines1.z * 0.5, slHash(cell + 11.0));
    c = mix(c, c * vec3(0.84, 0.72, 0.6), spot * 0.6);
  }
  return c;
}
vec3 skinLayers(vec3 base, vec3 p) {
  vec3 c = slCharacter(base, p);
  float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  for (int i = 0; i < ${MAX_AREAS}; i++) {
    vec4 a = uArea[i];
    if (a.x < 0.5) break;
    float m = slRegion(a.w, p, uAreaC[i].w);
    if (m <= 0.0) continue;
    vec3 q = uAreaC[i].w > 0.5 ? vec3(abs(p.x), p.yz) : p;
    if (a.x < 1.5) {
      // freckles: scattered dots of several sizes (cells), darker toward the centre of the area
      float sc = mix(150.0, 85.0, a.z);
      vec3 cell = floor(q * sc);
      float h1 = slHash(cell), h2 = slHash(cell + 7.1);
      vec3 ctr = (cell + vec3(h1, h2, slHash(cell + 3.3))) / sc;
      float r = (0.22 + 0.3 * h2) / sc;
      float fr = (1.0 - smoothstep(r * 0.55, r, length(q - ctr))) * step(1.0 - a.y * 0.75, h1);
      c = mix(c, base * vec3(0.6, 0.47, 0.38), fr * m * (0.7 + 0.3 * a.y));
    } else if (a.x < 2.5) {
      // vitiligo: soft-edged depigmented patches (fbm threshold); a faint rosy border on deeper skin
      float n = slFbm(q * mix(11.0, 6.5, a.z) + 3.7);
      float t = 0.78 - a.y * 0.4;
      float pat = smoothstep(t, t + 0.09, n) * m;
      float edge = smoothstep(t - 0.06, t, n) * (1.0 - smoothstep(t, t + 0.09, n)) * m;
      vec3 pale = vec3(0.74, 0.56, 0.48);
      c = mix(c, pale, pat * 0.9);
      c = mix(c, c * vec3(1.06, 0.86, 0.84), edge * smoothstep(0.35, 0.05, lum) * 0.5);
    } else if (a.x < 3.5) {
      c = mix(c, c * vec3(1.08, 0.74, 0.74), m * a.y * 0.55);
    } else if (a.x < 4.5) {
      c = mix(c, c * vec3(0.8, 0.7, 0.68), m * a.y * 0.6);
    } else {
      c = mix(c, c * vec3(0.84, 0.82, 0.92), m * a.y * 0.6);
    }
  }
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    vec4 P = uMarkP[i], C = uMarkC[i], D = uMarkD[i];
    if (D.w < 0.5) break;
    vec3 tone = C.rgb;
    float amt = abs(C.w);
    if (D.w < 2.5) {
      // mole / beauty spot: a round dot with a soft rim
      float d = length(p - P.xyz) / P.w;
      if (dot(tone, tone) < 1e-6) tone = base * (D.w < 1.5 ? 0.28 : 0.2);
      c = mix(c, tone, (1.0 - smoothstep(0.7, 1.0, d)) * amt);
    } else if (D.w < 3.5) {
      // birthmark: an irregular, soft patch
      float d = length(p - P.xyz) / P.w + (slNoise((p - P.xyz) * 90.0) - 0.5) * 0.45;
      c = mix(c, mix(c, tone, 0.75), (1.0 - smoothstep(0.55, 1.0, d)) * amt);
    } else {
      // scar: a thin line (segment P ± D/2), lighter than the skin unless a tone is given
      vec3 a0 = P.xyz - D.xyz * 0.5, ab = D.xyz;
      float t = clamp(dot(p - a0, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
      float w = P.w * (1.0 - 0.6 * abs(t * 2.0 - 1.0));
      float d = length(p - (a0 + ab * t)) / max(w, 1e-5);
      vec3 sc = C.w < 0.0 ? mix(c, vec3(0.95, 0.82, 0.78), 0.45) : mix(c, tone, 0.7);
      c = mix(c, sc, (1.0 - smoothstep(0.6, 1.0, d)) * amt);
    }
  }
  return c;
}
`;

/** a tap on the avatar's skin, as a pose-independent point (sumanova-us-113; reused by us-114/115/140) */
export interface SkinPick { space: 'head' | 'body' | 'hands'; point: [number, number, number]; normal: [number, number, number] }

/**
 * Turn a raycast hit on a skin mesh into its REST position: head-local for the head mesh, bind pose for
 * the skinned body / hands (the hit triangle's barycentric weights applied to its rest vertices).
 */
export function pickSurfacePoint(hit: THREE.Intersection): SkinPick | null {
  const o = hit.object as THREE.Mesh;
  const space = o.userData?.skin as SkinPick['space'] | undefined;
  if (!space || !hit.face) return null;
  const pos = o.geometry.getAttribute('position') as THREE.BufferAttribute;
  const { a, b, c } = hit.face;
  const rest = [a, b, c].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i));
  // the triangle as it is drawn (skinned → posed), in world space
  const drawn = [a, b, c].map((i) => {
    const v = new THREE.Vector3();
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).getVertexPosition(i, v);
    else v.fromBufferAttribute(pos, i);
    return v.applyMatrix4(o.matrixWorld);
  });
  const bary = new THREE.Vector3();
  THREE.Triangle.getBarycoord(hit.point, drawn[0], drawn[1], drawn[2], bary);
  if (!Number.isFinite(bary.x)) return null;
  const p = rest[0].multiplyScalar(bary.x).add(rest[1].multiplyScalar(bary.y)).add(rest[2].multiplyScalar(bary.z));
  const n = new THREE.Triangle(...([a, b, c].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])).getNormal(new THREE.Vector3());
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return { space, point: [r(p.x), r(p.y), r(p.z)], normal: [r(n.x), r(n.y), r(n.z)] };
}
