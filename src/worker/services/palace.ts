import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppBindings, Env } from '../env';
import {
  DEFAULT_REST,
  MAX_SCREENS,
  PALACE_CODE_LENGTH,
  type PalaceBacklog,
  type PalaceGauge,
  type PalaceLight,
  type PalaceRest,
  type PalaceScreen,
} from '../../shared/palace';
import { isParcelOnly } from '../../shared/types';
import { bangkokDate, DAY_MS } from '../../shared/time';
import { COOKIE, checkLock, isSecure, recordFail } from '../auth/session';
import { hmacSign } from '../crypto';
import { ApiError, badRequest, conflict, forbidden, notFound } from '../util';
import { loadAlertStates, utcDay, type AlertState } from './alerts';
import { getSettings } from './config';
import { todayNumbers } from './today';
import { palaceWeather } from './weather';

/**
 * "วังจิ๋ว ออฟฟิศ" (docs/ideas/office-animation.md): totals for the 3D palace, and the view-only
 * codes for other screens. Reads only; writes nothing but its own `settings` keys. Totals only:
 * nothing here may return a name, a plate, a parcel number or an id of a set.
 */

/** Someone is "online" if their session was seen in this window (pings every 5.5 min, written every 5). */
export const ONLINE_WINDOW_MS = 11 * 60_000;
export const BACKLOG_DAYS = 30;
const BACKLOG_CACHE_MS = 10 * 60_000;

function gauge(s: AlertState | undefined): PalaceGauge | null {
  const { used, limit } = s?.value ?? {};
  return s && limit > 0 ? { pct: Math.floor((used / limit) * 100), level: s.level } : null;
}

/**
 * People online: distinct users, not devices. Every write of last_seen_at also sets
 * expires_at = last_seen_at + the cookie's lifetime, so the expiry index finds the recent
 * sessions without reading all of them.
 */
async function onlineCount(env: Env, now: number): Promise<number> {
  const since = now - ONLINE_WINDOW_MS;
  const r = await env.DB.prepare(
    `SELECT COUNT(DISTINCT user_id) AS n FROM (
       SELECT user_id, last_seen_at, revoked_at FROM sessions WHERE expires_at > ?2
       UNION ALL
       SELECT user_id, last_seen_at, revoked_at FROM sessions WHERE expires_at > ?3 AND expires_at <= ?4 AND kind = 'admin'
     ) WHERE last_seen_at > ?1 AND revoked_at IS NULL`,
  )
    .bind(since, since + COOKIE.field.ttlMs, since + COOKIE.admin.ttlMs, now + COOKIE.admin.ttlMs)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

/** Cheap part: about one row per set taken today, plus a few small lookups. */
export async function palaceLight(env: Env, now = Date.now()): Promise<PalaceLight> {
  const settings = await getSettings(env);
  const [today, states, online, weather, exported] = await Promise.all([
    todayNumbers(env, settings, now),
    loadAlertStates(env),
    onlineCount(env, now),
    palaceWeather(env, now).catch(() => null),
    env.DB.prepare(`SELECT COALESCE(SUM(exports), 0) AS n FROM export_usage WHERE day = ?`).bind(bangkokDate(now)).first<{ n: number }>(),
  ]);
  const connected = !!(env.CF_ANALYTICS_KEY && env.CF_ACCOUNT_ID);
  // The D1 quota restarts at 00:00 UTC: yesterday's number says nothing about today.
  const d1 = (key: 'd1_read' | 'd1_write') => {
    const s = states.get(key);
    return connected && s?.value.day === utcDay(now) ? s : undefined;
  };
  const drive = states.get('drive');
  const live = [d1('d1_read'), d1('d1_write'), drive, states.get('ocr_down')];
  const { summary } = today;
  return {
    at: now,
    date: summary.date,
    total: summary.total,
    complete: summary.complete,
    missing: summary.missing,
    ocrWaiting: summary.ocrWaiting,
    ocrOnline: summary.ocrOnline,
    ocrComputers: summary.ocrComputers,
    lastSetAt: today.lastSetAt,
    drive: gauge(drive),
    d1: { connected, read: gauge(d1('d1_read')), write: gauge(d1('d1_write')) },
    alerts: live.flatMap((s) => (s && s.level >= 90 ? [s.key] : [])),
    online,
    exports: exported?.n ?? 0,
    weather,
  };
}

const putSetting = (env: Env, key: string, value: unknown, now: number, by: string | null = null) =>
  env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  )
    .bind(key, JSON.stringify(value), now, by)
    .run();

