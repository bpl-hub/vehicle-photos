// Field app shell cache. Network-first for the app page (so new deployments are picked up),
// cache-first for hashed assets. API calls and the dashboard are never cached.
// v2 (home-screen apps on iPhone stayed on old versions):
//  - the app page is always asked from the server ("no-cache"), never the phone's web cache,
//  - only the app page "/" is kept as the offline copy (other pages are not intercepted),
//  - when a new build is seen, the files of old builds are dropped from the phone.
const CACHE = 'vp-shell-v2';
const SHELL = '/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([SHELL, '/manifest.webmanifest', '/icon.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

/** /assets/... files a page loads up front. */
function assetsOf(html) {
  const out = new Set();
  const re = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"[^>]*>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    try {
      const p = new URL(m[1], self.location.origin).pathname;
      if (p.startsWith('/assets/')) out.add(p);
    } catch (_) {
      /* skip */
    }
  }
  return out;
}

/** Keep the fresh page as the offline copy; on a new build, drop the old build's files. */
async function keepShell(res) {
  const cache = await caches.open(CACHE);
  const old = await cache.match(SHELL);
  const oldHtml = old ? await old.text() : '';
  const newHtml = await res.clone().text();
  await cache.put(SHELL, res);
  if (!oldHtml || oldHtml === newHtml) return;
  const keep = assetsOf(newHtml);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (p.startsWith('/assets/') && !keep.has(p)) await cache.delete(req);
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  if (e.request.mode === 'navigate') {
    if (url.pathname !== '/' && url.pathname !== '/index.html') return; // e.g. privacy page: plain network
    e.respondWith(
      fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => (res.redirected ? fetch(e.request) : res))
        .then((res) => {
          if (res.ok && !res.redirected) {
            const saving = keepShell(res.clone()).catch(() => undefined);
            try {
              e.waitUntil(saving);
            } catch (_) {
              /* saving still runs */
            }
          }
          return res;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          }),
      ),
    );
  }
});
