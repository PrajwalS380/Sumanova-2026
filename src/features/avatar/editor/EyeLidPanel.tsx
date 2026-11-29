import type { Look } from '../look/config';
import { LID_LABEL, LID_TYPES, UNDER_EYES, normalizeEyeLid, type EyeLid } from '../look/lid';
import { Chip, Row } from './MakeupPanel';

/**
 * Lid type + under-eyes (sumanova-us-120), in the Eyes category. 'Auto' follows the chosen eye shape; every eye
 * shape is shown with neutral names. Each change is one undo step.
 */
export function EyeLidPanel({ look, onChange }: { look: Look; onChange: (f: (l: Look) => Look) => void }) {
  const cur: EyeLid = look.eyeLid ?? { type: 'auto', underEye: 'auto' };
  const set = (patch: Partial<EyeLid>) => onChange((l) => ({ ...l, eyeLid: normalizeEyeLid({ ...(l.eyeLid ?? { type: 'auto', underEye: 'auto' }), ...patch }) }));
  return (
    <div className="space-y-4">
      <Row label="Lid type">{LID_TYPES.map((t) => <Chip key={t} on={cur.type === t} onClick={() => set({ type: t })}>{LID_LABEL[t]}</Chip>)}</Row>
      <Row label="Under-eyes">{UNDER_EYES.map((u) => <Chip key={u} on={cur.underEye === u} onClick={() => set({ underEye: u })}>{LID_LABEL[u]}</Chip>)}</Row>
    </div>
  );
}
