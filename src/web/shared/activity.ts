/**
 * "Is someone actually at this screen?" A tab can be visible on a desk with nobody
 * there; auto-refresh and presence pings stop after IDLE_AFTER_MS without input, so
 * an unattended dashboard stops spending Worker requests and D1 reads. The first
 * input after that wakes everything up again (listeners refresh at once).
 */
export const IDLE_AFTER_MS = 10 * 60_000;

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

let lastInputAt = Date.now();
let started = false;
const wakeListeners = new Set<() => void>();

export function idleFor(now = Date.now(), last = lastInputAt): number {
  return Math.max(0, now - last);
}

export function isIdle(now = Date.now(), idleAfterMs = IDLE_AFTER_MS, last = lastInputAt): boolean {
  return idleFor(now, last) >= idleAfterMs;
}

/** Record user input. Returns true when this input ends an idle period. */
export function noteInput(now = Date.now()): boolean {
  const wasIdle = isIdle(now);
  lastInputAt = now;
  if (wasIdle) for (const fn of [...wakeListeners]) fn();
  return wasIdle;
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const on = () => noteInput();
  for (const ev of INPUT_EVENTS) window.addEventListener(ev, on, { passive: true, capture: true });
}

/** Call `fn` when the user comes back after being idle. Returns an unsubscribe function. */
export function onWake(fn: () => void): () => void {
  start();
  wakeListeners.add(fn);
  return () => wakeListeners.delete(fn);
}

/** Starts input tracking (idempotent). */
export function trackActivity() {
  start();
}

/** Test helper. */
export function _resetActivity(now = Date.now()) {
  lastInputAt = now;
  wakeListeners.clear();
}
