import type { ParcelCheck, ParcelReads } from './plate';
import type { ChoiceConfig, SetChoice } from './choices';
import type { ScanConfig, ScanRule, ScanSource } from './scan';
export type Role = 'super_admin' | 'admin' | 'reviewer' | 'operator';
export const ROLES: Role[] = ['super_admin', 'admin', 'reviewer', 'operator'];

export type ImageSource = 'camera' | 'upload';

export interface WorkflowStep {
  /** Stable ID; survives renames and reorders. */
  id: string;
  required: boolean;
  allowUpload: boolean;
  /** Run text recognition (OCR) on this step's image. */
  ocr: boolean;
  /**
   * What the photo shows: 'plate' = the licence plate itself; 'document' = a printed slip
   * (e.g. the dispatch slip) where the plate is printed as "บร7865(เพชรบุรี)";
   * 'parcel' = a parcel label whose tracking number ("เลขพัสดุ") is read (never the plate).
   */
  ocrKind?: OcrKind;
  /**
   * Aiming frame in the in-app camera. Absent = derived from OCR (plate → 'plate',
   * document → 'slip', no OCR → none). 'slip_line' = a thin band for zooming on the plate line.
   */
  guide?: StepGuide;
  /** 'small' = 960 px display copy (kept for older workflow versions; imageEdge replaces it). */
  imageSize?: 'normal' | 'small';
  /** Long edge (px) of this step's saved photo. Absent = the global setting (default 1280). */
  imageEdge?: number;
  /** Parcel-label steps: scan the barcode / QR live before the photo (idea I). */
  scan?: ScanConfig;
  /** Tick step (e.g. แพลตฟอร์ม): the operator ticks options here instead of taking a photo. */
  choice?: ChoiceConfig;
  /** Label per language code. */
  labels: Record<string, string>;
}

export type OcrKind = 'plate' | 'document' | 'parcel';
export const OCR_KINDS: OcrKind[] = ['plate', 'document', 'parcel'];

/**
 * A profile that only reads parcel numbers (e.g. NODATA): it has a parcel-OCR step and no
 * plate/slip OCR step. History then shows just the parcel number for its sets.
 */
export function isParcelOnly(steps: readonly { ocr: boolean; ocrKind?: OcrKind }[]): boolean {
  const kinds = steps.filter((s) => s.ocr).map((s) => s.ocrKind ?? 'plate');
  return kinds.includes('parcel') && kinds.every((k) => k === 'parcel');
}

export type StepGuide = 'none' | 'plate' | 'slip' | 'slip_line';
export const SMALL_IMAGE_EDGE = 960;
export const STEP_IMAGE_EDGES = [640, 800, 960, 1280, 1600, 1920, 2048] as const;

/** This step's photo size override, if any. */
export function stepImageEdge(s: { imageEdge?: number; imageSize?: 'normal' | 'small' }): number | undefined {
  if (s.imageEdge && (STEP_IMAGE_EDGES as readonly number[]).includes(s.imageEdge)) return s.imageEdge;
  return s.imageSize === 'small' ? SMALL_IMAGE_EDGE : undefined;
}

/** The frame shown for a step (explicit choice, else derived from its OCR setting). */
export function stepGuide(s: { ocr: boolean; ocrKind?: OcrKind; guide?: StepGuide }): Exclude<StepGuide, 'none'> | null {
  const g = s.guide ?? (s.ocr ? (s.ocrKind === 'document' || s.ocrKind === 'parcel' ? 'slip' : 'plate') : 'none');
  return g === 'none' ? null : g;
}

/** A capture profile ("รูปแบบการถ่าย"), e.g. field team vs. gate guards. */
export interface WorkflowProfile {
  id: string;
  name: string;
  sort: number;
}

export interface WorkflowVersion {
  id: number;
  /** The capture profile this version belongs to ('default' = the original one). */
  workflowId?: string;
  steps: WorkflowStep[];
  note?: string | null;
  createdAt: number;
}

export interface Language {
  code: string;
  name: string;
  enabled: boolean;
  sort: number;
}

