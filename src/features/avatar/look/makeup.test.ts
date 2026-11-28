// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MAKEUP_PRESETS, MAX_GEMS, PAINT_DESIGNS, normalizeMakeup } from './makeup';
import { DEFAULT_LOOK, normalizeLook } from './config';
import { linerLash } from '../render/Makeup';
import { emptyLayers, packMakeup, MAX_AREAS, MAX_POINTS } from '../render/skinLayers';

// sumanova-us-115: makeup studio
describe('makeup data', () => {
  it('normalises enums, clamps, caps gems, keeps reserved lips, drops empties', () => {
    const gems = Array.from({ length: 20 }, (_, i) => ({ at: [0.01 * i, 0, 0.3], size: 2, color: 'nope' }));
    const m = normalizeMakeup({
      finish: 'shiny', contour: 3, highlight: -1, blush: { style: 'apples', amount: 0.5 }, eyeshadow: { style: 'rainbow', amount: 1 },
      liner: { style: 'wing', thick: 5, color: '#123456' }, kajal: { upper: 0.5, lower: 2, smudge: -1 }, bindi: { shape: 'stone', y: 9 },
      sindoor: 0.5, gems, glitter: { area: 'lids', amount: 0 }, paint: { design: 'holi', amount: 0.7 }, lips: { finish: 'gloss' },
    })!;
    expect(m.finish).toBeUndefined();
    expect(m.contour).toBe(1);
    expect(m.highlight).toBeUndefined();
    expect(m.eyeshadow).toBeUndefined();
    expect(m.liner).toEqual({ style: 'wing', thick: 1, color: '#123456' });
    expect(m.kajal).toEqual({ upper: 0.5, lower: 1, smudge: 0, color: '#141010' });
    expect(m.bindi?.y).toBe(1);
    expect(m.gems).toHaveLength(MAX_GEMS);
    expect(m.gems![0]).toEqual({ at: [0, 0, 0.3], size: 1, color: '#e8f4ff' });
    expect(m.glitter).toBeUndefined();
    expect(m.paint?.design).toBe('holi');
    expect(m.lips).toEqual({ finish: 'gloss' });
    expect(normalizeMakeup({ finish: 'natural', liner: { style: 'none' } })).toBeUndefined();
  });

  it('old looks gain no makeup; the old colour keys still work as defaults', () => {
    const old = normalizeLook({ v: 2, pick: {}, color: { shadow: '#8a4a6a', blush: '#ff8080', liner: '#1a1110' } });
    expect(old.makeup).toBeUndefined();
    expect([old.color.shadow, old.color.blush, old.color.liner]).toEqual(['#8a4a6a', '#ff8080', '#1a1110']);
    const u = emptyLayers();
    expect(packMakeup(u, { eyeshadow: { style: 'lid', amount: 1, shimmer: 0 }, blush: { style: 'apples', amount: 1 } }, { shadow: '#8a4a6a', blush: '#ff8080', liner: null, partX: 0, hatOn: false })).toBe(2);
    // the eyeshadow without its own colour uses colour.shadow (calibrated, so not identical numbers — but not the default plum)
    expect(u.uMkC.value[0].w).toBe(1);
  });

  it('every preset is valid, survives a save round-trip, and touches only makeup', () => {
    expect(MAKEUP_PRESETS.map((p) => p.id)).toEqual(['everyday', 'office', 'party', 'bold', 'bridal', 'festival', 'sports', 'none']);
    for (const p of MAKEUP_PRESETS) {
      const base = normalizeLook(structuredClone(DEFAULT_LOOK));
      const l = normalizeLook({ ...base, makeup: p.makeup });
      expect(l.makeup).toEqual(p.makeup ? normalizeMakeup(p.makeup) : undefined);
      const { makeup: _a, ...rest1 } = l;
      const { makeup: _b, ...rest2 } = base;
      expect(rest1).toEqual(rest2);
    }
    expect(PAINT_DESIGNS).toHaveLength(12);
  });
});

describe('makeup rendering', () => {
  const lashes = { len: 1, density: 1, liner: 0.3, wing: 0.2, wingUp: 0.3, bottom: 0.4 };
  it('liner precedence: the lash variant\'s own liner unless a makeup liner is chosen', () => {
    expect(linerLash(lashes, undefined)).toBe(lashes);
    expect(linerLash(lashes, { style: 'none', thick: 0.5 })).toBe(lashes);
    const cat = linerLash(lashes, { style: 'cat', thick: 0.5 })!;
    expect(cat.wing).toBeGreaterThan(lashes.wing);
    expect([cat.len, cat.density, cat.bottom]).toEqual([1, 1, 0.4]); // lash strands stay
    expect(linerLash(null, { style: 'wing', thick: 0.5 })!.density).toBe(0); // liner without lashes
  });

  it('a full Bridal look + 12 gems stays within the fixed uniform budget', () => {
    const bridal = normalizeMakeup({ ...MAKEUP_PRESETS.find((p) => p.id === 'bridal')!.makeup, gems: Array.from({ length: 12 }, () => ({ at: [0.1, 0.05, 0.3], size: 0.5, color: '#ffffff' })), paint: { design: 'diya', amount: 1 }, glitter: { area: 'temples', amount: 1 } })!;
    const u = emptyLayers();
    expect(packMakeup(u, bridal, { shadow: null, blush: null, liner: null, partX: 0, hatOn: false })).toBeGreaterThan(5);
    expect(u.uMk.value).toHaveLength(6);
    expect(u.uMkC.value).toHaveLength(10);
    // vec4 uniforms of the whole skin-layer system (us-113 + us-114 + us-115)
    const total = MAX_POINTS * 3 + MAX_AREAS * 2 + 2 + 5 + 6 + 10;
    expect(total).toBeLessThanOrEqual(128);
    // sindoor hidden under a hat
    packMakeup(u, bridal, { shadow: null, blush: null, liner: null, partX: 0, hatOn: true });
    expect(u.uMk.value[4].z).toBe(1);
  });
});
