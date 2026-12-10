import { describe, expect, it } from 'vitest';
import { loggedIn, putToDrive, rid, testEnv } from './helpers';

describe('field-app settings per capture profile', () => {
  it('a profile overrides only what it sets; everything else follows "ทั่วไป"', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    await admin.json('PUT', '/api/admin/settings', { welcomeText: 'สวัสดี', pinLockEnabled: false, imageDisplayEdge: 1280 });
    await admin.json('PUT', '/api/admin/translations', { th: { done: 'เสร็จ' } });
    const gateId = (await admin.json('POST', '/api/admin/workflows', { name: 'ป้อมยาม-ตั้งค่า' })).body.id;

    const put = await admin.json('PUT', `/api/admin/workflows/${gateId}/field-settings`, {
      settings: { imageDisplayEdge: 960, reviewEachPhoto: false, welcomeText: 'ถ่ายรถเข้า 1 รูป' },
      texts: { th: { take_photo: 'ถ่ายเลย', retake: '' } },
    });
    expect(put.status).toBe(200);
    expect(put.body.texts).toEqual({ th: { take_photo: 'ถ่ายเลย' } }); // empty = not stored
    expect((await admin.json('GET', `/api/admin/workflows/${gateId}/field-settings`)).body.settings).toEqual({ imageDisplayEdge: 960, reviewEachPhoto: false, welcomeText: 'ถ่ายรถเข้า 1 รูป' });

    const guard = await loggedIn('field', 'operator');
    const other = await loggedIn('field', 'operator');
    await admin.json('PATCH', `/api/admin/users/${guard.user.id}`, { workflowId: gateId });

    const g = (await guard.client.json('GET', '/api/field/bootstrap')).body;
    expect(g.settings).toMatchObject({ imageDisplayEdge: 960, reviewEachPhoto: false, welcomeText: 'ถ่ายรถเข้า 1 รูป', pinLockEnabled: false });
    expect(g.translations.th).toMatchObject({ take_photo: 'ถ่ายเลย', done: 'เสร็จ' });

    const d = (await other.client.json('GET', '/api/field/bootstrap')).body;
    expect(d.settings).toMatchObject({ imageDisplayEdge: 1280, reviewEachPhoto: true, welcomeText: 'สวัสดี' });
    expect(d.translations.th.take_photo).toBeUndefined();

    // Changing "ทั่วไป" reaches the profile where it has no value of its own.
    await admin.json('PUT', '/api/admin/settings', { pinLockEnabled: true });
    expect((await guard.client.json('GET', '/api/field/bootstrap')).body.settings.pinLockEnabled).toBe(true);

    // Reset: back to the global values.
    expect((await admin.json('PUT', `/api/admin/workflows/${gateId}/field-settings`, { settings: {}, texts: {} })).status).toBe(200);
    const r = (await guard.client.json('GET', '/api/field/bootstrap')).body;
    expect(r.settings).toMatchObject({ imageDisplayEdge: 1280, reviewEachPhoto: true, welcomeText: 'สวัสดี' });
    await admin.json('PUT', '/api/admin/settings', { pinLockEnabled: false, welcomeText: '' });
  });

  it('rejects settings that are not per profile, bad values, and the default profile', async () => {
    const { client: admin } = await loggedIn('admin', 'admin');
    const id = (await admin.json('POST', '/api/admin/workflows', { name: 'ทดสอบ' })).body.id;
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { keepOriginals: true } })).status).toBe(400);
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { imageDisplayEdge: 100 } })).status).toBe(400);
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { defaultLanguage: 'xx' } })).status).toBe(400);
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { texts: { th: { nope: 'x' } } })).status).toBe(400);
    expect((await admin.json('PUT', '/api/admin/workflows/default/field-settings', { settings: {} })).status).toBe(400);
    const reviewer = await loggedIn('admin', 'reviewer');
    expect((await reviewer.client.json('GET', `/api/admin/workflows/${id}/field-settings`)).status).toBe(403);
  });
});

describe('Done feedback settings (idea D)', () => {
  it('sound after Done: speak + tone by default, per profile, and only voice / tone / off', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const id = (await admin.json('POST', '/api/admin/workflows', { name: 'เสียง-ทดสอบ' })).body.id;
    const op = await loggedIn('field', 'operator');
    expect((await op.client.json('GET', '/api/field/bootstrap')).body.settings.doneSound).toBe('voice');
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { doneSound: 'loud' } })).status).toBe(400);
    expect((await admin.json('PUT', '/api/admin/settings', { doneSound: 'loud' })).status).toBe(400);
    expect((await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { doneSound: 'off' } })).status).toBe(200);
    await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: id });
    expect((await op.client.json('GET', '/api/field/bootstrap')).body.settings.doneSound).toBe('off');
    await admin.json('PUT', '/api/admin/settings', { doneSound: 'tone' });
    const other = await loggedIn('field', 'operator');
    expect((await other.client.json('GET', '/api/field/bootstrap')).body.settings.doneSound).toBe('tone');
    expect((await op.client.json('GET', '/api/field/bootstrap')).body.settings.doneSound).toBe('off');
    await admin.json('PUT', '/api/admin/settings', { doneSound: 'voice' });
  });

  it('Done waits for OCR only when switched on (the profile value wins over the global one)', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const id = (await admin.json('POST', '/api/admin/workflows', { name: 'รอ-OCR' })).body.id;
    const op = await loggedIn('field', 'operator');
    await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: id });
    const wf = (await op.client.json('GET', '/api/field/bootstrap')).body.workflow;
    const round = rid();
    let roundId = '';
    for (const st of wf.steps) {
      const b = await op.client.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: st.id, source: 'camera', acceptedAtDevice: Date.now() });
      roundId = b.body.round.id;
      const d = await putToDrive(op.client, b.body.uploads.display.url);
      expect((await op.client.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d })).status).toBe(200);
    }
    await testEnv.DB.prepare(`UPDATE rounds SET ocr_status = 'pending' WHERE id = ?`).bind(roundId).run();
    await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: { ocrBlocksDone: true } });
    const blocked = await op.client.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ocr_pending');
    await admin.json('PUT', `/api/admin/workflows/${id}/field-settings`, { settings: {} });
    expect((await op.client.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' })).status).toBe(200);
  });
});
