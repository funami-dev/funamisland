// Hunde und Katzen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, of, seeds } from './hilfe.js';
import { aboutPet, purr } from '../src/pets.js';

const env = (t) => ({ time: t * 20, hour: t % 24, day: Math.floor(t / 24), sail: t });
for (const seed of seeds(4)) test(`Insel ${seed}: Tiere`, () => {
  const { objects, map } = island(seed), pets = of(objects, 'pet');
  assert.ok(pets.length >= 11 && pets.some((p) => p.type === 'cat') && pets.some((p) => p.type === 'dog'));
  assert.equal(new Set(pets.map((p) => p.who.first)).size, pets.length, 'zwei heißen gleich');
  const was = new Map(), roamed = new Set();
  let out = 0, stuck = 0;
  for (let i = 0; i < 24 * 160; i++) {
    const t = 30 + i / 160;
    for (const p of pets) {
      p.update(env(t));
      const l = was.get(p);
      if (l) assert.ok(far(l, [p.x, p.y]) < 0.35, 'springt');
      was.set(p, [p.x, p.y]);
      if (p.moving) roamed.add(p);
      if (p.spot) { out++; if (!map.free(p.x, p.y)) stuck++; }
      if (i % 400 === 0) { const card = aboutPet(p, i % 4); assert.ok([card.title, card.sub, ...card.lines, card.bond, ...purr(p, i % 7)].every((s) => s && !/undefined|null/.test(s))); }
    }
  }
  assert.ok(roamed.size >= 8, `nur ${roamed.size} streifen umher`);
  assert.ok(stuck < out * 0.02, `${stuck} von ${out} Mal in einem Hindernis`);
  // Alles folgt aus der Uhr: Wer später kommt, sieht dasselbe
  for (const t of [40.3, 51.7, 33.2]) for (const p of pets) { p.update(env(t + 5)); p.update(env(t)); const a = [p.x, p.y]; p.update(env(t - 9)); p.update(env(t)); assert.deepEqual([p.x, p.y], a); }
});

test('Ein Tier läuft mit, bleibt bei Fuß und kehrt an seinen Platz zurück', () => {
  const { objects, map } = island(4242), p = of(objects, 'pet').find((o) => o.type === 'dog');
  let t = 34;
  while (p.update(env(t)), !p.spot || p.asleep) t += 0.1;
  const start = map.nearest(p.x, p.y), me = { x: start[0], y: start[1], moving: true, ride: null }, goal = map.nearest(start[0] + 9, start[1] + 6), way = map.find(start, goal);
  p.invite(0, 20);
  let close = 0, last = [p.x, p.y];
  const frame = (i) => { p.stroll(1 / 30, i * 1000 / 30, me, map, true); p.update(env(t + i / 30 / 20)); assert.ok(far(last, [p.x, p.y]) < 0.4, 'springt beim Mitlaufen'); last = [p.x, p.y]; };
  for (let i = 0; i < 30 * 18; i++) {
    let left = 0.1;
    while (left > 0 && way.length) { const d = far([me.x, me.y], way[0]), k = Math.min(1, left / Math.max(d, 1e-6)); me.x += (way[0][0] - me.x) * k; me.y += (way[0][1] - me.y) * k; left -= d; if (k === 1) way.shift(); }
    me.moving = way.length > 0;
    frame(i);
    if (i > 60 && far([me.x, me.y], [p.x, p.y]) < 3) close++;
    if (i === 30 * 15) assert.ok(p.follows);
  }
  assert.ok(close > 300, `nur ${close} Bilder in der Nähe`);
  me.moving = false;
  for (let i = 30 * 18; i < 30 * 60; i++) frame(i);
  assert.ok(!p.follows && far([p.x, p.y], p.base.p) < 1e-6, 'nicht zurückgekehrt');
});

test('Bei angehaltener oder verstellter Uhr springt kein Tier', () => {
  const pets = of(island(7919).objects, 'pet'), was = new Map();
  for (let i = 0; i < 24 * 160; i++) for (const p of pets) {
    p.update({ time: i / 8, hour: i < 2000 ? 21.5 : 6.6, day: 0, sail: i / 160 });
    if (was.has(p)) assert.ok(far(was.get(p), [p.x, p.y]) < 0.35, 'springt');
    was.set(p, [p.x, p.y]);
  }
});
