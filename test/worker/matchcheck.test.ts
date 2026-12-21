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

describe('การตรวจสอบ (match check)', () => {
  it('own switch, reviewer may change it, audited, filterable, independent of สถานะงาน', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const wfId = (await admin.json('POST', '/api/admin/workflows', { name: 'NODATA-test' })).body.id;
    const op = await loggedIn('field', 'operator');
    const other = await loggedIn('field', 'operator');
    expect((await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: wfId })).status).toBe(200);
    const setId = await capture(op.client);
    const defaultSet = await capture(other.client);
    const url = `/api/admin/sets/${setId}/match-check`;

    // Off by default; the สถานะงาน switch does not turn it on.
    await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { workStatusEnabled: true });
    expect((await admin.json('PUT', url, { check: 'matched' })).status).toBe(400);
    expect((await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { matchCheckEnabled: true })).status).toBe(200);
    const profiles = (await admin.json('GET', '/api/admin/workflows')).body.profiles as { id: string; name: string }[];
    expect(profiles.find((p) => p.id === wfId)).toMatchObject({ name: 'NODATA-test', matchCheckEnabled: true, workStatusEnabled: true });
    expect(profiles.find((p) => p.id === 'default')).toMatchObject({ matchCheckEnabled: false });

    const { client: reviewer, user: rev } = await loggedIn('admin', 'reviewer');
    expect((await reviewer.json('PATCH', `/api/admin/workflows/${wfId}`, { matchCheckEnabled: false })).status).toBe(403);
    expect((await reviewer.json('PUT', url, { check: 'nope' })).status).toBe(400);
    expect((await reviewer.json('PUT', url, { check: 'unmatched' })).body).toMatchObject({ matchCheck: 'unmatched', matchCheckByName: rev.displayName });
    expect((await op.client.json('PUT', url, { check: 'matched' })).status).toBeGreaterThanOrEqual(401);
    expect((await admin.json('PUT', `/api/admin/sets/${defaultSet}/match-check`, { check: 'matched' })).status).toBe(400);

    // Another person sets สถานะงาน: each keeps its own value and name.
    const adm = await loggedIn('admin', 'admin');
    await adm.client.json('PUT', `/api/admin/sets/${setId}/work-status`, { status: 'return_aaa' });
    const row = (await admin.json('GET', `/api/admin/sets?status=all&workflowId=${wfId}`)).body.rows[0];
    expect(row).toMatchObject({ id: setId, matchCheck: 'unmatched', matchCheckByName: rev.displayName, workStatus: 'return_aaa', workStatusByName: adm.user.displayName });
    expect(typeof row.matchCheckAt).toBe('number');

    const ids = async (f: string) => (await admin.json('GET', `/api/admin/sets?status=all&matchCheck=${f}`)).body.rows.map((r: any) => r.id);
    expect(await ids('unmatched')).toEqual([setId]);
    expect(await ids('matched')).toEqual([]);
    expect(await ids('none')).toEqual([]); // the default set's profile has the switch off
    expect((await admin.json('GET', '/api/admin/sets?status=all&matchCheck=bad')).status).toBe(400);

    // Same value again writes nothing; clearing is audited.
    await reviewer.json('PUT', url, { check: 'unmatched' });
    expect((await reviewer.json('PUT', url, { check: null })).body.matchCheck).toBeNull();
    expect(await ids('none')).toEqual([setId]);
    const audits = await testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'set.match_check' AND target_id = ?`).bind(setId).first<{ n: number }>();
    expect(audits?.n).toBe(2);

    // Switch off keeps the stored value.
    await reviewer.json('PUT', url, { check: 'matched' });
    await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { matchCheckEnabled: false });
    const kept = await testEnv.DB.prepare(`SELECT match_check FROM rounds WHERE id = ?`).bind(setId).first<{ match_check: string }>();
    expect(kept?.match_check).toBe('matched');
  });
});
