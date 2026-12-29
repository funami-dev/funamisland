// Post: Briefe im Browser, Zettel auf dem Server, Briefkästen an den Häusern
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOX, cleanLetters, collect, drop, EACH, grateful, inBox, news, pending, slip, welcome } from '../src/post.js';
import { FEASTS } from '../src/feast.js';
import { island } from './hilfe.js';

const letter = (text, at = 0, more) => ({ seed: 5, from: 'Mina Paulsen', text, at, ...more });

test('Briefe: Reihenfolge, Platz, Unsinn', () => {
  const post = cleanLetters(null);
  assert.ok(drop(post, letter('alt', 1)) && drop(post, letter('neu', 2)) && drop(post, letter('unterwegs', 50)) && drop(post, letter('woanders', 1, { seed: 6 })));
  assert.deepEqual(inBox(post, 5, 10).map((o) => o.text), ['neu', 'alt']);
  inBox(post, 5, 10)[0].seen = true;
  assert.deepEqual(inBox(post, 5, 10).map((o) => o.text), ['alt', 'neu']);
  assert.ok(pending(post, 5, 'Mina Paulsen')); assert.ok(!pending(post, 5, 'Erik Paulsen'));
  assert.ok(drop(post, letter('Zettel', 3, { id: 77 }))); assert.ok(!drop(post, letter('Zettel', 4, { id: 77 })), 'derselbe Zettel kommt nur einmal');
  for (let i = 0; i < 40; i++) drop(post, letter(`Nr. ${i}`, 5));
  assert.equal(post.list.length, 20); assert.ok(!post.list.some((o) => o.seen), 'Gelesenes geht zuerst');
  assert.deepEqual(cleanLetters(JSON.parse(JSON.stringify(post))), post);
  assert.deepEqual(cleanLetters({ met: ['x', 3], list: [null, {}, letter(''), letter(5), letter('gut', 'nie')] }), { met: [3], list: [] });
});
test('Zettel: Der Kasten hat Grenzen', () => {
  const home = {}, put = (own) => slip(home, { own, name: own, text: 'hallo' }, 1000);
  for (let i = 0; i < EACH; i++) assert.ok(put('a'));
  assert.ok(!put('a')); for (const own of 'bcdefghij') put(own);
  assert.equal(home.slips.length, BOX);
  assert.equal(new Set(home.slips.map((o) => o.at)).size, BOX, 'jeder hat seinen eigenen Zeitpunkt');
  assert.ok(!collect(home, NaN) && !collect(home, 5)); assert.ok(collect(home, home.slips[1].at)); assert.equal(home.slips.length, BOX - 2);
});
test('Texte passen in den Kasten', () => {
  for (const r of [0, 0.3, 0.6, 0.999]) for (const text of [welcome(r), ...['flowers', 'visit', 'soup'].map((k) => grateful(k, r)), ...Object.keys(FEASTS).map((k) => news(r, k, false)), news(r, null, true), news(r, null, false)]) assert.ok(text.length > 10 && text.length <= 120, text);
});
for (const seed of [4242, 7]) test(`Briefkästen auf Insel ${seed}`, () => {
  const { objects, map } = island(seed);
  for (const o of objects.filter((q) => q.type === 'home')) {
    const [x, y] = o.postbox, stand = map.nearest(o.door[0] + o.out[0] * 0.8, o.door[1] + o.out[1] * 0.8);
    assert.ok(Math.hypot(stand[0] - x, stand[1] - y) < 1.3, 'von der Tür aus zu erreichen');
    for (const q of objects) if (q.kind === 'garden') assert.ok(Math.abs(q.x - x) > q.w / 2 || Math.abs(q.y - y) > q.d / 2, 'steht nicht im Beet');
  }
});
