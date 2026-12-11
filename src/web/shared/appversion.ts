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

let lastCheckAt = 0;
let found = false;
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
    const newer = isNewer(entryFromHtml(await res.text()), currentEntry());
    if (newer) {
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
  listeners.clear();
}
