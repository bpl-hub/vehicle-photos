import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from '../shared/api';
import { makeTranslator, stepLabel } from '../../shared/i18n';
import type { FieldBootstrap } from '../../shared/types';
import { stepGuide } from '../../shared/types';
import { CaptureEngine } from './engine';
import { CaptureView } from './CaptureView';
import { Scene } from '../shared/Wuhou';
import { IdbStore, requestPersistentStorage } from './storage';
import { httpTransport } from './transport';
import { createImaging, readExifTime } from './imaging';
import { useCamera, useWakeLock, Viewfinder, vibrate } from './camera';
import { usePresence } from '../shared/presence';
import { VERSION_CHECK_MIN_GAP_MS, applyNewVersion, autoApplyNewVersion, checkForNewVersion, onNewVersion, versionLabel } from '../shared/appversion';
import { decodeParcelCodes, decodeSlipBarcode, warmUpParcelReader } from './barcode';
import { cleanTypedParcelNo, shouldAskParcel } from './parcelcheck';
import { ScanPanel, type ScanResult } from './ScanPanel';
import { loadSeen, saveSeen, type SeenEntry } from './scanflow';
import { effectiveScan, sanitizeScan, scanOn } from '../../shared/scan';
import { bangkokDate } from '../../shared/time';
import { playDoneSound, unlockSound } from './sound';
import { loadSetTimings, saveSetTiming, summarizeTimings } from './timings';

type Boot = FieldBootstrap & { mustChangePassword: boolean };

/** Idea K: the capture profile an admin picked on this phone only (the account's profile is untouched). */
export const PROFILE_OVERRIDE_KEY = 'vp_profile_override';
function readOverride(): string | null {
  try {
    return localStorage.getItem(PROFILE_OVERRIDE_KEY);
  } catch {
    return null;
  }
}
function writeOverride(id: string | null) {
  try {
    if (id) localStorage.setItem(PROFILE_OVERRIDE_KEY, id);
    else localStorage.removeItem(PROFILE_OVERRIDE_KEY);
  } catch {
    /* private mode: the switch lasts until the app is reopened */
  }
}

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
  );
}

export function App() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [state, setState] = useState<'loading' | 'login' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const override = readOverride();
      const b = await api<Boot>('GET', `/api/field/bootstrap?choices=1${override ? `&workflow=${encodeURIComponent(override)}` : ''}`);
      // The server ignores a switch it does not allow (not an admin, profile archived): forget it.
      if (override && (!b.profiles || b.workflow.workflowId !== override)) writeOverride(null);
      setBoot(b);
      setState('ready');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setState('login');
      else {
        setError((e as Error).message);
        setState('error');
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === 'loading') return <div className="fa-auth"><span className="spinner" aria-label="Loading" /></div>;
  if (state === 'login') return <Login onDone={load} />;
  if (state === 'error' || !boot)
    return (
      <div className="fa-auth">
        <div className="card">
          <p className="banner banner-bad">{error || 'Could not load the app.'}</p>
          <button className="btn btn-primary" onClick={() => void load()}>Retry</button>
        </div>
      </div>
    );
  if (boot.mustChangePassword) return <ChangePassword boot={boot} onDone={load} />;
  return <Capture boot={boot} reload={load} onSignedOut={() => setState('login')} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const t = makeTranslator({}, navigator.language.startsWith('en') ? 'en' : 'th', 'en');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="fa-auth">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await api('POST', '/api/field/login', { username, password });
            onDone();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Scene className="fa-auth-scene" />
        <h1>{t('app_name')}</h1>
        <p className="muted">{t('login_title')}</p>
        <label className="field">
          <span>{t('username')}</span>
          <input className="input" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('password')}</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="banner banner-bad" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? <span className="spinner" /> : t('sign_in')}</button>
      </form>
    </div>
  );
}

