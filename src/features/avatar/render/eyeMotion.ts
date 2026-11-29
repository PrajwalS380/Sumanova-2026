/**
 * Eye motion (sumanova-us-117): one EyeController per face. Pure TypeScript, no allocations in step().
 *
 * Gaze: the face passes, every frame, the direction from each eye to the current target in HEAD space
 * (so the eyes hold a target while the head drifts — vestibular-ocular behaviour comes for free). The
 * controller adds idle glances, micro-saccades and saccade-like transitions when the target mode changes,
 * clamps to the eye's range (yaw ±28°, pitch ±18°) and caps convergence (never cross-eyed).
 * Blinks: natural random intervals (2.5–6 s / blinkRate), close 70 ms · hold 30 ms · open 120 ms, 15 %
 * doubles, a blink with most big saccades (> 15°). Lids follow vertical gaze; smile squint eases in/out.
 * Pupils: base × ambient light × a slow ±3 % oscillation.
 *
 * Logic runs at a fixed 120 Hz internal rate (accumulator) so the result is the same at 30 / 60 / 120 fps;
 * gaps over 0.25 s reset the timing (like hairMotion).
 *
 * Public API for later stories: setTarget(point | null) (studio pointer), setOverride(partial | null)
 * (us-185 face mirroring), setPersonality() (us-184 idle presets), setStill() (captures). us-120 / us-181
 * read the per-eye lid values from the EyeState.
 */

export const STEP = 1 / 120;
export const YAW_LIMIT = (28 * Math.PI) / 180;
export const PITCH_LIMIT = (18 * Math.PI) / 180;
/** maximum inward difference between the two eyes' yaw (rad) */
export const VERGENCE_MAX = 0.12;
const DEG = Math.PI / 180;

export interface EyeOut {
  /** gaze in head space relative to the eye's rest direction (rad; +yaw = toward +x, +pitch = up) */
  yaw: number;
  pitch: number;
  /** blink closure 0 open … 1 closed (upper lid) */
  blink: number;
  /** extra upper-lid lowering (rad, + = lower) from gaze follow and squint */
  upper: number;
  /** extra lower-lid rotation (rad, − = lifted) from gaze follow and squint */
  lower: number;
  /** pupil scale (× the eye's base pupil) */
  pupil: number;
}
export interface EyeState { r: EyeOut; l: EyeOut; }

export interface Personality {
  /** idle glances per second ÷ (1/4 s) — 1 = default (one every 2–6 s) */
  glanceRate: number;
  /** glance size × (1 = ±12° yaw, ±6° pitch) */
  glanceRange: number;
  /** blinks × (1 = one every 2.5–6 s) */
  blinkRate: number;
  /** share of blinks that are doubles */
  doubleBlink: number;
}
export const DEFAULT_PERSONALITY: Personality = { glanceRate: 1, glanceRange: 1, blinkRate: 1, doubleBlink: 0.15 };

export interface EyeContext {
  /** direction from each eye to the target, head space (rad) */
  rYaw: number; rPitch: number; lYaw: number; lPitch: number;
  /** which target the directions point at (a change = a saccade): 0 straight ahead, 1 camera, 2 pointer, 3 other */
  mode: number;
  /** smile intensity 0…1 (us-114 exprWeights smile / laugh) */
  smile: number;
  /** eyes the expression already closes (no blink is added) */
  closedR: boolean; closedL: boolean;
  /** blink only: tiny on screen (saccades / glances invisible) */
  small: boolean;
  /** reduce motion: no saccades, glances or pointer follow (blinks keep running — they are not vestibular motion) */
  reduced: boolean;
  /** light response: 1 studio, lower = darker scene (bigger pupils) */
  ambient: number;
}

/** small seeded PRNG (mulberry32) — deterministic tests */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const BLINK_CLOSE = 0.07, BLINK_HOLD = 0.03, BLINK_OPEN = 0.12, BLINK_LEN = BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN;

function blinkCurve(t: number) {
  if (t < 0 || t >= BLINK_LEN) return 0;
  if (t < BLINK_CLOSE) { const u = t / BLINK_CLOSE; return u * u * (3 - 2 * u); }
  if (t < BLINK_CLOSE + BLINK_HOLD) return 1;
  const u = (t - BLINK_CLOSE - BLINK_HOLD) / BLINK_OPEN;
  return 1 - u * u * (3 - 2 * u);
}

const zero = (): EyeOut => ({ yaw: 0, pitch: 0, blink: 0, upper: 0, lower: 0, pupil: 1 });
const rest = (e: EyeOut) => { e.yaw = 0; e.pitch = 0; e.blink = 0; e.upper = 0; e.lower = 0; e.pupil = 1; };

