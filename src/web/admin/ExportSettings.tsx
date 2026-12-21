import { useEffect, useState } from 'react';
import { api } from '../shared/api';
import { EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_ROLES, QUOTA_ROLES, type ExportConfig, type QuotaRole } from '../../shared/exports';
import { ROLE_LABELS as ROLE_LABEL } from '../../shared/permissions';

/** Super Admin card on the roles tab (`roles` = those allowed to export at all): who may export which file kind, and the daily limits. */
export function ExportSettings({ roles }: { roles: QuotaRole[] }) {
  const [cfg, setCfg] = useState<ExportConfig | null>(null);
  const [used, setUsed] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ config: ExportConfig; systemThumbsUsed: number }>('GET', '/api/admin/export-config').then(
      (r) => {
        setCfg(r.config);
        setUsed(r.systemThumbsUsed);
      },
      (e) => setMsg({ ok: false, text: e.message }),
    );
  }, []);
  if (!cfg) return msg ? <p className="banner banner-bad">{msg.text}</p> : null;

  const num = (v: string) => (v === '' ? NaN : Number(v));
  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const r = await api<{ config: ExportConfig }>('PUT', '/api/admin/export-config', cfg);
      setCfg(r.config);
      setMsg({ ok: true, text: 'บันทึกการตั้งค่าส่งออกแล้ว' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card section" aria-labelledby="export-settings-h">
      <h2 id="export-settings-h">การส่งออก</h2>
      <p className="small muted">เช็กที่เซิร์ฟเวอร์ทุกครั้ง · นับรายวันตามเวลาไทย รีเซ็ตเที่ยงคืน · ผู้ดูแลสูงสุดถูกนับด้วย</p>
      {msg && (
        <p className={`banner ${msg.ok ? 'banner-ok' : 'banner-bad'}`} role="status">
          {msg.text}
        </p>
      )}
      <div className="export-settings">
        <div>
          <h3>ใครส่งออกแบบไหนได้</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>บทบาท</th>
                  {EXPORT_FORMATS.map((f) => (
                    <th key={f}>{EXPORT_FORMAT_LABELS[f]}</th>
                  ))}
                  <th>ครั้ง/วัน</th>
                </tr>
              </thead>
              <tbody>
                {QUOTA_ROLES.filter((r) => roles.includes(r)).map((r) => (
                  <tr key={r}>
                    <td>{ROLE_LABEL[r]}</td>
                    {EXPORT_FORMATS.map((f) => (
                      <td key={f}>
                        {r === 'super_admin' ? (
                          <span className="muted" title="ผู้ดูแลสูงสุดส่งออกได้ทุกแบบเสมอ">✅ ล็อก</span>
                        ) : (
                          <input
                            type="checkbox"
                            aria-label={`${ROLE_LABEL[r]} ส่งออก ${EXPORT_FORMAT_LABELS[f]}`}
                            checked={cfg.formats[r as (typeof EXPORT_ROLES)[number]][f]}
                            onChange={(e) => setCfg({ ...cfg, formats: { ...cfg.formats, [r]: { ...cfg.formats[r as 'admin'], [f]: e.target.checked } } })}
                          />
                        )}
                      </td>
                    ))}
                    <td>
                      <input
                        className="input input-sm"
                        type="number"
                        min={0}
                        style={{ width: 72 }}
                        aria-label={`ครั้งต่อวัน ${ROLE_LABEL[r]}`}
                        value={Number.isNaN(cfg.perDay[r]) ? '' : cfg.perDay[r]}
                        onChange={(e) => setCfg({ ...cfg, perDay: { ...cfg.perDay, [r]: num(e.target.value) } })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">0 = ปิดการส่งออกของบทบาทนั้น · แสดงเฉพาะบทบาทที่เปิด “ส่งออกได้” · ปรับรายคนได้ในแท็บสมาชิก (ช่อง “ส่งออก/วัน”)</p>
        </div>
        <div className="form-grid">
          {EXPORT_FORMATS.map((f) => (
            <label key={f} className="field">
              <span>ต่อครั้ง {EXPORT_FORMAT_LABELS[f]} (ชุด)</span>
              <input
                className="input"
                type="number"
                min={1}
                max={500}
                value={Number.isNaN(cfg.maxSets[f]) ? '' : cfg.maxSets[f]}
                onChange={(e) => setCfg({ ...cfg, maxSets: { ...cfg.maxSets, [f]: num(e.target.value) } })}
              />
            </label>
          ))}
          <label className="field">
            <span>ทั้งระบบต่อวัน (รูปย่อ · CSV ไม่นับ)</span>
            <input
              className="input"
              type="number"
              min={0}
              value={Number.isNaN(cfg.systemThumbsPerDay) ? '' : cfg.systemThumbsPerDay}
              onChange={(e) => setCfg({ ...cfg, systemThumbsPerDay: num(e.target.value) })}
            />
          </label>
          <p className="small span-all">
            วันนี้ใช้ไป <strong>{used.toLocaleString()} / {cfg.systemThumbsPerDay.toLocaleString()}</strong> รูปย่อ
          </p>
          <div className="span-all">
            <button className="btn btn-primary" disabled={saving} onClick={() => void save()}>
              บันทึก
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
