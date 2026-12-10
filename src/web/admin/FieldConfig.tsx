import { useEffect, useState } from 'react';
import { api } from '../shared/api';
import type { AppSettings, DoneSound, Language, ProfileFieldSettings, ProfileSettingKey, WorkflowVersion } from '../../shared/types';
import { DONE_SOUNDS, mergeProfileSettings } from '../../shared/types';
import { FieldPreview } from './Preview';
import { useMe } from './context';

interface I18nData {
  keys: string[];
  builtin: Record<string, Record<string, string>>;
  languages: Language[];
  overrides: Record<string, Record<string, string>>;
}
type Profile = { id: string; name: string; user_count: number };
type Mode = 'basic' | 'detail';
type Texts = Record<string, Record<string, string>>;

/** Photo sizes offered per profile (within the global limits of 800–2560 px). */
const DISPLAY_EDGES = [800, 960, 1280, 1600, 1920, 2048, 2560];
const EMPTY_PROFILE: ProfileFieldSettings = { settings: {}, texts: {} };

function readMode(): Mode {
  try {
    return localStorage.getItem('vp_field_config_mode') === 'detail' ? 'detail' : 'basic';
  } catch {
    return 'basic';
  }
}

const onOff = (v: boolean) => (v ? 'เปิด' : 'ปิด');

