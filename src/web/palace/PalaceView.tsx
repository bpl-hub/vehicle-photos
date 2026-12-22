import { useEffect, useRef, useState } from 'react';
import type { PalaceBacklog, PalaceLight } from '../../shared/palace';
import { PalaceList } from './PalaceList';
import { mountPalace, type PalaceScene } from './scene';
import { startTour } from './tour';
import './palace.css';

interface Props {
  light: PalaceLight | null;
  backlog: PalaceBacklog | null;
  /** Name of the other screen: view only, goes round by itself. */
  tv?: string;
  paused?: boolean;
  onScreens?: () => void;
}

/** The 3D palace. This file (and three.js) is only loaded by the pages that show it. */
export default function PalaceView({ light, backlog, tv, paused = false, onScreens }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<PalaceScene | null>(null);
  const [flat, setFlat] = useState(false);
  const screens = useRef(onScreens);
  screens.current = onScreens;
  const withScreens = !!onScreens;

  useEffect(() => {
    if (flat) return;
    let made: PalaceScene | null = null;
    // Building takes a moment: let "กำลังสร้างวัง…" appear first.
    const t = setTimeout(() => {
      try {
        made = mountPalace(box.current!, { tv, onScreens: withScreens ? () => screens.current?.() : undefined, onLost: () => setFlat(true) });
        setScene(made);
      } catch (e) {
        console.warn('3D palace unavailable', e);
        setFlat(true);
      }
    }, 30);
    return () => {
      clearTimeout(t);
      made?.destroy();
      setScene(null);
    };
  }, [flat, tv, withScreens]);

  useEffect(() => scene?.setLight(light), [scene, light]);
  useEffect(() => scene?.setBacklog(backlog), [scene, backlog]);
  useEffect(() => {
    if (!scene || !paused) return;
    scene.pause(true);
    return () => scene.pause(false);
  }, [scene, paused]);
  useEffect(() => (scene && tv && !paused ? startTour(scene) : undefined), [scene, tv, paused]);

  if (flat)
    return (
      <div className="palace is-flat">
        {onScreens && (
          <button type="button" className="pl-flat-screens" onClick={onScreens}>
            จออื่น
          </button>
        )}
        <PalaceList light={light} backlog={backlog} readOnly={!!tv} />
      </div>
    );
  return (
    <div className="palace">
      <div className="pl-root" ref={box} />
      {!scene && <div className="pl-load">กำลังสร้างวัง…</div>}
    </div>
  );
}
