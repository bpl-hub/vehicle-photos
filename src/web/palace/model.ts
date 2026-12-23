import type { PalaceAlertKey, PalaceBacklog, PalaceGauge, PalaceLight } from '../../shared/palace';

/** What the 12 rooms say. Used by the 3D scene and by the plain list shown when 3D cannot run. */

export interface DaySummary {
  date: string;
  total: number;
  missing: number;
  /** null when the follow-up numbers were not loaded. */
  follow: number | null;
}
export interface PalaceData {
  light: PalaceLight | null;
  backlog: PalaceBacklog | null;
  summary: DaySummary | null;
  /** Server clock now (UTC ms). */
  now: number;
}
export type Level = 0 | 1 | 2;
export interface PalaceItem {
  k: string;
  /** Subject. */
  n: string;
  /** Value on the sign. */
  v: string;
  /** Unit after the value. */
  u: string;
  /** 0 normal (green), 1 look (orange), 2 urgent (red). */
  l: Level;
  /** Sentence on the card. */
  t: string;
  /** Where to see it in the scene. */
  see: string;
}

const NONE = '—';
const NOT_LOADED = 'ยังไม่มีข้อมูล';
const over = (v: number, a: number, b: number): Level => (v >= b ? 2 : v >= a ? 1 : 0);
const gaugeLevel = (g: PalaceGauge | null | undefined): Level => over(g?.level ?? 0, 70, 90);
const pct = (g: PalaceGauge | null | undefined) => (g ? `${g.pct}%` : NONE);

export const ALERT_TEXT: Record<PalaceAlertKey, string> = {
  drive: 'Drive ใกล้เต็ม',
  d1_read: 'D1 แถวอ่านใกล้เต็ม',
  d1_write: 'D1 แถวเขียนใกล้เต็ม',
  ocr_down: 'คอม OCR ดับ',
};

export function agoText(now: number, at: number): string {
  const min = Math.floor((now - at) / 60_000);
  return min < 1 ? 'เมื่อกี้' : min < 60 ? `${min} นาทีที่แล้ว` : `${Math.floor(min / 60)} ชม.ที่แล้ว`;
}

export const followUp = (b: PalaceBacklog) => b.pmd + b.aaa + b.customer;

/** "ดูสรุปวันนี้": only kept on this screen, never sent anywhere. */
export const summaryOf = (l: PalaceLight, b: PalaceBacklog | null): DaySummary => ({ date: l.date, total: l.total, missing: l.missing, follow: b && followUp(b) });

/** The summary while it is still about today. */
export const currentSummary = (d: Pick<PalaceData, 'light' | 'summary'>) => (d.summary && (!d.light || d.light.date === d.summary.date) ? d.summary : null);

