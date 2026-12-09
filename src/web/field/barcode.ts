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
function loadZxing() {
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

export async function decodeParcelCodes(blob: Blob, timeoutMs = 3000): Promise<ParcelCodes | null> {
  const work = (async (): Promise<ParcelCodes | null> => {
    const z = await loadZxing();
    const found = await z.readBarcodes(blob, { formats: ['Code128', 'Code39', 'QRCode'], tryHarder: true, maxNumberOfSymbols: 6 });
    const pick = (qr: boolean) => found.find((r) => r.isValid && (r.format === 'QRCode') === qr && r.text)?.text.slice(0, 500) ?? null;
    const out = { barcode: pick(false), qr: pick(true) };
    return out.barcode || out.qr ? out : null;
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
