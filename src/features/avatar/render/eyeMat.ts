import * as THREE from 'three';

/**
 * ONE eye material (sumanova-us-116). A single sphere per eye; the fragment shader paints, in eye-local
 * direction space (+z = straight ahead):
 *   sclera (warm off-white, rosier toward the edges), caruncle (pink inner-corner wedge), waterline (wet band
 *   above the lower lid, kajal paints over it), limbal ring, procedural iris (fibres, collarette, crypts,
 *   parallax behind the cornea), pupil, lid contact shadows, and the catch-lights (from the studio key + fill
 *   light directions, so every canvas — studio, thumbnails, captures — shows the same sparkle).
 * The glossy cornea is the material's clearcoat.
 *
 * Uniforms (documented contract — later stories drive these, they never rebuild the eye):
 *   uIrisCol      vec3   the eye colour (both eyes)               — us-116
 *   uIrisColL/R   vec3   per-eye colour (L = s +1, R = s −1)       — us-118 heterochromia
 *   uIrisRadius   float  iris angular radius (rad, from EyeP.iris)
 *   uPupil        float  pupil angular radius (rad)               — us-117 dilation
 *   uRing         float  limbal ring strength 0…1 (EyeP.ring)
 *   uIrisPattern  float  0 natural, 1 ring, 2 flecks, 3 sector, 4 sunburst, 5 bold limbal, 6 cloudy (us-118, look/iris.ts)
 *   uLens         float  0 none, 1 galaxy, 2 cat slit, 3 heart, 4 star, 5 flower, 6 glow ring, 7 spiral, 8 mirror, 9 snow
 *   uIrisAcc      vec3   accent colour (rings, flecks, sectors, lens tints)
 *   uIrisAmt      float  pattern amount 0…1;  uIrisAngle  float  sector position 0…1;  uIrisSeed  float  flecks layout
 *   uLidUpper     vec2   upper lid (rotation x, rotation z) as in Eyes() → contact shadow — us-117 blink, us-120
 *   uLidLower     vec2   lower lid (rotation x, rotation z)
 *   uCatch        vec3   key light direction (WORLD, normalised; turned into view space in the shader)
 *   uCatch2       vec3   fill light direction (WORLD) → smaller secondary sparkle
 *   uGaze         vec2   gaze (yaw, pitch) in rad, eye-local: turns the iris + pupil (us-117 EyeController)
 *   uSide         float  −1 = the avatar's right eye, +1 its left
 *   uCaruncle     vec3   inner-corner pink (skin-tinted)
 *   uWater        vec3   waterline colour
 *   uKajal        vec4   kajal colour (rgb) + lower-lid amount (a) — paints over the waterline
 */
export interface EyeUniforms {
  uIrisCol: { value: THREE.Color };
  uIrisColL: { value: THREE.Color };
  uIrisColR: { value: THREE.Color };
  uIrisRadius: { value: number };
  uPupil: { value: number };
  uRing: { value: number };
  uIrisPattern: { value: number };
  uLidUpper: { value: THREE.Vector2 };
  uLidLower: { value: THREE.Vector2 };
  uCatch: { value: THREE.Vector3 };
  uCatch2: { value: THREE.Vector3 };
  uGaze: { value: THREE.Vector2 };
  uSide: { value: number };
  uCaruncle: { value: THREE.Color };
  uWater: { value: THREE.Color };
  uKajal: { value: THREE.Vector4 };
  uLens: { value: number };
  uIrisAcc: { value: THREE.Color };
  uIrisAmt: { value: number };
  uIrisAngle: { value: number };
  uIrisSeed: { value: number };
}

export const EYE_UNIFORM_NAMES = [
  'uIrisCol', 'uIrisColL', 'uIrisColR', 'uIrisRadius', 'uPupil', 'uRing', 'uIrisPattern', 'uLidUpper', 'uLidLower',
  'uCatch', 'uCatch2', 'uGaze', 'uSide', 'uCaruncle', 'uWater', 'uKajal', 'uLens', 'uIrisAcc', 'uIrisAmt', 'uIrisAngle', 'uIrisSeed',
] as const satisfies readonly (keyof EyeUniforms)[];

/** the studio key / fill lights (AvatarStage, thumbs, Avatar Cam all use these positions) */
export const KEY_LIGHT_DIR = new THREE.Vector3(2.2, 3.6, 3.4).normalize();
export const FILL_LIGHT_DIR = new THREE.Vector3(-2.6, 1.9, 3).normalize();

