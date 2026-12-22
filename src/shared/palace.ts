/** "วังจิ๋ว ออฟฟิศ": the totals the 3D palace shows (dashboard page and other screens). No names, plates or ids. */

export type PalaceAlertKey = 'd1_read' | 'd1_write' | 'drive' | 'ocr_down';
/** Share of a free quota: whole percent + the system's alert level (0/50/70/90/100). */
export interface PalaceGauge {
  pct: number;
  level: number;
}
export type PalaceSky = 'clear' | 'partly' | 'cloudy' | 'rain' | 'storm' | 'fog';
export interface PalaceWeather {
  kind: PalaceSky;
  temp: number;
}

/** Cheap part, every 60 s. */
export interface PalaceLight {
  /** Server time of this answer (UTC ms). */
  at: number;
  /** Bangkok day the "today" numbers belong to. */
  date: string;
  total: number;
  complete: number;
  missing: number;
  ocrWaiting: number;
  ocrOnline: number;
  ocrComputers: number;
  /** When the newest finished set of today came in. */
  lastSetAt: number | null;
  /** null = not measured yet. */
  drive: PalaceGauge | null;
  /** connected = the Cloudflare statistics key is set; null values = no number for today yet. */
  d1: { connected: boolean; read: PalaceGauge | null; write: PalaceGauge | null };
  /** Urgent alerts only (90 % and above, or every OCR computer down for 30 minutes). */
  alerts: PalaceAlertKey[];
  online: number;
  exports: number;
  /** null = unknown: show the sky by the clock and no weather text. */
  weather: PalaceWeather | null;
}

/** Heavier part: follow-up work of the last `days` days. */
export interface PalaceBacklog {
  at: number;
  days: number;
  pmd: number;
  aaa: number;
  customer: number;
  none: number;
  matched: number;
  unmatched: number;
  noPlate: number;
}

/** Night rest of the other screens (Bangkok time, HH:MM). */
export interface PalaceRest {
  on: boolean;
  from: string;
  to: string;
}
export const DEFAULT_REST: PalaceRest = { on: true, from: '20:00', to: '06:00' };
export const MAX_SCREENS = 5;
export const PALACE_CODE_LENGTH = 10;

export interface PalaceScreen {
  id: string;
  name: string;
  on: boolean;
  createdAt: number;
  lastUsedAt: number | null;
}
export interface PalaceScreensInfo {
  screens: PalaceScreen[];
  rest: PalaceRest;
  /** false when the Worker has no TOKEN_ENC_KEY: codes cannot be stored safely. */
  canCreate: boolean;
}
export interface PalaceScreenView {
  screen: { name: string };
  rest: PalaceRest;
  light: PalaceLight;
}

/** Is it rest time now? Works over midnight (20:00 → 06:00). Bangkok time whatever zone the device is set to. */
export function isResting(rest: PalaceRest, now: number): boolean {
  if (!rest.on) return false;
  const min = Math.floor((now / 60_000 + 7 * 60) % 1440);
  const of = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const from = of(rest.from);
  const to = of(rest.to);
  return from < to ? min >= from && min < to : min >= from || min < to;
}
