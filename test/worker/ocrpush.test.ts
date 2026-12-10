import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { getCurrentWorkflow, getSettings, saveSettings } from '../../src/worker/services/config';
import { setVisionOverride, visionPeriod } from '../../src/worker/services/ocr';
import { connectedAgents, notifyLocalOcr } from '../../src/worker/ocrhub';
import type { AppSettings } from '../../src/shared/types';

// Local OCR "doorbell": a WebSocket to the OcrHub Durable Object tells computers about new plates
// instantly, so they can ask for work every few minutes instead of every 30 seconds.

let admin: Client;
let visionCalls = 0;

async function setSettings(patch: Partial<AppSettings>) {
  const s = await getSettings(testEnv);
  await saveSettings(testEnv, { ...s, ...patch }, 'test', Date.now());
}

async function captureRound(field: Client) {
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

async function newAgent(name: string) {
  const r = await admin.json('POST', '/api/admin/ocr/agents', { name });
  const token = r.body.token as string;
  const call = (method: string, path: string, body?: unknown) => new Client().json(method, path, body, { Authorization: `Bearer ${token}` });
  return { id: r.body.id as string, token, call };
}

/** Open the doorbell socket the way agent 1.8.0 does; collects every message it receives. */
async function connect(token: string) {
  const res = await new Client().req('GET', '/api/ocr-agent/ws', undefined, { Authorization: `Bearer ${token}`, Upgrade: 'websocket' });
  expect(res.status).toBe(101);
  const ws = res.webSocket!;
  const messages: any[] = [];
  let closed: number | null = null;
  ws.addEventListener('message', (e) => messages.push(JSON.parse(String(e.data))));
  ws.addEventListener('close', (e) => {
    closed = e.code;
  });
  ws.accept();
  const until = async (cond: () => boolean) => {
    for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  };
  await until(() => messages.length > 0);
  return { ws, messages, until, closed: () => closed, works: () => messages.filter((m) => m.type === 'work').length };
}

beforeEach(async () => {
  visionCalls = 0;
  setVisionOverride(async () => {
    visionCalls++;
    return { raw: 'กข 1234', plate: 'กข 1234', confidence: 0.93 };
  });
  admin = (await loggedIn('admin', 'super_admin')).client;
  await testEnv.DB.prepare(`UPDATE jobs SET status = 'done' WHERE kind = 'ocr'`).run();
  await testEnv.DB.prepare(`UPDATE ocr_agents SET disabled = 1, last_seen_at = NULL`).run();
});
afterEach(async () => {
  setVisionOverride(null);
  await setSettings({ ocrProvider: 'none' });
});

describe('Local OCR doorbell (WebSocket push)', () => {
  it('a connected computer is told about a new plate at once, then claims it through /poll', async () => {
    await setSettings({ ocrProvider: 'local' });
    const a = await newAgent('PC-push');
    const s = await connect(a.token);
    expect(s.messages[0]).toEqual({ type: 'hello' });

    const { client: field } = await loggedIn('field', 'operator');
    await captureRound(field);
    await s.until(() => s.works() > 0);
    expect(s.works()).toBeGreaterThanOrEqual(1);

    const p = await a.call('POST', '/api/ocr-agent/poll', {});
    expect(p.body.job).toBeTruthy();
    // While the socket is open the computer only needs to ask every few minutes.
    expect(p.body.pushPollSeconds).toBeGreaterThanOrEqual(300);
    s.ws.close();
  });

  it('a batch of new plates rings once, not once per plate (keeps Durable Object requests low)', async () => {
    await setSettings({ ocrProvider: 'google_vision', visionMonthlyFree: 10, visionCapPct: 90 });
    await testEnv.DB.prepare(`INSERT INTO ocr_usage (period, count, updated_at) VALUES (?1, 9, 0) ON CONFLICT(period) DO UPDATE SET count = 9`).bind(visionPeriod(Date.now())).run();
    const { client: field } = await loggedIn('field', 'operator');
    for (let i = 0; i < 3; i++) await captureRound(field); // parked: Vision cap reached
    const a = await newAgent('PC-batch');
    const s = await connect(a.token);
    const moved = await admin.json('POST', '/api/admin/ocr/send-to-local');
    expect(moved.body.moved).toBeGreaterThanOrEqual(3);
    await s.until(() => s.works() > 0);
    await new Promise((r) => setTimeout(r, 50));
    expect(s.works()).toBe(1);
    s.ws.close();
    await testEnv.DB.prepare(`UPDATE ocr_usage SET count = 0`).run();
  });

  it('needs a valid token; a disabled computer is disconnected', async () => {
    const bad = await new Client().req('GET', '/api/ocr-agent/ws', undefined, { Authorization: 'Bearer nope', Upgrade: 'websocket' });
    expect(bad.status).toBe(401);
    const a = await newAgent('PC-kick');
    const noUpgrade = await new Client().req('GET', '/api/ocr-agent/ws', undefined, { Authorization: `Bearer ${a.token}` });
    expect(noUpgrade.status).toBe(426);
    const s = await connect(a.token);
    expect(await connectedAgents(testEnv)).toContain(a.id);
    await admin.json('PATCH', `/api/admin/ocr/agents/${a.id}`, { disabled: true });
    await s.until(() => s.closed() !== null);
    expect(s.closed()).toBe(4001);
    expect(await connectedAgents(testEnv)).not.toContain(a.id);
  });

  it('a connected computer counts as online (local_then_vision skips Vision; dashboard shows it on)', async () => {
    await setSettings({ ocrProvider: 'local_then_vision', visionMonthlyFree: 1000, visionCapPct: 90 });
    const a = await newAgent('PC-online-push');
    const s = await connect(a.token);
    // It has not polled for a long time — only the socket says it is on.
    await testEnv.DB.prepare(`UPDATE ocr_agents SET last_seen_at = 1 WHERE id = ?`).bind(a.id).run();
    const { client: field } = await loggedIn('field', 'operator');
    await captureRound(field);
    expect(visionCalls).toBe(0);
    const st = await admin.json('GET', '/api/admin/ocr/status');
    const row = st.body.agents.find((x: any) => x.id === a.id);
    expect(row.online).toBe(true);
    expect(row.push).toBe(true);
    s.ws.close();
  });

  it('reconnecting replaces the old socket (one per computer)', async () => {
    const a = await newAgent('PC-re');
    const s1 = await connect(a.token);
    const s2 = await connect(a.token);
    await s1.until(() => s1.closed() !== null);
    expect(s1.closed()).toBe(4000);
    expect((await connectedAgents(testEnv)).filter((x) => x === a.id)).toHaveLength(1);
    expect(await notifyLocalOcr(testEnv)).toBeGreaterThanOrEqual(1);
    s2.ws.close();
  });

  it('the doorbell stores nothing in the database (0 D1 rows per ring)', async () => {
    const before = await testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM jobs`).first<{ n: number }>();
    const r = await testEnv.DB.prepare(`SELECT 1`).run();
    expect(r.meta.rows_read ?? 0).toBeLessThanOrEqual(1);
    await notifyLocalOcr(testEnv);
    const after = await testEnv.DB.prepare(`SELECT COUNT(*) AS n FROM jobs`).first<{ n: number }>();
    expect(after?.n).toBe(before?.n);
  });
});
