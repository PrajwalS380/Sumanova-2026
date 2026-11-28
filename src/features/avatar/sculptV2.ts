import type { HeadShape } from './sculpt';
import type { HeadP } from './look/face';

const c01 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
const c11 = (v: number) => Math.round(Math.min(1, Math.max(-1, v)) * 1000) / 1000;

/**
 * Build a HeadShape from a v2 head variant plus the overall face-scale tune (-1 … 1) and the body's
 * femininity (`fem`, 0 masculine … 1 feminine, from BodyP.fem). The bone structure is blended, not
 * switched: masculine faces get a stronger brow ridge, jaw corner and chin; feminine faces higher,
 * softer cheekbones, a softer jaw and a smaller brow ridge. The final values travel in the HeadShape
 * (they are part of the head / hair job keys).
 */
export function headFromParams(p: HeadP, faceTune = 0, fem = 0): HeadShape {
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
