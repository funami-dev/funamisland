// Eine gemeinsame Insel. Der Server kennt Startwert, Uhr und Mitspieler; Welt, Wetter und Bewohner
// rechnet jeder Browser selbst aus, weil sie nur von Startwert und Uhr abhängen.
import { DurableObject } from 'cloudflare:workers';
import { HALF, onBits } from '../src/grid.js';
import { cleanLook } from '../src/look.js';
import { cleanAct, cleanText, CLOSED, HEAR, MAX_PLAYERS, PING, PONG, round, SPEED, WORLD } from '../src/protocol.js';

const SLACK = 1.25, RESERVE = 6; // Zuschlag aufs Lauftempo und Vorrat in Kacheln, falls Nachrichten gebündelt ankommen
const RATE = 12, BURST = 40; // Nachrichten pro Sekunde und Vorrat
const MAX_BYTES = 1000;
const BREATH = 5; // so viele Sprechblasen am Stück, danach eine pro Sekunde

export class Island extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.island = ctx.storage.kv.get('island'); // {seed, epoch}
    const survey = ctx.storage.kv.get('survey'); // {sum, bits, world}, entsteht kurz nach dem Anlegen
    this.survey = survey?.world === WORLD ? survey : undefined;
    // Lebenszeichen beantwortet Cloudflare, ohne die Insel aufzuwecken
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  async create(seed) {
    if (this.island) return;
    const island = { seed, epoch: Date.now() };
    this.ctx.storage.kv.put('island', island);
    this.island = island;
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Vermisst die Insel: welche Stellen sind begehbar? Bis dahin prüft der Server nur das Tempo. */
  async alarm() {
    if (!this.island || this.survey) return;
    const [{ generate }, { fingerprint, walkable }] = await Promise.all([import('../src/world.js'), import('../src/walk.js')]);
    const { objects, land, gate } = generate(this.island.seed), bits = walkable(objects, land, gate).bits();
    const survey = { sum: fingerprint(objects, bits), bits, world: WORLD };
    this.ctx.storage.kv.put('survey', survey);
    this.survey = survey;
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    if (!this.island) { server.accept(); server.close(CLOSED.unknown, 'unbekannt'); return new Response(null, { status: 101, webSocket: client }); }
    if (!this.survey && await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now()); // neue Fassung der Welt: neu vermessen
    this.ctx.acceptWebSocket(server);
    this.send(server, { t: 'insel', ...this.island, now: Date.now(), world: WORLD, sum: this.survey?.sum });
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, data) {
    const was = ws.deserializeAttachment() ?? { fuel: BURST, at: Date.now() }, now = Date.now(), gone = Math.max(0, now - was.at) / 1000;
    const p = { ...was, at: now, fuel: Math.min(BURST, was.fuel + gone * RATE) - 1 };
    if (typeof data !== 'string' || data.length > MAX_BYTES || p.fuel < 0) return this.dismiss(ws, CLOSED.refused, 'abgelehnt');
    let msg;
    try { msg = JSON.parse(data); } catch { /* unten abgewiesen */ }
    if (!msg || typeof msg !== 'object') return this.dismiss(ws, CLOSED.refused, 'abgelehnt');

    if (msg.t === 'rein' && !p.id) return this.enter(ws, p, msg);
    if (!p.id) { ws.serializeAttachment(p); return; }
    if (msg.t === 'geh') {
      p.reach = Math.min(RESERVE, p.reach + gone * SPEED * SLACK);
      const x = round(Number(msg.x)), y = round(Number(msg.y)), far = Math.hypot(x - p.x, y - p.y);
      if (this.allowed(x, y) && far <= p.reach) {
        p.reach -= far; p.x = x; p.y = y;
        this.tell({ t: 'geh', id: p.id, x, y }, ws);
      } else this.send(ws, { t: 'halt', x: p.x, y: p.y });
    } else if (msg.t === 'tut') {
      p.act = cleanAct(msg.act, p.x, p.y);
      this.tell({ t: 'tut', id: p.id, act: p.act }, ws);
    } else if (msg.t === 'sag') {
      const text = cleanText(msg.text);
      p.breath = Math.min(BREATH, (p.breath ?? BREATH) + (now - (p.spoke ?? now)) / 1000); p.spoke = now;
      if (text && p.breath >= 1) { // wird nur weitergereicht, nirgends gespeichert
        p.breath--;
        for (const [other, q] of this.players()) if (Math.hypot(q.x - p.x, q.y - p.y) <= HEAR) this.send(other, { t: 'sag', id: p.id, text });
      }
    } else if (msg.t === 'look') {
      const look = cleanLook(msg.look);
      if (look) { p.look = look; this.tell({ t: 'neu', id: p.id, look, x: p.x, y: p.y, act: p.act }, ws); }
    }
    ws.serializeAttachment(p);
  }

  enter(ws, p, msg) {
    const look = cleanLook(msg.look), x = round(Number(msg.x)), y = round(Number(msg.y)), key = String(msg.key ?? '').slice(0, 40);
    if (!look || key.length < 16 || !this.allowed(x, y)) return this.dismiss(ws, CLOSED.refused, 'abgelehnt');
    // Dieselbe Seite meldet sich nach einem Funkloch neu, bevor die alte Verbindung aufgefallen ist
    for (const [old, q] of this.players()) if (q.key === key) this.dismiss(old, CLOSED.replaced, 'ersetzt');
    const others = this.players().map(([, q]) => ({ id: q.id, look: q.look, x: q.x, y: q.y, act: q.act }));
    if (others.length >= MAX_PLAYERS) return this.dismiss(ws, CLOSED.full, 'voll');
    let id = 1;
    while (others.some((o) => o.id === id)) id++;
    ws.serializeAttachment({ ...p, id, key, look, x, y, reach: RESERVE });
    this.send(ws, { t: 'da', id, x, y, others });
    this.tell({ t: 'neu', id, look, x, y }, ws);
  }

  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }

  allowed(x, y) { return Math.abs(x) < HALF && Math.abs(y) < HALF && (!this.survey || onBits(this.survey.bits, x, y)); }
  /** Alle, die gerade auf der Insel sind. Die Angaben hängen an der Verbindung und überstehen den Schlaf. */
  players() { return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment()]).filter(([, p]) => p?.id); }
  leave(ws) {
    const p = ws.deserializeAttachment();
    if (!p?.id) return;
    ws.serializeAttachment(null);
    this.tell({ t: 'weg', id: p.id }, ws);
  }
  dismiss(ws, code, reason) { this.leave(ws); try { ws.close(code, reason); } catch { /* schon zu */ } }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch { /* gerade weg, das Schließen folgt */ } }
  tell(msg, except) { const text = JSON.stringify(msg); for (const [ws] of this.players()) if (ws !== except) try { ws.send(text); } catch { /* ebenso */ } }
}
