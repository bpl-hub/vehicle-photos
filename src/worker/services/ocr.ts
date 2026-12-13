import { connectedAgents } from '../ocrhub';
import type { Env } from '../env';
import type { AppSettings, OcrKind } from '../../shared/types';
import { extractSlipPlate, extractThaiPlate, normalizePlate, plateCore, plateDigits, extractBarCode, isBarCode, normalizeBarCode, reverseText, extractParcelNo, normalizeParcelNo, reconcileParcel, type ParcelCheck, type ParcelReads } from '../../shared/plate';
import { b64, fromB64 } from '../util';
import type { DriveClient } from '../drive/types';
import { syncRoundFolderName } from '../drive/folders';
import { getCache } from './cache';

export interface OcrResult {
  raw: string;
  plate: string | null;
  confidence: number | null;
  /** Dispatch-slip bar number ("เลขบาร์รถ"), when the photo shows one. */
  barCode?: string | null;
  /** Parcel number ("เลขพัสดุ"), when the photo is a parcel label. */
  parcelNo?: string | null;
}

/**
 * Plate recognition. Results are stored as raw text + normalised plate + confidence,
 * never block capture or DONE (unless ocrBlocksDone), and an administrator's manual
 * correction always wins. Recognition is never perfect: validate with real plates.
 *
 * Routing between Google Vision and the Local OCR computers is decided by
 * decideRoute(); Vision is hard-capped at visionCapPct % of the monthly free units.
 */

// ---------- test hook ----------
type VisionFn = (env: Env, src: { url?: string; bytes?: () => Promise<ArrayBuffer> }, kind?: OcrKind) => Promise<OcrResult>;
let visionOverride: VisionFn | null = null;
export function setVisionOverride(fn: VisionFn | null) {
  visionOverride = fn;
}

// ---------- text clean-up ----------
/** Drop the lines our own timestamp watermark adds, so they are never mistaken for a plate. */
export function stripWatermarkLines(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => !/(PF-\d|ถ่ายเมื่อ|เซิร์ฟเวอร์|Captured|Server received|EXIF|ไฟล์อัปโหลด|Uploaded file|\d{1,2}\/\d{1,2}\/\d{4})/i.test(l))
    .join('\n');
}

export type { OcrKind };

export function resultFromText(raw: string, confidence: number | null, kind: OcrKind = 'plate'): OcrResult {
  // Parcel labels: only the tracking number is read; addresses and names never become a plate.
  if (kind === 'parcel') return { raw: raw.slice(0, 2000), plate: null, confidence, parcelNo: extractParcelNo(stripWatermarkLines(raw)) };
  const r = plateFromText(raw, confidence, kind);
  return kind === 'document' ? { ...r, barCode: extractBarCode(stripWatermarkLines(raw)) } : r;
}

function plateFromText(raw: string, confidence: number | null, kind: OcrKind): OcrResult {
  if (kind === 'document') {
    // Only the "บร7865(เพชรบุรี)" pattern counts on a slip; other text (dates, IDs) is ignored.
    const slip = extractSlipPlate(stripWatermarkLines(raw));
    // Keep everything that was printed, province included: "725067723224 (พระนครศรีอยุธยา)".
    if (!slip) return { raw: raw.slice(0, 2000), plate: null, confidence };
    // The format-agnostic fallback is less certain than a recognised "plate(province)".
    // Fallback: keep the reader's own confidence, capped below a recognised "plate(province)".
    const conf = slip.fallback ? Math.min(confidence ?? 0.7, 0.75) : (confidence ?? 0.85);
    return { raw: raw.slice(0, 2000), plate: slip.province ? `${slip.plate} (${slip.province})` : slip.plate, confidence: conf };
  }
  return { raw: raw.slice(0, 2000), plate: extractThaiPlate(stripWatermarkLines(raw)), confidence };
}

/**
 * Score used to decide whether a new automatic reading may replace the current one.
 * Printed slips get a bonus over plate photos (clean print, province cross-check).
 */
export function ocrScore(confidence: number | null, kind: OcrKind) {
  return (confidence ?? 0.5) + (kind === 'document' ? 0.15 : 0);
}

/** A plate photo is not read again when a slip reading this good already exists. */
export const SKIP_PLATE_SCORE = 0.85;

