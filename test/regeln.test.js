// Fahrplan, Wetter und alles, was fremde Daten säubert.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLEET, SEATS, timetable } from '../src/ferry.js';
import { cleanLook, NAME_MAX, PARTS } from '../src/look.js';
import { cleanAct, cleanHeld, cleanPet, cleanText, SAY_MAX } from '../src/protocol.js';
import { DAYS, seasonAt, seasonOf } from '../src/season.js';
import { forecast, WEATHER } from '../src/weather.js';
import { far, island } from './hilfe.js';

test('Fährplan', () => {
  const { ferry } = island(4242), table = timetable(ferry), seen = [0, 0];
  for (let k = 0; k < FLEET; k++) for (let h = 0; h < 24; h += 0.01) {
    assert.ok(far(table.at(h, k), table.at(h + 0.01, k)) < 1, `Fähre ${k} springt um ${h.toFixed(2)}`);
    const { dock } = table.where(h, k);
    if (dock !== null) { seen[dock]++; assert.ok(far(table.at(h, k), ferry.berths[dock]) < 1, 'liegt nicht am Steg'); }
  }
  assert.ok(seen.every((n) => n > 300), 'ein Steg wird nicht angefahren');
  for (const dock of [0, 1]) for (let h = 0.005; h < 12; h += 0.1) {
    const wait = table.wait(h, dock), later = h + wait + 0.001;
    if (wait > 0.1) assert.ok([0, 1].every((k) => table.where(h + wait - 0.05, k).dock !== dock), `Fähre kommt früher als angekündigt, Stunde ${h.toFixed(2)}`);
    assert.ok([0, 1].some((k) => table.where(later, k).dock === dock), `angekündigte Fähre fehlt an Steg ${dock}, Stunde ${h.toFixed(2)}`);
  }
});
test('Sprechblasen', () => {
  assert.equal(cleanText('  Hallo \n  Insel '), 'Hallo Insel');
  assert.equal(cleanText('a\u202eb\u200b'), 'ab');
  assert.equal([...cleanText('x'.repeat(500))].length, SAY_MAX);
  assert.equal(cleanText('a' + '\u0301'.repeat(50)).length, 3);
  for (const bad of [null, 5, {}, '   ']) assert.equal(cleanText(bad), '');
});
test('Handlungen', () => {
  assert.deepEqual(cleanAct({ s: 3, extra: 1 }, 0, 0), { s: 3 });
  assert.deepEqual(cleanAct({ f: 1, p: SEATS - 1 }, 0, 0), { f: 1, p: SEATS - 1 });
  assert.deepEqual(cleanAct({ x: 1, y: 2 }, 0, 0), { x: 1, y: 2 });
  for (const bad of [null, 'x', {}, { s: -1 }, { s: 1e9 }, { f: FLEET, p: 0 }, { f: 0, p: SEATS }, { f: 0 }, { x: 50, y: 0 }, { x: 'a', y: 1 }]) assert.equal(cleanAct(bad, 0, 0), null, JSON.stringify(bad));
});
test('Aussehen', () => {
  const look = cleanLook({ name: '  viel   zu langer Name für die Insel ', skin: 999, hair: -1, top: 'x', fremd: 1 });
  assert.ok(look.name.length <= NAME_MAX);
  assert.deepEqual(Object.keys(look).sort(), ['name', ...PARTS.map((p) => p.key)].sort());
  assert.equal(look.skin, 0); assert.equal(look.hair, 0); assert.equal(look.top, 0);
  assert.equal(cleanLook('x'), null);
});
test('Jahreszeiten', () => {
  const year = 24 * DAYS * 4;
  assert.equal(seasonAt(0).kind, 'sommer');
  for (let h = 0; h < year; h++) {
    const a = seasonAt(h), b = seasonAt(h + 1);
    for (const k of ['bloom', 'bare', 'snow']) { assert.ok(a[k] >= 0 && a[k] <= 1); assert.ok(Math.abs(a[k] - b[k]) < 0.25, `${k} springt zur Stunde ${h}`); }
    if (b.turn < a.turn) assert.equal(a.bare, 1); // das Laub wird erst wieder grün, wenn es gefallen ist
    if (a.snow > 0) assert.equal(a.bloom, 0);
    const again = seasonAt(h + year);
    assert.equal(again.kind, a.kind);
    for (const k of ['bloom', 'turn', 'bare', 'snow']) assert.ok(Math.abs(again[k] - a[k]) < 1e-9);
  }
  for (const [kind, part] of [['herbst', 'turn'], ['winter', 'snow'], ['fruehling', 'bloom']]) { assert.equal(seasonOf(kind).kind, kind); assert.equal(seasonOf(kind)[part], 1); }
});
test('Wetter', () => { for (let h = 0; h < 2400; h++) assert.ok(WEATHER[forecast(h, 7)], `keine Lage zur Stunde ${h}`); });
test('Umgang mit Tieren und was man in der Hand hat', () => {
  assert.deepEqual(cleanPet({ n: 2, m: 'knie', x: 1, y: 1, r: true, fremd: 1 }, 0, 0), { n: 2, m: 'knie', x: 1, y: 1, r: true });
  assert.deepEqual(cleanPet({ n: 2, m: 'wurf', x: 7, y: 0, an: 3 }, 0, 0), { n: 2, m: 'wurf', x: 7, y: 0, an: 3 });
  assert.deepEqual(cleanPet({ n: 0, m: 'weg', x: 'q' }, 0, 0), { n: 0, m: 'weg' });
  for (const bad of [null, 'x', {}, { n: 1, m: 'x' }, { n: -1, m: 'weg' }, { n: 1.5, m: 'weg' }, { n: 1e6, m: 'weg' }, { n: 1, m: 'mit' }, { n: 1, m: 'mit', x: 30, y: 0 }, { n: 1, m: 'wurf', x: 9, y: 0 }]) assert.equal(cleanPet(bad, 0, 0), null, JSON.stringify(bad));
  assert.deepEqual(['roll', 'bread', 'eat', 'stick', null, {}].map(cleanHeld), ['roll', 'bread', 'eat', '', '', '']);
});
