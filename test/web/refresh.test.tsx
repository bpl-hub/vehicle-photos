import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  VERSION_CHECK_MIN_GAP_MS,
  _resetVersionCheck,
  checkForNewVersion,
  entryFromHtml,
  isNewer,
  onNewVersion,
} from '../../src/web/shared/appversion';
import { RefreshButton, agoText } from '../../src/web/shared/RefreshButton';

const page = (entry: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="${entry}"></script></head><body><div id="root"></div></body></html>`;
const fetcherFor = (html: string) => vi.fn(async () => new Response(html, { status: 200 })) as unknown as typeof fetch;

function setRunningEntry(src: string) {
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  const s = document.createElement('script');
  s.type = 'module';
  s.setAttribute('src', src);
  document.head.appendChild(s);
}

describe('new app version check ("อัปเดต")', () => {
  beforeEach(() => {
    _resetVersionCheck();
    setRunningEntry('/assets/field-OLD111.js');
  });

  it('reads the entry script of a built page', () => {
    expect(entryFromHtml(page('/assets/field-AbC.js'))).toBe('/assets/field-AbC.js');
    expect(entryFromHtml('<script src="/assets/a.js" type="module"></script>')).toBe('/assets/a.js');
    expect(entryFromHtml('<html></html>')).toBeNull();
    expect(isNewer('/assets/a.js', '/assets/a.js')).toBe(false);
    expect(isNewer('/assets/b.js', '/assets/a.js')).toBe(true);
    expect(isNewer(null, '/assets/a.js')).toBe(false);
  });

  it('same version = no news; a new build = news, told to listeners', async () => {
    const seen: boolean[] = [];
    onNewVersion((v) => seen.push(v));
    expect(await checkForNewVersion('/', { force: true, fetcher: fetcherFor(page('/assets/field-OLD111.js')) })).toBe(false);
    expect(seen).toEqual([]);
    expect(await checkForNewVersion('/', { force: true, fetcher: fetcherFor(page('/assets/field-NEW222.js')) })).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('automatic checks are throttled (mobile data); a button press is not', async () => {
    const f = fetcherFor(page('/assets/field-OLD111.js'));
    const t0 = 5_000_000;
    await checkForNewVersion('/', { now: t0, fetcher: f });
    await checkForNewVersion('/', { now: t0 + 60_000, fetcher: f });
    expect(f).toHaveBeenCalledTimes(1);
    await checkForNewVersion('/', { now: t0 + 60_000, fetcher: f, force: true });
    expect(f).toHaveBeenCalledTimes(2);
    await checkForNewVersion('/', { now: t0 + 60_000 + VERSION_CHECK_MIN_GAP_MS, fetcher: f });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('asks for a fresh page, never the browser cache, and survives being offline', async () => {
    const f = fetcherFor(page('/assets/field-OLD111.js'));
    await checkForNewVersion('/admin/', { force: true, fetcher: f });
    expect((f as any).mock.calls[0][0]).toBe('/admin/');
    expect((f as any).mock.calls[0][1].cache).toBe('no-store');
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await checkForNewVersion('/', { force: true, fetcher: offline })).toBe(false);
  });
});

describe('"อัปเดต" button on the dashboard', () => {
  it('says how long ago the part was loaded', () => {
    const now = Date.UTC(2026, 11, 11, 7, 0, 0);
    expect(agoText(now - 5_000, now)).toBe('อัปเดตเมื่อสักครู่');
    expect(agoText(now - 3 * 60_000, now)).toBe('อัปเดตเมื่อ 3 นาทีที่แล้ว');
    expect(agoText(now - 2 * 3600_000, now)).toMatch(/^อัปเดตเมื่อ 12:00/); // 05:00 UTC = 12:00 Bangkok
  });

  it('one press = one reload of that part; disabled while loading', () => {
    const onRefresh = vi.fn();
    vi.stubGlobal('fetch', fetcherFor(page('/assets/admin-x.js')));
    const { rerender } = render(<RefreshButton onRefresh={onRefresh} at={Date.now()} />);
    fireEvent.click(screen.getByRole('button', { name: 'อัปเดต' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('อัปเดตเมื่อสักครู่')).toBeTruthy();
    rerender(<RefreshButton onRefresh={onRefresh} at={Date.now()} busy />);
    expect((screen.getByRole('button', { name: 'อัปเดต' }) as HTMLButtonElement).disabled).toBe(true);
    vi.unstubAllGlobals();
  });
});
