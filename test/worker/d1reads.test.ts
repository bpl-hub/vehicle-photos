import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { meteredEnv } from './d1meter';
import { getCurrentWorkflow, getSettings, saveSettings } from '../../src/worker/services/config';
import { cleanupExpired, markAbandoned, processJobs, releaseWaitingQuota } from '../../src/worker/services/maintenance';
import { claimDueJobs } from '../../src/worker/services/jobs';
import { checkAlerts } from '../../src/worker/services/alerts';
import { sendToCity } from '../../src/worker/services/city';
import { bangkokDate } from '../../src/shared/time';
import type { AppSettings } from '../../src/shared/types';

/**
 * D1 free plan guard: 5,000,000 rows read per day for the WHOLE app (the 2026-12-10 outage was a
 * Local OCR poll that read every OCR job). Everything that runs on a timer (agent polls, the
 * 15-minute cron, dashboard auto-refresh) or once per photo must read a small FIXED number of
 * rows, no matter how much old data piles up. We seed a lot of old data and check the meter.
 *
 * Budget per call (rows read). If a change needs more, think about the daily total first
 * (docs/QUOTAS.md "D1 rows read") and add an index rather than raising the number.
 */
const OLD_JOBS = 3000; // ~1 day of finished jobs at 1,000 sets/day
const OLD_ROUNDS = 1500;
const DAY = 86400_000;

async function setSettings(patch: Partial<AppSettings>) {
  const s = await getSettings(testEnv);
  await saveSettings(testEnv, { ...s, ...patch }, 'test', Date.now());
}

let admin: Client;
let field: Client;
let agentToken = '';

async function captureRound(c: Client) {
  const wf = await getCurrentWorkflow(testEnv);
  const round = rid();
  let roundId = '';
  for (const step of wf.steps) {
    const b = await c.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    const d = await putToDrive(c, b.body.uploads.display.url);
    const o = b.body.uploads.original ? await putToDrive(c, b.body.uploads.original.url) : null;
    await c.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o });
  }
  await c.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
  return roundId;
}

