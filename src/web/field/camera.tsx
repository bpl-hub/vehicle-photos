import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * In-app camera: a live viewfinder inside the field app, so taking a photo is a single tap
 * (no camera app to open, no "use this photo" confirmation). Falls back to the phone's own
 * camera app (file input) when the browser cannot provide a camera stream or permission is
 * denied. The stream runs only while a capture step is on screen and the app is visible.
 */
export type CameraStatus = 'off' | 'starting' | 'live' | 'denied' | 'unsupported' | 'error';

export function useCamera(active: boolean, maxEdge = 1920) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('off');
  const [torch, setTorch] = useState({ supported: false, on: false });
  /**
   * Zoom: the camera's own (optical/sensor) zoom when the phone exposes it (most Android
   * Chrome), otherwise a digital zoom: the preview is scaled and the shot is cropped to match.
   */
  const [zoom, setZoomState] = useState({ value: 1, min: 1, max: 4, step: 0.1, hardware: false });
  const zoomRef = useRef(zoom);
  /**
   * Idea L: width / height of the fitted viewfinder box. The preview fills the box (cover) and
   * the shot is cropped to the same shape, so the saved photo is exactly what was on screen.
   * null = whole camera frame (scan screen, older layout).
   */
  const cropRef = useRef<number | null>(null);
  zoomRef.current = zoom;
  const [visible, setVisible] = useState(() => (typeof document === 'undefined' ? true : document.visibilityState === 'visible'));

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorch({ supported: false, on: false });
  }, []);

  useEffect(() => {
    if (!active || !visible) {
      stop();
      setStatus((s) => (s === 'denied' || s === 'unsupported' ? s : 'off'));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported');
      return;
    }
    let cancelled = false;
    setStatus('starting');
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          // Enough for plates and slips framed in the guide; smaller frames upload much faster.
          video: { facingMode: { ideal: 'environment' }, width: { ideal: maxEdge }, height: { ideal: Math.round((maxEdge * 9) / 16) } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number; step?: number } };
        setTorch({ supported: !!caps.torch, on: false });
        if (caps.zoom && caps.zoom.max > caps.zoom.min) {
          const max = Math.min(caps.zoom.max, 10);
          setZoomState({ value: caps.zoom.min, min: caps.zoom.min, max, step: caps.zoom.step || 0.1, hardware: true });
        } else {
          setZoomState({ value: 1, min: 1, max: 4, step: 0.1, hardware: false });
        }
        setStatus('live');
      } catch (e) {
        if (cancelled) return;
        const name = (e as Error).name;
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'unsupported' : 'error');
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [active, visible, stop, maxEdge]);

  /** Grab the current frame as a JPEG. Fast: no shutter delay, no extra camera app. */
  const capture = useCallback(async (): Promise<Blob> => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) throw new Error('camera_not_ready');
    const canvas = document.createElement('canvas');
    const z = zoomRef.current;
    const digital = z.hardware ? 1 : Math.max(1, z.value);
    // Box shape (cover) and digital zoom: keep the centre of the frame (what the preview shows).
    const { sw, sh } = cropSize(video.videoWidth, video.videoHeight, cropRef.current, digital);
    canvas.width = sw;
    canvas.height = sh;
    canvas.getContext('2d')!.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, sw, sh);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode_failed'))), 'image/jpeg', 0.92));
  }, []);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch((t) => ({ ...t, on }));
    } catch {
      setTorch({ supported: false, on: false });
    }
  }, [torch.on]);

  const setZoom = useCallback(async (v: number) => {
    const z = zoomRef.current;
    const value = Math.min(z.max, Math.max(z.min, Math.round(v / z.step) * z.step));
    setZoomState((s) => ({ ...s, value }));
    if (z.hardware) {
      const track = streamRef.current?.getVideoTracks()[0];
      try {
        await track?.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] });
      } catch {
        /* the camera refused this value: the slider still shows it, the next change retries */
      }
    }
  }, []);

  return { videoRef, streamRef, cropRef, status, capture, torch, toggleTorch, zoom, setZoom };
}

/** Part of a vw×vh frame that a box of shape `aspect` (w/h, object-fit cover) shows, then zoomed. */
export function cropSize(vw: number, vh: number, aspect: number | null, zoom = 1) {
  let w = vw, h = vh;
  if (aspect && aspect > 0 && Number.isFinite(aspect)) {
    if (vw / vh > aspect) w = vh * aspect;
    else h = vw / aspect;
  }
  return { sw: Math.round(w / zoom), sh: Math.round(h / zoom) };
}

