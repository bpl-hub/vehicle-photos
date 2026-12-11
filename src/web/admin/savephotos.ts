/**
 * "บันทึก" — save set photos as plain JPEG files (no ZIP), named `<parcel no>_<photo no>.jpg`,
 * e.g. TH01179ERBF_1.jpg. Without a parcel number the plate, then the set code, is used.
 * The photo number is the step number in the set (01 ลาเบล → _1), so names stay the same
 * whether one photo or all of them are saved.
 */
export function photoBaseName(set: { parcelNo?: string | null; plate?: string | null; publicId: string }): string {
  const raw = set.parcelNo || set.plate || set.publicId;
  // Safe on Windows / macOS / phones: no slashes, colons, quotes…; spaces become "-".
  const clean = raw
    .normalize('NFC')
    .replace(/[\\/:*?"<>|#%&{}$!'@`=+]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 60);
  return clean || set.publicId;
}

export function photoFileName(set: { parcelNo?: string | null; plate?: string | null; publicId: string }, stepIndex: number): string {
  return `${photoBaseName(set)}_${stepIndex + 1}.jpg`;
}

/**
 * Photos come from the app's own address (the Drive direct link does not let a page read the
 * file). The browser usually has them cached already from viewing, so saving is often free.
 */
async function fetchPhoto(url: string, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(res.status === 410 ? 'รูปถูกย้ายไปถังขยะ Drive แล้ว' : `โหลดรูปไม่สำเร็จ (${res.status})`);
  return res.blob();
}

function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Phones (iPhone especially) save several photos best through the share sheet ("Save N images"). */
function canShareFiles(files: File[]) {
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return touch && typeof nav.share === 'function' && !!nav.canShare?.({ files });
}

export async function savePhotos(photos: { url: string; name: string }[], onProgress?: (done: number, total: number) => void, signal?: AbortSignal) {
  const files: File[] = [];
  for (const p of photos) {
    const blob = await fetchPhoto(p.url, signal);
    files.push(new File([blob], p.name, { type: 'image/jpeg' }));
    onProgress?.(files.length, photos.length);
  }
  if (files.length > 0 && canShareFiles(files)) {
    try {
      await navigator.share({ files } as ShareData);
      return 'shared' as const;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled' as const;
      // Share sheet not allowed here: fall back to normal downloads.
    }
  }
  for (const f of files) {
    downloadBlob(f, f.name);
    // Browsers drop downloads fired in the same instant; a short gap keeps every file.
    if (files.length > 1) await new Promise((r) => setTimeout(r, 350));
  }
  return 'downloaded' as const;
}
