import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { meteredEnv } from './d1meter';
import { getCurrentWorkflow } from '../../src/worker/services/config';
import { scheduled } from '../../src/worker/services/maintenance';
import { sendToCity } from '../../src/worker/services/city';
import type { Env } from '../../src/worker/env';

/** Totals sent to "เมืองงาน BPL" (another website): after each finished set and with the cron. */
const KEY = 'k'.repeat(64);
const URL_ = 'https://city.example';
const env = { ...testEnv, CITY_URL: URL_, CITY_KEY: KEY } as Env;
const LIGHT_KEYS = ['alerts', 'at', 'complete', 'd1', 'date', 'drive', 'exports', 'lastSetAt', 'missing', 'ocrComputers', 'ocrOnline', 'ocrWaiting', 'online', 'total', 'weather'];
const BACKLOG_KEYS = ['aaa', 'at', 'customer', 'days', 'matched', 'none', 'noPlate', 'pmd', 'unmatched'].sort();

let calls: { url: string; init: RequestInit; body: any }[] = [];
let answer: (init: RequestInit) => Response | Promise<Response>;
let warned: string[] = [];
let field: Client;

beforeAll(async () => {
  field = (await loggedIn('field', 'operator')).client;
});
beforeEach(async () => {
  await testEnv.DB.prepare(`DELETE FROM settings WHERE key = 'palace_backlog'`).run();
  calls = [];
  warned = [];
  answer = () => Response.json({ ok: true });
  vi.stubGlobal('fetch', async (u: string, init: RequestInit) => {
    calls.push({ url: String(u), init, body: JSON.parse(String(init.body)) });
    return answer(init);
  });
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void warned.push(a.map(String).join(' ')));
});
afterEach(() => {
  field.env = testEnv;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function finishSet(c: Client) {
  const wf = await getCurrentWorkflow(testEnv);
  const round = rid();
  let roundId = '';
  for (const step of wf.steps) {
    const b = await c.json('POST', '/api/field/images/begin', { clientRoundId: round, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    const d = await putToDrive(c, b.body.uploads.display.url);
    const o = b.body.uploads.original ? await putToDrive(c, b.body.uploads.original.url) : null;
    await c.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: d, originalFileId: o });
  }
  const r = await c.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
  return { roundId, status: r.status };
}

describe('totals sent to the city', () => {
  it('does nothing, and reads nothing, until both secrets are set', async () => {
    for (const half of [{}, { CITY_URL: URL_ }, { CITY_KEY: KEY }]) {
      const m = meteredEnv({ ...testEnv, ...half } as Env);
      await sendToCity(m.env, { backlog: true });
      expect(m.meter.log).toHaveLength(0);
    }
    expect(calls).toHaveLength(0);
  });

  it('a finished set sends today\'s totals once, without the 30-day part', async () => {
    field.env = env;
    const { roundId, status } = await finishSet(field);
    expect(status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${URL_}/api/ingest/vehicle-photos`);
    expect(calls[0].init.method).toBe('POST');
    const h = new Headers(calls[0].init.headers);
    expect(h.get('Authorization')).toBe(`Bearer ${KEY}`);
    expect(h.get('Content-Type')).toBe('application/json');
    expect(Object.keys(calls[0].body)).toEqual(['light']);
    expect(Object.keys(calls[0].body.light).sort()).toEqual(LIGHT_KEYS);
    expect(calls[0].body.light.total).toBe(1);

    // The phone repeating "done" changes nothing, so nothing is sent again.
    await field.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
    expect(calls).toHaveLength(1);
  });

  it('the cron sends both parts, totals only', async () => {
    await scheduled(env);
    expect(calls).toHaveLength(1);
    expect(Object.keys(calls[0].body).sort()).toEqual(['backlog', 'light']);
    expect(Object.keys(calls[0].body.backlog).sort()).toEqual(BACKLOG_KEYS);
    expect(JSON.stringify(calls[0].body)).not.toContain('Test operator');
  });

  it('counts the 30 days again at most once an hour, but sends them every time', async () => {
    const t0 = Date.now();
    await sendToCity(env, { backlog: true }, t0);
    await sendToCity(env, { backlog: true }, t0 + 45 * 60_000);
    await sendToCity(env, { backlog: true }, t0 + 61 * 60_000);
    expect(calls.map((c) => c.body.backlog.at)).toEqual([t0, t0, t0 + 61 * 60_000]);
  });

  it('a slash at the end of CITY_URL is fine', async () => {
    await sendToCity({ ...env, CITY_URL: `${URL_}/` }, { backlog: false });
    expect(calls[0].url).toBe(`${URL_}/api/ingest/vehicle-photos`);
  });

  it('a city that is down or says no never breaks finishing a set, and the key is not logged', async () => {
    field.env = env;
    answer = () => {
      throw new Error('offline');
    };
    expect((await finishSet(field)).status).toBe(200);
    answer = () => Response.json({ error: 'bad_key' }, { status: 401 });
    expect((await finishSet(field)).status).toBe(200);
    expect(warned.join('\n')).toContain('401');
    expect(warned.join('\n')).not.toContain(KEY);
  });

  it('never follows a redirect (the key must not travel to another address)', async () => {
    await sendToCity(env, { backlog: false });
    expect(calls[0].init.redirect).toBe('manual');
  });

  it('gives up after 5 seconds', async () => {
    answer = (init) => new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    const start = Date.now();
    await sendToCity(env, { backlog: false });
    expect(Date.now() - start).toBeGreaterThanOrEqual(4500);
    expect(Date.now() - start).toBeLessThan(8000);
  });
});
