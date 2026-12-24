import type { Slot, SlotStatus } from './engine';
import { choiceGate, toggleValue, type ChoiceConfig } from '../../shared/choices';
import { Scene, Seal, ShrineTag } from '../shared/Wuhou';

export interface ViewStep {
  id: string;
  label: string;
  required: boolean;
  allowUpload: boolean;
  /** Tick step: options instead of a photo. */
  choice?: ChoiceConfig;
}

export interface CaptureViewProps {
  t: (key: string, vars?: Record<string, string | number>) => string;
  appName: string;
  steps: ViewStep[];
  stepIndex: number;
  slots: Record<string, Slot>;
  online: boolean;
  publicId: string | null;
  /** False when no photo has been accepted yet on this device (no round in progress). */
  hasRound?: boolean;
  /** Admin-set note shown while no set is in progress (first screen). */
  welcome?: string;
  /** All required photos are taken: offer a way back to the DONE page without retaking. */
  canReview?: boolean;
  /** Set ID shown in the "saved" confirmation. */
  savedPublicId?: string | null;
  /**
   * Live in-app camera viewfinder (field app only; absent in the admin preview). Idea L: the
   * screen fits the phone and the shutter, upload / phone-camera buttons (`controls`) and the
   * "saved" chip + scanned number (`top`) float on the picture.
   */
  viewfinder?: (extras: { controls: React.ReactNode; top: React.ReactNode }) => React.ReactNode;
  /** Idea I: the scan screen replaces the camera + buttons until the label was scanned or skipped. */
  scanPanel?: React.ReactNode;
  /** Shown above the shutter (e.g. the scanned parcel number). */
  stepNote?: React.ReactNode;
  /** Open the phone's own camera app instead of the in-app camera. */
  onNativeCamera?: () => void;
  /** Disable the shutter while the previous photo is being stored. */
  shutterBusy?: boolean;
  doneEnabled: boolean;
  doneBlocker: 'missing' | 'uploading' | null;
  finalize: { status: 'idle' | 'pending' | 'failed'; error?: string };
  flash: string | null;
  demo?: boolean;
  preview?: boolean;
  /** Shown under the header (e.g. "a new version is ready"). */
  topBanner?: React.ReactNode;
  headerRight?: React.ReactNode;
  /** Idea K: the admin-only profile switch, left of the seal. */
  headerLead?: React.ReactNode;
  onTake(): void;
  onUpload(): void;
  onSkip(stepId: string): void;
  /** Tick step: the ticked options changed / "Next". */
  onChoose?(stepId: string, values: string[]): void;
  onNext?(stepId: string): void;
  onSelectStep(index: number): void;
  onRetry(stepId: string): void;
  onDone(): void;
  /** "Saved" screen: go on to the next vehicle now (it also closes by itself). */
  onNextVehicle?(): void;
  /** "Not saved" screen: close without retrying (the set stays as it is). */
  onCloseFailure?(): void;
}

const ICON: Record<SlotStatus, string> = {
  empty: '○',
  queued: '◷',
  uploading: '↑',
  uploaded: '✓',
  failed: '!',
  skipped: '–',
};

function statusKey(s: SlotStatus) {
  return s === 'empty' ? 'status_missing' : `status_${s}`;
}

function StatusChip({ status, t, progress }: { status: SlotStatus; t: CaptureViewProps['t']; progress?: number }) {
  const cls = status === 'uploaded' ? 'pill-ok' : status === 'failed' ? 'pill-bad' : status === 'uploading' || status === 'queued' ? 'pill-info' : '';
  return (
    <span className={`pill ${cls}`}>
      {status === 'uploading' ? <span className="spinner" aria-hidden /> : <span aria-hidden>{ICON[status]}</span>}
      {t(statusKey(status))}
      {status === 'uploading' && progress != null && ` ${Math.round(progress * 100)}%`}
    </span>
  );
}

