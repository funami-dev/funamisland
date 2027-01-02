// Eine gemeinsame Insel. Der Server kennt Startwert, Uhr und Mitspieler; Welt, Wetter und Bewohner
// rechnet jeder Browser selbst aus, weil sie nur von Startwert und Uhr abhängen.
import { DurableObject } from 'cloudflare:workers';
import { HALF, onBits } from '../src/grid.js';
import { cleanLook } from '../src/look.js';
import { claim, HOMES, OWNER, pack, unpack, vacate } from '../src/home.js';
import { cleanBeds, tend } from '../src/garden.js';
import { cleanSoup, stew } from '../src/harvest.js';
import { cleanCalls, host, invite } from '../src/calls.js';
import { cleanSlips, collect, slip, SLIP } from '../src/post.js';
import { accept, cleanMuseum } from '../src/museum.js';
import { BOARD, timetable } from '../src/ferry.js';
import { cellAt, cleanGut, found, gear, MACHINES, packGut, packYard, spot, work, yard } from '../src/estate.js';
import { cleanAct, cleanHeld, cleanPet, cleanText, CLOSED, HEAR, hoursAt, MAX_PLAYERS, PING, PONG, round, SPEED, WORLD } from '../src/protocol.js';

const SLACK = 1.25, RESERVE = 6; // Zuschlag aufs Lauftempo und Vorrat in Kacheln, falls Nachrichten gebündelt ankommen
const RATE = 12, BURST = 40; // Nachrichten pro Sekunde und Vorrat
const MAX_BYTES = 1300; // ein voll eingerichtetes Haus braucht am meisten
const LATE = 0.1; // Spielstunden Nachsicht beim Ein- und Aussteigen, zwei Sekunden
const REACH = 4.5; // so weit steht man beim Ein- und Aussteigen höchstens von der Maschine
const SAVE = 4000; // so lange darf der Stand des Guts ungesichert sein, Millisekunden
const BREATH = 5; // so viele Sprechblasen am Stück, danach eine pro Sekunde

