// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { faceLayout, noseLayoutOf, MIN_EYE_NOSE, MIN_EYE_GAP, EYE_R, EYE_X, EYE_Y } from './faceLayout';
import { EYE_SHAPES, HEADS, NOSES } from '../look/face';
import { headFromParams } from '../sculptV2';
import { DEFAULT_LOOK, TUNE_BROW, TUNE_KEYS, TUNE_LID, TUNE_PLACEMENT, normalizeLook, zeroTune, type Tune } from '../look/config';
import { jobKey } from '../sculpt3d/jobs';
import { headJob } from './lookParts';
import { noseYFor } from '../sculpt3d/head';

// sumanova-us-112: one feature layout for the whole face
describe('faceLayout', () => {
  it('zero tune = the base constants (us-116 defaults), for every head, eye and nose variant', () => {
    for (const hv of HEADS.filter((_, i) => i % 7 === 0)) {
      const h = headFromParams(hv.p, 0);
      for (const e of EYE_SHAPES) {
        for (const n of NOSES) {
          const l = faceLayout(zeroTune(), h, e.p.size, n.p.len);
          expect(l.ex).toBe(EYE_X * (h.rx / 0.35) * (1 + 0 * 0.14));
          expect(l.ey).toBe(EYE_Y);
          expect(l.er).toBe(EYE_R * e.p.size * (1 + 0 * 0.16));
          expect(l.noseY).toBe(noseYFor(n.p));
          expect(l.mouthY).toBe(-0.205 * (h.ry / 0.39));
          expect([l.noseScale, l.mouthW, l.mouthScale, l.eyeTilt]).toEqual([1, 1, 1, 0]);
          expect([l.eyeY(-1), l.eyeY(1), l.eyeR(-1), l.eyeR(1)]).toEqual([l.ey, l.ey, l.er, l.er]);
        }
      }
    }
  });

  it('guard rails keep the minimum gaps for 500 random extreme tunes; asymmetry ≤ 6 %', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 500; i++) {
      const t = Object.fromEntries(TUNE_KEYS.map((k) => [k, Math.sign(rnd()) * Math.min(1, Math.abs(rnd()) * 1.6)])) as Tune;
      const h = headFromParams(HEADS[i % HEADS.length].p, t);
      const e = EYE_SHAPES[i % EYE_SHAPES.length].p, n = NOSES[(i * 7) % NOSES.length].p;
      const l = faceLayout(t, h, e.size, n.len);
      const eyeLow = Math.min(l.eyeY(-1), l.eyeY(1)) - Math.max(l.eyeR(-1), l.eyeR(1)) * 0.62;
      expect(l.noseY).toBeLessThanOrEqual(eyeLow - MIN_EYE_NOSE + 1e-12);
      expect(l.mouthY).toBeLessThan(l.noseY - 0.03);
      expect(l.mouthY).toBeGreaterThanOrEqual(-0.27 * (h.ry / 0.39) * h.chinLow - 1e-12);
      for (const s of [-1, 1]) expect(l.eyeR(s) / l.er).toBeGreaterThanOrEqual(0.94 - 1e-12);
      // us-116: the eyes (half-width ≈ 1.25 er) never meet at the bridge
      expect(l.ex - 1.25 * l.er).toBeGreaterThanOrEqual(MIN_EYE_GAP / 2 - 1e-12);
    }
  });

  it('the head job key changes for shape / structure / nose keys only', () => {
    const base = () => normalizeLook(structuredClone(DEFAULT_LOOK));
    const key = (k?: keyof Tune) => {
      const l = base();
      if (k) l.tune[k] = 0.7;
      const h = headFromParams(HEADS[l.pick.head!].p, l.tune, 0);
      return jobKey(headJob(l, h, false));
    };
    const k0 = key();
    for (const k of TUNE_KEYS) {
      const render = ([...TUNE_PLACEMENT, ...TUNE_BROW, ...TUNE_LID] as readonly string[]).includes(k) && k !== 'noseHeight' && k !== 'noseSize';
      expect([k, key(k) === k0]).toEqual([k, render]);
    }
  });

  it('the sculpted nose takes the same height as the rendered features', () => {
    const t = { ...zeroTune(), noseHeight: 1, noseSize: -1 };
    const h = headFromParams(HEADS[0].p, t);
    const l = faceLayout(t, h, EYE_SHAPES[0].p.size, NOSES[0].p.len);
    expect(noseLayoutOf(l)).toEqual({ y: l.noseY, s: 0.85 });
    expect(l.noseY).toBeGreaterThan(noseYFor(NOSES[0].p));
  });
});

describe('look tune', () => {
  it('keeps known keys, clamps, drops unknown, fills 0; old looks round-trip', () => {
    const l = normalizeLook({ v: 2, pick: {}, color: {}, tune: { eyeSize: 0.4, eyeGap: -2, face: 0.1, jawWidth: 0.5, nonsense: 3 } });
    expect(l.tune.eyeSize).toBe(0.4);
    expect(l.tune.eyeGap).toBe(-1);
    expect(l.tune.jawWidth).toBe(0.5);
    expect(l.tune.noseSize).toBe(0);
    expect('nonsense' in l.tune).toBe(false);
    expect(Object.keys(l.tune).sort()).toEqual([...TUNE_KEYS].sort());
    const old = normalizeLook({ v: 2, pick: {}, color: {}, tune: { eyeSize: 0.2, eyeGap: 0.1, face: -0.3 } });
    expect(normalizeLook(JSON.parse(JSON.stringify(old)))).toEqual(old);
  });

  it('every key at 0 leaves the head shape exactly as before', () => {
    for (const hv of HEADS.filter((_, i) => i % 5 === 0)) {
      expect(headFromParams(hv.p, zeroTune(), 0.5)).toEqual(headFromParams(hv.p, 0, 0.5));
      expect(headFromParams(hv.p, { ...zeroTune(), face: 0.4 }, 0)).toEqual(headFromParams(hv.p, 0.4, 0));
    }
  });
});

// sumanova-us-116: bigger, a little wider-set and lower eyes
describe('eye defaults', () => {
  it('are 12–18 % larger, wider apart and slightly lower than the old constants', () => {
    expect(EYE_R / 0.071).toBeGreaterThanOrEqual(1.12);
    expect(EYE_R / 0.071).toBeLessThanOrEqual(1.18);
    expect(EYE_X).toBeGreaterThan(0.127);
    expect(EYE_Y).toBeLessThan(-0.025);
    // the default (largest) eye never needs the bridge guard rail, and stays above the nose
    const h = headFromParams(HEADS[0].p, 0);
    for (const e of EYE_SHAPES) {
      const l = faceLayout({}, h, e.p.size, 1);
      expect(l.ex).toBe(EYE_X * (h.rx / 0.35));
      expect(l.ey - l.er * 0.62).toBeGreaterThan(l.noseY);
    }
  });
});