async function readSetting<T>(env: Env, key: string): Promise<T | null> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?`).bind(key).first<{ value: string }>();
  try {
    return row ? (JSON.parse(row.value) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Follow-up work of the last 30 days, without hidden or removed sets. Reads every set of those
 * days, so one answer is kept 10 minutes in `settings` and shared by all screens.
 */
export async function palaceBacklog(env: Env, now = Date.now(), maxAgeMs = BACKLOG_CACHE_MS): Promise<PalaceBacklog> {
  const kept = await readSetting<PalaceBacklog>(env, 'palace_backlog');
  if (kept && kept.at <= now && now - kept.at < maxAgeMs) return kept;

  const { results: profiles } = await env.DB.prepare(
    `SELECT w.id, w.work_status_enabled AS work, w.match_check_enabled AS match,
       (SELECT v.steps FROM workflow_versions v WHERE v.workflow_id = w.id ORDER BY v.id DESC LIMIT 1) AS steps
     FROM workflows w`,
  ).all<{ id: string; work: number; match: number; steps: string | null }>();
  const ids = (f: (p: (typeof profiles)[number]) => boolean) => JSON.stringify(profiles.filter(f).map((p) => p.id));
  const parcelOnly = (steps: string | null) => {
    try {
      return isParcelOnly(JSON.parse(steps ?? '[]'));
    } catch {
      return false;
    }
  };
  // Like the history page: a status counts only while its profile uses it, and a profile that
  // only photographs parcel labels has no plate to fill in.
  const r = await env.DB.prepare(
    `SELECT TOTAL(work AND work_status = 'pmd_review') AS pmd, TOTAL(work AND work_status = 'return_aaa') AS aaa,
       TOTAL(work AND work_status = 'return_customer') AS customer, TOTAL(work AND work_status IS NULL) AS none,
       TOTAL(chk AND match_check = 'matched') AS matched, TOTAL(chk AND match_check = 'unmatched') AS unmatched,
       TOTAL(plate AND COALESCE(plate_text, '') = '') AS noPlate
     FROM (
       SELECT work_status, match_check, plate_text,
         instr(?2, '"' || COALESCE(workflow_id, 'default') || '"') > 0 AS work,
         instr(?3, '"' || COALESCE(workflow_id, 'default') || '"') > 0 AS chk,
         instr(?4, '"' || COALESCE(workflow_id, 'default') || '"') = 0 AS plate
       FROM rounds INDEXED BY idx_rounds_visible
       WHERE status = 'finalized' AND removed_at IS NULL AND hidden_at IS NULL AND started_at >= ?1
     )`,
  )
    .bind(now - BACKLOG_DAYS * DAY_MS, ids((p) => !!p.work), ids((p) => !!p.match), ids((p) => parcelOnly(p.steps)))
    .first<Omit<PalaceBacklog, 'at' | 'days'>>();
  const out: PalaceBacklog = { at: now, days: BACKLOG_DAYS, ...r! };
  await putSetting(env, 'palace_backlog', out, now);
  return out;
}

// ---------- other screens ----------
/** Stored in `settings` 'palace_screens' as { id: record }. The code itself is never stored. */
interface StoredScreen {
  name: string;
  hash: string;
  on: boolean;
  createdAt: number;
  lastUsedAt: number | null;
}
const SCREENS_KEY = 'palace_screens';
const REST_KEY = 'palace_rest';
export const PALACE_COOKIE = 'vp_palace';
const LAST_USED_EVERY_MS = 3600_000;
const COOKIE_MAX_AGE_S = 365 * 24 * 3600;
const MAX_FAILS = 5;

const loadScreens = async (env: Env) => (await readSetting<Record<string, StoredScreen>>(env, SCREENS_KEY)) ?? {};
const codeHash = (key: string, code: string) => hmacSign(key, `palace-code:${code}`);
/** Bound to the stored hash: a cookie works only for the screen (and code) it was made for. */
const cookieSig = (key: string, id: string, s: StoredScreen) => hmacSign(key, `palace-screen:${id}:${s.hash}`);
/** Screens are changed one by one inside the JSON, so two changes at once cannot undo each other. */
const pathOf = (id: string) => {
  if (!/^[a-f0-9]{12}$/.test(id)) throw notFound('ไม่พบจอนี้');
  return `$."${id}"`;
};

export async function listScreens(env: Env): Promise<PalaceScreen[]> {
  return Object.entries(await loadScreens(env))
    .map(([id, { name, on, createdAt, lastUsedAt }]) => ({ id, name, on, createdAt, lastUsedAt }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function createScreen(env: Env, name: string, by: string, now = Date.now()) {
  if (!env.TOKEN_ENC_KEY) throw conflict('no_key', 'สร้างรหัสไม่ได้ เพราะเซิร์ฟเวอร์ยังไม่ได้ตั้ง TOKEN_ENC_KEY (ใช้เก็บรหัสให้ปลอดภัย)');
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const code = randomDigits(PALACE_CODE_LENGTH);
  const screen: StoredScreen = { name, hash: await codeHash(env.TOKEN_ENC_KEY, code), on: true, createdAt: now, lastUsedAt: null };
  await env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, '{}', ?)`).bind(SCREENS_KEY, now).run();
  const r = await env.DB.prepare(
    `UPDATE settings SET value = json_set(value, ?2, json(?3)), updated_at = ?4, updated_by = ?5
     WHERE key = ?1 AND (SELECT COUNT(*) FROM json_each(settings.value)) < ?6`,
  )
    .bind(SCREENS_KEY, pathOf(id), JSON.stringify(screen), now, by, MAX_SCREENS)
    .run();
  if (!r.meta.changes) throw conflict('too_many', `ครบ ${MAX_SCREENS} จอแล้ว ลบจอที่ไม่ใช้ก่อน`);
  return { id, code };
}

