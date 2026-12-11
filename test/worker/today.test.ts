import { beforeAll, describe, expect, it } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { meteredEnv } from './d1meter';
import { getCurrentWorkflow } from '../../src/worker/services/config';

/** Idea H: history page banner numbers (team totals for today) and the team goal setting. */

let admin: Client;
let reviewer: Client;
let operatorAdmin: Client | null = null;
let templateId = '';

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

/** Copy the real set with some columns changed. */
async function cloneSet(tag: string, opts: { startedAt?: number; status?: string; uploaded?: number; ocr?: string; removed?: boolean } = {}) {
  await testEnv.DB.prepare(
    `INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
       status, finalized_at, required_count, active_count, uploaded_count, plate_source, ocr_status, unknown_label, folder_status, updated_at, workflow_id, removed_at)
     SELECT ?1, (SELECT MAX(seq) + 1 FROM rounds), 'T-' || ?1, 'c-' || ?1, operator_id, workflow_version_id, ?2, started_at_source, ?2, op_date,
       ?3, ?2, required_count, active_count, COALESCE(?4, uploaded_count), plate_source, ?5, unknown_label, folder_status, ?2, workflow_id, ?6
     FROM rounds WHERE id = ?7`,
  )
    .bind(tag, opts.startedAt ?? Date.now(), opts.status ?? 'finalized', opts.uploaded ?? null, opts.ocr ?? 'done', opts.removed ? Date.now() : null, templateId)
    .run();
}

beforeAll(async () => {
  admin = (await loggedIn('admin', 'super_admin')).client;
  reviewer = (await loggedIn('admin', 'reviewer')).client;
  const field = (await loggedIn('field', 'operator')).client;
  templateId = await captureRound(field);
  try {
    operatorAdmin = (await loggedIn('admin', 'operator')).client;
  } catch {
    operatorAdmin = null; // operators cannot sign in to the dashboard at all
  }
}, 60_000);

describe('GET /api/admin/today', () => {
  it('counts today finished sets for the whole team, nothing per person', async () => {
    const before = (await admin.json('GET', '/api/admin/today')).body;
    await cloneSet(rid(), { uploaded: 0 }); // missing photos
    await cloneSet(rid(), { ocr: 'pending' });
    await cloneSet(rid(), { ocr: 'waiting_local' });
    await cloneSet(rid(), { removed: true }); // removed from history: not counted
    await cloneSet(rid(), { status: 'open' }); // still being taken: not counted
    await cloneSet(rid(), { startedAt: Date.now() - 3 * 86400_000 }); // another day
    const r = await admin.json('GET', '/api/admin/today');
    expect(r.status).toBe(200);
    expect(r.body.total - before.total).toBe(3);
    expect(r.body.missing - before.missing).toBe(1);
    expect(r.body.complete - before.complete).toBe(2);
    expect(r.body.ocrWaiting - before.ocrWaiting).toBe(2);
    expect(r.body.total).toBe(r.body.complete + r.body.missing);
    expect(r.body.target).toBe(200);
    expect(r.body.cutoff).toBe('19:00');
    expect(Object.keys(r.body).sort()).toEqual(['complete', 'cutoff', 'date', 'missing', 'ocrComputers', 'ocrOnline', 'ocrWaiting', 'target', 'total']);
  });

  it('reviewers see it too; it reads only today sets', async () => {
    const m = meteredEnv();
    reviewer.env = m.env;
    try {
      const r = await reviewer.json('GET', '/api/admin/today');
      expect(r.status).toBe(200);
    } finally {
      reviewer.env = testEnv;
    }
    // session + settings + today's ~10 sets + OCR computers
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(40);
  });

  it('needs a dashboard sign-in', async () => {
    expect((await new Client().json('GET', '/api/admin/today')).status).toBe(401);
    if (operatorAdmin) expect((await operatorAdmin.json('GET', '/api/admin/today')).status).toBe(403);
  });
});

describe('PUT /api/admin/team-target', () => {
  it('admins set the goal and cutoff; 0 = no goal', async () => {
    let r = await admin.json('PUT', '/api/admin/team-target', { teamTarget: 150, teamCutoff: '18:30' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ teamTarget: 150, teamCutoff: '18:30' });
    expect((await admin.json('GET', '/api/admin/today')).body).toMatchObject({ target: 150, cutoff: '18:30' });
    r = await admin.json('PUT', '/api/admin/team-target', { teamTarget: 0 });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ teamTarget: 0, teamCutoff: '18:30' });
  });

  it('rejects bad values', async () => {
    expect((await admin.json('PUT', '/api/admin/team-target', { teamTarget: -1 })).status).toBe(400);
    expect((await admin.json('PUT', '/api/admin/team-target', { teamTarget: 12.5 })).status).toBe(400);
    expect((await admin.json('PUT', '/api/admin/team-target', { teamCutoff: '25:00' })).status).toBe(400);
  });

  it('reviewers cannot change it', async () => {
    expect((await reviewer.json('PUT', '/api/admin/team-target', { teamTarget: 10 })).status).toBe(403);
  });
});
