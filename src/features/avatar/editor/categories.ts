import type { LucideIcon } from 'lucide-react';
import { Baby, Brush, CircleDot, Crown, Ear, Eye, Footprints, Glasses, Gem, HardHat, Laugh, PersonStanding, Scissors, Shirt, ShoppingBag, Smile, Sparkles, Flower2, Wind, Drama, Hand, Ruler, Droplet, Ribbon, Snowflake } from 'lucide-react';
import type { ColorKey, Slot, TuneKey } from '../look/config';
import type { ThumbFrame } from './thumbs';
import { HAIR, EYE_NATURAL, EYE_FUN, BROWS, LIPS, CLOTH } from '../look/palettes';

export type Mode = 'style' | 'face' | 'saved';

export interface Category {
  id: string;
  mode: Mode;
  label: string;
  icon: LucideIcon;
  /** variant slot shown as a grid */
  slot?: Slot;
  /** colour rail beside the avatar */
  color?: { key: ColorKey; palette: string[]; allowNone?: boolean; label?: string };
  /** a second colour (e.g. ombré tips) */
  color2?: { key: ColorKey; palette: string[]; allowNone?: boolean; label?: string };
  /** grid of colours instead of variants */
  swatches?: { key: ColorKey | 'skin'; palette: string[]; allowNone?: boolean };
  /** face sliders (sumanova-us-112); grouped, collapsible; 'Asymmetry' hides behind a toggle */
  sliders?: { key: TuneKey; label: string; group?: 'Shape' | 'Structure' | 'Placement' | 'Asymmetry' | 'Thickness' | 'Lids' | 'Under-eyes' | 'Lashes' }[];
  thumb: ThumbFrame;
  stage: 'full' | 'head' | 'upper' | 'feet' | 'eyes';
  special?: 'expression' | 'pose' | 'skin' | 'skinDetails' | 'age' | 'makeup';
}