export function FieldConfig() {
  const me = useMe();
  const [i18n, setI18n] = useState<I18nData | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState('default');
  const [workflow, setWorkflow] = useState<WorkflowVersion | null>(null);
  /** Global ("ทั่วไป") text overrides being edited. */
  const [draft, setDraft] = useState<Texts>({});
  /** The selected profile's overrides being edited (unused on "ทั่วไป"). */
  const [pDraft, setPDraft] = useState<ProfileFieldSettings>(EMPTY_PROFILE);
  const [pSaved, setPSaved] = useState<ProfileFieldSettings>(EMPTY_PROFILE);
  const [mode, setModeState] = useState<Mode>(readMode);
  const [lang, setLang] = useState('th');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [filter, setFilter] = useState('');

  const isGlobal = profileId === 'default';
  const dirty = !isGlobal && JSON.stringify(pDraft) !== JSON.stringify(pSaved);

  async function load(pid = profileId) {
    const [i, s, w, p, ps] = await Promise.all([
      api<I18nData>('GET', '/api/admin/i18n'),
      api<AppSettings>('GET', '/api/admin/settings'),
      api<{ current: WorkflowVersion }>('GET', `/api/admin/workflow?workflowId=${encodeURIComponent(pid)}`),
      api<{ profiles: Profile[] }>('GET', '/api/admin/workflows'),
      pid === 'default' ? Promise.resolve(EMPTY_PROFILE) : api<ProfileFieldSettings>('GET', `/api/admin/workflows/${encodeURIComponent(pid)}/field-settings`),
    ]);
    setI18n(i);
    setSettings(s);
    setWorkflow(w.current);
    setProfiles(p.profiles);
    setDraft(structuredClone(i.overrides));
    setPDraft(structuredClone(ps));
    setPSaved(ps);
    setProfileId(pid);
    setLang((l) => (i.languages.some((x) => x.code === l) ? l : s.defaultLanguage));
  }
  useEffect(() => void load().catch((e) => setMsg({ ok: false, text: e.message })), []);

  if (!i18n || !settings || !workflow) return <div className="page"><span className="spinner" /></div>;

  const profile = profiles.find((p) => p.id === profileId);
  const langName = (code: string) => i18n.languages.find((l) => l.code === code)?.name ?? code;

  function setMode(m: Mode) {
    setModeState(m);
    try {
      localStorage.setItem('vp_field_config_mode', m);
    } catch {
      /* private mode */
    }
  }

  async function switchProfile(pid: string) {
    if (pid === profileId) return;
    if (dirty && !confirm('ยังไม่ได้บันทึกการแก้ไขของแท็บนี้ ทิ้งการแก้ไข?')) return;
    setMsg(null);
    try {
      await load(pid);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  // ---- "ทั่วไป" (global) ----
  async function saveSettings(patch: Partial<AppSettings>) {
    setMsg(null);
    try {
      setSettings(await api('PUT', '/api/admin/settings', patch));
      setMsg({ ok: true, text: 'บันทึกการตั้งค่าแล้ว มีผลเมื่อพนักงานเปิดแอปครั้งถัดไปหรือหลังกดเสร็จสิ้น ชุดที่ถ่ายค้างอยู่ใช้ค่าเดิม' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  async function saveGlobalTexts() {
    setMsg(null);
    try {
      // Send every key of every language; empty strings remove overrides (fall back to built-in).
      const payload: Texts = {};
      for (const l of i18n!.languages) {
        payload[l.code] = {};
        for (const k of i18n!.keys) payload[l.code][k] = draft[l.code]?.[k] ?? '';
      }
      await api('PUT', '/api/admin/translations', payload);
      setMsg({ ok: true, text: 'บันทึกข้อความแล้ว แอปภาคสนามจะใช้ข้อความใหม่เมื่อเปิดแอปครั้งถัดไปหรือหลังกดเสร็จสิ้นครั้งถัดไป' });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  // ---- a profile's own overrides ----
  function setOverride<K extends ProfileSettingKey>(k: K, v: AppSettings[K] | undefined) {
    setPDraft((d) => {
      const s = { ...d.settings };
      if (v === undefined) delete s[k];
      else s[k] = v;
      return { ...d, settings: s };
    });
  }

  async function saveProfile(value = pDraft) {
    setMsg(null);
    try {
      const saved = await api<ProfileFieldSettings>('PUT', `/api/admin/workflows/${encodeURIComponent(profileId)}/field-settings`, value);
      setPDraft(structuredClone(saved));
      setPSaved(saved);
      setMsg({ ok: true, text: `บันทึกค่าของ “${profile?.name ?? ''}” แล้ว มีผลเมื่อพนักงานเปิดแอปครั้งถัดไปหรือหลังกดเสร็จสิ้น ชุดที่ถ่ายค้างอยู่ใช้ค่าเดิม` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  async function resetProfile() {
    if (!confirm(`ล้างค่าเฉพาะของ “${profile?.name ?? ''}” ทั้งหมด แล้วใช้ค่ากลางของ “ทั่วไป”?`)) return;
    await saveProfile(EMPTY_PROFILE);
  }

  // What the phone will get: global values (+ the profile's own on top).
  const globalTexts = isGlobal ? draft : i18n.overrides;
  const effective = mergeProfileSettings(settings, globalTexts, isGlobal ? null : pDraft);
  const texts: Texts = isGlobal ? draft : pDraft.texts;
  const builtinText = (l: string, k: string) => i18n.builtin[l]?.[k] ?? i18n.builtin[settings.fallbackLanguage]?.[k] ?? i18n.builtin.en?.[k] ?? '';
  const placeholder = (l: string, k: string) => (isGlobal ? builtinText(l, k) : (i18n.overrides[l]?.[k] ?? builtinText(l, k)));
  const setText = (l: string, k: string, v: string) => {
    if (isGlobal) setDraft((d) => ({ ...d, [l]: { ...(d[l] ?? {}), [k]: v } }));
    else
      setPDraft((d) => {
        const forLang = { ...(d.texts[l] ?? {}), [k]: v };
        if (!v) delete forLang[k];
        return { ...d, texts: { ...d.texts, [l]: forLang } };
      });
  };
  const keys = i18n.keys.filter((k) => !filter || k.includes(filter) || (texts[lang]?.[k] || placeholder(lang, k)).toLowerCase().includes(filter.toLowerCase()));
  const profileTextCount = Object.values(pDraft.texts).reduce((n, t) => n + Object.keys(t).length, 0);
  const o = pDraft.settings;

  /** Row style: grey = follows "ทั่วไป", green = this profile's own value. */
  const cls = (k: ProfileSettingKey) => (isGlobal ? '' : o[k] !== undefined ? 'is-override' : 'is-inherited');
  const inheritLabel = (text: string) => `ตาม “ทั่วไป” (${text})`;

  return (
    <div className="page">
      <div className="page-head">
        <h1>ตั้งค่าแอปภาคสนาม</h1>
        <span className="muted small">ตั้งค่ากลางที่ “ทั่วไป” แล้วตั้งเฉพาะรูปแบบที่ต่างจริง พนักงานภาคสนามแก้ส่วนนี้ไม่ได้</span>
      </div>
      {msg && <p className={`banner ${msg.ok ? 'banner-ok' : 'banner-bad'}`}>{msg.text}</p>}

      <section className="card section profiles-bar">
        <div className="profiles-tabs" role="tablist" aria-label="รูปแบบการถ่าย">
          {profiles.map((p) => (
            <button key={p.id} role="tab" aria-selected={p.id === profileId} className={`btn btn-sm ${p.id === profileId ? 'btn-primary' : ''}`} onClick={() => void switchProfile(p.id)}>
              {p.name} <span className="profile-count">{p.user_count} คน</span>
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <div className="seg" role="radiogroup" aria-label="โหมด">
            <button role="radio" aria-checked={mode === 'basic'} className={mode === 'basic' ? 'is-on' : ''} onClick={() => setMode('basic')}>พื้นฐาน</button>
            <button role="radio" aria-checked={mode === 'detail'} className={mode === 'detail' ? 'is-on' : ''} onClick={() => setMode('detail')}>ละเอียด</button>
          </div>
        </div>
        <span className="small muted">
          {isGlobal
            ? 'ค่ากลาง: ทุกรูปแบบใช้ค่านี้ ยกเว้นที่ตั้งเฉพาะไว้ในแท็บของรูปแบบนั้น'
            : `ช่องสีเทา = ใช้ค่าจาก “ทั่วไป” · ช่องสีเขียว = ตั้งเฉพาะ “${profile?.name ?? ''}”`}
        </span>
      </section>

      <div className="split">
        <div className="split-main">
          <section className="card section">
            <h2>พื้นฐาน{isGlobal ? '' : ` · ${profile?.name ?? ''}`}</h2>
            <div className="form-grid profile-settings">
              <label className={`field ${cls('defaultLanguage')}`}>
                <span>ภาษาเริ่มต้นของแอป</span>
                {isGlobal ? (
                  <select className="input" value={settings.defaultLanguage} onChange={(e) => void saveSettings({ defaultLanguage: e.target.value })}>
                    {i18n.languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                  </select>
                ) : (
                  <select className="input" value={o.defaultLanguage ?? ''} onChange={(e) => setOverride('defaultLanguage', e.target.value || undefined)}>
                    <option value="">{inheritLabel(langName(settings.defaultLanguage))}</option>
                    {i18n.languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                  </select>
                )}
              </label>

              <label className={`field ${cls('imageDisplayEdge')}`}>
                <span>ความละเอียดรูป (ด้านยาว) · ขั้นตอนที่ตั้งเองที่หน้า “ขั้นตอนการถ่าย” ใช้ค่านั้นก่อน</span>
                {isGlobal ? (
                  <select className="input" value={settings.imageDisplayEdge} onChange={(e) => void saveSettings({ imageDisplayEdge: Number(e.target.value) })}>
                    {DISPLAY_EDGES.map((n) => <option key={n} value={n}>{n} px</option>)}
                  </select>
                ) : (
                  <select className="input" value={o.imageDisplayEdge ?? ''} onChange={(e) => setOverride('imageDisplayEdge', e.target.value ? Number(e.target.value) : undefined)}>
                    <option value="">{inheritLabel(`${settings.imageDisplayEdge} px`)}</option>
                    {DISPLAY_EDGES.map((n) => <option key={n} value={n}>{n} px{n < 1280 ? ' (ประหยัดเน็ต/Drive)' : ''}</option>)}
                  </select>
                )}
              </label>

              <label className={`field field-wide ${cls('welcomeText')}`}>
                <span>ข้อความต้อนรับ (กล่องข้อความบนหน้าแรก ตอนยังไม่เริ่มชุด){isGlobal ? ' · เว้นว่าง = ไม่แสดง' : ' · เว้นว่าง = ตาม “ทั่วไป”'}</span>
                {isGlobal ? (
                  <textarea className="input" rows={2} maxLength={200} defaultValue={settings.welcomeText} key={`w-${settings.welcomeText}`} onBlur={(e) => e.target.value.trim() !== settings.welcomeText && void saveSettings({ welcomeText: e.target.value })} />
                ) : (
                  <textarea className="input" rows={2} maxLength={200} value={o.welcomeText ?? ''} placeholder={settings.welcomeText || '(ไม่มี)'} onChange={(e) => setOverride('welcomeText', e.target.value || undefined)} />
                )}
              </label>

              <BoolSetting label="ตรวจรูปก่อนไปขั้นถัดไป (ถ่ายเสร็จ → ดูรูป → [ถ่ายใหม่] [ถัดไป])" k="reviewEachPhoto" isGlobal={isGlobal} global={settings.reviewEachPhoto} own={o.reviewEachPhoto} cls={cls('reviewEachPhoto')} onGlobal={(v) => void saveSettings({ reviewEachPhoto: v })} onOwn={(v) => setOverride('reviewEachPhoto', v)} />
              <label className={`field ${cls('doneSound')}`}>
                <span>เสียงหลังกดเสร็จสิ้น (สำเร็จ: ติ๊งๆ “บันทึกเรียบร้อย” · ไม่สำเร็จ: ตื๊ดๆ “ไม่สำเร็จ กรุณาลองใหม่”)</span>
                {isGlobal ? (
                  <select className="input" value={settings.doneSound ?? 'voice'} onChange={(e) => void saveSettings({ doneSound: e.target.value as DoneSound })}>
                    {DONE_SOUNDS.map((v) => <option key={v} value={v}>{DONE_SOUND_LABEL[v]}</option>)}
                  </select>
                ) : (
                  <select className="input" value={o.doneSound ?? ''} onChange={(e) => setOverride('doneSound', (e.target.value || undefined) as DoneSound | undefined)}>
                    <option value="">{inheritLabel(DONE_SOUND_LABEL[settings.doneSound ?? 'voice'])}</option>
                    {DONE_SOUNDS.map((v) => <option key={v} value={v}>{DONE_SOUND_LABEL[v]}</option>)}
                  </select>
                )}
              </label>
              <BoolSetting label="ล็อกแอปด้วย PIN เมื่อไม่มีการใช้งาน (เฉพาะผู้ใช้ที่ตั้ง PIN)" k="pinLockEnabled" isGlobal={isGlobal} global={settings.pinLockEnabled} own={o.pinLockEnabled} cls={cls('pinLockEnabled')} onGlobal={(v) => void saveSettings({ pinLockEnabled: v })} onOwn={(v) => setOverride('pinLockEnabled', v)} />

              <label className={`field ${cls('pinLockMinutes')}`}>
                <span>ล็อกหลังจาก (นาที)</span>
                {isGlobal ? (
                  <input className="input" type="number" min={1} max={240} defaultValue={settings.pinLockMinutes} key={`m-${settings.pinLockMinutes}`} onBlur={(e) => Number(e.target.value) !== settings.pinLockMinutes && void saveSettings({ pinLockMinutes: Number(e.target.value) })} />
                ) : (
                  <input className="input" type="number" min={1} max={240} value={o.pinLockMinutes ?? ''} placeholder={inheritLabel(String(settings.pinLockMinutes))} onChange={(e) => setOverride('pinLockMinutes', e.target.value ? Number(e.target.value) : undefined)} />
                )}
              </label>

              <BoolSetting label="รอให้อ่านป้ายทะเบียนเสร็จก่อนกดเสร็จสิ้น (ไม่แนะนำ)" k="ocrBlocksDone" isGlobal={isGlobal} global={settings.ocrBlocksDone} own={o.ocrBlocksDone} cls={cls('ocrBlocksDone')} disabled={settings.ocrProvider === 'none'} onGlobal={(v) => void saveSettings({ ocrBlocksDone: v })} onOwn={(v) => setOverride('ocrBlocksDone', v)} />
            </div>
            {!isGlobal && mode === 'basic' && profileTextCount > 0 && <p className="small muted">มีข้อความที่ตั้งเฉพาะ {profileTextCount} ข้อ (ดูที่โหมด “ละเอียด”)</p>}
            {!isGlobal && (
              <div className="section-foot">
                <button className="btn btn-primary" disabled={!dirty} onClick={() => void saveProfile()}>บันทึกค่าของ “{profile?.name}”</button>
                <button className="btn" disabled={!dirty} onClick={() => setPDraft(structuredClone(pSaved))}>ยกเลิกการแก้ไข</button>
                <span style={{ flex: 1 }} />
                <button className="btn" onClick={() => void resetProfile()} disabled={Object.keys(pSaved.settings).length === 0 && Object.keys(pSaved.texts).length === 0}>↺ ใช้ค่ากลางของ “ทั่วไป”</button>
              </div>
            )}
          </section>

          {isGlobal && (
            <section className="card section">
              <h2>ใช้ร่วมทุกรูปแบบ</h2>
              <div className="form-grid">
                <label className="field">
                  <span>คำแทนเมื่อไม่ทราบทะเบียน (มีผลกับรอบใหม่)</span>
                  <input className="input" defaultValue={settings.unknownPlateLabel} onBlur={(e) => e.target.value !== settings.unknownPlateLabel && void saveSettings({ unknownPlateLabel: e.target.value })} />
                </label>
                <label className="field">
                  <span>ถือว่ารอบที่ค้างถูกทิ้งไว้หลังจาก (ชั่วโมง)</span>
                  <input className="input" type="number" min={1} defaultValue={settings.abandonAfterHours} onBlur={(e) => Number(e.target.value) !== settings.abandonAfterHours && void saveSettings({ abandonAfterHours: Number(e.target.value) })} />
                </label>
              </div>
            </section>
          )}

          {mode === 'detail' && (
            <section className="card section">
              <div className="section-head">
                <h2>ข้อความในแอป{isGlobal ? '' : ` · ${profile?.name ?? ''}`}</h2>
                <label className="field-inline small">
                  ภาษา
                  <select className="input input-sm" value={lang} onChange={(e) => setLang(e.target.value)}>
                    {i18n.languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} ({l.code})
                      </option>
                    ))}
                  </select>
                </label>
                <input className="input input-sm" type="search" placeholder="ค้นหา…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="ค้นหาข้อความ" />
              </div>
              <p className="small muted">
                {isGlobal ? 'เว้นว่างไว้เพื่อใช้ข้อความเริ่มต้น (ตัวอักษรสีเทา)' : `เว้นว่าง = ใช้ข้อความของ “ทั่วไป” (ตัวอักษรสีเทา) · ช่องที่พิมพ์ = เฉพาะ “${profile?.name ?? ''}”`} ในข้อความความคืบหน้าให้ใช้ {'{current}'} และ {'{total}'}
              </p>
              <div className="i18n-table">
                {keys.map((k) => (
                  <label key={k} className={`i18n-row ${!isGlobal && texts[lang]?.[k] ? 'is-override' : ''}`}>
                    <span className="mono small">{k}</span>
                    <input className="input" value={texts[lang]?.[k] ?? ''} placeholder={placeholder(lang, k)} onChange={(e) => setText(lang, k, e.target.value)} />
                  </label>
                ))}
              </div>
              <div className="section-foot">
                {isGlobal ? (
                  <>
                    <button className="btn btn-primary" onClick={() => void saveGlobalTexts()}>บันทึกข้อความ</button>
                    <button className="btn" onClick={() => setDraft(structuredClone(i18n.overrides))}>ยกเลิกการแก้ไข</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-primary" disabled={!dirty} onClick={() => void saveProfile()}>บันทึกค่าของ “{profile?.name}”</button>
                    <button className="btn" disabled={!dirty} onClick={() => setPDraft(structuredClone(pSaved))}>ยกเลิกการแก้ไข</button>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
        <aside className="split-side">
          <FieldPreview
            steps={workflow.steps}
            overrides={effective.texts}
            languages={i18n.languages}
            fallbackLanguage={settings.fallbackLanguage}
            initialLang={mode === 'detail' ? lang : effective.settings.defaultLanguage}
            welcome={effective.settings.welcomeText}
            key={`${profileId}-${mode === 'detail' ? lang : effective.settings.defaultLanguage}`}
          />
          <p className="small muted">ตัวอย่างของ “{profile?.name ?? 'ทั่วไป'}” อัปเดตทันทีขณะแก้ พนักงานจะยังไม่เห็นจนกว่าจะกดบันทึก</p>
          {me.demo && <p className="small muted">โหมด demo: การแก้ไขมีผลกับฐานข้อมูลทดสอบในเครื่องเท่านั้น</p>}
        </aside>
      </div>
    </div>
  );
}

const DONE_SOUND_LABEL: Record<DoneSound, string> = { voice: 'พูด + เสียงโทน', tone: 'เสียงโทนอย่างเดียว', off: 'ปิดเสียง' };

function BoolSetting(p: {
  label: string;
  k: ProfileSettingKey;
  isGlobal: boolean;
  global: boolean;
  own: boolean | undefined;
  cls: string;
  disabled?: boolean;
  onGlobal(v: boolean): void;
  onOwn(v: boolean | undefined): void;
}) {
  if (p.isGlobal)
    return (
      <label className="checkbox">
        <input type="checkbox" checked={p.global} disabled={p.disabled} onChange={(e) => p.onGlobal(e.target.checked)} />
        {p.label}
      </label>
    );
  return (
    <label className={`field ${p.cls}`}>
      <span>{p.label}</span>
      <select className="input" value={p.own === undefined ? '' : p.own ? 'on' : 'off'} disabled={p.disabled} onChange={(e) => p.onOwn(e.target.value === '' ? undefined : e.target.value === 'on')}>
        <option value="">ตาม “ทั่วไป” ({onOff(p.global)})</option>
        <option value="on">เปิด</option>
        <option value="off">ปิด</option>
      </select>
    </label>
  );
}
