// Strandgut und Sternschnuppen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HALF } from '../src/world.js';
import { cleanFinds, cleanTide, FINDS, listing, message, room, shore, turn, washed, WISHES } from '../src/beach.js';
import { meteor, shower } from '../src/stars.js';
import { FURNITURE } from '../src/objects/furniture.js';
import { island, seeds } from './hilfe.js';

for (const seed of seeds(8)) test(`Strand von Insel ${seed}`, () => {
  const { land, map } = island(seed), places = shore(land, map, HALF);
  assert.ok(places.length > 60, `nur ${places.length} Stellen`);
  for (let n = 0; n < 12; n++) {
    const list = washed(places, seed, n, 2);
    assert.ok(list.length >= 14, `nur ${list.length} Funde`);
    assert.equal(new Set(list.map((o) => o.i)).size, list.length); assert.equal(list.filter((o) => o.k === 'star').length, 2);
    for (const { x, y } of list) assert.ok(map.free(x, y) && land.coast(x, y) > 0.9 && land.inland(x, y) < 0, 'nicht am Strand');
    assert.deepEqual(washed(places, seed, n, 2), list);
  }
  assert.notDeepEqual(washed(places, seed, 1), washed(places, seed, 2), 'jeden Tag etwas anderes');
});
test('Flaschenpost kommt manchmal, mit gültigem Text', () => {
  const { land, map } = island(4242), places = shore(land, map, HALF), days = Array.from({ length: 200 }, (_, n) => washed(places, 4242, n).some((o) => o.k === 'bottle')).filter(Boolean).length;
  assert.ok(days > 50 && days < 130, `${days} von 200`);
  for (let n = 0; n < 200; n++) { const { from, text } = message(4242, n); assert.ok(from.includes(' von der Insel ') && text.length > 20 && text.length < 120); }
});
test('Allein: Ebbe und Flut überstehen das Neuladen', () => {
  const t = cleanTide(null), at = (hours, now) => turn(t, { isle: 'allein:1', hours, now, fixed: false });
  assert.equal(at(15.5, 1e9), 'new'); t.got.push(3); const { n } = t;
  assert.equal(at(20, 1e9 + 9e4), 'kept'); assert.deepEqual(t.got, [3]);
  assert.equal(at(15.5, 1e9 + 1e5), false, 'neu geladen: dieselben Funde'); assert.equal(t.n, n);
  t.wish = 2;
  assert.notEqual(at(28.9, 1e9 + 2e5), 'new', 'vor Sonnenaufgang'); assert.equal(at(29.1, 1e9 + 2.1e5), 'new');
  assert.deepEqual([t.n, t.got, t.stars, t.wish], [n + 1, [], 2, 0]);
  assert.equal(at(15.5, 1e9 + 2.2e5), 'kept'); assert.equal(t.stars, 2);
  assert.equal(at(15.5, 1e9 + 2e6), 'new', 'nach langer Pause'); assert.equal(t.stars, 0);
});
test('Gemeinsam: Es zählt die Uhr der Insel, Wünsche warten die Nacht ab', () => {
  const t = cleanTide(null), at = (isle, hours) => turn(t, { isle, hours, now: 5, fixed: true });
  assert.equal(at('7:1', 100), 'new'); assert.equal(t.n, 3); t.wish = 1;
  assert.equal(at('8:1', 100), 'new'); assert.deepEqual([t.wish, t.stars], [1, 0]);
  assert.equal(at('8:1', 102), 'new'); assert.deepEqual([t.wish, t.stars], [0, 1]);
});
test('Gespeichertes wird geprüft', () => {
  assert.deepEqual(cleanTide({ isle: 5, n: -1, got: ['a', 2], wish: 99, stars: 'x' }), { isle: '', n: 0, day: 0, at: 0, got: [2], wish: 0, stars: 0 });
  const bag = cleanFinds({ cockle: 99, snail: 1, fremd: 4 });
  assert.equal(bag.cockle, 20); assert.ok(!room(bag, 'cockle') && room(bag, 'snail')); assert.equal(listing(bag), '20 Herzmuscheln, 1 Schneckenhaus');
  assert.deepEqual(Object.values(FURNITURE).flatMap((o) => o.find ?? []).sort(), Object.keys(FINDS).sort(), 'alles lässt sich hinstellen');
});
test('Sternschnuppen: nur nachts bei klarem Himmel, in manchen Nächten viele', () => {
  const count = []; let rich = 0;
  for (let night = 0; night < 60; night++) {
    const ids = new Set();
    for (let h = 12; h < 36; h += 0.01) { const m = meteor(night * 24 + h, 4242); if (m) { assert.ok(h >= 21 && h < 28); assert.ok(m.t >= 0 && m.t < 1); ids.add(m.id); } assert.equal(meteor(night * 24 + h, 4242, 0.8), null); }
    count.push(ids.size);
    if (shower(night * 24 + 23, 4242)) { rich++; assert.ok(ids.size >= 7, `nur ${ids.size} in einer reichen Nacht`); }
  }
  assert.ok(rich > 4 && rich < 22); assert.ok(count.reduce((a, b) => a + b) / 60 > 3);
  assert.equal(WISHES, 3);
});
