import type { Env } from '../env';
import { palaceBacklog, palaceLight } from './palace';

/**
 * "เมืองงาน BPL" is another website that shows totals of several systems. We send ours to it;
 * it never asks us. Totals only (the same as the palace: no names, plates or parcel numbers).
 * Without CITY_URL and CITY_KEY nothing is read or sent.
 */
const TIMEOUT_MS = 5000;
/** The 30-day part reads every set of those days: enough to count it again once an hour. */
const BACKLOG_MAX_AGE_MS = 60 * 60_000;

/** Never throws: the city being slow or down must not break anything here. */
export async function sendToCity(env: Env, { backlog }: { backlog: boolean }, now = Date.now()): Promise<void> {
  if (!env.CITY_URL || !env.CITY_KEY) return;
  try {
    const body = {
      light: await palaceLight(env, now),
      backlog: backlog ? await palaceBacklog(env, now, BACKLOG_MAX_AGE_MS) : undefined,
    };
    const res = await fetch(`${env.CITY_URL.replace(/\/+$/, '')}/api/ingest/vehicle-photos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.CITY_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // The key goes to this address only.
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) console.warn('city did not take the totals', res.status);
  } catch (e) {
    console.warn('could not send totals to the city', (e as Error).name);
  }
}
