import type { Env } from '../env';
import { OCR_KINDS, STEP_IMAGE_EDGES, isParcelOnly } from '../../shared/types';
import { OCR_PROVIDERS, DONE_SOUNDS, DEFAULT_SETTINGS, PROFILE_SETTING_KEYS, type ProfileFieldSettings, type ProfileSettingKey, type AppSettings, type Language, type WorkflowStep, type WorkflowVersion } from '../../shared/types';
import { badRequest } from '../util';
import { MAX_CHOICE_OPTIONS, cleanOptions, isPhotoStep } from '../../shared/choices';
import { stepLabel } from '../../shared/i18n';
import { sanitizePresets, sanitizeScan, type ScanRule } from '../../shared/scan';

/** Saved scan rule sets ("ชุดกฎ", idea I): settings key 'scan_presets' = { name: rules[] }. */
export async function getScanPresets(env: Env): Promise<Record<string, ScanRule[]>> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'scan_presets'`).first<{ value: string }>();
  if (!row) return {};
  try {
    return sanitizePresets(JSON.parse(row.value));
  } catch {
    return {};
  }
}

export async function saveScanPresets(env: Env, presets: Record<string, ScanRule[]>, actorId: string, now: number) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('scan_presets', ?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  )
    .bind(JSON.stringify(presets), now, actorId)
    .run();
}

const REMOVED_SETTINGS = ['teamTarget', 'teamCutoff'];

export async function getSettings(env: Env): Promise<AppSettings> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'app'`).first<{ value: string }>();
  const stored = row ? (JSON.parse(row.value) as Partial<AppSettings>) : {};
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  // Old keys of the removed team goal (teamTarget/teamCutoff) may still be stored: drop them, so they are not saved again.
  for (const k of REMOVED_SETTINGS) delete (merged as Record<string, unknown>)[k];
  if (!merged.driveRootFolderId) merged.driveRootFolderId = env.DRIVE_ROOT_FOLDER_ID ?? '';
  return merged;
}

const NUMERIC_LIMITS: Partial<Record<keyof AppSettings, [number, number]>> = {
  recentImageDays: [1, 3650],
  cacheQuotaBytes: [1024 * 1024, 10 * 1024 ** 4],
  cacheThresholdPct: [10, 95],
  cacheTargetPct: [5, 90],
  dbQuotaBytes: [1024 * 1024, 10 * 1024 ** 4],
  dbThresholdPct: [10, 95],
  pinLockMinutes: [1, 240],
  abandonAfterHours: [1, 24 * 90],
  exportMaxSets: [1, 500],
  visionMonthlyFree: [0, 100000],
  imageDisplayEdge: [800, 2560],
  imageOriginalEdge: [1280, 4096],
  cameraMaxEdge: [1280, 3840],
  visionCapPct: [1, 100],
  agentOnlineSeconds: [30, 3600],
  agentPollSeconds: [10, 600],
};

export function validateSettingsPatch(patch: Partial<AppSettings>, current: AppSettings): AppSettings {
  const next: AppSettings = { ...current };
  for (const [k, v] of Object.entries(patch) as [keyof AppSettings, unknown][]) {
    if (!(k in DEFAULT_SETTINGS)) throw badRequest(`Unknown setting: ${k}`);
    const def = DEFAULT_SETTINGS[k];
    if (typeof def === 'number') {
      const n = Number(v);
      const lim = NUMERIC_LIMITS[k];
      if (!Number.isFinite(n) || (lim && (n < lim[0] || n > lim[1]))) throw badRequest(`Invalid value for ${k}.`);
      (next as unknown as Record<string, unknown>)[k] = n;
    } else if (typeof def === 'boolean') {
      (next as unknown as Record<string, unknown>)[k] = Boolean(v);
    } else {
      if (typeof v !== 'string' || v.length > 200) throw badRequest(`Invalid value for ${k}.`);
      (next as unknown as Record<string, unknown>)[k] = v.trim();
    }
  }
  if (!['worker', 'drive'].includes(next.imageSource)) throw badRequest('imageSource must be worker or drive.');
  if (!['window', 'cache'].includes(next.imageDisplayMode)) throw badRequest('imageDisplayMode must be window or cache.');
  if (!(DONE_SOUNDS as readonly string[]).includes(next.doneSound)) throw badRequest('doneSound must be voice, tone or off.');
  if (next.alertTelegramChatId && !/^(-?\d{3,20}|@[A-Za-z0-9_]{4,40})$/.test(next.alertTelegramChatId)) throw badRequest('Telegram chat id ต้องเป็นตัวเลข (เช่น -1001234567890) หรือ @ชื่อช่อง');
  if (!OCR_PROVIDERS.includes(next.ocrProvider)) throw badRequest('Unknown OCR provider.');
  if (next.cacheTargetPct >= next.cacheThresholdPct) throw badRequest('Cache target must be below the threshold.');
  if (!next.unknownPlateLabel) throw badRequest('The unknown-plate label cannot be empty.');
  return next;
}

