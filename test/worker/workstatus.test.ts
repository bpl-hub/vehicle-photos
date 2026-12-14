import { describe, expect, it } from 'vitest';
import { loggedIn, putToDrive, rid, testEnv, Client } from './helpers';

/** Capture one full set with whatever workflow the field app is given. */
async function capture(field: Client) {
  const boot = await field.json('GET', '/api/field/bootstrap');
  const wf = boot.body.workflow;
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

describe('สถานะงาน (work status, idea J)', () => {
  it('only profiles with the switch on; reviewers may change it; audited; filterable; kept when switched off', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const wfId = (await admin.json('POST', '/api/admin/workflows', { name: 'OSBPL-test' })).body.id;
    const op = await loggedIn('field', 'operator');
    const other = await loggedIn('field', 'operator');
    expect((await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: wfId })).status).toBe(200);
    const setId = await capture(op.client);
    const defaultSet = await capture(other.client);

    // Switch off (default): refused.
    expect((await admin.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'return_aaa' })).status).toBe(400);

    // Turn the switch on (config.edit), shown in the profile list.
    expect((await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { workStatusEnabled: true })).status).toBe(200);
    const profiles = (await admin.json('GET', '/api/admin/workflows')).body.profiles as { id: string; name: string; workStatusEnabled: boolean }[];
    expect(profiles.find((p) => p.id === wfId)).toMatchObject({ name: 'OSBPL-test', workStatusEnabled: true });
    expect(profiles.find((p) => p.id === 'default')?.workStatusEnabled).toBe(false);

    // A reviewer may change it; an operator may not; unknown values are refused.
    const { client: reviewer, user: rev } = await loggedIn('admin', 'reviewer');
    expect((await reviewer.json('PATCH', `/api/admin/workflows/${wfId}`, { workStatusEnabled: false })).status).toBe(403);
    expect((await reviewer.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'nope' })).status).toBe(400);
    const ok = await reviewer.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'pmd_review' });
    expect(ok.status).toBe(200);
    expect(ok.body.workStatus).toBe('pmd_review');
    expect(ok.body.workStatusByName).toBe(rev.displayName);
    expect((await op.client.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'return_aaa' })).status).toBeGreaterThanOrEqual(401);
    // A set of a profile without the switch: refused.
    expect((await admin.json('PUT', `/api/admin/sets/${defaultSet}/work-status`, { status: 'return_aaa' })).status).toBe(400);

    // History row carries it, with who changed it.
    const row = (await admin.json('GET', `/api/admin/sets?status=all&workflowId=${wfId}`)).body.rows[0];
    expect(row).toMatchObject({ id: setId, workStatus: 'pmd_review', workStatusByName: rev.displayName });
    expect(typeof row.workStatusAt).toBe('number');

    // Filter: a status, and "not set" (only profiles with the switch on, so the default set is not listed).
    const byStatus = await admin.json('GET', '/api/admin/sets?status=all&workStatus=pmd_review');
    expect(byStatus.body.rows.map((r: any) => r.id)).toEqual([setId]);
    const none = await admin.json('GET', '/api/admin/sets?status=all&workStatus=none');
    expect(none.body.rows.map((r: any) => r.id)).not.toContain(defaultSet);
    expect(none.body.rows.map((r: any) => r.id)).not.toContain(setId);
    expect((await admin.json('GET', '/api/admin/sets?status=all&workStatus=bad')).status).toBe(400);

    // Back to "not set"; every change is in the audit log.
    expect((await reviewer.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: null })).body.workStatus).toBeNull();
    const audits = await testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'set.work_status' AND target_id = ?`).bind(setId).first<{ n: number }>();
    expect(audits?.n).toBe(2);

    // Switch off keeps the stored value (the history just stops showing it).
    await reviewer.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'return_customer' });
    expect((await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { workStatusEnabled: false })).status).toBe(200);
    const kept = await testEnv.DB.prepare(`SELECT work_status FROM rounds WHERE id = ?`).bind(setId).first<{ work_status: string }>();
    expect(kept?.work_status).toBe('return_customer');
    // Rename still works as before.
    expect((await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { name: 'OSBPL-2' })).status).toBe(200);
  });
});
