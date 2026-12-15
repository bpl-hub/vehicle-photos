/**
 * True on iPhone / iPad in a browser tab (Safari, Chrome, …), where the browser's bottom bar
 * floats over the page (iOS 26) and 100dvh reaches under it. The home-screen app has no bar.
 */
export function browserTabBarCoversPage(nav: Navigator & { standalone?: boolean }, standaloneMedia?: boolean): boolean {
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1) || /iPad/.test(ua);
  if (!ios) return false;
  const standalone =
    nav.standalone === true ||
    (standaloneMedia ?? (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches));
  return !standalone;
}
