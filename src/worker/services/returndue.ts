import type { Env } from '../env';
import { getSettings } from './config';
import { sendTelegram } from './alerts';
import { badRequest } from '../util';
import { returnDue, RETURN_DUE_DAYS } from '../../shared/returndue';
import { addDays, bangkokDate, bangkokParts, bangkokToUtc } from '../../shared/time';

/**
 * One Telegram summary a morning of the sets past their return date (owner 2026-12-30: parcel
 * numbers may be in this message). Runs on the 15-minute cron; sends between 08:00 and 12:00
 * Thailand time, once per day. A failed send is tried again on the next run.
 */
const SENT_KEY = 'return_due_sent';
const FROM_HOUR = 8;
const TO_HOUR = 12;
const MAX_LINES = 50;

/** Must match the WHERE of idx_rounds_return_pending (migration 0022). */
const PENDING = `return_drop_at IS NULL AND removed_at IS NULL
  AND (work_status IS NULL OR work_status = 'pmd_review')
  AND (match_check IS NULL OR match_check <> 'matched')`;

export async function sendReturnDueSummary(
  env: Env,
  deps: { now?: number; send?: (env: Env, chatId: string, text: string) => Promise<void> } = {},
) {
  const now = deps.now ?? Date.now();
  const { hour } = bangkokParts(now);
  if (hour < FROM_HOUR || hour >= TO_HOUR) return false;
  const chatId = (await getSettings(env)).alertTelegramChatId;
  if (!chatId || (!env.TELEGRAM_BOT_KEY && !deps.send)) return false;
  const today = bangkokDate(now);
  const last = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?`).bind(SENT_KEY).first<{ value: string }>();
  if (last?.value === today) return false;

  const summary = await buildSummary(env, now);
  if (!summary) return false;
  if (summary.total) await (deps.send ?? sendTelegram)(env, chatId, summary.text);
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3`,
  )
    .bind(SENT_KEY, today, now)
    .run();
  return summary.total > 0;
}

/**
 * The same summary on demand (button on the history page), at any hour. Does not touch the
 * once-a-day mark, so the morning message still goes out. Returns how many sets are overdue (0 = nothing sent).
 */
export async function sendReturnDueNow(
  env: Env,
  deps: { now?: number; send?: (env: Env, chatId: string, text: string) => Promise<void> } = {},
) {
  const chatId = (await getSettings(env)).alertTelegramChatId;
  if (!chatId || (!env.TELEGRAM_BOT_KEY && !deps.send)) throw badRequest('ยังไม่ได้ตั้งค่า Telegram ให้ผู้ดูแลสูงสุดตั้งในหน้า Drive ก่อน');
  const summary = await buildSummary(env, deps.now ?? Date.now());
  if (!summary) throw badRequest('ยังไม่มีรูปแบบการถ่ายที่เปิด "ใช้กำหนดคืน"');
  if (summary.total) {
    try {
      await (deps.send ?? sendTelegram)(env, chatId, summary.text);
    } catch (e) {
      throw badRequest(`ส่งเข้า Telegram ไม่สำเร็จ: ${(e as Error).message}`);
    }
  }
  return summary.total;
}

/** Overdue sets of every profile with "ใช้กำหนดคืน" on; null = no such profile. */
async function buildSummary(env: Env, now: number): Promise<{ total: number; text: string } | null> {
  const today = bangkokDate(now);
  const { results: profiles } = await env.DB.prepare(
    `SELECT id, name FROM workflows WHERE return_due_enabled = 1 AND archived_at IS NULL ORDER BY sort, created_at`,
  ).all<{ id: string; name: string }>();
  if (!profiles.length) return null;

  // Started before this instant = the due day is before today.
  const before = bangkokToUtc(addDays(today, -RETURN_DUE_DAYS), '00:00:00');
  let total = 0;
  const rows: { public_id: string; parcel_no: string | null; started_at: number }[] = [];
  for (const p of profiles) {
    // Sets from before profiles existed have no workflow_id: they belong to 'default'.
    const who = p.id === 'default' ? '(workflow_id = ? OR workflow_id IS NULL)' : 'workflow_id = ?';
    const where = `FROM rounds WHERE ${who} AND started_at < ? AND ${PENDING}`;
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n ${where}`).bind(p.id, before).first<{ n: number }>();
    if (!n?.n) continue;
    total += n.n;
    const { results } = await env.DB.prepare(`SELECT public_id, parcel_no, started_at ${where} ORDER BY started_at LIMIT ${MAX_LINES}`)
      .bind(p.id, before)
      .all<(typeof rows)[number]>();
    rows.push(...results);
  }

  const lines = rows
    .sort((a, b) => a.started_at - b.started_at)
    .slice(0, MAX_LINES)
    .map((r) => {
      const due = returnDue({ startedAt: r.started_at }, now);
      return `${r.parcel_no || r.public_id} · เกิน ${'days' in due ? due.days : 0} วัน`;
    });
  if (total > lines.length) lines.push(`อีก ${total - lines.length} ชิ้น`);
  const names = profiles.map((p) => p.name).join('/');
  return { total, text: [`⚠️ ${names} ครบกำหนด ให้ลงจุดรับคืน ${total} ชิ้น`, ...lines, '— Vehicle Photos'].join('\n') };
}
