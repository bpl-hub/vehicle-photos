import type { Env } from '../env';
import type { AppSettings } from '../../shared/types';
import { getSettings } from './config';
import { getDrive } from '../drive';
import { onlineWindowMs } from './ocr';
import { connectedAgents } from '../ocrhub';

/**
 * Warnings before something on the free plan runs out or stops (ideas 6, 7, 9):
 *  - d1_read / d1_write: D1 rows read (5,000,000/day) and written (100,000/day) for the whole
 *    Cloudflare account, from the Cloudflare analytics API (needs a read-only analytics key and
 *    the account id as Worker settings; without them this check says so and is skipped).
 *  - drive: Google Drive storage used vs the account limit (15 GB free, shared with Gmail/Photos).
 *  - ocr_down: every Local OCR computer offline for 30 minutes while the OCR mode needs one.
 * Levels 50 / 70 / 90 / 100 %. Shown on the dashboard (rides on the existing presence ping:
 * no extra requests) and, when configured, sent to a Telegram chat. Checked by the 15-minute cron.
 * D1 cost: reads ~10 rows per run; writes only when a level changes or a reminder is sent.
 */
export type AlertKey = 'd1_read' | 'd1_write' | 'drive' | 'ocr_down';
export const ALERT_KEYS: AlertKey[] = ['d1_read', 'd1_write', 'drive', 'ocr_down'];
export const ALERT_LEVELS = [50, 70, 90, 100] as const;

export const D1_FREE_READS = 5_000_000;
export const D1_FREE_WRITES = 100_000;
/** Remind every 30 minutes at 90 % and above until someone presses "รับทราบ" (acknowledge). */
const REPEAT_URGENT_MS = 30 * 60_000;
/** Drive changes slowly: at 90 %+ remind once a day. */
const REPEAT_SLOW_MS = 24 * 3600_000;
/** Ask Google for the Drive size at most once an hour. */
const DRIVE_CHECK_MS = 3600_000;
/** All OCR computers must be offline this long before warning (a restart is not an alert). */
export const OCR_DOWN_AFTER_MS = 30 * 60_000;

export interface AlertState {
  key: AlertKey;
  /** 0 = fine, else the highest level reached (50/70/90/100). ocr_down uses 100 when down. */
  level: number;
  /** Numbers behind the level, e.g. { used, limit, day } or { since, pending }. */
  value: Record<string, any>;
  notifiedAt: number | null;
  ackedAt: number | null;
  updatedAt: number;
}

/** What the dashboard shows. */
export interface ActiveAlert {
  key: AlertKey;
  level: number;
  text: string;
  since: number;
  acked: boolean;
}

export function levelFor(pct: number): number {
  let level = 0;
  for (const l of ALERT_LEVELS) if (pct >= l) level = l;
  return level;
}

/** D1 / Workers free quotas reset at 00:00 UTC (07:00 in Thailand). */
export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const gb = (b: number) => (b / 1024 ** 3).toFixed(1);

export function alertText(s: Pick<AlertState, 'key' | 'level' | 'value'>): string {
  const v = s.value ?? {};
  const pct = v.limit ? Math.floor((v.used / v.limit) * 100) : 0;
  const icon = s.level >= 100 ? '⛔' : s.level >= 90 ? '🔴' : s.level >= 70 ? '🟠' : '🟡';
  switch (s.key) {
    case 'd1_read':
    case 'd1_write': {
      const what = s.key === 'd1_read' ? 'D1 แถวอ่าน' : 'D1 แถวเขียน';
      const tail = s.level >= 100 ? ' · ระบบบันทึก/ดูข้อมูลจะหยุดจนรีเซ็ต 07:00 น.' : ' · รีเซ็ต 07:00 น.';
      return `${icon} โควตา ${what} วันนี้ ${fmt(v.used)} / ${fmt(v.limit)} (${pct}%)${tail}`;
    }
    case 'drive': {
      const days = v.daysLeft != null && v.daysLeft < 1000 ? ` · ที่ความเร็วนี้เต็มในอีก ~${Math.max(0, Math.round(v.daysLeft))} วัน` : '';
      const tail = s.level >= 100 ? ' · เต็มแล้ว อัปโหลดรูปใหม่ไม่ได้ ใช้ "ล้างพื้นที่ Drive" หรือซื้อพื้นที่เพิ่ม' : '';
      return `${icon} Google Drive ใช้ไป ${gb(v.used)} / ${gb(v.limit)} GB (${pct}%)${days}${tail}`;
    }
    case 'ocr_down': {
      const mins = Math.round((Date.now() - (v.since ?? Date.now())) / 60_000);
      const wait = v.pending ? ` · มี ${fmt(v.pending)} รูปรออ่าน` : '';
      return `⛔ คอม Local OCR ออฟไลน์หมดทุกเครื่อง (${mins >= 60 ? `${Math.floor(mins / 60)} ชม. ${mins % 60} นาที` : `${mins} นาที`})${wait} · เปิดโปรแกรม Local OCR บนคอมออฟฟิศ`;
    }
  }
}