export function Viewfinder({
  camera,
  guide,
  t,
  flashKey,
  overlay,
  hideTools,
  className,
  controls,
  top,
}: {
  camera: ReturnType<typeof useCamera>;
  guide: 'plate' | 'slip' | 'slip_line' | null;
  t: (k: string) => string;
  flashKey: number;
  /** Drawn over the live picture (the scan screen's frame, line and mascot). */
  overlay?: React.ReactNode;
  /** No torch / zoom buttons (scan setting "ปุ่มไฟฉายและซูม" off). */
  hideTools?: boolean;
  className?: string;
  /** Idea L: shutter + upload / phone-camera buttons floating over the bottom of the picture. */
  controls?: React.ReactNode;
  /** Idea L: "saved" chip and scanned number over the top-left corner. */
  top?: React.ReactNode;
}) {
  const { status } = camera;
  // The scan screen and the photo screen each draw their own <video>: hand the running stream
  // to whichever one is on screen (no camera restart, no permission prompt).
  useEffect(() => {
    const v = camera.videoRef.current;
    const stream = camera.streamRef.current;
    if (v && stream && v.srcObject !== stream) {
      v.srcObject = stream;
      void v.play().catch(() => undefined);
    }
  });
  // The box takes the camera frame's own shape (e.g. 9:16 portrait), so the preview shows the
  // whole frame at the same scale as the saved photo instead of a zoomed-in crop.
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    const v = camera.videoRef.current;
    if (!v) return;
    const update = () => v.videoWidth && v.videoHeight && setRatio(v.videoWidth / v.videoHeight);
    update();
    v.addEventListener('loadedmetadata', update);
    v.addEventListener('resize', update);
    return () => {
      v.removeEventListener('loadedmetadata', update);
      v.removeEventListener('resize', update);
    };
  }, [camera.videoRef, status]);
  // Idea L: the fitted box is filled edge to edge; tell capture() its shape.
  const boxRef = useRef<HTMLDivElement>(null);
  const fill = !!controls;
  useEffect(() => {
    const el = boxRef.current;
    if (!fill || !el) return;
    const set = () => {
      if (el.clientWidth && el.clientHeight) camera.cropRef.current = el.clientWidth / el.clientHeight;
    };
    set();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      camera.cropRef.current = null;
    };
  }, [fill, camera.cropRef, status]);
  if (status === 'denied' || status === 'unsupported' || status === 'error') {
    const msg = status === 'denied' ? t('camera_denied') : t('camera_unavailable');
    if (!controls) return <div className="fa-vf fa-vf-off small">{msg}</div>;
    // No live picture: the message fills the box and the round buttons still work
    // (the shutter then opens the phone's camera app).
    return (
      <div className={`fa-vf fa-vf-off has-controls ${className ?? ''}`}>
        {top}
        <p className="fa-vf-off-msg small">⚠ {msg}</p>
        {controls}
      </div>
    );
  }
  return (
    <div
      ref={boxRef}
      className={`fa-vf ${fill ? 'has-controls is-fill' : ratio ? 'is-sized' : ''} ${className ?? ''}`}
      style={!fill && ratio ? { aspectRatio: String(ratio) } : undefined}
    >
      <video
        ref={camera.videoRef}
        playsInline
        muted
        autoPlay
        aria-label={t('take_photo')}
        style={!camera.zoom.hardware && camera.zoom.value > 1 ? { transform: `scale(${camera.zoom.value})` } : undefined}
      />
      {status === 'live' && <PinchZoom camera={camera} />}
      {status !== 'live' && <div className="fa-vf-msg small">{t('camera_starting')}</div>}
      {guide && status === 'live' && (
        <div className={`fa-vf-guide ${guide === 'slip' ? 'is-doc' : guide === 'slip_line' ? 'is-line' : ''}`} aria-hidden>
          <span>{t(guide === 'slip' ? 'doc_guide' : guide === 'slip_line' ? 'slip_line_guide' : 'plate_guide')}</span>
          {(guide === 'slip' || guide === 'slip_line') && <em className="fa-vf-top">▲ {t('slip_top')}</em>}
        </div>
      )}
      {status === 'live' && overlay}
      {!hideTools && camera.torch.supported && (
        <button type="button" className={`btn btn-sm fa-vf-torch ${camera.torch.on ? 'is-on' : ''}`} onClick={() => void camera.toggleTorch()} aria-pressed={camera.torch.on}>
          🔦 {t('torch')}
        </button>
      )}
      {status === 'live' && !hideTools && <ZoomControls camera={camera} t={t} />}
      {top}
      {controls}
      {flashKey > 0 && <div key={flashKey} className="fa-vf-flash" aria-hidden />}
    </div>
  );
}

/** Zoom presets (1×, 2×, 3×) plus a slider for fine control. */
function ZoomControls({ camera, t }: { camera: ReturnType<typeof useCamera>; t: (k: string) => string }) {
  const { zoom, setZoom } = camera;
  const presets = [1, 2, 3, 5].filter((p) => p >= zoom.min && p <= zoom.max);
  const label = `${zoom.value.toFixed(zoom.value < 10 ? 1 : 0).replace(/\.0$/, '')}×`;
  return (
    <div className="fa-vf-zoom">
      <div className="fa-vf-zoom-presets" role="group" aria-label={t('zoom')}>
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            className={`fa-vf-zoom-btn ${Math.abs(zoom.value - p) < 0.05 ? 'is-on' : ''}`}
            onClick={() => void setZoom(p)}
          >
            {p}×
          </button>
        ))}
      </div>
      <input
        className="fa-vf-zoom-slider"
        type="range"
        min={zoom.min}
        max={zoom.max}
        step={zoom.step}
        value={zoom.value}
        onChange={(e) => void setZoom(Number(e.target.value))}
        aria-label={`${t('zoom')} ${label}`}
      />
      <span className="fa-vf-zoom-value" aria-hidden>{label}</span>
    </div>
  );
}

/** Two-finger pinch on the viewfinder changes the zoom. */
function PinchZoom({ camera }: { camera: ReturnType<typeof useCamera> }) {
  const start = useRef<{ dist: number; zoom: number } | null>(null);
  const dist = (e: React.TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  return (
    <div
      className="fa-vf-pinch"
      onTouchStart={(e) => {
        if (e.touches.length === 2) start.current = { dist: dist(e), zoom: camera.zoom.value };
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 2 && start.current) void camera.setZoom(start.current.zoom * (dist(e) / start.current.dist));
      }}
      onTouchEnd={() => (start.current = null)}
    />
  );
}

/** Keep the screen on while a set is in progress (otherwise phones pause uploads when the screen sleeps). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && !cancelled) lock = await navigator.wakeLock.request('screen');
      } catch {
        /* not allowed (e.g. low battery mode) */
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => undefined);
    };
  }, [enabled]);
}

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported (iOS) */
  }
}
