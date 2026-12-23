import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_SCREENS, type PalaceRest, type PalaceScreen, type PalaceScreensInfo } from '../../shared/palace';
import { api } from '../shared/api';
import '../palace/palace.css';

const HOUR = 3600_000;
/** "Last used" is written at most once an hour. */
function usedText(s: PalaceScreen, now = Date.now()): string {
  if (!s.on) return 'ปิดอยู่ · ดูไม่ได้';
  if (s.lastUsedAt == null) return 'ยังไม่เคยเปิด';
  const h = Math.floor((now - s.lastUsedAt) / HOUR);
  return h < 2 ? 'เปิดดูเมื่อไม่นานนี้' : `เปิดล่าสุด ${h < 24 ? `${h} ชม.` : `${Math.floor(h / 24)} วัน`}ก่อน`;
}
const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3, 6)} ${code.slice(6)}`;

/** Codes for other screens + their night rest. Super Admin only (checked again on the server). */
export function PalaceScreens({ onClose }: { onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [info, setInfo] = useState<PalaceScreensInfo | null>(null);
  const [rest, setRest] = useState<PalaceRest | null>(null);
  const [name, setName] = useState('');
  const [made, setMade] = useState<{ name: string; code: string } | null>(null);
  const [sure, setSure] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = async () => {
    const i = await api<PalaceScreensInfo>('GET', '/api/admin/palace/screens');
    setInfo(i);
    setRest((r) => r ?? i.rest);
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    dlg.current?.showModal?.();
    void run(load);
  }, []);

  const full = (info?.screens.length ?? 0) >= MAX_SCREENS;
  const create = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError('ใส่ชื่อจอก่อน เช่น ทีวีออฟฟิศ');
    void run(async () => {
      const { code } = await api<{ code: string }>('POST', '/api/admin/palace/screens', { name: n });
      setMade({ name: n, code });
      setName('');
      await load();
    });
  };
  const toggle = (s: PalaceScreen) => run(() => api('PATCH', `/api/admin/palace/screens/${s.id}`, { on: !s.on }).then(load));
  const remove = (s: PalaceScreen) => {
    if (sure !== s.id) return setSure(s.id);
    void run(async () => {
      await api('DELETE', `/api/admin/palace/screens/${s.id}`);
      setSure('');
      setMade(null);
      await load();
    });
  };
  const changeRest = (p: Partial<PalaceRest>) => {
    setRest((r) => r && { ...r, ...p });
    setSaved(false);
  };
  const saveRest = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setRest((await api<{ rest: PalaceRest }>('PUT', '/api/admin/palace/rest', rest)).rest);
      setSaved(true);
    });
  };

  return (
    <dialog ref={dlg} className="pl-dlg" aria-labelledby="pl-d-h" onClose={onClose}>
      <header>
        <h2 id="pl-d-h">เปิดบนจออื่น</h2>
        <button type="button" onClick={() => (dlg.current?.close ? dlg.current.close() : onClose())}>
          ปิด
        </button>
      </header>
      <p>
        เปิด <b>{location.host}/palace</b> บนจอนั้น แล้วใส่รหัส จอจะเห็นแค่ตัวเลขรวมในวัง เข้าแดชบอร์ดหรือแก้อะไรไม่ได้
      </p>
      {error && (
        <p className="pl-d-err" role="alert">
          {error}
        </p>
      )}
      <ul>
        {!info && <li>{error ? 'โหลดรายชื่อจอไม่ได้' : 'กำลังโหลด…'}</li>}
        {info?.screens.length === 0 && <li>ยังไม่มีจอ ตั้งชื่อจอด้านล่างแล้วกดสร้างรหัส</li>}
        {info?.screens.map((s) => (
          <li key={s.id}>
            <div>
              <b>{s.name}</b>
              <span>{usedText(s)}</span>
            </div>
            <button type="button" className="pl-sw" role="switch" aria-checked={s.on} aria-label={`ให้ ${s.name} ดูได้`} disabled={busy} onClick={() => void toggle(s)}>
              {s.on ? 'เปิดใช้' : 'ปิดอยู่'}
            </button>
            <button type="button" className="pl-del" aria-label={`${sure === s.id ? 'ยืนยันลบ' : 'ลบ'} ${s.name}`} disabled={busy} onClick={() => remove(s)}>
              {sure === s.id ? 'ยืนยันลบ' : 'ลบ'}
            </button>
          </li>
        ))}
      </ul>
      {made && (
        <div className="pl-d-new" role="status">
          <span>รหัสของ {made.name}</span>
          <strong>{spaced(made.code)}</strong>
          <span>จดไว้ตอนนี้ ปิดหน้าต่างแล้วจะไม่แสดงอีก</span>
        </div>
      )}
      <form onSubmit={create}>
        <label htmlFor="pl-d-name">ชื่อจอใหม่</label>
        <div className="pl-d-row">
          <input id="pl-d-name" maxLength={30} autoComplete="off" placeholder="เช่น ทีวีห้องประชุม" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="pl-go" disabled={busy || !info || full || !info.canCreate}>
            สร้างรหัส
          </button>
        </div>
        <p className="pl-d-hint">
          {info && !info.canCreate ? 'สร้างรหัสไม่ได้ เพราะเซิร์ฟเวอร์ยังไม่ได้ตั้ง TOKEN_ENC_KEY' : full ? `ครบ ${MAX_SCREENS} จอแล้ว ลบจอที่ไม่ใช้ก่อน` : `สร้างได้สูงสุด ${MAX_SCREENS} จอ`}
        </p>
      </form>
      {rest && (
        <form onSubmit={saveRest} className="pl-d-rest">
          <label>
            <input type="checkbox" checked={rest.on} onChange={(e) => changeRest({ on: e.target.checked })} /> พักจอตอนกลางคืน (ทุกจอ · เวลาไทย)
          </label>
          <div className="pl-d-row">
            <label>
              ตั้งแต่ <input type="time" required disabled={!rest.on} value={rest.from} onChange={(e) => changeRest({ from: e.target.value })} />
            </label>
            <label>
              ถึง <input type="time" required disabled={!rest.on} value={rest.to} onChange={(e) => changeRest({ to: e.target.value })} />
            </label>
            <button className="pl-go" disabled={busy}>
              บันทึกเวลาพัก
            </button>
          </div>
          <p className="pl-d-hint" role="status">
            {saved ? 'บันทึกแล้ว' : 'ตอนพัก จอจะมืดและหยุดดึงข้อมูล'}
          </p>
        </form>
      )}
    </dialog>
  );
}
