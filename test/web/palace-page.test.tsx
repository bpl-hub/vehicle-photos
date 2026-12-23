import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PalaceLight, PalaceScreensInfo } from '../../src/shared/palace';
import { NAV } from '../../src/web/admin/App';
import { PalaceScreens } from '../../src/web/admin/PalaceScreens';
import { PalaceList } from '../../src/web/palace/PalaceList';
import { startTour } from '../../src/web/palace/tour';
import { TvApp } from '../../src/web/palace/TvApp';

const light: PalaceLight = {
  at: Date.now(), date: '2026-12-22', total: 41, complete: 40, missing: 1, ocrWaiting: 3, ocrOnline: 1, ocrComputers: 1, lastSetAt: null, online: 2, exports: 0,
  drive: { pct: 40, level: 0 }, d1: { connected: false, read: null, write: null }, alerts: [], weather: null,
} as PalaceLight;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  // jsdom has no WebGL and no canvas: exactly the "3D cannot run" case.
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  // jsdom cannot open dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dashboard menu', () => {
  it('is the last entry, right under the audit log, for people who may see storage', () => {
    expect(NAV.slice(-2).map((n) => n.path)).toEqual(['audit', 'palace']);
    expect(NAV.at(-1)).toMatchObject({ label: 'วังจิ๋ว ออฟฟิศ', perm: 'storage.view' });
    expect(NAV[0].path).toBe('history');
  });

  it('three.js is not in anything the dashboard, the field app or the code page loads up front', () => {
    const reach = (entry: string) => {
      const seen = new Set<string>();
      const packages = new Set<string>();
      const walk = (file: string) => {
        if (seen.has(file)) return;
        seen.add(file);
        for (const m of readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\s(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)) {
          if (!m[1].startsWith('.')) packages.add(m[1]);
          else {
            const base = resolve(dirname(file), m[1]);
            const hit = ['', '.ts', '.tsx', '.js', '/index.ts', '/index.js'].map((x) => base + x).find((p) => /\.(tsx?|js)$/.test(p) && existsSync(p));
            if (hit) walk(hit);
          }
        }
      };
      walk(resolve(entry));
      return packages;
    };
    for (const e of ['src/web/admin/main.tsx', 'src/web/field/main.tsx', 'src/web/palace/main.tsx']) {
      expect([...reach(e)], e).toContain('react-dom/client');
      expect([...reach(e)], e).not.toContain('three');
    }
    expect([...reach('src/web/palace/PalaceView.tsx')]).toContain('three');
  });
});

describe('list shown when 3D cannot run', () => {
  it('has all 12 subjects and says "not connected" instead of 0% for D1', () => {
    const { container } = render(<PalaceList light={light} backlog={null} />);
    expect(container.querySelectorAll('li')).toHaveLength(12);
    expect(container.textContent).toContain('ยังไม่ได้เชื่อม');
    expect(container.textContent).toContain('41');
    expect(container.textContent).toContain('ยังไม่สรุป');
    fireEvent.click(screen.getByRole('button', { name: 'ดูสรุปวันนี้' }));
    expect(container.textContent).toContain('สรุปวันนี้ 41 ชุด');
  });
});

describe('tour of the other screens', () => {
  const start = (hot: () => string[]) => {
    vi.useFakeTimers();
    const log: string[] = [];
    const stop = startTour({ wide: () => log.push('wide'), open: (k) => log.push(k), hot, scenic: () => (log.push('view'), 12_000), visit: () => log.push('visit') });
    return { log, stop };
  };
  it('whole palace, then the urgent rooms with sights in between, then again', () => {
    const { log, stop } = start(() => ['armory', 'library', 'office']);
    vi.advanceTimersByTime(24_900);
    expect(log).toEqual(['wide']);
    vi.advanceTimersByTime(100);
    expect(log).toEqual(['wide', 'armory']);
    vi.advanceTimersByTime(10_000);
    expect(log).toEqual(['wide', 'armory', 'library']);
    vi.advanceTimersByTime(10_000);
    expect(log.at(-1)).toBe('view');
    vi.advanceTimersByTime(12_000 + 10_000 + 12_000 + 12_000);
    expect(log).toEqual(['wide', 'armory', 'library', 'view', 'office', 'view', 'view', 'wide']);
    stop();
    vi.advanceTimersByTime(100_000);
    expect(log).toHaveLength(8);
  });

  it('nothing urgent: three sights and a visit to a room', () => {
    const { log } = start(() => []);
    vi.advanceTimersByTime(25_000 + 36_000 + 10_000);
    expect(log).toEqual(['wide', 'view', 'view', 'view', 'visit', 'wide']);
  });

  it('skips a room that became normal meanwhile', () => {
    let hot = ['armory', 'library'];
    const { log } = start(() => hot);
    vi.advanceTimersByTime(25_000);
    hot = ['armory'];
    vi.advanceTimersByTime(10_000);
    expect(log).toEqual(['wide', 'armory', 'view']);
  });
});

