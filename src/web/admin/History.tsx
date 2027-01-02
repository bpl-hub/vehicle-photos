import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../shared/api';
import { formatBangkok, isValidTimeString } from '../../shared/time';
import type { SavedFilter, SetListResponse, SetRow } from '../../shared/types';
import { DateRangePicker, type DateRange } from './DateRangePicker';
import { useMe, useToday } from './context';
import { HistoryBanner, TodayCards } from './Hongya';
import { exportSets } from './exports';
import { EXPORT_FORMAT_LABELS, type ExportFormat, type ExportStatus } from '../../shared/exports';
import { ocrSourceLabel } from './OcrPage';
import { photoBaseName, photoFileName, savePhotos } from './savephotos';
import { RefreshButton } from '../shared/RefreshButton';
import { WORK_STATUSES, WORK_STATUS_LABELS, WORK_STATUS_NONE_LABEL, isWorkStatus } from '../../shared/workstatus';
import { MAX_CHOICE_LENGTH, editableValue, type SetChoice } from '../../shared/choices';
import { MATCH_CHECKS, MATCH_CHECK_LABELS, isMatchCheck } from '../../shared/matchcheck';
import { RETURN_SOON_DAYS, returnDue } from '../../shared/returndue';

type Dir = 'first' | 'next' | 'prev' | 'last';

const STATUS_TH: Record<string, string> = { finalized: 'เสร็จสมบูรณ์', open: 'กำลังถ่าย', abandoned: 'ถูกทิ้งไว้' };
const OCR_STATUS_TH: Record<string, string> = { none: 'ยังไม่เริ่ม', disabled: 'ปิดอยู่', pending: 'รออ่าน', waiting_local: 'รอคอม Local OCR', waiting_quota: 'พักไว้ (Vision เต็ม)', done: 'อ่านแล้ว', failed: 'อ่านไม่สำเร็จ', skipped: 'ข้าม (แก้มือแล้ว)' };
const PLATE_SRC_TH: Record<string, string> = { none: 'ยังไม่มี', ocr: 'OCR', manual: 'ผู้ดูแลแก้ไข' };