export type EyeMaterial = THREE.MeshPhysicalMaterial & { eye: EyeUniforms };

const VERT_HEAD = /* glsl */ `
varying vec3 vEyeDir;
varying vec2 vEyePar;
varying vec3 vEyeFwd;
`;
const VERT_BODY = /* glsl */ `
vEyeDir = position;
{
  vec4 eMv = modelViewMatrix * vec4(position, 1.0);
  vec3 eV = normalize(-eMv.xyz);
  vec3 eAx = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vec3 eAy = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 eAz = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  float eDz = max(dot(eV, eAz), 0.3);
  vEyePar = -vec2(dot(eV, eAx), dot(eV, eAy)) / eDz;
  vEyeFwd = eAz;
}
`;

const FRAG_HEAD = /* glsl */ `
varying vec3 vEyeDir;
varying vec2 vEyePar;
varying vec3 vEyeFwd;
uniform vec3 uIrisCol;
uniform vec3 uIrisColL;
uniform vec3 uIrisColR;
uniform float uIrisRadius;
uniform float uPupil;
uniform float uRing;
uniform float uIrisPattern;
uniform vec2 uLidUpper;
uniform vec2 uLidLower;
uniform vec3 uCatch;
uniform vec3 uCatch2;
uniform vec2 uGaze;
uniform float uSide;
uniform vec3 uCaruncle;
uniform vec3 uWater;
uniform vec4 uKajal;
uniform float uLens;
uniform vec3 uIrisAcc;
uniform float uIrisAmt;
uniform float uIrisAngle;
uniform float uIrisSeed;
float eyDot2(vec2 v) { return dot(v, v); }
// pupil shapes (us-118), in pupil-radius units: heart (tip down), 5-point star, 5-petal flower
float eyHeart(vec2 p) {
  p = vec2(abs(p.x), p.y * 0.5 + 0.55) * 0.95;
  if (p.y + p.x > 1.0) return sqrt(eyDot2(p - vec2(0.25, 0.75))) - 0.35355;
  return sqrt(min(eyDot2(p - vec2(0.0, 1.0)), eyDot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
}
float eyStar(vec2 p) {
  vec2 k1 = vec2(0.809016994, -0.587785252);
  vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= 1.15;
  vec2 ba = 0.45 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, 1.15);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float eyFlower(vec2 p) { return length(p) - (0.82 + 0.3 * cos(5.0 * atan(p.y, p.x) + 1.5708)); }
float eyHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float eyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eyHash(i), eyHash(i + vec2(1.0, 0.0)), f.x), mix(eyHash(i + vec2(0.0, 1.0)), eyHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 eyLidN(vec2 r, float up) {
  float a = r.x, c = r.y;
  // Rz(c) * Rx(a) * (0, ±1, 0) — the lid hemisphere's pole; the eyeball is covered where dot(d, n) > 0
  return up * vec3(-cos(a) * sin(c), cos(a) * cos(c), sin(a));
}
vec3 eyCatch(vec3 L, vec3 V, vec3 N, vec3 F, float r0, float r1) {
  vec3 H = normalize(L + V);
  // never on the pupil centre: keep the half vector at least ~0.24 rad off the eye's axis
  float cf = dot(H, F);
  vec3 side = H - F * cf;
  float sl = length(side);
  vec3 sd = sl > 1e-3 ? side / sl : normalize(cross(F, vec3(1.0, 0.0, 0.0)));
  float ang = max(acos(clamp(cf, -1.0, 1.0)), 0.24);
  H = F * cos(ang) + sd * sin(ang);
  return vec3(smoothstep(cos(r0), cos(r1), dot(N, H)));
}
`;

