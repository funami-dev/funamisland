// Museum und Fische.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanFinds } from '../src/beach.js';
import { bite, cleanPail, FISH } from '../src/fish.js';
import { accept, cleanMuseum, cleanShelf, EXHIBITS, exhibitName, museumOf, offers, thankful } from '../src/museum.js';
import { FISHES } from '../src/objects/fishes.js';
import { fingerprint, walkable } from '../src/walk.js';
import { far, island, seeds } from './hilfe.js';

for (const seed of seeds(6)) test(`Museum auf Insel ${seed}`, () => {
  const { objects, land, map, gate, towns } = island(seed), list = objects.filter((o) => o.type === 'museum'), [m] = list;
  assert.equal(list.length, 1);
  assert.ok(Math.min(...towns.map((t) => far([t.x, t.y], [m.x, m.y]))) < 27, 'zu weit draußen');
  assert.ok(far(map.nearest(...m.room.entry), m.room.entry) < 0.05 && map.find(gate, m.room.entry).length, 'Eingang nicht erreichbar');
  assert.equal(objects.filter((o) => o.kind === 'villager' && o.who.house === m).length, 1, 'niemand leitet es');
  // Vor jedem Stück kann man stehen, und der Bestand ändert nichts an den Laufflächen
  for (const c of m.room.cards) { const [x, y] = c.at(), at = map.nearest(x, y); assert.ok(m.room.within(...at) && far(at, [x, y]) < 1.4, c.title); }
  const sum = fingerprint(objects, map.bits()), spots = m.room.spots.length;
  m.room.show(EXHIBITS.map((k) => ({ k, by: 'Ada' })));
  assert.equal(fingerprint(objects, walkable(objects, land, gate).bits()), sum); assert.equal(m.room.spots.length, spots);
  assert.equal(new Set(m.room.cards.map((c) => c.title)).size, EXHIBITS.length + 2);
  m.room.show([]);
  assert.ok(m.room.cards.every((c) => c.sub !== undefined && !/undefined/.test(c.title + c.sub)));
});
test('Schenken: jede Art einmal', () => {
  const got = {};
  assert.ok(accept(got, 'cockle', '  Ada  ')); assert.deepEqual(got, { cockle: 'Ada' });
  for (const k of ['cockle', 'fremd', 'constructor', '__proto__', null, 5]) assert.equal(accept(got, k, 'Bruno'), false);
  assert.ok(accept(got, 'eel', '')); assert.equal(got.eel, 'Unbekannt');
  assert.deepEqual(offers(got, cleanFinds({ cockle: 3, snail: 1 }), cleanPail({ eel: 1, pike: 1, cod: 'x' })), ['snail', 'pike']);
  assert.deepEqual(cleanMuseum({ cockle: 'A\u202eda', fremd: 'x', pike: 7 }), { cockle: 'Ada' });
  for (const k of EXHIBITS) assert.ok(exhibitName(k) && thankful(k));
});
test('Im Browser hat jede Insel ihr Museum', () => {
  const shelf = cleanShelf([{ seed: 1, got: { cockle: 'Ada' } }, null, { seed: 'x' }]);
  assert.equal(shelf.length, 1); museumOf(shelf, 2).snail = 'Ada';
  assert.deepEqual(museumOf(shelf, 1), { cockle: 'Ada' }); assert.deepEqual(museumOf(shelf, 2), { snail: 'Ada' });
  for (let i = 10; i < 60; i++) museumOf(shelf, i);
  assert.equal(shelf.length, 20); assert.deepEqual(museumOf(shelf, 1), {});
});
test('Fische: jeder beißt irgendwo, nachts auch andere, und jeder hat ein Bild', () => {
  const seen = { true: new Set(), false: new Set() }, late = new Set();
  for (let t = 0; t < 26 * 900; t += 0.5) for (const z of [-3.28, -0.18]) for (const hour of [12, 23]) {
    const b = bite({ x: 3.1, y: 7.7, z }, t, hour); assert.ok(FISH[b.kind], 'kein Fisch');
    assert.ok(!(b.tug && b.fish)); assert.equal(!!FISH[b.kind].sea, z < -1);
    if (b.fish) { if (hour === 12) { assert.ok(!FISH[b.kind].night); seen[z < -1].add(b.kind); } else late.add(b.kind); }
  }
  assert.equal(seen.true.size + seen.false.size + Object.values(FISH).filter((f) => f.night).length, Object.keys(FISH).length); assert.equal(late.size, Object.keys(FISH).length);
  // Der Fang wechselt nicht, während man ihn hochhält, auch nicht um fünf Uhr früh
  for (let t = 0; t < 26 * 40; t += 26) { const at = { x: 0, y: 0, z: -3.28 }, kinds = new Set(); for (let s = 0; s < 26; s += 0.25) { const b = bite(at, t + s, 4.9 + s / 20); if (b.fish) kinds.add(b.kind); } assert.equal(kinds.size, 1); }
  for (const k of Object.keys(FISH)) { const [rows, colors] = FISHES[k]; assert.ok(rows.every((r) => r.length === rows[0].length && [...r].every((c) => c === '.' || colors[c])), k); }
});
