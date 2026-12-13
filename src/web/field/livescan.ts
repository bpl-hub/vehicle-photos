import { useEffect, useRef } from 'react';
import type { ScanFormat } from '../../shared/scan';
import { loadZxing } from './barcode';

/**
 * Live scanning (idea I): read barcodes / QR codes from the in-app camera's video while the
 * scan screen is up. Android Chrome has a built-in BarcodeDetector (fast, free); elsewhere
 * (iPhone) the same zxing WebAssembly reader as the photo check reads a downscaled frame.
 * Everything runs on the phone. Reads are throttled (about 4 a second) and stop as soon as
 * the scan screen closes, to spare the battery.
 */

const NATIVE: Record<ScanFormat, string[]> = { code128: ['code_128'], qr: ['qr_code'], ean: ['ean_13', 'ean_8', 'upc_a', 'upc_e'], code39: ['code_39'] };
const ZX: Record<ScanFormat, string[]> = { code128: ['Code128'], qr: ['QRCode'], ean: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], code39: ['Code39'] };

export type LiveCode = { text: string; format: string };
type Reader = (video: HTMLVideoElement) => Promise<LiveCode[]>;

async function nativeReader(formats: ScanFormat[]): Promise<Reader | null> {
  try {
    const BD = (globalThis as any).BarcodeDetector;
    if (!BD) return null;
    const supported: string[] = await BD.getSupportedFormats();
    const wanted = formats.flatMap((f) => NATIVE[f]);
    if (!wanted.every((f) => supported.includes(f))) return null;
    const d = new BD({ formats: wanted });
    return async (video) => ((await d.detect(video)) as { rawValue: string; format: string }[]).map((c) => ({ text: c.rawValue ?? '', format: c.format }));
  } catch {
    return null;
  }
}

async function wasmReader(formats: ScanFormat[]): Promise<Reader> {
  const z = await loadZxing();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const zxFormats = formats.flatMap((f) => ZX[f]) as any;
  return async (video) => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return [];
    // At most ~1280 px on the long side: enough for a label held in the frame, much less work.
    const k = Math.min(1, 1280 / Math.max(w, h));
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const found = await z.readBarcodes(img, { formats: zxFormats, tryHarder: false, maxNumberOfSymbols: 4 });
    return found.filter((r) => r.isValid && r.text).map((r) => ({ text: r.text, format: r.format }));
  };
}

/** Calls onCodes with what each frame shows (only frames with at least one code). */
export function useLiveScan(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
  formats: ScanFormat[],
  onCodes: (codes: LiveCode[]) => void,
  intervalMs = 220,
) {
  const cb = useRef(onCodes);
  cb.current = onCodes;
  const key = formats.join(',');
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      const fmts = key.split(',') as ScanFormat[];
      let read: Reader | null = await nativeReader(fmts);
      if (!read) read = await wasmReader(fmts).catch(() => null);
      if (!read || stopped) return;
      const tick = async () => {
        if (stopped) return;
        const v = videoRef.current;
        const t0 = Date.now();
        if (v && v.readyState >= 2 && document.visibilityState === 'visible') {
          try {
            const codes = await read!(v);
            if (!stopped && codes.length) cb.current(codes);
          } catch {
            /* one bad frame: try the next */
          }
        }
        if (!stopped) timer = setTimeout(() => void tick(), Math.max(60, intervalMs - (Date.now() - t0)));
      };
      void tick();
    })();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [active, key, videoRef, intervalMs]);
}