/** Plate-photo readings below this confidence never fill in the plate. */
export const MIN_PLATE_CONFIDENCE = 0.5;

// ---------- Vision usage cap ----------
export function visionPeriod(now: number) {
  // Google's free tier is per calendar month; UTC is used here and the 90 % cap leaves a margin.
  return `vision:${new Date(now).toISOString().slice(0, 7)}`;
}

export function visionCap(settings: AppSettings) {
  return Math.floor((settings.visionMonthlyFree * settings.visionCapPct) / 100);
}

export async function visionUsage(env: Env, now = Date.now()) {
  const r = await env.DB.prepare(`SELECT count FROM ocr_usage WHERE period = ?`).bind(visionPeriod(now)).first<{ count: number }>();
  return r?.count ?? 0;
}

/** Atomically reserve one Vision call. Returns false once the cap is reached. */
export async function reserveVisionCall(env: Env, settings: AppSettings, now = Date.now()): Promise<boolean> {
  const cap = visionCap(settings);
  if (cap <= 0) return false;
  const r = await env.DB.prepare(
    `INSERT INTO ocr_usage (period, count, updated_at) VALUES (?1, 1, ?2)
     ON CONFLICT(period) DO UPDATE SET count = ocr_usage.count + 1, updated_at = ?2 WHERE ocr_usage.count < ?3
     RETURNING count`,
  )
    .bind(visionPeriod(now), now, cap)
    .first<{ count: number }>();
  return !!r;
}

// ---------- online Local OCR computers ----------
/** A computer is "online" if it polled recently; the window always covers at least 2.5 poll intervals. */
export function onlineWindowMs(settings: AppSettings) {
  return Math.max(settings.agentOnlineSeconds, settings.agentPollSeconds * 2.5) * 1000;
}

export async function onlineAgents(env: Env, settings: AppSettings, now = Date.now()) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ocr_agents WHERE disabled = 0 AND last_seen_at > ?`)
    .bind(now - onlineWindowMs(settings))
    .first<{ n: number }>();
  if (r?.n) return r.n;
  // Computers with the WebSocket doorbell open ask only every few minutes: count them too.
  return (await connectedAgents(env)).length;
}

export type Route = 'vision' | 'aiforthai' | 'local' | 'wait_quota' | 'off';

/**
 * Decide who reads this plate.
 *  - vision_then_local: Vision while under the cap, otherwise wait for a Local OCR computer.
 *  - local_then_vision: a Local OCR computer if any is online, otherwise Vision within the cap,
 *    otherwise wait for a computer.
 *  - google_vision: Vision within the cap, otherwise wait for next month (or the admin button).
 * Vision calls are reserved atomically, so concurrent jobs can never go over the cap.
 */
export async function decideRoute(env: Env, settings: AppSettings, now = Date.now()): Promise<Route> {
  switch (settings.ocrProvider) {
    case 'none':
      return 'off';
    case 'aiforthai':
      return 'aiforthai';
    case 'local':
      return 'local';
    case 'google_vision':
      return (await reserveVisionCall(env, settings, now)) ? 'vision' : 'wait_quota';
    case 'vision_then_local':
      return (await reserveVisionCall(env, settings, now)) ? 'vision' : 'local';
    case 'local_then_vision':
      if ((await onlineAgents(env, settings, now)) > 0) return 'local';
      return (await reserveVisionCall(env, settings, now)) ? 'vision' : 'local';
  }
}

// ---------- signed image links (let Google fetch the photo itself) ----------
async function hmac(key: string, data: string) {
  const k = await crypto.subtle.importKey('raw', fromB64(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data));
  return b64(new Uint8Array(sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signedImageUrl(env: Env, baseUrl: string, imageId: string, now = Date.now()) {
  if (!env.TOKEN_ENC_KEY || !baseUrl) return null;
  const exp = now + 10 * 60_000;
  const sig = await hmac(env.TOKEN_ENC_KEY, `${imageId}.${exp}`);
  return `${baseUrl.replace(/\/$/, '')}/api/ocr-image/${encodeURIComponent(imageId)}?exp=${exp}&sig=${sig}`;
}

export async function verifyImageSig(env: Env, imageId: string, exp: string, sig: string, now = Date.now()) {
  if (!env.TOKEN_ENC_KEY || Number(exp) < now) return false;
  const expected = await hmac(env.TOKEN_ENC_KEY, `${imageId}.${exp}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/** The best copy for recognition: the un-watermarked original if kept, else the display copy. */
