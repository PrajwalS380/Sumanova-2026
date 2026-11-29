import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { pushBack } from '@/lib/backStack';
import { useT } from '@/lib/i18n';
import { MeButton } from '@/components/MeButton';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Check, UserPlus, CameraOff, Grid2x2, Images, ImagePlus, Layers, LayoutGrid, Loader2, Moon, PictureInPicture2, RefreshCw, ScanFace, Search, Settings2, Smile, SwitchCamera, Timer, X, Zap, ZapOff } from 'lucide-react';
import { COLLAGES, composeCollage, composeDual, type CollageLayout } from './collage';
import { hasCustomBackdrop, setCustomBackdrop } from './frameLenses';
import { ALL_LENSES } from './allLenses';
import { LensBrowser } from './LensBrowser';
import { NovaEmoji } from '@/components/emoji/NovaEmoji';
import { useLens } from './useLens';
import { useNotificationsOptional } from '@/providers/NotificationsProvider';
import { useToast } from '@/providers/ToastProvider';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/cn';
import { FILTERS, paintTint } from '@/lib/snaps/filters';
import { MAX_VIDEO_BYTES } from '@/lib/chat/media';
import { captureFrame, useCamera } from './useCamera';
import { MAX_RECORD_SECONDS, useRecorder } from './useRecorder';

const MediaEditor = lazy(() => import('@/features/editor/MediaEditor'));
const TIMER_STEPS = [0, 3, 10] as const;
const HOLD_MS = 280;

export interface Captured {
  blob: Blob;
  kind: 'image' | 'video';
  filter: string;
  duration?: number;
}

