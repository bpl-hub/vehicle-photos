import type { AuthUser, Env } from '../env';
import type { AppSettings, SetListResponse, SetRow } from '../../shared/types';
import { addDays, bangkokDate } from '../../shared/time';
import { isParcelNo, normalizeBarCode, normalizeParcelNo, normalizePlate, reverseText } from '../../shared/plate';
import { can } from '../auth/permissions';
import type { WorkStatus } from '../../shared/workstatus';
import type { MatchCheck } from '../../shared/matchcheck';
import { parseChoices } from '../../shared/choices';
import { badRequest, forbidden } from '../util';
import type { DriveClient } from '../drive/types';

export const PAGE_SIZES = [20, 50, 100] as const;

export interface HistoryQuery {
  fromMs?: number;
  toMs?: number;
  q?: string;
  status?: 'finalized' | 'open' | 'abandoned' | 'all';
  visibility?: 'normal' | 'hidden' | 'removed' | 'all';
  pageSize?: number;
  cursor?: string | null;
  direction?: 'next' | 'prev' | 'first' | 'last';
  sort?: 'newest' | 'oldest';
  /** Only sets of this capture profile. */
  workflowId?: string;
  /** Only sets of any of these capture profiles (OR). Combined with workflowId if both are given. */
  workflowIds?: string[];
  /** Only sets taken by this user. */
  operatorId?: string;
  /** 'missing' = no plate yet ("ไม่ระบุ"); 'unsure' = automatic reading below 80 %. */
  plate?: 'missing' | 'unsure' | 'nobar' | 'parcelcheck';
  /** "สถานะงาน": one status code, or 'none' = not set yet (only profiles with the switch on). */
  workStatus?: WorkStatus | 'none';
  /** "การตรวจสอบ": one code, or 'none' = not set yet (only profiles with the switch on). */
  matchCheck?: MatchCheck | 'none';
  /** Sets where this option was ticked in a tick step (e.g. a แพลตฟอร์ม). */
  choice?: string;
}

/**
 * Whether images may be fetched for a set. By default only sets from the current
 * Bangkok operational day are "recent"; everything older is metadata-only and opened in
 * Drive. Administrators can widen the window, or choose 'cache' mode to also show
 * images that are still present in the R2 cache.
 */
export function isRecent(opDate: string, settings: AppSettings, now: number): boolean {
  const today = bangkokDate(now);
  const oldestRecent = addDays(today, -(Math.max(1, settings.recentImageDays) - 1));
  return opDate >= oldestRecent;
}

interface Cursor {
  s: number;
  id: string;
}
const encodeCursor = (c: Cursor) => btoa(JSON.stringify(c)).replace(/=+$/, '');
function decodeCursor(s: string): Cursor {
  try {
    const c = JSON.parse(atob(s));
    if (typeof c.s !== 'number' || typeof c.id !== 'string') throw new Error();
    return c;
  } catch {
    throw badRequest('Invalid page cursor.');
  }
}

/** The search text is a whole parcel number (not a part of one): search every date. */
export function exactParcelSearch(text: string | null | undefined): string | null {
  const t = (text ?? '').trim();
  if (!t || t.length > 40) return null;
  const n = normalizeParcelNo(t);
  return isParcelNo(n) ? n : null;
}

