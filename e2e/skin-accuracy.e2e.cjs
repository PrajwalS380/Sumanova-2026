/**
 * Skin colour accuracy (sumanova-us-113): renders 20 tones (2 per depth band of the classic SKIN palette, or of
 * SKIN2 with `skin2`) as a front face close-up under the studio light, samples a 12×12 px patch of the lit
 * cheek and compares it with the swatch the picker shows (CIE ΔE2000). Fails when any ΔE ≥ 6.
 *   npx vite --config vite.avatar-test.config.ts   (port 5199)
 *   node e2e/skin-accuracy.e2e.cjs [skin2] [--report out.json]
 * us-186 (global lighting / tone mapping) must keep this passing.
 */
const { chromium } = require('playwright');
const fs = require('fs');

const lab = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
/** CIE ΔE2000 */
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { const v = Math.atan2(b, a) * deg; return v < 0 ? v + 360 : v; };
  const h1p = h(b1, a1p), h2p = h(b2, a2p);
  const dL = L2 - L1, dC = C2p - C1p;
  let dh = h2p - h1p;
  if (C1p * C2p === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2, Cmp = (C1p + C2p) / 2;
  let hm = h1p + h2p;
  if (C1p * C2p !== 0) hm = Math.abs(h1p - h2p) > 180 ? (h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2) : (h1p + h2p) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), Sc = 1 + 0.045 * Cmp, Sh = 1 + 0.015 * Cmp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}
module.exports = { lab, de2000 };

if (require.main === module) (async () => {
  const useSkin2 = process.argv.includes('skin2');
  const ri = process.argv.indexOf('--report');
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 260, height: 260 } });
  await p.goto('http://localhost:5199/?skinList=1');
  await p.waitForFunction(() => document.title === 'done', null, { timeout: 120000 });
  const { SKIN, SKIN2 } = await p.evaluate(() => window.__skins);
  const tones = useSkin2 ? Array.from({ length: 20 }, (_, i) => SKIN2[Math.round((i / 19) * 23) * 4 + (i % 4)].hex) : Array.from({ length: 20 }, (_, i) => SKIN[Math.floor(i / 2) * 10 + (i % 2 ? 7 : 2)]);
  const out = [];
  // 5 tones per page (one canvas each; the head is sculpted once and cached)
  for (let g = 0; g < tones.length; g += 5) {
    const grp = tones.slice(g, g + 5);
    await p.setViewportSize({ width: 260 * grp.length, height: 300 });
    await p.goto(`http://localhost:5199/?slot=head&ids=${grp.map(() => 0).join(',')}&bare=1&size=250&skins=${grp.map((h) => h.slice(1)).join('|')}&cam=0,2.1,1.35,0,2.08,0`);
    await p.waitForTimeout(+(process.env.SKIN_WAIT ?? 30000));
    for (let i = 0; i < grp.length; i++) {
      const hex = grp[i];
      const png = await p.locator('canvas').nth(i).screenshot({ timeout: 240000 });
      const rgb = await p.evaluate(async (b64) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const sx = Math.round(im.width * 0.25), sy = Math.round(im.height * 0.6);
        const d = x.getImageData(sx - 6, sy - 6, 12, 12).data; let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        return [r / 144, g / 144, b / 144];
      }, png.toString('base64'));
      const got = '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      const dE = de2000(lab(hex), lab(got));
      out.push({ swatch: hex, cheek: got, dE: Math.round(dE * 100) / 100 });
      console.log(hex, '→', got, 'ΔE', dE.toFixed(2));
    }
  }
  await b.close();
  if (ri > 0) fs.writeFileSync(process.argv[ri + 1], JSON.stringify(out, null, 1));
  const worst = Math.max(...out.map((o) => o.dE));
  console.log('mean ΔE', (out.reduce((s, o) => s + o.dE, 0) / out.length).toFixed(2), 'worst', worst.toFixed(2));
  process.exit(worst >= 6 ? 1 : 0);
})();
