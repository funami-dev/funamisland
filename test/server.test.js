// Der echte Server, lokal gestartet: Prüft er, was er prüfen soll?
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fingerprint } from '../src/walk.js';
import { cleanBeds } from '../src/garden.js';
import { pack, unpack } from '../src/home.js';
import { CART, cleanGut, COMBINE, MACHINES, PRESS, rack, SILO, spot, TRACTOR } from '../src/estate.js';
import { MAX_PLAYERS } from '../src/protocol.js';
import { far, furnished, island, LOOK } from './hilfe.js';

const { createServer } = await import('vite').catch(() => ({}));
const skip = createServer ? false : 'erst npm install ausführen';
const { objects, gate, ferry, map, gut: farm } = island(4242), start = map.nearest(...gate), docks = ferry.docks.map((d) => map.nearest(...d));
let vite, base, id, calls = 0;

const post = (query, Origin = base) => fetch(`${base}/api/insel${query}`, { method: 'POST', headers: { Origin } });
/** Wartet, bis get() etwas liefert. */
async function until(get, what) { for (let i = 0; i < 100; i++) { const v = get(); if (v) return v; await wait(50); } assert.fail(`kam nicht an: ${what}`); }
async function join(at, key = crypto.randomUUID(), to = id, own) {
  const log = [], ws = new WebSocket(`${base.replace('http', 'ws')}/api/insel/${to}`, { headers: { Origin: base, 'CF-Connecting-IP': `10.0.0.${++calls % 250}` } }); // jeder von einem anderen Anschluss, sonst greift die Anfragebremse
  const p = { ws, log, code: null, send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), of: (t) => log.filter((m) => m.t === t) };
  ws.onmessage = ({ data }) => { if (data !== 'pong') log.push(JSON.parse(data)); };
  ws.onclose = ({ code }) => { p.code = code; };
  await until(() => p.of('insel').length || p.code, 'Verbindung');
  if (!p.code && at) { p.send({ t: 'rein', key, own, look: LOOK, x: at[0], y: at[1] }); await until(() => p.of('da').length || p.code, 'Begrüßung'); }
  return p;
}

before(async () => {
  if (skip) return;
  vite = await createServer({ server: { port: 8791 }, logLevel: 'error' });
  await vite.listen();
  base = vite.resolvedUrls.local[0].replace(/\/$/, '');
  id = (await (await post('?seed=4242')).json()).id;
  for (let i = 0; i < 40; i++) { const p = await join(); p.ws.close(); if (p.of('insel')[0].sum) return; await wait(500); } // vermisst die Insel im Hintergrund
}, { timeout: 40000 });
after(async () => { await vite?.close(); setTimeout(() => process.exit(), 500).unref(); });