// ---------- storage ----------
export async function loadAlertStates(env: Env): Promise<Map<AlertKey, AlertState>> {
  const { results } = await env.DB.prepare(`SELECT key, level, value, notified_at, acked_at, updated_at FROM alert_state`).all<any>();
  const m = new Map<AlertKey, AlertState>();
  for (const r of results) {
    let value = {};
    try {
      value = JSON.parse(r.value ?? '{}') ?? {};
    } catch {
      /* keep {} */
    }
    m.set(r.key, { key: r.key, level: r.level, value, notifiedAt: r.notified_at, ackedAt: r.acked_at, updatedAt: r.updated_at });
  }
  return m;
}

function saveStmt(env: Env, s: AlertState) {
  return env.DB.prepare(
    `INSERT INTO alert_state (key, level, value, notified_at, acked_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(key) DO UPDATE SET level = ?2, value = ?3, notified_at = ?4, acked_at = ?5, updated_at = ?6`,
  ).bind(s.key, s.level, JSON.stringify(s.value), s.notifiedAt, s.ackedAt, s.updatedAt);
}

/** Alerts to show on the dashboard (one small read: the table has at most 4 rows). */
export async function activeAlerts(env: Env): Promise<ActiveAlert[]> {
  const states = await loadAlertStates(env);
  return [...states.values()]
    .filter((s) => s.level > 0)
    .map((s) => ({ key: s.key, level: s.level, text: alertText(s), since: s.value.since ?? s.updatedAt, acked: !!s.ackedAt }));
}

export async function acknowledgeAlert(env: Env, key: AlertKey, now = Date.now()) {
  await env.DB.prepare(`UPDATE alert_state SET acked_at = ? WHERE key = ? AND level > 0`).bind(now, key).run();
}

// ---------- measurements ----------
export type D1Usage = { reads: number; writes: number };

/**
 * D1 rows read/written today (UTC day) for the whole account. Needs CF_ANALYTICS_KEY (a
 * Cloudflare API key with only "Account Analytics: Read") and CF_ACCOUNT_ID.
 */
export async function fetchD1Usage(env: Env, now = Date.now(), fetcher: typeof fetch = fetch): Promise<D1Usage | null> {
  if (!env.CF_ANALYTICS_KEY || !env.CF_ACCOUNT_ID) return null;
  const day = utcDay(now);
  const query = `query($a: string!, $d: Date!) { viewer { accounts(filter: { accountTag: $a }) {
    d1AnalyticsAdaptiveGroups(limit: 100, filter: { date_geq: $d, date_leq: $d }) { sum { rowsRead rowsWritten } } } } }`;
  const res = await fetcher('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_ANALYTICS_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { a: env.CF_ACCOUNT_ID, d: day } }),
  });
  if (!res.ok) throw new Error(`Cloudflare analytics ${res.status}`);
  const body = (await res.json()) as any;
  if (body.errors?.length) throw new Error(`Cloudflare analytics: ${String(body.errors[0]?.message ?? 'error').slice(0, 120)}`);
  const groups: any[] = body.data?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups ?? [];
  return groups.reduce((t, g) => ({ reads: t.reads + Number(g.sum?.rowsRead ?? 0), writes: t.writes + Number(g.sum?.rowsWritten ?? 0) }), { reads: 0, writes: 0 });
}

