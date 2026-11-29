import type { AvatarConfig as V1 } from '../config';
import { SKIN, HAIR, EYES, BROWS as BROW_COLS, LIPS, CLOTH } from './palettes';
import { HEADS, EYE_SHAPES, LASHES, BROWS, NOSES, MOUTHS, EARS, BODIES, BEARDS } from './face';
import { HAIRSTYLES, hairId, normalizeHairTune, type HairTune } from './hair';
import { TOPS, OUTERWEAR, BOTTOMS, DRESSES, SHOES, SOCKS, BAGS, HATS, GLASSES } from './fashion';
import { EAR_PIERCINGS, NOSE_PIERCINGS, BROW_PIERCINGS, LIP_PIERCINGS, TONGUE_PIERCINGS, HEARING, HEAD_EXTRAS } from './extras';
import type { Variant } from './face';
import { isHidden } from './hidden';
import { normalizeMakeup, type Makeup } from './makeup';
import { normalizeIris, type Iris } from './iris';
import { normalizeBrowStyle, type BrowStyle } from './brow';
import { normalizeEyeLid, type EyeLid } from './lid';
import { normalizeAge, normalizeDimples, normalizeLines, type Age, type Dimples, type Lines } from './age';
import { normalizeMarks, normalizeSkinSel, type SkinMark, type SkinSel } from './skin';
import { HAIR_ACCESSORIES, ANCHOR_KINDS, hairAnchors, accAnchor, type AnchorK } from './hairAcc';

export type Expression = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'laughing' | 'crying' | 'winking' | 'blushing' | 'sleeping' | 'tongue';
export type Pose = 'standing' | 'sitting' | 'dancing' | 'waving' | 'walking' | 'thumbsup' | 'celebrating' | 'pointing' | 'peace' | 'crossed' | 'pockets';

/** Every pickable slot. `null` means "none" for optional slots. */
export const SLOTS = {
  head: HEADS, eyes: EYE_SHAPES, lashes: LASHES, brows: BROWS, nose: NOSES, mouth: MOUTHS, ears: EARS, body: BODIES,
  hair: HAIRSTYLES, beard: BEARDS,
  /** hair accessories (sumanova-us-110): two can be worn at once */
  hairAcc1: HAIR_ACCESSORIES, hairAcc2: HAIR_ACCESSORIES,
  earL: EAR_PIERCINGS, earR: EAR_PIERCINGS, nosePierce: NOSE_PIERCINGS, browPierce: BROW_PIERCINGS, lipPierce: LIP_PIERCINGS, tonguePierce: TONGUE_PIERCINGS,
  hearingL: HEARING, hearingR: HEARING, headExtra: HEAD_EXTRAS,
  top: TOPS, outer: OUTERWEAR, bottom: BOTTOMS, dress: DRESSES, shoes: SHOES, socks: SOCKS, bag: BAGS, hat: HATS, glasses: GLASSES,
} as const satisfies Record<string, Variant<unknown>[]>;
export type Slot = keyof typeof SLOTS;
export type SlotParams<S extends Slot> = (typeof SLOTS)[S][number]['p'];

