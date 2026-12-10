// Vehicle Photos — Local OCR computer.
// Asks the server for plate photos, reads them here (OpenCV + Tesseract), sends back the result.
// Run on as many computers as you like: whichever is switched on takes the next plate.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir, hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDocument, readParcel, readPlate, shutdown } from './plate.mjs';
import { selfUpdate } from './update.mjs';

const VERSION = '1.9.0';
const cfgFile = new URL('./config.json', import.meta.url);
const exampleFile = new URL('./config.example.json', import.meta.url);

const here = dirname(fileURLToPath(import.meta.url));
// A copy of config.json outside the program folder, so a freshly unzipped copy (e.g. an
// "update" zip opened from Downloads instead of over the old folder) keeps this computer's token.
const backupDir = join(homedir(), '.vehicle-photos-ocr');
const backupFile = join(backupDir, 'config.json');

const parseCfg = (text) => JSON.parse(String(text).replace(/^\uFEFF/, ''));

async function saveBackup(cfg) {
  try {
    await mkdir(backupDir, { recursive: true, mode: 0o700 });
    await writeFile(backupFile, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  } catch { /* best effort */ }
}

/**
 * config.json files of other copies of this program on this computer: the home-folder backup,
 * then "ocr-agent*" folders next to this one and in Downloads / Desktop (up to 2 levels, since a
 * zip can unpack into a folder inside a folder). Newest first. Never this folder itself.
 */
function findOtherConfigs() {
  const self = resolve(here);
  const found = [];
  const add = (file) => {
    try {
      if (resolve(dirname(file)) === self || found.some((f) => f.file === file)) return;
      const cfg = parseCfg(readFileSync(file, 'utf8'));
      if (typeof cfg.token === 'string' && cfg.token.startsWith('vpa_')) found.push({ file, cfg, mtime: statSync(file).mtimeMs });
    } catch { /* missing or unreadable */ }
  };
  const scan = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory() || !/^ocr-agent/i.test(e.name)) continue;
      add(join(dir, e.name, 'config.json'));
      if (depth > 1) scan(join(dir, e.name), depth - 1);
    }
  };
  add(backupFile);
  const home = homedir();
  for (const dir of new Set([dirname(self), join(home, 'Downloads'), join(home, 'Desktop'), home])) scan(dir, 2);
  const isBackup = (f) => f.file === backupFile;
  return [...found.filter(isBackup), ...found.filter((f) => !isBackup(f)).sort((a, b) => b.mtime - a.mtime)];
}

async function ping(server, token) {
  const res = await fetch(`${server}/api/ocr-agent/ping`, { headers: { Authorization: `Bearer ${token}` } }).catch((e) => ({ ok: false, status: e.message }));
  return res.ok ? (await res.json()).name ?? '' : null;
}

/** First run without config.json: reuse this computer's earlier setup if there is one, else ask for the token. */
async function firstRunSetup() {
  const example = existsSync(exampleFile) ? parseCfg(await readFile(exampleFile, 'utf8')) : {};
  const server = (process.env.VP_SERVER || example.server || '').replace(/\/$/, '');
  for (const { file, cfg: old } of findOtherConfigs()) {
    const oldServer = (old.server || server).replace(/\/$/, '');
    const name = await ping(oldServer, old.token);
    if (name === null) continue;
    const cfg = { ...old, server: oldServer };
    await writeFile(cfgFile, JSON.stringify(cfg, null, 2));
    await saveBackup(cfg);
    console.log(`ใช้การตั้งค่าเดิมของเครื่องนี้ (จาก ${file}) — เครื่อง "${name}" ไม่ต้องใส่ token ใหม่\n`);
    return cfg;
  }
  console.log('=== ตั้งค่าครั้งแรก / First-time setup ===');
  console.log('ถ้าเครื่องนี้เคยติดตั้งแล้ว: ปิดหน้าต่างนี้ แล้วเปิด start จากโฟลเดอร์เดิมแทน (โปรแกรมอัปเดตตัวเอง)');
  console.log('ในแดชบอร์ด: เมนู "อ่านป้ายทะเบียน (OCR)" -> + เพิ่มเครื่อง -> คัดลอก token (ขึ้นต้นด้วย vpa_)');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.setPrompt('วาง token แล้วกด Enter (คลิกขวาเพื่อวาง) / Paste token: ');
  rl.prompt();
  // Read line by line so a pasted multi-line block (the whole config from the dashboard) works too.
  for await (const line of rl) {
    const text = line.trim();
    const token = /"token"\s*:\s*"([^"]+)"/.exec(text)?.[1] ?? (/^"?vpa_/.test(text) ? text.replace(/^"|"[,]?$/g, '') : null);
    if (!token) {
      // Other lines of a pasted JSON block ({, "server": …, }) are simply skipped.
      if (text && !/^[{}]|"server"|"minConfidence"/.test(text)) console.log('token ไม่ถูกต้อง ต้องขึ้นต้นด้วย vpa_ ลองใหม่');
      if (!/^[{}]|"server"|"minConfidence"/.test(text)) rl.prompt();
      continue;
    }
    const name = await ping(server, token);
    if (name === null) {
      console.log('เชื่อมต่อไม่สำเร็จ — ตรวจว่าคัดลอก token ครบ และเครื่องนี้ไม่ได้ถูกลบในแดชบอร์ด');
      rl.prompt();
      continue;
    }
    const cfg = { server, token, minConfidence: example.minConfidence ?? 0.7 };
    await writeFile(cfgFile, JSON.stringify(cfg, null, 2));
    await saveBackup(cfg);
    console.log(`บันทึก config.json แล้ว — เครื่องนี้คือ "${name}"\n`);
    rl.close();
    return cfg;
  }
  console.log('ยกเลิกการตั้งค่า');
  process.exit(1);
}

