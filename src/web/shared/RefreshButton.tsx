import { useEffect, useState } from 'react';
import { checkForNewVersion } from './appversion';

/** "อัปเดตเมื่อสักครู่" / "อัปเดตเมื่อ 3 นาทีที่แล้ว" / "อัปเดตเมื่อ 14:05" — how long ago this part of the screen was loaded. */
export function agoText(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'อัปเดตเมื่อสักครู่';
  const m = Math.floor(s / 60);
  if (m < 60) return `อัปเดตเมื่อ ${m} นาทีที่แล้ว`;
  return `อัปเดตเมื่อ ${new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })}`;
}

/** Re-renders every 30 s so "x นาทีที่แล้ว" stays true. Local timer only: no requests. */
function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/**
 * "🔄 อัปเดต" for one part of the dashboard: loads only that part's data again (one request),
 * never the whole page. Shows when it was last loaded. No automatic polling.
 */
export function RefreshButton({
  onRefresh,
  at,
  busy,
  title = 'โหลดข้อมูลส่วนนี้ใหม่ (ไม่ต้องรีเฟรชทั้งหน้า)',
  compact,
}: {
  onRefresh: () => void;
  /** When the data on screen was loaded (ms). */
  at: number | null;
  busy?: boolean;
  title?: string;
  /** Icon only (small spaces such as a popup header). */
  compact?: boolean;
}) {
  const now = useNow(at != null);
  return (
    <span className="refresh">
      <button type="button" className={`btn btn-sm${compact ? ' btn-icon' : ''}`} disabled={busy} onClick={() => {
          onRefresh();
          // Also look for a newer dashboard (static page, throttled to once per 10 min, no Worker request).
          void checkForNewVersion('/admin/');
        }} title={title} aria-label="อัปเดต">
        <span className={busy ? 'refresh-spin' : undefined} aria-hidden>
          ⟳
        </span>
        {!compact && ' อัปเดต'}
      </button>
      {at != null && (
        <span className="small muted refresh-at" aria-live="polite">
          {busy ? 'กำลังโหลด…' : agoText(at, now)}
        </span>
      )}
    </span>
  );
}
