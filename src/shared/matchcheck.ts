/**
 * "การตรวจสอบ": whether a set could be matched, only for capture profiles whose
 * "ใช้การตรวจสอบ" switch is on (e.g. NODATA). Separate from "สถานะงาน" (workstatus.ts).
 */
export const MATCH_CHECKS = ['matched', 'unmatched'] as const;
export type MatchCheck = (typeof MATCH_CHECKS)[number];

export const MATCH_CHECK_LABELS: Record<MatchCheck, string> = {
  matched: 'จับคู่ได้',
  unmatched: 'จับคู่ไม่ได้',
};

export function isMatchCheck(v: unknown): v is MatchCheck {
  return typeof v === 'string' && (MATCH_CHECKS as readonly string[]).includes(v);
}

/** Text for a cell / export: the Thai label, or '' when not set. */
export function matchCheckText(v: string | null | undefined): string {
  return isMatchCheck(v) ? MATCH_CHECK_LABELS[v] : '';
}