const cfg = existsSync(cfgFile)
  ? parseCfg(await readFile(cfgFile, 'utf8'))
  : process.stdin.isTTY
    ? await firstRunSetup()
    : {};
// Keep the home-folder copy current (also creates it for computers set up before 1.7.1).
if (typeof cfg.token === 'string' && cfg.token.startsWith('vpa_') && !process.env.VP_TOKEN) {
  const saved = existsSync(backupFile) ? await readFile(backupFile, 'utf8').catch(() => '') : '';
  if (saved !== JSON.stringify(cfg, null, 2)) await saveBackup(cfg);
}
const SERVER = (process.env.VP_SERVER || cfg.server || '').replace(/\/$/, '');
const TOKEN = process.env.VP_TOKEN || cfg.token || '';
// Below this confidence the plate is not filled in (it stays "ไม่ระบุ" for an admin to check).
const MIN_CONFIDENCE = Number(process.env.VP_MIN_CONFIDENCE || cfg.minConfidence || 0.7);

if (!SERVER || !TOKEN) {
  console.error('ยังไม่ได้ตั้งค่า: คัดลอก config.example.json เป็น config.json แล้วใส่ server และ token จากแดชบอร์ด');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${TOKEN}`, 'X-Agent-Version': `${VERSION} ${hostname()}`.slice(0, 40) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString('th-TH');

async function api(method, path, body) {
  const res = await fetch(SERVER + path, {
    method,
    headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    console.error(`[${now()}] token ไม่ถูกต้องหรือเครื่องนี้ถูกปิดใช้งานในแดชบอร์ด`);
    process.exit(2);
  }
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res;
}

// ---------- "Doorbell" (1.8.0+): a WebSocket that tells this computer when a plate is waiting ----------
// The socket only carries a wake-up message; the job itself is still claimed with /poll, so two
// computers never read the same plate. While it is open we ask the server only every few minutes
// (instead of every 30 s), which saves most of the free daily requests and database reads.
// If it drops, we go back to normal polling and reconnect with a growing delay.
// config.json "push": false (or VP_PUSH=0) turns it off.
const PUSH = cfg.push !== false && process.env.VP_PUSH !== '0' && typeof WebSocket === 'function';
const bell = { ws: null, open: false, rang: false, wake: null, fails: 0, timer: null, pinger: null, lastPong: 0, started: false, stopped: false };

function ring() {
  bell.rang = true;
  bell.wake?.();
}

/** Sleep up to ms, but wake early when the doorbell rings or the connection drops. */
function waitForWork(ms) {
  if (bell.rang) { bell.rang = false; return Promise.resolve(); }
  return new Promise((done) => {
    const t = setTimeout(finish, ms);
    function finish() { clearTimeout(t); bell.wake = null; bell.rang = false; done(); }
    bell.wake = finish;
  });
}

function connectBell() {
  if (bell.stopped) return;
  bell.started = true;
  let openedAt = 0;
  let ws;
  try {
    ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/api/ocr-agent/ws`, { headers });
  } catch (e) {
    return retryBell(e.message);
  }
  bell.ws = ws;
  // Node does not always fire "close" when the connection could not be made (only "error"),
  // and a half-open connect could hang: end() runs exactly once for whichever comes first.
  let ended = false;
  const connectTimer = setTimeout(() => end(1006), 30_000);
  ws.addEventListener('open', () => {
    clearTimeout(connectTimer);
    openedAt = Date.now();
    bell.open = true;
    bell.lastPong = Date.now();
    if (bell.fails > 0 || !bell.announced) console.log(`[${now()}] ต่อสายแจ้งงานแบบสด (WebSocket) แล้ว — มีป้ายใหม่จะได้ทันที`);
    bell.announced = true;
    // Keep-alive: the server answers "ping" without waking up (free). No answer for 3 minutes = dead line.
    bell.pinger = setInterval(() => {
      if (Date.now() - bell.lastPong > 180_000) { try { ws.close(); } catch { /* */ } end(1006); return; }
      try { ws.send('ping'); } catch { /* closing */ }
    }, 60_000);
  });
  ws.addEventListener('message', (e) => {
    const text = String(e.data);
    if (text === 'pong') { bell.lastPong = Date.now(); return; }
    bell.lastPong = Date.now();
    let msg = {};
    try { msg = JSON.parse(text); } catch { /* ignore */ }
    // "hello" after (re)connecting: check once for anything queued while we were away.
    if (msg.type === 'work' || msg.type === 'hello') ring();
  });
  ws.addEventListener('error', () => { if (!openedAt) end(1006); });
  ws.addEventListener('close', (e) => end(e.code));
  function end(code) {
    if (ended) return;
    ended = true;
    clearTimeout(connectTimer);
    if (!openedAt) { try { ws.close(); } catch { /* */ } }
    const wasOpen = bell.open;
    bell.open = false;
    bell.ws = null;
    clearInterval(bell.pinger);
    if (bell.stopped) return;
    if (openedAt && Date.now() - openedAt > 60_000) bell.fails = 0; // it worked for a while: start the delays over
    if (code === 4001) console.error(`[${now()}] เครื่องนี้ถูกปิดใช้งานในแดชบอร์ด`);
    if (wasOpen) console.log(`[${now()}] สายแจ้งงานหลุด (${code}) — กลับไปถามตามรอบปกติระหว่างต่อใหม่`);
    if (wasOpen) bell.wake?.(); // ask once now, then poll normally until it is back
    retryBell();
  }
}

