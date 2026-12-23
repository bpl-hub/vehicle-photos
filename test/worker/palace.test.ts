import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Client, createUser, loggedIn, putToDrive, rid, testEnv } from './helpers';
import { meteredEnv } from './d1meter';
import { getCurrentWorkflow } from '../../src/worker/services/config';
import { BACKLOG_DAYS, palaceBacklog, palaceLight } from '../../src/worker/services/palace';
import { bangkokDate } from '../../src/shared/time';
import type { Env } from '../../src/worker/env';

/** "วังจิ๋ว ออฟฟิศ" (docs/ideas/office-animation.md): totals for the 3D palace + other screens with a view-only code. */

const DAY = 86400_000;
const KEY = btoa('k'.repeat(32));
const keyed = { ...testEnv, TOKEN_ENC_KEY: KEY } as Env;

let boss: Client;
let admin: Client;
let reviewer: Client;
let templateId = '';

async function captureRound(c: Client) {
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
  await c.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: 'k' });
  return roundId;
}

interface CloneOpts { startedAt?: number; finalizedAt?: number; uploaded?: number; plate?: string | null; work?: string; match?: string; wf?: string; hidden?: boolean; removed?: boolean }
async function cloneSet(o: CloneOpts = {}) {
  const id = rid();
  const at = o.startedAt ?? Date.now();
  await testEnv.DB.prepare(
    `INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
       status, finalized_at, required_count, active_count, uploaded_count, plate_text, plate_source, ocr_status, unknown_label, folder_status, updated_at,
       workflow_id, work_status, match_check, hidden_at, removed_at)
     SELECT ?1, (SELECT MAX(seq) + 1 FROM rounds), 'T-' || ?1, 'c-' || ?1, operator_id, workflow_version_id, ?2, started_at_source, ?2, op_date,
       'finalized', ?3, required_count, active_count, COALESCE(?4, uploaded_count), ?5, 'manual', 'done', unknown_label, folder_status, ?2,
       ?6, ?7, ?8, ?9, ?10
     FROM rounds WHERE id = ?11`,
  )
    .bind(id, at, o.finalizedAt ?? at, o.uploaded ?? null, o.plate === undefined ? 'กข 1234' : o.plate, o.wf ?? 'default', o.work ?? null, o.match ?? null, o.hidden ? at : null, o.removed ? at : null, templateId)
    .run();
  return id;
}

const setAlert = (key: string, level: number, value: unknown) =>
  testEnv.DB.prepare(`INSERT INTO alert_state (key, level, value, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(key) DO UPDATE SET level = ?2, value = ?3`)
    .bind(key, level, JSON.stringify(value), Date.now())
    .run();
const clearCache = () => testEnv.DB.prepare(`DELETE FROM settings WHERE key = 'palace_backlog'`).run();

beforeAll(async () => {
  boss = (await loggedIn('admin', 'super_admin')).client;
  admin = (await loggedIn('admin', 'admin')).client;
  reviewer = (await loggedIn('admin', 'reviewer')).client;
  templateId = await captureRound((await loggedIn('field', 'operator')).client);
  boss.env = keyed;
  // One profile that uses "สถานะงาน" + "การตรวจสอบ", one that only photographs parcel labels (never has a plate).
  const now = Date.now();
  await testEnv.DB.batch([
    testEnv.DB.prepare(`INSERT INTO workflows (id, name, sort, created_at, work_status_enabled, match_check_enabled) VALUES ('nodata', 'NODATA', 5, ?, 1, 1)`).bind(now),
    testEnv.DB.prepare(`INSERT INTO workflows (id, name, sort, created_at) VALUES ('slip', 'SLIP', 6, ?)`).bind(now),
    testEnv.DB.prepare(`INSERT INTO workflow_versions (workflow_id, steps, created_at) VALUES ('slip', ?, ?)`).bind(JSON.stringify([{ id: 'slip', ocr: true, ocrKind: 'parcel' }]), now),
  ]);
}, 60_000);

