/** Colour palettes for every colourable part. All original selections. */

/** 100 skin tones: 10 depth bands × 10 undertone/lightness steps. */
export const SKIN: string[] = (() => {
  const out: string[] = [];
  // [lightness, hue] pairs per band, warm→neutral→rosy within each band
  for (let band = 0; band < 10; band++) {
    const L = 82 - band * 6.4;
    for (let k = 0; k < 10; k++) {
      const hue = 22 + (k - 5) * 2.2 + (band > 6 ? 2 : 0);
      const sat = 46 - band * 0.6 + (k % 3) * 4 - (band > 7 ? 6 : 0); // natural, not orange; light tones warm, never ashen
      const l = L - k * 0.55;
      out.push(hsl(hue, sat, l));
    }
  }
  return out;
})();

export const HAIR = [
  '#0f0b0a', '#1c1412', '#2a1d16', '#3b2618', '#4e2f1f', '#5f3a24', '#74472a', '#8a5532', '#a0683a', '#b7834a',
  '#c99d5f', '#dab676', '#e8cf9a', '#f1e2bd', '#f6efe0', '#d9d4cc', '#a8a4a0', '#6e6a66', '#3d3b39',
  '#7a1f1f', '#9b2c3a', '#b5413a', '#c4572d', '#d9773a', '#e09a3f', '#e6bd3c',
  '#4a2a6e', '#6b3fa8', '#8f5fd1', '#c084b4', '#e05fa2', '#f08fb8', '#f5b3c8',
  '#1f3f8a', '#2f6fbf', '#4fa3d9', '#7cc4e8', '#1f8a8a', '#3fae8c', '#7cc49a', '#b9e6a5',
];

export const EYES = [
  '#2a170e', '#3b2414', '#4e2f1f', '#5a3a22', '#6e4528', '#7a5230', '#8f6a3c', '#a07a3e', '#5b6b2e', '#4c6b3c',
  '#3e7a52', '#2f6f5f', '#3f6f8f', '#4f86b0', '#6b8fb5', '#8ab0d0', '#5a6a7a', '#7a7a7a', '#9aa0a6', '#2a2a35',
  '#6b3fa8', '#9b5fc0', '#c0457a', '#d98a3a', '#e9c46a', '#c8e0f0',
  // sumanova-us-118 (append only): hazel green, hazel brown, amber, honey, grey-blue, steel grey, grey-green, deep green,
  // olive, light brown, very dark brown, violet-grey, icy blue, teal-green
  '#6b7a3a', '#7d5a2c', '#b5741f', '#a8822e', '#6f86a0', '#6c7680', '#6f7f6a', '#2f5a35',
  '#5e6a2a', '#8a5d36', '#1c0f09', '#6e6a86', '#9cc4dc', '#2e7a6e',
];
/** the colour rail order (sumanova-us-118): natural irises first, then the fun brights (indices 20–25) */
export const EYE_NATURAL = [...EYES.slice(0, 20), ...EYES.slice(26)];
export const EYE_FUN = EYES.slice(20, 26);

export const BROWS = HAIR.slice(0, 19);

export const LIPS = [
  '#c98a80', '#b86b6b', '#c4776e', '#9f4f55', '#d2848a', '#8a4a4a', '#c95b7a', '#a33a4a', '#e07a6a', '#ff6b6b',
  '#d9364a', '#b0182a', '#7a1424', '#5c1530', '#8f2d56', '#c2577f', '#e8a0a8', '#f0b3b8', '#c08070', '#9a6050',
  '#6b3a2e', '#4a2420', '#e0663a', '#ff8a5c', '#b56aa6', '#7a4ea0', '#3a2a52', '#d4a373', '#f4c7a1', '#2a1a1a',
];

export const SHADOW = [
  '#f4e9da', '#e9c46a', '#d4a373', '#c08060', '#8a5532', '#5a3a2a', '#3a2620', '#1a1210', '#ff8a5c', '#ff6b6b',
  '#e05fa2', '#c2577f', '#b56aa6', '#7a4ea0', '#4a2a6e', '#2f6fbf', '#4fa3d9', '#3fae8c', '#7cc49a', '#9bbf5a',
  '#c8b07a', '#e8d8b0', '#a8a4a0', '#6e6a66', '#d9c27a', '#f0a8c8', '#ffd39a', '#c0457a', '#2a3a5a', '#e9e2d6',
];

export const BLUSH = ['#ff9a8a', '#ff8080', '#f08aa0', '#e07a8a', '#d9776a', '#c8645a', '#b85a6a', '#ffb0a0', '#f4a6a0', '#e8908a', '#d47070', '#c06070', '#ff9fc0', '#e8a0c8', '#c58aa0', '#a8606a', '#ffb38a', '#e89a6a', '#d08a6a', '#b0705a'];

/** Clothing colours: neutrals, earth, brights, pastels, darks. */
export const CLOTH = [
  '#f6f1ea', '#e9e2d6', '#d8cfc2', '#bfb4a6', '#9a8f84', '#6e655d', '#4a433d', '#2c2724', '#18151a', '#0c0a09',
  '#f4e3c8', '#e8cfa6', '#d4b483', '#b8925a', '#8f6a3c', '#6b4a2b', '#4a3020', '#7c4a2d', '#a0522d', '#c4572d',
  '#ff7a3d', '#ffb547', '#e9c46a', '#fde68a', '#d9e8a8', '#9bbf5a', '#4d7c46', '#2f5d3a', '#1f3d2a', '#3fae8c',
  '#5fc9a8', '#9fd9d0', '#2f7f9e', '#4fa3d9', '#7cc4e8', '#bfe3f2', '#1e3a8a', '#2563eb', '#1a2340', '#3a4a6a',
  '#7a4ea0', '#b56aa6', '#c084b4', '#f0b3d8', '#ffc0c8', '#ff6b6b', '#e5484d', '#b0182a', '#7a1424', '#5c1530',
];

