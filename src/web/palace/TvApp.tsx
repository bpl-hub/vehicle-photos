import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_REST, isResting, PALACE_CODE_LENGTH, type PalaceBacklog, type PalaceScreenView } from '../../shared/palace';
import { api, ApiError } from '../shared/api';
import { autoApplyNewVersion, checkForNewVersion } from '../shared/appversion';
import { startFeed } from './feed';
import { lazyPiece } from './lazy';
import './palace.css';

const PalaceView = lazyPiece(() => import('./PalaceView'));
const BACKLOG_EVERY_MS = 30 * 60_000;
/** A tap during the night rest shows the palace this long, then the screen rests again. */
const PEEK_MS = 30 * 60_000;

/** /palace: view-only palace for other screens (TV). Opened with a code, never with a user account. */
export function TvApp() {
  const [locked, setLocked] = useState(false);
  const [view, setView] = useState<PalaceScreenView | null>(null);
  const [fresh, setFresh] = useState(true);
  const [backlog, setBacklog] = useState<PalaceBacklog | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [peekUntil, setPeekUntil] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const rest = view?.rest ?? DEFAULT_REST;
  const resting = !!view && now >= peekUntil && isResting(rest, now);
  const restingRef = useRef(resting);
  restingRef.current = resting;
  const feed = useRef<ReturnType<typeof startFeed> | null>(null);

  useEffect(() => {
    if (locked) return;
    const f = startFeed<PalaceScreenView>({
      get: (p) => api('GET', p),
      light: '/api/palace',
      backlog: '/api/palace/backlog',
      backlogEveryMs: BACKLOG_EVERY_MS,
      active: () => document.visibilityState === 'visible' && !restingRef.current,
      onLight: (v) => {
        if (v) setView(v);
        setFresh(!!v);
        setError('');
        void checkForNewVersion('/palace/').then((newer) => newer && void autoApplyNewVersion());
      },
      onBacklog: setBacklog,
      onError: (e) => {
        if (e instanceof ApiError && e.status === 401) {
          setLocked(true);
          setView(null);
          setBacklog(null);
        } else setError((e as Error).message);
      },
    });
    feed.current = f;
    document.addEventListener('visibilitychange', f.wake);
    return () => {
      document.removeEventListener('visibilitychange', f.wake);
      f.stop();
    };
  }, [locked]);
  useEffect(() => {
    if (!resting) feed.current?.wake();
  }, [resting]);

  if (locked) return <Gate onDone={() => setLocked(false)} />;
  if (!view) return <div className="pl-full pl-load">{error ? `${error} · กำลังลองใหม่ทุก 1 นาที` : 'กำลังเปิดวัง…'}</div>;
  return (
    <div className="pl-full">
      {/* Keep the palace built under the rest cover, but do not draw it. */}
      <Suspense fallback={<div className="pl-load">กำลังเปิดวัง…</div>}>
        <PalaceView light={fresh ? view.light : null} backlog={backlog} tv={view.screen.name} paused={resting} />
      </Suspense>
      {resting && (
        <button type="button" className="pl-rest" onClick={() => setPeekUntil(Date.now() + PEEK_MS)}>
          <strong>{new Date(now + 7 * 3600_000).toISOString().slice(11, 16)}</strong>
          <span>
            พักจอ {rest.from} ถึง {rest.to} น.
          </span>
          <span>เปิดเองเมื่อถึงเวลา หรือแตะเพื่อดูตอนนี้</span>
        </button>
      )}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'ล้าง', '0', 'ลบ'];

function Gate({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const buf = useRef('');
  const press = useCallback(
    async (k: string) => {
      if (busy.current) return;
      buf.current = k === 'ล้าง' ? '' : k === 'ลบ' ? buf.current.slice(0, -1) : (buf.current + k).slice(0, PALACE_CODE_LENGTH);
      setCode(buf.current);
      setError('');
      if (buf.current.length < PALACE_CODE_LENGTH) return;
      busy.current = true;
      try {
        await api('POST', '/api/palace/login', { code: buf.current });
        onDone();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        busy.current = false;
        buf.current = '';
        setCode('');
      }
    },
    [onDone],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') void press('ลบ');
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [press]);
  return (
    <main className="pl-full pl-gate">
      <div className="pl-gate-in">
        <div className="pl-gate-l">
          <b className="pl-seal" aria-hidden>
            宫
          </b>
          <h1>วังจิ๋ว ออฟฟิศ</h1>
          <p>ใส่รหัสดูอย่างเดียว 10 หลัก</p>
          <div className="pl-dots" aria-hidden>
            {Array.from({ length: PALACE_CODE_LENGTH }, (_, i) => (
              <i key={i} className={`${i === 3 || i === 6 ? 'is-gap ' : ''}${i === code.length ? 'is-on' : ''}`}>
                {code[i] ?? ''}
              </i>
            ))}
          </div>
          <p role="status" className={error ? 'is-bad' : ''}>
            {error || 'ใส่ครั้งเดียว จอนี้จะจำไว้'}
          </p>
        </div>
        <div className="pl-pad">
          {KEYS.map((k) => (
            <button key={k} type="button" onClick={() => void press(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
