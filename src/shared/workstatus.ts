/**
 * "สถานะงาน" (idea J): follow-up status of a photo set, only for capture profiles whose
 * "ใช้สถานะงาน" switch is on (e.g. NODATA, OSBPL). The labels are the owner's exact words.
 */
export const WORK_STATUSES = ['pmd_review', 'return_aaa', 'return_customer'] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  pmd_review: 'อยู่ระหว่าง PMD ตรวจสอบ',
  return_aaa: 'รอตีกลับ AAA',
  return_customer: 'รอตีกลับให้ลูกค้า',
};

export const WORK_STATUS_NONE_LABEL = '— ยังไม่ระบุ —';

export function isWorkStatus(v: unknown): v is WorkStatus {
  return typeof v === 'string' && (WORK_STATUSES as readonly string[]).includes(v);
}

/** Text for a cell / export: the Thai label, or '' when not set. */
export function workStatusText(v: string | null | undefined): string {
  return isWorkStatus(v) ? WORK_STATUS_LABELS[v] : '';
}
