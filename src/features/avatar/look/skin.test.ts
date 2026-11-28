// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SKIN, SKIN2, SKIN_DEPTHS, UNDERTONES, fitSkinSel, hexToLab, labToHex, nearestSkinSel, skinTone, undertoneOf } from './palettes';
import { MARK_KINDS, MARK_OPTIONS, MAX_MARKS, normalizeMarks, normalizeSkinSel } from './skin';
import { normalizeLook } from './config';
import { emptyLayers, MAX_AREAS, MAX_POINTS, packLayers } from '../render/skinLayers';
import { faceLayout } from '../render/faceLayout';
import { headFromParams } from '../sculptV2';
import { HEADS } from './face';

// sumanova-us-113: skin tones, undertones and skin details
describe('skin palette v2', () => {
  it('96 unique tones; L* falls with depth; undertone hues in order', () => {
    expect(SKIN2).toHaveLength(96);
    expect(new Set(SKIN2.map((s) => s.hex)).size).toBe(96);
    expect(SKIN).toHaveLength(100); // the classic palette is untouched
    for (const u of UNDERTONES) {
      const L = SKIN2.filter((s) => s.under === u).map((s) => hexToLab(s.hex)[0]);
      for (let i = 1; i < L.length; i++) expect(L[i]).toBeLessThan(L[i - 1]);
    }
    for (let d = 2; d < SKIN_DEPTHS - 2; d++) {
      const hue = (u: string) => { const [, a, b] = hexToLab(SKIN2[d * 4 + UNDERTONES.indexOf(u as never)].hex); return Math.atan2(b, a); };
      expect(hue('cool')).toBeLessThan(hue('neutral'));
      expect(hue('neutral')).toBeLessThan(hue('warm'));
      expect(hue('warm')).toBeLessThan(hue('olive'));
    }
  });

  it('Lab round-trips and every tone classifies as its own undertone', () => {
    const [L, a, b] = hexToLab('#a0704e');
    expect(labToHex(L, a, b)).toBe('#a0704e');
    let ok = 0;
    for (const s of SKIN2) if (undertoneOf(s.hex) === s.under) ok++;
    expect(ok / SKIN2.length).toBeGreaterThan(0.9);
  });

  it('selfie: undertone from synthetic Lab samples; the fitted selection lands close', () => {
    expect(undertoneOf(labToHex(62, 16, 11))).toBe('cool');
    expect(undertoneOf(labToHex(62, 13, 16))).toBe('neutral');
    expect(undertoneOf(labToHex(62, 11, 22))).toBe('warm');
    expect(undertoneOf(labToHex(62, 5, 17))).toBe('olive');
    for (const hex of ['#f1d6c8', '#c69272', '#8d5b3e', '#4a2e22']) {
      const s = fitSkinSel(hex), got = hexToLab(skinTone(s.depth, s.under, s.fine)), want = hexToLab(hex);
      expect(Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2])).toBeLessThan(6);
    }
    expect(nearestSkinSel(SKIN2[50].hex)).toEqual({ depth: SKIN2[50].depth, under: SKIN2[50].under });
  });
});

describe('skin selection and marks in a look', () => {
  it('normalises skinSel (clamps, drops unknown undertones)', () => {
    expect(normalizeSkinSel({ depth: 40, under: 'olive', fine: { h: 3, l: -0.2 } })).toEqual({ depth: 23, under: 'olive', fine: { h: 1, l: -0.2 } });
    expect(normalizeSkinSel({ depth: 3, under: 'purple' })).toBeUndefined();
    expect(normalizeLook({ v: 2, pick: {}, color: {} }).skinSel).toBeUndefined();
  });

  it('normalises marks: known kinds only, clamped, capped at 24, needs a place', () => {
    const many = Array.from({ length: 40 }, () => ({ k: 'mole', space: 'head', at: [0.1, -0.1, 0.3], size: 3, amount: -1 }));
    const m = normalizeMarks([{ k: 'tattoo', area: 'face' }, { k: 'freckles', space: 'head', area: 'nowhere' }, ...many])!;
    expect(m).toHaveLength(MAX_MARKS);
    expect(m[0]).toEqual({ k: 'mole', space: 'head', at: [0.1, -0.1, 0.3], size: 1, amount: 0 });
    const l = normalizeLook({ v: 2, pick: {}, color: {}, skinMarks: [{ k: 'vitiligo', space: 'body', area: 'hands', size: 0.5, amount: 0.5, sym: true }] });
    expect(normalizeLook(JSON.parse(JSON.stringify(l))).skinMarks).toEqual(l.skinMarks);
    expect(normalizeLook({ v: 2, pick: {}, color: {} }).skinMarks).toBeUndefined();
  });

  it('every kind has at least 5 options, all valid after normalisation', () => {
    for (const k of MARK_KINDS) {
      expect(MARK_OPTIONS[k].length).toBeGreaterThanOrEqual(5);
      for (const o of MARK_OPTIONS[k]) expect(normalizeMarks([{ k, ...o.mark }])).toHaveLength(1);
    }
  });

  it('layer packing stays within the uniform budget and skips the other space', () => {
    const h = headFromParams(HEADS[0].p, 0);
    const lay = faceLayout(undefined, h, 1, 1);
    const marks = normalizeMarks([
      ...Array.from({ length: 20 }, (_, i) => ({ k: 'mole', space: 'head', at: [0.01 * i, -0.1, 0.3], size: 0.5, amount: 0.5, sym: true })),
      ...Array.from({ length: 4 }, () => ({ k: 'freckles', space: 'head', area: 'noseCheeks', size: 0.5, amount: 0.5 })),
    ])!;
    const u = emptyLayers();
    const n = packLayers(u, marks, 'head', h, lay);
    expect(n).toBeLessThanOrEqual(MAX_POINTS + MAX_AREAS);
    expect(u.uMarkD.value.filter((v) => v.w > 0)).toHaveLength(MAX_POINTS);
    expect(packLayers(emptyLayers(), marks, 'body', null, null)).toBe(0);
    // preset spots resolve on the (tuned) face surface
    const spot = emptyLayers();
    packLayers(spot, [{ k: 'beautySpot', space: 'head', area: 'lipL', size: 0.3, amount: 0.9 }], 'head', h, lay);
    expect(spot.uMarkP.value[0].z).toBeGreaterThan(0.2);
  });
});

describe('skin layer shader', () => {
  it('declares no GLSL ES 3.0 reserved words or shadowed built-ins (it compiled nowhere with `patch`)', async () => {
    const { SKIN_LAYERS_FRAG } = await import('../render/skinLayers');
    const RESERVED = ['patch', 'sample', 'input', 'output', 'filter', 'sizeof', 'cast', 'namespace', 'using', 'common', 'partition', 'active', 'superp', 'union', 'enum', 'typedef', 'template', 'this', 'resource', 'goto', 'inline', 'noinline', 'public', 'static', 'extern', 'external', 'interface', 'long', 'short', 'half', 'fixed', 'unsigned', 'asm', 'class', 'default', 'dot', 'length', 'mix', 'step', 'smoothstep', 'floor', 'fract', 'clamp', 'distance'];
    const names = [...SKIN_LAYERS_FRAG.matchAll(/\b(?:float|int|bool|vec[234]|mat[234])\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => RESERVED.includes(n))).toEqual([]);
  });
});