describe('GET /api/admin/palace (light)', () => {
  it('counts today, exports, people online; one person on two devices is one', async () => {
    const before = await palaceLight(testEnv);
    const last = Date.now() + 5000;
    await cloneSet({ uploaded: 0, finalizedAt: last });
    await cloneSet({ startedAt: Date.now() - 3 * DAY, finalizedAt: last + 9000 });
    const { username, password } = await createUser('operator');
    for (let i = 0; i < 2; i++) await new Client().json('POST', '/api/field/login', { username, password });
    const gone = await createUser('operator');
    await new Client().json('POST', '/api/field/login', gone);
    await testEnv.DB.prepare(`UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE user_id = ?`).bind(Date.now() - 12 * 60_000, Date.now() + 30 * DAY - 12 * 60_000, gone.user.id).run();
    const today = bangkokDate(Date.now());
    await testEnv.DB.prepare(`INSERT INTO export_usage (day, user_id, exports) VALUES (?1, 'a', 2), (?1, 'b', 3), ('2020-01-01', 'a', 50)`).bind(today).run();

    const r = await admin.json('GET', '/api/admin/palace');
    expect(r.status).toBe(200);
    expect(r.body.date).toBe(today);
    expect(r.body.total - before.total).toBe(1);
    expect(r.body.missing - before.missing).toBe(1);
    expect(r.body.lastSetAt).toBe(last);
    expect(r.body.online - before.online).toBe(1);
    expect(r.body.exports).toBe(5);
  });

  it('D1: not connected is not 0 %; yesterday (UTC) is unknown; Drive uses the stored numbers', async () => {
    const now = Date.now();
    expect((await palaceLight(testEnv)).d1).toEqual({ connected: false, read: null, write: null });
    const env = { ...testEnv, CF_ANALYTICS_KEY: 'x', CF_ACCOUNT_ID: 'y' } as Env;
    const day = new Date(now).toISOString().slice(0, 10);
    await setAlert('d1_read', 70, { used: 3_600_000, limit: 5_000_000, day });
    await setAlert('d1_write', 90, { used: 95_000, limit: 100_000, day: '2020-01-01' });
    await setAlert('drive', 90, { used: 14, limit: 15 });
    const p = await palaceLight(env, now);
    expect(p.d1).toEqual({ connected: true, read: { pct: 72, level: 70 }, write: null });
    expect(p.drive).toEqual({ pct: 93, level: 90 });
    // Only what is urgent now: the stale D1 write level is not an alarm.
    expect(p.alerts).toEqual(['drive']);
    await setAlert('ocr_down', 100, { since: now });
    expect((await palaceLight(env, now)).alerts).toEqual(['drive', 'ocr_down']);
    await testEnv.DB.prepare(`DELETE FROM alert_state`).run();
    expect((await palaceLight(env, now)).drive).toBeNull();
  });

  it('needs storage.view: reviewers and visitors are refused', async () => {
    for (const p of ['/api/admin/palace', '/api/admin/palace/backlog']) {
      expect((await reviewer.json('GET', p)).status).toBe(403);
      expect((await new Client().json('GET', p)).status).toBe(401);
      expect((await admin.json('GET', p)).status).toBe(200);
    }
  });

  it('sends totals only: no names, plates, ids or alert texts', async () => {
    const light = (await admin.json('GET', '/api/admin/palace')).body;
    expect(Object.keys(light).sort()).toEqual(['alerts', 'at', 'complete', 'd1', 'date', 'drive', 'exports', 'lastSetAt', 'missing', 'ocrComputers', 'ocrOnline', 'ocrWaiting', 'online', 'total', 'weather']);
    const backlog = (await admin.json('GET', '/api/admin/palace/backlog')).body;
    expect(JSON.stringify([light, backlog])).not.toMatch(/กข|Test |T-/);
  });

  it('does not read old sets or old sessions', async () => {
    const m = meteredEnv();
    await palaceLight(m.env);
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(60);
  });
});