/** Local OCR is needed by these modes; with Vision-only or no OCR an offline computer is not a problem. */
export function ocrModeNeedsLocal(p: AppSettings['ocrProvider']) {
  return p === 'local' || p === 'local_then_vision' || p === 'vision_then_local';
}

// ---------- the check (15-minute cron) ----------
export interface CheckDeps {
  now?: number;
  fetcher?: typeof fetch;
  /** Telegram sender (tests replace it). */
  send?: (env: Env, chatId: string, text: string) => Promise<void>;
}

/**
 * Decide the new level of one alert and whether to send a message now.
 * Sends when the level goes UP (or a new quota day starts at a raised level), when an urgent
 * one (90 %+) is still not acknowledged after the repeat time, and once when it clears.
 */
export function nextState(prev: AlertState | undefined, key: AlertKey, level: number, value: Record<string, any>, now: number, newPeriod = false) {
  const before = newPeriod ? 0 : (prev?.level ?? 0);
  const slow = key === 'drive';
  let notify: 'raise' | 'repeat' | 'clear' | null = null;
  if (level > before) notify = 'raise';
  else if (level >= 90 && level === before && !prev?.ackedAt && prev?.notifiedAt != null && now - prev.notifiedAt >= (slow ? REPEAT_SLOW_MS : REPEAT_URGENT_MS)) notify = 'repeat';
  else if (level === 0 && (prev?.level ?? 0) > 0 && !newPeriod) notify = 'clear';
  const raised = notify === 'raise';
  const state: AlertState = {
    key,
    level,
    value,
    notifiedAt: notify ? now : level > 0 ? (prev?.notifiedAt ?? null) : null,
    // A higher level needs a new "รับทราบ"; the same level keeps it.
    ackedAt: level === 0 || raised ? null : (prev?.ackedAt ?? null),
    updatedAt: now,
  };
  return { state, notify };
}