export const METALS = { gold: '#e9c46a', silver: '#d6d9de', rose: '#e8a48a', black: '#1d1917' } as const;
export type Metal = keyof typeof METALS;

function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

// ---------------------------------------------------------------------------- skin v2 (sumanova-us-113)

export type Undertone = 'cool' | 'neutral' | 'warm' | 'olive';
export const UNDERTONES: Undertone[] = ['cool', 'neutral', 'warm', 'olive'];
export const SKIN_DEPTHS = 24;

/** CIE L*a*b* (D65) → #rrggbb, clamped into sRGB */
export function labToHex(L: number, a: number, b: number): string {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = 0.95047 * inv(fx), Y = inv(fy), Z = 1.08883 * inv(fz);
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  const g = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));
  return '#' + lin.map((c) => g(c).toString(16).padStart(2, '0')).join('');
}
/** #rrggbb → CIE L*a*b* (D65) */
export function hexToLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** CIEDE2000 colour difference between two L*a*b* colours (sumanova-us-118: selfie eye comparison) */
export function deltaE2000(x: [number, number, number], y: [number, number, number]): number {
  const [L1, a1, b1] = x, [L2, a2, b2] = y;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hp = (a: number, b: number) => { const h = Math.atan2(b, a) / rad; return h < 0 ? h + 360 : h; };
  const h1 = Cp1 ? hp(ap1, b1) : 0, h2 = Cp2 ? hp(ap2, b2) : 0;
  const dL = L2 - L1, dC = Cp2 - Cp1;
  let dh = h2 - h1;
  if (Cp1 * Cp2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2, Cpm = (Cp1 + Cp2) / 2;
  let hm = h1 + h2;
  if (Cp1 * Cp2 !== 0) hm = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * Cpm, SH = 1 + 0.015 * Cpm * T;
  const RT = -2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

/** depth 0 (very fair) … 23 (very deep): evenly spaced in L* */
export const skinL = (depth: number) => 88 - (depth / (SKIN_DEPTHS - 1)) * 66;

/**
 * One tone of the depth × undertone model, in CIE LCh. Hue: cool = pink / rosy (lower hue), warm =
 * golden / peach (higher hue), olive = toward yellow-green with less chroma. Chroma peaks at the
 * mid depths (fair and very deep skins are less saturated). `fine` nudges hue (±6°) and L* (±4).
 */
export function skinTone(depth: number, under: Undertone, fine?: { h: number; l: number }): string {
  const t = depth / (SKIN_DEPTHS - 1);
  const L = skinL(depth) + (fine?.l ?? 0) * 4;
  const hue = { cool: 40, neutral: 51, warm: 62, olive: 72 }[under] + (fine?.h ?? 0) * 6 - t * 4;
  const peak = 1 - ((t - 0.55) / 0.6) ** 2;
  const C = ({ cool: 19, neutral: 21, warm: 25, olive: 19 }[under]) * (0.62 + 0.38 * Math.max(0, peak));
  return labToHex(L, C * Math.cos((hue * Math.PI) / 180), C * Math.sin((hue * Math.PI) / 180));
}

/** 24 depths × 4 undertones = 96 tones (index = depth × 4 + undertone) */
export const SKIN2: { hex: string; depth: number; under: Undertone }[] = Array.from({ length: SKIN_DEPTHS }, (_, d) =>
  UNDERTONES.map((u) => ({ hex: skinTone(d, u), depth: d, under: u })),
).flat();

/** the nearest depth / undertone for any skin hex (old looks: the picker highlights this) */
export function nearestSkinSel(hex: string): { depth: number; under: Undertone } {
  const [L, a, b] = hexToLab(hex);
  let best = SKIN2[0], bd = Infinity;
  for (const s of SKIN2) {
    const [L2, a2, b2] = hexToLab(s.hex);
    const dd = (L - L2) ** 2 + 2 * ((a - a2) ** 2 + (b - b2) ** 2);
    if (dd < bd) { bd = dd; best = s; }
  }
  return { depth: best.depth, under: best.under };
}

/** undertone of a skin hex from its hue angle and chroma (selfie, derived tones) */
export function undertoneOf(hex: string): Undertone {
  const [, a, b] = hexToLab(hex);
  const h = (Math.atan2(b, a) * 180) / Math.PI, C = Math.hypot(a, b);
  // the palette hues (cool 40°, neutral 51°, warm 62°, olive 72°, minus up to 4° with depth), split halfway
  if (h >= 66 && C < 26) return 'olive';
  if (h < 44) return 'cool';
  if (h > 55) return 'warm';
  return 'neutral';
}

/** the depth / undertone / fine nudge that best reproduces a measured skin colour (selfie) */
export function fitSkinSel(hex: string): { depth: number; under: Undertone; fine?: { h: number; l: number } } {
  const target = hexToLab(hex);
  const dist = (h: string) => { const [L, a, b] = hexToLab(h); return (L - target[0]) ** 2 + (a - target[1]) ** 2 + (b - target[2]) ** 2; };
  const base = nearestSkinSel(hex);
  let best = { h: 0, l: 0 }, bd = dist(skinTone(base.depth, base.under));
  for (let h = -1; h <= 1.001; h += 0.25) for (let l = -1; l <= 1.001; l += 0.25) {
    const d = dist(skinTone(base.depth, base.under, { h, l }));
    if (d < bd) { bd = d; best = { h: Math.round(h * 100) / 100, l: Math.round(l * 100) / 100 }; }
  }
  return best.h || best.l ? { ...base, fine: best } : base;
}
