import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type { Look } from '../look/config';
import { EYE_FUN, EYE_NATURAL } from '../look/palettes';
import { DEFAULT_IRIS, IRIS_EYES, IRIS_LABEL, IRIS_LENSES, IRIS_PATTERNS, normalizeIris, type Iris, type IrisLens } from '../look/iris';
import { useThumb } from './thumbs';
import { Chip, Row, Slide, Swatches } from './MakeupPanel';

const ACCENTS = ['#d9a441', '#c98a2e', '#7a4a22', '#4c6b3c', '#8ab0d0', '#4f86b0', '#8a5cff', '#ff5ca8', '#5ff0ff', '#f4efe6'];
const EYE_RAIL = [...EYE_NATURAL, ...EYE_FUN];

/**
 * Iris (sumanova-us-118), under the eye-shape grid: one colour or different eyes, a natural pattern,
 * an accent colour, and fun lenses. Left / right are the avatar's own eyes. Every change is one undo step;
 * nothing is applied by default.
 */
export function IrisPanel({ look, onChange, onZoom }: { look: Look; onChange: (f: (l: Look) => Look) => void; onZoom: (on: boolean) => void }) {
  const iris: Iris = look.iris ?? DEFAULT_IRIS;
  const set = (patch: Partial<Iris>) => onChange((l) => ({ ...l, iris: normalizeIris({ ...(l.iris ?? DEFAULT_IRIS), ...patch }) }));
  const color = (k: 'eyes' | 'eyesR' | 'eyesAcc', c: string | null) => onChange((l) => ({ ...l, color: { ...l.color, [k]: c } }));
  const different = look.color.eyesR != null;
  // the stage zooms to the eyes while the iris is being edited
  useEffect(() => () => onZoom(false), [onZoom]);
  const zoom = () => onZoom(true);
  const showAcc = iris.pattern !== 'natural' && iris.pattern !== 'limbal' && iris.pattern !== 'cloudy';
  return (
    <div className="space-y-4" onPointerDown={zoom}>
      <p className="eyebrow">Iris</p>
      <div className="flex gap-1.5">
        <Chip on={!different} onClick={() => color('eyesR', null)}>Both eyes</Chip>
        <Chip on={different} onClick={() => color('eyesR', look.color.eyes ?? EYE_NATURAL[3])}>Different eyes</Chip>
      </div>
      {different && (
        <>
          <Swatches label="Left eye" palette={EYE_RAIL} value={look.color.eyes ?? null} onPick={(c) => color('eyes', c)} />
          <Swatches label="Right eye" palette={EYE_RAIL} value={look.color.eyesR ?? null} onPick={(c) => color('eyesR', c)} />
        </>
      )}
      <Row label="Pattern">{IRIS_PATTERNS.map((p) => <Chip key={p} on={iris.pattern === p} onClick={() => set({ pattern: p })}>{IRIS_LABEL[p]}</Chip>)}</Row>
      {iris.pattern !== 'natural' && (
        <>
          <Slide label="Amount" value={iris.amount} onDone={(v) => set({ amount: v })} />
          {iris.pattern === 'sector' && <Slide label="Position" value={iris.angle} onDone={(v) => set({ angle: v })} />}
          <Row label="Which eye">{IRIS_EYES.map((e) => <Chip key={e} on={iris.patternEye === e} onClick={() => set({ patternEye: e })}>{IRIS_LABEL[e]}</Chip>)}</Row>
        </>
      )}
      {(showAcc || iris.lens !== 'none') && (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="eyebrow">Accent colour</p>
            <Chip on={look.color.eyesAcc == null} onClick={() => color('eyesAcc', null)}>Auto</Chip>
          </div>
          <Swatches label="" palette={ACCENTS} value={look.color.eyesAcc ?? null} onPick={(c) => color('eyesAcc', c)} />
        </div>
      )}
      <p className="eyebrow">Fun lenses</p>
      <div className="grid grid-cols-5 gap-2">
        {IRIS_LENSES.map((l) => <LensTile key={l} lens={l} look={look} on={iris.lens === l} onPick={() => set({ lens: l })} />)}
      </div>
      {iris.lens !== 'none' && <Row label="Lens on">{IRIS_EYES.map((e) => <Chip key={e} on={iris.lensEye === e} onClick={() => set({ lensEye: e })}>{IRIS_LABEL[e]}</Chip>)}</Row>}
    </div>
  );
}

function LensTile({ lens, look, on, onPick }: { lens: IrisLens; look: Look; on: boolean; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const key = `iris-lens:${lens}:${look.pick.eyes}:${look.color.eyes}:${look.color.eyesAcc ?? ''}:${look.skin}`;
  const url = useThumb(key, () => ({ ...structuredClone(look), color: { ...look.color, eyesR: null }, iris: normalizeIris({ lens, lensEye: 'both' }), expression: 'neutral' }), 'eyes', visible);
  return (
    <button ref={ref} onClick={onPick} aria-pressed={on} className={cn('flex flex-col items-center gap-1 rounded-2xl p-1 transition-all active:scale-95', on ? 'bg-ember-cream text-noir' : 'bg-ink/[0.04] text-ink-mute')}>
      <span className="aspect-square w-full overflow-hidden rounded-xl bg-ink/[0.04]">{url && <img src={url} alt="" className="h-full w-full object-cover" />}</span>
      <span className="w-full truncate text-center text-[10px] font-bold">{IRIS_LABEL[lens]}</span>
    </button>
  );
}
