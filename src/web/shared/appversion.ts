/**
 * "Is there a newer version of this app?" An installed field app (PWA) or a dashboard tab can stay
 * open for days and keep running the old code. We compare the entry script of the page we are
 * running (/assets/field-<hash>.js) with the one in the page on the server. The page is a static
 * asset: Cloudflare serves it without running the Worker, so a check costs no Worker request and
 * no D1 read. Checks are throttled anyway (mobile data).
 */
export const VERSION_CHECK_MIN_GAP_MS = 10 * 60_000;

/** Entry script path of an HTML page, e.g. "/assets/field-AbC123.js". */
export function entryFromHtml(html: string): string | null {
  const m = /<script[^>]*type="module"[^>]*src="([^"]+)"/i.exec(html) ?? /<script[^>]*src="([^"]+)"[^>]*type="module"/i.exec(html);
  return m ? m[1] : null;
}

/** Entry script of the page that is running now. */
export function currentEntry(doc: Document = document): string | null {
  const el = doc.querySelector<HTMLScriptElement>('script[type="module"][src]');
  if (!el) return null;
  try {
    return new URL(el.getAttribute('src')!, location.href).pathname;
  } catch {
    return el.getAttribute('src');
  }
}

/** True when the server page names another entry script than the running one. */
export function isNewer(serverEntry: string | null, runningEntry: string | null): boolean {
  if (!serverEntry || !runningEntry) return false;
  const path = (s: string) => {
    try {
      return new URL(s, 'https://x/').pathname;
    } catch {
      return s;
    }
  };
  return path(serverEntry) !== path(runningEntry);
}

/**
 * Every built file (/assets/...) a page loads up front: scripts, preloads and style sheets.
 * Comparing only the entry script missed builds that changed just the CSS (the style sheet
 * has its own hash and the entry script does not name it).
 */
export function assetsFromHtml(html: string): string[] {
  const out = new Set<string>();
  const re = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"[^>]*>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const p = assetPath(m[1]);
    if (p) out.add(p);
  }
  return [...out].sort();
}

/** Built files the running page has loaded (it may have added more since, e.g. lazy chunks). */
export function currentAssets(doc: Document = document): string[] {
  const out = new Set<string>();
  doc.querySelectorAll<HTMLElement>('script[src], link[href]').forEach((el) => {
    const p = assetPath(el.getAttribute('src') ?? el.getAttribute('href') ?? '');
    if (p) out.add(p);
  });
  return [...out].sort();
}

function assetPath(url: string): string | null {
  try {
    const p = new URL(url, 'https://x/').pathname;
    return p.startsWith('/assets/') ? p : null;
  } catch {
    return null;
  }
}

/** The server page needs a built file the running page never loaded = a new build is out. */
export function serverHasNewAssets(server: string[], running: string[]): boolean {
  if (server.length === 0 || running.length === 0) return false;
  const have = new Set(running);
  return server.some((p) => !have.has(p));
}

let lastCheckAt = 0;
let found = false;
/** The built files of the newer page found on the server (to avoid reloading in a loop). */
let foundSig = '';
const listeners = new Set<(newer: boolean) => void>();

/**
 * Ask the server for the app page and compare. `force` skips the throttle (an "update" button
 * press). Never throws: offline or any error just means "no news".
 */
export async function checkForNewVersion(pagePath: string, opts: { force?: boolean; now?: number; fetcher?: typeof fetch } = {}): Promise<boolean> {
  const now = opts.now ?? Date.now();
  if (found) return true;
  if (!opts.force && now - lastCheckAt < VERSION_CHECK_MIN_GAP_MS) return false;
  lastCheckAt = now;
  try {
    const res = await (opts.fetcher ?? fetch)(pagePath, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return false;
    const html = await res.text();
    const server = assetsFromHtml(html);
    const newer = isNewer(entryFromHtml(html), currentEntry()) || serverHasNewAssets(server, currentAssets());
    if (newer) {
      foundSig = server.join(' ');
      found = true;
      for (const fn of [...listeners]) fn(true);
    }
    return newer;
  } catch {
    return false;
  }
}

/** Called when a newer version is found. Returns an unsubscribe function. */
export function onNewVersion(fn: (newer: boolean) => void): () => void {
  listeners.add(fn);
  if (found) fn(true);
  return () => listeners.delete(fn);
}

const AUTO_TRY_KEY = 'vp_auto_update_try';
/** Do not auto-reload again for the same new build within this time (the reload did not take). */
export const AUTO_UPDATE_RETRY_MS = 5 * 60_000;

/**
 * Automatic update (no button press): like applyNewVersion, but at most once per new build every
 * few minutes. If the phone still came back on the old version (e.g. the network dropped during
 * the reload), we do not keep reloading; the banner and the ☰ button stay for the user.
 */
export async function autoApplyNewVersion(opts: { now?: number; storage?: Pick<Storage, 'getItem' | 'setItem'> } = {}): Promise<boolean> {
  const now = opts.now ?? Date.now();
  let storage = opts.storage;
  try {
    storage ??= sessionStorage;
  } catch {
    /* private mode: no guard, still fine */
  }
  try {
    const prev = JSON.parse(storage?.getItem(AUTO_TRY_KEY) ?? 'null') as { sig: string; at: number } | null;
    if (prev && prev.sig === foundSig && now - prev.at < AUTO_UPDATE_RETRY_MS) return false;
    storage?.setItem(AUTO_TRY_KEY, JSON.stringify({ sig: foundSig, at: now }));
  } catch {
    /* ignore */
  }
  await applyNewVersion();
  return true;
}

/** Load the new version: refresh the service worker (field app), then reload the page. */
export async function applyNewVersion() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update();
  } catch {
    /* reload anyway */
  }
  location.reload();
}

/** Test helper. */
export function _resetVersionCheck() {
  lastCheckAt = 0;
  found = false;
  foundSig = '';
  listeners.clear();
}

/** "15 ธ.ค. 10:40" (Bangkok time) from the build time; "dev" when not built. */
export function versionLabel(iso: string | undefined = typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return 'dev';
  const b = new Date(d.getTime() + 7 * 3600_000);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const hh = String(b.getUTCHours()).padStart(2, '0');
  const mm = String(b.getUTCMinutes()).padStart(2, '0');
  return `${b.getUTCDate()} ${months[b.getUTCMonth()]} ${hh}:${mm}`;
}
