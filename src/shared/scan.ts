/**
 * Idea I: "สแกนโค้ดก่อนถ่าย" — an option of a parcel-label step (ocrKind 'parcel').
 * The phone scans the label's barcode / QR live before the photo; a code that passes the
 * step's format rules becomes the parcel number and that photo is not sent to OCR.
 * "ข้ามสแกน" takes the photo as before and OCR reads it as before.
 *
 * Everything here is pure (shared by the dashboard editor, the field app and the Worker).
 */

export type ScanFormat = 'code128' | 'qr' | 'ean' | 'code39';
export const SCAN_FORMATS: ScanFormat[] = ['code128', 'qr', 'ean', 'code39'];

export type ScanCharset = 'upnum' | 'num' | 'alpha' | 'any';
export const SCAN_CHARSETS: Record<ScanCharset, { re: string; err: string; label: string }> = {
  upnum: { re: '[A-Z0-9]', err: 'ตัวพิมพ์ใหญ่หรือตัวเลขเท่านั้น', label: 'A-Z และ 0-9' },
  num: { re: '[0-9]', err: 'ตัวเลขเท่านั้น', label: 'ตัวเลขล้วน' },
  alpha: { re: '[A-Za-z]', err: 'ตัวอักษรเท่านั้น', label: 'ตัวอักษรล้วน' },
  any: { re: '.', err: '', label: 'อะไรก็ได้' },
};

/** One format rule ("กฎล็อกรูปแบบ"). A code passes when it matches at least one rule. */
export interface ScanRule {
  name: string;
  mode: 'simple' | 'regex';
  /** Comma-separated allowed prefixes, e.g. "TH,FL". */
  prefixes: string;
  suffix: string;
  /** 0 = no limit. */
  min: number;
  max: number;
  charset: ScanCharset;
  regex: string;
}

export type ScanSound = 'buzz' | 'double' | 'descend' | 'none';
export const SCAN_LINES = ['red', 'green', 'pulse', 'sweep', 'none'] as const;
export const SCAN_FRAMES = ['box', 'corner', 'round'] as const;
export const SCAN_MASCOTS = ['', 'fox', 'cat', 'robot', 'box', 'elephant'] as const;

export interface ScanConfig {
  enabled: boolean;
  formats: ScanFormat[];
  rules: ScanRule[];
  /** Linked rule set ("ผูกกับชุด"): its current rules replace `rules` everywhere it is used. */
  preset?: string;
  trim: boolean;
  upper: boolean;
  // 3) after a good scan
  showNo: boolean;
  okSound: boolean;
  autoNext: boolean;
  delayMs: number;
  // 3.1) skip scanning → photo + OCR as before
  skip: 'off' | 'always' | 'afterFail';
  // 4) duplicates
  dupScope: 'device' | 'server' | 'both' | 'none';
  dupAction: 'warn' | 'block';
  // 5) wrong / unreadable
  wrongN: number;
  cooldownS: number;
  showWrong: boolean;
  unreadS: number;
  failDisplay: 'banner' | 'popup';
  msgUnread: string;
  msgWrong: string;
  failSound: ScanSound;
  failVibrate: boolean;
  manual: 'off' | 'button' | 'auto' | 'always';
  manualRules: boolean;
  manualTwice: boolean;
  manualFlag: boolean;
  // 6) helpers
  torchZoom: boolean;
  frameColor: boolean;
  counter: boolean;
  // 7) looks (decoration only)
  line: (typeof SCAN_LINES)[number];
  frame: (typeof SCAN_FRAMES)[number];
  mascot: (typeof SCAN_MASCOTS)[number];
}

/** Flash labels: "TH" + 4-5 digits + letters/digits, 12–16 characters in all (see isParcelNo). */
export const FLASH_RULE: ScanRule = { name: 'พัสดุ Flash', mode: 'simple', prefixes: 'TH', suffix: '', min: 12, max: 16, charset: 'upnum', regex: '' };
export const BUILTIN_PRESETS: Record<string, ScanRule[]> = { 'พัสดุ Flash (TH 12–16 ตัว)': [FLASH_RULE] };

export const DEFAULT_SCAN: ScanConfig = {
  enabled: true,
  formats: ['code128', 'qr'],
  rules: [FLASH_RULE],
  trim: true,
  upper: true,
  showNo: true,
  okSound: true,
  autoNext: true,
  delayMs: 800,
  skip: 'always',
  dupScope: 'device',
  dupAction: 'warn',
  wrongN: 3,
  cooldownS: 2,
  showWrong: true,
  unreadS: 8,
  failDisplay: 'banner',
  msgUnread: 'อ่านโค้ดไม่ได้ ลองขยับกล้องหรือเปิดไฟ',
  msgWrong: 'นี่ไม่ใช่เลขพัสดุ สแกนบาร์โค้ดที่ถูกต้อง',
  failSound: 'buzz',
  failVibrate: true,
  manual: 'button',
  manualRules: true,
  manualTwice: false,
  manualFlag: true,
  torchZoom: true,
  frameColor: true,
  counter: true,
  line: 'red',
  frame: 'corner',
  mascot: 'fox',
};

