import { describe, expect, it } from 'vitest';
import { HEADS } from './face';
import { headFromParams } from '../sculptV2';

/** sumanova-us-111: bone-structure params on every head. */
const FAMILIES = ['Oval', 'Round', 'Square', 'Heart', 'Long', 'Diamond', 'Pear', 'Soft', 'Wide', 'Narrow'];
const UNIT = ['browRidge', 'cheekbone', 'temple', 'underCheek', 'jawAngle', 'chinPad', 'chinCleft', 'smileFold'] as const;
const SIGNED = ['cheekHeight', 'chinWidth'] as const;

describe('head catalogue: bone structure', () => {
  it('ids, names and family order never change', () => {
    expect(HEADS.map((v) => v.name)).toEqual(FAMILIES.flatMap((f) => Array.from({ length: 10 }, (_, i) => `${f} ${i + 1}`)));
    HEADS.forEach((v, i) => {
      expect(v.id).toBe(i);
      expect(v.family).toBe(FAMILIES[Math.floor(i / 10)]);
    });
  });

  it('every head has the new params in range', () => {
    for (const v of HEADS) {
      for (const k of UNIT) {
        expect(v.p[k], `${v.name}.${k}`).toBeGreaterThanOrEqual(0);
        expect(v.p[k], `${v.name}.${k}`).toBeLessThanOrEqual(1);
      }
      for (const k of SIGNED) {
        expect(v.p[k], `${v.name}.${k}`).toBeGreaterThanOrEqual(-1);
        expect(v.p[k], `${v.name}.${k}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('families have their characteristic structure', () => {
    const fam = (f: string) => HEADS.filter((v) => v.family === f).map((v) => v.p);
    const mean = (f: string, k: (typeof UNIT)[number] | (typeof SIGNED)[number]) => fam(f).reduce((a, p) => a + (p[k] ?? 0), 0) / 10;
    expect(mean('Square', 'jawAngle')).toBeGreaterThan(mean('Oval', 'jawAngle') + 0.3);
    expect(mean('Square', 'chinWidth')).toBeGreaterThan(0.4);
    expect(mean('Heart', 'cheekHeight')).toBeGreaterThan(0.4);
    expect(mean('Heart', 'chinWidth')).toBeLessThan(-0.3);
    expect(mean('Diamond', 'cheekbone')).toBeGreaterThan(0.75);
    expect(mean('Diamond', 'temple')).toBeGreaterThan(0.5);
    for (const k of ['browRidge', 'cheekbone', 'jawAngle'] as const) {
      expect(mean('Soft', k)).toBeLessThan(mean('Oval', k));
      expect(mean('Round', k)).toBeLessThan(mean('Oval', k));
    }
  });

  it('the ten steps inside a family differ in structure too', () => {
    for (const f of FAMILIES) {
      const keys = new Set(HEADS.filter((v) => v.family === f).map((v) => UNIT.map((k) => v.p[k]!.toFixed(3)).join(',')));
      expect(keys.size, f).toBe(10);
    }
  });

  it('headFromParams blends masculine → feminine structure', () => {
    for (const v of HEADS) {
      const m = headFromParams(v.p, 0, 0), f = headFromParams(v.p, 0, 1), mid = headFromParams(v.p, 0, 0.5);
      expect(m.jawAngle!, v.name).toBeGreaterThan(f.jawAngle! - 1e-9);
      expect(m.browRidge!, v.name).toBeGreaterThan(f.browRidge! - 1e-9);
      expect(f.cheekHeight!, v.name).toBeGreaterThan(m.cheekHeight!);
      // blended, not switched
      expect(mid.cheekHeight!).toBeGreaterThan(m.cheekHeight!);
      expect(mid.cheekHeight!).toBeLessThanOrEqual(f.cheekHeight!);
      expect(f.fem).toBe(1);
    }
    const p = HEADS[22].p; // Square 3: a strong jaw
    expect(headFromParams(p, 0, 0).jawAngle! - headFromParams(p, 0, 1).jawAngle!).toBeGreaterThan(0.15);
  });
});
