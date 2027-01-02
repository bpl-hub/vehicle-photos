import { describe, expect, it } from 'vitest';
import { loggedIn, testEnv } from './helpers';
import { getSettings, saveSettings } from '../../src/worker/services/config';
import { sendReturnDueNow, sendReturnDueSummary } from '../../src/worker/services/returndue';
import { returnDue } from '../../src/shared/returndue';
import { bangkokToUtc } from '../../src/shared/time';

const at = (date: string, time = '10:00:00') => bangkokToUtc(date, time);

describe('กำหนดคืน: the rule', () => {
  it('due 20 calendar days after the start day, over from the day after', () => {
    const startedAt = at('2026-12-05', '23:50:00');
    expect(returnDue({ startedAt }, at('2026-12-05', '23:55:00'))).toEqual({ state: 'left', days: 20, dueDate: '2026-12-25' });
    expect(returnDue({ startedAt }, at('2026-12-25', '23:59:59'))).toMatchObject({ state: 'left', days: 0 });
    expect(returnDue({ startedAt }, at('2026-12-26', '00:00:00'))).toMatchObject({ state: 'over', days: 1 });
  });

  it('stops on the agreed statuses only', () => {
    const s = { startedAt: at('2026-12-01') };
    const now = at('2026-12-30');
    for (const x of [{ workStatus: 'return_aaa' }, { workStatus: 'return_customer' }, { matchCheck: 'matched' }]) expect(returnDue({ ...s, ...x }, now).state).toBe('stopped');
    for (const x of [{ workStatus: 'pmd_review' }, { matchCheck: 'unmatched' }]) expect(returnDue({ ...s, ...x }, now).state).toBe('over');
    expect(returnDue({ ...s, returnDropAt: now }, now).state).toBe('dropped');
  });
});

describe('กำหนดคืน: button and Telegram summary', () => {
  it('button needs the switch and an overdue set; summary once a morning, pending sets only', async () => {
    const { client: admin, user } = await loggedIn('admin', 'super_admin');
    const wfId = (await admin.json('POST', '/api/admin/workflows', { name: 'NODATA' })).body.id;
    const now = at('2026-12-30', '08:05:00');
    let seq = 1000;
    const insert = (id: string, startedAt: number, extra: Record<string, unknown> = {}) => {
      const row: Record<string, unknown> = {
        id, seq: seq++, public_id: `PF-${id}`, client_round_id: id, operator_id: user.id, started_at: startedAt, op_date: '2026-12-01', started_at_source: 'server', status: 'finalized',
        unknown_label: 'x', workflow_version_id: 1, required_count: 1, created_at: startedAt, updated_at: startedAt, workflow_id: wfId, parcel_no: `TH${id}`, ...extra,
      };
      const keys = Object.keys(row);
      return testEnv.DB.prepare(`INSERT INTO rounds (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...Object.values(row)).run();
    };
    // The button uses the real clock: "old" is long past due, "fresh" started now.
    await insert('old', Date.now() - 30 * 86400_000, { work_status: 'pmd_review' });
    await insert('fresh', Date.now());
    const url = (id: string) => `/api/admin/sets/${id}/return-drop`;
    expect((await admin.json('PUT', url('old'), { dropped: true })).status).toBe(400); // switch off
    expect((await admin.json('PATCH', `/api/admin/workflows/${wfId}`, { returnDueEnabled: true })).status).toBe(200);
    expect((await admin.json('PUT', url('fresh'), { dropped: true })).status).toBe(400);
    const { client: reviewer, user: rev } = await loggedIn('admin', 'reviewer');
    expect((await reviewer.json('PUT', url('old'), { dropped: true })).body).toMatchObject({ returnDropByName: rev.displayName });
    const rows = (await admin.json('GET', `/api/admin/sets?status=all&workflowId=${wfId}`)).body.rows;
    expect(rows.find((r: any) => r.id === 'old')).toMatchObject({ returnDropByName: rev.displayName });
    expect((await reviewer.json('PUT', url('old'), { dropped: false })).body.returnDropAt).toBeNull();
    await testEnv.DB.prepare(`DELETE FROM rounds WHERE id IN ('old', 'fresh')`).run();

    await insert('over4', at('2026-12-05'));
    await insert('over1', at('2026-12-09', '23:59:59'));
    await insert('duetoday', at('2026-12-10', '00:00:00'));
    await insert('aaa', at('2026-12-01'), { work_status: 'return_aaa' });
    await insert('ok', at('2026-12-01'), { match_check: 'matched' });
    await insert('done', at('2026-12-01'), { return_drop_at: now });
    await insert('gone', at('2026-12-01'), { removed_at: now });
    expect((await reviewer.json('POST', '/api/admin/return-due/send')).status).toBe(400); // no chat set up
    const s = await getSettings(testEnv);
    await saveSettings(testEnv, { ...s, alertTelegramChatId: '-100123' }, 'test', now);
    const sent: string[] = [];
    const run = (t: number) => sendReturnDueSummary(testEnv, { now: t, send: async (_e, _c, text) => void sent.push(text) });

    expect(await run(at('2026-12-30', '07:59:00'))).toBe(false);
    await expect(sendReturnDueSummary(testEnv, { now, send: async () => { throw new Error('down'); } })).rejects.toThrow('down');
    expect(await run(now)).toBe(true); // tried again after a failed send
    expect(await run(now + 15 * 60_000)).toBe(false); // once a day
    expect(sent).toEqual(['⚠️ NODATA ครบกำหนด ให้ลงจุดรับคืน 2 ชิ้น\nTHover4 · เกิน 5 วัน\nTHover1 · เกิน 1 วัน\n— Vehicle Photos']);
    // Button: same message again at any hour, and the daily mark is untouched.
    const evening = at('2026-12-30', '20:00:00');
    expect(await sendReturnDueNow(testEnv, { now: evening, send: async (_e, _c, text) => void sent.push(text) })).toBe(2);
    expect(sent[1]).toBe(sent[0]);
    expect(await run(at('2026-12-31', '08:00:00'))).toBe(true);
    await expect(sendReturnDueNow(testEnv, { now, send: async () => { throw new Error('Telegram 500'); } })).rejects.toThrow('ส่งเข้า Telegram ไม่สำเร็จ');
  });
});
