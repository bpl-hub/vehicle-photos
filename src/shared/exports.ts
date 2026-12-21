import type { Role } from './types';

/** Export file kinds. Excel and PDF embed thumbnails; CSV only links to Drive. */
export const EXPORT_FORMATS = ['excel', 'pdf', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = { excel: 'Excel + รูปย่อ', pdf: 'PDF + รูปย่อ', csv: 'CSV (ลิงก์ Drive)' };

/** Roles whose export rights the Super Admin can change. The Super Admin's own rights are locked on. */
export type ExportRole = 'admin' | 'reviewer' | 'operator';
export const EXPORT_ROLES: ExportRole[] = ['admin', 'reviewer', 'operator'];
export type QuotaRole = Role;
export const QUOTA_ROLES: QuotaRole[] = ['super_admin', 'admin', 'reviewer', 'operator'];

/** Export rights and limits, edited by the Super Admin (stored in settings key 'export'). */
export interface ExportConfig {
  /** Which file kinds each editable role may export. */
  formats: Record<ExportRole, Record<ExportFormat, boolean>>;
  /** Exports per person per day (Bangkok day), per role. 0 = off. A member's own value overrides it. */
  perDay: Record<QuotaRole, number>;
  /** Most sets in one export, per file kind. */
  maxSets: Record<ExportFormat, number>;
  /** Thumbnails the whole system may fetch for exports per day (CSV does not count). */
  systemThumbsPerDay: number;
}

export const DEFAULT_EXPORT_CONFIG: ExportConfig = {
  formats: {
    admin: { excel: true, pdf: true, csv: true },
    reviewer: { excel: false, pdf: false, csv: true },
    // Only used once the Super Admin gives operators the sets.export permission.
    operator: { excel: false, pdf: false, csv: true },
  },
  perDay: { super_admin: 5, admin: 5, reviewer: 5, operator: 5 },
  maxSets: { excel: 100, pdf: 50, csv: 100 },
  systemThumbsPerDay: 5000,
};

export const EXPORT_LIMITS = { perDay: [0, 1000], maxSets: [1, 500], systemThumbsPerDay: [0, 100000] } as const;

/** What the signed-in member may export right now (shown next to the export button). */
export interface ExportStatus {
  formats: ExportFormat[];
  maxSets: Record<ExportFormat, number>;
  /** Exports allowed per day for this member (after their personal override). */
  perDay: number;
  usedToday: number;
  remainingToday: number;
  systemThumbsUsed: number;
  systemThumbsLimit: number;
}

export function allowedFormats(cfg: ExportConfig, role: Role): ExportFormat[] {
  if (role === 'super_admin') return [...EXPORT_FORMATS];
  return EXPORT_FORMATS.filter((f) => cfg.formats[role][f]);
}

export function rolePerDay(cfg: ExportConfig, role: Role): number {
  return cfg.perDay[role];
}

/** A member's daily export allowance: their own value when set (0 = off), else their role's. */
export function effectivePerDay(cfg: ExportConfig, role: Role, personal: number | null | undefined): number {
  return personal == null ? rolePerDay(cfg, role) : personal;
}
