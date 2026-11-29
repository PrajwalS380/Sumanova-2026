import { useState } from 'react';
import { Hand, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Look } from '../look/config';
import { BLUSH, SHADOW } from '../look/palettes';
import { BINDI_SHAPES, BLUSH_STYLES, FINISHES, GLITTER_AREAS, LINER_STYLES, MAKEUP_LABEL, MAKEUP_PRESETS, PAINT_DESIGNS, SHADOW_STYLES, type Makeup } from '../look/makeup';

const LINER_COLS = ['#1a1110', '#3a2620', '#5a3a2a', '#1f3f8a', '#4a2a6e', '#2f5d3a', '#7a1424', '#d9a441'];
const BINDI_COLS = ['#b3121f', '#7a0f1c', '#c2185b', '#1a1110', '#d9a441', '#1f5fd1', '#2f8a4f', '#f4efe6'];
const GEM_COLS = ['#e8f4ff', '#f4e7c6', '#ff7aa8', '#7ad3ff', '#b78cff', '#9ff0c0', '#ffd23f', '#ff5c5c'];
const PAINT_COLS = ['#ff8a1f', '#ffffff', '#138a36', '#1f5fd1', '#d11f2f', '#ffd23f', '#ff3d8b', '#2ec4b6', '#7a3fd1', '#111111'];
type Tab = 'looks' | 'face' | 'eyes' | 'bindi' | 'gems' | 'paint';
const TABS: [Tab, string][] = [['looks', 'Looks'], ['face', 'Face'], ['eyes', 'Eyes'], ['bindi', 'Bindi & sindoor'], ['gems', 'Gems'], ['paint', 'Face paint']];

/**
 * Makeup studio (sumanova-us-115). Every change is one undo step (sliders commit on release); a look
 * replaces only the makeup fields; nothing is applied by default. Makeup is for everyone.
 */
