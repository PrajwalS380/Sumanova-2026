/**
 * Makeup studio (sumanova-us-115): `look.makeup` is optional — undefined means today's look exactly
 * (colour.shadow / blush / liner / lips keep working and are the defaults of the new controls).
 * Makeup is for everyone; cultural looks (kajal, bindi, sindoor) are first-class; nothing is applied
 * by default. `lips` is reserved for us-130 (lip finishes).
 */
export const FINISHES = ['natural', 'matte', 'dewy', 'glow'] as const;
export const BLUSH_STYLES = ['apples', 'lifted', 'draped', 'nose'] as const;
export const SHADOW_STYLES = ['lid', 'crease', 'smoky', 'cutcrease', 'halo', 'graphic', 'wash'] as const;
export const LINER_STYLES = ['none', 'tight', 'classic', 'wing', 'cat', 'double', 'graphic', 'smudged'] as const;
export const BINDI_SHAPES = ['none', 'dot', 'drop', 'long', 'crescent', 'stone', 'tilak'] as const;
export const GLITTER_AREAS = ['none', 'lids', 'cheekbones', 'freckles', 'temples'] as const;
/** 12 original face-paint designs (no brand, team or club logos); index + 1 = shader code */
export const PAINT_DESIGNS = ['tricolour', 'teamStripes', 'holi', 'rangoli', 'diya', 'hearts', 'stars', 'dots', 'whiskers', 'butterfly', 'bolt', 'sunMoon'] as const;

export type Finish = (typeof FINISHES)[number];
export type BlushStyle = (typeof BLUSH_STYLES)[number];
export type ShadowStyle = (typeof SHADOW_STYLES)[number];
export type LinerStyle = (typeof LINER_STYLES)[number];
export type BindiShape = (typeof BINDI_SHAPES)[number];
export type GlitterArea = (typeof GLITTER_AREAS)[number];
export type PaintDesign = (typeof PAINT_DESIGNS)[number];

export interface Makeup {
  finish?: Finish;
  contour?: number;
  highlight?: number;
  shimmer?: number;
  blush?: { style: BlushStyle; amount: number };
  eyeshadow?: { style: ShadowStyle; c1?: string; c2?: string; amount: number; shimmer: number };
  liner?: { style: LinerStyle; color?: string; thick: number };
  kajal?: { upper: number; lower: number; smudge: number; color: string };
  bindi?: { shape: BindiShape; color: string; size: number; y: number };
  sindoor?: number;
  gems?: { at: [number, number, number]; size: number; color: string }[];
  glitter?: { area: GlitterArea; amount: number; color: string };
  paint?: { design: PaintDesign | 'none'; c1: string; c2: string; c3: string; amount: number };
  /** reserved for us-130 (lip finishes) — kept as-is, never written here */
  lips?: unknown;
}

export const MAX_GEMS = 12;

export const MAKEUP_LABEL = {
  natural: 'Natural', matte: 'Matte', dewy: 'Dewy', glow: 'Glow',
  apples: 'Apples', lifted: 'Lifted', draped: 'Draped', nose: 'Across the nose',
  lid: 'Lid', crease: 'Crease', smoky: 'Smoky', cutcrease: 'Cut crease', halo: 'Halo', graphic: 'Graphic', wash: 'Wash',
  none: 'None', tight: 'Tightline', classic: 'Classic', wing: 'Wing', cat: 'Cat eye', double: 'Double wing', smudged: 'Smudged',
  dot: 'Dot', drop: 'Drop', long: 'Long', crescent: 'Crescent', stone: 'Stone', tilak: 'Tilak',
  lids: 'Lids', cheekbones: 'Cheekbones', freckles: 'Freckle dots', temples: 'Temples',
  tricolour: 'Tricolour stripes', teamStripes: 'Team stripes', holi: 'Holi colours', rangoli: 'Rangoli dots', diya: 'Diya',
  hearts: 'Hearts', stars: 'Stars', dots: 'Colour dots', whiskers: 'Whiskers', butterfly: 'Butterfly', bolt: 'Lightning', sunMoon: 'Sun & moon',
} as const;

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const c01 = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const c11 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);
const hex = (v: unknown, d: string) => (isHex(v) ? v : d);

