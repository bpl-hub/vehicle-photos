import { describe, expect, it } from 'vitest';
import { CaptureEngine, type EngineStore, type StoredImage, type StoredRound } from '../../src/web/field/engine';
import type { WorkflowVersion } from '../../src/shared/types';
import { isOtherOption, toggleValue } from '../../src/shared/choices';
import { buildCsv, type ExportSet } from '../../src/web/admin/exports';

const wf = (required = true, id = 1): WorkflowVersion => ({
  id,
  createdAt: 0,
  steps: [
    { id: 'platform', required, allowUpload: false, ocr: false, choice: { options: ['Shopee', 'Lazada'], multi: true }, labels: { en: 'Platform' } },
    { id: 'front', required: true, allowUpload: true, ocr: false, labels: { en: 'Front' } },
  ],
});

function setup(flow = wf(), store = new Mem()) {
  const sent: unknown[] = [];
  const engine = new CaptureEngine(
    {
      store,
      transport: {
        begin: async () => ({ round: { id: 'r', publicId: 'PF-1', startedAt: 0 }, image: { id: 'i', version: 1, fileName: 'x', status: 'pending', active: true }, serverReceivedAt: 1, uploads: { display: { url: 'u', name: 'x' } }, stepLabel: 'x' }),
        uploadToDrive: async () => 'file',
        putCache: async () => undefined,
        complete: async () => ({ imageId: 'i', active: true, status: 'uploaded', uploadedAt: 1 }),
        finalize: async (_id, _key, choices) => {
          sent.push(choices);
          return { ok: true, publicId: 'PF-1', alreadyFinalized: false };
        },
      },
      imaging: { prepare: async (b) => ({ original: b, width: 1, height: 1 }), render: async (b) => ({ display: b, thumb: b }) },
      isOnline: () => true,
      createObjectURL: () => 'blob:x',
      revokeObjectURL: () => undefined,
      stepLabel: () => 'x',
    },
    flow,
  );
  return { engine, sent, store };
}
class Mem implements EngineStore {
  round: StoredRound | null = null;
  images = new Map<string, StoredImage>();
  async loadRound() { return this.round && structuredClone(this.round); }
  async saveRound(r: StoredRound) { this.round = structuredClone(r); }
  async clearRound() { this.round = null; }
  async putImage(i: StoredImage) { this.images.set(i.localId, i); }
  async getImage(id: string) { return this.images.get(id) ?? null; }
  async deleteImage(id: string) { this.images.delete(id); }
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
const shot = () => new Blob(['x']);

describe('tick step in the field app', () => {
  it('ticks before the first photo belong to the set, survive a reload and are sent with Done', async () => {
    const { engine, store } = setup();
    await engine.choose('platform', ['Lazada', 'nope']);
    expect(engine.getState()).toMatchObject({ stepIndex: 0, clientRoundId: null, slots: { platform: { status: 'uploaded', values: ['Lazada'] } } });
    // The refresh that follows the previous set's Done must not clear the ticks.
    engine.setLatestWorkflow(wf());
    await engine.next('platform');
    expect(engine.getState().stepIndex).toBe(1);
    await engine.accept('front', shot(), 'camera');
    await settle();
    engine.dispose();

    const again = setup(wf(), store);
    await again.engine.init();
    expect(again.engine.getState().slots.platform.values).toEqual(['Lazada']);
    expect(again.engine.canFinish()).toBe(true);
    await again.engine.finalize();
    expect(again.sent).toEqual([{ platform: ['Lazada'] }]);
    expect(again.engine.getState().slots.platform.status).toBe('empty'); // next vehicle starts unticked
    again.engine.dispose();
  });

  it('a required tick step blocks Done and is asked for after the photos; an optional one is not', async () => {
    const { engine, sent } = setup();
    await engine.next('platform');
    expect(engine.getState().stepIndex).toBe(0); // required: cannot be passed empty
    engine.goTo(1);
    expect(engine.getState().stepIndex).toBe(0); // nor jumped over from the step bar
    engine.goTo(2);
    expect(engine.getState().stepIndex).toBe(0);
    await engine.choose('platform', ['Shopee']);
    engine.goTo(1);
    expect(engine.getState().stepIndex).toBe(1);
    await engine.accept('front', shot(), 'camera');
    await settle();
    expect(engine.canFinish()).toBe(true);
    engine.goTo(0);
    await engine.choose('platform', []);
    engine.goTo(2);
    expect(engine.getState().stepIndex).toBe(0);
    expect(engine.doneBlocker()).toBe('missing');
    await engine.choose('platform', ['Shopee']);
    await engine.choose('platform', []);
    expect(engine.canFinish()).toBe(false);
    engine.dispose();

    const opt = setup(wf(false));
    await opt.engine.next('platform');
    expect(opt.engine.getState().stepIndex).toBe(1);
    await opt.engine.accept('front', shot(), 'camera');
    await settle();
    await opt.engine.finalize();
    expect(opt.sent).toEqual([{ platform: [] }]);
    opt.engine.dispose();
    expect(sent).toEqual([]);
  });

  it('a new workflow version drops ticks of the old one', async () => {
    const { engine } = setup();
    await engine.choose('platform', ['Shopee']);
    engine.setLatestWorkflow(wf(true, 2));
    expect(engine.getState().slots.platform).toEqual({ status: 'empty' });
    engine.dispose();
  });

  it('single choice replaces the tick; several keep the configured order', () => {
    const options = ['A', 'B'];
    expect(toggleValue({ options, multi: false }, ['A'], 'B')).toEqual(['B']);
    expect(toggleValue({ options, multi: true }, ['B'], 'A')).toEqual(['A', 'B']);
    expect(toggleValue({ options, multi: true }, ['A'], 'A')).toEqual([]);
  });
});

it('CSV gets a column only when some set has ticks', () => {
  const set = (choices?: ExportSet['choices']): ExportSet => ({ id: 'a', publicId: 'PF-1', startedAt: 0, plateDisplay: '-', operator: { name: 'Op' }, activeCount: 1, requiredCount: 1, status: 'finalized', driveUrl: null, steps: [], choices });
  expect(buildCsv([set([])], {})).not.toContain('แพลตฟอร์ม');
  const [head, a, b] = buildCsv([set([{ step: 'p', label: 'แพลตฟอร์ม', values: ['Shopee', 'Lazada'] }]), set()], {}).split('\r\n');
  expect(head).toContain('ผู้ถ่าย,แพลตฟอร์ม,การตรวจสอบ');
  expect(a).toContain('Op,"Shopee, Lazada",');
  expect(b).toContain('Op,,');
});

it('finds the catch-all option however it is written', () => {
  for (const x of ['อื่น ๆ', 'อื่นๆ', ' อื่นๆ (ระบุ)', 'แพลตฟอร์มอื่น', 'Other', 'others']) expect(isOtherOption(x)).toBe(true);
  for (const x of ['Shopee', 'TikTok Shop', 'Otherworld', 'Another']) expect(isOtherOption(x)).toBe(false);
});
