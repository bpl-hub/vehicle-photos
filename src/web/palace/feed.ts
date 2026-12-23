import type { PalaceBacklog } from '../../shared/palace';

export const LIGHT_EVERY_MS = 60_000;
/** Numbers older than this (light part) are shown as unknown instead of wrong. */
export const STALE_AFTER_MS = 5 * 60_000;

export interface FeedOptions<L> {
  get: (path: string) => Promise<unknown>;
  light: string;
  backlog: string;
  backlogEveryMs: number;
  /** false = hidden tab, nobody there, or the screen rests: ask nothing. */
  active: () => boolean;
  /** null = could not be loaded for a while. */
  onLight: (v: L | null) => void;
  onBacklog: (v: PalaceBacklog | null) => void;
  onError?: (e: unknown) => void;
}

/** Loads the two parts on their own clocks, only while someone can see them. */
export function startFeed<L>(o: FeedOptions<L>) {
  let stopped = false;
  const part = <T>(path: string, every: number, staleAfter: number, give: (v: T | null) => void) => {
    let askedAt = -Infinity;
    let gotAt: number | null = null;
    let busy = false;
    return async () => {
      const now = Date.now();
      // Timers may fire a little early: allow half a second.
      if (busy || stopped || now - askedAt < every - 500 || !o.active()) return;
      busy = true;
      askedAt = now;
      try {
        const v = (await o.get(path)) as T;
        if (stopped) return;
        gotAt = Date.now();
        give(v);
      } catch (e) {
        if (stopped) return;
        if (gotAt !== null && Date.now() - gotAt > staleAfter) {
          gotAt = null;
          give(null);
        }
        o.onError?.(e);
      } finally {
        busy = false;
      }
    };
  };
  const parts = [
    part<L>(o.light, LIGHT_EVERY_MS, STALE_AFTER_MS, o.onLight),
    part<PalaceBacklog>(o.backlog, o.backlogEveryMs, o.backlogEveryMs + STALE_AFTER_MS, o.onBacklog),
  ];
  const wake = () => parts.forEach((p) => void p());
  const timer = setInterval(wake, 5000);
  wake();
  return {
    /** Someone is back: load now what is due (a part asked recently is not asked again). */
    wake,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
