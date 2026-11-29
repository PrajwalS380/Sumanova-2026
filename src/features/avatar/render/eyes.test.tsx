import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

// r3f's frame loop isn't available outside a <Canvas>; the eyes only use it for blinks
vi.mock('@react-three/fiber', async () => {
  const THREE = await import('three');
  return { useFrame: () => undefined, useThree: () => ({ camera: new THREE.PerspectiveCamera(30), size: { width: 300, height: 300 } }) };
});

import { Eyes } from './Face';
import { faceLayout } from './faceLayout';
import { EYE_SHAPES, HEADS, LASHES } from '../look/face';
import { headFromParams } from '../sculptV2';
import type { Expression } from '../look/config';

// sumanova-us-116: ONE eye mesh per open eye (was ~8: eyeball, 4 caps, 2 catch-lights, caruncle)
describe('eye meshes', () => {
  const h = headFromParams(HEADS[0].p, 0);
  const count = (expression: Expression, eyes = EYE_SHAPES[0].p) => {
    const lay = faceLayout({}, h, eyes.size, 1);
    const f = {
      h, skin: '#d9a07a', eyes, lashes: LASHES[0]?.p ?? null, expression, animate: false, tune: {},
      colors: { eyes: '#5a3a24', brows: '#2a1a10', beard: '#2a1a10', lips: null, shadow: null, blush: null, liner: null },
    };
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container, unmount } = render(<Eyes f={f as never} ex={lay.ex} ey={lay.ey} er={lay.er} lay={lay} />);
    err.mockRestore();
    const n = container.querySelectorAll('mesh[name="eyeball"]').length;
    const spheresPerEyeball = [...container.querySelectorAll('mesh[name="eyeball"]')].map((m) => m.querySelectorAll('*').length);
    unmount();
    return { n, spheresPerEyeball };
  };

  it('each open eye is a single eyeball mesh (no stacked caps / catch-light spheres)', () => {
    // Deep-set (80) adds a canvas-textured shadow (no 2D canvas in jsdom) — not an eye mesh
    for (const e of [0, 10, 20, 60, 70, 90]) {
      const r = count('neutral', EYE_SHAPES[e].p);
      expect(r.n).toBe(2);
      expect(r.spheresPerEyeball).toEqual([1, 1]); // one sphereGeometry child, nothing else
    }
  });

  it('closed eyes have no eyeball; a wink keeps one', () => {
    expect(count('sleeping').n).toBe(0);
    expect(count('winking').n).toBe(1);
  });
});
