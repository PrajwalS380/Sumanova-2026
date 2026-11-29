import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { AvatarStage, type Framing } from '@/features/avatar/AvatarStage';
import { DEFAULT_LOOK, normalizeLook, type Look, type Slot } from '@/features/avatar/look/config';
import { rng } from '@/features/avatar/look/rng';
import { HAIR, SKIN, LIPS, skinTone } from '@/features/avatar/look/palettes';
import { agePreset, type AgeStage } from '@/features/avatar/look/age';
import { MAKEUP_PRESETS } from '@/features/avatar/look/makeup';
import { PRESETS } from '@/features/avatar/look/presets';
import { normalizeHairTune } from '@/features/avatar/look/hair';
import { normalizeIris } from '@/features/avatar/look/iris';
import { normalizeBrowStyle } from '@/features/avatar/look/brow';
import { normalizeEyeLid } from '@/features/avatar/look/lid';
import { browDebug } from '@/features/avatar/render/brows';
import type { AnchorK } from '@/features/avatar/look/hairAcc';
import { liveHairMotion } from '@/features/avatar/render/hairMotion';
import { eyeDebug } from '@/features/avatar/render/eyeLook';
import { liveEyeControllers } from '@/features/avatar/render/eyeMotion';
import { BODIES, HEADS, type HeadP } from '@/features/avatar/look/face';
(window as unknown as { __hairMotion: () => number[] }).__hairMotion = liveHairMotion;
(window as unknown as { __eyes: () => unknown }).__eyes = () => liveEyeControllers().map((c) => JSON.parse(JSON.stringify(c.state)));

/**
 * Visual harness.
 *   ?slot=hair&from=0&n=12   → n variants of one slot on the default look
 *   ?random=12&seed=3        → random full looks
 *   ?frame=head|full|upper|feet
 * Face structure review (sumanova-us-111):
 *   &hp={"cheekbone":1,"jawAngle":0.8}   override HeadP fields of every figure
 *   &hps=<json>|<json>|…                 one override per figure (cycled)
 *   &fem=0|1                             force the body femininity (&fems=0,1,… per figure)
 */
