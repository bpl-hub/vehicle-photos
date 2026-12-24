import { formatBangkok } from '../../shared/time';
import type { ExportFormat } from '../../shared/exports';
import { api } from '../shared/api';
import { writeImagePdf, type PdfPage } from './pdf';
import { workStatusText } from '../../shared/workstatus';
import type { SetChoice } from '../../shared/choices';
import { matchCheckText } from '../../shared/matchcheck';

export interface ExportSet {
  id: string;
  publicId: string;
  startedAt: number;
  plateDisplay: string;
  barCode?: string | null;
  parcelNo?: string | null;
  workflowId?: string;
  /** "สถานะงาน" code; exported only for profiles with the switch on. */
  workStatus?: string | null;
  /** "การตรวจสอบ" code; exported only for profiles with the switch on. */
  matchCheck?: string | null;
  /** Ticked options (e.g. แพลตฟอร์ม). */
  choices?: SetChoice[];
  operator: { name: string };
  activeCount: number;
  requiredCount: number;
  status: string;
  driveUrl: string | null;
  steps: { id: string; label: string; image: { id: string } | null }[];
}

interface Thumb {
  bytes: ArrayBuffer;
  bitmap: ImageBitmap;
}

export interface ExportResult {
  /** Photos that could not be fetched and were left out. */
  skipped: number;
  remainingToday: number;
}

/** Long edge of the thumbnails put in Excel / PDF files (never full-size photos). */
const THUMB_EDGE = 320;

const statusText = (s: string) => (s === 'finalized' ? 'เสร็จสมบูรณ์' : s === 'open' ? 'กำลังถ่าย' : 'ถูกทิ้งไว้');
const absUrl = (u: string | null) => (!u ? '' : u.startsWith('http') ? u : location.origin + u);

/**
 * Export the chosen sets. The server checks rights and quotas, reserves today's usage and
 * returns the set data; the file itself is built in the browser (no Worker CPU).
 */
export async function exportSets(
  format: ExportFormat,
  setIds: string[],
  profileNames: Record<string, string>,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
  /** Profiles with "ใช้สถานะงาน" on: their sets get the สถานะงาน cell. */
  workStatusProfiles: ReadonlySet<string> = new Set(),
  /** Profiles with "ใช้การตรวจสอบ" on: their sets get the การตรวจสอบ cell. */
  matchCheckProfiles: ReadonlySet<string> = new Set(),
): Promise<ExportResult> {
  const res = await api<{ exportId: string; sets: ExportSet[]; remainingToday: number }>('POST', '/api/admin/exports', { setIds, format });
  const { exportId, sets } = res;
  const stamp = formatBangkok(Date.now()).replace(/[: ]/g, '-');
  if (format === 'csv') {
    download(new Blob(['﻿' + buildCsv(sets, profileNames, workStatusProfiles, matchCheckProfiles)], { type: 'text/csv;charset=utf-8' }), `photo-sets_${stamp}.csv`);
    return { skipped: 0, remainingToday: res.remainingToday };
  }
  const thumbs = await fetchThumbs(exportId, sets, onProgress, signal);
  let skipped = 0;
  for (const s of sets) for (const st of s.steps) if (st.image && !thumbs.has(st.image.id)) skipped++;
  try {
    if (format === 'excel') download(await buildExcel(sets, thumbs, profileNames, skipped, workStatusProfiles, matchCheckProfiles), `photo-sets_${stamp}.xlsx`);
    else download(await buildPdf(sets, thumbs, profileNames, skipped, signal), `photo-sets_${stamp}.pdf`);
  } finally {
    for (const t of thumbs.values()) t.bitmap.close();
  }
  return { skipped, remainingToday: res.remainingToday };
}

