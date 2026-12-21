import { beforeAll, describe, expect, it } from 'vitest';
import { createUser, loggedIn, rid, testEnv, Client } from './helpers';
import { publicIdFromSeq } from '../../src/shared/names';
import { getCurrentWorkflow } from '../../src/worker/services/config';
import { DEFAULT_EXPORT_CONFIG } from '../../src/shared/exports';
import { bangkokDate } from '../../src/shared/time';

let operatorId: string;
let su: Client;

/** A finished set today with `images` uploaded photos (one per step). */
async function insertSet(images = 0) {
  const wf = await getCurrentWorkflow(testEnv);
  const seq = (await testEnv.DB.prepare(`UPDATE counters SET value = value + 1 WHERE name = 'round' RETURNING value`).first<{ value: number }>())!.value;
  const id = rid();
  const t = Date.now();
  await testEnv.DB.prepare(
    `INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
       status, required_count, active_count, uploaded_count, plate_source, unknown_label, folder_status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'server', ?, ?, 'finalized', 3, 3, 3, 'none', 'ไม่ระบุ', 'ready', ?)`,
  )
    .bind(id, seq, publicIdFromSeq(seq), rid(), operatorId, wf.id, t, t, bangkokDate(t), t)
    .run();
  for (let i = 0; i < images; i++) {
    const step = wf.steps[i];
    await testEnv.DB.prepare(
      `INSERT INTO images (id, client_image_id, round_id, step_id, step_index, version, active, status, source, operator_id, server_received_at,
         uploaded_at, file_name, drive_display_file_id, created_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, 'uploaded', 'camera', ?, ?, ?, 'x.jpg', 'none', ?)`,
    )
      .bind(rid(), rid(), id, step.id, i, operatorId, t, t, t)
      .run();
  }
  return id;
}

async function setConfig(patch: Partial<typeof DEFAULT_EXPORT_CONFIG>) {
  const r = await su.json('PUT', '/api/admin/export-config', { ...structuredClone(DEFAULT_EXPORT_CONFIG), ...patch });
  expect(r.status).toBe(200);
}

beforeAll(async () => {
  operatorId = (await createUser('operator')).user.id;
  su = (await loggedIn('admin', 'super_admin')).client;
});

describe('export rights per role', () => {
  it('reviewer: CSV yes, Excel/PDF no by default', async () => {
    await setConfig({});
    const { client } = await loggedIn('admin', 'reviewer');
    const id = await insertSet(1);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'excel' })).status).toBe(403);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'pdf' })).status).toBe(403);
    const ok = await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' });
    expect(ok.status).toBe(200);
    expect(ok.body.sets).toHaveLength(1);
    const me = await client.json('GET', '/api/admin/me');
    expect(me.body.export.formats).toEqual(['csv']);
    expect(me.body.export.usedToday).toBe(1);
  });

  it('CSV grants cannot fetch images', async () => {
    const { client } = await loggedIn('admin', 'admin');
    const id = await insertSet(1);
    const r = await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' });
    const imageId = r.body.sets[0].steps[0].image.id;
    expect((await client.req('GET', `/api/admin/exports/${r.body.exportId}/images/${imageId}`)).status).toBe(403);
  });

  it('only the Super Admin edits the export settings', async () => {
    const { client } = await loggedIn('admin', 'admin');
    expect((await client.json('GET', '/api/admin/export-config')).status).toBe(403);
    expect((await client.json('PUT', '/api/admin/export-config', DEFAULT_EXPORT_CONFIG)).status).toBe(403);
    expect((await su.json('PUT', '/api/admin/export-config', { ...DEFAULT_EXPORT_CONFIG, systemThumbsPerDay: -1 })).status).toBe(400);
  });

  it('Super Admin is always allowed every format', async () => {
    await setConfig({ formats: { admin: { excel: false, pdf: false, csv: false }, reviewer: { excel: false, pdf: false, csv: false }, operator: { excel: false, pdf: false, csv: false } } });
    const me = await su.json('GET', '/api/admin/me');
    expect(me.body.export.formats).toEqual(['excel', 'pdf', 'csv']);
    const { client } = await loggedIn('admin', 'admin');
    expect((await client.json('GET', '/api/admin/me')).body.export.formats).toEqual([]);
    await setConfig({});
  });
});

describe('quotas', () => {
  it('limits sets per export per format', async () => {
    await setConfig({ maxSets: { excel: 2, pdf: 1, csv: 2 } });
    const { client } = await loggedIn('admin', 'admin');
    const ids = [await insertSet(), await insertSet()];
    const r = await client.json('POST', '/api/admin/exports', { setIds: ids, format: 'pdf' });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toContain('1 ชุด');
    expect((await client.json('POST', '/api/admin/exports', { setIds: ids, format: 'excel' })).status).toBe(200);
    await setConfig({});
  });

  it('limits exports per person per day, with a personal override', async () => {
    await setConfig({ perDay: { super_admin: 5, admin: 2, reviewer: 5, operator: 5 } });
    const { client, user } = await loggedIn('admin', 'admin');
    const id = await insertSet();
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' })).status).toBe(200);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' })).status).toBe(200);
    const over = await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' });
    expect(over.status).toBe(429);
    expect(over.body.error.message).toContain('ครบ 2 ครั้ง');
    // Personal value raises it…
    expect((await su.json('PUT', `/api/admin/users/${user.id}/export-quota`, { quota: 3 })).status).toBe(200);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' })).status).toBe(200);
    // …and 0 switches exports off.
    expect((await su.json('PUT', `/api/admin/users/${user.id}/export-quota`, { quota: 0 })).status).toBe(200);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [id], format: 'csv' })).status).toBe(403);
    const audit = await testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'sets.export' AND actor_id = ?`).bind(user.id).first<{ n: number }>();
    expect(audit!.n).toBe(3);
    await setConfig({});
  });

  it('a whole-system thumbnail cap that CSV does not use', async () => {
    const day = bangkokDate(Date.now());
    const used = (await testEnv.DB.prepare(`SELECT COALESCE(SUM(thumbs), 0) AS n FROM export_usage WHERE day = ?`).bind(day).first<{ n: number }>())!.n;
    await setConfig({ systemThumbsPerDay: used + 3 });
    const { client } = await loggedIn('admin', 'admin');
    const a = await insertSet(2);
    const b = await insertSet(2);
    expect((await client.json('POST', '/api/admin/exports', { setIds: [a], format: 'excel' })).status).toBe(200);
    const over = await client.json('POST', '/api/admin/exports', { setIds: [b], format: 'pdf' });
    expect(over.status).toBe(429);
    expect(over.body.error.code).toBe('export_system_quota');
    expect((await client.json('POST', '/api/admin/exports', { setIds: [b], format: 'csv' })).status).toBe(200);
    // Super Admins are counted too.
    expect((await su.json('POST', '/api/admin/exports', { setIds: [b], format: 'excel' })).status).toBe(429);
    await setConfig({});
  });
});