export function normalizeMakeup(raw: unknown): Makeup | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const o = (k: string) => (r[k] && typeof r[k] === 'object' ? (r[k] as Record<string, unknown>) : null);
  const m: Makeup = {};
  const finish = pick(r.finish, FINISHES);
  if (finish && finish !== 'natural') m.finish = finish;
  if (c01(r.contour) > 0) m.contour = c01(r.contour);
  if (c01(r.highlight) > 0) m.highlight = c01(r.highlight);
  if (c01(r.shimmer) > 0) m.shimmer = c01(r.shimmer);
  const b = o('blush');
  if (b && pick(b.style, BLUSH_STYLES) && c01(b.amount) > 0) m.blush = { style: pick(b.style, BLUSH_STYLES)!, amount: c01(b.amount) };
  const e = o('eyeshadow');
  if (e && pick(e.style, SHADOW_STYLES) && c01(e.amount) > 0) {
    m.eyeshadow = { style: pick(e.style, SHADOW_STYLES)!, amount: c01(e.amount), shimmer: c01(e.shimmer) };
    if (isHex(e.c1)) m.eyeshadow.c1 = e.c1;
    if (isHex(e.c2)) m.eyeshadow.c2 = e.c2;
  }
  const l = o('liner');
  if (l && pick(l.style, LINER_STYLES) && l.style !== 'none') {
    m.liner = { style: pick(l.style, LINER_STYLES)!, thick: c01(l.thick, 0.5) };
    if (isHex(l.color)) m.liner.color = l.color;
  }
  const k = o('kajal');
  if (k && (c01(k.upper) > 0 || c01(k.lower) > 0)) m.kajal = { upper: c01(k.upper), lower: c01(k.lower), smudge: c01(k.smudge), color: hex(k.color, '#141010') };
  const bi = o('bindi');
  if (bi && pick(bi.shape, BINDI_SHAPES) && bi.shape !== 'none') m.bindi = { shape: pick(bi.shape, BINDI_SHAPES)!, color: hex(bi.color, '#b3121f'), size: c01(bi.size, 0.5), y: c11(bi.y) };
  if (c01(r.sindoor) > 0) m.sindoor = c01(r.sindoor);
  if (Array.isArray(r.gems)) {
    const gems = r.gems
      .filter((g): g is { at: [number, number, number]; size?: unknown; color?: unknown } => !!g && Array.isArray((g as { at?: unknown }).at) && (g as { at: unknown[] }).at.length === 3 && (g as { at: unknown[] }).at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1))
      .slice(0, MAX_GEMS)
      .map((g) => ({ at: g.at, size: c01(g.size, 0.5), color: hex(g.color, '#e8f4ff') }));
    if (gems.length) m.gems = gems;
  }
  const gl = o('glitter');
  if (gl && pick(gl.area, GLITTER_AREAS) && gl.area !== 'none' && c01(gl.amount) > 0) m.glitter = { area: pick(gl.area, GLITTER_AREAS)!, amount: c01(gl.amount), color: hex(gl.color, '#fff3d6') };
  const p = o('paint');
  if (p && pick(p.design, PAINT_DESIGNS) && c01(p.amount) > 0) m.paint = { design: pick(p.design, PAINT_DESIGNS)!, c1: hex(p.c1, '#ff8a1f'), c2: hex(p.c2, '#ffffff'), c3: hex(p.c3, '#138a36'), amount: c01(p.amount) };
  if (r.lips !== undefined) m.lips = r.lips;
  return Object.keys(m).length ? m : undefined;
}

/** one-tap looks: each replaces only the makeup fields (one undo step), everything stays editable */
export const MAKEUP_PRESETS: { id: string; name: string; makeup: Makeup | undefined }[] = [
  { id: 'everyday', name: 'Everyday', makeup: { blush: { style: 'apples', amount: 0.35 }, liner: { style: 'tight', thick: 0.4 }, eyeshadow: { style: 'wash', amount: 0.3, shimmer: 0 } } },
  { id: 'office', name: 'Office', makeup: { finish: 'matte', contour: 0.3, blush: { style: 'lifted', amount: 0.3 }, eyeshadow: { style: 'crease', amount: 0.5, shimmer: 0, c1: '#8a6450' }, liner: { style: 'classic', thick: 0.4 } } },
  { id: 'party', name: 'Party', makeup: { finish: 'glow', highlight: 0.6, shimmer: 0.5, eyeshadow: { style: 'smoky', amount: 0.75, shimmer: 0.4, c1: '#3a2a3e' }, liner: { style: 'wing', thick: 0.6 }, blush: { style: 'draped', amount: 0.4 } } },
  { id: 'bold', name: 'Bold', makeup: { eyeshadow: { style: 'cutcrease', amount: 0.8, shimmer: 0.2, c1: '#5b2a7a', c2: '#f2d9b0' }, liner: { style: 'graphic', thick: 0.7 }, contour: 0.4 } },
  { id: 'bridal', name: 'Bridal – Indian', makeup: { finish: 'glow', contour: 0.4, highlight: 0.5, shimmer: 0.4, blush: { style: 'lifted', amount: 0.4 }, eyeshadow: { style: 'cutcrease', amount: 0.85, shimmer: 0.6, c1: '#8a1a24', c2: '#d9a441' }, liner: { style: 'wing', thick: 0.7 }, kajal: { upper: 0.8, lower: 0.9, smudge: 0.3, color: '#141010' }, bindi: { shape: 'stone', color: '#b3121f', size: 0.55, y: 0 }, sindoor: 0.8, gems: [{ at: [0.11, 0.07, 0.31], size: 0.4, color: '#f4e7c6' }, { at: [-0.11, 0.07, 0.31], size: 0.4, color: '#f4e7c6' }] } },
  { id: 'festival', name: 'Festival', makeup: { glitter: { area: 'cheekbones', amount: 0.7, color: '#ffe08a' }, paint: { design: 'holi', c1: '#ff3d8b', c2: '#ffd23f', c3: '#2ec4b6', amount: 0.8 }, eyeshadow: { style: 'halo', amount: 0.5, shimmer: 0.7, c1: '#d14fa0', c2: '#ffd23f' } } },
  { id: 'sports', name: 'Sports day', makeup: { paint: { design: 'teamStripes', c1: '#1f5fd1', c2: '#ffffff', c3: '#1f5fd1', amount: 0.9 } } },
  { id: 'none', name: 'No makeup', makeup: undefined },
];
