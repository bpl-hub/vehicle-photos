import { describe, expect, it } from 'vitest';
import { checkScan, DEFAULT_SCAN, effectiveScan, FLASH_RULE, newScanRule, sanitizeScan, scanOn } from '../../src/shared/scan';

describe('scan format rules (idea I)', () => {
  const cfg = { ...DEFAULT_SCAN, rules: [FLASH_RULE, newScanRule({ name: 'กฎที่ 2', prefixes: 'FL', min: 12, max: 16, charset: 'upnum' })] };

  it('a real Flash parcel number passes; order number and sort code do not', () => {
    expect(checkScan('TH65019DYA1W7C', cfg)).toMatchObject({ ok: true, value: 'TH65019DYA1W7C', rule: FLASH_RULE });
    expect(checkScan(' th01234ab5cd4f ', cfg)).toMatchObject({ ok: true, value: 'TH01234AB5CD4F' }); // trim + upper
    expect(checkScan('FL1234567890AB', cfg).rule?.name).toBe('กฎที่ 2');
    const order = checkScan('NR612010545192376', cfg);
    expect(order.ok).toBe(false);
    expect(order.errors[0]).toContain('ต้องขึ้นต้นด้วย TH');
    expect(checkScan('13B-21920-00', cfg).ok).toBe(false);
    expect(checkScan('TH0123', cfg).errors[0]).toContain('สั้นไป');
    expect(checkScan('TH01234-B5CD4F', cfg).errors[0]).toContain('ตัวพิมพ์ใหญ่หรือตัวเลข');
  });

  it('no rules accepts anything non-empty; regex rules work and a broken regex fails safely', () => {
    expect(checkScan('anything', { ...cfg, rules: [] }).ok).toBe(true);
    expect(checkScan('  ', { ...cfg, rules: [] }).ok).toBe(false);
    const rx = { ...cfg, rules: [newScanRule({ mode: 'regex', regex: '^TH[0-9A-Z]{12}$' })] };
    expect(checkScan('TH01234AB5CD4F', rx).ok).toBe(true);
    expect(checkScan('TH01234AB5CD4', rx).ok).toBe(false);
    expect(checkScan('TH', { ...cfg, rules: [newScanRule({ mode: 'regex', regex: '([' })] }).errors[0]).toContain('Regex เขียนไม่ถูกต้อง');
  });

  it('upper-case off keeps the case', () => {
    expect(checkScan('th01234ab5cd4f', { ...cfg, upper: false }).ok).toBe(false);
  });

  it('a linked rule set replaces the step rules while it exists', () => {
    const step = { ...cfg, preset: 'ขาเข้า' };
    expect(effectiveScan(step, { ขาเข้า: [newScanRule({ prefixes: 'XX' })] }).rules[0].prefixes).toBe('XX');
    expect(effectiveScan(step, {}).rules).toBe(step.rules); // deleted set: the step's own copy stays
  });

  it('only parcel-OCR steps with scanning on scan', () => {
    expect(scanOn({ ocr: true, ocrKind: 'parcel', scan: { enabled: true } })).toBe(true);
    expect(scanOn({ ocr: true, ocrKind: 'parcel', scan: { enabled: false } })).toBe(false);
    expect(scanOn({ ocr: true, ocrKind: 'plate', scan: { enabled: true } })).toBe(false);
    expect(scanOn({ ocr: false, ocrKind: 'parcel', scan: { enabled: true } })).toBe(false);
    expect(sanitizeScan({}).enabled).toBe(false);
  });
});
