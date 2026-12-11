import { useEffect, useState } from 'react';
import { api } from '../shared/api';
import { formatBangkok } from '../../shared/time';
import { useMe } from './context';

export interface ActiveAlert {
  key: 'd1_read' | 'd1_write' | 'drive' | 'ocr_down';
  level: number;
  text: string;
  since: number;
  acked: boolean;
}

/**
 * Warning bar at the top of every dashboard page (admins): D1 quota, Drive storage, Local OCR
 * offline. Updated by the existing presence ping, so it costs no extra request.
 */
export function AlertBar({ alerts, onChange }: { alerts: ActiveAlert[]; onChange: (a: ActiveAlert[]) => void }) {
  const me = useMe();
  if (!alerts.length) return null;
  return (
    <div className="alert-bar" role="status">
      {alerts.map((a) => (
        <div key={a.key} className={`banner ${a.level >= 90 ? 'banner-bad' : 'banner-warn'} alert-line`}>
          <span>{a.text}</span>
          {a.level >= 90 && !a.acked && me.can('storage.manage') && (
            <button
              className="btn btn-sm"
              onClick={async () => {
                const r = await api<{ alerts: ActiveAlert[] }>('POST', `/api/admin/alerts/${a.key}/ack`).catch(() => null);
                if (r) onChange(r.alerts);
              }}
              title="หยุดส่งเตือนซ้ำทุก 30 นาที (จะเตือนใหม่ถ้าระดับสูงขึ้น)"
            >
              รับทราบ
            </button>
          )}
          {a.acked && <span className="small muted">รับทราบแล้ว</span>}
        </div>
      ))}
    </div>
  );
}

/** Setup card on the Drive page: what is checked, Telegram chat, test message. */
export function AlertSetup() {
  const me = useMe();
  const canManage = me.can('storage.manage');
  const [d, setD] = useState<{ alerts: ActiveAlert[]; setup: { cloudflare: boolean; telegram: boolean; chatId: string } } | null>(null);
  const [chatId, setChatId] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api<any>('GET', '/api/admin/alerts').then(
      (r) => {
        setD(r);
        setChatId(r.setup.chatId ?? '');
      },
      (e) => setMsg({ ok: false, text: e.message }),
    );
  }, []);
  if (!d) return null;
  const s = d.setup;
  return (
    <section className="card section">
      <h2>การแจ้งเตือน (โควตาฟรี · พื้นที่ Drive · คอม OCR)</h2>
      <p className="small muted">ระบบตรวจทุก 15 นาที แล้วขึ้นแถบเตือนด้านบนของทุกหน้าให้ผู้ดูแล ระดับ 🟡50% 🟠70% 🔴90% (เตือนซ้ำทุก 30 นาทีจนกด "รับทราบ") ⛔100%</p>
      <ul className="alert-checks">
        <li>
          <strong>D1 แถวอ่าน (5,000,000/วัน) และแถวเขียน (100,000/วัน)</strong> ·{' '}
          {s.cloudflare ? <span className="pill pill-ok">เชื่อม Cloudflare แล้ว</span> : <span className="pill pill-warn">ยังไม่ได้เชื่อม</span>}
          {!s.cloudflare && (
            <div className="small muted">
              ต้องสร้าง API Token ใน Cloudflare แบบสิทธิ์ <b>Account Analytics: Read</b> อย่างเดียว แล้วใส่ใน GitHub → Settings → Secrets ชื่อ <code>CF_ANALYTICS_KEY</code> จากนั้นกด Deploy (ห้ามส่งโทเค็นในแชต)
            </div>
          )}
        </li>
        <li>
          <strong>พื้นที่ Google Drive</strong> · ตรวจชั่วโมงละครั้ง และบอกว่าที่ความเร็วนี้จะเต็มในกี่วัน (เหลือน้อยกว่า 7 วันเตือนทันที)
        </li>
        <li>
          <strong>คอม Local OCR ออฟไลน์หมดทุกเครื่อง</strong> เกิน 30 นาที (เฉพาะเมื่อโหมด OCR ใช้ Local OCR) · แจ้งอีกครั้งเมื่อกลับมาออนไลน์
        </li>
      </ul>
      {d.alerts.length > 0 && (
        <ul className="small">
          {d.alerts.map((a) => (
            <li key={a.key}>
              {a.text} <span className="muted">· ตั้งแต่ {formatBangkok(a.since)}</span>
            </li>
          ))}
        </ul>
      )}
      <h3>ส่งเข้า Telegram (ไม่บังคับ)</h3>
      <p className="small muted">
        ข้อความมีแค่ตัวเลขโควตา ไม่มีทะเบียน ชื่อพนักงาน หรือข้อมูลส่วนตัว · บอท:{' '}
        {s.telegram ? <span className="pill pill-ok">พร้อม</span> : (
          <>
            <span className="pill pill-warn">ยังไม่ได้ตั้ง</span> สร้างบอทกับ @BotFather แล้วใส่ใน GitHub Secrets ชื่อ <code>TELEGRAM_BOT_KEY</code> แล้วกด Deploy
          </>
        )}
      </p>
      {canManage ? (
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg(null);
            try {
              const r = await api<any>('PUT', '/api/admin/alerts/config', { chatId });
              setD({ ...d, setup: r.setup });
              setMsg({ ok: true, text: 'บันทึกแล้ว' });
            } catch (err) {
              setMsg({ ok: false, text: (err as Error).message });
            }
          }}
        >
          <input className="input" value={chatId} onChange={(e) => setChatId(e.target.value)} placeholder="Telegram chat id เช่น -1001234567890" aria-label="Telegram chat id" />
          <button className="btn btn-primary btn-sm">บันทึก</button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!s.telegram || !s.chatId}
            onClick={async () => {
              setMsg(null);
              try {
                await api('POST', '/api/admin/alerts/test');
                setMsg({ ok: true, text: 'ส่งข้อความทดสอบแล้ว ดูใน Telegram' });
              } catch (err) {
                setMsg({ ok: false, text: (err as Error).message });
              }
            }}
          >
            ทดสอบส่ง
          </button>
        </form>
      ) : (
        <p className="small muted">ผู้ดูแลสูงสุดตั้งค่าได้</p>
      )}
      {msg && <p className={`banner ${msg.ok ? 'banner-ok' : 'banner-bad'}`}>{msg.text}</p>}
    </section>
  );
}
