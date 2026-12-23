import type { PalaceBacklog, PalaceLight } from '../../../shared/palace';

export interface PalaceScene {
  setLight(v: PalaceLight | null): void;
  setBacklog(v: PalaceBacklog | null): void;
  /** Whole palace, turning by itself (unless reduced motion). */
  wide(): void;
  open(key: string): void;
  /** Starts the next sight (gate, bridges, garden, a god riding by…); how long it takes in ms. */
  scenic(): number;
  /** Looks into a room, a different one each time. */
  visit(): void;
  /** Rooms that need a look, most urgent first. */
  hot(): string[];
  /** Stop / go on drawing. */
  pause(on: boolean): void;
  /** Stop drawing and give the memory back. */
  destroy(): void;
  /** For tests and checks only. */
  readonly debug: any;
}
export interface PalaceSceneOptions {
  /** Name of the screen = view-only mode for other screens. */
  tv?: string;
  /** Shows the "จออื่น" button. */
  onScreens?: () => void;
  /** The graphics card dropped the picture. */
  onLost?: () => void;
}
/** Throws when this device cannot run WebGL. */
export function mountPalace(root: HTMLElement, opts?: PalaceSceneOptions): PalaceScene;
