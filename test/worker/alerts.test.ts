import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loggedIn, testEnv } from './helpers';
import { getSettings, saveSettings } from '../../src/worker/services/config';
import { acknowledgeAlert, activeAlerts, checkAlerts, levelFor, nextState, OCR_DOWN_AFTER_MS } from '../../src/worker/services/alerts';
import type { Env } from '../../src/worker/env';
import type { AppSettings } from '../../src/shared/types';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 11, 3, 0, 0); // 10:00 in Thailand

async function setSettings(patch: Partial<AppSettings>) {
  const s = await getSettings(testEnv);
  await saveSettings(testEnv, { ...s, ...patch }, 'test', Date.now());
}

/** Fake Cloudflare analytics answer. */
function analytics(reads: number, writes: number): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: reads, rowsWritten: writes } }] }] } } }), {
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
}

const cfEnv = { ...testEnv, CF_ANALYTICS_KEY: 'k', CF_ACCOUNT_ID: 'acc' } as Env;

describe('alert levels', () => {
  it('50 / 70 / 90 / 100 %', () => {
    expect([10, 50, 69.9, 70, 95, 100, 130].map(levelFor)).toEqual([0, 50, 50, 70, 90, 100, 100]);
  });

  it('sends when the level rises, repeats urgent ones every 30 min until acknowledged, and once when it clears', () => {
    const a = nextState(undefined, 'd1_read', 50, {}, T0);
    expect(a.notify).toBe('raise');
    const b = nextState(a.state, 'd1_read', 50, {}, T0 + 15 * MIN);
    expect(b.notify).toBeNull(); // same level, not urgent
    const c = nextState(b.state, 'd1_read', 90, {}, T0 + 30 * MIN);
    expect(c.notify).toBe('raise');
    expect(nextState(c.state, 'd1_read', 90, {}, T0 + 45 * MIN).notify).toBeNull();
    expect(nextState(c.state, 'd1_read', 90, {}, T0 + 61 * MIN).notify).toBe('repeat');
    const acked = { ...c.state, ackedAt: T0 + 40 * MIN };
    expect(nextState(acked, 'd1_read', 90, {}, T0 + 61 * MIN).notify).toBeNull();
    // A higher level needs a new acknowledgement.
    const up = nextState(acked, 'd1_read', 100, {}, T0 + 62 * MIN);
    expect(up.notify).toBe('raise');
    expect(up.state.ackedAt).toBeNull();
    expect(nextState(up.state, 'd1_read', 0, {}, T0 + 70 * MIN).notify).toBe('clear');
    // New quota day (07:00 Thailand) at 50 % again: a fresh warning, no "back to normal".
    expect(nextState(up.state, 'd1_read', 50, {}, T0 + DAYMS, true).notify).toBe('raise');
    expect(nextState(up.state, 'd1_read', 0, {}, T0 + DAYMS, true).notify).toBeNull();
  });
});
const DAYMS = 86400_000;

