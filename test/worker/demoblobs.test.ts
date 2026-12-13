import { describe, expect, it } from 'vitest';
import { testEnv } from './helpers';
import { DemoDrive, demoGet } from '../../src/worker/drive/demo';

describe('emulated Drive without R2 (test site "webtest")', () => {
  it('keeps uploaded bytes in D1 and serves them back', async () => {
    const env = { ...testEnv, CACHE: undefined } as typeof testEnv;
    const drive = new DemoDrive(env, 'http://x');
    await drive.ensureRoot();
    const url = await drive.createUploadSession('demo-root', 'a.jpg', 'image/jpeg', null);
    const sid = url.split('/').pop()!;
    const bytes = new Uint8Array([255, 216, 1, 2, 3, 255, 217]);
    const f = await DemoDrive.receiveUpload(env, sid, bytes.buffer);
    const got = await demoGet(env, f!.id);
    expect(got?.type).toBe('image/jpeg');
    expect(new Uint8Array(await new Response(got!.body).arrayBuffer())).toEqual(bytes);
    const res = await drive.download(f!.id);
    expect((await res.arrayBuffer()).byteLength).toBe(7);
  });
});
