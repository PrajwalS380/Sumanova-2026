import { SKIN_DEPTHS, UNDERTONES, type Undertone } from './palettes';

/**
 * Skin selection and skin details (sumanova-us-113). `Look.skin` (hex) stays the single colour every
 * renderer uses; `skinSel` only restores the picker (depth + undertone + fine nudge). Marks are opt-in:
 * nothing is added by default, and no mark is presented as a flaw.
 */
export interface SkinSel { depth: number; under: Undertone; fine?: { h: number; l: number } }

export type MarkKind = 'freckles' | 'mole' | 'beautySpot' | 'birthmark' | 'vitiligo' | 'scar' | 'flush';
export const MARK_KINDS: MarkKind[] = ['freckles', 'mole', 'beautySpot', 'birthmark', 'vitiligo', 'scar', 'flush'];
export const MAX_MARKS = 24;

export interface SkinMark {
  k: MarkKind;
  /** head-local (head) or bind-pose body point — tap-placed marks; preset spots use `area` instead */
  at?: [number, number, number];
  space: 'head' | 'body';
  /** 0 … 1 */
  size: number;
  /** 0 … 1 (opacity / density / strength) */
  amount: number;
  /** mark colour (moles, birthmarks, scars); default from the kind */
  tone?: string;
  /** an area (freckles, vitiligo, flush) or a preset spot (beauty spot, scar) — see AREAS */
  area?: string;
  /** mirror onto the other side */
  sym?: boolean;
}

/** areas / preset spots each kind understands (head space unless listed under body) */
export const AREAS: Record<MarkKind, { head: string[]; body: string[] }> = {
  freckles: { head: ['noseCheeks', 'face'], body: ['shoulders'] },
  mole: { head: [], body: [] },
  beautySpot: { head: ['lipL', 'lipR', 'cheekbone', 'chin', 'underEye'], body: [] },
  birthmark: { head: [], body: [] },
  vitiligo: { head: ['eyes', 'mouth', 'face'], body: ['hands', 'arms', 'body'] },
  scar: { head: ['brow', 'cheek', 'chin', 'lip', 'forehead'], body: [] },
  flush: { head: ['cheeks', 'nose', 'underEye', 'underEyeCool'], body: [] },
};

export const MARK_LABEL: Record<MarkKind, string> = {
  freckles: 'Freckles', mole: 'Mole', beautySpot: 'Beauty spot', birthmark: 'Birthmark', vitiligo: 'Vitiligo', scar: 'Scar', flush: 'Rosy flush',
};

