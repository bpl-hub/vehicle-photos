import { useEffect, useRef, useState } from 'react';
import type { ScanConfig, ScanSource } from '../../shared/scan';
import { Viewfinder, useCamera, vibrate } from './camera';
import { useLiveScan } from './livescan';
import { beep, unlockBeep } from './sound';
import { initialScan, onCodes, onDupAnswer, onManual, onTick, showSkip, type ScanEffect, type ScanEnv, type ScanState, type SeenEntry } from './scanflow';

/**
 * Scan screen of a parcel-label step (idea I, "สแกนโค้ดก่อนถ่าย"): live camera reads the
 * label's barcode / QR before the photo. Layout follows the approved mockup
 * (docs/ideas/i-scan-step/phone-scan-ok.png): same camera box, result bar under it, then
 * "ถ่ายรูป", "พิมพ์เลขเอง", "ข้ามสแกน ไปถ่ายรูปเลย" and the recent list.
 */

export type ScanResult = { value: string; source: ScanSource };

const FAIL_SOUNDS: Record<ScanConfig['failSound'], [number, number, OscillatorType?][]> = {
  buzz: [[170, 0.35, 'sawtooth']],
  double: [[700, 0.12], [700, 0.12]],
  descend: [[600, 0.14], [400, 0.14], [250, 0.22]],
  none: [],
};