const COLOR_BODY = /* glsl */ `
vec3 eyD = normalize(vEyeDir);
float eyFront = smoothstep(-0.05, 0.25, eyD.z);
// gaze (us-117): the iris and pupil turn by (yaw, pitch); sclera, caruncle, lids and catch-lights stay put
float eyCy = cos(uGaze.x), eySy = sin(uGaze.x), eyCp = cos(uGaze.y), eySp = sin(uGaze.y);
vec3 eyDI = vec3(eyD.x * eyCy - eyD.z * eySy, eyD.y, eyD.x * eySy + eyD.z * eyCy);
eyDI = vec3(eyDI.x, eyDI.y * eyCp - eyDI.z * eySp, eyDI.y * eySp + eyDI.z * eyCp);
float eyFrontI = smoothstep(-0.05, 0.25, eyDI.z);
vec2 eyQ = eyDI.xy + vEyePar * 0.24 * eyFrontI;
float eyR = length(eyQ) / sin(uIrisRadius);
float eyA = atan(eyQ.y, eyQ.x);
// sclera: warm off-white, rosier toward the edges and the corners, no veins
vec3 eyCol = vec3(0.955, 0.93, 0.9);
float eyEdge = 1.0 - eyD.z;
eyCol = mix(eyCol, vec3(0.9, 0.78, 0.75), smoothstep(0.3, 1.05, eyEdge) * 0.55);
eyCol = mix(eyCol, vec3(0.93, 0.83, 0.8), smoothstep(0.55, 0.95, abs(eyD.x)) * 0.35);
// iris
vec3 eyIc = uSide < 0.0 ? uIrisColR : uIrisColL;
// very light irises (pale blue, grey) would wash into the sclera: pull their brightness down, keep / boost the hue
float eyLum = dot(eyIc, vec3(0.299, 0.587, 0.114));
if (eyLum > 0.45) eyIc = clamp(vec3(0.43 + (eyLum - 0.45) * 0.3) + (eyIc - vec3(eyLum)) * 2.1, 0.0, 1.0);
float eyGlow = 0.0;
{
  float fib = 0.22 * sin(eyA * 31.0 + eyR * 4.0) + 0.16 * sin(eyA * 53.0 - eyR * 7.0 + 1.7) + 0.12 * sin(eyA * 17.0 + 2.1);
  fib += 0.3 * (eyNoise(vec2(eyA * 9.0, eyR * 3.0)) - 0.5);
  vec3 eyLight = min(eyIc * 1.55 + vec3(0.09, 0.07, 0.045), vec3(1.0));
  vec3 eyDark = eyIc * 0.55;
  vec3 ir = mix(eyDark, eyLight, clamp(0.5 + fib, 0.0, 1.0));
  ir = mix(ir, eyIc, 0.35);
  // collarette (lighter ring at ~0.45 R) and the warm glow toward the pupil
  ir = mix(ir, eyLight, exp(-pow((eyR - 0.45) / 0.07, 2.0)) * 0.55);
  ir = mix(ir, mix(eyLight, vec3(1.0, 0.92, 0.72), 0.25), (1.0 - smoothstep(0.25, 0.55, eyR)) * 0.25);
  // a few soft crypts
  float cr = eyNoise(eyQ / sin(uIrisRadius) * 7.0 + 3.1);
  ir *= 1.0 - 0.28 * smoothstep(0.68, 0.84, cr) * smoothstep(0.3, 0.5, eyR) * (1.0 - smoothstep(0.75, 0.95, eyR));
  float pr = sin(uPupil) / sin(uIrisRadius);
  vec2 eyQn = eyQ / sin(uIrisRadius);
  float eyFib = clamp(0.5 + fib, 0.0, 1.0);
  float eyCloud = 0.0;
  // us-118 patterns: the accent is painted over the natural fibres (their texture shows through)
  if (uIrisPattern > 0.5) {
    vec3 eyAccT = uIrisAcc * (0.72 + 0.56 * eyFib);
    float pm = 0.0;
    if (uIrisPattern < 1.5) {
      // ring (central heterochromia): accent from the pupil out toward the collarette
      float rr = mix(pr + 0.2, 0.8, uIrisAmt);
      pm = 0.95 * (1.0 - smoothstep(rr - 0.08, rr + 0.08, eyR));
    } else if (uIrisPattern < 2.5) {
      // flecks: 6–14 seeded spots
      float fn = 6.0 + 8.0 * uIrisAmt;
      float fs = 0.08 + 0.06 * uIrisAmt;
      for (int k = 0; k < 14; k++) {
        if (float(k) >= fn) break;
        float h1 = fract(sin((uIrisSeed * 97.0 + float(k)) * 12.9898) * 43758.5453);
        float h2 = fract(sin((uIrisSeed * 57.0 + float(k)) * 78.233) * 43758.5453);
        vec2 fc = vec2(cos(h1 * 6.2832), sin(h1 * 6.2832)) * (0.4 + 0.45 * h2);
        pm = max(pm, 1.0 - smoothstep(fs * 0.5, fs, length(eyQn - fc)));
      }
    } else if (uIrisPattern < 3.5) {
      // sector: an accent wedge at uIrisAngle
      float sd2 = abs(mod(eyA - uIrisAngle * 6.28318 + 3.14159, 6.28318) - 3.14159);
      float hw = 0.35 + 1.0 * uIrisAmt;
      pm = (1.0 - smoothstep(hw - 0.14, hw, sd2)) * smoothstep(pr, pr + 0.06, eyR);
    } else if (uIrisPattern < 4.5) {
      // sunburst: accent streaks radiating from the pupil
      float sb = pow(0.5 + 0.5 * sin(eyA * 16.0 + 2.0 * eyNoise(vec2(eyA * 4.0, 1.7))), 1.6);
      pm = sb * (1.0 - smoothstep(0.45, 0.55 + 0.4 * uIrisAmt, eyR)) * (0.8 + 0.2 * uIrisAmt) * smoothstep(pr, pr + 0.05, eyR);
    } else if (uIrisPattern < 5.5) {
      // bold limbal ring
      ir *= 1.0 - (0.45 + 0.4 * uIrisAmt) * smoothstep(0.6 - 0.18 * uIrisAmt, 0.97, eyR);
    } else {
      eyCloud = 0.25 + 0.6 * uIrisAmt;
    }
    ir = mix(ir, eyAccT, pm);
  }
  // limbal ring
  ir *= 1.0 - (0.35 + 0.45 * uRing) * smoothstep(0.72, 0.98, eyR);
  // pupil (round, or a lens's own shape — every shape scales with the pupil, us-117)
  float pupM = 1.0 - smoothstep(pr - 0.015, pr + 0.035, eyR);
  vec3 pupC = vec3(0.03, 0.022, 0.02);
  if (uLens > 0.5) {
    vec2 pq = eyQn / max(pr, 0.05);
    if (uLens < 1.5) {
      // galaxy: deep space, a nebula swirl tinted by the accent, a few stars
      vec2 sw = vec2(eyA * 1.5 + eyR * 6.0, eyR * 3.0);
      float neb = eyNoise(sw * 2.0) * 0.6 + eyNoise(sw * 5.0 + 3.0) * 0.4;
      ir = mix(vec3(0.03, 0.03, 0.12), uIrisAcc, neb * 0.85);
      vec2 cell = floor(eyQn * 12.0);
      float sh = eyHash(cell + uIrisSeed);
      ir += vec3(step(0.84, sh) * (1.0 - smoothstep(0.06, 0.24, length(fract(eyQn * 12.0) - 0.5))));
    } else if (uLens < 2.5) {
      // cat slit: a bright iris and a vertical slit pupil
      ir = min(eyIc * 1.3 + vec3(0.2, 0.15, 0.02), vec3(1.0)) * (0.8 + 0.3 * eyFib);
      pupM = 1.0 - smoothstep(0.9, 1.05, length(vec2(eyQn.x / (pr * 0.32), eyQn.y / 0.82)));
    } else if (uLens < 5.5) {
      float sdp = uLens < 3.5 ? eyHeart(pq) : uLens < 4.5 ? eyStar(pq * 1.05) : eyFlower(pq);
      pupM = 1.0 - smoothstep(-0.07, 0.07, sdp);
    } else if (uLens < 6.5) {
      // glow ring: a soft, low emissive band (never blooms)
      eyGlow = exp(-pow((eyR - 0.72) / 0.1, 2.0));
      ir = mix(ir, uIrisAcc, eyGlow * 0.85);
    } else if (uLens < 7.5) {
      float spv = smoothstep(-0.25, 0.25, sin(eyA * 2.0 + log(max(eyR, 0.02)) * 9.0));
      ir = mix(eyIc * 0.55, uIrisAcc, spv);
    } else if (uLens < 8.5) {
      // mirror: banded silver
      float mv = 0.5 + 0.5 * sin(eyDI.y * 16.0 + eyDI.x * 4.0);
      ir = mix(vec3(0.16, 0.18, 0.22), vec3(0.82, 0.85, 0.9), mv) * (1.0 - 0.45 * smoothstep(0.72, 0.98, eyR));
      pupC = vec3(0.12, 0.13, 0.15);
    } else {
      // snow: a white iris with a pale blue pupil ring
      ir = (vec3(0.72, 0.8, 0.9) - 0.14 * eyFib) * (1.0 - 0.55 * smoothstep(0.7, 0.98, eyR) * vec3(0.75, 0.6, 0.3));
      pupC = vec3(0.16, 0.24, 0.42);
      ir = mix(ir, vec3(0.22, 0.45, 0.85), exp(-pow((eyR - pr - 0.05) / 0.06, 2.0)) * 0.9);
    }
  }
  ir = mix(ir, pupC, pupM);
  // cloudy (low vision): a soft milky film over iris and pupil — catch-lights stay
  if (eyCloud > 0.0) ir = mix(ir, vec3(0.6, 0.66, 0.74), eyCloud * 0.45 * (1.0 - smoothstep(0.82, 1.05, eyR)));
  eyCol = mix(eyCol, ir, (1.0 - smoothstep(0.975, 1.02, eyR)) * eyFrontI);
  eyGlow *= eyFrontI;
}
// lids: waterline above the lower lid (kajal paints over it), then the contact shadows
float eyTu = dot(eyD, eyLidN(uLidUpper, 1.0));
float eyTl = dot(eyD, eyLidN(uLidLower, -1.0));
float eyWl = smoothstep(-0.11, -0.04, eyTl) * eyFront;
eyCol = mix(eyCol, mix(uWater, uKajal.rgb, clamp(uKajal.a * 1.2, 0.0, 1.0)), eyWl * 0.85);
// caruncle: a pink wedge in the inner corner (−side direction), with a soft rim
float eyU = -uSide * eyD.x;
float eyWedge = eyU - 0.83 - 1.7 * abs(eyD.y + 0.05);
float eyCar = smoothstep(0.0, 0.05, eyWedge);
eyCol = mix(eyCol, uCaruncle * (0.85 + 0.25 * smoothstep(0.0, 0.12, eyWedge)), eyCar);
eyCol *= 1.0 - 0.6 * smoothstep(-0.42, 0.0, eyTu);
eyCol *= 1.0 - 0.28 * smoothstep(-0.2, 0.0, eyTl);
diffuseColor.rgb = eyCol;
`;

