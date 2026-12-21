import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { defaultPermissions, PERMISSION_GROUPS, toggleSwitch, type Permission } from '../../src/shared/permissions';

const calls: { method: string; path: string; body?: any }[] = [];
let reviewer: Permission[] = defaultPermissions('reviewer');
vi.mock('../../src/web/shared/api', () => ({
  api: async (method: string, path: string, body?: any) => {
    calls.push({ method, path, body });
    if (path.endsWith('/export-config')) return new Promise(() => undefined);
    if (method === 'PUT') reviewer = body.permissions;
    return { permissions: { admin: defaultPermissions('admin'), reviewer, operator: defaultPermissions('operator') }, members: { reviewer: 2 } };
  },
}));
import { Roles } from '../../src/web/admin/Roles';
afterEach(cleanup);

const item = (p: Permission) => PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.perms.includes(p))!;

it('switches bring what they need and drop what depended on them', () => {
  const on = toggleSwitch(['field.use'], item('drive.manage'), true);
  expect(on).toEqual(expect.arrayContaining(['sets.view', 'storage.view', 'drive.manage']));
  expect(toggleSwitch(on, item('sets.view'), false)).toEqual(['field.use']);
});

it('edits a role, keeps the draft while looking at another role, and saves', async () => {
  render(<Roles />);
  const audit = await screen.findByRole('switch', { name: 'ดูบันทึกการใช้งาน' });
  expect(audit.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(audit);
  screen.getByText(/แก้ 1 ข้อ · มีผลกับผู้ตรวจสอบ 2 คน/);
  fireEvent.click(screen.getByRole('button', { name: /พนักงานภาคสนาม/ }));
  screen.getByText('ยังไม่มีอะไรเปลี่ยน');
  fireEvent.click(screen.getByRole('button', { name: /ผู้ตรวจสอบ/ }));
  fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
  await waitFor(() => screen.getByText(/บันทึกสิทธิ์ของผู้ตรวจสอบแล้ว/));
  const put = calls.find((c) => c.method === 'PUT')!;
  expect(put.path).toBe('/api/admin/roles/reviewer');
  expect(put.body.permissions).toContain('audit.view');
});
