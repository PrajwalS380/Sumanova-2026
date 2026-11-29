import { underEyeCode, type UnderEye } from './look/lid';
import type { HeadShape } from './sculpt';
import type { HeadP } from './look/face';
import type { Tune } from './look/config';
import type { Dimples } from './look/age';

const c01 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
const c11 = (v: number) => Math.round(Math.min(1, Math.max(-1, v)) * 1000) / 1000;

/**
 * Build a HeadShape from a v2 head variant plus the overall face-scale tune (-1 … 1) and the body's
 * femininity (`fem`, 0 masculine … 1 feminine, from BodyP.fem). The bone structure is blended, not
 * switched: masculine faces get a stronger brow ridge, jaw corner and chin; feminine faces higher,
 * softer cheekbones, a softer jaw and a smaller brow ridge. The final values travel in the HeadShape
 * (they are part of the head / hair job keys).
 */
export function headFromParams(p: HeadP, tune: number | Partial<Tune> = 0, fem = 0, dimples?: Dimples | null, underEye?: UnderEye | null): HeadShape {
  const t = typeof tune === 'number' ? { face: tune } : tune;
  const h = applyShapeTune(baseHead(p, t.face ?? 0, fem), t);
  // cheek dimples are a dent in the face surface (sumanova-us-114): part of the head (job keys) only when set
  if (dimples && dimples.cheek !== 'none') h.dimple = [dimples.cheek === 'left' ? 1 : dimples.cheek === 'right' ? 2 : 3, r3(dimples.size), r3(dimples.depth), r3(dimples.height)];
  // under-eye volume (sumanova-us-120): part of the head only when chosen ('auto' / 'flat' = today)
  const ue = underEyeCode(underEye ?? undefined);
  if (ue) h.underEye = [ue, r3(Math.min(1, Math.max(0, 0.5 + 0.5 * (t.underEyeAmount ?? 0))))];
  return h;
}

/**
 * Face shape + structure sliders (sumanova-us-112), on top of the variant's head. Every key at 0 leaves
 * the HeadShape untouched (same object fields, same job keys, the same face as before).
 */
function applyShapeTune(h: HeadShape, t: Partial<Tune>): HeadShape {
  const v = (k: keyof Tune) => t[k] ?? 0;
  if (v('faceWidth')) h.rx = r3(h.rx * (1 + 0.08 * v('faceWidth')));
  if (v('faceLength')) h.ry = r3(h.ry * (1 + 0.07 * v('faceLength')));
  if (v('jawWidth')) h.jawN = r3(Math.min(0.62, Math.max(0, h.jawN - 0.12 * v('jawWidth'))));
  if (v('chinLength')) h.chinLow = r3(h.chinLow + 0.06 * v('chinLength'));
  if (v('foreheadHeight')) h.top = r3(1 + 0.06 * v('foreheadHeight'));
  if (v('cheekFull')) h.cheeks = r3(Math.max(0, h.cheeks + 0.35 * v('cheekFull')));
  // bone structure: the us-111 param + half the slider, kept in the param's range
  const s01 = ['browRidge', 'cheekbone', 'temple', 'underCheek', 'jawAngle', 'chinPad', 'chinCleft', 'smileFold'] as const;
  for (const k of s01) if (v(k)) h[k] = c01((h[k] ?? 0) + 0.5 * v(k));
  for (const k of ['cheekHeight', 'chinWidth'] as const) if (v(k)) h[k] = c11((h[k] ?? 0) + 0.5 * v(k));
  return h;
}

const r3 = (n: number) => Math.round(n * 10000) / 10000;

function baseHead(p: HeadP, faceTune: number, fem: number): HeadShape {
  const k = 1 + faceTune * 0.06;
  // stylised-adult face: a touch more oval, a slimmer jaw and a slightly longer chin than the
  // raw catalogue shape (every head shape keeps its own character)
  const h: HeadShape = { ...p, rx: p.rx * k * 0.98, ry: p.ry * (1 + faceTune * 0.03) * 1.03, rz: p.rz * k, jawN: Math.min(0.55, p.jawN + 0.07), chinLow: p.chinLow * 1.05 };
  // legacy variants without bone-structure params keep the plain surface
  if (p.cheekbone == null && p.browRidge == null && p.jawAngle == null) return h;
  const f = Math.min(1, Math.max(0, fem || 0)), m = 1 - f;
  h.browRidge = c01((p.browRidge ?? 0) * (0.7 + 0.6 * m));
  h.cheekbone = c01((p.cheekbone ?? 0) * (0.95 + 0.1 * f));
  h.cheekHeight = c11((p.cheekHeight ?? 0) + 0.3 * f - 0.1 * m);
  h.temple = c01(p.temple ?? 0);
  h.underCheek = c01((p.underCheek ?? 0) * (0.8 + 0.3 * m));
  h.jawAngle = c01((p.jawAngle ?? 0) * (0.6 + 0.6 * m));
  h.chinPad = c01((p.chinPad ?? 0) * (0.8 + 0.35 * m));
  h.chinWidth = c11((p.chinWidth ?? 0) + 0.15 * m - 0.2 * f);
  h.chinCleft = c01((p.chinCleft ?? 0) * (0.5 + 0.6 * m));
  h.smileFold = c01(p.smileFold ?? 0);
  h.fem = Math.round(f * 1000) / 1000;
  return h;
}
