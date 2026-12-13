import { useState } from 'react';
import {
  BUILTIN_PRESETS,
  SCAN_CHARSETS,
  checkScan,
  effectiveScan,
  newScanRule,
  ruleSummary,
  type ScanConfig,
  type ScanFormat,
  type ScanRule,
} from '../../shared/scan';

/**
 * Idea I: settings of "สแกนโค้ดก่อนถ่าย" inside a parcel-label step card (approved mockup:
 * docs/ideas/i-scan-step/settings-desktop.jpg). Rule sets ("ชุดกฎ") are shared by all
 * profiles: a step linked to one follows it; "คัดลอก" makes the step's own copy.
 */

const FORMATS: [ScanFormat, string][] = [
  ['code128', 'บาร์โค้ด Code128'],
  ['qr', 'QR code'],
  ['ean', 'EAN/UPC'],
  ['code39', 'Code39'],
];

export function ScanSettings({
  cfg,
  onChange,
  presets,
  onSavePresets,
}: {
  cfg: ScanConfig;
  onChange: (next: ScanConfig) => void;
  presets: Record<string, ScanRule[]>;
  /** Save the whole set of rule sets (server). */
  onSavePresets: (next: Record<string, ScanRule[]>) => Promise<void>;
}) {
  const [pick, setPick] = useState('');
  const [newName, setNewName] = useState('');
  const [test, setTest] = useState('');
  const [busy, setBusy] = useState(false);
  const all = { ...BUILTIN_PRESETS, ...presets };
  const set = (patch: Partial<ScanConfig>) => onChange({ ...cfg, ...patch });
  const linkedRules = cfg.preset ? all[cfg.preset] : undefined;
  const dirty = !!linkedRules && JSON.stringify(linkedRules) !== JSON.stringify(cfg.rules);
  const setRules = (rules: ScanRule[]) => set({ rules });
  const eff = effectiveScan({ ...cfg, preset: undefined }, null);
  const tested = test ? checkScan(test, eff) : null;

  async function savePresets(next: Record<string, ScanRule[]>) {
    setBusy(true);
    try {
      await onSavePresets(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scan-settings">
      <div className="scan-sec">ชุดกฎ (บันทึกและเรียกใช้ซ้ำได้)</div>
      <div className="scan-presetbar">
        <span className="small muted">เรียกใช้ชุดกฎ</span>
        <select className="input input-sm" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">— เลือกชุดกฎ —</option>
          {Object.keys(all).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button type="button" className="btn btn-sm" disabled={!pick} title="แก้ชุดที่เดียว ทุกขั้นตอนที่ใช้ชุดนี้เปลี่ยนตาม" onClick={() => set({ preset: pick, rules: structuredClone(all[pick]) })}>
          ใช้แบบผูกกับชุด
        </button>
        <button type="button" className="btn btn-sm" disabled={!pick} title="คัดลอกค่ามาแก้ได้อิสระ ไม่กระทบที่อื่น" onClick={() => set({ preset: undefined, rules: structuredClone(all[pick]) })}>
          คัดลอกมาแก้เอง
        </button>
        <button
          type="button"
          className="btn btn-sm btn-danger"
          disabled={!pick || !!BUILTIN_PRESETS[pick] || busy}
          onClick={async () => {
            if (!confirm(`ลบชุดกฎ “${pick}”? ขั้นตอนที่ผูกไว้จะใช้สำเนากฎล่าสุดของตัวเองต่อ`)) return;
            const next = { ...presets };
            delete next[pick];
            await savePresets(next);
            if (cfg.preset === pick) set({ preset: undefined });
            setPick('');
          }}
        >
          ลบชุด
        </button>
        <span className="scan-break" />
        <input className="input input-sm" placeholder="ตั้งชื่อชุดกฎนี้ เช่น พัสดุขาเข้า" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={!newName.trim() || busy}
          onClick={async () => {
            const n = newName.trim();
            if (all[n] && !confirm(`มีชุดกฎ “${n}” อยู่แล้ว บันทึกทับ? ทุกขั้นตอนที่ผูกกับชุดนี้จะเปลี่ยนตาม`)) return;
            await savePresets({ ...presets, [n]: cfg.rules });
            set({ preset: n });
            setNewName('');
          }}
        >
          บันทึกการตั้งค่าเป็นชุดใหม่
        </button>
      </div>
      <div className="scan-linkbar small">
        {cfg.preset ? (
          <>
            🔗 ผูกกับชุดกฎ <b>{cfg.preset}</b>{' '}
            {dirty ? (
              <>
                · <b>มีการแก้ไขที่ยังไม่บันทึก</b> ถ้าบันทึกทับ จะมีผลกับทุกขั้นตอนที่ใช้ชุดนี้{' '}
                {!BUILTIN_PRESETS[cfg.preset] && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={async () => {
                      if (!confirm(`บันทึกทับชุดกฎ “${cfg.preset}”? ทุกขั้นตอนที่ผูกกับชุดนี้จะเปลี่ยนตามทันที`)) return;
                      await savePresets({ ...presets, [cfg.preset!]: cfg.rules });
                    }}
                  >
                    บันทึกทับชุดนี้
                  </button>
                )}{' '}
                <button type="button" className="btn btn-sm" onClick={() => set({ preset: undefined })}>
                  แยกเป็นสำเนา
                </button>
              </>
            ) : (
              '· แก้ที่ชุดนี้ที่เดียว ทุกขั้นตอนที่ผูกไว้เปลี่ยนตาม'
            )}
          </>
        ) : (
          'ใช้ค่าของขั้นตอนนี้เอง (ไม่ผูกกับชุดไหน)'
        )}
      </div>

      <div className="scan-sec">1) อ่านโค้ดชนิดไหน</div>
      <div className="scan-checks">
        {FORMATS.map(([f, label]) => (
          <label key={f} className="checkbox">
            <input
              type="checkbox"
              checked={cfg.formats.includes(f)}
              onChange={(e) => set({ formats: e.target.checked ? [...cfg.formats, f] : cfg.formats.filter((x) => x !== f).length ? cfg.formats.filter((x) => x !== f) : cfg.formats })}
            />{' '}
            {label}
          </label>
        ))}
      </div>

      <div className="scan-sec">2) กฎล็อกรูปแบบ</div>
      <p className="small muted">
        สแกนติดเมื่อ <b>ตรงกับกฎอย่างน้อย 1 ข้อ</b> อะไรที่ไม่ตรงกฎไหนเลย ถือว่าสแกนผิดทันที ถ้าไม่มีกฎเลย จะรับทุกค่า
      </p>
      {cfg.rules.map((r, i) => {
        const up = (patch: Partial<ScanRule>) => setRules(cfg.rules.map((x, j) => (j === i ? { ...x, ...patch } : x)));
        return (
          <div key={i} className="scan-rule">
            <div className="scan-rule-h">
              <span className="pill">กฎ</span>
              <input className="input input-sm" value={r.name} placeholder="ชื่อกฎ (ไว้ดูเอง)" onChange={(e) => up({ name: e.target.value })} />
              <select className="input input-sm" value={r.mode} onChange={(e) => up({ mode: e.target.value as ScanRule['mode'] })}>
                <option value="simple">ตั้งแบบง่าย</option>
                <option value="regex">Regex</option>
              </select>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setRules(cfg.rules.filter((_, j) => j !== i))}>
                ลบ
              </button>
            </div>
            {r.mode === 'regex' ? (
              <input className="input input-sm mono" value={r.regex} placeholder="เช่น ^TH[0-9A-Z]{12}$" onChange={(e) => up({ regex: e.target.value })} />
            ) : (
              <div className="scan-grid4">
                <label className="field">
                  <span>เลขนำหน้า (คั่นหลายค่าด้วย ,)</span>
                  <input className="input input-sm" value={r.prefixes} placeholder="เช่น TH หรือ TH,FL" onChange={(e) => up({ prefixes: e.target.value })} />
                </label>
                <label className="field">
                  <span>ลงท้ายด้วย</span>
                  <input className="input input-sm" value={r.suffix} onChange={(e) => up({ suffix: e.target.value })} />
                </label>
                <label className="field">
                  <span>ยาวรวม ต่ำสุด–สูงสุด</span>
                  <span className="scan-minmax">
                    <input className="input input-sm" type="number" min={0} value={r.min || ''} placeholder="0" onChange={(e) => up({ min: Number(e.target.value) || 0 })} />
                    <input className="input input-sm" type="number" min={0} value={r.max || ''} placeholder="∞" onChange={(e) => up({ max: Number(e.target.value) || 0 })} />
                  </span>
                </label>
                <label className="field">
                  <span>ตัวอักษรหลังเลขนำ</span>
                  <select className="input input-sm" value={r.charset} onChange={(e) => up({ charset: e.target.value as ScanRule['charset'] })}>
                    {Object.entries(SCAN_CHARSETS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="btn btn-sm" onClick={() => setRules([...cfg.rules, newScanRule({ name: `กฎที่ ${cfg.rules.length + 1}` })])}>
        + เพิ่มกฎ
      </button>
      <div className="scan-checks">
        <span className="small muted">ก่อนตรวจ</span>
        <Check label="ตัดช่องว่างหัวท้าย" v={cfg.trim} on={(trim) => set({ trim })} />
        <Check label="แปลงเป็นตัวพิมพ์ใหญ่" v={cfg.upper} on={(upper) => set({ upper })} />
      </div>
      <div className="scan-test">
        <div className="small">
          <b>{cfg.rules.length ? 'ผ่านถ้าตรงข้อใดข้อหนึ่ง:' : 'ไม่มีกฎ รับทุกค่า'}</b>
          {cfg.rules.map((r, i) => (
            <div key={i}>
              • {r.name || 'ไม่มีชื่อ'}: {ruleSummary(r)}
            </div>
          ))}
        </div>
        <input className="input input-sm mono" placeholder="ลองพิมพ์ค่าที่ “สแกนได้” เช่น TH01234AB5CD4F" value={test} onChange={(e) => setTest(e.target.value)} />
        {tested && (
          <div className={`small ${tested.ok ? 'scan-pass' : 'scan-fail'}`}>
            {tested.ok ? `ผ่าน สแกนติด → ได้ค่า ${tested.value}${tested.rule ? ` (ตรงกฎ “${tested.rule.name || 'ไม่มีชื่อ'}”)` : ''}` : `ไม่ผ่าน: ${tested.errors.join(' · ')}`}
          </div>
        )}
      </div>

      <div className="scan-sec">3) เมื่อสแกนติด</div>
      <p className="small muted">เลขที่สแกนได้ลงช่อง “เลขพัสดุ” ของชุด</p>
      <div className="scan-checks">
        <Check label="แสดงเลขที่สแกนได้ให้หน้างานเห็น" v={cfg.showNo} on={(showNo) => set({ showNo })} />
        <Check label="เสียงบี๊บ/สั่น" v={cfg.okSound} on={(okSound) => set({ okSound })} />
        <Check label="ไปขั้นถ่ายรูปอัตโนมัติ" v={cfg.autoNext} on={(autoNext) => set({ autoNext })} />
        <label className="field-inline small">
          หน่วงก่อนไปต่อ (มิลลิวินาที)
          <input className="input input-sm" type="number" min={0} max={10000} step={100} value={cfg.delayMs} onChange={(e) => set({ delayMs: Number(e.target.value) || 0 })} />
        </label>
      </div>

      <div className="scan-sec">3.1) ข้ามสแกน และ OCR</div>
      <label className="field-inline small">
        ปุ่ม “ข้ามสแกน ไปถ่ายรูปเลย”
        <select className="input input-sm" value={cfg.skip} onChange={(e) => set({ skip: e.target.value as ScanConfig['skip'] })}>
          <option value="always">แสดงตลอด</option>
          <option value="afterFail">แสดงหลังสแกนไม่ติด/สแกนผิดแล้วเท่านั้น</option>
          <option value="off">ไม่มีปุ่มข้าม</option>
        </select>
      </label>
      <div className="scan-info small">
        <b>OCR ทำงานอย่างไร:</b> สแกนติด (หรือกรอกเองแล้วผ่านกฎ) = ได้เลขแล้ว <b>ไม่ใช้ OCR</b> อ่านเลขจากรูปนี้ · ข้ามสแกน = ถ่ายรูปตามปกติ และ <b>รูปนี้ใช้ OCR อ่านแบบเดิม</b>
      </div>

      <div className="scan-sec">4) เลขซ้ำ</div>
      <div className="scan-grid2">
        <label className="field">
          <span>ตรวจเลขซ้ำแบบไหน</span>
          <select className="input input-sm" value={cfg.dupScope} onChange={(e) => set({ dupScope: e.target.value as ScanConfig['dupScope'] })}>
            <option value="device">ในเครื่องนี้/รอบงานนี้ (เร็วที่สุด ไม่ใช้เน็ต)</option>
            <option value="server">ตรวจกับเซิร์ฟเวอร์ตอนอัปโหลด (ไม่หน่วงการสแกน)</option>
            <option value="both">ทั้งสองแบบ</option>
            <option value="none">ไม่ตรวจ</option>
          </select>
        </label>
        <label className="field">
          <span>ถ้าเจอเลขซ้ำ (ในเครื่อง)</span>
          <select className="input input-sm" value={cfg.dupAction} onChange={(e) => set({ dupAction: e.target.value as ScanConfig['dupAction'] })}>
            <option value="warn">เตือน ให้เลือกไปต่อหรือสแกนใหม่</option>
            <option value="block">ไม่ให้ไปต่อ</option>
          </select>
        </label>
      </div>
      <p className="small muted">ตรวจกับเซิร์ฟเวอร์ = อ่าน 1 แถวต่อชุดตอนอัปโหลด แล้วเตือนหน้างานทีหลังถ้าซ้ำ (หน้างานไม่ต้องรอ)</p>

      <div className="scan-sec">5) เมื่อสแกนไม่ติด</div>
      <div className="scan-grid3">
        <label className="field">
          <span>สแกนผิดติดกันกี่ครั้งถึงเปิดช่องกรอกเองให้ (0 = ไม่เปิดให้เอง)</span>
          <input className="input input-sm" type="number" min={0} max={50} value={cfg.wrongN} onChange={(e) => set({ wrongN: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span>ไม่แจ้งซ้ำค่าเดิมภายใน (วินาที)</span>
          <input className="input input-sm" type="number" min={0} max={60} value={cfg.cooldownS} onChange={(e) => set({ cooldownS: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span>กล้องอ่านโค้ดไม่ได้เลยนาน (วินาที) ถึงจะเตือน</span>
          <input className="input input-sm" type="number" min={1} max={120} value={cfg.unreadS} onChange={(e) => set({ unreadS: Number(e.target.value) || 1 })} />
        </label>
      </div>
      <div className="scan-grid2">
        <label className="field">
          <span>ข้อความ (เคสหลัก): สแกนผิดรูปแบบ ไปโดนโค้ดอื่น</span>
          <input className="input input-sm" value={cfg.msgWrong} onChange={(e) => set({ msgWrong: e.target.value })} />
        </label>
        <label className="field">
          <span>ข้อความ (เคสรอง): กล้องอ่านโค้ดไม่ได้เลย</span>
          <input className="input input-sm" value={cfg.msgUnread} onChange={(e) => set({ msgUnread: e.target.value })} />
        </label>
        <label className="field">
          <span>เสียงเตือน</span>
          <select className="input input-sm" value={cfg.failSound} onChange={(e) => set({ failSound: e.target.value as ScanConfig['failSound'] })}>
            <option value="buzz">ทุ้มสั้น (บัซเซอร์)</option>
            <option value="double">บี๊บคู่</option>
            <option value="descend">เสียงลง</option>
            <option value="none">ไม่มีเสียง</option>
          </select>
        </label>
        <label className="field">
          <span>รูปแบบการแจ้งเตือน</span>
          <select className="input input-sm" value={cfg.failDisplay} onChange={(e) => set({ failDisplay: e.target.value as ScanConfig['failDisplay'] })}>
            <option value="banner">แถบข้อความ (ไม่บังกล้อง สแกนต่อได้)</option>
            <option value="popup">หน้าต่างเด้งกลางจอ (ต้องกดตกลง)</option>
          </select>
        </label>
      </div>
      <div className="scan-checks">
        <Check label="แสดงค่าที่อ่านได้ให้หน้างานดู" v={cfg.showWrong} on={(showWrong) => set({ showWrong })} />
        <Check label="สั่น (ถ้าเครื่องรองรับ)" v={cfg.failVibrate} on={(failVibrate) => set({ failVibrate })} />
      </div>
      <div className="scan-grid2">
        <label className="field">
          <span>กรอกเลขเอง</span>
          <select className="input input-sm" value={cfg.manual} onChange={(e) => set({ manual: e.target.value as ScanConfig['manual'] })}>
            <option value="button">มีปุ่ม “พิมพ์เลขเอง” ให้กดเสมอ</option>
            <option value="auto">เปิดช่องกรอกให้อัตโนมัติเมื่อสแกนไม่ติด</option>
            <option value="always">มีช่องกรอกอยู่ใต้กล้องตลอด</option>
            <option value="off">ไม่ให้กรอกเอง</option>
          </select>
        </label>
        <label className="field">
          <span>ตรวจเลขที่กรอก</span>
          <select className="input input-sm" value={cfg.manualRules ? 'same' : 'none'} onChange={(e) => set({ manualRules: e.target.value === 'same' })}>
            <option value="same">ใช้กฎชุดเดียวกับการสแกน</option>
            <option value="none">ไม่ตรวจกฎ (รับทุกค่า)</option>
          </select>
        </label>
      </div>
      <div className="scan-checks">
        <Check label="ให้กรอก 2 ครั้งเพื่อยืนยัน (กันพิมพ์ผิด)" v={cfg.manualTwice} on={(manualTwice) => set({ manualTwice })} />
        <Check label="ติดเครื่องหมาย “กรอกเอง” ในข้อมูลที่บันทึก" v={cfg.manualFlag} on={(manualFlag) => set({ manualFlag })} />
      </div>

      <div className="scan-sec">6) ตัวช่วยบนหน้าสแกน</div>
      <div className="scan-checks">
        <Check label="ปุ่มไฟฉายและซูม" v={cfg.torchZoom} on={(torchZoom) => set({ torchZoom })} />
        <Check label="กรอบเล็งเปลี่ยนสีตามผล (ขาว → เขียว/แดง)" v={cfg.frameColor} on={(frameColor) => set({ frameColor })} />
        <Check label="ตัวนับและรายการล่าสุด (ย้อนกลับได้)" v={cfg.counter} on={(counter) => set({ counter })} />
      </div>

      <div className="scan-sec">7) หน้าตา (ตกแต่งเท่านั้น ไม่มีผลกับการอ่านโค้ด)</div>
      <div className="scan-grid3">
        <label className="field">
          <span>เส้นสแกน</span>
          <select className="input input-sm" value={cfg.line} onChange={(e) => set({ line: e.target.value as ScanConfig['line'] })}>
            <option value="red">เส้นแดงวิ่ง</option>
            <option value="green">เส้นเขียวเรืองแสง</option>
            <option value="pulse">เส้นกะพริบกลางกรอบ</option>
            <option value="sweep">แถบไล่สีวิ่งลง</option>
            <option value="none">ไม่มีเส้น</option>
          </select>
        </label>
        <label className="field">
          <span>รูปแบบกรอบเล็ง</span>
          <select className="input input-sm" value={cfg.frame} onChange={(e) => set({ frame: e.target.value as ScanConfig['frame'] })}>
            <option value="box">กรอบเต็ม</option>
            <option value="corner">มุม 4 ด้าน</option>
            <option value="round">กรอบมน</option>
          </select>
        </label>
        <label className="field">
          <span>ตัวการ์ตูนในจอ</span>
          <select className="input input-sm" value={cfg.mascot} onChange={(e) => set({ mascot: e.target.value as ScanConfig['mascot'] })}>
            <option value="">ไม่มี</option>
            <option value="fox">🦊 จิ้งจอก (หน้าเปลี่ยนตามผลสแกน)</option>
            <option value="cat">😺 แมว (หน้าเปลี่ยนตามผลสแกน)</option>
            <option value="robot">🤖 หุ่นยนต์ (กระโดด/ส่ายหัว)</option>
            <option value="box">📦 กล่องพัสดุ (กระโดด/ส่ายหัว)</option>
            <option value="elephant">🐘 ช้าง (กระโดด/ส่ายหัว)</option>
          </select>
        </label>
      </div>
    </div>
  );
}

function Check({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} /> {label}
    </label>
  );
}
