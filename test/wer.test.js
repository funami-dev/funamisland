// Namen, Berufe und die Kärtchen am Zeiger.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { island, of, seeds } from './hilfe.js';
import { Camera } from '../src/camera.js';
import { describe, under } from '../src/inspect.js';
import { acquaintances } from '../src/people.js';

const MIDDLE = { tree: (o) => 3.5 * o.r / 2.4, house: (o) => o.h * 0.4, well: () => 0.5, stall: () => 0.7, ruin: () => 0.5, acre: () => 0, pier: () => -2.6 };
for (const seed of seeds(3)) test(`Insel ${seed}: jeder hat Namen und Beruf, alles ist zu finden`, () => {
  const { objects, land, map } = island(seed), people = of(objects, 'villager'), g = new Camera(), bond = () => 'x';
  objects.forEach((o) => { if (o.type === 'ferry') o.sail(12.5, 0, 0); });
  assert.equal(new Set(people.map((p) => `${p.who.first} ${p.who.family}`)).size, people.length, 'zwei heißen gleich');
  for (let step = 0; step < 24 * 80; step++) {
    const hour = step / 80;
    for (const o of objects) if (o.type === 'ferry') o.sail(24 + hour, step / 4, 0);
    for (const o of [...of(objects, 'clockwork'), ...people]) o.update({ time: step / 4, hour, day: 1, sky: { rain: 0, storm: 0 }, wind: 0.5 });
    if (step % 80 === 0) for (const o of [...people, ...of(objects, 'house')]) {
      const text = Object.values(describe(o, { manor: { describe: (q) => ({ title: q.kind, lines: [] }) }, world: objects, land, bond })).flat();
      assert.ok(text[0] && text.every((t) => typeof t === 'string' && !/undefined|null/.test(t)), text.join(' | '));
    }
    if (hour === 12) for (const p of people) assert.ok(describe(p, { manor: { describe: (q) => ({ title: q.kind, lines: [] }) }, world: objects, land, bond }).lines[0], 'Tätigkeit fehlt');
  }
  const looked = {};
  for (let turn = 0; turn < 4; turn++) {
    g.setAngle(turn * Math.PI / 2);
    for (const o of objects) {
      if (!MIDDLE[o.kind]) continue;
      g.aim(o.x, o.y, 200, 200); g.project(o.x, o.y, MIDDLE[o.kind](o));
      const { px, py } = g; g.project(o.x, o.y, 0);
      const d = g.ground(px - g.px, py - g.py), hit = under({ g: Object.assign(g, { room: null }), world: objects, land, map, guests: [], time: 0 }, px, py, [o.x + d[0], o.y + d[1]]);
      assert.ok(hit, `${o.kind} ${o.type ?? ''} nicht zu finden`);
      assert.ok(describe(hit.o, { manor: { describe: (q) => ({ title: q.kind, lines: [] }) }, world: objects, land, bond }).title);
      const c = looked[o.kind] ??= [0, 0]; c[0]++; if (hit.o === o) c[1]++;
    }
  }
  for (const [kind, [all, ok]] of Object.entries(looked)) assert.ok(ok > all * 0.3, `${kind}: nur ${ok} von ${all}`); // der Rest ist verdeckt
});
test('Bekanntschaft wächst mit jeder Begegnung, höchstens einmal je Spieltag', () => {
  const a = acquaintances(), v = { who: { first: 'Ada', family: 'Voss', woman: true }, spot: [0, 0, 0] }, far = { who: { first: 'Ole', family: 'Voss' }, spot: [9, 0, 0] }, me = { x: 1, y: 0 };
  assert.match(a.bond(1, v), /noch nicht/);
  for (let i = 0; i < 60; i++) a.pass(1, me, [v, far], 1000 * i);
  assert.match(a.bond(1, v), /sie vom Sehen/);
  assert.match(a.bond(1, far), /noch nicht/);
  assert.match(a.bond(2, v), /noch nicht/, 'gilt nur auf dieser Insel');
  for (let i = 1; i < 10; i++) a.pass(1, me, [v], i * 9 * 60e3);
  assert.match(a.bond(1, v), /gute Bekannte/);
});
