import { beforeEach, describe, expect, it } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { meteredEnv } from './d1meter';
import { getCurrentWorkflow, getSettings, saveSettings } from '../../src/worker/services/config';
import { cleanupExpired } from '../../src/worker/services/maintenance';
import { setVisionOverride, visionPeriod } from '../../src/worker/services/ocr';
import type { AppSettings } from '../../src/shared/types';

// Primary / backup Local OCR computers, the manual "send to Google Vision" button,
// and the 1-day retention of finished jobs.

let admin: Client;

async function setSettings(patch: Partial<AppSettings>) {
  const s = await getSettings(testEnv);
  await saveSettings(testEnv, { ...s, ...patch }, 'test', Date.now());
}

async function captureRound(field: Client) {
  const wf = await getCurrentWorkflow(testEnv);
  const round = rid();
  let roundId = '';
  for (const step of wf.steps) {
    const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    const d = await putToDrive(field, b.body.uploads.display.url);
    const o = b.body.uploads.original ? await putToDrive(field, b.body.uploads.original.url) : null;
    await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o });
  }
  await field.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
  return roundId;
}

async function newAgent(name: string, role = 0) {
  const r = await admin.json('POST', '/api/admin/ocr/agents', { name });
  if (role) expect((await admin.json('PATCH', `/api/admin/ocr/agents/${r.body.id}`, { role })).status).toBe(200);
  const token = r.body.token as string;
  const call = (method: string, path: string, body?: unknown, env = testEnv) => new Client(env).json(method, path, body, { Authorization: `Bearer ${token}` });
  return { id: r.body.id as string, call };
}

/** One plate waiting for Local OCR that became available `ageMs` ago. */
async function queueLocal(ageMs: number) {
  const now = Date.now();
  const r = await testEnv.DB.prepare(
    `INSERT INTO jobs (kind, ref_id, payload, status, attempts, next_run_at, created_at, updated_at) VALUES ('ocr', ?, '{"imageId":"none","kind":"plate","force":true}', 'local', 0, ?, ?, ?) RETURNING id`,
  ).bind(rid(), now - ageMs, now - ageMs, now).first<{ id: number }>();
  return r!.id;
}

beforeEach(async () => {
  admin = (await loggedIn('admin', 'super_admin')).client;
  await testEnv.DB.prepare(`UPDATE jobs SET status = 'done' WHERE status != 'done'`).run();
  await testEnv.DB.prepare(`UPDATE ocr_agents SET disabled = 1`).run();
});

describe('primary / backup Local OCR computers', () => {
  it('a new plate goes to the primary; backup 1 only after 20 s, backup 2 after 40 s', async () => {
    const primary = await newAgent('PC-main');
    const b1 = await newAgent('PC-b1', 1);
    const b2 = await newAgent('PC-b2', 2);
    const fresh = await queueLocal(0);
    let r = await b1.call('POST', '/api/ocr-agent/poll', {});
    expect(r.body.job).toBeNull();
    // It is told when to come back for it (instead of the next timed ask).
    expect(r.body.retrySeconds).toBeGreaterThanOrEqual(15);
    expect(r.body.retrySeconds).toBeLessThanOrEqual(30);
    expect((await b2.call('POST', '/api/ocr-agent/poll', {})).body.job).toBeNull();
    r = await primary.call('POST', '/api/ocr-agent/poll', {});
    expect(r.body.job.id).toBe(fresh);

    const waited25 = await queueLocal(25_000); // primary is off: nobody took it for 25 s
    expect((await b2.call('POST', '/api/ocr-agent/poll', {})).body.job).toBeNull();
    expect((await b1.call('POST', '/api/ocr-agent/poll', {})).body.job.id).toBe(waited25);
    const waited45 = await queueLocal(45_000);
    expect((await b2.call('POST', '/api/ocr-agent/poll', {})).body.job.id).toBe(waited45);
  });

  it('a plate the primary failed to read goes to a backup at once; the primary waits a minute', async () => {
    const primary = await newAgent('PC-main2');
    const b1 = await newAgent('PC-b1-2', 1);
    const id = await queueLocal(0);
    expect((await primary.call('POST', '/api/ocr-agent/poll', {})).body.job.id).toBe(id);
    const res = await primary.call('POST', `/api/ocr-agent/jobs/${id}/result`, { error: 'tesseract crashed' });
    expect(res.body.retry).toBe(true);
    expect((await primary.call('POST', '/api/ocr-agent/poll', {})).body.job).toBeNull();
    expect((await b1.call('POST', '/api/ocr-agent/poll', {})).body.job.id).toBe(id);
  });

  it('with only one computer, it tries a failed plate again after a minute', async () => {
    const only = await newAgent('PC-only');
    const id = await queueLocal(0);
    await only.call('POST', '/api/ocr-agent/poll', {});
    await only.call('POST', `/api/ocr-agent/jobs/${id}/result`, { error: 'x' });
    const r = await only.call('POST', '/api/ocr-agent/poll', {});
    expect(r.body.job).toBeNull();
    expect(r.body.retrySeconds).toBeGreaterThan(0);
    await testEnv.DB.prepare(`UPDATE jobs SET next_run_at = next_run_at - 61000 WHERE id = ?`).bind(id).run();
    expect((await only.call('POST', '/api/ocr-agent/poll', {})).body.job.id).toBe(id);
  });

  it('when every computer is off, plates simply wait in the queue (no Vision)', async () => {
    await setSettings({ ocrProvider: 'local' });
    let visionCalls = 0;
    setVisionOverride(async () => {
      visionCalls++;
      return { raw: 'x', plate: null, confidence: 0 };
    });
    try {
      const { client: field } = await loggedIn('field', 'operator');
      const roundId = await captureRound(field);
      const j = await testEnv.DB.prepare(`SELECT status FROM jobs WHERE ref_id = ? AND kind = 'ocr'`).bind(roundId).first<{ status: string }>();
      expect(j?.status).toBe('local');
      expect(visionCalls).toBe(0);
    } finally {
      setVisionOverride(null);
      await setSettings({ ocrProvider: 'none' });
    }
  });

  it('only 0, 1, 2 are accepted as a role, and the dashboard shows it', async () => {
    const a = await newAgent('PC-role', 2);
    expect((await admin.json('PATCH', `/api/admin/ocr/agents/${a.id}`, { role: 5 })).status).toBe(400);
    const st = await admin.json('GET', '/api/admin/ocr/status');
    expect(st.body.agents.find((x: any) => x.id === a.id).role).toBe(2);
  });

  it('claiming from a long queue reads a few rows, not the whole queue', async () => {
    const a = await newAgent('PC-backlog');
    for (let i = 0; i < 300; i++) await queueLocal(1000 + i);
    const m = meteredEnv();
    const r = await a.call('POST', '/api/ocr-agent/poll', {}, m.env);
    expect(r.body.job).toBeTruthy();
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(15);
  });
});

