import { useEffect, useRef } from 'react';
import { api } from './api';
import { isIdle, onWake, trackActivity } from './activity';

/** Light "I'm here" ping while the page is visible, so admins can see who is online right now.
 *  The server writes last-seen only when the previous write is over 5 minutes old, so a ping
 *  every 5.5 minutes writes once per ping (~1 D1 write per device per 5.5 min) and the
 *  11-minute "online now" window always covers two pings. */
export const PRESENCE_PING_MS = 5.5 * 60_000;

/** @param stopWhenIdle stop pinging after 10 minutes without mouse/touch/keyboard input (dashboard). */
export function usePresence(url: string | null, opts: { stopWhenIdle?: boolean; onResult?: (body: any) => void } = {}) {
  const stopWhenIdle = !!opts.stopWhenIdle;
  const onResult = useRef(opts.onResult);
  onResult.current = opts.onResult;
  useEffect(() => {
    if (!url) return;
    if (stopWhenIdle) trackActivity();
    const ping = () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
      if (stopWhenIdle && isIdle()) return;
      void api('GET', url).then((b) => onResult.current?.(b), () => undefined);
    };
    const t = setInterval(ping, PRESENCE_PING_MS);
    document.addEventListener('visibilitychange', ping);
    const offWake = stopWhenIdle ? onWake(ping) : () => undefined;
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', ping);
      offWake();
    };
  }, [url, stopWhenIdle]);
}
