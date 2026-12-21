import type { AuthUser, Env } from '../env';
import { badRequest } from '../util';
import {
  EDITABLE_PERMISSIONS,
  EDITABLE_ROLES,
  overridesFor,
  type EditableRole,
  type Permission,
  type RoleOverrides,
} from '../../shared/permissions';

export type { Permission } from '../../shared/permissions';

/** settings key with the Super Admin's changes to the default matrix (shared/permissions.ts). */
export const ROLE_PERMISSIONS_KEY = 'role_permissions';

/** Every protected route checks this. The user's permissions are worked out anew on each request (session.ts). */
export function can(user: Pick<AuthUser, 'permissions'>, perm: Permission): boolean {
  return user.permissions.includes(perm);
}

/** Unreadable value = the defaults. */
export function parseOverrides(value: string | null | undefined): RoleOverrides {
  if (!value) return {};
  try {
    const v = JSON.parse(value);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as RoleOverrides) : {};
  } catch {
    return {};
  }
}

export async function getRoleOverrides(env: Env): Promise<RoleOverrides> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?`).bind(ROLE_PERMISSIONS_KEY).first<{ value: string }>();
  return parseOverrides(row?.value);
}

export function validateRole(role: string): EditableRole {
  if (!(EDITABLE_ROLES as string[]).includes(role)) throw badRequest('แก้สิทธิ์ของบทบาทนี้ไม่ได้');
  return role as EditableRole;
}

export function validatePermissions(input: unknown): Permission[] {
  if (!Array.isArray(input)) throw badRequest('ข้อมูลสิทธิ์ไม่ถูกต้อง');
  if (input.some((p) => !(EDITABLE_PERMISSIONS as unknown[]).includes(p))) throw badRequest('มีสิทธิ์ที่แก้ไม่ได้หรือไม่รู้จัก');
  return [...new Set(input as Permission[])];
}

/** Save one role. Only that role's part of the value changes, so two people editing different roles don't collide. */
export async function saveRolePermissions(env: Env, role: EditableRole, wanted: Permission[], actorId: string, now: number) {
  const own = JSON.stringify(overridesFor(role, wanted));
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?1, json_object(?2, json(?3)), ?4, ?5)
     ON CONFLICT(key) DO UPDATE SET
       value = json_set(CASE WHEN json_valid(settings.value) THEN settings.value ELSE '{}' END, '$.' || ?2, json(?3)),
       updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  )
    .bind(ROLE_PERMISSIONS_KEY, role, own, now, actorId)
    .run();
}