describe('send one set to Google Vision by hand', () => {
  it('uses Vision even in Local-only mode, within the monthly cap, never in bulk', async () => {
    await setSettings({ ocrProvider: 'local', visionMonthlyFree: 10, visionCapPct: 90 });
    let visionCalls = 0;
    setVisionOverride(async () => {
      visionCalls++;
      return { raw: 'กข 1234', plate: 'กข 1234', confidence: 0.93 };
    });
    try {
      const { client: field } = await loggedIn('field', 'operator');
      const roundId = await captureRound(field);
      expect(visionCalls).toBe(0);
      expect((await admin.json('POST', `/api/admin/sets/${roundId}/ocr`, { target: 'vision', bulk: true })).status).toBe(400);
      const r = await admin.json('POST', `/api/admin/sets/${roundId}/ocr`, { target: 'vision' });
      expect(r.status).toBe(200);
      expect(visionCalls).toBeGreaterThanOrEqual(1);
      const set = await testEnv.DB.prepare(`SELECT plate_text FROM rounds WHERE id = ?`).bind(roundId).first<{ plate_text: string }>();
      expect(set?.plate_text).toBe('กข 1234');
      // Cap reached: refused up front.
      await testEnv.DB.prepare(`INSERT INTO ocr_usage (period, count, updated_at) VALUES (?1, 9, 0) ON CONFLICT(period) DO UPDATE SET count = 9`).bind(visionPeriod(Date.now())).run();
      expect((await admin.json('POST', `/api/admin/sets/${roundId}/ocr`, { target: 'vision' })).status).toBe(400);
    } finally {
      setVisionOverride(null);
      await testEnv.DB.prepare(`UPDATE ocr_usage SET count = 0`).run();
      await setSettings({ ocrProvider: 'none' });
    }
  });
});

describe('finished jobs are kept 1 day', () => {
  it('deletes finished jobs older than a day; never pending, waiting or failed ones', async () => {
    const now = Date.now();
    const add = (status: string, age: number) =>
      testEnv.DB.prepare(`INSERT INTO jobs (kind, ref_id, status, attempts, next_run_at, created_at, updated_at) VALUES ('ocr', 'keep-test', ?, 0, ?, ?, ?) RETURNING id`)
        .bind(status, now, now - age, now - age).first<{ id: number }>();
    const oldDone = (await add('done', 25 * 3600_000))!.id;
    const newDone = (await add('done', 23 * 3600_000))!.id;
    const kept = await Promise.all(['failed', 'local', 'pending', 'wait_quota'].map(async (s) => (await add(s, 30 * 86400_000))!.id));
    await cleanupExpired(testEnv, now);
    const left = (await testEnv.DB.prepare(`SELECT id FROM jobs WHERE ref_id = 'keep-test'`).all<{ id: number }>()).results.map((r) => r.id);
    expect(left).not.toContain(oldDone);
    expect(left).toContain(newDone);
    for (const id of kept) expect(left).toContain(id);
  });
});