function retryBell(reason) {
  if (bell.stopped) return;
  bell.fails++;
  // 5 s, 10 s, 20 s … up to 30 minutes (e.g. a server without the doorbell).
  const wait = Math.min(1800, 5 * 2 ** Math.min(bell.fails - 1, 9));
  if (reason) console.error(`[${now()}] ต่อสายแจ้งงานไม่ได้ (${reason}) — ลองใหม่ใน ${wait} วินาที`);
  clearTimeout(bell.timer);
  bell.timer = setTimeout(connectBell, wait * 1000);
}

function stopBell() {
  bell.stopped = true;
  clearTimeout(bell.timer);
  clearInterval(bell.pinger);
  try { bell.ws?.close(); } catch { /* */ }
  bell.wake?.();
}

let stopping = false;
process.on('SIGINT', () => { stopping = true; console.log('\nกำลังหยุด…'); stopBell(); });

console.log(`Local OCR v${VERSION} — เชื่อมต่อ ${SERVER}`);
console.log('กำลังเตรียม OpenCV + Tesseract (ครั้งแรกอาจใช้เวลาสักครู่)…');
let failures = 0;
let announcedIdle = false;
// Idle back-off (1.9.0): without the live doorbell, a computer that has had nothing to do for a
// while asks less often (x2 after 10 minutes, x4 after 30, at most every 2 minutes). Any job
// resets it. Saves free daily requests / database reads at night and on quiet days.
let idleSince = 0;
function idleSeconds(pollSeconds) {
  const idleMin = idleSince ? (Date.now() - idleSince) / 60_000 : 0;
  const factor = idleMin >= 30 ? 4 : idleMin >= 10 ? 2 : 1;
  return Math.max(pollSeconds, Math.min(120, pollSeconds * factor));
}
// Self-update check: at start, then every 3 hours, and only between jobs. config.json "autoUpdate": false turns it off.
const AUTO_UPDATE = cfg.autoUpdate !== false && process.env.VP_AUTO_UPDATE !== '0';
let nextUpdateCheck = 0;
while (!stopping) {
  if (AUTO_UPDATE && Date.now() >= nextUpdateCheck) {
    nextUpdateCheck = Date.now() + 3 * 3600_000;
    try {
      if (await selfUpdate(SERVER, VERSION, (m) => console.log(`[${now()}] ${m}`))) {
        stopBell();
        await shutdown();
        process.exit(0); // the start script starts the new version in a few seconds
      }
    } catch (e) {
      console.error(`[${now()}] อัปเดตอัตโนมัติไม่สำเร็จ (${e.message}) — ใช้เวอร์ชันเดิมต่อ`);
    }
  }
  try {
    bell.rang = false; // this ask covers any ring so far
    const { job, pollSeconds, pushPollSeconds, retrySeconds } = await (await api('POST', '/api/ocr-agent/poll', {})).json();
    failures = 0;
    // Only servers that have the doorbell send pushPollSeconds.
    if (PUSH && pushPollSeconds && !bell.started) connectBell();
    if (!job) {
      const live = bell.open && pushPollSeconds;
      if (!announcedIdle) {
        console.log(`[${now()}] พร้อมทำงาน — รอป้ายใหม่ (${live ? `แจ้งสดทาง WebSocket · ถามเผื่อทุก ${Math.round(pushPollSeconds / 60)} นาที` : `ถามทุก ${pollSeconds} วินาที`})`);
        announcedIdle = true;
      }
      if (!idleSince) idleSince = Date.now();
      let wait = live ? pushPollSeconds : idleSeconds(pollSeconds);
      // A plate is waiting for the primary computer (this one is a backup), or one this computer
      // failed a moment ago: the server says when it becomes ours, so look again then.
      if (retrySeconds) wait = Math.min(wait, retrySeconds);
      await waitForWork(wait * 1000);
      continue;
    }
    announcedIdle = false;
    idleSince = 0;
    try {
      const img = Buffer.from(await (await api('GET', job.imageUrl)).arrayBuffer());
      if (job.kind === 'parcel') {
        const r = await readParcel(img);
        await api('POST', `/api/ocr-agent/jobs/${job.id}/result`, { text: r.text, plate: null, confidence: r.confidence, parcelNo: r.parcelNo });
        console.log(`[${now()}] ${job.publicId ?? job.id} (ใบปะหน้าพัสดุ): ${r.parcelNo ?? 'ไม่พบเลขพัสดุ'} · ${r.timings.totalMs} ms`);
        continue;
      }
      const r = job.kind === 'document' ? await readDocument(img) : await readPlate(img);
      const plate = r.plate && r.confidence >= MIN_CONFIDENCE ? r.plate : null;
      await api('POST', `/api/ocr-agent/jobs/${job.id}/result`, { text: r.text, plate, confidence: r.confidence, barCode: r.barCode ?? null });
      console.log(`[${now()}] ${job.publicId ?? job.id}${job.kind === 'document' ? ' (ใบบาร์รถ)' : ''}: ${plate ?? `ไม่แน่ใจ (${r.plate ?? 'อ่านไม่ได้'})`} · ${Math.round(r.confidence * 100)}%${r.barCode ? ` · บาร์ ${r.barCode}` : ''} · ${r.timings.totalMs} ms`);
    } catch (e) {
      console.error(`[${now()}] อ่านป้าย ${job.publicId ?? job.id} ไม่สำเร็จ: ${e.message}`);
      await api('POST', `/api/ocr-agent/jobs/${job.id}/result`, { error: String(e.message).slice(0, 300) }).catch(() => {});
    }
  } catch (e) {
    failures++;
    const wait = Math.min(300, 5 * 2 ** Math.min(failures, 6));
    console.error(`[${now()}] ติดต่อเซิร์ฟเวอร์ไม่ได้ (${e.message}) — ลองใหม่ใน ${wait} วินาที`);
    await sleep(wait * 1000);
  }
}
stopBell();
await shutdown();
process.exit(0);
