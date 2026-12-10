import { describe, it, expect, beforeEach, vi } from 'vitest';
import { IDLE_AFTER_MS, _resetActivity, isIdle, noteInput, onWake } from '../../src/web/shared/activity';
import { PRESENCE_PING_MS } from '../../src/web/shared/presence';

describe('idle detection (dashboard auto-refresh)', () => {
  const t0 = 1_000_000;
  beforeEach(() => _resetActivity(t0));

  it('is active right after input and idle after 10 minutes without input', () => {
    expect(isIdle(t0 + 60_000)).toBe(false);
    expect(isIdle(t0 + IDLE_AFTER_MS - 1)).toBe(false);
    expect(isIdle(t0 + IDLE_AFTER_MS)).toBe(true);
  });

  it('wakes listeners only on the first input after an idle period', () => {
    const fn = vi.fn();
    onWake(fn);
    expect(noteInput(t0 + 1_000)).toBe(false);
    expect(fn).not.toHaveBeenCalled();
    expect(noteInput(t0 + 1_000 + IDLE_AFTER_MS)).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    noteInput(t0 + 2_000 + IDLE_AFTER_MS);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes', () => {
    const fn = vi.fn();
    const off = onWake(fn);
    off();
    noteInput(t0 + IDLE_AFTER_MS);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('presence ping interval', () => {
  it('is just over the 5-minute last-seen write throttle and two pings fit the 11-minute online window', () => {
    expect(PRESENCE_PING_MS).toBeGreaterThan(5 * 60_000);
    expect(PRESENCE_PING_MS * 2).toBeLessThanOrEqual(11 * 60_000);
  });
});