export default function CameraScreen() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const cam = useCamera(videoRef);
  const tr = useT();
  const [lensId, setLensId] = useState<string | null>(null);
  const [lensTray, setLensTray] = useState(false);
  const [browser, setBrowser] = useState(false);
  const [night, setNight] = useState(false);
  const [screenFlash, setScreenFlash] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const [multi, setMulti] = useState(false);
  // Collage (several photos into one) and dual camera (back + selfie in one picture).
  const [collage, setCollage] = useState<{ layout: CollageLayout; shots: Blob[] } | null>(null);
  const [collagePick, setCollagePick] = useState(false);
  const [dual, setDual] = useState<{ first: Blob | null; facing: 'user' | 'environment' } | null>(null);
  const [, setBgTick] = useState(0);
  const bgFile = useRef<HTMLInputElement>(null);
  const lens = useLens(videoRef, overlayRef, lensId, cam.facing === 'user');
  const recorder = useRecorder(() => {
    const raw = cam.stream();
    if (!lensId || lens.state !== 'ready' || !raw) return raw;
    // Record the lens composite; keep the original audio-less video track out.
    return lens.recordingStream();
  });
  const unreadActivity = useNotificationsOptional()?.unread ?? 0;
  const toast = useToast();
  const [captured, setCaptured] = useState<Captured | null>(null);
  const [flashFx, setFlashFx] = useState(false);
  const [timer, setTimer] = useState<(typeof TIMER_STEPS)[number]>(0);
  const [countdown, setCountdown] = useState(0);
  // live filter index (filters are now swiped in the snap editor; horizontal swipes here switch tabs)
  const [filterIdx] = useState(0);
  const [showFilterName, setShowFilterName] = useState(false);
  const [recProgress, setRecProgress] = useState(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>();
  const gallery = useRef<HTMLInputElement>(null);
  const mirror = cam.facing === 'user';
  const filter = FILTERS[filterIdx];
  // Night mode brightens the preview and the captured photo (on top of the chosen filter).
  const NIGHT = 'brightness(1.55) contrast(1.08) saturate(1.12)';
  const previewCss = night ? `${filter.css === 'none' ? '' : filter.css} ${NIGHT}`.trim() : filter.css;

  useEffect(() => {
    if (!showFilterName) return;
    const t = setTimeout(() => setShowFilterName(false), 900);
    return () => clearTimeout(t);
  }, [showFilterName, filterIdx]);

  // Recording progress ring + auto-stop at the limit.
  useEffect(() => {
    if (!recorder.recording) return setRecProgress(0);
    const t = setInterval(() => {
      const e = recorder.elapsed();
      setRecProgress(Math.min(1, e / MAX_RECORD_SECONDS));
      if (e >= MAX_RECORD_SECONDS) void finishRecording();
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recording]);

  // Android back / back gesture: close the snap editor, lens browser or lens tray first — never leave the app
  useEffect(() => (captured ? pushBack(() => setCaptured(null)) : undefined), [captured]);
  useEffect(() => (browser ? pushBack(() => setBrowser(false)) : undefined), [browser]);
  useEffect(() => (lensTray ? pushBack(() => setLensTray(false)) : undefined), [lensTray]);

  async function takePhoto() {
    const video = videoRef.current;
    if (!video || cam.status !== 'live') return;
    if (timer && !countdown) {
      for (let s = timer; s > 0; s--) {
        setCountdown(s);
        haptic(5);
        await new Promise((r) => setTimeout(r, 1000));
      }
      setCountdown(0);
    }
    haptic([12, 30, 8]);
    // Front "flash": the screen lights the face for a moment while the photo is taken.
    if (screenFlash && mirror) {
      setFlashing(true);
      await new Promise((r) => setTimeout(r, 380));
    }
    const blob = await captureFrame(video, mirror, previewCss, (ctx, w, h) => paintTint(ctx, filter, w, h), lensId ? overlayRef.current : null, lens.fullFrame);
    setFlashing(false);
    setFlashFx(true);
    setTimeout(() => setFlashFx(false), 180);
    if (!blob) return toast('Couldn’t capture — try again', 'error');
    if (collage) {
      const shots = [...collage.shots, blob];
      if (shots.length < collage.layout.cells.length) return setCollage({ ...collage, shots });
      setCollage(null);
      try {
        return setCaptured({ blob: await composeCollage(shots, collage.layout), kind: 'image', filter: 'none' });
      } catch (e) {
        return toast((e as Error).message, 'error');
      }
    }
    if (dual) {
      if (!dual.first) {
        // first side done → switch cameras; the second shot fires automatically
        setDual({ first: blob, facing: cam.facing as 'user' | 'environment' });
        cam.flip();
        return;
      }
      const [back, front] = dual.facing === 'environment' ? [dual.first, blob] : [blob, dual.first];
      setDual(null);
      try {
        return setCaptured({ blob: await composeDual(back, front), kind: 'image', filter: 'none' });
      } catch (e) {
        return toast((e as Error).message, 'error');
      }
    }
    setCaptured({ blob, kind: 'image', filter: 'none' });
  }

  // Dual camera: once the other camera is live, count down and take the second picture.
  useEffect(() => {
    if (!dual?.first || cam.status !== 'live' || cam.facing === dual.facing) return;
    let alive = true;
    void (async () => {
      await new Promise((r) => setTimeout(r, 700));
      for (let s = 2; s > 0 && alive; s--) {
        setCountdown(s);
        await new Promise((r) => setTimeout(r, 800));
      }
      setCountdown(0);
      if (alive) void takePhoto();
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dual?.first, cam.status, cam.facing]);

  async function finishRecording() {
    const out = await recorder.stop();
    if (!out) return;
    haptic(10);
    setCaptured({ blob: out.blob, kind: 'video', filter: filter.id, duration: out.duration });
  }

  function onShutterDown() {
    if (cam.status !== 'live' || countdown) return;
    holdTimer.current = setTimeout(async () => {
      haptic(14);
      if (recorder.paused) return void recorder.resume();
      const ok = await recorder.start();
      if (!ok) toast('Recording isn’t supported here', 'error');
    }, HOLD_MS);
  }
  function onShutterUp() {
    clearTimeout(holdTimer.current);
    if (recorder.recording && !recorder.paused) {
      // Multi-clip: releasing pauses; tap ✓ to finish. Falls back to a single clip if pausing isn't supported.
      if (multi && recorder.pause()) return;
      void finishRecording();
    } else if (!recorder.recording) void takePhoto();
  }

  function onPick(file: File | undefined) {
    if (!file) return;
    if (file.type.startsWith('video/')) {
      if (file.size > MAX_VIDEO_BYTES) return toast('Videos must be under 25 MB', 'error');
      setCaptured({ blob: file, kind: 'video', filter: 'none' });
    } else if (file.type.startsWith('image/')) {
      setCaptured({ blob: file, kind: 'image', filter: 'none' });
    } else toast('Pick a photo or video', 'error');
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black"
      // horizontal swipes switch tabs (AppShell), like the familiar camera-first layout; filters are swiped in the
      // snap editor after capture. While recording, swipes are ignored.
      data-no-swipe={recorder.recording || captured || browser ? '' : undefined}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={cn('absolute inset-0 h-full w-full object-cover transition-opacity duration-500', cam.status === 'live' ? 'opacity-100' : 'opacity-0', mirror && '-scale-x-100')}
        style={{ filter: previewCss }}
      />
      <canvas ref={overlayRef} className={cn('pointer-events-none absolute inset-0 h-full w-full object-cover', mirror && '-scale-x-100', !lensId && 'hidden')} style={lens.fullFrame ? { filter: previewCss } : undefined} />
      {filter.tint && <div className="pointer-events-none absolute inset-0" style={{ background: filter.tint }} />}
      {lensId && lens.state === 'loading' && <div className="absolute inset-x-0 top-1/3 z-20 flex justify-center"><span className="flex items-center gap-2 rounded-xl bg-black/50 px-4 py-2 text-sm text-white backdrop-blur-md"><Loader2 className="h-4 w-4 animate-spin" /> Loading face tracking…</span></div>}
      {lensId && lens.state === 'error' && <div className="absolute inset-x-0 top-1/3 z-20 flex justify-center"><span className="rounded-xl bg-black/60 px-4 py-2 text-sm text-white">Lenses need an internet connection the first time</span></div>}
      {lensId && lens.state === 'ready' && lens.needsFace && lens.faces === 0 && <div className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center"><span className="rounded-xl bg-black/40 px-4 py-2 text-sm text-white/90 backdrop-blur-md">Point the camera at a face</span></div>}

      {cam.status !== 'live' && <CameraState status={cam.status} onRetry={cam.retry} />}

      {flashing && <div className="absolute inset-0 z-40 bg-[#FFF6E8]" aria-hidden />}
      <AnimatePresence>{flashFx && <motion.div initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 bg-white" />}</AnimatePresence>

      <AnimatePresence>
        {showFilterName && (
          <motion.div key={filter.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-0 top-1/3 z-20 text-center">
            <span className="font-display text-3xl font-medium text-white drop-shadow-[0_2px_20px_rgba(0,0,0,.6)]">{filter.name}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {countdown > 0 && (
          <motion.div key={countdown} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="absolute inset-0 z-20 grid place-items-center">
            <span className="font-display text-8xl font-bold text-white drop-shadow-[0_0_30px_rgba(255,122,61,0.9)]">{countdown}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top bar (wireframe 1): my face, search, activity · add friend, flip */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2.5 px-3.5 pt-safe">
        <MeButton size={44} className="shrink-0 rounded-2xl" />
        <Link to="/friends" aria-label="Search people" className={TOP}>
          <Search className="h-[22px] w-[22px]" />
        </Link>
        <Link to="/notifications" aria-label={`Activity${unreadActivity ? `, ${unreadActivity} new` : ''}`} className={cn(TOP, 'relative')}>
          <Bell className="h-[22px] w-[22px]" />
          {unreadActivity > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ember-rose px-1 text-[10px] font-bold">{unreadActivity > 9 ? '9+' : unreadActivity}</span>}
        </Link>
        <span className="flex-1" />
        <Link to="/friends" aria-label="Add friends" className={cn(TOP, 'bg-white text-ink')}>
          <UserPlus className="h-[22px] w-[22px]" />
        </Link>
        {cam.hasMultiple && (
          <button onClick={() => { haptic(6); cam.flip(); }} disabled={recorder.recording} aria-label="Flip camera" className={cn(TOP, 'disabled:opacity-40')}>
            <SwitchCamera className="h-[22px] w-[22px]" />
          </button>
        )}
      </div>

      {/* Right tool rail */}
      <div className="absolute right-3.5 top-[calc(var(--safe-top)+62px)] z-10 flex flex-col rounded-[18px] bg-[rgba(17,17,17,0.55)] py-1">
        {mirror ? (
          <button onClick={() => { haptic(6); setScreenFlash((v) => !v); }} aria-label={screenFlash ? 'Front flash off' : 'Front flash on'} aria-pressed={screenFlash} className={cn(RAIL, screenFlash && 'text-ember-gold')}>
            {screenFlash ? <Zap className="h-[22px] w-[22px]" /> : <ZapOff className="h-[22px] w-[22px]" />}
          </button>
        ) : cam.caps.torch ? (
          <button onClick={() => { haptic(6); cam.setTorch(!cam.torch); }} aria-label={cam.torch ? 'Flash off' : 'Flash on'} aria-pressed={cam.torch} className={cn(RAIL, cam.torch && 'text-ember-gold')}>
            {cam.torch ? <Zap className="h-[22px] w-[22px]" /> : <ZapOff className="h-[22px] w-[22px]" />}
          </button>
        ) : null}
        <button onClick={() => { haptic(6); setNight((v) => !v); }} aria-label={night ? 'Night mode off' : 'Night mode on'} aria-pressed={night} className={cn(RAIL, night && 'text-ember-gold')}>
          <Moon className={cn('h-[22px] w-[22px]', night && 'fill-current')} />
        </button>
        <button onClick={() => { haptic(6); setMulti((v) => !v); }} disabled={recorder.recording} aria-label={multi ? 'Multi-clip off' : 'Multi-clip on: hold, let go, hold again'} aria-pressed={multi} className={cn(RAIL, multi && 'text-ember-gold')}>
          <Layers className="h-[22px] w-[22px]" />
        </button>
        <button onClick={() => { haptic(6); if (collage) setCollage(null); else { setDual(null); setCollagePick(true); } }} disabled={recorder.recording} aria-label={collage ? 'Collage off' : 'Collage'} aria-pressed={!!collage} className={cn(RAIL, collage && 'text-ember-gold')}>
          <Grid2x2 className="h-[22px] w-[22px]" />
        </button>
        {cam.hasMultiple && (
          <button onClick={() => { haptic(6); setCollage(null); setDual((d) => (d ? null : { first: null, facing: cam.facing as 'user' | 'environment' })); }} disabled={recorder.recording} aria-label={dual ? 'Dual camera off' : 'Dual camera: back + selfie in one picture'} aria-pressed={!!dual} className={cn(RAIL, dual && 'text-ember-gold')}>
            <PictureInPicture2 className="h-[22px] w-[22px]" />
          </button>
        )}
        <button onClick={() => { haptic(6); setTimer((t) => TIMER_STEPS[(TIMER_STEPS.indexOf(t) + 1) % TIMER_STEPS.length]); }} aria-label={`Timer ${timer ? `${timer}s` : 'off'}`} aria-pressed={timer > 0} className={cn(RAIL, 'relative', timer > 0 && 'bg-white/30')}>
          <Timer className="h-[22px] w-[22px]" />
          {timer > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-ember-rose px-1 text-[9px] font-bold">{timer}</span>}
        </button>
        <Link to="/settings" aria-label="Camera settings" className={RAIL}>
          <Settings2 className="h-[22px] w-[22px]" />
        </Link>
      </div>

      {/* Zoom */}
      {cam.caps.zoom && cam.status === 'live' && (
        <div className="absolute inset-x-0 bottom-[14.25rem] z-10 flex justify-center">
          <input type="range" aria-label="Zoom" min={cam.caps.zoom.min} max={Math.min(cam.caps.zoom.max, 8)} step={cam.caps.zoom.step || 0.1} value={cam.zoom} onChange={(e) => cam.setZoom(Number(e.target.value))} className="w-48 accent-ember-amber" />
        </div>
      )}

      {/* Lens tray */}
      <AnimatePresence>
        {lensTray && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="no-scrollbar absolute inset-x-0 bottom-[15.5rem] z-10 flex gap-2 overflow-x-auto px-4" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <button onClick={() => setLensId(null)} className={cn('grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xs font-bold text-white ring-2', !lensId ? 'bg-white/30 ring-white' : 'bg-black/45 ring-transparent')}>Off</button>
            <button onClick={() => setBrowser(true)} aria-label="Browse all lenses" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-ink"><LayoutGrid className="h-6 w-6" /></button>
            {ALL_LENSES.map((l) => (
              <button key={l.id} onClick={() => { haptic(6); setLensId(l.id); }} aria-label={l.name} className={cn('grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl ring-2 transition-transform', lensId === l.id ? 'scale-110 bg-white/30 ring-white' : 'bg-black/45 ring-transparent')}><NovaEmoji id={l.icon} size={38} /></button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {(collage || dual || (lensId === 'bg-photo')) && (
        <div className="absolute inset-x-0 top-[calc(var(--safe-top)+64px)] z-20 flex justify-center" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          {collage ? (
            <span className="flex items-center gap-2 rounded-full bg-black/60 py-1.5 pl-3.5 pr-1.5 text-xs font-extrabold text-white">
              Collage · photo {Math.min(collage.shots.length + 1, collage.layout.cells.length)} of {collage.layout.cells.length}
              <button onClick={() => setCollage(null)} aria-label="Cancel collage" className="grid h-6 w-6 place-items-center rounded-full bg-white/20"><X className="h-3.5 w-3.5" /></button>
            </span>
          ) : dual ? (
            <span className="flex items-center gap-2 rounded-full bg-black/60 py-1.5 pl-3.5 pr-1.5 text-xs font-extrabold text-white">
              {dual.first ? 'Now the other camera…' : 'Dual camera · take the first photo'}
              <button onClick={() => setDual(null)} aria-label="Cancel dual camera" className="grid h-6 w-6 place-items-center rounded-full bg-white/20"><X className="h-3.5 w-3.5" /></button>
            </span>
          ) : (
            <button onClick={() => bgFile.current?.click()} className="rounded-full bg-white px-4 py-2 text-xs font-extrabold text-ink">{hasCustomBackdrop() ? 'Change background photo' : 'Choose a background photo'}</button>
          )}
          <input ref={bgFile} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { await setCustomBackdrop(f).catch(() => toast('Couldn’t read that photo', 'error')); setBgTick((n) => n + 1); } }} />
        </div>
      )}

      <AnimatePresence>
        {collagePick && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="absolute inset-x-3 bottom-[15.5rem] z-30 rounded-3xl bg-black/75 p-3 text-white" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <p className="px-1 pb-2 text-sm font-extrabold">Pick a collage</p>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {COLLAGES.map((c) => (
                <button key={c.id} onClick={() => { setCollage({ layout: c, shots: [] }); setCollagePick(false); }} aria-label={`Collage ${c.label}`} className="shrink-0 rounded-2xl bg-white/10 p-2 active:scale-95">
                  <span className="relative block h-16 w-9">
                    {c.cells.map(([x, y, w, h], i) => <span key={i} className="absolute rounded-[3px] bg-white/80" style={{ left: `${x * 100 + 3}%`, top: `${y * 100 + 2}%`, width: `${w * 100 - 6}%`, height: `${h * 100 - 4}%` }} />)}
                  </span>
                  <span className="mt-1 block text-[10px] font-bold">{c.label}</span>
                </button>
              ))}
              <button onClick={() => setCollagePick(false)} className="shrink-0 self-center rounded-2xl px-3 text-sm font-bold text-white/70">Cancel</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter dots */}
      <div className="absolute inset-x-0 bottom-[13.5rem] z-10 flex justify-center gap-1.5" aria-hidden>
        {FILTERS.map((f, i) => (
          <span key={f.id} className={cn('h-1.5 rounded-full transition-all duration-300', i === filterIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/40')} />
        ))}
      </div>

      {/* Capture row (wireframe 1): memories · gallery · shutter · lenses · lens off */}
      <div className="absolute inset-x-0 bottom-[calc(84px+var(--safe-bottom)+1.5rem)] z-10 flex items-center justify-center gap-3.5">
        <Link to="/memories" aria-label="Memories" className={BOTTOM}>
          <Images className="h-[22px] w-[22px]" />
        </Link>
        <button onClick={() => gallery.current?.click()} aria-label="Upload from gallery" className="grid h-[50px] w-[50px] place-items-center rounded-2xl bg-ember-rose text-white active:scale-90">
          <ImagePlus className="h-5 w-5" />
        </button>
        <button
          onPointerDown={(e) => { e.stopPropagation(); onShutterDown(); }}
          onPointerUp={(e) => { e.stopPropagation(); onShutterUp(); }}
          onPointerLeave={() => recorder.recording && void finishRecording()}
          onContextMenu={(e) => e.preventDefault()}
          disabled={cam.status !== 'live' || countdown > 0}
          aria-label="Tap for photo, hold for video"
          className="group relative grid h-[84px] w-[84px] touch-none select-none place-items-center rounded-[30px] disabled:opacity-40"
        >
          <motion.span animate={{ scale: recorder.recording ? 1.2 : 1 }} className="absolute inset-0 rounded-[30px] border-[6px] border-white" />
          {recorder.recording && (
            <svg className="absolute inset-[-10px] h-[calc(100%+20px)] w-[calc(100%+20px)] -rotate-90" viewBox="0 0 100 100" aria-hidden>
              <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="5" />
              <circle cx="50" cy="50" r="46" fill="none" stroke="#fb7185" strokeWidth="5" strokeLinecap="round" strokeDasharray={289} strokeDashoffset={289 * (1 - recProgress)} />
            </svg>
          )}
          <span className="absolute inset-[13px] rounded-[20px] border-2 border-white/70 bg-white/20" />
          {recorder.recording && <motion.span initial={{ scale: 0.4 }} animate={{ scale: 0.55 }} className="absolute inset-[9px] rounded-[30%] bg-ember-rose" />}
        </button>
        <button onClick={() => setLensTray((v) => !v)} aria-label="Face lenses" aria-pressed={lensTray} className={cn('grid h-[50px] w-[50px] place-items-center rounded-2xl bg-ember-sage text-white active:scale-90', (lensTray || lensId) && 'ring-[3px] ring-white')}>
          <ScanFace className="h-5 w-5" />
        </button>
        <button onClick={() => { setLensId(null); setLensTray(false); }} aria-label="Lenses off" disabled={!lensId} className={cn(BOTTOM, 'disabled:opacity-40')}>
          <Smile className="h-[22px] w-[22px]" />
        </button>
        <input ref={gallery} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <p className="pointer-events-none absolute inset-x-0 bottom-[calc(84px+var(--safe-bottom)+0.25rem)] z-10 text-center text-xs font-bold text-white/80">{tr('Tap for photo · hold for video')}</p>

      {recorder.paused && (
        <div className="absolute inset-x-0 bottom-[calc(84px+var(--safe-bottom)+7.5rem)] z-20 flex justify-center gap-2" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <span className="rounded-full bg-black/55 px-3 py-2 text-xs font-extrabold text-white">{recorder.clips} clip{recorder.clips === 1 ? '' : 's'} · hold to add more</span>
          <button onClick={() => void finishRecording()} className="flex items-center gap-1 rounded-full bg-white px-3.5 py-2 text-xs font-extrabold text-ink"><Check className="h-4 w-4" /> Done</button>
        </div>
      )}
      <AnimatePresence>{browser && <LensBrowser current={lensId} onPick={(id) => { haptic(6); setLensId(id); setBrowser(false); setLensTray(true); }} onClose={() => setBrowser(false)} />}</AnimatePresence>
      <AnimatePresence>
        {captured && (
          <Suspense fallback={<div className="absolute inset-0 z-50 bg-black" />}>
            <MediaEditor captured={captured} onClose={() => setCaptured(null)} />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}

const TOP = 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgba(17,17,17,0.55)] text-white active:scale-90';
const BOTTOM = 'grid h-[50px] w-[50px] shrink-0 place-items-center rounded-2xl bg-[rgba(17,17,17,0.55)] text-white active:scale-90';
/** Tools inside the single dark rail panel (no own background). */
const RAIL = 'relative grid h-11 w-12 place-items-center text-white active:scale-90';


function CameraState({ status, onRetry }: { status: string; onRetry: () => void }) {
  const copy: Record<string, { title: string; body: string }> = {
    idle: { title: 'Starting camera…', body: '' },
    starting: { title: 'Starting camera…', body: '' },
    denied: { title: 'Camera access is off', body: 'Allow camera access in your browser’s site settings (or the app’s permissions), then retry. You can still upload from your gallery.' },
    unavailable: { title: 'No camera found', body: 'This device doesn’t expose a camera. Use the gallery button to upload a photo or video.' },
    error: { title: 'Camera is busy', body: 'Another app may be using it. Close it and retry.' },
  };
  const c = copy[status] ?? copy.error;
  const busy = status === 'idle' || status === 'starting';
  return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_top,#2a1d16,#0c0a09)] px-8 text-center">
      <div>
        <div className={cn('mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-white/5 ring-1 ring-white/10', busy && 'animate-pulse')}>
          <CameraOff className="h-7 w-7 text-ink-soft" />
        </div>
        <p className="mt-4 font-display text-lg">{c.title}</p>
        {c.body && <p className="mx-auto mt-2 max-w-xs text-sm text-ink-mute">{c.body}</p>}
        {!busy && (
          <button onClick={onRetry} className="mx-auto mt-5 flex h-11 items-center gap-2 rounded-2xl bg-white/10 px-4 text-sm font-semibold ring-1 ring-white/15">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        )}
      </div>
    </div>
  );
}
