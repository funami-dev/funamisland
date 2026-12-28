// Bäckerei: Geldbeutel, Kaufen, Essen und dass dort tagsüber jemand verkauft.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { island, LOOK, of, seeds } from './hilfe.js';
import { buy, cleanPurse, eat, FULL, GOODS, holds, hurdle, MOST, refill, serve } from '../src/bakery.js';
import { figure } from '../src/look.js';

test('Kaufen kostet Taler, Essen leert die Hände', () => {
  const p = cleanPurse(null, 1000);
  assert.equal(p.coins, FULL); assert.equal(holds(p), null); assert.equal(eat(p), null);
  assert.ok(buy(p, 'bread') && buy(p, 'roll'));
  assert.equal(p.coins, FULL - GOODS.bread.price - GOODS.roll.price);
  assert.deepEqual([eat(p), eat(p), eat(p), eat(p), eat(p), eat(p)], ['roll', 'bread', 'bread', 'bread', 'bread', null]);
});
test('Ohne Taler oder mit vollen Händen geht nichts, und es kostet dann auch nichts', () => {
  const p = cleanPurse(null);
  while (buy(p, 'bread'));
  assert.ok(p.coins >= 0 && hurdle(p, 'bread'));
  const before = JSON.stringify(p);
  assert.ok(!buy(p, 'bread')); assert.equal(JSON.stringify(p), before);
  p.coins = FULL; p.bag = { roll: 0, bread: MOST };
  assert.match(hurdle(p, 'roll'), /tragen/);
});
test('Nach einem Spieltag ist der Beutel wieder voll, vorher nicht', () => {
  const p = cleanPurse(null, 1000); buy(p, 'bread');
  assert.ok(!refill(p, 1000 + 7 * 60e3)); assert.equal(p.coins, FULL - 3);
  assert.ok(refill(p, 1000 + 8 * 60e3)); assert.equal(p.coins, FULL); assert.equal(p.bag.bread, 4);
});
test('Unbrauchbares im Speicher schadet nicht', () => {
  for (const bad of [null, 5, 'x', [], {}, { coins: -3, bag: { roll: 1e9, bread: 'q' }, since: 9e99 }, { coins: NaN, bag: null, since: -1 }]) {
    const p = cleanPurse(bad, 5000);
    assert.ok(p.coins >= 0 && p.coins <= FULL && p.since === 5000 && Object.values(p.bag).every((n) => n >= 0 && n <= MOST), JSON.stringify([bad, p]));
  }
  const p = cleanPurse(null, 1000); buy(p, 'bread');
  assert.deepEqual(cleanPurse(JSON.parse(JSON.stringify(p)), 2000), p);
});
test('Der Bäcker hat zu allem etwas zu sagen', () => {
  for (const k in GOODS) for (let level = 0; level < 4; level++) for (let turn = 0; turn < 8; turn++) for (const name of ['', 'Ada']) assert.ok(!/undefined|, !/.test(serve({ id: 7 }, k, level, turn, name)));
});
test('Jede Bäckerei hat einen Platz vor dem Tisch, und vormittags verkauft dort jemand', () => {
  for (const seed of seeds(5)) {
    const { objects, map } = island(seed), shops = objects.filter((o) => o.type === 'bakery');
    assert.ok(shops.length > 0, `${seed}: keine Bäckerei`);
    for (const o of shops) {
      const host = o.room.spots.find((s) => s.host), at = map.nearest(...o.room.world(host.at[0], host.at[1] + 1.25));
      assert.equal(map.roomAt(...at), o.room, `${seed}: Kunde steht draußen`);
      assert.ok(map.find(o.room.entry, at).length > 0, `${seed}: Tisch nicht erreichbar`);
      const own = of(objects, 'villager').filter((v) => v.who.house === o);
      for (const hour of [9, 11, 13, 15]) {
        for (const v of own) v.update({ hour, day: 1, time: 0, calm: false, sky: { rain: 0 }, season: { snow: 0 }, sail: hour, seats: new Set(), guests: [] });
        assert.ok(own.some((v) => v.place.room === o.room && !v.busy), `${seed}: um ${hour} Uhr niemand da`);
      }
    }
  }
});
test('Brot und Brötchen sind an der Figur zu sehen', () => {
  const { rows, colors } = figure(LOOK);
  for (const toward of [true, false]) for (const held of ['roll', 'bread']) for (const pose of ['', 'sit']) assert.match(rows(toward, 0, pose, held).join(''), /N/);
  assert.ok(colors.N && colors.n && !/N/.test(rows(true, 0, '', '').join('')) && /N/.test(rows(true, 0, '', 'eat').join('')));
});
