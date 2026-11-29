// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { foldSkinGeometry, foldSpec, lidAngles, lidCreaseCurve, lidMargin, lowerLidGeometry, upperLidGeometry } from './lids';
import { LASH_LOD_PX, lashCounts, lashLod, lowerLashGeometry, tuneLashes, upperLashGeometry } from './lashes';
import { normalizeEyeLid, resolveLid, underEyeCode } from '../look/lid';
import { COLOR_KEYS, DEFAULT_LOOK, normalizeLook, TUNE_KEYS, TUNE_LID } from '../look/config';
import { EYE_SHAPES, LASHES, HEADS } from '../look/face';
import { headFromParams } from '../sculptV2';

// sumanova-us-120: lids and lashes for every eye
const er = 0.081;

describe('lid data', () => {
  it('normalises eyeLid; tune keys clamp; the lashes colour key; old looks unchanged', () => {
    expect(normalizeEyeLid({ type: 'hooded', underEye: 'nope' })).toEqual({ type: 'hooded', underEye: 'auto' });
    expect(normalizeEyeLid({ type: 'auto', underEye: 'auto' })).toBeUndefined();
    expect(normalizeEyeLid(3)).toBeUndefined();
    const l = normalizeLook({ ...structuredClone(DEFAULT_LOOK), tune: { lashMascara: 4, lidHood: -3 }, color: { ...DEFAULT_LOOK.color, lashes: '#123456' } });
    expect([l.tune.lashMascara, l.tune.lidHood, l.color.lashes]).toEqual([1, -1, '#123456']);
    const old = normalizeLook({ v: 2, pick: {}, color: {} });
    expect(old.eyeLid).toBeUndefined();
    expect(old.color.lashes).toBeNull();
    for (const k of TUNE_LID) expect(old.tune[k]).toBe(0);
    expect(COLOR_KEYS).toContain('lashes');
    expect(TUNE_KEYS.slice(-TUNE_LID.length)).toEqual([...TUNE_LID]);
  });

  it("'auto' maps from the eye variant: fold 0 monolid, 1 double, 2 hooded, deep → deep-set", () => {
    expect(resolveLid({ fold: 0, crease: 0, deep: 0 })).toBe('monolid');
    expect(resolveLid({ fold: 1, crease: 1, deep: 0 })).toBe('double');
    expect(resolveLid({ fold: 2, crease: 1, deep: 0 })).toBe('hooded');
    expect(resolveLid({ fold: 2, crease: 1, deep: 1 })).toBe('deepset');
    expect(resolveLid({ fold: 1, crease: 1, deep: 0 }, { type: 'epicanthic', underEye: 'auto' })).toBe('epicanthic');
    // every catalogue eye keeps a type (old looks keep their fold character)
    for (const e of EYE_SHAPES) expect(['monolid', 'double', 'hooded', 'deepset']).toContain(resolveLid(e.p));
  });

  it('under-eyes: auto / flat = today (no head change); soft / puffy / bags enter the head', () => {
    expect(underEyeCode('auto')).toBe(0);
    expect(headFromParams(HEADS[0].p, 0, 0, null, 'flat').underEye).toBeUndefined();
    expect(headFromParams(HEADS[0].p, { underEyeAmount: 1 }, 0, null, 'bags').underEye).toEqual([3, 1]);
  });
});