export type ImageDisplayMode = 'window' | 'cache';
/** Where the dashboard loads photos from: through the Worker, or straight from Google Drive (link-shared root folder). */
export type PhotoLoadFrom = 'worker' | 'drive';

/** Google's resized-image URL for a link-shared Drive file (unofficial; the dashboard falls back to the Worker if it fails). */
export const driveImageUrl = (fileId: string, edge = 1600) =>
  `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${edge}`;
/** Google Drive's own viewer page for one file. */
export const driveViewUrl = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
/**
 * Plate recognition mode.
 *  - none: off (plates entered manually)
 *  - google_vision / aiforthai: cloud only
 *  - local: only the office computers running the Local OCR agent
 *  - vision_then_local: Google Vision until the monthly cap, then Local OCR
 *  - local_then_vision: Local OCR whenever a computer is online, otherwise Vision (within the cap)
 */
export type OcrProvider = 'none' | 'google_vision' | 'aiforthai' | 'local' | 'vision_then_local' | 'local_then_vision';
export const OCR_PROVIDERS: OcrProvider[] = ['none', 'google_vision', 'aiforthai', 'local', 'vision_then_local', 'local_then_vision'];

export interface AppSettings {
  unknownPlateLabel: string;
  defaultLanguage: string;
  fallbackLanguage: string;
  /** 'window': images only for sets inside the recent window. 'cache': also while still in the R2 cache. */
  imageDisplayMode: ImageDisplayMode;
  /** 'drive': the browser loads photos straight from Google Drive (saves Worker requests). */
  imageSource: PhotoLoadFrom;
  /** Number of operational days whose images may be shown. 1 = today only. */
  recentImageDays: number;
  cacheQuotaBytes: number;
  cacheThresholdPct: number;
  cacheTargetPct: number;
  dbQuotaBytes: number;
  dbThresholdPct: number;
  keepOriginals: boolean;
  /** Upload a sharper copy for steps whose photo is read by OCR (slip / plate), even when originals are off. */
  ocrHighRes: boolean;
  /** Longest edge (px) of the watermarked display copy stored in Drive. */
  imageDisplayEdge: number;
  /** Longest edge (px) of the original copy (when originals are kept). */
  imageOriginalEdge: number;
  /** Longest edge (px) requested from the in-app camera. */
  cameraMaxEdge: number;
  ocrProvider: OcrProvider;
  /** Google Vision free units per month (TEXT_DETECTION). */
  visionMonthlyFree: number;
  /** Stop using Vision at this % of the free units (default 90). */
  visionCapPct: number;
  /** A Local OCR computer counts as online if it polled within this many seconds. */
  agentOnlineSeconds: number;
  /** How often an idle Local OCR computer asks for work. */
  agentPollSeconds: number;
  ocrBlocksDone: boolean;
  pinLockEnabled: boolean;
  pinLockMinutes: number;
  abandonAfterHours: number;
  exportMaxSets: number;
  driveRootFolderId: string;
  /** Short note shown on the field app's first screen (no set in progress). Empty = none. */
  welcomeText: string;
  /** After an in-app shot, show it big with "Retake" / "Next" before moving on. */
  reviewEachPhoto: boolean;
  /** Sound after "Done": spoken Thai words + tone, tone only, or silent. */
  doneSound: DoneSound;
  /** Telegram chat id that gets the quota / OCR alerts ('' = dashboard only). */
  alertTelegramChatId: string;
}

/** History page banner: today's team numbers (idea H). */
export interface TodaySummary {
  date: string;
  total: number;
  complete: number;
  missing: number;
  ocrWaiting: number;
  /** Enabled Local OCR computers, and how many of them are online now. */
  ocrComputers: number;
  ocrOnline: number;
}

export const DONE_SOUNDS = ['voice', 'tone', 'off'] as const;
export type DoneSound = (typeof DONE_SOUNDS)[number];

