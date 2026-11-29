/**
 * Iris variety (sumanova-us-118). `look.iris` is optional — undefined = the natural iris exactly as
 * us-116 renders it. Per-eye colours live in the colour keys `eyes` (left / both) and `eyesR` (right;
 * null = same); `eyesAcc` is the accent (rings, flecks, sectors, lens tints; null = derived).
 * Left / right are the AVATAR's own (s = +1 left, s = −1 right — the Face side convention).
 * Lenses are fun options: random looks and the selfie never pick one.
 */
export const IRIS_PATTERNS = ['natural', 'ring', 'flecks', 'sector', 'sunburst', 'limbal', 'cloudy'] as const;
export const IRIS_LENSES = ['none', 'galaxy', 'catslit', 'heart', 'star', 'flower', 'ring-glow', 'spiral', 'mirror', 'snow'] as const;
export const IRIS_EYES = ['both', 'left', 'right'] as const;
export type IrisPattern = (typeof IRIS_PATTERNS)[number];
export type IrisLens = (typeof IRIS_LENSES)[number];
export type IrisEye = (typeof IRIS_EYES)[number];

export interface Iris {
  pattern: IrisPattern;
  patternEye: IrisEye;
  /** strength / size of the ring, flecks, sector or cloudiness, 0 … 1 */
  amount: number;
  /** sector position around the iris, 0 … 1 */
  angle: number;
  lens: IrisLens;
  lensEye: IrisEye;
}

export const IRIS_LABEL: Record<IrisPattern | IrisLens | IrisEye, string> = {
  natural: 'Natural', ring: 'Ring', flecks: 'Flecks', sector: 'Sector', sunburst: 'Sunburst', limbal: 'Bold ring', cloudy: 'Cloudy',
  none: 'None', galaxy: 'Galaxy', catslit: 'Cat slit', heart: 'Heart', star: 'Star', flower: 'Flower', 'ring-glow': 'Glow ring',
  spiral: 'Spiral', mirror: 'Mirror', snow: 'Snow', both: 'Both eyes', left: 'Left eye', right: 'Right eye',
};

const c01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

export const DEFAULT_IRIS: Iris = { pattern: 'natural', patternEye: 'both', amount: 0.5, angle: 0.15, lens: 'none', lensEye: 'both' };

/** untrusted JSON → Iris, or undefined when it changes nothing (natural, no lens) */
export function normalizeIris(raw: unknown): Iris | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const i: Iris = {
    pattern: pick(r.pattern, IRIS_PATTERNS, 'natural'),
    patternEye: pick(r.patternEye, IRIS_EYES, 'both'),
    amount: c01(r.amount, DEFAULT_IRIS.amount),
    angle: c01(r.angle, DEFAULT_IRIS.angle),
    lens: pick(r.lens, IRIS_LENSES, 'none'),
    lensEye: pick(r.lensEye, IRIS_EYES, 'both'),
  };
  return i.pattern === 'natural' && i.lens === 'none' ? undefined : i;
}

/** shader codes (index in the lists above; 0 = natural / no lens) */
export const patternCode = (p: IrisPattern) => IRIS_PATTERNS.indexOf(p);
export const lensCode = (l: IrisLens) => IRIS_LENSES.indexOf(l);
const onEye = (e: IrisEye, s: number) => e === 'both' || (e === 'left' ? s > 0 : s < 0);

/** a stable 0…1 seed from strings (flecks scatter the same way in every render of a look) */
export function irisSeed(...parts: string[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

const hex2 = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
const mixHex = (a: string, b: string, t: number) => { const x = hex2(a), y = hex2(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

/** the accent used when `eyesAcc` is null: warm gold for rings / flecks / sunbursts, a lens's own tint */
export function autoAccent(main: string, iris: Iris | undefined, lens: IrisLens): string {
  if (lens === 'galaxy') return '#8a5cff';
  if (lens === 'ring-glow') return '#5ff0ff';
  if (lens === 'spiral') return '#ff5ca8';
  // strong enough to read in small thumbnails: a sector goes darker (brown), rings / flecks / sunbursts golden-light
  if (iris?.pattern === 'sector') return mixHex(main, '#5a3214', 0.8);
  return mixHex(main, '#f0c050', 0.85);
}

export interface IrisEyeUniforms { col: string; pattern: number; lens: number; acc: string; amount: number; angle: number; seed: number }

/** everything one eye's EyeMat needs (s = +1 left, −1 right) */
export function irisFor(s: number, iris: Iris | undefined, eyes: string, eyesR: string | null | undefined, eyesAcc: string | null | undefined): IrisEyeUniforms {
  const col = s < 0 ? eyesR ?? eyes : eyes;
  const pattern = iris && onEye(iris.patternEye, s) ? patternCode(iris.pattern) : 0;
  const lens = iris && iris.lens !== 'none' && onEye(iris.lensEye, s) ? lensCode(iris.lens) : 0;
  const acc = eyesAcc ?? autoAccent(col, iris, lens ? iris!.lens : 'none');
  return { col, pattern, lens, acc, amount: iris?.amount ?? 0, angle: iris?.angle ?? 0, seed: irisSeed(col, String(s), iris?.pattern ?? '') };
}
