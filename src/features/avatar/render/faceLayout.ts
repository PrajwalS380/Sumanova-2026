import type { HeadShape } from '../sculpt';
import type { Tune } from '../look/config';

/**
 * Where the face's features sit (sumanova-us-112) — the ONE copy of this maths. Face.tsx (eyes,
 * brows, nose, mouth, beard), Figure.tsx (glasses), Jewelry (via Face) and the sculpted nose
 * (sculpt3d/head.ts, through the head job's `nl`) all read it. Every tune key at 0 gives exactly
 * the pre-story constants.
 *
 * Side convention: s = −1 is the avatar's right (x < 0), s = +1 its left.
 */
export interface FaceLayout {
  /** eye centre: ±ex, ey; radius er (the mean of both eyes) */
  ex: number;
  ey: number;
  er: number;
  /** per-side eye height / radius (asymmetry) */
  eyeY: (s: number) => number;
  eyeR: (s: number) => number;
  /** extra eye tilt (rad), added to the eye variant's tilt */
  eyeTilt: number;
  noseY: number;
  noseScale: number;
  mouthY: number;
  /** mouth width × and overall size × */
  mouthW: number;
  mouthScale: number;
}

/** the eye-to-nose and nose-to-mouth clearances kept by the guard rails */
export const MIN_EYE_NOSE = 0.012;
export const MIN_NOSE_MOUTH = 0.035;

export function faceLayout(t: Partial<Tune> | undefined, h: Pick<HeadShape, 'rx' | 'ry' | 'chinLow'>, eyeSize: number, noseLen: number): FaceLayout {
  const v = (k: keyof Tune) => t?.[k] ?? 0;
  const ex = 0.127 * (h.rx / 0.35) * (1 + v('eyeGap') * 0.14);
  const ey = -0.025 + 0.03 * v('eyeHeight');
  const er = 0.071 * eyeSize * (1 + v('eyeSize') * 0.16);
  // asymmetry: −1 = the left eye 6 % smaller / lower … +1 = the right one
  const sa = v('eyeSizeAsym'), ha = v('eyeHeightAsym');
  const eyeR = (s: number) => er * (1 - 0.06 * Math.max(0, s > 0 ? -sa : sa));
  const eyeY = (s: number) => ey - 0.06 * er * Math.max(0, s > 0 ? -ha : ha);
  const noseScale = 1 + 0.15 * v('noseSize');
  let noseY = -0.025 - 0.12 * noseLen + 0.025 * v('noseHeight');
  const mouthScale = 1 + 0.12 * v('mouthSize');
  const mouthW = 1 + 0.15 * v('mouthWidth');
  let mouthY = -0.205 * (h.ry / 0.39) + 0.03 * v('mouthHeight');
  // guard rails (never active at 0): the nose tip stays below the eyes, the mouth below the nose and
  // above the chin — clamped instead of letting extreme combinations collide
  const eyeLow = Math.min(eyeY(-1), eyeY(1)) - Math.max(eyeR(-1), eyeR(1)) * 0.62;
  noseY = Math.min(noseY, eyeLow - MIN_EYE_NOSE);
  mouthY = Math.min(mouthY, noseY - MIN_NOSE_MOUTH * Math.max(1, noseScale) - 0.012 * (mouthScale - 1));
  mouthY = Math.max(mouthY, -0.27 * (h.ry / 0.39) * h.chinLow);
  return { ex, ey, er, eyeY, eyeR, eyeTilt: 0.12 * v('eyeTilt'), noseY, noseScale, mouthY, mouthW, mouthScale };
}

/** what the sculpted nose needs (head job `nl`): its height and size (deterministic, so job keys are stable) */
export function noseLayoutOf(l: FaceLayout): { y: number; s: number } {
  return { y: l.noseY, s: l.noseScale };
}