const q = new URLSearchParams(location.search);
// eye review (sumanova-us-117): &gaze=yawDeg,pitchDeg fixes the gaze, &blink=0 stops blinks, &look=pointer|camera|none
// (pointer = an interactive stage that follows the mouse), &exprseq=happy,neutral cycles expressions every 1.5 s
if (q.get('gaze')) { const [gy, gp] = q.get('gaze')!.split(',').map((v) => (+v * Math.PI) / 180); eyeDebug.gaze = [gy, gp ?? 0]; }
if (q.get('blink') === '0') eyeDebug.blink = false;
if (q.get('pupil')) eyeDebug.pupil = +q.get('pupil')!; // &pupil=0.7 → pupil scale (lens shapes review, us-118)
// &browmo={"R":{"raise":1,"inner":0,"squeeze":0},"L":…} → direct brow motion (us-119 review; needs animation on)
if (q.get('browmo')) browDebug.move = JSON.parse(q.get('browmo')!);
if (q.get('eyeslow')) eyeDebug.timeScale = +q.get('eyeslow')!; // &eyeslow=0.1 → eye motion at 1/10 speed (contact sheets)
if (q.get('look') === 'camera' || q.get('look') === 'none') eyeDebug.look = q.get('look') as 'camera' | 'none';
if (q.get('presetImages')) void import('./dupes').then((m) => m.presetImages());
// ?skinList=1 → window.__skins = the picker palettes (e2e/skin-accuracy.e2e.cjs reads them)
if (q.get('skinList')) void import('@/features/avatar/look/palettes').then((m) => {
  (window as unknown as { __skins: unknown }).__skins = { SKIN: m.SKIN, SKIN2: (m as { SKIN2?: unknown }).SKIN2 ?? null };
  document.title = 'done';
});
if (q.get('thumbs')) void import('./dupes').then((m) => m.showThumbs(q.get('thumbs') as Slot, (q.get('frame') ?? 'upper') as never, q.get('ids')!.split(',').map(Number), q.get('color') ? '#' + q.get('color') : null));
if (q.get('dupes')) void import('./dupes').then((m) => m.runDupes(q.get('dupes') as Slot, (q.get('frame') ?? 'upper') as never, q.get('color') ? '#' + q.get('color') : null));
const frame = (q.get('frame') ?? 'full') as Framing;
const n = +(q.get('n') ?? 8);
const looks: Look[] = [];
if (q.get('presets')) {
  const from = +(q.get('from') ?? 0);
  looks.push(...PRESETS.slice(from, from + n).map((p) => p.look));
} else if (q.get('slot')) {
  const slot = q.get('slot') as Slot;
  const from = +(q.get('from') ?? 0);
  const ids = q.get('ids') ? q.get('ids')!.split(',').map(Number) : Array.from({ length: n }, (_, i) => from + i);
  for (const id of ids) {
    const l: Look = structuredClone(DEFAULT_LOOK);
    l.pick[slot] = id;
    // &expr=<e> or &expr=a,b,c (one expression per figure)
    if (q.get('expr')) { const ex = q.get('expr')!.split(','); l.expression = ex[looks.length % ex.length] as Look['expression']; }
    if (slot === 'dress') {
      l.pick.top = null;
      l.pick.bottom = null;
    }
    if (q.get('tip')) l.color.hairTip = q.get('tip');
    // e.g. &top=70 to test a jacket over a specific top
    if (q.get('top')) l.pick.top = q.get('top') === 'none' ? null : +q.get('top')!;
    if (q.get('outer')) l.pick.outer = +q.get('outer')!;
    if (q.get('ctop')) l.color.top = '#' + q.get('ctop');
    if (q.get('couter')) l.color.outer = '#' + q.get('couter');
    // hair review (sumanova-us-107+): &htune={"edges":"laid","line":0.5} &skin=<hex> &hc=<hex>
    // (&htunes=<json>|<json>|… gives each figure its own tune)
    const tunes = q.get('htunes')?.split('|');
    const tune = tunes ? tunes[looks.length % tunes.length] : q.get('htune');
    if (tune) l.hair = normalizeHairTune(JSON.parse(tune));
    if (q.get('skin')) l.skin = '#' + q.get('skin');
    // &eyecol=<hex> / &eyecols=<hex>|<hex>|… : eye colour (sumanova-us-116 review sheets)
    if (q.get('eyecol')) l.color.eyes = '#' + q.get('eyecol');
    const eyecols = q.get('eyecols')?.split('|');
    if (eyecols) l.color.eyes = '#' + eyecols[looks.length % eyecols.length];
    // iris review (sumanova-us-118): &iris=<json> / &irises=<json>|<json>|…, &eyecolr=<hex> (right eye), &eyeacc=<hex>
    const irises = q.get('irises')?.split('|');
    const irisJ = irises ? irises[looks.length % irises.length] : q.get('iris');
    if (irisJ) l.iris = normalizeIris(JSON.parse(irisJ));
    if (q.get('eyecolr')) l.color.eyesR = '#' + q.get('eyecolr');
    if (q.get('eyeacc')) l.color.eyesAcc = '#' + q.get('eyeacc');
    // brows (sumanova-us-119): &browstyle=<json> / &browstyles=a|b, &bc=<hex> brow colour
    const bstyles = q.get('browstyles')?.split('|');
    const bsJ = bstyles ? bstyles[looks.length % bstyles.length] : q.get('browstyle');
    if (bsJ) l.browStyle = normalizeBrowStyle(JSON.parse(bsJ));
    if (q.get('bc')) l.color.brows = '#' + q.get('bc');
    // lids (sumanova-us-120): &eyelid=<json> / &eyelids=a|b, &lc=<hex> lash colour
    const elids = q.get('eyelids')?.split('|');
    const elJ = elids ? elids[looks.length % elids.length] : q.get('eyelid');
    if (elJ) l.eyeLid = normalizeEyeLid(JSON.parse(elJ));
    if (q.get('lc')) l.color.lashes = '#' + q.get('lc');
    // &skins=<hex>|<hex>|… : one skin per figure (skin-accuracy sheets, sumanova-us-113)
    const skins = q.get('skins')?.split('|');
    if (skins) l.skin = '#' + skins[looks.length % skins.length];
    // face structure review: harness-only variants appended after the catalogue (ids ≥ 100)
    const hps = q.get('hps')?.split('|');
    const hp = hps ? hps[looks.length % hps.length] : q.get('hp');
    if (hp) {
      const base = HEADS[l.pick.head ?? 0];
      (HEADS as unknown as { id: number; name: string; family: string; p: HeadP }[]).push({ ...base, id: HEADS.length, name: `${base.name} *`, p: { ...base.p, ...JSON.parse(hp) } });
      l.pick.head = HEADS.length - 1;
    }
    const fems = q.get('fems')?.split(',');
    const fem = fems ? fems[looks.length % fems.length] : q.get('fem');
    if (fem != null) {
      const base = BODIES[l.pick.body ?? 0];
      (BODIES as unknown as { id: number; name: string; family: string; p: object }[]).push({ ...base, id: BODIES.length, name: `${base.name} *`, p: { ...base.p, fem: +fem } });
      l.pick.body = BODIES.length - 1;
    }
    if (q.get('hc')) l.color.hair = l.color.brows = '#' + q.get('hc');
    // salon colours (sumanova-us-110): &hmid / &htip / &hhi
    if (q.get('hmid')) l.color.hairMid = '#' + q.get('hmid');
    if (q.get('htip')) l.color.hairTip = '#' + q.get('htip');
    if (q.get('hhi')) l.color.hairHi = '#' + q.get('hhi');
    // hair accessories (sumanova-us-110): &acc=<id>[,<id>] (or &accs=<ids>|<ids>|… per figure), &accat=<anchor>[,<anchor>]
    const accs = q.get('accs')?.split('|');
    const acc = accs ? accs[looks.length % accs.length] : q.get('acc');
    if (acc) {
      const [a1, a2] = acc.split(',').map((s) => (s === '' || s === '-' ? null : +s));
      l.pick.hairAcc1 = a1 ?? null;
      l.pick.hairAcc2 = a2 ?? null;
    }
    // skin (sumanova-us-113): &skinsel={"depth":12,"under":"olive"} (or &skinsels=a|b), &marks=<json array> (or &markss=a|b)
    const ssels = q.get('skinsels')?.split('|');
    const ssel = ssels ? ssels[looks.length % ssels.length] : q.get('skinsel');
    if (ssel) {
      const n = normalizeLook({ ...l, skinSel: JSON.parse(ssel) });
      if (n.skinSel) { l.skinSel = n.skinSel; l.skin = skinTone(n.skinSel.depth, n.skinSel.under, n.skinSel.fine); }
    }
    const mks = q.get('markss')?.split('|');
    const mk = mks ? mks[looks.length % mks.length] : q.get('marks');
    if (mk) l.skinMarks = normalizeLook({ ...l, skinMarks: JSON.parse(mk) }).skinMarks;
    // age & character (sumanova-us-114): &lines=<json> (or &liness=a|b), &dimples=<json> (or &dimpless), &age=<stage>[,<amount>] (or &ages=a|b)
    const pick = (one: string, many: string) => { const m = q.get(many)?.split('|'); return m ? m[looks.length % m.length] : q.get(one); };
    const ln = pick('lines', 'liness'), dm = pick('dimples', 'dimpless'), ag = pick('age', 'ages');
    if (ag && ag !== '-') {
      const [stage, amt] = ag.split(',');
      const pr = agePreset(stage as AgeStage, amt ? +amt : 1);
      l.lines = pr.lines; l.tune = { ...l.tune, ...pr.tune }; l.age = { stage: stage as AgeStage, amount: amt ? +amt : 1 };
    }
    if (ln) l.lines = normalizeLook({ ...l, lines: JSON.parse(ln) }).lines;
    if (dm) l.dimples = normalizeLook({ ...l, dimples: JSON.parse(dm) }).dimples;
    // makeup (sumanova-us-115): &makeup=<json> (or &makeups=a|b), &mpreset=<id> (or &mpresets=a|b)
    const mp = pick('mpreset', 'mpresets'), mj = pick('makeup', 'makeups');
    if (mp) l.makeup = MAKEUP_PRESETS.find((x) => x.id === mp)?.makeup;
    if (mj) l.makeup = normalizeLook({ ...l, makeup: JSON.parse(mj) }).makeup;
    // face sliders (sumanova-us-112): &tune={"faceWidth":1} or &tunes=<json>|<json>|… per figure
    const ftunes = q.get('tunes')?.split('|');
    const ftune = ftunes ? ftunes[looks.length % ftunes.length] : q.get('tune');
    if (ftune) l.tune = normalizeLook({ ...l, tune: { ...l.tune, ...JSON.parse(ftune) } }).tune;
    if (q.get('acccol')) l.color.hairAcc1 = l.color.hairAcc2 = '#' + q.get('acccol');
    if (q.get('accat')) {
      const [w1, w2] = q.get('accat')!.split(',') as AnchorK[];
      l.accAt = { ...(w1 ? { hairAcc1: w1 } : {}), ...(w2 ? { hairAcc2: w2 } : {}) };
    }
    looks.push(l);
  }
} else {
  const r = rng(+(q.get('seed') ?? 1));
  for (let i = 0; i < +(q.get('random') ?? 8); i++) {
    const l: Look = structuredClone(DEFAULT_LOOK);
    const R = (k: number) => Math.floor(r() * k);
    l.skin = SKIN[R(100)];
    for (const s of ['head', 'eyes', 'brows', 'nose', 'mouth', 'ears', 'body', 'hair', 'top', 'bottom', 'shoes'] as Slot[]) l.pick[s] = R(100);
    l.pick.beard = r() < 0.4 ? R(100) : null;
    l.pick.lashes = r() < 0.6 ? R(100) : null;
    l.pick.outer = r() < 0.5 ? R(100) : null;
    l.pick.glasses = r() < 0.3 ? R(100) : null;
    l.pick.hat = r() < 0.15 ? R(100) : null;
    if (r() < 0.25) {
      l.pick.dress = R(100);
      l.pick.top = null;
      l.pick.bottom = null;
      l.pick.outer = null;
    }
    l.color.hair = HAIR[R(HAIR.length)];
    l.color.brows = l.color.hair;
    l.color.beard = l.color.hair;
    l.color.lips = LIPS[R(12)];
    looks.push(l);
  }
}
const size = +(q.get('size') ?? 300);
// ?switch=outer:0,13 → start on the first variant and swap to the second after 3s (live-edit check).
const sw = q.get('switch')?.split(':');
// ?shake=yaw → a scripted head turn: yaw to +0.6 rad over 0.6 s, hold 2 s, back, hold (hair lag & settling)
const shake = q.get('shake');
function shakeYaw(t: number) {
  const c = t % 5.2;
  const ease = (x: number) => x * x * (3 - 2 * x);
  if (c < 0.6) return 0.6 * ease(c / 0.6);
  if (c < 2.6) return 0.6;
  if (c < 3.2) return 0.6 * (1 - ease((c - 2.6) / 0.6));
  return 0;
}
function App() {
  const [, force] = (React as typeof import('react')).useState(0);
  const [yaw, setYaw] = (React as typeof import('react')).useState(0);
  (React as typeof import('react')).useEffect(() => {
    if (shake !== 'yaw') return;
    const t0 = performance.now();
    let id = 0;
    const tick = () => {
      setYaw(shakeYaw((performance.now() - t0) / 1000));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  (React as typeof import('react')).useEffect(() => {
    const seq = q.get('exprseq')?.split(',');
    if (!seq) return;
    let k = 0;
    const t = setInterval(() => {
      k++;
      looks.forEach((l, i) => (looks[i] = { ...l, expression: seq[k % seq.length] as Look['expression'] }));
      force(k + 10);
    }, 1500);
    return () => clearInterval(t);
  }, []);
  (React as typeof import('react')).useEffect(() => {
    if (!sw) return;
    const [slot, ids] = sw;
    const [a, b] = ids.split(',').map(Number);
    looks.forEach((l) => (l.pick[slot as Slot] = a));
    force(1);
    const t = setTimeout(() => {
      looks.forEach((l, i) => (looks[i] = { ...l, pick: { ...l.pick, [slot]: b } }));
      force(2);
    }, 3000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
      {looks.map((l, i) => (
        <div key={i} style={{ width: size, height: size * (frame === 'head' ? 1 : 1.3), position: 'relative' }}>
          <AvatarStage configs={[q.get('bare') ? { ...l, pick: { ...l.pick, hair: q.get('hair') ? l.pick.hair : null } } : l]} bare={!!q.get('bare')} poses={[(q.get('poses') ? q.get('poses')!.split(',')[i] : q.get('pose')) as never]} interactive={q.get('look') === 'pointer'} framing={frame} turn={(q.get('turns') ? +q.get('turns')!.split(',')[i] : +(q.get('turn') ?? 0)) + yaw} cam={q.get('cam') ? (() => { const n = q.get('cam')!.split(',').map(Number); return { pos: [n[0], n[1], n[2]] as [number, number, number], target: [n[3], n[4], n[5]] as [number, number, number] }; })() : undefined} />
          <span style={{ position: 'absolute', left: 6, top: 4, color: '#aaa', font: '11px sans-serif' }}>{i + +(q.get('from') ?? 0)}</span>
        </div>
      ))}
    </div>
  );
}
if (!q.get('dupes') && !q.get('thumbs') && !q.get('presetImages') && !q.get('skinList')) createRoot(document.getElementById('root')!).render(<App />);
