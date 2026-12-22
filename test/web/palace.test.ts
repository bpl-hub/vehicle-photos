import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isResting, type PalaceBacklog, type PalaceLight } from '../../src/shared/palace';
import { agoText, changes, palaceItems, summaryOf, type PalaceData } from '../../src/web/palace/model';
import { startFeed } from '../../src/web/palace/feed';

const light = (p: Partial<PalaceLight> = {}): PalaceLight => ({
  at: 0, date: '2026-12-23', total: 128, complete: 121, missing: 7, ocrWaiting: 6, ocrOnline: 2, ocrComputers: 2, lastSetAt: 0,
  drive: { pct: 62, level: 50 }, d1: { connected: true, read: { pct: 34, level: 0 }, write: { pct: 12, level: 0 } }, alerts: [], online: 7, exports: 3, weather: null, ...p,
});
const backlog = (p: Partial<PalaceBacklog> = {}): PalaceBacklog => ({ at: 0, days: 30, pmd: 12, aaa: 5, customer: 3, none: 4, matched: 31, unmatched: 0, noPlate: 2, ...p });
const items = (d: Partial<PalaceData>) => Object.fromEntries(palaceItems({ light: light(), backlog: backlog(), summary: null, now: 0, ...d }).map((i) => [i.k, i]));

describe('palace numbers', () => {
  it('has the 12 subjects, green when all is normal', () => {
    const all = palaceItems({ light: light(), backlog: backlog(), summary: null, now: 0 });
    expect(all.map((i) => i.k)).toEqual(['throne', 'library', 'gate', 'office', 'meeting', 'studio', 'kitchen', 'pharmacy', 'armory', 'yard', 'bedroom', 'tea']);
    expect(all.every((i) => i.l === 0)).toBe(true);
  });

  it('nothing loaded yet: "—" everywhere, never 0 or a colour', () => {
    for (const i of palaceItems({ light: null, backlog: null, summary: null, now: 0 })) {
      if (i.k === 'tea') continue;
      expect(i.v, i.k).toBe('—');
      expect(i.l, i.k).toBe(0);
    }
  });

  it('D1 without the statistics key says so and never shows 0 %', () => {
    const d = items({ light: light({ d1: { connected: false, read: null, write: null } }) }).pharmacy;
    expect(d.v).toBe('ยังไม่ได้เชื่อม');
    expect(d.v + d.t).not.toContain('0%');
    expect(items({ light: light({ d1: { connected: true, read: null, write: null } }) }).pharmacy.v).toBe('—');
  });

  it('Drive and D1 use the system levels: 70 orange, 90 red', () => {
    const drive = (level: number) => items({ light: light({ drive: { pct: level, level } }) }).kitchen.l;
    expect([50, 70, 90, 100].map(drive)).toEqual([0, 1, 2, 2]);
    const d1 = items({ light: light({ d1: { connected: true, read: { pct: 40, level: 0 }, write: { pct: 91, level: 90 } } }) }).pharmacy;
    expect([d1.v, d1.l]).toEqual(['91%', 2]);
  });

  it('OCR is red only after the system says the computers are down', () => {
    expect(items({ light: light({ ocrOnline: 0 }) }).library.l).toBe(0);
    expect(items({ light: light({ ocrOnline: 0, alerts: ['ocr_down'] }) }).library.l).toBe(2);
    expect(items({ light: light({ alerts: ['ocr_down', 'drive'] }) }).armory).toMatchObject({ v: '2', l: 2 });
  });

  it('30-day numbers say so', () => {
    const i = items({});
    for (const k of ['office', 'meeting', 'studio']) expect(i[k].t).toContain('30 วันล่าสุด');
  });

  it('says how long ago the last set came', () => {
    expect(agoText(1000, 0)).toBe('เมื่อกี้');
    expect(agoText(59 * 60_000, 0)).toBe('59 นาทีที่แล้ว');
    expect(agoText(125 * 60_000, 0)).toBe('2 ชม.ที่แล้ว');
    expect(items({ light: light({ total: 0, lastSetAt: null }) }).gate.v).toBe('ยังไม่มี');
  });
});

