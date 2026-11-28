// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { AGE_STAGES, EXPR_WEIGHTS, LINE_KEYS, agePreset, exprWeights, normalizeAge, normalizeDimples, normalizeLines } from './age';
import { DEFAULT_LOOK, normalizeLook } from './config';
import { HEADS } from './face';
import { headFromParams } from '../sculptV2';
import { faceRelief, RELIEF_MAX } from '../sculpt';
import { emptyLayers, packCharacter } from '../render/skinLayers';
import { jobKey } from '../sculpt3d/jobs';
import { headJob } from '../render/lookParts';

// sumanova-us-114: age, dimples and character lines
describe('age & character data', () => {
  it('normalises lines / dimples / age; old looks gain nothing', () => {
    expect(normalizeLines({ forehead: 3, crow: -1, nonsense: 1 })).toEqual({ forehead: 1, frown: 0, crow: 0, smile: 0, marionette: 0, neck: 0, ageSpots: 0 });
    expect(normalizeLines({ forehead: 0 })).toBeUndefined();
    expect(normalizeDimples({ cheek: 'both', size: 2, height: -5 })).toEqual({ cheek: 'both', size: 1, depth: 0.5, height: -1 });
    expect(normalizeDimples({ cheek: 'none' })).toBeUndefined();
    expect(normalizeAge({ stage: 'senior', amount: 0.4 })).toEqual({ stage: 'senior', amount: 0.4 });
    expect(normalizeAge({ stage: 'ancient' })).toBeUndefined();
    const old = normalizeLook({ v: 2, pick: {}, color: {} });
    expect([old.lines, old.dimples, old.age]).toEqual([undefined, undefined, undefined]);
    const l = normalizeLook({ v: 2, pick: {}, color: {}, lines: { crow: 0.5 }, dimples: { cheek: 'left' }, age: { stage: 'adult' } });
    expect(normalizeLook(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it('every stage gives values in range; never hair colour; teen only softens the jaw', () => {
    for (const s of AGE_STAGES) {
      for (const a of [0, 0.5, 1]) {
        const p = agePreset(s, a);
        for (const k of LINE_KEYS) expect(p.lines[k]).toBeGreaterThanOrEqual(0), expect(p.lines[k]).toBeLessThanOrEqual(1);
        for (const v of Object.values(p.tune)) expect(Math.abs(v!)).toBeLessThanOrEqual(1);
        expect(Object.keys(p)).not.toContain('color');
      }
    }
    expect(Object.keys(agePreset('teen').tune)).toEqual(['jawAngle']);
    expect(Object.values(agePreset('teen').lines).every((v) => v === 0)).toBe(true);
    expect(agePreset('senior').lines.forehead).toBeGreaterThan(agePreset('mature').lines.forehead);
    // grey is only offered for mature / senior
    expect([agePreset('adult').grey, agePreset('senior').grey]).toEqual([null, 0.75]);
  });

  it('the expression table covers all 11 expressions; amount 0 leaves the line uniforms at 0', () => {
    for (const e of ['neutral', 'happy', 'sad', 'angry', 'surprised', 'laughing', 'crying', 'winking', 'blushing', 'sleeping', 'tongue']) expect(EXPR_WEIGHTS[e]).toBeTruthy();
    const u = emptyLayers();
    expect(packCharacter(u, undefined, undefined, exprWeights('laughing'), null)).toBe(0);
    expect([u.uLines0.value.toArray(), u.uLines1.value.toArray()]).toEqual([[0, 0, 0, 0], [0, 0, 0, 0]]);
    // the laughing crease rule rides on the expression weights (the shader adds a faint crease)
    expect(u.uExpr0.value.y).toBe(1);
    expect(packCharacter(u, { forehead: 0.5, frown: 0, crow: 0, smile: 0, marionette: 0, neck: 0, ageSpots: 0 }, { cheek: 'both', size: 0.5, depth: 0.5, height: 0 }, exprWeights('happy'), null)).toBe(2);
    expect(u.uDimple.value.x).toBe(3);
  });
});

describe('dimples in the face surface', () => {
  const p = HEADS[0].p;
  it('a dimple is a small dent beside the mouth, within the relief limit; none = the same head', () => {
    const h0 = headFromParams(p, 0, 0), h1 = headFromParams(p, 0, 0, { cheek: 'left', size: 0.6, depth: 1, height: 0 });
    expect(headFromParams(p, 0, 0, null)).toEqual(h0);
    expect(headFromParams(p, 0, 0, { cheek: 'none', size: 1, depth: 1, height: 0 })).toEqual(h0);
    const x = 0.15 * (h1.rx / 0.35), y = -0.205 * (h1.ry / 0.39) + 0.008;
    const d = faceRelief(h1, x, y) - faceRelief(h0, x, y);
    expect(d).toBeLessThan(-0.002);
    expect(Math.abs(faceRelief(h1, x, y))).toBeLessThanOrEqual(RELIEF_MAX);
    // only the left cheek
    expect(Math.abs(faceRelief(h1, -x, y) - faceRelief(h0, -x, y))).toBeLessThan(1e-9);
  });

  it('the head job key changes with dimple geometry only (not with lines or age amount)', () => {
    const key = (f: (l: typeof DEFAULT_LOOK) => void) => {
      const l = normalizeLook(structuredClone(DEFAULT_LOOK));
      f(l);
      return jobKey(headJob(l, headFromParams(HEADS[l.pick.head!].p, l.tune, 0, l.dimples), false));
    };
    const k0 = key(() => undefined);
    expect(key((l) => { l.lines = { forehead: 1, frown: 1, crow: 1, smile: 1, marionette: 1, neck: 1, ageSpots: 1 }; })).toBe(k0);
    expect(key((l) => { l.age = { stage: 'senior', amount: 0.3 }; })).toBe(k0);
    expect(key((l) => { l.dimples = { cheek: 'both', size: 0.5, depth: 0.5, height: 0 }; })).not.toBe(k0);
  });
});