export function MakeupPanel({ look, onChange, tapGem, setTapGem }: { look: Look; onChange: (f: (l: Look) => Look) => void; tapGem: boolean; setTapGem: (v: boolean) => void }) {
  const [tab, setTab] = useState<Tab>('looks');
  const m: Makeup = look.makeup ?? {};
  const set = (patch: Partial<Makeup>) => onChange((l) => {
    const n: Makeup = { ...(l.makeup ?? {}), ...patch };
    for (const k of Object.keys(n) as (keyof Makeup)[]) if (n[k] === undefined) delete n[k];
    return { ...l, makeup: Object.keys(n).length ? n : undefined };
  });
  const es = m.eyeshadow ?? { style: 'lid' as const, amount: 0, shimmer: 0 };
  const ln = m.liner ?? { style: 'none' as const, thick: 0.5 };
  const kj = m.kajal ?? { upper: 0, lower: 0, smudge: 0, color: '#141010' };
  const bd = m.bindi ?? { shape: 'none' as const, color: '#b3121f', size: 0.5, y: 0 };
  const gl = m.glitter ?? { area: 'none' as const, amount: 0.6, color: '#fff3d6' };
  const pt = m.paint ?? { design: 'none' as const, c1: '#ff8a1f', c2: '#ffffff', c3: '#138a36', amount: 0.85 };
  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
        {TABS.map(([t, label]) => <Chip key={t} on={tab === t} onClick={() => { setTab(t); setTapGem(false); }}>{label}</Chip>)}
      </div>

      {tab === 'looks' && (
        <div className="grid grid-cols-2 gap-2">
          {MAKEUP_PRESETS.map((p) => (
            <button key={p.id} onClick={() => onChange((l) => ({ ...l, makeup: p.makeup ? structuredClone(p.makeup) : undefined }))} className="rounded-2xl bg-ink/[0.04] px-3 py-3 text-left text-xs font-bold active:scale-95">
              {p.name}
            </button>
          ))}
        </div>
      )}

      {tab === 'face' && (
        <>
          <Row label="Finish">{FINISHES.map((f) => <Chip key={f} on={(m.finish ?? 'natural') === f} onClick={() => set({ finish: f === 'natural' ? undefined : f })}>{MAKEUP_LABEL[f]}</Chip>)}</Row>
          <Slide label="Contour" value={m.contour ?? 0} onDone={(v) => set({ contour: v || undefined })} />
          <Slide label="Highlight" value={m.highlight ?? 0} onDone={(v) => set({ highlight: v || undefined })} />
          <Slide label="Shimmer" value={m.shimmer ?? 0} onDone={(v) => set({ shimmer: v || undefined })} />
          <Row label="Blush">{BLUSH_STYLES.map((b) => <Chip key={b} on={m.blush?.style === b} onClick={() => set({ blush: m.blush?.style === b ? undefined : { style: b, amount: m.blush?.amount ?? 0.45 } })}>{MAKEUP_LABEL[b]}</Chip>)}</Row>
          {m.blush && <Slide label="Amount" value={m.blush.amount} onDone={(v) => set({ blush: v ? { ...m.blush!, amount: v } : undefined })} />}
          <Swatches label="Blush colour" palette={BLUSH.slice(0, 12)} value={look.color.blush ?? null} onPick={(c) => onChange((l) => ({ ...l, color: { ...l.color, blush: c } }))} />
        </>
      )}

      {tab === 'eyes' && (
        <>
          <Row label="Eyeshadow">{SHADOW_STYLES.map((s) => <Chip key={s} on={m.eyeshadow?.style === s} onClick={() => set({ eyeshadow: m.eyeshadow?.style === s ? undefined : { ...es, style: s, amount: es.amount || 0.7 } })}>{MAKEUP_LABEL[s]}</Chip>)}</Row>
          {m.eyeshadow && (
            <>
              <Slide label="Amount" value={es.amount} onDone={(v) => set({ eyeshadow: v ? { ...es, amount: v } : undefined })} />
              <Slide label="Shimmer" value={es.shimmer} onDone={(v) => set({ eyeshadow: { ...es, shimmer: v } })} />
              <Swatches label="Colour" palette={SHADOW} value={es.c1 ?? look.color.shadow ?? null} onPick={(c) => set({ eyeshadow: { ...es, c1: c ?? undefined } })} />
              {(es.style === 'cutcrease' || es.style === 'halo') && <Swatches label="Second colour" palette={SHADOW} value={es.c2 ?? null} onPick={(c) => set({ eyeshadow: { ...es, c2: c ?? undefined } })} />}
            </>
          )}
          <Row label="Eyeliner">{LINER_STYLES.map((s) => <Chip key={s} on={(m.liner?.style ?? 'none') === s} onClick={() => set({ liner: s === 'none' ? undefined : { ...ln, style: s } })}>{MAKEUP_LABEL[s]}</Chip>)}</Row>
          {m.liner && (
            <>
              <Slide label="Thickness" value={ln.thick} onDone={(v) => set({ liner: { ...ln, thick: v } })} />
              <Swatches label="Liner colour" palette={LINER_COLS} value={ln.color ?? look.color.liner ?? null} onPick={(c) => set({ liner: { ...ln, color: c ?? undefined } })} />
            </>
          )}
          <p className="eyebrow">Kajal</p>
          <Slide label="Upper" value={kj.upper} onDone={(v) => set({ kajal: v || kj.lower ? { ...kj, upper: v } : undefined })} />
          <Slide label="Lower" value={kj.lower} onDone={(v) => set({ kajal: v || kj.upper ? { ...kj, lower: v } : undefined })} />
          {m.kajal && <Slide label="Smudge" value={kj.smudge} onDone={(v) => set({ kajal: { ...kj, smudge: v } })} />}
          <Row label="Glitter">{GLITTER_AREAS.map((g) => <Chip key={g} on={(m.glitter?.area ?? 'none') === g} onClick={() => set({ glitter: g === 'none' ? undefined : { ...gl, area: g } })}>{MAKEUP_LABEL[g]}</Chip>)}</Row>
          {m.glitter && <Slide label="Amount" value={gl.amount} onDone={(v) => set({ glitter: v ? { ...gl, amount: v } : undefined })} />}
        </>
      )}

      {tab === 'bindi' && (
        <>
          <Row label="Bindi">{BINDI_SHAPES.map((b) => <Chip key={b} on={(m.bindi?.shape ?? 'none') === b} onClick={() => set({ bindi: b === 'none' ? undefined : { ...bd, shape: b } })}>{MAKEUP_LABEL[b]}</Chip>)}</Row>
          {m.bindi && (
            <>
              <Slide label="Size" value={bd.size} onDone={(v) => set({ bindi: { ...bd, size: v } })} />
              <Slide label="Height" value={bd.y} min={-1} onDone={(v) => set({ bindi: { ...bd, y: v } })} />
              <Swatches label="Colour" palette={BINDI_COLS} value={bd.color} onPick={(c) => set({ bindi: { ...bd, color: c ?? '#b3121f' } })} />
            </>
          )}
          <Slide label="Sindoor" value={m.sindoor ?? 0} onDone={(v) => set({ sindoor: v || undefined })} />
        </>
      )}

      {tab === 'gems' && (
        <>
          <button onClick={() => setTapGem(!tapGem)} aria-pressed={tapGem} className={cn('flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold', tapGem ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
            <Hand className="h-4 w-4" /> {tapGem ? 'Tap the face to add a gem' : 'Tap to place'}
          </button>
          {(m.gems ?? []).map((g, i) => (
            <div key={i} className="flex items-center gap-2 rounded-2xl bg-ink/[0.04] p-2">
              <div className="flex flex-1 gap-1.5">
                {GEM_COLS.map((c) => <button key={c} aria-label={c} onClick={() => set({ gems: m.gems!.map((x, j) => (j === i ? { ...x, color: c } : x)) })} className={cn('h-6 w-6 rounded-full ring-2', g.color === c ? 'ring-ember-amber' : 'ring-ink/10')} style={{ background: c }} />)}
              </div>
              <button aria-label="Remove" onClick={() => set({ gems: m.gems!.length > 1 ? m.gems!.filter((_, j) => j !== i) : undefined })} className="grid h-8 w-8 place-items-center rounded-xl bg-ink/[0.06]"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </>
      )}

      {tab === 'paint' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(['none', ...PAINT_DESIGNS] as const).map((d) => (
              <button key={d} onClick={() => set({ paint: d === 'none' ? undefined : { ...pt, design: d } })} aria-pressed={(m.paint?.design ?? 'none') === d} className={cn('rounded-2xl px-3 py-3 text-left text-xs font-bold active:scale-95', (m.paint?.design ?? 'none') === d ? 'bg-ember-cream text-noir' : 'bg-ink/[0.04]')}>
                {MAKEUP_LABEL[d]}
              </button>
            ))}
          </div>
          {m.paint && (
            <>
              <Slide label="Amount" value={pt.amount} onDone={(v) => set({ paint: v ? { ...pt, amount: v } : undefined })} />
              {(['c1', 'c2', 'c3'] as const).map((k, i) => <Swatches key={k} label={`Colour ${i + 1}`} palette={PAINT_COLS} value={pt[k]} onPick={(c) => set({ paint: { ...pt, [k]: c ?? pt[k] } })} />)}
            </>
          )}
        </>
      )}
    </div>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={on} className={cn('shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold', on ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>{children}</button>;
}
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><p className="eyebrow mb-1.5">{label}</p><div className="flex flex-wrap gap-1.5">{children}</div></div>;
}
export function Swatches({ label, palette, value, onPick }: { label: string; palette: string[]; value: string | null; onPick: (c: string | null) => void }) {
  return (
    <div>
      {label && <p className="eyebrow mb-1.5">{label}</p>}
      <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
        {palette.map((c) => <button key={c} aria-label={c} onClick={() => onPick(c)} className={cn('h-8 w-8 shrink-0 rounded-2xl ring-2', value === c ? 'ring-ember-amber' : 'ring-ink/10')} style={{ background: c }} />)}
      </div>
    </div>
  );
}
export function Slide({ label, value, onDone, min = 0 }: { label: string; value: number; onDone: (v: number) => void; min?: number }) {
  const [v, setV] = useState<number | null>(null);
  const shown = v ?? value;
  const done = () => { if (v != null && v !== value) onDone(v); setV(null); };
  return (
    <label className="block rounded-2xl bg-ink/[0.04] px-4 py-3">
      <span className="eyebrow mb-2 flex justify-between">{label}<span className="tabular-nums normal-case tracking-normal text-ink-soft">{Math.round(shown * 100)}</span></span>
      <input type="range" min={min} max={1} step={0.05} value={shown} onChange={(e) => setV(Number(e.target.value))} onPointerUp={done} onKeyUp={done} onBlur={done} className="h-8 w-full" />
    </label>
  );
}
