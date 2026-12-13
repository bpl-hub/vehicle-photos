import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, createUser, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { getCurrentWorkflow, getSettings, publishWorkflow, saveSettings, validateSteps } from '../../src/worker/services/config';
import { recordParcelReads, resultFromText, setVisionOverride } from '../../src/worker/services/ocr';
import { DEFAULT_SCAN, type ScanConfig } from '../../src/shared/scan';
import type { WorkflowVersion } from '../../src/shared/types';

describe('scan step settings (idea I)', () => {
  it('kept only on parcel-OCR steps and cleaned', () => {
    const steps = validateSteps(
      [
        { id: 'step_p', required: true, allowUpload: true, ocr: true, ocrKind: 'parcel', scan: { ...DEFAULT_SCAN, delayMs: 999999, line: 'rainbow', rules: [{ name: 'x', mode: 'simple', prefixes: 'TH', min: 14, max: 14, charset: 'upnum', junk: 1 }] }, labels: { th: 'ป้าย' } },
        { id: 'step_q', required: false, allowUpload: true, ocr: true, ocrKind: 'plate', scan: DEFAULT_SCAN, labels: { th: 'ทะเบียน' } },
      ],
      ['th'],
    );
    expect(steps[0].scan).toMatchObject({ enabled: true, delayMs: 10000, line: 'red' });
    expect(steps[0].scan!.rules[0]).toEqual({ name: 'x', mode: 'simple', prefixes: 'TH', suffix: '', min: 14, max: 14, charset: 'upnum', regex: '' });
    expect(steps[1].scan).toBeUndefined();
  });

  it('rule sets: config.edit only; the field app gets them only when a step is linked', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const op = await loggedIn('field', 'operator');
    expect((await op.client.json('GET', '/api/admin/scan-presets')).status).toBe(401);
    const put = await admin.json('PUT', '/api/admin/scan-presets', { presets: { ขาเข้า: [{ name: 'a', mode: 'simple', prefixes: 'TH', min: 12, max: 16, charset: 'upnum' }], '': [] } });
    expect(Object.keys(put.body.presets)).toEqual(['ขาเข้า']);
    expect((await admin.json('GET', '/api/admin/scan-presets')).body.presets.ขาเข้า[0].prefixes).toBe('TH');
    expect((await op.client.json('GET', '/api/field/bootstrap')).body.scanPresets).toBeUndefined();
  });
});

describe('parcel step with live scanning', () => {
  let original: WorkflowVersion;
  let visionCalls: string[] = [];

  async function useScan(scan: Partial<ScanConfig>) {
    const admin = await createUser('admin');
    await publishWorkflow(
      testEnv,
      original.steps.map((s, i) => (i === 0 ? { ...s, ocr: true, ocrKind: 'parcel', scan: { ...DEFAULT_SCAN, ...scan } } : { ...s, ocr: false })),
      'scan test',
      admin.user.id,
      Date.now(),
    );
  }

  beforeEach(async () => {
    original = await getCurrentWorkflow(testEnv);
    await useScan({});
    const st = await getSettings(testEnv);
    await saveSettings(testEnv, { ...st, ocrProvider: 'google_vision', visionMonthlyFree: 100000, visionCapPct: 90 }, 't', Date.now());
    visionCalls = [];
    setVisionOverride(async (_env, _src, kind) => {
      visionCalls.push(kind ?? 'plate');
      return resultFromText('TH65019DYA1W7C', 0.9, kind);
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

  async function captureRound(field: Client, scanned?: { value: string; source: string } | null) {
    const wf = await getCurrentWorkflow(testEnv);
    const round = rid();
    let roundId = '';
    let firstComplete: any = null;
    for (const [i, step] of wf.steps.entries()) {
      const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
      roundId = b.body.round.id;
      const d = await putToDrive(field, b.body.uploads.display.url);
      const o = b.body.uploads.original ? await putToDrive(field, b.body.uploads.original.url) : null;
      const c = await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o, ...(i === 0 ? { scanned, parcelCodes: { barcode: null, qr: null } } : {}) });
      if (i === 0) firstComplete = c.body;
    }
    return { roundId, firstComplete };
  }
  const round = (id: string) => testEnv.DB.prepare(`SELECT * FROM rounds WHERE id = ?`).bind(id).first<any>();
  const ocrJobs = (id: string) => testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM jobs WHERE kind = 'ocr' AND ref_id = ? AND status != 'done'`).bind(id).first<{ n: number }>();

  it('scanned: saved as "scan", checked, and the photo is NOT sent to OCR', async () => {
    const op = await loggedIn('field', 'operator');
    const { roundId } = await captureRound(op.client, { value: ' th65019dya1w7c ', source: 'scan' });
    expect(await round(roundId)).toMatchObject({ parcel_no: 'TH65019DYA1W7C', parcel_no_source: 'scan', parcel_check: 'ok' });
    expect((await ocrJobs(roundId))!.n).toBe(0);
    expect(visionCalls).toEqual([]);
    // A later OCR result for another photo never replaces it.
    await recordParcelReads(testEnv, roundId, { ocr: 'TH99999XXXXXXX' });
    expect((await round(roundId)).parcel_no).toBe('TH65019DYA1W7C');
  });

  it('typed on the scan screen: marked "กรอกเอง" (manual), no OCR', async () => {
    const op = await loggedIn('field', 'operator');
    const { roundId } = await captureRound(op.client, { value: 'TH01179ERBF00A', source: 'manual' });
    expect(await round(roundId)).toMatchObject({ parcel_no: 'TH01179ERBF00A', parcel_no_source: 'manual', parcel_check: 'ok' });
    expect((await ocrJobs(roundId))!.n).toBe(0);
  });

  it('skipped scanning: OCR reads the photo as before', async () => {
    const op = await loggedIn('field', 'operator');
    await captureRound(op.client, null);
    expect(visionCalls).toEqual(['parcel']);
  });

  it('server duplicate check (only when the step asks for it) answers with the other set', async () => {
    const op = await loggedIn('field', 'operator');
    const a = await captureRound(op.client, { value: 'TH11111AAAAAAA', source: 'scan' });
    const b = await captureRound(op.client, { value: 'TH11111AAAAAAA', source: 'scan' });
    expect(b.firstComplete.parcelDuplicate).toBeUndefined(); // default: device check only
    await useScan({ dupScope: 'server' });
    const c = await captureRound(op.client, { value: 'TH11111AAAAAAA', source: 'scan' });
    expect([await round(a.roundId), await round(b.roundId)].map((r) => r.public_id)).toContain(c.firstComplete.parcelDuplicate);
  });

  it('a scan value is ignored when the step has scanning switched off', async () => {
    await useScan({ enabled: false });
    const op = await loggedIn('field', 'operator');
    const { roundId } = await captureRound(op.client, { value: 'TH65019DYA1W7C', source: 'scan' });
    expect((await round(roundId)).parcel_no_source).not.toBe('scan');
    expect(visionCalls).toEqual(['parcel']);
  });
});
