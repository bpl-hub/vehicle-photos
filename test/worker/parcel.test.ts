import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, createUser, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { getCurrentWorkflow, getSettings, publishWorkflow, saveSettings, validateSteps } from '../../src/worker/services/config';
import { recordParcelReads, resultFromText, setVisionOverride } from '../../src/worker/services/ocr';
import { extractParcelNo, isParcelNo, looksLikeSameParcel, parcelFromCode, reconcileParcel } from '../../src/shared/plate';
import { stepGuide, type WorkflowVersion } from '../../src/shared/types';

describe('parcel number (เลขพัสดุ)', () => {
  it('is found on a label and phone numbers, dates, zip codes and bar numbers are ignored', () => {
    expect(extractParcelNo('Tracking: EF123456789TH')).toBe('EF123456789TH'); // Thai Post
    expect(extractParcelNo('TH 65019 DYA1W7C')).toBe('TH65019DYA1W7C'); // split by OCR
    expect(extractParcelNo('โทร 0812345678 · 20261209')).toBeNull();
    expect(extractParcelNo('SAM1VFKD36')).toBeNull(); // dispatch-slip bar number
    expect(isParcelNo('NR612010545192376')).toBe(false); // order number on the same label
    expect(extractParcelNo('TH65O19DYA1W7C')).toBe('TH65019DYA1W7C'); // O read for 0 in the digit part
    expect(extractParcelNo('TH65019 DYA1W7C')).toBe('TH65019DYA1W7C');
    // A label never fills in the plate.
    expect(resultFromText('บร7865(เพชรบุรี)\nTH65019DYA1W7C', 0.9, 'parcel')).toMatchObject({ plate: null, parcelNo: 'TH65019DYA1W7C' });
    // The phone's barcode/QR reader returned "tH65019DYA1W7c" on the real label.
    expect(parcelFromCode('tH65019DYA1W7c')).toBe('TH65019DYA1W7C');
    expect(parcelFromCode('https://example.com/track?no=TH65019DYA1W7C')).toBe('TH65019DYA1W7C');
  });

  it('compares barcode, QR and printed text', () => {
    const A = 'TH65019DYA1W7C';
    const B = 'TH65019DYA1W7D';
    expect(reconcileParcel({ barcode: A, qr: A })).toEqual({ value: A, check: 'ok' });
    expect(reconcileParcel({ barcode: A, qr: null, ocr: A })).toEqual({ value: A, check: 'ok' });
    expect(reconcileParcel({ ocr: A })).toEqual({ value: A, check: 'single' });
    expect(reconcileParcel({ barcode: A, qr: A, ocr: B })).toEqual({ value: A, check: 'conflict' }); // majority
    expect(reconcileParcel({ barcode: A, ocr: B })).toEqual({ value: A, check: 'conflict' }); // tie: barcode
    expect(reconcileParcel({})).toEqual({ value: null, check: 'missing' });
    // Barcode / QR carry a checksum: one of them alone is enough.
    expect(reconcileParcel({ qr: A })).toEqual({ value: A, check: 'ok' });
    expect(reconcileParcel({ barcode: A, ocr: null })).toEqual({ value: A, check: 'ok' });
  });

  it('OCR look-alike misreads confirm the code instead of conflicting (real Flash labels PF-003495/3494)', () => {
    const qr = 'TH44019EB6JA4A';
    expect(looksLikeSameParcel('TH44019EB6JAAA', qr)).toBe(true); // 4 read as A
    expect(looksLikeSameParcel('TH44O19EB6JA4A', qr)).toBe(true); // 0 read as O
    expect(looksLikeSameParcel('TH44019EB6JA4B', qr)).toBe(false); // A vs B: different
    expect(looksLikeSameParcel('TH44019EB6JA4', qr)).toBe(false); // length differs
    expect(looksLikeSameParcel('THA4O19E86JAAA', qr)).toBe(false); // too many changes (4)
    expect(reconcileParcel({ qr, ocr: 'TH44019EB6JAAA' })).toEqual({ value: qr, check: 'ok' });
    expect(reconcileParcel({ barcode: qr, qr: null, ocr: 'TH44019EB6JAAA' })).toEqual({ value: qr, check: 'ok' });
    // OCR alone with a look-alike error stays for a person to check.
    expect(reconcileParcel({ ocr: 'TH44019EB6JAAA' })).toEqual({ value: 'TH44019EB6JAAA', check: 'single' });
    // A real different number still conflicts.
    expect(reconcileParcel({ qr, ocr: 'TH61089DZYXD3A' }).check).toBe('conflict');
  });

  it('reads the real Flash waybill sample (number printed 4 times, order no. and sort code ignored)', () => {
    const text = [
      'TH65019DYA1W7C   TH65019DYA1W7C',
      '13B-21920-00',
      'TH65019DYA1W7C',
      'DST Virtual_OS-BPL2-Return Warehouse',
      'ผู้ส่ง อภิเษฐ์ 0801604156 299/43ม.12 Thailand กระบี่ 81000',
      'ผู้รับ FY 094****113',
      'D08 9 BG',
      'Order No.: NR612010545192376',
      'Pickup: 2026-12-08 10:04:01 0.21kg/10*14*6 Print: 2026-12-08 10:04:02',
      'TH65019DYA1W7C',
    ].join('\n');
    expect(extractParcelNo(text)).toBe('TH65019DYA1W7C');
    expect(extractParcelNo('Order No.: NR612010545192376\n13B-21920-00\n0801604156\n2026-12-08')).toBeNull();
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
  let printed = 'TH65019DYA1W7C';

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
    printed = 'TH65019DYA1W7C';
    setVisionOverride(async (_env, _src, kind) => {
      visionCalls.push(kind ?? 'plate');
      return resultFromText(`${printed}\n13B-21920-00\nOrder No.: NR612010545192376\nบร7865(เพชรบุรี)`, 0.9, kind);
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

  async function captureRound(field: Client, parcelCodes?: { barcode?: string | null; qr?: string | null }, manualParcelNo?: string) {
    const wf = await getCurrentWorkflow(testEnv);
    const round = rid();
    let roundId = '';
    for (const [i, step] of wf.steps.entries()) {
      const b = await field.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
      roundId = b.body.round.id;
      const d = await putToDrive(field, b.body.uploads.display.url);
      const o = b.body.uploads.original ? await putToDrive(field, b.body.uploads.original.url) : null;
      await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o, parcelCodes: i === 0 ? parcelCodes : undefined, manualParcelNo: i === 0 ? manualParcelNo : undefined });
    }
    return roundId;
  }
  const round = (id: string) => testEnv.DB.prepare(`SELECT * FROM rounds WHERE id = ?`).bind(id).first<any>();

  it('barcode + QR agree on the phone: saved, no OCR call spent', async () => {
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client, { barcode: 'tH65019DYA1W7c', qr: 'tH65019DYA1W7c' });
    expect(visionCalls).toEqual([]);
    expect(await round(r)).toMatchObject({ parcel_no: 'TH65019DYA1W7C', parcel_check: 'ok', parcel_no_source: 'auto' });
  });

  it('QR only (barcode missed): trusted, no OCR call spent', async () => {
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client, { barcode: null, qr: 'TH65019DYA1W7C' });
    expect(visionCalls).toEqual([]);
    expect(await round(r)).toMatchObject({ parcel_no: 'TH65019DYA1W7C', parcel_check: 'ok' });
  });

  it('nothing decoded on the phone: OCR reads it (needs a check), never touches the plate; search and edit by hand', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client, { barcode: null, qr: null });
    expect(visionCalls).toEqual(['parcel']);
    expect(await round(r)).toMatchObject({ parcel_no: 'TH65019DYA1W7C', parcel_check: 'single', plate_text: null });

    const q = (s: string) => admin.json('GET', `/api/admin/sets?status=all&q=${encodeURIComponent(s)}&operatorId=${op.user.id}`);
    expect((await q('TH65019')).body.total).toBe(1); // starts with
    expect((await q('a1w7c')).body.total).toBe(1); // ends with, any case
    const row = (await q('TH65019')).body.rows[0];
    expect(row).toMatchObject({ parcelNo: 'TH65019DYA1W7C', parcelCheck: 'single', parcelReads: { barcode: null, ocr: 'TH65019DYA1W7C' } });

    const put = await admin.json('PUT', `/api/admin/sets/${r}/parcel`, { parcelNo: 'th65019dya1w7x' });
    expect(put.body.parcelNo).toBe('TH65019DYA1W7X');
    await recordParcelReads(testEnv, r, { ocr: 'TH65019DYA1W7C' });
    expect(await round(r)).toMatchObject({ parcel_no: 'TH65019DYA1W7X', parcel_no_source: 'manual' }); // typed by hand wins
  });

  it('sources disagree → flagged for a person; nothing read → flagged too', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const op = await loggedIn('field', 'operator');
    printed = 'TH65019DYA1W8C';
    const r1 = await captureRound(op.client, { barcode: 'TH65019DYA1W7C', qr: 'TH65019DYA1W8C' });
    expect(await round(r1)).toMatchObject({ parcel_no: 'TH65019DYA1W8C', parcel_check: 'conflict' }); // QR + OCR outvote the barcode

    printed = 'no number here';
    const r2 = await captureRound(op.client);
    expect(await round(r2)).toMatchObject({ parcel_no: null, parcel_check: 'missing' });

    const flagged = await admin.json('GET', `/api/admin/sets?status=all&plate=parcelcheck&operatorId=${op.user.id}`);
    expect(flagged.body.total).toBe(2);
    // Fixed by hand → no longer flagged.
    await admin.json('PUT', `/api/admin/sets/${r1}/parcel`, { parcelNo: 'TH65019DYA1W7C' });
    expect((await admin.json('GET', `/api/admin/sets?status=all&plate=parcelcheck&operatorId=${op.user.id}`)).body.total).toBe(1);
  });

  it('QR unreadable and the operator typed the number ("พิมพ์เลขพัสดุเอง"): saved as typed, no OCR call spent', async () => {
    const op = await loggedIn('field', 'operator');
    const r = await captureRound(op.client, { barcode: null, qr: null }, ' th01179erbf ');
    expect(visionCalls).toEqual([]);
    expect(await round(r)).toMatchObject({ parcel_no: 'TH01179ERBF', parcel_no_source: 'manual', parcel_check: 'ok' });
    // A later OCR result never replaces it.
    await recordParcelReads(testEnv, r, { ocr: 'TH65019DYA1W7C' });
    expect(await round(r)).toMatchObject({ parcel_no: 'TH01179ERBF', parcel_no_source: 'manual' });
  });
});
