import { Hono } from 'hono';
import type { Env } from '../env';
import { ApiError, clientIp, notFound, readJson, sha256Hex } from '../util';
import { getSettings } from '../services/config';
import { applyOcrResult, ocrImageResponse, parcelOcrFailed, resultFromText, SKIP_PLATE_SCORE } from '../services/ocr';
import type { OcrKind } from '../../shared/types';
import { getDrive } from '../drive';
import { connectAgent, notifyLocalOcr } from '../ocrhub';

/**
 * API for Local OCR computers ("agents"). Agents PULL work: any number of computers can
 * run the agent; whichever is switched on takes the next plate. A job is leased to one
 * agent for 5 minutes, so two computers never read the same plate, and a computer that is
 * switched off mid-job simply lets the lease expire and another one takes over.
 * Auth: a per-computer token created in the dashboard (only its SHA-256 is stored).
 */
type AgentVars = { Bindings: Env; Variables: { agent: { id: string; name: string; role: number } } };
export const agent = new Hono<AgentVars>();

const LEASE_MS = 5 * 60_000;
/**
 * Computers (1.8.0+) with the WebSocket "doorbell" open are told about new plates instantly,
 * so they only ask on a timer as a safety net, this often (seconds).
 */
export const PUSH_POLL_SECONDS = 300;
const MAX_LOCAL_ATTEMPTS = 5;
/** Backup 1 waits this long for the primary (backup 2 twice as long). */
export const BACKUP_DELAY_MS = 20_000;
/** After failing a plate, a computer leaves it to the others this long before trying again itself. */
const SELF_RETRY_MS = 60_000;

