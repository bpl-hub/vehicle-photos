import type { AuthUser, Env } from '../env';
import { bangkokDate } from '../../shared/time';
import {
  DEFAULT_EXPORT_CONFIG,
  EXPORT_FORMATS,
  EXPORT_LIMITS,
  EXPORT_ROLES,
  QUOTA_ROLES,
  allowedFormats,
  effectivePerDay,
  type ExportConfig,
  type ExportFormat,
  type ExportStatus,
} from '../../shared/exports';
import { ApiError, badRequest, forbidden } from '../util';

export async function getExportConfig(env: Env): Promise<ExportConfig> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'export'`).first<{ value: string }>();
  const stored = row ? (JSON.parse(row.value) as Partial<ExportConfig>) : {};
  const d = DEFAULT_EXPORT_CONFIG;
  return {
    formats: {
      admin: { ...d.formats.admin, ...stored.formats?.admin },
      reviewer: { ...d.formats.reviewer, ...stored.formats?.reviewer },
      operator: { ...d.formats.operator, ...stored.formats?.operator },
    },
    perDay: { ...d.perDay, ...stored.perDay },
    maxSets: { ...d.maxSets, ...stored.maxSets },
    systemThumbsPerDay: stored.systemThumbsPerDay ?? d.systemThumbsPerDay,
  };
}

function intIn(v: unknown, [lo, hi]: readonly [number, number], what: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw badRequest(`${what} ต้องเป็นจำนวนเต็ม ${lo}–${hi}`);
  return n;
}

export function validateExportConfig(input: any): ExportConfig {
  if (!input || typeof input !== 'object') throw badRequest('ข้อมูลไม่ถูกต้อง');
  const out: ExportConfig = structuredClone(DEFAULT_EXPORT_CONFIG);
  // A role missing from the request (a page from before operators were listed) keeps its default.
  for (const r of EXPORT_ROLES) if (input.formats?.[r]) for (const f of EXPORT_FORMATS) out.formats[r][f] = Boolean(input.formats?.[r]?.[f]);
  for (const r of QUOTA_ROLES) out.perDay[r] = intIn(input.perDay?.[r] ?? (r === 'operator' ? out.perDay[r] : undefined), EXPORT_LIMITS.perDay, 'ครั้งต่อวัน');
  for (const f of EXPORT_FORMATS) out.maxSets[f] = intIn(input.maxSets?.[f], EXPORT_LIMITS.maxSets, 'จำนวนชุดต่อครั้ง');
  out.systemThumbsPerDay = intIn(input.systemThumbsPerDay, EXPORT_LIMITS.systemThumbsPerDay, 'รูปย่อทั้งระบบต่อวัน');
  return out;
}

export async function saveExportConfig(env: Env, cfg: ExportConfig, actorId: string, now: number) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('export', ?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  )
    .bind(JSON.stringify(cfg), now, actorId)
    .run();
}

async function personalQuota(env: Env, userId: string): Promise<number | null> {
  const r = await env.DB.prepare(`SELECT export_quota FROM users WHERE id = ?`).bind(userId).first<{ export_quota: number | null }>();
  return r?.export_quota ?? null;
}

async function usage(env: Env, day: string, userId: string) {
  const r = await env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN user_id = ?2 THEN exports END), 0) AS mine, COALESCE(SUM(thumbs), 0) AS thumbs
     FROM export_usage WHERE day = ?1`,
  )
    .bind(day, userId)
    .first<{ mine: number; thumbs: number }>();
  return { mine: r?.mine ?? 0, thumbs: r?.thumbs ?? 0 };
}

export async function exportStatus(env: Env, user: AuthUser, now = Date.now()): Promise<ExportStatus> {
  const cfg = await getExportConfig(env);
  const perDay = effectivePerDay(cfg, user.role, await personalQuota(env, user.id));
  const u = await usage(env, bangkokDate(now), user.id);
  return {
    formats: perDay > 0 ? allowedFormats(cfg, user.role) : [],
    maxSets: cfg.maxSets,
    perDay,
    usedToday: u.mine,
    remainingToday: Math.max(0, perDay - u.mine),
    systemThumbsUsed: u.thumbs,
    systemThumbsLimit: cfg.systemThumbsPerDay,
  };
}

/**
 * Check rights and limits, then reserve one export and `thumbs` thumbnails for today
 * (one D1 write). Throws a Thai message when anything is over the limit.
 */
export async function reserveExport(env: Env, user: AuthUser, format: ExportFormat, setCount: number, thumbs: number, now = Date.now()) {
  if (!EXPORT_FORMATS.includes(format)) throw badRequest('ไม่รู้จักรูปแบบไฟล์นี้');
  const cfg = await getExportConfig(env);
  if (!allowedFormats(cfg, user.role).includes(format)) throw forbidden('บทบาทของคุณส่งออกไฟล์แบบนี้ไม่ได้');
  if (setCount > cfg.maxSets[format]) throw badRequest(`ส่งออกแบบนี้ได้สูงสุด ${cfg.maxSets[format]} ชุดต่อครั้ง`);
  const perDay = effectivePerDay(cfg, user.role, await personalQuota(env, user.id));
  if (perDay <= 0) throw forbidden('บัญชีนี้ถูกปิดการส่งออก');
  const day = bangkokDate(now);
  const u = await usage(env, day, user.id);
  if (u.mine >= perDay) throw new ApiError(429, 'export_quota', `วันนี้ส่งออกครบ ${perDay} ครั้งแล้ว ลองใหม่พรุ่งนี้`);
  const counted = format === 'csv' ? 0 : thumbs;
  if (counted > 0 && u.thumbs + counted > cfg.systemThumbsPerDay) {
    const left = Math.max(0, cfg.systemThumbsPerDay - u.thumbs);
    throw new ApiError(
      429,
      'export_system_quota',
      `วันนี้ทั้งระบบเหลือรูปย่อ ${left.toLocaleString()} รูป แต่ครั้งนี้ต้องใช้ ${counted.toLocaleString()} รูป · เลือกน้อยลง หรือใช้ CSV (ไม่นับรูป)`,
    );
  }
  await env.DB.prepare(
    `INSERT INTO export_usage (day, user_id, exports, thumbs) VALUES (?1, ?2, 1, ?3)
     ON CONFLICT(day, user_id) DO UPDATE SET exports = exports + 1, thumbs = thumbs + ?3`,
  )
    .bind(day, user.id, counted)
    .run();
  return { day, thumbs: counted, remainingToday: perDay - u.mine - 1 };
}