/** Fetch every thumbnail, 3 at a time. A photo that fails is skipped, not fatal. */
async function fetchThumbs(exportId: string, sets: ExportSet[], onProgress: (d: number, t: number) => void, signal: AbortSignal) {
  const ids = sets.flatMap((s) => s.steps.flatMap((st) => (st.image ? [st.image.id] : [])));
  const out = new Map<string, Thumb>();
  let done = 0;
  let next = 0;
  onProgress(0, ids.length);
  async function worker() {
    while (next < ids.length) {
      const id = ids[next++];
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      try {
        const r = await fetch(`/api/admin/exports/${exportId}/images/${id}`, { signal });
        if (r.ok) out.set(id, await shrink(await r.blob()));
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
      }
      onProgress(++done, ids.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return out;
}

/** Scale an image down to a small JPEG (keeps files small even when Drive serves a larger copy). */
async function shrink(blob: Blob): Promise<Thumb> {
  const src = await createImageBitmap(blob);
  const scale = Math.min(1, THUMB_EDGE / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(src, 0, 0, w, h);
  src.close();
  const small = await toJpeg(canvas, 0.8);
  return { bytes: await small.arrayBuffer(), bitmap: await createImageBitmap(small) };
}

const toJpeg = (canvas: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('สร้างรูปไม่สำเร็จ'))), 'image/jpeg', q));

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  // The link must be in the document for browsers to honour the file name.
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// ---------- CSV ----------
/** Quote a CSV cell. Cells a spreadsheet would run as a formula get a leading apostrophe. */
export function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** "สถานะงาน" cell: the Thai label, or '' (not set, or the profile has the switch off). */
export function exportWorkStatus(s: ExportSet, workStatusProfiles: ReadonlySet<string>): string {
  return workStatusProfiles.has(s.workflowId ?? 'default') ? workStatusText(s.workStatus) : '';
}

/** "การตรวจสอบ" cell: the Thai label, or '' (not set, or the profile has the switch off). */
export function exportMatchCheck(s: ExportSet, matchCheckProfiles: ReadonlySet<string>): string {
  return matchCheckProfiles.has(s.workflowId ?? 'default') ? matchCheckText(s.matchCheck) : '';
}

/** One column per tick-step name found in these sets (none = the file looks as before). */
export function choiceLabels(sets: ExportSet[]): string[] {
  return [...new Set(sets.flatMap((s) => (s.choices ?? []).map((c) => c.label)))];
}
export function choiceCell(s: ExportSet, label: string): string {
  return (s.choices ?? []).filter((c) => c.label === label).flatMap((c) => c.values).join(', ');
}

export function buildCsv(
  sets: ExportSet[],
  profileNames: Record<string, string>,
  workStatusProfiles: ReadonlySet<string> = new Set(),
  matchCheckProfiles: ReadonlySet<string> = new Set(),
): string {
  const ticks = choiceLabels(sets);
  const head = ['เริ่มรอบ (เวลาไทย)', 'รหัสชุดรูป', 'รูปแบบการถ่าย', 'ทะเบียนรถ', 'เลขบาร์รถ', 'เลขพัสดุ', 'ผู้ถ่าย', ...ticks, 'การตรวจสอบ', 'สถานะงาน', 'จำนวนรูป', 'สถานะ', 'ลิงก์โฟลเดอร์ Drive'];
  const rows = sets.map((s) => [
    formatBangkok(s.startedAt),
    s.publicId,
    profileNames[s.workflowId ?? 'default'] ?? '',
    s.plateDisplay,
    s.barCode ?? '',
    s.parcelNo ?? '',
    s.operator.name,
    ...ticks.map((l) => choiceCell(s, l)),
    exportMatchCheck(s, matchCheckProfiles),
    exportWorkStatus(s, workStatusProfiles),
    `${s.activeCount}/${s.requiredCount}`,
    statusText(s.status),
    absUrl(s.driveUrl),
  ]);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// ---------- Excel ----------
const IMG_W = 160;
const IMG_H = 120;

async function buildExcel(
  sets: ExportSet[],
  thumbs: Map<string, Thumb>,
  profileNames: Record<string, string>,
  skipped: number,
  workStatusProfiles: ReadonlySet<string>,
  matchCheckProfiles: ReadonlySet<string>,
): Promise<Blob> {
  const mod: any = await import('exceljs/dist/exceljs.min.js');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Vehicle Photos';
  wb.created = new Date();
  const ws = wb.addWorksheet('ชุดรูป', { views: [{ state: 'frozen', ySplit: 1 }] });
  // One image column per step label (sets may come from different workflow versions).
  const stepLabels: string[] = [];
  for (const s of sets) for (const st of s.steps) if (!stepLabels.includes(st.label)) stepLabels.push(st.label);
  const ticks = choiceLabels(sets);
  const fixed = ['เริ่มรอบ (เวลาไทย)', 'รหัสชุดรูป', 'รูปแบบการถ่าย', 'ทะเบียนรถ', 'เลขบาร์รถ', 'เลขพัสดุ', 'ผู้ถ่าย', ...ticks, 'การตรวจสอบ', 'สถานะงาน', 'จำนวนรูป', 'สถานะ'];
  const widths = [22, 14, 16, 24, 14, 18, 20, ...ticks.map(() => 20), 14, 22, 10, 12];
  ws.columns = [
    ...fixed.map((h, i) => ({ header: h, key: `c${i}`, width: widths[i] })),
    ...stepLabels.map((h) => ({ header: h, key: `s:${h}`, width: IMG_W / 7 + 2 })),
    { header: 'โฟลเดอร์ Drive', key: 'drive', width: 18 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).alignment = { vertical: 'middle' };

  sets.forEach((s, r) => {
    const rowIndex = r + 2;
    const row = ws.getRow(rowIndex);
    row.values = [
      formatBangkok(s.startedAt),
      s.publicId,
      profileNames[s.workflowId ?? 'default'] ?? '',
      s.plateDisplay,
      s.barCode ?? '',
      s.parcelNo ?? '',
      s.operator.name,
      ...ticks.map((l) => choiceCell(s, l)),
      exportMatchCheck(s, matchCheckProfiles),
      exportWorkStatus(s, workStatusProfiles),
      `${s.activeCount}/${s.requiredCount}`,
      statusText(s.status),
    ];
    row.height = IMG_H * 0.75 + 6; // points
    row.alignment = { vertical: 'middle', wrapText: true };
    if (s.driveUrl) row.getCell(fixed.length + stepLabels.length + 1).value = { text: 'เปิดโฟลเดอร์', hyperlink: absUrl(s.driveUrl) };
    for (const st of s.steps) {
      const t = st.image && thumbs.get(st.image.id);
      if (!t) continue;
      const scale = Math.min(IMG_W / t.bitmap.width, IMG_H / t.bitmap.height);
      const imageId = wb.addImage({ buffer: t.bytes, extension: 'jpeg' });
      const col = fixed.length + stepLabels.indexOf(st.label);
      ws.addImage(imageId, {
        tl: { col: col + 0.05, row: rowIndex - 1 + 0.05 },
        ext: { width: Math.round(t.bitmap.width * scale), height: Math.round(t.bitmap.height * scale) },
        editAs: 'oneCell',
      });
    }
  });
  if (skipped > 0) ws.getRow(sets.length + 3).values = [`ข้าม ${skipped} รูปที่ดึงไม่ได้`];

  const out = await wb.xlsx.writeBuffer();
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- PDF ----------
/*
 * A4 portrait, 3 sets per page. Each page is drawn on a canvas with the device's own Thai
 * font (vowels and tone marks placed correctly, no font download) and saved as one JPEG
 * page; the Drive links stay clickable as link areas on top.
 */
const PW = 1240; // A4 at 150 dpi
const PH = 1754;
const PER_PAGE = 3;
const FONT = `system-ui, 'Noto Sans Thai', 'Leelawadee UI', Thonburi, Tahoma, sans-serif`;

async function buildPdf(sets: ExportSet[], thumbs: Map<string, Thumb>, profileNames: Record<string, string>, skipped: number, signal: AbortSignal): Promise<Blob> {
  const pageCount = Math.max(1, Math.ceil(sets.length / PER_PAGE));
  const stamp = formatBangkok(Date.now());
  const pages: PdfPage[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = PH;
  const g = canvas.getContext('2d')!;
  for (let p = 0; p < pageCount; p++) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, PW, PH);
    g.textBaseline = 'top';
    g.fillStyle = '#4a5056';
    g.font = `22px ${FONT}`;
    g.fillText(`ชุดรูป · ส่งออก ${stamp} · ${sets.length} ชุด`, 60, 50);
    const pageLabel = `หน้า ${p + 1}/${pageCount}`;
    g.fillText(pageLabel, PW - 60 - g.measureText(pageLabel).width, 50);
    const links: PdfPage['links'] = [];
    const top = 100;
    const gap = 20;
    const bh = (PH - top - 80 - gap * (PER_PAGE - 1)) / PER_PAGE;
    sets.slice(p * PER_PAGE, (p + 1) * PER_PAGE).forEach((s, i) => {
      const link = drawBlock(g, s, thumbs, profileNames, 60, top + i * (bh + gap), PW - 120, bh);
      if (link) links.push(link);
    });
    if (p === pageCount - 1 && skipped > 0) {
      g.fillStyle = '#8a6418';
      g.font = `22px ${FONT}`;
      g.fillText(`ข้าม ${skipped} รูปที่ดึงไม่ได้`, 60, PH - 60);
    }
    const jpeg = await toJpeg(canvas, 0.85);
    pages.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: PW, height: PH, links });
  }
  return writeImagePdf(pages);
}

function fitText(g: CanvasRenderingContext2D, text: string, maxW: number) {
  if (g.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function drawBlock(
  g: CanvasRenderingContext2D,
  s: ExportSet,
  thumbs: Map<string, Thumb>,
  profileNames: Record<string, string>,
  x: number,
  y: number,
  w: number,
  h: number,
): PdfPage['links'][number] | null {
  g.strokeStyle = '#d8dcd6';
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  const pad = 24;
  const ix = x + pad;
  const iw = w - pad * 2;
  g.textBaseline = 'top';
  // Plate on the left, bar code on the right.
  g.font = `bold 30px ${FONT}`;
  const bar = s.barCode ? `บาร์ ${s.barCode}` : '';
  const barW = bar ? g.measureText(bar).width : 0;
  g.fillStyle = '#23272b';
  if (bar) g.fillText(bar, ix + iw - barW, y + pad);
  g.font = `bold 36px ${FONT}`;
  g.fillText(fitText(g, s.plateDisplay, iw - barW - 30), ix, y + pad - 4);
  g.font = `22px ${FONT}`;
  g.fillStyle = '#4a5056';
  const meta = [
    s.publicId,
    profileNames[s.workflowId ?? 'default'],
    formatBangkok(s.startedAt),
    `ผู้ถ่าย: ${s.operator.name}`,
    ...(s.parcelNo ? [`พัสดุ ${s.parcelNo}`] : []),
    ...(s.choices ?? []).map((c) => `${c.label}: ${c.values.join(', ')}`),
    `${s.activeCount}/${s.requiredCount} รูป`,
    statusText(s.status),
  ]
    .filter(Boolean)
    .join(' · ');
  g.fillText(fitText(g, meta, iw), ix, y + pad + 48);

  // Thumbnails: one cell per step, in a single row.
  const areaTop = y + pad + 92;
  const areaH = h - pad * 2 - 92 - 40;
  const n = Math.max(1, s.steps.length);
  const cg = 12;
  const cw = (iw - cg * (n - 1)) / n;
  const imgH = areaH - 30;
  s.steps.forEach((st, k) => {
    const cx = ix + k * (cw + cg);
    const t = st.image && thumbs.get(st.image.id);
    g.fillStyle = '#eef0ed';
    g.fillRect(cx, areaTop, cw, imgH);
    if (t) {
      const sc = Math.min(cw / t.bitmap.width, imgH / t.bitmap.height);
      const dw = t.bitmap.width * sc;
      const dh = t.bitmap.height * sc;
      g.drawImage(t.bitmap, cx + (cw - dw) / 2, areaTop + (imgH - dh) / 2, dw, dh);
    } else {
      g.fillStyle = '#6b7178';
      g.font = `20px ${FONT}`;
      const msg = st.image ? 'ดึงรูปไม่ได้' : 'ไม่มีรูป';
      g.fillText(msg, cx + (cw - g.measureText(msg).width) / 2, areaTop + imgH / 2 - 10);
    }
    g.fillStyle = '#23272b';
    g.font = `20px ${FONT}`;
    g.fillText(fitText(g, st.label, cw), cx, areaTop + imgH + 6);
  });

  const url = absUrl(s.driveUrl);
  if (!url) return null;
  g.fillStyle = '#3e6650';
  g.font = `20px ${FONT}`;
  const text = fitText(g, `เปิดโฟลเดอร์ Drive: ${url}`, iw);
  const ty = y + h - pad - 22;
  g.fillText(text, ix, ty);
  return { x: ix, y: ty - 4, w: Math.min(iw, g.measureText(text).width), h: 30, url };
}