export async function setScreenOn(env: Env, id: string, on: boolean, by: string, now = Date.now()) {
  const path = pathOf(id);
  const r = await env.DB.prepare(
    `UPDATE settings SET value = json_set(value, ?2 || '.on', json(?3)), updated_at = ?4, updated_by = ?5
     WHERE key = ?1 AND json_type(value, ?2) IS NOT NULL`,
  )
    .bind(SCREENS_KEY, path, on ? 'true' : 'false', now, by)
    .run();
  if (!r.meta.changes) throw notFound('ไม่พบจอนี้');
}

export async function deleteScreen(env: Env, id: string, by: string, now = Date.now()) {
  const r = await env.DB.prepare(
    `UPDATE settings SET value = json_remove(value, ?2), updated_at = ?3, updated_by = ?4 WHERE key = ?1 AND json_type(value, ?2) IS NOT NULL`,
  )
    .bind(SCREENS_KEY, pathOf(id), now, by)
    .run();
  if (!r.meta.changes) throw notFound('ไม่พบจอนี้');
}

export async function getRest(env: Env): Promise<PalaceRest> {
  return { ...DEFAULT_REST, ...(await readSetting<PalaceRest>(env, REST_KEY)) };
}

export async function saveRest(env: Env, input: Partial<PalaceRest>, by: string, now = Date.now()): Promise<PalaceRest> {
  const time = (v: unknown) => {
    if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw badRequest('เวลาพักจอต้องเป็นแบบ 20:00');
    return v;
  };
  const rest = { on: input.on === true, from: time(input.from), to: time(input.to) };
  if (rest.from === rest.to) throw badRequest('เวลาเริ่มพักกับเวลาเปิดจอต้องไม่เท่ากัน');
  await putSetting(env, REST_KEY, rest, now, by);
  return rest;
}

