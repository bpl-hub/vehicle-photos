import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Client, createUser, loggedIn, testEnv } from './helpers';
import { defaultPermissions, EDITABLE_PERMISSIONS, type EditableRole, type Permission } from '../../src/shared/permissions';

let su: Client;
const editable = (r: EditableRole) => defaultPermissions(r).filter((p) => EDITABLE_PERMISSIONS.includes(p));
const save = (role: string, permissions: unknown) => su.json('PUT', `/api/admin/roles/${role}`, { permissions });
const status = async (c: Client, path: string) => (await c.json('GET', path)).status;

beforeAll(async () => {
  su = (await loggedIn('admin', 'super_admin')).client;
});
afterEach(async () => {
  await testEnv.DB.prepare(`DELETE FROM settings WHERE key = 'role_permissions'`).run();
});

describe('editable role permissions', () => {
  it('only the Super Admin can see or change them', async () => {
    const { client } = await loggedIn('admin', 'admin');
    expect(await status(client, '/api/admin/roles')).toBe(403);
    expect((await client.json('PUT', '/api/admin/roles/reviewer', { permissions: [] })).status).toBe(403);
  });

  it('applies to a signed-in member from the next request, both ways, and is audited', async () => {
    const { client } = await loggedIn('admin', 'reviewer');
    expect(await status(client, '/api/admin/audit')).toBe(403);
    expect((await save('reviewer', [...editable('reviewer'), 'audit.view'])).status).toBe(200);
    expect(await status(client, '/api/admin/audit')).toBe(200);
    expect((await client.json('GET', '/api/admin/me')).body.permissions).toContain('audit.view');
    await save('reviewer', editable('reviewer'));
    expect(await status(client, '/api/admin/audit')).toBe(403);
    const row = await testEnv.DB.prepare(`SELECT details FROM audit_log WHERE action = 'role.permissions_updated' ORDER BY id LIMIT 1`).first<{ details: string }>();
    expect(JSON.parse(row!.details)).toEqual({ added: ['audit.view'], removed: [] });
  });

  it('changing one role leaves the others alone', async () => {
    await save('reviewer', ['sets.view']);
    await save('admin', editable('admin').filter((p) => p !== 'sets.remove'));
    const { permissions } = (await su.json('GET', '/api/admin/roles')).body;
    expect(permissions.reviewer).toEqual(['sets.view']);
    expect(permissions.admin).not.toContain('sets.remove');
    expect(permissions.operator).toEqual(['field.use']);
  });

  it('refuses the Super Admin role, locked permissions and unknown names', async () => {
    expect((await save('super_admin', [])).status).toBe(400);
    for (const p of ['roles.manage', 'export.manage', 'drive.trash', 'nope']) expect((await save('admin', ['sets.view', p])).status).toBe(400);
    expect((await save('admin', 'sets.view')).status).toBe(400);
    // A locked right written straight into the database is ignored too.
    await testEnv.DB.prepare(`INSERT INTO settings (key, value, updated_at) VALUES ('role_permissions', '{"admin":{"roles.manage":true}}', 0)`).run();
    const { client } = await loggedIn('admin', 'admin');
    expect(await status(client, '/api/admin/roles')).toBe(403);
  });

  it('sets.view and field.use open and close the two apps', async () => {
    const op = await createUser('operator');
    const login = (kind: string) => new Client().json('POST', `/api/${kind}/login`, { username: op.username, password: op.password });
    expect((await login('admin')).status).toBe(403);
    const { client: phone } = await loggedIn('field', 'operator');
    await save('operator', ['sets.view', 'sets.export']);
    expect((await login('admin')).status).toBe(200);
    expect((await login('field')).status).toBe(403);
    expect(await status(phone, '/api/field/ping')).toBe(403);
    // Operators can export once allowed (CSV by default).
    const { client } = await loggedIn('admin', 'operator');
    expect((await client.json('GET', '/api/admin/me')).body.export.formats).toEqual(['csv']);
  });

  it('without sets.view, dashboard permissions fall away', async () => {
    const r = await save('admin', ['config.edit', 'users.manage', 'field.use']);
    expect(r.body.permissions.admin).toEqual(['field.use']);
  });

  it('a member manager cannot reach a role with more rights than their own', async () => {
    const { client } = await loggedIn('admin', 'reviewer');
    const op = await createUser('operator');
    const ad = await createUser('admin');
    const peer = await createUser('reviewer');
    const reset = (id: string) => client.json('POST', `/api/admin/users/${id}/reset-password`, {});
    await save('reviewer', [...editable('reviewer'), 'users.manage'] satisfies Permission[]);
    expect((await reset(op.user.id)).status).toBe(200);
    expect((await reset(ad.user.id)).status).toBe(403);
    expect((await reset(peer.user.id)).status).toBe(403);
    expect((await client.json('PATCH', `/api/admin/users/${op.user.id}`, { role: 'admin' })).status).toBe(403);
    await save('operator', ['field.use', 'sets.view', 'drive.manage', 'storage.view']);
    expect((await reset(op.user.id)).status).toBe(403);
  });

  it('listing "all" needs both hidden and removed rights', async () => {
    const { client } = await loggedIn('admin', 'reviewer');
    await save('reviewer', ['sets.view', 'sets.viewRemoved', 'sets.restore']);
    expect(await status(client, '/api/admin/sets?visibility=removed')).toBe(200);
    expect(await status(client, '/api/admin/sets?visibility=all')).toBe(403);
  });
});
