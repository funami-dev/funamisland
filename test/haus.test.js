// Das eigene Haus: Einrichten, Speichern, Umziehen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, seeds } from './hilfe.js';
import { cleanHome, cleanItems, fits, MOST, nearest, snap, SPACE, STARTER } from '../src/home.js';
import { COLORS, FURNITURE, KINDS } from '../src/objects/furniture.js';
import { places } from '../src/objects/rest.js';
import { generate } from '../src/world.js';
import { Scene } from '../src/scene.js';
import { rng } from '../src/noise.js';

const homes = (seed) => island(seed).objects.filter((o) => o.type === 'home');
/** Zufällig, aber gültig eingerichtet. */
function furnished(seed) {
  const r = rng(seed), items = [];
  for (let i = 0; i < 40 && items.length < MOST; i++) {
    const it = { k: KINDS[Math.floor(r() * KINDS.length)], x: 0, y: 0, r: Math.floor(r() * 4), c: Math.floor(r() * COLORS.length) }, at = nearest(items, it, r() * 4 - 2, -r() * 3);
    if (at) items.push({ ...it, ...at });
  }
  return items;
}

test('Möbel passen: innerhalb der Wände, nicht übereinander, Tür frei', () => {
  assert.equal(cleanItems(STARTER).length, STARTER.length);
  for (let s = 1; s < 60; s++) {
    const items = furnished(s);
    assert.ok(items.length >= 6);
    for (const it of items) { assert.ok(fits(items, it)); assert.deepEqual(snap(it, it.x, it.y), { x: it.x, y: it.y }); }
    assert.deepEqual(cleanItems(JSON.parse(JSON.stringify(items))), items, 'Speichern verändert die Einrichtung');
  }
  assert.ok(!fits([], { k: 'bed', x: 0, y: -0.75, r: 0, c: 0 }), 'steht in der Tür');
  assert.ok(fits([], { k: 'rug', x: 0, y: -0.6, r: 0, c: 0 }), 'Teppich darf an die Tür');
});

test('Kaputt Gespeichertes schadet nicht', () => {
  for (const o of [null, 7, 'x', [], {}, { seed: 1 }, { seed: -1, n: 0 }, { seed: 1, n: 0.5 }]) assert.equal(cleanHome(o), null);
  const bad = [null, 3, { k: 'toString' }, { k: 'bed' }, { k: 'bed', x: 99, y: 0 }, { k: 'lamp', x: 0, y: -2, r: -7, c: 99 }, { k: 'lamp', x: 0, y: -2, r: 0, c: 0 }];
  assert.deepEqual(cleanHome({ seed: 5, n: 2, items: bad }), { seed: 5, n: 2, items: [{ k: 'lamp', x: 0, y: -2, r: 1, c: 0 }] });
  assert.ok(cleanItems(Array.from({ length: 900 }, (_, i) => ({ k: 'plant', x: (i % 9) * 0.5 - 2, y: -Math.floor(i / 9) * 0.5 - 1, r: 0, c: 0 }))).length <= MOST);
});

for (const seed of seeds(5)) test(`Insel ${seed}: leere Häuser`, () => {
  const { objects, map, towns, gate } = island(seed), list = homes(seed), before = Buffer.from(map.bits());
  assert.equal(list.length, 4);
  for (const o of list) {
    const [a, b] = [o.room.area.slice(0, 2), o.room.area.slice(2)].map((p) => o.room.local(...p));
    for (const [v, w] of [[Math.min(a[0], b[0]), SPACE.L], [Math.max(a[0], b[0]), SPACE.R], [Math.min(a[1], b[1]), SPACE.B], [Math.max(a[1], b[1]), SPACE.F]]) assert.ok(Math.abs(v - w) < 1e-6, 'andere Größe');
    assert.ok(towns.some((t) => far([t.x, t.y], [o.x, o.y]) < 18));
    assert.ok(!objects.some((p) => p.who?.house === o), 'wohnt schon jemand');
    assert.ok(map.find(gate.slice(), o.room.entry).length, 'nicht erreichbar');
    for (let s = 1; s < 6; s++) {
      const items = furnished(seed + s);
      o.room.arrange(items); map.refit(o);
      assert.ok(map.free(...o.room.entry), 'Eingang verstellt');
      const seats = places(objects).filter((p) => p.room === o.room);
      assert.equal(seats.length, items.filter((it) => FURNITURE[it.k].spot).length);
      for (const p of seats) assert.ok(o.room.within(p.x, p.y), 'Platz außerhalb');
      for (const it of items) if (!FURNITURE[it.k].flat && !FURNITURE[it.k].soft) assert.ok(!map.free(...o.room.world(it.x, it.y)), 'man läuft durch Möbel');
    }
    o.room.arrange([]); map.refit(o);
  }
  assert.equal(Buffer.compare(before, Buffer.from(map.bits())), 0, 'leer geräumt ist die Insel nicht wie vorher');
});

test('Ein Raum lässt sich beliebig oft erneuern, ohne dass die Puffer wachsen', () => {
  const w = generate(4242), scene = new Scene(w.fields), o = w.objects.find((p) => p.type === 'home'), quads = [];
  const rest = Buffer.from(scene.quad.data).toString('latin1').length;
  for (let i = 0; i < 12; i++) { o.room.arrange(furnished(i % 2 ? 3 : 4)); scene.refit(o.room); quads.push(`${scene.quad.count}/${scene.ball.count}/${scene.atlas.used}`); }
  assert.equal(new Set(quads).size, 2);
  assert.ok(scene.quad.data.length > rest);
  assert.deepEqual(o.room.inner.start, scene.base.counts);
});
