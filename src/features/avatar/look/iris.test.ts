// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { IRIS_LENSES, IRIS_PATTERNS, irisFor, irisSeed, lensCode, normalizeIris, patternCode } from './iris';
import { COLOR_KEYS, DEFAULT_LOOK, normalizeLook } from './config';
import { EYE_FUN, EYE_NATURAL, EYES } from './palettes';
import { EYE_GLSL } from '../render/eyeMat';

// sumanova-us-118: iris variety
describe('iris data', () => {
  it('normalises enums and clamps; natural + no lens = undefined', () => {
    expect(normalizeIris({ pattern: 'ring', amount: 3, angle: -1, patternEye: 'up', lens: 'laser' })).toEqual({ pattern: 'ring', patternEye: 'both', amount: 1, angle: 0, lens: 'none', lensEye: 'both' });
    expect(normalizeIris({ pattern: 'natural' })).toBeUndefined();
    expect(normalizeIris({ pattern: 'nope', lens: 'none' })).toBeUndefined();
    expect(normalizeIris({ lens: 'heart', lensEye: 'left' })?.lens).toBe('heart');
    expect(normalizeIris('x')).toBeUndefined();
  });

  it('old looks: no iris, eyesR / eyesAcc null, the same eye colour', () => {
    const old = normalizeLook({ v: 2, pick: {}, color: { eyes: '#4e2f1f' } });
    expect(old.iris).toBeUndefined();
    expect([old.color.eyesR, old.color.eyesAcc]).toEqual([null, null]);
    expect(COLOR_KEYS.indexOf('eyesAcc')).toBe(COLOR_KEYS.indexOf('eyesR') + 1); // appended (later stories append after them)
    const l = normalizeLook({ ...structuredClone(DEFAULT_LOOK), iris: { pattern: 'flecks', amount: 0.4 }, color: { ...DEFAULT_LOOK.color, eyesR: '#4f86b0', eyesAcc: 'bad' } });
    expect(l.iris?.pattern).toBe('flecks');
    expect(l.color.eyesR).toBe('#4f86b0');
    expect(l.color.eyesAcc).toBe(null);
  });

  it('natural + one colour → exactly the us-116 uniforms (pattern 0, lens 0, both eyes the same colour)', () => {
    for (const s of [-1, 1]) {
      const u = irisFor(s, undefined, '#4e2f1f', null, null);
      expect([u.col, u.pattern, u.lens, u.amount]).toEqual(['#4e2f1f', 0, 0, 0]);
    }
  });

  it('heterochromia and per-eye patterns / lenses land on the right eye (s = +1 left, −1 right)', () => {
    const iris = normalizeIris({ pattern: 'sector', patternEye: 'left', lens: 'star', lensEye: 'right' });
    const L = irisFor(1, iris, '#4f86b0', '#7a5230', null), R = irisFor(-1, iris, '#4f86b0', '#7a5230', null);
    expect([L.col, R.col]).toEqual(['#4f86b0', '#7a5230']);
    expect([L.pattern, R.pattern]).toEqual([patternCode('sector'), 0]);
    expect([L.lens, R.lens]).toEqual([0, lensCode('star')]);
    expect(irisFor(1, iris, '#4f86b0', null, '#ff0000').acc).toBe('#ff0000');
    expect(irisFor(1, iris, '#4f86b0', null, null).acc).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('pattern / lens codes cover the shader branches (0 = natural / none … last = the final else)', () => {
    expect(IRIS_PATTERNS.map(patternCode)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(IRIS_LENSES.map(lensCode)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // the shader's thresholds: patterns < 1.5 … < 5.5 then else (6); lenses < 1.5 … < 8.5 then else (9)
    for (const t of ['1.5', '2.5', '3.5', '4.5', '5.5']) expect(EYE_GLSL).toContain(`uIrisPattern < ${t}`);
    for (const t of ['1.5', '2.5', '3.5', '4.5', '5.5', '6.5', '7.5', '8.5']) expect(EYE_GLSL).toMatch(new RegExp(`uLens < ${t.replace('.', '\\.')}`));
  });

  it('the flecks seed is stable for a look and differs between eyes / colours', () => {
    const iris = normalizeIris({ pattern: 'flecks' });
    expect(irisFor(1, iris, '#4e2f1f', null, null).seed).toBe(irisFor(1, iris, '#4e2f1f', null, null).seed);
    expect(irisFor(1, iris, '#4e2f1f', null, null).seed).not.toBe(irisFor(-1, iris, '#4e2f1f', null, null).seed);
    expect(irisSeed('a')).toBeGreaterThanOrEqual(0);
    expect(irisSeed('a')).toBeLessThan(1);
  });

  it('the eye palette is append-only; the rail lists natural colours, then the fun brights', () => {
    expect(EYES.slice(0, 26)).toEqual([
      '#2a170e', '#3b2414', '#4e2f1f', '#5a3a22', '#6e4528', '#7a5230', '#8f6a3c', '#a07a3e', '#5b6b2e', '#4c6b3c',
      '#3e7a52', '#2f6f5f', '#3f6f8f', '#4f86b0', '#6b8fb5', '#8ab0d0', '#5a6a7a', '#7a7a7a', '#9aa0a6', '#2a2a35',
      '#6b3fa8', '#9b5fc0', '#c0457a', '#d98a3a', '#e9c46a', '#c8e0f0',
    ]);
    expect(EYES.length).toBe(40);
    expect(new Set(EYES).size).toBe(40);
    expect(EYE_NATURAL.length + EYE_FUN.length).toBe(40);
    expect(EYE_FUN).toEqual(EYES.slice(20, 26));
  });
});

describe('selfie iris offers', () => {
  it('ΔE2000 matches the reference pair (Sharma et al. #1 = 2.0425)', async () => {
    const { deltaE2000 } = await import('./palettes');
    expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(deltaE2000([50, 0, 0], [50, 0, 0])).toBe(0);
  });

  it('offers different eye colours only above ΔE 12 in a good photo; lenses are never chosen', async () => {
    const { offerHeterochromia, ringFrom } = await import('../selfie/analyze');
    const { irisOffers, withIrisOffers } = await import('../selfie/generate');
    const brown: [number, number, number] = [80, 50, 30], blue: [number, number, number] = [70, 120, 170], brown2: [number, number, number] = [86, 54, 33];
    expect(offerHeterochromia({ eyesL: brown, eyesR: brown2, quality: 0.9 })).toBe(false);
    expect(offerHeterochromia({ eyesL: blue, eyesR: brown, quality: 0.9 })).toBe(true);
    expect(offerHeterochromia({ eyesL: blue, eyesR: brown, quality: 0.3 })).toBe(false);
    expect(ringFrom([150, 120, 60], [70, 90, 50])).toEqual([150, 120, 60]);
    expect(ringFrom([82, 52, 31], [80, 50, 30])).toBeNull();
    const t = { eyesL: blue, eyesR: brown, eyeRing: [170, 130, 60] as [number, number, number], quality: 0.9 } as never;
    const o = irisOffers(t);
    expect(o.different).not.toBeNull();
    const base = normalizeLook(structuredClone(DEFAULT_LOOK));
    expect(withIrisOffers(base, o, { different: false, ring: false })).toEqual(base);
    const l = withIrisOffers(base, o, { different: true, ring: true });
    expect([l.color.eyes, l.color.eyesR]).toEqual([o.different!.left, o.different!.right]);
    expect(l.iris?.pattern).toBe('ring');
    expect(l.iris?.lens).toBe('none');
    expect(EYE_NATURAL).toContain(l.color.eyes);
  });
});
