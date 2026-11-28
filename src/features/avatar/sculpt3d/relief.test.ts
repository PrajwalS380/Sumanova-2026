// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HEADS, NOSES, EARS, type HeadP } from '../look/face';
import { headFromParams } from '../sculptV2';
import { deform, faceAnchors, faceRelief, RELIEF_MAX, skullDir, skullDist, surfaceZ, type HeadShape } from '../sculpt';
import { headField } from './head';

/** sumanova-us-111: one shared face surface with bone structure. */
const REPS = [2, 12, 22, 32, 42, 52, 62, 72, 82, 92];
const ALL1: Partial<HeadP> = { browRidge: 1, cheekbone: 1, cheekHeight: 1, temple: 1, underCheek: 1, jawAngle: 1, chinPad: 1, chinWidth: 1, chinCleft: 1, smileFold: 1 };
const heads = (): [string, HeadShape][] => {
  const out: [string, HeadShape][] = [];
  for (const id of REPS) for (const fem of [0, 1]) out.push([`${HEADS[id].name} fem ${fem}`, headFromParams(HEADS[id].p, 0, fem)]);
  // strongest settings (both chin extremes, low and high cheekbones)
  out.push(['all max', headFromParams({ ...HEADS[2].p, ...ALL1 }, 0, 0)]);
  out.push(['all max, pointed, low', headFromParams({ ...HEADS[52].p, ...ALL1, chinWidth: -1, cheekHeight: -1 }, 1, 1)]);
  return out;
};

describe('faceRelief', () => {
  it('stays within ±RELIEF_MAX everywhere', () => {
    for (const [name, h] of heads()) {
      let worst = 0;
      for (let ix = -40; ix <= 40; ix++) for (let iy = -45; iy <= 30; iy++) {
        const x = (ix / 40) * h.rx, y = (iy / 45) * h.ry * h.chinLow;
        worst = Math.max(worst, Math.abs(faceRelief(h, x, y)));
      }
      expect(worst, name).toBeLessThanOrEqual(RELIEF_MAX + 1e-9);
    }
    expect(RELIEF_MAX).toBeLessThanOrEqual(0.014);
  });

  it('adds real structure at the strongest setting', () => {
    const h = headFromParams({ ...HEADS[2].p, ...ALL1 }, 0, 0);
    const A = faceAnchors(h);
    expect(faceRelief(h, A.ex, A.ey + 0.1)).toBeGreaterThan(0.006); // brow ridge
    expect(faceRelief(h, 0, A.chinY * 0.85 + 0.02)).toBeGreaterThan(0.004); // chin pad
    // the cleft is a groove in the chin pad
    expect(faceRelief(h, 0, A.chinY * 0.85 - 0.004)).toBeLessThan(faceRelief(h, 0.03, A.chinY * 0.85 - 0.004));
  });

  it('is 0 over the eye openings, around the mouth, at the nose root and at the ears', () => {
    for (const [name, h] of heads()) {
      const A = faceAnchors(h);
      const pts: [number, number, number?][] = [];
      for (const s of [-1, 1]) {
        // eye opening (centre, corners, lids)
        for (const [dx, dy] of [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.05], [0, -0.05], [0.05, 0.035]]) pts.push([s * A.ex + dx, A.ey + dy]);
        // mouth corners, lips and an open mouth's extent
        pts.push([s * 0.13, A.mouthY], [s * 0.08, A.mouthY - 0.06], [s * 0.06, A.mouthY + 0.03]);
        // ear root (3D)
        const ex = s * A.earX, ey = -0.035, ez = -0.024;
        const d = skullDir(h, ex, ey, ez);
        const v = deform(h, d[0], d[1], d[2], new THREE.Vector3());
        pts.push([v.x, v.y, v.z]);
      }
      pts.push([0, A.mouthY], [0, A.mouthY - 0.08], [0, A.ey], [0, -0.06], [0, -0.12], [0.02, -0.1]);
      for (const [x, y, z] of pts) expect(faceRelief(h, x, y, z), `${name} at ${x.toFixed(3)},${y.toFixed(3)}`).toBe(0);
    }
  });

  it('legacy heads without bone-structure params keep the plain surface', () => {
    const p = { ...HEADS[2].p } as Record<string, unknown>;
    for (const k of Object.keys(ALL1)) delete p[k];
    const h = headFromParams(p as unknown as HeadP, 0);
    for (let i = -10; i <= 10; i++) expect(faceRelief(h, i * 0.02, -0.15 + i * 0.01)).toBe(0);
  });
});

