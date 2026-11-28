/**
 * Skin calibration (sumanova-us-113): measured with e2e/skin-accuracy.e2e.cjs under the studio light —
 * per sRGB channel, base colour x (left) renders as cheek y (right) on the lit cheek. Inverting the
 * table gives the base colour whose cheek matches the picked swatch. One constant table, computed
 * once; us-186 (lighting / tone mapping) must re-measure it.
 */
export const SKIN_CAL: [number, number][][] = [[[73, 93], [85, 106], [96, 121], [108, 133], [124, 156], [138, 169], [148, 177], [168.0, 199.0], [190.0, 215.0], [200.5, 220.5], [209.0, 222.0], [217, 223], [223.7, 226.0], [233, 228]], [[49, 62], [51, 64], [62, 75], [67, 82], [73, 90], [82.5, 104.5], [95.0, 120.0], [111, 131], [112, 143], [127, 151], [133, 164], [144, 172], [153, 179], [161, 188], [173, 193], [179, 198], [194.5, 205.0]], [[33.0, 48.5], [42.5, 55.0], [46.0, 62.5], [54.0, 73.0], [61.5, 84.5], [76, 99], [82, 107], [100, 129], [106, 132], [124, 155], [131, 157], [147, 175], [155, 177], [171, 188], [180, 197]]];
function invert(tab: [number, number][], y: number) {
  let i = 1;
  while (i < tab.length - 1 && tab[i][1] < y) i++;
  const [x0, y0] = tab[i - 1], [x1, y1] = tab[i];
  return x0 + ((y - y0) * (x1 - x0)) / (y1 - y0 || 1);
}
export function calibrateSkin(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c, i) => Math.round(Math.min(255, Math.max(0, invert(SKIN_CAL[i], c)))));
  return '#' + v.map((c) => c.toString(16).padStart(2, '0')).join('');
}
