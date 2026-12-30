/**
 * "กำหนดคืน": a set of a profile with the "ใช้กำหนดคืน" switch on (e.g. NODATA) is due
 * 20 days after the day it started (Bangkok calendar days, the time of day does not matter).
 * Past that day it has to be put on the return point ("ลงจุดรับคืน").
 */
import { DAY_MS, addDays, bangkokDate } from './time';

export const RETURN_DUE_DAYS = 20;
/** Amber from this many days left. */
export const RETURN_SOON_DAYS = 3;

export interface ReturnDueInput {
  startedAt: number;
  workStatus?: string | null;
  matchCheck?: string | null;
  returnDropAt?: number | null;
}

export type ReturnDue =
  | { state: 'dropped' | 'stopped' }
  | { state: 'left' | 'over'; /** Days left, or days past the due day. */ days: number; dueDate: string };

export function returnDue(s: ReturnDueInput, now = Date.now()): ReturnDue {
  if (s.returnDropAt != null) return { state: 'dropped' };
  if (s.workStatus === 'return_aaa' || s.workStatus === 'return_customer' || s.matchCheck === 'matched') return { state: 'stopped' };
  const dueDate = addDays(bangkokDate(s.startedAt), RETURN_DUE_DAYS);
  const left = Math.round((Date.parse(dueDate) - Date.parse(bangkokDate(now))) / DAY_MS);
  return left < 0 ? { state: 'over', days: -left, dueDate } : { state: 'left', days: left, dueDate };
}
