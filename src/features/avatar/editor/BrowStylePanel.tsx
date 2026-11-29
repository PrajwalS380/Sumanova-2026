import type { Look } from '../look/config';
import { BROW_GROOM_LABEL, BROW_GROOMS, DEFAULT_BROW_STYLE, normalizeBrowStyle, type BrowStyle } from '../look/brow';
import { Chip, Row, Slide } from './MakeupPanel';

/**
 * Brow grooming (sumanova-us-119): groom chips, the pencil / powder fill behind the hairs, and "Match hair
 * colour". Shape sliders are the category's tune sliders. Every change is one undo step.
 */
export function BrowStylePanel({ look, onChange }: { look: Look; onChange: (f: (l: Look) => Look) => void }) {
  const st: BrowStyle = look.browStyle ?? DEFAULT_BROW_STYLE;
  const set = (patch: Partial<BrowStyle>) => onChange((l) => ({ ...l, browStyle: normalizeBrowStyle({ ...(l.browStyle ?? DEFAULT_BROW_STYLE), ...patch }) }));
  const hair = look.color.hair ?? null;
  return (
    <div className="space-y-4">
      <Row label="Style">{BROW_GROOMS.map((g) => <Chip key={g} on={st.groom === g} onClick={() => set({ groom: g })}>{BROW_GROOM_LABEL[g]}</Chip>)}</Row>
      <Slide label="Fill" value={st.fill} onDone={(v) => set({ fill: v })} />
      {hair && (
        <button onClick={() => onChange((l) => ({ ...l, color: { ...l.color, brows: l.color.hair ?? l.color.brows ?? null } }))} disabled={look.color.brows === hair} className="flex items-center gap-2 rounded-2xl bg-ink/[0.05] px-3 py-2 text-xs font-bold text-ink-soft disabled:opacity-50">
          <span className="h-5 w-5 rounded-full ring-2 ring-ink/10" style={{ background: hair }} />
          {look.color.brows === hair ? 'Matches hair colour' : 'Match hair colour'}
        </button>
      )}
    </div>
  );
}
