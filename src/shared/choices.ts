/** Tick steps ("ติ๊กเลือก"): a capture step without a photo where the operator ticks options, e.g. แพลตฟอร์ม. */
export interface ChoiceConfig {
  options: string[];
  /** More than one option may be ticked. */
  multi: boolean;
}

/** What was ticked in a set. Names are copied, so later edits of the options never change old sets. */
export interface SetChoice {
  step: string;
  label: string;
  values: string[];
  /** An admin replaced the ticked "อื่น ๆ" (`was`) with the real name (`now`, also in `values`). */
  edit?: { was: string; now: string; by: string; at: number };
}

export const MAX_CHOICE_OPTIONS = 40;
export const MAX_CHOICE_LENGTH = 60;

type MaybeChoice = { choice?: ChoiceConfig };
export const isPhotoStep = (s: MaybeChoice): boolean => !s.choice;

/**
 * The first required tick step still without a tick: nothing after it can be opened (-1 = none).
 */
export function choiceGate(steps: (MaybeChoice & { id: string; required: boolean })[], slots: Record<string, { values?: string[] } | undefined>): number {
  return steps.findIndex((s) => s.choice && s.required && !slots[s.id]?.values?.length);
}

/** Trimmed, without empty or repeated names. */
export function cleanOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names = raw.filter((x): x is string => typeof x === 'string').map((x) => x.trim().replace(/\s+/g, ' ').slice(0, MAX_CHOICE_LENGTH));
  return [...new Set(names.filter(Boolean))];
}

/** The catch-all option ("อื่น ๆ", "อื่นๆ (ระบุ)", "Other"): the dashboard may replace it with the real name. */
export const isOtherOption = (name: string): boolean => /อื่น|^others?\b/i.test(name.normalize('NFC').trim());

/** The value of a choice the dashboard may edit: a ticked "อื่น ๆ", or the name it was replaced with. */
export function editableValue(c: SetChoice): string | null {
  return c.edit?.now ?? c.values.find(isOtherOption) ?? null;
}

/**
 * Replace a ticked "อื่น ๆ" with the typed name; empty (or the same "อื่น ๆ") puts it back.
 * null = nothing to edit here, or the name is already ticked in this set.
 */
export function renameOther(c: SetChoice, typed: string, by: string, at: number): SetChoice | null {
  const current = editableValue(c);
  if (current === null) return null;
  const was = c.edit?.was ?? current;
  const name = cleanOptions([typed])[0] ?? was;
  if (name !== current && c.values.includes(name)) return null;
  const { edit: _old, ...base } = c;
  const values = c.values.map((v) => (v === current ? name : v));
  return name === was ? { ...base, values } : { ...base, values, edit: { was, now: name, by, at } };
}

/** Keep only options that exist, in the configured order; one at most when `multi` is off. */
export function pickValues(cfg: ChoiceConfig, raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const picked = cfg.options.filter((o) => raw.includes(o));
  return cfg.multi ? picked : picked.slice(0, 1);
}

/** The ticks after tapping one option. */
export function toggleValue(cfg: ChoiceConfig, current: string[], option: string): string[] {
  if (current.includes(option)) return current.filter((v) => v !== option);
  return pickValues(cfg, cfg.multi ? [...current, option] : [option]);
}

export function parseChoices(json: string | null | undefined): SetChoice[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
