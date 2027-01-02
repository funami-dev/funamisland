// Bäume schütteln: Hängt das Richtige daran, fällt es für alle gleich, und stimmt, was man danach in der Tasche hat?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUGS } from '../src/bugs.js';
import { cleanFinds, FINDS } from '../src/beach.js';
import { cleanHeld } from '../src/protocol.js';
import { dropped } from '../src/objects/fruit.js';
import { foliage, SEASONS, seasonOf } from '../src/season.js';
import { amount, barter, bears, cleanFruit, cleanOrchard, DEAL, falls, fits, FRUIT, ownOf, relish, renew, sort, stock, treat, treeName } from '../src/shake.js';
import { island, seeds } from './hilfe.js';

for (const seed of seeds(6)) test(`Bäume auf Insel ${seed}`, () => {
  const trees = island(seed).objects.filter((o) => o.kind === 'tree'), sorts = trees.map((t) => sort(t.x)), share = (k) => sorts.filter((s) => s === k).length / trees.length;
  for (const k of ['apple', 'cherry', 'nut']) assert.ok(share(k) > 0.05 && share(k) < 0.4, `${k}: ${share(k)}`);
  for (const t of trees) assert.equal(foliage(ownOf(t.x), seasonOf('fruehling')).bloom > 0, ['apple', 'cherry'].includes(sort(t.x)), 'genau die Obstbäume blühen');
  let bugs = 0, empty = 0;
  for (const kind of Object.keys(SEASONS)) trees.forEach((t, no) => {
    const list = falls(t.x, no, seed, 3, kind), k = bears(t.x, kind), hangs = list.filter((q) => q === k).length;
    assert.deepEqual(falls(t.x, no, seed, 3, kind), list);
    if (k) assert.ok(hangs >= 2 && hangs <= 4);
    for (const q of list) { if (q === k || q === 'twig') continue; bugs++; assert.equal(BUGS[q].at, 'tree'); assert.ok(!BUGS[q].flies && BUGS[q].in.includes(kind), `${q} im ${kind}`); }
    if (!list.length) empty++;
    if (kind === 'winter') assert.ok(list.every((q) => q === 'twig' || BUGS[q]));
  });
  assert.ok(bugs > 0 && bugs < trees.length * 0.3); assert.ok(empty > 0);
});

test('Was wann hängt', () => {
  const xs = Array.from({ length: 400 }, (_, i) => i * 0.37 - 70), when = (k) => Object.keys(SEASONS).filter((s) => xs.some((x) => bears(x, s) === k));
  assert.deepEqual(when('apple'), ['sommer', 'herbst']); assert.deepEqual(when('cherry'), ['sommer']); assert.deepEqual(when('nut'), ['herbst']);
  assert.deepEqual([...new Set(xs.map(treeName))].sort(), ['Apfelbaum', 'Kirschbaum', 'Laubbaum', 'Nussbaum']);
});

test('Taschen', () => {
  const bag = cleanFruit({ apple: 3, cherry: '5', nut: -2, twig: 99, gold: 4 });
  assert.deepEqual(bag, { apple: 3, cherry: 5, nut: 0, twig: 20 }); assert.deepEqual(cleanFruit(null), { apple: 0, cherry: 0, nut: 0, twig: 0 });
  assert.ok(fits(bag, 'apple') && !fits(bag, 'twig')); assert.equal(treat(bag), 'apple'); assert.equal(treat({ ...cleanFruit(null), twig: 9 }), null, 'Äste isst niemand');
  assert.equal(amount('apple', 1), '1 Apfel'); assert.equal(stock({ ...bag, twig: 1 }), '3 Äpfel, 5 Kirschen, 1 Ast');
  assert.equal(barter(bag), 'twig'); assert.equal(barter({ ...bag, twig: 0 }), 'cherry'); assert.equal(barter({ ...cleanFruit(null), apple: DEAL - 1 }), null);
  const finds = cleanFinds(null);
  for (const { swap } of Object.values(FRUIT)) assert.ok(swap in finds && FINDS[swap].often, 'der Händler gibt gewöhnliche Funde');
  for (const k of ['apple', 'cherry', 'nut']) for (let t = 0; t < 6; t++) for (const s of relish({ id: 7 }, k, t, t % 2 ? 'Ada' : '', t > 3)) assert.ok(s && !/undefined|\{/.test(s));
});

test('Jeder Baum einmal am Tag', () => {
  const o = cleanOrchard({ isle: 'a', n: 4, got: [3, 3, -1, 'x', 9] });
  assert.deepEqual(o, { isle: 'a', n: 4, got: [3, 9] }); assert.equal(renew(o, { isle: 'a', n: 4 }), false); assert.deepEqual(o.got, [3, 9]);
  assert.equal(renew(o, { isle: 'a', n: 5 }), true); assert.deepEqual(o, { isle: 'a', n: 5, got: [] }); assert.ok(renew(o, { isle: 'b', n: 5 }));
  assert.deepEqual(cleanOrchard('kaputt'), { isle: '', n: 0, got: [] });
});

test('Fallen und Mitspieler', () => {
  let last = 3;
  for (let t = 0; t < 0.8; t += 0.02) { const z = dropped(3, t); assert.ok(z <= last && z > 0); last = z; }
  for (let t = 0; t < 4; t += 0.02) assert.ok(dropped(3, t) >= 0);
  assert.equal(dropped(3, 3), 0);
  assert.equal(cleanHeld('shake'), 'shake'); assert.equal(cleanHeld('fruit'), 'fruit');
});