export function CaptureView(p: CaptureViewProps) {
  const { t, steps, stepIndex, slots } = p;
  const review = stepIndex >= steps.length;
  const step = steps[stepIndex];
  // Steps after a required tick step stay closed until something is ticked.
  const gate = p.preview ? -1 : choiceGate(steps, slots);
  const slot = step ? slots[step.id] : undefined;
  const counts = Object.values(slots).reduce(
    (acc, s) => {
      if (s.status === 'queued' || s.status === 'uploading') acc.busy++;
      if (s.status === 'failed') acc.failed++;
      return acc;
    },
    { busy: 0, failed: 0 },
  );
  const failedStep = steps.find((s) => slots[s.id]?.status === 'failed');
  // Idea L: with the in-app camera the capture screen fits the phone (no scrolling).
  const fit = !review && !!step && !step.choice && !p.scanPanel && !!p.viewfinder;
  const busy = p.finalize.status === 'pending';

  return (
    <div className={`fa ${p.preview ? 'fa-preview' : ''} ${fit ? 'fa-fit' : ''}`}>
      {p.demo && <div className="banner banner-demo fa-demo">DEMO MODE — Drive {t('demo_emulated')}</div>}
      {/* Theme G: the full scene only off the capture screen, so the camera never gets smaller. */}
      {review && <Scene className="fa-scene" />}
      <header className="fa-header">
        <div className="fa-title-wrap">
          {review && <ShrineTag className="fa-tag" />}
          <div className="fa-title">{p.appName}</div>
        </div>
        <div className="fa-header-right">
          {p.headerLead}
          <Seal className="fa-seal" />
          <span className={`pill ${p.online ? 'pill-ok' : 'pill-warn'}`} aria-live="polite">
            <span aria-hidden>●</span> {p.online ? t('online') : t('offline')}
          </span>
          {p.headerRight}
        </div>
      </header>

      {!p.online && <div className="banner banner-warn fa-offline">{t('offline_banner')}</div>}
      {p.topBanner}

      <nav className="fa-steps" aria-label={t('review_title')}>
        {steps.map((s, i) => {
          const st = slots[s.id]?.status ?? 'empty';
          return (
            <button
              key={s.id}
              type="button"
              className={`fa-step ${i === stepIndex ? 'is-current' : ''} st-${st}`}
              aria-current={i === stepIndex ? 'step' : undefined}
              onClick={() => p.onSelectStep(i)}
              disabled={p.finalize.status === 'pending' || (gate >= 0 && i > gate)}
            >
              <span className="fa-step-n">{i + 1}</span>
              <span className="fa-step-label">{s.label}</span>
              <span className="fa-step-icon" aria-label={t(statusKey(st))}>
                {st === 'uploading' ? <span className="spinner" /> : ICON[st]}
              </span>
            </button>
          );
        })}
      </nav>

      <main className="fa-main">
        {p.hasRound === false && p.welcome && (
          <div className="banner banner-info fa-welcome" role="note">
            {p.welcome}
          </div>
        )}
        {!review && step && (
          <section className="card fa-capture" aria-labelledby="fa-step-name">
            <div className="fa-progress">
              <span>{t('step_progress', { current: stepIndex + 1, total: steps.length })}</span>
              <span className={`pill ${step.required ? '' : 'pill-info'}`}>{step.required ? t('required') : t('optional')}</span>
            </div>
            <div className="fa-progressbar" aria-hidden>
              <div style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }} />
            </div>
            {step.choice ? (
              <ChoiceStep
                t={t}
                step={step}
                cfg={step.choice}
                values={slot?.values ?? []}
                disabled={busy}
                onChoose={(v) => p.onChoose?.(step.id, v)}
                onNext={() => p.onNext?.(step.id)}
                onBackToDone={p.canReview ? () => p.onSelectStep(steps.length) : undefined}
              />
            ) : fit ? (
              <>
                <div className="fa-title-row">
                  <h1 id="fa-step-name" className="fa-step-name">
                    {step.label}
                  </h1>
                  {!step.required && (
                    <button type="button" className="btn btn-sm fa-title-btn" onClick={() => p.onSkip(step.id)} disabled={busy}>
                      {t('skip_step')} →
                    </button>
                  )}
                  {p.canReview && (
                    <button type="button" className="btn btn-sm fa-title-btn" onClick={() => p.onSelectStep(steps.length)} aria-label={t('back_to_done')}>
                      {t('done')} →
                    </button>
                  )}
                </div>
                <div className="fa-vf-slot">
                  {p.viewfinder!({
                    top: (
                      <div className="fa-vf-top-left">
                        {slot?.localId && slot.status !== 'empty' && <StatusChip status={slot.status} t={t} progress={slot.progress} />}
                        {p.stepNote}
                      </div>
                    ),
                    controls: (
                      <div className="fa-vf-controls">
                        {step.allowUpload ? (
                          <button type="button" className="fa-vf-round" onClick={p.onUpload} disabled={busy}>
                            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="4" y="5" width="16" height="14" rx="2" />
                              <path d="M8 15l3-3 2 2 3-3" />
                            </svg>
                            <span>{t('upload_photo')}</span>
                          </button>
                        ) : (
                          <span className="fa-vf-round is-empty" aria-hidden />
                        )}
                        <button
                          type="button"
                          className="fa-shutter"
                          onClick={p.onTake}
                          disabled={busy || p.shutterBusy}
                          aria-label={slot?.localId ? t('retake') : t('take_photo')}
                        />
                        {p.onNativeCamera ? (
                          <button type="button" className="fa-vf-round" onClick={p.onNativeCamera} disabled={busy}>
                            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="7" y="2" width="10" height="20" rx="2" />
                              <circle cx="12" cy="17" r="1" />
                            </svg>
                            <span>{t('native_camera')}</span>
                          </button>
                        ) : (
                          <span className="fa-vf-round is-empty" aria-hidden />
                        )}
                      </div>
                    ),
                  })}
                </div>
              </>
            ) : (
              <>
                <h1 id="fa-step-name" className="fa-step-name">
                  {step.label}
                </h1>
                {p.scanPanel}
                {!p.scanPanel && p.stepNote}
                {!p.scanPanel && slot?.previewUrl && slot.status !== 'empty' && (
                  <div className="fa-current-photo">
                    <img src={slot.previewUrl} alt="" />
                    <div>
                      <StatusChip status={slot.status} t={t} progress={slot.progress} />
                      <div className="small muted">{t('replace_photo')} ↓</div>
                    </div>
                  </div>
                )}
                {!p.scanPanel && <div className="fa-actions">
                  <button type="button" className="btn btn-primary fa-take" onClick={p.onTake} disabled={p.finalize.status === 'pending' || p.shutterBusy}>
                    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                    {slot?.localId ? t('retake') : t('take_photo')}
                  </button>
                  <div className="fa-secondary">
                    {step.allowUpload && (
                      <button type="button" className="btn" onClick={p.onUpload} disabled={p.finalize.status === 'pending'}>
                        {t('upload_photo')}
                      </button>
                    )}
                    {!step.required && (
                      <button type="button" className="btn" onClick={() => p.onSkip(step.id)}>
                        {t('skip_step')}
                      </button>
                    )}
                    {p.onNativeCamera && (
                      <button type="button" className="btn" onClick={p.onNativeCamera} disabled={p.finalize.status === 'pending'}>
                        {t('native_camera')}
                      </button>
                    )}
                  </div>
                  {p.canReview && (
                    <button type="button" className="btn btn-block" onClick={() => p.onSelectStep(steps.length)}>
                      {t('back_to_done')} →
                    </button>
                  )}
                </div>}
              </>
            )}
          </section>
        )}

        {review && p.hasRound === false && (
          <section className="card fa-review" aria-labelledby="fa-review-title">
            <h1 id="fa-review-title">{t('no_round_title')}</h1>
            <p className="muted">{t('no_round_hint')}</p>
            <button type="button" className="btn btn-primary btn-lg btn-block fa-done" onClick={() => p.onSelectStep(0)}>
              {t('start_capture')}
            </button>
          </section>
        )}

        {review && p.hasRound !== false && (
          <section className="card fa-review" aria-labelledby="fa-review-title">
            <h1 id="fa-review-title">{t('review_title')}</h1>
            <p className="muted small">{t('review_hint')}</p>
            <ul className="fa-review-list">
              {steps.map((s, i) => {
                const sl = slots[s.id] ?? { status: 'empty' as SlotStatus };
                return (
                  <li key={s.id}>
                    <button type="button" className="fa-review-item" onClick={() => p.onSelectStep(i)} disabled={p.finalize.status === 'pending'}>
                      {sl.previewUrl ? <img src={sl.previewUrl} alt="" /> : <span className="fa-thumb-empty" aria-hidden>{s.choice ? '☑' : i + 1}</span>}
                      <span className="fa-review-label">
                        {s.label}
                        {!s.required && <span className="muted small"> · {t('optional')}</span>}
                        {!!sl.values?.length && <span className="fa-choice-picked">{sl.values.join(', ')}</span>}
                      </span>
                      <StatusChip status={sl.status} t={t} progress={sl.progress} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className={`btn btn-lg btn-block fa-done ${p.doneEnabled ? 'is-ready' : ''}`}
              disabled={!p.doneEnabled}
              onClick={p.onDone}
              aria-describedby="fa-done-hint"
            >
              {t('done')}
            </button>
            <p id="fa-done-hint" className="small fa-done-hint" aria-live="polite">
              {p.finalize.status === 'failed'
                ? t('finalize_failed')
                : p.doneBlocker === 'missing'
                  ? t('done_hint_missing')
                  : p.doneBlocker === 'uploading'
                    ? t('done_hint_uploading')
                    : ''}
            </p>
          </section>
        )}
      </main>

      <footer className="fa-footer" aria-live="polite">
        {counts.busy > 0 && (
          <span className="pill pill-info">
            <span className="spinner" aria-hidden /> {counts.busy} {t('status_uploading')}
          </span>
        )}
        {counts.failed > 0 && failedStep && (
          <span className="fa-failed">
            <span className="pill pill-bad">
              ! {counts.failed} {t('status_failed')}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => p.onRetry(failedStep.id)}>
              {t('retry')}
            </button>
            {slots[failedStep.id]?.error && <span className="small muted fa-error">{errorText(slots[failedStep.id]!.error!, t)}</span>}
          </span>
        )}
        {p.publicId && <span className="small muted mono">{p.publicId}</span>}
      </footer>

      {p.finalize.status === 'pending' && <SavingScreen t={t} steps={steps} slots={slots} />}

      {p.finalize.status === 'failed' && (
        <div className="fa-result fa-result-bad" role="alertdialog" aria-modal="true" aria-labelledby="fa-result-title">
          <div className="fa-result-icon fa-result-cross" aria-hidden>✕</div>
          <h1 id="fa-result-title" className="fa-result-title">{t('save_failed_title')}</h1>
          <p className="fa-result-sub">{t('photos_kept')}</p>
          <button type="button" className="btn btn-lg fa-result-btn" autoFocus onClick={p.onDone}>
            ↻ {t('retry')}
          </button>
          {p.onCloseFailure && (
            <button type="button" className="btn btn-sm fa-result-close" onClick={p.onCloseFailure}>
              {t('close')}
            </button>
          )}
        </div>
      )}

      {p.flash === 'set_saved' && (
        <div className="fa-result fa-result-ok" role="status" aria-live="assertive" onClick={p.onNextVehicle}>
          <div className="fa-result-icon fa-result-check" aria-hidden>✓</div>
          <h1 className="fa-result-title">{t('saved_title')}</h1>
          {p.savedPublicId && <p className="fa-result-id">{p.savedPublicId}</p>}
          <button type="button" className="btn btn-lg fa-result-btn" autoFocus onClick={p.onNextVehicle}>
            {t('next_vehicle')} →
          </button>
        </div>
      )}
      {p.flash && p.flash !== 'set_saved' && (
        <div className="fa-flash" role="status">
          ✓ {t(p.flash)}
        </div>
      )}
    </div>
  );
}

/** Tick step (e.g. แพลตฟอร์ม): big checkboxes, then "Next". Ticks are kept as soon as they are tapped. */
function ChoiceStep(p: {
  t: CaptureViewProps['t'];
  step: ViewStep;
  cfg: ChoiceConfig;
  values: string[];
  disabled: boolean;
  onChoose(values: string[]): void;
  onNext(): void;
  onBackToDone?(): void;
}) {
  const { t, step, cfg, values } = p;
  const none = values.length === 0;
  return (
    <>
      <h1 id="fa-step-name" className="fa-step-name">
        {step.label}
      </h1>
      <p className="muted fa-choice-hint">{cfg.multi ? t('choice_multi_hint') : t('choice_single_hint')}</p>
      <div className="fa-choices" role="group" aria-labelledby="fa-step-name">
        {cfg.options.map((o) => (
          <label key={o} className={`fa-choice ${values.includes(o) ? 'is-on' : ''}`}>
            <input type="checkbox" checked={values.includes(o)} disabled={p.disabled} onChange={() => p.onChoose(toggleValue(cfg, values, o))} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      <div className="fa-actions fa-choice-actions">
        <button type="button" className="btn btn-primary btn-lg btn-block" disabled={p.disabled || (none && step.required)} onClick={p.onNext}>
          {none && !step.required ? t('skip_step') : t('next_step')} →
        </button>
        {p.onBackToDone && (
          <button type="button" className="btn" disabled={p.disabled || (none && step.required)} onClick={p.onBackToDone}>
            {t('back_to_done')} →
          </button>
        )}
      </div>
    </>
  );
}

/** "Saving the set…" with how many photos the server has confirmed. */
function SavingScreen({ t, steps, slots }: { t: CaptureViewProps['t']; steps: ViewStep[]; slots: Record<string, Slot> }) {
  const withPhoto = steps.filter((s) => slots[s.id]?.localId && slots[s.id]?.status !== 'skipped');
  const total = withPhoto.length;
  const done = withPhoto.filter((s) => slots[s.id]?.status === 'uploaded').length;
  return (
    <div className="fa-result fa-result-busy" role="status" aria-live="polite" aria-busy="true">
      <div className="spinner fa-result-spinner" aria-hidden />
      <h1 className="fa-result-title">{t('finalizing')}</h1>
      {total > 0 && (
        <>
          <p className="fa-result-sub">{t('saving_photos', { current: done, total })}</p>
          <div className="fa-result-bar" aria-hidden>
            <div style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </>
      )}
      <p className="fa-result-sub small">{t('dont_close_app')}</p>
    </div>
  );
}

/** Known error codes have an (admin-editable) text; anything else is shown as is. */
function errorText(err: string, t: CaptureViewProps['t']) {
  if (/^photo_unreadable$|loading error|webkitblobresource/i.test(err)) return t('photo_unreadable');
  return err;
}
