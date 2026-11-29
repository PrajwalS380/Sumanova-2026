import { hairId } from '../look/hair';
import { normalizeLook, SLOTS, zeroTune, type ColorKey, type Look, type Slot } from '../look/config';
import { BROWS as BROW_COLS, EYE_NATURAL, HAIR, LIPS, fitSkinSel, skinTone } from '../look/palettes';
import { PRESETS } from '../look/presets';
import { nearest, offerHeterochromia, type FaceTraits, type RGB } from './analyze';

/** The 3D lighting brightens skin a little; match a touch darker so the avatar reads true to the photo. */
/**
 * The measured skin as the avatar's skin. The skin material is calibrated (sumanova-us-113: the lit
 * cheek renders the picked colour), so the selfie maps straight to the palette — no fixed darkening.
 */
export const skinForAvatar = (c: RGB): RGB => c;

/** Variant id by family name (clamped), so catalogue order changes can't break it. */
function id(slot: Slot, family: string, n = 0): number | null {
  const fam = (SLOTS[slot] as readonly { id: number; family: string }[]).filter((v) => v.family === family);
  return fam.length ? fam[Math.min(n, fam.length - 1)].id : null;
}

type HairPick = string | null;
/** Hairstyle options that fit what we saw (length + volume). */
function hairOptions(t: FaceTraits): HairPick[] {
  const big: HairPick[] = ['Natural afro', 'Loose curls', 'Medium locs'];
  const byLen: Record<FaceTraits['hairLength'], HairPick[]> = {
    // 'none' usually means very short / cropped hair in a photo — lead with buzz cuts, keep a shaved option.
    none: ['Buzz cut', 'Buzz with line-up', 'Crew cut', null, 'Textured crop', 'Classic short'],
    short: ['Crew cut', 'Textured crop', 'Short quiff', 'Side-parted short', 'Undercut', 'Mid fade'],
    medium: ['Curtains', 'Shoulder bob', 'Shag', 'Medium layered', 'Side-swept', 'Loose curls'],
    long: ['Middle-parted long', 'Long wavy', 'High ponytail', 'Single braid', 'Long layered', 'Butterfly cut'],
  };
  const list = byLen[t.hairLength];
  return t.hairVolume && t.hairLength !== 'none' ? [...big.slice(0, 2), ...list].slice(0, 6) : list;
}

const OUTFIT_FROM = [0, 3, 5, 6, 10, 11]; // starter characters whose wardrobes we borrow
const WEAR: Slot[] = ['top', 'outer', 'bottom', 'dress', 'shoes', 'hat', 'glasses'];
const WEAR_COL: ColorKey[] = ['top', 'outer', 'bottom', 'dress', 'shoes', 'hat'];