export class EyeController {
  readonly state: EyeState = { r: zero(), l: zero() };
  /** the studio pointer target (world point), read by the face; null = the camera */
  target: { x: number; y: number; z: number } | null = null;
  override: Partial<{ yaw: number; pitch: number; blink: number; pupil: number }> | null = null;
  personality: Personality = { ...DEFAULT_PERSONALITY };
  still = false;

  private rand: () => number;
  private acc = 0;
  private t = 0;
  // saccade offset (decays to 0) + glance / micro-saccade offsets
  private offY = 0; private offP = 0;
  private glY = 0; private glP = 0; private nextGlance = 0; private glanceEnd = 0;
  private miY = 0; private miP = 0; private nextMicro = 0;
  private mode = -1; private prevY = 0; private prevP = 0;
  private blinkAt = -1; private nextBlink = 0; private secondBlink = -1;
  private squint = 0;
  private pupilPh = 0; private pupilHz = 0.3;

  constructor(seed = 1) {
    this.rand = rng(seed);
    this.nextBlink = this.blinkInterval() * this.rand();
    this.nextGlance = 2 + 4 * this.rand();
    this.nextMicro = 0.5 + 1.5 * this.rand();
    this.pupilPh = this.rand() * Math.PI * 2;
    this.pupilHz = 0.2 + 0.3 * this.rand();
  }

  setTarget(p: { x: number; y: number; z: number } | null) { this.target = p; }
  setOverride(o: EyeController['override']) { this.override = o; }
  setPersonality(p: Partial<Personality>) { Object.assign(this.personality, p); }
  setStill(v: boolean) { this.still = v; }

  private blinkInterval() {
    return (2.5 + 3.5 * this.rand()) / Math.max(0.05, this.personality.blinkRate);
  }
  private triggerBlink() {
    if (this.blinkAt >= 0 && this.t - this.blinkAt < BLINK_LEN) return;
    this.blinkAt = this.t;
    this.secondBlink = this.rand() < this.personality.doubleBlink ? this.t + BLINK_LEN + 0.06 : -1;
    this.nextBlink = this.t + this.blinkInterval();
  }

