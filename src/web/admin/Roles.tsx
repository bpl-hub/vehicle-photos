import { useEffect, useState } from 'react';
import { api } from '../shared/api';
import type { Role } from '../../shared/types';
import {
  defaultPermissions,
  EDITABLE_PERMISSIONS,
  EDITABLE_ROLES,
  LOCKED_LABELS,
  PERMISSION_GROUPS,
  ROLE_LABELS,
  toggleSwitch,
  type EditableRole,
  type Permission,
  type PermissionSwitch,
} from '../../shared/permissions';
import { ExportSettings } from './ExportSettings';

interface RolesOverview {
  permissions: Record<EditableRole, Permission[]>;
  members: Partial<Record<Role, number>>;
}

/** "บทบาทและสิทธิ์" tab (Super Admin): switch each role's permissions on and off. */
export function Roles() {
  const [saved, setSaved] = useState<RolesOverview | null>(null);
  /** Unsaved changes, kept per role while looking at another one. */
  const [drafts, setDrafts] = useState<Partial<Record<EditableRole, Permission[]>>>({});
  const [role, setRole] = useState<EditableRole>('reviewer');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api<RolesOverview>('GET', '/api/admin/roles').then(setSaved, (e) => setMsg({ ok: false, text: e.message }));
  }, []);

  const banner = msg && (
    <p className={`banner ${msg.ok ? 'banner-ok' : 'banner-bad'}`} role="status">
      {msg.text}
    </p>
  );
  if (!saved) return banner || <span className="spinner" aria-label="กำลังโหลด" />;

  const isOn = (perms: readonly Permission[], item: PermissionSwitch) => item.perms.every((p) => perms.includes(p));
  const changedItems = (r: EditableRole) => {
    const draft = drafts[r];
    return draft ? PERMISSION_GROUPS.flatMap((g) => g.items).filter((i) => isOn(draft, i) !== isOn(saved.permissions[r], i)) : [];
  };
  const current = drafts[role] ?? saved.permissions[role];
  const changed = changedItems(role);
  const members = saved.members[role] ?? 0;

  function edit(next: Permission[]) {
    setMsg(null);
    setDrafts({ ...drafts, [role]: next });
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<RolesOverview>('PUT', `/api/admin/roles/${role}`, { permissions: current.filter((p) => EDITABLE_PERMISSIONS.includes(p)) });
      setSaved(r);
      setDrafts((d) => ({ ...d, [role]: undefined }));
      setMsg({ ok: true, text: `บันทึกสิทธิ์ของ${ROLE_LABELS[role]}แล้ว มีผลทันที · คนที่เปิดแดชบอร์ดค้างไว้ต้องโหลดหน้าใหม่จึงจะเห็นปุ่มเปลี่ยน` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card section" aria-labelledby="roles-h">
        <h2 id="roles-h">เลือกบทบาทที่จะแก้</h2>
        <div className="role-chips">
          <button type="button" className="role-chip" disabled title="ผู้ดูแลสูงสุดทำได้ทุกอย่างเสมอ แก้ไม่ได้">
            {ROLE_LABELS.super_admin} 🔒<small>ทำได้ทุกอย่างเสมอ</small>
          </button>
          {EDITABLE_ROLES.map((r) => (
            <button key={r} type="button" className={`role-chip${r === role ? ' is-on' : ''}`} aria-pressed={r === role} onClick={() => (setRole(r), setMsg(null))}>
              {ROLE_LABELS[r]}
              <small>
                {saved.members[r] ?? 0} คน{changedItems(r).length ? ' · ยังไม่บันทึก' : ''}
              </small>
            </button>
          ))}
        </div>
        <div className="perm-groups">
          {PERMISSION_GROUPS.map((g) => (
            <div key={g.title} className="perm-group">
              <h3>{g.title}</h3>
              {g.items.map((item) => {
                const on = isOn(current, item);
                return (
                  <div key={item.perms[0]} className={`perm-row${changed.includes(item) ? ' is-changed' : ''}`}>
                    <div>
                      {item.label} {changed.includes(item) && <span className="pill pill-warn">แก้แล้ว ยังไม่บันทึก</span>}
                      {item.hint && <small>{item.hint}</small>}
                    </div>
                    <button type="button" role="switch" aria-checked={on} aria-label={item.label} className="switch" disabled={busy} onClick={() => edit(toggleSwitch(current, item, !on))} />
                  </div>
                );
              })}
            </div>
          ))}
          <div className="perm-group">
            <h3>เฉพาะผู้ดูแลสูงสุด (ล็อก)</h3>
            {LOCKED_LABELS.map((l) => (
              <div key={l} className="perm-row">
                <div>{l}</div>
                <span role="img" aria-label="ล็อก">🔒</span>
              </div>
            ))}
          </div>
        </div>
        <div className="perm-save">
          <div className="perm-save-text">{msg ? banner : changed.length ? `แก้ ${changed.length} ข้อ · มีผลกับ${ROLE_LABELS[role]} ${members} คนทันทีที่บันทึก` : 'ยังไม่มีอะไรเปลี่ยน'}</div>
          <button type="button" className="btn" disabled={busy} onClick={() => edit(defaultPermissions(role))}>
            คืนค่าเริ่มต้น
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || !changed.length} onClick={() => void save()}>
            บันทึก
          </button>
        </div>
      </section>
      <ExportSettings roles={['super_admin', ...EDITABLE_ROLES.filter((r) => saved.permissions[r].includes('sets.export'))]} />
    </>
  );
}
