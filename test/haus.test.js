// Das eigene Haus: Einrichten, Speichern, Umziehen.
import assert from 'node:assert/strict';
import { cleanBeds } from '../src/garden.js';
import { test } from 'node:test';
import { far, furnished, island, seeds } from './hilfe.js';
import { AWAY_DAYS, claim, HOMES, pack, unpack, vacate, cleanHome, cleanItems, fits, MOST, nearest, snap, SPACE, STARTER } from '../src/home.js';
import { COLORS, FURNITURE, KINDS } from '../src/objects/furniture.js';
import { places } from '../src/objects/rest.js';
import { walkable } from '../src/walk.js';
import { generate } from '../src/world.js';
import { Scene } from '../src/scene.js';

const homes = (seed) => island(seed).objects.filter((o) => o.type === 'home');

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
  assert.deepEqual(cleanHome({ seed: 5, n: 2, items: bad }), { seed: 5, n: 2, items: [{ k: 'lamp', x: 0, y: -2, r: 1, c: 0 }], beds: cleanBeds(), soup: null });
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

for (const seed of seeds(3)) test(`Insel ${seed}: ein Tier zieht ein`, () => {
  const { objects, map } = island(seed), house = homes(seed)[1], beasts = objects.filter((o) => o.kind === 'pet'), items = [...STARTER.map((o) => ({ ...o }))];
  const it = { k: 'basket', x: 0, y: 0, r: 0, c: 1 }; items.push(Object.assign(it, nearest(items, it, SPACE.R, SPACE.F)));
  house.room.arrange(items); map.refit(house);
  const bed = house.room.world(it.x, it.y), steps = [bed, ...map.find(bed, house.room.entry), house.door];
  for (const v of [beasts.find((o) => o.type === 'dog'), beasts.find((o) => o.type === 'cat'), beasts.at(-1)]) {
    const run = (check) => { let last = null, nights = 0, out = 0, stuck = 0; for (let i = 0; i < 48 * 160; i++) { const t = 30 + i / 160; v.update({ time: t * 20, hour: t % 24, day: Math.floor(t / 24), sail: t }); if (last) assert.ok(far(last, [v.x, v.y]) < 0.35, 'springt'); last = [v.x, v.y]; if (v.abed) { nights++; assert.ok(far(last, bed) < 1e-6 && v.asleep && v.spot, 'liegt daneben'); } if (check) { assert.ok(v.spot, 'verschwunden'); out++; if (!map.free(v.x, v.y)) stuck++; } } return { nights, out, stuck }; };
    v.host = Object.assign(house, { yours: true }); v.lodge(house, steps);
    const { nights, out, stuck } = run(true);
    assert.ok(nights > 160 * 3, `schläft nur ${nights} Schritte im Körbchen`);
    assert.ok(stuck < out * 0.03, `${stuck} von ${out} in einem Hindernis`);
    assert.ok(v.mine);
    v.host = null; v.settle(null);
    assert.ok(!v.mine && run(false).nights === 0);
  }
  house.room.arrange([]); map.refit(house);
});
test('Gemerktes Tier wird geprüft', () => {
  const o = { seed: 5, n: 2, items: [], beds: cleanBeds(), soup: null };
  assert.deepEqual(cleanHome({ ...o, pet: { seed: 5, name: 'Minka', x: 1 } }), { ...o, pet: { seed: 5, name: 'Minka' } });
  for (const pet of [null, 3, 'x', {}, { seed: 5 }, { seed: 'a', name: 'Minka' }, { seed: 5, name: 'x'.repeat(99) }]) assert.deepEqual(cleanHome({ ...o, pet }), o);
});