test('Fähre: nur am richtigen Steg', { skip }, async () => { // zuerst, denn beide Fähren liegen nur die ersten 20 Sekunden am Steg
  const a = await join(docks[0]), b = await join(docks[1]);
  b.send({ t: 'tut', act: { f: 0, p: 2 } });
  await until(() => b.of('halt').length, 'Ablehnung am falschen Steg');
  a.send({ t: 'tut', act: { f: 0, p: 2 } });
  await until(() => b.of('tut').some((m) => m.act?.f === 0), 'Einstieg');
  assert.equal(a.of('halt').length, 0);
  a.send({ t: 'geh', x: docks[1][0], y: docks[1][1] });
  await until(() => a.of('halt').length, 'Ablehnung beim Aussteigen am anderen Steg');
  a.ws.close(); b.ws.close();
});
test('Anfragen', { skip }, async () => {
  assert.equal((await post('?seed=5', 'https://fremd.example')).status, 403);
  assert.equal((await post('')).status, 400);
  assert.equal((await join(null, '', 'abcdefghijkm')).code, 4004);
});
test('Prüfsumme wie im Spiel', { skip }, async () => {
  const p = await join();
  assert.equal(p.of('insel')[0].sum, fingerprint(objects, map.bits()));
  p.ws.close();
});
test('Museum: gehört allen', { skip }, async () => {
  const a = await join(start), b = await join(start);
  assert.deepEqual(a.of('da')[0].museum, {});
  a.send({ t: 'museum', k: 'starfish' });
  const msg = await until(() => b.of('museum')[0], 'Geschenk');
  assert.deepEqual([msg.got, msg.k, msg.id], [{ starfish: LOOK.name }, 'starfish', a.of('da')[0].id]);
  b.send({ t: 'museum', k: 'starfish' }); b.send({ t: 'museum', k: '__proto__' });
  await until(() => b.of('museum').length === 3, 'Absage');
  assert.ok(b.of('museum').slice(1).every((m) => m.id === undefined)); assert.equal(a.of('museum').length, 1);
  const c = await join(start); assert.deepEqual(c.of('da')[0].museum, { starfish: LOOK.name });
  for (const p of [a, b, c]) p.ws.close();
});
test('Zettel im Briefkasten', { skip }, async () => {
  const fresh = (await (await post('?seed=4242')).json()).id, keys = ['a', 'b', 'c'].map((k) => k.repeat(32)), enter = (i) => join(start, undefined, fresh, keys[i]);
  const a = await enter(0), b = await enter(1), c = await enter(2), slips = (p) => p.of('post').at(-1)?.slips;
  a.send({ t: 'haus', n: 2, items: [] });
  await until(() => b.of('haus').some((m) => m.n === 2 && m.name), 'Einzug');
  a.send({ t: 'zettel', n: 2, text: 'an mich' }); b.send({ t: 'zettel', n: 1, text: 'leeres Haus' }); b.send({ t: 'zettel', n: 2, text: '  ' });
  b.send({ t: 'zettel', n: 2, text: `Hallo\n${'x'.repeat(300)}` });
  await until(() => slips(a), 'Zettel beim Besitzer');
  assert.equal(slips(a).length, 1); assert.equal(slips(a)[0].text.length, 120); assert.deepEqual(Object.keys(slips(a)[0]).sort(), ['at', 'name', 'text']);
  a.ws.close();
  for (let i = 0; i < 3; i++) b.send({ t: 'zettel', n: 2, text: `Nummer ${i}` });
  await until(() => b.of('post').length === 4, 'Antworten');
  assert.deepEqual(b.of('post').map((m) => m.ok), [true, true, true, false], 'höchstens drei von einem Absender');
  assert.ok(!c.of('post').length && !JSON.stringify([...b.log, ...c.log]).includes('Nummer'), 'nur der Besitzer liest mit');
  const back = await enter(0);
  await until(() => slips(back), 'Post beim Wiederkommen');
  assert.deepEqual(slips(back).map((o) => o.text.slice(0, 8)), ['Hallo xx', 'Nummer 0', 'Nummer 1']);
  back.send({ t: 'haus', n: 3, items: [] }); await until(() => c.of('haus').some((m) => m.n === 3 && m.name), 'Umzug'); // die Post zieht mit
  c.send({ t: 'post', at: 9e15 }); back.send({ t: 'post', at: slips(back)[1].at });
  await wait(300); back.ws.close();
  const last = await enter(0);
  await until(() => slips(last), 'Rest der Post');
  assert.deepEqual(slips(last).map((o) => o.text), ['Nummer 1']);
  for (const p of [last, b, c]) p.ws.close();
});
test('Laufen, sprechen, Unsinn', { skip }, async () => {
  const a = await join(start), b = await join(start), next = map.find(start, [0, 0])[0], d = far(start, next), k = Math.min(1, 0.5 / d);
  const step = [start[0] + (next[0] - start[0]) * k, start[1] + (next[1] - start[1]) * k];
  a.send({ t: 'geh', x: step[0], y: step[1] });
  await until(() => b.of('geh').length, 'Schritt');
  a.send({ t: 'geh', x: step[0] + 20, y: step[1] });
  await until(() => a.of('halt').length, 'Ablehnung des Sprungs');
  a.send({ t: 'sag', text: ' Hallo  Insel ' });
  assert.equal((await until(() => b.of('sag')[0], 'Sprechblase')).text, 'Hallo Insel');
  a.send('kein json');
  assert.equal(await until(() => a.code, 'Rauswurf'), 4008);
  await until(() => b.of('weg').length, 'Abschied');
  b.ws.close();
});
test('Tiere und Brot: alle sehen dasselbe, auch wer später kommt', { skip }, async () => {
  const own = (await (await post('?seed=4242')).json()).id, [x, y] = start;
  const a = await join(start, undefined, own), b = await join(start, undefined, own), A = a.of('da')[0].id, B = b.of('da')[0].id;
  a.send({ t: 'hat', h: 'bread' }); b.send({ t: 'hat', h: 'Unsinn' });
  assert.equal((await until(() => b.of('hat')[0], 'Brot')).h, 'bread');
  assert.equal((await until(() => a.of('hat')[0], 'Unsinn in der Hand')).h, '');
  a.send({ t: 'tier', n: 1, m: 'wurf', x: x + 3, y, an: B }); // spielt noch gar nicht
  a.send({ t: 'tier', n: 1, m: 'spiel', x, y }); b.send({ t: 'tier', n: 1, m: 'spiel', x, y });
  await until(() => [a, b].every((p) => p.of('tier').length === 2), 'beide spielen');
  a.send({ t: 'tier', n: 1, m: 'wurf', x: x + 3, y, an: B });
  await until(() => [a, b].every((p) => p.of('tier').length === 3), 'Wurf');
  assert.deepEqual(a.of('tier'), b.of('tier'), 'verschiedene Reihenfolge');
  assert.equal(a.of('tier')[2].an, B);
  const c = await join(start, undefined, own), who = Object.fromEntries(c.of('da')[0].others.map((o) => [o.id, o]));
  assert.equal(who[A].h, 'bread'); assert.equal(who[A].tier.d, false); assert.equal(who[B].tier.d, true); assert.equal(who[B].tier.m, 'spiel');
  b.send({ t: 'tier', n: 1, m: 'wurf', x: x + 3, y, an: 17 }); // den gibt es nicht: zurück zum Werfer
  assert.equal((await until(() => c.of('tier')[0], 'zweiter Wurf')).an, B);
  a.send({ t: 'tier', n: 1, m: 'weg' });
  await until(() => c.of('tier').some((m) => m.m === 'weg' && m.id === A), 'Ende');
  for (const p of [a, b, c]) p.ws.close();
});
test('Häuser: einziehen, umräumen, umziehen, wiederkommen', { skip }, async () => {
  const own = (await (await post('?seed=4242')).json()).id, A = 'a'.repeat(32), B = 'b'.repeat(32), bed = ['bed', -1.925, -2.65, 0, 1], full = furnished(7);
  const a = await join(start, undefined, own, A), b = await join(start, undefined, own, B), last = (p) => p.of('haus').at(-1), told = (p, k) => until(() => p.of('haus').length >= k, 'Haus');
  a.send({ t: 'haus', n: 2, items: [bed, ['quatsch', 0, 0, 0, 0], bed] });
  await told(a, 1); await told(b, 1);
  assert.deepEqual(last(a), { t: 'haus', n: 2, name: LOOK.name || 'Unbekannt', items: [bed], pet: '', beds: cleanBeds(), soup: null, mine: true });
  assert.equal(last(b).mine, false);
  b.send({ t: 'haus', n: 2, items: [] }); await told(b, 2); // besetzt: Nur er selbst erfährt den wahren Stand
  assert.deepEqual(last(b).items, [bed]); assert.equal(a.of('haus').length, 1);
  b.send({ t: 'haus', n: 9, items: [] }); b.send({ t: 'haus', n: 0, items: pack(full) }); await told(a, 2);
  assert.deepEqual(unpack(last(a).items), full, 'volles Haus kam nicht an');
  a.send({ t: 'haus', n: 1, items: [bed], pet: 'Minka' }); await told(b, 5); // Umzug: das alte wird frei
  assert.deepEqual(b.of('haus').slice(-2).map((h) => [h.n, !!h.name]), [[2, false], [1, true]]);
  a.send({ t: 'look', look: { ...LOOK, name: 'Neuer' } }); await told(b, 6);
  assert.equal(last(b).name, 'Neuer');
  const c = await join(start, undefined, own); // ohne Kennung kein Haus
  c.send({ t: 'haus', n: 3, items: [bed] }); a.ws.close(); b.ws.close(); await wait(200);
  const again = await join(start, undefined, own, A), { homes } = again.of('da')[0];
  assert.deepEqual(homes.map((h) => [h.n, h.name === 'Neuer', h.mine]), [[0, false, false], [1, true, true]]);
  assert.equal(homes[1].pet, 'Minka');
  assert.ok(!JSON.stringify([a.log, b.log, c.log, again.log]).match(/a{32}|b{32}/), 'fremde Kennung verraten');
  again.ws.close(); c.ws.close();
});
test('Gut: fahren, arbeiten, abladen, mitfahren und Unsinn', { skip }, async () => {
  const s = spot({ x: null }, COMBINE, farm), near = map.nearest(s.x, s.y + 3.6), yardAt = [farm.x + SILO.x, farm.y - 8.9];
  const a = await join(near), b = await join(near), c = await join(start);
  const gut = a.of('gut')[0]; assert.ok(gut, 'Stand des Guts fehlt'); assert.ok(cleanGut(gut));
  const board = (p, m, place) => p.send({ t: 'tut', act: { m, p: place } });
  // Zu weit weg, kein Platz dieser Nummer
  board(c, COMBINE, 0); await until(() => c.of('halt').length, 'Ablehnung aus der Ferne');
  c.send({ t: 'fahr', x: s.x, y: s.y + 0.2, a: 1.57, w: [0] });
  // Zwei greifen zugleich nach dem Steuer: einer bekommt es
  board(a, COMBINE, 0); board(b, COMBINE, 0);
  await until(() => a.of('halt').length + b.of('halt').length, 'einer muss warten'); await wait(150);
  const [fahrer, gast] = b.of('halt').length ? [a, b] : [b, a];
  assert.equal(fahrer.of('halt').length, 0);
  board(gast, COMBINE, 1); await until(() => fahrer.of('tut').some((m) => m.act?.p === 1), 'Mitfahrer');
  // Der Mitfahrer lenkt nicht, der Fahrer mäht, alle sehen es
  gast.send({ t: 'fahr', x: s.x, y: s.y + 0.3, a: 1.57 });
  const path = map.haul([s.x, s.y], [farm.x - 18.5, farm.y - 5.6], MACHINES[COMBINE].need); let at = [s.x, s.y];
  const go = async (to, extra = {}) => { for (;;) { const d = Math.hypot(to[0] - at[0], to[1] - at[1]), k = Math.min(1, 0.35 / d); at = [at[0] + (to[0] - at[0]) * k, at[1] + (to[1] - at[1]) * k]; fahrer.send({ t: 'fahr', x: at[0], y: at[1], a: 1.57, ...(k === 1 ? extra : {}) }); await wait(100); if (k === 1) return; } };
  for (const q of path) await go(q);
  await go([farm.x - 17.5, farm.y - 7.2], { w: [0, 1, 2, 600, -4, 1.5, 'x', 9999], k: 0 });
  const hit = await until(() => c.of('fahr').find((m) => m.w), 'Mähen'); assert.deepEqual(hit.w, [0, 1, 2]);
  await until(() => fahrer.of('feld').length, 'Zurechtweisung für ferne Zellen'); assert.deepEqual(fahrer.of('feld')[0].c.map((q) => q[0]), [600]);
  assert.equal(c.of('fahr').filter((m) => m.y > s.y + 20).length, 0);
  // Sprung wird zurückgesetzt, Abladen geht nur am Silo
  fahrer.send({ t: 'fahr', x: farm.x + 15, y: farm.y, a: 0 });
  const halt = await until(() => fahrer.of('halt')[0], 'Sprung abgelehnt'); assert.ok(Math.hypot(halt.x - at[0], halt.y - at[1]) < 0.02);
  fahrer.send({ t: 'hof', a: 'laden', m: COMBINE }); gast.send({ t: 'hof', a: 'heim', m: COMBINE }); gast.send({ t: 'hof', a: 'kuppeln', m: 0, w: 1 });
  for (const bad of [{ t: 'hof' }, { t: 'hof', a: 'heim', m: 'x' }, { t: 'hof', a: 'heim', m: 99 }, { t: 'fahr' }, { t: 'fahr', x: 'a', y: null, a: {} }]) fahrer.send(bad);
  board(c, 7, 0); board(c, 0, 9);
  await wait(300); assert.equal(c.of('hof').length, 0);
  for (const q of map.haul(at, yardAt, MACHINES[COMBINE].need)) await go(q);
  fahrer.send({ t: 'hof', a: 'laden', m: COMBINE });
  const hof = await until(() => c.of('hof')[0], 'Abladen'); assert.equal(hof.yard.silo[0], 6); // je Zelle zwei Körbe
  // Abbruch am Steuer: die Maschine bleibt stehen, der Platz wird frei, der Stand überlebt
  fahrer.ws.close(); await until(() => gast.of('weg').length, 'Fahrer weg');
  const d = await join(map.nearest(at[0], at[1] + 3)); const now = cleanGut(d.of('gut')[0]);
  assert.ok(Math.hypot(now.machines[COMBINE].x - at[0], now.machines[COMBINE].y - at[1]) < 0.02); assert.deepEqual([...now.cells.slice(0, 4)], [0, 0, 0, 2]); assert.equal(now.silo[0], 6);
  board(d, COMBINE, 0); await until(() => gast.of('tut').some((m) => m.act?.p === 0 && m.id === d.of('da')[0].id), 'neuer Fahrer');
  d.send({ t: 'hof', a: 'heim', m: COMBINE }); await until(() => gast.of('hof').some((m) => m.a === 'heim'), 'Heimstellen');
  for (const p of [gast, c, d]) p.ws.close();
}, { timeout: 60000 });
test('Gut: pressen, Ballen holen, schmücken', { skip }, async () => {
  const s = spot({ x: null }, TRACTOR, farm), need = MACHINES[TRACTOR].need, a = await join(map.nearest(s.x, s.y + 3)), b = await join(start);
  a.send({ t: 'tut', act: { m: TRACTOR, p: 0 } }); await until(() => b.of('tut').length, 'Einsteigen');
  let at = [s.x, s.y];
  const go = async (to, extra = {}) => { for (;;) { const d = Math.hypot(to[0] - at[0], to[1] - at[1]), k = Math.min(1, 0.48 / d); at = [at[0] + (to[0] - at[0]) * k, at[1] + (to[1] - at[1]) * k]; a.send({ t: 'fahr', x: at[0], y: at[1], a: 1.57, ...(k === 1 ? extra : {}) }); await wait(100); if (k === 1) return; } };
  const drive = async (x, y) => { for (const q of map.haul(at, [farm.x + x, farm.y + y], need)) await go(q); };
  const yards = () => b.of('hof').length, act = async (o) => { const n = yards(); a.send({ t: 'hof', m: TRACTOR, ...o }); await until(() => yards() > n, JSON.stringify(o)); return b.of('hof').at(-1); };
  await drive(rack(PRESS)[0], -8.8); assert.equal((await act({ a: 'kuppeln', w: PRESS })).yard.machines[0].tool, PRESS);
  const f = 2 * 12 * 18, cells = Array.from({ length: 18 }, (_, i) => f + Math.floor(i / 3) * 12 + i % 3);
  await drive(8.5, -5); await go([farm.x + 8.5, farm.y - 4.5], { w: cells });
  await until(() => b.of('fahr').some((m) => m.w?.length === 18), 'Pressen');
  await drive(rack(CART)[0], -8.8); const hitched = await act({ a: 'kuppeln', w: CART }), [bale] = hitched.yard.bales; assert.equal(bale, cells.at(-1));
  a.send({ t: 'hof', m: TRACTOR, a: 'ballen', w: bale }); await wait(200); // noch zu weit weg
  await drive(8.5, -4); const got = await act({ a: 'ballen', w: bale }); assert.equal(got.w, bale); assert.deepEqual(got.yard.bales, []); assert.equal(got.yard.machines[0].fill[CART], 1);
  a.send({ t: 'hof', m: TRACTOR, a: 'ballen', w: bale }); a.send({ t: 'hof', m: TRACTOR, a: 'putz', w: 3 }); a.send({ t: 'hof', m: TRACTOR, a: 'mehl' }); b.send({ t: 'hof', m: TRACTOR, a: 'putz', w: 1 });
  await drive(8.5, -8.9); const sold = await act({ a: 'laden' }); assert.equal(sold.yard.hay, 1); assert.ok(sold.yard.coins >= 2); assert.equal(sold.yard.machines[0].coat, 0, 'ohne Taler keine Farbe');
  assert.equal((await act({ a: 'putz', w: 1 })).yard.machines[0].coat, 1);
  const c = await join(start), gut = cleanGut(c.of('gut')[0]); assert.equal(gut.hay, 1); assert.ok(cells.every((i) => gut.care[i] === 0)); assert.equal(gut.machines[0].tool, CART);
  for (const p of [a, b, c]) p.ws.close();
}, { timeout: 60000 });
test('Neu verbinden und volle Insel', { skip }, async () => {
  const own = (await (await post('?seed=4242')).json()).id, key = 'derselbe-schluessel'; // eigene Insel, damit niemand aus anderen Tests mitzählt
  const old = await join(start, key, own), fresh = await join(start, key, own);
  assert.equal(await until(() => old.code, 'alte Verbindung zu'), 4002);
  const many = await Promise.all(Array.from({ length: MAX_PLAYERS + 2 }, () => join(start, undefined, own)));
  assert.equal([fresh, ...many].filter((p) => p.of('da').length).length, MAX_PLAYERS);
  assert.equal(many.filter((p) => p.code === 4001).length, 3);
  for (const p of [fresh, ...many]) p.ws.close();
});
test('Garten: Nachbarn gießen, ernten darf nur der Besitzer', { skip }, async () => {
  const isle = (await (await post('?seed=4242')).json()).id, key = 'b'.repeat(32), a = await join(start, undefined, isle, key), b = await join(start, undefined, isle, 'c'.repeat(32));
  a.send({ t: 'haus', n: 2, items: [] }); await until(() => b.of('haus').length, 'Einzug');
  b.send({ t: 'beet', n: 2, i: 0, a: 'saat', k: 'tulip' }); b.send({ t: 'beet', n: 'constructor', i: 0, a: 'saat', k: 'tulip' }); b.send({ t: 'beet', n: 1, i: -1, a: 'giess' });
  a.send({ t: 'beet', n: 2, i: 1, a: 'saat', k: 'carrot' });
  const first = await until(() => b.of('beet')[0], 'Pflanzen');
  assert.equal(first.beds[0], null); assert.equal(first.beds[1].k, 'carrot'); assert.equal(first.id, a.of('da')[0].id);
  b.send({ t: 'beet', n: 2, i: -1, a: 'giess' });
  assert.equal((await until(() => a.of('beet')[1], 'Gießen')).beds[1].w.length, 1);
  b.send({ t: 'beet', n: 2, i: 1, a: 'ernte' }); a.send({ t: 'haus', n: 0, items: [] });
  assert.equal((await until(() => b.of('haus').find((m) => m.n === 0), 'Umzug')).beds[1].k, 'carrot');
  const c = await join(start, undefined, isle), home = c.of('da')[0].homes[0];
  assert.equal(home.beds[1].k, 'carrot'); assert.ok(!JSON.stringify(c.log).includes(key), 'Kennung verraten');
  for (const p of [a, b, c]) p.ws.close();
});
test('Besuch: nur ins eigene Haus, alle erfahren davon', { skip }, async () => {
  const isle = (await (await post('?seed=4242')).json()).id, a = await join(start, undefined, isle, 'e'.repeat(32)), b = await join(start, undefined, isle, 'f'.repeat(32));
  b.send({ t: 'besuch', v: 3, way: 1 }); a.send({ t: 'haus', n: 1, items: [] }); await until(() => b.of('haus').length, 'Einzug');
  a.send({ t: 'besuch', v: 'x', way: 1 }); a.send({ t: 'besuch', v: 3, way: 99 }); a.send({ t: 'besuch', v: 7, way: 1 }); a.send({ t: 'besuch', v: 8, way: 1 });
  const { calls } = await until(() => b.of('besuch')[0], 'Besuch'); await wait(300);
  assert.equal(b.of('besuch').length, 1); assert.equal(calls.length, 1); assert.deepEqual([calls[0].v, calls[0].n], [7, 1]);
  b.send({ t: 'besuch', v: 7, way: 1, heim: true }); b.send({ t: 'besuch', v: 9, way: 0, heim: true }); b.send({ t: 'besuch', v: 10, way: 0, heim: true });
  const { calls: both } = await until(() => a.of('besuch')[1], 'Anklopfen'); await wait(200);
  assert.equal(a.of('besuch').length, 2, 'zu oft geklopft'); assert.deepEqual([both[1].v, both[1].n], [9, -1]);
  const c = await join(start, undefined, isle); assert.deepEqual(c.of('da')[0].calls, both);
  for (const p of [a, b, c]) p.ws.close();
});
test('Suppe: der Besitzer kocht, Gäste essen mit', { skip }, async () => {
  const isle = (await (await post('?seed=4242')).json()).id, a = await join(start, undefined, isle, 'd'.repeat(32)), b = await join(start, undefined, isle), v = ['carrot', 'cabbage'];
  a.send({ t: 'haus', n: 2, items: [['stove', 0, -3, 0, 0]] }); assert.equal((await until(() => b.of('haus')[0], 'Einzug')).items.length, 1);
  b.send({ t: 'topf', n: 2, a: 'koch', v }); b.send({ t: 'topf', n: 1, a: 'iss' }); a.send({ t: 'topf', n: 2, a: 'koch', v });
  const pot = await until(() => b.of('topf')[0], 'Topf');
  assert.equal(pot.id, a.of('da')[0].id); assert.equal(pot.soup.n, 4);
  b.send({ t: 'topf', n: 2, a: 'iss' }); await wait(300); assert.equal(b.of('topf').length, 1, 'schon fertig?');
  await wait(10000); b.send({ t: 'topf', n: 2, a: 'iss' });
  assert.equal((await until(() => a.of('topf')[1], 'Teller')).soup.n, 3);
  const c = await join(start, undefined, isle); assert.equal(c.of('da')[0].homes[0].soup.n, 3);
  for (const p of [a, b, c]) p.ws.close();
});
