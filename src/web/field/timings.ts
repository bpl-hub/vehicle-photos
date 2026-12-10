import type { SetTiming } from './engine';

/**
 * Speed measurement for "Done" (idea D). Kept in this phone's storage only (last 20 sets);
 * nothing is sent to the server. Shown as a short summary in the field app's menu.
 */
const KEY = 'vp_set_timings';
const KEEP = 20;

export function saveSetTiming(t: SetTiming, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  try {
    const list = loadSetTimings(storage);
    list.push({ at: t.at, finalize: Math.round(t.finalize), photos: t.photos.map((p) => ({ begin: Math.round(p.begin), upload: Math.round(p.upload), complete: Math.round(p.complete), total: Math.round(p.total) })) });
    storage.setItem(KEY, JSON.stringify(list.slice(-KEEP)));
  } catch {
    /* private mode / storage full: measuring is optional */
  }
}

export function loadSetTimings(storage: Pick<Storage, 'getItem'> = localStorage): SetTiming[] {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export interface TimingSummary {
  sets: number;
  photos: number;
  /** Averages in seconds (one decimal). */
  begin: number;
  upload: number;
  complete: number;
  photoTotal: number;
  finalize: number;
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 100) / 10 : 0);

export function summarizeTimings(list: SetTiming[]): TimingSummary | null {
  if (!list.length) return null;
  const photos = list.flatMap((s) => s.photos);
  return {
    sets: list.length,
    photos: photos.length,
    begin: avg(photos.map((p) => p.begin)),
    upload: avg(photos.map((p) => p.upload)),
    complete: avg(photos.map((p) => p.complete)),
    photoTotal: avg(photos.map((p) => p.total)),
    finalize: avg(list.map((s) => s.finalize)),
  };
}
