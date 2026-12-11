import { useEffect, useId, useMemo, useState } from 'react';
import type { TodaySummary } from '../../shared/types';

/**
 * Theme H "Hongya Cave" (洪崖洞) for the dashboard only. Everything is drawn in code:
 * no photos, no images or characters from other apps. Animations use transform/opacity only,
 * stop with prefers-reduced-motion (theme.css) and pause while the tab is not in focus (usePauseWhenAway).
 */

/** Pause the theme's animations while the tab is hidden or the window is not focused. */
export function usePauseWhenAway() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.classList.toggle('vp-idle', document.visibilityState !== 'visible' || !document.hasFocus());
    update();
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
      root.classList.remove('vp-idle');
    };
  }, []);
}

/** Small deterministic random numbers, so the night scene looks the same on every load. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WINDOW_COLORS = ['#F2A93B', '#E8603C', '#FFD27A'];
const EAVE_COLORS = ['#E8453C', '#F2A93B', '#FFD27A'];
type Tier = [x: number, y: number, w: number, h: number];
/** Stilt-house towers on the cliff: centre (with spire), left, right. Each tier = body + windows + glowing roof. */
const TOWERS: { tiers: Tier[]; body: string; spire?: boolean }[] = [
  { tiers: [[36, 104, 104, 18], [48, 88, 80, 16], [62, 74, 52, 14]], body: '#17101F' },
  { tiers: [[318, 104, 76, 18], [328, 88, 56, 16], [338, 74, 36, 14]], body: '#17101F' },
  { tiers: [[176, 100, 124, 22], [188, 80, 100, 20], [200, 62, 76, 18], [210, 46, 56, 16]], body: '#1B1020', spire: true },
];

function sceneElements(id: string) {
  const r = rng(1957);
  const delay = () => `${(r() * 3).toFixed(1)}s`;
  const els: React.ReactNode[] = [];
  let k = 0;
  for (let i = 0; i < 26; i++) {
    els.push(<circle key={k++} cx={Math.round(r() * 400)} cy={Math.round(4 + r() * 38)} r={[0.6, 0.9, 1.2][Math.floor(r() * 3)]} fill="#FBF1D8" className="hy-tw" style={{ animationDelay: delay() }} />);
  }
  els.push(<ellipse key={k++} cx="236" cy="90" rx="150" ry="60" fill={`url(#glow${id})`} />);
  els.push(<path key={k++} d="M0 96 Q40 88 90 100 T180 96 L180 124 H0Z" fill="#0C0A18" />);
  els.push(<path key={k++} d="M220 98 Q300 86 400 96 V124 H220Z" fill="#0C0A18" />);
  for (const t of TOWERS) {
    for (const [x, y, w, h] of t.tiers) {
      els.push(<rect key={k++} x={x} y={y} width={w} height={h} fill={t.body} />);
      for (const wy of [y + 4, y + 11]) {
        if (wy + 5 > y + h) continue;
        for (let wx = x + 5; wx + 4 <= x + w - 3; wx += 9) {
          if (r() < 0.28) continue;
          const tw = r() < 0.22;
          els.push(
            <rect key={k++} x={wx} y={wy} width="4" height="5" fill={WINDOW_COLORS[Math.floor(r() * 3)]} className={tw ? 'hy-tw' : undefined} style={tw ? { animationDelay: delay() } : undefined} />,
          );
        }
      }
      const L = x - 8;
      const W = w + 16;
      const d = `M${L} ${y} Q${L + W * 0.22} ${y} ${L + W * 0.29} ${y - 8} L${L + W * 0.71} ${y - 8} Q${L + W * 0.78} ${y} ${L + W} ${y}Z`;
      els.push(<path key={k++} d={d} fill="none" stroke="#F2A93B" strokeWidth="3.4" opacity=".35" />);
      els.push(<path key={k++} d={d} fill="#2A1424" stroke="#F2A93B" strokeWidth="1.4" />);
      let n = 0;
      for (let ex = L; ex <= L + W; ex += 7, n++) {
        const tw = n % 3 === 0;
        els.push(<circle key={k++} cx={ex} cy={y + 1} r="1.5" fill={EAVE_COLORS[n % 3]} className={tw ? 'hy-tw' : undefined} style={tw ? { animationDelay: `${(n % 4) * 0.4}s` } : undefined} />);
      }
    }
    if (t.spire) {
      els.push(<path key={k++} d="M238 46 L238 26 L246 34 L254 26 L254 46Z" fill="#2A1424" stroke="#FFD27A" strokeWidth="1.2" />);
      els.push(<circle key={k++} cx="246" cy="22" r="2.5" fill="#FFD27A" className="hy-tw" />);
    }
  }
  els.push(<rect key={k++} x="0" y="122" width="400" height="18" fill={`url(#water${id})`} />);
  els.push(
    <g key={k++} className="hy-sh">
      {[182, 196, 212, 230, 250, 268, 62, 86, 110, 332, 356].map((x, i) => (
        <rect key={x} x={x} y="124" width={[6, 4, 8, 5][i % 4]} height="14" fill={WINDOW_COLORS[i % 3]} opacity=".28" />
      ))}
    </g>,
  );
  els.push(<path key={k++} d={`M0 128 q10 -3 20 0 ${'t20 0 '.repeat(19)}`} stroke="#F2A93B" strokeWidth=".8" fill="none" opacity=".3" />);
  return els;
}