export function buildWhere(user: AuthUser, q: HistoryQuery): { sql: string; binds: unknown[] } {
  const where: string[] = [];
  const binds: unknown[] = [];
  // A complete parcel number ("TH01179ERBF…") finds its set on ANY date: one exact index lookup.
  const fullParcel = exactParcelSearch(q.q);
  if (!fullParcel && (q.fromMs != null || q.toMs != null)) {
    if (q.fromMs == null || q.toMs == null) throw badRequest('Both ends of the interval are required.');
    if (!Number.isFinite(q.fromMs) || !Number.isFinite(q.toMs)) throw badRequest('Invalid interval.');
    if (q.toMs < q.fromMs) throw badRequest('The end of the interval is before its start.');
    // Inclusive on both ends; the client sends toMs as the last millisecond of the end second.
    where.push('r.started_at >= ? AND r.started_at <= ?');
    binds.push(q.fromMs, q.toMs);
  }
  const status = q.status ?? 'finalized';
  if (status !== 'all') {
    where.push('r.status = ?');
    binds.push(status);
  }
  const vis = q.visibility ?? 'normal';
  if (vis === 'normal') where.push('r.removed_at IS NULL AND r.hidden_at IS NULL');
  else if (vis === 'hidden') {
    if (!can(user, 'sets.viewHidden')) throw forbidden();
    where.push('r.removed_at IS NULL AND r.hidden_at IS NOT NULL');
  } else if (vis === 'removed') {
    if (!can(user, 'sets.viewRemoved')) throw forbidden();
    where.push('r.removed_at IS NOT NULL');
  } else {
    // 'all' lists hidden sets too.
    if (!can(user, 'sets.viewRemoved') || !can(user, 'sets.viewHidden')) throw forbidden();
  }
  const wfIds = [...new Set([...(q.workflowIds ?? []), ...(q.workflowId ? [q.workflowId] : [])])];
  if (wfIds.length === 1) {
    where.push('r.workflow_id = ?');
    binds.push(wfIds[0]);
  } else if (wfIds.length > 1) {
    where.push(`r.workflow_id IN (${wfIds.map(() => '?').join(', ')})`);
    binds.push(...wfIds);
  }
  if (q.plate === 'missing') where.push(`(r.plate_text IS NULL OR r.plate_text = '')`);
  else if (q.plate === 'unsure') where.push(`r.plate_source = 'ocr' AND COALESCE(r.plate_confidence, 0) < 0.8`);
  else if (q.plate === 'nobar') where.push(`r.bar_code IS NULL`);
  else if (q.plate === 'parcelcheck') where.push(`r.parcel_check IN ('single', 'conflict', 'missing')`);
  // Only profiles with the "ใช้สถานะงาน" switch on (a switched-off profile keeps its values hidden).
  if (q.workStatus) {
    where.push(q.workStatus === 'none' ? 'r.work_status IS NULL' : 'r.work_status = ?');
    if (q.workStatus !== 'none') binds.push(q.workStatus);
    where.push('r.workflow_id IN (SELECT id FROM workflows WHERE work_status_enabled = 1)');
  }
  if (q.matchCheck) {
    where.push(q.matchCheck === 'none' ? 'r.match_check IS NULL' : 'r.match_check = ?');
    if (q.matchCheck !== 'none') binds.push(q.matchCheck);
    where.push('r.workflow_id IN (SELECT id FROM workflows WHERE match_check_enabled = 1)');
  }
  if (q.choice) {
    where.push(`EXISTS (SELECT 1 FROM json_each(r.choices) jc, json_each(jc.value, '$.values') jv WHERE jv.value = ?)`);
    binds.push(q.choice);
  }
  if (q.operatorId) {
    where.push('r.operator_id = ?');
    binds.push(q.operatorId);
  }
  const text = (q.q ?? '').trim();
  if (fullParcel) {
    where.push('r.parcel_no = ?');
    binds.push(fullParcel);
  } else if (text) {
    if (text.length > 60) throw badRequest('Search text is too long.');
    const ors: string[] = [];
    const idMatch = /^(?:pf-?)?0*(\d{1,9})$/i.exec(text);
    if (idMatch) {
      ors.push('r.seq = ?');
      binds.push(Number(idMatch[1]));
    }
    const norm = normalizePlate(text);
    if (norm) {
      // Prefix range scans use the plate indexes (LIKE '%x%' could not).
      ors.push('(r.plate_norm >= ? AND r.plate_norm < ?)', '(r.plate_digits >= ? AND r.plate_digits < ?)');
      binds.push(norm, norm + '￿', norm, norm + '￿');
    }
    // Bar number ("SAM1VFKD36"): starts-with or ends-with ("VFKD36"), both on indexes.
    const bar = normalizeBarCode(text);
    if (bar.length >= 3) {
      ors.push('(r.bar_code >= ? AND r.bar_code < ?)', '(r.bar_code_rev >= ? AND r.bar_code_rev < ?)');
      const rev = reverseText(bar);
      binds.push(bar, bar + '\uffff', rev, rev + '\uffff');
    }
    // Parcel number ("TH47014ZZ3K93C"): starts-with or ends-with, both on indexes.
    const parcel = normalizeParcelNo(text);
    if (parcel.length >= 4) {
      ors.push('(r.parcel_no >= ? AND r.parcel_no < ?)', '(r.parcel_no_rev >= ? AND r.parcel_no_rev < ?)');
      const rev = reverseText(parcel);
      binds.push(parcel, parcel + '\uffff', rev, rev + '\uffff');
    }
    ors.push(
      `r.operator_id IN (SELECT id FROM users WHERE username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\')`,
    );
    const like = text.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    binds.push(like, like);
    where.push(`(${ors.join(' OR ')})`);
  }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', binds };
}

