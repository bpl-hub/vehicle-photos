// Home-screen app (iPhone) stayed on old versions: version check + service worker behaviour.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_UPDATE_RETRY_MS,
  _resetVersionCheck,
  assetsFromHtml,
  autoApplyNewVersion,
  checkForNewVersion,
  serverHasNewAssets,
} from '../../src/web/shared/appversion';

const builtPage = (js: string, css: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="/assets/${js}"></script>` +
  `<link rel="modulepreload" crossorigin href="/assets/scan-1.js"><link rel="stylesheet" crossorigin href="/assets/${css}"></head><body></body></html>`;

function setRunningPage(js: string, css: string) {
  document.head.innerHTML = '';
  document.head.innerHTML = `<script type="module" src="/assets/${js}"></script><link rel="modulepreload" href="/assets/scan-1.js"><link rel="stylesheet" href="/assets/${css}">`;
}
const fetcherFor = (html: string) => vi.fn(async () => new Response(html, { status: 200 })) as unknown as typeof fetch;

describe('new version check sees every built file, not only the entry script', () => {
  beforeEach(() => {
    _resetVersionCheck();
    setRunningPage('field-A.js', 'scan-A.css');
  });

  it('lists /assets files of a page', () => {
    expect(assetsFromHtml(builtPage('field-A.js', 'scan-A.css'))).toEqual(['/assets/field-A.js', '/assets/scan-1.js', '/assets/scan-A.css']);
    expect(assetsFromHtml('<link rel="icon" href="/icon.svg"><link rel="manifest" href="/manifest.webmanifest">')).toEqual([]);
  });

  it('a build that changed only the CSS is a new version', async () => {
    expect(await checkForNewVersion('/', { force: true, fetcher: fetcherFor(builtPage('field-A.js', 'scan-A.css')) })).toBe(false);
    expect(await checkForNewVersion('/', { force: true, fetcher: fetcherFor(builtPage('field-A.js', 'scan-B.css')) })).toBe(true);
  });

  it('files the running app loaded later (lazy chunks) are not mistaken for a new version', () => {
    const running = ['/assets/field-A.js', '/assets/lazy-9.js', '/assets/scan-1.js', '/assets/scan-A.css'];
    expect(serverHasNewAssets(['/assets/field-A.js', '/assets/scan-1.js', '/assets/scan-A.css'], running)).toBe(false);
    expect(serverHasNewAssets([], running)).toBe(false); // dev server / odd page: no news
  });
});

describe('automatic update does not reload in a loop', () => {
  beforeEach(() => {
    _resetVersionCheck();
    setRunningPage('field-A.js', 'scan-A.css');
  });

  it('reloads once per new build; again only after a few minutes', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...location, reload });
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    await checkForNewVersion('/', { force: true, fetcher: fetcherFor(builtPage('field-B.js', 'scan-B.css')) });
    const t0 = 1_000_000;
    expect(await autoApplyNewVersion({ now: t0, storage })).toBe(true);
    expect(await autoApplyNewVersion({ now: t0 + 30_000, storage })).toBe(false); // came back still old: no loop
    expect(await autoApplyNewVersion({ now: t0 + AUTO_UPDATE_RETRY_MS + 1, storage })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
});

// ---- service worker (public/sw.js) run against a small fake of the browser's SW APIs ----
function loadServiceWorker(network: (url: string, init?: RequestInit) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    const key = (r: RequestInfo | URL) => new URL(typeof r === 'string' ? r : r instanceof URL ? r.href : r.url, 'https://app.test/').pathname;
    return {
      match: async (r: RequestInfo) => m.get(key(r))?.clone(),
      put: async (r: RequestInfo, res: Response) => void m.set(key(r), res),
      delete: async (r: RequestInfo) => m.delete(key(r)),
      keys: async () => [...m.keys()].map((p) => new Request('https://app.test' + p)),
      addAll: async (urls: string[]) => {
        for (const u of urls) m.set(key(u), await network('https://app.test' + u));
      },
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    match: async (r: RequestInfo) => (await open('vp-shell-v2')).match(r),
  };
  const handlers: Record<string, (e: any) => void> = {};
  const self = { addEventListener: (t: string, fn: (e: any) => void) => (handlers[t] = fn), location: new URL('https://app.test/'), skipWaiting: () => undefined, clients: { claim: async () => undefined } };
  const fetchFn = vi.fn((r: RequestInfo, init?: RequestInit) => network(typeof r === 'string' ? r : r.url, init));
  new Function('self', 'caches', 'fetch', 'location', readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf8'))(self, caches, fetchFn, self.location);
  const waits: Promise<unknown>[] = [];
  async function navigate(path: string) {
    let out: Promise<Response> | undefined;
    handlers.fetch({ request: { url: 'https://app.test' + path, method: 'GET', mode: 'navigate' }, respondWith: (p: Promise<Response>) => (out = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const res = out ? await out : undefined;
    await Promise.all(waits);
    return res;
  }
  return { navigate, fetchFn, stores };
}

describe('service worker (offline copy of the app)', () => {
  it('always asks the server for the app page, bypassing the phone web cache', async () => {
    const sw = loadServiceWorker(async () => new Response(builtPage('field-B.js', 'scan-B.css'), { status: 200 }));
    const res = await sw.navigate('/');
    expect(await res!.text()).toContain('field-B.js');
    expect(sw.fetchFn.mock.calls[0][1]?.cache).toBe('no-cache');
  });

  it('offline: opens the last saved copy of the app', async () => {
    let online = true;
    const sw = loadServiceWorker(async () => {
      if (!online) throw new TypeError('Failed to fetch');
      return new Response(builtPage('field-B.js', 'scan-B.css'), { status: 200 });
    });
    await sw.navigate('/');
    online = false;
    expect(await (await sw.navigate('/'))!.text()).toContain('field-B.js');
  });

  it('a new build drops the old build files from the phone; other pages are not cached as the app', async () => {
    let html = builtPage('field-A.js', 'scan-A.css');
    const sw = loadServiceWorker(async () => new Response(html, { status: 200 }));
    await sw.navigate('/');
    const cache = sw.stores.get('vp-shell-v2')!;
    cache.set('/assets/field-A.js', new Response('old'));
    html = builtPage('field-B.js', 'scan-B.css');
    await sw.navigate('/');
    expect(cache.has('/assets/field-A.js')).toBe(false);
    expect(await sw.navigate('/privacy.html')).toBeUndefined(); // not intercepted
  });
});

describe('version shown in the field menu ☰', () => {
  it('is the build time in Bangkok time', async () => {
    const { versionLabel } = await import('../../src/web/shared/appversion');
    expect(versionLabel('2026-12-15T03:40:00.000Z')).toBe('15 ธ.ค. 10:40');
    expect(versionLabel('2026-12-31T18:05:00.000Z')).toBe('1 ม.ค. 01:05');
    expect(versionLabel('')).toBe('dev');
  });
});