export function palaceItems(d: PalaceData): PalaceItem[] {
  const { light: L, backlog: B, now } = d;
  const s = currentSummary(d);
  const days = B ? ` · ${B.days} วันล่าสุด` : '';
  const down = !!L?.alerts.includes('ocr_down');
  const d1 = L?.d1;
  const d1Worst = [d1?.read, d1?.write].reduce<PalaceGauge | null>((m, g) => (g && (!m || g.pct > m.pct) ? g : m), null);
  const ago = !L ? NONE : L.lastSetAt == null ? 'ยังไม่มี' : agoText(now, L.lastSetAt);
  const item = (k: string, n: string, v: string | number, u: string, l: Level, t: string, see: string): PalaceItem => ({ k, n, v: String(v), u, l, t, see });
  return [
    item('throne', 'ชุดรูปวันนี้', L?.total ?? NONE, 'ชุด', 0, L ? `${L.total} ชุด · ครบ ${L.complete} · ขาดรูป ${L.missing}` : NOT_LOADED, 'ป้ายข้างบัลลังก์ ขยับทุกครั้งที่มีชุดใหม่'),
    item('library', 'คิว OCR', L?.ocrWaiting ?? NONE, 'รออ่าน', down ? 2 : over(L?.ocrWaiting ?? 0, 10, 25),
      L ? `รออ่าน ${L.ocrWaiting} ชุด · คอม OCR ออนไลน์ ${L.ocrOnline}/${L.ocrComputers}` : NOT_LOADED, 'กองหนังสือสูงตามคิว คิวหมดเมื่อไรโซ่วซิงนั่งจิบชา'),
    item('gate', 'ชุดใหม่', ago, '', 0, !L ? NOT_LOADED : L.lastSetAt == null ? 'วันนี้ยังไม่มีชุดเข้ามา' : `ชุดล่าสุดเข้ามา ${ago}`, 'ม้วนสารลอยเข้าวังทุกครั้งที่มีชุดใหม่ ถ้ากวนอูอยู่ที่ประตูจะขี่ม้าไปส่งเอง'),
    item('office', 'สถานะงาน', B ? followUp(B) : NONE, 'ตามต่อ', B ? over(followUp(B), 30, 60) : 0,
      B ? `อยู่ระหว่าง PMD ตรวจสอบ ${B.pmd} · รอตีกลับ AAA ${B.aaa} · รอตีกลับให้ลูกค้า ${B.customer} · ยังไม่ระบุ ${B.none}${days}` : NOT_LOADED, 'แฟ้ม 3 กองหน้ากระดาน ส้ม = PMD ฟ้า = AAA ม่วง = ลูกค้า'),
    item('meeting', 'การตรวจสอบ', B?.unmatched ?? NONE, 'จับคู่ไม่ได้', over(B?.unmatched ?? 0, 1, 10), B ? `จับคู่ได้ ${B.matched} · จับคู่ไม่ได้ ${B.unmatched}${days}` : NOT_LOADED, 'กระดานหลังโต๊ะประชุม เขียว = ได้ แดง = ไม่ได้'),
    item('studio', 'ไม่มีทะเบียน', B?.noPlate ?? NONE, 'ชุด', over(B?.noPlate ?? 0, 5, 20), B ? `ยังไม่มีเลขทะเบียน ${B.noPlate} ชุด${days}` : NOT_LOADED, 'ผ้าใบเปล่าพิงไว้ 1 แผ่นต่อ 1 ชุด (สูงสุด 14)'),
    item('kitchen', 'Google Drive', pct(L?.drive), L?.drive ? 'ใช้ไป' : '', gaugeLevel(L?.drive), L?.drive ? `ใช้พื้นที่ไป ${pct(L.drive)}` : NOT_LOADED, 'โอ่งข้าว ข้าวสูงตามพื้นที่ที่ใช้ เกิน 90% ข้าวล้น'),
    item('pharmacy', 'ฐานข้อมูล D1', d1 && !d1.connected ? 'ยังไม่ได้เชื่อม' : pct(d1Worst), d1Worst ? 'วันนี้' : '', Math.max(gaugeLevel(d1?.read), gaugeLevel(d1?.write)) as Level,
      d1 && !d1.connected ? 'ยังไม่ได้เชื่อมสถิติ Cloudflare ดูวิธีที่เมนู Google Drive หัวข้อการแจ้งเตือน' : d1Worst ? `โควตาวันนี้ แถวอ่าน ${pct(d1?.read)} · แถวเขียน ${pct(d1?.write)}` : NOT_LOADED, 'เตายา ไฟแรงขึ้นเมื่อใช้โควตาเยอะ'),
    item('armory', 'แจ้งเตือน', L ? L.alerts.length || 'ปกติ' : NONE, L?.alerts.length ? 'เรื่อง' : '', L?.alerts.length ? 2 : 0,
      L ? L.alerts.map((k) => ALERT_TEXT[k]).join(' · ') || 'ไม่มีเรื่องด่วน' : NOT_LOADED, 'หอโคมข้างโรงอาวุธติดไฟแดง และกวนอูมาตีกลอง'),
    item('yard', 'ออนไลน์', L?.online ?? NONE, 'คน', 0, L ? `กำลังใช้งานอยู่ ${L.online} คน (ไม่แสดงชื่อ)` : NOT_LOADED, 'โคมลอยเหนือลานวัง 1 ดวงต่อ 1 คน (สูงสุด 14)'),
    item('bedroom', 'ส่งออกไฟล์', L?.exports ?? NONE, 'ครั้ง', 0, L ? `วันนี้ส่งออกไฟล์ ${L.exports} ครั้ง` : NOT_LOADED, 'กองม้วนเอกสาร ส่งออกแต่ละครั้งฉางเอ๋อขี่กระต่ายหยกเอาไปส่ง'),
    item('tea', 'ปิดยอด', s ? 'สรุปแล้ว' : 'ยังไม่สรุป', '', 0,
      s ? `สรุปวันนี้ ${s.total} ชุด · ขาดรูป ${s.missing} · ค้างตามต่อ ${s.follow ?? NONE}` : 'ยังไม่ได้ดูสรุปวันนี้', 'กระดานในศาลา ดูสรุปแล้วเทพมาจิบชาฉลองกัน (แค่ดู ไม่ล็อก ไม่บันทึก)'),
  ];
}

export interface Changes {
  newSets: number;
  exported: boolean;
  alarm: boolean;
  queueDone: boolean;
}
/** Scene events come from the difference between two answers of the same day. */
export function changes(prev: PalaceLight | null, next: PalaceLight): Changes {
  const p = prev?.date === next.date ? prev : null;
  return {
    newSets: p ? Math.min(3, Math.max(0, next.total - p.total)) : 0,
    exported: !!p && next.exports > p.exports,
    alarm: next.alerts.some((k) => !prev?.alerts.includes(k)),
    queueDone: !!prev && prev.ocrWaiting > 0 && next.ocrWaiting === 0,
  };
}