describe('lid geometry', () => {
  it('the mobile lid rotation and the EyeMat contact-shadow angle come from ONE function', () => {
    const base = { open: -0.8, lower: 0.1, closed: false };
    const o = { upper: 0.2, lower: -0.1, blink: 0.5 };
    const a = lidAngles(base, o);
    expect(a.upper).toBeCloseTo(-0.6 + (1.35 + 0.6) * 0.5, 10);
    expect(a.lower).toBeCloseTo(0, 10);
    expect(lidAngles({ ...base, closed: true }, o).upper).toBe(1.35);
    expect(lidAngles(base, null)).toEqual({ upper: -0.8, lower: 0.1 });
  });

  it('every lid vertex carries its head-local rest position', () => {
    const rest = new THREE.Matrix4().makeTranslation(0.14, -0.03, 0.3);
    for (const g of [upperLidGeometry(er, lidMargin(er), false, rest), lowerLidGeometry(er, lidMargin(er), rest), foldSkinGeometry(foldSpec('hooded', er, -0.8), 1, rest)!]) {
      const p = g.getAttribute('position'), r = g.getAttribute('restHead');
      expect(r.count).toBe(p.count);
      expect(r.getX(0)).toBeCloseTo(p.getX(0) + 0.14, 6);
    }
  });

  it('the crease curve sits on the lid above the eye; monolids / epicanthic have none', () => {
    for (const t of ['double', 'hooded', 'deepset'] as const) {
      const c = lidCreaseCurve(t, er, -0.8);
      expect(c.length).toBeGreaterThan(5);
      for (const p of c) {
        expect(p.length()).toBeGreaterThan(er * 1.0);
        expect(p.length()).toBeLessThan(er * 1.5);
      }
    }
    expect(lidCreaseCurve('monolid', er, -0.8)).toEqual([]);
    expect(lidCreaseCurve('epicanthic', er, -0.8)).toEqual([]);
    expect(foldSpec('epicanthic', er, -0.8).inner).not.toBeNull();
    expect(foldSpec('monolid', er, -0.8)).toEqual({ skin: null, inner: null, crease: null });
  });
});

describe('lashes', () => {
  it('card count stays within bounds for every lash variant and volume', () => {
    for (const l of LASHES) for (const vol of [-1, 0, 1]) {
      const c = lashCounts(tuneLashes(l.p, { lashVolume: vol, lashMascara: 1 }));
      expect(c.cards).toBeGreaterThanOrEqual(6);
      expect(c.cards).toBeLessThanOrEqual(40);
      expect(c.per).toBeGreaterThanOrEqual(4);
      expect(c.per).toBeLessThanOrEqual(6);
    }
  });

  it('mascara never shortens or thins the lashes', () => {
    for (const l of LASHES.filter((_, i) => i % 7 === 0)) {
      let prev = tuneLashes(l.p, { lashMascara: 0 });
      for (const m of [0.25, 0.5, 0.75, 1]) {
        const cur = tuneLashes(l.p, { lashMascara: m });
        expect(cur.len).toBeGreaterThanOrEqual(prev.len);
        expect(cur.thick ?? 1).toBeGreaterThanOrEqual(prev.thick ?? 1);
        expect(cur.clump ?? 0).toBeGreaterThanOrEqual(prev.clump ?? 0);
        prev = cur;
      }
    }
  });

  it('LOD below 80 px eye-to-eye: a simplified strip with far fewer triangles', () => {
    expect(LASH_LOD_PX).toBe(80);
    expect(lashLod(79)).toBe(true);
    expect(lashLod(80)).toBe(false);
    const p = tuneLashes(LASHES[35].p);
    const opts = { er, s: 1, p, lash: '#1a1110', liner: '#1a1110', linerW: 0.5, wing: true, double: false, margin: lidMargin(er) };
    const full = upperLashGeometry({ ...opts, lod: false }).index!.count, small = upperLashGeometry({ ...opts, lod: true }).index!.count;
    expect(small).toBeLessThan(full / 3);
    // no lash variant: the liner only
    expect(upperLashGeometry({ ...opts, p: null, lod: false }).getAttribute('lashFib').array.every((v) => v === 0)).toBe(true);
    expect(lowerLashGeometry({ er, s: -1, p: null, lash: '#000000', edge: '#663322', edgeW: 0.003, lod: false, margin: lidMargin(er) }).getAttribute('position').count).toBeGreaterThan(0);
  });
});
