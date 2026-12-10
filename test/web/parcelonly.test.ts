import { describe, expect, it } from 'vitest';
import { isParcelOnly } from '../../src/shared/types';

describe('isParcelOnly', () => {
  it('true only when every OCR step reads parcel numbers', () => {
    expect(isParcelOnly([{ ocr: true, ocrKind: 'parcel' }, { ocr: false }])).toBe(true);
    expect(isParcelOnly([{ ocr: true, ocrKind: 'parcel' }, { ocr: true, ocrKind: 'plate' }])).toBe(false);
    expect(isParcelOnly([{ ocr: true, ocrKind: 'parcel' }, { ocr: true, ocrKind: 'document' }])).toBe(false);
    expect(isParcelOnly([{ ocr: true }])).toBe(false);
    expect(isParcelOnly([{ ocr: false }])).toBe(false);
  });
});