describe('GET /api/admin/palace/backlog (30 days)', () => {
  it('counts follow-up work of the last 30 days, without hidden or removed sets', async () => {
    await clearCache();
    const a = await palaceBacklog(testEnv);
    await cloneSet({ wf: 'nodata', work: 'pmd_review', match: 'unmatched' });
    await cloneSet({ wf: 'nodata', work: 'return_aaa', match: 'matched' });
    await cloneSet({ wf: 'nodata', work: 'return_customer' });
    await cloneSet({ wf: 'nodata' });
    await cloneSet({ wf: 'default', work: 'pmd_review' }); // the switch is off for this profile
    await cloneSet({ plate: null });
    await cloneSet({ plate: null, wf: 'slip' }); // parcel-only profile: there is no plate to fill in
    await cloneSet({ plate: null, hidden: true });
    await cloneSet({ plate: null, removed: true });
    await cloneSet({ plate: null, startedAt: Date.now() - (BACKLOG_DAYS + 1) * DAY });
    await clearCache();
    const b = await palaceBacklog(testEnv);
    const d = (k: keyof typeof a) => (b[k] as number) - (a[k] as number);
    expect([d('pmd'), d('aaa'), d('customer'), d('none')]).toEqual([1, 1, 1, 1]);
    expect([d('matched'), d('unmatched')]).toEqual([1, 1]);
    expect(d('noPlate')).toBe(1);
    expect(b.days).toBe(30);
  });

  it('keeps the answer 10 minutes for every screen', async () => {
    await clearCache();
    const now = Date.now();
    const first = await palaceBacklog(testEnv, now);
    await cloneSet({ plate: null });
    const m = meteredEnv();
    expect(await palaceBacklog(m.env, now + 9 * 60_000)).toEqual(first);
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(2);
    expect((await palaceBacklog(testEnv, now + 11 * 60_000)).noPlate).toBe(first.noPlate + 1);
  });

  it('reads about the sets of the 30 days, not older ones', async () => {
    await testEnv.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600)
       INSERT INTO rounds (id, seq, public_id, client_round_id, operator_id, workflow_version_id, started_at, started_at_source, created_at, op_date,
         status, finalized_at, required_count, unknown_label, updated_at, workflow_id)
       SELECT 'm' || i, 800000 + i, 'M' || i, 'mc' || i, operator_id, workflow_version_id, ?1 - (CASE WHEN i <= 200 THEN 2 ELSE 90 END) * ${DAY} - i, 'server', 0, '2026-01-01',
         'finalized', 0, 1, '-', 0, 'default' FROM rounds, n WHERE rounds.id = ?2`,
    ).bind(Date.now(), templateId).run();
    await clearCache();
    const m = meteredEnv();
    await palaceBacklog(m.env);
    console.log('palace backlog rows read for ~215 sets:', m.meter.read);
    expect(m.meter.read, m.top()).toBeLessThanOrEqual(500);
  });
});

describe('other screens (view-only code)', () => {
  const list = async (c: Client) => (await c.json('GET', '/api/admin/palace/screens')).body;
  const make = async (name = 'ทีวีออฟฟิศ') => (await boss.json('POST', '/api/admin/palace/screens', { name })).body as { id: string; code: string };
  const screen = () => new Client(keyed);
  const enter = (c: Client, code: string, ip = '10.0.0.1') => c.json('POST', '/api/palace/login', { code }, { 'CF-Connecting-IP': ip });

  beforeEach(async () => {
    await testEnv.DB.prepare(`DELETE FROM settings WHERE key IN ('palace_screens', 'palace_rest')`).run();
    await testEnv.DB.prepare(`DELETE FROM login_attempts`).run();
  });

  it('only the Super Admin manages codes', async () => {
    admin.env = keyed;
    for (const [m, p] of [['GET', ''], ['POST', ''], ['PATCH', '/abc'], ['DELETE', '/abc']]) {
      expect((await admin.json(m, `/api/admin/palace/screens${p}`, m === 'GET' ? undefined : { name: 'x', on: true })).status).toBe(403);
    }
    expect((await admin.json('PUT', '/api/admin/palace/rest', { on: false, from: '20:00', to: '06:00' })).status).toBe(403);
    admin.env = testEnv;
  });

  it('shows the code once, stores no code, and never logs it', async () => {
    const s = await make();
    expect(s.code).toMatch(/^\d{10}$/);
    const l = await list(boss);
    expect(l.screens).toHaveLength(1);
    expect(l.screens[0]).toMatchObject({ id: s.id, name: 'ทีวีออฟฟิศ', on: true, lastUsedAt: null });
    expect(JSON.stringify(l)).not.toContain('hash');
    const all = JSON.stringify([
      (await testEnv.DB.prepare(`SELECT value FROM settings`).all()).results,
      (await testEnv.DB.prepare(`SELECT * FROM audit_log`).all()).results,
    ]);
    expect(all).not.toContain(s.code);
    expect(all).toContain('palace.screen_created');
  });

  it('at most 5 screens; without the server key codes cannot be made and the reason is given', async () => {
    for (let i = 0; i < 5; i++) await make(`จอ ${i}`);
    expect((await boss.json('POST', '/api/admin/palace/screens', { name: 'จอ 6' })).status).toBe(409);
    boss.env = { ...testEnv, TOKEN_ENC_KEY: undefined }; // also when a local .dev.vars has one
    try {
      expect((await list(boss)).canCreate).toBe(false);
      const r = await boss.json('POST', '/api/admin/palace/screens', { name: 'x' });
      expect(r.status).toBe(409);
      expect(r.body.error.message).toContain('TOKEN_ENC_KEY');
    } finally {
      boss.env = keyed;
    }
  });

  it('a screen sees the same totals, and nothing else of the system', async () => {
    const s = await make();
    const tv = screen();
    expect((await tv.json('GET', '/api/palace')).status).toBe(401);
    const login = await tv.req('POST', '/api/palace/login', { code: s.code });
    expect(login.status).toBe(200);
    const cookie = login.headers.getSetCookie()[0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/palace/i);
    const r = await tv.json('GET', '/api/palace');
    expect(r.status).toBe(200);
    expect(r.body.screen).toEqual({ name: 'ทีวีออฟฟิศ' });
    expect(r.body.rest).toEqual({ on: true, from: '20:00', to: '06:00' });
    expect(r.body.light.total).toBe((await palaceLight(testEnv)).total);
    expect((await tv.json('GET', '/api/palace/backlog')).body.days).toBe(30);
    // The same cookie value, sent by hand as every other cookie, opens nothing.
    const value = [...tv.cookies.values()][0].value;
    const forged = { Cookie: `vp_palace=${value}; vp_admin=${value}; vp_field=${value}` };
    for (const p of ['/api/admin/me', '/api/admin/today', '/api/admin/palace', '/api/admin/palace/screens', '/api/field/bootstrap']) {
      expect((await new Client(keyed).json('GET', p, undefined, forged)).status, p).toBe(401);
    }
    // And a dashboard cookie is not a screen.
    expect((await boss.json('GET', '/api/palace')).status).toBe(401);
  });

  it('a tampered cookie is refused', async () => {
    const s = await make();
    const other = await make('จอ 2');
    const tv = screen();
    await enter(tv, s.code);
    const [name, c] = [...tv.cookies.entries()][0];
    const sig = c.value.split('.')[1];
    for (const v of [`${other.id}.${sig}`, `${s.id}.x`, s.id, '.', '']) {
      expect((await new Client(keyed).json('GET', '/api/palace', undefined, { Cookie: `${name}=${v}` })).status, v).toBe(401);
    }
  });

  it('locks 15 minutes after 5 wrong codes, even for the right one', async () => {
    const s = await make();
    const tv = screen();
    for (let i = 1; i <= 5; i++) {
      const r = await enter(tv, '0000000000');
      expect(r.status).toBe(i < 5 ? 401 : 429);
      if (i < 5) expect(r.body.error.message).toContain(String(5 - i));
    }
    expect((await enter(tv, s.code)).status).toBe(429);
    expect((await enter(screen(), s.code, '10.0.0.2')).status).toBe(200);
    // A wrong format is also an attempt, and the field/dashboard lock is a different one.
    const keys = (await testEnv.DB.prepare(`SELECT key FROM login_attempts`).all<{ key: string }>()).results.map((r) => r.key);
    expect(keys).toEqual(['palace:10.0.0.1']);
  });

  it('turning a screen off or deleting it stops it at the next request; its code stops too', async () => {
    const s = await make();
    const tv = screen();
    await enter(tv, s.code);
    expect((await boss.json('PATCH', `/api/admin/palace/screens/${s.id}`, { on: false })).status).toBe(200);
    expect((await tv.json('GET', '/api/palace')).status).toBe(401);
    expect((await tv.json('GET', '/api/palace/backlog')).status).toBe(401);
    expect((await enter(screen(), s.code)).status).toBe(403);
    await boss.json('PATCH', `/api/admin/palace/screens/${s.id}`, { on: true });
    expect((await tv.json('GET', '/api/palace')).status).toBe(200);
    expect((await boss.json('DELETE', `/api/admin/palace/screens/${s.id}`)).status).toBe(200);
    expect((await tv.json('GET', '/api/palace')).status).toBe(401);
    expect((await enter(screen(), s.code)).status).toBe(401);
    expect((await boss.json('DELETE', `/api/admin/palace/screens/${s.id}`)).status).toBe(404);
  });

  it('writes "last used" at most once an hour', async () => {
    const s = await make();
    const tv = screen();
    await enter(tv, s.code);
    const m = meteredEnv(keyed);
    tv.env = m.env;
    await tv.json('GET', '/api/palace');
    await tv.json('GET', '/api/palace');
    expect(m.meter.written).toBe(0);
    expect((await list(boss)).screens[0].lastUsedAt).toBeGreaterThan(Date.now() - 60_000);
    await testEnv.DB.prepare(`UPDATE settings SET value = json_set(value, '$."${s.id}".lastUsedAt', 1) WHERE key = 'palace_screens'`).run();
    await tv.json('GET', '/api/palace');
    expect((await list(boss)).screens[0].lastUsedAt).toBeGreaterThan(1);
  });

  it('rest times: checked, stored, and given to the screens', async () => {
    expect((await boss.json('PUT', '/api/admin/palace/rest', { on: true, from: '25:00', to: '06:00' })).status).toBe(400);
    expect((await boss.json('PUT', '/api/admin/palace/rest', { on: true, from: '06:00', to: '06:00' })).status).toBe(400);
    expect((await boss.json('PUT', '/api/admin/palace/rest', { on: false, from: '21:30', to: '05:00' })).status).toBe(200);
    expect((await list(boss)).rest).toEqual({ on: false, from: '21:30', to: '05:00' });
  });

  it('needs our client header to log in', async () => {
    const s = await make();
    expect((await screen().json('POST', '/api/palace/login', { code: s.code }, { 'X-VP-Client': '' })).status).toBe(403);
  });
});
