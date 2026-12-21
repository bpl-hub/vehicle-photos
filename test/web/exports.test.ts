import { describe, expect, it } from 'vitest';
import { buildCsv, csvCell, type ExportSet } from '../../src/web/admin/exports';
import { pdfString, writeImagePdf } from '../../src/web/admin/pdf';

const set: ExportSet = {
  id: 'r1',
  publicId: 'PF-000001',
  startedAt: Date.UTC(2026, 11, 9, 1, 0, 0),
  plateDisplay: 'กข 1234 กรุงเทพมหานคร',
  barCode: 'A102',
  parcelNo: 'TH47014ZZ3K93C',
  workflowId: 'default',
  operator: { name: 'สมชาย, "ช่าง"' },
  activeCount: 3,
  requiredCount: 3,
  status: 'finalized',
  driveUrl: 'https://drive.google.com/drive/folders/abc',
  steps: [],
};

describe('CSV export', () => {
  it('quotes commas/quotes and blocks spreadsheet formulas', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell(null)).toBe('');
  });

  it('one header row + one row per set, with the profile name and Drive link', () => {
    const csv = buildCsv([set], { default: 'ทั่วไป' });
    const lines = csv.trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('ลิงก์โฟลเดอร์ Drive');
    expect(lines[1]).toContain('PF-000001,ทั่วไป,กข 1234 กรุงเทพมหานคร,A102,TH47014ZZ3K93C,"สมชาย, ""ช่าง""",,,3/3,เสร็จสมบูรณ์,https://drive.google.com/drive/folders/abc');
  });

  it('สถานะงาน: Thai label only for profiles with the switch on', () => {
    const nodata = { ...set, workflowId: 'wf_nodata', workStatus: 'return_aaa' };
    const off = { ...set, id: 'r2', workflowId: 'default', workStatus: 'return_aaa' };
    const lines = buildCsv([nodata, off], { default: 'ทั่วไป', wf_nodata: 'NODATA' }, new Set(['wf_nodata'])).trimEnd().split('\r\n');
    expect(lines[0]).toContain('ผู้ถ่าย,การตรวจสอบ,สถานะงาน,จำนวนรูป');
    expect(lines[1]).toContain(',รอตีกลับ AAA,3/3,');
    expect(lines[2]).toContain('"สมชาย, ""ช่าง""",,,3/3,');
  });

  it('การตรวจสอบ: Thai label only for profiles with the switch on', () => {
    const nodata = { ...set, workflowId: 'wf_nodata', matchCheck: 'unmatched' };
    const off = { ...set, id: 'r2', workflowId: 'default', matchCheck: 'unmatched' };
    const lines = buildCsv([nodata, off], {}, new Set(), new Set(['wf_nodata'])).trimEnd().split('\r\n');
    expect(lines[1]).toContain('"สมชาย, ""ช่าง""",จับคู่ไม่ได้,,3/3,');
    expect(lines[2]).toContain('"สมชาย, ""ช่าง""",,,3/3,');
  });
});

describe('PDF writer', () => {
  it('escapes non-ASCII and parentheses in strings', () => {
    expect(pdfString('a(b)\\')).toBe('(a\\(b\\)\\\\)');
    expect(pdfString('ก')).toBe('(\\340\\270\\201)');
  });

  it('writes a well-formed file with one page per image and a correct xref', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = writeImagePdf([
      { jpeg, width: 100, height: 141, links: [{ x: 10, y: 10, w: 50, h: 10, url: 'https://drive.google.com/x' }] },
      { jpeg, width: 100, height: 141, links: [] },
    ]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('/URI (https://drive.google.com/x)');
    // Every xref offset points at the start of its object.
    const xrefAt = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const entries = text.slice(xrefAt).split('\n').slice(3).filter((l) => / 00000 n $/.test(l));
    entries.forEach((l, i) => expect(text.slice(Number(l.slice(0, 10)), Number(l.slice(0, 10)) + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });
});
