import { describe, expect, it } from 'vitest';
import { loggedIn, putToDrive, rid, testEnv, Client } from './helpers';

async function captureOne(field: Client) {
  const wf = (await field.json('GET', '/api/field/bootstrap')).body.workflow;
  const round = rid();
  let roundId = '';
  for (const step of wf.steps) {
    const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    const d = await putToDrive(field, b.body.uploads.display.url);
    await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d });
  }
  return roundId;
}

describe('saved history filters (การ์ดตัวกรอง)', () => {
  it('history filters by several profiles at once (OR)', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const a = (await admin.json('POST', '/api/admin/workflows', { name: 'คลัง A' })).body.id;
    const b = (await admin.json('POST', '/api/admin/workflows', { name: 'คลัง B' })).body.id;
    const c = (await admin.json('POST', '/api/admin/workflows', { name: 'ป้อม C' })).body.id;
    const ids: Record<string, string> = {};
    for (const wf of [a, b, c]) {
      const op = await loggedIn('field', 'operator');
      await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: wf });
      ids[wf] = await captureOne(op.client);
    }
    const two = await admin.json('GET', `/api/admin/sets?status=all&workflowIds=${a},${b}`);
    expect(two.status).toBe(200);
    expect(two.body.rows.map((r: any) => r.id).sort()).toEqual([ids[a], ids[b]].sort());
    expect(two.body.total).toBe(2);
    const one = await admin.json('GET', `/api/admin/sets?status=all&workflowIds=${c}`);
    expect(one.body.rows.map((r: any) => r.id)).toEqual([ids[c]]);
    // The old single-profile parameter still works.
    const old = await admin.json('GET', `/api/admin/sets?status=all&workflowId=${a}`);
    expect(old.body.rows.map((r: any) => r.id)).toEqual([ids[a]]);
  });

  it('only the super admin creates, renames and removes cards; everyone with history access sees them', async () => {
    const { client: sa } = await loggedIn('admin', 'super_admin');
    const wf = (await sa.json('POST', '/api/admin/workflows', { name: 'OUTBOUND' })).body.id;

    const created = await sa.json('POST', '/api/admin/saved-filters', { name: 'คลังสินค้า', workflowIds: ['default', wf] });
    expect(created.status).toBe(200);
    const id = created.body.id;

    for (const role of ['admin', 'reviewer'] as const) {
      const { client } = await loggedIn('admin', role);
      const list = await client.json('GET', '/api/admin/saved-filters');
      expect(list.status).toBe(200);
      expect(list.body.filters.find((f: any) => f.id === id)).toMatchObject({ name: 'คลังสินค้า', workflowIds: ['default', wf] });
      expect((await client.json('POST', '/api/admin/saved-filters', { name: 'x', workflowIds: ['default'] })).status).toBe(403);
      expect((await client.json('PATCH', `/api/admin/saved-filters/${id}`, { name: 'x' })).status).toBe(403);
      expect((await client.json('DELETE', `/api/admin/saved-filters/${id}`)).status).toBe(403);
    }

    // Validation: needs a name and at least one live profile.
    expect((await sa.json('POST', '/api/admin/saved-filters', { name: '', workflowIds: ['default'] })).status).toBe(400);
    expect((await sa.json('POST', '/api/admin/saved-filters', { name: 'ว่าง', workflowIds: [] })).status).toBe(400);
    expect((await sa.json('POST', '/api/admin/saved-filters', { name: 'ไม่มี', workflowIds: ['nope'] })).status).toBe(400);

    expect((await sa.json('PATCH', `/api/admin/saved-filters/${id}`, { name: 'คลังใหม่', workflowIds: [wf] })).status).toBe(200);
    let list = (await sa.json('GET', '/api/admin/saved-filters')).body.filters;
    expect(list.find((f: any) => f.id === id)).toMatchObject({ name: 'คลังใหม่', workflowIds: [wf] });

    expect((await sa.json('DELETE', `/api/admin/saved-filters/${id}`)).status).toBe(200);
    list = (await sa.json('GET', '/api/admin/saved-filters')).body.filters;
    expect(list.find((f: any) => f.id === id)).toBeUndefined();
    expect((await sa.json('DELETE', `/api/admin/saved-filters/${id}`)).status).toBe(404);
    // Removal is a soft archive, and it is audited.
    const row = await testEnv.DB.prepare(`SELECT archived_at FROM saved_filters WHERE id = ?`).bind(id).first<any>();
    expect(row.archived_at).toBeGreaterThan(0);
    const audits = await testEnv.DB.prepare(`SELECT action FROM audit_log WHERE target_id = ? ORDER BY id`).bind(id).all<any>();
    expect(audits.results.map((r: any) => r.action)).toEqual(['saved_filter.created', 'saved_filter.updated', 'saved_filter.removed']);
  });
});
