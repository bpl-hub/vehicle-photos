import { describe, expect, it } from 'vitest';
import { loggedIn, putToDrive, rid, testEnv } from './helpers';

/** Idea K: admins switch the capture profile on their own phone via bootstrap ?workflow=. */
describe('field profile switch (idea K)', () => {
  async function makeGateProfile() {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const created = await admin.json('POST', '/api/admin/workflows', { name: 'ป้อมยาม-K' });
    const gateId = created.body.id as string;
    const cur = await admin.json('GET', `/api/admin/workflow?workflowId=${gateId}`);
    const oneStep = [{ ...cur.body.current.steps[0], id: 'gate_k', required: true, labels: { th: 'รถเข้าประตู', en: 'Gate' } }];
    expect((await admin.json('POST', '/api/admin/workflow', { workflowId: gateId, steps: oneStep })).status).toBe(200);
    return gateId;
  }

  it('admins get the profile list and can switch; the account profile stays the same', async () => {
    const gateId = await makeGateProfile();
    for (const role of ['admin', 'super_admin'] as const) {
      const a = await loggedIn('field', role);
      const plain = await a.client.json('GET', '/api/field/bootstrap');
      expect(plain.body.accountWorkflowId).toBe('default');
      const gate = plain.body.profiles.find((p: any) => p.id === gateId);
      expect(gate).toMatchObject({ name: 'ป้อมยาม-K', stepCount: 1 });

      const sw = await a.client.json('GET', `/api/field/bootstrap?workflow=${gateId}`);
      expect(sw.body.workflow.workflowId).toBe(gateId);
      expect(sw.body.workflow.steps.map((s: any) => s.id)).toEqual(['gate_k']);
      const row = await testEnv.DB.prepare(`SELECT workflow_id FROM users WHERE id = ?`).bind(a.user.id).first<any>();
      expect(row.workflow_id ?? 'default').toBe('default');

      // A set taken after switching is recorded under the switched profile.
      const wf = sw.body.workflow;
      const b = await a.client.json('POST', '/api/field/images/begin', { clientRoundId: rid(), clientImageId: rid(), workflowVersionId: wf.id, stepId: 'gate_k', source: 'camera', acceptedAtDevice: Date.now() });
      expect(b.status).toBe(200);
      const d = await putToDrive(a.client, b.body.uploads.display.url);
      await a.client.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d });
      const round = await testEnv.DB.prepare(`SELECT workflow_id FROM rounds WHERE id = ?`).bind(b.body.round.id).first<any>();
      expect(round.workflow_id).toBe(gateId);
    }
  });

  it('operators and reviewers cannot switch and get no list', async () => {
    const gateId = await makeGateProfile();
    for (const role of ['operator', 'reviewer'] as const) {
      const u = await loggedIn('field', role);
      const r = await u.client.json('GET', `/api/field/bootstrap?workflow=${gateId}`);
      expect(r.status).toBe(200);
      expect(r.body.workflow.workflowId ?? 'default').toBe('default');
      expect(r.body.profiles).toBeUndefined();
      expect(r.body.accountWorkflowId).toBeUndefined();
    }
  });

  it('an unknown or archived profile falls back to the account profile', async () => {
    const a = await loggedIn('field', 'admin');
    const r = await a.client.json('GET', '/api/field/bootstrap?workflow=nope');
    expect(r.body.workflow.workflowId ?? 'default').toBe('default');
  });
});