/** Build six avatars that share the person's detected face, with different hair and outfits. */
export function looksFromTraits(t: FaceTraits): { name: string; look: Look }[] {
  const natHair = HAIR.slice(0, 19);
  const hairCol = natHair[nearest(t.hair, natHair, 0.8)];
  const browCol = t.hairLength === 'none' ? BROW_COLS[nearest(t.brows, BROW_COLS, 0.8)] : hairCol;
  const base = structuredClone(PRESETS[0].look);
  // depth + undertone (+ a fine nudge to close the gap) from the measured skin (sumanova-us-113)
  const sel = fitSkinSel('#' + skinForAvatar(t.skin).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''));
  base.skin = skinTone(sel.depth, sel.under, sel.fine);
  base.skinSel = sel;
  base.color.hair = hairCol;
  base.color.brows = browCol;
  base.color.beard = hairCol;
  base.color.hairTip = null;
  // natural iris colours only (sumanova-us-118 adds hazel, amber, grey-blue …); never a fun colour or lens
  base.color.eyes = EYE_NATURAL[nearest(t.eyes, EYE_NATURAL, 0.9)];
  base.color.lips = LIPS.slice(0, 10)[nearest(t.lips, LIPS.slice(0, 10), 0.9)];
  base.pick.head = id('head', t.faceShape, 2) ?? base.pick.head;
  base.pick.eyes = id('eyes', t.eyeShape, 2) ?? base.pick.eyes;
  // the closest brow family from the measured shape (sumanova-us-119); the shape sliders fine-tune it
  base.pick.brows = id('brows', t.browFamily ?? (t.browThick ? 'Flat thick' : 'Soft arch'), 2) ?? base.pick.brows;
  base.pick.nose = id('nose', t.noseWidth === 'wide' ? 'Wide' : t.noseWidth === 'narrow' ? 'Narrow' : 'Straight', 2) ?? base.pick.nose;
  base.pick.mouth = id('mouth', t.lips_ === 'full' ? 'Full' : t.lips_ === 'thin' ? 'Thin' : t.mouthWidth === 'wide' ? 'Wide' : t.mouthWidth === 'petite' ? 'Petite' : 'Balanced', 2) ?? base.pick.mouth;
  base.pick.beard = t.beard === 'beard' ? id('beard', 'Short beard', 6) : t.beard === 'stubble' ? id('beard', 'Stubble', 3) : t.beard === 'moustache' ? id('beard', 'Moustache', 2) : null;
  // face sliders from the landmarks (sumanova-us-112; analyze keeps each within ±0.6)
  base.tune = { ...zeroTune(), eyeSize: t.eyeSize, eyeGap: t.eyeGap, ...(t.sliders ?? {}), ...(t.browSliders ?? {}) };
  base.expression = 'happy';
  base.pose = 'standing';

  return hairOptions(t).map((h, i) => {
    const l = structuredClone(base);
    l.pick.hair = h ? hairId(h) : null;
    // Alternate subtle lashes so the set offers both looks; everything stays editable.
    l.pick.lashes = i % 2 === 1 ? id('lashes', 'Natural', 2) : null;
    const src = PRESETS[OUTFIT_FROM[i % OUTFIT_FROM.length]]?.look ?? PRESETS[0].look;
    for (const s of WEAR) l.pick[s] = src.pick[s] ?? null;
    for (const k of WEAR_COL) l.color[k] = src.color[k] ?? null;
    // Validate exactly like a saved avatar, so the result always loads in the studio.
    return { name: h ? h[0] : 'Shaved', look: normalizeLook(l) };
  });
}

// --- iris offers (sumanova-us-118): shown on the result screen, never applied on their own --------------
const hexOf = (c: [number, number, number]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export interface IrisOffers {
  /** the two eyes clearly differ: natural colours for the avatar's left / right eye */
  different: { left: string; right: string } | null;
  /** a lighter ring round the pupil: the accent colour for pattern 'ring' */
  ring: string | null;
}
export function irisOffers(t: FaceTraits): IrisOffers {
  const different = t.eyesL && t.eyesR && offerHeterochromia(t)
    ? { left: EYE_NATURAL[nearest(t.eyesL, EYE_NATURAL, 0.9)], right: EYE_NATURAL[nearest(t.eyesR, EYE_NATURAL, 0.9)] }
    : null;
  const ring = t.eyeRing && t.quality >= 0.55 ? hexOf(t.eyeRing) : null;
  return { different: different && different.left !== different.right ? different : null, ring };
}
/** apply the offers the person switched on (natural pattern / colours only — never a fun lens) */
export function withIrisOffers(look: Look, o: IrisOffers, use: { different: boolean; ring: boolean }): Look {
  const l = { ...look, color: { ...look.color } };
  if (use.different && o.different) { l.color.eyes = o.different.left; l.color.eyesR = o.different.right; }
  if (use.ring && o.ring) { l.iris = { pattern: 'ring', patternEye: 'both', amount: 0.45, angle: 0.15, lens: 'none', lensEye: 'both' }; l.color.eyesAcc = o.ring; }
  return l;
}
