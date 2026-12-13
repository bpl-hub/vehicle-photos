import { describe, expect, it } from 'vitest';
import { DEFAULT_SCAN, type ScanConfig } from '../../src/shared/scan';
import { initialScan, onCodes, onDupAnswer, onManual, onTick, showSkip, type ScanEnv } from '../../src/web/field/scanflow';

const t = (k: string, v?: Record<string, string | number>) => (v ? `${k}:${JSON.stringify(v)}` : k);
const env = (now: number, dups: string[] = []): ScanEnv => ({ now, t, isDuplicate: (v) => dups.includes(v) });
const cfg: ScanConfig = { ...DEFAULT_SCAN };

describe('scan screen logic (idea I)', () => {
  it('a passing code is accepted (no OCR); a wrong one buzzes and scanning goes on', () => {
    let s = initialScan(cfg, 0);
    let e;
    [s, e] = onCodes(s, cfg, ['NR612010545192376'], env(100));
    expect(e).toBe('fail');
    expect(s.phase).toBe('scanning');
    expect(s.msg).toMatchObject({ kind: 'bad', main: cfg.msgWrong });
    expect(s.msg?.sub).toContain('NR612010545192376');
    // QR + barcode in the same frame: any passing one wins.
    [s, e] = onCodes(s, cfg, ['13B-21920-00', 'tH65019DYA1W7c'], env(200));
    expect(e).toBe('ok');
    expect(s).toMatchObject({ phase: 'ok', value: 'TH65019DYA1W7C', source: 'scan' });
    expect(s.msg?.sub).toContain('scan_no_ocr');
    // Once accepted, more frames change nothing.
    expect(onCodes(s, cfg, ['TH99999AAAAAAA'], env(300))[1]).toBeNull();
  });

  it('the same wrong code is not reported again within the cool-down; 3 wrong in a row open manual entry', () => {
    let s = initialScan(cfg, 0);
    let e;
    [s, e] = onCodes(s, cfg, ['X1'], env(0));
    [s, e] = onCodes(s, cfg, ['X1'], env(1000));
    expect(e).toBeNull();
    expect(s.wrongCount).toBe(1);
    [s] = onCodes(s, cfg, ['X1'], env(2500));
    expect(s.manualOpen).toBe(false);
    [s] = onCodes(s, cfg, ['X2'], env(2600));
    expect(s.wrongCount).toBe(3);
    expect(s.manualOpen).toBe(true);
    expect(onCodes(initialScan({ ...cfg, manual: 'off' }, 0), { ...cfg, manual: 'off', wrongN: 1 }, ['X'], env(0))[0].manualOpen).toBe(false);
  });

  it('nothing readable for unreadS seconds → the secondary warning, once per period', () => {
    let s = initialScan(cfg, 0);
    expect(onTick(s, cfg, env(7000))[1]).toBeNull();
    let e;
    [s, e] = onTick(s, cfg, env(8000));
    expect(e).toBe('fail');
    expect(s.msg?.main).toBe(cfg.msgUnread);
    expect(onTick(s, cfg, env(9000))[1]).toBeNull();
  });

  it('typed numbers follow the same rules; optional typing twice; marked manual', () => {
    const s = initialScan(cfg, 0);
    expect(onManual(s, cfg, 'NR612010545192376', '', env(0))[2]).toContain('ต้องขึ้นต้นด้วย TH');
    expect(onManual(s, cfg, '', '', env(0))[2]).toBe('scan_manual_empty');
    const twice = { ...cfg, manualTwice: true };
    expect(onManual(s, twice, 'TH01179ERBF00A', 'TH01179ERBF00B', env(0))[2]).toBe('scan_manual_mismatch');
    const [ok, e, err] = onManual(s, twice, 'th01179erbf00a', 'TH01179ERBF00A', env(0));
    expect(err).toBeNull();
    expect(e).toBe('ok');
    expect(ok).toMatchObject({ phase: 'ok', value: 'TH01179ERBF00A', source: 'manual' });
    expect(onManual(s, { ...cfg, manualFlag: false }, 'TH01179ERBF00A', '', env(0))[0].source).toBe('scan');
    expect(onManual(s, { ...cfg, manualRules: false }, 'anything', '', env(0))[2]).toBeNull();
  });

  it('duplicates on this phone: warn (go on or rescan) or block', () => {
    let [s, e] = onCodes(initialScan(cfg, 0), cfg, ['TH65019DYA1W7C'], env(0, ['TH65019DYA1W7C']));
    expect(e).toBe('dup');
    expect(s.phase).toBe('dup');
    expect(onDupAnswer(s, cfg, true, env(1)).phase).toBe('ok');
    expect(onDupAnswer(s, cfg, false, env(1))).toMatchObject({ phase: 'scanning', value: null });
    const block = { ...cfg, dupAction: 'block' as const };
    [s] = onCodes(initialScan(block, 0), block, ['TH65019DYA1W7C'], env(0, ['TH65019DYA1W7C']));
    expect(onDupAnswer(s, block, true, env(1)).phase).toBe('scanning');
    // Server-only checking does not look at this phone's list.
    const server = { ...cfg, dupScope: 'server' as const };
    expect(onCodes(initialScan(server, 0), server, ['TH65019DYA1W7C'], env(0, ['TH65019DYA1W7C']))[0].phase).toBe('ok');
  });

  it('skip button: always, only after a failure, or never', () => {
    const s = initialScan(cfg, 0);
    expect(showSkip(s, cfg)).toBe(true);
    expect(showSkip(s, { ...cfg, skip: 'afterFail' })).toBe(false);
    expect(showSkip({ ...s, failedOnce: true }, { ...cfg, skip: 'afterFail' })).toBe(true);
    expect(showSkip(s, { ...cfg, skip: 'off' })).toBe(false);
  });
});