export async function ocrImageResponse(env: Env, drive: DriveClient, img: any): Promise<Response> {
  if (img.drive_file_id) return drive.download(img.drive_file_id);
  const cached = await getCache(env, img.id, 'display');
  if (cached) return new Response(cached.body, { headers: { 'Content-Type': 'image/jpeg' } });
  return drive.download(img.drive_display_file_id);
}

// ---------- providers ----------
/** Google Vision can be called at all (key set, or a test stand-in). */
export function visionConfigured(env: Env) {
  return !!visionOverride || !!env.GOOGLE_VISION_API_KEY;
}

export async function googleVision(env: Env, kind: OcrKind, src: { url?: string; bytes?: () => Promise<ArrayBuffer> }): Promise<OcrResult> {
  if (visionOverride) return visionOverride(env, src, kind);
  if (!env.GOOGLE_VISION_API_KEY) throw new Error('GOOGLE_VISION_API_KEY is not configured.');
  const call = async (image: Record<string, unknown>) => {
    const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(env.GOOGLE_VISION_API_KEY!)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ image, features: [{ type: 'TEXT_DETECTION' }], imageContext: { languageHints: ['th', 'en'] } }] }),
    });
    return { res, body: (await res.json()) as any };
  };
  // Prefer a signed URL: Google downloads the photo itself, so the Worker never has to
  // base64-encode megabytes (which would exceed the free plan's 10 ms CPU budget).
  let { res, body } = src.url ? await call({ source: { imageUri: src.url } }) : { res: null as Response | null, body: null as any };
  if (!res || !res.ok || body?.responses?.[0]?.error) {
    if (!src.bytes) throw new Error(`Vision API error: ${body?.error?.message ?? body?.responses?.[0]?.error?.message ?? res?.status}`);
    ({ res, body } = await call({ content: b64(new Uint8Array(await src.bytes())) }));
  }
  if (!res.ok || body.responses?.[0]?.error) {
    throw new Error(`Vision API error: ${body.error?.message ?? body.responses?.[0]?.error?.message ?? res.status}`);
  }
  const text: string = body.responses?.[0]?.fullTextAnnotation?.text ?? body.responses?.[0]?.textAnnotations?.[0]?.description ?? '';
  const conf = body.responses?.[0]?.fullTextAnnotation?.pages?.[0]?.confidence;
  // Vision handles rotated documents itself (fullTextAnnotation follows the text orientation).
  return resultFromText(text, typeof conf === 'number' ? conf : null, kind);
}

export async function aiForThai(env: Env, image: ArrayBuffer): Promise<OcrResult> {
  if (!env.AIFORTHAI_API_KEY) throw new Error('AIFORTHAI_API_KEY is not configured.');
  const form = new FormData();
  form.append('image', new Blob([image], { type: 'image/jpeg' }), 'plate.jpg');
  form.append('crop', '1');
  form.append('rotate', '1');
  const res = await fetch('https://api.aiforthai.in.th/lpr-v2', { method: 'POST', headers: { Apikey: env.AIFORTHAI_API_KEY }, body: form });
  const text = await res.text();
  if (!res.ok) throw new Error(`AI for Thai error ${res.status}: ${text.slice(0, 200)}`);
  try {
    const body = JSON.parse(text);
    const first = Array.isArray(body) ? body[0] : body;
    const candidate: string = first?.lpr ?? first?.plate ?? first?.license_plate ?? '';
    const c = first?.conf ?? first?.confidence;
    return {
      raw: text.slice(0, 2000),
      plate: extractThaiPlate(candidate) ?? (candidate ? candidate.split(/\s+/).slice(0, 2).join(' ') : null),
      confidence: typeof c === 'number' ? (c > 1 ? c / 100 : c) : null,
    };
  } catch {
    return resultFromText(text, null);
  }
}

// ---------- applying a result ----------
/**
 * Store an OCR result on the round (unless an admin already corrected the plate by hand),
 * record it in the plate history, and rename the Drive folder (same folder ID).
 */