export async function checkAlerts(env: Env, deps: CheckDeps = {}) {
  const now = deps.now ?? Date.now();
  const settings = await getSettings(env);
  const states = await loadAlertStates(env);
  const out: { key: AlertKey; state: AlertState; notify: string | null }[] = [];
  const consider = (key: AlertKey, level: number, value: Record<string, any>, newPeriod = false) => {
    const prev = states.get(key);
    const r = nextState(prev, key, level, value, now, newPeriod);
    // Nothing changed and nothing to send: no D1 write.
    const same = prev && prev.level === r.state.level && !r.notify && JSON.stringify(prev.value) === JSON.stringify(value);
    if (!same || !prev) out.push({ key, ...r });
  };

  // 6. D1 reads / writes today.
  try {
    const u = await fetchD1Usage(env, now, deps.fetcher);
    if (u) {
      const day = utcDay(now);
      for (const [key, used, limit] of [
        ['d1_read', u.reads, D1_FREE_READS],
        ['d1_write', u.writes, D1_FREE_WRITES],
      ] as const) {
        const prev = states.get(key);
        consider(key, levelFor((used / limit) * 100), { used, limit, day }, prev?.value.day != null && prev.value.day !== day);
      }
    }
  } catch (e) {
    console.warn('D1 usage check failed', (e as Error).message);
  }

  // 7. Google Drive storage (hourly).
  const driveState = states.get('drive');
  if (!driveState || now - driveState.updatedAt >= DRIVE_CHECK_MS - 60_000) {
    try {
      const q = await getDrive(env, env.PUBLIC_BASE_URL ?? '').storageQuota();
      if (q.limit && q.limit > 0) {
        // Speed: bytes per day since the last sample kept (at least 6 h apart, so it is not noise).
        const prevV = driveState?.value ?? {};
        let rate = prevV.rate ?? null;
        let sampleAt = prevV.sampleAt ?? now;
        let sampleUsed = prevV.sampleUsed ?? q.usage;
        if (now - sampleAt >= 6 * 3600_000) {
          const r = ((q.usage - sampleUsed) / (now - sampleAt)) * 86400_000;
          rate = r > 0 ? r : 0;
          sampleAt = now;
          sampleUsed = q.usage;
        }
        const daysLeft = rate ? (q.limit - q.usage) / rate : null;
        // A fast fill also warns early: under 7 days left counts as at least 70 %.
        let level = levelFor((q.usage / q.limit) * 100);
        if (daysLeft != null && daysLeft < 7 && level < 70) level = 70;
        consider('drive', level, { used: q.usage, limit: q.limit, rate, daysLeft, sampleAt, sampleUsed });
      }
    } catch (e) {
      console.warn('Drive storage check failed', (e as Error).message);
    }
  }

  // 9. All Local OCR computers offline.
  if (ocrModeNeedsLocal(settings.ocrProvider)) {
    const agents = await env.DB.prepare(
      `SELECT COUNT(*) AS n, SUM(CASE WHEN last_seen_at > ? THEN 1 ELSE 0 END) AS online, MAX(last_seen_at) AS last FROM ocr_agents WHERE disabled = 0`,
    )
      .bind(now - onlineWindowMs(settings))
      .first<{ n: number; online: number | null; last: number | null }>();
    let online = agents?.online ?? 0;
    if (!online && agents?.n) online = (await connectedAgents(env)).length;
    const prev = states.get('ocr_down');
    if (agents?.n && !online) {
      const since = prev?.value.since ?? agents.last ?? now;
      const pending = await env.DB.prepare(`SELECT COUNT(*) AS n FROM jobs WHERE kind = 'ocr' AND status IN ('local', 'local_running', 'pending')`).first<{ n: number }>();
      consider('ocr_down', now - since >= OCR_DOWN_AFTER_MS ? 100 : 0, { since, pending: pending?.n ?? 0 });
    } else if (prev && (prev.level > 0 || prev.value.since)) {
      consider('ocr_down', 0, {});
    }
  } else if ((states.get('ocr_down')?.level ?? 0) > 0) {
    consider('ocr_down', 0, {});
  }

  if (out.length) await env.DB.batch(out.map((o) => saveStmt(env, o.state)));

  // Messages: Telegram when set up (never with plates, names or other personal data; the
  // separate return-date summary, returndue.ts, does carry parcel numbers).
  const toSend = out.filter((o) => o.notify);
  const chatId = settings.alertTelegramChatId;
  const send = deps.send ?? sendTelegram;
  if (toSend.length && chatId && (env.TELEGRAM_BOT_KEY || deps.send)) {
    for (const o of toSend) {
      const text = o.notify === 'clear' ? clearText(o.key) : alertText(o.state);
      try {
        await send(env, chatId, `${text}\n— Vehicle Photos`);
      } catch (e) {
        console.warn('Telegram send failed', (e as Error).message);
      }
    }
  }
  return out;
}

function clearText(key: AlertKey) {
  return {
    d1_read: '✅ D1 แถวอ่าน กลับมาปกติแล้ว',
    d1_write: '✅ D1 แถวเขียน กลับมาปกติแล้ว',
    drive: '✅ พื้นที่ Google Drive กลับมาปกติแล้ว',
    ocr_down: '✅ คอม Local OCR กลับมาออนไลน์แล้ว',
  }[key];
}

/** One-way message to a Telegram chat (no webhook, no commands). The bot key never leaves the Worker. */
export async function sendTelegram(env: Env, chatId: string, text: string) {
  if (!env.TELEGRAM_BOT_KEY) throw new Error('Telegram bot is not set up.');
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_KEY}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
}

/** Setup status for the dashboard (no keys, only whether they are present). */
export function alertSetup(env: Env, settings: AppSettings) {
  return {
    cloudflare: !!(env.CF_ANALYTICS_KEY && env.CF_ACCOUNT_ID),
    telegram: !!env.TELEGRAM_BOT_KEY,
    chatId: settings.alertTelegramChatId,
  };
}