/** ≥ 5 ready options per kind (the "Skin details" grid); point kinds without an area are tap-placed */
export const MARK_OPTIONS: Record<MarkKind, { name: string; mark: Omit<SkinMark, 'k'> }[]> = {
  freckles: [
    { name: 'Light dusting', mark: { space: 'head', area: 'noseCheeks', size: 0.35, amount: 0.35 } },
    { name: 'Nose & cheeks', mark: { space: 'head', area: 'noseCheeks', size: 0.5, amount: 0.6 } },
    { name: 'Dense', mark: { space: 'head', area: 'noseCheeks', size: 0.55, amount: 0.9 } },
    { name: 'Whole face', mark: { space: 'head', area: 'face', size: 0.45, amount: 0.55 } },
    { name: 'Shoulders & arms', mark: { space: 'body', area: 'shoulders', size: 0.5, amount: 0.6 } },
  ],
  mole: [
    { name: 'Small', mark: { space: 'head', at: [0.12, -0.14, 0.31], size: 0.25, amount: 0.8 } },
    { name: 'Medium', mark: { space: 'head', at: [-0.15, -0.06, 0.29], size: 0.45, amount: 0.85 } },
    { name: 'Dark', mark: { space: 'head', at: [0.06, -0.24, 0.3], size: 0.3, amount: 1, tone: '#2a1712' } },
    { name: 'Raised', mark: { space: 'head', at: [-0.1, -0.2, 0.3], size: 0.5, amount: 0.9 } },
    { name: 'Soft brown', mark: { space: 'head', at: [0.17, 0.05, 0.27], size: 0.6, amount: 0.5, tone: '#7a4a32' } },
  ],
  beautySpot: [
    { name: 'Above lip, left', mark: { space: 'head', area: 'lipL', size: 0.3, amount: 0.95 } },
    { name: 'Above lip, right', mark: { space: 'head', area: 'lipR', size: 0.3, amount: 0.95 } },
    { name: 'Cheekbone', mark: { space: 'head', area: 'cheekbone', size: 0.3, amount: 0.95 } },
    { name: 'Chin', mark: { space: 'head', area: 'chin', size: 0.3, amount: 0.95 } },
    { name: 'Under the eye', mark: { space: 'head', area: 'underEye', size: 0.26, amount: 0.95 } },
  ],
  birthmark: [
    { name: 'Café-au-lait, small', mark: { space: 'head', at: [0.16, -0.12, 0.27], size: 0.35, amount: 0.55, tone: '#b07a52' } },
    { name: 'Café-au-lait, large', mark: { space: 'head', at: [-0.14, 0.08, 0.27], size: 0.7, amount: 0.5, tone: '#b07a52' } },
    { name: 'Port-wine, small', mark: { space: 'head', at: [0.15, -0.05, 0.28], size: 0.45, amount: 0.55, tone: '#9a2a3a' } },
    { name: 'Port-wine, large', mark: { space: 'head', at: [-0.12, -0.1, 0.29], size: 0.85, amount: 0.5, tone: '#9a2a3a' } },
    { name: 'Pale patch', mark: { space: 'head', at: [0.05, 0.14, 0.3], size: 0.55, amount: 0.45, tone: '#f2e2d6' } },
  ],
  vitiligo: [
    { name: 'Around the eyes', mark: { space: 'head', area: 'eyes', size: 0.5, amount: 0.6, sym: true } },
    { name: 'Around the mouth', mark: { space: 'head', area: 'mouth', size: 0.5, amount: 0.6, sym: true } },
    { name: 'Face', mark: { space: 'head', area: 'face', size: 0.5, amount: 0.45 } },
    { name: 'Hands', mark: { space: 'body', area: 'hands', size: 0.5, amount: 0.55, sym: true } },
    { name: 'Arms', mark: { space: 'body', area: 'arms', size: 0.5, amount: 0.5 } },
    { name: 'Whole body', mark: { space: 'body', area: 'body', size: 0.5, amount: 0.4 } },
  ],
  scar: [
    { name: 'Brow slit', mark: { space: 'head', area: 'brow', size: 0.4, amount: 0.7 } },
    { name: 'Cheek', mark: { space: 'head', area: 'cheek', size: 0.6, amount: 0.6 } },
    { name: 'Chin', mark: { space: 'head', area: 'chin', size: 0.45, amount: 0.6 } },
    { name: 'Lip', mark: { space: 'head', area: 'lip', size: 0.35, amount: 0.6 } },
    { name: 'Forehead', mark: { space: 'head', area: 'forehead', size: 0.6, amount: 0.55, tone: '#6a3a2c' } },
  ],
  flush: [
    { name: 'Rosy cheeks', mark: { space: 'head', area: 'cheeks', size: 0.5, amount: 0.45 } },
    { name: 'Strong flush', mark: { space: 'head', area: 'cheeks', size: 0.65, amount: 0.8 } },
    { name: 'Rosy nose', mark: { space: 'head', area: 'nose', size: 0.5, amount: 0.55 } },
    { name: 'Under-eye, warm', mark: { space: 'head', area: 'underEye', size: 0.5, amount: 0.5 } },
    { name: 'Under-eye, cool', mark: { space: 'head', area: 'underEyeCool', size: 0.5, amount: 0.5 } },
  ],
};

const num01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export function normalizeSkinSel(raw: unknown): SkinSel | undefined {
  const r = raw as Partial<SkinSel> | null | undefined;
  if (!r || typeof r !== 'object' || typeof r.depth !== 'number' || !UNDERTONES.includes(r.under as Undertone)) return undefined;
  const out: SkinSel = { depth: Math.round(Math.min(SKIN_DEPTHS - 1, Math.max(0, r.depth))), under: r.under as Undertone };
  const f = r.fine as { h?: unknown; l?: unknown } | undefined;
  if (f && typeof f === 'object') {
    const c = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
    if (c(f.h) || c(f.l)) out.fine = { h: c(f.h), l: c(f.l) };
  }
  return out;
}

export function normalizeMarks(raw: unknown): SkinMark[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SkinMark[] = [];
  for (const m of raw) {
    if (out.length >= MAX_MARKS) break;
    const r = (m ?? {}) as Record<string, unknown>;
    const k = r.k as MarkKind;
    if (!MARK_KINDS.includes(k)) continue;
    const space = r.space === 'body' ? 'body' : 'head';
    const mark: SkinMark = { k, space, size: num01(r.size, 0.5), amount: num01(r.amount, 0.6) };
    if (Array.isArray(r.at) && r.at.length === 3 && r.at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 3)) mark.at = r.at as [number, number, number];
    if (isHex(r.tone)) mark.tone = r.tone;
    if (typeof r.area === 'string' && AREAS[k][space].includes(r.area)) mark.area = r.area;
    if (r.sym === true) mark.sym = true;
    // a mark needs a place: a point or a known area
    if (!mark.at && !mark.area) continue;
    out.push(mark);
  }
  return out.length ? out : undefined;
}
