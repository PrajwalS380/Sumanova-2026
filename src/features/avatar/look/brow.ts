/**
 * Brow grooming and motion data (sumanova-us-119). `look.browStyle` is optional — undefined = natural groom,
 * the default fill. Shape lives in the tune keys (TUNE_BROW in config.ts); motion is driven per side.
 */
export const BROW_GROOMS = ['natural', 'brushed', 'feathered', 'sleek', 'bushy', 'defined'] as const;
export type BrowGroom = (typeof BROW_GROOMS)[number];
export interface BrowStyle { groom: BrowGroom; fill: number }
export const DEFAULT_BROW_STYLE: BrowStyle = { groom: 'natural', fill: 0.3 };
export const BROW_GROOM_LABEL: Record<BrowGroom, string> = {
  natural: 'Natural', brushed: 'Brushed up', feathered: 'Feathered', sleek: 'Sleek', bushy: 'Bushy', defined: 'Defined',
};

export function normalizeBrowStyle(raw: unknown): BrowStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const groom = BROW_GROOMS.includes(r.groom as BrowGroom) ? (r.groom as BrowGroom) : 'natural';
  const fill = typeof r.fill === 'number' && Number.isFinite(r.fill) ? Math.min(1, Math.max(0, r.fill)) : DEFAULT_BROW_STYLE.fill;
  return groom === 'natural' && fill === DEFAULT_BROW_STYLE.fill ? undefined : { groom, fill };
}

/** per-side brow motion: raise (whole brow), inner (the head end), squeeze (heads pulled together), −1 … 1 */
export interface BrowMove { raise: number; inner: number; squeeze: number }
export const still = (): BrowMove => ({ raise: 0, inner: 0, squeeze: 0 });

/**
 * Default driver until the facial rig (us-181): the expression → brow pose for the avatar's right (R, s = −1)
 * and left (L, s = +1). Winking closes the LEFT eye (Face.tsx), so the right brow lifts.
 */
export const BROW_EXPR: Record<string, { R: BrowMove; L: BrowMove }> = {
  neutral: { R: still(), L: still() },
  happy: { R: { raise: 0.2, inner: 0, squeeze: 0 }, L: { raise: 0.2, inner: 0, squeeze: 0 } },
  laughing: { R: { raise: 0.2, inner: 0, squeeze: 0 }, L: { raise: 0.2, inner: 0, squeeze: 0 } },
  surprised: { R: { raise: 1, inner: 0, squeeze: 0 }, L: { raise: 1, inner: 0, squeeze: 0 } },
  angry: { R: { raise: 0, inner: -1, squeeze: 0.6 }, L: { raise: 0, inner: -1, squeeze: 0.6 } },
  sad: { R: { raise: 0, inner: 0.8, squeeze: 0.2 }, L: { raise: 0, inner: 0.8, squeeze: 0.2 } },
  crying: { R: { raise: 0, inner: 0.8, squeeze: 0.3 }, L: { raise: 0, inner: 0.8, squeeze: 0.3 } },
  winking: { R: { raise: 0.3, inner: 0, squeeze: 0 }, L: { raise: -0.2, inner: 0, squeeze: 0 } },
  blushing: { R: { raise: 0.1, inner: 0.3, squeeze: 0 }, L: { raise: 0.1, inner: 0.3, squeeze: 0 } },
  sleeping: { R: { raise: -0.3, inner: 0, squeeze: 0 }, L: { raise: -0.3, inner: 0, squeeze: 0 } },
  tongue: { R: { raise: 0.3, inner: 0, squeeze: 0 }, L: { raise: 0.3, inner: 0, squeeze: 0 } },
  /** one-brow raise (harness / mood mixer, us-182) — not a saved Expression */
  sceptical: { R: { raise: 0.9, inner: -0.2, squeeze: 0 }, L: { raise: -0.15, inner: -0.3, squeeze: 0.1 } },
};
export const browPose = (e: string) => BROW_EXPR[e] ?? BROW_EXPR.neutral;
