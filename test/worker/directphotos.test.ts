import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loggedIn, rid, testEnv, Client, recordingDrive, putToDrive } from './helpers';
import { getCurrentWorkflow } from '../../src/worker/services/config';
import { setDriveOverride } from '../../src/worker/drive';

let admin: Client;
let roundId = '';

beforeAll(async () => {
  admin = (await loggedIn('admin', 'super_admin')).client;
  const { client: field } = await loggedIn('field', 'operator');
  const wf = await getCurrentWorkflow(testEnv);
  const round = rid();
  for (const step of wf.steps) {
    const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    const d = await putToDrive(field, b.body.uploads.display.url);
    const o = b.body.uploads.original ? await putToDrive(field, b.body.uploads.original.url) : null;
    await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o });
  }
});

afterEach(async () => {
  setDriveOverride(null);
  await admin.json('PUT', '/api/admin/settings', { imageSource: 'worker' });
});

/** A drive client that behaves like the demo one but reports itself as real Google Drive. */
function googleLikeDrive() {
  const d = recordingDrive();
  Object.defineProperty(d, 'mode', { value: 'google' });
  return d;
}

describe('load photos straight from Google Drive', () => {
  it('is off by default: only Worker URLs', async () => {
    setDriveOverride(() => googleLikeDrive());
    const r = await admin.json('GET', `/api/admin/sets/${roundId}`);
    const img = r.body.steps[0].images[0];
    expect(img.displayUrl).toBeTruthy();
    expect(img.directUrl).toBeNull();
    expect(img.driveViewUrl).toBeNull();
  });

  it('when on, gives a Google URL for the display copy and keeps the Worker URL as fallback', async () => {
    expect((await admin.json('PUT', '/api/admin/settings', { imageSource: 'drive' })).status).toBe(200);
    setDriveOverride(() => googleLikeDrive());
    const r = await admin.json('GET', `/api/admin/sets/${roundId}`);
    const img = r.body.steps[0].images[0];
    const row = await testEnv.DB.prepare(`SELECT drive_display_file_id AS f FROM images WHERE id = ?`).bind(img.id).first<{ f: string }>();
    expect(img.directUrl).toBe(`https://drive.google.com/thumbnail?id=${encodeURIComponent(row!.f)}&sz=w1600`);
    expect(img.driveViewUrl).toBe(`https://drive.google.com/file/d/${encodeURIComponent(row!.f)}/view`);
    expect(img.displayUrl).toBe(`/api/admin/images/${img.id}/display`);
  });

  it('never gives Google URLs in demo mode (files are not on Google)', async () => {
    await admin.json('PUT', '/api/admin/settings', { imageSource: 'drive' });
    const r = await admin.json('GET', `/api/admin/sets/${roundId}`);
    expect(r.body.steps[0].images[0].directUrl).toBeNull();
  });

  it('rejects unknown values', async () => {
    expect((await admin.json('PUT', '/api/admin/settings', { imageSource: 'public' })).status).toBe(400);
  });

  it('Drive status reports the root folder link sharing', async () => {
    const r = await admin.json('GET', '/api/admin/drive/status');
    expect(r.body.rootLinkShared).toBe(false);
  });
});