describe('deform / skullDist / surfaceZ agree (A6)', () => {
  /** 30 face points: eye centres, brow line, temples, under the eyes, cheeks, smile folds, mouth, chin, jaw corners. */
  const samples = (h: HeadShape): [string, number, number][] => {
    const A = faceAnchors(h);
    const out: [string, number, number][] = [];
    // the jaw corner, where the jawAngle lobe sits (on the front half of the side of the head)
    const r = Math.sqrt(1 - 0.72 * 0.72), jaw = deform(h, r * Math.sin(1.15), -0.72, r * Math.cos(1.15), new THREE.Vector3());
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'R' : 'L';
      out.push([`eye ${side}`, s * A.ex, A.ey]);
      out.push([`brow inner ${side}`, s * (A.ex - 0.06), A.ey + 0.1], [`brow mid ${side}`, s * A.ex, A.ey + 0.1], [`brow outer ${side}`, s * (A.ex + 0.07), A.ey + 0.095]);
      out.push([`temple ${side}`, s * (A.ex + 0.12), A.ey + 0.09]);
      out.push([`under eye ${side}`, s * A.ex, A.ey - 0.085]);
      out.push([`cheekbone ${side}`, s * (A.ex + 0.06), A.ey - 0.08], [`cheek apple ${side}`, s * (A.ex + 0.02), A.ey - 0.125], [`under cheek ${side}`, s * (A.ex + 0.07), -0.18]);
      out.push([`smile fold ${side}`, s * 0.125, -0.175]);
      out.push([`mouth corner ${side}`, s * 0.12, A.mouthY]);
      out.push([`jaw corner ${side}`, s * jaw.x * 0.97, jaw.y]);
      out.push([`chin side ${side}`, s * 0.06, A.chinY * 0.85]);
    }
    out.push(['chin', 0, A.chinY * 0.85], ['glabella', 0, A.ey + 0.11], ['forehead', 0, A.ey + 0.2], ['below the lower lip', 0, A.mouthY - 0.05]);
    return out;
  };

  it('the sculpted head field is 0 at (x, y, surfaceZ(x, y)) for 30 points on 10 heads', () => {
    let n = 0;
    for (const id of REPS) {
      const h = headFromParams({ ...HEADS[id].p }, 0, id % 20 === 2 ? 0 : 1);
      const f = headField(h, NOSES[id].p, EARS[id].p);
      const pts = samples(h);
      expect(pts.length).toBe(30);
      for (const [name, x, y] of pts) {
        const z = surfaceZ(h, x, y);
        expect(Math.abs(f.eval(x, y, z)), `${HEADS[id].name} ${name}`).toBeLessThan(0.002);
        expect(Math.abs(skullDist(h, x, y, z)), `${HEADS[id].name} ${name} skull`).toBeLessThan(0.001);
        n++;
      }
    }
    expect(n).toBe(300);
  });

  it('deform puts points on the skullDist surface, with the relief', () => {
    for (const [name, h] of heads()) {
      const v = new THREE.Vector3();
      for (let a = -1.4; a <= 1.4; a += 0.2) for (let uy = -0.9; uy <= 0.6; uy += 0.1) {
        const r = Math.sqrt(1 - uy * uy);
        deform(h, r * Math.sin(a), uy, r * Math.cos(a), v);
        expect(Math.abs(skullDist(h, v.x, v.y, v.z)), name).toBeLessThan(5e-4);
      }
    }
  });

  it('the skull field stays ≈ 1-Lipschitz with the strongest relief (no mesher holes)', () => {
    for (const [name, h] of heads().slice(-2)) {
      let worst = 0;
      const e = 1e-4;
      for (let ix = -20; ix <= 20; ix++) for (let iy = -24; iy <= 12; iy++) {
        const x = (ix / 20) * h.rx * 0.95, y = (iy / 24) * h.ry;
        const z0 = surfaceZ(h, x, y);
        if (z0 <= 0.02) continue;
        for (const dz of [-0.01, 0, 0.01]) {
          const z = z0 + dz;
          const d = skullDist(h, x, y, z);
          const g = Math.hypot(skullDist(h, x + e, y, z) - d, skullDist(h, x, y + e, z) - d, skullDist(h, x, y, z + e) - d) / e;
          worst = Math.max(worst, g);
        }
      }
      expect(worst, name).toBeLessThan(1.25);
    }
  });
});
