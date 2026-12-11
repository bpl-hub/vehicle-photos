import { describe, expect, it } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { getCurrentWorkflow } from '../../src/worker/services/config';

/** "ซ่อนรูป": hide ONE photo of a set. App view only — Drive is never touched. */
async function captureSet(field: Client) {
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

describe('hide one photo (ซ่อนรูป)', () => {
  it('admin hides/unhides a photo; reviewers no longer see or export it; audited; Drive untouched', async () => {
    const { client: admin } = await loggedIn('admin', 'admin');
    const { client: reviewer } = await loggedIn('admin', 'reviewer');
    const { client: field } = await loggedIn('field', 'operator');
    const setId = await captureSet(field);
    const d = (await admin.json('GET', `/api/admin/sets/${setId}`)).body;
    const img = d.steps[0].images.find((i: any) => i.active);
    expect(img.hidden).toBe(false);
    const files = await testEnv.DB.prepare(`SELECT drive_display_file_id FROM images WHERE id = ?`).bind(img.id).first<any>();

    // Reviewers may not hide.
    expect((await reviewer.json('POST', `/api/admin/images/${img.id}/hide`)).status).toBe(403);
    expect((await admin.json('POST', `/api/admin/images/${img.id}/hide`)).body).toEqual({ hidden: true });

    // Admin still sees it (to unhide), marked hidden.
    const after = (await admin.json('GET', `/api/admin/sets/${setId}`)).body.steps[0].images.find((i: any) => i.active);
    expect(after).toMatchObject({ hidden: true });
    expect(after.displayUrl).toBeTruthy();
    // Reviewer: no URL, and the image address refuses.
    const rv = (await reviewer.json('GET', `/api/admin/sets/${setId}`)).body.steps[0].images.find((i: any) => i.active);
    expect(rv.displayUrl).toBeNull();
    expect((await reviewer.req('GET', `/api/admin/images/${img.id}/display`)).status).toBe(404);
    // Exports leave it out.
    const ex = (await admin.json('POST', '/api/admin/exports', { setIds: [setId], format: 'csv' })).body;
    expect(ex.sets[0].steps[0].image).toBeNull();
    expect(ex.sets[0].steps[1].image).not.toBeNull();

    const audit = await testEnv.DB.prepare(`SELECT action FROM audit_log WHERE target_id = ? ORDER BY at`).bind(img.id).all<any>();
    expect(audit.results.map((a) => a.action)).toEqual(['image.hide']);

    expect((await admin.json('POST', `/api/admin/images/${img.id}/unhide`)).body).toEqual({ hidden: false });
    const back = (await reviewer.json('GET', `/api/admin/sets/${setId}`)).body.steps[0].images.find((i: any) => i.active);
    expect(back.hidden).toBe(false);
    expect(back.displayUrl).toBeTruthy();
    // Same Drive file all along.
    const filesAfter = await testEnv.DB.prepare(`SELECT drive_display_file_id FROM images WHERE id = ?`).bind(img.id).first<any>();
    expect(filesAfter).toEqual(files);
  });
});

describe('"✓ ซ่อน" a whole set (= checked)', () => {
  it('a reviewer hides a set, finds it under "ซ่อนอยู่", and shows it again; audited', async () => {
    const { client: reviewer } = await loggedIn('admin', 'reviewer');
    const { client: field } = await loggedIn('field', 'operator');
    const setId = await captureSet(field);
    const listed = async (vis: string) =>
      (await reviewer.json('GET', `/api/admin/sets?visibility=${vis}&status=all&pageSize=100&q=${encodeURIComponent((await reviewer.json('GET', `/api/admin/sets/${setId}`)).body.set?.publicId ?? '')}`)).body.rows?.some((r: any) => r.id === setId);

    expect((await reviewer.json('POST', `/api/admin/sets/${setId}/hide`)).status).toBe(200);
    expect(await listed('hidden')).toBe(true);
    const row = await testEnv.DB.prepare(`SELECT hidden_at FROM rounds WHERE id = ?`).bind(setId).first<any>();
    expect(row.hidden_at).toBeTruthy();
    expect((await reviewer.json('POST', `/api/admin/sets/${setId}/unhide`)).status).toBe(200);
    expect(await listed('normal')).toBe(true);
    const audits = await testEnv.DB.prepare(`SELECT action FROM audit_log WHERE target_id = ? AND action LIKE 'set.%hide' ORDER BY id`).bind(setId).all<any>();
    expect(audits.results.map((a: any) => a.action)).toEqual(['set.hide', 'set.unhide']);
    // Still no single-photo hiding and no removing for reviewers.
    expect((await reviewer.json('POST', `/api/admin/sets/${setId}/remove`)).status).toBe(403);
  });
});
