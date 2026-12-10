import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

/**
 * "Doorbell" for Local OCR computers (Durable Object, SQLite-backed so it runs on the free plan).
 *
 * Each Local OCR computer keeps one WebSocket open to this object (outbound from the office,
 * so it works behind any router/NAT). When a plate is handed to Local OCR, the Worker rings
 * the bell (/notify) and every connected computer gets {"type":"work"}; it then asks for the
 * job through the normal /api/ocr-agent/poll claim, so two computers still never read the
 * same plate. The socket carries no jobs or photos, only the wake-up message.
 *
 * Cost on the free plan:
 *  - Hibernation API (ctx.acceptWebSocket): while nobody rings, the object sleeps and is not
 *    billed for duration even though the sockets stay open.
 *  - Keep-alive "ping" is answered by setWebSocketAutoResponse without waking the object.
 *  - Nothing is stored: zero SQLite rows read or written.
 * One object for the whole system (idFromName('ocr')).
 */
export class OcrHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // Only open sockets (a socket we just closed can stay listed until the other side answers).
    const sockets = this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
    if (url.pathname === '/connect') {
      const agentId = req.headers.get('X-Agent-Id') ?? '';
      if (!agentId || req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      // One socket per computer: a reconnect replaces the old (possibly half-dead) one.
      for (const ws of this.ctx.getWebSockets(agentId)) ws.close(4000, 'replaced');
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], [agentId]);
      pair[1].send(JSON.stringify({ type: 'hello' }));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === '/notify') {
      const msg = JSON.stringify({ type: 'work' });
      let sent = 0;
      for (const ws of sockets) {
        try {
          ws.send(msg);
          sent++;
        } catch { /* closing */ }
      }
      return Response.json({ sent });
    }
    if (url.pathname === '/connected') {
      return Response.json({ agents: [...new Set(sockets.flatMap((ws) => this.ctx.getTags(ws)))] });
    }
    if (url.pathname === '/kick') {
      const agentId = url.searchParams.get('agent') ?? '';
      for (const ws of this.ctx.getWebSockets(agentId)) ws.close(4001, 'disabled');
      return Response.json({ ok: true });
    }
    return new Response('Not found', { status: 404 });
  }

  // Computers only send "ping" (auto-answered). Anything else is ignored.
  async webSocketMessage() {}

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch { /* already closed */ }
  }
}

// ---------- helpers used by the Worker (all best effort: the slow poll still works without them) ----------
const hub = (env: Env) => env.OCR_HUB?.get(env.OCR_HUB.idFromName('ocr'));

/** Ring the bell: Local OCR computers that are connected ask for work right away. */
export async function notifyLocalOcr(env: Env): Promise<number> {
  const h = hub(env);
  if (!h) return 0;
  try {
    const r = await h.fetch('https://hub/notify', { method: 'POST' });
    return ((await r.json()) as { sent: number }).sent;
  } catch (e) {
    console.error('ocr hub notify', e);
    return 0;
  }
}

/** Ids of Local OCR computers that have the bell connection open right now. */
export async function connectedAgents(env: Env): Promise<string[]> {
  const h = hub(env);
  if (!h) return [];
  try {
    return ((await (await h.fetch('https://hub/connected')).json()) as { agents: string[] }).agents;
  } catch (e) {
    console.error('ocr hub connected', e);
    return [];
  }
}

/** Close a disabled/deleted computer's connection. */
export async function kickAgent(env: Env, agentId: string) {
  const h = hub(env);
  if (!h) return;
  try {
    await h.fetch(`https://hub/kick?agent=${encodeURIComponent(agentId)}`, { method: 'POST' });
  } catch (e) {
    console.error('ocr hub kick', e);
  }
}

/** Forward an authenticated agent's WebSocket upgrade to the hub. */
export async function connectAgent(env: Env, req: Request, agentId: string): Promise<Response> {
  const h = hub(env);
  if (!h) return Response.json({ error: { code: 'not_available', message: 'Push is not enabled on this server.' } }, { status: 404 });
  if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return Response.json({ error: { code: 'upgrade_required', message: 'Expected WebSocket.' } }, { status: 426 });
  }
  const headers = new Headers(req.headers);
  headers.delete('Authorization');
  headers.set('X-Agent-Id', agentId); // set by us after the token check, never trusted from the client
  return h.fetch('https://hub/connect', { headers });
}
