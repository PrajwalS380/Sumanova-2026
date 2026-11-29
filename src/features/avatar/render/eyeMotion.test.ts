// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aim, EyeController, eyesStill, liveEyeControllers, PITCH_LIMIT, registerEyes, STEP, VERGENCE_MAX, YAW_LIMIT, type EyeContext } from './eyeMotion';
import { withAvatarAtRest, withHairAtRest } from './hairMotion';

// sumanova-us-117: eyes that look and react
const ctx = (o: Partial<EyeContext> = {}): EyeContext => ({ rYaw: 0, rPitch: 0, lYaw: 0, lPitch: 0, mode: 1, smile: 0, closedR: false, closedL: false, small: false, reduced: false, ambient: 1, ...o });

/** run a controller for `secs` at a fixed frame dt, calling sample(t, state) each frame */
function run(dt: number, secs: number, seed: number, c: (t: number) => EyeContext, sample?: (t: number, s: EyeController['state']) => void) {
  const e = new EyeController(seed);
  let t = 0;
  while (t < secs - 1e-9) {
    t += dt;
    const s = e.step(dt, c(t));
    sample?.(t, s);
  }
  return e;
}

describe('EyeController', () => {
  it('is frame-rate independent: the same state at 30, 60 and 120 fps', () => {
    const script = (t: number) => ctx({ rYaw: 0.2 * Math.sin(t), lYaw: 0.18 * Math.sin(t), mode: t > 3 ? 2 : 1, smile: t > 5 ? 1 : 0 });
    const a = run(1 / 30, 8, 7, script).state, b = run(1 / 60, 8, 7, script).state, c = run(1 / 120, 8, 7, script).state;
    // the scripted input is sampled per frame; the logic runs at a fixed 120 Hz
    for (const s of [b, c]) {
      expect(s.r.blink).toBeCloseTo(a.r.blink, 6);
      expect(s.r.yaw).toBeCloseTo(a.r.yaw, 2);
      expect(s.l.pitch).toBeCloseTo(a.l.pitch, 2);
      expect(s.r.lower).toBeCloseTo(a.r.lower, 3);
    }
  });

  it('is deterministic for a seed', () => {
    const a = run(1 / 60, 10, 3, () => ctx()).state, b = run(1 / 60, 10, 3, () => ctx()).state;
    expect(a).toEqual(b);
  });

  it('keeps the gaze within yaw ±28°, pitch ±18°, and never cross-eyed', () => {
    let maxY = 0, maxP = 0, maxV = 0;
    run(1 / 60, 30, 11, (t) => ctx({ rYaw: 1.2 * Math.sin(t), lYaw: 1.2 * Math.sin(t) - 0.5, rPitch: Math.cos(t * 0.7), lPitch: Math.cos(t * 0.7), mode: Math.floor(t / 2) % 3 }), (_, s) => {
      maxY = Math.max(maxY, Math.abs(s.r.yaw), Math.abs(s.l.yaw));
      maxP = Math.max(maxP, Math.abs(s.r.pitch), Math.abs(s.l.pitch));
      maxV = Math.max(maxV, s.r.yaw - s.l.yaw);
    });
    expect(maxY).toBeLessThanOrEqual(YAW_LIMIT + 1e-9);
    expect(maxP).toBeLessThanOrEqual(PITCH_LIMIT + 1e-9);
    expect(maxV).toBeLessThanOrEqual(VERGENCE_MAX + 1e-9);
  });

  it('head compensation: a fixed target while the head yaws → gaze yaw ≈ −head yaw (no lag, within limits)', () => {
    // the face passes the target direction in head space: head yawed by h → target at −h
    const target = { x: 0, y: 0, z: 2.3 };
    const dir: [number, number] = [0, 0];
    let worst = 0;
    run(1 / 60, 6, 5, (t) => {
      const h = 0.16 * Math.sin(t * 3); // SculptBody idle-like head yaw, fast
      // the eye in head space looking at the world target: rotate the target by −h about y
      const tx = target.x * Math.cos(-h) + target.z * Math.sin(-h), tz = -target.x * Math.sin(-h) + target.z * Math.cos(-h);
      aim({ x: 0, y: 0, z: 0 }, { x: tx, y: 0, z: tz }, dir);
      return ctx({ rYaw: dir[0], lYaw: dir[0], reduced: true }); // reduced: no glances, pure holding
    }, (t, s) => {
      const h = 0.16 * Math.sin(t * 3);
      worst = Math.max(worst, Math.abs(s.r.yaw + h));
    });
    expect(worst).toBeLessThan((1.5 * Math.PI) / 180);
  });

  it('blinks every 2.5–6 s with fast close / slower open, some doubles, none on closed eyes', () => {
    const starts: number[] = [];
    let prev = 0, rises = 0, falls = 0;
    run(1 / 120, 240, 21, () => ctx({ closedL: true }), (t, s) => {
      if (s.r.blink > 0 && prev === 0) starts.push(t);
      if (s.r.blink > prev) rises++; else if (s.r.blink < prev) falls++;
      prev = s.r.blink;
      expect(s.l.blink).toBe(0);
    });
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    const doubles = gaps.filter((g) => g < 0.5).length;
    const singles = gaps.filter((g) => g >= 0.5);
    expect(singles.length).toBeGreaterThan(30);
    // glances add a few extra blinks (big saccades), so a few gaps are shorter than 2.5 s
    const inRange = singles.filter((g) => g >= 2.5 - 1e-6 && g <= 6 + 0.25).length;
    expect(inRange / singles.length).toBeGreaterThan(0.8);
    expect(doubles).toBeGreaterThan(0);
    expect(doubles / starts.length).toBeLessThan(0.3);
    expect(falls).toBeGreaterThan(rises); // the opening takes longer than the closing
  });

  it('smile squint eases in over ~200 ms; lids follow a downward look', () => {
    const vals: number[] = [];
    run(1 / 60, 1, 2, (t) => ctx({ smile: t > 0.2 ? 1 : 0, rPitch: -0.25, lPitch: -0.25, reduced: true }), (_, s) => vals.push(s.r.lower));
    const at = (sec: number) => vals[Math.round(sec * 60) - 1];
    expect(at(0.2)).toBeGreaterThan(-0.01 + 0.25 * 0.3 - 0.3); // before the smile: only the follow (lower lid down a little)
    expect(at(0.3)).toBeLessThan(at(0.2));
    expect(at(0.3)).toBeGreaterThan(at(0.9)); // still easing at +100 ms
    expect(at(0.9)).toBeCloseTo(0.25 * 0.3 - 0.28, 2);
    const e = run(1 / 60, 1, 2, () => ctx({ rPitch: -0.25, lPitch: -0.25, reduced: true }));
    expect(e.state.r.upper).toBeGreaterThan(0.2); // looking down lowers the upper lid
  });

  it('reduce motion and tiny avatars: no glances or saccades, blinks continue', () => {
    let blinks = 0, maxOff = 0;
    run(1 / 60, 30, 4, () => ctx({ reduced: true, rYaw: 0.1, lYaw: 0.1 }), (_, s) => {
      if (s.r.blink > 0.99) blinks++;
      maxOff = Math.max(maxOff, Math.abs(s.r.yaw - 0.1));
    });
    expect(maxOff).toBeLessThan(1e-9);
    expect(blinks).toBeGreaterThan(0);
  });

  it('pupils: slow ±3 % oscillation, bigger in the dark; still mode = the exact base pose', () => {
    let lo = 9, hi = 0;
    const e = run(1 / 60, 10, 8, () => ctx(), (_, s) => { lo = Math.min(lo, s.r.pupil); hi = Math.max(hi, s.r.pupil); });
    expect(lo).toBeGreaterThan(0.969);
    expect(hi).toBeLessThan(1.031);
    expect(hi - lo).toBeGreaterThan(0.03);
    expect(e.step(1 / 60, ctx({ ambient: 0.5 })).r.pupil).toBeGreaterThan(1.3);
    e.setStill(true);
    expect(e.step(1 / 60, ctx({ rYaw: 0.3, smile: 1 }))).toEqual({ r: { yaw: 0, pitch: 0, blink: 0, upper: 0, lower: 0, pupil: 1 }, l: { yaw: 0, pitch: 0, blink: 0, upper: 0, lower: 0, pupil: 1 } });
  });

  it('override drives gaze and blink from outside (us-185)', () => {
    const e = new EyeController(1);
    e.setOverride({ yaw: 0.2, pitch: -0.1, blink: 0.5 });
    const s = e.step(1 / 60, ctx());
    expect([s.r.yaw, s.l.yaw, s.r.pitch, s.r.blink]).toEqual([0.2, 0.2, -0.1, 0.5]);
    e.setOverride({ yaw: 3 });
    expect(e.step(1 / 60, ctx()).r.yaw).toBe(YAW_LIMIT);
  });

  it('step() allocates nothing (state objects are reused) and costs well under 0.05 ms', () => {
    const e = new EyeController(9);
    const c = ctx();
    const s0 = e.step(STEP, c), r0 = s0.r;
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) e.step(1 / 60, c);
    const per = (performance.now() - t0) / 20000;
    expect(e.state).toBe(s0);
    expect(e.state.r).toBe(r0);
    expect(per).toBeLessThan(0.05);
  });
});

describe('capture at rest', () => {
  it('withAvatarAtRest sets every eye still, applies the rest pose at once, then restores', async () => {
    const e = new EyeController(1);
    let rested = 0;
    const off = registerEyes(e, () => rested++);
    expect(liveEyeControllers()).toContain(e);
    expect(withHairAtRest).toBe(withAvatarAtRest);
    await withAvatarAtRest(() => {
      expect(e.still).toBe(true);
      expect(rested).toBe(1);
    });
    expect(e.still).toBe(false);
    const restore = eyesStill();
    expect(e.still).toBe(true);
    restore();
    expect(e.still).toBe(false);
    off();
    expect(liveEyeControllers()).not.toContain(e);
  });
});
