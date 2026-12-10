import { normalizeParcelNo } from '../../shared/plate';

/**
 * Capture-time check for parcel-label photos. When the phone could not decode the QR code or
 * the barcode, the operator is asked once per step: retake, "ใช้รูปนี้" (use it anyway) or
 * "พิมพ์เลขพัสดุเอง" (type the number). It never blocks: after one retake that still cannot
 * be read, the photo is simply accepted (a torn or missing QR is not the operator's fault).
 */
export function shouldAskParcel(
  step: { id: string; ocr?: boolean; ocrKind?: string } | undefined,
  codes: { barcode: string | null; qr: string | null } | null,
  warnedSteps: ReadonlySet<string>,
): boolean {
  if (!step?.ocr || step.ocrKind !== 'parcel') return false;
  if (codes && (codes.barcode || codes.qr)) return false;
  return !warnedSteps.has(step.id);
}

/** Clean a typed parcel number; null when it has no usable characters. */
export function cleanTypedParcelNo(text: string): string | null {
  const v = normalizeParcelNo(text);
  return v.length >= 4 ? v : null;
}