export class Island extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.island = ctx.storage.kv.get('island'); // {seed, epoch}
    this.homes = ctx.storage.kv.get('homes') ?? Array(HOMES).fill(null); // wer in den leeren Häusern wohnt, siehe home.js
    this.calls = cleanCalls(ctx.storage.kv.get('calls')); // welche Bewohner gerade wen besuchen, siehe calls.js
    this.museum = cleanMuseum(ctx.storage.kv.get('museum')); // {Art: wer sie geschenkt hat}
    if (this.island) this.gut = cleanGut(ctx.storage.kv.get('gut')) ?? found(Date.now(), this.island.epoch); // Felder, Maschinen und Silo, siehe estate.js
    const survey = ctx.storage.kv.get('survey'); // {sum, bits, world, ferry, gut}, entsteht kurz nach dem Anlegen
    this.survey = survey?.world === WORLD ? survey : undefined;
    // Lebenszeichen beantwortet Cloudflare, ohne die Insel aufzuwecken
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  async create(seed) {
    if (this.island) return;
    const island = { seed, epoch: Date.now() };
    this.ctx.storage.kv.put('island', island);
    this.island = island;
    this.gut = found(Date.now(), island.epoch);
    this.saveGut();
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Vermisst die Insel: welche Stellen sind begehbar? Bis dahin prüft der Server nur das Tempo. */
  async alarm() {
    if (!this.island || this.survey) return;
    const [{ generate }, { fingerprint, walkable }] = await Promise.all([import('../src/world.js'), import('../src/walk.js')]);
    const { objects, land, gate, ferry, gut } = generate(this.island.seed), bits = walkable(objects, land, gate).bits();
    const survey = { sum: fingerprint(objects, bits), bits, world: WORLD, ferry, gut: gut && { x: gut.x, y: gut.y, mills: gut.mills } };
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
    if (msg.t === 'geh' && p.act?.m !== undefined) { // von einer Maschine absteigen
      const x = round(Number(msg.x)), y = round(Number(msg.y)), [mx, my] = this.where(p, now), ok = this.allowed(x, y) && Math.hypot(x - mx, y - my) < REACH;
      p.act = null; p.reach = RESERVE;
      if (ok) { p.x = x; p.y = y; } else { p.x = round(mx); p.y = round(my); this.send(ws, { t: 'halt', x: p.x, y: p.y }); }
      this.tell({ t: 'geh', id: p.id, x: p.x, y: p.y }, ws);
      this.tell({ t: 'tut', id: p.id, act: null }, ws);
    } else if (msg.t === 'geh' && p.act?.f !== undefined) { // aussteigen
      const x = round(Number(msg.x)), y = round(Number(msg.y));
      const ok = this.allowed(x, y) && this.atFerry(p.act.f, x, y, now);
      p.act = null; p.reach = RESERVE;
      if (ok) { p.x = x; p.y = y; } else this.send(ws, { t: 'halt', x: p.x, y: p.y });
      this.tell({ t: 'geh', id: p.id, x: p.x, y: p.y }, ws);
      this.tell({ t: 'tut', id: p.id, act: null }, ws);
    } else if (msg.t === 'geh') {
      p.reach = Math.min(RESERVE, p.reach + gone * SPEED * SLACK);
      const x = round(Number(msg.x)), y = round(Number(msg.y)), far = Math.hypot(x - p.x, y - p.y);
      if (this.allowed(x, y) && far <= p.reach) {
        p.reach -= far; p.x = x; p.y = y;
        this.tell({ t: 'geh', id: p.id, x, y }, ws);
      } else this.send(ws, { t: 'halt', x: p.x, y: p.y });
    } else if (msg.t === 'fahr') {
      this.haul(ws, p, msg, now, gone);
    } else if (msg.t === 'hof') {
      this.farmyard(ws, p, msg, now);
    } else if (msg.t === 'tut' && (p.act?.m !== undefined || Number.isInteger(msg.act?.m))) {
      const act = cleanAct(msg.act, p.x, p.y), same = act?.m !== undefined && p.act?.m === act.m && p.act.p === act.p;
      if (p.act?.m !== undefined && !same) { const [x, y] = this.where(p, now); if (Math.hypot(x - p.x, y - p.y) > REACH) { p.x = round(x); p.y = round(y); } }
      const ok = act?.m === undefined || same || this.seated(act, p, now);
      p.act = ok ? act : null; p.reach = RESERVE;
      if (!ok) this.send(ws, { t: 'halt', x: p.x, y: p.y });
      this.tell({ t: 'tut', id: p.id, act: p.act }, ws);
    } else if (msg.t === 'tut') {
      const act = cleanAct(msg.act, p.x, p.y), riding = p.act?.f;
      if (riding === undefined || act?.f === riding) { // wer auf der Fähre sitzt, kann dort nur den Platz wechseln
        const ok = act?.f === undefined || act.f === riding || this.atFerry(act.f, p.x, p.y, now);
        p.act = ok ? act : null;
        if (!ok) this.send(ws, { t: 'halt', x: p.x, y: p.y });
        this.tell({ t: 'tut', id: p.id, act: p.act }, ws);
      }
    } else if (msg.t === 'sag') {
      const text = cleanText(msg.text);
      p.breath = Math.min(BREATH, (p.breath ?? BREATH) + (now - (p.spoke ?? now)) / 1000); p.spoke = now;
      if (text && p.breath >= 1) { // wird nur weitergereicht, nirgends gespeichert
        p.breath--;
        const [x, y] = this.where(p, now);
        for (const [other, q] of this.players()) if (Math.hypot(this.where(q, now)[0] - x, this.where(q, now)[1] - y) <= HEAR) this.send(other, { t: 'sag', id: p.id, text });
      }
    } else if (msg.t === 'hat') {
      p.h = cleanHeld(msg.h);
      this.tell({ t: 'hat', id: p.id, h: p.h }, ws);
    } else if (msg.t === 'tier') {
      const pet = cleanPet(msg, p.x, p.y);
      if (pet && (pet.m === 'weg' || p.act?.f === undefined)) this.petting(ws, p, pet);
    } else if (msg.t === 'haus' && p.own) {
      const changed = claim(this.homes, { own: p.own, name: p.look.name || 'Unbekannt', n: msg.n, items: unpack(msg.items), pet: msg.pet }, now);
      if (changed.length) this.settled(changed);
      else if (msg.n >= 0 && msg.n < HOMES) this.send(ws, this.homeAt(msg.n, p.own)); // dort wohnt schon jemand
    } else if (msg.t === 'beet') {
      const h = Number.isInteger(msg.n) ? this.homes[msg.n] : null;
      if (h) {
        h.beds = cleanBeds(h.beds);
        if (tend(h.beds, msg, now, h.own === p.own)) { this.ctx.storage.kv.put('homes', this.homes); this.tell({ t: 'beet', n: msg.n, beds: h.beds, id: p.id }); }
      }
    } else if (msg.t === 'topf') {
      const h = Number.isInteger(msg.n) ? this.homes[msg.n] : null;
      const v = msg.a === 'iss' && Number.isInteger(msg.v) ? msg.v : undefined, total = hoursAt(now, this.island.epoch); // ein Gast aus dem Dorf isst
      const fed = v === undefined || (h?.own === p.own && this.calls.some((c) => c.v === v && c.n === msg.n && total >= c.from && total < c.to));
      if (h && fed && stew(h, msg, now, h.own === p.own)) { this.ctx.storage.kv.put('homes', this.homes); this.tell({ t: 'topf', n: msg.n, soup: h.soup, a: msg.a, id: p.id, v }); }
    } else if (msg.t === 'besuch' && p.own) {
      const n = this.homes.findIndex((h) => h?.own === p.own), total = hoursAt(now, this.island.epoch);
      const often = msg.heim && total < (p.knocked ?? 0) + 1, calls = (n < 0 && !msg.heim) || often ? null : msg.heim ? host(this.calls, msg, total) : invite(this.calls, { v: msg.v, n, way: msg.way }, total);
      if (calls && msg.heim) p.knocked = total;
      if (calls) { this.calls = calls; this.ctx.storage.kv.put('calls', calls); this.tell({ t: 'besuch', calls }); }
    } else if (msg.t === 'museum') {
      if (accept(this.museum, msg.k, p.look.name)) { this.ctx.storage.kv.put('museum', this.museum); this.tell({ t: 'museum', got: this.museum, id: p.id, k: msg.k }); }
      else this.send(ws, { t: 'museum', got: this.museum }); // jemand war schneller
    } else if (msg.t === 'zettel' && p.own) {
      const h = Number.isInteger(msg.n) ? this.homes[msg.n] : null, text = cleanText(msg.text, SLIP);
      if (h && text && h.own !== p.own) {
        const ok = slip(h, { own: p.own, name: p.look.name || 'Unbekannt', text }, now);
        if (ok) { this.ctx.storage.kv.put('homes', this.homes); for (const [other, q] of this.players()) if (q.own === h.own) this.deliver(other, h); }
        this.send(ws, { t: 'post', n: msg.n, ok });
      }
    } else if (msg.t === 'post' && p.own) {
      const h = this.homes.find((o) => o?.own === p.own);
      if (h && collect(h, Number(msg.at))) this.ctx.storage.kv.put('homes', this.homes);
    } else if (msg.t === 'look') {
      const look = cleanLook(msg.look), n = this.homes.findIndex((h) => h && h.own === p.own);
      if (look && n >= 0 && look.name && look.name !== this.homes[n].name) { this.homes[n].name = look.name; this.settled([n]); }
      if (look) { p.look = look; this.tell({ t: 'neu', id: p.id, look, x: p.x, y: p.y, act: p.act, h: p.h, tier: p.tier }, ws); }
    }
    ws.serializeAttachment(p);
  }

  enter(ws, p, msg) {
    const look = cleanLook(msg.look), x = round(Number(msg.x)), y = round(Number(msg.y)), key = String(msg.key ?? '').slice(0, 40);
    if (!look || key.length < 16 || !this.allowed(x, y)) return this.dismiss(ws, CLOSED.refused, 'abgelehnt');
    // Dieselbe Seite meldet sich nach einem Funkloch neu, bevor die alte Verbindung aufgefallen ist
    for (const [old, q] of this.players()) if (q.key === key) this.dismiss(old, CLOSED.replaced, 'ersetzt');
    const others = this.players().map(([, q]) => ({ id: q.id, look: q.look, x: q.x, y: q.y, act: q.act, h: q.h, tier: q.tier }));
    if (others.length >= MAX_PLAYERS) return this.dismiss(ws, CLOSED.full, 'voll');
    let id = 1;
    while (others.some((o) => o.id === id)) id++;
    let act = msg.act?.f === undefined && msg.act?.m === undefined ? null : cleanAct(msg.act, x, y);
    if (act?.m !== undefined && !this.seated(act, { id, x, y, act: null }, Date.now())) act = null; // inzwischen fährt jemand anders
    const own = OWNER.test(msg.own) ? msg.own : undefined;
    const mine = own && this.homes.find((h) => h?.own === own), now = Date.now();
    if (mine) mine.seen = now;
    const free = vacate(this.homes, new Set(this.players().map(([, q]) => q.own)), now);
    if (free.length) this.settled(free); else if (mine) this.ctx.storage.kv.put('homes', this.homes);
    ws.serializeAttachment({ ...p, id, key, own, look, x, y, act, reach: RESERVE });
    this.send(ws, { t: 'da', id, x, y, act, others, homes: this.homes.flatMap((h, n) => (h ? [this.homeAt(n, own)] : [])), calls: this.calls, museum: this.museum });
    if (this.gut) this.send(ws, { t: 'gut', ...packGut(this.gut) });
    if (mine) this.deliver(ws, mine);
    this.tell({ t: 'neu', id, look, x, y, act }, ws);
  }

  /** Ist der Platz {m, p} frei und steht p nah genug an der Maschine? */
  seated(act, p, now) {
    if (!this.survey?.gut || this.players().some(([, q]) => q.id !== p.id && q.act?.m === act.m && q.act.p === act.p)) return false;
    const s = spot(this.gut.machines[act.m], act.m, this.survey.gut), [c, d] = [Math.cos(s.a), Math.sin(s.a)];
    return MACHINES[act.m].circles.some(([off, r]) => Math.hypot(s.x + c * off - p.x, s.y + d * off - p.y) - r < REACH + 0.5);
  }
  /** Jemand fährt: Tempo und Lauffläche prüfen, dann die Zellen, die in Reichweite des Geräts liegen. */
  haul(ws, p, msg, now, gone) {
    const n = p.act?.m, at = this.survey?.gut;
    if (n === undefined || p.act.p !== 0 || !at) return;
    const m = this.gut.machines[n], from = spot(m, n, at), x = round(Number(msg.x)), y = round(Number(msg.y)), a = Number(msg.a), far = Math.hypot(x - from.x, y - from.y);
    p.reach = Math.min(RESERVE, p.reach + gone * MACHINES[n].top * SLACK);
    if (!this.allowed(x, y) || !Number.isFinite(a) || Math.abs(a) > 7 || !(far <= p.reach)) { this.send(ws, { t: 'halt', m: n, ...from }); return; }
    p.reach -= far; p.x = x; p.y = y;
    Object.assign(m, { x, y, a });
    const want = Array.isArray(msg.w) ? msg.w.slice(0, 24).filter((i) => Number.isInteger(i) && i >= 0 && i < this.gut.cells.length) : [], tool = gear(m, n);
    const close = tool ? want.filter((i) => { const [cx, cy] = cellAt(i); return Math.hypot(at.x + cx - x, at.y + cy - y) < 3 + tool.width / 2 + far; }) : [];
    const w = close.length ? work(this.gut, n, close, msg.k, now, this.island.epoch) : [];
    this.tell({ t: 'fahr', m: n, x, y, a, ...(w.length ? { w, k: msg.k, at: now } : {}) }, ws);
    const wrong = want.filter((i) => !w.includes(i));
    if (wrong.length) this.send(ws, { t: 'feld', c: wrong.map((i) => [i, this.gut.cells[i], this.gut.sown[i], this.gut.care[i]]) });
    this.later();
  }
  /** Kuppeln, abladen, in die Halle stellen. Heimholen darf man auch eine verlassene Maschine, neben der man steht. */
  farmyard(ws, p, { a, m: n, w }, now) {
    const at = this.survey?.gut;
    if (!at || !Number.isInteger(n) || !MACHINES[n]) return;
    const s = spot(this.gut.machines[n], n, at), drives = p.act?.m === n && p.act.p === 0, empty = !this.players().some(([, q]) => q.act?.m === n);
    const [x, y] = this.where(p, now);
    if (!(drives || (a === 'heim' && empty && Math.hypot(s.x - x, s.y - y) < REACH + 1))) return;
    if (!yard(this.gut, n, { a, w }, s.x - at.x, s.y - at.y, { at, mills: at.mills, now })) return;
    if (drives && a === 'heim') { const h = spot(this.gut.machines[n], n, at); p.x = h.x; p.y = h.y; p.reach = RESERVE; }
    this.tell({ t: 'hof', a, m: n, id: p.id, w, yard: packYard(this.gut) });
    this.saveGut();
  }
  /** Sichert das Gut bald; beim Fahren käme sonst fünfmal je Sekunde alles neu in den Speicher. */
  later() { this.saving ??= setTimeout(() => this.saveGut(), SAVE); }
  saveGut() { clearTimeout(this.saving); this.saving = undefined; this.ctx.storage.kv.put('gut', packGut(this.gut)); }

  /** Schickt dem Besitzer die Zettel aus seinem Kasten. Aufgehoben werden sie, bis er sie bestätigt. */
  deliver(ws, home) { const slips = cleanSlips(home.slips).map(({ name, text, at }) => ({ name, text, at })); if (slips.length) this.send(ws, { t: 'post', slips }); }

  /** Umgang mit einem Tier. Gemerkt wird je Spieler nur das letzte, für alle, die später kommen; d: hat das Stöckchen. */
  petting(ws, p, pet) {
    const { n, m, r } = pet, team = this.players().filter(([other, q]) => other !== ws && q.tier?.m === 'spiel' && q.tier.n === n);
    if (m === 'wurf') {
      if (p.tier?.m !== 'spiel' || p.tier.n !== n) return;
      if (!team.some(([, q]) => q.id === pet.an)) pet.an = p.id;
      p.tier = { ...p.tier, d: pet.an === p.id };
      for (const [other, q] of team) if (!!q.tier.d !== (q.id === pet.an)) other.serializeAttachment({ ...q, tier: { ...q.tier, d: q.id === pet.an } });
    } else p.tier = m === 'weg' ? null : { n, m, x: pet.x, y: pet.y, r, d: m === 'spiel' && !team.length };
    this.tell({ t: 'tier', id: p.id, ...pet });
  }

  /** Merkt sich geänderte Häuser und sagt es allen. */
  settled(list) {
    this.ctx.storage.kv.put('homes', this.homes);
    for (const n of list) for (const [ws, q] of this.players()) this.send(ws, this.homeAt(n, q.own));
  }
  /** Stand eines Hauses, wie ihn der Spieler mit der Kennung own sehen darf: Fremde Kennungen bleiben geheim. */
  homeAt(n, own) { const h = this.homes[n]; return { t: 'haus', n, name: h?.name ?? '', items: pack(h?.items ?? []), pet: h?.pet ?? '', beds: cleanBeds(h?.beds), soup: cleanSoup(h?.soup), mine: !!h && h.own === own }; }

  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }

  allowed(x, y) { return Math.abs(x) < HALF && Math.abs(y) < HALF && (!this.survey || onBits(this.survey.bits, x, y)); }
  /** Fahrplan der Fähren, null solange die Insel nicht vermessen ist oder keine hat. */
  get table() { return this.ferries ??= this.survey?.ferry ? timetable(this.survey.ferry) : null; }
  /** Liegt Fähre f gerade an dem Steg, an dem (x, y) ist? Ohne Vermessung gilt es als wahr. */
  atFerry(f, x, y, now) {
    if (!this.survey) return true;
    const dock = this.survey.ferry?.docks[this.table.docked(hoursAt(now, this.island.epoch), f, LATE)];
    return !!dock && Math.hypot(dock[0] - x, dock[1] - y) < BOARD;
  }
  /** Wo jemand gerade ist; auf Fähre und Maschine fährt er mit. */
  where(p, now) { const m = this.survey?.gut && this.gut?.machines[p.act?.m]; if (m) { const s = spot(m, p.act.m, this.survey.gut); return [s.x, s.y]; } return p.act?.f !== undefined && this.table ? this.table.at(hoursAt(now, this.island.epoch), p.act.f) : [p.x, p.y]; }
  /** Alle, die gerade auf der Insel sind. Die Angaben hängen an der Verbindung und überstehen den Schlaf. */
  players() { return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment()]).filter(([, p]) => p?.id); }
  leave(ws) {
    const p = ws.deserializeAttachment();
    if (!p?.id) return;
    ws.serializeAttachment(null);
    if (this.saving) this.saveGut();
    this.tell({ t: 'weg', id: p.id }, ws);
  }
  dismiss(ws, code, reason) { this.leave(ws); try { ws.close(code, reason); } catch { /* schon zu */ } }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch { /* gerade weg, das Schließen folgt */ } }
  tell(msg, except) { const text = JSON.stringify(msg); for (const [ws] of this.players()) if (ws !== except) try { ws.send(text); } catch { /* ebenso */ } }
}
