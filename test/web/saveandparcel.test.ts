import { describe, expect, it } from 'vitest';
import { photoBaseName, photoFileName } from '../../src/web/admin/savephotos';
import { cleanTypedParcelNo, shouldAskParcel } from '../../src/web/field/parcelcheck';

describe('save photos (บันทึก): file names', () => {
  it('uses <parcel no>_<photo no>.jpg, e.g. TH01179ERBF_1', () => {
    expect(photoFileName({ parcelNo: 'TH01179ERBF', plate: 'กข 1234', publicId: 'PF-000123' }, 0)).toBe('TH01179ERBF_1.jpg');
    expect(photoFileName({ parcelNo: 'TH01179ERBF', publicId: 'PF-000123' }, 3)).toBe('TH01179ERBF_4.jpg');
  });
  it('falls back to the plate, then the set code; never unsafe characters', () => {
    expect(photoBaseName({ parcelNo: null, plate: 'บร 7865 (เพชรบุรี)', publicId: 'PF-1' })).toBe('บร-7865-(เพชรบุรี)');
    expect(photoBaseName({ parcelNo: null, plate: null, publicId: 'PF-000123' })).toBe('PF-000123');
    expect(photoBaseName({ parcelNo: null, plate: '1/2:3', publicId: 'PF-9' })).toBe('123');
  });
});

describe('capture-time parcel check (อ่าน QR ไม่ได้)', () => {
  const step = { id: 's1', ocr: true, ocrKind: 'parcel' };
  it('asks once when nothing was decoded; after one retake it never asks again', () => {
    const warned = new Set<string>();
    expect(shouldAskParcel(step, null, warned)).toBe(true);
    expect(shouldAskParcel(step, { barcode: null, qr: null }, warned)).toBe(true);
    warned.add('s1');
    expect(shouldAskParcel(step, null, warned)).toBe(false);
  });
  it('never asks when a code was read, or for other steps', () => {
    expect(shouldAskParcel(step, { barcode: null, qr: 'TH01179ERBF' }, new Set())).toBe(false);
    expect(shouldAskParcel({ id: 'x', ocr: true, ocrKind: 'plate' }, null, new Set())).toBe(false);
    expect(shouldAskParcel({ id: 'x' }, null, new Set())).toBe(false);
  });
  it('cleans a typed number', () => {
    expect(cleanTypedParcelNo(' th01179-erbf ')).toBe('TH01179ERBF');
    expect(cleanTypedParcelNo('ก')).toBeNull();
  });
});
