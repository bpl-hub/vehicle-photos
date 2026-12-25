import { describe, expect, it } from 'vitest';
import { Client, loggedIn, putToDrive, rid } from './helpers';

const photo = (id: string) => ({ id, required: true, allowUpload: true, ocr: false, labels: { th: `รูป ${id}`, en: id } });
const ticks = (options: string[], extra = {}) => ({ id: 'platform', required: true, choice: { options, multi: true, ...extra }, labels: { th: 'แพลตฟอร์ม', en: 'Platform' } });

async function profile(admin: Client, steps: unknown[]) {
  const id = (await admin.json('POST', '/api/admin/workflows', { name: `P${rid().slice(0, 6)}` })).body.id as string;
  const op = await loggedIn('field', 'operator');
  await admin.json('PATCH', `/api/admin/users/${op.user.id}`, { workflowId: id });
  const pub = await admin.json('POST', '/api/admin/workflow', { workflowId: id, steps });
  return { id, field: op.client, pub };
}

/** Takes every photo of the set, without pressing Done. */
async function shoot(field: Client, query = '?choices=1') {
  const wf = (await field.json('GET', `/api/field/bootstrap${query}`)).body.workflow;
  const clientRoundId = rid();
  let roundId = '';
  const files: string[] = [];
  for (const step of wf.steps.filter((s: any) => !s.choice)) {
    const b = await field.json('POST', '/api/field/images/begin', { clientRoundId, clientImageId: rid(), workflowVersionId: wf.id, stepId: step.id, source: 'camera', acceptedAtDevice: Date.now() });
    roundId = b.body.round.id;
    files.push(b.body.image.fileName);
    await field.json('POST', `/api/field/images/${b.body.image.id}/complete`, { displayFileId: await putToDrive(field, b.body.uploads.display.url) });
  }
  const done = (choices?: unknown) => field.json('POST', `/api/field/rounds/${roundId}/finalize`, { idempotencyKey: rid(), choices });
  return { wf, roundId, files, done, clientRoundId };
}