/** Colour keys a user can change. */
export const COLOR_KEYS = ['hair', 'hairMid', 'hairTip', 'hairHi', 'hairDeco', 'hairAcc1', 'hairAcc2', 'eyes', 'brows', 'beard', 'lips', 'shadow', 'blush', 'liner', 'top', 'outer', 'bottom', 'dress', 'shoes', 'socks', 'bag', 'hat', 'eyesR', 'eyesAcc', 'lashes'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

/**
 * Face sliders (sumanova-us-112), all −1 … 1, 0 = the face exactly as before. ONE list: later stories
 * append their keys (ears, brows, nose shape, lips) here. Shape + structure keys reshape the head
 * (sculptV2 headFromParams); placement keys move features (render/faceLayout.ts).
 */
export const TUNE_SHAPE = ['face', 'faceWidth', 'faceLength', 'jawWidth', 'chinLength', 'foreheadHeight', 'cheekFull'] as const;
export const TUNE_STRUCTURE = ['browRidge', 'cheekbone', 'cheekHeight', 'temple', 'underCheek', 'jawAngle', 'chinPad', 'chinWidth', 'chinCleft', 'smileFold'] as const;
export const TUNE_PLACEMENT = ['eyeSize', 'eyeGap', 'eyeHeight', 'eyeTilt', 'eyeSizeAsym', 'eyeHeightAsym', 'noseHeight', 'noseSize', 'mouthHeight', 'mouthWidth', 'mouthSize'] as const;
/** brow shape (sumanova-us-119): rendered only (render/brows.ts browCurve), never a re-sculpt */
export const TUNE_BROW = ['browHeight', 'browGap', 'browArch', 'browArchPos', 'browThick', 'browLength', 'browTail', 'browAngle', 'browInner'] as const;
/** lids, lashes and under-eyes (sumanova-us-120): lid / lash keys render only; underEyeAmount re-sculpts (head job) */
export const TUNE_LID = ['lidCrease', 'lidHood', 'lidThick', 'lidOpen', 'lashLength', 'lashCurl', 'lashVolume', 'lashMascara', 'underEyeAmount'] as const;
export const TUNE_KEYS = [...TUNE_SHAPE, ...TUNE_STRUCTURE, ...TUNE_PLACEMENT, ...TUNE_BROW, ...TUNE_LID] as const;
export type TuneKey = (typeof TUNE_KEYS)[number];
export type Tune = Record<TuneKey, number>;
/** a tune with every key at 0 */
export const zeroTune = (): Tune => Object.fromEntries(TUNE_KEYS.map((k) => [k, 0])) as Tune;
/** keys that change the head shape (a re-sculpt: head, hair, beard, hat shells) */
export const SCULPT_TUNE_KEYS: TuneKey[] = [...TUNE_SHAPE, ...TUNE_STRUCTURE, 'noseHeight', 'noseSize', 'underEyeAmount'];

export interface Look {
  v: 2;
  skin: string;
  pick: Partial<Record<Slot, number | null>>;
  color: Partial<Record<ColorKey, string | null>>;
  tune: Tune; // -1 … 1 each (sumanova-us-112)
  /** per-avatar hair adjustments on top of the chosen style */
  hair?: HairTune;
  /** where each hair accessory sits, when its kind allows more than one place (sumanova-us-110) */
  accAt?: { hairAcc1?: AnchorK; hairAcc2?: AnchorK };
  /** the skin picker's depth / undertone / fine nudge (sumanova-us-113); `skin` stays the colour used */
  skinSel?: SkinSel;
  /** skin details: freckles, moles, beauty spots, birthmarks, vitiligo, scars, flush (opt-in, ≤ 24) */
  skinMarks?: SkinMark[];
  /** character lines, 0 … 1 each (sumanova-us-114; opt-in) */
  lines?: Lines;
  /** cheek dimples: a soft dent in the face surface + shading that appears with a smile */
  dimples?: Dimples;
  /** the age stage chosen in the studio (only restores the UI — values live in lines / tune) */
  age?: Age;
  /** makeup studio (sumanova-us-115); undefined = today's look exactly */
  makeup?: Makeup;
  /** iris pattern + fun lens (sumanova-us-118); undefined = the natural iris. Colours: eyes (left / both), eyesR, eyesAcc */
  iris?: Iris;
  /** brow grooming + fill (sumanova-us-119); undefined = natural */
  browStyle?: BrowStyle;
  /** lid type + under-eye (sumanova-us-120); undefined = auto (from the eye variant), flat under-eyes */
  eyeLid?: EyeLid;
  expression: Expression;
  pose: Pose;
}

/** Optional slots that can be removed with "Deselect". */
export const OPTIONAL: Slot[] = ['hair', 'hairAcc1', 'hairAcc2', 'beard', 'lashes', 'earL', 'earR', 'nosePierce', 'browPierce', 'lipPierce', 'tonguePierce', 'hearingL', 'hearingR', 'headExtra', 'top', 'outer', 'bottom', 'dress', 'socks', 'bag', 'hat', 'glasses', 'shoes'];

export const DEFAULT_LOOK: Look = {
  v: 2,
  skin: SKIN[34],
  pick: { head: 0, eyes: 0, lashes: 0, brows: 11, nose: 10, mouth: 0, ears: 10, body: 22, hair: 21, beard: null, top: 0, outer: null, bottom: 0, dress: null, shoes: 0, socks: null, bag: null, hat: null, glasses: null },
  color: { hair: HAIR[3], hairTip: null, eyes: EYES[3], brows: BROW_COLS[2], beard: HAIR[2], lips: LIPS[0], shadow: null, blush: null, liner: null },
  tune: zeroTune(),
  expression: 'happy',
  pose: 'standing',
};

export function variant<S extends Slot>(look: Look, slot: S): (typeof SLOTS)[S][number] | null {
  const id = look.pick[slot];
  if (id == null) return null;
  const list = SLOTS[slot] as readonly Variant<unknown>[];
  return (list[id] ?? null) as (typeof SLOTS)[S][number] | null;
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const EXPRESSIONS: Expression[] = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'laughing', 'crying', 'winking', 'blushing', 'sleeping', 'tongue'];
const POSES: Pose[] = ['standing', 'sitting', 'dancing', 'waving', 'walking', 'thumbsup', 'celebrating', 'pointing', 'peace', 'crossed', 'pockets'];

/** Validate untrusted JSON (from the server) into a Look, migrating v1 configs. */
export function normalizeLook(raw: unknown): Look {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.v !== 2) return fromV1(raw as V1);
  const pick: Look['pick'] = {};
  const rp = (r.pick ?? {}) as Record<string, unknown>;
  for (const s of Object.keys(SLOTS) as Slot[]) {
    const v = rp[s];
    if (v === null && OPTIONAL.includes(s)) pick[s] = null;
    else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < SLOTS[s].length) pick[s] = v;
    else pick[s] = DEFAULT_LOOK.pick[s] ?? (OPTIONAL.includes(s) ? null : 0);
  }
  const color: Look['color'] = {};
  const rc = (r.color ?? {}) as Record<string, unknown>;
  for (const k of COLOR_KEYS) color[k] = isHex(rc[k]) ? (rc[k] as string) : rc[k] === null ? null : (DEFAULT_LOOK.color[k] ?? null);
  const t = (r.tune ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  return {
    v: 2,
    skin: isHex(r.skin) ? r.skin : DEFAULT_LOOK.skin,
    pick,
    color,
    tune: Object.fromEntries(TUNE_KEYS.map((k) => [k, num(t[k])])) as Tune,
    hair: normalizeHairTune(r.hair),
    ...accAtOf(r.accAt),
    ...(normalizeSkinSel(r.skinSel) ? { skinSel: normalizeSkinSel(r.skinSel) } : {}),
    ...(normalizeMarks(r.skinMarks) ? { skinMarks: normalizeMarks(r.skinMarks) } : {}),
    ...(normalizeLines(r.lines) ? { lines: normalizeLines(r.lines) } : {}),
    ...(normalizeDimples(r.dimples) ? { dimples: normalizeDimples(r.dimples) } : {}),
    ...(normalizeAge(r.age) ? { age: normalizeAge(r.age) } : {}),
    ...(normalizeMakeup(r.makeup) ? { makeup: normalizeMakeup(r.makeup) } : {}),
    ...(normalizeIris(r.iris) ? { iris: normalizeIris(r.iris) } : {}),
    ...(normalizeBrowStyle(r.browStyle) ? { browStyle: normalizeBrowStyle(r.browStyle) } : {}),
    ...(normalizeEyeLid(r.eyeLid) ? { eyeLid: normalizeEyeLid(r.eyeLid) } : {}),
    expression: EXPRESSIONS.includes(r.expression as Expression) ? (r.expression as Expression) : 'happy',
    pose: POSES.includes(r.pose as Pose) ? (r.pose as Pose) : 'standing',
  };
}

