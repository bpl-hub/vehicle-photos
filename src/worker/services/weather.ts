import type { Env } from '../env';
import type { PalaceWeather } from '../../shared/palace';

/**
 * Real weather in Bangkok for "วังจิ๋ว ออฟฟิศ", from MET Norway (Locationforecast 2.0).
 * Terms read 2026-12-23 (https://docs.api.met.no/doc/TermsOfService):
 *  - free, also for commercial use; credit "MET Norway" with a link to CC BY 4.0 (shown in the time label);
 *  - a person in charge must accept the terms, and every request must say who asks, with a way to reach
 *    them. So nothing is asked until the owner sets MET_CONTACT (company web page or email);
 *  - outside the Nordic area wait at least 3 hours, never ask before "Expires", use If-Modified-Since.
 */
const URL_ = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=13.75&lon=100.5';
const KEY = 'palace_weather';
const HOUR = 3600_000;
const EVERY_MS = 3 * HOUR;
const TOO_OLD_MS = 12 * HOUR;
/** Enough hours to last through 304 answers and the 12 hours a kept forecast may be used. */
const KEEP_HOURS = 48;
const TIMEOUT_MS = 4000;

interface Kept {
  /** When the service last confirmed this forecast. */
  at: number;
  expires: number;
  lastModified: string | null;
  /** [hour (UTC ms), °C, symbol] */
  hours: [number, number, string][];
}

export function weatherKind(symbol: string): PalaceWeather['kind'] | null {
  const s = symbol.replace(/_(day|night|polartwilight)$/, '');
  if (s.endsWith('andthunder')) return 'storm';
  if (/(rain|sleet|snow)(showers)?$/.test(s)) return 'rain';
  if (s === 'clearsky' || s === 'fair') return 'clear';
  if (s === 'partlycloudy') return 'partly';
  return s === 'cloudy' || s === 'fog' ? s : null;
}

const validContact = (s: string | undefined) => {
  const c = s?.trim() ?? '';
  return /^(https:\/\/)?[\x21-\x7e]+\.[\x21-\x7e]{2,}$/.test(c) && c.length <= 200 ? c : null;
};

function parseForecast(body: any): Kept['hours'] {
  const out: Kept['hours'] = [];
  for (const e of body?.properties?.timeseries?.slice(0, KEEP_HOURS) ?? []) {
    const at = Date.parse(e?.time);
    const temp = e?.data?.instant?.details?.air_temperature;
    const symbol = (e?.data?.next_1_hours ?? e?.data?.next_6_hours)?.summary?.symbol_code;
    if (at && typeof temp === 'number' && typeof symbol === 'string') out.push([at, temp, symbol]);
  }
  if (!out.length) throw new Error('no forecast in the answer');
  return out;
}

async function ask(contact: string, kept: Kept | null, now: number): Promise<Kept> {
  const headers: Record<string, string> = { 'User-Agent': `office-palace/1.0 ${contact}`, Accept: 'application/json' };
  if (kept?.lastModified) headers['If-Modified-Since'] = kept.lastModified;
  const res = await fetch(URL_, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const expires = Date.parse(res.headers.get('Expires') ?? '') || 0;
  if (res.status === 304 && kept) return { ...kept, at: now, expires };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (res.status === 203) console.warn('palace weather: this version of the MET Norway service will be closed');
  return { at: now, expires, lastModified: res.headers.get('Last-Modified'), hours: parseForecast(await res.json()) };
}

function load(value: string | undefined): Kept | null {
  try {
    const k = JSON.parse(value ?? 'null') as Kept | null;
    return Array.isArray(k?.hours) ? k : null;
  } catch {
    return null;
  }
}

/** null = not known (not set up, failed, or too old): the sky follows the clock and no weather is shown. */
export async function palaceWeather(env: Env, now = Date.now()): Promise<PalaceWeather | null> {
  const contact = validContact(env.MET_CONTACT);
  if (!contact) return null;
  const row = await env.DB.prepare(`SELECT value, updated_at FROM settings WHERE key = ?`).bind(KEY).first<{ value: string; updated_at: number }>();
  let kept = load(row?.value);
  // updated_at = last time we asked, also when it failed.
  if (now - (row?.updated_at ?? 0) >= EVERY_MS && now >= (kept?.expires ?? 0)) {
    // Only one of the screens asking at the same moment gets to ask the service.
    const turn = await env.DB.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?1, 'null', ?2)
       ON CONFLICT(key) DO UPDATE SET updated_at = ?2 WHERE updated_at <= ?3`,
    )
      .bind(KEY, now, now - EVERY_MS)
      .run();
    if (turn.meta.changes) {
      try {
        kept = await ask(contact, kept, now);
        await env.DB.prepare(`UPDATE settings SET value = ?2 WHERE key = ?1`).bind(KEY, JSON.stringify(kept)).run();
      } catch (e) {
        console.warn('palace weather', (e as Error).message);
      }
    }
  }
  if (!kept || now - kept.at > TOO_OLD_MS) return null;
  const hour = kept.hours.find(([at]) => at <= now && now < at + HOUR);
  const kind = hour && weatherKind(hour[2]);
  return hour && kind ? { kind, temp: Math.round(hour[1]) } : null;
}