describe('tick steps (แพลตฟอร์ม)', () => {
  it('saves the ticks with Done, shows, filters and exports them, and old sets keep deleted names', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const { id, field, pub } = await profile(admin, [ticks([' Shopee ', 'Lazada', '', 'Shopee', "It's 100%"]), photo('front'), photo('back')]);
    expect(pub.status).toBe(200);
    const s = await shoot(field);
    expect(s.wf.steps[0].choice).toEqual({ options: ['Shopee', 'Lazada', "It's 100%"], multi: true });
    // The tick step never renumbers photo files, and is not a photo.
    expect(s.files.map((f) => f.slice(0, 2))).toEqual(['01', '02']);
    expect((await field.json('POST', '/api/field/images/begin', { clientRoundId: s.clientRoundId, clientImageId: rid(), workflowVersionId: s.wf.id, stepId: 'platform', source: 'camera', acceptedAtDevice: Date.now() })).status).toBe(400);

    const none = await s.done({ platform: ['Unknown'] });
    expect(none.status).toBe(409);
    expect(none.body.error.details.missing).toEqual(['platform']);
    expect((await s.done({ platform: ["It's 100%", 'Shopee', 'Unknown'] })).status).toBe(200);

    const list = async (choice: string) => (await admin.json('GET', `/api/admin/sets?workflowId=${id}&choice=${encodeURIComponent(choice)}`)).body.rows;
    const saved = [{ step: 'platform', label: 'แพลตฟอร์ม', values: ['Shopee', "It's 100%"] }];
    expect(await list('Shopee')).toMatchObject([{ id: s.roundId, activeCount: 2, requiredCount: 2, choices: saved }]);
    expect(await list("It's 100%")).toHaveLength(1);
    expect(await list('Lazada')).toEqual([]);
    expect(await list('แพลตฟอร์ม')).toEqual([]); // the step's name is not an option

    // Delete "Shopee": new sets no longer offer it, the old set still has it.
    await admin.json('POST', '/api/admin/workflow', { workflowId: id, steps: [ticks(['TikTok'], { multi: false }), photo('front')] });
    const p = (await admin.json('GET', '/api/admin/workflows')).body.profiles.find((x: any) => x.id === id);
    expect(p.choices).toEqual([{ label: 'แพลตฟอร์ม', options: ['TikTok'] }]);
    expect(await list('Shopee')).toHaveLength(1);
    const details = (await admin.json('GET', `/api/admin/sets/${s.roundId}`)).body;
    expect(details.set.choices).toEqual(saved);
    expect(details.steps.map((x: any) => [x.id, x.index])).toEqual([['front', 0], ['back', 1]]);
    const exp = await admin.json('POST', '/api/admin/exports', { setIds: [s.roundId], format: 'csv' });
    expect(exp.body.sets[0].choices).toEqual(saved);
  });

  it('a phone with the app version from before tick steps is not blocked', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const { field } = await profile(admin, [ticks(['Shopee']), photo('front')]);
    const s = await shoot(field, '');
    expect(s.wf.steps.map((x: any) => x.id)).toEqual(['front']);
    expect((await s.done()).status).toBe(200);
  });

  it('one tick at most when multi is off; optional may be left empty', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    const { id, field } = await profile(admin, [{ ...ticks(['A', 'B'], { multi: false }), required: false }, photo('front')]);
    const a = await shoot(field);
    expect((await a.done({ platform: ['A', 'B'] })).status).toBe(200);
    const b = await shoot(field);
    expect((await b.done({})).status).toBe(200);
    const rows = (await admin.json('GET', `/api/admin/sets?workflowId=${id}`)).body.rows;
    expect(rows.find((r: any) => r.id === a.roundId).choices[0].values).toEqual(['A']);
    expect(rows.find((r: any) => r.id === b.roundId).choices).toEqual([]);
  });

  it('needs an option, and at least one required photo step', async () => {
    const { client: admin } = await loggedIn('admin', 'super_admin');
    expect((await profile(admin, [ticks(['', ' ']), photo('front')])).pub.status).toBe(400);
    expect((await profile(admin, [ticks(['A'])])).pub.status).toBe(400);
  });

  it('an admin replaces a ticked "อื่น ๆ" with the real name; other sets and reviewers cannot', async () => {
    const { client: admin, user: me } = await loggedIn('admin', 'super_admin');
    const { id, field } = await profile(admin, [ticks(['Shopee', 'อื่น ๆ'], { multi: true }), photo('front')]);
    const a = await shoot(field);
    await a.done({ platform: ['Shopee', 'อื่น ๆ'] });
    const b = await shoot(field);
    await b.done({ platform: ['Shopee'] });
    const put = (client: Client, set: string, value: string, step = 'platform') => client.json('PUT', `/api/admin/sets/${set}/choice`, { step, value });
    const ids = async (choice: string) => (await admin.json('GET', `/api/admin/sets?workflowId=${id}&choice=${encodeURIComponent(choice)}`)).body.rows.map((r: any) => r.id);

    const { client: reviewer } = await loggedIn('admin', 'reviewer');
    expect((await put(reviewer, a.roundId, 'Temu')).status).toBe(403);
    expect((await put(admin, b.roundId, 'Temu')).status).toBe(400); // "Shopee" is not editable
    expect((await put(admin, a.roundId, 'Temu', 'nope')).status).toBe(400);
    expect((await put(admin, a.roundId, 'x'.repeat(61))).status).toBe(400);
    expect((await put(admin, a.roundId, 'Shopee')).status).toBe(400); // already ticked in this set

    const r = await put(admin, a.roundId, '  Temu ');
    expect(r.body.choices[0]).toMatchObject({ values: ['Shopee', 'Temu'], edit: { was: 'อื่น ๆ', now: 'Temu', by: me.displayName } });
    expect(await ids('Temu')).toEqual([a.roundId]);
    expect(await ids('อื่น ๆ')).toEqual([]);

    // A typo can be fixed again, and an empty name puts "อื่น ๆ" back.
    expect((await put(admin, a.roundId, 'Temu TH')).body.choices[0]).toMatchObject({ values: ['Shopee', 'Temu TH'], edit: { was: 'อื่น ๆ' } });
    expect((await put(admin, a.roundId, '')).body.choices).toEqual([{ step: 'platform', label: 'แพลตฟอร์ม', values: ['Shopee', 'อื่น ๆ'] }]);
    expect(await ids('อื่น ๆ')).toEqual([a.roundId]);
    const log = JSON.stringify((await admin.json('GET', '/api/admin/audit')).body);
    expect(log.match(/set\.choice_corrected/g)).toHaveLength(3);
  });
});