function accAtOf(raw: unknown): Pick<Look, 'accAt'> {
  const a = (raw ?? {}) as Record<string, unknown>;
  const out: NonNullable<Look['accAt']> = {};
  for (const k of ['hairAcc1', 'hairAcc2'] as const) if (ANCHOR_KINDS.includes(a[k] as AnchorK)) out[k] = a[k] as AnchorK;
  return Object.keys(out).length ? { accAt: out } : {};
}

/** Best-effort conversion of the first-generation avatar format. */
function fromV1(c: Partial<V1> | null | undefined): Look {
  if (!c || typeof c !== 'object') return structuredClone(DEFAULT_LOOK);
  const fam = <T extends { family: string }>(list: readonly T[], name: string, i = 0) => {
    const idx = list.findIndex((v) => v.family.toLowerCase().startsWith(name.toLowerCase()));
    return idx < 0 ? 0 : idx + i;
  };
  const hairMap: Record<string, string | null> = {
    bald: null, buzz: 'Buzz cut', short: 'Crew cut', quiff: 'Short quiff', curly: 'Short curly', wavy: 'Long wavy', long: 'Long straight',
    bun: 'High bun', ponytail: 'High ponytail', afro: 'Natural afro', braids: 'Single braid',
  };
  const beardMap: Record<string, [string, number] | null> = { none: null, stubble: ['Stubble', 3], moustache: ['Moustache', 0], goatee: ['Goatee', 2], short: ['Short beard', 6], full: ['Full beard', 6] };
  const topMap: Record<string, string> = { tshirt: 'Tee', shirt: 'Shirt', hoodie: 'Sweatshirt', jacket: 'Tee', kurta: 'Long sleeve', saree: 'Tee', blazer: 'Shirt' };
  const hm: string | null = c.hair ? (c.hair.style in hairMap ? hairMap[c.hair.style] : 'Crew cut') : 'Crew cut';
  const bm = c.facialHair ? beardMap[c.facialHair.style] : null;
  const o = c.outfit;
  const look = structuredClone(DEFAULT_LOOK);
  look.skin = isHex(c.skin) ? c.skin : look.skin;
  look.pick.head = fam(HEADS, c.face?.shape ?? 'oval', 2);
  look.pick.eyes = fam(EYE_SHAPES, c.eyes?.shape ?? 'almond', 2);
  look.pick.nose = fam(NOSES, c.nose?.shape ?? 'button', 2);
  look.pick.brows = fam(BROWS, { soft: 'Soft', straight: 'Straight', arched: 'High', bold: 'Flat' }[c.eyes?.brow ?? 'soft'] ?? 'Soft', 2);
  look.pick.mouth = fam(MOUTHS, { full: 'Full', thin: 'Thin', heart: 'Heart' }[c.mouth?.shape ?? 'full'] ?? 'Balanced', 2);
  look.pick.body = fam(BODIES, { slim: 'Slim', average: 'Average', athletic: 'Athletic', broad: 'Broad' }[c.body?.build ?? 'average'] ?? 'Average', 2);
  look.pick.hair = hm ? hairId(hm) : null;
  look.pick.beard = bm ? fam(BEARDS, bm[0], bm[1]) : null;
  look.pick.lashes = c.eyes?.lashes ? 2 : null;
  if (o) {
    if (o.top === 'saree') {
      look.pick.dress = fam(DRESSES, 'Saree', 0);
      look.pick.top = null;
      look.pick.bottom = null;
    } else {
      look.pick.top = fam(TOPS, topMap[o.top] ?? 'Tee', 0);
      if (o.top === 'jacket' || o.top === 'blazer') look.pick.outer = fam(OUTERWEAR, o.top === 'jacket' ? 'Bomber' : 'Blazer', 0);
      look.pick.bottom = o.bottom === 'skirt' || o.bottom === 'dhoti' ? fam(BOTTOMS, 'Wide', 4) : fam(BOTTOMS, o.bottom === 'shorts' ? 'Shorts' : o.bottom === 'jeans' ? 'Straight' : 'Chinos', 0);
    }
    look.pick.shoes = fam(SHOES, { sneakers: 'Low', boots: 'Chelsea', sandals: 'Sandal', formal: 'Loafer' }[o.shoes] ?? 'Low', 0);
    look.color.top = isHex(o.topColor) ? o.topColor : null;
    look.color.outer = isHex(o.topColor) ? o.topColor : null;
    look.color.dress = isHex(o.topColor) ? o.topColor : null;
    look.color.bottom = isHex(o.bottomColor) ? o.bottomColor : null;
    look.color.shoes = isHex(o.shoeColor) ? o.shoeColor : null;
  }
  const a = c.accessories;
  if (a) {
    look.pick.glasses = a.glasses === 'none' ? null : fam(GLASSES, { round: 'Round', square: 'Square', sunglasses: 'Aviator' }[a.glasses] ?? 'Round', a.glasses === 'sunglasses' ? 1 : 0);
    look.pick.hat = a.hat === 'none' ? null : fam(HATS, a.hat === 'cap' ? 'Cap' : 'Beanie', 0);
    look.pick.earL = a.earrings ? 4 : null;
    look.pick.earR = a.earrings ? 4 : null;
    look.pick.bag = a.bag ? 0 : null;
  }
  if (c.hair && isHex(c.hair.color)) look.color.hair = c.hair.color;
  if (c.facialHair && isHex(c.facialHair.color)) look.color.beard = c.facialHair.color;
  if (c.eyes && isHex(c.eyes.color)) look.color.eyes = c.eyes.color;
  if (c.eyes && isHex(c.eyes.browColor)) look.color.brows = c.eyes.browColor;
  if (c.mouth && isHex(c.mouth.color)) look.color.lips = c.mouth.color;
  look.expression = EXPRESSIONS.includes(c.expression as Expression) ? (c.expression as Expression) : 'happy';
  look.pose = POSES.includes(c.pose as Pose) ? (c.pose as Pose) : 'standing';
  return look;
}

