import { describe, expect, it } from 'vitest';
import { voiceFor } from '../../src/web/field/sound';
import { loadSetTimings, saveSetTiming, summarizeTimings } from '../../src/web/field/timings';

class MemStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

describe('Done sound: phone voice', () => {
  it('picks a Thai voice for th, and none when the phone has no Thai voice', () => {
    expect(voiceFor('th', [{ lang: 'en-US' }, { lang: 'th-TH' }])?.lang).toBe('th-TH');
    expect(voiceFor('th', [{ lang: 'th_TH' }])?.lang).toBe('th_TH');
    expect(voiceFor('th', [{ lang: 'en-US' }, { lang: 'ja-JP' }])).toBeNull();
    expect(voiceFor('en', [{ lang: 'th-TH' }, { lang: 'en-GB' }])?.lang).toBe('en-GB');
  });
});

describe('Done speed: measured on this phone only', () => {
  it('keeps the last 20 sets and averages them in seconds', () => {
    const st = new MemStorage();
    for (let i = 0; i < 25; i++) {
      saveSetTiming({ at: i, finalize: 400, photos: [{ begin: 300, upload: 1500, complete: 700, total: 2600 }, { begin: 100, upload: 500, complete: 300, total: 1000 }] }, st);
    }
    const list = loadSetTimings(st);
    expect(list).toHaveLength(20);
    expect(list[0].at).toBe(5);
    expect(summarizeTimings(list)).toEqual({ sets: 20, photos: 40, begin: 0.2, upload: 1, complete: 0.5, photoTotal: 1.8, finalize: 0.4 });
    expect(summarizeTimings([])).toBeNull();
  });
});
