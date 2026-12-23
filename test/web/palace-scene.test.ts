import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PalaceLight } from '../../src/shared/palace';
import type { PalaceScene } from '../../src/web/palace/scene';

/** Accepts every call and property: stands in for the 2D canvas and the graphics card, which jsdom does not have. */
const anything: any = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : anything),
  set: () => true,
  apply: () => anything,
});
vi.mock('three', async (load) => {
  const THREE = await load<any>();
  class WebGLRenderer {
    shadowMap = {};
    setPixelRatio() {}
    setSize() {}
    render() {}
    setRenderTarget() {}
    setClearColor() {}
    clear() {}
    readRenderTargetPixels() {}
    dispose() {}
    forceContextLoss() {}
  }
  class PMREMGenerator {
    fromScene() {
      return { texture: new THREE.Texture() };
    }
    dispose() {}
  }
  return { ...THREE, WebGLRenderer, PMREMGenerator };
});

const light = {
  at: Date.now(), date: '2026-12-22', total: 41, complete: 40, missing: 1, ocrWaiting: 3, ocrOnline: 1, ocrComputers: 1, lastSetAt: null, online: 2, exports: 0,
  drive: { pct: 40, level: 0 }, d1: { connected: false, read: null, write: null }, alerts: [], weather: null,
} as PalaceLight;

let scene: PalaceScene;
const root = document.createElement('div');
beforeAll(async () => {
  HTMLCanvasElement.prototype.getContext = (() => anything) as never;
  HTMLCanvasElement.prototype.toDataURL = () => 'data:,';
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('ImageData', class {});
  Element.prototype.scrollTo = () => undefined;
  document.body.appendChild(root);
  const { mountPalace } = await import('../../src/web/palace/scene');
  scene = mountPalace(root);
}, 60_000);
afterAll(() => {
  scene?.destroy();
  expect(root.childElementCount).toBe(0);
  vi.unstubAllGlobals();
});

describe('palace scene', () => {
  it('works before any numbers arrive and after they are lost', () => {
    expect(root.querySelectorAll('.pl-wk')).toHaveLength(12);
    expect(root.querySelector('.pl-wk b')!.textContent).toBe('—');
    scene.setLight(light);
    scene.debug.scene.skip(2);
    expect(root.querySelector('.pl-wk b')!.textContent).toBe('41');
    scene.setLight(null);
    scene.debug.scene.skip(2);
    expect(root.querySelector('.pl-wk b')!.textContent).toBe('—');
  });

  it('every god can reach every room', () => {
    const s = scene.debug.scene;
    s.rooms.forEach((r: any, i: number) => {
      const g = i % s.gods.length;
      s.goRoom(g, i);
      for (let n = 0; n < 60 && !(s.gods[g].room === r.hall && !s.gods[g].path); n++) s.skip(2);
      expect(s.gods[g].room?.info.id, r.id).toBe(r.id);
    });
    // and one god through all of them
    s.rooms.forEach((r: any, i: number) => {
      s.goRoom(1, i);
      for (let n = 0; n < 60 && !(s.gods[1].room === r.hall && !s.gods[1].path); n++) s.skip(2);
      expect(s.gods[1].room?.info.id, r.id).toBe(r.id);
    });
  }, 60_000);

  it('credits the weather service only when weather is shown', () => {
    const credit = root.querySelector<HTMLElement>('#pl-n-c')!;
    scene.setLight(light);
    expect(credit.hidden).toBe(true);
    expect(root.querySelector('#pl-n-w')!.textContent).toBe('');
    scene.setLight({ ...light, weather: { kind: 'rain', temp: 27 } });
    expect(credit.hidden).toBe(false);
    expect(credit.textContent).toContain('MET Norway');
    expect(root.querySelector('#pl-n-w')!.textContent).toBe('ฝนตก 27°');
  });

  it('no buttons for other screens unless allowed', () => {
    expect(root.querySelector('#pl-screens')).toBeNull();
  });
});
