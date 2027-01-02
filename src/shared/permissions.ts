import { ROLES, type Role } from './types';

/**
 * Default permission matrix. The Super Admin can change most of it per role on the
 * "บทบาทและสิทธิ์" tab; changes are stored as differences from this table, so a permission
 * added here later reaches every role with its default. The server checks the result on
 * every request (hiding a button in the UI is never relied on for security).
 */
export const PERMISSIONS = {
  'sets.view': ['super_admin', 'admin', 'reviewer'],
  /** Reviewers too: they hide sets they have checked and may need to find / unhide them. */
  'sets.viewHidden': ['super_admin', 'admin', 'reviewer'],
  'sets.viewRemoved': ['super_admin'],
  /** Hide / unhide single photos inside a set. */
  'sets.hide': ['super_admin', 'admin'],
  /** Hide / unhide a WHOLE set from the list ("✓ ซ่อน" = checked). Owner 2026-12-11: reviewers too. */
  'sets.check': ['super_admin', 'admin', 'reviewer'],
  /** Change a set's "สถานะงาน" and "การตรวจสอบ" (NODATA/OSBPL follow-up). Owner 2026-12-14: reviewers too. */
  'sets.workStatus': ['super_admin', 'admin', 'reviewer'],
  'sets.remove': ['super_admin', 'admin'],
  'sets.restore': ['super_admin'],
  'sets.editPlate': ['super_admin', 'admin'],
  /** Base right to export. Which file kinds and how many per day: services/exports.ts (Super Admin settings). */
  'sets.export': ['super_admin', 'admin', 'reviewer'],
  /** Edit export rights/quotas and per-member export quotas. */
  'export.manage': ['super_admin'],
  /** Edit what each role may do. Never given to another role. */
  'roles.manage': ['super_admin'],
  'config.edit': ['super_admin', 'admin'],
  'users.manage': ['super_admin', 'admin'],
  'drive.manage': ['super_admin'],
  /** Move set photos to the Drive trash (recoverable). Never a permanent delete. */
  'drive.trash': ['super_admin'],
  'storage.view': ['super_admin', 'admin'],
  'storage.manage': ['super_admin'],
  'audit.view': ['super_admin', 'admin'],
  /** Create / rename / remove the saved history filter cards (shared by everyone). */
  'filters.manage': ['super_admin'],
  /** Codes for other screens of "วังจิ๋ว ออฟฟิศ" (view-only totals). Never given to another role. */
  'palace.screens': ['super_admin'],
  'demo.seed': ['super_admin', 'admin'],
  /** Log in to the field app and take photo sets. */
  'field.use': ['super_admin', 'admin', 'reviewer', 'operator'],
  /** Switch the capture profile on their own phone (idea K). */
  'field.switchProfile': ['super_admin', 'admin'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const ROLE_LABELS: Record<Role, string> = { super_admin: 'ผู้ดูแลสูงสุด', admin: 'ผู้ดูแล', reviewer: 'ผู้ตรวจสอบ', operator: 'พนักงานภาคสนาม' };

/** Roles whose rights can be edited. The Super Admin always has every right (no lock-out). */
export type EditableRole = Exclude<Role, 'super_admin'>;
export const EDITABLE_ROLES: EditableRole[] = ['admin', 'reviewer', 'operator'];

/** One switch on the page. A switch may cover several permissions that only make sense together. */
export interface PermissionSwitch {
  perms: Permission[];
  label: string;
  hint?: string;
}
export const PERMISSION_GROUPS: { title: string; items: PermissionSwitch[] }[] = [
  {
    title: 'ชุดรูปในประวัติ',
    items: [
      { perms: ['sets.view'], label: 'ดูประวัติชุดรูปและรูปถ่าย', hint: 'ต้องเปิดข้อนี้ก่อน จึงเข้าแดชบอร์ดได้' },
      { perms: ['sets.check'], label: 'ซ่อนทั้งชุด (✓ ตรวจแล้ว) และเลิกซ่อน' },
      { perms: ['sets.viewHidden'], label: 'ดูชุดที่ซ่อนไว้' },
      { perms: ['sets.workStatus'], label: 'เปลี่ยนสถานะงาน การตรวจสอบ (จับคู่) กด “ลงจุดแล้ว” และส่งที่เกินกำหนดเข้า Telegram' },
      { perms: ['sets.editPlate'], label: 'แก้ทะเบียน / เลขพัสดุ / แพลตฟอร์ม “อื่น ๆ” และสั่งอ่านใหม่' },
      { perms: ['sets.hide'], label: 'ซ่อนรูปทีละรูปในชุด' },
      { perms: ['sets.remove'], label: 'ลบชุดออกจากประวัติ', hint: 'รูปใน Drive ยังอยู่' },
      { perms: ['sets.viewRemoved', 'sets.restore'], label: 'ดูและกู้คืนชุดที่ลบแล้ว' },
    ],
  },
  {
    title: 'แอปภาคสนาม',
    items: [
      { perms: ['field.use'], label: 'ถ่ายรูปในแอปภาคสนาม', hint: 'ถ้าปิด รูปที่ยังส่งไม่เสร็จจะค้างในมือถือจนกว่าจะเปิดใหม่' },
      { perms: ['field.switchProfile'], label: 'สลับรูปแบบการถ่ายเอง', hint: 'เฉพาะเครื่องที่ใช้อยู่' },
    ],
  },
  {
    title: 'ส่งออกไฟล์',
    items: [{ perms: ['sets.export'], label: 'ส่งออกได้', hint: 'เลือกชนิดไฟล์และจำนวนครั้งต่อวันในการ์ด “การส่งออก” ด้านล่าง' }],
  },
  {
    title: 'ตั้งค่าระบบ',
    items: [
      { perms: ['config.edit'], label: 'ตั้งค่าแอปภาคสนาม ขั้นตอนการถ่าย และภาษา' },
      { perms: ['filters.manage'], label: 'จัดการการ์ดตัวกรองที่บันทึกไว้' },
      { perms: ['audit.view'], label: 'ดูบันทึกการใช้งาน' },
      { perms: ['storage.view'], label: 'ดูพื้นที่ Drive และแจ้งเตือน' },
    ],
  },
  {
    title: 'สิทธิ์สำคัญ ⚠',
    items: [
      { perms: ['users.manage'], label: 'จัดการสมาชิก', hint: 'เพิ่ม ปิด ลบ และรีเซ็ตรหัสผ่านได้ เฉพาะบทบาทอื่นที่มีสิทธิ์ไม่เกินตัวเอง' },
      { perms: ['storage.manage'], label: 'จัดการคิวงานและการแจ้งเตือนระบบ' },
      { perms: ['drive.manage'], label: 'เชื่อมต่อ Google Drive และคอม OCR', hint: 'ถ้ากดผิด การอัปโหลดหยุดทั้งระบบ' },
    ],
  },
];
/** Shown with a lock: only the Super Admin, not editable. */
export const LOCKED_LABELS = ['แก้บทบาทและสิทธิ์ (หน้านี้)', 'ตั้งโควตาการส่งออก', 'ย้ายรูปลงถังขยะ Drive', 'สร้างรหัสเปิดวังจิ๋วบนจออื่น'];

export const EDITABLE_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.items.flatMap((i) => i.perms));
const EDITABLE = new Set<Permission>(EDITABLE_PERMISSIONS);

/** Permissions that do nothing (or cannot be reached) without another one. */
export function requiredFor(p: Permission): Permission[] {
  if (p === 'field.switchProfile') return ['field.use'];
  if (p === 'sets.view' || p === 'field.use') return [];
  if (p === 'storage.manage' || p === 'drive.manage') return ['sets.view', 'storage.view'];
  return ['sets.view'];
}

/** Stored changes: role → permission → on/off, only where it differs from the default. */
export type RoleOverrides = Partial<Record<EditableRole, Partial<Record<Permission, boolean>>>>;

export function defaultPermissions(role: Role): Permission[] {
  return ALL_PERMISSIONS.filter((p) => (PERMISSIONS[p] as readonly Role[]).includes(role));
}

/** Drop permissions whose requirement is missing. */
function withRequirements(perms: Permission[]): Permission[] {
  const has = new Set(perms);
  return perms.filter((p) => requiredFor(p).every((r) => has.has(r)));
}

export function effectivePermissions(role: Role, overrides: RoleOverrides): Permission[] {
  if (role === 'super_admin') return [...ALL_PERMISSIONS];
  const own = overrides[role] ?? {};
  const base = PERMISSIONS as Record<Permission, readonly Role[]>;
  return withRequirements(
    ALL_PERMISSIONS.filter((p) => (EDITABLE.has(p) && typeof own[p] === 'boolean' ? own[p] : base[p].includes(role))),
  );
}

/** What to store for a role so that exactly `wanted` is on (editable permissions only). */
export function overridesFor(role: EditableRole, wanted: readonly Permission[]): Partial<Record<Permission, boolean>> {
  const on = new Set(withRequirements([...wanted]));
  const def = new Set(defaultPermissions(role));
  const out: Partial<Record<Permission, boolean>> = {};
  for (const p of EDITABLE_PERMISSIONS) if (on.has(p) !== def.has(p)) out[p] = on.has(p);
  return out;
}

/** Flip one switch: turning on brings what it needs, turning off drops what depended on it. */
export function toggleSwitch(current: readonly Permission[], item: PermissionSwitch, on: boolean): Permission[] {
  const next = new Set(current);
  if (on) for (const p of item.perms) [p, ...requiredFor(p)].forEach((x) => next.add(x));
  else for (const p of item.perms) next.delete(p);
  return withRequirements(ALL_PERMISSIONS.filter((p) => next.has(p)));
}

/**
 * Roles this role may create, change, reset passwords for or delete. Never the Super Admin,
 * never its own role, and never a role with a right it does not have itself: otherwise a
 * member could reset such an account's password and gain that right.
 */
export function manageableRolesFor(role: Role, overrides: RoleOverrides): Role[] {
  if (role === 'super_admin') return [...ROLES];
  const own = new Set(effectivePermissions(role, overrides));
  if (!own.has('users.manage')) return [];
  return EDITABLE_ROLES.filter((r) => r !== role && effectivePermissions(r, overrides).every((p) => own.has(p)));
}