export async function listSets(
  env: Env,
  user: AuthUser,
  q: HistoryQuery,
  settings: AppSettings,
  drive: Pick<DriveClient, 'folderUrl'>,
  now = Date.now(),
): Promise<SetListResponse> {
  const pageSize = q.pageSize ?? 20;
  if (!(PAGE_SIZES as readonly number[]).includes(pageSize)) throw badRequest('pageSize must be 20, 50 or 100.');
  const { sql: whereSql, binds } = buildWhere(user, q);
  const newestFirst = (q.sort ?? 'newest') === 'newest';

  // Keyset pagination on (started_at, id): constant cost per page regardless of depth,
  // so deep pages never scan the skipped rows.
  let dir = q.direction ?? 'first';
  let cursorSql = '';
  const cursorBinds: unknown[] = [];
  if ((dir === 'next' || dir === 'prev') && q.cursor) {
    const c = decodeCursor(q.cursor);
    const forward = dir === 'next';
    const op = forward === newestFirst ? '<' : '>';
    cursorSql = `${whereSql ? ' AND' : 'WHERE'} (r.started_at, r.id) ${op} (?, ?)`;
    cursorBinds.push(c.s, c.id);
  } else if (dir === 'next' || dir === 'prev') {
    dir = 'first';
  }
  // Reverse the scan order when walking backwards or jumping to the last page.
  const reverse = dir === 'prev' || dir === 'last';
  const desc = newestFirst !== reverse;
  const order = desc ? 'DESC' : 'ASC';

  // A whole parcel number: make SQLite use the parcel index (it would otherwise walk the
  // started_at index for the ORDER BY and read every set).
  const from = exactParcelSearch(q.q) ? 'rounds r INDEXED BY idx_rounds_parcel_no' : 'rounds r';
  const rowsSql = `SELECT r.*, u.display_name AS operator_name, ws.display_name AS work_status_by_name, mc.display_name AS match_check_by_name, rd.display_name AS return_drop_by_name
    FROM ${from} JOIN users u ON u.id = r.operator_id LEFT JOIN users ws ON ws.id = r.work_status_by LEFT JOIN users mc ON mc.id = r.match_check_by LEFT JOIN users rd ON rd.id = r.return_drop_by
    ${whereSql}${cursorSql} ORDER BY r.started_at ${order}, r.id ${order} LIMIT ?`;
  const countSql = `SELECT COUNT(*) AS n FROM ${from} ${whereSql}`;

  const [rowsRes, countRes] = await env.DB.batch([
    env.DB.prepare(rowsSql).bind(...binds, ...cursorBinds, pageSize + 1),
    env.DB.prepare(countSql).bind(...binds),
  ]);
  let rows = rowsRes.results as any[];
  const total = (countRes.results[0] as any).n as number;
  const hasMore = rows.length > pageSize;
  rows = rows.slice(0, pageSize);
  if (reverse) rows.reverse();

  let hasNext: boolean, hasPrev: boolean;
  if (dir === 'first') {
    hasPrev = false;
    hasNext = hasMore;
  } else if (dir === 'last') {
    hasNext = false;
    hasPrev = hasMore;
  } else if (dir === 'next') {
    hasPrev = true;
    hasNext = hasMore;
  } else {
    hasNext = true;
    hasPrev = hasMore;
  }
  const first = rows[0];
  const last = rows[rows.length - 1];
  return {
    rows: rows.map((r) => toSetRow(r, settings, drive, now)),
    total,
    pageSize,
    nextCursor: hasNext && last ? encodeCursor({ s: last.started_at, id: last.id }) : null,
    prevCursor: hasPrev && first ? encodeCursor({ s: first.started_at, id: first.id }) : null,
    parcelExact: exactParcelSearch(q.q),
  };
}

export function toSetRow(r: any, settings: AppSettings, drive: Pick<DriveClient, 'folderUrl'>, now: number): SetRow {
  return {
    id: r.id,
    publicId: r.public_id,
    startedAt: r.started_at,
    opDate: r.op_date,
    plate: r.plate_text ?? null,
    plateDisplay: r.plate_text || r.unknown_label,
    plateSource: r.plate_source,
    operator: { id: r.operator_id, name: r.operator_name ?? '' },
    activeCount: r.active_count,
    requiredCount: r.required_count,
    uploadedCount: r.uploaded_count,
    status: r.status,
    folderStatus: r.folder_status,
    driveUrl: r.drive_folder_id ? drive.folderUrl(r.drive_folder_id) : null,
    hidden: !!r.hidden_at,
    removed: !!r.removed_at,
    driveTrashed: !!r.drive_trashed_at,
    workflowId: r.workflow_id ?? 'default',
    plateConfidence: r.plate_source === 'ocr' ? (r.plate_confidence ?? null) : null,
    barCode: r.bar_code ?? null,
    barCodeSource: r.bar_code_source ?? 'none',
    parcelNo: r.parcel_no ?? null,
    parcelNoSource: r.parcel_no_source ?? 'none',
    parcelCheck: r.parcel_check ?? null,
    parcelReads: parseReads(r.parcel_reads),
    workStatus: r.work_status ?? null,
    workStatusAt: r.work_status_at ?? null,
    workStatusByName: r.work_status_by_name ?? null,
    matchCheck: r.match_check ?? null,
    matchCheckAt: r.match_check_at ?? null,
    matchCheckByName: r.match_check_by_name ?? null,
    returnDropAt: r.return_drop_at ?? null,
    returnDropByName: r.return_drop_by_name ?? null,
    choices: parseChoices(r.choices),
    imagesAllowed: !r.drive_trashed_at && (isRecent(r.op_date, settings, now) || settings.imageDisplayMode === 'cache'),
  };
}

function parseReads(json: string | null | undefined) {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}