test('Häuser auf gemeinsamen Inseln: jeder höchstens eines, wer lange fehlt, macht Platz', () => {
  const homes = Array(HOMES).fill(null), go = (own, n, now = 0) => claim(homes, { own, name: own, n, items: [] }, now), day = 864e5;
  assert.deepEqual(go('a', 1), [1]); assert.deepEqual(go('a', 1), [1]); assert.deepEqual(go('b', 1), []); assert.deepEqual(go('b', 0), [0]);
  assert.deepEqual(go('a', 3), [1, 3]); assert.equal(homes[1], null);
  for (const n of [-1, HOMES, 1.5, '1', null, undefined]) assert.deepEqual(go('c', n), []);
  assert.deepEqual(vacate(homes, new Set(), AWAY_DAYS * day), []);
  assert.deepEqual(vacate(homes, new Set(['a']), AWAY_DAYS * day + 1), [0]);
  assert.equal(homes[3].own, 'a');
  for (let s = 1; s < 80; s++) { const items = furnished(s); assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(items)))), items); assert.ok(JSON.stringify({ t: 'haus', n: 3, items: pack(items) }).length < 1000); }
  assert.ok(MOST * JSON.stringify(['armchair', -1.925, -2.625, 3, 6]).length + 60 < 1100);
  for (const bad of [null, 'x', {}, [null, 3, ['bed'], [{}]]]) assert.deepEqual(unpack(bad), []);
});
test('Umräumen verschiebt die Nummern anderer Plätze nicht', () => {
  const { objects, map } = island(4242), list = homes(4242), was = places(objects).map((p) => p.no);
  assert.deepEqual(was, was.map((_, i) => i));
  list[2].room.arrange(STARTER); map.refit(list[2]);
  const now = places(objects);
  assert.equal(new Set(now.map((p) => p.no)).size, now.length);
  assert.deepEqual(now.filter((p) => p.no >= 1000).map((p) => p.no), [1100, 1101]);
  list[2].room.arrange([]); map.refit(list[2]);
});
test('Ein Tier wohnt nur in einem Haus', () => {
  const homes = Array(HOMES).fill(null), basket = [{ k: 'basket', x: 0, y: -2, r: 0, c: 0 }], go = (own, n, pet, items = basket) => { claim(homes, { own, name: own, n, items, pet }, 0); return homes[n].pet; };
  assert.equal(go('a', 0, 'Minka'), 'Minka');
  assert.equal(go('a', 0), 'Minka', 'beim Umräumen vergessen');
  assert.equal(go('b', 1, 'Minka'), null);
  assert.equal(go('a', 2), 'Minka', 'zieht nicht mit um');
  assert.equal(go('a', 2, undefined, []), 'Minka'); assert.equal(go('b', 1, 'Minka'), 'Minka'); // ohne Körbchen ist es wieder frei
  assert.equal(go('a', 2), null);
  for (const pet of [5, {}, '', 'x'.repeat(40)]) assert.equal(go('c', 3, pet), null);
});
test('Mitspieler sehen ein aufgenommenes Tier am selben Ort', () => {
  const seen = [0, 1].map((late) => {
    const w = generate(4242), map = walkable(w.objects, w.land, w.gate), v = w.objects.find((o) => o.kind === 'pet'), house = w.objects.filter((o) => o.type === 'home')[1], out = [];
    const items = [...STARTER, { k: 'basket', x: -0.5, y: -3.05, r: 0, c: 0 }];
    if (late) for (let t = 30; t < 40; t += 0.05) v.update({ time: t * 20, hour: t % 24, day: Math.floor(t / 24), sail: t }); // war vorher schon da
    house.room.arrange(items); map.refit(house);
    const bed = house.room.world(-0.5, -3.05); v.lodge(house, [bed, ...map.find(bed, house.room.entry), house.door]);
    for (let t = 41; t < 80; t += 0.21) { v.update({ time: t * 20, hour: t % 24, day: Math.floor(t / 24), sail: t }); out.push([v.x, v.y, v.abed]); }
    return out;
  });
  assert.deepEqual(seen[0], seen[1]);
  assert.ok(seen[0].some((p) => p[2]));
});