/** Night scene of the lit stilt houses over the river. */
export function HongyaScene({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const els = useMemo(() => sceneElements(id), [id]);
  return (
    <div className={`scene hy ${className}`} aria-hidden>
      <svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#070B1E" />
            <stop offset=".65" stopColor="#1D2456" />
            <stop offset="1" stopColor="#4A2F62" />
          </linearGradient>
          <linearGradient id={`water${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#16204A" />
            <stop offset="1" stopColor="#080C20" />
          </linearGradient>
          <radialGradient id={`glow${id}`}>
            <stop offset="0" stopColor="#F2A93B" stopOpacity=".55" />
            <stop offset="1" stopColor="#F2A93B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="140" fill={`url(#sky${id})`} />
        {els}
      </svg>
    </div>
  );
}

/** Mascot: a horse holding a camera, drawn for this app (not taken from any other app). */
export function Horse({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const body = `url(#hb${id})`;
  const mane = `url(#hm${id})`;
  return (
    <svg className={className} viewBox="0 0 200 224" aria-hidden focusable="false" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={`hb${id}`} cx=".4" cy=".3" r=".8">
          <stop offset="0" stopColor="#E08A4A" />
          <stop offset="1" stopColor="#B8622C" />
        </radialGradient>
        <linearGradient id={`hm${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E8453C" />
          <stop offset="1" stopColor="#B3261E" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="214" rx="64" ry="8" fill="#000" opacity=".35" />
      <path d="M146 142 C190 124 196 168 164 178 C176 160 160 150 146 156Z" fill={mane} />
      <path d="M158 150 C178 142 184 160 170 168 C174 160 168 154 158 156Z" fill="#FFD27A" />
      <ellipse cx="100" cy="152" rx="54" ry="46" fill={body} />
      <ellipse cx="100" cy="166" rx="34" ry="26" fill="#F5CE98" />
      <g fill={body}>
        <rect x="58" y="174" width="18" height="34" rx="9" />
        <rect x="82" y="178" width="18" height="30" rx="9" />
        <rect x="104" y="178" width="18" height="30" rx="9" />
        <rect x="128" y="174" width="18" height="34" rx="9" />
      </g>
      <g fill="#4A2410">
        <rect x="58" y="200" width="18" height="9" rx="4" />
        <rect x="82" y="200" width="18" height="9" rx="4" />
        <rect x="104" y="200" width="18" height="9" rx="4" />
        <rect x="128" y="200" width="18" height="9" rx="4" />
      </g>
      <path d="M78 124 Q100 150 122 124" stroke="#FFD27A" strokeWidth="3.5" fill="none" />
      <rect x="80" y="138" width="40" height="28" rx="6" fill="#2A1A12" stroke="#FFD27A" strokeWidth="2.2" />
      <rect x="86" y="132" width="14" height="8" rx="2" fill="#FFD27A" />
      <circle cx="100" cy="153" r="9.5" fill="#0B1030" stroke="#FFD27A" strokeWidth="2.5" />
      <circle cx="97" cy="150" r="2.4" fill="#fff" opacity=".9" />
      <circle cx="112" cy="144" r="2.2" fill="#E8453C" />
      <path d="M62 54 L56 16 Q70 18 86 40Z" fill={body} />
      <path d="M138 54 L144 16 Q130 18 114 40Z" fill={body} />
      <path d="M64 44 L62 26 Q70 29 78 40Z" fill="#F59A94" />
      <path d="M136 44 L138 26 Q130 29 122 40Z" fill="#F59A94" />
      <circle cx="100" cy="80" r="46" fill={body} />
      <ellipse cx="100" cy="102" rx="28" ry="19" fill="#F5CE98" />
      <circle cx="91" cy="102" r="3" fill="#8A4A22" />
      <circle cx="109" cy="102" r="3" fill="#8A4A22" />
      <path d="M90 110 Q100 118 110 110" stroke="#8A4A22" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M66 46 C74 8 102 0 118 20 C106 16 98 22 100 36 C92 22 78 26 66 46Z" fill={mane} />
      <path d="M82 38 C88 20 102 14 110 24 C102 24 98 30 98 38Z" fill="#FFD27A" />
      <path d="M104 30 C112 10 130 8 136 28 C128 24 120 28 118 38Z" fill={mane} />
      <path d="M60 62 Q100 48 140 62" stroke="#FFD27A" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="100" cy="54" r="5.5" fill="#B3261E" stroke="#FFF1C2" strokeWidth="1.5" />
      <ellipse cx="80" cy="82" rx="9" ry="12" fill="#1A0F0A" />
      <ellipse cx="120" cy="82" rx="9" ry="12" fill="#1A0F0A" />
      <circle cx="77" cy="77" r="3.6" fill="#fff" />
      <circle cx="117" cy="77" r="3.6" fill="#fff" />
      <circle cx="83" cy="87" r="1.8" fill="#fff" />
      <circle cx="123" cy="87" r="1.8" fill="#fff" />
      <ellipse cx="64" cy="98" rx="8" ry="5" fill="#F28B82" opacity=".65" />
      <ellipse cx="136" cy="98" rx="8" ry="5" fill="#F28B82" opacity=".65" />
    </svg>
  );
}

function CarIcon() {
  return (
    <svg className="hy-car" viewBox="0 0 100 40" width="40" height="16" aria-hidden focusable="false">
      <path d="M6 30 L10 20 Q14 12 26 12 L40 11 Q48 3 58 3 L72 3 Q82 5 86 14 L94 16 Q98 19 98 24 V30Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="26" cy="31" r="6" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
      <circle cx="76" cy="31" r="6" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

function Lantern({ lit }: { lit: boolean }) {
  const line = lit ? '#C9A24B' : '#B8A99A';
  return (
    <svg viewBox="0 0 24 30" width="22" height="27" aria-hidden focusable="false">
      <line x1="12" y1="0" x2="12" y2="4" stroke={line} strokeWidth="1.6" />
      <rect x="8" y="3" width="8" height="3" fill={line} />
      <ellipse cx="12" cy="14" rx="9" ry="9" fill={lit ? '#D9382E' : '#D8CABB'} />
      <rect x="8" y="22" width="8" height="2.5" fill={line} />
      <path d="M12 24v5M9.5 24v4M14.5 24v4" stroke={line} strokeWidth="1.3" />
    </svg>
  );
}

const ICONS = {
  refresh: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
  download: 'M12 4v10M8 10l4 4 4-4M5 19h14',
};

function GoldButton({ icon, label, title, disabled, busy, onClick }: { icon: keyof typeof ICONS; label: string; title?: string; disabled?: boolean; busy?: boolean; onClick: () => void }) {
  return (
    <div className="hy-gold">
      <button type="button" className="hy-gold-btn" aria-label={label} title={title} disabled={disabled} onClick={onClick}>
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden focusable="false" className={busy ? 'refresh-spin' : undefined}>
          <path d={ICONS[icon]} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <span className="hy-gold-label" aria-hidden>
        {label}
      </span>
    </div>
  );
}

/** Lantern marks: the goal split in five equal parts. */
export function goalMarks(target: number): number[] {
  return [1, 2, 3, 4, 5].map((i) => Math.round((target * i) / 5));
}

export interface BannerProps {
  summary: TodaySummary | null;
  /** "อัปเดต": the same reload as the table's own button. */
  onRefresh: () => void;
  refreshing: boolean;
  /** "ส่งออก CSV": the same CSV export as the export menu (null = this member cannot export CSV). */
  csv: { onClick: () => void; disabled: boolean; why: string } | null;
}

/** Top of the history page: night scene, gold title, team goal tag, round gold buttons, mascot. */
export function HistoryBanner({ summary, onRefresh, refreshing, csv }: BannerProps) {
  const goal = summary && summary.target > 0 ? summary : null;
  const left = goal ? Math.max(0, goal.target - goal.total) : 0;
  return (
    <section className="hy hy-banner" aria-labelledby="hy-title">
      <div className="hy-frame">
        <HongyaScene className="hy-banner-scene" />
        {[6, 24, 50, 70, 90].map((x, i) => (
          <span key={x} className="hy-sky" aria-hidden style={{ left: `${x}%`, animationDelay: `${(i * 2.4) % 6}s` }} />
        ))}
        <div className="hy-shade" aria-hidden />
        <div className="hy-head">
          <div className="hy-tag-line">
            <span className="zh-tag">洪崖洞</span> · แดชบอร์ดผู้ดูแล
          </div>
          <h1 id="hy-title" className="hy-title">
            ประวัติชุดรูป
          </h1>
          {goal && (
            <div className="hy-goal-tag">
              เป้าทีมวันนี้ {goal.total.toLocaleString()}/{goal.target.toLocaleString()} ชุด · ปิดรอบ {goal.cutoff}
            </div>
          )}
        </div>
        <div className="hy-actions">
          <GoldButton icon="refresh" label="อัปเดต" title="โหลดรายการและตัวเลขวันนี้ใหม่" busy={refreshing} disabled={refreshing} onClick={onRefresh} />
          {csv && <GoldButton icon="download" label="ส่งออก CSV" title={csv.why || 'ส่งออกชุดที่ติ๊กเลือกเป็น CSV'} disabled={csv.disabled} onClick={csv.onClick} />}
        </div>
      </div>
      <div className="hy-horse" aria-hidden>
        <Horse />
      </div>
      {goal && (
        <div className="hy-bubble" role="status">
          {left > 0 ? `เหลืออีก ${left.toLocaleString()} ชุด สู้ๆ ทีม!` : 'ถึงเป้าวันนี้แล้ว เยี่ยมมากทีม!'}
        </div>
      )}
    </section>
  );
}

/** Four summary cards + the team goal with five lanterns. */
export function TodayCards({ summary, canEditGoal, onSaveGoal }: { summary: TodaySummary | null; canEditGoal: boolean; onSaveGoal: (target: number, cutoff: string) => Promise<void> }) {
  const s = summary;
  const n = (v: number | undefined) => (v == null ? '–' : v.toLocaleString());
  const [editing, setEditing] = useState(false);
  return (
    <div className="hy hy-row">
      <div className="hy-cards" role="group" aria-label="ตัวเลขวันนี้ของทั้งทีม">
        <div className="hy-card">
          <span className="hy-card-label">ชุดวันนี้</span>
          <span className="hy-card-num">{n(s?.total)}</span>
          <CarIcon />
        </div>
        <div className="hy-card">
          <span className="hy-card-label">ครบแล้ว</span>
          <span className="hy-card-num">{n(s?.complete)}</span>
          <CarIcon />
        </div>
        <div className="hy-card">
          {!!s?.ocrWaiting && (
            <span className="hy-badge" aria-hidden>
              {s.ocrWaiting > 99 ? '99+' : s.ocrWaiting}
            </span>
          )}
          <span className="hy-card-label">รอ OCR</span>
          <span className="hy-card-num">{n(s?.ocrWaiting)}</span>
          <CarIcon />
        </div>
        <div className={`hy-card${s?.missing ? ' is-alert' : ''}`}>
          {!!s?.missing && (
            <span className="hy-badge" aria-hidden>
              !
            </span>
          )}
          <span className="hy-card-label">ขาดรูป{s?.missing ? <span className="sr-only"> (ต้องดูแล)</span> : null}</span>
          <span className="hy-card-num">{n(s?.missing)}</span>
          <CarIcon />
        </div>
      </div>
      {s && (s.target > 0 || canEditGoal) && (
        <div className="hy-goal">
          {editing ? (
            <GoalForm summary={s} onCancel={() => setEditing(false)} onSave={async (t, c) => { await onSaveGoal(t, c); setEditing(false); }} />
          ) : s.target > 0 ? (
            <GoalView summary={s} onEdit={canEditGoal ? () => setEditing(true) : undefined} />
          ) : (
            <div className="hy-goal-empty">
              <span className="muted small">ยังไม่ได้ตั้งเป้าทีมวันนี้</span>
              <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
                ตั้งเป้าทีม
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GoalView({ summary: s, onEdit }: { summary: TodaySummary; onEdit?: () => void }) {
  const left = Math.max(0, s.target - s.total);
  const marks = goalMarks(s.target);
  const next = marks.findIndex((m) => s.total < m);
  const pct = Math.min(100, (s.total / s.target) * 100);
  return (
    <>
      <div className="hy-goal-head">
        <div className="hy-goal-title">
          {left > 0 ? (
            <>
              ทีมถ่ายอีก <span className="hy-goal-left">{left.toLocaleString()}</span> ชุดถึงเป้าวันนี้
            </>
          ) : (
            'ทีมถึงเป้าวันนี้แล้ว!'
          )}
        </div>
        <span className="hy-goal-count">
          {s.total.toLocaleString()} / {s.target.toLocaleString()}
        </span>
      </div>
      <div className="hy-lanterns" aria-hidden>
        {marks.map((m, i) => (
          <div key={i} className={`hy-lantern${s.total >= m ? ' is-lit' : ''}${i === next ? ' is-next' : ''}`}>
            <div className="hy-lantern-icon">
              <Lantern lit={s.total >= m} />
            </div>
            <span>{m.toLocaleString()}</span>
          </div>
        ))}
      </div>
      <div className="hy-progress" role="progressbar" aria-label="ความคืบหน้าเป้าทีมวันนี้" aria-valuemin={0} aria-valuemax={s.target} aria-valuenow={Math.min(s.total, s.target)}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="hy-goal-foot">
        <span>เป้าของทั้งทีม ไม่มีรางวัลเงิน และไม่จัดอันดับรายคน · ปิดรอบ {s.cutoff}</span>
        {onEdit && (
          <button type="button" className="hy-link" onClick={onEdit}>
            แก้เป้า
          </button>
        )}
      </div>
    </>
  );
}

function GoalForm({ summary, onSave, onCancel }: { summary: TodaySummary; onSave: (target: number, cutoff: string) => Promise<void>; onCancel: () => void }) {
  const [target, setTarget] = useState(String(summary.target || 200));
  const [cutoff, setCutoff] = useState(summary.cutoff);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <form
      className="hy-goal-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          await onSave(Number(target), cutoff);
        } catch (x) {
          setErr((x as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="field">
        <span>เป้าทีมต่อวัน (ชุด) · 0 = ไม่แสดงเป้า</span>
        <input className="input" type="number" min={0} max={100000} step={1} value={target} onChange={(e) => setTarget(e.target.value)} required />
      </label>
      <label className="field">
        <span>ปิดรอบ</span>
        <input className="input" type="time" value={cutoff} onChange={(e) => setCutoff(e.target.value)} required />
      </label>
      <div className="hy-goal-form-actions">
        <button className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? <span className="spinner" /> : 'บันทึก'}
        </button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          ยกเลิก
        </button>
      </div>
      <p className="small muted span-all">เป้าของทั้งทีม ไม่แสดงรายคน · ผู้ตรวจสอบเห็นเป้าแต่แก้ไม่ได้</p>
      {err && <p className="banner banner-bad small" role="alert">{err}</p>}
    </form>
  );
}
