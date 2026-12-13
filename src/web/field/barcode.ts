import { parcelFromCode } from '../../shared/plate';

/**
 * Decode the dispatch-slip barcode on the phone itself (Chrome on Android has a built-in
 * BarcodeDetector). Free, offline and exact; on phones without it (e.g. iPhone) this returns
 * null and the bar number is read from the photo text on the server / office computer instead.
 */
const BAR = /^[A-Z]{3}[0-9][A-Z0-9]{5,7}$/;

type Detector = { detect(src: ImageBitmapSource): Promise<{ rawValue: string; format: string }[]> };

let detector: Detector | null | undefined;
async function getDetector(): Promise<Detector | null> {
  if (detector !== undefined) return detector;
  try {
    const BD = (globalThis as any).BarcodeDetector;
    if (!BD) return (detector = null);
    const formats: string[] = await BD.getSupportedFormats();
    const wanted = ['code_128', 'code_39', 'code_93', 'codabar', 'itf'].filter((f) => formats.includes(f));
    detector = wanted.length ? new BD({ formats: wanted }) : null;
  } catch {
    detector = null;
  }
  return detector ?? null;
}

export async function decodeSlipBarcode(blob: Blob, timeoutMs = 800): Promise<string | null> {
  return decodeFirst(blob, (v) => BAR.test(v), timeoutMs);
}

/**
 * Parcel label: decode BOTH the barcode and the QR code from the photo just taken, with the
 * same WebAssembly reader on Android and iPhone (no live scanning). The reader (~350 KB
 * compressed) is loaded only for parcel steps and kept by the app's offline cache.
 * The server compares both with the printed text (OCR).
 */
type ParcelCodes = { barcode: string | null; qr: string | null };
let zxing: Promise<typeof import('zxing-wasm/reader')> | null = null;
export function loadZxing() {
  zxing ??= (async () => {
    const [mod, wasm] = await Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
    mod.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } });
    return mod;
  })().catch((e) => {
    zxing = null;
    throw e;
  });
  return zxing;
}

/** Start downloading the reader before the photo is taken (parcel steps only). */
export function warmUpParcelReader() {
  loadZxing().catch(() => undefined);
}

type Found = { isValid: boolean; format: string; text: string };
type Binarizer = 'LocalAverage' | 'GlobalHistogram' | 'FixedThreshold';
type ParcelReader = (opts: { binarizer?: Binarizer }) => Promise<Found[]>;

/**
 * Pick one barcode and one QR code from what the reader found. A label stuck over an older
 * label (returns) shows several codes: prefer the ones that are a parcel number.
 */
export function pickParcelCodes(found: Found[]): ParcelCodes {
  const pick = (qr: boolean) => {
    const all = found.filter((r) => r.isValid && (r.format === 'QRCode') === qr && r.text);
    return (all.find((r) => parcelFromCode(r.text)) ?? all[0])?.text.slice(0, 500) ?? null;
  };
  return { barcode: pick(false), qr: pick(true) };
}

/**
 * Blurry, low-contrast photos (PF-003838: a tilted return label with print streaks) defeat the
 * reader's default local binarizer, while a global threshold still decodes the QR code.
 * So when the first pass finds no parcel number, try the other two binarizers.
 */
export async function readParcelCodesWith(read: ParcelReader): Promise<ParcelCodes | null> {
  let best: ParcelCodes | null = null;
  for (const binarizer of [undefined, 'GlobalHistogram', 'FixedThreshold'] as const) {
    const out = pickParcelCodes(await read(binarizer ? { binarizer } : {}));
    if (parcelFromCode(out.barcode) || parcelFromCode(out.qr)) return out;
    if (!best && (out.barcode || out.qr)) best = out;
  }
  return best;
}

export async function decodeParcelCodes(blob: Blob, timeoutMs = 3000): Promise<ParcelCodes | null> {
  const work = (async (): Promise<ParcelCodes | null> => {
    const z = await loadZxing();
    return readParcelCodesWith((o) => z.readBarcodes(blob, { formats: ['Code128', 'Code39', 'QRCode'], tryHarder: true, maxNumberOfSymbols: 6, ...o }));
  })().catch(() => null);
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
}

async function decodeFirst(blob: Blob, accept: (v: string) => boolean, timeoutMs: number): Promise<string | null> {
  const d = await getDetector();
  if (!d) return null;
  const work = (async () => {
    const bmp = await createImageBitmap(blob);
    try {
      const codes = await d.detect(bmp);
      const hit = codes.map((c) => (c.rawValue || '').trim().toUpperCase()).find(accept);
      return hit ?? null;
    } finally {
      bmp.close();
    }
  })().catch(() => null);
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
}