  /** advance by dt (s) and return the state for this frame */
  step(dt: number, c: EyeContext): EyeState {
    const S = this.state;
    if (this.still) {
      rest(S.r);
      rest(S.l);
      return S;
    }
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) { this.acc = 0; dt = STEP; } // a long gap (tab hidden): don't replay it
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP - 1e-9 && n < 40) { this.acc -= STEP; this.tick(c); n++; }
    this.output(c);
    return S;
  }

  private tick(c: EyeContext) {
    const h = STEP;
    this.t += h;
    const quiet = c.reduced || c.small;
    // target mode change → continuity offset that decays like a saccade (50–80 ms)
    const ty = (c.rYaw + c.lYaw) / 2, tp = (c.rPitch + c.lPitch) / 2;
    if (this.mode !== c.mode) {
      if (this.mode >= 0 && !quiet) {
        this.offY += this.prevY - ty;
        this.offP += this.prevP - tp;
        if (Math.hypot(this.offY, this.offP) > 15 * DEG && this.rand() < 0.75) this.triggerBlink();
      }
      this.mode = c.mode;
    }
    this.prevY = ty; this.prevP = tp;
    const k = 1 - Math.exp(-h / 0.018);
    this.offY -= this.offY * k;
    this.offP -= this.offP * k;
    // idle glances and micro-saccades (while holding a target)
    if (quiet) {
      this.glY = this.glP = this.miY = this.miP = 0;
    } else {
      const p = this.personality;
      if (c.mode === 2) {
        // following the finger: no idle glances (a running one returns to the target with a saccade)
        if (this.glY || this.glP) { this.offY += this.glY; this.offP += this.glP; this.glY = this.glP = 0; }
        this.nextGlance = Math.max(this.nextGlance, this.t + 2);
      } else if (this.t >= this.nextGlance) {
        const was = Math.hypot(this.glY, this.glP);
        if (was > 0) { this.offY += this.glY; this.offP += this.glP; this.glY = this.glP = 0; }
        else {
          const r = p.glanceRange;
          this.glY = (this.rand() * 2 - 1) * 12 * DEG * r;
          this.glP = (this.rand() * 2 - 1) * 6 * DEG * r;
          this.offY -= this.glY; this.offP -= this.glP;
          if (Math.hypot(this.glY, this.glP) > 15 * DEG && this.rand() < 0.75) this.triggerBlink();
          this.glanceEnd = this.t + 0.6 + 1.2 * this.rand();
        }
        this.nextGlance = this.glY || this.glP ? this.glanceEnd : this.t + (2 + 4 * this.rand()) / Math.max(0.05, p.glanceRate);
      }
      if (this.t >= this.nextMicro) {
        const ny = (this.rand() * 2 - 1) * 0.5 * DEG, np = (this.rand() * 2 - 1) * 0.5 * DEG;
        this.offY += this.miY - ny; this.offP += this.miP - np;
        this.miY = ny; this.miP = np;
        this.nextMicro = this.t + 0.5 + 1.5 * this.rand();
      }
    }
    // blinks
    if (this.t >= this.nextBlink) this.triggerBlink();
    if (this.secondBlink > 0 && this.t >= this.secondBlink) {
      this.blinkAt = this.t;
      this.secondBlink = -1;
    }
    // smile squint eases in / out (~200 ms)
    this.squint += (c.smile - this.squint) * (1 - Math.exp(-h / 0.07));
  }

  private output(c: EyeContext) {
    const S = this.state, o = this.override;
    const quiet = c.reduced || c.small;
    const gy = quiet ? 0 : this.glY + this.miY + this.offY, gp = quiet ? 0 : this.glP + this.miP + this.offP;
    let ry = clamp(c.rYaw + gy, -YAW_LIMIT, YAW_LIMIT), ly = clamp(c.lYaw + gy, -YAW_LIMIT, YAW_LIMIT);
    let rp = clamp(c.rPitch + gp, -PITCH_LIMIT, PITCH_LIMIT), lp = clamp(c.lPitch + gp, -PITCH_LIMIT, PITCH_LIMIT);
    if (o?.yaw != null) ry = ly = clamp(o.yaw, -YAW_LIMIT, YAW_LIMIT);
    if (o?.pitch != null) rp = lp = clamp(o.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    // convergence cap: the right eye (−x) turning +x and the left eye turning −x
    const verg = ry - ly;
    if (verg > VERGENCE_MAX) { const m = (ry + ly) / 2; ry = m + VERGENCE_MAX / 2; ly = m - VERGENCE_MAX / 2; }
    const b = o?.blink ?? blinkCurve(this.t - this.blinkAt);
    const pupil = (o?.pupil ?? 1) * (1 / Math.sqrt(clamp(c.ambient, 0.2, 2))) * (1 + 0.03 * Math.sin(this.pupilPh + this.t * this.pupilHz * Math.PI * 2));
    const sq = this.squint;
    const set = (e: EyeOut, y: number, p: number, closed: boolean) => {
      e.yaw = y; e.pitch = p;
      e.blink = closed ? 0 : b;
      // lids follow vertical gaze: down lowers the upper lid (no white above the iris), up lifts it a little;
      // the lower lid follows a little. Smile squint: lower lid up, upper lid slightly down.
      e.upper = (p < 0 ? -p * 0.85 : -p * 0.35) + 0.1 * sq;
      e.lower = (p < 0 ? -p * 0.3 : -p * 0.15) - 0.28 * sq;
      e.pupil = pupil;
    };
    set(S.r, ry, rp, c.closedR);
    set(S.l, ly, lp, c.closedL);
  }
}

/** the direction (yaw, pitch) from an eye at `eye` to point `t`, both in head space */
export function aim(eye: { x: number; y: number; z: number }, t: { x: number; y: number; z: number }, out: [number, number]) {
  const dx = t.x - eye.x, dy = t.y - eye.y, dz = t.z - eye.z;
  out[0] = Math.atan2(dx, Math.max(1e-6, dz));
  out[1] = Math.atan2(dy, Math.hypot(dx, dz));
  return out;
}

// ---------------------------------------------------------------------------- still captures

const controllers = new Set<{ ctl: EyeController | null; rest: () => void }>();
/** a face registers its controller (or null: other face parts such as the brows, us-119) and a function that
 *  applies the at-rest pose to its meshes right now */
export function registerEyes(ctl: EyeController | null, rest: () => void) {
  const e = { ctl, rest };
  controllers.add(e);
  return () => { controllers.delete(e); };
}
/** set every live eye still (open, straight, no blink) and apply it immediately; returns the restore */
export function eyesStill(): () => void {
  const was = [...controllers].map((e) => [e, e.ctl?.still ?? false] as const);
  for (const e of controllers) { e.ctl?.setStill(true); e.rest(); }
  return () => { for (const [e, v] of was) e.ctl?.setStill(v); };
}
export const liveEyeControllers = () => [...controllers].flatMap((e) => (e.ctl ? [e.ctl] : []));