export const CATEGORIES: Category[] = [
  // ---------------- Style
  { id: 'top', mode: 'style', label: 'Tops', icon: Shirt, slot: 'top', color: { key: 'top', palette: CLOTH, allowNone: true }, thumb: 'upper', stage: 'upper' },
  { id: 'outer', mode: 'style', label: 'Jackets', icon: Snowflake, slot: 'outer', color: { key: 'outer', palette: CLOTH, allowNone: true }, thumb: 'upper', stage: 'upper' },
  { id: 'bottom', mode: 'style', label: 'Bottoms', icon: Ruler, slot: 'bottom', color: { key: 'bottom', palette: CLOTH, allowNone: true }, thumb: 'lower', stage: 'full' },
  { id: 'dress', mode: 'style', label: 'Dresses', icon: Flower2, slot: 'dress', color: { key: 'dress', palette: CLOTH, allowNone: true }, thumb: 'dress', stage: 'full' },
  { id: 'shoes', mode: 'style', label: 'Shoes', icon: Footprints, slot: 'shoes', color: { key: 'shoes', palette: CLOTH, allowNone: true }, thumb: 'feet', stage: 'feet' },
  { id: 'socks', mode: 'style', label: 'Socks', icon: Wind, slot: 'socks', color: { key: 'socks', palette: CLOTH, allowNone: true }, thumb: 'feet', stage: 'feet' },
  { id: 'bag', mode: 'style', label: 'Bags', icon: ShoppingBag, slot: 'bag', color: { key: 'bag', palette: CLOTH, allowNone: true }, thumb: 'bag', stage: 'full' },
  { id: 'hat', mode: 'style', label: 'Hats', icon: HardHat, slot: 'hat', color: { key: 'hat', palette: CLOTH, allowNone: true }, thumb: 'head', stage: 'head' },
  { id: 'glasses', mode: 'style', label: 'Eyewear', icon: Glasses, slot: 'glasses', thumb: 'head', stage: 'head' },
  // makeup studio (sumanova-us-115) — replaces the separate Eyeshadow and Blush colour pickers
  { id: 'makeup', mode: 'style', label: 'Makeup', icon: Brush, special: 'makeup', thumb: 'face', stage: 'head' },
  { id: 'lipstick', mode: 'style', label: 'Lips', icon: Droplet, swatches: { key: 'lips', palette: LIPS, allowNone: true }, sliders: [{ key: 'mouthHeight', label: 'Mouth height' }, { key: 'mouthWidth', label: 'Mouth width' }, { key: 'mouthSize', label: 'Mouth size' }], thumb: 'face', stage: 'head' },

  // ---------------- Face & body
  { id: 'hair', mode: 'face', label: 'Hair', icon: Scissors, slot: 'hair', color: { key: 'hair', palette: HAIR }, color2: { key: 'hairTip', palette: HAIR, allowNone: true, label: 'Tips' }, thumb: 'head', stage: 'head' },
  { id: 'skin', mode: 'face', label: 'Skin', icon: Hand, special: 'skin', thumb: 'head', stage: 'head' },
  { id: 'age', mode: 'face', label: 'Age & character', icon: Smile, special: 'age', thumb: 'head', stage: 'head' },
  { id: 'skinDetails', mode: 'face', label: 'Skin details', icon: Sparkles, special: 'skinDetails', thumb: 'head', stage: 'head' },
  // hair accessories (sumanova-us-110): two at once
  { id: 'hairAcc1', mode: 'face', label: 'Hair accessories', icon: Flower2, slot: 'hairAcc1', color: { key: 'hairAcc1', palette: CLOTH, allowNone: true }, thumb: 'head', stage: 'head' },
  { id: 'hairAcc2', mode: 'face', label: 'Second accessory', icon: Flower2, slot: 'hairAcc2', color: { key: 'hairAcc2', palette: CLOTH, allowNone: true }, thumb: 'head', stage: 'head' },
  { id: 'head', mode: 'face', label: 'Face', icon: Smile, slot: 'head', sliders: [
    { key: 'face', label: 'Face size', group: 'Shape' }, { key: 'faceWidth', label: 'Width', group: 'Shape' }, { key: 'faceLength', label: 'Length', group: 'Shape' },
    { key: 'jawWidth', label: 'Jaw width', group: 'Shape' }, { key: 'chinLength', label: 'Chin length', group: 'Shape' }, { key: 'foreheadHeight', label: 'Forehead', group: 'Shape' },
    { key: 'cheekFull', label: 'Cheek fullness', group: 'Shape' },
    { key: 'browRidge', label: 'Brow ridge', group: 'Structure' }, { key: 'cheekbone', label: 'Cheekbones', group: 'Structure' }, { key: 'cheekHeight', label: 'Cheekbone height', group: 'Structure' },
    { key: 'temple', label: 'Temples', group: 'Structure' }, { key: 'underCheek', label: 'Under-cheek', group: 'Structure' }, { key: 'jawAngle', label: 'Jaw angle', group: 'Structure' },
    { key: 'chinPad', label: 'Chin forward', group: 'Structure' }, { key: 'chinWidth', label: 'Chin width', group: 'Structure' }, { key: 'chinCleft', label: 'Chin cleft', group: 'Structure' },
    { key: 'smileFold', label: 'Smile fold', group: 'Structure' },
  ], thumb: 'head', stage: 'head' },
  { id: 'eyes', mode: 'face', label: 'Eyes', icon: Eye, slot: 'eyes', color: { key: 'eyes', palette: [...EYE_NATURAL, ...EYE_FUN] }, sliders: [
    { key: 'eyeSize', label: 'Eye size' }, { key: 'eyeGap', label: 'Eye spacing' }, { key: 'eyeHeight', label: 'Eye height' }, { key: 'eyeTilt', label: 'Eye tilt' },
    { key: 'eyeSizeAsym', label: 'Eye size balance', group: 'Asymmetry' }, { key: 'eyeHeightAsym', label: 'Eye height balance', group: 'Asymmetry' },
    { key: 'lidCrease', label: 'Crease height', group: 'Lids' }, { key: 'lidHood', label: 'Hood', group: 'Lids' }, { key: 'lidThick', label: 'Lid thickness', group: 'Lids' }, { key: 'lidOpen', label: 'Openness', group: 'Lids' },
    { key: 'underEyeAmount', label: 'Under-eye amount', group: 'Under-eyes' },
  ], thumb: 'face', stage: 'head' },
  { id: 'lashes', mode: 'face', label: 'Lashes', icon: Sparkles, slot: 'lashes', color: { key: 'lashes', palette: ['#1a1110', '#3a2620', '#5a3a2a', '#8a6a4a', '#d8c08a', '#1f3f8a', '#4a2a6e', '#7a1424'], allowNone: true, label: 'Lash colour' }, color2: { key: 'liner', palette: ['#1a1110', '#3a2620', '#5a3a2a', '#1f3f8a', '#4a2a6e', '#2f5d3a', '#7a1424'], allowNone: true, label: 'Liner' }, sliders: [
    { key: 'lashLength', label: 'Length', group: 'Lashes' }, { key: 'lashCurl', label: 'Curl', group: 'Lashes' }, { key: 'lashVolume', label: 'Volume', group: 'Lashes' }, { key: 'lashMascara', label: 'Mascara', group: 'Lashes' },
  ], thumb: 'eyes', stage: 'eyes' },
  { id: 'brows', mode: 'face', label: 'Brows', icon: Wind, slot: 'brows', color: { key: 'brows', palette: BROWS }, sliders: [
    { key: 'browHeight', label: 'Height', group: 'Shape' }, { key: 'browGap', label: 'Gap', group: 'Shape' }, { key: 'browArch', label: 'Arch', group: 'Shape' },
    { key: 'browArchPos', label: 'Arch position', group: 'Shape' }, { key: 'browAngle', label: 'Angle', group: 'Shape' }, { key: 'browTail', label: 'Tail', group: 'Shape' },
    { key: 'browLength', label: 'Length', group: 'Shape' }, { key: 'browThick', label: 'Thickness', group: 'Thickness' }, { key: 'browInner', label: 'Inner fullness', group: 'Thickness' },
  ], thumb: 'face', stage: 'head' },
  { id: 'nose', mode: 'face', label: 'Nose', icon: CircleDot, slot: 'nose', sliders: [{ key: 'noseHeight', label: 'Nose height' }, { key: 'noseSize', label: 'Nose size' }], thumb: 'face34', stage: 'head' },
  { id: 'mouth', mode: 'face', label: 'Mouth', icon: Laugh, slot: 'mouth', color: { key: 'lips', palette: LIPS, allowNone: true }, thumb: 'face', stage: 'head' },
  { id: 'ears', mode: 'face', label: 'Ears', icon: Ear, slot: 'ears', thumb: 'ear', stage: 'head' },
  { id: 'beard', mode: 'face', label: 'Facial hair', icon: Baby, slot: 'beard', color: { key: 'beard', palette: HAIR }, thumb: 'head', stage: 'head' },
  { id: 'earL', mode: 'face', label: 'Left ear', icon: Gem, slot: 'earL', thumb: 'head', stage: 'head' },
  { id: 'earR', mode: 'face', label: 'Right ear', icon: Gem, slot: 'earR', thumb: 'head', stage: 'head' },
  { id: 'nosePierce', mode: 'face', label: 'Nose jewel', icon: Gem, slot: 'nosePierce', thumb: 'face', stage: 'head' },
  { id: 'browPierce', mode: 'face', label: 'Brow jewel', icon: Gem, slot: 'browPierce', thumb: 'face', stage: 'head' },
  { id: 'lipPierce', mode: 'face', label: 'Lip jewel', icon: Gem, slot: 'lipPierce', thumb: 'face', stage: 'head' },
  { id: 'tonguePierce', mode: 'face', label: 'Tongue jewel', icon: Gem, slot: 'tonguePierce', thumb: 'face', stage: 'head' },
  { id: 'hearingL', mode: 'face', label: 'Hearing L', icon: Ear, slot: 'hearingL', thumb: 'head', stage: 'head' },
  { id: 'hearingR', mode: 'face', label: 'Hearing R', icon: Ear, slot: 'hearingR', thumb: 'head', stage: 'head' },
  { id: 'headExtra', mode: 'face', label: 'Head add-ons', icon: Crown, slot: 'headExtra', thumb: 'head', stage: 'head' },
  { id: 'body', mode: 'face', label: 'Body', icon: PersonStanding, slot: 'body', thumb: 'full', stage: 'full' },
  { id: 'expression', mode: 'face', label: 'Mood', icon: Drama, special: 'expression', thumb: 'face', stage: 'head' },
  { id: 'pose', mode: 'face', label: 'Pose', icon: Ribbon, special: 'pose', thumb: 'full', stage: 'full' },
];

export const EXPRESSIONS = [
  ['happy', '😊', 'Happy'], ['laughing', '😂', 'Laughing'], ['neutral', '😐', 'Calm'], ['winking', '😉', 'Wink'], ['blushing', '☺️', 'Blush'],
  ['surprised', '😮', 'Wow'], ['sad', '😢', 'Sad'], ['crying', '😭', 'Crying'], ['angry', '😠', 'Angry'], ['sleeping', '😴', 'Sleepy'], ['tongue', '😛', 'Cheeky'],
] as const;
export const POSES = [
  ['standing', '🧍', 'Stand'], ['waving', '👋', 'Wave'], ['celebrating', '🙌', 'Cheer'], ['thumbsup', '👍', 'Thumbs up'], ['dancing', '💃', 'Dance'], ['walking', '🚶', 'Walk'], ['sitting', '🪑', 'Sit'],
  ['pointing', '👉', 'Point'], ['peace', '✌️', 'Peace'], ['crossed', '🙅', 'Arms crossed'], ['pockets', '😎', 'Pockets'],
] as const;
