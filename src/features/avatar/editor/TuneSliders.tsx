import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Tune, TuneKey } from '../look/config';
import type { Category } from './categories';

/** sliders whose change is mostly depth: the stage turns to a 3/4 view while one is dragged */
export const DEPTH_KEYS: TuneKey[] = ['browRidge', 'cheekbone', 'chinPad', 'jawAngle', 'temple', 'underCheek', 'smileFold', 'chinLength'];

type Slider = NonNullable<Category['sliders']>[number];

/**
 * Face sliders (sumanova-us-112): grouped and collapsible (Shape open), an asymmetry toggle,
 * "Reset face" per group. While dragging, `onLive` previews the value (no history entry); the
 * value is committed once, when the drag ends — one undo step per drag. Double-tap resets to 0.
 */
export function TuneSliders({ sliders, tune, onLive, onCommit, onReset }: { sliders: Slider[]; tune: Tune; onLive: (k: TuneKey, v: number | null) => void; onCommit: (k: TuneKey, v: number) => void; onReset: (keys: TuneKey[]) => void }) {
  const groups = Array.from(new Set(sliders.map((s) => s.group ?? null)));
  const [open, setOpen] = useState<Record<string, boolean>>({ Shape: true });
  const [asym, setAsym] = useState(false);
  return (
    <div className="space-y-3">
      {groups.map((g) => {
        const list = sliders.filter((s) => (s.group ?? null) === g);
        if (g === 'Asymmetry') {
          return (
            <div key={g} className="space-y-3">
              <button onClick={() => setAsym((a) => !a)} aria-pressed={asym} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', asym ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
                Fine-tune asymmetry
              </button>
              {asym && list.map((s) => <TuneSlider key={s.key} s={s} value={tune[s.key]} onLive={onLive} onCommit={onCommit} />)}
            </div>
          );
        }
        const body = list.map((s) => <TuneSlider key={s.key} s={s} value={tune[s.key]} onLive={onLive} onCommit={onCommit} />);
        if (!g) return <div key="plain" className="space-y-3">{body}</div>;
        const isOpen = !!open[g];
        const changed = list.some((s) => tune[s.key] !== 0);
        return (
          <section key={g} className="rounded-2xl bg-ink/[0.03] p-2">
            <div className="flex items-center gap-2 px-2 py-1">
              <button onClick={() => setOpen((o) => ({ ...o, [g]: !isOpen }))} aria-expanded={isOpen} className="flex flex-1 items-center gap-1.5 text-left text-sm font-extrabold">
                <ChevronDown className={cn('h-4 w-4 transition-transform', !isOpen && '-rotate-90')} />
                {g}
              </button>
              {changed && (
                <button onClick={() => onReset(list.map((s) => s.key))} className="flex items-center gap-1 rounded-xl bg-ink/[0.06] px-2.5 py-1 text-[11px] font-bold text-ink-soft active:scale-95">
                  <RotateCcw className="h-3.5 w-3.5" /> Reset face
                </button>
              )}
            </div>
            {isOpen && <div className="space-y-3 pt-1">{body}</div>}
          </section>
        );
      })}
    </div>
  );
}

function TuneSlider({ s, value, onLive, onCommit }: { s: Slider; value: number; onLive: (k: TuneKey, v: number | null) => void; onCommit: (k: TuneKey, v: number) => void }) {
  const [v, setV0] = useState(value);
  const vRef = useRef(value);
  const setV = (n: number) => { vRef.current = n; setV0(n); };
  const dragging = useRef(false);
  useEffect(() => { if (!dragging.current) { vRef.current = value; setV0(value); } }, [value]);
  const end = () => {
    if (!dragging.current) return;
    dragging.current = false;
    onLive(s.key, null);
    if (vRef.current !== value) onCommit(s.key, vRef.current);
  };
  return (
    <label className="block rounded-2xl bg-ink/[0.04] px-4 py-3" onDoubleClick={() => { dragging.current = false; setV(0); onLive(s.key, null); if (value !== 0) onCommit(s.key, 0); }}>
      <span className="eyebrow mb-2 flex justify-between">
        {s.label}
        <span className="tabular-nums normal-case tracking-normal text-ink-soft">{v > 0 ? '+' : ''}{Math.round(v * 100)}</span>
      </span>
      <input
        type="range"
        min={-1}
        max={1}
        step={0.02}
        value={v}
        onChange={(e) => {
          const n = Number(e.target.value);
          dragging.current = true;
          setV(n);
          onLive(s.key, n);
        }}
        onPointerUp={end}
        onTouchEnd={end}
        onKeyUp={end}
        onBlur={end}
        className="h-8 w-full"
      />
    </label>
  );
}
