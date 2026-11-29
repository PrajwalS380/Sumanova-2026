import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import * as THREE from 'three';

vi.mock('@react-three/fiber', async () => {
  const T = await import('three');
  return { useFrame: () => undefined, useThree: () => ({ camera: new T.PerspectiveCamera(30), size: { width: 300, height: 300 } }) };
});

import { BROW_N, browBuilds, browCeiling, browCurve, browFloor, buildBrowGeometry, ribbonStats, strandCount, tunedBrow } from './brows';
import { Brows } from './Face';
import { BROWS, HEADS } from '../look/face';
import { headFromParams } from '../sculptV2';
import { smooth, surfaceZ } from '../sculpt';
import { BROW_EXPR, BROW_GROOMS, normalizeBrowStyle } from '../look/brow';
import { DEFAULT_LOOK, normalizeLook, TUNE_BROW, TUNE_KEYS, type Expression, type Tune } from '../look/config';

// sumanova-us-119: real-hair brows that move
const h = headFromParams(HEADS[0].p, 0);
const F = { ex: 0.1425, ey: -0.033, er: 0.081 };

/** the pre-story brow path (Face.tsx Brows, neutral expression) */
function oldPath(p: (typeof BROWS)[number]['p'], s: number) {
  const by = F.ey + F.er * 1.55;
  const xi = s * (F.ex - F.er * 0.95), xo = s * (F.ex + F.er * 1.15 * p.len);
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const x = xi + (xo - xi) * t;
    const archK = Math.exp(-(((t - p.archPos) / 0.32) ** 2));
    const y = by + p.arch * archK - p.tail * smooth(p.archPos, 1, t);
    return [x, y, surfaceZ(h, x, y) + 0.006];
  });
}

describe('browCurve', () => {
  it('zero tune = the old brow path for all 100 variants (within 1e-6)', () => {
    for (const b of BROWS) for (const s of [-1, 1]) {
      const c = browCurve(h, b.p, F, s, {});
      const o = oldPath(b.p, s);
      expect(c.pts).toHaveLength(BROW_N);
      c.pts.forEach((q, i) => {
        expect(Math.abs(q.x - o[i][0])).toBeLessThan(1e-6);
        expect(Math.abs(q.y - o[i][1])).toBeLessThan(1e-6);
        expect(Math.abs(q.z - o[i][2])).toBeLessThan(1e-6);
      });
    }
  });

  it('guard rails hold for 400 random extreme tunes: never onto the lid, never into the hairline', () => {
    let seed = 3;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 400; i++) {
      const t = Object.fromEntries(TUNE_BROW.map((k) => [k, Math.sign(r()) * Math.min(1, Math.abs(r()) * 1.5)])) as Partial<Tune>;
      const b = BROWS[i % BROWS.length].p;
      for (const s of [-1, 1]) {
        const c = browCurve(h, b, F, s, t);
        c.pts.forEach((q, k) => {
          const tt = k / (BROW_N - 1);
          if (tt <= 0.7) expect(q.y - c.width(tt)).toBeGreaterThanOrEqual(browFloor(F) - 1e-9);
        });
        const top = Math.max(...c.pts.map((q, k) => q.y + c.width(k / (BROW_N - 1))));
        expect(top).toBeLessThanOrEqual(browCeiling(F) + 0.02);
      }
    }
  });

  it('every slider moves the brow; −1 gap brings the heads together (unibrow)', () => {
    const base = browCurve(h, BROWS[11].p, F, 1, {});
    for (const k of TUNE_BROW) {
      for (const v of [-1, 1]) {
        const c = browCurve(h, BROWS[11].p, F, 1, { [k]: v });
        const moved = c.pts.some((q, i) => q.distanceTo(base.pts[i]) > 1e-4) || Math.abs(tunedBrow(BROWS[11].p, { [k]: v }).thick - BROWS[11].p.thick) > 1e-6 || Math.abs(tunedBrow(BROWS[11].p, { [k]: v }).inner - BROWS[11].p.inner) > 1e-6;
        expect([k, v, moved]).toEqual([k, v, true]);
      }
    }
    expect(Math.abs(browCurve(h, BROWS[11].p, F, 1, { browGap: -1 }).xi)).toBeLessThan(0.01);
  });
});

describe('strand brows', () => {
  it('60–140 strands per brow, ≤ 280 per face, one geometry', () => {
    for (const b of BROWS.filter((_, i) => i % 9 === 0)) {
      for (const g of BROW_GROOMS) {
        const n = strandCount(b.p, g);
        expect(n).toBeGreaterThanOrEqual(60);
        expect(n).toBeLessThanOrEqual(140);
        const geo = buildBrowGeometry(h, b.p, F, {}, { groom: g, fill: 0.3 });
        expect(ribbonStats(geo).strands).toBeLessThanOrEqual(280);
        expect(ribbonStats(geo).strands).toBeGreaterThan(80);
      }
    }
  });

  it('slits leave clean gaps (no hair and no fill there)', () => {
    const slit = BROWS.find((b) => b.p.slits === 1)!.p;
    const geo = buildBrowGeometry(h, slit, F, {});
    const t = geo.getAttribute('browT'), c = geo.getAttribute('color');
    for (let i = 0; i < t.count; i++) {
      const tt = t.getX(i);
      if (tt > 0.62 && tt < 0.72) expect(c.getW(i)).toBe(0);
    }
  });
});

describe('brow data + motion', () => {
  it('browStyle normalises; brow tune keys clamp; old looks unchanged', () => {
    expect(normalizeBrowStyle({ groom: 'brushed', fill: 3 })).toEqual({ groom: 'brushed', fill: 1 });
    expect(normalizeBrowStyle({ groom: 'nope' })).toBeUndefined();
    expect(normalizeBrowStyle({ groom: 'natural', fill: 0.3 })).toBeUndefined();
    const l = normalizeLook({ ...structuredClone(DEFAULT_LOOK), tune: { browArch: 5, browGap: -9 } });
    expect([l.tune.browArch, l.tune.browGap]).toEqual([1, -1]);
    const old = normalizeLook({ v: 2, pick: {}, color: {} });
    expect(old.browStyle).toBeUndefined();
    for (const k of TUNE_BROW) expect(old.tune[k]).toBe(0);
    { const i = TUNE_KEYS.indexOf(TUNE_BROW[0]); expect(TUNE_KEYS.slice(i, i + TUNE_BROW.length)).toEqual([...TUNE_BROW]); }
  });

  it('the expression table covers every expression', () => {
    const all: Expression[] = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'laughing', 'crying', 'winking', 'blushing', 'sleeping', 'tongue'];
    for (const e of all) expect(BROW_EXPR[e]).toBeDefined();
    expect(BROW_EXPR.surprised.L.raise).toBe(1);
    expect(BROW_EXPR.angry.R.inner).toBe(-1);
    expect(BROW_EXPR.winking.R.raise).toBeGreaterThan(BROW_EXPR.winking.L.raise);
  });

  it('changing the expression never rebuilds the brow geometry', () => {
    const props = { h, p: BROWS[11].p, color: '#2a1d16', ...F, pierce: null, tune: {} };
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender, unmount } = render(<Brows {...props} e="neutral" />);
    const n = browBuilds();
    for (const e of ['surprised', 'angry', 'sad', 'winking'] as Expression[]) rerender(<Brows {...props} e={e} />);
    expect(browBuilds()).toBe(n);
    rerender(<Brows {...props} e="angry" tune={{ browArch: 0.5 }} />);
    expect(browBuilds()).toBe(n + 1);
    unmount();
    err.mockRestore();
    expect(THREE).toBeDefined();
  });
});