export async function applyOcrResult(
  env: Env,
  drive: DriveClient,
  roundId: string,
  result: OcrResult,
  source: string,
  now = Date.now(),
  kind: OcrKind = 'plate',
) {
  if (kind === 'parcel') {
    // A parcel label never touches the plate; it only fills in the parcel number.
    // ocr_status stays about the plate, so a parcel job never hides a pending plate reading.
    await recordParcelReads(env, roundId, { ocr: result.parcelNo ?? null }, { now });
    return;
  }
  const round = await env.DB.prepare(`SELECT plate_text, plate_norm, plate_source, plate_ocr_score FROM rounds WHERE id = ?`).bind(roundId).first<any>();
  if (!round) return;
  // A plate-photo reading this unsure is noise, not a plate: keep it only as raw text for the admin.
  const tooUnsure = kind === 'plate' && result.confidence != null && result.confidence < MIN_PLATE_CONFIDENCE;
  const plate = result.plate && !tooUnsure ? result.plate.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 60) : null;
  let score = ocrScore(result.confidence, kind);
  // Two readings (slip + plate photo) that agree reinforce each other.
  if (plate && round.plate_source === 'ocr' && plateCore(round.plate_text) === plateCore(plate)) score = Math.max(score, round.plate_ocr_score ?? 0) + 0.05;
  // Replace the plate only if: not corrected by hand, this reading found a plate, and it is
  // at least as trustworthy as the current automatic one. A failed reading never erases a good one.
  const replace = !!plate && round.plate_source !== 'manual' && (round.plate_source !== 'ocr' || score >= (round.plate_ocr_score ?? 0));
  if (replace) {
    await env.DB.prepare(
      `UPDATE rounds SET plate_raw = ?, plate_confidence = ?, plate_ocr_score = ?, ocr_status = 'done',
         plate_text = ?, plate_norm = ?, plate_digits = ?, plate_source = 'ocr', plate_updated_at = ?, updated_at = ?
       WHERE id = ? AND plate_source != 'manual'`,
    )
      .bind(result.raw, result.confidence, score, plate, normalizePlate(plate), plateDigits(plate) || null, now, now, roundId)
      .run();
  } else {
    await env.DB.prepare(
      `UPDATE rounds SET ocr_status = CASE WHEN plate_source = 'none' THEN 'done' ELSE ocr_status END,
         plate_raw = CASE WHEN plate_source = 'none' THEN ? ELSE plate_raw END, updated_at = ? WHERE id = ?`,
    )
      .bind(result.raw, now, roundId)
      .run();
  }
  await env.DB.prepare(
    `INSERT INTO plate_history (round_id, at, actor_id, source, old_text, new_text, raw, confidence) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
  )
    .bind(roundId, now, source.slice(0, 60), round.plate_text, plate, result.raw.slice(0, 500), result.confidence)
    .run();
  const barChanged = await applyBarCode(env, roundId, result.barCode ?? null, 'ocr', now);
  if (replace || barChanged) await syncRoundFolderName(env, drive, roundId);
}

/**
 * Store the bar number unless a more trusted one is already there:
 * manual (typed) > device (barcode decoded on the phone) > ocr (read from the photo).
 * Returns true when it changed (the Drive folder name includes it).
 */
export async function applyBarCode(env: Env, roundId: string, code: string | null, source: 'ocr' | 'device' | 'manual', now = Date.now()) {
  const bar = normalizeBarCode(code);
  if (source !== 'manual' && !isBarCode(bar)) return false;
  const rank = { none: 0, ocr: 1, device: 2, manual: 3 } as const;
  const cur = await env.DB.prepare(`SELECT bar_code, bar_code_source FROM rounds WHERE id = ?`).bind(roundId).first<{ bar_code: string | null; bar_code_source: keyof typeof rank }>();
  if (!cur) return false;
  if (source !== 'manual' && rank[cur.bar_code_source ?? 'none'] > rank[source]) return false;
  if ((cur.bar_code ?? '') === bar && cur.bar_code_source === source) return false;
  await env.DB.prepare(`UPDATE rounds SET bar_code = ?, bar_code_rev = ?, bar_code_source = ?, updated_at = ? WHERE id = ?`)
    .bind(bar || null, bar ? reverseText(bar) : null, bar ? source : 'none', now, roundId)
    .run();
  return (cur.bar_code ?? '') !== bar;
}

/**
 * Record what one source read from the parcel-label photo and re-compare the sources
 * (barcode + QR decoded on the phone, printed text by OCR). Agreeing sources fill in the
 * number; disagreement or nothing read flags the set for a person ("ต้องตรวจ").
 * A number typed by hand is never replaced, but the reads are still kept for reference.
 *  - reset: a new photo for the step — earlier reads no longer count.
 *  - pending: OCR is still to come, so a lone/missing read is not flagged yet.
 */
export async function recordParcelReads(
  env: Env,
  roundId: string,
  patch: ParcelReads,
  opts: { reset?: boolean; pending?: boolean; now?: number } = {},
) {
  const now = opts.now ?? Date.now();
  const cur = await env.DB.prepare(`SELECT parcel_no, parcel_no_source, parcel_reads FROM rounds WHERE id = ?`).bind(roundId).first<{ parcel_no: string | null; parcel_no_source: string; parcel_reads: string | null }>();
  if (!cur) return null;
  let reads: ParcelReads = {};
  if (!opts.reset) {
    try {
      reads = JSON.parse(cur.parcel_reads ?? '{}') ?? {};
    } catch {
      reads = {};
    }
  }
  for (const k of ['barcode', 'qr', 'ocr'] as const) if (k in patch) reads[k] = patch[k] ? normalizeParcelNo(patch[k]).slice(0, 30) || null : null;
  const r = reconcileParcel(reads);
  const check: ParcelCheck = opts.pending && r.check !== 'ok' && r.check !== 'conflict' ? 'pending' : r.check;
  // Typed by hand never changes; a live-scanned number changes only when its photo is retaken without scanning.
  if (cur.parcel_no_source === 'manual' || (cur.parcel_no_source === 'scan' && !opts.reset)) {
    await env.DB.prepare(`UPDATE rounds SET parcel_reads = ?, updated_at = ? WHERE id = ?`).bind(JSON.stringify(reads), now, roundId).run();
    return { value: cur.parcel_no, check: 'ok' as ParcelCheck };
  }
  await env.DB.prepare(`UPDATE rounds SET parcel_no = ?, parcel_no_rev = ?, parcel_no_source = ?, parcel_reads = ?, parcel_check = ?, updated_at = ? WHERE id = ?`)
    .bind(r.value, r.value ? reverseText(r.value) : null, r.value ? 'auto' : 'none', JSON.stringify(reads), check, now, roundId)
    .run();
  return { value: r.value, check };
}

/** OCR gave up on the label: whatever the phone read stands, flagged if unconfirmed. */
export async function parcelOcrFailed(env: Env, roundId: string, now = Date.now()) {
  await recordParcelReads(env, roundId, {}, { now });
}

/** Scanned live before the photo (idea I): checked by the step's format rules on the phone, so it counts as checked. */
export async function setParcelScanned(env: Env, roundId: string, value: string, source: 'scan' | 'manual', now = Date.now()) {
  const no = normalizeParcelNo(value);
  if (!no) return null;
  await env.DB.prepare(`UPDATE rounds SET parcel_no = ?, parcel_no_rev = ?, parcel_no_source = ?, parcel_check = 'ok', updated_at = ? WHERE id = ?`)
    .bind(no, reverseText(no), source, now, roundId)
    .run();
  return no;
}

/** Another set that already has this parcel number (server duplicate check; uses idx_rounds_parcel_no). */
export async function parcelDuplicateOf(env: Env, roundId: string, parcelNo: string): Promise<string | null> {
  const r = await env.DB.prepare(`SELECT public_id FROM rounds INDEXED BY idx_rounds_parcel_no WHERE parcel_no = ? AND id != ? AND removed_at IS NULL LIMIT 1`)
    .bind(parcelNo, roundId)
    .first<{ public_id: string }>();
  return r?.public_id ?? null;
}

/** Typed by hand: always wins and counts as checked. Empty clears it. */
export async function setParcelManual(env: Env, roundId: string, value: string, now = Date.now()) {
  const no = normalizeParcelNo(value);
  await env.DB.prepare(`UPDATE rounds SET parcel_no = ?, parcel_no_rev = ?, parcel_no_source = ?, parcel_check = ?, updated_at = ? WHERE id = ?`)
    .bind(no || null, no ? reverseText(no) : null, no ? 'manual' : 'none', no ? 'ok' : 'missing', now, roundId)
    .run();
  return no || null;
}