export async function saveSettings(env: Env, settings: AppSettings, actorId: string, now: number) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('app', ?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  )
    .bind(JSON.stringify(settings), now, actorId)
    .run();
}

function rowToWorkflow(r: { id: number; steps: string; note: string | null; created_at: number; workflow_id?: string }): WorkflowVersion {
  return { id: r.id, workflowId: r.workflow_id ?? 'default', steps: JSON.parse(r.steps), note: r.note, createdAt: r.created_at };
}

export async function listProfiles(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT w.id, w.name, w.sort, w.work_status_enabled, w.match_check_enabled, w.return_due_enabled,
       (SELECT COUNT(*) FROM users u WHERE COALESCE(u.workflow_id, 'default') = w.id AND u.disabled = 0) AS user_count,
       (SELECT MAX(v.id) FROM workflow_versions v WHERE v.workflow_id = w.id) AS current_version,
       (SELECT v.steps FROM workflow_versions v WHERE v.workflow_id = w.id ORDER BY v.id DESC LIMIT 1) AS steps
     FROM workflows w WHERE w.archived_at IS NULL ORDER BY w.sort, w.created_at`,
  ).all<{ id: string; name: string; sort: number; work_status_enabled: number; match_check_enabled: number; return_due_enabled: number; user_count: number; current_version: number | null; steps: string | null }>();
  return results.map(({ steps: stepsJson, work_status_enabled, match_check_enabled, return_due_enabled, ...p }) => {
    const steps = safeSteps(stepsJson);
    return {
    ...p,
    parcelOnly: isParcelOnly(steps),
    /** Tick steps of the current version: the history column and its filter. */
    choices: steps.flatMap((s) => (s.choice ? [{ label: stepLabel(s.labels, 'th', 'en'), options: s.choice.options }] : [])),
    workStatusEnabled: !!work_status_enabled,
    matchCheckEnabled: !!match_check_enabled,
    returnDueEnabled: !!return_due_enabled,
    };
  });
}

/** Profiles an admin can switch to in the field app: id, name and step count (idea K). Profiles with no steps yet are left out. */
export async function listSwitchableProfiles(env: Env): Promise<{ id: string; name: string; stepCount: number }[]> {
  const { results } = await env.DB.prepare(
    `SELECT w.id, w.name,
       (SELECT v.steps FROM workflow_versions v WHERE v.workflow_id = w.id ORDER BY v.id DESC LIMIT 1) AS steps
     FROM workflows w WHERE w.archived_at IS NULL ORDER BY w.sort, w.created_at`,
  ).all<{ id: string; name: string; steps: string | null }>();
  return results.filter((r) => r.steps !== null).map((r) => ({ id: r.id, name: r.name, stepCount: safeSteps(r.steps).length }));
}

function safeSteps(s: string | null): WorkflowStep[] {
  try {
    const v = s ? JSON.parse(s) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function profileExists(env: Env, id: string) {
  return !!(await env.DB.prepare(`SELECT 1 FROM workflows WHERE id = ? AND archived_at IS NULL`).bind(id).first());
}

/** The latest version of a profile (falls back to the default profile if it has none yet). */
export async function getCurrentWorkflow(env: Env, workflowId = 'default'): Promise<WorkflowVersion> {
  const r =
    (await env.DB.prepare(`SELECT * FROM workflow_versions WHERE workflow_id = ? ORDER BY id DESC LIMIT 1`).bind(workflowId).first<any>()) ??
    (await env.DB.prepare(`SELECT * FROM workflow_versions WHERE workflow_id = 'default' ORDER BY id DESC LIMIT 1`).first<any>());
  if (!r) throw new Error('No workflow configured');
  return rowToWorkflow(r);
}

export async function getWorkflow(env: Env, id: number): Promise<WorkflowVersion | null> {
  const r = await env.DB.prepare(`SELECT * FROM workflow_versions WHERE id = ?`).bind(id).first<any>();
  return r ? rowToWorkflow(r) : null;
}

export async function listWorkflowVersions(env: Env, limit = 20, workflowId = 'default') {
  const { results } = await env.DB.prepare(
    `SELECT w.id, w.note, w.created_at, u.display_name AS created_by_name,
            (SELECT COUNT(*) FROM rounds r WHERE r.workflow_version_id = w.id) AS round_count
     FROM workflow_versions w LEFT JOIN users u ON u.id = w.created_by WHERE w.workflow_id = ? ORDER BY w.id DESC LIMIT ?`,
  )
    .bind(workflowId, limit)
    .all();
  return results;
}

export function validateSteps(steps: unknown, languages: string[]): WorkflowStep[] {
  if (!Array.isArray(steps) || steps.length === 0) throw badRequest('The workflow needs at least one step.');
  if (steps.length > 30) throw badRequest('Too many steps (max 30).');
  const seen = new Set<string>();
  const out: WorkflowStep[] = [];
  for (const raw of steps as any[]) {
    const id = typeof raw?.id === 'string' && /^[a-z0-9_-]{3,40}$/i.test(raw.id) ? raw.id : null;
    if (!id) throw badRequest('Each step needs a valid id.');
    if (seen.has(id)) throw badRequest(`Duplicate step id ${id}.`);
    seen.add(id);
    const labels: Record<string, string> = {};
    for (const [lang, label] of Object.entries(raw.labels ?? {})) {
      if (typeof label === 'string' && label.trim()) labels[lang] = label.trim().slice(0, 60);
    }
    if (!languages.some((l) => labels[l])) throw badRequest(`Step ${id} needs a label.`);
    if (raw.choice && typeof raw.choice === 'object') {
      const options = cleanOptions(raw.choice.options);
      if (options.length === 0) throw badRequest('ขั้นตอนติ๊กเลือกต้องมีตัวเลือกอย่างน้อย 1 ข้อ');
      if (options.length > MAX_CHOICE_OPTIONS) throw badRequest(`ใส่ตัวเลือกได้สูงสุด ${MAX_CHOICE_OPTIONS} ข้อ`);
      out.push({ id, required: Boolean(raw.required), allowUpload: false, ocr: false, choice: { options, multi: raw.choice.multi === true }, labels });
      continue;
    }
    const ocrKind = OCR_KINDS.includes(raw.ocrKind) ? raw.ocrKind : 'plate';
    // Live scanning is an option of parcel-label steps only; kept (even when off) so settings survive a toggle.
    const scan = raw.ocr && ocrKind === 'parcel' && raw.scan && typeof raw.scan === 'object' ? sanitizeScan(raw.scan) : null;
    out.push({ id, required: Boolean(raw.required), allowUpload: Boolean(raw.allowUpload), ocr: Boolean(raw.ocr), ocrKind,
      ...(['none', 'plate', 'slip', 'slip_line'].includes(raw.guide) ? { guide: raw.guide } : {}),
      ...(raw.imageSize === 'small' ? { imageSize: 'small' as const } : {}),
      ...((STEP_IMAGE_EDGES as readonly number[]).includes(Number(raw.imageEdge)) ? { imageEdge: Number(raw.imageEdge) } : {}),
      ...(scan ? { scan } : {}),
      labels });
  }
  if (!out.some((s) => s.required && isPhotoStep(s))) throw badRequest('ต้องมีขั้นตอนถ่ายรูปที่บังคับอย่างน้อย 1 ขั้นตอน');
  return out;
}

export async function publishWorkflow(env: Env, steps: WorkflowStep[], note: string, actorId: string, now: number, workflowId = 'default') {
  const r = await env.DB.prepare(
    `INSERT INTO workflow_versions (steps, note, created_at, created_by, workflow_id) VALUES (?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(JSON.stringify(steps), note || null, now, actorId, workflowId)
    .first<{ id: number }>();
  return r!.id;
}

export async function getLanguages(env: Env): Promise<Language[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM languages ORDER BY sort, code`).all<any>();
  return results.map((r) => ({ code: r.code, name: r.name, enabled: !!r.enabled, sort: r.sort }));
}

export async function getTranslationOverrides(env: Env): Promise<Record<string, Record<string, string>>> {
  const { results } = await env.DB.prepare(`SELECT lang, key, value FROM translations`).all<any>();
  const out: Record<string, Record<string, string>> = {};
  for (const r of results) (out[r.lang] ??= {})[r.key] = r.value;
  return out;
}

/** A profile's own field-app overrides (null for the default profile or when none are set). */
export async function getProfileFieldSettings(env: Env, workflowId: string): Promise<ProfileFieldSettings | null> {
  if (workflowId === 'default') return null;
  let row: { field_settings: string | null } | null;
  try {
    row = await env.DB.prepare(`SELECT field_settings FROM workflows WHERE id = ?`).bind(workflowId).first<{ field_settings: string | null }>();
  } catch (e) {
    // Never let per-profile overrides break the field app: fall back to the global settings.
    console.error('profile field settings unavailable', e);
    return null;
  }
  if (!row?.field_settings) return null;
  try {
    const p = JSON.parse(row.field_settings) as Partial<ProfileFieldSettings>;
    return { settings: p.settings ?? {}, texts: p.texts ?? {} };
  } catch {
    return null;
  }
}

/** Validate a profile's overrides against the global settings; unknown keys and invalid values are rejected. */
export function validateProfileFieldSettings(raw: unknown, current: AppSettings, languages: string[], textKeys: readonly string[]): ProfileFieldSettings {
  const body = (raw ?? {}) as Partial<ProfileFieldSettings>;
  const settings: ProfileFieldSettings['settings'] = {};
  const patch: Partial<AppSettings> = {};
  for (const [k, v] of Object.entries(body.settings ?? {})) {
    if (!(PROFILE_SETTING_KEYS as readonly string[]).includes(k)) throw badRequest(`Setting ${k} cannot be set per profile.`);
    if (v === null || v === undefined) continue;
    (patch as Record<string, unknown>)[k] = v;
  }
  const checked = validateSettingsPatch(patch, current);
  for (const k of Object.keys(patch) as ProfileSettingKey[]) (settings as Record<string, unknown>)[k] = checked[k];
  if (settings.defaultLanguage !== undefined && !languages.includes(settings.defaultLanguage)) throw badRequest('Default language does not exist.');
  const texts: ProfileFieldSettings['texts'] = {};
  for (const [lang, entries] of Object.entries(body.texts ?? {})) {
    if (!languages.includes(lang)) throw badRequest(`Unknown language ${lang}.`);
    for (const [key, value] of Object.entries(entries ?? {})) {
      if (!textKeys.includes(key)) throw badRequest(`Unknown key ${key}.`);
      if (typeof value !== 'string' || value.length > 300) throw badRequest(`Invalid text for ${key}.`);
      if (value.trim()) (texts[lang] ??= {})[key] = value.trim();
    }
  }
  return { settings, texts };
}

export async function saveProfileFieldSettings(env: Env, workflowId: string, value: ProfileFieldSettings) {
  const empty = Object.keys(value.settings).length === 0 && Object.keys(value.texts).length === 0;
  await env.DB.prepare(`UPDATE workflows SET field_settings = ? WHERE id = ?`)
    .bind(empty ? null : JSON.stringify(value), workflowId)
    .run();
}
