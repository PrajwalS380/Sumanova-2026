import { useState } from 'react';
import { Copy, Hand, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SKIN, SKIN2, SKIN_DEPTHS, UNDERTONES, nearestSkinSel, skinTone, type Undertone } from '../look/palettes';
import { MARK_KINDS, MARK_LABEL, MARK_OPTIONS, MAX_MARKS, type MarkKind, type SkinMark, type SkinSel } from '../look/skin';
import type { Look } from '../look/config';

const UNDER_LABEL: Record<Undertone, [string, string]> = {
  cool: ['Cool', 'Pink or rosy hints'],
  neutral: ['Neutral', 'A balance of pink and gold'],
  warm: ['Warm', 'Golden or peachy hints'],
  olive: ['Olive', 'A soft green-grey cast'],
};

/**
 * Skin tone (sumanova-us-113): a 24-step depth strip for the chosen undertone, undertone chips with a
 * one-line hint, a fine nudge (hue / lightness) and the classic 100 tones. `onSkin` gets the colour
 * and the selection (null when a classic tone is picked).
 */
export function SkinTonePanel({ look, onSkin }: { look: Look; onSkin: (hex: string, sel: SkinSel | null) => void }) {
  const sel = look.skinSel ?? nearestSkinSel(look.skin);
  const [classic, setClassic] = useState(false);
  const [fine, setFine] = useState(look.skinSel?.fine ?? { h: 0, l: 0 });
  const pick = (s: SkinSel) => onSkin(skinTone(s.depth, s.under, s.fine), s);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {UNDERTONES.map((u) => (
          <button key={u} onClick={() => pick({ ...sel, under: u, fine: look.skinSel?.fine })} aria-pressed={sel.under === u} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', sel.under === u ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
            {UNDER_LABEL[u][0]}
          </button>
        ))}
      </div>
      <p className="text-xs font-semibold text-ink-mute">{UNDER_LABEL[sel.under][1]}</p>
      <div className="grid grid-cols-8 gap-2">
        {Array.from({ length: SKIN_DEPTHS }, (_, d) => SKIN2[d * 4 + UNDERTONES.indexOf(sel.under)]).map((s) => {
          const on = look.skinSel ? look.skinSel.depth === s.depth && look.skinSel.under === s.under : sel.depth === s.depth && sel.under === s.under;
          return <button key={s.depth} onClick={() => pick({ depth: s.depth, under: s.under, fine: look.skinSel?.fine })} aria-label={`Depth ${s.depth + 1}`} aria-pressed={on} className={cn('aspect-square rounded-full ring-2 ring-offset-2 ring-offset-noir-800 transition-transform active:scale-90', on ? 'ring-ember-amber' : 'ring-transparent')} style={{ background: s.hex }} />;
        })}
      </div>
      <div className="space-y-3 rounded-2xl bg-ink/[0.04] p-3">
        <p className="eyebrow">Fine tune</p>
        {(['h', 'l'] as const).map((k) => (
          <label key={k} className="block">
            <span className="mb-1 block text-xs font-semibold text-ink-soft">{k === 'h' ? 'Hue' : 'Lightness'}</span>
            <input type="range" min={-1} max={1} step={0.05} value={fine[k]} className="h-8 w-full"
              onChange={(e) => setFine((f) => ({ ...f, [k]: Number(e.target.value) }))}
              onPointerUp={() => pick({ depth: sel.depth, under: sel.under, fine })}
              onKeyUp={() => pick({ depth: sel.depth, under: sel.under, fine })} />
          </label>
        ))}
      </div>
      <button onClick={() => setClassic((c) => !c)} aria-pressed={classic} className={cn('rounded-xl px-3 py-1.5 text-xs font-bold', classic ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
        Classic tones
      </button>
      {classic && (
        <div className="grid grid-cols-6 gap-2.5">
          {SKIN.map((c) => (
            <button key={c} onClick={() => onSkin(c, null)} aria-label={`Colour ${c}`} aria-pressed={look.skin === c} className={cn('aspect-square rounded-full ring-2 ring-offset-2 ring-offset-noir-800', look.skin === c ? 'ring-ember-amber' : 'ring-transparent')} style={{ background: c }} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Skin details (sumanova-us-113): pick a kind and an option to add it; tap-placed kinds (moles,
 * birthmarks) go where you tap on the avatar while "Tap to place" is on. Every mark can be resized,
 * faded, mirrored or removed; every action is one undo step.
 */
export function SkinDetailsPanel({ look, onMarks, tapKind, setTapKind }: { look: Look; onMarks: (m: SkinMark[] | undefined) => void; tapKind: MarkKind | null; setTapKind: (k: MarkKind | null) => void }) {
  const [kind, setKind] = useState<MarkKind>('freckles');
  const marks = look.skinMarks ?? [];
  const set = (m: SkinMark[]) => onMarks(m.length ? m.slice(0, MAX_MARKS) : undefined);
  const tappable = kind === 'mole' || kind === 'birthmark' || kind === 'beautySpot' || kind === 'scar';
  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
        {MARK_KINDS.map((k) => (
          <button key={k} onClick={() => { setKind(k); setTapKind(null); }} aria-pressed={kind === k} className={cn('shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold', kind === k ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
            {MARK_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MARK_OPTIONS[kind].map((o) => (
          <button key={o.name} disabled={marks.length >= MAX_MARKS} onClick={() => set([...marks, { k: kind, ...o.mark }])} className="rounded-2xl bg-ink/[0.04] px-3 py-3 text-left text-xs font-bold active:scale-95 disabled:opacity-40">
            {o.name}
          </button>
        ))}
      </div>
      {tappable && (
        <button onClick={() => setTapKind(tapKind === kind ? null : kind)} aria-pressed={tapKind === kind} className={cn('flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold', tapKind === kind ? 'bg-ember-cream text-noir' : 'bg-ink/[0.05] text-ink-mute')}>
          <Hand className="h-4 w-4" /> {tapKind === kind ? 'Tap the avatar to place' : 'Tap to place'}
        </button>
      )}
      {marks.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Your skin details</p>
          {marks.map((m, i) => (
            <div key={i} className="rounded-2xl bg-ink/[0.04] p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex-1 text-xs font-bold">{MARK_LABEL[m.k]}</span>
                <button onClick={() => set([...marks, { ...m, at: m.at ? [-m.at[0], m.at[1], m.at[2]] : undefined, sym: m.at ? undefined : !m.sym }])} aria-label="Mirror" title="Mirror" className="grid h-8 w-8 place-items-center rounded-xl bg-ink/[0.06] text-ink-soft active:scale-90"><Copy className="h-4 w-4" /></button>
                <button onClick={() => set(marks.filter((_, j) => j !== i))} aria-label="Remove" title="Remove" className="grid h-8 w-8 place-items-center rounded-xl bg-ink/[0.06] text-ink-soft active:scale-90"><Trash2 className="h-4 w-4" /></button>
              </div>
              {(['size', 'amount'] as const).map((k) => (
                <label key={k} className="block">
                  <span className="text-[11px] font-semibold text-ink-mute">{k === 'size' ? 'Size' : 'Amount'}</span>
                  <input type="range" min={0} max={1} step={0.05} defaultValue={m[k]} className="h-7 w-full"
                    onPointerUp={(e) => set(marks.map((x, j) => (j === i ? { ...x, [k]: Number((e.target as HTMLInputElement).value) } : x)))}
                    onKeyUp={(e) => set(marks.map((x, j) => (j === i ? { ...x, [k]: Number((e.target as HTMLInputElement).value) } : x)))} />
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