describe('checkAlerts (15-minute cron)', () => {
  let sent: string[] = [];
  const send = async (_e: Env, _chat: string, text: string) => void sent.push(text);
  beforeEach(async () => {
    sent = [];
    await testEnv.DB.prepare(`DELETE FROM alert_state`).run();
    await setSettings({ alertTelegramChatId: '-1001234567890', ocrProvider: 'none' });
  });
  afterEach(async () => {
    await setSettings({ alertTelegramChatId: '', ocrProvider: 'none' });
    await testEnv.DB.prepare(`UPDATE ocr_agents SET disabled = 1`).run();
  });

  it('6. D1 reads / writes: warns at 70 %, then 90 % every 30 min until "รับทราบ"; no personal data', async () => {
    await checkAlerts(cfEnv, { now: T0, fetcher: analytics(3_600_000, 10_000), send });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('D1 แถวอ่าน');
    expect(sent[0]).toContain('3,600,000 / 5,000,000 (72%)');
    expect(sent[0]).toContain('07:00');

    await checkAlerts(cfEnv, { now: T0 + 15 * MIN, fetcher: analytics(4_600_000, 95_000), send });
    expect(sent).toHaveLength(3); // reads 90 %, writes 90 %
    await checkAlerts(cfEnv, { now: T0 + 30 * MIN, fetcher: analytics(4_650_000, 95_500), send });
    expect(sent).toHaveLength(3);
    await acknowledgeAlert(testEnv, 'd1_read', T0 + 35 * MIN);
    await checkAlerts(cfEnv, { now: T0 + 46 * MIN, fetcher: analytics(4_700_000, 96_000), send });
    expect(sent).toHaveLength(4); // only the writes reminder: reads were acknowledged
    expect(sent[3]).toContain('แถวเขียน');

    const shown = await activeAlerts(testEnv);
    expect(shown.map((a) => [a.key, a.level, a.acked])).toEqual(
      expect.arrayContaining([
        ['d1_read', 90, true],
        ['d1_write', 90, false],
      ]),
    );
    // New UTC day: counters reset, nothing to warn about.
    await checkAlerts(cfEnv, { now: T0 + DAYMS, fetcher: analytics(1000, 10), send });
    expect((await activeAlerts(testEnv)).filter((a) => a.key.startsWith('d1'))).toEqual([]);
    expect(sent).toHaveLength(4);
  });

  it('without the Cloudflare key the D1 check is skipped quietly', async () => {
    await checkAlerts(testEnv, { now: T0, fetcher: analytics(5_000_000, 0), send });
    expect((await activeAlerts(testEnv)).filter((a) => a.key.startsWith('d1'))).toEqual([]);
  });

  it('7. Google Drive almost full', async () => {
    await testEnv.DB.prepare(`INSERT INTO demo_drive_files (id, name, mime_type, size, created_at) VALUES ('big-alert', 'big', 'image/jpeg', ?, ?)`)
      .bind(Math.round(14 * 1024 ** 3), T0)
      .run();
    try {
      await checkAlerts(testEnv, { now: T0, send });
      const a = (await activeAlerts(testEnv)).find((x) => x.key === 'drive');
      expect(a?.level).toBe(90);
      expect(sent[0]).toContain('Google Drive');
    } finally {
      await testEnv.DB.prepare(`DELETE FROM demo_drive_files WHERE id = 'big-alert'`).run();
    }
  });

  it('9. every Local OCR computer offline for 30 min: one alert, then "back online"', async () => {
    await setSettings({ ocrProvider: 'local' });
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const created = await admin.json('POST', '/api/admin/ocr/agents', { name: 'PC-alert' });
    expect(created.status).toBe(200);
    const now = Date.now();
    await testEnv.DB.prepare(`UPDATE ocr_agents SET disabled = 1 WHERE name != 'PC-alert'`).run();
    await testEnv.DB.prepare(`UPDATE ocr_agents SET last_seen_at = ? WHERE name = 'PC-alert'`).bind(now - 10 * MIN).run();
    await checkAlerts(testEnv, { now, send });
    expect(sent).toEqual([]); // offline only 10 minutes
    await checkAlerts(testEnv, { now: now - 10 * MIN + OCR_DOWN_AFTER_MS + MIN, send });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Local OCR ออฟไลน์หมด');
    // Shown on the dashboard through the presence ping.
    const ping = await admin.json('GET', '/api/admin/ping');
    expect(ping.body.alerts.map((a: any) => a.key)).toContain('ocr_down');
    // Back online.
    const later = now + 40 * MIN;
    await testEnv.DB.prepare(`UPDATE ocr_agents SET last_seen_at = ? WHERE name = 'PC-alert'`).bind(later).run();
    await checkAlerts(testEnv, { now: later, send });
    expect(sent[1]).toContain('กลับมาออนไลน์');
    expect((await activeAlerts(testEnv)).find((a) => a.key === 'ocr_down')).toBeUndefined();
  });

  it('settings: only Super Admin sets the chat id; reviewers get no alerts in the ping', async () => {
    const { client: admin } = await loggedIn('admin', 'admin');
    expect((await admin.json('PUT', '/api/admin/alerts/config', { chatId: '-100123' })).status).toBe(403);
    const { client: sa } = await loggedIn('admin', 'super_admin');
    expect((await sa.json('PUT', '/api/admin/alerts/config', { chatId: 'not a chat' })).status).toBe(400);
    const ok = await sa.json('PUT', '/api/admin/alerts/config', { chatId: '-1009876543210' });
    expect(ok.body.setup).toMatchObject({ chatId: '-1009876543210', telegram: false });
    const { client: reviewer } = await loggedIn('admin', 'reviewer');
    expect((await reviewer.json('GET', '/api/admin/ping')).body.alerts).toBeUndefined();
  });
});
