import type { Env } from '../env';
import type { AppSettings, TodaySummary } from '../../shared/types';
import { addDays, bangkokDate, bangkokToUtc } from '../../shared/time';
import { onlineWindowMs } from './ocr';
import { connectedAgents } from '../ocrhub';

/**
 * Team numbers for today (Bangkok day) for the history page banner (idea H).
 * One D1 batch: today's finished sets counted on the (status, started_at) index, so it reads
 * about one row per set taken today and never the old ones; plus the small OCR computer table.
 * Team totals only: nothing per person (no ranking, no reward).
 */
export async function todaySummary(env: Env, settings: AppSettings, now = Date.now()): Promise<TodaySummary> {
  return (await todayNumbers(env, settings, now)).summary;
}

/** The same read, plus when the newest set of today was finished (palace page). */
export async function todayNumbers(env: Env, settings: AppSettings, now = Date.now()): Promise<{ summary: TodaySummary; lastSetAt: number | null }> {
  const date = bangkokDate(now);
  const from = bangkokToUtc(date, '00:00:00');
  const to = bangkokToUtc(addDays(date, 1), '00:00:00');
  const [sets, agents] = await env.DB.batch([
    env.DB.prepare(
      `SELECT COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN uploaded_count >= required_count THEN 1 ELSE 0 END), 0) AS complete,
         COALESCE(SUM(CASE WHEN uploaded_count < required_count THEN 1 ELSE 0 END), 0) AS missing,
         COALESCE(SUM(CASE WHEN ocr_status IN ('pending', 'waiting_local') THEN 1 ELSE 0 END), 0) AS ocr_waiting,
         MAX(finalized_at) AS last_at
       FROM rounds INDEXED BY idx_rounds_status_started
       WHERE status = 'finalized' AND started_at >= ? AND started_at < ? AND removed_at IS NULL`,
    ).bind(from, to),
    env.DB.prepare(
      `SELECT COUNT(*) AS enabled, COALESCE(SUM(CASE WHEN last_seen_at > ? THEN 1 ELSE 0 END), 0) AS online FROM ocr_agents WHERE disabled = 0`,
    ).bind(now - onlineWindowMs(settings)),
  ]);
  const s = sets.results[0] as { total: number; complete: number; missing: number; ocr_waiting: number; last_at: number | null };
  const a = agents.results[0] as { enabled: number; online: number };
  let ocrOnline = a.online;
  // Computers on the WebSocket doorbell poll rarely: ask the hub only when none looked online.
  if (!ocrOnline && a.enabled) ocrOnline = (await connectedAgents(env)).length;
  const summary = {
    date,
    total: s.total,
    complete: s.complete,
    missing: s.missing,
    ocrWaiting: s.ocr_waiting,
    ocrComputers: a.enabled,
    ocrOnline: Math.min(ocrOnline, a.enabled),
  };
  return { summary, lastSetAt: s.last_at };
}
