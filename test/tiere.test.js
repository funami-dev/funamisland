// Hunde und Katzen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, of, seeds } from './hilfe.js';
import { aboutPet, purr } from '../src/pets.js';
import { aim, fetching } from '../src/play.js';
import { figure } from '../src/look.js';
import { LOOK } from './hilfe.js';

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

/** Ein waches Tier und eine Stelle daneben. */
function meet(seed, type) {
  const { objects, map } = island(seed), p = of(objects, 'pet').find((o) => o.type === type);
  let t = 34;
  while (p.update(env(t)), !p.spot || p.asleep) t += 0.1;
  const [x, y] = map.nearest(p.x + 0.6, p.y);
  return { p, map, t, me: { x, y, z: map.height(x, y), moving: false, ride: null } };
}
test('Ein Hund holt das Stöckchen und bringt es zurück, immer wieder', () => {
  for (const seed of [4242, 7919, 1000]) {
    const { p, map, t, me } = meet(seed, 'dog'), game = fetching(p, map);
    let now = 0, i = 0, last = [p.x, p.y];
    p.invite(now, 30);
    const frame = () => { now = ++i * 1000 / 30; game.step() && back++; p.stroll(1 / 30, now, me, map, true); p.update(env(t + i / 600)); assert.ok(far(last, [p.x, p.y]) < 0.4, 'springt'); last = [p.x, p.y]; };
    let back = 0, thrown = 0;
    for (let a = 0; a < 6.28; a += 0.7) {
      const to = aim(map, me, [me.x + Math.cos(a) * 9, me.y + Math.sin(a) * 9]);
      if (!to) continue;
      assert.ok(map.free(...to) && !map.roomAt(...to) && far([me.x, me.y], to) <= 7.01);
      assert.ok(game.ready); game.throw(me, to, now); thrown++;
      assert.ok(!game.ready && p.fetches);
      let had = 0, near = 9;
      for (let k = 0; k < 30 * 16 && !game.ready; k++) { frame(); if (p.carries && !had++) near = far([p.x, p.y], to); }
      assert.ok(had && near < 0.4, `${seed}: Hund war nicht beim Stöckchen`);
      assert.ok(game.ready && far([p.x, p.y], [me.x, me.y]) < 1.6, `${seed}: nicht zurückgebracht`);
    }
    assert.ok(thrown >= 4 && back === thrown, `${seed}: ${back} von ${thrown}`);
    for (let k = 0; k < 30 * 90; k++) frame();
    assert.ok(!p.follows, 'geht danach nicht nach Hause');
  }
});
test('Beim Streicheln bleibt eine Katze da und läuft danach mit', () => {
  const { p, map, t, me } = meet(4242, 'cat'), at = [p.x, p.y];
  p.invite(0, 20, 6); p.petted = 'sit';
  for (let i = 1; i < 30 * 5; i++) { p.stroll(1 / 30, i * 1000 / 30, me, map, true); p.update(env(t + i / 600)); }
  assert.deepEqual([p.x, p.y], at); assert.match(aboutPet(p, 1).lines[0], /streicheln/);
  p.petted = null; me.x += 3;
  for (let i = 30 * 6; i < 30 * 9; i++) { p.stroll(1 / 30, i * 1000 / 30, me, map, true); p.update(env(t + i / 600)); }
  assert.ok(far([p.x, p.y], at) > 0.5, 'läuft nicht mit');
});
test('Knien, Stöckchen und Wurf sind an der Figur zu sehen', () => {
  const { rows } = figure(LOOK), see = (...a) => rows(true, 0, ...a).join('');
  assert.equal(new Set([see(), see('stroke'), see('', 'stick'), see('', 'throw')]).size, 4);
  assert.notEqual(rows(true, 0, 'stroke').join(''), rows(true, 1, 'stroke').join(''));
});