const EMISSIVE_BODY = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 eV2 = normalize(vViewPosition);
  vec3 eL1 = normalize((viewMatrix * vec4(uCatch, 0.0)).xyz);
  vec3 eL2 = normalize((viewMatrix * vec4(uCatch2, 0.0)).xyz);
  vec3 eF = normalize(vEyeFwd);
  float eOpen = 1.0 - smoothstep(-0.12, 0.0, eyTu);
  totalEmissiveRadiance += diffuseColor.rgb * 0.1;
  totalEmissiveRadiance += uIrisAcc * eyGlow * eOpen * 0.35;
  totalEmissiveRadiance += (eyCatch(eL1, eV2, normal, eF, 0.155, 0.115) * 1.35 + eyCatch(eL2, eV2, normal, eF, 0.075, 0.05) * 0.7) * eOpen * eyFront;
}
`;

/** a fresh eye material (one per eye, so per-eye lid / colour uniforms; every eye shares one GPU program) */
export function createEyeMat(): EyeMaterial {
  const eye: EyeUniforms = {
    uIrisCol: { value: new THREE.Color('#5a3a24') },
    uIrisColL: { value: new THREE.Color('#5a3a24') },
    uIrisColR: { value: new THREE.Color('#5a3a24') },
    uIrisRadius: { value: 0.75 },
    uPupil: { value: 0.27 },
    uRing: { value: 0.5 },
    uIrisPattern: { value: 0 },
    uLidUpper: { value: new THREE.Vector2(-0.8, 0) },
    uLidLower: { value: new THREE.Vector2(0, 0) },
    uCatch: { value: KEY_LIGHT_DIR.clone() },
    uCatch2: { value: FILL_LIGHT_DIR.clone() },
    uGaze: { value: new THREE.Vector2() },
    uSide: { value: 1 },
    uCaruncle: { value: new THREE.Color('#d9928a') },
    uWater: { value: new THREE.Color('#e2b2a2') },
    uKajal: { value: new THREE.Vector4(0.08, 0.06, 0.06, 0) },
    uLens: { value: 0 },
    uIrisAcc: { value: new THREE.Color('#d9a441') },
    uIrisAmt: { value: 0 },
    uIrisAngle: { value: 0 },
    uIrisSeed: { value: 0 },
  };
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 }) as EyeMaterial;
  m.eye = eye;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, eye);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR_BODY)
      .replace('#include <emissivemap_fragment>', EMISSIVE_BODY);
  };
  m.customProgramCacheKey = () => 'snv-eye-1';
  return m;
}

/** the shader sources (tests check them for WebGL-reserved names) */
export const EYE_GLSL = VERT_HEAD + VERT_BODY + FRAG_HEAD + COLOR_BODY + EMISSIVE_BODY;