export const DEFAULT_SETTINGS: AppSettings = {
  unknownPlateLabel: 'ไม่ระบุ',
  defaultLanguage: 'th',
  fallbackLanguage: 'en',
  imageDisplayMode: 'window',
  imageSource: 'worker',
  recentImageDays: 1,
  cacheQuotaBytes: 10 * 1024 * 1024 * 1024,
  cacheThresholdPct: 70,
  cacheTargetPct: 60,
  dbQuotaBytes: 500 * 1024 * 1024,
  dbThresholdPct: 70,
  keepOriginals: false,
  imageDisplayEdge: 1280,
  imageOriginalEdge: 2048,
  ocrHighRes: true,
  cameraMaxEdge: 1920,
  ocrProvider: 'none',
  visionMonthlyFree: 1000,
  visionCapPct: 90,
  agentOnlineSeconds: 120,
  agentPollSeconds: 30,
  ocrBlocksDone: false,
  pinLockEnabled: false,
  pinLockMinutes: 5,
  abandonAfterHours: 48,
  exportMaxSets: 100,
  driveRootFolderId: '',
  welcomeText: '',
  reviewEachPhoto: true,
  doneSound: 'voice',
  alertTelegramChatId: '',
};

/** Field-app settings a capture profile may set for itself; anything absent follows the global ("ทั่วไป") value. */
export const PROFILE_SETTING_KEYS = ['defaultLanguage', 'welcomeText', 'imageDisplayEdge', 'pinLockEnabled', 'pinLockMinutes', 'ocrBlocksDone', 'reviewEachPhoto', 'doneSound'] as const;
export type ProfileSettingKey = (typeof PROFILE_SETTING_KEYS)[number];

export interface ProfileFieldSettings {
  settings: Partial<Pick<AppSettings, ProfileSettingKey>>;
  /** Field-app text overrides for this profile: { lang: { key: text } }, on top of the global ones. */
  texts: Record<string, Record<string, string>>;
}

/** Global settings + translations with a profile's overrides applied (what the field app uses). */
export function mergeProfileSettings<S extends Partial<AppSettings>>(
  base: S,
  baseTexts: Record<string, Record<string, string>>,
  profile: ProfileFieldSettings | null,
): { settings: S; texts: Record<string, Record<string, string>> } {
  if (!profile) return { settings: base, texts: baseTexts };
  const settings = { ...base };
  for (const k of PROFILE_SETTING_KEYS) {
    const v = profile.settings[k];
    if (v !== undefined && v !== null) (settings as Record<string, unknown>)[k] = v;
  }
  const texts: Record<string, Record<string, string>> = {};
  for (const lang of new Set([...Object.keys(baseTexts), ...Object.keys(profile.texts)])) texts[lang] = { ...baseTexts[lang], ...profile.texts[lang] };
  return { settings, texts };
}

export interface FieldBootstrap {
  user: { id: string; username: string; displayName: string; role: Role; language: string | null; hasPin: boolean };
  workflow: WorkflowVersion;
  /** Idea K: only for admin/super_admin. Profiles they can switch to on this phone, and the one set on their account. */
  profiles?: { id: string; name: string; stepCount: number }[];
  accountWorkflowId?: string;
  languages: Language[];
  translations: Record<string, Record<string, string>>;
  settings: Pick<
    AppSettings,
    'unknownPlateLabel' | 'defaultLanguage' | 'fallbackLanguage' | 'pinLockEnabled' | 'pinLockMinutes' | 'ocrBlocksDone' | 'keepOriginals' | 'imageDisplayEdge' | 'imageOriginalEdge' | 'cameraMaxEdge' | 'ocrHighRes' | 'welcomeText' | 'reviewEachPhoto' | 'doneSound'
  >;
  driveMode: 'google' | 'demo';
  /** Saved scan rule sets, for steps linked to one (idea I). Absent when no step is linked. */
  scanPresets?: Record<string, ScanRule[]>;
  /** False when R2 is not configured: the phone then skips uploading cache copies. */
  cacheEnabled: boolean;
  serverTime: number;
}

export interface BeginImageRequest {
  clientRoundId: string;
  clientImageId: string;
  workflowVersionId: number;
  stepId: string;
  source: ImageSource;
  acceptedAtDevice: number;
  captureTimeDevice?: number | null;
  exifTime?: string | null;
  width?: number;
  height?: number;
}

