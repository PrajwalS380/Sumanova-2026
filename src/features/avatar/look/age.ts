import type { TuneKey } from './config';

/**
 * Age, dimples and character lines (sumanova-us-114). Nothing is set by default; an age stage is
 * only a preset — choosing one writes explicit, editable values (lines, tune offsets). Wording is
 * age-positive: lines are character, not flaws.
 */
export const LINE_KEYS = ['forehead', 'frown', 'crow', 'smile', 'marionette', 'neck', 'ageSpots'] as const;
export type LineKey = (typeof LINE_KEYS)[number];
export type Lines = Record<LineKey, number>;

export type DimpleCheek = 'none' | 'left' | 'right' | 'both';
export interface Dimples { cheek: DimpleCheek; size: number; depth: number; height: number }

export const AGE_STAGES = ['teen', 'young', 'adult', 'mature', 'senior'] as const;
export type AgeStage = (typeof AGE_STAGES)[number];
export interface Age { stage: AgeStage; amount: number }

export const LINE_LABEL: Record<LineKey, string> = {
  forehead: 'Forehead', frown: 'Frown', crow: "Crow's feet", smile: 'Smile lines', marionette: 'Marionette', neck: 'Neck', ageSpots: 'Age spots',
};
export const AGE_LABEL: Record<AgeStage, string> = { teen: 'Teen', young: 'Young adult', adult: 'Adult', mature: 'Mature', senior: 'Senior' };

const zeroLines = (): Lines => ({ forehead: 0, frown: 0, crow: 0, smile: 0, marionette: 0, neck: 0, ageSpots: 0 });

/** each stage at amount 1 (amount scales within the stage) */
const STAGE: Record<AgeStage, { lines: Partial<Lines>; tune: Partial<Record<TuneKey, number>>; grey?: number }> = {
  teen: { lines: {}, tune: { jawAngle: -0.15 } },
  young: { lines: { crow: 0.08, smile: 0.1 }, tune: {} },
  adult: { lines: { forehead: 0.2, crow: 0.2, smile: 0.25, neck: 0.1 }, tune: {} },
  mature: { lines: { forehead: 0.45, frown: 0.3, crow: 0.45, smile: 0.5, marionette: 0.2, neck: 0.3, ageSpots: 0.15 }, tune: { jawAngle: -0.15, cheekbone: -0.15 }, grey: 0.4 },
  senior: { lines: { forehead: 0.7, frown: 0.45, crow: 0.7, smile: 0.7, marionette: 0.45, neck: 0.55, ageSpots: 0.35 }, tune: { jawAngle: -0.3, cheekbone: -0.3 }, grey: 0.75 },
};

/**
 * The explicit values an age stage stands for. `grey` is only OFFERED (the "Add grey hair" chip,
 * via us-110's Grey blend) — applying a stage never touches hair colour.
 */
export function agePreset(stage: AgeStage, amount = 1): { lines: Lines; tune: Partial<Record<TuneKey, number>>; grey: number | null } {
  const s = STAGE[stage], k = Math.min(1, Math.max(0, amount));
  const lines = zeroLines();
  for (const key of LINE_KEYS) lines[key] = Math.round((s.lines[key] ?? 0) * k * 1000) / 1000;
  const tune: Partial<Record<TuneKey, number>> = {};
  for (const [key, v] of Object.entries(s.tune)) tune[key as TuneKey] = Math.round((v ?? 0) * k * 1000) / 1000;
  return { lines, tune, grey: s.grey != null ? s.grey : null };
}

const n01 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const n11 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);

export function normalizeLines(raw: unknown): Lines | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out = zeroLines();
  for (const k of LINE_KEYS) out[k] = n01(r[k]);
  return LINE_KEYS.some((k) => out[k] > 0) ? out : undefined;
}

export function normalizeDimples(raw: unknown): Dimples | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const cheek = (['left', 'right', 'both'] as const).find((c) => c === r.cheek);
  if (!cheek) return undefined;
  return { cheek, size: typeof r.size === 'number' ? n01(r.size) : 0.5, depth: typeof r.depth === 'number' ? n01(r.depth) : 0.5, height: n11(r.height) };
}

export function normalizeAge(raw: unknown): Age | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!AGE_STAGES.includes(r.stage as AgeStage)) return undefined;
  return { stage: r.stage as AgeStage, amount: typeof r.amount === 'number' ? n01(r.amount) : 1 };
}

/** what the face's expression does to the lines (sumanova-us-114); us-181's rig will drive it later */
export interface ExprWeights { smile: number; laugh: number; surprise: number; frown: number; squint: number; /** one-sided squint (wink): −1 right … 1 left, 0 = both */ side: number }
const W = (o: Partial<ExprWeights>): ExprWeights => ({ smile: 0, laugh: 0, surprise: 0, frown: 0, squint: 0, side: 0, ...o });
export const EXPR_WEIGHTS: Record<string, ExprWeights> = {
  neutral: W({}),
  happy: W({ smile: 0.7, squint: 0.3 }),
  laughing: W({ smile: 1, laugh: 1, squint: 0.8 }),
  surprised: W({ surprise: 1 }),
  angry: W({ frown: 1 }),
  sad: W({ frown: 0.5 }),
  crying: W({ frown: 0.5, squint: 0.4 }),
  winking: W({ smile: 0.6, squint: 0.7, side: 1 }),
  blushing: W({ smile: 0.6, squint: 0.2 }),
  sleeping: W({ squint: 0.6 }),
  tongue: W({ smile: 0.4 }),
};
export const exprWeights = (e: string): ExprWeights => EXPR_WEIGHTS[e] ?? W({});