/** Even digits: values that would make some digits more likely are drawn again. */
function randomDigits(n: number): string {
  let out = '';
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 250 && out.length < n) out += b % 10;
  return out;
}

function giveCookie(c: Context<AppBindings>, value: string) {
  setCookie(c, PALACE_COOKIE, value, { path: '/api/palace', httpOnly: true, secure: isSecure(c), sameSite: 'Strict', maxAge: COOKIE_MAX_AGE_S });
}

export async function loginScreen(c: Context<AppBindings>, code: unknown, ip: string, now = Date.now()): Promise<{ name: string }> {
  const env = c.env;
  const keys = [`palace:${ip}`];
  await checkLock(env, keys, now);
  const hash = env.TOKEN_ENC_KEY && typeof code === 'string' ? await codeHash(env.TOKEN_ENC_KEY, code) : null;
  const hit = hash ? Object.entries(await loadScreens(env)).find(([, s]) => s.hash === hash) : undefined;
  if (!hit) {
    await recordFail(env, keys, now);
    const fails = (await env.DB.prepare(`SELECT fails FROM login_attempts WHERE key = ?`).bind(keys[0]).first<{ fails: number }>())?.fails ?? 1;
    if (fails >= MAX_FAILS) throw new ApiError(429, 'locked', `ใส่ผิด ${MAX_FAILS} ครั้ง ลองใหม่ได้ในอีก 15 นาที`);
    throw new ApiError(401, 'invalid_code', `รหัสไม่ถูกต้อง เหลืออีก ${MAX_FAILS - fails} ครั้ง`);
  }
  const [id, s] = hit;
  if (!s.on) throw forbidden('รหัสนี้ถูกปิดแล้ว ติดต่อผู้ดูแล');
  await env.DB.prepare(`DELETE FROM login_attempts WHERE key = ?`).bind(keys[0]).run();
  await touch(env, id, now);
  giveCookie(c, `${id}.${await cookieSig(env.TOKEN_ENC_KEY!, id, s)}`);
  return { name: s.name };
}

const touch = (env: Env, id: string, now: number) =>
  env.DB.prepare(`UPDATE settings SET value = json_set(value, ?2 || '.lastUsedAt', ?3) WHERE key = ?1 AND json_type(value, ?2) IS NOT NULL`)
    .bind(SCREENS_KEY, pathOf(id), now)
    .run();

/** The screen behind this request. Checked against the stored list every time, so off/deleted works at once. */
export async function requireScreen(c: Context<AppBindings>, now = Date.now()): Promise<{ name: string }> {
  const env = c.env;
  const refused = new ApiError(401, 'unauthenticated', 'กรุณาใส่รหัสของจอนี้');
  const value = getCookie(c, PALACE_COOKIE) ?? '';
  const [id, sig] = value.split('.');
  if (!env.TOKEN_ENC_KEY || !id || !sig) throw refused;
  const screens = await loadScreens(env);
  const s = Object.hasOwn(screens, id) ? screens[id] : undefined;
  if (!s?.on || sig !== (await cookieSig(env.TOKEN_ENC_KEY, id, s))) throw refused;
  if (now - (s.lastUsedAt ?? 0) >= LAST_USED_EVERY_MS) {
    await touch(env, id, now);
    giveCookie(c, value); // keeps a screen that is used from being asked again
  }
  return { name: s.name };
}

