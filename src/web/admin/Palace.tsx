import { useEffect, useState } from 'react';
import type { PalaceBacklog, PalaceLight } from '../../shared/palace';
import { isIdle, onWake } from '../shared/activity';
import { api } from '../shared/api';
import { startFeed } from '../palace/feed';
import PalaceView from '../palace/PalaceView';
import { useMe } from './context';
import { PalaceScreens } from './PalaceScreens';

/** "วังจิ๋ว ออฟฟิศ": today's work as a small 3D palace. Asks nothing while the tab is hidden or nobody touched it for 10 minutes. */
export default function Palace() {
  const me = useMe();
  const [light, setLight] = useState<PalaceLight | null>(null);
  const [backlog, setBacklog] = useState<PalaceBacklog | null>(null);
  const [dialog, setDialog] = useState(false);
  useEffect(() => {
    const feed = startFeed<PalaceLight>({
      get: (p) => api('GET', p),
      light: '/api/admin/palace',
      backlog: '/api/admin/palace/backlog',
      backlogEveryMs: 10 * 60_000,
      active: () => document.visibilityState === 'visible' && !isIdle(),
      onLight: setLight,
      onBacklog: setBacklog,
    });
    const offWake = onWake(feed.wake);
    document.addEventListener('visibilitychange', feed.wake);
    return () => {
      offWake();
      document.removeEventListener('visibilitychange', feed.wake);
      feed.stop();
    };
  }, []);
  return (
    <>
      <PalaceView light={light} backlog={backlog} onScreens={me.can('palace.screens') ? () => setDialog(true) : undefined} />
      {dialog && <PalaceScreens onClose={() => setDialog(false)} />}
    </>
  );
}
