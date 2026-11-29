import type { EyeP } from './face';

/**
 * Eyelids and under-eyes (sumanova-us-120). `look.eyeLid` is optional — undefined = 'auto' (the lid type follows
 * the eye variant's fold / deep values) and a flat under-eye (today).
 */
export const LID_TYPES = ['auto', 'double', 'hooded', 'monolid', 'deepset', 'epicanthic'] as const;
export const UNDER_EYES = ['auto', 'flat', 'soft', 'puffy', 'bags'] as const;
export type LidType = (typeof LID_TYPES)[number];
export type UnderEye = (typeof UNDER_EYES)[number];
export type ResolvedLid = Exclude<LidType, 'auto'>;
export interface EyeLid { type: LidType; underEye: UnderEye }

export const LID_LABEL: Record<LidType | UnderEye, string> = {
  auto: 'Auto', double: 'Double', hooded: 'Hooded', monolid: 'Monolid', deepset: 'Deep-set', epicanthic: 'Epicanthic',
  flat: 'Flat', soft: 'Soft', puffy: 'Puffy', bags: 'Bags',
};

export function normalizeEyeLid(raw: unknown): EyeLid | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const type = LID_TYPES.includes(r.type as LidType) ? (r.type as LidType) : 'auto';
  const underEye = UNDER_EYES.includes(r.underEye as UnderEye) ? (r.underEye as UnderEye) : 'auto';
  return type === 'auto' && underEye === 'auto' ? undefined : { type, underEye };
}

/** 'auto' → the eye variant's own fold: 0 monolid, 1 double, 2 hooded; a deep-set variant reads as deep-set */
export function resolveLid(p: Pick<EyeP, 'fold' | 'crease' | 'deep'>, lid?: EyeLid): ResolvedLid {
  if (lid && lid.type !== 'auto') return lid.type;
  const fold = p.fold ?? (p.crease > 0 ? 1 : 0);
  if ((p.deep ?? 0) > 0 && fold !== 0) return 'deepset';
  return fold === 0 ? 'monolid' : fold === 2 ? 'hooded' : 'double';
}

/** under-eye kind code for the head sculpt (0 flat … 3 bags); 'auto' = flat (today) */
export const underEyeCode = (u: UnderEye | undefined) => (u === 'soft' ? 1 : u === 'puffy' ? 2 : u === 'bags' ? 3 : 0);
