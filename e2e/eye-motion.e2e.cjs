/**
 * Eye motion contact sheets (sumanova-us-117): 12 frames per run.
 *   npx vite --config vite.avatar-test.config.ts   (port 5199)
 *   node e2e/eye-motion.e2e.cjs <out> shake|pointer|blink|squint
 *     shake   — the figure turns (&shake=yaw) while the eyes hold the camera
 *     pointer — the studio stage follows a scripted mouse sweep (left → right → down)
 *     blink   — eye motion at 1/12 speed (&eyeslow) from the start of a blink
 *     squint  — happy → neutral → happy (&exprseq), the smile squint easing in and out
 * Frames → <out>.frames/<i>.jpg plus window.__eyes() readings in <out>.json.
 */
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const out = process.argv[2] ?? 'eye-motion';
  const mode = process.argv[3] ?? 'shake';
  const cam = 'cam=0,2.12,1.25,0,2.1,0';
  const url = {
    shake: `?slot=eyes&ids=0&frame=head&size=320&${cam}&shake=yaw&blink=0`,
    pointer: `?slot=eyes&ids=0&frame=head&size=320&${cam}&look=pointer&blink=0`,
    blink: `?slot=eyes&ids=0&frame=head&size=320&${cam}&eyeslow=0.08&look=camera`,
    squint: `?slot=eyes&ids=0&frame=head&size=320&${cam}&exprseq=happy,neutral&blink=0&look=camera`,
  }[mode];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 320 } });
  await p.goto('http://localhost:5199/' + url, { timeout: 180000 });
  await p.waitForTimeout(25000);
  const frames = [], eyes = [];
  const grab = async () => {
    let shot = null;
    for (let k = 0; k < 5 && !shot; k++) shot = await p.screenshot({ type: 'jpeg', quality: 85, timeout: 120000 }).catch(() => null);
    if (shot) frames.push(shot);
    eyes.push(await p.evaluate(() => window.__eyes()));
  };
  if (mode === 'blink') {
    // wait for a blink to begin, then sample the (slowed) blink
    await p.waitForFunction(() => (window.__eyes()[0]?.r.blink ?? 0) > 0.02, null, { timeout: 600000, polling: 50 });
  }
  for (let i = 0; i < 12; i++) {
    if (mode === 'pointer') {
      const x = i < 6 ? 30 + i * 52 : 290 - (i - 6) * 20;
      const y = i < 6 ? 120 : 120 + (i - 6) * 32;
      await p.mouse.move(x, y, { steps: 3 });
      await p.waitForTimeout(2000); // software GL renders only a few fps: let the eyes catch up
      await p.mouse.move(x + 1, y); // keep the pointer "active" (3 s idle → camera) while the slow screenshot renders
    }
    await grab();
    await p.waitForTimeout(mode === 'squint' ? 250 : mode === 'shake' ? 400 : 150);
  }
  const dir = out + '.frames';
  fs.mkdirSync(dir, { recursive: true });
  frames.forEach((f, i) => fs.writeFileSync(`${dir}/${i}.jpg`, f));
  fs.writeFileSync(out + '.json', JSON.stringify(eyes));
  await b.close();
  console.log('frames', dir);
})();