export interface UploadTarget {
  url: string;
  name: string;
}

export interface BeginImageResponse {
  round: { id: string; publicId: string; startedAt: number };
  image: { id: string; version: number; fileName: string; status: 'pending' | 'uploaded' | 'superseded'; active: boolean };
  serverReceivedAt: number;
  /** Absent when the image is already uploaded (idempotent replay). */
  uploads?: { display: UploadTarget; original?: UploadTarget };
  stepLabel: string;
}

export interface CompleteImageRequest {
  displayFileId: string;
  originalFileId?: string | null;
  displayBytes?: number;
  originalBytes?: number;
  /** Bar number decoded from the slip barcode on the phone (Android Chrome), if any. */
  barCode?: string | null;
  /** Parcel-label photo: barcode / QR code decoded from it on the phone (raw text), if any. */
  parcelCodes?: { barcode?: string | null; qr?: string | null } | null;
  /** Parcel-label photo: number typed by the operator when nothing could be decoded. */
  manualParcelNo?: string | null;
  /** Parcel-label step with live scanning: the number scanned (or typed on the scan screen) before the photo. */
  scanned?: { value: string; source: ScanSource } | null;
}

export interface CompleteImageResponse {
  imageId: string;
  active: boolean;
  status: 'uploaded' | 'superseded';
  uploadedAt: number;
  /** Server duplicate check of a scanned number: the set ID that already has it. */
  parcelDuplicate?: string | null;
}

export interface FinalizeResponse {
  ok: true;
  publicId: string;
  alreadyFinalized: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export interface SetRow {
  id: string;
  publicId: string;
  startedAt: number;
  opDate: string;
  plate: string | null;
  plateDisplay: string;
  plateSource: 'none' | 'ocr' | 'manual';
  operator: { id: string; name: string };
  activeCount: number;
  requiredCount: number;
  uploadedCount: number;
  status: 'open' | 'finalized' | 'abandoned';
  folderStatus: string;
  driveUrl: string | null;
  hidden: boolean;
  removed: boolean;
  /** Photos moved to the Drive trash (Free up space). Metadata stays. */
  driveTrashed: boolean;
  imagesAllowed: boolean;
  /** Capture profile the set was taken with. */
  workflowId?: string;
  /** Confidence (0-1) of an automatic plate reading; null for manual/none. */
  plateConfidence?: number | null;
  /** Dispatch-slip bar number ("เลขบาร์รถ"). */
  barCode?: string | null;
  barCodeSource?: 'none' | 'ocr' | 'device' | 'manual';
  /** Parcel number ("เลขพัสดุ"). */
  parcelNo?: string | null;
  parcelNoSource?: 'none' | 'auto' | 'manual' | 'scan';
  /** 'single' / 'conflict' / 'missing' = a person should check it. */
  parcelCheck?: ParcelCheck | null;
  /** What each source read (barcode / QR / printed text). */
  parcelReads?: ParcelReads | null;
  /** "สถานะงาน" code (src/shared/workstatus.ts); shown only for profiles with the switch on. */
  workStatus?: string | null;
  workStatusAt?: number | null;
  workStatusByName?: string | null;
  /** "การตรวจสอบ" code (src/shared/matchcheck.ts); shown only for profiles with the switch on. */
  matchCheck?: string | null;
  matchCheckAt?: number | null;
  matchCheckByName?: string | null;
  /** "ลงจุดแล้ว" of the return countdown (src/shared/returndue.ts). */
  returnDropAt?: number | null;
  returnDropByName?: string | null;
  /** Ticked options of the set's tick steps (e.g. แพลตฟอร์ม). */
  choices?: SetChoice[];
}

/** A shared history filter card ("การ์ดตัวกรอง"): a named set of capture profiles. */
export interface SavedFilter {
  id: string;
  name: string;
  workflowIds: string[];
  sort: number;
}

export interface SetListResponse {
  rows: SetRow[];
  total: number;
  pageSize: number;
  nextCursor: string | null;
  prevCursor: string | null;
  /** The search was a whole parcel number: every date was searched (the date filter was ignored). */
  parcelExact?: string | null;
}
