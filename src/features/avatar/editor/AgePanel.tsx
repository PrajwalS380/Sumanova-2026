import { useState } from 'react';
import { ChevronDown, Hand } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AGE_LABEL, AGE_STAGES, LINE_KEYS, LINE_LABEL, agePreset, type AgeStage, type DimpleCheek, type Dimples, type Lines } from '../look/age';
import type { Look } from '../look/config';

/**
 * Age & character (sumanova-us-114): an age stage is a preset that writes explicit, editable values
 * (lines + softening tune offsets) as ONE undo step. Grey hair is only offered ("Add grey hair"), never
 * applied by the stage. Lines and dimples are opt-in; nothing is set by default.
 */
export function AgePanel({ look, onChange, smile, setSmile, tapDimple, setTapDimple }: {
  look: Look;
  onChange: (f: (l: Look) => Look) => void;
  smile: boolean;
  setSmile: (v: boolean) => void;
  tapDimple: boolean;
  setTapDimple: (v: boolean) => void;
}) {
  const [linesOpen, setLinesOpen] = useState(false);
  const age = look.age;
  const lines: Lines = look.lines ?? { forehead: 0, frown: 0, crow: 0, smile: 0, marionette: 0, neck: 0, ageSpots: 0 };
  const dimples: Dimples = look.dimples ?? { cheek: 'none', size: 0.5, depth: 0.5, height: 0 };
  const applyStage = (stage: AgeStage, amount: number) =>
    onChange((l) => {
      const p = agePreset(stage, amount);
      return { ...l, age: { stage, amount }, lines: Object.values(p.lines).some((v) => v > 0) ? p.lines : undefined, tune: { ...l.tune, jawAngle: 0, cheekbone: 0, ...p.tune } };
    });
  const grey = age ? agePreset(age.stage, age.amount).grey : null;
  const setLines = (k: keyof Lines, v: number) => onChange((l) => {
    const n = { ...(l.lines ?? lines), [k]: v };
    return { ...l, lines: Object.values(n).some((x) => x > 0) ? n : undefined };
  });
  const setDimples = (d: Partial<Dimples>) => onChange((l) => {
    const n = { ...(l.dimples ?? dimples), ...d };
    return { ...l, dimples: n.cheek === 'none' ? undefined : n };
  });
  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow mb-1.5">Age</p>
        <div className="flex flex-wrap gap-1.5">
          {AGE_STAGES.map((s) => (
            <button key={s} onClick={() => applyStage(s, age?.amount ?? 1)} aria-pressed={age?.stage === s} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', age?.stage === s ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
              {AGE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {age && <Slide label="Amount" value={age.amount} min={0} onDone={(v) => applyStage(age.stage, v)} />}
      {grey != null && (look.hair?.grey ?? 0) < grey && look.pick.hair != null && (
        <button onClick={() => onChange((l) => ({ ...l, hair: { ...l.hair, grey } }))} className="rounded-xl bg-ink/[0.06] px-3 py-1.5 text-xs font-bold text-ink-soft active:scale-95">
          Add grey hair
        </button>
      )}
      <button onClick={() => setSmile(!smile)} aria-pressed={smile} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', smile ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
        Smile to preview
      </button>
      <section className="rounded-2xl bg-ink/[0.03] p-2">
        <button onClick={() => setLinesOpen((o) => !o)} aria-expanded={linesOpen} className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-sm font-extrabold">
          <ChevronDown className={cn('h-4 w-4 transition-transform', !linesOpen && '-rotate-90')} /> Lines
        </button>
        {linesOpen && <div className="space-y-3 pt-1">{LINE_KEYS.map((k) => <Slide key={k} label={LINE_LABEL[k]} value={lines[k]} min={0} onDone={(v) => setLines(k, v)} />)}</div>}
      </section>
      <div className="space-y-3">
        <p className="eyebrow">Dimples</p>
        <div className="flex flex-wrap gap-1.5">
          {(['none', 'left', 'right', 'both'] as DimpleCheek[]).map((c) => (
            <button key={c} onClick={() => setDimples({ cheek: c })} aria-pressed={dimples.cheek === c} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', dimples.cheek === c ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
              {{ none: 'None', left: 'Left', right: 'Right', both: 'Both' }[c]}
            </button>
          ))}
        </div>
        {dimples.cheek !== 'none' && (
          <>
            <Slide label="Size" value={dimples.size} min={0} onDone={(v) => setDimples({ size: v })} />
            <Slide label="Depth" value={dimples.depth} min={0} onDone={(v) => setDimples({ depth: v })} />
            <Slide label="Height" value={dimples.height} min={-1} onDone={(v) => setDimples({ height: v })} />
          </>
        )}
        <button onClick={() => setTapDimple(!tapDimple)} aria-pressed={tapDimple} className={cn('flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold', tapDimple ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
          <Hand className="h-4 w-4" /> {tapDimple ? 'Tap a cheek to place' : 'Tap to place'}
        </button>
      </div>
    </div>
  );
}

/** a slider that commits once when released (one undo step per drag) */
function Slide({ label, value, min, onDone }: { label: string; value: number; min: number; onDone: (v: number) => void }) {
  const [v, setV] = useState<number | null>(null);
  const shown = v ?? value;
  const done = () => { if (v != null && v !== value) onDone(v); setV(null); };
  return (
    <label className="block rounded-2xl bg-ink/[0.04] px-4 py-3">
      <span className="eyebrow mb-2 flex justify-between">
        {label}
        <span className="tabular-nums normal-case tracking-normal text-ink-soft">{Math.round(shown * 100)}</span>
      </span>
      <input type="range" min={min} max={1} step={0.05} value={shown} onChange={(e) => setV(Number(e.target.value))} onPointerUp={done} onKeyUp={done} onBlur={done} className="h-8 w-full" />
    </label>
  );
}