export const newScanRule = (o: Partial<ScanRule> = {}): ScanRule => ({ name: '', mode: 'simple', prefixes: '', suffix: '', min: 0, max: 0, charset: 'any', regex: '', ...o });

export function normScan(raw: string, cfg: Pick<ScanConfig, 'trim' | 'upper'>): string {
  let v = raw ?? '';
  if (cfg.trim) v = v.trim();
  if (cfg.upper) v = v.toUpperCase();
  return v;
}

/** Why a value fails one rule (empty = it passes). */
export function ruleErrors(r: ScanRule, v: string, upper: boolean): string[] {
  const errs: string[] = [];
  if (r.mode === 'regex') {
    try {
      if (!new RegExp(r.regex).test(v)) errs.push('ไม่ตรง Regex');
    } catch {
      errs.push('Regex เขียนไม่ถูกต้อง');
    }
    return errs;
  }
  const P = (r.prefixes ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const S = upper ? (r.suffix ?? '').trim().toUpperCase() : (r.suffix ?? '').trim();
  let body = v;
  if (P.length) {
    const h = P.find((x) => v.startsWith(upper ? x.toUpperCase() : x));
    if (!h) errs.push(`ต้องขึ้นต้นด้วย ${P.join(' หรือ ')}`);
    else body = v.slice(h.length);
  }
  if (S) {
    if (!v.endsWith(S)) errs.push(`ต้องลงท้ายด้วย ${S}`);
    else body = body.slice(0, body.length - S.length);
  }
  if (r.min && v.length < r.min) errs.push(`สั้นไป (มี ${v.length} ต้อง ≥ ${r.min})`);
  if (r.max && v.length > r.max) errs.push(`ยาวไป (มี ${v.length} ต้อง ≤ ${r.max})`);
  const cs = SCAN_CHARSETS[r.charset] ?? SCAN_CHARSETS.any;
  if (r.charset !== 'any' && body && !new RegExp(`^${cs.re}+$`).test(body)) errs.push(`หลังเลขนำ ${cs.err}`);
  return errs;
}

export interface ScanCheck {
  value: string;
  ok: boolean;
  errors: string[];
  rule?: ScanRule | null;
}

/** Passes when it matches at least one rule; no rules = any non-empty value passes. */
export function checkScan(raw: string, cfg: Pick<ScanConfig, 'trim' | 'upper' | 'rules'>): ScanCheck {
  const value = normScan(raw, cfg);
  if (!value) return { value, ok: false, errors: ['ยังไม่มีค่า'] };
  if (!cfg.rules.length) return { value, ok: true, errors: [], rule: null };
  const errors: string[] = [];
  for (const r of cfg.rules) {
    const e = ruleErrors(r, value, cfg.upper);
    if (!e.length) return { value, ok: true, errors: [], rule: r };
    errors.push(`กฎ "${r.name || 'ไม่มีชื่อ'}": ${e.join(', ')}`);
  }
  return { value, ok: false, errors };
}

/** Short Thai summary of a rule, for the editor. */
export function ruleSummary(r: ScanRule): string {
  if (r.mode === 'regex') return r.regex || '(ยังไม่ใส่ Regex)';
  const s: string[] = [];
  const P = r.prefixes.split(',').map((x) => x.trim()).filter(Boolean);
  if (P.length) s.push(`ขึ้นต้น ${P.join('/')}`);
  if (r.suffix) s.push(`ลงท้าย ${r.suffix}`);
  if (r.min || r.max) s.push(r.min === r.max ? `ยาว ${r.min}` : `ยาว ${r.min || 0}–${r.max || '∞'}`);
  if (r.charset !== 'any') s.push(SCAN_CHARSETS[r.charset].label);
  return s.join(' · ') || 'ทุกค่า';
}

/** The step's effective rules: a linked rule set wins while it still exists. */
export function effectiveScan(cfg: ScanConfig, presets: Record<string, ScanRule[]> | null | undefined): ScanConfig {
  const linked = cfg.preset ? (presets?.[cfg.preset] ?? BUILTIN_PRESETS[cfg.preset]) : undefined;
  return linked ? { ...cfg, rules: linked } : cfg;
}

const str = (v: unknown, max: number, dflt: string) => (typeof v === 'string' ? v.slice(0, max) : dflt);
const int = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const pick = <T extends string>(v: unknown, all: readonly T[], dflt: T): T => (all.includes(v as T) ? (v as T) : dflt);
const bool = (v: unknown, dflt: boolean) => (typeof v === 'boolean' ? v : dflt);

export function sanitizeRule(raw: any): ScanRule {
  const r = raw ?? {};
  return {
    name: str(r.name, 60, ''),
    mode: pick(r.mode, ['simple', 'regex'] as const, 'simple'),
    prefixes: str(r.prefixes, 120, ''),
    suffix: str(r.suffix, 30, ''),
    min: int(r.min, 0, 200, 0),
    max: int(r.max, 0, 200, 0),
    charset: pick(r.charset, Object.keys(SCAN_CHARSETS) as ScanCharset[], 'any'),
    regex: str(r.regex, 300, ''),
  };
}

export function sanitizeRules(raw: unknown): ScanRule[] {
  return Array.isArray(raw) ? raw.slice(0, 20).map(sanitizeRule) : [];
}

/** Validate a step's scan settings (server side and when loading old data). */
export function sanitizeScan(raw: any): ScanConfig {
  const d = DEFAULT_SCAN;
  const r = raw ?? {};
  const formats = Array.isArray(r.formats) ? SCAN_FORMATS.filter((f) => r.formats.includes(f)) : d.formats;
  return {
    enabled: bool(r.enabled, false),
    formats: formats.length ? formats : d.formats,
    rules: Array.isArray(r.rules) ? sanitizeRules(r.rules) : d.rules,
    ...(typeof r.preset === 'string' && r.preset.trim() ? { preset: r.preset.trim().slice(0, 60) } : {}),
    trim: bool(r.trim, d.trim),
    upper: bool(r.upper, d.upper),
    showNo: bool(r.showNo, d.showNo),
    okSound: bool(r.okSound, d.okSound),
    autoNext: bool(r.autoNext, d.autoNext),
    delayMs: int(r.delayMs, 0, 10000, d.delayMs),
    skip: pick(r.skip, ['off', 'always', 'afterFail'] as const, d.skip),
    dupScope: pick(r.dupScope, ['device', 'server', 'both', 'none'] as const, d.dupScope),
    dupAction: pick(r.dupAction, ['warn', 'block'] as const, d.dupAction),
    wrongN: int(r.wrongN, 0, 50, d.wrongN),
    cooldownS: int(r.cooldownS, 0, 60, d.cooldownS),
    showWrong: bool(r.showWrong, d.showWrong),
    unreadS: int(r.unreadS, 1, 120, d.unreadS),
    failDisplay: pick(r.failDisplay, ['banner', 'popup'] as const, d.failDisplay),
    msgUnread: str(r.msgUnread, 200, d.msgUnread),
    msgWrong: str(r.msgWrong, 200, d.msgWrong),
    failSound: pick(r.failSound, ['buzz', 'double', 'descend', 'none'] as const, d.failSound),
    failVibrate: bool(r.failVibrate, d.failVibrate),
    manual: pick(r.manual, ['off', 'button', 'auto', 'always'] as const, d.manual),
    manualRules: bool(r.manualRules, d.manualRules),
    manualTwice: bool(r.manualTwice, d.manualTwice),
    manualFlag: bool(r.manualFlag, d.manualFlag),
    torchZoom: bool(r.torchZoom, d.torchZoom),
    frameColor: bool(r.frameColor, d.frameColor),
    counter: bool(r.counter, d.counter),
    line: pick(r.line, SCAN_LINES, d.line),
    frame: pick(r.frame, SCAN_FRAMES, d.frame),
    mascot: pick(r.mascot, SCAN_MASCOTS, d.mascot),
  };
}

/** Saved rule sets ("ชุดกฎ"): settings key 'scan_presets' = { name: rules[] }. */
export function sanitizePresets(raw: unknown): Record<string, ScanRule[]> {
  const out: Record<string, ScanRule[]> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 50)) {
    const name = k.trim().slice(0, 60);
    if (name && Array.isArray(v)) out[name] = sanitizeRules(v);
  }
  return out;
}

/** Live-scan step: is scanning switched on for this step? */
export function scanOn(step: { ocr?: boolean; ocrKind?: string; scan?: { enabled?: boolean } | null } | null | undefined): boolean {
  return !!step && !!step.ocr && step.ocrKind === 'parcel' && !!step.scan?.enabled;
}

/** Where a set's parcel number came from, as the field app reports it with the photo. */
export type ScanSource = 'scan' | 'manual';