export function History() {
  const me = useMe();
  const today = useToday();
  useEffect(() => void today.refresh(), [today.refresh]);
  const [range, setRange] = useState<DateRange | null>({ start: me.today, end: me.today });
  const [startTime, setStartTime] = useState('00:00:00');
  const [endTime, setEndTime] = useState('23:59:59');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('finalized');
  const [visibility, setVisibility] = useState('normal');
  /** Filters: capture profile ("รูปแบบการถ่าย") and the person who took the set. */
  /** Ticked capture profiles (OR); none ticked = every profile. */
  const [workflowIds, setWorkflowIds] = useState<string[]>([]);
  const [operatorId, setOperatorId] = useState('');
  const [plateFilter, setPlateFilter] = useState('');
  /** "สถานะงาน" filter: '' = all, 'none' = not set yet, or a status code. */
  const [workStatusFilter, setWorkStatusFilter] = useState('');
  const [matchCheckFilter, setMatchCheckFilter] = useState('');
  /** Tick-step filter (e.g. แพลตฟอร์ม): '' = all, or one option. */
  const [choiceFilter, setChoiceFilter] = useState('');
  const [profiles, setProfiles] = useState<{ id: string; name: string; parcelOnly?: boolean; workStatusEnabled?: boolean; matchCheckEnabled?: boolean; returnDueEnabled?: boolean; choices?: { label: string; options: string[] }[] }[]>([]);
  const [operators, setOperators] = useState<{ id: string; display_name: string; username: string; workflow_id: string }[]>([]);
  useEffect(() => {
    api<{ profiles: { id: string; name: string; parcelOnly?: boolean; workStatusEnabled?: boolean; matchCheckEnabled?: boolean; returnDueEnabled?: boolean; choices?: { label: string; options: string[] }[] }[] }>('GET', '/api/admin/workflows').then((r) => setProfiles(r.profiles), () => undefined);
    api<{ operators: any[] }>('GET', '/api/admin/operators').then((r) => setOperators(r.operators), () => undefined);
  }, []);
  /** Tick a new set of profiles; a chosen person outside them is cleared. */
  function chooseProfiles(ids: string[]) {
    setWorkflowIds(ids);
    if (operatorId && ids.length) {
      const op = operators.find((o) => o.id === operatorId);
      if (op && !ids.includes(op.workflow_id)) setOperatorId('');
    }
  }
  const [pageSize, setPageSize] = useState(20);
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [data, setData] = useState<SetListResponse | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Sets about to be deleted (one row, the selection, or everything matching the filter). */
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [collecting, setCollecting] = useState(false);
  /** Sets to read again (bulk OCR). */
  const [rereading, setRereading] = useState<string[] | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [exporting, setExporting] = useState<{ format: ExportFormat; done: number; total: number; ctrl: AbortController } | null>(null);
  const [exportMenu, setExportMenu] = useState(false);
  const [exportInfo, setExportInfo] = useState<ExportStatus | null>(me.export);
  const [sendingDue, setSendingDue] = useState(false);
  const [dueNote, setDueNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [exportNote, setExportNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Close the export menu on any click outside it.
  useEffect(() => {
    if (!exportMenu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest?.('.menu-wrap')) setExportMenu(false);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [exportMenu]);
  const reqId = useRef(0);
  /** The last page asked for, so "อัปเดต" loads the same page again (same filters, same position). */
  const lastCall = useRef<{ dir: Dir; cursor?: string | null; prev?: { offset: number; count: number } }>({ dir: 'first' });
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  /** Sets that appeared since the previous load of the same filter (shown after "อัปเดต"). */
  const [newSince, setNewSince] = useState(0);
  const lastAutoOpen = useRef<string | null>(null);

  const timeError =
    !isValidTimeString(startTime) || !isValidTimeString(endTime)
      ? 'เวลาต้องอยู่ในรูปแบบ ชช:นน:วว'
      : range && range.start === range.end && endTime < startTime
        ? 'ถ้าเลือกวันเดียว เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มต้น'
        : '';

  const load = useCallback(
    async (dir: Dir, cursor?: string | null, prev?: { offset: number; count: number }, opts?: { refresh?: boolean; prevTotal?: number }) => {
      if (timeError) return;
      const id = ++reqId.current;
      const refreshing = !!opts?.refresh;
      if (!refreshing) lastCall.current = { dir, cursor, prev };
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ pageSize: String(pageSize), status, visibility, sort, direction: dir });
      if (range) {
        params.set('startDate', range.start);
        params.set('endDate', range.end);
        params.set('startTime', startTime);
        params.set('endTime', endTime);
      }
      if (q.trim()) params.set('q', q.trim());
      if (workflowIds.length) params.set('workflowIds', workflowIds.join(','));
      if (operatorId) params.set('operatorId', operatorId);
      if (plateFilter) params.set('plate', plateFilter);
      if (workStatusFilter) params.set('workStatus', workStatusFilter);
      if (matchCheckFilter) params.set('matchCheck', matchCheckFilter);
      if (choiceFilter) params.set('choice', choiceFilter);
      if (cursor) params.set('cursor', cursor);
      try {
        const res = await api<SetListResponse>('GET', `/api/admin/sets?${params}`);
        if (id !== reqId.current) return;
        setData(res);
        setLoadedAt(Date.now());
        setNewSince(opts?.refresh && opts.prevTotal != null ? Math.max(0, res.total - opts.prevTotal) : 0);
        // A whole parcel number with exactly one set: open its photos right away.
        if (dir === 'first' && res.parcelExact && res.rows.length === 1 && res.rows[0].imagesAllowed && lastAutoOpen.current !== res.parcelExact) {
          lastAutoOpen.current = res.parcelExact;
          setViewing(res.rows[0].id);
        }
        setOffset(
          dir === 'first' ? 0 : dir === 'last' ? Math.max(0, res.total - res.rows.length) : dir === 'next' ? prev!.offset + prev!.count : Math.max(0, prev!.offset - res.rows.length),
        );
      } catch (e) {
        if (id === reqId.current) setError((e as Error).message);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [pageSize, status, visibility, sort, range, startTime, endTime, q, timeError, workflowIds, operatorId, plateFilter, workStatusFilter, matchCheckFilter, choiceFilter],
  );

  // Any filter change restarts at the first page (debounced for typing).
  useEffect(() => {
    const t = setTimeout(() => void load('first'), 250);
    return () => clearTimeout(t);
  }, [load]);

  /** Last set hidden from the list, for "เลิกทำ". */
  const [hiddenNote, setHiddenNote] = useState<{ row: SetRow; index: number } | null>(null);
  /**
   * "✓ ซ่อน" in the row (= checked): one request, no reload. In the normal view the row leaves the
   * list at once; "เลิกทำ" puts it back. In the "ซ่อนอยู่" / "ทั้งหมด" views the row just changes.
   */
  async function hideSet(r: SetRow, hide: boolean) {
    setError('');
    try {
      await api('POST', `/api/admin/sets/${r.id}/${hide ? 'hide' : 'unhide'}`);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const leaves = (hide && visibility === 'normal') || (!hide && visibility === 'hidden');
    if (!leaves) return patchRow(r.id, { hidden: hide });
    setData((d) => {
      if (!d) return d;
      const index = d.rows.findIndex((x) => x.id === r.id);
      if (hide) setHiddenNote({ row: { ...r, hidden: true }, index });
      return { ...d, rows: d.rows.filter((x) => x.id !== r.id), total: Math.max(0, d.total - 1) };
    });
    setSelected((s) => {
      const n = new Set(s);
      n.delete(r.id);
      return n;
    });
  }
  async function undoHide() {
    const note = hiddenNote;
    if (!note) return;
    setHiddenNote(null);
    try {
      await api('POST', `/api/admin/sets/${note.row.id}/unhide`);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setData((d) => {
      if (!d || d.rows.some((x) => x.id === note.row.id)) return d;
      const rows = [...d.rows];
      rows.splice(Math.max(0, Math.min(note.index, rows.length)), 0, { ...note.row, hidden: false });
      return { ...d, rows, total: d.total + 1 };
    });
  }

  /** "อัปเดต": the same page again with the same filters (one request, no full-page reload). */
  const refresh = () => {
    const c = lastCall.current;
    void load(c.dir, c.cursor, c.prev, { refresh: true, prevTotal: data?.total });
    void today.refresh(); // banner numbers: at most once a minute
  };

  const rows = data?.rows ?? [];
  /** Change one row in place (an edit in the list or in the photo-set view): no reload, page stays. */
  const patchRow = (id: string, patch: Partial<SetRow>) => setData((d) => (d ? { ...d, rows: d.rows.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : d));
  /** Profiles that only read parcel numbers (e.g. NODATA). Their rows show just "เลขพัสดุ". */
  const parcelOnlyIds = new Set(profiles.filter((p) => p.parcelOnly).map((p) => p.id));
  const parcelRows = rows.filter((r) => parcelOnlyIds.has(r.workflowId ?? 'default')).length;
  /** Profiles with the "ใช้สถานะงาน" switch on (e.g. NODATA, OSBPL). */
  const workStatusIds = new Set(profiles.filter((p) => p.workStatusEnabled).map((p) => p.id));
  const workStatusNames = profiles.filter((p) => p.workStatusEnabled).map((p) => p.name).join('/');
  /** The "สถานะงาน" column: shown while the ticked profiles (or all) include one with the switch on. */
  const showWorkStatus = workStatusIds.size > 0 && (!workflowIds.length || workflowIds.some((id) => workStatusIds.has(id)));
  /** Same for "การตรวจสอบ" ("ใช้การตรวจสอบ" switch, e.g. NODATA). */
  const matchCheckIds = new Set(profiles.filter((p) => p.matchCheckEnabled).map((p) => p.id));
  const matchCheckNames = profiles.filter((p) => p.matchCheckEnabled).map((p) => p.name).join('/');
  const showMatchCheck = matchCheckIds.size > 0 && (!workflowIds.length || workflowIds.some((id) => matchCheckIds.has(id)));
  /** And for "กำหนดคืน". */
  const returnDueIds = new Set(profiles.filter((p) => p.returnDueEnabled).map((p) => p.id));
  const showReturnDue = returnDueIds.size > 0 && (!workflowIds.length || workflowIds.some((id) => returnDueIds.has(id)));
  const returnDueNames = profiles.filter((p) => p.returnDueEnabled).map((p) => p.name).join('/');
  const sendReturnDue = async () => {
    if (!confirm(`ส่งรายการ ${returnDueNames} ที่เกินกำหนดเข้า Telegram ตอนนี้?`)) return;
    setSendingDue(true);
    setDueNote(null);
    try {
      const { total: n } = await api<{ total: number }>('POST', '/api/admin/return-due/send');
      setDueNote({ ok: true, text: n ? `ส่งเข้า Telegram แล้ว ${n.toLocaleString()} ชิ้น` : 'ไม่มีชิ้นที่เกินกำหนด จึงไม่ได้ส่ง' });
    } catch (e) {
      setDueNote({ ok: false, text: (e as Error).message });
    } finally {
      setSendingDue(false);
    }
  };
  /** Tick steps (e.g. แพลตฟอร์ม): from the profiles' current steps, plus what the listed sets were saved with. */
  const choiceSteps = profiles.filter((p) => !workflowIds.length || workflowIds.includes(p.id)).flatMap((p) => p.choices ?? []);
  const rowChoices = rows.flatMap((r) => r.choices ?? []);
  const choiceHeader = [...new Set([...choiceSteps, ...rowChoices].map((x) => x.label))].join('/');
  const showChoices = choiceHeader !== '';
  const choiceOptions = [...new Set([...choiceSteps.flatMap((x) => x.options), ...rowChoices.flatMap((x) => x.values), ...(choiceFilter ? [choiceFilter] : [])])];
  const plateHeader = rows.length > 0 && parcelRows === rows.length ? 'เลขพัสดุ' : parcelRows > 0 ? 'ทะเบียนรถ / เลขพัสดุ' : 'ทะเบียนรถ';
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.floor(offset / pageSize) + 1);
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  /** IDs of every set matching the current filter (paged through the API, at most 500). */
  async function allIdsForFilter(limit = 500) {
    const ids: string[] = [];
    let cursor: string | null = null;
    do {
      const params = new URLSearchParams({ pageSize: '100', status, visibility, sort, direction: cursor ? 'next' : 'first' });
      if (range) {
        params.set('startDate', range.start);
        params.set('endDate', range.end);
        params.set('startTime', startTime);
        params.set('endTime', endTime);
      }
      if (q.trim()) params.set('q', q.trim());
      if (workflowIds.length) params.set('workflowIds', workflowIds.join(','));
      if (operatorId) params.set('operatorId', operatorId);
      if (plateFilter) params.set('plate', plateFilter);
      if (workStatusFilter) params.set('workStatus', workStatusFilter);
      if (matchCheckFilter) params.set('matchCheck', matchCheckFilter);
      if (choiceFilter) params.set('choice', choiceFilter);
      if (cursor) params.set('cursor', cursor);
      const res: SetListResponse = await api<SetListResponse>('GET', `/api/admin/sets?${params}`);
      ids.push(...res.rows.map((r) => r.id));
      cursor = res.nextCursor;
    } while (cursor && ids.length < limit);
    return ids.slice(0, limit);
  }

  async function runExport(format: ExportFormat) {
    setExportMenu(false);
    setExportNote(null);
    const ctrl = new AbortController();
    setExporting({ format, done: 0, total: 0, ctrl });
    const names = Object.fromEntries(profiles.map((p) => [p.id, p.name]));
    try {
      const r = await exportSets(format, [...selected], names, (done, total) => setExporting({ format, done, total, ctrl }), ctrl.signal, workStatusIds, matchCheckIds);
      setExportNote({ ok: r.skipped === 0, text: r.skipped ? `เสร็จแล้ว · ข้าม ${r.skipped} รูปที่ดึงไม่ได้ (บอกไว้ท้ายไฟล์ด้วย)` : 'ส่งออกเสร็จแล้ว' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setExportNote({ ok: false, text: `ส่งออกไม่สำเร็จ: ${(e as Error).message}` });
    } finally {
      setExporting(null);
      api<ExportStatus>('GET', '/api/admin/exports/status').then(setExportInfo, () => undefined);
    }
  }

  /** Tick every set matching the filter, up to the largest export this member may make. */
  async function selectAllForFilter() {
    setExportMenu(false);
    if (!exportInfo) return;
    setCollecting(true);
    try {
      const max = Math.max(...exportInfo.formats.map((f) => exportInfo.maxSets[f]));
      setSelected(new Set(await allIdsForFilter(max)));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setCollecting(false);
    }
  }

  return (
    <div className="page">
      {rereading && <BulkReread ids={rereading} onClose={() => setRereading(null)} onDone={() => void load('first')} />}
      {deleting && (
        <BulkDelete
          ids={deleting}
          canTrash={me.can('drive.trash')}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setDeleting(null);
            setSelected(new Set());
            void load('first');
          }}
        />
      )}
      {/* Theme H: the page title lives in the banner (h1). */}
      <HistoryBanner
        refreshing={loading}
        onRefresh={() => {
          const c = lastCall.current;
          void load(c.dir, c.cursor, c.prev, { refresh: true, prevTotal: data?.total });
          void today.refresh(true);
        }}
        csv={
          me.can('sets.export') && exportInfo?.formats.includes('csv')
            ? (() => {
                const max = exportInfo.maxSets.csv;
                const why = exporting
                  ? 'กำลังส่งออกอยู่'
                  : exportInfo.remainingToday <= 0
                    ? 'วันนี้ส่งออกครบแล้ว'
                    : selected.size === 0
                      ? 'ติ๊กเลือกชุดในตารางก่อน'
                      : selected.size > max
                        ? `เลือกเกิน ${max} ชุด`
                        : '';
                return { disabled: !!why, why, onClick: () => void runExport('csv') };
              })()
            : null
        }
      />
      <TodayCards summary={today.summary} />
      <div className="page-head">
        <span className="muted small">1 แถว = 1 ชุดรูปที่สมบูรณ์ · เวลาเป็นเวลาประเทศไทย (Asia/Bangkok)</span>
      </div>

      <SavedFilterBar
        profiles={profiles}
        current={workflowIds}
        canManage={me.can('filters.manage')}
        onApply={(ids) => chooseProfiles(ids)}
      />

      <section className="card filters" aria-label="ตัวกรอง">
        <div className="field">
          <span>ช่วงวันที่</span>
          <DateRangePicker value={range} onApply={setRange} today={me.today} />
        </div>
        <label className="field">
          <span>เวลาเริ่มต้น</span>
          <input className="input" type="time" step={1} value={startTime} onChange={(e) => setStartTime(e.target.value.length === 5 ? e.target.value + ':00' : e.target.value)} disabled={!range} />
        </label>
        <label className="field">
          <span>เวลาสิ้นสุด</span>
          <input className="input" type="time" step={1} value={endTime} onChange={(e) => setEndTime(e.target.value.length === 5 ? e.target.value + ':00' : e.target.value)} disabled={!range} />
        </label>
        <label className="field grow">
          <span>ค้นหาทะเบียน เลขบาร์ เลขพัสดุ ผู้ถ่าย หรือรหัสชุด</span>
          <input className="input" type="search" placeholder="เช่น กข 1234, 1234, SAM1VFKD36, VFKD36, TH4701…, PF-000123, สมชาย" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {profiles.length > 1 && (
          <fieldset className="field profile-checks">
            <legend>รูปแบบการถ่าย</legend>
            <div className="check-chips">
              {profiles.map((p) => (
                <label key={p.id} className={`check-chip${workflowIds.includes(p.id) ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={workflowIds.includes(p.id)}
                    onChange={() => chooseProfiles(workflowIds.includes(p.id) ? workflowIds.filter((x) => x !== p.id) : [...workflowIds, p.id])}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="field">
          <span>ผู้ถ่าย (ไอดี)</span>
          <select className="input" value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">ทุกคน</option>
            {operators
              .filter((o) => !workflowIds.length || workflowIds.includes(o.workflow_id))
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.display_name} ({o.username})
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>ทะเบียน</span>
          <select className="input" value={plateFilter} onChange={(e) => setPlateFilter(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="missing">ไม่ระบุ (ยังไม่มีทะเบียน)</option>
            <option value="unsure">อ่านอัตโนมัติแบบไม่แน่ใจ (⚠ ต่ำกว่า 80%)</option>
            <option value="nobar">ยังไม่มีเลขบาร์รถ</option>
            <option value="parcelcheck">เลขพัสดุต้องตรวจ (⚠ ไม่ตรงกัน / อ่านไม่ได้)</option>
          </select>
        </label>
        <label className="field">
          <span>สถานะ</span>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="finalized">เสร็จสมบูรณ์</option>
            <option value="open">กำลังถ่าย</option>
            <option value="abandoned">ถูกทิ้งไว้</option>
            <option value="all">ทั้งหมด</option>
          </select>
        </label>
        {(me.can('sets.viewHidden') || me.can('sets.viewRemoved')) && (
          <label className="field">
            <span>การแสดงผล</span>
            <select className="input" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="normal">ปกติ</option>
              {me.can('sets.viewHidden') && <option value="hidden">ซ่อนอยู่</option>}
              {me.can('sets.viewRemoved') && <option value="removed">ลบออกจากประวัติแล้ว</option>}
              {me.can('sets.viewRemoved') && me.can('sets.viewHidden') && <option value="all">ทั้งหมด</option>}
            </select>
          </label>
        )}
        {workStatusIds.size > 0 && (
          <label className="field">
            <span>สถานะงาน ({workStatusNames})</span>
            <select className="input" value={workStatusFilter} onChange={(e) => setWorkStatusFilter(e.target.value)}>
              <option value="">ทั้งหมด</option>
              <option value="none">ยังไม่ระบุ</option>
              {WORK_STATUSES.map((k) => (
                <option key={k} value={k}>
                  {WORK_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        {matchCheckIds.size > 0 && (
          <label className="field">
            <span>การตรวจสอบ ({matchCheckNames})</span>
            <select className="input" value={matchCheckFilter} onChange={(e) => setMatchCheckFilter(e.target.value)}>
              <option value="">ทั้งหมด</option>
              <option value="none">ยังไม่ระบุ</option>
              {MATCH_CHECKS.map((k) => (
                <option key={k} value={k}>
                  {MATCH_CHECK_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        {(showChoices || choiceFilter) && (
          <label className="field">
            <span>{choiceHeader || 'ตัวเลือกที่ติ๊ก'}</span>
            <select className="input" value={choiceFilter} onChange={(e) => setChoiceFilter(e.target.value)}>
              <option value="">ทั้งหมด</option>
              {choiceOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        )}
        {range && (
          <p className="small muted filters-note">
            ช่วงเวลา: <strong>{range.start} {startTime}</strong> → <strong>{range.end} {endTime}</strong> (เป็นช่วงต่อเนื่องช่วงเดียว รวมวินาทีสุดท้าย)
          </p>
        )}
        {timeError && <p className="banner banner-bad small filters-note" role="alert">{timeError}</p>}
      </section>

      <section className="card table-card">
        <div className="table-toolbar">
          <RefreshButton onRefresh={refresh} at={loadedAt} busy={loading} title="โหลดรายการหน้านี้ใหม่ (ตัวกรองเดิม หน้าเดิม) เช่น มีชุดที่เพิ่งถ่ายเข้ามา" />
          <span className="small muted" aria-live="polite">
            {loading ? <span className="spinner" /> : total === 0 ? 'ไม่พบรายการ' : `แสดง ${offset + 1}–${offset + rows.length} จาก ${total.toLocaleString()} ชุด`}
          </span>
          {!loading && newSince > 0 && <span className="pill pill-ok small" role="status">+{newSince.toLocaleString()} ชุดใหม่</span>}
          {showReturnDue && me.can('sets.workStatus') && (
            <button className="btn btn-sm" disabled={sendingDue} title="ส่งทุกชิ้นที่เกินกำหนดคืนและยังไม่ลงจุด (ไม่ขึ้นกับตัวกรอง)" onClick={() => void sendReturnDue()}>
              📨 {sendingDue ? 'กำลังส่ง…' : 'ส่งที่เกินกำหนดเข้า Telegram'}
            </button>
          )}
          <span style={{ flex: 1 }} />
          {me.can('sets.export') && exportInfo && exportInfo.formats.length > 0 && (
            <>
              <span className="pill pill-ok small" title={`ส่งออกได้วันละ ${exportInfo.perDay} ครั้ง · รีเซ็ตเที่ยงคืน`}>เหลือวันนี้ {exportInfo.remainingToday} ครั้ง</span>
              <span className="menu-wrap">
                <button className="btn btn-sm" disabled={!!exporting || collecting} aria-haspopup="menu" aria-expanded={exportMenu} onClick={() => setExportMenu((v) => !v)}>
                  ⬇ ส่งออก {selected.size ? `(${selected.size} ชุด)` : ''} ▾
                </button>
                {exportMenu && (
                  <div className="menu" role="menu">
                    {exportInfo.formats.map((f) => {
                      const max = exportInfo.maxSets[f];
                      const why =
                        exportInfo.remainingToday <= 0 ? 'วันนี้ครบแล้ว' : selected.size === 0 ? 'ติ๊กเลือกชุดก่อน' : selected.size > max ? `เลือกเกิน ${max} ชุด` : '';
                      return (
                        <button key={f} role="menuitem" className="menu-item" disabled={!!why} onClick={() => void runExport(f)}>
                          {EXPORT_FORMAT_LABELS[f]} <span className="muted small">({why || `≤${max} ชุด`}{f === 'pdf' ? ' · แนะนำทำบนคอม' : f === 'csv' ? ' · ไม่นับรูป' : ''})</span>
                        </button>
                      );
                    })}
                    <hr />
                    <button role="menuitem" className="menu-item" disabled={total === 0 || !!timeError} onClick={() => void selectAllForFilter()}>
                      ☑ เลือกทั้งหมดตามตัวกรอง ({total.toLocaleString()} ชุด
                      {total > Math.max(...exportInfo.formats.map((f) => exportInfo.maxSets[f])) ? ` → ได้ ${Math.max(...exportInfo.formats.map((f) => exportInfo.maxSets[f]))} ชุดแรก` : ''})
                    </button>
                  </div>
                )}
              </span>
            </>
          )}
          {me.can('sets.editPlate') && (
            <button
              className="btn btn-sm"
              disabled={total === 0 || collecting || !!timeError}
              title="อ่านทะเบียนใหม่ของชุดที่ติ๊ก หรือถ้าไม่ได้ติ๊ก = ทุกชุดตามตัวกรอง (สูงสุด 500)"
              onClick={async () => {
                if (selected.size) return setRereading([...selected]);
                setCollecting(true);
                try {
                  setRereading(await allIdsForFilter());
                } catch (e) {
                  alert((e as Error).message);
                } finally {
                  setCollecting(false);
                }
              }}
            >
              🔄 อ่านป้ายใหม่ {selected.size ? `(${selected.size} ชุด)` : `(ทั้งหมด ${Math.min(total, 500).toLocaleString()} ชุด)`}
            </button>
          )}
          {me.can('sets.remove') && (
            <>
              <button className="btn btn-sm btn-danger" disabled={selected.size === 0 || selected.size > 500} onClick={() => setDeleting([...selected])} title="ลบชุดที่ติ๊กไว้ (สูงสุด 500 ชุดต่อครั้ง)">
                🗑 ลบที่เลือก {selected.size ? `(${selected.size} ชุด)` : ''}
              </button>
              <button
                className="btn btn-sm btn-danger"
                disabled={total === 0 || collecting || !!timeError}
                title="ลบทุกชุดที่ตรงกับตัวกรองตอนนี้ (สูงสุด 500 ชุดต่อครั้ง)"
                onClick={async () => {
                  setCollecting(true);
                  try {
                    setDeleting(await allIdsForFilter());
                  } catch (e) {
                    alert((e as Error).message);
                  } finally {
                    setCollecting(false);
                  }
                }}
              >
                {collecting ? <span className="spinner" /> : '🗑'} ลบทั้งหมดตามตัวกรอง ({Math.min(total, 500).toLocaleString()} ชุด)
              </button>
            </>
          )}
          <label className="field-inline small">
            เรียง
            <select className="input input-sm" value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}>
              <option value="newest">ใหม่สุดก่อน</option>
              <option value="oldest">เก่าสุดก่อน</option>
            </select>
          </label>
          <label className="field-inline small">
            แถวต่อหน้า
            <select className="input input-sm" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
              {[20, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        {exporting && (
          <div className="banner banner-ok export-progress">
            กำลังสร้าง{exporting.format === 'pdf' ? ' PDF' : exporting.format === 'csv' ? ' CSV' : 'ไฟล์ Excel'}… {exporting.done}/{exporting.total || '…'} รูป
            <progress max={exporting.total || 1} value={exporting.done} />
            <button className="btn btn-sm" onClick={() => exporting.ctrl.abort()}>ยกเลิก</button>
          </div>
        )}
        {data?.parcelExact && (
          <p className="banner banner-ok small" role="status">
            ค้นเลขพัสดุ {data.parcelExact} จากทุกวัน (ไม่ใช้ช่วงวันที่) · {data.total ? `เจอ ${data.total} ชุด` : 'ไม่เจอชุดที่มีเลขนี้'}
          </p>
        )}
        {dueNote && <p className={`banner ${dueNote.ok ? 'banner-ok' : 'banner-bad'}`} role="status">{dueNote.text}</p>}
        {exportNote && <p className={`banner ${exportNote.ok ? 'banner-ok' : 'banner-warn'}`} role="status">{exportNote.text}</p>}
        {error && <p className="banner banner-bad">{error}</p>}
        {hiddenNote && (
          <p className="banner banner-ok small hidden-note" role="status">
            ✓ ซ่อน {hiddenNote.row.publicId}
            {hiddenNote.row.parcelNo ? ` · ${hiddenNote.row.parcelNo}` : ''} แล้ว (ตรวจแล้ว)
            <button className="btn btn-sm" onClick={() => void undoHide()}>เลิกทำ</button>
            <button className="btn btn-sm btn-icon" aria-label="ปิด" onClick={() => setHiddenNote(null)}>✕</button>
          </p>
        )}
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    aria-label="เลือกทั้งหมดในหน้านี้"
                    checked={allSelected}
                    onChange={() =>
                      setSelected((s) => {
                        const n = new Set(s);
                        rows.forEach((r) => (allSelected ? n.delete(r.id) : n.add(r.id)));
                        return n;
                      })
                    }
                  />
                </th>
                <th>เริ่มรอบ</th>
                {showReturnDue && <th>กำหนดคืน</th>}
                <th>รหัสชุดรูป</th>
                <th>{plateHeader}</th>
                <th>ผู้ถ่าย</th>
                {showChoices && <th>{choiceHeader}</th>}
                {showMatchCheck && <th>การตรวจสอบ</th>}
                {showWorkStatus && <th>สถานะงาน</th>}
                <th>รูป</th>
                <th>การจัดเก็บ</th>
                <th>การจัดการ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Row
                  key={r.id}
                  r={r}
                  checked={selected.has(r.id)}
                  onCheck={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      n.has(r.id) ? n.delete(r.id) : n.add(r.id);
                      return n;
                    })
                  }
                  onView={() => setViewing(r.id)}
                  onDetails={() => setDetails(r.id)}
                  onDelete={me.can('sets.remove') ? () => setDeleting([r.id]) : undefined}
                  onHide={me.can('sets.check') ? () => void hideSet(r, !r.hidden) : undefined}
                  parcelOnly={parcelOnlyIds.has(r.workflowId ?? 'default')}
                  choiceColumn={showChoices}
                  returnDueColumn={showReturnDue}
                  returnDueOn={returnDueIds.has(r.workflowId ?? 'default')}
                  matchCheckColumn={showMatchCheck}
                  matchCheckOn={matchCheckIds.has(r.workflowId ?? 'default')}
                  workStatusColumn={showWorkStatus}
                  workStatusOn={workStatusIds.has(r.workflowId ?? 'default')}
                  canEditWorkStatus={me.can('sets.workStatus')}
                  onStatusSaved={(patch) => patchRow(r.id, patch)}
                  profileName={profiles.length > 1 ? profiles.find((p) => p.id === r.workflowId)?.name : undefined}
                  canEditPlate={me.can('sets.editPlate')}
                  onParcelSaved={(parcelNo) => patchRow(r.id, { parcelNo, parcelNoSource: parcelNo ? 'manual' : 'none', parcelCheck: parcelNo ? 'ok' : 'missing' })}
                  onBarSaved={(barCode) => patchRow(r.id, { barCode, barCodeSource: barCode ? 'manual' : 'none' })}
                  onPlateSaved={(plate) => patchRow(r.id, { plate, plateDisplay: plate || r.plateDisplay, plateSource: plate ? 'manual' : 'none', plateConfidence: null })}
                />
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8 + Number(showChoices) + Number(showMatchCheck) + Number(showWorkStatus) + Number(showReturnDue)} className="empty">ไม่มีชุดรูปที่ตรงกับตัวกรอง</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <nav className="pager" aria-label="เปลี่ยนหน้า">
          <button className="btn btn-sm" disabled={!data?.prevCursor || loading} onClick={() => void load('first')}>« หน้าแรก</button>
          <button className="btn btn-sm" disabled={!data?.prevCursor || loading} onClick={() => void load('prev', data!.prevCursor, { offset, count: rows.length })}>‹ ก่อนหน้า</button>
          <span className="small muted">หน้า {page.toLocaleString()} จาก {pages.toLocaleString()}</span>
          <button className="btn btn-sm btn-game" disabled={!data?.nextCursor || loading} onClick={() => void load('next', data!.nextCursor, { offset, count: rows.length })}>ถัดไป ›</button>
          <button className="btn btn-sm" disabled={!data?.nextCursor || loading} onClick={() => void load('last')}>หน้าสุดท้าย »</button>
        </nav>
      </section>

      {viewing && (
        <SetViewer
          id={viewing}
          onClose={() => setViewing(null)}
          parcelOnly={parcelOnlyIds.has(rows.find((r) => r.id === viewing)?.workflowId ?? 'default')}
          onRowChanged={(patch) => patchRow(viewing, patch)}
        />
      )}
      {details && <SetDetails id={details} onClose={() => setDetails(null)} onChanged={() => void load('first')} onRowChanged={(patch) => patchRow(details, patch)} />}
    </div>
  );
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Shared filter cards above the history filters ("คลังสินค้า", "OUTBOUND" …). Everyone with
 * history access sees and uses the same cards; only filters.manage can add, rename or remove.
 */
function SavedFilterBar({
  profiles,
  current,
  canManage,
  onApply,
}: {
  profiles: { id: string; name: string }[];
  current: string[];
  canManage: boolean;
  onApply: (ids: string[]) => void;
}) {
  const [filters, setFilters] = useState<SavedFilter[]>([]);
  /** Inline form: a new card, or renaming an existing one. */
  const [form, setForm] = useState<{ id?: string; name: string; updateIds: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const reload = useCallback(() => api<{ filters: SavedFilter[] }>('GET', '/api/admin/saved-filters').then((r) => setFilters(r.filters), () => undefined), []);
  useEffect(() => void reload(), [reload]);

  const live = new Set(profiles.map((p) => p.id));
  const idsOf = (f: SavedFilter) => f.workflowIds.filter((id) => live.has(id));
  const active = filters.find((f) => current.length > 0 && sameIds(idsOf(f), current));
  if (!filters.length && !(canManage && profiles.length > 1)) return null;

  async function save() {
    if (!form) return;
    setBusy(true);
    setErr('');
    try {
      if (form.id) await api('PATCH', `/api/admin/saved-filters/${form.id}`, { name: form.name, ...(form.updateIds ? { workflowIds: current } : {}) });
      else await api('POST', '/api/admin/saved-filters', { name: form.name, workflowIds: current });
      setForm(null);
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(f: SavedFilter) {
    if (!confirm(`ลบการ์ด "${f.name}"? (ชุดรูปไม่ถูกลบ)`)) return;
    try {
      await api('DELETE', `/api/admin/saved-filters/${f.id}`);
      await reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  const profileNames = (f: SavedFilter) => idsOf(f).map((id) => profiles.find((p) => p.id === id)?.name ?? id).join(', ');

  return (
    <nav className="saved-filters" aria-label="การ์ดตัวกรองที่บันทึกไว้">
      {filters.map((f) => (
        <span key={f.id} className={`saved-filter${active?.id === f.id ? ' is-active' : ''}`}>
          <button
            type="button"
            className="saved-filter-main"
            aria-pressed={active?.id === f.id}
            title={profileNames(f) || 'ไม่มีรูปแบบที่ใช้อยู่แล้ว'}
            onClick={() => onApply(active?.id === f.id ? [] : idsOf(f))}
          >
            {f.name}
          </button>
          {canManage && active?.id === f.id && (
            <>
              <button type="button" className="saved-filter-tool" title="แก้ชื่อการ์ด" onClick={() => setForm({ id: f.id, name: f.name, updateIds: false })}>✎</button>
              <button type="button" className="saved-filter-tool" title="ลบการ์ด" onClick={() => void remove(f)}>✕</button>
            </>
          )}
        </span>
      ))}
      {canManage && !form && (
        <button
          type="button"
          className="btn btn-sm saved-filter-add"
          disabled={!current.length}
          title={current.length ? 'บันทึกรูปแบบที่ติ๊กอยู่เป็นการ์ด ให้ทุกคนกดใช้ได้' : 'ติ๊กรูปแบบการถ่ายด้านล่างก่อน'}
          onClick={() => setForm({ name: '', updateIds: false })}
        >
          + บันทึกตัวกรองนี้
        </button>
      )}
      {form && (
        <form
          className="saved-filter-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input className="input input-sm" autoFocus maxLength={30} placeholder="ชื่อการ์ด เช่น คลังสินค้า" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {form.id && current.length > 0 && (
            <label className="small">
              <input type="checkbox" checked={form.updateIds} onChange={(e) => setForm({ ...form, updateIds: e.target.checked })} /> ใช้รูปแบบที่ติ๊กอยู่ตอนนี้
            </label>
          )}
          <button className="btn btn-sm btn-primary" disabled={busy || !form.name.trim()}>บันทึก</button>
          <button type="button" className="btn btn-sm" onClick={() => { setForm(null); setErr(''); }}>ยกเลิก</button>
          {err && <span className="small text-bad">{err}</span>}
        </form>
      )}
    </nav>
  );
}

function storageLabel(r: SetRow) {
  const pills = [];
  if (r.folderStatus === 'ready') pills.push(<span key="d" className="pill pill-ok">Drive ✓</span>);
  else pills.push(<span key="d" className="pill pill-warn">Drive: {r.folderStatus === 'pending' ? 'รอสร้างโฟลเดอร์' : r.folderStatus === 'error' ? 'ผิดพลาด' : r.folderStatus}</span>);
  pills.push(r.imagesAllowed ? <span key="r" className="pill pill-info">ล่าสุด</span> : <span key="r" className="pill">เก่า · ดูใน Drive</span>);
  if (r.hidden) pills.push(<span key="h" className="pill pill-warn">ซ่อนอยู่</span>);
  if (r.removed) pills.push(<span key="x" className="pill pill-bad">ลบจากประวัติแล้ว</span>);
  if (r.driveTrashed) pills.push(<span key="t" className="pill pill-bad" title="รูปอยู่ในถังขยะ Google Drive (กู้คืนได้ภายใน 30 วัน)">รูปอยู่ในถังขยะ</span>);
  if (r.status !== 'finalized') pills.push(<span key="s" className="pill pill-warn">{r.status === 'open' ? 'กำลังถ่าย' : 'ถูกทิ้งไว้'}</span>);
  return <div className="pills">{pills}</div>;
}

function Row({
  r,
  checked,
  onCheck,
  onView,
  onDetails,
  onDelete,
  onHide,
  profileName,
  canEditPlate,
  onPlateSaved,
  onBarSaved,
  onParcelSaved,
  parcelOnly,
  workStatusColumn,
  workStatusOn,
  canEditWorkStatus,
  onStatusSaved,
  matchCheckColumn,
  matchCheckOn,
  choiceColumn,
  returnDueColumn,
  returnDueOn,
}: {
  r: SetRow;
  /** The table has the "สถานะงาน" column. */
  workStatusColumn?: boolean;
  /** This set's profile has "ใช้สถานะงาน" on: show the status (dropdown if allowed). */
  workStatusOn?: boolean;
  /** The table has the "การตรวจสอบ" column / this set's profile has "ใช้การตรวจสอบ" on. */
  matchCheckColumn?: boolean;
  /** The table has the tick-step column (e.g. แพลตฟอร์ม). */
  choiceColumn?: boolean;
  matchCheckOn?: boolean;
  /** The table has the "กำหนดคืน" column / this set's profile has "ใช้กำหนดคืน" on. */
  returnDueColumn?: boolean;
  returnDueOn?: boolean;
  /** May change both สถานะงาน and การตรวจสอบ (permission sets.workStatus). */
  canEditWorkStatus?: boolean;
  onStatusSaved?: (patch: Partial<SetRow>) => void;
  /** Set taken with a parcel-only profile (e.g. NODATA): show just the parcel number. */
  parcelOnly?: boolean;
  checked: boolean;
  onCheck: () => void;
  onView: () => void;
  onDetails: () => void;
  onDelete?: () => void;
  /** "ซ่อน" = checked: hide the whole set from the normal list (or show it again). */
  onHide?: () => void;
  profileName?: string;
  canEditPlate?: boolean;
  onPlateSaved?: (plate: string | null) => void;
  onBarSaved?: (bar: string | null) => void;
  onParcelSaved?: (parcelNo: string | null) => void;
}) {
  const complete = r.activeCount >= r.requiredCount;
  return (
    <tr className={checked ? 'is-selected' : ''}>
      <td className="col-check">
        <input type="checkbox" checked={checked} onChange={onCheck} aria-label={`เลือก ${r.publicId}`} />
      </td>
      <td className="nowrap">{formatBangkok(r.startedAt)}</td>
      {returnDueColumn && (
        <td className="nowrap">
          {returnDueOn ? (
            <ReturnDueCell r={r} canEdit={!!canEditWorkStatus} onSaved={(p) => onStatusSaved?.(p)} />
          ) : (
            <span className="muted">—</span>
          )}
        </td>
      )}
      <td className="mono nowrap">{r.publicId}</td>
      {parcelOnly ? (
        <td className="nowrap">
          <div className="parcel-main">
            {canEditPlate && r.status !== 'open' ? (
              <PlateEdit kind="parcel" setId={r.id} plate={r.parcelNo ?? null} placeholder="—" onSaved={(p) => onParcelSaved?.(p)} />
            ) : (
              <span className="mono">{r.parcelNo ?? '—'}</span>
            )}
            <CopyButton text={r.parcelNo} />
            <ParcelSourceTag source={r.parcelNoSource} />
          </div>
          {r.parcelCheck && r.parcelCheck !== 'ok' && (
            <div className="small">
              <ParcelCheckPill check={r.parcelCheck} reads={r.parcelReads} />
            </div>
          )}
        </td>
      ) : (
      <td className="nowrap">
        {canEditPlate && r.status !== 'open' ? (
          <PlateEdit setId={r.id} plate={r.plate} placeholder={r.plateDisplay} onSaved={(p) => onPlateSaved?.(p)} />
        ) : r.plate ? (
          <strong>{r.plate}</strong>
        ) : (
          <span className="muted">{r.plateDisplay}</span>
        )}
        <div className="bar-line small">
          <span className="muted">บาร์ </span>
          {canEditPlate && r.status !== 'open' ? (
            <PlateEdit kind="bar" setId={r.id} plate={r.barCode ?? null} placeholder="—" onSaved={(b) => onBarSaved?.(b)} />
          ) : (
            <span className="mono">{r.barCode ?? '—'}</span>
          )}
        </div>
        {(r.parcelNo || (r.parcelCheck && r.parcelCheck !== 'ok')) && (
          <div className="bar-line small">
            <span className="muted">พัสดุ </span>
            {canEditPlate && r.status !== 'open' ? (
              <PlateEdit kind="parcel" setId={r.id} plate={r.parcelNo ?? null} placeholder="—" onSaved={(p) => onParcelSaved?.(p)} />
            ) : (
              <span className="mono">{r.parcelNo ?? '—'}</span>
            )}
            <CopyButton text={r.parcelNo} />
            <ParcelSourceTag source={r.parcelNoSource} />
            <ParcelCheckPill check={r.parcelCheck} reads={r.parcelReads} />
          </div>
        )}
        {r.plateSource === 'manual' && <span className="pill pill-info tiny" title="แก้ไขโดยผู้ดูแล">แก้ไขแล้ว</span>}
        {r.plateSource === 'ocr' && r.plateConfidence != null && (
          <span
            className={`pill tiny ${r.plateConfidence >= 0.8 ? 'pill-ok' : 'pill-warn'}`}
            title={r.plateConfidence >= 0.8 ? 'ความมั่นใจของการอ่านอัตโนมัติ' : 'อ่านอัตโนมัติแบบไม่แน่ใจ — ควรตรวจทานกับรูป'}
          >
            {r.plateConfidence < 0.8 && '⚠ '}
            {Math.round(r.plateConfidence * 100)}%
          </span>
        )}
      </td>
      )}
      <td>
        {r.operator.name}
        {profileName && <div className="small muted">{profileName}</div>}
      </td>
      {choiceColumn && (
        <td>
          <ChoicePills r={r} canEdit={!!canEditPlate} onSaved={(choices) => onStatusSaved?.({ choices })} />
        </td>
      )}
      {matchCheckColumn && (
        <td>
          {matchCheckOn ? (
            <MatchCheckCell r={r} canEdit={!!canEditWorkStatus} onSaved={(p) => onStatusSaved?.(p)} />
          ) : (
            <span className="muted">—</span>
          )}
        </td>
      )}
      {workStatusColumn && (
        <td>
          {workStatusOn ? (
            <WorkStatusCell r={r} canEdit={!!canEditWorkStatus} onSaved={(p) => onStatusSaved?.(p)} />
          ) : (
            <span className="muted">—</span>
          )}
        </td>
      )}
      <td className="nowrap">
        <span className={`pill ${complete ? 'pill-ok' : 'pill-warn'}`}>
          {r.activeCount} / {r.requiredCount}
        </span>{' '}
        <SaveSetButton r={r} />
      </td>
      <td>{storageLabel(r)}</td>
      <td>
        <div className="row-actions">
          <button className="btn btn-sm" onClick={onView} disabled={!r.imagesAllowed} title={r.imagesAllowed ? 'ดูรูปทั้งชุด' : 'ชุดเก่า — ไม่โหลดรูปในหน้านี้ กรุณาเปิดใน Drive'}>
            ดูชุดรูป
          </button>
          <button className="btn btn-sm" onClick={onDetails}>รายละเอียด</button>
          {r.driveUrl ? (
            <a className="btn btn-sm btn-primary" href={r.driveUrl} target="_blank" rel="noopener noreferrer">
              เปิดชุดใน Drive ↗
            </a>
          ) : (
            <button className="btn btn-sm" disabled>เปิดชุดใน Drive</button>
          )}
          {onHide && (
            <button
              className="btn btn-sm"
              onClick={onHide}
              title={r.hidden ? 'เอาชุดนี้กลับมาแสดงในประวัติปกติ' : 'ตรวจเสร็จแล้ว: ซ่อนชุดนี้จากรายการ (ไฟล์ใน Drive ไม่ถูกแตะต้อง ดูได้ที่ "การแสดงผล: ซ่อนอยู่")'}
            >
              {r.hidden ? 'เลิกซ่อน' : '✓ ซ่อน'}
            </button>
          )}
          {onDelete && (
            <button className="btn btn-sm btn-danger btn-icon" onClick={onDelete} title={`ลบ ${r.publicId}`} aria-label={`ลบ ${r.publicId}`}>
              🗑
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

/** 📋 copy the parcel number (local only, no request). Shows ✓ for a moment after copying. */
function CopyButton({ text }: { text?: string | null }) {
  const [done, setDone] = useState<'ok' | 'fail' | null>(null);
  if (!text) return null;
  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text!);
      ok = true;
    } catch {
      // Older browsers / no permission: the classic way.
      const ta = document.createElement('textarea');
      ta.value = text!;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    setDone(ok ? 'ok' : 'fail');
    setTimeout(() => setDone(null), 1500);
  }
  return (
    <button
      type="button"
      className={`btn btn-sm btn-icon copy-btn${done === 'ok' ? ' is-done' : ''}`}
      onClick={() => void copy()}
      title={done === 'ok' ? 'คัดลอกแล้ว' : done === 'fail' ? 'คัดลอกไม่ได้' : `คัดลอกเลขพัสดุ ${text}`}
      aria-label={`คัดลอกเลขพัสดุ ${text}`}
    >
      {done === 'ok' ? '✓' : done === 'fail' ? '✕' : '📋'}
    </button>
  );
}

/**
 * 💾 in the list row: save every photo of the set (not hidden) without opening it. One request
 * for the set's photo list (~12 D1 rows), then the photos themselves (often already cached).
 */
function SaveSetButton({ r }: { r: SetRow }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const disabled = !r.imagesAllowed || r.activeCount === 0 || !!busy;
  async function run() {
    setBusy('…');
    setErr('');
    try {
      const d = await api<any>('GET', `/api/admin/sets/${r.id}`);
      const list = d.steps
        .map((st: any) => ({ step: st, img: st.images.find((i: any) => i.active) ?? null }))
        .filter((p: any) => p.img?.displayUrl && !p.img.hidden);
      if (list.length === 0) throw new Error('ไม่มีรูปให้บันทึก');
      await savePhotos(
        list.map((p: any) => ({ url: p.img.displayUrl, name: photoFileName(d.set, p.step.index) })),
        (done, total) => setBusy(`${done}/${total}`),
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  const title = !r.imagesAllowed
    ? 'ชุดเก่า — บันทึกรูปจาก Drive แทน'
    : err || `บันทึกรูปทั้งชุด (${r.activeCount} รูป ไม่รวมรูปที่ซ่อน) · ชื่อไฟล์ ${photoBaseName(r)}_1.jpg …`;
  return (
    <button className={`btn btn-sm btn-icon${err ? ' btn-danger' : ''}`} onClick={() => void run()} disabled={disabled} title={title} aria-label={`บันทึกรูปทั้งชุด ${r.publicId}`}>
      {busy ? <span className="small">{busy === '…' ? <span className="spinner" /> : busy}</span> : '💾'}
    </button>
  );
}

/**
 * One set's details (one request). Every load also hands the fresh list-row data to `onRow`, so
 * the history row behind the popup shows the same thing without loading the list again.
 */
function useSetDetails(id: string, onRow?: (row: SetRow) => void) {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const onRowRef = useRef(onRow);
  onRowRef.current = onRow;
  const reload = useCallback(() => {
    setBusy(true);
    api('GET', `/api/admin/sets/${id}`)
      .then(
        (r) => {
          setD(r);
          setError('');
          setAt(Date.now());
          if (r?.set) onRowRef.current?.(r.set);
        },
        (e) => setError(e.message),
      )
      .finally(() => setBusy(false));
  }, [id]);
  useEffect(reload, [reload]);
  return { d, error, reload, busy, at };
}

function Modal({ title, onClose, children, wide, actions }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; actions?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal card ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <span style={{ flex: 1 }} />
          {actions}
          <button className="btn btn-sm btn-icon" onClick={onClose} aria-label="ปิด" autoFocus>
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/** Shows the entire set together (recent sets only). Edits here update the list row at once. */
function SetViewer({
  id,
  onClose,
  onRowChanged,
  parcelOnly,
}: {
  id: string;
  onClose: () => void;
  onRowChanged?: (patch: Partial<SetRow>) => void;
  parcelOnly?: boolean;
}) {
  const { d, error, reload, busy: loadingSet, at } = useSetDetails(id, onRowChanged);
  const me = useMe();
  const canHide = me.can('sets.hide');
  const [showHidden, setShowHidden] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const canEdit = d && me.can('sets.editPlate') && d.set.status !== 'open';
  const photos: { step: any; img: any }[] = d
    ? d.steps.map((s: any) => ({ step: s, img: s.images.find((i: any) => i.active) ?? null }))
    : [];
  const hiddenCount = photos.filter((p) => p.img?.hidden).length;
  const savable = photos.filter((p) => p.img?.displayUrl && !p.img.hidden);

  async function save(list: { step: any; img: any }[]) {
    if (!d || list.length === 0) return;
    setBusy('save');
    setMsg(null);
    try {
      const res = await savePhotos(
        list.map((p) => ({ url: p.img.displayUrl, name: photoFileName(d.set, p.step.index) })),
        (done, total) => total > 1 && setMsg({ ok: true, text: `กำลังเตรียมรูป ${done}/${total}…` }),
      );
      setMsg(res === 'cancelled' ? null : { ok: true, text: `บันทึกแล้ว ${list.length} รูป · ${photoBaseName(d.set)}_…jpg` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy('');
    }
  }

  async function toggleHidden(img: any, label: string) {
    const hide = !img.hidden;
    if (hide && !confirm(`ซ่อนรูป “${label}”? รูปจะไม่แสดงในหน้านี้ ไม่ถูกบันทึก/ส่งออก ไฟล์ใน Drive ยังอยู่ครบ กดเลิกซ่อนได้ภายหลัง`)) return;
    setBusy(img.id);
    setMsg(null);
    try {
      await api('POST', `/api/admin/images/${img.id}/${hide ? 'hide' : 'unhide'}`);
      reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy('');
    }
  }

  const saved = (patch: Partial<SetRow>) => {
    reload();
    onRowChanged?.(patch);
  };

  return (
    <Modal
      title={d ? `${d.set.publicId} · ${parcelOnly ? d.set.parcelNo ?? 'ไม่มีเลขพัสดุ' : d.set.plateDisplay}` : 'ชุดรูป'}
      onClose={onClose}
      wide
      actions={<RefreshButton onRefresh={reload} at={at} busy={loadingSet} title="โหลดชุดรูปนี้ใหม่ เช่น รูปที่เพิ่งส่งเข้ามา หรือผล OCR ล่าสุด" />}
    >
      {error && <p className="banner banner-bad">{error}</p>}
      {d && canEdit && (
        <div className="viewer-plate">
          {!parcelOnly && (
            <>
              <span className="small muted">ทะเบียน</span>
              <PlateEdit
                setId={id}
                plate={d.set.plate}
                placeholder={d.set.plateDisplay}
                startEditing={!d.set.plate}
                onSaved={(plate) => saved({ plate, plateDisplay: plate || d.set.plateDisplay, plateSource: plate ? 'manual' : 'none', plateConfidence: null })}
              />
              <span className="small muted">เลขบาร์</span>
              <PlateEdit kind="bar" setId={id} plate={d.set.barCode ?? null} placeholder="ยังไม่มี" onSaved={(barCode) => saved({ barCode, barCodeSource: barCode ? 'manual' : 'none' })} />
            </>
          )}
          <span className="small muted">เลขพัสดุ</span>
          <PlateEdit
            kind="parcel"
            setId={id}
            plate={d.set.parcelNo ?? null}
            placeholder="ยังไม่มี"
            startEditing={!!parcelOnly && !d.set.parcelNo}
            onSaved={(parcelNo) => saved({ parcelNo, parcelNoSource: parcelNo ? 'manual' : 'none', parcelCheck: parcelNo ? 'ok' : 'missing' })}
          />
          <CopyButton text={d.set.parcelNo} />
          <ParcelCheckPill check={d.set.parcelCheck} reads={d.set.parcelReads} />
          {d.set.parcelReads && <span className="small muted">{parcelReadsText(d.set.parcelReads)}</span>}
        </div>
      )}
      {!d && !error && <span className="spinner" />}
      {d && !d.imagesAvailable && (
        <div className="banner banner-warn">
          ชุดนี้ไม่โหลดรูปในหน้านี้ {d.set.driveUrl && <a className="btn btn-sm btn-primary" href={d.set.driveUrl} target="_blank" rel="noopener noreferrer">เปิดชุดใน Drive ↗</a>}
        </div>
      )}
      {d?.imagesAvailable && (
        <>
          <div className="viewer-tools">
            <button className="btn btn-primary btn-sm" disabled={!!busy || savable.length === 0} onClick={() => void save(savable)} title="บันทึกรูปทุกรูปของชุดนี้เป็นไฟล์ JPG แยกกัน (ไม่ใช่ ZIP)">
              💾 บันทึกทั้งหมด ({savable.length} รูป)
            </button>
            <span className="small muted">ชื่อไฟล์: {photoBaseName(d.set)}_1.jpg, _2.jpg …</span>
            {canHide && hiddenCount > 0 && (
              <label className="checkbox small">
                <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> แสดงรูปที่ซ่อน ({hiddenCount})
              </label>
            )}
          </div>
          {msg && <p className={`banner ${msg.ok ? 'banner-ok' : 'banner-bad'}`} role="status">{msg.text}</p>}
          <div className="set-grid">
            {photos.map(({ step: s, img }) => {
              const label = `${String(s.index + 1).padStart(2, '0')} ${s.label}`;
              if (img?.hidden && !(canHide && showHidden)) {
                return (
                  <figure key={s.id} className="set-photo">
                    <div className="set-photo-missing">🙈 รูปนี้ถูกซ่อน</div>
                    <figcaption>
                      <strong>{label}</strong>
                      {canHide && (
                        <span className="photo-actions">
                          <button className="btn btn-sm" disabled={!!busy} onClick={() => void toggleHidden(img, label)}>เลิกซ่อน</button>
                        </span>
                      )}
                    </figcaption>
                  </figure>
                );
              }
              return (
                <figure key={s.id} className={`set-photo ${img?.hidden ? 'is-hidden' : ''}`}>
                  {img?.displayUrl ? (
                    <SetPhoto img={img} alt={`${s.label} — ${d.set.publicId}`} />
                  ) : (
                    <div className="set-photo-missing">{s.required ? 'ไม่มีรูป' : 'ข้ามขั้นตอน'}</div>
                  )}
                  <figcaption>
                    <strong>
                      {label} {img?.hidden && <span className="pill pill-warn tiny">ซ่อนอยู่</span>}
                    </strong>
                    {img && <span className="small muted">{img.source === 'camera' ? 'กล้อง' : 'อัปโหลดไฟล์'} · เซิร์ฟเวอร์รับ {formatBangkok(img.serverReceivedAt)}</span>}
                    {img?.displayUrl && (
                      <span className="photo-actions">
                        {!img.hidden && (
                          <button className="btn btn-sm" disabled={!!busy} onClick={() => void save([{ step: s, img }])} title={`บันทึกเป็น ${photoFileName(d.set, s.index)}`}>
                            💾 บันทึก
                          </button>
                        )}
                        {/* Hiding is done per set from the list ("ซ่อน" = checked); here only undo an older photo hide. */}
                        {canHide && img.hidden && (
                          <button className="btn btn-sm" disabled={!!busy} onClick={() => void toggleHidden(img, label)}>
                            เลิกซ่อน
                          </button>
                        )}
                      </span>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}

/**
 * One photo of a set. With "load photos straight from Google Drive" on, the browser asks Google
 * directly (no Worker request); if Google refuses or the link format changes, it switches to the
 * Worker copy once, so a photo never goes missing.
 */
function SetPhoto({ img, alt }: { img: { displayUrl: string; directUrl?: string | null; driveViewUrl?: string | null }; alt: string }) {
  const [useWorker, setUseWorker] = useState(!img.directUrl);
  const src = useWorker ? img.displayUrl : img.directUrl!;
  const href = useWorker ? img.displayUrl : img.driveViewUrl ?? img.displayUrl;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => !useWorker && setUseWorker(true)} />
    </a>
  );
}

function SetDetails({ id, onClose, onChanged, onRowChanged }: { id: string; onClose: () => void; onChanged: () => void; onRowChanged?: (patch: Partial<SetRow>) => void }) {
  const me = useMe();
  const { d, error, reload, busy: loadingSet, at } = useSetDetails(id, onRowChanged);
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => setPlate(d?.plate.text ?? ''), [d?.plate.text]);

  async function act(action: string, confirmText: string) {
    if (!confirm(confirmText)) return;
    setBusy(true);
    try {
      await api('POST', `/api/admin/sets/${id}/${action}`);
      onChanged();
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={d ? `รายละเอียด · ${d.set.publicId}` : 'รายละเอียด'}
      onClose={onClose}
      wide
      actions={<RefreshButton onRefresh={reload} at={at} busy={loadingSet} title="โหลดรายละเอียดชุดนี้ใหม่ (สถานะ OCR การจัดเก็บ ประวัติแก้ทะเบียน)" />}
    >
      {error && <p className="banner banner-bad">{error}</p>}
      {!d && !error && <span className="spinner" />}
      {d && (
        <div className="details">
          {!d.recent && (
            <p className="banner banner-warn">
              ชุดเก่า: แดชบอร์ดจะไม่โหลดรูปและภาพย่อ ดูรูปครบทั้งชุดได้ในโฟลเดอร์ Drive
            </p>
          )}
          <dl className="kv">
            <dt>เริ่มรอบ</dt>
            <dd>
              {formatBangkok(d.set.startedAt)} <span className="muted small">({d.startedAtSource === 'device' ? 'รูปแรก ตามนาฬิกาเครื่อง' : 'เวลาที่เซิร์ฟเวอร์รับ'})</span>
            </dd>
            <dt>วันที่ปฏิบัติงาน</dt>
            <dd>{d.set.opDate}</dd>
            <dt>ผู้ถ่าย</dt>
            <dd>{d.set.operator.name}</dd>
            <dt>สถานะ</dt>
            <dd>
              {STATUS_TH[d.set.status] ?? d.set.status} {d.finalizedAt && <span className="muted small">· บันทึกเมื่อ {formatBangkok(d.finalizedAt)}</span>}
            </dd>
            <dt>รูป</dt>
            <dd>
              ใช้งาน {d.set.activeCount} รูป / บังคับ {d.set.requiredCount} รูป
            </dd>
            {(d.set.choices ?? []).map((c: SetChoice) => (
              <Fragment key={c.step}>
                <dt>{c.label}</dt>
                <dd>
                  {c.values.join(', ')}{' '}
                  {c.edit && (
                    <span className="muted small">
                      (เดิม: {c.edit.was} · แก้โดย {c.edit.by} · {formatBangkok(c.edit.at)})
                    </span>
                  )}
                </dd>
              </Fragment>
            ))}
            <dt>เวอร์ชันขั้นตอน</dt>
            <dd>v{d.workflowVersionId}</dd>
            <dt>โฟลเดอร์ Drive</dt>
            <dd>
              <span className="mono small">{d.drive.folderName ?? '—'}</span>{' '}
              {d.set.driveUrl && (
                <a className="btn btn-sm btn-primary" href={d.set.driveUrl} target="_blank" rel="noopener noreferrer">
                  เปิดชุดใน Drive ↗
                </a>
              )}
            </dd>
          </dl>

          <section className="sub-card">
            <h3>ทะเบียนรถ</h3>
            <p className="small muted">
              ที่มา: {PLATE_SRC_TH[d.plate.source] ?? d.plate.source}
              {d.plate.confidence != null && ` · ความมั่นใจ OCR ${(d.plate.confidence * 100).toFixed(0)}%`} · สถานะ OCR: {OCR_STATUS_TH[d.plate.ocrStatus] ?? d.plate.ocrStatus} · คำแทนเมื่อไม่ทราบทะเบียน: “{d.plate.unknownLabel}”
            </p>
            {d.plate.raw && (
              <details>
                <summary className="small">ผลลัพธ์ OCR ดิบ</summary>
                <pre className="raw">{d.plate.raw}</pre>
              </details>
            )}
            {me.can('sets.editPlate') && (
              <form
                className="inline-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setMsg('');
                  try {
                    await api('PUT', `/api/admin/sets/${id}/plate`, { plate });
                    setMsg('บันทึกทะเบียนแล้ว โฟลเดอร์ใน Drive ถูกเปลี่ยนชื่อ โดยยังเป็นโฟลเดอร์เดิม (ID เดิม)');
                    reload();
                    onChanged();
                  } catch (err) {
                    setMsg((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <input className="input" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="เช่น 1กข 2345" aria-label="ทะเบียนที่แก้ไข" />
                <button className="btn btn-primary btn-sm" disabled={busy || d.set.status === 'open'}>บันทึกการแก้ไข</button>
              </form>
            )}
            {me.can('sets.editPlate') && d.set.status !== 'open' && (
              <div className="row-actions">
                <button
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={async () => {
                    setMsg('');
                    try {
                      await api('POST', `/api/admin/sets/${id}/ocr`, { target: 'auto' });
                      setMsg('ส่งอ่านป้ายใหม่แล้ว ผลจะขึ้นภายในไม่กี่วินาทีถึงไม่กี่นาที');
                      setTimeout(reload, 4000);
                    } catch (err) {
                      setMsg((err as Error).message);
                    }
                  }}
                >
                  อ่านป้ายใหม่
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={async () => {
                    setMsg('');
                    try {
                      await api('POST', `/api/admin/sets/${id}/ocr`, { target: 'local' });
                      setMsg('ส่งให้คอม Local OCR แล้ว จะอ่านเมื่อมีคอมเปิดอยู่');
                    } catch (err) {
                      setMsg((err as Error).message);
                    }
                  }}
                >
                  อ่านด้วย Local OCR
                </button>
                {d.vision?.configured && (
                  <button
                    className="btn btn-sm btn-urgent"
                    disabled={busy || d.vision.used >= d.vision.cap}
                    title="ใช้ตอนป้ายด่วนและคอม Local OCR ปิดหมด · ทีละชุด"
                    onClick={async () => {
                      if (!confirm('ส่งชุดนี้ให้ Google Vision อ่านตอนนี้? (ใช้โควตา Vision 1–2 ครั้ง)')) return;
                      setMsg('');
                      try {
                        await api('POST', `/api/admin/sets/${id}/ocr`, { target: 'vision' });
                        setMsg('ส่งให้ Google Vision แล้ว ผลจะขึ้นภายในไม่กี่วินาที');
                        setTimeout(reload, 4000);
                      } catch (err) {
                        setMsg((err as Error).message);
                      }
                    }}
                  >
                    ⚡ ส่ง Google Vision (ด่วน)
                  </button>
                )}
                {d.plate.source === 'manual' && <span className="small muted">ทะเบียนนี้แก้มือแล้ว ผล OCR ใหม่จะไม่ทับ</span>}
              </div>
            )}
            {me.can('sets.editPlate') && d.set.status !== 'open' && d.vision?.configured && (
              <p className="small muted">
                {d.vision.used >= d.vision.cap
                  ? `โควตา Vision เดือนนี้ถึงเพดานแล้ว (${d.vision.used.toLocaleString()} / ${d.vision.cap.toLocaleString()})`
                  : `ปุ่มด่วนใช้โควตา Vision 1–2 ครั้ง (เดือนนี้ใช้ไป ${d.vision.used.toLocaleString()} / ${d.vision.cap.toLocaleString()}) · ทีละชุดเท่านั้น สำหรับป้ายด่วนตอนคอม OCR ปิดหมด`}
              </p>
            )}
            {d.plate.history.length > 0 && (
              <ul className="history-list small">
                {d.plate.history.map((h: any) => (
                  <li key={h.id}>
                    {formatBangkok(h.at)} · {h.source === 'manual' ? `แก้ไขโดย ${h.actor_name ?? '?'}` : ocrSourceLabel(h.source)}: “{h.old_text ?? '—'}” → “{h.new_text ?? '—'}”
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="sub-card">
            <h3>รูปและเวลา</h3>
            <div className="table-scroll">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>ขั้นตอน</th>
                    <th>ครั้งที่</th>
                    <th>สถานะ</th>
                    <th>ที่มา</th>
                    <th>เวลาถ่าย (นาฬิกาเครื่อง)</th>
                    <th>เซิร์ฟเวอร์รับ</th>
                    <th>บันทึกลง Drive</th>
                    <th>EXIF (ไม่ได้ยืนยัน)</th>
                  </tr>
                </thead>
                <tbody>
                  {d.steps.flatMap((s: any) =>
                    s.images.length
                      ? s.images.map((i: any) => (
                          <tr key={i.id} className={i.active ? '' : 'muted'}>
                            <td>
                              {String(s.index + 1).padStart(2, '0')} {s.label}
                            </td>
                            <td>v{i.version}</td>
                            <td>{i.active ? (i.uploadedAt ? 'ใช้งาน' : 'กำลังอัปโหลด') : 'ถูกแทนที่'}{i.hidden && <span className="pill pill-warn tiny">ซ่อนอยู่</span>}</td>
                            <td>{i.source === 'camera' ? 'กล้อง' : 'อัปโหลดไฟล์'}</td>
                            <td>{i.source === 'camera' ? formatBangkok(i.captureTimeDevice) : <span className="muted">ไม่มีข้อมูล</span>}</td>
                            <td>{formatBangkok(i.serverReceivedAt)}</td>
                            <td>{i.uploadedAt ? formatBangkok(i.uploadedAt) : '—'}</td>
                            <td>{i.exifTimeUnverified ?? '—'}</td>
                          </tr>
                        ))
                      : [
                          <tr key={s.id}>
                            <td>
                              {String(s.index + 1).padStart(2, '0')} {s.label}
                            </td>
                            <td colSpan={7} className="muted">
                              {s.required ? 'ไม่มีรูป' : 'ข้ามขั้นตอน'}
                            </td>
                          </tr>,
                        ],
                  )}
                </tbody>
              </table>
            </div>
            <p className="small muted">“เวลาถ่าย” คือนาฬิกาของมือถือขณะถ่าย ส่วน “เซิร์ฟเวอร์รับ” และ “บันทึกลง Drive” เป็นเวลาของเซิร์ฟเวอร์ วันที่ EXIF ในไฟล์ที่อัปโหลดไม่ถือเป็นหลักฐานเวลาถ่ายจริง</p>
          </section>

          {msg && <p className="banner banner-ok">{msg}</p>}

          <div className="details-actions">
            {me.can('sets.check') && !d.hiddenAt && !d.removedAt && (
              <button className="btn" disabled={busy} onClick={() => void act('hide', 'ซ่อนชุดนี้ทั้งชุดจากประวัติปกติ? ไฟล์ใน Drive จะไม่ถูกแตะต้อง')}>ซ่อนชุด</button>
            )}
            {me.can('sets.check') && d.hiddenAt && !d.removedAt && (
              <button className="btn" disabled={busy} onClick={() => void act('unhide', 'แสดงชุดนี้ในประวัติปกติอีกครั้ง?')}>เลิกซ่อน</button>
            )}
            {me.can('sets.remove') && !d.removedAt && (
              <button className="btn btn-danger" disabled={busy} onClick={() => void act('remove', 'ลบชุดนี้ทั้งชุดออกจากประวัติในแอป? โฟลเดอร์และไฟล์ใน Drive จะไม่ถูกลบ')}>
                ลบออกจากประวัติ
              </button>
            )}
            {me.can('sets.restore') && d.removedAt && (
              <button className="btn" disabled={busy} onClick={() => void act('restore', 'กู้คืนชุดนี้กลับเข้าประวัติ?')}>กู้คืนชุด</button>
            )}
            <span className="small muted">การซ่อน/ลบมีผลกับทั้งชุด และไม่ลบอะไรออกจาก Google Drive</span>
          </div>

          {me.can('drive.trash') && d.set.status !== 'open' && d.drive.folderId && (
            <section className="card section details-danger">
              <h3>พื้นที่ Google Drive</h3>
              {d.driveTrashedAt ? (
                <>
                  <p className="small">
                    รูปของชุดนี้ถูกย้ายไปถังขยะ Drive เมื่อ {formatBangkok(d.driveTrashedAt)} · กู้คืนได้ภายใน 30 วัน (หลังจากนั้น Google ลบถาวรเอง)
                  </p>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await api('POST', `/api/admin/sets/${id}/drive-restore`);
                        setMsg('กู้คืนรูปจากถังขยะ Drive แล้ว');
                        onChanged();
                        reload();
                      } catch (e) {
                        setMsg((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    กู้คืนรูปจากถังขยะ
                  </button>
                </>
              ) : (
                <>
                  <p className="small muted">
                    ย้ายโฟลเดอร์รูปของชุดนี้ไปถังขยะ Google Drive เพื่อคืนพื้นที่ ข้อมูลชุด (ทะเบียน เวลา ผู้ถ่าย) ยังอยู่ในประวัติ กู้คืนได้ภายใน 30 วัน
                  </p>
                  <button
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={async () => {
                      const typed = prompt(`พิมพ์รหัสชุด ${d.set.publicId} เพื่อยืนยันย้ายรูปทั้งหมดของชุดนี้ไปถังขยะ Drive`);
                      if (typed == null) return;
                      if (typed.trim().toUpperCase() !== d.set.publicId.toUpperCase()) return setMsg('รหัสชุดไม่ตรง ยกเลิกแล้ว');
                      setBusy(true);
                      try {
                        await api('POST', `/api/admin/sets/${id}/drive-trash`);
                        setMsg('ย้ายรูปไปถังขยะ Drive แล้ว');
                        onChanged();
                        reload();
                      } catch (e) {
                        setMsg((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    ย้ายรูปชุดนี้ไปถังขยะ Drive
                  </button>
                </>
              )}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Bulk delete chosen sets: remove from history, optionally (Super Admin) move their photos to the Drive trash. */
function BulkDelete({ ids, canTrash, onClose, onDone }: { ids: string[]; canTrash: boolean; onClose: () => void; onDone: () => void }) {
  const [trashDrive, setTrashDrive] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const WORD = 'ลบ';
  const ready = !trashDrive || typed.trim() === WORD;
  return (
    <Modal title={ids.length === 1 ? 'ลบชุดนี้' : `ลบ ${ids.length.toLocaleString()} ชุด`} onClose={onClose}>
      <div className="bulk-delete">
        <p>
          ชุดที่เลือกจะ<strong>หายจากประวัติ</strong> (ข้อมูลยังเก็บไว้ ผู้ดูแลสูงสุดกู้คืนได้จากตัวกรอง “ลบออกจากประวัติแล้ว”)
        </p>
        {canTrash ? (
          <label className="checkbox">
            <input type="checkbox" checked={trashDrive} onChange={(e) => setTrashDrive(e.target.checked)} />
            <span>
              ย้าย<strong>รูปใน Google Drive</strong> ไปถังขยะด้วย เพื่อคืนพื้นที่ (กู้คืนได้ภายใน 30 วัน · ชุดที่ยังถ่ายไม่เสร็จจะไม่ถูกแตะ)
            </span>
          </label>
        ) : (
          <p className="small muted">รูปใน Google Drive ยังอยู่ครบ (การลบรูปใน Drive ทำได้เฉพาะผู้ดูแลสูงสุด)</p>
        )}
        {trashDrive && (
          <label className="field">
            <span>พิมพ์ “{WORD}” เพื่อยืนยันลบรูปใน Drive</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </label>
        )}
        {err && <p className="banner banner-bad small">{err}</p>}
        <div className="details-actions">
          <button className="btn" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button
            className="btn btn-danger"
            disabled={busy || !ready}
            onClick={async () => {
              setBusy(true);
              setErr('');
              try {
                const r = await api<{ removed: number; trashQueued: number; skippedOpen: number }>('POST', '/api/admin/sets/bulk-remove', { ids, trashDrive });
                alert(
                  `ลบออกจากประวัติ ${r.removed} ชุด` +
                    (trashDrive ? ` · กำลังย้ายรูป ${r.trashQueued} ชุดไปถังขยะ Drive` : '') +
                    (r.skippedOpen ? ` · ข้าม ${r.skippedOpen} ชุดที่ยังถ่ายไม่เสร็จ (รูปใน Drive ไม่ถูกแตะ)` : ''),
                );
                onDone();
              } catch (e) {
                setErr((e as Error).message);
                setBusy(false);
              }
            }}
          >
            {trashDrive ? `ลบ ${ids.length} ชุด + รูปใน Drive` : `ลบ ${ids.length} ชุดออกจากประวัติ`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Read the plates of many sets again, one request per set, with progress. */
function BulkReread({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const [target, setTarget] = useState<'local' | 'auto'>('local');
  const [progress, setProgress] = useState<{ done: number; ok: number; skipped: number } | null>(null);
  const stop = useRef(false);
  const running = progress != null && progress.done < ids.length;
  async function run() {
    stop.current = false;
    let ok = 0;
    let skipped = 0;
    for (let i = 0; i < ids.length && !stop.current; i++) {
      try {
        await api('POST', `/api/admin/sets/${ids[i]}/ocr`, { target, bulk: true });
        ok++;
      } catch {
        skipped++; // no OCR step / no uploaded photo / not visible
      }
      setProgress({ done: i + 1, ok, skipped });
    }
    onDone();
  }
  return (
    <Modal title={`อ่านป้ายใหม่ ${ids.length.toLocaleString()} ชุด`} onClose={() => { stop.current = true; onClose(); }}>
      <div className="bulk-delete">
        <p>ส่งรูปใบบาร์/ป้ายทะเบียนของชุดเหล่านี้ไปอ่านใหม่ด้วยตัวอ่านล่าสุด ทะเบียนที่<strong>แก้ด้วยมือแล้วจะไม่ถูกเปลี่ยน</strong> · ชุดที่ถ่ายก่อนเปิด OCR จะใช้การตั้งค่าขั้นตอนปัจจุบัน</p>
        <label className="checkbox">
          <input type="radio" name="target" checked={target === 'local'} onChange={() => setTarget('local')} disabled={progress != null} />
          <span><strong>ใช้คอม Local OCR</strong> (ไม่ใช้โควต้า Google Vision · ต้องมีคอมเปิดอยู่)</span>
        </label>
        <label className="checkbox">
          <input type="radio" name="target" checked={target === 'auto'} onChange={() => setTarget('auto')} disabled={progress != null} />
          <span>ตามโหมดที่ตั้งไว้ (อาจใช้ Google Vision ~1–2 ครั้งต่อชุด ภายในเพดานรายเดือน)</span>
        </label>
        {progress && (
          <div>
            <progress max={ids.length} value={progress.done} style={{ width: '100%' }} />
            <p className="small">
              ส่งแล้ว {progress.done}/{ids.length} · สำเร็จ {progress.ok} · ข้าม {progress.skipped} (ไม่มีขั้นตอน OCR หรือยังไม่มีรูป)
              {progress.done === ids.length && ' — ผลจะทยอยขึ้นในหน้าประวัติภายในไม่กี่นาที ดูความคืบหน้าที่หน้า “อ่านป้ายทะเบียน (OCR)”'}
            </p>
          </div>
        )}
        <div className="details-actions">
          {running ? (
            <button className="btn" onClick={() => (stop.current = true)}>หยุด</button>
          ) : (
            <button className="btn" onClick={onClose}>{progress ? 'ปิด' : 'ยกเลิก'}</button>
          )}
          {!progress && (
            <button className="btn btn-primary" onClick={() => void run()}>
              เริ่มอ่าน {ids.length.toLocaleString()} ชุด
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Plate shown as text with ✏️; click to edit in place (Enter saves, Esc cancels). Saved as a manual correction. */
function PlateEdit({
  setId,
  plate,
  placeholder,
  startEditing,
  onSaved,
  kind = 'plate',
}: {
  setId: string;
  plate: string | null;
  placeholder: string;
  startEditing?: boolean;
  onSaved: (plate: string | null) => void;
  /** 'plate' = ทะเบียน, 'bar' = เลขบาร์รถ, 'parcel' = เลขพัสดุ */
  kind?: 'plate' | 'bar' | 'parcel';
}) {
  const [editing, setEditing] = useState(!!startEditing);
  const [value, setValue] = useState(plate ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => setValue(plate ?? ''), [plate]);
  async function save() {
    const v = value.trim();
    if (v === (plate ?? '')) return setEditing(false);
    setBusy(true);
    setErr('');
    try {
      if (kind === 'parcel') {
        const r = await api<{ parcelNo: string | null }>('PUT', `/api/admin/sets/${setId}/parcel`, { parcelNo: v });
        setEditing(false);
        onSaved(r.parcelNo);
      } else if (kind === 'bar') {
        const r = await api<{ barCode: string | null }>('PUT', `/api/admin/sets/${setId}/barcode`, { barCode: v });
        setEditing(false);
        onSaved(r.barCode);
      } else {
        await api('PUT', `/api/admin/sets/${setId}/plate`, { plate: v });
        setEditing(false);
        onSaved(v || null);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!editing) {
    return (
      <button type="button" className={`plate-edit-view ${kind !== 'plate' ? 'is-bar' : ''}`} onClick={() => setEditing(true)} title={kind === 'parcel' ? 'คลิกเพื่อแก้เลขพัสดุ' : kind === 'bar' ? 'คลิกเพื่อแก้เลขบาร์รถ' : 'คลิกเพื่อแก้ทะเบียน'}>
        {plate ? kind !== 'plate' ? <span className="mono">{plate}</span> : <strong>{plate}</strong> : <span className="muted">{placeholder}</span>}
        <span className="plate-edit-pen" aria-hidden>✏️</span>
      </button>
    );
  }
  return (
    <span className="plate-edit">
      <input
        className="input input-sm"
        value={value}
        autoFocus
        maxLength={kind === 'bar' ? 20 : kind === 'parcel' ? 30 : 60}
        placeholder={kind === 'parcel' ? 'เช่น TH47014ZZ3K93C' : kind === 'bar' ? 'เช่น SAM1VFKD36' : 'เช่น บร 7865 (เพชรบุรี)'}
        aria-label={kind === 'parcel' ? 'เลขพัสดุ' : kind === 'bar' ? 'เลขบาร์รถ' : 'ทะเบียน'}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
          if (e.key === 'Escape') {
            setValue(plate ?? '');
            setEditing(false);
          }
        }}
        disabled={busy}
      />
      <button type="button" className="btn btn-sm btn-primary" onClick={() => void save()} disabled={busy}>
        บันทึก
      </button>
      <button type="button" className="btn btn-sm" onClick={() => { setValue(plate ?? ''); setEditing(false); }} disabled={busy}>
        ยกเลิก
      </button>
      {err && <span className="small text-bad">{err}</span>}
    </span>
  );
}

const PARCEL_CHECK_TEXT: Record<string, string> = {
  single: '⚠ อ่านได้ทางเดียว ควรตรวจ',
  conflict: '⚠ บาร์โค้ด/QR/ตัวพิมพ์ ไม่ตรงกัน',
  missing: '⚠ อ่านเลขพัสดุไม่ได้',
  pending: 'กำลังอ่าน…',
};

function parcelReadsText(reads: NonNullable<SetRow['parcelReads']>) {
  const v = (x?: string | null) => x ?? '—';
  return `บาร์โค้ด ${v(reads.barcode)} · QR ${v(reads.qr)} · ตัวพิมพ์ ${v(reads.ocr)}`;
}

function ParcelCheckPill({ check, reads }: { check?: SetRow['parcelCheck']; reads?: SetRow['parcelReads'] }) {
  if (!check || check === 'ok') return null;
  return (
    <span className={`pill tiny ${check === 'pending' ? '' : 'pill-warn'}`} title={reads ? parcelReadsText(reads) : undefined}>
      {PARCEL_CHECK_TEXT[check] ?? check}
    </span>
  );
}

/** Idea I: where the parcel number came from (live scan / typed by hand); OCR and codes from the photo show nothing. */
function ParcelSourceTag({ source }: { source?: SetRow['parcelNoSource'] }) {
  if (source === 'scan') return <span className="pill pill-ok tiny" title="สแกนโค้ดสดก่อนถ่าย (ไม่ได้ใช้ OCR)">สแกน</span>;
  if (source === 'manual') return <span className="pill pill-info tiny" title="พิมพ์เลขเอง">กรอกเอง</span>;
  return null;
}

/** "สถานะงาน" of one set. */
function WorkStatusCell({ r, canEdit, onSaved }: { r: SetRow; canEdit: boolean; onSaved: (patch: Partial<SetRow>) => void }) {
  return (
    <ChoiceCell
      label={`สถานะงาน ${r.publicId}`}
      value={isWorkStatus(r.workStatus) ? r.workStatus : ''}
      options={WORK_STATUSES.map((k) => [k, WORK_STATUS_LABELS[k]])}
      at={r.workStatusAt}
      byName={r.workStatusByName}
      canEdit={canEdit}
      save={async (v) => {
        const res = await api<{ workStatus: string | null; workStatusAt: number; workStatusByName: string }>('PUT', `/api/admin/sets/${r.id}/work-status`, { status: v });
        onSaved({ workStatus: res.workStatus, workStatusAt: res.workStatusAt, workStatusByName: res.workStatusByName });
      }}
    />
  );
}

/** "การตรวจสอบ" of one set: จับคู่ได้ / จับคู่ไม่ได้. */
function MatchCheckCell({ r, canEdit, onSaved }: { r: SetRow; canEdit: boolean; onSaved: (patch: Partial<SetRow>) => void }) {
  return (
    <ChoiceCell
      label={`การตรวจสอบ ${r.publicId}`}
      value={isMatchCheck(r.matchCheck) ? r.matchCheck : ''}
      options={MATCH_CHECKS.map((k) => [k, MATCH_CHECK_LABELS[k]])}
      at={r.matchCheckAt}
      byName={r.matchCheckByName}
      canEdit={canEdit}
      save={async (v) => {
        const res = await api<{ matchCheck: string | null; matchCheckAt: number; matchCheckByName: string }>('PUT', `/api/admin/sets/${r.id}/match-check`, { check: v });
        onSaved({ matchCheck: res.matchCheck, matchCheckAt: res.matchCheckAt, matchCheckByName: res.matchCheckByName });
      }}
    />
  );
}

/** Days left until the return date, or "ลงจุดรับคืน" with the "ลงจุดแล้ว" button once past it. */
function ReturnDueCell({ r, canEdit, onSaved }: { r: SetRow; canEdit: boolean; onSaved: (patch: Partial<SetRow>) => void }) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const due = returnDue(r);
  async function save(dropped: boolean) {
    setSaving(true);
    setErr('');
    try {
      const res = await api<{ returnDropAt: number | null; returnDropByName: string | null }>('PUT', `/api/admin/sets/${r.id}/return-drop`, { dropped });
      onSaved({ returnDropAt: res.returnDropAt, returnDropByName: res.returnDropByName });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="return-due">
      {due.state === 'stopped' && <span className="muted small">— หยุดนับ</span>}
      {due.state === 'dropped' && (
        <>
          <span className="pill pill-info">✓ ลงจุดแล้ว</span>
          <div className="work-status-meta muted">
            โดย {r.returnDropByName ?? '—'} · {shortWhen(r.returnDropAt!)}
          </div>
          {canEdit && (
            <button className="return-undo" disabled={saving} onClick={() => void save(false)} aria-label={`ยกเลิกลงจุดแล้ว ${r.publicId}`}>
              ยกเลิก
            </button>
          )}
        </>
      )}
      {due.state === 'left' && (
        <>
          <span className={`pill ${due.days <= RETURN_SOON_DAYS ? 'pill-warn' : 'pill-ok'}`}>{due.days ? `เหลือ ${due.days} วัน` : 'ครบวันนี้'}</span>
          <div className="work-status-meta muted">ครบ {thaiDate(due.dueDate)}</div>
        </>
      )}
      {due.state === 'over' && (
        <>
          <span className="pill return-over">⚠ ลงจุดรับคืน</span>
          <div className="work-status-meta muted">เกินมา {due.days} วัน</div>
          {canEdit && (
            <button className="btn btn-sm btn-danger" disabled={saving} onClick={() => void save(true)} aria-label={`ลงจุดแล้ว ${r.publicId}`}>
              ลงจุดแล้ว
            </button>
          )}
        </>
      )}
      {err && <div className="small text-bad">{err}</div>}
    </div>
  );
}

/** "11 ม.ค. 2027" from YYYY-MM-DD. */
function thaiDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const month = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][m - 1];
  return `${d} ${month} ${y}`;
}

/** A dropdown that saves right away (or a coloured label without the right), with who changed it. */
function ChoiceCell({
  label,
  value,
  options,
  at,
  byName,
  canEdit,
  save,
}: {
  label: string;
  value: string;
  options: [code: string, text: string][];
  at?: number | null;
  byName?: string | null;
  canEdit: boolean;
  save: (value: string | null) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const cls = `work-status ${value ? `ws-${value}` : 'ws-none'}`;
  async function choose(v: string) {
    setSaving(true);
    setErr('');
    try {
      await save(v || null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="work-status-cell">
      {canEdit ? (
        <select className={cls} value={value} disabled={saving} onChange={(e) => void choose(e.target.value)} aria-label={label}>
          <option value="">{WORK_STATUS_NONE_LABEL}</option>
          {options.map(([k, text]) => (
            <option key={k} value={k}>
              {text}
            </option>
          ))}
        </select>
      ) : value ? (
        <span className={`${cls} work-status-label`}>{options.find(([k]) => k === value)?.[1]}</span>
      ) : (
        <span className="muted">ยังไม่ระบุ</span>
      )}
      {value && at != null && (
        <div className="work-status-meta muted">
          แก้โดย {byName ?? '—'} · {shortWhen(at)}
        </div>
      )}
      {err && <div className="small text-bad">{err}</div>}
    </div>
  );
}

/** "14:12" for today (Bangkok), otherwise "13/12 14:12". */
function shortWhen(ms: number): string {
  const t = formatBangkok(ms); // "2026-12-14 14:12:05"
  const today = formatBangkok(Date.now()).slice(0, 10);
  return t.slice(0, 10) === today ? t.slice(11, 16) : `${Number(t.slice(8, 10))}/${Number(t.slice(5, 7))} ${t.slice(11, 16)}`;
}

/** What was ticked in the set's tick steps (e.g. แพลตฟอร์ม). A ticked "อื่น ๆ" can be replaced with the real name. */
function ChoicePills({ r, canEdit, onSaved }: { r: SetRow; canEdit: boolean; onSaved: (choices: SetChoice[]) => void }) {
  if (!r.choices?.length) return <span className="muted">—</span>;
  return (
    <>
      {r.choices.map((c) => {
        const other = editableValue(c);
        return (
          <div key={c.step} className="choice-pills">
            {c.values
              .filter((v) => v !== other)
              .map((v) => (
                <span key={v} className="pill pill-info" title={c.label}>
                  {v}
                </span>
              ))}
            {other !== null && <OtherChoice setId={r.id} c={c} value={other} canEdit={canEdit} onSaved={onSaved} />}
          </div>
        );
      })}
    </>
  );
}

function OtherChoice({ setId, c, value, canEdit, onSaved }: { setId: string; c: SetChoice; value: string; canEdit: boolean; onSaved: (choices: SetChoice[]) => void }) {
  /** Text being typed; null = not editing. */
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pill = <span className={`pill ${c.edit ? 'pill-info' : 'pill-warn'}`}>{value}</span>;
  const close = () => {
    setDraft(null);
    setErr('');
  };
  async function save() {
    if (draft === null || busy) return;
    const v = draft.trim();
    if (v === (c.edit?.now ?? '')) return close();
    setBusy(true);
    setErr('');
    try {
      const res = await api<{ choices: SetChoice[] }>('PUT', `/api/admin/sets/${setId}/choice`, { step: c.step, value: v });
      setDraft(null);
      onSaved(res.choices);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (draft !== null)
    return (
      <span className="plate-edit choice-edit">
        <input
          className="input input-sm"
          value={draft}
          autoFocus
          maxLength={MAX_CHOICE_LENGTH}
          placeholder={`พิมพ์ชื่อ${c.label}`}
          aria-label={c.label}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
            if (e.key === 'Escape') close();
          }}
        />
        <button type="button" className="btn btn-sm btn-primary" onClick={() => void save()} disabled={busy}>
          บันทึก
        </button>
        <button type="button" className="btn btn-sm" onClick={close} disabled={busy}>
          ยกเลิก
        </button>
        {c.edit && <span className="small muted">ลบให้ว่างแล้วบันทึก = กลับเป็น “{c.edit.was}”</span>}
        {err && <span className="small text-bad">{err}</span>}
      </span>
    );
  return (
    <div>
      {canEdit ? (
        <button type="button" className="plate-edit-view" onClick={() => setDraft(c.edit?.now ?? '')} title={`คลิกเพื่อแก้${c.label}`}>
          {pill}
          <span className="plate-edit-pen" aria-hidden>✏️</span>
        </button>
      ) : (
        pill
      )}
      {c.edit && (
        <div className="work-status-meta muted">
          เดิม: {c.edit.was} · แก้โดย {c.edit.by} · {shortWhen(c.edit.at)}
        </div>
      )}
    </div>
  );
}
