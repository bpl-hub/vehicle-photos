import { checkScan, type ScanConfig, type ScanSource } from '../../shared/scan';

/**
 * The scan screen's decisions (idea I), kept pure so they can be tested without a camera:
 * which code counts, when to warn, when to open manual entry, duplicates on this phone.
 */

export interface ScanState {
  /** scanning → ok (a passing code, waiting to go on) */
  phase: 'scanning' | 'ok' | 'dup';
  value: string | null;
  source: ScanSource | null;
  wrongCount: number;
  lastWrong: string;
  lastWrongAt: number;
  /** A failure was shown (for "show skip after a failure"). */
  failedOnce: boolean;
  /** Last time something was read (or the screen opened), for the "nothing readable" warning. */
  lastReadAt: number;
  manualOpen: boolean;
  msg: { kind: 'ok' | 'bad' | 'warn'; main: string; sub?: string } | null;
}

export type ScanEffect = 'ok' | 'fail' | 'dup' | null;

export function initialScan(cfg: ScanConfig, now: number): ScanState {
  return { phase: 'scanning', value: null, source: null, wrongCount: 0, lastWrong: '', lastWrongAt: 0, failedOnce: false, lastReadAt: now, manualOpen: cfg.manual === 'always', msg: null };
}

export interface ScanEnv {
  now: number;
  /** Already scanned on this phone (other sets of this work round). */
  isDuplicate: (v: string) => boolean;
  t: (k: string, vars?: Record<string, string | number>) => string;
}

function dupCheck(cfg: ScanConfig) {
  return cfg.dupScope === 'device' || cfg.dupScope === 'both';
}

function accepted(s: ScanState, cfg: ScanConfig, value: string, source: ScanSource, env: ScanEnv): [ScanState, ScanEffect] {
  if (dupCheck(cfg) && env.isDuplicate(value)) {
    return [
      { ...s, phase: 'dup', value, source, lastReadAt: env.now, msg: { kind: 'warn', main: env.t('scan_dup', { no: value }), sub: cfg.dupAction === 'block' ? env.t('scan_dup_block') : env.t('scan_dup_warn') } },
      'dup',
    ];
  }
  const sub = [env.t('scan_no_ocr'), cfg.dupScope === 'server' || cfg.dupScope === 'both' ? env.t('scan_server_dup_later') : ''].filter(Boolean).join(' · ');
  return [{ ...s, phase: 'ok', value, source, wrongCount: 0, lastReadAt: env.now, manualOpen: cfg.manual === 'always', msg: cfg.showNo ? { kind: 'ok', main: `✓ ${value}`, sub } : { kind: 'ok', main: env.t('scan_ok') } }, 'ok'];
}

/** Codes seen in one camera frame. */
export function onCodes(s: ScanState, cfg: ScanConfig, codes: string[], env: ScanEnv): [ScanState, ScanEffect] {
  if (s.phase !== 'scanning' || !codes.length) return [s, null];
  for (const raw of codes) {
    const r = checkScan(raw, cfg);
    if (r.ok) return accepted(s, cfg, r.value, 'scan', env);
  }
  const raw = codes[0].trim().slice(0, 80);
  // The camera keeps seeing the same wrong code: don't buzz again within the cool-down.
  if (raw === s.lastWrong && env.now - s.lastWrongAt < cfg.cooldownS * 1000) return [{ ...s, lastReadAt: env.now }, null];
  const wrongCount = s.wrongCount + 1;
  const openManual = cfg.manual !== 'off' && cfg.wrongN > 0 && wrongCount >= cfg.wrongN;
  const sub = [cfg.showWrong ? env.t('scan_read_value', { value: raw }) : '', openManual ? env.t('scan_wrong_n', { n: wrongCount }) : ''].filter(Boolean).join(' · ');
  return [
    {
      ...s,
      wrongCount,
      lastWrong: raw,
      lastWrongAt: env.now,
      lastReadAt: env.now,
      failedOnce: true,
      manualOpen: s.manualOpen || openManual || cfg.manual === 'auto',
      msg: { kind: 'bad', main: cfg.msgWrong || env.t('scan_wrong'), sub: sub || undefined },
    },
    'fail',
  ];
}

/** Nothing readable for a while (the secondary case). */
export function onTick(s: ScanState, cfg: ScanConfig, env: ScanEnv): [ScanState, ScanEffect] {
  if (s.phase !== 'scanning' || env.now - s.lastReadAt < cfg.unreadS * 1000) return [s, null];
  return [
    { ...s, lastReadAt: env.now, failedOnce: true, manualOpen: s.manualOpen || cfg.manual === 'auto', msg: { kind: 'bad', main: cfg.msgUnread || env.t('scan_unreadable'), sub: env.t('scan_unread_after', { s: cfg.unreadS }) } },
    'fail',
  ];
}

/** "ยืนยันเลขที่พิมพ์": the same rules as scanning (unless switched off), optionally typed twice. */
export function onManual(s: ScanState, cfg: ScanConfig, typed: string, again: string, env: ScanEnv): [ScanState, ScanEffect, string | null] {
  const r = checkScan(typed, cfg.manualRules ? cfg : { ...cfg, rules: [] });
  if (!r.value) return [s, 'fail', env.t('scan_manual_empty')];
  if (!r.ok) return [s, 'fail', r.errors[0] ?? env.t('scan_wrong')];
  if (cfg.manualTwice && checkScan(again, { ...cfg, rules: [] }).value !== r.value) return [s, 'fail', env.t('scan_manual_mismatch')];
  const [n, e] = accepted({ ...s, phase: 'scanning' }, cfg, r.value, cfg.manualFlag ? 'manual' : 'scan', env);
  return [{ ...n, manualOpen: cfg.manual === 'always' }, e, null];
}

/** Duplicate warning: "ไปต่อ" (warn only) or "สแกนใหม่". */
export function onDupAnswer(s: ScanState, cfg: ScanConfig, goOn: boolean, env: ScanEnv): ScanState {
  if (s.phase !== 'dup') return s;
  if (goOn && cfg.dupAction === 'warn') return { ...s, phase: 'ok', msg: { kind: 'ok', main: `✓ ${s.value}`, sub: env.t('scan_no_ocr') } };
  return { ...s, phase: 'scanning', value: null, source: null, lastReadAt: env.now, msg: null };
}

export function showSkip(s: ScanState, cfg: ScanConfig) {
  return cfg.skip === 'always' || (cfg.skip === 'afterFail' && s.failedOnce);
}

/** Numbers scanned on this phone today, newest first (for duplicates and the "recent" list). Never sent anywhere. */
export interface SeenEntry {
  v: string;
  src: 'scan' | 'manual' | 'ocr';
  at: number;
}
const SEEN_KEY = 'vp_scan_seen';

export function loadSeen(day: string): SeenEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
    return raw && raw.day === day && Array.isArray(raw.list) ? raw.list : [];
  } catch {
    return [];
  }
}

export function saveSeen(day: string, list: SeenEntry[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ day, list: list.slice(0, 300) }));
  } catch {
    /* private mode */
  }
}