describe('what happened since the last answer', () => {
  it('first answer and a new day are not events', () => {
    expect(changes(null, light())).toEqual({ newSets: 0, exported: false, alarm: false, queueDone: false });
    expect(changes(light(), light({ date: '2026-12-24', total: 3 })).newSets).toBe(0);
  });
  it('an alert that is already on when the page opens still calls the guard', () => {
    expect(changes(null, light({ alerts: ['drive'] })).alarm).toBe(true);
  });
  it('new sets fly in, at most 3 scrolls; a removed set is nothing', () => {
    expect(changes(light(), light({ total: 130 })).newSets).toBe(2);
    expect(changes(light(), light({ total: 160 })).newSets).toBe(3);
    expect(changes(light(), light({ total: 120 })).newSets).toBe(0);
  });
  it('exports, a new alert, an emptied queue', () => {
    expect(changes(light(), light({ exports: 5, ocrWaiting: 0, alerts: ['drive'] }))).toEqual({ newSets: 0, exported: true, alarm: true, queueDone: true });
    expect(changes(light({ alerts: ['drive'] }), light({ alerts: ['drive'] })).alarm).toBe(false);
  });
});

describe('daily summary (shown only, nothing stored)', () => {
  it('freezes the numbers and disappears on a new day', () => {
    const s = summaryOf(light(), backlog());
    expect(s).toEqual({ date: '2026-12-23', total: 128, missing: 7, follow: 20 });
    expect(items({ light: light({ total: 140 }), summary: s }).tea.t).toContain('128');
    expect(items({ light: light({ date: '2026-12-24' }), summary: s }).tea.t).not.toContain('128');
    expect(items({ summary: summaryOf(light(), null) }).tea.t).toContain('—');
  });
});

describe('screen rest 20:00-06:00 Bangkok, whatever the device zone', () => {
  const at = (hhmm: string) => Date.parse(`2026-12-23T${hhmm}:00+07:00`);
  const rest = { on: true, from: '20:00', to: '06:00' };
  it.each([['19:59', false], ['20:00', true], ['23:30', true], ['00:10', true], ['05:59', true], ['06:00', false]])('%s → %s', (t, want) => {
    expect(isResting(rest, at(t))).toBe(want);
    expect(isResting({ ...rest, on: false }, at(t))).toBe(false);
  });
  it('a rest inside one day', () => {
    expect(isResting({ on: true, from: '12:00', to: '13:00' }, at('12:30'))).toBe(true);
    expect(isResting({ on: true, from: '12:00', to: '13:00' }, at('13:00'))).toBe(false);
  });
});

describe('feed', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const setup = (get: () => Promise<unknown> = async () => ({})) => {
    let active = true;
    const calls: string[] = [];
    const out: [string, unknown][] = [];
    const feed = startFeed({
      get: (p) => (calls.push(p), get()),
      light: '/l', backlog: '/b', backlogEveryMs: 600_000, active: () => active,
      onLight: (v) => out.push(['l', v]), onBacklog: (v) => out.push(['b', v]),
    });
    const n = (p: string) => calls.filter((c) => c === p).length;
    return { feed, n, out, setActive: (v: boolean) => (active = v) };
  };

  it('asks light every 60 s and the backlog every 10 min', async () => {
    const f = setup();
    await vi.advanceTimersByTimeAsync(10 * 60_000 - 1000);
    expect([f.n('/l'), f.n('/b')]).toEqual([10, 1]);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(f.n('/b')).toBe(2);
    f.feed.stop();
    await vi.advanceTimersByTimeAsync(3600_000);
    expect(f.n('/b')).toBe(2);
  });

  it('stops while hidden/idle/resting; waking asks once, not on every wake', async () => {
    const f = setup();
    await vi.advanceTimersByTimeAsync(0);
    f.setActive(false);
    await vi.advanceTimersByTimeAsync(3600_000);
    expect(f.n('/l')).toBe(1);
    f.setActive(true);
    f.feed.wake();
    f.feed.wake();
    await vi.advanceTimersByTimeAsync(0);
    f.feed.wake();
    expect(f.n('/l')).toBe(2);
  });

  it('a short network cut keeps the numbers; after 5 minutes they become unknown', async () => {
    let ok = true;
    const f = setup(async () => {
      if (!ok) throw new Error('offline');
      return {};
    });
    await vi.advanceTimersByTimeAsync(0);
    ok = false;
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(f.out.filter(([k, v]) => k === 'l' && v === null)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(f.out.filter(([k, v]) => k === 'l' && v === null)).toHaveLength(1);
    ok = true;
    await vi.advanceTimersByTimeAsync(61_000);
    expect(f.out.at(-1)).toEqual(['l', {}]);
  });
});