describe('other screen page', () => {
  const day = Date.UTC(2026, 11, 22, 5); // 12:00 Bangkok
  const night = Date.UTC(2026, 11, 22, 15); // 22:00 Bangkok
  const rest = { on: true, from: '20:00', to: '06:00' };
  const server = (signedIn: boolean) => {
    const s = { signedIn, calls: [] as string[] };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      s.calls.push(`${init?.method} ${url}`);
      if (url === '/api/palace/login') {
        if (JSON.parse(String(init?.body)).code !== '1234567890') return json({ error: { code: 'invalid_code', message: 'รหัสไม่ถูกต้อง เหลืออีก 4 ครั้ง' } }, 401);
        s.signedIn = true;
        return json({ screen: { name: 'ทีวี' } });
      }
      if (!s.signedIn) return json({ error: { code: 'unauthenticated', message: 'x' } }, 401);
      return url === '/api/palace' ? json({ screen: { name: 'ทีวี' }, rest, light }) : json({ at: 1, days: 30, pmd: 1, aaa: 0, customer: 0, none: 0, matched: 0, unmatched: 0, noPlate: 0 });
    });
    return s;
  };
  const type = async (code: string) => {
    for (const d of code) await act(async () => void fireEvent.click(screen.getByRole('button', { name: d })));
  };

  it('asks for the code, says when it is wrong, then shows the numbers', async () => {
    vi.useFakeTimers({ now: day, toFake: ['Date'] });
    const s = server(false);
    render(<TvApp />);
    await screen.findByText(/ใส่รหัสดูอย่างเดียว/);
    await type('1111111111');
    await screen.findByText('รหัสไม่ถูกต้อง เหลืออีก 4 ครั้ง');
    await type('1234567890');
    await screen.findByText('ชุดรูปวันนี้', {}, { timeout: 5000 });
    expect(s.calls.filter((c) => c.includes('/api/admin') || c.includes('/api/field'))).toEqual([]);
  });

  it('rests at night without asking the server again, a tap shows it', async () => {
    vi.useFakeTimers({ now: night, toFake: ['Date'] });
    const s = server(true);
    render(<TvApp />);
    const tap = await screen.findByRole('button', { name: /พักจอ 20:00 ถึง 06:00/ });
    await waitFor(() => expect(s.calls.length).toBeGreaterThan(0));
    const n = s.calls.length;
    vi.setSystemTime(night + 5 * 60_000);
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(s.calls).toHaveLength(n);
    await act(async () => void fireEvent.click(tap));
    await screen.findByText('ชุดรูปวันนี้', {}, { timeout: 5000 });
    await waitFor(() => expect(s.calls.length).toBeGreaterThan(n));
  });
});

describe('"other screens" dialog', () => {
  const info = (n: number, canCreate = true): PalaceScreensInfo => ({
    screens: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `จอ ${i}`, on: true, createdAt: 1, lastUsedAt: null })),
    rest: { on: true, from: '20:00', to: '06:00' }, canCreate,
  });
  const serve = (state: PalaceScreensInfo) => {
    const calls: { m: string; u: string; b: any }[] = [];
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => {
      const b = i.body ? JSON.parse(String(i.body)) : null;
      calls.push({ m: i.method!, u, b });
      if (i.method === 'POST') {
        state.screens.push({ id: 'new', name: b.name, on: true, createdAt: 1, lastUsedAt: null });
        return json({ id: 'new', code: '4829157036' });
      }
      if (i.method === 'DELETE') state.screens = state.screens.filter((s) => !u.endsWith(s.id));
      if (i.method === 'PUT') return json({ rest: b });
      return i.method === 'GET' ? json(state) : json({ ok: true });
    });
    return calls;
  };

  it('creates a screen and shows its code', async () => {
    const calls = serve(info(0));
    render(<PalaceScreens onClose={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('ชื่อจอใหม่'), { target: { value: 'ทีวีออฟฟิศ' } });
    fireEvent.click(screen.getByText('สร้างรหัส'));
    await screen.findByText('482 915 7036');
    await screen.findByText('ทีวีออฟฟิศ');
    expect(calls.find((c) => c.m === 'POST')).toMatchObject({ u: '/api/admin/palace/screens', b: { name: 'ทีวีออฟฟิศ' } });
  });

  it('deletes only after a second press', async () => {
    const calls = serve(info(1));
    render(<PalaceScreens onClose={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'ลบ จอ 0' }));
    expect(calls.some((c) => c.m === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'ยืนยันลบ จอ 0' }));
    await screen.findByText(/ยังไม่มีจอ/);
    expect(calls.some((c) => c.m === 'DELETE' && c.u === '/api/admin/palace/screens/s0')).toBe(true);
  });

  it('no more than 5, and none without the server key', async () => {
    serve(info(5));
    const a = render(<PalaceScreens onClose={() => undefined} />);
    await screen.findByText(/ครบ 5 จอแล้ว/);
    expect((screen.getByText('สร้างรหัส') as HTMLButtonElement).disabled).toBe(true);
    a.unmount();
    serve(info(0, false));
    render(<PalaceScreens onClose={() => undefined} />);
    await screen.findByText(/TOKEN_ENC_KEY/);
    expect((screen.getByText('สร้างรหัส') as HTMLButtonElement).disabled).toBe(true);
  });

  it('saves the rest time', async () => {
    const calls = serve(info(0));
    render(<PalaceScreens onClose={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('ตั้งแต่'), { target: { value: '21:30' } });
    fireEvent.click(screen.getByText('บันทึกเวลาพัก'));
    await screen.findByText('บันทึกแล้ว');
    expect(calls.find((c) => c.m === 'PUT')).toMatchObject({ u: '/api/admin/palace/rest', b: { on: true, from: '21:30', to: '06:00' } });
  });
});