/** Random but tasteful look. */
export function randomLook(): Look {
  const R = (n: number) => Math.floor(Math.random() * n);
  const l = structuredClone(DEFAULT_LOOK);
  l.skin = SKIN[R(SKIN.length)];
  for (const s of ['head', 'eyes', 'brows', 'nose', 'mouth', 'ears', 'body', 'hair'] as Slot[]) l.pick[s] = R(SLOTS[s].length);
  // Wearable outfits: mostly plain fabrics/denim in real-world colours, the odd print for fun.
  const plain = (s: 'top' | 'outer' | 'bottom' | 'shoes') => {
    const list = (SLOTS[s] as readonly { id: number; p: { pattern: string } }[]).filter((v) => !isHidden(s, v.id));
    const ok = Math.random() < 0.85 ? list.filter((v) => /^(solid|denim|denimLight|denimDark|knit)$/.test(v.p.pattern)) : list;
    return ok[R(ok.length)].id;
  };
  const WEARABLE = ['#f4f1ec', '#1d1d20', '#2d3a58', '#5b7fae', '#6f7680', '#9db89a', '#5d6b3a', '#b9a27c', '#d8c7a6', '#7a1f2b', '#b4532a', '#e8b04a', '#efe6d6', '#c98a9a', '#3d5a6c', '#8a6a4f'];
  l.pick.top = plain('top');
  l.pick.bottom = plain('bottom');
  l.pick.shoes = plain('shoes');
  l.pick.beard = Math.random() < 0.35 ? R(100) : null;
  l.pick.lashes = Math.random() < 0.6 ? R(100) : null;
  l.pick.outer = Math.random() < 0.4 ? plain('outer') : null;
  const glasses = SLOTS.glasses.filter((v) => !isHidden('glasses', v.id));
  l.pick.glasses = Math.random() < 0.25 ? glasses[R(glasses.length)].id : null;
  // the odd hair accessory (≤ 15 %), only one the hairstyle can hold (sumanova-us-110)
  if (Math.random() < 0.12) {
    const at = hairAnchors(HAIRSTYLES[l.pick.hair!]?.p);
    const fits = HAIR_ACCESSORIES.filter((v) => !isHidden('hairAcc1', v.id) && accAnchor(v.p.kind, at) != null);
    if (fits.length) l.pick.hairAcc1 = fits[R(fits.length)].id;
  }
  l.color.hair = HAIR[R(19)];
  l.color.eyes = EYES[R(EYES.length)];
  l.color.brows = l.color.hair;
  l.color.beard = l.color.hair;
  l.color.lips = LIPS[R(10)];
  for (const k of ['top', 'outer', 'shoes'] as ColorKey[]) l.color[k] = WEARABLE[R(WEARABLE.length)];
  l.color.bottom = /^denim/.test((SLOTS.bottom[l.pick.bottom!].p as { pattern: string }).pattern) ? ['#2d3a58', '#5d7fae', '#9db6d8', '#1d1d20'][R(4)] : WEARABLE[R(WEARABLE.length)];
  void CLOTH;
  return l;
}