agent.use('/*', async (c, next) => {
  const auth = c.req.header('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) throw new ApiError(401, 'unauthenticated', 'Missing agent token.');
  const row = await c.env.DB.prepare(`SELECT * FROM ocr_agents WHERE token_hash = ?`).bind(await sha256Hex(token)).first<any>();
  if (!row || row.disabled) throw new ApiError(401, 'unauthenticated', 'Unknown or disabled agent token.');
  const now = Date.now();
  // Heartbeat, written at most every 20 s to save D1 writes.
  if (!row.last_seen_at || now - row.last_seen_at > 20_000) {
    await c.env.DB.prepare(`UPDATE ocr_agents SET last_seen_at = ?, last_ip = ?, version = ? WHERE id = ?`)
      .bind(now, clientIp(c), (c.req.header('X-Agent-Version') ?? '').slice(0, 40), row.id)
      .run();
  }
  c.set('agent', { id: row.id, name: row.name, role: Number(row.role ?? 0) });
  await next();
});

/** Used by the first-run setup to check a token (also counts as a heartbeat). */
agent.get('/ping', (c) => c.json({ ok: true, name: c.get('agent').name }));

/**
 * WebSocket "doorbell" (1.8.0+): the computer keeps this open and gets {"type":"work"} when a plate
 * is waiting, then claims it with /poll as usual. Same token check as every other agent call.
 */
agent.get('/ws', (c) => connectAgent(c.env, c.req.raw, c.get('agent').id));

/** Ask for the next plate. Returns { job: null } when there is nothing to do. */
agent.post('/poll', async (c) => {
  const settings = await getSettings(c.env);
  const now = Date.now();
  const a = c.get('agent');
  const role = Math.max(0, Math.min(2, a.role));
  // Primary/backup: a plate becomes available to backup N only after N x 20 s, so the primary
  // gets it first and a backup steps in when the primary is off (or busy). A plate this computer
  // just failed to read is left to the others for a minute before it tries again itself.
  const readyBy = now - role * BACKUP_DELAY_MS;
  const claim = () =>
    c.env.DB.prepare(
      `UPDATE jobs SET status = 'local_running', agent_id = ?1, next_run_at = ?2 + ?3, attempts = attempts + 1, updated_at = ?2
       WHERE id = (SELECT id FROM (
                     -- Each branch is one short walk on idx_jobs_kind_status (kind, status, next_run_at)
                     -- that stops at the first match: a few rows read however many jobs are kept.
                     SELECT * FROM (SELECT id, next_run_at AS t FROM jobs
                       WHERE kind = 'ocr' AND status = 'local' AND next_run_at <= ?4 AND (agent_id IS NULL OR agent_id != ?1 OR next_run_at <= ?5)
                       ORDER BY next_run_at LIMIT 1)
                     UNION ALL
                     SELECT * FROM (SELECT id, next_run_at AS t FROM jobs
                       WHERE kind = 'ocr' AND status = 'local_running' AND next_run_at < ?2 ORDER BY next_run_at LIMIT 1)
                   ) ORDER BY t LIMIT 1)
       RETURNING id, ref_id, payload, attempts`,
    )
      .bind(a.id, now, LEASE_MS, readyBy, now - SELF_RETRY_MS)
      .first<any>();
  let job = await claim();
  // Skip plate photos of sets whose dispatch slip was already read confidently.
  for (let i = 0; job && i < 5; i++) {
    const p = JSON.parse(job.payload ?? '{}');
    if ((p.kind ?? 'plate') !== 'plate' || p.force) break;
    const r = await c.env.DB.prepare(`SELECT plate_source, plate_ocr_score FROM rounds WHERE id = ?`).bind(job.ref_id).first<any>();
    if (!(r?.plate_source === 'ocr' && (r.plate_ocr_score ?? 0) >= SKIP_PLATE_SCORE)) break;
    await c.env.DB.prepare(`UPDATE jobs SET status = 'done', agent_id = NULL, updated_at = ? WHERE id = ?`).bind(now, job.id).run();
    job = await claim();
  }
  const pollSeconds = settings.agentPollSeconds;
  // pushPollSeconds: how often to ask while the doorbell socket is connected (older computers ignore it).
  const pushPollSeconds = c.env.OCR_HUB ? Math.max(pollSeconds, PUSH_POLL_SECONDS) : null;
  if (!job) {
    // Plates are waiting but not for this computer yet (it is a backup and the primary was rung
    // too): come back when the first one is due (1.9.0+) instead of at the next timed ask.
    // MIN on the index: one row read.
    // Also covers a plate this computer just failed (it may try again after SELF_RETRY_MS).
    let retrySeconds: number | null = null;
    const w = await c.env.DB.prepare(`SELECT MIN(next_run_at) AS t FROM jobs WHERE kind = 'ocr' AND status = 'local'`).first<{ t: number | null }>();
    if (w?.t != null) {
      const dueInMs = w.t > readyBy ? w.t - readyBy : SELF_RETRY_MS;
      retrySeconds = Math.max(2, Math.min(pollSeconds, Math.ceil(dueInMs / 1000) + 1));
    }
    return c.json({ job: null, pollSeconds, pushPollSeconds, retrySeconds });
  }
  const kind = JSON.parse(job.payload ?? '{}').kind ?? 'plate';
  const round = await c.env.DB.prepare(`SELECT public_id FROM rounds WHERE id = ?`).bind(job.ref_id).first<any>();
  return c.json({
    job: { id: job.id, publicId: round?.public_id ?? null, imageUrl: `/api/ocr-agent/jobs/${job.id}/image`, attempt: job.attempts, kind },
    pollSeconds,
    pushPollSeconds,
  });
});

async function heldJob(c: any) {
  const id = Number(c.req.param('id'));
  const job = await c.env.DB.prepare(`SELECT * FROM jobs WHERE id = ? AND kind = 'ocr'`).bind(id).first();
  if (!job) throw notFound('Job not found.');
  if (job.status !== 'local_running' || job.agent_id !== c.get('agent').id) {
    throw new ApiError(409, 'not_held', 'This job is not leased to this computer (it may have expired).');
  }
  return job;
}

agent.get('/jobs/:id/image', async (c) => {
  const job = await heldJob(c);
  const { imageId } = JSON.parse(job.payload ?? '{}');
  const img = await c.env.DB.prepare(`SELECT * FROM images WHERE id = ?`).bind(imageId).first<any>();
  if (!img) throw notFound('Image not found.');
  const res = await ocrImageResponse(c.env, getDrive(c.env, new URL(c.req.url).origin), img);
  return new Response(res.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
});

/** Report the result: { text, plate?, confidence? } or { error }. */
agent.post('/jobs/:id/result', async (c) => {
  const job = await heldJob(c);
  const body = await readJson<{ text?: string; plate?: string | null; confidence?: number | null; error?: string; barCode?: string | null; parcelNo?: string | null }>(c);
  const now = Date.now();
  const a = c.get('agent');
  if (body.error) {
    const dead = job.attempts >= MAX_LOCAL_ATTEMPTS;
    await c.env.DB.batch([
      // Back in the queue with agent_id = the computer that failed: the backups may take it at once
      // (ready time set back past their wait), this computer itself only after SELF_RETRY_MS.
      c.env.DB.prepare(`UPDATE jobs SET status = ?, agent_id = ?, last_error = ?, next_run_at = ?, updated_at = ? WHERE id = ?`).bind(
        dead ? 'failed' : 'local',
        dead ? null : a.id,
        `${a.name}: ${String(body.error).slice(0, 300)}`,
        now - 2 * BACKUP_DELAY_MS,
        now,
        job.id,
      ),
      ...(dead && (JSON.parse(job.payload ?? '{}').kind ?? 'plate') !== 'parcel' ? [c.env.DB.prepare(`UPDATE rounds SET ocr_status = 'failed' WHERE id = ?`).bind(job.ref_id)] : []),
    ]);
    if (dead && JSON.parse(job.payload ?? '{}').kind === 'parcel') await parcelOcrFailed(c.env, job.ref_id, now);
    // Let the other computers (backups) know there is a plate to try right away.
    if (!dead) await notifyLocalOcr(c.env);
    return c.json({ ok: true, retry: !dead });
  }
  const raw = String(body.text ?? '').slice(0, 2000);
  const kind = (JSON.parse(job.payload ?? '{}').kind ?? 'plate') as OcrKind;
  const parsed = resultFromText(raw, typeof body.confidence === 'number' ? Math.max(0, Math.min(1, body.confidence)) : null, kind);
  // Prefer the agent's own plate parse when it matches the Thai plate pattern. When the agent
  // judged a plate photo too uncertain (plate = null), do NOT re-parse its raw text into a plate:
  // that turned noise such as "ร 4" (8 %) into a plate. Slips keep the strict slip pattern.
  const agentPlate = body.plate ? resultFromText(String(body.plate), null).plate : null;
  const agentRejected = body.plate === null && kind === 'plate';
  // Slips: the server's own parse keeps the whole printed ID + province; the agent's is a fallback.
  const result = {
    ...parsed,
    plate: kind === 'document' ? (parsed.plate ?? agentPlate) : (agentPlate ?? (agentRejected ? null : parsed.plate)),
    // The computer reads the bar number separately (English model) and sends it on its own.
    barCode: parsed.barCode ?? (body.barCode ? String(body.barCode).slice(0, 20) : null),
    // Parcel labels: the server's parse of the text first, the computer's own reading second.
    ...(kind === 'parcel' ? { plate: null, parcelNo: parsed.parcelNo ?? (body.parcelNo ? String(body.parcelNo).slice(0, 30) : null) } : {}),
  };
  await applyOcrResult(c.env, getDrive(c.env, new URL(c.req.url).origin), job.ref_id, result, `ocr:local:${a.name}${kind === 'document' ? ':slip' : kind === 'parcel' ? ':parcel' : ''}`.slice(0, 60), now, kind);
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE jobs SET status = 'done', updated_at = ? WHERE id = ?`).bind(now, job.id),
    c.env.DB.prepare(`UPDATE ocr_agents SET jobs_done = jobs_done + 1 WHERE id = ?`).bind(a.id),
  ]);
  return c.json({ ok: true, plate: result.plate });
});
