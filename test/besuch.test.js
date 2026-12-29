// Besuche: Bewohner kommen zu Spielern nach Hause, und alle sehen dasselbe.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCalls, HOME, host, invite, knock, murmur, remarks, tasty, welcome } from '../src/calls.js';
import { FURNITURE } from '../src/objects/furniture.js';
import { generate } from '../src/world.js';
import { cleanInvitation, cleanSeeds, RARE, tour } from '../src/invited.js';
import { PLANTS } from '../src/garden.js';
import { island, of, seeds } from './hilfe.js';

const env = (t) => ({ shared: true, time: t * 20, hour: t % 24, day: Math.floor(t / 24), sky: { rain: 0, storm: 0 }, wind: 0.5, guests: [] });

test('Einladen: tagsüber, einer je Haus, mit Pause', () => {
  const calls = invite([], { v: 5, n: 1, way: 1 }, 34);
  assert.equal(calls.length, 1); assert.ok(calls[0].from > 34 && calls[0].to > 38); assert.deepEqual(cleanCalls(JSON.parse(JSON.stringify(calls))), calls);
  assert.equal(invite(calls, { v: 6, n: 1, way: 1 }, 40), null, 'zu früh wieder'); assert.equal(invite(calls, { v: 5, n: 2, way: 1 }, 35), null, 'schon woanders');
  assert.equal(invite(calls, { v: 6, n: 2, way: 1 }, 35).length, 2); assert.equal(invite(calls, { v: 6, n: 1, way: 1 }, 34 + 48).length, 1, 'alte Besuche fallen weg');
  for (const [v, n, way] of [[-1, 1, 1], [1.5, 1, 1], [1, 'x', 1], [1, 1, 9], [1, 1, NaN], [1, 1, undefined], [1e9, 1, 1]]) assert.equal(invite([], { v, n, way }, 34), null);
  assert.ok(!welcome([], 0, 26)); assert.ok(!welcome([], 0, 24 + 20)); assert.deepEqual(cleanCalls('x'), []); assert.deepEqual(cleanCalls([null, {}, { v: 1, n: 1, from: 3, to: 2 }]), []);
});
test('Gäste reden über das, was wirklich da ist', () => {
  for (let v = 0; v < 60; v++) {
    const call = { v, n: 0, from: 30 + v * 0.7, to: 36 + v }, all = Object.keys(FURNITURE).map((k) => ({ k }));
    for (const home of [{ items: [], owned: 'dir' }, { items: all, owned: 'Ada', tenant: 'Minka' }]) {
      const list = remarks(call, home);
      assert.equal(new Set(list).size, list.length); assert.ok(list.length >= 2 && list.length <= 5);
      for (const text of [...list, knock(call), tasty(call, { v: ['carrot', 'carrot'] })]) assert.ok(text && text.length < 60 && !/[{}]|undefined/.test(text), text);
    }
    assert.ok(!remarks(call, { items: [{ k: 'rug' }], owned: 'dir' }).join().match(/Bett|Ofen|Tulpen/));
    assert.ok(murmur(call, { items: all }, 3, 60)); assert.equal(murmur(call, { items: all }, 10, 60), null); assert.ok(murmur(call, { items: all }, 40, 3));
  }
});
test('Gegenbesuch: Einladung, Samen und Rundgang', () => {
  assert.ok(PLANTS[RARE].rare); assert.equal(cleanSeeds('x'), 0); assert.equal(cleanSeeds(1e9), 30); assert.equal(cleanSeeds('4'), 4);
  assert.equal(cleanInvitation({ seed: 'x', name: 'A' }), null); assert.deepEqual(cleanInvitation({ seed: 1, name: 'A B', x: 1 }), { seed: 1, name: 'A B' });
  assert.equal(host([], { v: 3, way: 0 }, 34)[0].n, HOME); assert.equal(host([], { v: 3, way: 0 }, 26), null); assert.equal(host([], { v: 3, way: 9 }, 34), null);
  assert.equal(host(host([], { v: 3, way: 0 }, 34), { v: 3, way: 0 }, 35), null, 'ist schon daheim');
  for (const seed of seeds(3)) {
    const { objects, map } = island(seed);
    for (const v of of(objects, 'villager')) if (v.lodging.room) {
      const { sights } = v.lodging.room, steps = tour(v, sights, 'Ada', 1, true);
      assert.ok(steps.length >= 4 && steps.length <= 8); assert.equal(steps.filter((s) => s.seeds).length, 1);
      for (const { text, sight } of steps) {
        assert.ok(text && text.length < 90 && !/[{}]|undefined/.test(text), text);
        if (sight) { const [x, y] = map.nearest(...sight.at); assert.ok(Math.hypot(x - sight.at[0], y - sight.at[1]) < 0.8 && map.roomAt(x, y) === v.lodging.room, `${v.lodging.of.type} ${sight.k}`); }
      }
    }
  }
});
for (const seed of seeds(3)) test(`Insel ${seed}: wer daheim erwartet wird, kommt heim`, () => {
  const { objects } = generate(seed), clock = of(objects, 'clockwork')[0], folk = of(objects, 'villager'), all = [...objects.filter((o) => o.sail), clock, ...folk], step = (t) => { for (const o of all) o.sail ? o.sail(t, t * 20, 0) : o.update(env(t)); };
  let t = 33; for (; t < 35; t += 0.05) step(t);
  const some = folk.map((v) => ({ v: v.id, way: clock.homecoming(v), out: v.place !== v.lodging })).filter((o) => o.way !== null && o.out).slice(0, 6);
  assert.ok(some.length, 'alle verreist?');
  let calls = []; for (const o of some) calls = host(calls, o, t);
  clock.calls = calls;
  const seen = new Map(); for (; t < 43; t += 0.05) { step(t); for (const { v } of some) if (folk[v].called) seen.set(v, (seen.get(v) ?? 0) + 1); }
  for (const { v } of some) assert.ok(seen.get(v) * 0.05 > 2.2, `${folk[v].who.first} war ${seen.get(v) * 0.05} Stunden da`);
});
for (const seed of seeds(3)) test(`Insel ${seed}: der Gast kommt, bleibt und geht`, () => {
  const worlds = [0, 1, 2].map(() => generate(seed)), [a, b, c] = worlds.map(({ objects }) => ({ clock: of(objects, 'clockwork')[0], folk: of(objects, 'villager'), all: [...objects.filter((o) => o.sail), ...of(objects, 'clockwork'), ...of(objects, 'villager')], homes: objects.filter((o) => o.type === 'home') }));
  const step = (w, t) => { for (const o of w.all) o.sail ? o.sail(t, t * 20, 0) : o.update(env(t)); };
  let calls = null, came = 0, left = 0, guest, t = 33;
  for (; t < 45; t += 0.05) {
    step(a, t); step(b, t);
    if (!calls) {
      const list = a.homes.flatMap((_, n) => a.clock.visitors(n, t % 24).map((o) => ({ ...o, n })));
      if (!list.length) continue;
      assert.ok(list.every((o) => o.v === o.person.id && o.way >= 0));
      const pick = list.reduce((p, q) => (q.way > p.way ? q : p));
      calls = invite([], pick, t); a.clock.calls = calls; guest = pick.v; // b hört erst später davon
      continue;
    }
    if (!b.clock.calls.length && t > calls[0].from + 0.7) b.clock.calls = calls;
    const v = a.folk[guest];
    if (v.called) { came ||= t; left = t; assert.equal(v.place.of, a.homes[calls[0].n]); }
  }
  assert.ok(calls, 'niemand hat Zeit'); assert.ok(came, 'nie angekommen');
  assert.ok(came - calls[0].from < 4 && left - came > 2.4, `da von ${came} bis ${left}`); assert.ok(left <= calls[0].to + 0.1);
  c.clock.calls = calls; step(c, t); step(a, t); step(b, t); // c kommt erst jetzt dazu
  for (const w of [b, c]) a.folk.forEach((v, i) => { assert.equal(v.place.id, w.folk[i].place.id); assert.equal(!!v.busy, !!w.folk[i].busy); assert.equal(v.stay, w.folk[i].stay); });
});
