import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, createUser, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { getCurrentWorkflow, getSettings, publishWorkflow, saveSettings, validateSteps } from '../../src/worker/services/config';
import { applyParcelNo, resultFromText, setVisionOverride } from '../../src/worker/services/ocr';
import { extractParcelNo, isParcelNo } from '../../src/shared/plate';
import { stepGuide, type WorkflowVersion } from '../../src/shared/types';

describe('parcel number (เลขพัสดุ)', () => {
  it('is found on a label and phone numbers, dates, zip codes and bar numbers are ignored', () => {
    const label = 'Flash Express\nTH47014ZZ3K93C\nผู้รับ สมชาย 0812345678\n10230 กรุงเทพ\n2026-12-09';
    expect(extractParcelNo(label)).toBe('TH47014ZZ3K93C');
    expect(extractParcelNo('Tracking: EF123456789TH')).toBe('EF123456789TH'); // Thai Post
    expect(extractParcelNo('TH 4701 4ZZ3 K93C')).toBe('TH47014ZZ3K93C'); // split by OCR
    expect(extractParcelNo('โทร 0812345678 · 20261209')).toBeNull();
    expect(extractParcelNo('SAM1VFKD36')).toBeNull(); // dispatch-slip bar number
    expect(isParcelNo('820012345678')).toBe(true); // J&T style, digits only
    // A label never fills in the plate.
    expect(resultFromText('บร7865(เพชรบุรี)\nTH47014ZZ3K93C', 0.9, 'parcel')).toMatchObject({ plate: null, parcelNo: 'TH47014ZZ3K93C' });
  });

  it('parcel steps get a horizontal frame by default and survive validation', () => {
    expect(stepGuide({ ocr: true, ocrKind: 'parcel' })).toBe('slip');
    const steps = validateSteps([{ id: 'step_p', required: true, allowUpload: true, ocr: true, ocrKind: 'parcel', labels: { th: 'เลขพัสดุ' } }], ['th']);
    expect(steps[0].ocrKind).toBe('parcel');
  });
});

describe('parcel label step', () => {
  let original: WorkflowVersion;
  let visionCalls: string[] = [];

  beforeEach(async () => {
    original = await getCurrentWorkflow(testEnv);
    const admin = await createUser('admin');
    await publishWorkflow(
      testEnv,
      original.steps.map((s, i) => (i === 0 ? { ...s, ocr: true, ocrKind: 'parcel' } : { ...s, ocr: false })),
      'parcel test',
      admin.user.id,
      Date.now(),
    );
    const st = await getSettings(testEnv);
    await saveSettings(testEnv, { ...st, ocrProvider: 'google_vision', visionMonthlyFree: 100000, visionCapPct: 90 }, 't', Date.now());
    visionCalls = [];
    setVisionOverride(async (_env, _src, kind) => {
      visionCalls.push(kind ?? 'plate');
      return resultFromText('Flash Express\nTH47014ZZ3K93C\n0812345678\nบร7865(เพชรบุรี)', 0.9, kind);
    });
    await testEnv.DB.prepare(`UPDATE jobs SET status = 'done' WHERE kind = 'ocr'`).run();
  });
  afterEach(async () => {
    setVisionOverride(null);
    const st = await getSettings(testEnv);
    await saveSettings(testEnv, { ...st, ocrProvider: 'none' }, 't', Date.now());
    const admin = await createUser('admin');
    await publishWorkflow(testEnv, original.steps, 'restore', admin.user.id, Date.now());
  });

  async function captureRound(field: Client, parcelNo?: string) {
    const wf = await getCurrentWorkflow(testEnv);
    const round = rid();
    let roundId = '';
    for (const [i, step] of wf.steps.entries()) {
      const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
      roundId = b.body.round.id;
      const d = await putToDrive(field, b.body.uploads.display.url);
      const o = b.body.uploads.original ? await putToDrive(field, b.body.uploads.original.url) : null;
      await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o, parcelNo: i === 0 ? parcelNo : undefined });
    }
    return roundId;
  }
  const round = (id: string) => testEnv.DB.prepare(`SELECT * FROM rounds WHERE id = ?`).bind(id).first<any>();

  it('reads the parcel number without touching the plate; search, edit by hand', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client);
    expect(visionCalls).toEqual(['parcel']);
    const row = await round(r);
    expect(row).toMatchObject({ parcel_no: 'TH47014ZZ3K93C', parcel_no_source: 'ocr', plate_text: null });

    const q = (s: string) => admin.json('GET', `/api/admin/sets?status=all&q=${encodeURIComponent(s)}&operatorId=${op.user.id}`);
    expect((await q('TH4701')).body.total).toBe(1); // starts with
    expect((await q('k93c')).body.total).toBe(1); // ends with, any case
    const list = await q('TH4701');
    expect(list.body.rows[0].parcelNo).toBe('TH47014ZZ3K93C');

    const put = await admin.json('PUT', `/api/admin/sets/${r}/parcel`, { parcelNo: 'ef123456789th' });
    expect(put.body.parcelNo).toBe('EF123456789TH');
    expect(await applyParcelNo(testEnv, r, 'TH47014ZZ3K93C', 'ocr')).toBe(false); // typed by hand wins
  });

  it('a number decoded on the phone is kept and saves the OCR call', async () => {
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client, 'TH99999ZZ3K93C');
    expect(visionCalls).toEqual([]);
    expect(await round(r)).toMatchObject({ parcel_no: 'TH99999ZZ3K93C', parcel_no_source: 'device' });
  });
});
