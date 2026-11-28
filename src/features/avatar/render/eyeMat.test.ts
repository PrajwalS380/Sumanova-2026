// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createEyeMat, EYE_GLSL, EYE_UNIFORM_NAMES, KEY_LIGHT_DIR } from './eyeMat';

// sumanova-us-116: one eye material
describe('EyeMat', () => {
  it('exposes the documented uniform contract (us-117 / us-118 / us-120 drive these)', () => {
    const m = createEyeMat();
    for (const k of ['uIrisCol', 'uIrisColL', 'uIrisColR', 'uIrisPattern', 'uLidUpper', 'uLidLower', 'uGaze', 'uCatch', 'uPupil', 'uIrisRadius', 'uRing'] as const) {
      expect(m.eye[k]).toBeDefined();
      expect((EYE_UNIFORM_NAMES as readonly string[]).includes(k)).toBe(true);
    }
    expect(Object.keys(m.eye).sort()).toEqual([...EYE_UNIFORM_NAMES].sort());
    expect(m.eye.uIrisPattern.value).toBe(0);
    expect(m.eye.uCatch.value.toArray()).toEqual(KEY_LIGHT_DIR.toArray());
    // every uniform is declared in the shader
    for (const k of EYE_UNIFORM_NAMES) expect(EYE_GLSL).toMatch(new RegExp(`uniform \\w+ ${k};`));
  });

  it('materials keep their own uniforms but share one GPU program', () => {
    const a = createEyeMat(), b = createEyeMat();
    expect(a.eye.uLidUpper).not.toBe(b.eye.uLidUpper);
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    // the compile hook wires the material's own uniform objects in
    const sh = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    a.onBeforeCompile(sh as never, null as never);
    expect(sh.uniforms.uLidUpper).toBe(a.eye.uLidUpper);
    expect(sh.fragmentShader).toContain('diffuseColor.rgb = eyCol');
    expect(sh.vertexShader).toContain('vEyePar');
  });

  it('declares no GLSL reserved words or shadowed built-ins', () => {
    const RESERVED = ['patch', 'sample', 'input', 'output', 'filter', 'sizeof', 'cast', 'common', 'partition', 'active', 'union', 'enum', 'this', 'resource', 'inline', 'public', 'static', 'interface', 'long', 'short', 'half', 'fixed', 'unsigned', 'class', 'default', 'dot', 'length', 'mix', 'step', 'smoothstep', 'floor', 'fract', 'clamp', 'distance', 'normal', 'position'];
    const names = [...EYE_GLSL.matchAll(/\b(?:float|int|bool|vec[234]|mat[234])\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(20);
    expect(names.filter((n) => RESERVED.includes(n))).toEqual([]);
    // smoothstep with edge0 > edge1 is undefined in GLSL — only ascending literal edges
    for (const m of EYE_GLSL.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(+m[1]).toBeLessThan(+m[2]);
  });
});