function ChangePassword({ boot, onDone }: { boot: Boot; onDone: () => void }) {
  const lang = boot.user.language || boot.settings.defaultLanguage;
  const t = makeTranslator(boot.translations, lang, boot.settings.fallbackLanguage);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="fa-auth">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api('POST', '/api/field/me/password', { currentPassword: current, newPassword: next });
            onDone();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h1>{t('change_password_title')}</h1>
        <label className="field">
          <span>{t('password')}</span>
          <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('new_password')}</span>
          <input className="input" type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
        </label>
        {error && <p className="banner banner-bad" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg">{t('save')}</button>
      </form>
    </div>
  );
}

function Capture({ boot, reload, onSignedOut }: { boot: Boot; reload: () => Promise<void>; onSignedOut: () => void }) {
  const [lang, setLang] = useState(boot.user.language || boot.settings.defaultLanguage);
  const t = useMemo(() => makeTranslator(boot.translations, lang, boot.settings.fallbackLanguage), [boot.translations, lang, boot.settings.fallbackLanguage]);
  const online = useOnline();
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState('');
  // Latest sound setting / texts for the engine's "Done" result (the engine lives across reloads).
  const doneSound = boot.settings.doneSound ?? 'voice';
  const soundRef = useRef({ doneSound, t, lang, setNotice });
  soundRef.current = { doneSound, t, lang, setNotice };

  const engine = useMemo(
    () =>
      new CaptureEngine(
        {
          transport: httpTransport,
          store: new IdbStore(boot.user.id),
          imaging: createImaging({
            displayEdge: boot.settings.imageDisplayEdge ?? 1280,
            originalEdge: boot.settings.imageOriginalEdge ?? 2560,
            keepOriginals: boot.settings.keepOriginals ?? false,
          }),
          cacheEnabled: boot.cacheEnabled !== false,
          needOriginal: (st) => !!boot.settings.keepOriginals || (!!st.ocr && !!boot.settings.ocrHighRes),
          stepLabel: (s) => stepLabel(s.labels, boot.settings.defaultLanguage, boot.settings.fallbackLanguage),
          onSetTiming: (timing) => saveSetTiming(timing),
          onFinalizeResult: (ok) => {
            const r = soundRef.current;
            playDoneSound(ok ? 'ok' : 'fail', r.doneSound, r.t(ok ? 'say_saved' : 'say_failed'), r.lang);
          },
          onParcelDuplicate: (no, id) => soundRef.current.setNotice(soundRef.current.t('scan_server_dup', { no, id })),
        },
        boot.workflow,
      ),
    // One engine per signed-in operator.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boot.user.id],
  );
  const s = useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.getState(),
  );

  useEffect(() => {
    void engine.init();
    void requestPersistentStorage();
    return () => engine.dispose();
  }, [engine]);

  // New workflow config applies to the next round only.
  useEffect(() => engine.setLatestWorkflow(boot.workflow), [engine, boot.workflow]);

  useEffect(() => {
    if (online) engine.resume();
  }, [online, engine]);

  // After a successful DONE, pick up any configuration changes for the next round.
  useEffect(() => {
    if (s.flash === 'set_saved') void reload();
  }, [s.flash, reload]);

  // ---- "อัปเดต": new app version / fresh settings without closing and reopening the app ----
  // Reloading the page is safe for photos (the set and its upload queue live in IndexedDB), but
  // only when nothing is in flight, so it never interrupts an upload or the Done step.
  const photosInFlight = Object.values(s.slots).some((x) => ['queued', 'uploading', 'failed'].includes(x.status)) || s.finalize.status === 'pending';
  const [newVersion, setNewVersion] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateNote, setUpdateNote] = useState('');
  /** No set in progress and nothing still sending: reloading now loses nothing. */
  const idleRef = useRef(false);
  idleRef.current = !s.clientRoundId && !Object.values(s.slots).some((x) => x.values?.length) && !photosInFlight && !locked;
  // When to take a new version by itself (home-screen apps on iPhone are rarely restarted, they
  // just come back from the background, so "reopen the app" alone never updated them):
  //  - when the app starts (it may have started from the offline copy because the network was slow),
  //  - when the user comes back to the app,
  //  - right after a set is saved, once the "saved" screen has closed.
  // Only when idle; otherwise the banner + ☰ dot stay and it updates after the set is saved.
  useEffect(() => {
    const off = onNewVersion(setNewVersion);
    const check = (force: boolean) =>
      void checkForNewVersion('/', { force }).then((newer) => {
        if (newer && idleRef.current) void autoApplyNewVersion();
      });
    check(true);
    const onVis = () => {
      if (document.visibilityState === 'visible') check(false);
    };
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) check(false);
    };
    // A phone left open on the app all day: look now and then (static page, no Worker request).
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void checkForNewVersion('/');
    }, VERSION_CHECK_MIN_GAP_MS);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('focus', onVis);
    window.addEventListener('online', onVis);
    return () => {
      off();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('focus', onVis);
      window.removeEventListener('online', onVis);
    };
  }, []);
  // After a set is saved: a quiet look for a new version (static page, at most once per 10 min).
  const justSavedRef = useRef(false);
  if (s.clientRoundId) justSavedRef.current = false; // a new set started: wait for its Done
  useEffect(() => {
    if (s.flash === 'set_saved') {
      justSavedRef.current = true;
      void checkForNewVersion('/');
    }
  }, [s.flash]);
  // ...and when the "saved" screen has closed and a new version is waiting: take it now, before
  // the next vehicle's first photo.
  const idleNow = idleRef.current;
  useEffect(() => {
    if (!newVersion || !idleNow || s.flash || !justSavedRef.current) return;
    justSavedRef.current = false;
    void autoApplyNewVersion();
  }, [newVersion, idleNow, s.flash]);

  async function updateApp() {
    setUpdating(true);
    setUpdateNote('');
    try {
      engine.resume(); // send anything still waiting
      const newer = await checkForNewVersion('/', { force: true });
      if (newer) {
        if (!photosInFlight) return void (await applyNewVersion());
        setUpdateNote(t('app_update_wait'));
      } else {
        await reload(); // settings, steps and texts from the dashboard (one request)
        setUpdateNote(t('app_updated'));
      }
    } finally {
      setUpdating(false);
    }
  }

  // Warn before closing the page while photos are still only on this device.
  useEffect(() => {
    const busy = Object.values(s.slots).some((x) => ['queued', 'uploading', 'failed'].includes(x.status));
    const handler = (e: BeforeUnloadEvent) => {
      if (busy) e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [s.slots]);

  // Optional PIN app-lock after inactivity (uploads continue underneath).
  useEffect(() => {
    if (!boot.settings.pinLockEnabled || !boot.user.hasPin) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setLocked(true), boot.settings.pinLockMinutes * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'visibilitychange'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [boot.settings.pinLockEnabled, boot.settings.pinLockMinutes, boot.user.hasPin]);

  const step = s.workflow.steps[s.stepIndex];
  const onCaptureStep = !!step && !step.choice && s.finalize.status !== 'pending';
  // In-app camera unless this phone was switched to the phone's own camera app.
  const [cameraMode, setCameraMode] = useState<'app' | 'native'>(() => {
    try {
      return localStorage.getItem('vp_camera_mode') === 'native' ? 'native' : 'app';
    } catch {
      return 'app';
    }
  });
  // Sharper frames when this set has photos read by OCR (slip / plate); other photos are still downsized for upload.
  const wantsSharp = !!boot.settings.ocrHighRes && s.workflow.steps.some((x) => x.ocr);
  const camera = useCamera(cameraMode === 'app' && onCaptureStep && !locked, Math.max(boot.settings.cameraMaxEdge ?? 1920, wantsSharp ? 2560 : 0));
  // Each step starts unzoomed (a zoomed slip close-up should not carry over to the next photo).
  const { setZoom } = camera;
  const minZoom = camera.zoom.min;
  useEffect(() => {
    void setZoom(minZoom);
  }, [step?.id, setZoom, minZoom]);
  // Parcel-label workflows: fetch the barcode/QR reader early so the first photo is not delayed.
  const hasParcelStep = s.workflow.steps.some((x) => x.ocr && x.ocrKind === 'parcel');
  useEffect(() => {
    if (hasParcelStep) warmUpParcelReader();
  }, [hasParcelStep]);
  const [shutterBusy, setShutterBusy] = useState(false);
  /** After an in-app shot: show it big with "Retake" / "Next". The upload already runs in the background. */
  const [justShot, setJustShot] = useState<{ stepId: string; index: number } | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  /** Parcel label whose QR / barcode could not be read: the operator chooses what to do. */
  type AcceptMeta = Parameters<CaptureEngine['accept']>[3] & {};
  const [parcelAsk, setParcelAsk] = useState<{ stepId: string; index: number; blob: Blob; source: 'camera' | 'upload'; meta: AcceptMeta; url: string; review: boolean } | null>(null);
  // Idea I: parcel-label steps with "สแกนโค้ดก่อนถ่าย" show the scan screen first.
  const scanCfg = useMemo(() => (step && scanOn(step) ? effectiveScan(sanitizeScan(step.scan), boot.scanPresets) : null), [step, boot.scanPresets]);
  /** The scan screen's answer for the step on screen: a number, or 'skip' (photo + OCR as before). */
  const [scanDone, setScanDone] = useState<{ stepId: string; result: ScanResult | 'skip' } | null>(null);
  useEffect(() => setScanDone(null), [step?.id, s.clientRoundId]);
  const scanning = !!scanCfg && !!step && scanDone?.stepId !== step.id && !locked;
  const scanned = scanCfg && step && scanDone?.stepId === step.id && scanDone.result !== 'skip' ? scanDone.result : null;
  // Numbers scanned on this phone today (duplicates + "recent" list); never leaves the phone.
  const today = bangkokDate(Date.now());
  const [seen, setSeen] = useState<SeenEntry[]>(() => loadSeen(today));
  /** This set's own number per step, so rescanning the same label is not a "duplicate". */
  const ownScans = useRef(new Map<string, string>());
  useEffect(() => {
    if (!s.clientRoundId) ownScans.current.clear();
  }, [s.clientRoundId]);
  function rememberScan(stepId: string, r: ScanResult) {
    ownScans.current.set(stepId, r.value);
    setSeen((list) => {
      const next = [{ v: r.value, src: r.source, at: Date.now() }, ...list.filter((x) => x.v !== r.value)];
      saveSeen(today, next);
      return next;
    });
  }
  /** Steps already warned in this set: after one retake the photo is accepted without asking again. */
  const warnedSteps = useRef(new Set<string>());
  useEffect(() => {
    if (!s.clientRoundId) warnedSteps.current.clear();
  }, [s.clientRoundId]);

  /** Accept a photo, but first ask about a parcel label that could not be read (once per step). */
  async function acceptPhoto(blob: Blob, source: 'camera' | 'upload', meta: AcceptMeta, review: boolean) {
    if (!step) return;
    const index = s.stepIndex;
    if (meta.scanned) rememberScan(step.id, meta.scanned);
    else if (shouldAskParcel(step, meta.parcelCodes ?? null, warnedSteps.current)) {
      warnedSteps.current.add(step.id);
      vibrate([60, 80, 60]);
      setParcelAsk({ stepId: step.id, index, blob, source, meta, url: URL.createObjectURL(blob), review });
      return;
    }
    await engine.accept(step.id, blob, source, meta);
    if (review) setJustShot({ stepId: step.id, index });
  }

  async function answerParcelAsk(choice: 'retake' | 'use' | { typed: string }) {
    const ask = parcelAsk;
    if (!ask) return;
    URL.revokeObjectURL(ask.url);
    setParcelAsk(null);
    if (choice === 'retake') return; // the step stays on screen; the next unreadable shot is accepted
    try {
      await engine.accept(ask.stepId, ask.blob, ask.source, typeof choice === 'object' ? { ...ask.meta, manualParcelNo: choice.typed } : ask.meta);
    } catch (err) {
      setNotice((err as Error).message === 'upload_not_allowed' ? t('upload_not_allowed') : t('error_generic'));
    }
  }
  useWakeLock(!!s.clientRoundId || camera.status === 'live');
  usePresence('/api/field/ping');
  useEffect(() => {
    if (s.flash === 'set_saved') vibrate([40, 60, 40]);
  }, [s.flash]);

  async function takePhoto(scan: ScanResult | null = scanned) {
    if (!step) return;
    if (camera.status !== 'live') {
      cameraInput.current?.click();
      return;
    }
    setShutterBusy(true);
    try {
      const captureTime = Date.now();
      const blob = await camera.capture();
      vibrate(30);
      setFlashKey((k) => k + 1);
      // Slip steps: decode the barcode on the phone (fast, exact; skipped where unsupported).
      // A scanned number is already known: no need to read the codes from the photo again.
      const parcelCodes = step.ocr && step.ocrKind === 'parcel' && !scan ? await decodeParcelCodes(blob) : null;
      const barCode = step.ocrKind !== 'parcel' && (stepGuide(step)?.startsWith('slip') || step.ocrKind === 'document') ? await decodeSlipBarcode(blob) : null;
      // Profiles can turn the photo check off (moves straight on to the next step).
      await acceptPhoto(blob, 'camera', { captureTime, barCode, parcelCodes, scanned: scan }, boot.settings.reviewEachPhoto !== false);
    } catch {
      cameraInput.current?.click(); // camera hiccup: fall back to the phone's camera app
    } finally {
      setShutterBusy(false);
    }
  }

  function setMode(mode: 'app' | 'native') {
    setCameraMode(mode);
    try {
      localStorage.setItem('vp_camera_mode', mode);
    } catch {
      /* private mode */
    }
  }
  const steps = s.workflow.steps.map((x) => ({ id: x.id, label: stepLabel(x.labels, lang, boot.settings.fallbackLanguage), required: x.required, allowUpload: x.allowUpload, choice: x.choice }));

  async function onFile(e: React.ChangeEvent<HTMLInputElement>, source: 'camera' | 'upload') {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !step) return;
    const captureTime = source === 'camera' ? Date.now() : null;
    try {
      const exifTime = source === 'upload' ? await readExifTime(file) : null;
      const parcelCodes = step.ocr && step.ocrKind === 'parcel' && !scanned ? await decodeParcelCodes(file) : null;
      const barCode = step.ocrKind !== 'parcel' && (stepGuide(step)?.startsWith('slip') || step.ocrKind === 'document') ? await decodeSlipBarcode(file) : null;
      await acceptPhoto(file, source, { captureTime, exifTime, barCode, parcelCodes, scanned }, false);
    } catch (err) {
      setNotice((err as Error).message === 'upload_not_allowed' ? t('upload_not_allowed') : t('error_generic'));
    }
  }

  async function signOut() {
    const pending = Object.values(s.slots).some((x) => x.status !== 'empty');
    if (pending && !confirm('An unfinished set is kept on this device and will continue after you sign in again. Sign out?')) return;
    await api('POST', '/api/field/logout').catch(() => undefined);
    engine.dispose();
    onSignedOut();
  }

  return (
    <>
      {parcelAsk && <ParcelAsk t={t} url={parcelAsk.url} label={steps[parcelAsk.index]?.label ?? ''} onAnswer={(c) => void answerParcelAsk(c)} />}
      {justShot && s.slots[justShot.stepId]?.previewUrl && (
        <div className="fa-check" role="dialog" aria-modal="true" aria-labelledby="fa-check-title">
          <div className="fa-check-head">
            <span id="fa-check-title">{t('check_photo')} · {steps[justShot.index]?.label}</span>
          </div>
          <img className="fa-check-img" src={s.slots[justShot.stepId].previewUrl} alt="" />
          <div className="fa-check-actions">
            <button
              type="button"
              className="btn btn-lg fa-check-retake"
              onClick={() => {
                engine.goTo(justShot.index);
                setJustShot(null);
              }}
            >
              ↺ {t('retake')}
            </button>
            <button type="button" className="btn btn-primary btn-lg fa-check-next" autoFocus onClick={() => setJustShot(null)}>
              {s.stepIndex >= steps.length ? t('go_to_done') : t('next_step')} →
            </button>
          </div>
        </div>
      )}
      <CaptureView
        t={t}
        appName={t('app_name')}
        steps={steps}
        stepIndex={s.stepIndex}
        slots={s.slots}
        online={online}
        publicId={s.publicId}
        hasRound={!!s.clientRoundId}
        welcome={boot.settings.welcomeText}
        canReview={!!s.clientRoundId && engine.doneBlocker(s) !== 'missing'}
        savedPublicId={s.savedPublicId ?? null}
        doneEnabled={engine.canFinish(s)}
        doneBlocker={engine.doneBlocker(s)}
        finalize={s.finalize}
        flash={s.flash}
        demo={boot.driveMode === 'demo'}
        onTake={() => void takePhoto()}
        shutterBusy={shutterBusy}
        viewfinder={
          cameraMode === 'app' && step && !step.choice
            ? ({ controls, top }) => <Viewfinder camera={camera} guide={stepGuide(step)} t={t} flashKey={flashKey} controls={controls} top={top} />
            : undefined
        }
        scanPanel={
          scanning && scanCfg && step ? (
            <ScanPanel
              key={`${step.id}-${s.clientRoundId ?? ''}`}
              cfg={scanCfg}
              camera={camera}
              t={t}
              flashKey={flashKey}
              shutterBusy={shutterBusy}
              disabled={s.finalize.status === 'pending'}
              isDuplicate={(v) => v !== ownScans.current.get(step.id) && seen.some((x) => x.v === v)}
              recent={seen}
              onUndo={(i) =>
                setSeen((list) => {
                  const next = list.filter((_, j) => j !== i);
                  saveSeen(today, next);
                  return next;
                })
              }
              onAccepted={(r) => setScanDone({ stepId: step.id, result: r })}
              onTake={(r) => {
                setScanDone({ stepId: step.id, result: r });
                void takePhoto(r);
              }}
              onSkip={() => setScanDone({ stepId: step.id, result: 'skip' })}
            />
          ) : undefined
        }
        stepNote={
          scanCfg && step && scanDone?.stepId === step.id ? (
            <div className={`sc-say ${scanned ? 'sc-say-ok' : 'sc-say-warn'} sc-scanned`} role="status">
              {scanned ? (
                <span>
                  <span className="mono">✓ {scanned.value}</span> <small>{t('scan_no_ocr')}</small>
                </span>
              ) : (
                <span>{t('scan_skipped')}</span>
              )}
              <button type="button" className="btn btn-sm" onClick={() => setScanDone(null)}>
                ↺ {t('scan_rescan')}
              </button>
            </div>
          ) : undefined
        }
        onNativeCamera={cameraMode === 'app' ? () => cameraInput.current?.click() : undefined}
        onUpload={() => fileInput.current?.click()}
        onSkip={(id) => void engine.skip(id)}
        onChoose={(id, values) => void engine.choose(id, values)}
        onNext={(id) => void engine.next(id)}
        onSelectStep={(i) => engine.goTo(i)}
        onRetry={(id) => engine.retry(id)}
        onDone={() => {
          // The tap itself unlocks sound on iPhone; the result sound plays when the server answers.
          unlockSound(doneSound);
          void engine.finalize();
        }}
        onNextVehicle={() => engine.dismissFlash()}
        onCloseFailure={() => engine.dismissFailure()}
        topBanner={
          newVersion ? (
            <div className="banner banner-info fa-update" role="status">
              <span>{updateNote || t('app_new_version')}</span>
              <button className="btn btn-sm btn-primary" disabled={updating} onClick={() => void updateApp()}>
                ⟳ {t('app_update_now')}
              </button>
            </div>
          ) : undefined
        }
        headerLead={
          boot.profiles && boot.profiles.length > 0 ? (
            <ProfileSwitch
              t={t}
              profiles={boot.profiles}
              current={boot.workflow.workflowId ?? 'default'}
              locked={!!s.clientRoundId}
              onPick={async (id) => {
                writeOverride(id === (boot.accountWorkflowId ?? 'default') ? null : id);
                await reload();
              }}
            />
          ) : undefined
        }
        headerRight={
          <div className="fa-menu">
            <button className="btn btn-sm btn-icon" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              ☰{newVersion && <span className="fa-dot" aria-hidden />}
            </button>
            {menuOpen && (
              <div className="fa-menu-panel">
                <div className="small muted">{boot.user.displayName}</div>
                <label className="field">
                  <span>{t('language')}</span>
                  <select
                    className="input"
                    value={lang}
                    onChange={async (e) => {
                      setLang(e.target.value);
                      await api('PUT', '/api/field/me/language', { language: e.target.value }).catch(() => undefined);
                    }}
                  >
                    {boot.languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="checkbox">
                  <input type="checkbox" checked={cameraMode === 'app'} onChange={(e) => setMode(e.target.checked ? 'app' : 'native')} />
                  {t('in_app_camera')}
                </label>
                <button className="btn" disabled={updating} onClick={() => void updateApp()}>
                  {updating ? <span className="spinner" /> : '⟳'} {t('app_update')}
                  {newVersion && <span className="fa-dot" aria-hidden />}
                </button>
                {updateNote && <div className="small muted" role="status">{updateNote}</div>}
                <div className="small muted fa-version">{t('app_version', { v: versionLabel() })}</div>
                <SpeedStats t={t} />
                <button className="btn" onClick={() => void signOut()}>{t('sign_out')}</button>
              </div>
            )}
          </div>
        }
      />
      {notice && (
        <div className="fa-flash" role="alert" onClick={() => setNotice('')} style={{ background: 'var(--danger)' }}>
          {notice}
        </div>
      )}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onFile(e, 'camera')} />
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" hidden onChange={(e) => void onFile(e, 'upload')} />
      {locked && <LockScreen t={t} onUnlocked={() => setLocked(false)} onSignedOut={onSignedOut} />}
    </>
  );
}

/**
 * Idea K: admins switch the capture profile for this phone from the header. Never while a set is
 * in progress, so one set's photos always belong to one profile.
 */
function ProfileSwitch({
  t,
  profiles,
  current,
  locked,
  onPick,
}: {
  t: (k: string, v?: Record<string, string | number>) => string;
  profiles: { id: string; name: string; stepCount: number }[];
  current: string;
  locked: boolean;
  onPick: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = profiles.find((p) => p.id === current)?.name ?? current;
  return (
    <div className="fa-pf">
      <button type="button" className="fa-pf-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)} disabled={busy}>
        <span className="fa-pf-name">{name}</span> {busy ? <span className="spinner" /> : '▾'}
      </button>
      {open && (
        <>
          <div className="fa-pf-shade" onClick={() => setOpen(false)} />
          <div className="fa-pf-pop" role="listbox" aria-label={t('profile_switch_title')}>
            <h4>{t('profile_switch_title')}</h4>
            {locked && <div className="fa-pf-blk" role="status">{t('profile_switch_blocked')}</div>}
            {profiles.map((p) => (
              <button
                type="button"
                key={p.id}
                role="option"
                aria-selected={p.id === current}
                className={`fa-pf-it ${p.id === current ? 'on' : ''}`}
                disabled={locked || busy}
                onClick={async () => {
                  setOpen(false);
                  if (p.id === current) return;
                  setBusy(true);
                  try {
                    await onPick(p.id);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <span>{p.name}</span>
                <small>{t('profile_step_count', { n: p.stepCount })}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The parcel label's QR / barcode could not be read on the phone. Never blocks: retake, use the
 * photo anyway, or type the number (a typed number counts as checked and skips OCR).
 */
function ParcelAsk({ t, url, label, onAnswer }: { t: (k: string) => string; url: string; label: string; onAnswer: (c: 'retake' | 'use' | { typed: string }) => void }) {
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState('');
  const [err, setErr] = useState('');
  return (
    <div className="fa-check fa-parcel-ask" role="dialog" aria-modal="true" aria-labelledby="fa-pa-title">
      <div className="fa-check-head">
        <span id="fa-pa-title">⚠ {t('parcel_unreadable_title')}</span>
        <div className="fa-pa-sub">{label}</div>
      </div>
      <img className="fa-check-img" src={url} alt="" />
      {typing ? (
        <form
          className="fa-pa-form"
          onSubmit={(e) => {
            e.preventDefault();
            const v = cleanTypedParcelNo(value);
            if (!v) return setErr(t('parcel_no_invalid'));
            onAnswer({ typed: v });
          }}
        >
          <label className="field">
            <span>{t('parcel_no_label')}</span>
            <input
              className="input fa-pa-input"
              value={value}
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={30}
              placeholder={t('parcel_no_placeholder')}
              onChange={(e) => {
                setValue(e.target.value.toUpperCase());
                setErr('');
              }}
            />
          </label>
          {err && <p className="fa-pa-err" role="alert">{err}</p>}
          <div className="fa-check-actions">
            <button type="button" className="btn btn-lg" onClick={() => setTyping(false)}>{t('close')}</button>
            <button className="btn btn-primary btn-lg">{t('save')} →</button>
          </div>
        </form>
      ) : (
        <>
          <p className="fa-pa-hint">{t('parcel_unreadable_hint')}</p>
          <div className="fa-pa-actions">
            <button type="button" className="btn btn-lg fa-check-retake" onClick={() => onAnswer('retake')}>↺ {t('retake')}</button>
            <button type="button" className="btn btn-lg" onClick={() => onAnswer('use')}>{t('use_this_photo')}</button>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setTyping(true)}>⌨ {t('type_parcel_no')}</button>
          </div>
        </>
      )}
    </div>
  );
}

function LockScreen({ t, onUnlocked, onSignedOut }: { t: (k: string) => string; onUnlocked: () => void; onSignedOut: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="fa-lock" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api('POST', '/api/field/unlock', { pin });
            onUnlocked();
          } catch (err) {
            if (err instanceof ApiError && err.status === 401) onSignedOut();
            else setError(t('wrong_pin'));
            setPin('');
          }
        }}
      >
        <h1 id="lock-title">{t('locked_title')}</h1>
        <label className="field">
          <span>{t('enter_pin')}</span>
          <input className="input" inputMode="numeric" autoComplete="one-time-code" type="password" value={pin} onChange={(e) => setPin(e.target.value)} autoFocus />
        </label>
        {error && <p className="banner banner-bad" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg">{t('unlock')}</button>
      </form>
    </div>
  );
}

/** Speed measured on this phone only (idea D): averages of the last saved sets. */
function SpeedStats({ t }: { t: (k: string, v?: Record<string, string | number>) => string }) {
  const sum = summarizeTimings(loadSetTimings());
  if (!sum) return null;
  return (
    <div className="small muted fa-speed">
      ⏱ {t('speed_stats', { sets: sum.sets, photo: sum.photoTotal, done: sum.finalize })}
      <br />
      {t('speed_detail', { begin: sum.begin, upload: sum.upload, complete: sum.complete })}
    </div>
  );
}