export function ScanPanel(p: {
  cfg: ScanConfig;
  camera: ReturnType<typeof useCamera>;
  t: (k: string, vars?: Record<string, string | number>) => string;
  flashKey: number;
  shutterBusy?: boolean;
  disabled?: boolean;
  isDuplicate: (v: string) => boolean;
  recent: SeenEntry[];
  onUndo: (index: number) => void;
  /** A number was accepted and "go on automatically" fired: switch to the photo screen. */
  onAccepted: (r: ScanResult) => void;
  /** "ถ่ายรูป" pressed with an accepted number: take the photo now. */
  onTake: (r: ScanResult) => void;
  /** "ข้ามสแกน ไปถ่ายรูปเลย": photo as before, OCR reads it. */
  onSkip: () => void;
}) {
  const { cfg, t } = p;
  const [s, setS] = useState<ScanState>(() => initialScan(cfg, Date.now()));
  const sRef = useRef(s);
  sRef.current = s;
  const [typed, setTyped] = useState('');
  const [again, setAgain] = useState('');
  const [typedErr, setTypedErr] = useState('');
  const [popup, setPopup] = useState(false);
  const env = (): ScanEnv => ({ now: Date.now(), isDuplicate: p.isDuplicate, t });

  function fx(e: ScanEffect) {
    if (e === 'ok') {
      if (cfg.okSound) {
        beep([[1100, 0.1]]);
        vibrate(60);
      }
    } else if (e === 'fail' || e === 'dup') {
      beep(FAIL_SOUNDS[cfg.failSound]);
      if (cfg.failVibrate) vibrate([120, 60, 120]);
      if (e === 'fail' && cfg.failDisplay === 'popup') setPopup(true);
    }
  }
  function apply([n, e]: [ScanState, ScanEffect]) {
    sRef.current = n;
    setS(n);
    fx(e);
  }

  useLiveScan(p.camera.videoRef, p.camera.status === 'live' && s.phase === 'scanning' && !popup && !p.disabled, cfg.formats, (codes) =>
    apply(onCodes(sRef.current, cfg, codes.map((c) => c.text), env())),
  );
  useEffect(() => {
    if (s.phase !== 'scanning' || popup) return;
    const id = setInterval(() => apply(onTick(sRef.current, cfg, env())), 1000);
    return () => clearInterval(id);
  }, [s.phase, popup]); // eslint-disable-line react-hooks/exhaustive-deps

  // Go on to the photo by itself after the delay.
  const result: ScanResult | null = s.phase === 'ok' && s.value && s.source ? { value: s.value, source: s.source } : null;
  useEffect(() => {
    if (!result || !cfg.autoNext) return;
    const id = setTimeout(() => p.onAccepted(result), cfg.delayMs);
    return () => clearTimeout(id);
  }, [result?.value, result?.source]); // eslint-disable-line react-hooks/exhaustive-deps

  const mood = s.phase === 'ok' ? 'ok' : s.msg?.kind === 'bad' || s.phase === 'dup' ? 'fail' : 'idle';
  const vfMsg =
    s.phase === 'ok' ? (cfg.autoNext ? t('scan_go_photo_in', { ms: cfg.delayMs }) : t('scan_ok')) : mood === 'fail' ? t('scan_failed') : t('scan_aim');
  const overlay = (
    <div className={`sc-ov sc-fs-${cfg.frame} sc-ls-${cfg.line} ${cfg.frameColor ? 'sc-fc' : ''} sc-${mood}`} aria-hidden>
      <div className="sc-frame">
        <i />
      </div>
      {cfg.mascot && <div className={`sc-mascot sc-m-${mood}`}>{mascot(cfg.mascot, mood)}</div>}
      <div className="sc-vfmsg">{vfMsg}</div>
    </div>
  );

  function submitTyped() {
    const [n, e, err] = onManual(sRef.current, cfg, typed, again, env());
    setTypedErr(err ?? '');
    if (err) {
      fx('fail');
      return;
    }
    apply([n, e]);
    setTyped('');
    setAgain('');
  }

  const manualVisible = cfg.manual !== 'off' && s.manualOpen && s.phase === 'scanning';
  return (
    <div className="sc-panel" onPointerDown={unlockBeep}>
      <Viewfinder camera={p.camera} guide={null} t={t} flashKey={p.flashKey} overlay={overlay} hideTools={!cfg.torchZoom} />
      {s.msg && (
        <div className={`sc-say sc-say-${s.msg.kind}`} role="status" aria-live="polite">
          <span className={s.msg.kind === 'ok' ? 'mono' : ''}>{s.msg.main}</span>
          {s.msg.sub && <small>{s.msg.sub}</small>}
        </div>
      )}
      {s.phase === 'dup' && (
        <div className="sc-row">
          {cfg.dupAction === 'warn' && (
            <button type="button" className="btn" onClick={() => setS(onDupAnswer(s, cfg, true, env()))}>
              {t('scan_go_on')}
            </button>
          )}
          <button type="button" className="btn" onClick={() => setS(onDupAnswer(s, cfg, false, env()))}>
            ↺ {t('scan_rescan')}
          </button>
        </div>
      )}
      {manualVisible && (
        <form
          className="sc-manual"
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
        >
          <label className="small">{t('scan_type_label')}</label>
          <input
            className="input mono"
            value={typed}
            autoFocus={cfg.manual !== 'always'}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="TH01234AB5CD4F"
            onChange={(e) => {
              const v = cfg.upper ? e.target.value.toUpperCase() : e.target.value;
              setTyped(v);
              setTypedErr('');
            }}
          />
          {cfg.manualTwice && (
            <input className="input mono" value={again} autoComplete="off" placeholder={t('scan_type_again')} onChange={(e) => setAgain(cfg.upper ? e.target.value.toUpperCase() : e.target.value)} />
          )}
          {typedErr && <div className="sc-err small">{typedErr}</div>}
          <button className="btn">{t('scan_confirm_typed')}</button>
        </form>
      )}
      <button type="button" className="btn btn-primary fa-take" disabled={!result || p.shutterBusy || p.disabled} onClick={() => result && p.onTake(result)}>
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
        {t('scan_take')}
      </button>
      {cfg.manual === 'button' && s.phase === 'scanning' && !s.manualOpen && (
        <button type="button" className="btn btn-block" onClick={() => setS({ ...s, manualOpen: true })}>
          ⌨ {t('scan_type')}
        </button>
      )}
      {showSkip(s, cfg) && s.phase !== 'ok' && (
        <button type="button" className="btn btn-block" onClick={p.onSkip} disabled={p.disabled}>
          {t('scan_skip')}
        </button>
      )}
      {cfg.counter && p.recent.length > 0 && (
        <div className="sc-recent">
          <div className="sc-recent-h">
            <b>{t('scan_recent', { n: p.recent.length })}</b>
            <span className="muted small">{t('scan_recent_round')}</span>
          </div>
          {p.recent.slice(0, 3).map((x, i) => (
            <div key={`${x.v}-${x.at}`} className="sc-recent-i">
              <span className="mono">
                {x.v} <span className="sc-tag">{x.src === 'manual' ? t('scan_src_manual') : t('scan_src_scan')}</span>
              </span>
              <button type="button" className="btn btn-sm" onClick={() => p.onUndo(i)}>
                {t('scan_undo')}
              </button>
            </div>
          ))}
        </div>
      )}
      {popup && s.msg && (
        <div className="sc-modal" role="alertdialog" aria-modal="true">
          <div className="sc-modal-box">
            <b>{t('scan_failed')}</b>
            <p>{s.msg.main}</p>
            {s.msg.sub && <p className="small muted">{s.msg.sub}</p>}
            <button type="button" className="btn btn-primary btn-block" autoFocus onClick={() => setPopup(false)}>
              {t('ok')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Mascot faces (decoration only): an own SVG fox and emoji ones. */
function mascot(kind: ScanConfig['mascot'], mood: 'idle' | 'ok' | 'fail') {
  if (kind === 'fox') return <Fox mood={mood} />;
  const E: Record<string, Record<string, string>> = {
    cat: { idle: '🐱', ok: '😺', fail: '😾' },
    robot: { idle: '🤖', ok: '🤖', fail: '🤖' },
    box: { idle: '📦', ok: '📦', fail: '📦' },
    elephant: { idle: '🐘', ok: '🐘', fail: '🐘' },
  };
  return <span className="sc-emoji">{E[kind]?.[mood] ?? ''}</span>;
}

export function Fox({ mood }: { mood: 'idle' | 'ok' | 'fail' }) {
  const D = '#2a1c14';
  return (
    <svg viewBox="0 0 64 64" width="46" height="46" xmlns="http://www.w3.org/2000/svg">
      <path d="M8 4 L27 20 L10 33Z" fill="#d9631c" />
      <path d="M56 4 L37 20 L54 33Z" fill="#d9631c" />
      <path d="M10 28 Q32 8 54 28 Q60 50 32 59 Q4 50 10 28Z" fill="#f0883a" />
      <path d="M11 40 Q32 35 53 40 Q47 58 32 59 Q17 58 11 40Z" fill="#fff" />
      {mood === 'ok' && (
        <>
          <circle cx="17" cy="42" r="3.5" fill="#ff9aa8" opacity=".8" />
          <circle cx="47" cy="42" r="3.5" fill="#ff9aa8" opacity=".8" />
          <path d="M17 34 Q22 27 27 34" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M37 34 Q42 27 47 34" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M25 47 Q32 59 39 47Z" fill="#c0392b" stroke={D} strokeWidth="1.5" strokeLinejoin="round" />
        </>
      )}
      {mood === 'fail' && (
        <>
          <path d="M50 10 l4 5 l-5 1 l4 5" stroke="#e03a2a" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="22" cy="34" r="2.8" fill={D} />
          <circle cx="42" cy="34" r="2.8" fill={D} />
          <path d="M15 24 L28 31" stroke={D} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M49 24 L36 31" stroke={D} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M25 53 Q32 45 39 53" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      )}
      {mood === 'idle' && (
        <>
          <circle cx="22" cy="33" r="3.4" fill={D} />
          <circle cx="42" cy="33" r="3.4" fill={D} />
          <circle cx="23.2" cy="31.8" r="1.1" fill="#fff" />
          <circle cx="43.2" cy="31.8" r="1.1" fill="#fff" />
          <path d="M28 49 Q32 52 36 49" stroke={D} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      )}
      <ellipse cx="32" cy="43" rx="3.2" ry="2.4" fill={D} />
    </svg>
  );
}
