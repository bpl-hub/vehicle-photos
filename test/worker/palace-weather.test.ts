import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { testEnv } from './helpers';
import { palaceWeather, weatherKind } from '../../src/worker/services/weather';
import { palaceLight } from '../../src/worker/services/palace';
import type { Env } from '../../src/worker/env';

/** Real weather for "วังจิ๋ว ออฟฟิศ": MET Norway, asked by the Worker only, kept at least 3 hours. */
const HOUR = 3600_000;
const T0 = Date.UTC(2026, 11, 23, 2, 10);
const env = { ...testEnv, MET_CONTACT: 'https://example.com/contact' } as Env;

const forecast = (from: number, n = 60, symbol = (i: number) => (i === 0 ? 'clearsky_day' : 'heavyrainandthunder')) => ({
  properties: {
    timeseries: Array.from({ length: n }, (_, i) => ({
      time: new Date(Math.floor(from / HOUR) * HOUR + i * HOUR).toISOString(),
      data: { instant: { details: { air_temperature: 24.6 + i } }, next_1_hours: { summary: { symbol_code: symbol(i) } } },
    })),
  },
});
let calls: Request[] = [];
let answer: () => Response | Promise<Response>;
const offline = (): Response => {
  throw new Error('offline');
};

beforeEach(async () => {
  await testEnv.DB.prepare(`DELETE FROM settings WHERE key = 'palace_weather'`).run();
  calls = [];
  answer = () => Response.json(forecast(T0), { headers: { 'Last-Modified': 'Wed, 23 Dec 2026 02:00:00 GMT', Expires: new Date(T0 + 30 * 60_000).toUTCString() } });
  vi.stubGlobal('fetch', async (u: string, i?: RequestInit) => {
    calls.push(new Request(u, i));
    return answer();
  });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('palace weather', () => {
  it('asks nothing until the owner has set a contact (terms accepted)', async () => {
    expect(await palaceWeather({ ...env, MET_CONTACT: undefined }, T0)).toBeNull();
    expect(await palaceWeather({ ...env, MET_CONTACT: 'nothing useful' }, T0)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('says who is asking, and gives the forecast of the current hour', async () => {
    expect(await palaceWeather(env, T0)).toEqual({ kind: 'clear', temp: 25 });
    expect(calls[0].url).toBe('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=13.75&lon=100.5');
    expect(calls[0].headers.get('User-Agent')).toContain('https://example.com/contact');
    expect(await palaceWeather(env, T0 + HOUR)).toEqual({ kind: 'storm', temp: 26 });
    expect(calls).toHaveLength(1);
  });

  it('never asks more often than every 3 hours, also when it fails or many screens ask at once', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(() => palaceWeather(env, T0)));
    expect(calls).toHaveLength(1);
    await palaceWeather(env, T0 + 3 * HOUR - 1000);
    expect(calls).toHaveLength(1);
    answer = () => new Response('busy', { status: 503 });
    const later = T0 + 4 * HOUR;
    expect(await palaceWeather(env, later)).toEqual({ kind: 'storm', temp: 29 });
    expect(calls).toHaveLength(2);
    await palaceWeather(env, later + 2 * HOUR);
    expect(calls).toHaveLength(2);
  });

  it('does not ask before the time the service gave (Expires)', async () => {
    answer = () => Response.json(forecast(T0), { headers: { Expires: new Date(T0 + 6 * HOUR).toUTCString() } });
    await palaceWeather(env, T0);
    await palaceWeather(env, T0 + 5 * HOUR);
    expect(calls).toHaveLength(1);
    await palaceWeather(env, T0 + 6 * HOUR + 1000);
    expect(calls).toHaveLength(2);
  });

  it('"not changed" (304) keeps the forecast and counts as fresh', async () => {
    await palaceWeather(env, T0);
    answer = () => new Response(null, { status: 304 });
    await palaceWeather(env, T0 + 8 * HOUR);
    expect(calls[1].headers.get('If-Modified-Since')).toBe('Wed, 23 Dec 2026 02:00:00 GMT');
    answer = offline;
    expect(await palaceWeather(env, T0 + 15 * HOUR)).not.toBeNull();
  });

  it('nothing instead of a guess: first answer missing, broken, or older than 12 hours', async () => {
    answer = offline;
    expect(await palaceWeather(env, T0)).toBeNull();
    answer = () => Response.json({ properties: {} });
    expect(await palaceWeather(env, T0 + 4 * HOUR)).toBeNull();
    answer = () => Response.json(forecast(T0 + 8 * HOUR));
    expect(await palaceWeather(env, T0 + 8 * HOUR)).not.toBeNull();
    answer = () => new Response('', { status: 500 });
    expect(await palaceWeather(env, T0 + 19 * HOUR)).not.toBeNull();
    expect(await palaceWeather(env, T0 + 20 * HOUR + 1000)).toBeNull();
  });

  it('knows every kind of symbol, unknown ones give no weather', () => {
    const of = (s: string) => weatherKind(s);
    expect([of('clearsky_night'), of('fair_day'), of('partlycloudy_polartwilight'), of('cloudy'), of('fog')]).toEqual(['clear', 'clear', 'partly', 'cloudy', 'fog']);
    expect([of('lightrain'), of('heavyrainshowers_day'), of('sleet'), of('snow')]).toEqual(['rain', 'rain', 'rain', 'rain']);
    expect([of('rainandthunder'), of('lightssnowshowersandthunder_day')]).toEqual(['storm', 'storm']);
    expect(of('volcano')).toBeNull();
  });

  it('comes with the light part, and a weather failure does not break the numbers', async () => {
    expect((await palaceLight(env, T0)).weather).toEqual({ kind: 'clear', temp: 25 });
    await testEnv.DB.prepare(`UPDATE settings SET value = 'broken' WHERE key = 'palace_weather'`).run();
    answer = offline;
    const l = await palaceLight(env, T0);
    expect(l.weather).toBeNull();
    expect(l.total).toBeGreaterThanOrEqual(0);
  });
});