beforeAll(async () => {
  await setSettings({ ocrProvider: 'local' });
  admin = (await loggedIn('admin', 'super_admin')).client;
  field = (await loggedIn('field', 'operator')).client;
  const a = await admin.json('POST', '/api/admin/ocr/agents', { name: 'PC-meter' });
  agentToken = a.body.token;
  const roundId = await captureRound(field);
  const now = Date.now();
  // Old finished sets (yesterday and before), cloned from a real one.
  await testEnv.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
     INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
       status, finalized_at, required_count, active_count, uploaded_count, plate_text, plate_norm, plate_digits, plate_source, ocr_status, unknown_label,
       folder_status, updated_at, workflow_id)
     SELECT 'old-' || i, 900000 + i, 'OLD-' || i, 'old-c-' || i, operator_id, workflow_version_id, ?2 - i * 60000, started_at_source, ?2 - i * 60000, '2026-01-01',
       'finalized', ?2 - i * 60000, required_count, active_count, uploaded_count, 'กข ' || i, 'กข' || i, '' || i, 'ocr', 'done', unknown_label,
       folder_status, ?2 - i * 60000, workflow_id
     FROM rounds, n WHERE rounds.id = ?3`,
  ).bind(OLD_ROUNDS, now - 2 * DAY, roundId).run();
  await testEnv.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
     INSERT INTO plate_history (round_id, at, source, new_text, confidence) SELECT 'old-' || i, ?2 - i * 60000, 'ocr_local', 'กข ' || i, 0.9 FROM n`,
  ).bind(OLD_ROUNDS, now - 2 * DAY).run();
  // Finished jobs from the last day (kept for the retention window) and older ones.
  await testEnv.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
     INSERT INTO jobs (kind, ref_id, payload, status, attempts, next_run_at, created_at, updated_at)
     SELECT CASE i % 3 WHEN 0 THEN 'rename_folder' ELSE 'ocr' END, 'old-' || (i % ?3 + 1), '{"imageId":"x","kind":"plate"}', 'done', 1, ?2 - i * 20000, ?2 - i * 20000, ?2 - i * 20000 FROM n`,
  ).bind(OLD_JOBS, now - 60_000, OLD_ROUNDS).run();
  // Nothing left to do in the queue: these tests measure the idle cost.
  await testEnv.DB.prepare(`UPDATE jobs SET status = 'done' WHERE status != 'done'`).run();
}, 60_000);

function agentClient(env = testEnv) {
  const c = new Client(env);
  return (method: string, path: string, body?: unknown) => c.json(method, path, body, { Authorization: `Bearer ${agentToken}` });
}

describe('D1 rows read stay small on hot paths (free plan: 5M/day)', () => {
  it('Local OCR poll with nothing to do', async () => {
    const m = meteredEnv();
    const call = agentClient(m.env);
    const r = await call('POST', '/api/ocr-agent/poll', {});
    expect(r.status).toBe(200);
    expect(r.body.job).toBeNull();
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(10);
  });

  it('15-minute cron: claim due jobs, release Vision-parked, abandoned sets, cleanup', async () => {
    const m = meteredEnv();
    await claimDueJobs(m.env, 10);
    await releaseWaitingQuota(m.env);
    await markAbandoned(m.env, 24);
    await processJobs(m.env, 10);
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(30);
  });

  it('totals for the city: cheap per set, the 30-day part is counted only once an hour', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: true }));
    const cityEnv = (m: ReturnType<typeof meteredEnv>) => ({ ...m.env, CITY_URL: 'https://city.example', CITY_KEY: 'k'.repeat(64) });
    try {
      const now = Date.now();
      const perSet = meteredEnv();
      await sendToCity(cityEnv(perSet), { backlog: false }, now);
      expect(perSet.meter.read, perSet.top()).toBeLessThanOrEqual(60);
      const recount = meteredEnv();
      await sendToCity(cityEnv(recount), { backlog: true }, now);
      // The one part that grows with the sets of the last 30 days (see docs/QUOTAS.md).
      expect(recount.meter.read, recount.top()).toBeLessThanOrEqual(2 * OLD_ROUNDS + 100);
      const kept = meteredEnv();
      await sendToCity(cityEnv(kept), { backlog: true }, now + 15 * 60_000);
      expect(kept.meter.read, kept.top()).toBeLessThanOrEqual(60);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('cleanup of finished jobs reads only the expired ones', async () => {
    const m = meteredEnv();
    await cleanupExpired(m.env);
    // OLD_JOBS finished jobs are all younger than the retention: nothing expired, so ~nothing read.
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(30);
  });

  it('dashboard OCR page refresh (every 15 s while on screen)', async () => {
    const m = meteredEnv();
    admin.env = m.env;
    try {
      const r = await admin.json('GET', '/api/admin/ocr/status');
      expect(r.status).toBe(200);
    } finally {
      admin.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(80);
  });

  it('history first page (today) does not read old sets', async () => {
    const m = meteredEnv();
    admin.env = m.env;
    const today = bangkokDate(Date.now());
    try {
      // What the history page asks for when it opens (today, first page).
      const r = await admin.json('GET', `/api/admin/sets?startDate=${today}&endDate=${today}&pageSize=20&status=finalized&visibility=normal&sort=newest&direction=first`);
      expect(r.status).toBe(200);
    } finally {
      admin.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(60);
  });

  /**
   * "อัปเดต" buttons: one press = the same request the screen already makes, read again. Each
   * must stay a small fixed cost (no polling was added; presses are by hand).
   */
  it('"อัปเดต" on history: the same page again, also page 2 (cursor)', async () => {
    const today = bangkokDate(Date.now());
    const base = `/api/admin/sets?startDate=${today}&endDate=${today}&pageSize=20&status=finalized&visibility=normal&sort=newest`;
    // A busier "today": 60 sets, so there is a page 2.
    await testEnv.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
         status, finalized_at, required_count, active_count, uploaded_count, plate_source, ocr_status, unknown_label, folder_status, updated_at, workflow_id)
       SELECT 'today-' || i, 800000 + i, 'TODAY-' || i, 'today-c-' || i, operator_id, workflow_version_id, started_at - i * 1000, started_at_source, created_at, op_date,
         'finalized', finalized_at, required_count, active_count, uploaded_count, plate_source, ocr_status, unknown_label, folder_status, updated_at, workflow_id
       FROM rounds, n WHERE rounds.id = (SELECT id FROM rounds WHERE id NOT LIKE 'old-%' ORDER BY started_at DESC LIMIT 1)`,
    ).run();
    const first = await admin.json('GET', `${base}&direction=first`);
    expect(first.body.nextCursor).toBeTruthy();
    const m = meteredEnv();
    admin.env = m.env;
    try {
      const r1 = await admin.json('GET', `${base}&direction=first`);
      expect(r1.status).toBe(200);
      const r2 = await admin.json('GET', `${base}&direction=next&cursor=${encodeURIComponent(first.body.nextCursor)}`);
      expect(r2.status).toBe(200);
      expect(r2.body.rows.length).toBe(20);
    } finally {
      admin.env = testEnv;
    }
    // Two presses (page 1 and page 2), ~60 sets today and OLD_ROUNDS old ones that must not be read.
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(2 * 150);
  });

  it('"อัปเดต" on one photo set (popup) reads only that set', async () => {
    const id = (await testEnv.DB.prepare(`SELECT id FROM rounds WHERE id NOT LIKE 'old-%' AND id NOT LIKE 'today-%' LIMIT 1`).first<{ id: string }>())!.id;
    const m = meteredEnv();
    admin.env = m.env;
    try {
      const r = await admin.json('GET', `/api/admin/sets/${id}`);
      expect(r.status).toBe(200);
    } finally {
      admin.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(60);
  });

  it('"อัปเดต" in the field app reloads settings with a few rows', async () => {
    const m = meteredEnv();
    field.env = m.env;
    try {
      const r = await field.json('GET', '/api/field/bootstrap');
      expect(r.status).toBe(200);
    } finally {
      field.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(40);
  });

  it('"อัปเดต" on members and audit log', async () => {
    const m = meteredEnv();
    admin.env = m.env;
    try {
      expect((await admin.json('GET', '/api/admin/users')).status).toBe(200);
      expect((await admin.json('GET', '/api/admin/audit?pageSize=50')).status).toBe(200);
    } finally {
      admin.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(150);
  });

  it('field app: one photo set end to end', async () => {
    const m = meteredEnv();
    field.env = m.env;
    try {
      await captureRound(field);
    } finally {
      field.env = testEnv;
    }
    // Per set (all steps): fixed cost, independent of OLD_ROUNDS / OLD_JOBS.
    expect(m.meter.read, m.top(10)).toBeLessThanOrEqual(400);
  });

  it('field + dashboard presence pings', async () => {
    const m = meteredEnv();
    field.env = m.env;
    admin.env = m.env;
    try {
      await field.json('GET', '/api/field/ping');
      await admin.json('GET', '/api/admin/ping');
    } finally {
      field.env = testEnv;
      admin.env = testEnv;
    }
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(10);
  });

  it('whole parcel number: found on any date with one index lookup', async () => {
    await testEnv.DB.prepare(`UPDATE rounds SET parcel_no = 'TH' || (10000 + seq - 900000) || 'ABCDEF' WHERE id LIKE 'old-%'`).run();
    const m = meteredEnv();
    admin.env = m.env;
    let r;
    try {
      // No date in the query, like the dashboard sends when a full number is typed (today's range is ignored anyway).
      r = await admin.json('GET', `/api/admin/sets?q=TH10777ABCDEF&startDate=2026-12-01&endDate=2026-12-01&startTime=00:00:00&endTime=23:59:59`);
    } finally {
      admin.env = testEnv;
    }
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(1);
    expect(r.body.parcelExact).toBe('TH10777ABCDEF');
    expect(r.body.rows[0].publicId).toBe('OLD-777');
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(40);
  });

  it('alert check (15-minute cron) reads a handful of rows', async () => {
    await checkAlerts(testEnv); // first run asks Drive for its size (hourly)
    const m = meteredEnv();
    await checkAlerts(m.env);
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(25);
  });
});
